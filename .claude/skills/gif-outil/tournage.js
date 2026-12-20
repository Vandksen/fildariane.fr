// Tournage d'un GIF de démonstration d'un outil Mini-outils : une capture par étape du scénario,
// légende en bas d'écran, élément commenté encadré en jaune. Écrit les images et la liste des
// durées (liste.txt) pour montage.sh.
//
// Usage : node tournage.js scenario.json
// Le serveur local doit tourner (voir SKILL.md, 20) ; le scénario est décrit dans SKILL.md, 30.
// Playwright est installé globalement : on le cherche aussi dans le dossier global de npm.
let chromium;
try { ({ chromium } = require("playwright")); }
catch (e) { ({ chromium } = require(require("child_process").execSync("npm root -g").toString().trim() + "/playwright")); }
const fs = require("fs"), path = require("path");

const scenario = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const base = path.dirname(path.resolve(process.argv[2]));
const sortie = path.resolve(base, scenario.sortie || "images");
const url = (scenario.serveur || "http://127.0.0.1:8765/") + scenario.page;
const vue = { width: 1280, height: 760 };
fs.mkdirSync(sortie, { recursive: true });
fs.readdirSync(sortie).filter(f => /^f\d+\.png$/.test(f)).forEach(f => fs.unlinkSync(path.join(sortie, f)));

const STYLE = `#legende{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:2147483647;width:max-content;background:#111a3a;color:#fff;
  font:600 19px/1.35 "Inter Tight",IT,sans-serif;padding:14px 22px;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.35);max-width:1080px;text-align:center}
  #legende b{color:#FFC000;margin-right:8px} .surligne{outline:4px solid #FFC000 !important;outline-offset:4px;border-radius:6px}`;

(async () => {
  const navigateur = await chromium.launch();
  const ctx = await navigateur.newContext({ viewport: vue, deviceScaleFactor: 1, locale: "fr-FR", permissions: ["clipboard-read", "clipboard-write"] });
  // Outil PRO : une session de démonstration (administrateur, sur ce navigateur de tournage
  // seulement) lève le flou du verrou, sans connexion réelle.
  if (scenario.pro) await ctx.addInitScript(() => {
    localStorage.setItem("mini-outils-compte", JSON.stringify({ id: "demo", email: "demo@mini-outils.fr", admin: true, outils: [] }));
  });
  // Pas de sortie réseau pendant le tournage : comptes (Supabase) et mesure d'audience coupés.
  await ctx.route(/supabase\.co|google-analytics|googletagmanager/, r => r.abort());
  // Fenêtre « Cet outil vous a fait gagner du temps ? » : déjà vue, elle ne s'ouvre pas pendant le tournage.
  await ctx.addInitScript(page => { try { const a = {}; a[page] = { reponse: "", le: "2026-01-01" }; localStorage.setItem("mini-outils-avis", JSON.stringify(a)); } catch (e) {} }, scenario.page);
  const p = await ctx.newPage();
  const erreurs = [];
  p.on("pageerror", e => erreurs.push(e.message));
  let n = 0; const durees = [];

  const legende = (page, num, texte) => page.evaluate(([num, t]) => {
    let l = document.getElementById("legende");
    if (!l) { l = document.createElement("div"); l.id = "legende"; document.body.appendChild(l); }
    l.innerHTML = (num ? "<b>" + num + "</b>" : "") + t;
  }, [num, texte]);
  const cliche = async (page, duree) => {
    await page.waitForTimeout(350);
    const f = path.join(sortie, "f" + String(++n).padStart(2, "0") + ".png");
    await page.screenshot({ path: f });
    durees.push([f, duree]);
  };
  // Fait défiler pour que l'élément soit à « marge » px du haut de la fenêtre (sous le bandeau du menu).
  const defile = (page, cible, marge) => page.locator(cible).first().evaluate((e, m) => {
    const r = e.getBoundingClientRect(); window.scrollBy(0, r.top - m);
  }, marge == null ? 90 : marge);

  // Actions avant la capture : liste d'objets { type, ... }.
  async function agit(a) {
    switch (a.type) {
      case "fichier": // { fichier, nom, cible = "#fichier", attendre = regex sur #etatLecture }
        await p.setInputFiles(a.cible || "#fichier", { name: a.nom || path.basename(a.fichier), mimeType: a.mime || "application/pdf", buffer: fs.readFileSync(path.resolve(base, a.fichier)) });
        await p.waitForFunction(re => new RegExp(re).test(document.getElementById("etatLecture").textContent), a.attendre || " lu|non reconnu|impossible", { timeout: 60000 });
        break;
      case "remplir": await p.fill(a.cible, a.valeur); await p.waitForTimeout(300); break;
      case "choisir": // liste déroulante remplacée par un menu du site : valeur posée par script
        await p.evaluate(([c, v]) => { const s = document.querySelector(c); s.value = v; s.dispatchEvent(new Event("change", { bubbles: true })); }, [a.cible, a.valeur]);
        await p.waitForTimeout(300); break;
      case "clic": await p.locator(a.cible).first().click(); await p.waitForTimeout(a.pause || 500); break;
      case "survol": await p.locator(a.cible).nth(a.rang || 0).hover(); await p.waitForTimeout(700); break;
      case "souris-ailleurs": await p.mouse.move(5, 5); await p.waitForTimeout(300); break;
      case "defile": await defile(p, a.cible, a.marge); break;
      // Retouche du texte affiché (ex. retirer un nom de personne d'un message de lecture).
      case "remplace-texte":
        await p.evaluate(([c, de, par]) => { const e = document.querySelector(c); e.textContent = e.textContent.replace(new RegExp(de), par); }, [a.cible, a.de, a.par || ""]);
        break;
      case "attendre": await p.waitForTimeout(a.ms || 500); break;
      // Sort du champ en cours (date remise au format JJ/MM/AAAA, texte revenu au début) sans défiler.
      case "sortir": await p.evaluate(() => { const e = document.activeElement; if (e && e.blur) { if ("scrollLeft" in e) e.scrollLeft = 0; e.blur(); } }); await p.waitForTimeout(300); break;
      case "touche": await p.keyboard.press(a.touche || "Escape"); await p.waitForTimeout(400); break;
      // Page réservée (espace client) : le contenu est montré sans compte, pour le tournage seulement.
      case "afficher": await p.evaluate(([m, c]) => document.querySelectorAll(m).forEach(e => { e.hidden = false; }) || document.querySelectorAll(c || "#__rien").forEach(e => { e.hidden = true; }), [a.cible, a.cacher]); await p.waitForTimeout(300); break;
      case "masquer": await p.evaluate(c => document.querySelectorAll(c).forEach(e => { e.style.visibility = "hidden"; }), a.cible); break;
      case "cocher": await p.locator(a.cible).first().setChecked(a.valeur !== false, { force: true }); await p.waitForTimeout(300); break;
      default: throw new Error("Action inconnue : " + a.type);
    }
  }

  await p.goto(url); await p.waitForTimeout(800);
  const refuser = p.getByRole("button", { name: "Refuser" });
  if (await refuser.count()) await refuser.first().click();          // bandeau de mesure d'audience
  await p.evaluate(() => { const e = document.getElementById("nouveautes"); if (e) e.remove(); });
  await p.addStyleTag({ content: STYLE });

  for (const e of scenario.etapes) {
    if (e.cadre) {
      // Image fixe en page à part (extrait du document lu, préparé par cadre-document.py).
      const q = await ctx.newPage();
      await q.goto("file://" + path.resolve(base, e.cadre)); await q.waitForTimeout(400);
      await q.addStyleTag({ content: STYLE });
      await legende(q, e.num, e.texte);
      await cliche(q, e.duree);
      await q.close();
      continue;
    }
    await p.evaluate(() => document.querySelectorAll(".surligne").forEach(x => x.classList.remove("surligne")));
    if (e.cible) {
      await defile(p, e.cible, e.marge);
      await p.locator(e.cible).first().evaluate(x => x.classList.add("surligne"));
    }
    for (const a of e.actions || []) await agit(a);
    if (e.cible && e.surligne !== false) await p.locator(e.cible).first().evaluate(x => x.classList.add("surligne"));
    await legende(p, e.num, e.texte);
    await cliche(p, e.duree);
  }

  fs.writeFileSync(path.join(sortie, "liste.txt"),
    durees.map(([f, d]) => `file '${f}'\nduration ${d}`).join("\n") + `\nfile '${durees[durees.length - 1][0]}'\n`);
  console.log(n + " images dans " + sortie + (erreurs.length ? "\nErreurs de la page : " + erreurs.join(" | ") : ""));
  await navigateur.close();
})();
