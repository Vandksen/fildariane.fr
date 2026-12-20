// Contrôles du moteur de la Revue assistée des tiers (revue-tiers-moteur.js) et du lettrage
// partagé (lettrage.js). À lancer depuis la racine du dépôt : node scripts/controle-revue-tiers.js
// Les grands livres ci-dessous sont fictifs : un compte par situation du cahier des charges.
"use strict";
var R = require("../revue-tiers-moteur.js");
var L = require("../lettrage.js");
var echecs = 0;
function verifie(nom, obtenu, attendu) {
  var bon = JSON.stringify(obtenu) === JSON.stringify(attendu);
  if (!bon) echecs++;
  console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : obtenu " + JSON.stringify(obtenu) + ", attendu " + JSON.stringify(attendu)));
}
// Grand livre en tableau, comme une feuille Excel : les cas sont écrits compte par compte, une
// ligne de titre ["401ALPHA", "Alpha"] puis les écritures [date, jnl, pièce, facture, libellé,
// débit, lettrage, crédit, solde], et mis à plat avec une colonne « Compte ».
var TITRES = ["Compte", "Intitulé", "Date", "Code Journal", "N° Pièce", "N° Facture", "Libellé", "Débit", "Lettrage", "Crédit"];
function aPlat(lignesGl) {
  var compte = ["", ""], lignes = [TITRES];
  lignesGl.forEach(function (l) {
    if (l.length <= 2) compte = [l[0], l[1] || ""];
    else lignes.push(compte.concat(l.slice(0, 8)));
  });
  return lignes;
}
function tab(lignesGl) { return R.lireTableau(aPlat(lignesGl)); }

// --- Montants et dates ---
verifie("montant 1 234,56", R.centimes("1 234,56"), 123456);
verifie("montant 1.234,56", R.centimes("1.234,56"), 123456);
verifie("montant 1234.56", R.centimes("1234.56"), 123456);
verifie("montant (12,00)", R.centimes("(12,00)"), -1200);
verifie("montant 12,00-", R.centimes("12,00-"), -1200);
verifie("date 15/10/26", R.lireDate("15/10/26"), { a: 2026, m: 10, j: 15 });
verifie("date 20261015", R.lireDate("20261015"), { a: 2026, m: 10, j: 15 });
verifie("3 mois avant le 31/12/2026", R.moisAvant({ a: 2026, m: 12, j: 31 }, 3), { a: 2026, m: 9, j: 30 });
verifie("6 mois avant le 31/08/2026", R.moisAvant({ a: 2026, m: 8, j: 31 }, 6), { a: 2026, m: 2, j: 28 });

// --- Lettrage partagé ---
var lignes = [100, 250, 400, 650].map(function (v, k) { return { v: v * 100, ordre: k }; });
var r = L.cherche(lignes, [65000], 0, 3);
verifie("combinaisons de 650 €", r.trouvees.map(function (t) { return t.lignes.map(function (l) { return l.v / 100; }).sort(); }), [[650], [250, 400]]);

// --- Journaux ---
verifie("AC = achats", R.devineJournal("AC").type, "achats");
verifie("VTE = ventes", R.devineJournal("VTE").type, "ventes");
verifie("CIC = banque", R.devineJournal("CIC").type, "banque");
verifie("BQ2 = banque", R.devineJournal("BQ2").type, "banque");
verifie("OD = od", R.devineJournal("OD"), { type: "od", devine: true });
verifie("AN = à nouveaux", R.devineJournal("AN"), { type: "an", devine: true });
verifie("RAN = à nouveaux", R.devineJournal("RAN").type, "an");
verifie("245 à mapper", R.devineJournal("245"), { type: "od", devine: false });

// --- Lecture d'un grand livre en tableau (classeur Excel), données fictives ---
// Titres d'un export de logiciel : lettrage provisoire et définitif, type de pièce, journaux
// numérotés ; montants en nombres ou en texte, dates en texte ou en n° de série Excel.
var XL = [
  ["Grand livre fournisseurs au 31/12/2026"],
  [],
  ["Compte", "Débit", "Crédit", "Date", "Contre Partie", "Libellé", "N° Piece", "Type", "Lettr. Provisoire", "Lettr. Définitf", "Code Journal", "Echeance"],
  ["FALPHA", 0, 1200, "15/11/2026", "601000", "FAC 101 ALPHA", "D26110001", "FF", "01A", "A", "001", "15/12/2026"],
  ["FALPHA", 1200, 0, 46371, "512000", "VIR ALPHA", "VI0001", "RF", "01A", "A", "010", null],
  ["FALPHA", 0, "300,00", "02/12/2026", null, "FAC 102 ALPHA", "D26120002", "FF", "01B", null, "001", null],
  ["FALPHA", "300,00", 0, "20/12/2026", null, "VIR ALPHA", "VI0002", "RF", "01B", null, "010", null],
  ["FBETA", 0, 800, "10/05/2026", null, "FAC BETA", "D26050003", "FF", null, null, "001", null],
  ["FBETA", 50, 0, "12/05/2026", null, "AVOIR BETA", "D26050004", "FF", null, null, "001", null],
  ["FBETA", 100, 0, "20/12/2026", null, "PRLV BETA", "0000000", null, null, null, "012", null],
  [null, 1650, 2300, null, null, "Total", null, null, null, null, null, null],
  ["", 0, 0, "31/12/2026", null, "Ligne vide", null, null, null, null, "004", null]
];
var lu = R.lireTableau(XL);
verifie("tableau : comptes lus", lu.comptes.map(function (c) { return c.numero + " (" + c.lignes.length + ")"; }), ["FALPHA (4)", "FBETA (3)"]);
verifie("tableau : date en n° de série", R.dateFr(lu.comptes[0].lignes[1].date), "15/12/2026");
verifie("tableau : montants en nombre et en texte", lu.comptes[0].lignes.map(function (l) { return l.debit - l.credit; }), [-120000, 120000, -30000, 30000]);
verifie("tableau : lettrage définitif seul (clé provisoire)", lu.comptes[0].lignes.map(function (l) { return l.lettrage; }), ["01A", "01A", "", ""]);
verifie("tableau : lignes écartées", lu.ecartees.map(function (e) { return e.motif; }), ["total, report ou solde", "ligne sans montant"]);
verifie("tableau : débit égal au crédit écarté", R.lireTableau([["Compte", "Date", "Débit", "Crédit"], ["FX", "01/12/2026", "10,00", "10,00"]]).ecartees.map(function (e) { return e.motif; }), ["ligne sans montant (débit égal au crédit)"]);
verifie("tableau : titres introuvables", R.lireTableau([["Date", "Montant"]]).titresManquants, true);
verifie("journaux d'après la colonne Type", R.journaux(lu).map(function (j) { return j.code + ":" + j.type + (j.devine ? "" : "?"); }), ["001:achats?", "010:banque?", "012:od?"]);
var REF = R.lireJournaux([
  "                Liste des Codes Journaux                  02/06/2014",
  "      N°         Code        Type            compte                          Libelle",
  "1           AC                                         ACHATS",
  "4           OD           CL                            OPERATIONS DIVERSES",
  "5           AN           AN                            A NOUVEAU",
  "8           CC                                         FACT POUR CPT SU",
  "10          BQ                      512100             BANQUE DU NORD",
  "12          CX                      512300             BANQUE DU SUD",
  "Nombre de lignes :      6"
].join("\n"));
verifie("référentiel des journaux", REF.map(function (r) { return r.numero + " " + r.code + " " + r.type + " " + r.libelle; }),
        ["1 AC achats ACHATS", "4 OD od OPERATIONS DIVERSES", "5 AN an A NOUVEAU", "8 CC null FACT POUR CPT SU", "10 BQ banque BANQUE DU NORD", "12 CX banque BANQUE DU SUD"]);
verifie("journaux d'après le référentiel", R.journaux(lu, REF).map(function (j) { return j.code + ":" + j.type + (j.devine ? "" : "?") + ":" + j.libelle; }),
        ["001:achats:AC — ACHATS", "010:banque:BQ — BANQUE DU NORD", "012:banque:CX — BANQUE DU SUD"]);
var ax = R.analyser(lu, { sens: "fournisseurs", dateAnalyse: { a: 2026, m: 12, j: 31 } });
verifie("tableau : avoir FF au débit, règlement sans type en banque", ax.fiches[1].ouvertes.map(function (l) { return l.nature; }), ["facture", "avoir", "reglement"]);
verifie("tableau : lettrage provisoire laissé ouvert", ax.fiches[0].ouvertes.map(function (l) { return l.piece; }), ["D26120002", "VI0002"]);

// --- Situations côté fournisseurs, au 31/12/2026 ---
var reglages = { sens: "fournisseurs", dateAnalyse: { a: 2026, m: 12, j: 31 }, delai: 3, seuilLitige: 6 };
function analyse(lignesGl, autres) {
  var o = {};
  for (var k in reglages) o[k] = reglages[k];
  for (k in autres || {}) o[k] = autres[k];
  return R.analyser(tab(lignesGl), o);
}
function resume(f) { return { numero: f.numero, situations: f.situations.map(function (s) { return s.numero; }), codes: f.codes, ok: f.ok, motifOk: f.motifOk, okPartiel: f.okPartiel }; }

var a = analyse([
  ["401OK", "Factures récentes"],
  ["15/10/2026", "AC", "1", "", "Facture", "", "", "100,00", ""],
  ["20/11/2026", "AC", "2", "", "Facture", "", "", "200,00", ""],
  ["401SOLDE", "Tout lettré"],
  ["15/10/2026", "AC", "3", "", "Facture", "", "AB", "100,00", ""],
  ["20/11/2026", "BQ", "4", "", "Virement", "100,00", "AB", "", ""],
  ["401AVOIR", "Facture et avoir"],
  ["15/11/2026", "AC", "5", "", "Facture", "", "", "100,00", ""],
  ["20/11/2026", "AC", "6", "", "Avoir sur facture", "30,00", "", "", ""],
  ["401MIXTE", "Factures et paiements sans correspondance"],
  ["15/11/2026", "AC", "7", "", "Facture", "", "", "100,00", ""],
  ["20/12/2026", "BQ", "8", "", "Virement", "70,00", "", "", ""],
  ["401RAPPRO", "Paiement qui solde deux factures"],
  ["15/11/2026", "AC", "9", "", "Facture", "", "", "100,00", ""],
  ["16/11/2026", "AC", "10", "", "Facture", "", "", "250,00", ""],
  ["20/12/2026", "BQ", "11", "", "Virement", "350,00", "", "", ""],
  ["401PAIEMENTS", "Uniquement des paiements"],
  ["20/12/2026", "BQ", "12", "", "Virement", "40,00", "", "", ""],
  ["21/12/2026", "BQ", "13", "", "Virement", "45,00", "", "", ""],
  ["401VIEUX", "Factures anciennes et récentes"],
  ["15/04/2026", "AC", "14", "", "Facture", "", "", "100,00", ""],
  ["15/08/2026", "AC", "15", "", "Facture", "", "", "100,00", ""],
  ["10/12/2026", "AC", "16", "", "Facture", "", "", "100,00", ""]
]);
var parNumero = {};
a.fiches.forEach(function (f) { parNumero[f.numero] = resume(f); });
verifie("31 compte OK", parNumero["401OK"], { numero: "401OK", situations: [31], codes: [], ok: true, motifOk: "OK : 2 factures, la plus ancienne du 15/10/2026", okPartiel: "" });
verifie("compte soldé absent", parNumero["401SOLDE"], undefined);
verifie("32 avoir ouvert", parNumero["401AVOIR"].codes, ["C1"]);
verifie("32 facture récente citée en OK", parNumero["401AVOIR"].okPartiel, "OK : 1 facture du 15/11/2026 de moins de 3 mois");
verifie("33 mixte", [parNumero["401MIXTE"].situations, parNumero["401MIXTE"].codes], [[33], ["C6"]]);
verifie("34 rapprochement proposé", [parNumero["401RAPPRO"].situations, parNumero["401RAPPRO"].codes], [[34], ["C14"]]);
var fr = a.fiches.filter(function (f) { return f.numero === "401RAPPRO"; })[0];
verifie("34 question remplie", fr.question.indexOf("Le règlement de 350,00 Euros du 20.12.2026 semble correspondre"), 0);
verifie("35 uniquement des paiements", [parNumero["401PAIEMENTS"].situations, parNumero["401PAIEMENTS"].codes], [[35], ["C11"]]);
verifie("36 et 37 factures anciennes", [parNumero["401VIEUX"].situations, parNumero["401VIEUX"].codes], [[36, 37], ["C5"]]);
verifie("37 litige sur la facture d'avril", a.fiches.filter(function (f) { return f.numero === "401VIEUX"; })[0].blocs.litige.lignes.map(function (l) { return l.piece; }), ["14"]);
verifie("36 facture récente citée en OK", parNumero["401VIEUX"].okPartiel, "OK : 1 facture du 10/12/2026 de moins de 3 mois");
verifie("récapitulatif", [a.recap.comptes, a.recap.soldes, a.recap.ok, a.recap.questions], [7, 1, 1, 5]);

// Rapprochement rejeté par le collaborateur : retour à la situation 33.
var cle = fr.rapprochements[0].cle;
var b = analyse([
  ["401RAPPRO", "Paiement qui solde deux factures"],
  ["15/11/2026", "AC", "9", "", "Facture", "", "", "100,00", ""],
  ["16/11/2026", "AC", "10", "", "Facture", "", "", "250,00", ""],
  ["20/12/2026", "BQ", "11", "", "Virement", "350,00", "", "", ""]
], { rejets: (function () { var o = {}; o[cle] = true; return o; })() });
verifie("rapprochement rejeté -> 33", resume(b.fiches[0]).codes, ["C13"]);

// 21 — Dates : un paiement n'est pas rapproché de factures postérieures (acompte de mars,
// factures d'octobre).
var dt = analyse([
  ["401DATE", ""],
  ["15/03/2026", "BQ", "1", "", "Virement acompte", "300,00", "", "", ""],
  ["10/10/2026", "AC", "2", "", "Facture Q1", "", "", "100,00", ""],
  ["12/10/2026", "AC", "3", "", "Facture Q2", "", "", "200,00", ""]
]);
verifie("21 facture postérieure au paiement : pas de rapprochement", dt.fiches[0].rapprochements.length, 0);

// 22 — Ordre : le paiement du 15/11 solde exactement Q1 + Q2 ; celui du 01/10 (même montant
// qu'une facture plus ancienne) ne les lui prend plus.
var od = analyse([
  ["401ORDRE", ""],
  ["01/09/2026", "AC", "1", "", "Facture ancienne", "", "", "300,00", ""],
  ["01/10/2026", "BQ", "2", "", "Virement", "300,00", "", "", ""],
  ["10/10/2026", "AC", "3", "", "Facture Q1", "", "", "100,00", ""],
  ["12/10/2026", "AC", "4", "", "Facture Q2", "", "", "200,00", ""],
  ["15/11/2026", "BQ", "5", "", "Virement Q1 Q2", "300,00", "", "", ""]
]);
verifie("22 deux paiements de 300 : chacun ses factures", od.fiches[0].rapprochements.map(function (r) { return [r.reglement.piece, r.lignes.map(function (l) { return l.piece; })]; }),
  [["2", ["1"]], ["5", ["3", "4"]]]);

// 23 — Compte soldé mais non lettré : à nouveau de 2 100 soldé par deux virements de 1 050.
var sl = analyse([
  ["401SOLDENL", ""],
  ["01/01/2026", "AN", "AN1", "", "A nouveau", "", "", "2 100,00", ""],
  ["15/02/2026", "BQ", "1", "", "Virement", "1 050,00", "", "", ""],
  ["15/03/2026", "BQ", "2", "", "Virement", "1 050,00", "", "", ""]
]);
verifie("23 soldé non lettré : OK à lettrer, sans question", [sl.fiches[0].ok, sl.fiches[0].codes, sl.fiches[0].motifOk], [true, [], "OK : 3 pièces à lettrer"]);
// 23 — Facture réglée en deux fois, avec une autre facture récente à côté.
var dx = analyse([
  ["401DEUXFOIS", ""],
  ["10/06/2026", "AC", "1", "", "Facture", "", "", "1 000,00", ""],
  ["10/07/2026", "BQ", "2", "", "Virement", "600,00", "", "", ""],
  ["10/08/2026", "BQ", "3", "", "Virement", "400,00", "", "", ""],
  ["20/12/2026", "AC", "4", "", "Facture", "", "", "50,00", ""]
]);
verifie("23 facture soldée par deux paiements : à lettrer", [dx.fiches[0].ok, dx.fiches[0].aLettrer.map(function (g) { return g.lignes.map(function (l) { return l.piece; }); })], [true, [["1", "2", "3"]]]);
// 23 — Un paiement rejeté par le collaborateur n'est pas lettré d'office.
var rj = analyse([
  ["401RAPPRO", ""],
  ["15/11/2026", "AC", "9", "", "Facture", "", "", "100,00", ""],
  ["16/11/2026", "AC", "10", "", "Facture", "", "", "250,00", ""],
  ["20/12/2026", "BQ", "11", "", "Virement", "350,00", "", "", ""]
], { rejets: (function () { var o = {}; o[cle] = true; return o; })() });
verifie("23 rapprochement rejeté : pas de lettrage d'office", [rj.fiches[0].ok, rj.fiches[0].aLettrer.length], [false, 0]);

// 36 — Rapprochement validé : pièces à lettrer, plus de question au client.
var vl = analyse([
  ["401RAPPRO", ""],
  ["15/11/2026", "AC", "9", "", "Facture", "", "", "100,00", ""],
  ["16/11/2026", "AC", "10", "", "Facture", "", "", "250,00", ""],
  ["20/12/2026", "BQ", "11", "", "Virement", "350,00", "", "", ""],
  ["21/12/2026", "BQ", "12", "", "Virement", "40,00", "", "", ""]
], { valides: (function () { var o = {}; o[cle] = true; return o; })() });
verifie("36 rapprochement validé : à lettrer, reste la question du paiement seul", [vl.fiches[0].codes, vl.fiches[0].aLettrer[0].lignes.map(function (l) { return l.piece; })], [["C10"], ["9", "10", "11"]]);

// Deux combinaisons possibles : aucune proposition.
var c = analyse([
  ["401DOUBLE", ""],
  ["15/11/2026", "AC", "1", "", "Facture", "", "", "100,00", ""],
  ["16/11/2026", "AC", "2", "", "Facture", "", "", "100,00", ""],
  ["20/12/2026", "BQ", "3", "", "Virement", "100,00", "", "", ""]
]);
verifie("combinaison ambiguë -> 33", resume(c.fiches[0]).situations, [33]);

// Écritures après la date d'analyse : facture lettrée en janvier avec un règlement postérieur,
// et règlement postérieur non lettré qui solde une facture.
var d = analyse([
  ["401APRES", ""],
  ["15/11/2026", "AC", "1", "", "Facture", "", "C", "100,00", ""],
  ["10/01/2027", "BQ", "2", "", "Virement", "100,00", "C", "", ""],
  ["20/11/2026", "AC", "3", "", "Facture", "", "", "80,00", ""],
  ["12/01/2027", "BQ", "4", "", "Virement", "80,00", "", "", ""]
]);
verifie("réglées après la clôture : compte OK", [resume(d.fiches[0]).ok, d.fiches[0].motifOk], [true, "OK : 2 pièces réglées après le 31/12/2026"]);
verifie("solde à la date d'analyse", d.fiches[0].solde, -18000);

// Lettrage partiel (minuscules) et écriture d'OD.
var e = analyse([
  ["401PARTIEL", ""],
  ["15/11/2026", "AC", "1", "", "Facture", "", "a", "100,00", ""],
  ["20/11/2026", "OD", "2", "", "Compensation", "40,00", "a", "", ""]
]);
verifie("lettrage partiel repéré", [e.fiches[0].partiel, e.fiches[0].od], [true, true]);
verifie("OD au débit : écriture interne, pas un paiement", e.fiches[0].ouvertes.map(function (l) { return l.nature; }), ["facture", "od"]);

// Avoir reconnu à sa mention, hors journal d'achats.
var g = analyse([
  ["401AV", ""],
  ["15/11/2026", "OD", "AV-12", "", "Remise", "30,00", "", "", ""],
  ["16/11/2026", "OD", "13", "", "Avoir commercial", "20,00", "", "", ""],
  ["17/11/2026", "OD", "14", "", "Régularisation", "10,00", "", "", ""]
]);
verifie("avoir à la mention AV ou avoir", g.fiches[0].ouvertes.map(function (l) { return l.nature; }), ["avoir", "avoir", "od"]);

// Journal numéroté mappé à la main en banque.
var h = analyse([
  ["401NUM", ""],
  ["15/11/2026", "AC", "1", "", "Facture", "", "", "100,00", ""],
  ["20/12/2026", "245", "2", "", "Virement", "100,00", "", "", ""]
], { journaux: { "245": "banque" } });
verifie("journal 245 en banque : rapprochement", resume(h.fiches[0]).situations, [34]);

// Recherche dans les autres comptes.
var k = analyse([
  ["401FACT", ""],
  ["15/11/2026", "AC", "1", "", "Facture", "", "", "123,45", ""],
  ["401DOUBLON", ""],
  ["20/12/2026", "BQ", "2", "", "Virement", "123,45", "", "", ""]
], { autresComptes: true });
verifie("autre compte : rapprochement proposé", [resume(k.fiches[0]).situations, k.fiches[0].rapprochements[0].autreCompte.numero], [[34], "401DOUBLON"]);
verifie("autre compte : paiement rapproché ailleurs", [k.fiches[1].ok, k.fiches[1].motifOk], [true, "OK : paiement rapproché d'une facture du compte 401FACT"]);

// --- Côté clients ---
var cl = R.analyser(tab([
  ["411VIEUX", "Client ancien"],
  ["15/06/2026", "VT", "1", "", "Facture", "200,00", "", "", ""],
  ["411ENC", "Encaissement seul"],
  ["20/12/2026", "BQ", "2", "", "Remise de chèque", "", "", "90,00", ""],
  ["411MIX", "Mixte"],
  ["15/11/2026", "VT", "3", "", "Facture", "150,00", "", "", ""],
  ["16/11/2026", "VT", "4", "", "Facture", "60,00", "", "", ""],
  ["20/12/2026", "BQ", "5", "", "Virement", "", "", "100,00", ""]
]), { sens: "clients", dateAnalyse: { a: 2026, m: 12, j: 31 } });
verifie("46 client ancien + créance douteuse", [resume(cl.fiches[0]).situations, resume(cl.fiches[0]).codes, !!cl.fiches[0].blocs.douteuse], [[46], ["E7"], true]);
verifie("45 encaissement seul", resume(cl.fiches[1]).codes, ["E5"]);
verifie("43 mixte clients", resume(cl.fiches[2]).codes, ["E12"]);

// --- Ancienneté sur la date de facture, quand le tableau la donne ---
var df = R.lireTableau([["Compte", "Date", "Date facture", "Code journal", "Libellé", "Débit", "Crédit"],
                        ["FDUPONT", "10/12/2026", "01/08/2026", "AC", "Facture Dupont", "", "500,00"]]);
verifie("ancienneté sur la date de facture", resume(R.analyser(df, reglages).fiches[0]).situations, [36]);

// --- Édition PDF ACD (« Edition des grands livres »), données fictives ---
// Même structure que le texte d'un PDF ACD : en mise en page (pdftotext -layout, ou lecteur.js)
// puis en copie brute, où les montants passent après la suite du libellé et où l'en-tête de
// page se mélange.
var MISE_EN_PAGE = [
  "  99999 - SARL EXEMPLE",
  "                     Grands-livres des comptes fournisseurs",
  "Edition provisoire          Du 01/01/2026 au 31/12/2026          Exprimé en euros",
  "Date        Pièce             Jnl   Libellé com pte                     Débit       Let.        Crédit         Solde",
  "",
  "Com pte FALPHA                  ALPHA FOURNITURES",
  "01/01/2026 FA100              RAN   15/12/2025 -AC- ALPHA FOURNITURES             A               1 200,00     -1 200,00",
  "16/01/2026 000123 00045 00    AC    ALPHA - Lampe décorativ e                     A                 300,12     -1 500,12",
  "30/01/2026 0ABCD12            BQ    PRLV SEPA ALPHA FOURNITURES 0270    1 500,12 A                                     0,00",
  "                                    TEC",
  "17/02/2026 T100 AB12-26/      AC    ALPHA - Bouilloire él ectrique                                              45,00        -45,00",
  "                                         Total                         1 500,12                  1 545,12        -45,00",
  "Com pte FBOIS NORD            BOIS NORD",
  "10/03/2026 BD1                AC    BOIS NORD MARTIN SA                                           20,00        -20,00",
  "",
  " CABINET FICTIF                                                         04/12/2026 - 11:06      Page - 1",
  "  99999 - SARL EXEMPLE",
  "                     Grands-livres des comptes fournisseurs",
  "Edition provisoire          Du 01/01/2026 au 31/12/2026          Exprimé en euros",
  "Date        Pièce             Jnl   Libellé com pte                     Débit       Let.        Crédit         Solde",
  "Com pte FBOIS NORD            BOIS NORD                                                                     (Suite)",
  "12/03/2026 BD2                AC    BOIS NORD MARTIN SA                                           30,00        -50,00",
  "20/03/2026                    BQ    CB RELEVE CB                     40,00                                 -10,00",
  "25/03/2026 ZXY98KQ            BQ    VIR INST ANNUL DONT FRAIS 0,00        10,00 B                                 0,00",
  "                                    33,",
  "                                         Total                            50,00                     50,00          0,00",
  "",
  "                                         Total des Mouvem ents         1 550,12                  1 595,12        -45,00",
  "                                         Total du Grand-Livre          1 550,12                  1 595,12        -45,00",
  " CABINET FICTIF                                                         04/12/2026 - 11:06      Page - 2"
].join("\n");
var BRUT = [
  "Grands-livres des comptes fournisseurs", "Du 01/01/2026 au 31/12/2026 Exprimé en euros", "Date Crédit Solde", "Libellé compte",
  "Edition provisoire", "99999 - SARL EXEMPLE", "Débit Let.", "Pièce Jnl",
  "Compte FALPHA ALPHA FOURNITURES",
  "01/01/2026 FA100 RAN 15/12/2025 -AC- ALPHA FOURNITURES A 1 200,00 -1 200,00",
  "16/01/2026 000123 00045 00 AC ALPHA - Lampe décorative A 300,12 -1 500,12",
  "30/01/2026 0ABCD12 BQ PRLV SEPA ALPHA FOURNITURES 0270", "TEC", "1 500,12 A 0,00",
  "17/02/2026 T100 AB12-26/ AC ALPHA - Bouilloire électrique 45,00 -45,00",
  "Total 1 545,12", "1 500,12 -45,00",
  "Compte FBOIS NORD BOIS NORD",
  "10/03/2026 BD1 AC BOIS NORD MARTIN SA 20,00 -20,00",
  "CABINET FICTIF 04/12/2026 - 11:06 Page - 1",
  "Grands-livres des comptes fournisseurs", "Du 01/01/2026 au 31/12/2026 Exprimé en euros", "Date Crédit Solde", "Libellé compte",
  "Edition provisoire", "99999 - SARL EXEMPLE", "Débit Let.", "(Suite)", "BOIS NORD", "Compte FBOIS NORD", "Pièce Jnl",
  "12/03/2026 BD2 AC BOIS NORD MARTIN SA 30,00 -50,00",
  "20/03/2026 BQ CB RELEVE CB 40,00 -10,00",
  "25/03/2026 ZXY98KQ BQ VIR INST ANNUL DONT FRAIS 0,00", "33,", "10,00 B 0,00",
  "Total 50,00", "50,00 0,00",
  "Total des Mouvements 1 550,12", "1 595,12", "-45,00", "Total du Grand-Livre 1 550,12", "1 595,12", "-45,00",
  "CABINET FICTIF 04/12/2026 - 11:06 Page - 2"
].join("\n");
function ecritures(lecture) {
  return lecture.comptes.map(function (c) {
    return c.numero + " " + c.nom + " : " + c.lignes.map(function (l) {
      return [R.dateFr(l.date).slice(0, 5), l.piece, l.journal, l.debit ? "D" + l.debit / 100 : "C" + l.credit / 100, l.lettrage].join("/");
    }).join(" ; ");
  });
}
var ATTENDU = ["FALPHA ALPHA FOURNITURES : 01/01/FA100/RAN/C1200/A ; 16/01/000123 00045 00/AC/C300.12/A ; 30/01/0ABCD12/BQ/D1500.12/A ; 17/02/T100 AB12-26//AC/C45/",
               "FBOIS NORD BOIS NORD : 10/03/BD1/AC/C20/ ; 12/03/BD2/AC/C30/ ; 20/03//BQ/D40/ ; 25/03/ZXY98KQ/BQ/D10/"];
var ed = R.lire(MISE_EN_PAGE), br = R.lire(BRUT);
verifie("édition PDF reconnue", [ed.format, br.format], ["edition", "edition"]);
verifie("édition en mise en page : écritures", ecritures(ed), ATTENDU);
verifie("édition en copie brute : écritures", ecritures(br), ATTENDU);
verifie("édition : libellé sur deux lignes", ed.comptes[0].lignes[2].libelle, "PRLV SEPA ALPHA FOURNITURES 0270 TEC");
verifie("édition : nombre dans le libellé", [ed.comptes[1].lignes[3].libelle, br.comptes[1].lignes[3].libelle],
        ["VIR INST ANNUL DONT FRAIS 0,00 B 33,", "VIR INST ANNUL DONT FRAIS 0,00 33, B"]);
verifie("édition : B seul n'est pas un lettrage", ed.comptes[1].lignes[3].lettrage, "");
verifie("édition : journaux", R.journaux(ed).map(function (j) { return j.code + ":" + j.lignes; }), ["RAN:1", "AC:4", "BQ:3"]);
verifie("édition : rien d'utile écarté", ed.ecartees.concat(br.ecartees).filter(function (e) { return !/en-tête|page|total/.test(e.motif); }), []);
// Copie qui commence au milieu d'un compte : la première écriture, sans solde de départ, est signalée.
var milieu = R.lire("12/03/2026 BD2 AC BOIS 30,00 -50,00\n20/03/2026 X BQ CB 40,00 -10,00");
verifie("édition sans début de compte", [milieu.comptes[0].lignes.length, milieu.ecartees[0].motif], [1, "solde précédent inconnu : copier le compte depuis son début"]);
// --- Charge : 150 comptes de 60 petites factures (centimes pairs) et 6 virements introuvables
// (centimes impairs) chacun. Sans plafond global, la recherche des combinaisons prenait près de
// 5 s ; le plafond la borne, et les fiches concernées le signalent.
(function () {
  var lignes = [["Compte", "Date", "Code journal", "N° pièce", "Libellé", "Débit", "Crédit"]], g = 7;
  var alea = function () { g = (g * 16807) % 2147483647; return g / 2147483647; };
  for (var c = 0; c < 150; c++) {
    for (var i = 0; i < 60; i++) lignes.push(["F" + c, "10/" + (1 + i % 9) + "/2026", "AC", "F" + i, "Facture", "", (50 + Math.floor(alea() * 100)) + "," + (2 * (5 + Math.floor(alea() * 44)))]);
    for (var j = 0; j < 6; j++) lignes.push(["F" + c, "20/11/2026", "BQ", "V" + j, "Virement", (250 + j * 60) + ",01", ""]);
  }
  var t = Date.now(), a = R.analyser(R.lireTableau(lignes), reglages), duree = Date.now() - t;
  verifie("charge : 150 comptes analysés en moins de 3 s (" + duree + " ms)", duree < 3000, true);
  verifie("charge : recherche interrompue signalée", a.fiches.some(function (f) { return f.rechercheInterrompue; }), true);
})();

// --- Une seule pièce visée : la question la désigne ---
var unique = analyse([
  ["401UNE", "Une facture ancienne"],
  ["02/04/2026", "AC", "D24040014", "", "FAC 40444Z044966 CAFES", "", "", "656,23", ""],
  ["401REG", "Un seul paiement"],
  ["20/12/2026", "BQ", "V1", "", "Virement", "40,00", "", "", ""]
]);
verifie("facture unique désignée", unique.fiches[0].question.split("\n")[0], "Merci de m'indiquer quand et comment la facture 40444Z044966 du 02.04.2026 de 656,23 Euros sera réglée (colonne crédit).");
verifie("règlement unique désigné", unique.fiches[1].question, "Merci de me transmettre la facture relative au règlement du 20.12.2026 de 40,00 Euros (colonne Débit).");
verifie("référence : pièce sans mention FAC", R.referenceFacture({ libelle: "Facture mai", facture: "", piece: "201" }), "201");
verifie("référence : colonne N° Facture avant le libellé", R.referenceFacture({ libelle: "Traiteur Bonnet fac 09", facture: "S-91", piece: "1349" }), "S-91");
verifie("référence : libellé quand la colonne est vide", R.referenceFacture({ libelle: "FAC 40444Z044966 CAFES", facture: "", piece: "D24040014" }), "40444Z044966");

// --- Avoirs cités dans la question (moins de trois) ---
var av = analyse([
  ["401UNAV", "Un avoir"],
  ["15/11/2026", "AC", "AV-12", "", "Avoir casse", "120,00", "", "", ""],
  ["401DEUXAV", "Deux avoirs"],
  ["10/11/2026", "AC", "5", "", "AVOIR 2026-41", "30,00", "", "", ""],
  ["12/11/2026", "AC", "6", "", "Avoir remise", "15,50", "", "", ""],
  ["401TROISAV", "Trois avoirs"],
  ["10/11/2026", "AC", "7", "", "Avoir", "10,00", "", "", ""],
  ["11/11/2026", "AC", "8", "", "Avoir", "11,00", "", "", ""],
  ["12/11/2026", "AC", "9", "", "Avoir", "12,00", "", "", ""]
]);
verifie("un avoir cité", av.fiches[0].question, "Merci de me confirmer que l'avoir AV-12 du 15.11.2026 de 120,00 Euros n'a pas été déduit.\nDans l'affirmative, veillez à le déduire des prochains paiements ou à en demander le remboursement.");
verifie("deux avoirs cités", av.fiches[1].question.split("\n")[0], "Merci de me confirmer que les avoirs 2026-41 du 10.11.2026 de 30,00 Euros et 6 du 12.11.2026 de 15,50 Euros n'ont pas été déduits.");
verifie("trois avoirs : question générique", av.fiches[2].question, R.question("C1"));

// --- Journal d'à nouveaux : solde repris de l'exercice précédent ---
var an = analyse([
  ["401AN", "Solde repris non apuré"],
  ["01/01/2026", "AN", "AN1", "", "A NOUVEAU", "", "", "800,00", ""],
  ["401ANOK", "Solde repris réglé"],
  ["01/01/2026", "AN", "AN2", "", "A NOUVEAU", "", "C", "500,00", ""],
  ["15/02/2026", "BQ", "V1", "", "Virement", "500,00", "C", "", ""],
  ["401ANDEB", "Solde débiteur repris"],
  ["01/01/2026", "AN", "AN3", "", "A NOUVEAU", "90,00", "", "", ""]
]);
verifie("à nouveaux : fiches", an.fiches.map(function (f) { return f.numero + (f.an ? " an" : "") + (f.od ? " od" : ""); }), ["401AN an", "401ANDEB an"]);
// À nouveaux : jamais soumis au client, à justifier au cabinet (fiche à contrôler, sans question).
verifie("à nouveaux : pas de question au client", an.fiches.map(function (f) { return [f.question, f.ok, f.situations.map(function (s) { return s.numero; }).join(",")]; }), [["", false, "30"], ["", false, "30"]]);
verifie("à nouveaux : écritures internes", an.fiches.map(function (f) { return f.interneTexte; }),
        ["À justifier au cabinet, hors PDF client : 1 écriture interne (à nouveaux)", "À justifier au cabinet, hors PDF client : 1 écriture interne (à nouveaux)"]);
verifie("à nouveaux : nature propre", an.fiches[0].ouvertes[0].nature, "an");

// --- Doublons probables (données fictives) ---
var db = analyse([
  ["401DBL", "Doublon d'une facture déjà payée"],
  ["10/10/2026", "AC", "1", "F-2026-118", "FAC F-2026-118", "", "A", "480,00", ""],
  ["20/10/2026", "BQ", "2", "", "Virement", "480,00", "A", "", ""],
  ["12/10/2026", "AC", "3", "F-2026-118", "FAC F-2026-118", "", "", "480,00", ""],
  ["401DBL2", "Deux saisies ouvertes le même jour"],
  ["15/12/2026", "AC", "4", "", "Facture fournitures", "", "", "75,00", ""],
  ["15/12/2026", "AC", "5", "", "Facture fournitures", "", "", "75,00", ""],
  ["401MENS", "Abonnement mensuel, pas un doublon"],
  ["01/11/2026", "AC", "6", "M-11", "Abonnement novembre", "", "", "39,00", ""],
  ["01/12/2026", "AC", "7", "M-12", "Abonnement décembre", "", "", "39,00", ""],
  ["401LOUEUR", "Même jour, même montant, numéros différents"],
  ["27/08/2026", "AC", "10", "", "FAC 9900112 LOUEUR T16 J05721", "", "", "135,07", ""],
  ["27/08/2026", "AC", "11", "", "FAC 9900113 LOUEUR D08 J00782", "", "", "175,27", ""],
  ["27/08/2026", "AC", "12", "", "FAC 9900117 LOUEUR T16 J06669", "", "", "135,07", ""],
  ["401SANSNUM", "Même jour, même montant, libellés différents"],
  ["15/12/2026", "AC", "13", "", "Fournitures bureau", "", "", "42,00", ""],
  ["15/12/2026", "AC", "14", "", "Fournitures atelier", "", "", "42,00", ""]
]);
var dbl = {};
db.fiches.forEach(function (f) { dbl[f.numero] = f; });
verifie("38 doublon d'une facture lettrée", [resume(dbl["401DBL"]).situations, resume(dbl["401DBL"]).codes, dbl["401DBL"].doublons.length, dbl["401DBL"].doublons[0].doublon.motif], [[38], ["C17"], 1, "même montant et même numéro de facture"]);
verifie("38 question du doublon", dbl["401DBL"].question.split("\n")[0], "La facture F-2026-118 de 480,00 Euros du 12.10.2026 semble avoir été enregistrée deux fois dans votre comptabilité.");
verifie("38 question : cases du PDF, plus de « [ ] » dans le texte", dbl["401DBL"].question.split("\n")[1], "Merci de me confirmer s'il s'agit d'un doublon en cochant « Oui, en double » ou « Non » ci-dessous (deux factures distinctes : merci de me transmettre la seconde).");
verifie("38 deux saisies ouvertes : seule la seconde", [resume(dbl["401DBL2"]).situations, dbl["401DBL2"].doublons.map(function (l) { return l.piece; }), dbl["401DBL2"].okPartiel], [[38], ["5"], "OK : 1 facture du 15/12/2026 de moins de 3 mois"]);
verifie("numéros de facture différents : pas de doublon", [dbl["401LOUEUR"].situations.map(function (x) { return x.numero; }).indexOf(38), dbl["401LOUEUR"].doublons.length], [-1, 0]);
verifie("même jour sans numéro, libellés différents : pas de doublon", dbl["401SANSNUM"].doublons.length, 0);
verifie("abonnement mensuel : pas de doublon", [resume(dbl["401MENS"]).situations, dbl["401MENS"].doublons.length], [[31], 0]);
var dbc = R.analyser(tab([
  ["411DBL", "Client facturé deux fois"],
  ["05/11/2026", "VT", "8", "V-77", "FAC V-77", "300,00", "", "", ""],
  ["06/11/2026", "VT", "9", "V-77", "FAC V-77", "300,00", "", "", ""]
]), { sens: "clients", dateAnalyse: { a: 2026, m: 12, j: 31 } });
verifie("48 doublon côté clients", [resume(dbc.fiches[0]).situations, resume(dbc.fiches[0]).codes], [[48], ["E14"]]);

// --- Nature des lignes et règle « Mixte » (données fictives) ---
var nat = analyse([
  ["401REMB", "Remboursement reçu"],
  ["05/11/2026", "BQ", "R1", "", "Virement reçu", "", "", "150,00", ""],
  ["401FACDEB", "FAC au débit en achats"],
  ["10/11/2026", "AC", "9", "", "FAC 2026-77 correction", "60,00", "", "", ""],
  ["401ODSOLDE", "OD pour solde et facture récente"],
  ["01/07/2026", "OD", "OD1", "", "Pour solde compte", "500,00", "", "", ""],
  ["20/11/2026", "AC", "F1", "", "FAC 3001", "", "", "240,00", ""],
  ["401MIXTE", "Paiement ancien, facture récente"],
  ["10/06/2026", "AC", "F2", "", "FAC 3002", "", "", "400,00", ""],
  ["15/07/2026", "BQ", "V2", "", "Virement", "90,00", "", "", ""],
  ["25/11/2026", "AC", "F3", "", "FAC 3003", "", "", "75,00", ""],
  ["401UNEFAC", "Rapprochement d'une seule facture"],
  ["10/11/2026", "AC", "F4", "", "FAC 3004", "", "", "320,00", ""],
  ["20/11/2026", "BQ", "V4", "", "Virement", "320,00", "", "", ""],
  ["25/11/2026", "AC", "F5", "", "FAC 3005", "", "", "180,00", ""]
]);
var fn = {};
nat.fiches.forEach(function (f) { fn[f.numero] = f; });
verifie("banque au crédit : remboursement à confirmer", [fn["401REMB"].ouvertes[0].nature, resume(fn["401REMB"]).situations, fn["401REMB"].question],
        ["remboursement", [39], "Le mouvement de banque de 150,00 Euros reçu le 05.11.2026 (colonne Crédit) semble être un remboursement de ce fournisseur. Merci de me le confirmer et de m'en indiquer l'origine (avoir, trop-perçu, acompte rendu…)."]);
verifie("« FAC » au débit d'un journal d'achats : écriture interne, pas un avoir", [fn["401FACDEB"].ouvertes[0].nature, fn["401FACDEB"].question], ["od", ""]);
verifie("OD pour solde : la facture récente n'est pas interrogée", [fn["401ODSOLDE"].question, fn["401ODSOLDE"].ok, fn["401ODSOLDE"].okPartiel, fn["401ODSOLDE"].ouvertes[1].visee || false],
        ["", false, "OK : 1 facture du 20/11/2026", false]);
verifie("Mixte : facture plus récente que tous les paiements laissée OK",
        [resume(fn["401MIXTE"]).situations, fn["401MIXTE"].ouvertes.map(function (l) { return !!l.visee; }), fn["401MIXTE"].okPartiel],
        [[33, 36, 37], [true, true, false], "OK : 1 facture du 25/11/2026 de moins de 3 mois"]);
verifie("rapprochement d'une seule facture : texte au singulier", /à la facture ci-dessus/.test(fn["401UNEFAC"].question), true);
verifie("remboursement : type RF au crédit", R.nature({ genre: "reglement", v: 1000 }, "banque"), "remboursement");

console.log(echecs ? echecs + " contrôle(s) en échec" : "Tous les contrôles sont bons.");
process.exit(echecs ? 1 : 0);
