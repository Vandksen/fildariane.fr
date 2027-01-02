// Contrôle dans la page de ce qui protège la saisie (depuis 1.263.0) : société reprise une fois, exemple séparé du vrai
// dossier, « Non sauvegardé », ligne retirée remise, résultat collé, barre unique, barème échu ; puis quelques règles de moteurs.
// Usage :   node scripts/controle-confiance.js     Demande Node et Playwright. Données fictives.
"use strict";
const { chromium } = require("playwright"), fs = require("fs"), path = require("path");
const RACINE = path.join(__dirname, ".."), BASE = "http://controle.local/", TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
let ko = 0;
function verifie(nom, obtenu, attendu) {
  const a = JSON.stringify(obtenu), b = JSON.stringify(attendu);
  if (a !== b) ko++;
  console.log((a === b ? "ok    " : "ÉCHEC ") + nom + (a === b ? "" : " : " + a + ", attendu " + b));
}
const fec = ["JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise",
  "VE\tVE\t1\t20260210\t411000\tClients\t\t\tP\t20260210\tVente\t1200,00\t0,00\t\t\t20260210\t\t", "VE\tVE\t1\t20260210\t706000\tPrestations\t\t\tP\t20260210\tVente\t0,00\t1000,00\t\t\t20260210\t\t",
  "VE\tVE\t1\t20260210\t445710\tTVA\t\t\tP\t20260210\tVente\t0,00\t200,00\t\t\t20260210\t\t"].join("\r\n");
(async () => {
  const nav = await chromium.launch(), plantes = [];
  const ouvre = async (nom, o = {}) => {
    const ctx = await nav.newContext({ serviceWorkers: "block", viewport: o.vue || { width: 1440, height: 900 } }), page = await ctx.newPage();
    if (o.date) await page.clock.setFixedTime(new Date(o.date));
    await ctx.route("**/*", (r) => {
      const f = path.join(RACINE, decodeURIComponent(new URL(r.request().url()).pathname));
      if (!r.request().url().startsWith(BASE) || !f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.abort();
      return r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || "application/octet-stream" });
    });
    await ctx.addInitScript(() => {
      sessionStorage.setItem("fil-ariane-chargement-vu", "1");
      localStorage.setItem("mini-outils-compte", JSON.stringify({ email: "essai@exemple.fr", id: "x", categorie: "gratuit", outils: ["marchand-de-biens", "plus-values-is", "taxes-marque"] }));
    });
    page.setDefaultTimeout(6000);
    page.on("pageerror", (e) => plantes.push(nom + " : " + e.message));
    page.va = async (n) => { await page.goto(BASE + n + ".html", { waitUntil: "load" }); await page.waitForFunction(() => window.MiniOutils); await page.waitForTimeout(600); };
    await page.va(nom);
    return page;
  };
  const annule = (p) => p.evaluate(() => { const b = [...document.querySelectorAll("button")].filter((x) => /^Annuler$/.test(x.textContent.trim()) && x.getClientRects().length && !x.closest("dialog"))[0]; if (b) b.click(); return !!b; });
  const essais = [
    async () => {   // 10. La société ouverte nomme l'outil ; une autre société ne l'écrase pas.
      const p = await ouvre("taux-interets");
      await p.setInputFiles("#compta-fichier", { name: "111222333FEC20261231.txt", mimeType: "text/plain", buffer: Buffer.from(fec, "latin1") });
      await p.waitForFunction(() => window.MiniOutils.comptaOuverte());
      await p.evaluate(() => { const k = "fil-ariane-compta", c = JSON.parse(sessionStorage.getItem(k)); c.nom = "SAS ALPHA CONSEIL"; sessionStorage.setItem(k, JSON.stringify(c)); });
      await p.va("penalites-retard");
      const nom = await p.evaluate(() => ["dossier", "client", "societe"].map((i) => document.getElementById(i)).filter(Boolean)[0].id);
      verifie("10. Société reprise à l'ouverture", await p.inputValue("#" + nom), "SAS ALPHA CONSEIL");
      await p.fill("#" + nom, "MIRABELLE ENTREPRISE"); await p.keyboard.press("Tab");
      verifie("11. Autre nom tapé : gardé", await p.inputValue("#" + nom), "MIRABELLE ENTREPRISE");
      await p.context().close();
    },
    async () => {   // 20. Exemple et vrai dossier.
      const p = await ouvre("penalites-retard"), n = () => p.evaluate(() => document.querySelectorAll(".champ-exemple").length);
      verifie("20. Page ouverte : aucun champ signalé", await n(), 0);
      await p.click("#montant"); await p.fill("#montant", ""); await p.keyboard.type("5000"); await p.waitForTimeout(400);
      verifie("21. Première saisie : les champs d'exemple restants sont signalés", (await n()) > 0, true);
      verifie("22. Le champ tapé ne l'est plus", await p.evaluate(() => document.getElementById("montant").classList.contains("champ-exemple")), false);
      await p.context().close();
    },
    async () => {   // 30. Plus-values : l'exemple ne compte plus avec une vraie cession ; retrait annulable.
      const p = await ouvre("plus-values-is"), lignes = () => p.evaluate(() => document.querySelectorAll("tr:has(button[title='Retirer cette cession'])").length);
      const avant = await lignes();
      await p.click("#ajouter"); await p.waitForTimeout(200);
      verifie("30. Ligne ajoutée", await lignes(), avant + 1);
      await p.evaluate(() => { const t = [...document.querySelectorAll("tr:has(button[title='Retirer cette cession'])")].pop(), c = t.querySelector("input"); c.value = "Camion"; c.dispatchEvent(new Event("input", { bubbles: true })); c.dispatchEvent(new Event("change", { bubbles: true })); });
      await p.waitForTimeout(300);
      verifie("31. Exemple écarté du calcul", await p.evaluate(() => document.querySelectorAll(".pv-exemple").length), avant);
      await p.evaluate(() => document.querySelector("button[title='Retirer cette cession']").click()); await p.waitForTimeout(400);
      verifie("32. Ligne retirée", await lignes(), avant);
      verifie("33. « Annuler » proposé", await annule(p), true); await p.waitForTimeout(400);
      verifie("34. Ligne remise", await lignes(), avant + 1);
      await p.context().close();
    },
    async () => {   // 40. TVA des avantages en nature : sans réponse, pas d'écriture.
      const p = await ouvre("tva-avantages-nature"), ecrites = () => p.evaluate(() => { const b = [...document.querySelectorAll("button")].filter((x) => /Copier pour/.test(x.textContent) && x.getClientRects().length)[0]; return !!b && !b.disabled; });
      verifie("40. Origine du montant à préciser : écriture bloquée", await ecrites(), false);
      await p.evaluate(() => { const e = document.getElementById("valeur"); e.value = "ht"; ["input", "change"].forEach((t) => e.dispatchEvent(new Event(t, { bubbles: true }))); }); await p.waitForTimeout(300);
      verifie("41. Hors taxes : écriture ouverte", await ecrites(), true);
      await p.context().close();
    },
    async () => {   // 50. Barre unique et résultat collé.
      const p = await ouvre("marchand-de-biens"), colle = () => p.evaluate(() => { const c = document.getElementById("resultat-colle"); return !!c && !c.hidden; });
      verifie("50. Haut de page : une seule barre", await p.evaluate(() => document.documentElement.classList.contains("barre-unique") && document.querySelector("main h1").getBoundingClientRect().height <= 1), true);
      await p.evaluate(() => document.getElementById("charges").scrollIntoView({ block: "center" })); await p.waitForTimeout(300);
      verifie("51. Résultat sorti de l'écran : collé", await colle(), true);
      await p.evaluate(() => document.getElementById("comparaison").lastElementChild.scrollIntoView({ block: "center" })); await p.waitForTimeout(300);
      verifie("52. Résultat à l'écran : pas de doublon", await colle(), false);
      await p.click("#ouvre-aide"); await p.click("#aide-mode"); await p.waitForTimeout(300);
      verifie("53. Mode d'emploi accessible", await p.evaluate(() => document.body.classList.contains("aide-ouverte")), true);
      await p.context().close();
      const t = await ouvre("fnp", { vue: { width: 390, height: 844 } });
      verifie("54. Téléphone : titre et mode d'emploi gardés", await t.evaluate(() => document.querySelector("main h1").getBoundingClientRect().height > 20 && !document.getElementById("ouvre-aide").getClientRects().length), true);
      await t.context().close();
    },
    async () => {   // 60. Barème échu.
      const dit = (p) => p.evaluate(() => (document.getElementById("echeances-ici") || { innerText: "" }).innerText), a = await ouvre("indemnites-km", { date: "2027-03-01T10:00:00" });
      verifie("60. Barème kilométrique à jour : rien", await dit(a), ""); await a.context().close();
      const b = await ouvre("indemnites-km", { date: "2027-05-02T10:00:00" });
      verifie("61. Échu : dit à l'écran", /Barème kilométrique : valeurs connues jusqu'au 30\/04\/2027/.test(await dit(b)), true); await b.context().close();
    },
    async () => {   // 80. « Précédent » : champs, calcul et dossier rendus ensemble.
      const p = await ouvre("interets-courus"), texte = () => p.evaluate(() => document.querySelector("main").innerText.replace(/\s+/g, " "));
      const champ = "#" + await p.evaluate(() => [...document.querySelectorAll("#contenu input[id]")].filter((c) => c.getClientRects().length && /\d/.test(c.value) && !/\//.test(c.value) && c.type === "text")[0].id);
      const tape = async (v) => { await p.click(champ); await p.fill(champ, ""); await p.keyboard.type(v); await p.keyboard.press("Tab"); await p.waitForTimeout(900); };
      await tape("12345"); const avant = await p.inputValue(champ), montants = (t) => (t.match(/\d[\d\s]*,\d\d/g) || []).join("|"), vu = montants(await texte());
      await p.va("aide"); await p.goBack(); await p.waitForTimeout(1200);
      verifie("80. Après « Précédent » : le champ", await p.inputValue(champ), avant);
      verifie("81. Après « Précédent » : les montants affichés", montants(await texte()), vu);
      const id = await p.evaluate(async () => { const D = MiniDossiers, r = D.releve(); const f = await D.enregistre({ dossier: "MIRABELLE ENTREPRISE", libelle: "2026", outil: "interets-courus.html", nomOutil: "Intérêts courus", champs: r.champs, etat: r.etat }); return f.id; });
      await p.goto(BASE + "interets-courus.html?fiche=" + id); await p.waitForTimeout(900);
      await tape("777"); const v = await p.inputValue(champ);
      await p.va("aide"); await p.goBack(); await p.waitForTimeout(1200);
      verifie("82. Dossier ouvert rendu, avec la saisie", [await p.evaluate(() => MiniDossiers.dossierOuvert()), await p.inputValue(champ)], ["MIRABELLE ENTREPRISE — 2026", v]);
      await annule(p); await p.waitForTimeout(300);
      verifie("83. « Annuler » : version sauvegardée", await p.inputValue(champ), avant);
      await p.evaluate(() => MiniDossiers.fermerDossier());
      // Deux saisies du même outil, sans dossier : chaque page de l'historique rend la sienne ; un rechargement voulu n'en rend aucune.
      await p.va("penalites-retard"); const m = "#montant", neuve = await p.inputValue(m);
      const pose = async (v) => { await p.click(m); await p.fill(m, ""); await p.keyboard.type(v); await p.waitForTimeout(900); };
      await pose("11111"); await p.va("aide"); await p.va("penalites-retard"); await pose("22222"); await p.va("aide");
      await p.goBack(); await p.waitForTimeout(1200); const un = await p.inputValue(m); await p.goBack(); await p.goBack(); await p.waitForTimeout(1200);
      verifie("83 bis. Deux visites : chacune sa saisie", [un, await p.inputValue(m)].map((x) => x.replace(/\D/g, "").slice(0, 5)), ["22222", "11111"]);
      await p.evaluate(() => { MiniDossiers.oublieEntree(); location.reload(); }); await p.waitForTimeout(1500);
      verifie("83 ter. Autre comptabilité : rien ne revient seul", await p.inputValue(m), neuve);
      await p.context().close();
    },
    async () => {   // 84. Import d'un .ariane : deux versions modifiées, les deux sont gardées.
      const p = await ouvre("dossiers");
      const r = await p.evaluate(async () => {
        const D = MiniDossiers, dort = () => new Promise((o) => setTimeout(o, 5)), clone = (x) => JSON.parse(JSON.stringify(x));
        const vu = async () => (await D.toutes()).map((f) => (f.libelle || "") + "=" + f.champs.a).sort().join(" ; ");
        const neuf = (a, o) => Object.assign({ dossier: "PEGASE CONSEIL", libelle: "2026", outil: "fnp.html", nomOutil: "FNP", champs: { a }, etat: null }, o), t = {};
        let f = await D.enregistre(neuf("1")), base = clone(await D.exporte());
        const poste = async (a) => { await dort(); const g = await D.lit(f.id); return D.enregistre(neuf(a, { id: g.id, creeLe: g.creeLe })); };
        // Le collègue part de l'export, modifie, puis exporte : la version du fichier descend de la nôtre.
        const collegue = (src, a, quand) => { const c = clone(src), x = c.fiches[0]; x.champs = { a }; x.modifieLe = quand || new Date(Date.now() + 1000).toISOString(); return c; };
        let b = await D.importe(collegue(base, "2")); t.seul = await vu();
        await b.defait(); t.defait = await vu();
        await poste("3"); const deux = collegue(base, "4");
        b = await D.importe(deux); t.deux = await vu(); t.copies = b.copies;
        b = await D.importe(deux); t.encore = [b.copies, await vu()];
        await D.supprimeDossier("PEGASE CONSEIL"); f = await D.enregistre(neuf("1")); base = clone(await D.exporte());
        await poste("5"); await D.importe(base); t.ancien = await vu();
        const vieux = collegue(base, "6", new Date(Date.now() - 1000).toISOString());
        b = await D.importe(vieux); t.inverse = await vu(); await b.defait(); t.inverseDefait = await vu();
        const memes = collegue(base, "1", new Date(Date.now() + 9000).toISOString()); b = await D.importe(memes); t.resauve = [await vu(), b.copies];
        const suite = collegue(clone(await D.exporte()), "8", new Date(Date.now() - 9000).toISOString()); b = await D.importe(suite); t.suite = [await vu(), b.copies]; await b.defait();
        const sans = collegue(base, "7"); delete sans.fiches[0].histoire; await D.importe(sans); t.sansHistoire = await vu();
        return t;
      });
      verifie("84. Seul le fichier a changé : remplacé", r.seul, "2026=2");
      verifie("85. Import annulé : version du poste rendue", r.defait, "2026=1");
      verifie("86. Les deux ont changé : les deux gardées", [r.deux, r.copies], ["2026 (copie)=3 ; 2026=4", 1]);
      verifie("87. Même fichier réimporté : pas d'autre copie", r.encore, [0, "2026 (copie)=3 ; 2026=4"]);
      verifie("88. Ancienne version du poste : rien ne change", r.ancien, "2026=5");
      verifie("89. Fichier modifié mais plus ancien : gardé en copie", [r.inverse, r.inverseDefait], ["2026 (copie)=6 ; 2026=5", "2026=5"]);
      verifie("89 ter. Ancien contenu resauvegardé ailleurs : le poste reste", r.resauve, ["2026=5", 0]);
      verifie("89 quater. Suite de la version du poste, à l'horloge en retard : prise", r.suite, ["2026=8", 0]);
      verifie("89 bis. Fichier sans histoire, plus récent : copie par prudence", r.sansHistoire, "2026 (copie)=5 ; 2026=7");
      await p.context().close();
    }
  ];
  try { await Promise.all([0, 1, 2].map(async () => { let f; while ((f = essais.shift())) await f(); })); }
  catch (e) { ko++; console.log("ÉCHEC " + e.message.slice(0, 400)); }
  verifie("Aucune erreur dans les pages", plantes, []);
  await nav.close();

  // 70. Moteurs.
  global.window = global.window || {}; require("../juridique-modeles.js");
  const C = require("../ca3-moteur.js"), T = require("../transmission-moteur.js");
  verifie("70. Facture étrangère : pas une déclaration de TVA", C.lire(["INVOICE 2026-114", "Period: April 2026", "08  Consulting  50 000  10 000", "16  Total  10 000"], "x.pdf").length, 0);
  const A = window.JuridiqueModeles;
  verifie("71. Société civile : part des associés au 455", A.ecritureAffectation({ resultat: 1000, ran: 0, prelev: 0, dot: 0, versAutres: 0, dividendes: 1000, nouveauRan: 0 }, Object.assign({}, A.COMPTES_AFFECTATION, { dividendes: A.COMPTE_PART_ASSOCIES })).map((e) => e.compte + " " + e.nom).pop(), "455000 Associés, comptes courants");
  const c = (compte, solde) => ({ compte: compte, n: solde });
  verifie("72. Transmission : résultat de cession isolé", T.agregats([c("757000", -6000), c("657000", 2000), c("707000", -50000)], "n").cessions, 4000);
  console.log(ko ? "\n" + ko + " échec(s)" : "\nTous les contrôles passent.");
  process.exit(ko ? 1 : 0);
})();
