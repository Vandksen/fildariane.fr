// Tournage d'un GIF de démonstration d'un outil du Fil d'Ariane (version didactique, décembre 2026).
// 1. La page est jouée étape par étape : captures nettes (x 2), avant le geste puis après.
// 2. Chaque capture est mise en scène dans une image de 1000 x 620 : zoom et projecteur sur l'élément
//    commenté, curseur qui fait le geste, montants modifiés surlignés, légende sous l'écran.
// Écrit les images et leurs durées (liste.txt) pour montage.sh.
//
// Usage : node tournage.js scenario.json [dossier des images] [adresse du serveur]
// Le serveur local doit tourner (voir SKILL.md, 13) ; le scénario est décrit dans SKILL.md, 30.
let chromium;
try { ({ chromium } = require("playwright")); }
catch (e) { ({ chromium } = require(require("child_process").execSync("npm root -g").toString().trim() + "/playwright")); }
const fs = require("fs"), path = require("path");

const scenario = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const base = path.dirname(path.resolve(process.argv[2]));
const sortie = path.resolve(process.argv[3] || path.resolve(base, scenario.sortie || "images"));
const url = (process.argv[4] || scenario.serveur || "http://127.0.0.1:8765/") + scenario.page;
const VUE = { width: +process.env.LARGEUR || 1280, height: 1100 };            // fenêtre de l'outil
const L = 1000, HE = 510, HB = 110;                  // image du GIF : écran de l'outil, puis bandeau de légende
const RATIO = L / HE;
fs.mkdirSync(sortie, { recursive: true });
fs.readdirSync(sortie).filter(f => /^(f|brut)\d+\.png$/.test(f)).forEach(f => fs.unlinkSync(path.join(sortie, f)));

// Espaces insécables devant « ; : ! ? » » et après « « » : jamais de signe seul en début de ligne.
const typo = t => t.replace(/ ([;:!?»%€])/g, "\u00a0$1").replace(/« /g, "«\u00a0");
const NEUTRE = /eyebrow|#titreFiche|Fermer le détail/;     // clics de service, jamais montrés
const VERBE = /^(Ajoutez|Activez|Changez|Choisissez|Cherchez|Cliquez|Cochez|Collez|Complétez|Copiez|Décrivez|Déposez|Filtrez|Indiquez|Mesurez|Notez|Ouvrez|Passez|Renseignez|Réglez|Retirez|Saisissez|Survolez|Tapez|Téléchargez)/;

(async () => {
  const navigateur = await chromium.launch({ args: ["--lang=fr-FR"], env: { ...process.env, LANG: "fr_FR.UTF-8", LANGUAGE: "fr" } });
  const ctx = await navigateur.newContext({ viewport: VUE, deviceScaleFactor: 2, locale: "fr-FR", permissions: ["clipboard-read", "clipboard-write"], reducedMotion: "reduce", serviceWorkers: "block" });
  // Outil PRO : une session de démonstration (sur ce navigateur de tournage seulement) lève le flou
  // du verrou, sans connexion réelle.
  if (scenario.pro) await ctx.addInitScript(() => {
    localStorage.setItem("mini-outils-compte", JSON.stringify({ id: "demo", email: "demo@fildariane.fr", admin: true, outils: [] }));
  });
  // Pas de sortie réseau pendant le tournage : comptes (Supabase) et mesure d'audience coupés.
  await ctx.route(/supabase\.co|google-analytics|googletagmanager/, r => r.abort());
  // Fenêtre « Cet outil vous a fait gagner du temps ? » : déjà vue ; écran de chargement et conseil Chrome : écartés aussi.
  await ctx.addInitScript(page => { try { sessionStorage.setItem("fil-ariane-chargement-vu", "1"); localStorage.setItem("fil-ariane-chrome-jamais", "1"); const a = {}; a[page] = { reponse: "", le: "2026-01-01" }; localStorage.setItem("mini-outils-avis", JSON.stringify(a)); } catch (e) {} }, scenario.page);
  // La souris, immobile, peut se trouver sous la barre du haut après un défilement : son menu ne doit pas s'ouvrir.
  await ctx.addInitScript(() => document.addEventListener("mouseenter", e => {
    if (e.target.closest && e.target.closest("#barreActions")) e.stopImmediatePropagation();
  }, true));
  const p = await ctx.newPage();
  const erreurs = [], alertes = [];
  p.on("pageerror", e => erreurs.push(e.message));

  /* ---------- 1. Captures ---------- */
  const plans = []; let nb = 0;
  // « @sélecteur » : élément d'un cadre (iframe) de la page, nommé par « iframe » dans le scénario (wiki).
  const loc = c => c[0] === "@" ? p.frameLocator(scenario.iframe).locator(c.slice(1)) : p.locator(c);
  const defile = async (cible, marge) => {
    await loc(cible).first().evaluate((e, m) => window.scrollBy({ top: e.getBoundingClientRect().top - m, behavior: "instant" }), marge == null ? 170 : marge);
    await p.waitForTimeout(120);
  };
  // Rectangle visible d'un élément ; une liste déroulante remplacée par un menu du site rend celui de son champ.
  const rect = (cible, rang) => loc(cible).nth(rang || 0).evaluate(e => {
    let r = e.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || getComputedStyle(e).opacity === "0") {
      const v = e.nextElementSibling && e.nextElementSibling.getBoundingClientRect().width > 8 ? e.nextElementSibling : (e.closest("label, .champ") || e.parentElement);
      r = v.getBoundingClientRect();
    }
    const f = window.frameElement ? window.frameElement.getBoundingClientRect() : { x: 0, y: 0 };
    return { x: r.x + f.x, y: r.y + f.y, w: r.width, h: r.height };
  });
  const bulles = () => p.evaluate(() => [...document.querySelectorAll(".piste-calcul")].filter(e => !e.hidden && getComputedStyle(e).visibility !== "hidden" && +getComputedStyle(e).opacity > .5)
    .map(e => e.getBoundingClientRect()).filter(r => r.width > 40).map(r => ({ x: r.x, y: r.y, w: r.width, h: r.height })));
  // Un « € » ou un « % » passé seul à la ligne, séparé de son nombre : défaut de la page, à corriger avant de monter.
  const seuls = new Set();
  const unitesSeules = () => p.evaluate(() => {
    const m = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), vus = []; let avant = null, n;
    const haut = (x, i) => { const r = document.createRange(); r.setStart(x, i); r.setEnd(x, i + 1); return r.getBoundingClientRect(); };
    const bloc = x => { let e = x.parentElement; while (e && /^inline/.test(getComputedStyle(e).display) && e.parentElement) e = e.parentElement; return e; };
    while ((n = m.nextNode())) {
      if (/^(SCRIPT|STYLE|OPTION|TEXTAREA)$/.test(n.parentElement.tagName)) continue;
      const t = n.data;
      for (let i = 0; i < t.length; i++) {
        if (/\s/.test(t[i])) continue;
        if (/[€%]/.test(t[i]) && avant && /[\d)]/.test(avant[0].data[avant[1]]) && bloc(avant[0]) === bloc(n)) {
          const a = haut(avant[0], avant[1]), b = haut(n, i);
          if (a.width && b.width && b.top > a.top + a.height * .6) { const e = bloc(n); vus.push((e.id ? "#" + e.id : e.tagName.toLowerCase() + (e.className ? "." + e.className : "")) + " « " + e.textContent.trim().replace(/\s+/g, " ").slice(-60) + " »"); }
        }
        avant = [n, i];
      }
    }
    return vus;
  }).then(l => l.forEach(v => seuls.add(v)));
  const brut = async () => {
    await p.waitForTimeout(350);
    await unitesSeules();
    const f = path.join(sortie, "brut" + String(++nb).padStart(2, "0") + ".png");
    if (!process.env.CONTROLE) await p.screenshot({ path: f });
    return f;
  };
  // Textes et valeurs de la cible, pour surligner ce que le geste a changé.
  const releve = cible => loc(cible).first().evaluate(e => [e, ...e.querySelectorAll("*")]
    .filter(x => !x.children.length && !/^(OPTION|SCRIPT|STYLE|path|svg|use)$/.test(x.tagName))
    .map(x => { const r = x.getBoundingClientRect(), c = window.frameElement ? window.frameElement.getBoundingClientRect() : { x: 0, y: 0 }; return { t: (x.value !== undefined && x.tagName !== "BUTTON" ? String(x.value) : x.textContent).trim(), x: r.x + c.x, y: r.y + c.y, w: r.width, h: r.height, n: x.tagName }; }));

  // Actions avant la capture : liste d'objets { type, ... }.
  async function agit(a) {
    switch (a.type) {
      case "fichier": // { fichier, nom, cible = "#fichier", attendre = regex sur #etatLecture }
        await p.setInputFiles(a.cible || "#fichier", { name: a.nom || path.basename(a.fichier), mimeType: a.mime || "application/pdf", buffer: fs.readFileSync(path.resolve(base, a.fichier)) });
        await p.waitForFunction(re => new RegExp(re).test(document.getElementById("etatLecture").textContent), a.attendre || " lu|non reconnu|impossible", { timeout: 60000 });
        break;
      // Comptabilité ouverte dans le menu : { fichiers: [...] }, puis attente du chargement dans l'outil.
      case "compta":
        await p.setInputFiles("#compta-fichier", a.fichiers.map(f => ({ name: path.basename(f), mimeType: "text/plain", buffer: fs.readFileSync(path.resolve(base, f)) })));
        await p.waitForSelector(".compta-ici.posee", { state: "attached", timeout: 20000 });
        await p.waitForFunction(() => /^Depuis/.test(document.querySelector("#compta-ici p").textContent), null, { timeout: 20000 });
        await p.evaluate(() => { const m = document.getElementById("message-bref"); if (m) m.style.visibility = "hidden"; });
        break;
      case "remplir": await loc(a.cible).first().fill(a.valeur); await p.waitForTimeout(300); break;
      case "choisir": // liste déroulante remplacée par un menu du site : valeur posée par script
        await p.evaluate(([c, v]) => { const s = document.querySelector(c); s.value = v; s.dispatchEvent(new Event("change", { bubbles: true })); }, [a.cible, a.valeur]);
        await p.waitForTimeout(300); break;
      case "clic": await loc(a.cible).first().click(); await p.waitForTimeout(a.pause || 500); break;
      case "survol": await loc(a.cible).nth(a.rang || 0).hover(); await p.waitForTimeout(700); break;
      case "souris-ailleurs": await p.mouse.move(5, 5); await p.waitForTimeout(300); break;
      case "defile": await defile(a.cible, a.marge); break;
      // Retouche du texte affiché (ex. retirer un nom de personne d'un message de lecture).
      case "remplace-texte":
        await p.evaluate(([c, de, par]) => { const e = document.querySelector(c); e.textContent = e.textContent.replace(new RegExp(de), par); }, [a.cible, a.de, a.par || ""]);
        break;
      case "attendre": await p.waitForTimeout(a.ms || 500); break;
      // Sort du champ en cours (date remise au format JJ/MM/AAAA, texte revenu au début) sans défiler.
      case "sortir": await p.evaluate(() => { const e = document.activeElement; if (e && e.blur) { if ("scrollLeft" in e) e.scrollLeft = 0; e.blur(); } }); await p.waitForTimeout(300); break;
      case "touche": await p.keyboard.press(a.touche || "Escape"); await p.waitForTimeout(400); break;
      // Page réservée (espace client) : le contenu est montré sans compte, pour le tournage seulement.
      case "afficher": await p.evaluate(([m, c]) => { document.querySelectorAll(m).forEach(e => { e.hidden = false; }); document.querySelectorAll(c || "#__rien").forEach(e => { e.hidden = true; }); }, [a.cible, a.cacher]); await p.waitForTimeout(300); break;
      case "masquer": await p.evaluate(c => document.querySelectorAll(c).forEach(e => { e.style.visibility = "hidden"; }), a.cible); break;
      case "cocher": await loc(a.cible).first().setChecked(a.valeur !== false, { force: true }); await p.waitForTimeout(300); break;
      default: throw new Error("Action inconnue : " + a.type);
    }
  }

  await p.goto(url); await p.waitForTimeout(900);
  // Rappel « champs d'exemple » (1.263.0) : sans objet dans une démo, il couvrirait la copie.
  if (scenario.sansRappel) await p.evaluate(() => document.dispatchEvent(new Event("mini-outils-dossier-ouvert")));
  const refuser = p.getByRole("button", { name: "Refuser" });
  if (await refuser.count()) await refuser.first().evaluate(b => b.click());          // bandeau de mesure d'audience
  await p.evaluate(() => { const e = document.getElementById("nouveautes"); if (e) e.remove(); });
  // Bulle de calcul opaque : le texte de la page ne transparaît pas dessous.
  await p.addStyleTag({ content: ".piste-calcul{background:#fff !important;opacity:1 !important;backdrop-filter:none !important;transition:none !important}" });

  const etapes = scenario.etapes.slice(1), titre = scenario.etapes[0];
  for (const a of titre.actions || []) await agit(a);

  for (let k = 0; k < etapes.length; k++) {
    const e = etapes[k], plan = { rang: k + 1, num: e.num, texte: e.texte, cadrage: e.cadrage };
    if (e.cadre && process.env.CONTROLE) continue;
    if (e.cadre) {   // image fixe : extrait du document lu, préparé par cadre-document.py
      const q = await ctx.newPage();
      await q.setViewportSize({ width: 1280, height: 653 });
      await q.goto("file://" + (process.argv[3] && fs.existsSync(path.join(sortie, "cadre.html")) ? path.join(sortie, "cadre.html") : path.resolve(base, e.cadre))); await q.waitForTimeout(400);
      const f = path.join(sortie, "brut" + String(++nb).padStart(2, "0") + ".png");
      await q.screenshot({ path: f }); await q.close();
      plans.push({ ...plan, brut: f, trous: [], camera: { x: 0, y: 0, w: 1280 }, role: e.role || "Le document" });
      continue;
    }
    const actions = e.actions || [], marge = Math.max(e.marge || 0, 170);
    await defile(e.cible, marge);
    // Gestes montrés : les deux premiers de l'étape (« montrer: false » pour en taire un).
    const montres = actions.filter(a => /^(remplir|choisir|cocher|clic|fichier|compta)$/.test(a.type) && a.montrer !== false && !NEUTRE.test(a.cible || "")).slice(0, e.gestes == null ? 2 : e.gestes);
    let avant = null, survol = null;
    if (montres.length) avant = await releve(e.cible).catch(() => null);
    for (const a of actions) {
      if (montres.includes(a)) {
        const c = a.type === "fichier" ? (a.depot || "#depot") : a.type === "compta" ? "#compta-zone" : a.cible;
        if (a.type === "remplir") await agit({ type: "sortir" });      // un clic peut viser une liste ouverte : on la laisse
        let r = await rect(c);
        if (r.y < 130 || r.y + Math.min(r.h, 300) > VUE.height - 60) { await defile(c, 300); r = await rect(c); }
        let t = await rect(e.cible);
        const visible = t.y > 60 && t.y < VUE.height - 80;
        plans.push({ ...plan, texte: e.legendeGeste || (a.type === "fichier" ? "Glissez le fichier dans la zone de dépôt, ou cliquez pour le choisir" : e.texte), brut: await brut(), geste: a.type, trous: [r], ensemble: visible && !e.cadrage ? t : null, curseur: { x: r.x + Math.min(r.w * .6, r.w - 10), y: r.y + Math.min(r.h * .6, 120) }, role: "Vous faites" });
      }
      await agit(a);
      if (a.type === "survol") survol = a;
    }
    let curseur = null, survole = null;
    if (e.garde) { /* « garde » : le champ reste actif et la page en place (liste de propositions ouverte) */ }
    else if (!survol) { await p.evaluate(() => { const x = document.activeElement; if (x && x.blur && x.tagName !== "BODY") x.blur(); }); await defile(e.cible, marge); }
    else { const r = await rect(survol.cible, survol.rang); curseur = { x: r.x + Math.min(r.w * .5, 120), y: r.y + r.h * .6 }; survole = r; }
    let trous = [await rect(e.cible)];
    if (trous[0].w < 2 || trous[0].h < 2) alertes.push("étape " + (k + 1) + " : cible invisible " + e.cible);
    let change = [];
    if (avant) {
      const apres = await releve(e.cible);
      if (apres.length === avant.length) change = apres.filter((x, i) => x.t && x.t !== avant[i].t && x.w > 4);
      else { const vus = new Set(avant.map(x => x.t)); change = apres.filter(x => x.t && /\d/.test(x.t) && !vus.has(x.t) && x.w > 4); }
      change = change.filter(x => x.n !== "TEXTAREA" && x.h < 60);
      if (change.length > 14) change = [];
    }
    const b = survol ? await bulles() : [];
    if (survol && !b.length) alertes.push("étape " + (k + 1) + " : piste de calcul non ouverte");
    const premier = VERBE.test(e.texte);
    plans.push({ ...plan, brut: await brut(), trous: b.length ? [b[0], survole] : trous, haut: e.vue === "haut", largeur: e.largeur, survol: curseur, change,
      role: e.role || (montres.length ? "L'outil répond" : survol || premier ? "Vous faites" : "Vous obtenez") });
  }

  seuls.forEach(v => alertes.push("unité seule à la ligne : " + v));
  // CONTROLE=1 : joue le scénario et signale les défauts, sans produire d'images.
  if (process.env.CONTROLE) { console.log(scenario.page + " : " + (erreurs.concat(alertes).join("\n   ") || "rien à signaler")); await navigateur.close(); return; }

  /* ---------- 2. Mise en scène ---------- */
  const police = path.resolve(__dirname, "..", "..", "..", "polices", "inter-tight-latin.woff2");
  const q = await (await navigateur.newContext({ viewport: { width: L, height: HE + HB }, deviceScaleFactor: 1 })).newPage();
  const scene = path.join(sortie, "scene.html");
  fs.writeFileSync(scene, `<!DOCTYPE html><meta charset="utf-8"><style>
  @font-face{font-family:IT;src:url(file://${police});font-weight:100 900}
  *{box-sizing:border-box} body{margin:0;width:${L}px;height:${HE + HB}px;overflow:hidden;background:#111a3a;font-family:IT,"Inter Tight",sans-serif;color:#fff}
  #ecran{position:absolute;inset:0 0 auto 0;height:${HE}px;overflow:hidden;background:#F3EFE6}
  #ecran img{position:absolute;transform-origin:0 0} #ecran svg{position:absolute;inset:0}
  .chg{position:absolute;background:#FFC000;mix-blend-mode:multiply;opacity:.55;border-radius:4px}
  #souris{position:absolute;width:34px;height:42px} .onde{position:absolute;border:4px solid #FFC000;border-radius:50%;background:rgba(255,192,0,.25);transform:translate(-50%,-50%)}
  #doc{position:absolute;background:#fff;border:2px solid #1136DB;border-radius:4px;color:#1136DB;font:800 13px IT;padding:14px 8px;box-shadow:0 6px 14px rgba(17,26,58,.3)}
  #avance{position:absolute;top:${HE}px;left:0;width:100%;height:6px;display:flex;gap:3px;background:#111a3a} #avance i{flex:1;background:#3a4573} #avance i.f{background:#FFC000}
  #bas{position:absolute;top:${HE + 6}px;left:0;right:0;height:${HB - 6}px;display:flex;align-items:center;gap:20px;padding:0 24px}
  #num{flex:none;width:66px;height:72px;border-radius:10px;background:#FFC000;color:#111a3a;text-align:center;font:800 34px/40px IT;padding-top:7px} #num small{display:block;font:700 11px/14px IT;letter-spacing:.06em;text-transform:uppercase}
  #txt{flex:1} #role{font:700 13px/18px IT;letter-spacing:.09em;text-transform:uppercase;color:#FFC000} #role.r{color:#8fd0ff}
  #leg{font:600 22px/27px IT;text-wrap:balance} #pas{flex:none;font:600 15px IT;color:#aab3d6}
  .carte{position:absolute;inset:0;background:#F3EFE6;color:#1B2450;padding:40px 48px}
  .carte h1{margin:0;font:800 42px/48px IT;color:#1136DB} .carte .sous{margin:8px 0 0;font:500 22px/30px IT;max-width:880px}
  .cases{position:absolute;left:48px;right:48px;top:186px;display:flex;align-items:stretch;gap:12px;height:330px} .case{flex:1;background:#fff;border:2px solid #cdd5f5;border-radius:14px;padding:22px 20px}
  .case b{display:block;font:800 16px/20px IT;letter-spacing:.06em;text-transform:uppercase;color:#1136DB;margin-bottom:12px} .case span{font:600 27px/35px IT}
  .case.fin{background:#1136DB;border-color:#1136DB;color:#fff} .case.fin b{color:#FFC000} .fl{align-self:center;font:800 34px IT;color:#1136DB}
  .ret{margin:30px 0 0;padding:0;list-style:none} .ret li{display:flex;gap:20px;align-items:center;background:#fff;border:2px solid #cdd5f5;border-radius:14px;padding:18px 22px;margin-bottom:14px;font:600 23px/30px IT}
  .ret em{flex:none;width:42px;height:42px;border-radius:50%;background:#FFC000;color:#111a3a;font:800 22px/42px IT;text-align:center} .off{visibility:hidden}
  .pied{position:absolute;left:48px;right:48px;bottom:26px;font:600 17px IT;color:#4a5275}
  </style><body></body>`);
  await q.goto("file://" + scene);
  let n = 0; const durees = [];
  const cliche = async duree => {
    const f = path.join(sortie, "f" + String(++n).padStart(3, "0") + ".png");
    await q.screenshot({ path: f }); durees.push([f, duree]);
  };
  // Temps de lecture : une seconde pour trouver l'élément, puis le temps de lire la légende.
  const lecture = t => Math.round(Math.max(2.1, 1 + t.replace(/<[^>]+>/g, "").length * .025) * 10) / 10;

  // Carte d'ouverture : ce que l'on apporte, ce que fait l'outil, ce que l'on obtient.
  const carte = async html => { await q.evaluate(h => { document.body.innerHTML = '<div class="carte">' + h + "</div>"; }, html.split(/(<[^>]+>)/).map(t => t[0] === "<" ? t : typo(t)).join("")); await q.evaluate(() => document.fonts.ready); };
  const I = scenario.intro;
  if (I) {
    for (let i = 1; i <= 3; i++) {
      const o = j => i >= j ? "" : " off";
      await carte(`<h1>${titre.num}</h1><p class="sous">${titre.texte}</p><div class="cases">
        <div class="case"><b>Vous apportez</b><span>${I.apport}</span></div><div class="fl${o(2)}">→</div>
        <div class="case${o(2)}"><b>L'outil</b><span>${I.outil}</span></div><div class="fl${o(3)}">→</div>
        <div class="case fin${o(3)}"><b>Vous obtenez</b><span>${I.obtient}</span></div></div><div class="pied">Démonstration en ${etapes.length} étapes, sur des données d'exemple</div>`);
      await cliche(i === 1 ? 2.4 : i === 2 ? 1.6 : 2.4);
    }
  }

  const PAD = 26;
  const union = rs => { const x = Math.min(...rs.map(r => r.x)), y = Math.min(...rs.map(r => r.y)); return { x, y, w: Math.max(...rs.map(r => r.x + r.w)) - x, h: Math.max(...rs.map(r => r.y + r.h)) - y }; };
  function cadre(plan) {
    if (plan.camera) return plan.camera;
    let u = union(plan.trous);
    if (plan.ensemble) { const v = union([u, plan.ensemble]); if (v.h + 2 * PAD <= VUE.width / RATIO) u = v; }
    // Élément haut : on garde le texte lisible et on descend dans l'élément (voir « bas ») plutôt que de réduire.
    // « cadrage » : largeur imposée, calée sur le bord gauche de l'élément (élément trop large pour rester lisible).
    if (plan.cadrage && !plan.bulle) u = { ...u, w: Math.min(u.w, plan.cadrage - 2 * PAD) };
    const large = Math.max(plan.largeur || 720, u.w + 2 * PAD), entier = (u.h + 2 * PAD) * RATIO;
    const w = Math.min(VUE.width, entier <= large * 1.2 ? Math.max(large, entier) : large), h = w / RATIO;
    let y = u.h + 2 * PAD > h ? u.y - PAD : u.y + u.h / 2 - h / 2;
    if (plan.curseur && plan.curseur.y > y + h - 30) y = plan.curseur.y - h * .6;
    const fond = Math.min(VUE.height, u.y + u.h + PAD);
    const bas = !plan.haut && !plan.geste && !plan.survol && fond - (u.y - PAD) > h * 1.12 ? fond - h : null;
    return { w, bas, x: Math.min(VUE.width - w, Math.max(0, u.x + u.w / 2 - w / 2)), y: Math.min(VUE.height - h, Math.max(0, y)) };
  }
  let souris = { x: L * .85, y: HE * .85 };
  const total = etapes.length;
  // Un plan trop haut pour l'image donne deux vues : le haut de l'élément, puis le bas.
  const vues = [];
  for (const plan of plans) {
    const c = cadre(plan);
    if (c.bas == null) vues.push([plan, c, 1]);
    else {
      const v = c.w < 900 && c.bas - c.y > c.w / RATIO ? 3 : 2;
      for (let i = 0; i < v; i++) vues.push([plan, { ...c, y: c.y + (c.bas - c.y) * i / (v - 1) }, v === 3 ? .45 : .58]);
    }
  }
  for (const [plan, c, part] of vues) {
    const z = L / c.w, proj = r => ({ x: (r.x - c.x) * z, y: (r.y - c.y) * z, w: (r.w || 0) * z, h: (r.h || 0) * z });
    const donnees = { img: "file://" + plan.brut, z, c, larg: (plan.camera ? 1280 : VUE.width), trous: plan.trous.map(proj), change: (plan.change || []).map(proj), num: plan.num, texte: typo(plan.texte), role: plan.role, rang: plan.rang, total, L, HE, geste: !!plan.geste, ombre: !plan.camera };
    await q.evaluate(async d => {
      const num = /^\d+$/.test(d.num) ? String(+d.num) : "";
      const T = d.trous.map(t => { const m = 7, x = Math.max(3, t.x - m), y = Math.max(3, t.y - m); return { x, y, w: Math.min(d.L - 3, t.x + t.w + m) - x, h: Math.min(d.HE - 3, t.y + t.h + m) - y }; }).filter(t => t.w > 0 && t.h > 0);
      const r = (t, a) => `<rect x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}" rx="8" ${a}/>`;
      document.body.innerHTML = `<div id="ecran"><img src="${d.img}" style="width:${d.larg}px;transform:scale(${d.z}) translate(${-d.c.x}px,${-d.c.y}px)">
        ${d.change.map(t => `<div class="chg" style="left:${t.x - 3}px;top:${t.y - 1}px;width:${t.w + 6}px;height:${t.h + 2}px"></div>`).join("")}
        ${d.ombre ? `<svg width="${d.L}" height="${d.HE}"><mask id="m"><rect width="100%" height="100%" fill="#fff"/>${T.map(t => r(t, 'fill="#000"')).join("")}</mask>
        <rect width="100%" height="100%" fill="#111a3a" opacity=".42" mask="url(#m)"/>${T.slice(0, 1).map(t => r(t, 'fill="none" stroke="#FFC000" stroke-width="5"')).join("")}</svg>` : ""}<div id="sur"></div></div>
        <div id="avance">${Array.from({ length: d.total }, (_, i) => `<i class="${i < d.rang ? "f" : ""}"></i>`).join("")}</div>
        <div id="bas">${num && num !== "0" ? `<div id="num"><small>Cadre</small>${num}</div>` : ""}<div id="txt"><div id="role" class="${/faites/.test(d.role) ? "" : "r"}">${d.role}</div><div id="leg">${d.texte}</div></div><div id="pas">${d.rang} / ${d.total}</div></div>`;
      await document.querySelector("img").decode(); await document.fonts.ready;
    }, donnees);
    const pose = (x, y, onde, doc) => q.evaluate(([x, y, onde, doc]) => {
      document.getElementById("sur").innerHTML = (onde ? `<div class="onde" style="left:${x}px;top:${y}px;width:${onde}px;height:${onde}px"></div>` : "") + (doc ? `<div id="doc" style="left:${x + 16}px;top:${y + 20}px">${doc}</div>` : "") +
        `<svg id="souris" style="left:${x - 3}px;top:${y - 2}px" viewBox="0 0 17 21"><path d="M1 1v15l4-3.6 2.7 6.2 2.9-1.2L8 11.3h5.4z" fill="#111a3a" stroke="#fff" stroke-width="1.4"/></svg>`;
    }, [x, y, onde, doc]);
    const but = plan.curseur || plan.survol;
    if (!but) { await cliche(Math.round(Math.max(1.8, lecture(plan.texte) * part) * 10) / 10); continue; }
    const b = proj(but); b.x = Math.min(L - 30, Math.max(8, b.x)); b.y = Math.min(HE - 34, Math.max(8, b.y));
    if (plan.survol) { await pose(b.x, b.y, 0); await cliche(lecture(plan.texte) + .8); souris = b; continue; }
    const doc = /^(fichier|compta)$/.test(plan.geste) ? "FICHIER" : "";
    for (let i = 0; i <= 5; i++) {      // le curseur rejoint l'élément, puis clique
      const t = i / 5, d = t * t * (3 - 2 * t);
      await pose(souris.x + (b.x - souris.x) * d, souris.y + (b.y - souris.y) * d, 0, doc);
      await cliche(i === 0 ? .9 : .1);
    }
    for (const o of [26, 46, 64]) { await pose(b.x, b.y, o, doc); await cliche(.1); }
    await pose(b.x, b.y, 0, doc); await cliche(.5);
    souris = b;
  }

  // Carte de fin : ce qu'il faut retenir.
  if (scenario.retenir) {
    await carte(`<h1>À retenir</h1><ul class="ret">${scenario.retenir.map((t, i) => `<li><em>${i + 1}</em><span>${t}</span></li>`).join("")}</ul><div class="pied">${titre.num} — à vous d'essayer</div>`);
    await cliche(Math.min(7, lecture(scenario.retenir.join(" "))));
  }

  fs.writeFileSync(path.join(sortie, "liste.txt"),
    durees.map(([f, d]) => `file '${f}'\nduration ${d.toFixed(1)}`).join("\n") + `\nfile '${durees[durees.length - 1][0]}'\n`);
  // Images à relire sur la planche : la dernière de chaque plan.
  fs.writeFileSync(path.join(sortie, "planche.txt"), durees.filter(([, d], i) => d >= 1.5 || (durees[i][1] === .5)).map(([f]) => f).join("\n"));
  console.log(scenario.page + " : " + n + " images, " + durees.reduce((s, x) => s + x[1], 0).toFixed(0) + " s" + (alertes.length ? "\n  À revoir : " + alertes.join(" | ") : "") + (erreurs.length ? "\n  Erreurs de la page : " + erreurs.join(" | ") : ""));
  await navigateur.close();
})().catch(e => { console.error(scenario.page + " ÉCHEC : " + e.message.split("\n").slice(0, 4).join(" ")); process.exit(1); });
