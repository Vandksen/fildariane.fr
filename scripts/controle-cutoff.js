// Contrôles du moteur de l'outil Abonnement (cutoff-moteur.js).
// À lancer depuis la racine du dépôt : node scripts/controle-cutoff.js
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm");
var C = require("../cutoff-moteur.js"), F = require("../fec-moteur.js");
var echecs = 0;
function verifie(nom, obtenu, attendu) {
  var a = JSON.stringify(obtenu), b = JSON.stringify(attendu), bon = a === b;
  if (!bon) echecs++;
  console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : obtenu " + a + ", attendu " + b));
}
function p(t) { var x = C.periode(t, 2026); return x ? C.dateFr(x.debut) + " > " + C.dateFr(x.fin) + (x.incoherente ? " !" : "") : ""; }
var AN = "01/01/2026 > 31/12/2026";

// 10. Périodes lues dans les libellés
["ASSURANCE 010126 au 311226", "ASSURANCE 01/01/26 au 31/12/26", "ASSURANCE 01/01/2026 au 31/12/2026", "ASSURANCE 01.01.26 au 31.12.26",
 "du 01.01.2026 AU 31.12.2026", "01012026 au 31122026", "01.01.26 - 31.12.26", "01/01/26-31/12/26", "01-01-26 à 31-12-26", "01.01.26au31.12.26",
 "010126AU311226 AXA", "01/01 au 31/12/2026", "FACT 260114 DU 1/1/26 AU 31/12/26"].forEach(function (t) { verifie("période : " + t, p(t), AN); });
verifie("période à cheval, première date sans année", p("01/10 au 31/03/2027"), "01/10/2026 > 31/03/2027");
verifie("fin avant le début : à vérifier", p("01.01.26 au 31.12.25"), "01/01/2026 > 31/12/2025 !");
["FACTURE 260114", "ACHAT 01.01.26", "REF 990126 311299", "31.02.26 au 31.12.26", "CONTRAT 1234567890", "TEL 03.88.12.34.56 78", "LOYER 07/2026"].forEach(function (t) { verifie("pas de période : " + t, p(t), ""); });
verifie("date seule reconnue", C.dates("ACHAT DU 14.01.26", 2026).length, 1);

// 20. Durées et répartition
var d = function (j, m, a) { return { a: a, m: m, j: j }; };
var EX = { ouverture: d(1, 1, 2026), cloture: d(31, 12, 2026) };
verifie("durée d'une année", C.duree(d(1, 1, 2026), d(31, 12, 2026)), 12);
verifie("fin après 12 mois", C.dateFr(C.finApres(d(15, 3, 2026), 12)), "14/03/2027");
verifie("fin après 1 mois depuis le 31/01", C.dateFr(C.finApres(d(31, 1, 2026), 1)), "27/02/2026");
var r = C.repartit(10000, d(1, 1, 2026), d(31, 12, 2026), EX);
verifie("100,00 sur 12 mois, le dernier absorbe l'arrondi", r.parts.map(function (x) { return x.montant; }), [833, 833, 833, 833, 833, 833, 833, 833, 833, 833, 833, 837]);
r = C.repartit(120000, d(1, 7, 2026), d(30, 6, 2027), EX);
verifie("mois après la clôture laissés en 4886", [r.parts.length, r.posterieur], [6, 60000]);
r = C.repartit(120000, d(1, 7, 2026), d(30, 6, 2027), { ouverture: EX.ouverture, cloture: EX.cloture, apres: true });
verifie("toute la période", [r.parts.length, C.dateFr(r.parts[11].date)], [12, "01/06/2027"]);
r = C.repartit(120000, d(1, 11, 2025), d(31, 10, 2026), EX);
verifie("mois d'avant l'exercice regroupés sur janvier", [r.parts.length, r.parts[0].montant, r.anterieur, C.dateFr(r.parts[0].date)], [10, 30000, 20000, "01/01/2026"]);
r = C.repartit(-31000, d(17, 1, 2026), d(31, 1, 2026), { ouverture: EX.ouverture, cloture: EX.cloture, finMois: true });
verifie("avoir, un seul mois, daté en fin de mois", [r.parts[0].montant, C.dateFr(r.parts[0].date)], [-31000, "31/01/2026"]);

// 30. Écritures : équilibre, sens, total
function ligne(o) { return Object.assign({ date: d(15, 1, 2026), compte: "616000", compteLib: "", journal: "AC", piece: "F1", libelle: "AXA RC PRO 01.01.26 au 31.12.26", debit: 120000, credit: 0 }, o); }
function etale(l, o) { var a = C.analyse([l], 2026).lignes[0]; return { x: a, r: C.etale(a, a.periode.debut, a.periode.fin, o || EX) }; }
function solde(ec, compte) { return ec.filter(function (e) { return e.compte === compte; }).reduce(function (t, e) { return t + (e.debit || 0) - (e.credit || 0); }, 0); }
[["charge", {}], ["avoir", { debit: 0, credit: 120000 }], ["produit", { compte: "706000", debit: 0, credit: 120000 }]].forEach(function (c) {
  var e = etale(ligne(c[1])), ec = e.r.ecritures, compte = e.x.compte;
  verifie(c[0] + " : 26 lignes, compte et 4886 soldés", [ec.length, solde(ec, compte), solde(ec, e.r.contrepartie)], [26, 0, 0]);
  verifie(c[0] + " : transfert vers le 4886", (ec[0].debit || 0) - (ec[0].credit || 0), e.x.montant);
});
var e0 = etale(ligne({}));
verifie("libellés et compte de « Cutter »", [e0.r.ecritures[0].libelle, e0.r.ecritures[2].libelle, e0.r.ecritures[0].compte],
  ["Transfert - AXA RC PRO - " + e0.x.code, "AXA RC PRO - 2026/01 - " + e0.x.code, "4886D1"]);
verifie("effet au 30/09/2026", C.effet(e0.x, e0.r, d(30, 9, 2026)), { transfert: 120000, repris: 90000, net: -30000 });
verifie("sans effet quand la période est le mois de la facture", etale(ligne({ libelle: "LOYER 01.01.26 au 31.01.26" })).r.sansEffet, true);
verifie("mois décalé : janvier facturé en mars", etale(ligne({ date: d(3, 3, 2026), libelle: "LOYER 01.01.26 au 31.01.26" })).r.sansEffet, false);

// 40. Cycles : mêmes comptes 4886 que « Cutter »
var bac = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../anciens-outils/etalement-donnees.js"), "utf8"), bac);
var table = bac.window.ETALEMENT.contreparties;
verifie("comptes 4886 identiques à « Cutter »", Object.keys(table).filter(function (k) { return C.contrepartie(k + "000") !== table[k]; }), []);
verifie("comptes et intitulés du cabinet", C.CYCLES.map(function (c) { return "4886" + c[0] + " " + C.intitule(c[0]); }), [
  "4886B1 DASH - Cycle B. Trésorerie", "4886C1 DASH - Cycle C. Achats", "4886D1 DASH - Cycle D. Charges", "4886E1 DASH - Cycle E. Ventes",
  "4886F1 DASH - Cycle F. Stocks", "4886G1 DASH - Cycle G. Immobilisations", "4886H1 DASH - Cycle H1. Personnel", "4886H2 DASH - Cycle H2. Direction",
  "4886I1 DASH - Cycle I. État", "4886J1 DASH - Cycle J. Capitaux", "4886K1 DASH - Cycle K. Autres"]);

// 50. Reconnaissance au FEC suivant
function fecDe(ec) { return ec.map(function (e) { return { date: e.jour, compte: e.compte, journal: "OD", piece: e.piece, libelle: e.libelle, debit: e.debit || 0, credit: e.credit || 0 }; }); }
var a = C.analyse([ligne({})].concat(fecDe(e0.r.ecritures)), 2026);
verifie("pièce d'origine déjà étalée", a.lignes[0].dejaEtalee, e0.x.code);
verifie("écritures reconnues", a.lignes.filter(function (x) { return x.etalement; }).length, 13);
verifie("étalement soldé", [a.etalements.length, a.etalements[0].transfert, a.etalements[0].repris, a.etalements[0].mois, a.etalements[0].attente], [1, 120000, 120000, 12, 0]);
a = C.analyse([ligne({})].concat(fecDe(e0.r.ecritures).map(function (l) { return Object.assign(l, { libelle: l.libelle.slice(0, 22) }); })), 2026);
verifie("libellé coupé par le logiciel : reconnu par la pièce", a.lignes[0].dejaEtalee, e0.x.code);
a = C.analyse([ligne({})].concat(fecDe(e0.r.ecritures).map(function (l) { return Object.assign(l, { piece: "ABC123", libelle: l.libelle.replace(e0.x.code, "ABC123") }); })), 2026);
verifie("étalement saisi avec « Cutter » : rattaché par date, compte et montant", a.lignes[0].dejaEtalee, "ABC123");
var jumelles = C.analyse([ligne({}), ligne({})], 2026).lignes;
verifie("deux lignes identiques, deux codes", jumelles[0].code !== jumelles[1].code, true);
a = C.analyse([ligne({}), ligne({})].concat(fecDe(e0.r.ecritures)), 2026);
verifie("une seule des deux lignes identiques est étalée", a.lignes.slice(0, 2).map(function (x) { return !!x.dejaEtalee; }), [true, false]);
verifie("pièce ordinaire de six caractères non reconnue", C.reconnait([ligne({ compte: "488600", piece: "ABC123", libelle: "Divers" })]).liste.length, 0);
verifie("SIREN et clôture lus dans le nom", [F.lireNom("123456789FEC20261231.txt").siren, C.dateFr(F.lireNom("123456789FEC20261231.txt").cloture)], ["123456789", "31/12/2026"]);

console.log(echecs ? echecs + " échec(s)" : "Tous les contrôles passent.");
process.exit(echecs ? 1 : 0);
