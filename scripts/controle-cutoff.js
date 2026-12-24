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

// 60. Factures attendues d'après N-1, estimation mensuelle, régularisation à la réception
var EX5 = { ouverture: d(1, 1, 2026), cloture: d(31, 12, 2026) };
function n1(o) { return ligne(Object.assign({ date: d(10, 6, 2025), piece: "A25", libelle: "Assurance cyber 01.01.25 au 31.12.25", tiers: "AXA" }, o)); }
function attend(lN, lP) { var n = C.analyse(lN, 2026); return { n: n, l: C.attendues(n, C.analyse(lP, 2025), EX5) }; }
function vues(q) { return q.l.map(function (a) { return [C.dateFr(a.debut), C.dateFr(a.fin), a.montant, a.recue]; }); }
verifie("facture annuelle attendue", vues(attend([], [n1({})])), [["01/01/2026", "31/12/2026", 120000, false]]);
verifie("contrat à cheval : attendu au renouvellement", vues(attend([], [n1({ libelle: "Assurance 15.03.25 au 14.03.26" })])), [["15/03/2026", "14/03/2027", 120000, false]]);
verifie("contrat sur deux ans encore en cours : rien d'attendu", vues(attend([], [n1({ libelle: "Licence 01.01.25 au 31.12.26" })])), []);
verifie("période d'un mois : rien d'attendu", vues(attend([], [n1({ libelle: "Loyer 01.01.25 au 31.01.25" })])), []);
verifie("exercice déjà couvert par une facture de décembre N-1", vues(attend([], [n1({}), n1({ date: d(15, 12, 2025), piece: "A26", libelle: "Assurance cyber 01.01.26 au 31.12.26" })])).map(function (v) { return v[3]; }), [true]);
verifie("facture reçue", vues(attend([ligne({ tiers: "AXA", libelle: "Assurance cyber 01.01.26 au 31.12.26" })], [n1({})]))[0][3], true);
verifie("facture reçue sans période", vues(attend([ligne({ tiers: "AXA", libelle: "Prime cyber" })], [n1({})]))[0][3], true);
verifie("petit avenant : la facture reste attendue", vues(attend([ligne({ tiers: "AXA", debit: 3500, libelle: "Avenant 01.04.26 au 31.12.26" })], [n1({})]))[0][3], false);
verifie("autre fournisseur : la facture reste attendue", vues(attend([ligne({ tiers: "MAAF", libelle: "Assurance cyber 01.01.26 au 31.12.26" })], [n1({})]))[0][3], false);
verifie("facturation devenue trimestrielle : attente réduite", vues(attend([ligne({ tiers: "AXA", debit: 30000, libelle: "Assurance cyber 01.01.26 au 31.03.26" })], [n1({})])), [["01/04/2026", "31/12/2026", 90000, false]]);
verifie("deux contrats semblables, une seule facture reçue", vues(attend([ligne({ tiers: "AXA" })], [n1({ piece: "V1" }), n1({ piece: "V2" })])).map(function (v) { return v[3]; }).sort(), [false, true]);
verifie("facture unique sans période : à examiner", attend([], [n1({ libelle: "Cotisation annuelle syndicat", compte: "628100" })]).l.map(function (a) { return [a.lue, C.dateFr(a.debut)]; }), [[false, "01/01/2026"]]);
verifie("sans fournisseur, « véhicule » n'est pas « cyber »", vues(attend([ligne({ libelle: "Assurance véhicule 01.01.26 au 31.12.26" })], [n1({ tiers: "" })]))[0][3], false);
var refus = C.analyse([ligne({ tiers: "AXA" })], 2026), pr = C.analyse([n1({})], 2025), cr = C.attendues(refus, pr, EX5)[0].codes[0], o5 = Object.assign({ refus: {} }, EX5);
o5.refus[cr] = true;
verifie("rapprochement refusé : la facture reste attendue", [C.attendues(refus, pr, o5)[0].recue, C.attendues(refus, pr, o5)[0].code], [false, cr]);
verifie("régularisation N-1 écartée", vues(attend([], [n1({ regul: true })])), []);
var tq = C.poseTiers([{ journal: "AC", num: "1", date: d(1, 1, 2026), compte: "616000" }, { journal: "AC", num: "1", date: d(1, 1, 2026), compte: "401000", aux: "AXA", auxLib: "AXA FRANCE" },
  { journal: "OD", num: "2", date: d(1, 1, 2026), compte: "616000" }, { journal: "OD", num: "2", date: d(1, 1, 2026), compte: "486000" }]);
verifie("fournisseur et régularisation lus dans l'écriture", [tq[0].tiers, tq[0].regul, tq[2].tiers, tq[2].regul], ["AXA", false, "", true]);

var tf = C.poseTiers([ligne({ num: "1", debit: 20000 }), ligne({ num: "1", compte: "613000", debit: 20000 }), ligne({ num: "2", piece: "F2", debit: 1915 }), ligne({ num: "3", piece: "", debit: 5000 }), ligne({ num: "3", piece: "", debit: 7000 })]);
verifie("montant de la facture, ventilée ou non", tf.map(C.montantFacture), [40000, 40000, 1915, 5000, 7000]);

// Exemple donné à Simon : 1 200 en N-1, facture de 1 260 reçue en juin.
var at = attend([], [n1({})]).l[0];
var es = C.estime(at, at.montant, at.debut, at.fin, d(31, 5, 2026), EX5, "");
verifie("estimation de janvier à mai", [es.parts.length, es.nouveau, solde(es.ecritures, "616000"), solde(es.ecritures, "4886D1")], [5, 50000, 50000, -50000]);
var q2 = attend(fecDe(es.ecritures), [n1({})]);
var es2 = C.estime(q2.l[0], 120000, q2.l[0].debut, q2.l[0].fin, d(30, 6, 2026), EX5, "");
verifie("mois déjà écrits non repris", [es2.parts.length, es2.nouveau, es2.deja, es2.total], [1, 10000, 50000, 60000]);
var fa = ligne({ date: d(10, 6, 2026), piece: "A26", tiers: "AXA", debit: 126000, libelle: "Assurance cyber 01.01.26 au 31.12.26" });
var livre = [fa].concat(fecDe(es.ecritures)), q3 = attend(livre, [n1({})]), xf = q3.n.lignes[0];
verifie("estimation rattachée à la facture", [q3.l[0].recue, xf.estimation], [true, at.code]);
var rf = C.etale(xf, xf.periode.debut, xf.periode.fin, EX5, q3.n.parCode[xf.estimation]);
livre = livre.concat(fecDe(rf.ecritures));
function charge(l, m) { return l.filter(function (x) { return x.compte === "616000" && x.date.m === m; }).reduce(function (t, x) { return t + x.debit - x.credit; }, 0); }
verifie("charge de chaque mois", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (m) { return charge(livre, m); }), [10000, 10000, 10000, 10000, 10000, 13000, 10500, 10500, 10500, 10500, 10500, 10500]);
verifie("4886 soldé, aucune écriture avant la réception", [solde(livre, "4886D1"), rf.ecritures.filter(function (e) { return C.rang(e.jour) < 20260610; }).length], [0, 0]);
verifie("effet : la charge finale est la facture", 176000 + C.effet(xf, rf, EX5.cloture).net, 126000);
var q4 = attend(livre, [n1({})]);
verifie("FEC suivant : facture étalée sous le code de l'estimation", [q4.n.lignes[0].dejaEtalee, q4.n.lignes[0].estimation, q4.l[0].recue, q4.n.etalements.map(function (e) { return [e.prevu, e.transfert, e.repris, e.attente]; })], [at.code, "", true, [[false, 126000, 126000, 0]]]);
function pieces(l) { return l.map(function (e) { return e.piece; }).filter(function (v, i, t) { return t.indexOf(v) === i; }); }
verifie("une seule pièce par étalement", [pieces(e0.r.ecritures), pieces(es.ecritures.concat(rf.ecritures))], [[e0.x.code], [at.code]]);
// Étalements passés avec la version 1.159.1 : estimation et facture sous deux codes.
var ancien = livre.map(function (l) { return l.piece === at.code && !/^(Estimation|Reprise estimation) - /.test(l.libelle) ? Object.assign({}, l, { piece: xf.code, libelle: l.libelle.replace(at.code, xf.code) }) : l; });
var q5 = attend(ancien, [n1({})]);
verifie("ancien format à deux codes toujours reconnu", [q5.n.lignes[0].dejaEtalee, q5.l[0].recue, q5.n.etalements.map(function (e) { return [e.prevu, e.attente]; })], [xf.code, true, [[true, 0], [false, 0]]]);
var sans = C.analyse([fa].concat(fecDe(es.ecritures)), 2026); C.attendues(sans, null, EX5);
verifie("sans le FEC N-1, l'estimation est quand même rattachée", sans.lignes[0].estimation, at.code);
// Estimations écrites au-delà de la réception
var e9 = C.estime(at, at.montant, at.debut, at.fin, d(30, 9, 2026), EX5, ""), l9 = [fa].concat(fecDe(e9.ecritures)), q9 = attend(l9, [n1({})]), x9 = q9.n.lignes[0];
l9 = l9.concat(fecDe(C.etale(x9, x9.periode.debut, x9.periode.fin, EX5, q9.n.parCode[x9.estimation]).ecritures));
verifie("estimé jusqu'en septembre : charge de chaque mois", [5, 6, 7, 9, 10].map(function (m) { return charge(l9, m); }).concat(solde(l9, "4886D1")), [10000, 13000, 10500, 10500, 10500, 0]);
var fn = C.estime(at, at.montant, at.debut, at.fin, d(31, 12, 2026), EX5, "fnp");
verifie("facture non parvenue à la clôture", [solde(fn.ecritures, "616000"), solde(fn.ecritures, "4886D1"), solde(fn.ecritures, "408100")], [120000, 0, -120000]);
var an = C.estime(q2.l[0], 120000, at.debut, at.fin, d(30, 6, 2026), EX5, "annule");
verifie("estimation annulée", [an.net, solde(an.ecritures, "616000"), solde(an.ecritures, "4886D1")], [-50000, -50000, 50000]);
[rf.ecritures, es.ecritures, fn.ecritures, an.ecritures].forEach(function (l, i) { verifie("équilibre " + (i + 1), l.reduce(function (t, e) { return t + (e.debit || 0) - (e.credit || 0); }, 0), 0); });

console.log(echecs ? echecs + " échec(s)" : "Tous les contrôles passent.");
process.exit(echecs ? 1 : 0);
