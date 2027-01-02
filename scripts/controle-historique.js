// Contrôle d'« Annuler » et « Rétablir » pas à pas (1.272.0) : sur chaque outil équipé, trois modifications, trois retours, trois rétablissements,
// saisies et affichage comparés à l'identique ; puis les cas de dossier (autre enregistrement, premier enregistrement, « Vider »).
// Usage :   node scripts/controle-historique.js     Demande Node et Playwright. Données fictives.
"use strict";
const { chromium } = require("playwright"), fs = require("fs"), path = require("path");
const RACINE = path.join(__dirname, ".."), BASE = "https://controle.local/", TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const OUTILS = /A_HISTORIQUE = \[([^\]]+)\]/.exec(fs.readFileSync(path.join(RACINE, "dossiers.js"), "utf8"))[1].match(/[\w-]+\.html/g);
let ko = 0;
function verifie(nom, obtenu, attendu) {
  const a = JSON.stringify(obtenu), b = JSON.stringify(attendu);
  if (a !== b) ko++;
  console.log((a === b ? "ok    " : "ÉCHEC ") + nom + (a === b ? "" : " : " + a.slice(0, 600) + ", attendu " + b.slice(0, 600)));
}
(async () => {
  const nav = await chromium.launch(), plantes = [];
  const ouvre = async (url) => {
    const ctx = await nav.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 900 } }), page = await ctx.newPage();
    await ctx.route("**/*", (r) => {
      const f = path.join(RACINE, decodeURIComponent(new URL(r.request().url()).pathname));
      if (!r.request().url().startsWith(BASE) || !f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.abort();
      return r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || "application/octet-stream" });
    });
    await ctx.addInitScript(() => {
      sessionStorage.setItem("fil-ariane-chargement-vu", "1");
      localStorage.setItem("mini-outils-compte", JSON.stringify({ email: "essai@exemple.fr", id: "x", categorie: "gratuit", outils: ["taxes-marque", "remuneration-dirigeant", "analyse-achats", "analyse-fournisseurs", "reprise-dossier"] }));
    });
    page.setDefaultTimeout(6000);
    page.on("pageerror", (e) => plantes.push(url + " : " + e.message));
    page.va = async (u) => { await page.goto(BASE + u, { waitUntil: "load" }); await page.waitForTimeout(1300); };
    await page.va(url);
    page.titre = () => page.evaluate(() => document.getElementById("barre-page-dossier").textContent.trim());
    page.touche = async (t, n = 1) => { for (; n > 0; n--) { await page.keyboard.press(t); await page.waitForTimeout(160); } };
    // Saisies et texte affiché, hors messages, étiquettes d'exemple et heures.
    page.etat = () => page.evaluate(() => {
      const s = document.createElement("style");
      s.textContent = "#message-bref, .pastille-heure, .cadre-dossier, .barre-page, .reprise-saisie { display: none !important; }"; document.head.appendChild(s);
      const t = document.querySelector("#contenu").innerText.replace(/\s+/g, ""); s.remove();
      return [MiniDossiers.instantane().texte, t];
    });
    page.pose = async (sel, v) => { await page.focus(sel); await page.keyboard.press("End"); await page.fill(sel, v); await page.keyboard.press("Tab"); await page.evaluate(() => document.activeElement.blur());   // une liste ouverte par Tab n'est pas un écart
      await page.waitForTimeout(220); };
    return page;
  };
  const ecart = (a, b) => { if (a[0] !== b[0]) return "saisies"; if (a[1] === b[1]) return ""; let i = 0; while (a[1][i] === b[1][i]) i++; return "affichage : « " + a[1].slice(Math.max(0, i - 40), i + 40) + " » / « " + b[1].slice(Math.max(0, i - 40), i + 40) + " »"; };
  const essais = OUTILS.map((u) => async () => {
    const p = await ouvre(u);
    const champs = await p.evaluate(() => [...document.querySelectorAll("#contenu input[id]")].filter((c) => c.getClientRects().length && !c.readOnly && !c.disabled && (!c.type || c.type === "text") && /^[\d\s ]+(,\d+)?$/.test(c.value)).slice(0, 3).map((c) => c.id));
    const textes = champs.length ? [] : await p.evaluate(() => [...document.querySelectorAll("#contenu input[id], #contenu textarea[id]")].filter((c) => c.getClientRects().length && !c.readOnly && !c.disabled && (!c.type || /^text/.test(c.type)) && !/\d\d\/\d\d/.test(c.value)).slice(0, 2).map((c) => c.id));
    const pas = [];
    await p.mouse.click(640, 5); pas.push(await p.etat());
    for (const id of champs.concat(textes)) { const v = champs.includes(id) ? String(parseInt((await p.inputValue("#" + id)).replace(/\D/g, "").slice(0, 3) || "1", 10) + 1) : "ESSAI"; await p.pose("#" + id, v); const e = await p.etat(); if (e[0] !== pas[pas.length - 1][0]) pas.push(e); }
    const bouton = await p.evaluate(() => { const b = [...document.querySelectorAll('#contenu [role=group] button[aria-pressed="false"], #contenu .bascule button[aria-pressed="false"]')].find((x) => x.getClientRects().length && !x.disabled && !/ACDCompta|Sage/.test(x.textContent)); if (b) b.click(); return !!b; });
    if (bouton) { await p.waitForTimeout(300); const e = await p.etat(); if (e[0] !== pas[pas.length - 1][0]) pas.push(e); }
    const n = pas.length - 1, manque = [];
    for (let i = n - 1; i >= 0; i--) { await p.touche("Control+z"); const d = ecart(await p.etat(), pas[i]); if (d) manque.push("retour " + i + " " + d); }
    for (let i = 1; i <= n; i++) { await p.touche("Control+y"); const d = ecart(await p.etat(), pas[i]); if (d) manque.push("rétabli " + i + " " + d); }
    verifie(u + " : " + n + " pas, retour et rétablissement à l'identique", [n > 0, manque], [true, []]);
    await p.context().close();
  }).concat([
    async () => {
      const p = await ouvre("interets-courus.html"), v = () => p.inputValue("#taux");
      await p.evaluate(() => MiniDossiers.remet([["a", "PEGASE CONSEIL", "1,11"], ["b", "MIRABELLE ENTREPRISE", "2,22"]].map((x) => ({ id: x[0], dossier: x[1], outil: "interets-courus.html", nomOutil: "Intérêts courus", libelle: "", champs: Object.assign(JSON.parse(MiniDossiers.instantane().texte)[0], { taux: x[2] }), etat: null, creeLe: "2026-12-01T09:00:00Z", modifieLe: "2026-12-01T09:00:00Z" }))));
      await p.va("interets-courus.html?fiche=a"); await p.pose("#taux", "1,20"); await p.pose("#taux", "1,30");
      const base = () => p.evaluate(async () => (await MiniDossiers.toutes()).map((f) => f.dossier + " " + f.champs.taux).sort());
      await p.touche("Control+z");
      verifie("50. Un pas en arrière, l'enregistrement reste ouvert et intact", [await v(), await p.titre(), await base()], ["1,20", "PEGASE CONSEIL", ["MIRABELLE ENTREPRISE 2,22", "PEGASE CONSEIL 1,11"]]);
      await p.evaluate(async () => MiniDossiers.ouvreFiche((await MiniDossiers.toutes()).find((f) => f.id === "b"))); await p.waitForTimeout(300);
      await p.touche("Control+z", 4); await p.touche("Control+y", 2);
      verifie("51. Autre dossier : rien ne passe de l'un à l'autre", [await v(), await p.titre()], ["2,22", "MIRABELLE ENTREPRISE"]);
      await p.focus("#taux"); await p.fill("#taux", ""); await p.keyboard.type("9"); await p.touche("Control+z");
      verifie("52. En cours de frappe : Ctrl+Z du navigateur, dans le champ", (await v()) !== "9", true);
      await p.context().close();
    },
    async () => {
      const p = await ouvre("interets-courus.html"), v = () => p.inputValue("#taux");
      await p.pose("#taux", "3,30"); await p.pose("#taux", "3,40");
      await p.keyboard.press("Control+s"); await p.fill("#dossier-nom", "PEGASE CONSEIL"); await p.keyboard.press("Enter"); await p.waitForTimeout(600);
      await p.touche("Control+z");
      verifie("53. Premier enregistrement : les pas restent, l'enregistrement aussi", [await v(), await p.titre(), await p.evaluate(async () => (await MiniDossiers.toutes())[0].champs.taux), await p.evaluate(() => MiniDossiers.saisieModifiee())], ["3,30", "PEGASE CONSEIL", "3,40", true]);
      await p.touche("Control+y");
      verifie("54. Rétabli : plus rien à sauvegarder", [await v(), await p.evaluate(() => MiniDossiers.saisieModifiee())], ["3,40", false]);
      await p.context().close();
    },
    async () => {
      const p = await ouvre("interets-courus.html"), v = () => p.inputValue("#taux"), nature = () => p.evaluate(() => [...document.querySelectorAll("#contenu .segments button")].find((b) => /terme/.test(b.textContent)).getAttribute("aria-pressed")), terme = () => p.click('#contenu .segments button:has-text("Compte à terme")', { delay: 10 });
      await p.evaluate(() => MiniDossiers.remet([["a", "PEGASE CONSEIL"], ["b", "MIRABELLE ENTREPRISE"]].map((x) => ({ id: x[0], dossier: x[1], outil: "fnp.html", nomOutil: "Calcul de FNP", libelle: "", champs: {}, etat: null, creeLe: "2026-12-01T09:00:00Z", modifieLe: "2026-12-01T09:00:00Z" }))));
      await p.focus("#taux"); await p.keyboard.press("End"); await p.keyboard.type("9"); await p.touche("Control+z"); await p.touche("Control+y");
      verifie("56. Frappe annulée puis rétablie dans le champ, par le navigateur", await v(), "4,009");
      await p.pose("#taux", "6,60"); await p.fill("#taux", "6,70"); await terme(); await p.waitForTimeout(250); await p.touche("Control+z");
      verifie("57. Saisie puis clic immédiat : deux pas", [await v(), await nature()], ["6,70", "false"]);
      await p.evaluate(() => MiniDossiers.ouvreClient("PEGASE CONSEIL")); await p.waitForTimeout(500); await p.mouse.click(640, 5); await terme(); await p.waitForTimeout(300); await p.touche("Control+z");
      verifie("58. Dossier ouvert, puis bascule : seule la bascule recule", [await p.titre(), await nature()], ["PEGASE CONSEIL — nouveau calcul", "false"]);
      await p.evaluate(() => MiniDossiers.ouvreClient("PEGASE CONSEIL"));
      verifie("59. Client déjà ouvert : rien ne bouge", await p.titre(), "PEGASE CONSEIL — nouveau calcul");
      await p.context().close();
    },
    async () => {
      const p = await ouvre("reprise-dossier.html"), met = (id, x) => p.evaluate(([id, x]) => { const s = document.getElementById(id); s.value = x; s.dispatchEvent(new Event("change", { bubbles: true })); }, [id, x]).then(() => p.waitForTimeout(200));
      await p.mouse.click(640, 5); const ca12 = await p.evaluate(() => [...document.querySelectorAll("#tva option")].find((o) => o.value !== document.getElementById("tva").value && o.value !== "franchise").value);
      await met("tva", ca12); await met("forme", "sci"); await met("forme", "sas"); await p.touche("Control+z"); await met("forme", "sas");
      verifie("60. Reprise de dossier : régime de TVA d'origine retrouvé après un retour", await p.inputValue("#tva"), ca12);
      await p.context().close();
    },
    async () => {
      const p = await ouvre("remuneration-dirigeant.html"), lu = () => p.evaluate(() => [...document.querySelectorAll("#cartesScenarios, #tModes, #tTns, #tSas")].map((x) => x.textContent).join("|")), an = async (a) => { await p.evaluate((a) => { const s = document.getElementById("annee"); s.value = a; s.dispatchEvent(new Event("change", { bubbles: true })); }, a); await p.waitForTimeout(500); };
      const a = await lu(); await an("2027"); const b = await lu(); await an("2026");
      verifie("61. Rémunération du dirigeant : l'année refait l'étude, dans les deux sens", [a !== b, await lu() === a], [true, true]);
      await p.context().close();
    },
    async () => {
      const p = await ouvre("interets-courus.html"), v = () => p.inputValue("#taux");
      await p.pose("#taux", "5,50"); await p.evaluate(() => document.getElementById("vider").click()); await p.waitForTimeout(400);
      const apres = await v(); await p.touche("Control+z"); const un = await v(); await p.touche("Control+z"); const deux = await v(); await p.touche("Control+y");
      verifie("55. « Vider », puis deux retours et un rétablissement", [apres, un, deux, await v()], ["", "5,50", "4,00", "5,50"]);
      await p.context().close();
    },
  ]);
  let i = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (i < essais.length) { const k = i++; await essais[k]().catch((x) => { ko++; console.log("ÉCHEC " + (OUTILS[k] || "essai") + " : " + x.message.split("\n")[0]); }); } }));
  verifie("Aucune erreur dans les pages", plantes, []);
  await nav.close();
  console.log(ko ? "\n" + ko + " échec(s)." : "\nTous les contrôles passent.");
  process.exit(ko ? 1 : 0);
})();
