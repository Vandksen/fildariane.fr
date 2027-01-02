// Contrôle dans la page des Conventions réglementées : parcours complet, documents, comptabilité déposée, exercice
// suivant, recherche, saisie sans comptabilité, reprise d'un dossier et ouverture du Navigateur.
// Usage :   node scripts/controle-page-conventions.js     Demande Node, Playwright, pdftotext et unzip.
"use strict";
const { chromium } = require("playwright"), fs = require("fs"), path = require("path"), http = require("http"), os = require("os"), { execFileSync } = require("child_process");
const RACINE = path.join(__dirname, ".."), TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
let ko = 0;
function verifie(nom, bon, vu) { if (!bon) ko++; console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : " + JSON.stringify(vu))); }
const TITRES = "JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise";
function fec(an, siren) {
  const l = [TITRES]; let n = 0;
  const e = (jnl, mj, lib, cs) => { n++; cs.forEach((c) => l.push([jnl, jnl, n, an + mj, c[0], c[1], c[4] || "", c[5] || "", "P" + n, an + mj, lib, c[2] || 0, c[3] || 0, "", "", an + mj, "", ""].join("\t"))); };
  e("AN", "0101", "A nouveau", [["512000", "Banque", 1000], ["101000", "Capital", 0, 1000]]);
  for (let m = 1; m <= 12; m++) {
    const d = String(m).padStart(2, "0");
    e("ACH", d + "01", "LOYER " + d, [["613200", "Locations", 1000], ["445660", "TVA", 200], ["401000", "Fournisseurs", 0, 1200, "FPORT", "SCI DU PORT"]]);
    e("ACH", d + "15", "ASSISTANCE " + d, [["622600", "Honoraires", 100], ["401000", "Fournisseurs", 0, 100, m % 2 ? "FA" : "FB", m % 2 ? "ALPHA CONSEIL" : "BETA CONSEIL"]]);
  }
  e("ACH", "0620", "ENTRETIEN JARDIN", [["615000", "Entretien", 300], ["401000", "Fournisseurs", 0, 300, "FJ", "JARDINS DU SUD"]]);
  e("CL", "1231", "FIN", [["606000", "Achats", 10], ["512000", "Banque", 0, 10]]);
  return { name: siren + "FEC" + an + "1231.txt", mimeType: "text/plain", buffer: Buffer.from(l.join("\n"), "utf8") };
}

(async () => {
  const serveur = http.createServer((q, r) => {
    const f = path.join(RACINE, decodeURIComponent(q.url.split("?")[0]));
    if (!f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
  }).listen(0);
  await new Promise((ok) => serveur.once("listening", ok));
  const base = "http://localhost:" + serveur.address().port + "/", nav = await chromium.launch(), temp = fs.mkdtempSync(path.join(os.tmpdir(), "conv-"));
  const ctx = await nav.newContext({ serviceWorkers: "block", acceptDownloads: true }), plantes = [];
  ctx.on("page", (p) => p.on("pageerror", (e) => plantes.push(e.message)));
  await ctx.route((u) => !u.href.startsWith(base) && !/^(data|blob):/.test(u.href), (r) => r.abort());
  await ctx.addInitScript(() => { try { sessionStorage.setItem("fil-ariane-chargement-vu", "1"); } catch (e) {} });
  const page = await ctx.newPage(), va = (n) => page.click("#onglets button:nth-child(" + n + ")"), txt = (s) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.textContent.replace(/[\u00a0\u202f]/g, " ")).join("|"), s);
  const E = () => page.evaluate(() => window.donneesExcel()), q = (i, v) => page.click('#cadreTri [data-f="q' + i + v + '"]');
  const op = async (mot) => { await page.evaluate((m) => [...document.querySelectorAll("#cadreListe .cv-ligne")].filter((b) => b.textContent.includes(m))[0].click(), mot); };
  const charge = async (f, id) => { await page.setInputFiles(id || "#fichier", f); await page.waitForFunction(() => !/en cours/.test(document.getElementById("etatLecture").textContent) && !document.querySelector(".lecteur-depot.occupe")); await page.waitForTimeout(150); };
  const telecharge = async (sel, nom) => { const [t] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.click(sel)]); const f = path.join(temp, nom); await t.saveAs(f); return f; };
  await page.goto(base + "conventions-reglementees.html", { waitUntil: "load" });
  await page.waitForFunction(() => window.MiniOutils && window.donneesExcel);
  await page.waitForTimeout(2500);
  const refus = page.getByRole("button", { name: "Refuser" }); if (await refus.count()) await refus.first().click();

  // ---- 10. L'exemple, du tri aux documents
  let e = await E();
  verifie("11. exemple : 8 opérations, 4 à trancher, documents fermés", e.ops.length === 8 && e.nb.trancher === 4 && await page.isDisabled("#word") && await page.isDisabled("#pdfRapport"), e.nb);
  const ecarts = await page.evaluate(() => [...document.querySelectorAll("#cadreOperations .a-piste")].filter((b) => { const l = b.pisteCalcul.lignes; if (!l) return false; const s = l.slice(0, -1).reduce((t, x) => t + (x[0] === "−" ? -x[2] : x[2]), 0), v = window.MiniOutils.affiche(l[l.length - 1][2]); return s !== l[l.length - 1][2] || v !== b.textContent; }).map((b) => b.textContent));
  verifie("12. pistes : chaque calcul tombe sur le montant affiché", !ecarts.length, ecarts);
  await va(3);
  await op("Prestations"); await q(3, "n");
  await op("Rémunération"); await q(2, "o");
  await op("Ventes"); await q(4, "o");
  await op("Bénéficiaire"); await q(0, "n");
  e = await E();
  verifie("13. quatre réponses : réglementée, hors procédure, libre, hors champ", e.nb.reglementee === 5 && e.nb.hors === 1 && e.nb.libre === 1 && e.nb.champ === 1, e.nb);
  verifie("14. motifs et questions manquent encore", !e.complet && /2 motifs/.test(e.bloque.join()) && /4 questions/.test(e.bloque.join()), e.bloque);
  await op("Ventes"); await page.fill('[data-f="motif"]', "Prix affichés");
  await op("Rémunération"); await page.fill('[data-f="motif"]', "Assemblée du 30 juin 2025");
  await va(2);
  for (let i = 0; i < 4; i++) await page.click('[data-f="oubli' + i + 'n"]');
  await va(4);
  e = await E();
  verifie("15. tri complet : documents ouverts", e.complet && await page.isEnabled("#word") && await page.isEnabled("#copierLignes"), e.bloque);
  const pdf = await telecharge("#pdfRapport", "r.pdf"), lu = execFileSync("pdftotext", ["-layout", pdf, "-"]).toString().replace(/\s+/g, " ");
  verifie("16. PDF du rapport : texte entier, sans marque ni pièce jointe", /RAPPORT SPÉCIAL DE LA GÉRANCE/.test(lu) && /18 000 euros hors taxes/.test(lu) && /9 600 euros/.test(lu) && !/Ariane/i.test(lu) && !/640 euros|Prix affichés/.test(lu) && !fs.readFileSync(pdf).includes("EmbeddedFile"), lu.slice(0, 300));
  const doc = execFileSync("unzip", ["-p", await telecharge("#word", "r.docx"), "word/document.xml"]).toString();
  verifie("17. Word : mêmes conventions, sans marque", /18 000/.test(doc) && /MARCHAL CONSEIL/.test(doc) && !/Ariane/i.test(doc), doc.length);
  const fi = await telecharge("#pdf", "f.pdf");
  verifie("18. fiche interne : motifs présents, contenu de l'outil joint", /Prix affichés/.test(execFileSync("pdftotext", ["-layout", fi, "-"]).toString()) && fs.readFileSync(fi).includes("fil-ariane.ariane"), "");

  // ---- 20. Dossier enregistré puis rouvert
  const avant = JSON.stringify(await E());
  await page.evaluate(() => { const o = window.MiniOutils.etatPage(), s = o.lit(); o.ecrit({}); window.__vide = window.donneesExcel(); o.ecrit(JSON.parse(JSON.stringify(s))); });
  verifie("21. dossier rouvert : même contenu", JSON.stringify(await E()) === avant, "");

  const repris = await page.evaluate(() => {
    const o = window.MiniOutils.etatPage(), n = JSON.parse(JSON.stringify(o.lit())), t = n.auto.filter((x) => x.nature === "loyer" && x.personne)[0].cle;
    const a = { exemple: false, personnes: n.personnes, ops: n.auto.map((x) => { const y = Object.assign({}, x); delete y.avantMois; delete y.courantAvant; return y; }), manuelles: [], reponses: n.reponses, textes: { [t]: "Bail réécrit." }, motifs: n.motifs, attrib: {}, relire: { [t]: true }, oubli: n.oubli, lu: true, avecN1: true, nom: "x.txt", siren: n.siren, debut: n.ex.debut, fin: n.ex.fin, suivant: 5 };
    document.getElementById("societe").value = "ANCIEN NOM"; o.ecrit(a);
    const d = window.donneesExcel(), r = { nom: document.getElementById("dossier").value, nb: d.nb, complet: d.complet, texte: d.ops.some((x) => x.texte === "Bail réécrit."), relire: o.lit().bases[t] };
    o.ecrit(n); return r;
  });
  verifie("22. dossier de la première version de l'outil : classement, nom et phrase gardés", repris.nom === "ANCIEN NOM" && repris.complet && repris.nb.reglementee === 5 && repris.texte && repris.relire === "", repris);

  // ---- 30. Une comptabilité remplace l'exemple
  await charge(fec("2025", "552100554"));
  e = await E();
  verifie("31. l'exemple est parti : aucune personne, comptes sensibles relevés", !e.exemple && !e.personnes.length && e.ops.map((o) => o.nature + " " + o.montant).join() === "Loyers 1200000,Prestations et honoraires 120000" && await page.inputValue("#cloture") === "31/12/2025" && !(await page.inputValue("#capital")), e.ops);
  await va(1);
  await page.click('[data-f="+a"]');
  await page.keyboard.type("Jean MARIN"); await page.keyboard.press("Tab");
  await page.selectOption('.cv-personne [data-f$="role"]', "da");
  await va(3); await op("Loyers");
  await page.click('[data-f="tiers0"]');
  e = await E();
  verifie("32. tiers ajouté aux personnes : il a sa ligne", e.ops.some((o) => o.personne === "SCI DU PORT" && o.montant === 1200000 && o.classe === "À trancher"), e.ops);
  await va(1);
  await page.selectOption('.cv-personne:nth-of-type(3) [data-f$="lien"]', { label: "Jean MARIN" });
  e = await E();
  verifie("33. société liée au gérant : réglementée", e.ops[0].classe === "Réglementée", e.ops[0]);
  await va(3); await op("Prestations");
  verifie("34. compte à deux bénéficiaires : aucune attribution en bloc", await page.locator('#cadreTri [data-f="qui"]').count() === 0 && /ALPHA CONSEIL/.test(await txt("#cadreTri")) && /BETA CONSEIL/.test(await txt("#cadreTri")), "");
  await q(0, "n");
  await op("Loyers"); await page.fill('[data-f="texte"]', "Bail commercial de neuf ans avec la SCI DU PORT : 12 000 euros.");

  // ---- 40. Recherche libre
  await va(2);
  await page.fill('[data-f="cherche"]', "jardins"); await page.press('[data-f="cherche"]', "Enter");
  verifie("41. le tiers cherché ramène la charge de son écriture", /ENTRETIEN JARDIN/.test(await txt(".cv-trouve")) && /615000/.test(await txt(".cv-trouve")), await txt(".cv-trouve"));
  await page.check('.cv-trouve input[type="checkbox"]'); await page.click('[data-f="retenir"]');
  e = await E();
  verifie("42. écriture retenue : une convention du même montant", e.ops.some((o) => o.lignes === 1 && o.montant === 30000), e.ops);
  await page.click('[data-f="supprime"]');
  await va(2); await page.fill('[data-f="cherche"]', "loyer 03"); await page.press('[data-f="cherche"]', "Enter");
  verifie("43. écriture déjà relevée : pas comptée deux fois", /Déjà : SCI DU PORT/.test(await txt(".cv-trouve")) && !(await page.locator('.cv-trouve input[type="checkbox"]').count()), await txt(".cv-trouve"));
  await page.click('[data-f="ferme"]');

  // ---- 50. Même exercice, puis exercice suivant
  await charge(fec("2025", "552100554"));
  e = await E();
  verifie("51. même exercice relu : réponses et phrase gardées", e.nb.champ === 1 && e.ops[0].texte.startsWith("Bail commercial"), e.ops);
  await charge(fec("2026", "552100554")); await charge(fec("2025", "552100554"), "#fichierN1");
  e = await E();
  verifie("52. exercice suivant : personnes gardées, tri à refaire, N-1 lu", e.personnes.length === 2 && e.nb.champ === 0 && e.ops[0].avant === 1200000 && !e.ops[0].texte.startsWith("Bail") && await page.inputValue("#cloture") === "31/12/2026", e.ops);

  // ---- 60. Navigateur
  await va(2); await page.click(".cv-nom");
  const [n] = await Promise.all([ctx.waitForEvent("page", { timeout: 15000 }), page.click('[data-f^="nav"]')]);
  await n.waitForFunction(() => /LOYER 05/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {});
  const vu = await n.evaluate(() => ({ champs: [...document.querySelectorAll("input")].map((i) => i.value).filter((v) => /port/i.test(v)), t: document.body.innerText }));
  verifie("61. Navigateur ouvert sur la même recherche", vu.champs.length > 0 && /LOYER 05/.test(vu.t) && !/ENTRETIEN JARDIN/.test(vu.t), [vu.champs, vu.t.slice(-900)]);
  await n.close();

  // ---- 70. Autre société, puis sans comptabilité
  await charge(fec("2026", "732829320"));
  e = await E();
  verifie("71. autre société : plus aucune personne", !e.personnes.length && !/PORT/.test(JSON.stringify(e.personnes)), e.personnes);
  await page.evaluate(() => document.getElementById("vider").click());
  verifie("72. « Vider » : page vierge", await page.evaluate(() => window.donneesExcel()) === null && !(await page.inputValue("#siren")), "");
  await va(1); await page.selectOption("#forme", "sasu"); await page.click('[data-f="+a"]'); await page.keyboard.type("Luc BRUN"); await page.keyboard.press("Tab");
  await page.selectOption('.cv-personne [data-f$="role"]', "da");
  await va(2); await page.click('[data-f="+op"]');
  await page.selectOption('[data-f="m.nature"]', "pret"); await page.selectOption('[data-f="m.personne"]', { label: "Luc BRUN" });
  await va(2); await page.click('[data-f="oubli0o"]'); for (const i of [1, 2, 3]) await page.click('[data-f="oubli' + i + 'n"]');
  await va(4); e = await E();
  verifie("73. SASU sans comptabilité : mention au registre, sans rapport spécial", e.complet && e.sortie === "registre" && /REGISTRE/.test(await txt("#doc")) && !/RAPPORT SPÉCIAL/.test(await txt("#doc")) && /Prêt gratuit/.test(await txt("#doc")), [e.bloque, await txt("#doc")]);
  await page.evaluate(() => document.getElementById("reinit").click());
  e = await E();
  verifie("74. « Remettre l'exemple »", e.exemple && e.ops.length === 8 && await page.inputValue("#dossier") === "OPTIQUE DES TILLEULS", e.ops.length);
  verifie("80. aucune erreur de page", !plantes.length, plantes);
  await nav.close(); serveur.close(); fs.rmSync(temp, { recursive: true, force: true });
  console.log(ko ? ko + " échec(s)" : "Tout est juste");
  process.exit(ko ? 1 : 0);
})().catch((e) => { console.log("ÉCHEC " + e.message); process.exit(1); });
