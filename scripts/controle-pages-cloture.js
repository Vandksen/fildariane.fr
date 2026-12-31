// Contrôle dans la page de quatre outils de clôture : décomposition d'un immeuble, reprise des subventions,
// revalorisation de loyer et juridique annuel. Cas limites que les moteurs seuls ne montrent pas.
// Usage :   node scripts/controle-pages-cloture.js     Demande Node et Playwright.
"use strict";
const { chromium } = require("playwright"), fs = require("fs"), path = require("path"), http = require("http");
const RACINE = path.join(__dirname, ".."), TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
let ko = 0;
function verifie(nom, bon, vu) { if (!bon) ko++; console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : " + JSON.stringify(vu))); }
// Collage de loyers mensuels de 2 500 € : [année, premier mois, dernier mois] et jours particuliers { "2024-10": "03" }.
function loyers(periodes, jours) {
  const l = ["Date\tJnl\tPièce\tLibellé\tDébit\tCrédit"];
  periodes.forEach(([a, m1, m2]) => { for (let m = m1; m <= m2; m++) { const mm = String(m).padStart(2, "0"); l.push(((jours || {})[a + "-" + mm] || "01") + "/" + mm + "/" + a + "\tAC\tBail\tLoyer " + a + "." + mm + "\t2 500,00\t0,00"); } });
  return l.join("\n");
}

(async () => {
  const serveur = http.createServer((q, r) => {
    const f = path.join(RACINE, decodeURIComponent(q.url.split("?")[0]));
    if (!f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
  }).listen(0);
  await new Promise((ok) => serveur.once("listening", ok));
  const base = "http://localhost:" + serveur.address().port + "/", nav = await chromium.launch();
  const ouvre = async (nom, fait) => {
    const ctx = await nav.newContext({ serviceWorkers: "block" }), page = await ctx.newPage(), plantes = [];
    await page.route((u) => !u.href.startsWith(base) && !/^(data|blob):/.test(u.href), (r) => r.abort());
    await ctx.addInitScript(() => sessionStorage.setItem("fil-ariane-chargement-vu", "1"));
    page.on("pageerror", (e) => plantes.push(e.message));
    await page.goto(base + nom + ".html", { waitUntil: "load" });
    await page.waitForFunction(() => window.MiniOutils);
    await page.waitForTimeout(200);
    const pose = (v) => page.evaluate((v) => Object.keys(v).forEach((id) => {
      const e = document.getElementById(id); e.value = v[id];
      e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true }));
    }), v);
    const lit = () => page.evaluate(() => {
      const t = (id) => (document.getElementById(id) || { textContent: "" }).textContent.replace(/[\u00a0\u202f]/g, " ");
      return { note: t("note"), resultat: t("resultat"), alertes: t("alertes"), vide: t("vide"), plan: t("plan"), aide: t("aideEcriture"), fiches: t("immoLignes"), refus: t("immoVide"),
        lignes: [...document.querySelectorAll("#lignes tr")].map((l) => [...l.children].map((c) => c.textContent).join("|")), copie: !document.getElementById("copier").disabled };
    });
    await fait({ page, pose, lit, coche: (k) => page.evaluate((k) => document.querySelectorAll("#detail input")[k].click(), k) });
    verifie(nom + " : aucune erreur de page", !plantes.length, plantes);
    await ctx.close();
  };
  let r;

  await ouvre("decomposition-immeuble", async (p) => {
    await p.pose({ service: "2026-09-01" }); r = await p.lit();
    verifie("Immeuble : amortissement dès la mise en service", (r.fiches.match(/dès le 01\/09\/2026/g) || []).length === 4, r.fiches);
    await p.pose({ service: "2026-04-01" }); r = await p.lit();
    verifie("Immeuble : mise en service avant l'achat refusée", !r.fiches && /ne peut pas précéder/.test(r.refus), r);
  });

  await ouvre("subventions", async (p) => {
    await p.pose({ sortie: "2026-06-30" }); r = await p.lit();
    verifie("Subvention : sortie dès le premier exercice, 90 jours et 600,00 dans la note", /: 90 jours sur 360, dotation 1\.500,00 Euros, reprise 600,00 Euros/.test(r.note) && /solde de 23\.400,00/.test(r.note), r.note);
    await p.pose({ cloture: "2036-12-31", sortie: "2036-06-30" }); r = await p.lit();
    verifie("Subvention : sortie sans solde, ni alerte ni note ni ligne de solde", !/est repris sur l'exercice|§ 130/.test(r.alertes) && !/puis solde|§ 130/.test(r.note) && !/Solde/.test(r.plan) && r.lignes.length === 4, r);
  });

  await ouvre("revalorisation-loyer", async (p) => {
    // Octobre 2024 daté du 3 et coché : octobre 2023, daté du 1er, ouvre bien la révision d'avant.
    await p.pose({ source: loyers([[2023, 10, 12], [2024, 1, 12]], { "2024-10": "03" }), retard: "2" }); await p.coche(12); r = await p.lit();
    verifie("Loyer : révisions comparées au mois, 2 772,51 €", r.resultat === "2 772,51 €", r.resultat);
    verifie("Loyer : part des exercices passés signalée, 494,94 €", /494,94 € portent sur des loyers d'avant le 01\/01\/2024/.test(r.alertes), r.alertes);
    verifie("Loyer : limite de cinq ans à vérifier", /cinq ans/.test(r.alertes), r.alertes);
    verifie("Loyer : collage complet, rien d'oublié à signaler", !/Le collage commence/.test(r.alertes), r.alertes);
    await p.pose({ source: loyers([[2026, 1, 12]]), retard: "1" }); await p.coche(9); r = await p.lit();
    verifie("Loyer : cas simple inchangé, 19,20 € sans rappel", r.resultat === "19,20 €" && !/cinq ans|loyers d'avant/.test(r.alertes), r);
  });

  await ouvre("juridique-annuel", async (p) => {
    const vider = async () => { await p.pose({ cptBenefice: "", cptPerte: "", cptRanCrediteur: "", cptRanDebiteur: "", cptLegale: "", cptAutres: "", cptDividendes: "" }); };
    await p.page.evaluate(() => document.getElementById("exemple").click()); await p.page.waitForTimeout(200);
    const avant = (await p.lit()).lignes; await vider(); r = await p.lit();
    verifie("Juridique : comptes vides, comptes par défaut repris", avant.length === 6 && r.copie && r.lignes.join() === avant.join(), r);
    verifie("Juridique : acomptes sur dividendes signalés", /acomptes? sur dividendes/i.test(r.aide), r.aide);
    await p.pose({ cptLegale: "10x" }); r = await p.lit();
    verifie("Juridique : compte illisible, copie bloquée", !r.copie && !r.lignes.length, r);
    await p.pose({ cptLegale: "", dotLegale: "100" }); r = await p.lit();
    verifie("Juridique : contrôle bloquant, copie bloquée", !r.copie && /bloquée/.test(r.vide), r);
  });

  await nav.close(); serveur.close();
  console.log(ko ? ko + " contrôle(s) en échec." : "Tous les contrôles sont bons.");
  process.exit(ko ? 1 : 0);
})();
