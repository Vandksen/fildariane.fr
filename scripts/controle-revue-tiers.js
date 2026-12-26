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

// --- Non-régression : montants, dates, solde illisible, lettre réutilisée, compte réanalysé seul ---
verifie("montant 1,234.56", R.centimes("1,234.56"), 123456);
verifie("montant 1,234,567.89", R.centimes("1,234,567.89"), 123456789);
var serie = R.lireTableau([["Compte", "Date", "Débit", "Crédit"], ["F11", 46022.75, "", 10], ["F11", 46022, "", 10]]);
verifie("numéro de série Excel avec une heure : même jour", serie.comptes[0].lignes.map(function (l) { return R.dateFr(l.date); }), ["31/12/2025", "31/12/2025"]);
// Point des milliers d'une édition scannée : même lecture qu'avec une espace (tiers-14-4).
var millier = function (s) { return R.lire(("Compte CBATI  BATI SA\n01/02/2026 P1 VE FACT 130 1#380,00 1#380,00\n03/02/2026 P2 VE FACT 131 540,00 1#920,00\n05/02/2026 P3 BQ VIR 1#920,00 0,00").replace(/#/g, s)); };
verifie("édition, point des milliers : même lecture", [millier("."), millier(" ")].map(function (x) { return [x.ecartees.length, x.comptes[0].lignes.map(function (l) { return l.debit - l.credit; })]; }), [[0, [138000, 54000, -192000]], [0, [138000, 54000, -192000]]]);
var illis = R.lire("Compte FDUP  DUPONT SA\n01/02/2026 P1 AC FACT 100,00 -100,00\n03/02/2026 P2 AC FACT 50,00 -1x0,00\n05/02/2026 P3 BQ VIR 30,00 -120,00\n06/02/2026 P4 AC FACT 15,00 -135,00");
verifie("édition : solde illisible, la ligne suivante n'est pas devinée",
        [illis.comptes[0].lignes.map(function (l) { return [l.piece, l.debit, l.credit]; }), illis.ecartees.map(function (e) { return e.motif; })],
        [[["P1", 0, 10000], ["P4", 0, 1500]], ["solde cumulé illisible", "solde de la ligne précédente illisible : montant et sens à vérifier"]]);
var titreDate = R.lire("Compte FDUP  DUPONT SA\n01/02/2026 P1 AC FACT 100,00 -100,00\n04/12/2026 Edition provisoire\n05/02/2026 P3 BQ VIR 30,00 -70,00");
verifie("édition : une ligne datée sans montant ne coupe pas le solde", titreDate.comptes[0].lignes.map(function (l) { return [l.piece, l.debit, l.credit]; }), [["P1", 0, 10000], ["P3", 3000, 0]]);
var relettre = analyse([
  ["F9", "Lettre réutilisée"],
  ["05/02/2026", "AC", "1", "", "FAC 1", "", "A", "100,00"],
  ["05/03/2026", "BQ", "2", "", "VIR", "100,00", "A", ""],
  ["05/01/2027", "AC", "3", "", "FAC 2", "", "A", "50,00"],
  ["15/01/2027", "BQ", "4", "", "VIR", "50,00", "A", ""],
  ["F9B", "Lettre réutilisée à cheval"],
  ["05/02/2026", "AC", "1", "", "FAC 1", "", "A", "100,00"],
  ["05/03/2026", "BQ", "2", "", "VIR", "100,00", "A", ""],
  ["05/12/2026", "AC", "3", "", "FAC 2", "", "A", "50,00"],
  ["15/01/2027", "BQ", "4", "", "VIR", "50,00", "A", ""]
]);
verifie("lettre réutilisée : groupe soldé avant l'analyse non rouvert", [relettre.recap.soldes, relettre.fiches.map(function (f) { return [f.numero, f.ouvertes.map(function (l) { return l.piece; })]; })],
        [1, [["F9B", ["3"]]]]);
var inconnu = tab([
  ["F1", "Journaux numérotés"],
  ["05/10/2026", "012", "1", "", "", "", "", "300,00"],
  ["10/10/2026", "012", "2", "", "", "", "", "200,00"],
  ["20/10/2026", "245", "3", "", "VIR", "500,00", "", ""],
  ["05/02/2026", "012", "4", "", "", "", "", "77,00"]
]);
var regl = { sens: "fournisseurs", dateAnalyse: { a: 2026, m: 12, j: 31 }, rejets: {} };
regl.rejets[R.analyser(inconnu, regl).fiches[0].rapprochements[0].cle] = true;
var complet = R.analyser(inconnu, regl);
regl.journauxProposes = R.journaux(inconnu);
verifie("compte réanalysé seul, journaux inconnus : même résultat que le calcul complet", [R.analyser({ comptes: inconnu.comptes, ecartees: [] }, regl), resume(complet.fiches[0]).situations, complet.recap.montant],
        [complet, [33, 36, 37], 107700]);

// --- Non-régression : demi-centime, milliers répétés, lettre réutilisée le même jour, compte soldé en lui-même ---
verifie("demi-centimes en texte", ["1,005", "8,165", "-1,005", "(1,005)"].map(R.centimes), [101, 817, -101, -101]);
var demi = R.lireTableau([["Compte", "Date", "Débit", "Crédit"], ["F1", "01/12/2026", "", 1.005], ["F1", "02/12/2026", "", 8.165], ["F1", "03/12/2026", 1.005, ""]]);
verifie("demi-centimes en cellules numériques", demi.comptes[0].lignes.map(function (l) { return l.debit - l.credit; }), [-101, -817, 101]);
verifie("milliers répétés", ["1,234,567", "1.234.567", "-1.234.567", "1.234.567,89"].map(R.centimes), [123456700, 123456700, -123456700, 123456789]);
verifie("un seul séparateur : décimale ; date non lue comme montant", [R.centimes("1,234"), String(R.centimes("31.12.2026"))], [123, "NaN"]);
var memeJour = analyse([
  ["401B", "Lettre réutilisée le jour du solde"],
  ["05/12/2026", "AC", "F1", "", "FAC 1", "", "A", "333,10"],
  ["31/12/2026", "BQ", "P1", "", "VIR", "333,10", "A", ""],
  ["31/12/2026", "AC", "F2", "", "FAC 2", "", "A", "50,00"],
  ["02/01/2027", "BQ", "P2", "", "VIR", "50,00", "A", ""]
]).fiches[0];
verifie("lettre réutilisée le jour du solde : seule la seconde facture ouverte", [memeJour.ouvertes.map(function (l) { return l.piece; }), memeJour.motifOk], [["F2"], "OK : 1 pièce réglée après le 31/12/2026"]);
var ailleurs = analyse([
  ["401A", "Soldé par deux paiements"],
  ["10/11/2026", "AC", "F1", "", "FAC 1", "", "", "250,00"],
  ["20/11/2026", "BQ", "P1", "", "VIR", "150,00", "", ""],
  ["25/11/2026", "BQ", "P2", "", "VIR", "100,00", "", ""],
  ["401B", "Paiement seul"],
  ["30/11/2026", "BQ", "P9", "", "VIR", "250,00", "", ""]
], { autresComptes: true });
verifie("autre compte : un compte qui se solde lui-même n'est pas rapproché ailleurs",
        [ailleurs.fiches[0].motifOk, ailleurs.fiches[0].rapprochements.length, ailleurs.fiches[1].codes, ailleurs.recap.montant], ["OK : 3 pièces à lettrer", 0, ["C10"], 25000]);
var avoirAilleurs = analyse([
  ["401A", "Soldé par un avoir"],
  ["10/11/2026", "AC", "F1", "", "FAC 1", "", "", "100,00"],
  ["25/11/2026", "AC", "A1", "", "Avoir 12", "100,00", "", ""],
  ["401B", "Paiement seul"],
  ["30/11/2026", "BQ", "P9", "", "VIR", "100,00", "", ""]
], { autresComptes: true });
verifie("autre compte : facture soldée par un avoir du compte", [avoirAilleurs.fiches[0].motifOk, avoirAilleurs.recap.montant], ["OK : 2 pièces à lettrer", 10000]);

// --- Non-régression : paiements postérieurs à la date d'analyse, report de solde dans une édition ---
var suite = function (lignesGl, options) {
  var f = analyse([["401S", "Suite"]].concat(lignesGl), options).fiches[0];
  return [f.situations.map(function (s) { return s.numero; }), f.rapprochements.map(function (r) { return r.reglement.piece + ">" + r.lignes.map(function (l) { return l.piece; }).join("+"); }),
          f.ouvertes.filter(function (l) { return l.regleApres; }).map(function (l) { return l.piece; }).sort().join(","), f.codes.join(",")];
};
var F12 = ["05/12/2026", "AC", "F12", "", "FAC", "", "", "72,30"], V12 = ["20/12/2026", "BQ", "V12", "", "VIR", "72,30", "", ""];
var F01 = ["05/01/2027", "AC", "F01", "", "FAC", "", "", "72,30"], V01 = ["20/01/2027", "BQ", "V01", "", "VIR", "72,30", "", ""];
verifie("abonnement : le paiement de décembre garde sa facture", suite([F12, V12, F01, V01]), [[34], ["V12>F12"], "", "C14"]);
verifie("abonnement : même résultat sans les lignes de janvier", suite([F12, V12]), suite([F12, V12, F01, V01]));
verifie("facture payée en deux fois avant la date d'analyse : pas prise par janvier",
        suite([F12, ["10/12/2026", "BQ", "V1", "", "VIR", "30,00", "", ""], ["20/12/2026", "BQ", "V2", "", "VIR", "42,30", "", ""], F01, V01]), [[31], [], "", ""]);
var FA = [["05/05/2026", "AC", "F1", "", "FAC", "", "", "150,00"], ["06/05/2026", "AC", "F2", "", "FAC", "", "", "90,00"], ["07/05/2026", "AC", "F3", "", "FAC", "", "", "60,00"]];
var VA = [["05/01/2027", "BQ", "V1", "", "VIR", "150,00", "", ""], ["06/01/2027", "BQ", "V2", "", "VIR", "90,00", "", ""], ["07/01/2027", "BQ", "V3", "", "VIR", "60,00", "", ""]];
[[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].forEach(function (o) {
  verifie("paiements postérieurs, ordre " + o.map(function (k) { return "V" + (k + 1); }).join(" "), suite(FA.concat(o.map(function (k) { return VA[k]; }))), [[31], [], "F1,F2,F3", ""]);
});
verifie("deux paiements postérieurs pour une facture : le plus ancien la règle",
        suite([F12, V01, ["10/01/2027", "BQ", "V00", "", "VIR", "72,30", "", ""]]), [[31], [], "F12", ""]);
verifie("paiement d'avant resté ambigu, rejugé après ceux de janvier", suite(FA.concat([["20/12/2026", "BQ", "V9", "", "VIR", "150,00", "", ""]], VA.slice(1))), [[34], ["V9>F1"], "F2,F3", "C14"]);
var report = function (texte) { var l = R.lire(texte); return [l.comptes[0].lignes.map(function (x) { return [x.piece, x.libelle, x.debit - x.credit]; }), l.ecartees.map(function (e) { return e.motif; })]; };
verifie("édition : report confirmé par la ligne suivante", report("Compte FALPHA  ALPHA SA\nReport -500,00\n02/12/2026 P1 AC Facture 1 100,00 -600,00\n03/12/2026 P2 AC Facture 2 40,00 -640,00"),
        [[["P1", "Facture 1", -10000], ["P2", "Facture 2", -4000]], ["report : le compte part de -500,00, sans le détail des écritures antérieures"]]);
verifie("édition : report non confirmé, ligne écartée", report("Compte FALPHA  ALPHA SA\nReport 700,00 200,00\n02/12/2026 P1 AC Facture 1 100,00 -600,00\n03/12/2026 P2 AC Facture 2 40,00 -640,00"),
        [[["P2", "Facture 2", -4000]], ["total, report ou solde", "montant différent de l'écart entre les soldes, après un report"]]);
verifie("édition : report égal au solde courant en haut de page", report("Compte FALPHA  ALPHA SA\n02/12/2026 P1 AC Facture 1 100,00 -100,00\nPage 1\nReport -100,00\n03/12/2026 P2 AC Facture 2 40,00 -140,00"),
        [[["P1", "Facture 1", -10000], ["P2", "Facture 2", -4000]], ["numéro de page", "total, report ou solde"]]);


// --- Non-régression : facture que plusieurs paiements d'avant se disputent, solde après un report ---
var D1 = ["05/11/2026", "AC", "F1", "", "FAC 1001", "", "", "100,00"], P1 = ["20/11/2026", "BQ", "P1", "", "VIR", "100,00", "", ""];
var P2 = ["10/12/2026", "BQ", "P2", "", "VIR", "100,00", "", ""], P3 = ["15/01/2027", "BQ", "P3", "", "VIR", "100,00", "", ""];
verifie("facture disputée par deux paiements d'avant : pas prise par janvier", [suite([D1, P1, P2, P3]), suite([D1, P1, P2])], [[[33], [], "", "C13"], [[33], [], "", "C13"]]);
verifie("facture disputée, montant en question", analyse([["401A", "A"], D1, P1, P2, P3]).recap.montant, 30000);
var D40 = ["05/11/2026", "AC", "F1", "", "FAC 1001", "", "", "40,00"], D60 = ["06/11/2026", "AC", "F2", "", "FAC 1002", "", "", "60,00"];
verifie("deux factures disputées par deux paiements d'avant", suite([D40, D60, P1, P2, P3]), suite([D40, D60, P1, P2]));
verifie("trois paiements d'avant pour deux factures égales : un virement groupé de janvier ne les prend pas",
        suite([D1, ["06/11/2026", "AC", "F2", "", "FAC 1002", "", "", "100,00"], P1, P2, ["12/12/2026", "BQ", "P4", "", "VIR", "100,00", "", ""], ["15/01/2027", "BQ", "P5", "", "VIR", "200,00", "", ""]])[2], "");
verifie("facture disputée, mais lettrée avec le paiement de janvier", suite([D1.slice(0, 6).concat(["A", "100,00"]), P1, P2, P3.slice(0, 6).concat(["A", ""])]), [[35], [], "F1", "C11"]);
verifie("facture libre à côté de la facture disputée : réglée par janvier", suite([D1, P1, P2, ["15/12/2026", "AC", "F2", "", "FAC 1002", "", "", "100,00"], ["16/12/2026", "AC", "F3", "", "FAC 1003", "", "", "70,00"], P3]).slice(1, 3), [[], "F2"]);
var inv = function (l) { var c = l.slice(); c[1] = c[1] === "AC" ? "VT" : c[1]; c[5] = l[7]; c[7] = l[5]; return c; };
verifie("facture disputée côté clients : même résultat sans janvier", suite([D1, P1, P2, P3].map(inv), { sens: "clients" }), suite([D1, P1, P2].map(inv), { sens: "clients" }));
var V9 = [["401B", "Paiement seul"], ["15/12/2026", "BQ", "V9", "", "VIR", "100,00", "", ""]];
var dispute = analyse([["401A", "A"], D1, P1, P2].concat(V9), { autresComptes: true });
verifie("autre compte : facture que deux paiements de son compte se disputent", dispute.fiches.map(function (f) { return [f.situations.map(function (s) { return s.numero; }), f.codes, f.rapprochements.length]; }), [[[33], ["C13"], 0], [[35], ["C10"], 0]]);
verifie("autre compte : facture sans paiement dans son compte, toujours proposée", analyse([["401A", "A"], D1].concat(V9), { autresComptes: true }).fiches[0].codes, ["C14"]);
var soldeEdition = function (texte, date) { var f = R.analyser(R.lire(texte), { sens: "fournisseurs", dateAnalyse: date || { a: 2026, m: 12, j: 31 } }).fiches[0]; return [f.solde, f.report]; };
var edReport = "Compte FALPHA  ALPHA SA\nReport -500,00\n05/11/2026 F1 AC FAC 1001 100,00 -600,00\n20/11/2026 P1 BQ VIR 40,00 -560,00\nTotal 40,00 100,00";
verifie("édition : le solde du compte comprend le report", soldeEdition(edReport), [-56000, -50000]);
verifie("édition : solde sans report inchangé", soldeEdition("Compte FALPHA  ALPHA SA\n05/11/2026 F1 AC FAC 1001 100,00 -100,00\n20/11/2026 P1 BQ VIR 40,00 -60,00"), [-6000, 0]);
verifie("édition : report en cours de compte, seule la part sans détail s'ajoute",
        soldeEdition("Compte FALPHA  ALPHA SA\n05/11/2026 F1 AC FAC 1001 100,00 -100,00\nPage 1\nReport -500,00\n20/11/2026 P1 BQ VIR 40,00 -460,00"), [-46000, -40000]);

// --- Non-régression : lignes écartées d'une édition comprises dans le solde, dates invalides ---
var litEd = function (texte, date) {
  var l = R.lire(texte), a = R.analyser(l, { sens: "fournisseurs", dateAnalyse: date || { a: 2026, m: 12, j: 31 } }), f = a.fiches[0];
  return { lignes: l.comptes[0].lignes.map(function (x) { return x.piece + ":" + (x.debit - x.credit); }).join(" "), motifs: l.ecartees.map(function (e) { return e.motif; }),
           solde: f ? [f.solde, f.report, f.ecarte, f.soldeIncertain] : null, ok: f && f.ok, recap: a.recap };
};
var T5 = "05/09/2026 F1 AC FAC 101 100,00 -100,00\n08/09/2026 R1 BQ VIR ALPHA 40,00 -60,00\n10/10/2026 F2 AC FAC 102 75,00 -1#5,00", T5b = "\n20/10/2026 F3 AC FAC 103 30,00 -165,00\n25/10/2026 F4 AC FAC 104 10,00 -175,00";
var e1 = litEd("Compte FALPHA  ALPHA SA\n" + T5 + T5b);
verifie("édition : solde de la fiche = dernier solde imprimé, part écartée isolée", [e1.lignes, e1.solde], ["F1:-10000 R1:4000 F4:-1000", [-17500, 0, -10500, false]]);
verifie("édition : même chose après un report", litEd("Compte FALPHA  ALPHA SA\nReport -500,00\n05/09/2026 F1 AC FAC 101 100,00 -600,00\n08/09/2026 R1 BQ VIR 40,00 -560,00\n10/10/2026 F2 AC FAC 102 75,00 -6#5,00\n20/10/2026 F3 AC FAC 103 30,00 -665,00\n25/10/2026 F4 AC FAC 104 10,00 -675,00").solde, [-67500, -50000, -10500, false]);
verifie("édition : dernier solde illisible signalé, sans deviner", litEd("Compte FALPHA  ALPHA SA\n" + T5).solde, [-6000, 0, 0, true]);
verifie("édition : solde illisible à la date d'analyse, lisible ensuite", litEd("Compte FALPHA  ALPHA SA\n" + T5 + T5b, { a: 2026, m: 10, j: 15 }).solde, [-6000, 0, 0, true]);
["31/09/2026", "1O/10/2026"].forEach(function (d) {
  var e = litEd("Compte FALPHA  ALPHA SA\n05/09/2026 F1 AC FAC 101 100,00 -100,00\n" + d + " F2 AC FAC 102 75,00 -175,00\n20/10/2026 F3 AC FAC 103 50,00 -225,00\n25/10/2026 R1 BQ VIR ALPHA 40,00 -185,00");
  verifie("édition : date invalide " + d, [e.lignes, e.motifs, e.solde], ["F1:-10000 F3:-5000 R1:4000", ["date invalide"], [-18500, 0, -7500, false]]);
});
var absente = litEd("Compte FALPHA  ALPHA SA\n05/09/2026 F1 AC FAC 101 100,00 -100,00\n20/10/2026 F3 AC FAC 103 50,00 -225,00\n25/10/2026 R1 BQ VIR ALPHA 40,00 -185,00");
verifie("édition : ligne absente, montant non deviné", [absente.lignes, absente.motifs, absente.solde], ["F1:-10000 R1:4000", ["montant différent de l'écart entre les soldes"], [-18500, 0, -12500, false]]);
var repApres = litEd("Compte FALPHA  ALPHA SA\n05/09/2026 F1 AC FAC 101 100,00 -100,00\nReport -300,00\n20/10/2026 F3 AC FAC 103 50,00 -350,00\n25/10/2026 R1 BQ VIR ALPHA 40,00 -310,00");
verifie("édition : report collé à une écriture, montant suivant non deviné", [repApres.lignes, repApres.motifs, repApres.solde[0]], ["F1:-10000 R1:4000", ["montant différent de l'écart entre les soldes"], -31000]);
var repSeul = litEd("Compte FALPHA  ALPHA SA\nReport   -500,00\n05/01/2027  F1  AC  FAC 101   100,00   -600,00");
verifie("édition : report suivi des seules écritures postérieures, compte non soldé", [repSeul.solde, repSeul.ok, repSeul.recap.soldes, repSeul.recap.ouverts], [[-50000, -50000, 0, false], false, 0, 1]);
verifie("édition : compte réellement soldé", litEd("Compte FALPHA  ALPHA SA\nReport -500,00\n05/11/2026 R1 BQ VIR 500,00 A 0,00").solde, [0, -50000, 0, false]);
// Compte sans mouvement : le report est son solde.
var sansMouv = function (corps) { var r = litEd("Compte FALPHA  ALPHA SA\n" + corps + "\nCompte FBETA  BETA SA\n05/09/2026  F1  AC  FAC 101   100,00   -100,00"); return [r.solde, r.recap.soldes, r.recap.ouverts]; };
verifie("édition : report sans mouvement, compte non soldé", sansMouv("Report   -500,00\nTotal   0,00   500,00"), [[-50000, -50000, 0, false], 0, 2]);
verifie("édition : même chose sans total", sansMouv("Report   -500,00"), [[-50000, -50000, 0, false], 0, 2]);
verifie("édition : même chose avant un titre de page daté", sansMouv("Report   -500,00\n31/12/2026 Grand livre"), [[-50000, -50000, 0, false], 0, 2]);
verifie("édition : report sur deux colonnes, sens à vérifier", sansMouv("Report   0,00   500,00")[0][3], true);
verifie("édition : report nul, compte soldé", sansMouv("Report   0,00")[1], 1);
// Report sans date dans un tableau : compris dans le solde en tête de compte seulement.
var tabReport = function (lignes) {
  var l = R.lireTableau([["Compte", "Nom", "Date", "Code Journal", "N° Pièce", "Libellé", "Débit", "Crédit", "Lettrage"]].concat(lignes));
  return R.analyser(l, { sens: "fournisseurs", dateAnalyse: { a: 2026, m: 12, j: 31 } }).fiches.map(function (f) { return [f.numero, f.nom, f.solde, f.report].join(" "); });
};
var facA = ["401A", "ALPHA", "05/09/2026", "AC", "F1", "FAC 101", "", "100,00", ""];
verifie("tableau : report et solde initial sans date", tabReport([["401A", "ALPHA", "", "", "", "Report", "", "500,00", ""], facA, ["401B", "BETA", "", "", "", "Solde initial", "", "250,00", ""]]),
        ["401A ALPHA -60000 -50000", "401B BETA -25000 -25000"]);
verifie("tableau : report de page, total et solde final non comptés", tabReport([facA, ["401A", "ALPHA", "", "", "", "Report", "", "100,00", ""], ["401A", "ALPHA", "", "", "", "Total", "", "100,00", ""],
        ["401A", "ALPHA", "", "", "", "Solde final", "", "100,00", ""], ["401C", "GAMMA", "", "", "", "Solde", "", "80,00", ""], ["401D", "REPORT", "", "", "", "Divers", "", "80,00", ""]]), ["401A ALPHA -10000 0"]);
verifie("tableau : report répété avant la première écriture", tabReport([["401A", "", "", "", "", "Report", "", "500,00", ""], ["401A", "ALPHA", "", "", "", "Report", "", "500,00", ""], facA]), ["401A ALPHA -60000 -50000"]);
// À-nouveaux de même montant pour deux pièces, puis classeur trié par date (lignes sans date à la fin).
var an = function (piece, montant, lib) { return ["401A", "ALPHA", "", "AN", piece, lib || "A nouveau", "", montant, ""]; };
verifie("tableau : deux à-nouveaux de même montant, pièces différentes", tabReport([an("F10", "200,00"), an("F11", "200,00"), facA]), ["401A ALPHA -50000 -40000"]);
verifie("tableau : à-nouveau égal au total des précédents", tabReport([an("F10", "100,00"), an("F11", "200,00"), an("F12", "300,00"), facA]), ["401A ALPHA -70000 -60000"]);
verifie("tableau : même à-nouveau répété", tabReport([an("F10", "200,00"), an("F10", "200,00"), facA]), ["401A ALPHA -30000 -20000"]);
verifie("tableau : solde initial puis report de page", tabReport([an("", "500,00", "Solde initial"), ["401A", "ALPHA", "", "", "", "Report", "", "500,00", ""], facA]), ["401A ALPHA -60000 -50000"]);
var facB = ["401B", "BETA", "04/11/2026", "AC", "G1", "FAC 7", "", "30,00", ""], siB = ["401B", "BETA", "", "", "", "Solde initial", "", "250,00", ""];
verifie("tableau : classeur trié par date, soldes initiaux à la fin", tabReport([facB, facA, an("", "500,00", "Solde initial"), siB]), ["401B BETA -28000 -25000", "401A ALPHA -60000 -50000"]);
verifie("tableau : trié par date, plusieurs à-nouveaux", tabReport([facA, an("F10", "200,00"), an("F11", "200,00")]), ["401A ALPHA -50000 -40000"]);
verifie("tableau : solde initial de chaque mois non compté", tabReport([facA, an("", "100,00", "Solde initial"), ["401A", "ALPHA", "05/10/2026", "AC", "F2", "FAC 102", "", "50,00", ""], an("", "150,00", "Solde initial")]), ["401A ALPHA -15000 0"]);
// Libellés courants du report en tête de compte ; après une écriture, ou daté après elle, c'est un solde final.
["Solde au 31/12/2025", "Solde au 01/01/2026", "Solde au 31 décembre 2025", "Solde au 1er janvier 2026", "Solde au 31/12/25", "Solde N-1", "Solde début de période", "Solde exercice précédent",
 "Report N-1", "Report exercice précédent", "Report de l'exercice 2025", "Report au 31/12/2025", "Solde précédent"].forEach(function (lib) {
  verifie("tableau : « " + lib + " » en tête de compte", tabReport([an("", "500,00", lib), facA]), ["401A ALPHA -60000 -50000"]);
  verifie("tableau : « " + lib + " » après une écriture", tabReport([facA, an("", "500,00", lib)]), ["401A ALPHA -10000 0"]);
});
["Solde au 31/12/2026", "Solde au 31 décembre 2026", "Solde de l'exercice", "Solde", "Total", "Cumul", "Report exercice suivant", "Solde au 31/02/2026"].forEach(function (lib) {
  verifie("tableau : « " + lib + " » au-dessus des écritures, non compté", tabReport([an("", "500,00", lib), facA]), ["401A ALPHA -10000 0"]);
});
// Libellés au pluriel, « RAN », solde avec son sens ; un libellé inconnu en tête est signalé sur la fiche, sans être compté.
["Soldes antérieurs", "RAN", "RAN 2025", "Solde créditeur au 31/12/2025", "Solde créditeur antérieur", "Soldes initiaux", "Report créditeur"].forEach(function (lib) {
  verifie("tableau : « " + lib + " » en tête de compte", tabReport([an("", "500,00", lib), facA]), ["401A ALPHA -60000 -50000"]);
  verifie("tableau : « " + lib + " » en tête, rappelé", tabReport([an("", "500,00", lib), an("", "500,00", lib), facA]), ["401A ALPHA -60000 -50000"]);
});
["Solde créditeur", "RAN TRANSPORTS", "Solde créditeur au 31/12/2026"].forEach(function (lib) {
  verifie("tableau : « " + lib + " » en tête, non compté", tabReport([an("", "500,00", lib), facA]), ["401A ALPHA -10000 0"]);
});
var enTete = function (lignes) {
  var l = R.lireTableau([["Compte", "Nom", "Date", "Code Journal", "N° Pièce", "Libellé", "Débit", "Crédit", "Lettrage"]].concat(lignes));
  return R.analyser(l, { sens: "fournisseurs", dateAnalyse: { a: 2026, m: 12, j: 31 } }).fiches.map(function (f) { return f.enTete.map(function (s) { return s.source + ":" + s.montant; }).join(); });
};
verifie("tableau : ligne sans date au libellé inconnu en tête, signalée", enTete([an("", "500,00", "Dû fin 2025"), facA]), ["2:-50000"]);
verifie("tableau : ligne sans date en tête, compte tout lettré : fiche gardée", enTete([an("", "500,00", "Dû fin 2025"), ["401A", "ALPHA", "05/09/2026", "AC", "F1", "FAC 101", "", "100,00", "A"], ["401A", "ALPHA", "06/09/2026", "BQ", "R1", "VIR", "100,00", "", "A"]]), ["2:-50000"]);
verifie("tableau : report repris, rappel et solde final en tête, rien à signaler", enTete([an("", "500,00", "Solde initial"), an("", "500,00", "Report"), an("", "600,00", "Solde"), facA]), [""]);
verifie("tableau : ligne sans date après une écriture, non signalée", enTete([facA, an("", "500,00", "Solde")]), [""]);
verifie("tableau : « Solde au » en tête, rappelé puis solde final", tabReport([an("", "500,00", "Solde au 31/12/2025"), an("", "500,00", "Solde au 31/12/2025"), facA, an("", "600,00", "Solde au 31/12/2026")]), ["401A ALPHA -60000 -50000"]);
verifie("tableau : solde initial puis « Solde N-1 » du même montant", tabReport([an("", "500,00", "Solde initial"), an("", "500,00", "Solde N-1"), facA]), ["401A ALPHA -60000 -50000"]);
verifie("tableau : solde initial en tête, rappelé en fin de compte", tabReport([an("", "500,00", "Solde initial"), facA, an("", "600,00", "Solde initial")]), ["401A ALPHA -60000 -50000"]);
verifie("référentiel : TVA dans le libellé d'un journal d'achats ou de ventes",
        R.lireJournaux("2 HA2 ACHATS TVA 20 %\n4 VT1 VENTES TVA 10 %\n25 AI ACHATS INTRACOM TVA AUTOLIQUIDEE\n7 TV TVA\n8 TA TVA SUR ACHATS\n9 OD OD TVA ACHATS").map(function (r) { return r.type; }),
        ["achats", "ventes", "achats", "od", "od", "od"]);

// --- Codes de compte avec un signe ou un accent, et code non reconnu ouvert d'après les soldes ---
var deuxComptes = function (titre, avant) {
  var l = R.lire("Compte FALPHA             ALPHA SA\n05/11/2026    P1    AC    ALPHA FAC 101    500,00    -500,00\n" + (avant || "") +
    titre + "\n10/02/2026    P2    AC    FAC 202    1 200,00    -1 200,00\n12/03/2026    B1    BQ    VIR    200,00    -1 000,00");
  return [l.comptes.map(function (c) { return c.numero + " " + c.lignes.reduce(function (t, x) { return t + x.debit - x.credit; }, 0) + (c.sansDetail ? " sans détail" : ""); }), l.titresIncertains.length];
};
["FHM", "FH&M", "FL'ECRIN", "FL’ECRIN", "FCAFÉ", "F+SIMPLE", "FALPHA&"].forEach(function (code) {
  verifie("édition : code « " + code + " »", deuxComptes("Compte " + code + "              TIERS SA"), [["FALPHA -50000", code + " -100000"], 0]);
});
["fhm", "FLOlSIRS", "FBOIS(2)"].forEach(function (code) {
  verifie("édition : code « " + code + " » non reconnu, compte ouvert et signalé", deuxComptes("Compte " + code + "              TIERS SA"), [["FALPHA -50000", code + " -100000"], 1]);
});
verifie("édition : code non reconnu après un compte soldé", deuxComptes("Compte FLOlSIRS   LOISIRS", "06/11/2026    B0    BQ    VIR    500,00    0,00\n"), [["FALPHA 0", "FLOlSIRS -100000"], 1]);
verifie("édition : titre de colonnes « Compte Libellé » au milieu d'un compte", (function () {
  var l = R.lire("Compte FALPHA   ALPHA SA\n05/11/2026  P1  AC  FAC 101  500,00  -500,00\nCompte   Libellé   Débit\n06/11/2026  P2  AC  FAC 102  100,00  -600,00\n07/11/2026  B1  BQ  VIR  600,00  0,00\nCompte   Libellé   Débit\n08/11/2026  P3  AC  FAC 103  50,00  -50,00");
  return [l.comptes.length, l.comptes[0].lignes.length, l.titresIncertains.length];
})(), [1, 4, 0]);
// --- Titres de colonnes : « N° de facture » et ses variantes ---
["N° de facture", "Numéro de facture", "Num facture", "No de facture", "N° Facture"].forEach(function (t) {
  var l = R.lireTableau([["Date d'écriture", "Journal", "N° de compte", "N° de pièce", t, "Libellé", "Débit", "Crédit", "Date de facture"],
                         ["05/11/2026", "AC", "401FIBRE", "2660", "FN-11", "Abonnement", "", "89,90", "03/11/2026"]]);
  var x = l.comptes.length && l.comptes[0].lignes[0];
  verifie("tableau : titre « " + t + " »", x && [l.comptes[0].numero, x.piece, x.facture, R.dateFr(x.dateFacture)], ["401FIBRE", "2660", "FN-11", "03/11/2026"]);
});

// Titres de colonnes du compte auxiliaire, du lettrage et de la facture.
var parTitre = function (titres, valeurs) {
  var l = R.lireTableau([["Compte", "Date", "Journal", "Libellé", "Débit", "Crédit"].concat(titres), ["401000", "10/03/2026", "AC", "FAC", "", "500,00"].concat(valeurs)]);
  var x = l.comptes[0]; return [x.numero, x.lignes[0].lettrage, x.lignes[0].facture, x.lignes[0].piece, l.sansLettrage];
};
["N° de compte auxiliaire", "Compte auxiliaire", "N° auxiliaire", "Compte tiers", "Compte de tiers", "Code tiers", "N° de tiers"].forEach(function (t) {
  verifie("tableau : titre « " + t + " »", parTitre([t], ["FALPHA"]), ["FALPHA", "", "", "", true]);
  verifie("tableau : titre « " + t + " », colonne vide", parTitre([t], [""]), ["401000", "", "", "", true]);
});
["Lettrage", "N° de lettrage", "N° lettrage", "Lettr.", "Code lettre", "Code lettrage", "Lettre"].forEach(function (t) {
  verifie("tableau : titre « " + t + " »", parTitre([t], ["A"]), ["401000", "A", "", "", false]);
});
["Réf. facture", "Référence facture", "Référence de la facture", "Facture n°", "Facture"].forEach(function (t) {
  verifie("tableau : titre « " + t + " »", parTitre([t], ["F-771"]), ["401000", "", "F-771", "", true]);
});
["Réf. pièce", "Pièce n°", "N° de pièce"].forEach(function (t) { verifie("tableau : titre « " + t + " »", parTitre([t], ["P1"]), ["401000", "", "", "P1", true]); });

// --- Édition : titre non reconnu suivi d'un report ou d'un solde illisible, suite de libellé « Compte … » ---
var soldesEd = function (texte) {
  var l = R.lire(texte);
  var f = R.analyser(l, { sens: "fournisseurs", dateAnalyse: { a: 2026, m: 12, j: 31 } });
  return [l.comptes.map(function (c) { return c.numero + " " + (c.lignes.reduce(function (t, x) { return t + x.debit - x.credit; }, 0) + (c.sansDetail || []).reduce(function (t, s) { return t + s.montant; }, 0)); }),
          l.titresIncertains.map(function (t) { return t.numero + (t.ouvert ? " ouvert" : " à vérifier"); }), f.fiches.length > 0];
};
var alpha = "Compte FALPHA   ALPHA SA\n05/11/2026  P1  AC  ALPHA FAC 101  500,00  -500,00\n";
["FBOIS2", "FBOIS(2)"].forEach(function (code) {
  verifie("édition : code « " + code + " » suivi d'un report", soldesEd(alpha + "Compte " + code + "   BOIS SA\nReport   -300,00\n10/02/2026  P2  AC  FAC 202  1 200,00  -1 500,00\n12/03/2026  B1  BQ  VIR  200,00  -1 300,00"),
          [["FALPHA -50000", code + " -130000"], code === "FBOIS2" ? [] : ["3 ouvert"], true]);
});
verifie("édition : code non reconnu, premier solde illisible, signalé", soldesEd(alpha + "Compte FBOIS(2)   BOIS SA\n10/02/2026  P2  AC  FAC 202  1 200,00  -1 2OO,00\n12/03/2026  B1  BQ  VIR  200,00  -1 000,00\n20/03/2026  P3  AC  FAC 203  100,00  -1 100,00")[1], ["3 à vérifier"]);
verifie("édition : code en minuscules après un compte soldé, signalé", soldesEd(alpha + "06/11/2026  B0  BQ  VIR  500,00  0,00\nCompte Fdupont   DUPONT SA\n10/02/2026  P2  AC  FAC 202  1 200,00  -1 200,00")[1], ["4 à vérifier"]);
verifie("édition : code non reconnu, report sans mouvement, signalé", soldesEd(alpha + "Compte FBOIS(2)   BOIS SA\nReport   -300,00\nCompte FGAMMA   GAMMA SA\n10/02/2026  P2  AC  FAC 202  80,00  -80,00"), [["FALPHA -50000", "FGAMMA -8000"], ["3 à vérifier"], true]);
verifie("édition : titre de colonnes et report de page, rien à signaler", soldesEd(alpha + "Compte   Libellé   Débit\nReport   -500,00\n06/11/2026  P2  AC  FAC 102  100,00  -600,00"), [["FALPHA -60000"], [], true]);
["Compte 512000", "Compte CIC PRO", "compte 512000"].forEach(function (suite) {
  verifie("édition : suite de libellé « " + suite + " »", soldesEd(alpha + "06/11/2026  B1  BQ  VIREMENT EMIS DU  200,00  -300,00\n              " + suite + "\n07/11/2026  P2  AC  ALPHA FAC 102  80,00  -380,00\n" +
          "Page 1\nCompte FALPHA   ALPHA SA\n08/11/2026  P3  AC  ALPHA FAC 103  20,00  -400,00\nCompte FBETA   BETA SA\n09/11/2026  P4  AC  FAC 9  30,00  -30,00"), [["FALPHA -40000", "FBETA -3000"], [], true]);
});
verifie("édition : vrai compte à la suite d'une écriture, report non imprimé", soldesEd(alpha + "Compte 401200   DIVERS\n07/11/2026  P2  AC  FAC 102  80,00  -380,00\n08/11/2026  P3  AC  FAC 103  20,00  -400,00")[0], ["FALPHA -50000", "401200 -40000"]);

// --- Édition : premiers comptes du grand livre au code non reconnu ---
var premiersComptes = function (dupont, martin, page) {
  return soldesEd("Compte " + dupont + "   DUPONT SA\n05/03/2026  P1  AC  FAC 101  1 200,00  -1 200,00\n" + (page || "") + "08/11/2026  P2  AC  FAC 102  300,00  -1 500,00\nTotal   1 500,00\n" +
                  "Compte " + martin + "   MARTIN SA\n06/03/2026  P3  AC  FAC 201  700,00  -700,00\n09/11/2026  P4  AC  FAC 202  100,00  -800,00\nTotal   800,00\n" +
                  "Compte ZED   ZED SA\n08/04/2026  P5  AC  FAC 301  90,00  -90,00");
};
verifie("édition : deux premiers codes en minuscules", premiersComptes("Dupont", "Martin"), [["Dupont -150000", "Martin -80000", "ZED -9000"], ["1 ouvert", "5 ouvert"], true]);
verifie("édition : premier code inhabituel", premiersComptes("DUPONT(2)", "MARTIN"), [["DUPONT(2) -150000", "MARTIN -80000", "ZED -9000"], ["1 ouvert"], true]);
verifie("édition : témoin, codes reconnus", premiersComptes("DUPONT", "MARTIN"), [["DUPONT -150000", "MARTIN -80000", "ZED -9000"], [], true]);
["Compte   Libellé   Débit\n", "Compte Dupont   DUPONT SA (Suite)\n", "Compte   Libellé   Débit\nCompte Dupont   DUPONT SA\n"].forEach(function (page) {
  verifie("édition : premier code en minuscules, titres de page « " + page.replace(/\s+/g, " ").trim() + " »", premiersComptes("Dupont", "MARTIN", page), [["Dupont -150000", "MARTIN -80000", "ZED -9000"], ["1 ouvert"], true]);
});
verifie("édition : premier code en minuscules, suivi d'un report", soldesEd("Compte Dupont   DUPONT SA\nReport   -300,00\n10/02/2026  P2  AC  FAC 202  1 200,00  -1 500,00\nCompte ZED   ZED SA\n08/04/2026  P5  AC  FAC 301  90,00  -90,00"),
        [["Dupont -150000", "ZED -9000"], ["1 ouvert"], true]);
verifie("édition : deux tiers au même premier mot", soldesEd("Compte Dupont Jean\n10/02/2026  P2  AC  FAC 202  200,00  -200,00\nCompte Dupont Paul\n11/02/2026  P3  AC  FAC 203  130,00  -130,00\nCompte Dupont\n12/02/2026  P4  AC  FAC 204  50,00  -180,00"), [["Dupont -20000", "Dupont -18000"], ["1 ouvert", "3 ouvert"], true]);
verifie("édition : titres de colonnes avant tout compte, aucun compte ouvert", soldesEd("Compte   Libellé   Débit\n10/02/2026  P2  AC  FAC 202  200,00  -1 500,00\n11/02/2026  P3  AC  FAC 203  100,00  -1 600,00"), [[" -160000"], [], true]);

// --- Tableau : deux colonnes pour une même rubrique, la remplie est lue ---
var deuxColonnes = function (titres, valeurs) { return parTitre(titres, valeurs).slice(1, 3); };
verifie("tableau : Réf. facture vide, N° facture remplie", deuxColonnes(["Réf. facture", "N° facture"], ["", "FN-11"]), ["", "FN-11"]);
verifie("tableau : N° facture vide, Réf. facture remplie", deuxColonnes(["N° facture", "Réf. facture"], ["", "FN-11"]), ["", "FN-11"]);
verifie("tableau : Réf. facture et N° facture remplies", deuxColonnes(["Réf. facture", "N° facture"], ["R9", "FN-11"]), ["", "FN-11"]);
verifie("tableau : N° lettrage vide, Lettrage rempli", deuxColonnes(["N° lettrage", "Lettrage"], ["", "A"]), ["A", ""]);
verifie("tableau : Lettrage vide, N° lettrage rempli", deuxColonnes(["Lettrage", "N° lettrage"], ["", "12"]), ["12", ""]);
verifie("tableau : Lettr. Définitif vide, rien n'est lettré", deuxColonnes(["Lettr. Définitif", "Lettrage"], ["", "A"]), ["", ""]);

// --- Tableau : colonne de lettrage remplie de « Oui » et de « Non » ---
var lettres = function (titre, valeurs) {
  var l = R.lireTableau([["Compte", "Date", "Journal", "Libellé", "Débit", "Crédit", titre]].concat(valeurs.map(function (v) { return ["401000", "10/03/2026", "AC", "FAC", "", "500,00", v]; })));
  return l.comptes[0].lignes.map(function (x) { return x.lettrage; });
};
verifie("tableau : Lettré « Oui » ou « Non »", lettres("Lettré", ["Oui", "Non", "", "oui"]), ["OUI", "", "", "OUI"]);
verifie("tableau : Lettré « O » ou « N »", lettres("Lettré", ["O", "N"]), ["O", ""]);
verifie("tableau : Lettrage « Faux » partout", lettres("Lettrage", ["Faux", "Faux"]), ["", ""]);
verifie("tableau : Lettrage « N » et « O », deux lettres", lettres("Lettrage", ["N", "O"]), ["N", "O"]);
verifie("tableau : Lettré, vraies lettres dont « N » et « NON »", lettres("Lettré", ["A", "N", "NON"]), ["A", "N", "NON"]);

// --- Tableau : une ou deux valeurs de lettrage qui ne se soldent pas, signalées sans changer la lecture ---
var douteux = function (titre, oui, non, solde) {
  return R.lireTableau([["Compte", "Date", "Débit", "Crédit", titre], ["401A", "10/03/2026", "", "1200", oui], ["401A", "10/04/2026", "1200", "", oui],
                        ["401A", "10/05/2026", "", "350,50", non], ["401A", "11/05/2026", solde ? "350,50" : "", solde ? "" : "10", non]]).lettrageDouteux;
};
[["O", "N"], ["X", "-"], ["Lettré", "Non lettré"]].forEach(function (v) { verifie("tableau : lettrage « " + v.join(" » et « ") + " » signalé", douteux("Lettrage", v[0], v[1]), v); });
verifie("tableau : lettrage « 1 » et « 0 » signalé", douteux("Lettrage", "1", "0").sort(), ["0", "1"]);
verifie("tableau : lettres soldées, rien", douteux("Lettrage", "A", "B", true), []);
verifie("tableau : lettre et vide, rien", douteux("Lettrage", "X", ""), []);
verifie("tableau : lettrage partiel en minuscules, rien", douteux("Lettrage", "A", "a"), []);
verifie("tableau : « Oui » et « Non », rien", douteux("Lettrage", "Oui", "Non"), []);
verifie("tableau : « Lettré » « O » et « N », rien", douteux("Lettré", "O", "N"), []);

// --- Tableau : nom du tiers et libellé du compte général ---
var nomLu = function (titres, valeurs) {
  return R.lireTableau([titres.concat(["Date", "Débit", "Crédit"]), valeurs.concat(["10/03/2026", "", "500,00"])]).comptes.map(function (c) { return c.numero + " " + c.nom; });
};
["Libellé auxiliaire", "Libellé du tiers", "Nom du tiers", "Intitulé compte auxiliaire", "Nom"].forEach(function (t) {
  verifie("tableau : « " + t + " » après « Libellé compte »", nomLu(["Compte", "Libellé compte", "Compte auxiliaire", t], ["401000", "FOURNISSEURS", "FA", "ALPHA"]), ["FA ALPHA"]);
});
verifie("tableau : FEC, CompteLib sans auxiliaire", nomLu(["CompteNum", "CompteLib", "CompAuxNum", "CompAuxLib"], ["401ALPHA", "ALPHA SA", "", ""]), ["401ALPHA ALPHA SA"]);
verifie("tableau : FEC, CompAuxLib avant CompteLib", nomLu(["CompteNum", "CompteLib", "CompAuxNum", "CompAuxLib"], ["401000", "FOURNISSEURS", "FA", "ALPHA"]), ["FA ALPHA"]);
verifie("tableau : « Libellé auxiliaire » vide", nomLu(["Compte auxiliaire", "Libellé compte", "Libellé auxiliaire"], ["FA", "ALPHA", ""]), ["FA ALPHA"]);
verifie("tableau : auxiliaire vide, nom du compte", nomLu(["Compte", "Libellé compte", "Compte auxiliaire", "Libellé auxiliaire"], ["FA", "ALPHA", "", ""]), ["FA ALPHA"]);
verifie("tableau : « Intitulé » avant « Nom », sans auxiliaire", nomLu(["Compte", "Intitulé", "Nom"], ["FA", "ALPHA", "X"]), ["FA ALPHA"]);

// --- Édition : montant égal à la moitié du solde précédent, sous un titre au code non reconnu ---
var moitie = function (dupont, martin, total) {
  return soldesEd("Compte FALPHA   ALPHA SA\n05/01/2026  P1  AC  FAC 1  500,00  -500,00\n" + total + "Compte " + dupont + "   DUPONT SA\n05/03/2026  P2  AC  LOYER MARS  1 000,00  -1 000,00\n05/04/2026  P3  AC  LOYER AVRIL  1 000,00  -2 000,00\n" + total +
                  "Compte " + martin + "   MARTIN SA\n06/04/2026  P4  AC  FAC 4  1 000,00  -1 000,00\n07/11/2026  P5  AC  FAC 5  300,00  -1 300,00\n" + total);
};
var total = "Total compte   0,00   2 000,00   -2 000,00\n";
verifie("édition : moitié du solde précédent, codes reconnus", moitie("DUPONT", "MARTIN", total), [["FALPHA -50000", "DUPONT -200000", "MARTIN -130000"], [], true]);
verifie("édition : moitié du solde précédent, après un total", moitie("DUPONT", "Martin", total), [["FALPHA -50000", "DUPONT -200000", "Martin -130000"], ["8 ouvert"], true]);
verifie("édition : moitié du solde précédent, deux codes non reconnus", moitie("Dupont", "Martin", total), [["FALPHA -50000", "Dupont -200000", "Martin -130000"], ["4 ouvert", "8 ouvert"], true]);
verifie("édition : moitié du solde précédent, sans total : signalé", moitie("DUPONT", "Martin", "")[1], ["6 à vérifier"]);
verifie("édition : moitié du solde précédent, total de page : signalé", moitie("DUPONT", "Martin", "Total page   0,00   2 000,00\n")[1], ["8 à vérifier"]);
verifie("édition : moitié du solde précédent, titres de colonnes : rien", soldesEd("Compte DUPONT   DUPONT SA\n05/03/2026  P2  AC  FAC 1  2 000,00  -2 000,00\nTotal   2 000,00\nCompte   Libellé   Débit\n06/04/2026  B1  BQ  VIR  1 000,00  -1 000,00"), [["DUPONT -100000"], [], true]);

// Titres du collage d'un compte (lettrage.js), avec « Montant » ou la devise (banque-13-2).
[["Débit", "Crédit"], ["Montant débit", "Montant crédit"], ["Débit EUR", "Crédit EUR"], ["Débit (€)", "Crédit (€)"], ["Montant au débit", "Montant au crédit"]].forEach(function (t) {
  var p = L.lireTitres(["Date", "Journal", "Pièce", "Libellé", t[0], t[1], "Lettrage"]);
  verifie("collage : titres « " + t[0] + " » et « " + t[1] + " »", p && [p.debit, p.credit, p.lettrage], [4, 5, 6]);
});
verifie("collage : solde débiteur et cumul ne sont pas des colonnes de débit", L.lireTitres(["Date", "Libellé", "Solde débit", "Cumul débit", "Débiteur"]), null);

// --- Décisions 44 à 46 (analyse au 31/12/2026) ---
var decision = function (lignes, o) {
  var l = R.lireTableau([["Compte", "Date", "Code Journal", "N° Pièce", "Libellé", "Débit", "Crédit", "Lettrage"]].concat(lignes.map(function (x) { return ["401D"].concat(x); })));
  return R.analyser(l, Object.assign({ sens: "fournisseurs", dateAnalyse: { a: 2026, m: 12, j: 31 } }, o));
};
var regle = function (lignes, o) {
  var r = decision(lignes, o), f = r.fiches[0];
  return [f.ok, f.ouvertes.map(function (l) { return l.regleApres ? R.dateFr(l.regleApres) + " en " + (l.reglePar || 1) : "ouverte"; }).join(), r.recap.montant];
};
var F12 = ["15/08/2026", "AC", "15", "FAC 15", "", "1200,00", ""], V7 = ["10/01/2027", "BQ", "1", "VIR 1", "700,00", "", ""], V5 = ["10/02/2027", "BQ", "2", "VIR 2", "500,00", "", ""];
verifie("44 : deux paiements postérieurs soldent la facture", regle([F12, V7, V5]), [true, "10/02/2027 en 2", 0]);
verifie("44 : un paiement et un avoir postérieurs", regle([F12, V7, ["10/02/2027", "AC", "AV2", "AVOIR AV2", "500,00", "", ""]]), [true, "10/02/2027 en 2", 0]);
verifie("44 : il manque un centime, question gardée", regle([F12, V7, ["10/02/2027", "BQ", "2", "VIR 2", "499,99", "", ""]]), [false, "ouverte", 120000]);
verifie("44 : deux combinaisons (700 + 500 ou 800 + 400), question gardée", regle([F12, V7, V5, ["11/02/2027", "BQ", "3", "VIR 3", "800,00", "", ""], ["12/02/2027", "BQ", "4", "VIR 4", "400,00", "", ""]]), [false, "ouverte", 120000]);
verifie("44 : l'un des paiements règle une facture postérieure, question gardée", regle([F12, V7, V5, ["05/01/2027", "AC", "16", "FAC 16", "", "700,00", ""]]), [false, "ouverte", 120000]);
// 700 + 500 = 1 200 et 700 + 300 = 1 000 : le virement de 700,00 ne sert qu'une fois.
verifie("44 : paiement réclamé par deux factures, questions gardées", regle([F12, ["16/08/2026", "AC", "17", "FAC 17", "", "1000,00", ""], V7, V5, ["11/02/2027", "BQ", "3", "VIR 3", "300,00", "", ""]]), [false, "ouverte,ouverte", 220000]);
verifie("44 : recherche interrompue, aucune conclusion", regle([F12, V7, V5], { essaisReglement: 1 }), [false, "ouverte", 120000]);
var ecart = decision([["10/03/2026", "AC", "1", "FAC 1", "", "240,00", "A"], ["10/04/2026", "BQ", "2", "VIR", "200,00", "", "A"]]);
verifie("45 : lettrage en écart de 40,00, compte non soldé", [ecart.recap.soldes, ecart.fiches[0].ok, ecart.fiches[0].solde, ecart.recap.montant, ecart.fiches[0].interneTexte],
  [0, false, -4000, 0, "À justifier au cabinet, hors PDF client : lettrage qui ne s'équilibre pas (A : écart de 40,00 Euros créditeur sur 2 lignes)"]);
verifie("45 : lettrage équilibré, compte soldé", decision([["10/03/2026", "AC", "1", "FAC 1", "", "240,00", "A"], ["10/04/2026", "BQ", "2", "VIR", "240,00", "", "A"]]).recap.soldes, 1);
verifie("45 : lettrage soldé après la date d'analyse, sans écart", decision([["10/12/2026", "AC", "1", "FAC 1", "", "240,00", "A"], ["10/01/2027", "BQ", "2", "VIR", "240,00", "", "A"]]).fiches[0].ecartsLettrage, []);
var auxVide = function (general, entete) {
  var l = R.lireTableau([[entete || "CompteNum", "CompteLib", "CompAuxNum", "CompAuxLib", "EcritureDate", "PieceRef", "Debit", "Credit"],
    ["401000", "FOURNISSEURS", "F01", "ALPHA", "20260110", "1", "", "120,00"], [general, "DIVERS", "", "", "20260111", "2", "", "60,00"]]);
  return [l.comptes.map(function (c) { return c.numero + " " + c.nom + " " + c.lignes[0].credit; }).join(), l.ecartees.map(function (e) { return e.motif; }).join()];
};
verifie("46 : auxiliaire vide, compte 401000 repris", auxVide("401000"), ["F01 ALPHA 12000,401000 DIVERS 6000", ""]);
verifie("46 : auxiliaire vide, tiers dans « Compte »", auxVide("FB"), ["F01 ALPHA 12000,FB DIVERS 6000", ""]);
verifie("46 : auxiliaire vide sur un compte de TVA, écarté", auxVide("445660"), ["F01 ALPHA 12000", "compte auxiliaire vide"]);

console.log(echecs ? echecs + " contrôle(s) en échec" : "Tous les contrôles sont bons.");
process.exit(echecs ? 1 : 0);
