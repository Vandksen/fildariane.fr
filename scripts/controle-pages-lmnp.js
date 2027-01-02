// Contrôle de la page LMNP dans un navigateur : changer d'année ne perd ni ne mélange aucune saisie, et une vente sort du résultat.
// Montants attendus calculés à la main. Données fictives.
// Usage : node scripts/controle-pages-lmnp.js     Demande Node et Playwright.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path"), http = require("http"), RACINE = path.join(__dirname, "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".woff2": "font/woff2" };
// Loyers 12 000 − copropriété 3 000 − intérêts 2 000 : limite 7 000. Dotation 9 000 : 2 000 non déductibles. Honoraires 600 : déficit 600.
const SOLDES = [["706000", "Loyers", -12000], ["614000", "Copropriété", 3000], ["622610", "Honoraires comptables", 600], ["661100", "Intérêts d'emprunt", 2000], ["681120", "Dotations", 9000]];
const VENTE = [["675200", "Valeur comptable des biens cédés", 1000], ["775200", "Produits des cessions", -5000]];
const balance = (date, plus = []) => "Compte\tIntitulé\tSolde " + date + "\n" + SOLDES.concat(plus).map((l) => l[0] + "\t" + l[1] + "\t" + l[2] + ",00").join("\n");
function fec(an) {
  const t = ["JournalCode", "JournalLib", "EcritureNum", "EcritureDate", "CompteNum", "CompteLib", "CompAuxNum", "CompAuxLib", "PieceRef", "PieceDate", "EcritureLib", "Debit", "Credit", "EcritureLet", "DateLet", "ValidDate", "Montantdevise", "Idevise"].join("\t");
  const ligne = (j, n, c, l, m) => ["OD", "Divers", n, an + j, c, l, "", "", "P" + n, an + j, l, m > 0 ? m + ",00" : "0,00", m < 0 ? -m + ",00" : "0,00", "", "", an + j, "", ""].join("\t");
  const banque = -SOLDES.reduce((s, l) => s + l[2], 0), lignes = [];
  ["0101", "1231"].forEach((j, k) => SOLDES.concat([["512000", "Banque", banque]]).forEach((l) => lignes.push(ligne(j, k + 1, l[0], l[1], l[2] / 2))));
  return { name: "123456789FEC" + an + "1231.txt", mimeType: "text/plain", buffer: Buffer.from([t].concat(lignes).join("\n"), "latin1") };
}
(async () => {
  const serveur = http.createServer((q, r) => {
    const f = path.join(RACINE, decodeURIComponent(q.url.split("?")[0]));
    if (!f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
  }).listen(0);
  await new Promise((ok) => serveur.once("listening", ok));
  const base = "http://localhost:" + serveur.address().port + "/", nav = await chromium.launch();
  let ko = 0;
  const essai = async (nom, faire) => {
    const ctx = await nav.newContext({ serviceWorkers: "block" }), p = await ctx.newPage(), fautes = [];
    p.on("pageerror", (e) => fautes.push(e.message));
    await p.route((u) => !u.href.startsWith(base) && !/^(data|blob):/.test(u.href), (r) => r.abort());
    const verifie = (quoi, obtenu, attendu) => { const bon = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!bon) ko++; console.log((bon ? "ok    " : "ÉCHEC ") + nom + ", " + quoi + (bon ? "" : " : obtenu " + JSON.stringify(obtenu) + ", attendu " + JSON.stringify(attendu))); };
    try {
      await p.goto(base + "lmnp.html"); await p.waitForFunction(() => window.MiniOutils); await p.waitForTimeout(200);
      await faire(p, verifie);
    } catch (e) { fautes.push(e.message.split("\n")[0]); }
    verifie("aucune erreur", fautes, []);
    await ctx.close();
  };
  const colle = async (p, t) => { await p.evaluate((t) => { const z = document.getElementById("balance"); z.value = t; z.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" })); }, t); await p.waitForTimeout(150); };
  const saisit = async (p, id, v) => { await p.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]); await p.waitForTimeout(50); };
  // Suivi : [clôture, antérieurs au début, résultat fiscal], un exercice gardé plus tard n'a que sa date.
  const suivi = (p) => p.evaluate(() => [...document.querySelectorAll("#suivi tr")].map((tr) => { const c = [...tr.cells].map((x) => x.innerText.replace(/[\s€]/g, "")); return c.length > 2 ? [c[0], c[1], c[7]] : [c[0]]; }));
  const alerte = (p, t) => p.evaluate((t) => document.getElementById("alertes").textContent.includes(t), t);
  try {
    await Promise.all([
      essai("Report", async (p, v) => {
        await colle(p, balance("31/12/2025")); await saisit(p, "stock", "4000");
        await colle(p, balance("31/12/2026"));
        v("2026 suit 2025", await suivi(p), [["31/12/2025", "4000,00", "-600,00"], ["31/12/2026", "6000,00", "-600,00"]]);
        await colle(p, balance("31/12/2028"));
        v("2028 n'hérite pas par-dessus un trou", (await suivi(p))[2], ["31/12/2028", "0,00", "-600,00"]);
        v("le trou est dit", await alerte(p, "Période manquante entre le 31/12/2026 et l'exercice 2028"), true);
      }),
      essai("Année blanche", async (p, v) => {
        await colle(p, balance("31/12/2025")); await saisit(p, "stock", "4000"); await p.evaluate(() => document.getElementById("suivant").click()); await p.waitForTimeout(150);
        await colle(p, balance("31/12/2025"));
        v("2025 recollé : une seule ligne, mêmes antérieurs", await suivi(p), [["31/12/2025", "4000,00", "-600,00"]]);
      }),
      essai("Antérieurs vides", async (p, v) => {
        await colle(p, balance("31/12/2025")); await saisit(p, "autresRevenus", "30000"); await colle(p, balance("31/12/2026"));
        v("2025 mis de côté", await alerte(p, "Exercice 2025 mis de côté"), true);
        await p.evaluate(() => document.getElementById("rouvrir").click()); await p.waitForTimeout(150);
        v("2025 rouvert avec ses saisies", await p.evaluate(() => document.getElementById("autresRevenus").value), "30000");
      }),
      essai("Vente", async (p, v) => {
        await colle(p, balance("31/12/2025", VENTE)); await saisit(p, "stock", "0");
        v("hors du résultat", await suivi(p), [["31/12/2025", "0,00", "-600,00"]]);
        await colle(p, balance("31/12/2026", [["775200", "Divers", -900]]));
        await p.evaluate(() => { const s = [...document.querySelectorAll("#comptes select")].find((x) => x.getAttribute("aria-label").includes("775200")); s.value = "hors"; s.dispatchEvent(new Event("change", { bubbles: true })); }); await p.waitForTimeout(100);
        v("classer 2026 ne change pas 2025", await suivi(p), [["31/12/2025", "0,00", "-600,00"], ["31/12/2026", "2000,00", "300,00"]]);
      }),
      essai("Comptabilité ouverte", async (p, v) => {
        await p.setInputFiles("#compta-fichier", [fec(2025), fec(2026)]); await p.waitForFunction(() => window.MiniOutils.comptaOuverte() && /706000/.test(document.getElementById("balance").value), null, { timeout: 15000 });
        const annee = async (a) => { await p.evaluate((a) => { const M = window.MiniOutils, c = M.comptaOuverte(); M.chargeExerciceCompta(c.exercices.findIndex((x) => Math.floor(x.fin / 10000) === a)); }, a); await p.waitForFunction((a) => document.getElementById("cloture").value.includes(a), String(a), { timeout: 15000 }); await p.waitForTimeout(300); };
        await annee(2025); await saisit(p, "stock", "4000"); await saisit(p, "loyers", "15555"); await annee(2026); await annee(2025);
        v("montant corrigé gardé", await p.evaluate(() => [document.getElementById("loyers").value, document.getElementById("stock").value]), ["15555", "4000"]);
      })
    ]);
  } finally { await nav.close(); serveur.close(); }
  console.log(ko ? ko + " contrôle(s) en échec." : "Tout est juste.");
  process.exitCode = ko ? 1 : 0;
})();
