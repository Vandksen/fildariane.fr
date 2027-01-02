// Contrôle dans la page d'Import banque : relevés fictifs de plusieurs banques, lignes de solde, sens, et contrôle par les soldes.
// Usage :   node scripts/controle-import-banque.js     Demande Node et Playwright.
"use strict";
const { chromium } = require("playwright"), fs = require("fs"), path = require("path");
const RACINE = path.join(__dirname, ".."), BASE = "http://controle.local/", TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
let ko = 0;
function verifie(nom, obtenu, attendu) {
  const a = JSON.stringify(obtenu), b = JSON.stringify(attendu);
  if (a !== b) ko++;
  console.log((a === b ? "ok    " : "ÉCHEC ") + nom + (a === b ? "" : " : " + a + ", attendu " + b));
}
(async () => {
  const nav = await chromium.launch(), plantes = [];
  const ouvre = async (nom) => {
    const ctx = await nav.newContext({ serviceWorkers: "block" }), page = await ctx.newPage();
    await ctx.route("**/*", (r) => {
      const f = path.join(RACINE, decodeURIComponent(new URL(r.request().url()).pathname));
      if (!r.request().url().startsWith(BASE) || !f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.abort();
      return r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || "application/octet-stream" });
    });
    await ctx.addInitScript(() => {
      sessionStorage.setItem("fil-ariane-chargement-vu", "1");
      localStorage.setItem("mini-outils-compte", JSON.stringify({ email: "essai@exemple.fr", id: "x", categorie: "gratuit", outils: ["regularisation-tva"] }));
    });
    page.on("pageerror", (e) => plantes.push(nom + " : " + e.message));
    await page.goto(BASE + nom + ".html", { waitUntil: "load" });
    await page.waitForFunction(() => window.MiniOutils && window.donneesExcel);
    await page.waitForTimeout(200);
    return page;
  };
  const pose = (p, v) => p.evaluate((v) => Object.keys(v).forEach((id) => {
    const e = document.getElementById(id); e.value = v[id];
    e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true }));
  }), v);
  const lit = (p, id) => p.evaluate((id) => { const e = document.getElementById(id); return e.hidden ? "(masqué)" : e.innerText.replace(/[\s\u00a0\u202f]+/g, " ").trim(); }, id);

  const p = await ouvre("import-banque");
  const colle = async (texte) => {
    await pose(p, { soldeDepart: "", soldeReleve: "", source: texte });
    return p.evaluate(() => { const d = window.donneesExcel(); return d ? d.ops.map((o) => [o.libelle, (o.entree - o.sortie) / 100]) : document.getElementById("colonnes-source") ? "question" : "rien"; });
  };
  const ATTENDU = [["LOYER", -1200], ["VIR A", 2500.5]];
  // 10. Relevés lus avec le bon sens.
  for (const [nom, texte] of [
    ["quatre colonnes sans titres", "02/12/2026\tLOYER\t1200,00\t\n04/12/2026\tVIR A\t\t2500,50"],
    ["solde daté, jour à deux chiffres", "Date;Libellé;Débit;Crédit\n30/11/2026;SOLDE AU 30/11/2026;;5000,00\n02/12/2026;LOYER;1200,00;\n04/12/2026;VIR A;;2500,50"],
    ["ancien et nouveau soldes, sans titres", "30/11/2026\tANCIEN SOLDE AU 30/11/2026\t\t5000,00\n02/12/2026\tLOYER\t1200,00\t\n04/12/2026\tVIR A\t\t2500,50\n31/12/2026\tNOUVEAU SOLDE AU 31/12/2026\t\t6300,50"],
    ["virgules et décimales au point", "Date,Libellé,Montant\n02/12/2026,LOYER,-1200.00\n04/12/2026,VIR A,2500.50"],
    ["titres anglais", "Date;Description;Amount\n2026-12-02;LOYER;-1200.00\n2026-12-04;VIR A;2500.50"],
    ["montant et sens", "Date\tLibellé\tMontant\tSens\n02/12/2026\tLOYER\t1200,00\tD\n04/12/2026\tVIR A\t2500,50\tC"],
    ["en-tête de compte et total", "Compte;FR76 FICTIF\n\nDate opération;Date valeur;Libellé;Débit;Crédit\n02/12/2026;02/12/2026;LOYER;1200,00;\n04/12/2026;04/12/2026;VIR A;;2500,50\nTOTAL;;;1200,00;2500,50"],
    ["type, signe plus et débit négatif", "Date de comptabilisation;Libelle simplifie;Type operation;Debit;Credit;Date de valeur\n02/12/2026;LOYER;Prelevement;-1200,00;;02/12/2026\n04/12/2026;VIR A;Virement;;+2500,50;04/12/2026"],
    ["dateOp, label, amount", "dateOp;dateVal;label;amount\n2026-12-02;2026-12-02;LOYER;-1200,00\n2026-12-04;2026-12-04;VIR A;2500,50"],
    ["barres verticales", "Date|Libellé|Débit|Crédit\n02/12/2026|LOYER|1200,00|\n04/12/2026|VIR A||2500,50"],
  ]) verifie("10. " + nom, await colle(texte), ATTENDU);

  // 20. Colonnes non reconnues : la question est posée, rien n'est calculé.
  for (const [nom, texte] of [
    ["montant signé sans titres", "02/12/2026\tLOYER\t-1200,00\n04/12/2026\tVIR A\t2500,50"],
    ["encaissements seuls, trois colonnes", "03/09/2026\tVIR client A\t3000,00\n04/09/2026\tVIR client B\t500,00"],
    ["colonne de solde", "03/09/2026\tVIR client A\t3000,00\t5000,00\n04/09/2026\tVIR client B\t500,00\t5500,00"],
    ["date de valeur en deuxième colonne", "02/12/2026\t02/12/2026\tLOYER\t1200,00\t\n04/12/2026\t04/12/2026\tVIR A\t\t2500,50"],
    ["titres incompris, points-virgules", "Jour;Motif;Valeur\n02/12/2026;LOYER;-1200,00\n04/12/2026;VIR A;2500,50"],
  ]) verifie("20. " + nom, [await colle(texte), await p.evaluate(() => document.getElementById("copier").disabled)], ["question", true]);
  const roles = (l) => p.evaluate((l) => { document.querySelectorAll("#colonnes-source select").forEach((s, i) => { s.value = l[i]; s.dispatchEvent(new Event("change", { bubbles: true })); }); document.querySelector("#colonnes-source button").click(); return window.donneesExcel() ? window.donneesExcel().ops.map((o) => [o.libelle, (o.entree - o.sortie) / 100]) : document.querySelector(".colonnes-erreur").textContent; }, l);
  verifie("20. réponse « Montant »", await roles(["date", "libelle", "montant"]), ATTENDU);
  await colle("02/12/2026\t02/12/2026\tLOYER\t1200,00\t\n04/12/2026\t04/12/2026\tVIR A\t\t2500,50");
  verifie("20. réponse « Débit » et « Crédit »", await roles(["date", "", "libelle", "debit", "credit"]), ATTENDU);
  await colle("02/12/2026\tLOYER\t-1200,00\n04/12/2026\tVIR A\t2500,50");
  verifie("20. montant oublié", await roles(["date", "libelle", ""]), "Indiquez la colonne du débit et celle du crédit, ou celle du montant.");

  // 30. Contrôle par les soldes.
  const T = "Date\tLibellé\tDébit\tCrédit\n", OPS = ["02/12/2026\tLOYER\t1200,00\t", "04/12/2026\tVIR A\t\t2500,50"], D = "30/11/2026\tSOLDE AU 30/11/2026\t\t5000,00", F = "31/12/2026\tSOLDE AU 31/12/2026\t\t6300,50";
  const verdict = async (texte, v) => { await colle(texte); if (v) await pose(p, v); return p.evaluate(() => [document.getElementById("verdictSoldes").dataset.etat || "", document.getElementById("soldeCalcule").textContent.replace(/[\u00a0\u202f]/g, " ")]); };
  verifie("30. soldes du collage", await verdict(T + [D].concat(OPS, F).join("\n")), ["juste", "6 300,50"]);
  verifie("30. relevé du plus récent au plus ancien", await verdict(T + [F, OPS[1], OPS[0], D].join("\n")), ["juste", "6 300,50"]);
  verifie("30. ligne oubliée", await verdict(T + [D, OPS[1], F].join("\n")), ["ecart", "7 500,50"]);
  verifie("30. sens inversé, l'opération est nommée", [await verdict(T + [D, "02/12/2026\tLOYER\t\t1200,00", OPS[1], F].join("\n")), /double de « LOYER »/.test(await lit(p, "verdictSoldes"))], [["ecart", "8 700,50"], true]);
  verifie("30. un seul solde : rien n'est vérifié", await verdict(T + [D].concat(OPS).join("\n")), ["", "6 300,50"]);
  verifie("30. soldes saisis, découvert", await verdict(T + OPS.join("\n"), { soldeDepart: "-2000,00", soldeReleve: "-699,50" }), ["juste", "-699,50"]);
  verifie("30. aucun solde", await verdict(T + OPS.join("\n")), ["", "—"]);
  verifie("Erreurs JavaScript", plantes, []);
  await nav.close();
  console.log(ko ? ko + " écart(s)." : "Import banque : contrôles réussis.");
  process.exit(ko ? 1 : 0);
})();
