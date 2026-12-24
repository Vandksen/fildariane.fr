// Contrôles du moteur des contrôles de cohérence sur FEC (Contrôle de cohérence, section 08).
// À lancer depuis la racine du dépôt : node scripts/controle-coherence-fec.js
// Deux FEC fictifs (MIRABELLE ENTREPRISE, 2025 et 2026), construits pour déclencher chaque contrôle.
"use strict";
var F = require("../fec-moteur.js");
var C = require("../coherence-fec-moteur.js");
var echecs = 0;
function verifie(nom, obtenu, attendu) {
  var bon = obtenu === attendu;
  if (!bon) echecs++;
  console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : obtenu " + JSON.stringify(obtenu) + ", attendu " + JSON.stringify(attendu)));
}
var TITRES = "JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise";
function fec() {
  var lignes = [TITRES], num = 0;
  return {
    ecr: function (j, date, lib, ls) {
      num++;
      ls.forEach(function (l) {
        lignes.push([j, j, num, date, l[0], l[1], l[2] || "", l[3] || "", "P" + num, date, lib, l[4] ? (l[4] / 100).toFixed(2).replace(".", ",") : "", l[5] ? (l[5] / 100).toFixed(2).replace(".", ",") : "", "", "", date, "", ""].join("\t"));
      });
    },
    texte: function () { return lignes.join("\n"); }
  };
}
function mois(a, m, j) { return "" + a + (m < 10 ? "0" : "") + m + (j < 10 ? "0" : "") + j; }

// ---- N-1 : 2025, complet et régulier ; écriture de détermination du résultat en fin d'année.
var P = fec();
P.ecr("AN", "20250101", "A nouveau", [["512000", "Banque", "", "", 1500000, 0], ["101300", "Capital", "", "", 0, 1000000], ["164000", "Emprunts", "", "", 0, 500000]]);
var produitsP = 0, chargesP = 0;
for (var m = 1; m <= 12; m++) {
  P.ecr("VE", mois(2025, m, 26), "Ventes", [["411000", "Clients", "", "", 1200000, 0], ["706000", "Prestations", "", "", 0, 1000000], ["445710", "TVA collectée", "", "", 0, 200000]]);
  P.ecr("BQ", mois(2025, m, 27), "Encaissement", [["512000", "Banque", "", "", 1200000, 0], ["411000", "Clients", "", "", 0, 1200000]]);
  P.ecr("AC", mois(2025, m, 5), "EDF", [["606100", "Énergie", "", "", 10000, 0], ["445660", "TVA déductible", "", "", 2000, 0], ["401000", "Fournisseurs", "F001", "EDF", 0, 12000]]);
  P.ecr("BQ", mois(2025, m, 20), "Règlement EDF", [["401000", "Fournisseurs", "F001", "EDF", 12000, 0], ["512000", "Banque", "", "", 0, 12000]]);
  produitsP += 1000000; chargesP += 10000;
}
var resultatP = produitsP - chargesP;   // 118 800,00
P.ecr("CLO", "20251231", "Détermination du résultat", [["706000", "Prestations", "", "", produitsP, 0], ["606100", "Énergie", "", "", 0, chargesP], ["120000", "Résultat", "", "", 0, resultatP]]);

// ---- N : 2026, avec les anomalies à trouver.
var N = fec();
// 41 : à-nouveau de banque faux de 90,00 € ; 12 juste.
var banqueP = 1500000 + 12 * (1200000 - 12000);
N.ecr("AN", "20260101", "A nouveau", [["512000", "Banque", "", "", banqueP + 9000, 0], ["101300", "Capital", "", "", 0, 1000000], ["164000", "Emprunts", "", "", 0, 500000],
  ["445710", "TVA collectée", "", "", 0, 2400000], ["445660", "TVA déductible", "", "", 24000, 0],
  ["120000", "Résultat", "", "", 0, resultatP], ["890000", "Bilan d'ouverture", "", "", 0, banqueP + 9000 + 24000 - 2400000 - 1000000 - 500000 - resultatP]]);
for (m = 1; m <= 12; m++) {
  if (m !== 3) {   // 56 et 122 : aucune vente en mars
    N.ecr("VE", mois(2026, m, 26), "Ventes", [["411000", "Clients", "", "", 1200000, 0], ["706000", "Prestations", "", "", 0, 1000000], ["445710", "TVA collectée", "", "", 0, 200000]]);
  }
  N.ecr("BQ", mois(2026, m, 27), "Frais bancaires", [["627000", "Frais bancaires", "", "", 1000, 0], ["512000", "Banque", "", "", 0, 1000]]);
  if (m <= 10) {   // 68 : EDF non facturé en novembre et décembre
    N.ecr("AC", mois(2026, m, 5), "EDF", [["606100", "Énergie", "", "", 10000, 0], ["445660", "TVA déductible", "", "", 2000, 0], ["401000", "Fournisseurs", "F001", "EDF", 0, 12000]]);
  }
}
// 42 : affectation partielle (100 000,00 € sur 118 800,00 €).
N.ecr("OD", "20260615", "Affectation du résultat 2025", [["120000", "Résultat", "", "", 10000000, 0], ["106100", "Réserve légale", "", "", 0, 500000], ["457000", "Dividendes à payer", "", "", 0, 9500000]]);
// 55 : régularisation de banque en OD.
N.ecr("OD", "20260930", "Régul banque", [["512000", "Banque", "", "", 0, 148000], ["471000", "Attente", "", "", 148000, 0]]);
// 69 : compte courant débiteur du 10/04 au 19/06, puis créditeur.
N.ecr("BQ", "20260110", "Apport en compte courant", [["512000", "Banque", "", "", 500000, 0], ["455100", "Compte courant", "A01", "DUPONT", 0, 500000]]);
N.ecr("BQ", "20260410", "Retrait associé", [["455100", "Compte courant", "A01", "DUPONT", 1280000, 0], ["512000", "Banque", "", "", 0, 1280000]]);
N.ecr("BQ", "20260620", "Remboursement associé", [["512000", "Banque", "", "", 1000000, 0], ["455100", "Compte courant", "A01", "DUPONT", 0, 1000000]]);
// 69 bis : intérêts très au-dessus du maximum.
N.ecr("OD", "20261231", "Intérêts de compte courant", [["661500", "Intérêts des comptes courants", "", "", 300000, 0], ["455100", "Compte courant", "A01", "DUPONT", 0, 300000]]);
// 31 : une écriture datée après la clôture.
N.ecr("VE", "20270115", "Vente de janvier 2027", [["411000", "Clients", "", "", 60000, 0], ["706000", "Prestations", "", "", 0, 60000]]);

var rN = F.lire(N.texte(), "123456789FEC20261231.txt"), rP = F.lire(P.texte(), "123456789FEC20251231.txt");
verifie("FEC N lu sans rejet", rN.rejets.length, 0);
verifie("FEC N-1 lu sans rejet", rP.rejets.length, 0);
var a = C.analyse(rN, rP, { seuil: 100000, taux: function () { return 4.45; } });
var par = {};
a.controles.forEach(function (c) { par[c.num] = c; });
verifie("Exercice déduit : début", F.dateFr(a.exercice.debut), "01/01/2026");
verifie("Exercice déduit : fin", F.dateFr(a.exercice.fin), "31/12/2026");
verifie("Clôture N-1 écartée", a.clotureP.ecritures, 1);
verifie("31 Écriture hors exercice : anomalie", par["31"].statut, "anomalie");
verifie("31 Montant au débit", par["31"].montant, 60000);
verifie("41 À-nouveau de banque faux : anomalie", par["41"].statut, "anomalie");
verifie("41 Écart de 90,00 €", par["41"].montant, 9000);
verifie("41 Seul le 512 est en écart", par["41"].tableau.lignes.length, 1);
verifie("42 Affectation partielle : anomalie", par["42"].statut, "anomalie");
verifie("42 Écart de 18 800,00 €", par["42"].montant, 1880000);
verifie("56 Mars sans vente : à justifier", par["56"].statut, "justifier");
verifie("56 Message sur le journal VE", /VE : aucune écriture en mars 2026/.test(par["56"].message), true);
verifie("122 Mars à zéro : à justifier", par["122"].statut, "justifier");
verifie("122 CA de l'exercice", par["122"].montant, 11 * 1000000);
verifie("68 EDF sans facture : à justifier", par["68"].statut, "justifier");
verifie("68 Estimation 2 × 120,00 €", par["68"].montant, 24000);
verifie("55 Banque en OD : à justifier", par["55"].statut, "justifier");
verifie("55 Montant en jeu", par["55"].montant, 148000);
verifie("69 Compte courant débiteur : anomalie", par["69"].statut, "anomalie");
verifie("69 Débiteur au plus de 7 800,00 €", par["69"].montant, 780000);
verifie("69 Période débitrice", par["69"].tableau.lignes[0][2], "du 10/04/2026 au 19/06/2026");
verifie("69 bis Intérêts excessifs : à justifier", par["69 bis"].statut, "justifier");
// Chaque piste se termine par une ligne « = » égale au montant affiché.
a.controles.forEach(function (c) {
  if (c.montant == null || !c.piste) return;
  var der = c.piste.lignes[c.piste.lignes.length - 1];
  verifie("Piste du " + c.num + " égale au montant", der[0] === "=" && der[2] === c.montant, true);
});

// Sans N-1 : les contrôles de continuité sont sans objet ou repris de l'à-nouveau.
var b = C.analyse(rN, null, { seuil: 100000 });
var parB = {};
b.controles.forEach(function (c) { parB[c.num] = c; });
verifie("Sans N-1 : 41 sans objet", parB["41"].statut, "sansobjet");
verifie("Sans N-1 : 42 repris de l'à-nouveau du 12", parB["42"].statut, "anomalie");
verifie("Sans N-1 : 69 bis sans taux, information", parB["69 bis"].statut, "info");

// ---- Revue des calculs de décembre 2026 : petits FEC fictifs ----
function analyse2(ecrN, ecrP, nomN, o) {
  var lis = function (ecr, nom) { var f = fec(); ecr.forEach(function (e) { f.ecr(e[0], e[1], e[2], e[3]); }); return F.lire(f.texte(), nom); };
  var r = C.analyse(lis(ecrN, nomN || "123456789FEC20261231.txt"), ecrP ? lis(ecrP, "123456789FEC20251231.txt") : null, o || { seuil: 100000 }), p = { ex: F.dateFr(r.exercice.debut) + "-" + F.dateFr(r.exercice.fin) };
  r.controles.forEach(function (c) { p[c.num] = c; });
  return p;
}
function ecrit(j, date, cd, cc, m, lib) { return [j, date, lib || "Opération", [[cd, "Compte " + cd, "", "", m, 0], [cc, "Compte " + cc, "", "", 0, m]]]; }
// 41 : résultat N-1 absent des à-nouveaux, sans compte 12 nulle part
var v41 = analyse2([["AN", "20260101", "A nouveau", [["512000", "Banque", "", "", 500000, 0]]]], [ecrit("BQ", "20250610", "512000", "706000", 500000)]);
verifie("41 Résultat N-1 absent : anomalie de 5 000,00 € sur le 12", v41["41"].statut + v41["41"].montant + v41["41"].tableau.lignes[0][0], "anomalie50000012");
// Exercice clos le 28 février après un 29 février
verifie("Exercice clos le 28/02/2029", analyse2([ecrit("BQ", "20280301", "627000", "512000", 100)], null, "123456789FEC20290228.txt").ex, "01/03/2028-28/02/2029");
// 122 : mois en cours entamé
var vN = [], vP = [];
for (m = 1; m <= 12; m++) { vP.push(ecrit("VE", mois(2025, m, 20), "411000", "706000", 1000000)); if (m <= 5) vN.push(ecrit("VE", mois(2026, m, 20), "411000", "706000", 1000000)); }
var v122 = analyse2(vN.concat([ecrit("BQ", "20260605", "627000", "512000", 1000)]), vP)["122"];
verifie("122 Juin entamé au 05/06 : non comparé, conforme", v122.statut + " " + v122.tableau.lignes[5][4] + " " + v122.montant, "conforme Mois incomplet, non comparé 5000000");
verifie("122 Juin clos le 30/06 sans vente : à justifier", analyse2(vN.concat([ecrit("BQ", "20260630", "627000", "512000", 1000)]), vP)["122"].statut, "justifier");
verifie("122 Décembre sans vente, arrêté au 29/12 : à justifier", analyse2(vP.slice(0, 11).map(function (e) { return ecrit("VE", "2026" + e[1].slice(4), "411000", "706000", 1000000); }).concat([ecrit("BQ", "20261229", "627000", "512000", 1000)]), vP)["122"].statut, "justifier");
// 56 : trois mois, tous mouvementés
var trois = [];
[1, 2, 3].forEach(function (k) { trois.push(ecrit("VE", mois(2026, k, 10), "411000", "706000", 1000), ecrit("BQ", mois(2026, k, k === 2 ? 28 : 31), "627000", "512000", 100)); });
verifie("56 Trois mois sur trois : conforme", analyse2(trois)["56"].statut, "conforme");
// 69 bis : le taux publié ne vaut que pour douze mois
var cca = function (d, f, o) { return analyse2([["AN", d, "A nouveau", [["512000", "Banque", "", "", 10000000, 0], ["455100", "Compte courant", "", "", 0, 10000000]]], ecrit("OD", f, "661500", "512000", 115000)], null, "123456789FEC" + f + ".txt", o)["69 bis"]; };
var t44 = function () { return 4.4; };
var c3 = cca("20260701", "20260930", { debut: { a: 2026, m: 7, j: 1 }, fin: { a: 2026, m: 9, j: 30 }, taux: t44 });
verifie("69 bis Exercice de trois mois : aucun excédent calculé", c3.statut + " " + /ne dure pas douze mois/.test(c3.message), "info true");
verifie("69 bis Exercice de douze mois : maximum calculé", cca("20260101", "20261231", { taux: t44 }).statut, "conforme");

// ---- Revue des calculs, tour 2 ----
var AN25 = ["AN", "20251231", "A nouveau", [["512000", "Banque", "", "", 100000, 0], ["101300", "Capital", "", "", 0, 100000]]];
var v31 = analyse2([AN25, ecrit("VE", "20260110", "411000", "706000", 12000), ecrit("VE", "20261210", "411000", "706000", 12000)], null, "x.txt");
verifie("À-nouveaux du 31/12/2025, sans clôture : exercice civil 2026", v31.ex + " " + v31["31"].statut, "01/01/2026-31/12/2026 info");
verifie("« La Nouveauté » compte dans le CA", analyse2(vP.map(function (e, i) { return ecrit("VE", "2026" + e[1].slice(4), "411000", "706000", 100000, i === 5 ? "Vente La Nouveaute" : "Vente"); }))["122"].montant, 1200000);
// 68 : facture non parvenue encore ouverte à la clôture
function fnp68(nom, ods) {
  var l = [];
  for (var k = 1; k <= 10; k++) l.push(["AC", mois(2026, k, 5), "Facture " + nom, [["626000", "Frais", "", "", 10000 + 100 * k, 0], ["445660", "TVA", "", "", 2000, 0], ["401000", "Fournisseurs", nom, nom, 0, 12000 + 100 * k]]]);
  ods.forEach(function (o) { l.push(o[2] > 0 ? ecrit("OD", o[0], "611000", "408100", o[2], o[1]) : ecrit("OD", o[0], "408100", "611000", -o[2], o[1])); });
  return analyse2(l.concat([ecrit("BQ", "20261231", "627000", "512000", 100)]))["68"].statut;
}
verifie("68 FNP EDF, SFR, OVH : conforme", ["EDF", "SFR", "OVH"].map(function (n) { return fnp68(n, [["20261231", "FNP " + n, 20000]]); }).join(), "conforme,conforme,conforme");
verifie("68 Nom court cherché en mot entier", fnp68("EDF", [["20261231", "FNP REDFOX", 20000]]), "justifier");
var ouv = ["20260630", "FNP ORANGE", 20000], ext = ["20260701", "Ext FNP ORANGE", -20000], clot = ["20261231", "FNP ORANGE", 20000];
verifie("68 FNP de juin extournée en juillet : à justifier", fnp68("ORANGE", [ouv, ext]), "justifier");
verifie("68 Extourne sans nom : à justifier", fnp68("ORANGE", [ouv, ["20260701", "Extourne", -20000]]), "justifier");
verifie("68 Extourne groupée : à justifier", fnp68("ORANGE", [ouv, ["20260630", "FNP DIVERS", 5000], ["20260701", "Extourne", -25000]]), "justifier");
verifie("68 FNP de juin extournée, puis FNP de décembre : conforme", fnp68("ORANGE", [ouv, ext, clot]), "conforme");
verifie("68 Extourne de l'ouverture, FNP de décembre plus faible : conforme", fnp68("ORANGE", [["20260101", "Ext FNP ORANGE", -90000], clot]), "conforme");
verifie("68 Même montant, extourne d'un autre fournisseur : conforme", fnp68("ORANGE", [["20261130", "FNP AUTRE", 20000], ["20261130", "FNP ORANGE", 20000], ["20261201", "Ext FNP AUTRE", -20000]]), "conforme");

// ---- Revue des calculs, tour 3 ----
// 41 et 42 : « Report à nouveau » est le nom du compte 11, pas la marque d'une écriture d'ouverture
var pr41 = [ecrit("BQ", "20250610", "512000", "706000", 500000), ecrit("BQ", "20250101", "512000", "101000", 1000000)];
function v4142(j, dateAN, libAN, dateAff, libAff, lignesAff) {
  var v = analyse2([[j, dateAN, libAN, [["512000", "Banque", "", "", 1500000, 0], ["101000", "Capital", "", "", 0, 1000000], ["120000", "Résultat", "", "", 0, 500000]]],
    ecrit("BQ", "20261220", "512000", "706000", 1000), ["OD", dateAff, libAff, lignesAff || [["120000", "Résultat", "", "", 500000, 0], ["110000", "Report à nouveau", "", "", 0, 500000]]]], pr41);
  return v["41"].statut + " " + v["42"].statut;
}
verifie("41 et 42 Affectation « en report à nouveau »", v4142("AN", "20260101", "A nouveau", "20260620", "Affectation du résultat 2025 en report à nouveau"), "conforme conforme");
verifie("41 et 42 Lignes d'affectation « Report à nouveau »", v4142("AN", "20260101", "A nouveau", "20260620", "Report à nouveau"), "conforme conforme");
verifie("41 et 42 Affectation datée de l'ouverture", v4142("AN", "20260101", "A nouveau", "20260101", "Affectation en report à nouveau"), "conforme conforme");
verifie("41 et 42 Ouverture « Reports à nouveaux » en journal OD", v4142("OD", "20260101", "Reports à nouveaux", "20260620", "Affectation en report à nouveau"), "conforme conforme");
verifie("41 et 42 Ouverture « Report à nouveau » datée du 31/12", v4142("OD", "20251231", "Report à nouveau", "20260620", "Affectation"), "conforme conforme");
// 69 bis : chaque compte courant s'examine séparément
function cc69(ods, fin) {
  var x = analyse2([["AN", "20251201", "A nouveau", [["512000", "Banque", "", "", 11000000, 0], ["455100", "Associé A", "", "", 0, 10000000], ["455200", "Associé B", "", "", 0, 1000000]]], ecrit("BQ", "20260105", "512000", "706000", 10000)].concat(ods),
    null, "123456789FEC20261130.txt", { taux: function () { return 4.45; } })["69 bis"];
  var der = x.piste.lignes[x.piste.lignes.length - 1][2];
  return x.statut + " " + x.montant + (der === x.montant ? "" : " piste fausse");
}
var od69 = function (lignes) { return ["OD", "20261130", "Intérêts", lignes]; };
verifie("69 bis Associé B seul : excédent de 1 054,82 €", cc69([ecrit("OD", "20261130", "661500", "455200", 150000)]), "justifier 105482");
verifie("69 bis Avec prélèvement à la source : intérêts bruts", cc69([od69([["661500", "Intérêts", "", "", 150000, 0], ["455200", "Associé B", "", "", 0, 105000], ["442500", "Prélèvement", "", "", 0, 45000]])]), "justifier 105487");
verifie("69 bis Deux associés dans une écriture : pas de compensation", cc69([od69([["661500", "Intérêts", "", "", 250000, 0], ["455100", "Associé A", "", "", 0, 100000], ["455200", "Associé B", "", "", 0, 150000]])]), "justifier 105482");
verifie("69 bis Deux associés sous leur maximum : conforme", cc69([od69([["661500", "Intérêts", "", "", 440000, 0], ["455100", "Associé A", "", "", 0, 400000], ["455200", "Associé B", "", "", 0, 40000]])]), "conforme 440000");
verifie("69 bis Contrepartie en banque : information", cc69([ecrit("OD", "20261130", "661500", "512000", 150000)]), "info 150000");
verifie("69 bis Contrepartie en 4558 : information", cc69([ecrit("OD", "20261130", "661500", "455800", 150000)]), "info 150000");
verifie("69 bis Non ventilé, au-delà du maximum global", cc69([ecrit("OD", "20261130", "661500", "512000", 600000)]).split(" ")[0], "justifier");
// 68 : nom d'usage du fournisseur
function usage(nom, lib) { return fnp68(nom, [["20261231", lib, 20000]]); }
verifie("68 Nom d'usage : conforme", [["EDF ENTREPRISES", "FNP EDF"], ["ORANGE BUSINESS", "FNP Orange déc."], ["SARL DUPONT", "FNP Dupont"], ["DUPONT SARL", "FNP Dupont"], ["Garage Martin", "FNP garage Martin"]].map(function (t) { return usage(t[0], t[1]); }).join(), "conforme,conforme,conforme,conforme,conforme");
verifie("68 Autre fournisseur ou mot trop courant : à justifier", [["SARL DUPONT", "FNP SARL DURAND"], ["ORANGE BUSINESS", "FNP Orangerie"], ["Garage Martin", "FNP Garage Durand"]].map(function (t) { return usage(t[0], t[1]); }).join(), "justifier,justifier,justifier");
// 68 : début de nom commun à deux fournisseurs, puis noms accolés, abrégés ou au singulier
verifie("68 Début de nom commun : à justifier", [["GARAGE DU PORT", "FNP garage du Centre"], ["BOULANGERIE DUPAIN", "FNP boulangerie Martin"], ["TRANSPORTS LEROY", "FNP transports Martin"], ["RESTAURANT LE LION", "FNP restaurant Midi"], ["HOTEL RESTAURANT LE LION", "FNP hôtel restaurant Midi"], ["SARL DUPONT", "FNP SARL DUPOND"]].map(function (t) { return usage(t[0], t[1]); }).join(), "justifier,justifier,justifier,justifier,justifier,justifier");
verifie("68 Même fournisseur, écrit autrement : conforme", [["GARAGE DU PORT", "FNP garage du port"], ["GARAGE DU PORT", "FNP GARAGE PORT 12/2026"], ["TRANSPORTS LEROY", "FNP transport Leroy"], ["TOTAL ENERGIES", "FNP TotalEnergies"], ["TOTALENERGIES", "FNP Total Energies"], ["FREE MOBILE", "FNP FREEMOBILE12"], ["BOUYGUES TELECOM", "FNP BouyguesTel"], ["LA POSTE", "FNP LAPOSTE"], ["L'ÉCRIN", "FNP LECRIN"], ["MANUTAN", "FNP MANUTAN"], ["GARAGE", "FNP garage"]].map(function (t) { return usage(t[0], t[1]); }).join(), new Array(11).fill("conforme").join());
function sansAux68(nom, lib) {
  var l = [];
  for (var m = 1; m <= 11; m++) l.push(["AC", mois(2026, m, 5), "Facture", [["611000", "Sous-traitance", "", "", 20000, 0], ["401000", nom, "", "", 0, 20000]]]);
  l.push(["OD", "20261231", lib, [["611000", "Sous-traitance", "", "", 20000, 0], ["408100", "Fournisseurs - Factures non parvenues", "", "", 0, 20000]]], ecrit("BQ", "20261231", "627000", "512000", 100));
  return analyse2(l)["68"].statut;
}
verifie("68 Compte sans auxiliaire : collectif couvert, compte nominatif par son nom", [["Fournisseurs", "FNP Martin"], ["Fournisseurs - Achats de biens et prestations de services", "FNP Martin"], ["Fournisseur Dupont", "FNP Dupont"], ["Fournisseur Dupont", "FNP Martin"]].map(function (t) { return sansAux68(t[0], t[1]); }).join(), "conforme,conforme,conforme,justifier");
// 122 et 41 : une vente à « S.A. NOUVEAU … » n'est pas un à-nouveau
function sa122(lib) {
  var l = [];
  for (var m = 1; m <= 12; m++) l.push(ecrit("VE", mois(2026, m, 28), "411000", "706000", 200000, m === 6 ? lib : "Vente"));
  var c = analyse2(l)["122"];
  return c.statut + " " + c.montant;
}
verifie("122 Vente à « S.A. NOUVEAU MONDE » comptée", ["S.A. NOUVEAU MONDE", "S. A. NOUVEAU MONDE", "SA NOUVEAU MONDE"].map(sa122).join(), "conforme 2400000,conforme 2400000,conforme 2400000");
verifie("41 Vente à « S.A. NOUVEAU PORT » hors des à-nouveaux", analyse2([["AN", "20260101", "A nouveau", [["512000", "Banque", "", "", 500000, 0], ["101000", "Capital", "", "", 0, 100000], ["120000", "Résultat", "", "", 0, 400000]]],
  ["VE", "20260315", "S.A. NOUVEAU PORT", [["411000", "Clients", "", "", 120000, 0], ["706000", "Prestations", "", "", 0, 100000], ["445710", "TVA", "", "", 0, 20000]]]],
  [ecrit("BQ", "20250105", "512000", "101000", 100000), ecrit("BQ", "20250610", "512000", "706000", 400000)])["41"].statut, "conforme");

// Numéro d'écriture repris chaque mois : mêmes 55 et 42 qu'avec des numéros distincts
function repris(numero) {
  var l = [["AN", 1, "20260101", "120000", 0, 1000, "A nouveau"], ["AN", 1, "20260101", "512000", 1000, 0, "A nouveau"]], n = 0;
  var od = function (date, d, c, m) { n++; l.push(["OD", numero(n), date, d, m, 0, "OD"], ["OD", numero(n), date, c, 0, m, "OD"]); };
  for (var m = 1; m <= 12; m++) l.push(["BQ", m, mois(2026, m, 10), "512000", 100, 0, "Encaissement"], ["BQ", m, mois(2026, m, 10), "411000", 0, 100, "Encaissement"]);
  od("20260115", "580000", "512000", 500); od("20260215", "471000", "512000", 70); od("20260331", "661500", "455100", 90); od("20260630", "120000", "106100", 1000); od("20261130", "641000", "421000", 200);
  var t = [TITRES].concat(l.map(function (x) { return [x[0], x[0], x[1], x[2], x[3], "", "", "", "P", x[2], x[6], x[4] || "", x[5] || "", "", "", x[2], "", ""].join("\t"); })).join("\n");
  var c = {};
  C.analyse(F.lire(t, "123456789FEC20261231.txt")).controles.forEach(function (x) { c[x.num] = x; });
  return c["55"].statut + " " + c["55"].montant + " | " + c["42"].statut + " " + c["42"].message;
}
var distincts = repris(function (n) { return n; });
verifie("55 Virement interne écarté, 70,00 € hors banque", distincts.split(" | ")[0], "justifier 7000");
verifie("55 et 42 Numéro repris chaque mois : comme des numéros distincts", repris(function () { return 1; }), distincts);
console.log("      " + distincts);
// Sans numéro : des OD du même jour aux pièces distinctes restent des écritures à part
function sansNum(numeros) {
  var l = [["AN", "20260101", "120000", 0, 1000, "AN"], ["AN", "20260101", "512000", 1000, 0, "AN"]];
  for (var m = 1; m <= 12; m++) l.push(["BQ", mois(2026, m, 10), "512000", 100, 0, "B" + m], ["BQ", mois(2026, m, 10), "411000", 0, 100, "B" + m]);
  [["580000", "512000", 500, "P1"], ["471000", "512000", 70, "P2"], ["120000", "106100", 1000, "P3"]].forEach(function (o) { l.push(["OD", "20260630", o[0], o[2], 0, o[3]], ["OD", "20260630", o[1], 0, o[2], o[3]]); });
  l.push(["OD", "20261231", "627000", 1, 0, "Z"], ["OD", "20261231", "401000", 0, 1, "Z"]);
  var t = [TITRES].concat(l.map(function (x) { return [x[0], x[0], numeros ? x[5] : "", x[1], x[2], "", "", "", x[5], x[1], x[0] === "AN" ? "A nouveau" : "Op", x[3] || "", x[4] || "", "", "", x[1], "", ""].join("\t"); })).join("\n");
  var c = {};
  C.analyse(F.lire(t, "123456789FEC20261231.txt")).controles.forEach(function (x) { c[x.num] = x; });
  return c["55"].statut + " " + c["55"].montant + " | " + c["42"].statut + " " + c["42"].message;
}
verifie("55 et 42 Sans numéro : comme des numéros distincts", sansNum(false), sansNum(true));
verifie("55 Sans numéro : 70,00 € hors banque", sansNum(false).split(" | ")[0], "justifier 7000");

// 122 : mois que le FEC de N-1 ne couvre pas, jugés sur la moyenne
function ventes122(a, m1, nb, faible, montant) { var l = []; for (var k = 0; k < nb; k++) { var t = a * 12 + m1 - 1 + k, an = Math.floor(t / 12), m = t % 12 + 1; l.push(ecrit("VE", mois(an, m, 28), "411000", "706000", an * 100 + m === faible ? montant : 1000000)); } return l; }
var court122 = analyse2(ventes122(2026, 1, 12, 202603, 10000), ventes122(2025, 7, 6))["122"];
verifie("122 N-1 de six mois : mars à 100,00 € signalé, sans montant N-1", court122.statut + " " + court122.tableau.lignes[2].slice(2).join() + " " + court122.tableau.lignes[6][2].m, "info —,—,Très en dessous de la moyenne 1000000");
var long122 = C.analyse.apply(null, [["123456789FEC20261231.txt", ventes122(2025, 7, 18, 202609, 10000)], ["123456789FEC20250630.txt", ventes122(2024, 7, 12)]].map(function (v) { var f = fec(); v[1].forEach(function (e) { f.ecr(e[0], e[1], e[2], e[3]); }); return F.lire(f.texte(), v[0]); }).concat([{ seuil: 100000 }])).controles.filter(function (c) { return c.num === "122"; })[0];
verifie("122 N de dix-huit mois : septembre 2026 signalé", long122.statut + " " + long122.tableau.lignes[14].slice(2).join(), "info —,—,Très en dessous de la moyenne");
verifie("122 N-1 de six mois, CA régulier : conforme", analyse2(ventes122(2026, 1, 12), ventes122(2025, 7, 6))["122"].message, "Chiffre d'affaires de 120 000,00 €, présent chaque mois, sans écart marqué avec N-1 sur les mois comparables.");
verifie("122 N-1 couvert mais sans vente en mars : 0,00 € et non inconnu", analyse2(ventes122(2026, 1, 12), ventes122(2025, 1, 12, 202503, 0))["122"].tableau.lignes[2][2].m, 0);
// 122 : à-nouveaux de N-1 détaillés aux dates d'origine
var anP122 = function (d) { return [["AN", d, "A nouveau", [["411000", "Clients", "", "", 50000, 0]]], ["AN", "20250701", "A nouveau", [["101000", "Capital", "", "", 0, 50000]]]]; };
["20250315", "20250701"].forEach(function (d) {
  var c = analyse2(ventes122(2026, 1, 12, 202604, 10000), anP122(d).concat(ventes122(2025, 7, 6)), null, { seuil: 0 })["122"];
  verifie("122 N-1 de six mois, à-nouveau du " + d + " : avril signalé, janvier à juin sans N-1", c.statut + " " + c.tableau.lignes[3][4] + " " + c.tableau.lignes.filter(function (l) { return l[2] === "—"; }).length, "info Très en dessous de la moyenne 6");
});
verifie("122 N-1 ouvert au 01/01, sans écriture avant mars : couvert", analyse2(ventes122(2026, 1, 12), [["AN", "20250101", "A nouveau", [["512000", "Banque", "", "", 100, 0], ["101000", "Capital", "", "", 0, 100]]]].concat(ventes122(2025, 3, 10)))["122"].tableau.lignes[0][2].m, 0);
// Exercice de moins de douze mois sans N-1 : ouvert à la date des à-nouveaux
var neuf = function (d, nom) { return analyse2([["AN", d, "A nouveau", [["512000", "Banque", "", "", 100000, 0], ["455000", "Compte courant", "", "", 0, 100000]]]].concat(ventes122(2026, 1, 9), [ecrit("OD", "20260930", "661500", "455000", 6000)]), null, nom, { seuil: 0, taux: t44 }); };
["20260101", "20251231"].forEach(function (d) {
  var c = neuf(d, "123456789FEC20260930.txt");
  verifie("Neuf mois, à-nouveaux du " + d, [c.ex, c["122"].statut, c["56"].statut, c["69 bis"].statut].join(" "), "01/01/2026-30/09/2026 conforme conforme info");
});
verifie("Douze mois, à-nouveaux du 05/01", neuf("20260105", "123456789FEC20261231.txt").ex, "01/01/2026-31/12/2026");
verifie("56 Un seul journal régulier", neuf("20260101", "123456789FEC20260930.txt")["56"].message, "Le seul journal régulier est mouvementé chaque mois, du 01/01/2026 au 30/09/2026.");

// Tour 11 : ouverture sans N-1 (long, court, écriture mal datée)
var regulier = function (a, m1, nb) {
  var l = [];
  for (var k = 0; k < nb; k++) { var t = a * 12 + m1 - 1 + k, an = Math.floor(t / 12), m = t % 12 + 1; l.push(ecrit("VE", mois(an, m, 10), "411000", "706000", 1000000), ecrit("AC", mois(an, m, 12), "606100", "401000", 10000), ecrit("OD", mois(an, m, 28), "641000", "421000", 50000)); }
  return l;
};
var anT = function (d) { return ["AN", d, "A nouveau", [["512000", "Banque", "", "", 100000, 0], ["101000", "Capital", "", "", 0, 100000]]]; };
var egare = function (d) { return ecrit("AC", d, "601000", "401000", 36000); };
var b11 = function (l, clo) { var r = analyse2(l, null, "123456789FEC" + clo + ".txt", { taux: t44 }); return r.ex.slice(0, 10) + " " + ["31", "122", "56"].map(function (n) { return r[n].statut; }).join(" "); };
var ok11 = " conforme conforme conforme", ko11 = " anomalie conforme conforme";
[[], ["20250401"], ["20250331"], ["20250215", "20250401"]].forEach(function (d) {
  verifie("Dix-huit mois, à-nouveaux [" + d + "]", b11(d.map(anT).concat(regulier(2025, 4, 18)), "20260930"), "01/04/2025" + (!d.length || d.join() === "20250401" ? ok11 : " info conforme conforme"));
});
var long11 = analyse2([ecrit("OD", "20250401", "512000", "455000", 1000000)].concat(regulier(2025, 4, 18), [ecrit("OD", "20260930", "661500", "455000", 60000)]), null, "123456789FEC20260930.txt", { taux: t44 });
verifie("Dix-huit mois : CA et 69 bis", long11["122"].montant + " " + long11["69 bis"].statut, "18000000 info");
verifie("69 Un seul compte courant : accord", long11["69"].message, "Le compte courant d'associé reste créditeur ou nul chaque jour de l'exercice.");
verifie("Neuf mois, achat du 15/12/2025", b11([anT("20260101"), egare("20251215")].concat(regulier(2026, 1, 9)), "20260930"), "01/01/2026" + ko11);
verifie("Neuf mois, à-nouveaux du 05/01, achat du 02/01", b11([anT("20260105"), egare("20260102")].concat(regulier(2026, 1, 9)), "20260930"), "01/01/2026" + ok11);
verifie("Quinze mois, achat du 15/09/2025", b11([anT("20251001"), egare("20250915")].concat(regulier(2025, 10, 15)), "20261231"), "01/10/2025" + ko11);
verifie("Douze mois sans à-nouveaux, achat du 15/12/2025 : toujours hors exercice", b11([egare("20251215")].concat(regulier(2026, 1, 12)), "20261231"), "01/01/2026" + ko11);
verifie("Quinze mois, à-nouveaux du 05/10, achat du 14/09/2025", b11([egare("20250914"), anT("20251005")].concat(regulier(2025, 10, 15)), "20261231"), "01/10/2025" + ko11);
verifie("Quinze mois, à-nouveaux du 19/09 et du 05/10", b11([anT("20250919"), anT("20251005")].concat(regulier(2025, 10, 15)), "20261231"), "01/10/2025 info conforme conforme");
verifie("Neuf mois, à-nouveaux du 05/01", b11([anT("20260105")].concat(regulier(2026, 1, 9)), "20260930"), "01/01/2026" + ok11);
verifie("Création : capital déposé le 20/11/2025", b11([ecrit("OD", "20251120", "512000", "101000", 100000)].concat(regulier(2026, 1, 12)), "20261231").slice(0, 10), "01/11/2025");
// 68 : FNP groupée, une seule ligne de 408
var g68 = function (od, plus) {
  var l = [ecrit("VE", "20261230", "411000", "706000", 100000)];
  for (var m = 1; m <= 11; m++) l.push(["AC", mois(2026, m, 5), "EDF", [["606100", "Énergie", "", "", 12000, 0], ["401000", "Fournisseurs", "EDF", "EDF", 0, 12000]]], ["AC", mois(2026, m, 6), "ORANGE", [["626000", "Télécom", "", "", 6000, 0], ["401000", "Fournisseurs", "ORANGE", "ORANGE", 0, 6000]]]);
  var f = fec(); l.forEach(function (e) { f.ecr(e[0], e[1], e[2], e[3]); });
  var t = f.texte().split("\n"), pose = function (num, date, ls) { ls.forEach(function (x) { t.push(["OD", "OD", num, date, x[0], x[0], "", "", "", date, x[1], (x[2] / 100).toFixed(2).replace(".", ","), (x[3] / 100).toFixed(2).replace(".", ","), "", "", date, "", ""].join("\t")); }); };
  pose("900", "20261231", od);
  if (plus) pose("901", "20261231", plus);
  return C.analyse(F.lire(t.join("\n"), "123456789FEC20261231.txt"), null, {}).controles.filter(function (c) { return c.num === "68"; })[0];
};
var fnpG = [["606100", "FNP EDF", 12000, 0], ["626000", "FNP ORANGE", 6000, 0], ["408100", "Factures non parvenues", 0, 18000]];
verifie("68 FNP groupée, fournisseurs nommés sur les charges", g68(fnpG).statut, "conforme");
verifie("68 FNP groupée avec TVA", g68([["606100", "FNP EDF", 10000, 0], ["626000", "FNP ORANGE", 5000, 0], ["445860", "TVA FNP", 3000, 0], ["408100", "Factures non parvenues", 0, 18000]]).statut, "conforme");
verifie("68 FNP groupée, EDF seul nommé : ORANGE reste", g68([["606100", "FNP EDF", 12000, 0], ["626000", "FNP", 6000, 0], ["408100", "Factures non parvenues", 0, 18000]]).montant, 6000);
verifie("68 FNP groupée, part EDF reprise : EDF reste", g68(fnpG, [["408100", "Extourne FNP EDF", 12000, 0], ["606100", "Extourne FNP EDF", 0, 12000]]).montant, 12000);
verifie("68 FNP groupée entièrement extournée", g68(fnpG, [["408100", "Extourne", 18000, 0], ["606100", "Extourne EDF", 0, 12000], ["626000", "Extourne ORANGE", 0, 6000]]).montant, 18000);

// 68 (décision 55) : EDF facturé 1 200 € de janvier à octobre, deux mois manquants, soit 2 400 €. Une FNP d'un mois laisse
// 1 200 € à couvrir ; à 2 400 € TTC, à 2 000 € hors taxes ou à 1 400 € (plus d'un mois et 10 %), elle couvre les deux.
var fnp55 = function (od, dernier, plus) {
  var l = [ecrit("VE", "20261230", "411000", "706000", 100000)];
  for (var m = 1; m <= (dernier || 10); m++) l.push(["AC", mois(2026, m, 5), "EDF", [["606100", "Énergie", "", "", 120000, 0], ["401000", "Fournisseurs", "EDF", "EDF", 0, 120000]]]);
  l.push(["OD", "20261231", "FNP EDF", od]);
  (plus || []).forEach(function (e) { l.push(e); });
  var c = analyse2(l)["68"];
  return c.statut + " " + (c.montant || 0);
};
var fnpTTC = function (ht, tva) { return [["606100", "Énergie", "", "", ht, 0]].concat(tva ? [["445860", "TVA", "", "", tva, 0]] : [], [["408100", "FNP", "", "", 0, ht + tva]]); };
verifie("68 FNP d'un mois pour deux mois manquants", fnp55(fnpTTC(100000, 20000)), "justifier 120000");
verifie("68 FNP de deux mois, TTC, hors taxes, plus faible", [fnpTTC(200000, 40000), fnpTTC(200000, 0), fnpTTC(116667, 23333)].map(function (x) { return fnp55(x); }).join(), "conforme 0,conforme 0,conforme 0");
verifie("68 FNP faible pour un seul mois manquant", fnp55(fnpTTC(50000, 10000), 11), "conforme 0");
verifie("68 Deux FNP d'un mois", fnp55(fnpTTC(100000, 20000), 10, [["OD", "20261130", "FNP EDF", fnpTTC(100000, 20000)]]), "conforme 0");
verifie("68 FNP d'un mois pour trois mois manquants", fnp55(fnpTTC(100000, 20000), 9), "justifier 240000");

// Tour 12. Reprise en OD « Report à nouveau », écriture à plusieurs pièces, nom de fichier sans date de clôture
var ranOD = function (d, lib) { return ["OD", d, lib, [["512000", "Banque", "", "", 5000000, 0], ["411000", "Clients", "", "", 1000000, 0], ["101000", "Capital", "", "", 0, 4000000], ["401000", "Fournisseurs", "", "", 0, 800000], ["120000", "Résultat", "", "", 0, 1200000]]]; };
["Report à nouveau", "REPORT A NOUVEAU 2026", "Reports à nouveau"].forEach(function (lib) {
  verifie("Neuf mois, reprise en OD « " + lib + " », achat du 15/12/2025", b11([egare("20251215"), ranOD("20260101", lib)].concat(regulier(2026, 1, 9)), "20260930"), "01/01/2026" + ko11);
});
verifie("Douze mois, reprise en OD du 31/12, achat du 15/12/2025", b11([egare("20251215"), ranOD("20251231", "Report à nouveau")].concat(regulier(2026, 1, 12)), "20261231"), "01/01/2026" + ko11);
var affT12 = ["OD", "20260630", "Report à nouveau", [["120000", "Résultat", "", "", 50000, 0], ["110000", "Report à nouveau", "", "", 0, 30000], ["457000", "Dividendes", "", "", 0, 20000]]];
verifie("Dix-huit mois, affectation « Report à nouveau » en cours d'exercice", b11([anT("20250401"), affT12].concat(regulier(2025, 4, 18)), "20260930").slice(0, 10), "01/04/2025");
var bqT12 = function (num) {
  var f = fec(); [anT("20260101")].concat(regulier(2026, 1, 9)).forEach(function (e) { f.ecr(e[0], e[1], e[2], e[3]); });
  var t = f.texte().split("\n");
  [["401000", "P1", "100,00", "0,00"], ["401000", "P2", "200,00", "0,00"], ["401000", "P3", "300,00", "0,00"], ["512000", "REL", "0,00", "600,00"]].forEach(function (x) { t.push(["BQ", "BQ", num, "20251215", x[0], x[0], "", "", x[1], "20251215", "Virement", x[2], x[3], "", "", "20251215", "", ""].join("\t")); });
  var a = C.analyse(F.lire(t.join("\n"), "123456789FEC20260930.txt"), null, {}), c = a.controles.filter(function (y) { return y.num === "31"; })[0];
  return a.exercice.debut.a + "-" + a.exercice.debut.m + " " + c.statut + " " + c.montant;
};
verifie("Neuf mois, une écriture de banque à quatre pièces, avec puis sans numéro", bqT12("900") + ", " + bqT12(""), "2026-1 anomalie 60000, 2026-1 anomalie 60000");
var sansNom = function (l) { var r = analyse2(l, null, "FEC 2026.txt", { taux: t44 }); return r.ex + " " + r["31"].statut + " " + r["31"].montant + " " + r["122"].statut; };
[anT("20260101"), ranOD("20260101", "Report à nouveau")].forEach(function (an, i) {
  verifie("Nom sans date de clôture, achat du 15/12/2025, reprise " + (i ? "en OD" : "au journal AN"), sansNom([egare("20251215"), an].concat(regulier(2026, 1, 12))), "01/01/2026-31/12/2026 anomalie 36000 conforme");
});
// 68 : part de chaque fournisseur, taux de TVA différents ou plusieurs noms sur la ligne de 408
var g68b = function (noms, od, plus) {
  var l = [ecrit("VE", "20261230", "411000", "706000", 100000)];
  for (var m = 1; m <= 11; m++) noms.forEach(function (n) { l.push(["AC", mois(2026, m, 5), n[0], [["606100", "Achats", "", "", n[1], 0], ["401000", "Fournisseurs", n[0], n[0], 0, n[1]]]]); });
  l.push(["OD", "20261130", "FNP", od.map(function (x) { return [x[0], x[1], "", "", x[2], x[3]]; })]);
  var f = fec(); l.slice(0, -1).forEach(function (e) { f.ecr(e[0], e[1], e[2], e[3]); });
  var t = f.texte().split("\n"), pose = function (num, date, ls) { ls.forEach(function (x) { t.push(["OD", "OD", num, date, x[0], x[0], "", "", "", date, x[1], (x[2] / 100).toFixed(2).replace(".", ","), (x[3] / 100).toFixed(2).replace(".", ","), "", "", date, "", ""].join("\t")); }); };
  pose("900", "20261130", od); (plus || []).forEach(function (p, i) { pose("90" + (i + 1), "20261210", p); });
  var c = C.analyse(F.lire(t.join("\n"), "123456789FEC20261231.txt"), null, {}).controles.filter(function (y) { return y.num === "68"; })[0];
  return c.statut + " " + (c.montant || 0) + " " + (c.tableau ? c.tableau.lignes.map(function (x) { return x[0]; }).join("+") : "");
};
var duo = [["EDF", 120000], ["LIBRAIRIE MOLLAT", 105500]], fnpD = [["606100", "FNP EDF", 100000, 0], ["606100", "FNP LIBRAIRIE MOLLAT", 100000, 0], ["445860", "TVA FNP", 25500, 0], ["408100", "FNP", 0, 225500]];
var repMollat = [["408100", "Extourne FNP LIBRAIRIE MOLLAT", 105500, 0], ["606100", "Extourne FNP LIBRAIRIE MOLLAT", 0, 100000], ["445860", "Extourne", 0, 5500]], repEdf = [["408100", "Extourne FNP EDF", 120000, 0], ["606100", "Extourne FNP EDF", 0, 100000], ["445860", "Extourne", 0, 20000]];
verifie("68 deux taux : FNP ouverte", g68b(duo, fnpD), "conforme 0 ");
verifie("68 deux taux : reprise à 5,5 %", g68b(duo, fnpD, [repMollat]), "justifier 105500 LIBRAIRIE MOLLAT");
verifie("68 deux taux : reprise à 20 %", g68b(duo, fnpD, [repEdf]), "justifier 120000 EDF");
verifie("68 deux taux : reprise par la facture, sans ligne de charge", g68b(duo, fnpD, [[["408100", "LIBRAIRIE MOLLAT", 105500, 0], ["401000", "LIBRAIRIE MOLLAT", 0, 105500]]]), "justifier 105500 LIBRAIRIE MOLLAT");
verifie("68 deux taux : reprise de la moitié d'EDF", g68b(duo, fnpD, [[["408100", "Extourne FNP EDF", 60000, 0], ["606100", "Extourne FNP EDF", 0, 50000], ["445860", "Extourne", 0, 10000]]]), "conforme 0 ");
var fnpS = [["606100", "FNP EDF", 100000, 0], ["616000", "FNP MAIF", 60000, 0], ["445860", "TVA FNP", 20000, 0], ["408100", "FNP", 0, 180000]];
verifie("68 EDF et MAIF sans TVA : reprise de MAIF", g68b([["EDF", 120000], ["MAIF", 60000]], fnpS, [[["408100", "Extourne FNP MAIF", 60000, 0], ["616000", "Extourne FNP MAIF", 0, 60000]]]), "justifier 60000 MAIF");
var duoT = [["EDF", 120000], ["ORANGE", 48000]], fnpT = function (o) { return [["606100", "FNP EDF", 100000, 0], ["626000", o, 40000, 0], ["445860", "TVA FNP", 28000, 0], ["408100", "FNP EDF ORANGE", 0, 168000]]; };
verifie("68 deux noms sur le 408 : FNP ouverte", g68b(duoT, fnpT("FNP ORANGE")), "conforme 0 ");
verifie("68 deux noms sur le 408 : reprise d'EDF", g68b(duoT, fnpT("FNP ORANGE"), [repEdf]), "justifier 120000 EDF");
verifie("68 deux noms sur le 408, ORANGE absent des charges : reprise d'EDF", g68b(duoT, fnpT("Téléphone"), [repEdf]), "justifier 120000 EDF");

// 42 : résultat plus ancien encore au compte 12 à la clôture N-1, puis accord avec une perte
function aff42(ancien, resultat, affecte, avecP) {
  var sens = function (c, m) { return [c, "Compte", "", "", m > 0 ? 0 : -m, m > 0 ? m : 0]; }, t = ancien + resultat;
  var p = [["AN", "20250101", "A nouveau", [sens("512000", -5000000 - ancien), sens("101000", 5000000)].concat(ancien ? [sens("120000", ancien)] : [])], ["BQ", "20250610", "Opération", [sens("512000", -resultat), sens(resultat > 0 ? "706000" : "606000", resultat)]]];
  var n = [["AN", "20260101", "A nouveau", [sens("512000", -5000000 - t), sens("101000", 5000000), sens("120000", t)]], ecrit("BQ", "20261220", "512000", "706000", 1000)];
  affecte.forEach(function (m) { n.push(["OD", "20260620", "Affectation", [sens("120000", -m), sens("110000", m)]]); });
  var c = analyse2(n, avecP === false ? null : p)["42"], d = c.piste && c.piste.lignes;
  return c.statut + " " + c.montant + (d && d[d.length - 1][2] !== c.montant ? " piste fausse" : "") + " " + c.message;
}
verifie("42 Résultats 2024 et 2025 affectés en 2026", aff42(300000, 1077600, [300000, 1077600]).split(" ").slice(0, 2).join(" "), "conforme 1377600");
verifie("42 Même dossier, sans FEC de N-1", aff42(300000, 1077600, [300000, 1077600], false).split(" ").slice(0, 2).join(" "), "conforme 1377600");
verifie("42 Résultat 2024 laissé au compte 12, avec et sans N-1", [true, false].map(function (p) { return aff42(300000, 1077600, [1077600], p).split(" ").slice(0, 2).join(" "); }).join(), "anomalie 300000,anomalie 300000");
verifie("42 Perte affectée : accord", aff42(0, -922400, [-922400]), "conforme -922400 Perte N-1 de 9 224,00 € affectée en totalité (110000 : 9 224,00 €).");
verifie("42 Perte non affectée : accord", /Perte N-1 de 9 224,00 € non affectée : /.test(aff42(0, -922400, [])), true);
verifie("42 Perte ancienne et bénéfice", aff42(-300000, 1077600, [777600]).split(" ").slice(0, 2).join(" "), "conforme 777600");
verifie("42 Affectation passée à l'envers", [aff42(0, 500000, [-500000]), aff42(0, -500000, [500000])].join(" | "), "anomalie 1000000 Bénéfice N-1 de 5 000,00 €, mais compte 12 crédité de 5 000,00 € au lieu d'être débité, à l'inverse d'une affectation (110000 : -5 000,00 €) : écart de 10 000,00 €. | anomalie -1000000 Perte N-1 de 5 000,00 €, mais compte 12 débité de 5 000,00 € au lieu d'être crédité, à l'inverse d'une affectation (110000 : -5 000,00 €) : écart de 10 000,00 €.");
[[300000, 1077600, [300000, 1077600]], [300000, 1077600, [1077600]], [300000, 1077600, []], [-300000, 300000, []]].forEach(function (t) { console.log("      " + aff42(t[0], t[1], t[2])); });

console.log(echecs ? echecs + " échec(s)" : "Tous les contrôles sont bons.");
process.exit(echecs ? 1 : 0);
