// Contrôle dans la page de trois outils de TVA : TVA de l'année, récapitulatif des CA3 et régularisation de plusieurs
// biens. Collages et cases cochées que les moteurs seuls ne montrent pas.
// Usage :   node scripts/controle-pages-tva.js     Demande Node et Playwright.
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

  // 10. Régularisation, plusieurs biens : collage.
  const colle = (p, texte, rang) => p.evaluate(([t, i]) => {
    const d = new DataTransfer(); d.setData("text", t);
    document.querySelectorAll('#biens [data-k="nom"]')[i].dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true }));
  }, [texte, rang || 0]);
  const biens = async (avant) => { const p = await ouvre("regularisation-tva"); if (avant) await pose(p, avant); await pose(p, { nbBiens: "plusieurs" }); return p; };
  const nombre = (p) => p.evaluate(() => document.querySelectorAll("#biens .rt-bien").length);
  const ecriture = (p) => p.evaluate(() => (window.donneesExcel() || { ecritures: [] }).ecritures.reduce((t, e) => t + (e.debit || 0), 0));
  let p = await biens();
  await colle(p, "1 000\t15/03/2025");
  verifie("11. Collage sur le bien d'exemple : il est remplacé, écriture comprise", [await nombre(p), await lit(p, "montant"), await ecriture(p)], [1, "600 €", 60000]);
  await colle(p, "2 000\t15/03/2025");
  verifie("11. Second collage : les biens collés restent", [await nombre(p), await lit(p, "montant")], [2, "1 800 €"]);
  p = await biens();
  await p.locator('#biens [data-k="nom"]').fill("Four"); await colle(p, "1 000\t15/03/2025");
  verifie("11. Ligne d'exemple modifiée : elle reste", await nombre(p), 2);
  p = await biens({ base: "10000", dateAcq: "2025-03-15" });
  await colle(p, "1 000\t15/03/2025");
  verifie("11. Bien saisi avant de passer à plusieurs biens : il reste", await nombre(p), 2);
  p = await biens();
  await p.evaluate(() => document.getElementById("ajouterBien").click()); await colle(p, "1 000\t15/03/2025", 1);
  verifie("11. Collage sur la ligne ajoutée sous l'exemple : l'exemple part aussi", [await nombre(p), await lit(p, "montant")], [1, "600 €"]);

  const natures = (p) => p.evaluate(() => [...document.querySelectorAll("#biens .segments")].map((g) => ([...g.children].find((b) => b.getAttribute("aria-pressed") === "true") || { textContent: "" }).textContent));
  p = await biens();
  await colle(p, "Immobilier\t20/06/2019\t20 000");
  verifie("12. « Immobilier » : immeuble, 12 000 €", [await natures(p), await lit(p, "montant")], [["Immeuble"], "12 000 €"]);
  p = await biens();
  await colle(p, ["Local commercial", "Bâtiment", "Terrain", "Imm.", "Bien immobilier", "Matériel informatique", "Véhicules", "Mobilier", "Bien meuble"].map((n) => "Bien\t" + n + "\t20/06/2025\t1 000").join("\n"));
  verifie("12. Mots courants", await natures(p), ["Immeuble", "Immeuble", "Immeuble", "Immeuble", "Immeuble", "Meuble", "Meuble", "Meuble", "Meuble"]);
  p = await biens();
  await colle(p, "Lot A\tAgencement\t20/06/2019\t20 000");
  verifie("12. Nature non reconnue : rien de choisi, calcul bloqué", [await natures(p), await lit(p, "montant"), await p.evaluate(() => document.querySelector("#biens .rt-part").textContent), /Lot A : choisissez la nature/.test(await p.evaluate(() => document.body.innerText))], [[""], "—", "Nature à choisir", true]);
  const etat = await p.evaluate(() => { const e = MiniOutils.etatPage().lit(); MiniOutils.etatPage().ecrit(e); return e.biens[0].nature; });
  verifie("12. Dossier rouvert : la nature reste à choisir", [etat, await natures(p), await lit(p, "montant")], ["", [""], "—"]);
  await p.evaluate(() => document.querySelector("#biens .segments").lastChild.click());
  verifie("12. Nature choisie : 12 000 €", await lit(p, "montant"), "12 000 €");

  p = await biens();
  await colle(p, "Bien\tNature\tAcquis le\tTVA\t%\nFour\tMeuble\t15/03/2025\t1 000\t100 %");
  verifie("17. Titre de colonne « % » : pas de faux bien", [await nombre(p), await lit(p, "montant")], [1, "600 €"]);
  p = await biens();
  await colle(p, "Four\tMeuble\t15/03/2025\t0,50");
  verifie("17. Total arrondi à 0 € : le cadre CA3 le dit", [await lit(p, "montant"), await lit(p, "ca3"), await ecriture(p), /ligne 15/.test(await lit(p, "note"))], ["0 €", "Montant arrondi à 0 € : rien à porter sur la CA3.", 0, false]);
  await pose(p, { cas: "utilisation", coefNouveau: "50" });
  await colle(p, "Tour\tMeuble\t15/03/2025\t1 000\t0");
  verifie("17. Reversement arrondi à 0 € et complément : le complément s'affiche", [await lit(p, "sens"), await lit(p, "montant")], ["Complément de déduction", "300 €"]);

  // 20. TVA de l'année : comptes d'immobilisations.
  const compte = (comptes) => ["Date\tJournal\tCompte\tDébit\tCrédit"].concat(comptes.map((c, i) => "0" + (i + 1) + "/02/2026\tAC\t" + c[0] + "\t" + c[1] + "\t")).join("\n");
  const coche = (p, k) => p.evaluate((k) => [...document.querySelectorAll("#comptes input")].find((c) => c.getAttribute("data-compte") === k).click(), k);
  p = await ouvre("tva-annee");
  await pose(p, { source: compte([["445660", "1000,00"], ["445620", "300,00"], ["445621", "700,00"]]) });
  verifie("21. 44562 à part : « sans les immobilisations »", [await lit(p, "resultat"), /sans les immobilisations/.test(await lit(p, "liasse"))], ["1 000 €", true]);
  await coche(p, "445621");
  verifie("21. Un seul recoché : le total dit ce qu'il comprend, à l'écran et dans la note",
    [await lit(p, "resultat"), await lit(p, "liasse"), /sans les immobilisations/.test(await lit(p, "note")), /Dont 700,00 Euros de TVA sur immobilisations \(compte 445621\)/.test(await lit(p, "note"))],
    ["1 700 €", "Ce total comprend 700,00 € de TVA sur immobilisations (compte 445621). Décochez ce compte pour ne garder que les biens et services.", false, true]);
  const raison = () => p.evaluate(async () => { await MiniOutils.chargeExcel(); return JSON.stringify(MiniOutils.raisonnement()); });
  verifie("21. Un seul recoché : même phrase dans le raisonnement du classeur et du justificatif", (await raison()).includes("Ce total comprend 700,00 € de TVA sur immobilisations (compte 445621)."), true);
  await pose(p, { source: compte([["445660", "1000,00"], ["445 620", "300,00"], ["TVA 445620", "700,00"], ["44562100", "50,00"]]) });
  verifie("26. « 445 620 » et « TVA 445620 » : mis à part", [await lit(p, "resultat"), await lit(p, "alertes")], ["1 000 €", ""]);
  await pose(p, { source: compte([["445660", "1000,00"], ["Immobilisations", "300,00"]]) });
  verifie("26. Compte sans numéro 445 : compté, avec une alerte", [await lit(p, "resultat"), /« Immobilisations »/.test(await lit(p, "alertes"))], ["1 300 €", true]);

  // 30. Récapitulatif : remboursement partiel, la case verte dit le crédit reporté.
  p = await ouvre("recap-ca3");
  await p.evaluate(() => {
    const ca3 = (mois, l) => MoteurCA3.lire(["N° 3310-CA3", "Taxe sur la valeur ajoutée et taxes assimilées  Régime du réel normal", "Période d'imposition : " + mois, "Base hors taxe  Taxe due",
      "08  Taux normal 20 %  50 000  10 000", "16  Total de la TVA brute due (lignes 08 à 5B)  10 000"].concat(l), "essai.pdf")[0];
    MiniOutils.etatPage().ecrit([[
      ca3("Mars 2026", ["20  Autres biens et services  16 850", "23  Total TVA déductible (lignes 19 à 2C)  16 850", "25  Crédit de TVA (ligne 23 - ligne 16)  6 850", "26  Remboursement de crédit demandé  3 000", "27  Crédit de TVA à reporter  3 850"]),
      ca3("Avril 2026", ["20  Autres biens et services  2 000", "22  Report du crédit apparaissant ligne 27 de la précédente déclaration  3 850", "23  Total TVA déductible (lignes 19 à 2C)  5 850", "TD  TVA due (ligne 16 - ligne 23)  4 150", "28  TVA nette due (ligne TD - ligne X5)  4 150", "32  Total à payer  4 150"])], [], ""]);
  });
  const cases = await p.evaluate(() => [...document.querySelectorAll("#corpsRecap td.repris, #corpsRecap td.saut")].map((t) => t.className.replace(/.*(repris|saut)/, "$1") + " " + t.innerText.replace(/[\s\u00a0\u202f]+/g, " ").trim()));
  verifie("35. Remboursement partiel : la case dit le crédit reporté", cases, ["repris 6 850 dont 3 850 à reporter", "repris 3 850"]);
  verifie("35. Remboursement partiel : message", await lit(p, "creditsRecap"), "Crédit de mars 2026 repris sur la déclaration d'avril 2026 : 3 850 €, sur 6 850 € de crédit, le reste étant demandé en remboursement.");
  verifie("aucune erreur dans les pages", plantes, []);
  await nav.close();
  console.log(ko ? ko + " contrôle(s) en échec" : "Tous les contrôles passent.");
  process.exit(ko ? 1 : 0);
})();
