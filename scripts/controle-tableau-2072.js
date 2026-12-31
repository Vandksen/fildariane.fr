// Contrôles du Tableau de passage 2072 (tableau-2072-moteur.js). Attendus calculés à la main, données fictives.
// À lancer depuis la racine du dépôt : node scripts/controle-tableau-2072.js
"use strict";
var T = require("../tableau-2072-moteur.js"), F = require("../fec-moteur.js"), echecs = 0;
function verifie(nom, obtenu, attendu) {
  var a = JSON.stringify(obtenu), b = JSON.stringify(attendu), bon = a === b;
  if (!bon) echecs++;
  console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : obtenu " + a + ", attendu " + b));
}
var ENTETE = "JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise";
// Écritures : [journal, date AAAAMMJJ, libellé, [[compte, débit, crédit, tiers, lettrage]]].
function fec(ecritures) {
  var l = [ENTETE];
  ecritures.forEach(function (e, i) {
    var s = e[3].reduce(function (t, x) { return t + Math.round(x[1] * 100) - Math.round(x[2] * 100); }, 0);
    if (s) throw new Error("écriture d'essai déséquilibrée : " + e[2]);
    e[3].forEach(function (x) { l.push([e[0], e[0], i + 1, e[1], x[0], "Compte " + x[0], x[3] || "", x[3] || "", "P" + (i + 1), e[1], e[2], x[1].toFixed(2).replace(".", ","), x[2].toFixed(2).replace(".", ","), x[4] || "", "", e[1], "", ""].join("\t")); });
  });
  return F.lire(l.join("\n"), "ESSAI").lignes;
}
function ligne(t, compte) { var r = null; t.sections.forEach(function (s) { s.lignes.forEach(function (l) { if (l.compte === compte) r = [l.solde, l.a, l.b, l.c, l.d, l.total]; }); }); return r; }
function passe(ecritures, prec, choix, corr, lots) { var a = T.analyse(fec(ecritures), prec ? fec(prec) : null); return { a: a, t: T.tableau(a, choix || {}, corr || [], lots || 0) }; }
// Colonnes attendues : solde, a (+N), b (−N-1), c (−N), d (+N-1), total. En centimes.
var r;

// 10. Loyers
r = passe([["VE", "20261201", "Loyer", [[411000, 1200, 0, "L1"], [708300, 0, 1000], [445710, 0, 200]]]]);
verifie("loyer impayé : retiré hors taxes", ligne(r.t, "708300"), [100000, 0, 0, -100000, 0, 0]);
r = passe([["VE", "20261201", "Loyer", [[411000, 1200, 0, "L1"], [708300, 0, 1000], [445710, 0, 200]]], ["BQ", "20261210", "Acompte", [[512000, 600, 0], [411000, 0, 600, "L1"]]]]);
verifie("loyer réglé pour moitié", ligne(r.t, "708300"), [100000, 0, 0, -50000, 0, 50000]);
verifie("encaissement contrôlé hors taxes", [r.a.encaisse.ttc, r.a.encaisse.ht], [60000, 50000]);
r = passe([["AN", "20260101", "À nouveaux", [[512000, 500, 0], [487000, 0, 500]]], ["OD", "20260101", "Extourne PCA", [[487000, 500, 0], [708300, 0, 500]]], ["OD", "20261231", "PCA", [[708300, 700, 0], [487000, 0, 700]]]],
  null);
verifie("produits constatés d'avance N et N-1", ligne(r.t, "708300"), [-20000, 70000, -50000, 0, 0, 0]);
r = passe([["OD", "20261231", "Créance perdue", [[654000, 300, 0], [411000, 0, 300, "L1"]]], ["VE", "20260101", "Loyer", [[411000, 300, 0, "L1"], [708300, 0, 300]]]]);
verifie("créance irrécouvrable : aucun loyer imposé", r.t.foncier, 0);

// 20. Charges
r = passe([["AC", "20261215", "Toiture", [[615200, 1000, 0], [445660, 200, 0], [401000, 0, 1200, "F1"]]]]);
verifie("facture impayée : réintégrée hors taxes", ligne(r.t, "615200"), [-100000, 100000, 0, 0, 0, 0]);
r = passe([["AN", "20260101", "À nouveaux", [[101000, 480, 0], [408100, 0, 480]]], ["OD", "20260101", "Extourne FNP", [[408100, 480, 0], [622600, 0, 400], [445860, 0, 80]]], ["BQ", "20260110", "Honoraires", [[622600, 400, 0], [445660, 80, 0], [512000, 0, 480]]],
  ["OD", "20261231", "FNP", [[622600, 450, 0], [445860, 90, 0], [408100, 0, 540]]]]);
verifie("factures non parvenues N et N-1", ligne(r.t, "622600"), [-45000, 45000, -40000, 0, 0, -40000]);
r = passe([["AN", "20260101", "À nouveaux", [[486000, 300, 0], [101000, 0, 300]]], ["OD", "20260101", "Extourne CCA", [[616000, 300, 0], [486000, 0, 300]]], ["BQ", "20260701", "Assurance", [[616000, 800, 0], [512000, 0, 800]]], ["OD", "20261231", "CCA", [[486000, 350, 0], [616000, 0, 350]]]]);
verifie("charges constatées d'avance N et N-1", ligne(r.t, "616000"), [-75000, 0, 0, -35000, 30000, -80000]);
r = passe([["OD", "20261231", "Intérêts courus", [[661100, 120, 0], [168800, 0, 120]]]]);
verifie("intérêts courus non payés", ligne(r.t, "661100"), [-12000, 12000, 0, 0, 0, 0]);

// 30. Ouverture : FEC N-1, puis estimation
var N = [["AN", "20260101", "À nouveaux", [[411000, 1200, 0, "L1", "A"], [401000, 0, 600, "F1", "B"], [101000, 0, 600]]],
  ["BQ", "20260105", "Règlement", [[512000, 1200, 0], [411000, 0, 1200, "L1", "A"]]], ["BQ", "20260106", "Paiement", [[401000, 600, 0, "F1", "B"], [512000, 0, 600]]]];
var N1 = [["VE", "20251201", "Loyer", [[411000, 1200, 0, "L1"], [708300, 0, 1000], [445710, 0, 200]]], ["AC", "20251210", "Entretien", [[615200, 500, 0], [445660, 100, 0], [401000, 0, 600, "F1"]]]];
r = passe(N, N1);
verifie("FEC N-1 : loyer N-1 encaissé", ligne(r.t, "708300"), [0, 0, 0, 0, 100000, 100000]);
verifie("FEC N-1 : charge N-1 payée", ligne(r.t, "615200"), [0, 0, -50000, 0, 0, -50000]);
verifie("FEC N-1 : rien d'estimé, rien d'oublié, ouverture concordante", [r.a.detail.filter(function (d) { return d.estime; }).length, r.a.nonVentiles.length, r.a.ecartN1.length], [0, 0, 0]);
r = passe(N);
verifie("sans facture d'origine : soldes signalés, pas inventés", [r.a.nonVentiles.length, r.t.foncier], [2, 0]);

// 40. Classement, corrections, forfait
var B = [["BQ", "20260301", "Banque", [[627000, 50, 0], [512000, 0, 50]]], ["OD", "20261231", "Dotation", [[681120, 900, 0], [281300, 0, 900]]], ["BQ", "20260401", "Loyer", [[512000, 2000, 0], [708300, 0, 2000]]]];
r = passe(B, null, {}, [], 3);
verifie("frais bancaires et dotation non repris, forfait de 3 lots", [r.t.totalHors, r.t.forfait, r.t.foncier], [-95000, -6000, 194000]);
r = passe(B, null, { "627000": "interets" }, [{ compte: "615200", colonne: "b", montant: -10000, motif: "essai" }], 0);
verifie("reclassement et correction sur un compte absent", [ligne(r.t, "627000"), ligne(r.t, "615200"), r.t.foncier], [[-5000, 0, 0, 0, 0, -5000], [0, 0, -10000, 0, 0, -10000], 185000]);
verifie("un loyer ne se range pas en charges", [T.permis("708300", "taxes"), T.permis("615200", "loyers"), T.permis("654000", "loyers")], [false, false, true]);
verifie("le passage se recoupe", r.a.resultat - r.t.totalHors + r.t.regul + r.t.forfait, r.t.foncier);

// 45. Parts et lots proposés d'après le FEC
var AFF = [["OD", "20260615", "Affectation", [[120000, 1000, 0], [455100, 0, 750], [455200, 0, 250]]], ["BQ", "20260616", "Retrait", [[455100, 300, 0], [512000, 0, 300]]]];
verifie("parts lues dans l'affectation, retraits ignorés", T.partsAffectees(fec(AFF)), { "455100": 75, "455200": 25 });
verifie("sans affectation : aucune part proposée", T.partsAffectees(fec(AFF.slice(1))), null);
verifie("un lot par compte de loyers mouvementé", T.lotsProposes(T.analyse(fec([["BQ", "20260101", "Loyers", [[512000, 300, 0], [708300, 0, 100], [708310, 0, 200]]]]), null)), 2);

// 48. Règles de classement : [compte, libellé, solde en centimes] → [section, à classer]
[["616900", "Assurance sur emprunt", 0, "interets", false], ["616000", "Assurance emprunteur ADI", 0, "interets", false], ["616000", "Assurance immeuble", 0, "assurance", false],
  ["627200", "Commission sur emprunt", 0, "interets", false], ["627000", "Frais bancaires", 0, "hors", false],
  ["635150", "Contribution revenus locatifs", 0, "taxes", false], ["695000", "CRL 2026", 0, "taxes", false], ["695100", "Impôt sur les sociétés", 0, "hors", false],
  ["635120", "Taxe foncière bureaux", 0, "taxes", false], ["635120", "Taxe foncière et TEOM", 0, "taxes", false], ["635120", "Taxe bureaux Épinal", 0, "taxes", true],
  ["635130", "Taxe sur les ordures ménagères", 0, "hors", true], ["635110", "Cotisation foncière des entreprises", 0, "taxes", false], ["635800", "CFE 2026", 0, "taxes", false],
  ["635800", "Taxe annuelle bureaux Île-de-France", 0, "hors", false], ["635800", "Taxe sur les bureaux", 0, "hors", true], ["635800", "Divers", 0, "taxes", true], ["635410", "Droits de mutation", 0, "hors", false],
  ["658000", "Écart de règlement", -312, "hors", false], ["658000", "Indemnité", -10000, "hors", true], ["658200", "Pénalités", -9999, "hors", false], ["671200", "Indemnité d'éviction", -900000, "hors", true],
  ["708801", "Refacturation de charges", 0, "loyers", false], ["758800", "Dépôt de garantie conservé", 0, "hors", true]].forEach(function (x) {
  var k = T.classe(x[0], x[1], x[2]);
  verifie("classement " + x[0] + " " + x[1] + (x[2] ? ", " + x[2] / 100 + " €" : ""), [k.section, k.doute, !!k.motif], [x[3], x[4], true]);
});
verifie("ligne de la 2072-S et de la 2072-C", [T.ligne2072("interets", false), T.ligne2072("interets", true), T.ligne2072("hors", true)], ["ligne 17", "ligne 20", ""]);
var ANCIEN = T.analyse(fec([["OD", "20260301", "Droits", [[635410, 700, 0], [512000, 0, 700]]], ["OD", "20260302", "Taxe foncière", [[635120, 900, 0], [512000, 0, 900]]]]), null);
verifie("dossier d'avant la révision : le compte qui change est cité", T.classementRevu(ANCIEN, {}), [{ compte: "635410", avant: "taxes", apres: "hors" }]);
verifie("dossier d'avant la révision : un compte classé par l'utilisateur ne bouge pas", T.classementRevu(ANCIEN, { "635410": "taxes" }), []);
verifie("achat de terrain : hors de l'alerte sur les travaux", T.analyse(fec([["AC", "20260301", "Achat", [[211000, 500, 0], [213000, 800, 0], [512000, 0, 1300]]]]), null).immobilise, 80000);

// 50. Répartition au prorata des parts, au centime
verifie("trois parts égales : le total est conservé", T.repartit(10000, [{ parts: 1 }, { parts: 1 }, { parts: 1 }], 3).reduce(function (s, x) { return s + x; }, 0), 10000);
verifie("déficit réparti", T.repartit(-10000, [{ parts: 75 }, { parts: 25 }], 100), [-7500, -2500]);

// 60. Annexe 2 et lignes 111 à 114 de la 2044
verifie("2044 : bénéfice, arrondi à l'euro", T.report2044([891000, 235540, 108060]), { l111: 8910, l112: 2355, l113: 1081, l114: 5474 });
verifie("2044 : déficit", T.report2044([500050, 1200049, 100000]), { l111: 5001, l112: 12000, l113: 1000, l114: -7999 });
verifie("2044 : montant négatif, arrondi symétrique", T.report2044([-150, 0, 0]).l111, -2);
var faux = { sections: [{ cle: "loyers", totaux: { total: 1000001 } }, { cle: "interets", totaux: { total: -200000 } }] }, trois = [{ parts: 1 }, { parts: 1 }, { parts: 1 }];
var an2 = T.annexe2(faux, trois, 3, T.repartit(-300001, trois, 3)), sommeDe = function (k) { return an2.reduce(function (s, x) { return s + x[k]; }, 0); };
verifie("Annexe 2 : les totaux sont conservés", [sommeDe(0), sommeDe(1), sommeDe(2)], [1000001, 1100002, 200000]);
verifie("Annexe 2 : sans parts", T.annexe2(faux, trois, 0, [null, null, null]), [null, null, null]);

console.log(echecs ? "\n" + echecs + " échec(s)" : "\nTout est juste.");
process.exit(echecs ? 1 : 0);
