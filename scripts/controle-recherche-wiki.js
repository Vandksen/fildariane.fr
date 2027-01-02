// Contrôle de la recherche des fiches du wiki : avec l'accès, elles sortent par titre, par section et par texte ; sans accès,
// rien n'est demandé à la base. Fiches fictives : le contenu du wiki n'entre jamais dans le dépôt.
// Usage :   node scripts/controle-recherche-wiki.js [capture.png]     Demande Node et Playwright.
"use strict";
const { chromium } = require("playwright"), fs = require("fs"), path = require("path");
const RACINE = path.join(__dirname, ".."), BASE = "http://controle.local/", TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
let ko = 0;
function verifie(nom, vu, attendu) { const bon = JSON.stringify(vu) === JSON.stringify(attendu); if (!bon) ko++; console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : " + JSON.stringify(vu) + ", attendu " + JSON.stringify(attendu))); }
const INDEX = JSON.stringify([
  { p: "sci", t: "Sociétés civiles immobilières (SCI)", r: "Type d&#x27;activité", s: [["s1", "Présentation", "Texte fictif."], ["s2", "Le quitus d’essai", "Un mot rare : zygomatique."]] },
  { p: "essai-dext", t: "Dext — Divers &amp; essais", r: "Logiciels", s: [["", "", "Fiche sans section, avec un mirabellier."]] }
]);
(async () => {
  const nav = await chromium.launch();
  const ouvre = async (compte, nom, vue) => {
    const ctx = await nav.newContext({ serviceWorkers: "block", viewport: vue || { width: 1280, height: 860 }, deviceScaleFactor: 2 }), lus = { n: 0 }, page = await ctx.newPage();
    await ctx.route("**/*", (r) => {
      const u = new URL(r.request().url());
      if (/wiki_pages/.test(u.href) && /donnees-recherche/.test(u.href)) { lus.n++; return r.fulfill({ contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify([{ contenu: INDEX }]) }); }
      if (/wiki_pages/.test(u.href)) return r.fulfill({ contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify([{ contenu: '<!doctype html><section id="s2">Fiche fictive</section>' }]) });
      const f = path.join(RACINE, decodeURIComponent(u.pathname));
      if (!u.href.startsWith(BASE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.abort();
      return r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || "application/octet-stream" });
    });
    await ctx.addInitScript((c) => {
      sessionStorage.setItem("fil-ariane-chargement-vu", "1");
      if (c) localStorage.setItem("mini-outils-compte", JSON.stringify(Object.assign({ id: "x", email: "essai@exemple.fr", acces: "jeton", rafraichir: "r", expire: Math.floor(Date.now() / 1000) + 86400 }, c)));
    }, compte);
    page.on("pageerror", (e) => verifie(nom + " : erreur de page", e.message, ""));
    await page.goto(BASE + nom + ".html", { waitUntil: "load" });
    await page.waitForFunction(() => window.MiniOutils);
    await page.waitForTimeout(700);
    return { page, lus, ctx };
  };
  const cherche = async (page, texte) => {
    if (!await page.evaluate(() => { const d = document.getElementById("palette"); return !!d && d.open; })) { await page.keyboard.press("Control+k"); await page.waitForTimeout(600); }
    await page.fill("#palette input", texte);
    return page.evaluate(() => {
      const r = { groupes: [], wiki: [] }; let g = "";
      document.querySelectorAll("#palette-liste > *").forEach((e) => {
        if (e.className === "palette-titre") { g = e.textContent; r.groupes.push(g); } else if (g === "Wiki") r.wiki.push([e.querySelector("span").textContent, e.querySelector("small").textContent, e.getAttribute("href")]);
      });
      r.fiches = [...document.querySelectorAll("#palette-liste a")].filter((a) => /^wiki\.html#/.test(a.getAttribute("href"))).length;
      return r;
    });
  };
  const SCI = "Sociétés civiles immobilières (SCI)";
  const avec = async () => {
    const { page, lus, ctx } = await ouvre({ outils: ["wiki"] }, "extournes");
    verifie("l'index n'est pas lu avant la recherche", lus.n, 0);
    let r = await cherche(page, "soci");
    if (process.argv[2]) await page.screenshot({ path: process.argv[2] });
    verifie("« soci » : la fiche passe devant les outils", r.groupes.slice(0, 2), ["Wiki", "Outils et pages"]);
    verifie("« soci » : titre, rubrique et adresse", r.wiki, [[SCI, "Type d'activité", "wiki.html#sci"]]);
    verifie("« soci » : pas de doublon avec l'entrée du menu", r.fiches, 1);
    verifie("section trouvée par son titre, apostrophe droite", (await cherche(page, "quitus d'essai")).wiki, [[SCI, "Le quitus d’essai", "wiki.html#sci~s2"]]);
    verifie("section trouvée par son texte", (await cherche(page, "ZYGOMATIQUE")).wiki, [[SCI, "Le quitus d’essai", "wiki.html#sci~s2"]]);
    verifie("fiche sans section, caractères décodés", (await cherche(page, "mirabellier")).wiki, [["Dext — Divers & essais", "Logiciels", "wiki.html#essai-dext"]]);
    verifie("outil nommé : il reste devant le wiki", (await cherche(page, "extournes")).groupes[0], "Outils et pages");
    verifie("page du menu absente de l'index : elle reste trouvée", (await cherche(page, "formation sci")).fiches, 1);
    verifie("une seule lettre : pas de wiki", (await cherche(page, "s")).wiki, []);
    await cherche(page, "zygomatique");
    await Promise.all([page.waitForURL(/wiki\.html#sci~s2$/), page.keyboard.press("Enter")]);
    verifie("Entrée ouvre la fiche à sa section", page.url(), BASE + "wiki.html#sci~s2");
    verifie("index lu une fois pour la page", lus.n, 1);
    await ctx.close();
  };
  const sans = async (nom, compte) => {
    const { page, lus, ctx } = await ouvre(compte, "extournes");
    verifie(nom + " : aucun groupe Wiki", (await cherche(page, "zygomatique")).wiki, []);
    verifie(nom + " : rien n'est demandé", lus.n, 0);
    await ctx.close();
  };
  const admin = async () => {
    const { page, ctx } = await ouvre({ admin: true, outils: [] }, "extournes");
    verifie("administrateur : fiches trouvées", (await cherche(page, "zygomatique")).wiki.length, 1);
    await ctx.close();
  };
  const accueil = async () => {
    const { page, ctx } = await ouvre({ outils: ["wiki"] }, "index");
    if (await page.locator("#recherche-accueil").isVisible()) {
      await page.focus("#recherche-accueil"); await page.waitForTimeout(600); await page.fill("#recherche-accueil", "zygomatique");
      verifie("accueil : fiche trouvée", await page.evaluate(() => [...document.querySelectorAll("#resultats-accueil a")].map((a) => a.getAttribute("href"))), ["wiki.html#sci~s2"]);
    } else console.log("accueil : champ non affiché");
    await ctx.close();
  };
  const telephone = async () => {
    const { page, ctx } = await ouvre({ outils: ["wiki"] }, "extournes", { width: 390, height: 800 });
    await page.keyboard.press("Control+k"); await page.waitForTimeout(600); await page.fill("#recherche-menu", "zygomatique");
    verifie("téléphone : fiche dans les résultats du menu", await page.evaluate(() => [...document.querySelectorAll("#resultats-bandeau a")].map((a) => a.getAttribute("href"))), ["wiki.html#sci~s2"]);
    await ctx.close();
  };
  await Promise.all([avec(), sans("sans compte", null), sans("compte sans l'accès", { outils: ["minotaure"] }), sans("compte bloqué", { outils: ["wiki"], bloque: true }), admin(), accueil(), telephone()]);
  await nav.close();
  console.log(ko ? ko + " contrôle(s) en échec" : "Recherche du wiki : contrôle réussi.");
  process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
