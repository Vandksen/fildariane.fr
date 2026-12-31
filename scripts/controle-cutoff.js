// Contrôles du moteur de l'outil Abonnement sur FEC (cutoff-moteur.js).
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
// Plus de douze mois : à la suite, au lendemain de la fin, pour le même nombre de mois.
[["01.01.25 au 31.01.26", 130000, "01/02/2026", "28/02/2027", 110000], ["01.01.25 au 15.01.26", 125000, "16/01/2026", "30/01/2027", null], ["15.12.24 au 14.01.26", 130000, "15/01/2026", "14/02/2027", null],
 ["01.01.24 au 31.12.25", 240000, "01/01/2026", "31/12/2027", 120000], ["01.01.25 au 28.02.26", 140000, "01/03/2026", "30/04/2027", 100000], ["01.01.25 au 01.01.26", 120000, "01/01/2026", "01/01/2027", null]].forEach(function (c) {
  var a = attend([], [n1({ libelle: "Contrat " + c[0], debit: c[1] })]).l[0];
  verifie("suite de la période " + c[0], [C.dateFr(a.debut), C.dateFr(a.fin)], [c[2], c[3]]);
  if (c[4]) verifie("estimation de l'exercice, " + c[0], C.estime(a, a.montant, a.debut, a.fin, EX5.cloture, EX5, "").nouveau, c[4]);
});
var sp = attend([ligne({ tiers: "AXA", date: d(5, 2, 2026), debit: 130000, libelle: "Prime cyber" })], [n1({ libelle: "Assurance cyber 01.01.25 au 31.01.26", debit: 130000 })]).n.lignes[0].attendue;
verifie("facture reçue sans période : suite de treize mois proposée", [C.dateFr(sp.debut), C.dateFr(sp.fin)], ["01/02/2026", "28/02/2027"]);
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

// Exercice clos ou ouvert en cours de mois : le mois est coupé au jour près.
var CO = { ouverture: d(1, 1, 2026), cloture: d(15, 9, 2026) }, COA = Object.assign({ apres: true }, CO);
function exo(q) { return q.parts.filter(function (x) { return !x.apres; }).reduce(function (t, x) { return t + x.montant; }, 0); }
r = C.repartit(120000, d(1, 1, 2026), d(31, 12, 2026), CO);
verifie("clôture au 15/09 : 850 sur l'exercice, 350 après", [exo(r), r.posterieur], [85000, 35000]);
r = C.repartit(120000, d(1, 1, 2026), d(31, 12, 2026), COA);
verifie("clôture au 15/09, écrit après : tout le montant, reste de septembre le 16", [r.parts.length, r.parts.reduce(function (t, x) { return t + x.montant; }, 0), C.dateFr(r.parts[9].date), r.parts[9].montant], [13, 120000, "16/09/2026", 5000]);
r = C.repartit(120000, d(1, 1, 2026), d(31, 12, 2026), Object.assign({ finMois: true }, COA));
verifie("clôture au 15/09, dates de fin de mois", [C.dateFr(r.parts[8].date), C.dateFr(r.parts[9].date)], ["15/09/2026", "30/09/2026"]);
var ls = etale(ligne({ date: d(1, 9, 2026), debit: 300000, libelle: "Loyer 01/09/2026 au 30/09/2026" }), CO);
verifie("loyer de septembre, clôture au 15/09", [ls.r.sansEffet, C.effet(ls.x, ls.r, CO.cloture)], [false, { transfert: 300000, repris: 150000, net: -150000 }]);
r = C.repartit(300000, d(16, 9, 2026), d(30, 9, 2026), CO);
verifie("période qui commence après la clôture, même mois", [r.parts.length, r.posterieur], [0, 300000]);
r = C.repartit(300000, d(1, 9, 2026), d(30, 9, 2026), { ouverture: d(16, 9, 2026), cloture: d(31, 12, 2026) });
verifie("ouverture au 16/09 : part antérieure de septembre", [r.anterieur, r.parts.length, r.parts[0].montant, C.dateFr(r.parts[0].date)], [150000, 1, 300000, "16/09/2026"]);
var a15 = C.attendues(C.analyse([], 2026), C.analyse([n1({})], 2025), CO)[0], e15 = C.estime(a15, a15.montant, a15.debut, a15.fin, d(30, 9, 2026), CO, "fnp");
verifie("facture non parvenue, clôture au 15/09", [e15.nouveau, solde(e15.ecritures, "408100")], [85000, -85000]);
var CO2 = { ouverture: d(16, 9, 2026), cloture: d(31, 12, 2026) };
verifie("estimation, ouverture au 16/09", C.estime({ code: "ABCDEF", compte: "616000", libelle: "Assurance" }, 120000, d(1, 1, 2026), d(31, 12, 2026), d(31, 12, 2026), CO2, "").nouveau, 35000);
var f15 = etale(ligne({ date: d(10, 9, 2026), debit: 126000 }), CO), es15 = C.estime(at, at.montant, at.debut, at.fin, d(31, 8, 2026), CO, "");
[CO, COA].forEach(function (o) {
  var q = C.etale(f15.x, d(1, 1, 2026), d(31, 12, 2026), o, C.reconnait(fecDe(es15.ecritures)).liste[0]);
  verifie("facture reçue le mois de la clôture, estimation reprise", [80000 + 126000 + C.effet(f15.x, q, o.cloture).net, q.ecritures.reduce(function (t, e) { return t + (e.debit || 0) - (e.credit || 0); }, 0)], [89250, 0]);
});
// Facture et période du même mois, de part et d'autre de la clôture : l'option « après la clôture » ne change pas la charge.
[CO, COA].forEach(function (o, i) {
  var a = etale(ligne({ date: d(5, 9, 2026), debit: 300000, libelle: "Loyer 16/09/2026 au 30/09/2026" }), o);
  verifie("loyer d'après la clôture facturé avant, option " + i, [a.r.sansEffet, C.effet(a.x, a.r, o.cloture).net, a.r.parts.map(function (q) { return C.dateFr(q.date); })], [false, -300000, i ? ["16/09/2026"] : []]);
  var b = etale(ligne({ date: d(20, 9, 2026), debit: 300000, libelle: "Loyer 01/09/2026 au 15/09/2026" }), o);
  verifie("loyer d'avant la clôture facturé après, option " + i, [b.r.sansEffet, C.effet(b.x, b.r, o.cloture).net], [false, 300000]);
});
verifie("facture et période après la clôture, même mois : rien à étaler", etale(ligne({ date: d(20, 9, 2026), libelle: "Loyer 16/09/2026 au 30/09/2026" }), COA).r.sansEffet, true);
// Situation au 30/06, facture de septembre : seuls les six premiers mois reviennent à l'exercice, même quand
// les estimations de juillet et d'août sont déjà dans le fichier.
var CJ = { ouverture: d(1, 1, 2026), cloture: d(30, 6, 2026) }, fs9 = etale(ligne({ date: d(10, 9, 2026), debit: 126000 }), CJ);
[6, 8].forEach(function (nb) {
  var l = fecDe(C.estime(at, 120000, at.debut, at.fin, d(28, nb, 2026), EX5, "").ecritures);
  [false, true].forEach(function (apres) {
    [false, true].forEach(function (finMois) {
      var o = Object.assign({ apres: apres, finMois: finMois }, CJ), q = C.etale(fs9.x, d(1, 1, 2026), d(31, 12, 2026), o, C.reconnait(l).liste[0]);
      verifie("situation au 30/06, facture du 10/09, " + nb + " estimations, options " + apres + " " + finMois,
        [60000 + C.effet(fs9.x, q, o.cloture).net, q.estimation.mois, q.parts.length, q.estimation.reprises.length, solde(q.ecritures, "616000"), solde(l.concat(fecDe(q.ecritures)), "4886D1")],
        [63000, 6, apres ? 7 : 1, nb - 5, apres ? -nb * 10000 : -63000 - nb * 10000, apres ? 0 : 63000]);
    });
  });
});
// Facture de mai, estimations passées d'avance jusqu'en août : celles de juillet et d'août restent après la clôture.
var fm = etale(ligne({ date: d(10, 5, 2026), debit: 126000 }), CJ), qm = C.etale(fm.x, d(1, 1, 2026), d(31, 12, 2026), CJ, C.reconnait(fecDe(C.estime(at, 120000, at.debut, at.fin, d(31, 8, 2026), EX5, "").ecritures)).liste[0]);
verifie("estimations d'après la clôture reprises à leur date", [60000 + 126000 + C.effet(fm.x, qm, CJ.cloture).net, C.dateFr(qm.estimation.reprises[3].date)], [63000, "01/08/2026"]);
verifie("lendemain de la clôture", [C.dateFr(C.lendemain(d(15, 9, 2025))), C.dateFr(C.lendemain(d(31, 12, 2025)))], ["16/09/2025", "01/01/2026"]);
// Part mensuelle : seulement quand la durée est un nombre exact de mois.
verifie("nombre exact de mois", [C.moisEntiers(d(1, 1, 2026), d(31, 12, 2026)), C.moisEntiers(d(15, 3, 2026), d(14, 3, 2027)), C.moisEntiers(d(15, 1, 2026), d(14, 4, 2026)), C.moisEntiers(d(1, 1, 2026), d(1, 1, 2027))], [12, 12, 0, 0]);

// Contrat de 12 à 13 mois estimé jusqu'à la version 1.160.2 : période d'alors du 01/01/2026 au 31/01/2027, code qui en dépend.
var fl = n1({ date: d(7, 1, 2025), compte: "616000", piece: "FLO25", tiers: "ASSU", libelle: "Assurance flotte 01.01.25 au 31.01.26", debit: 130000 });
var esF = C.estime({ code: "B8X0T8", compte: "616000", libelle: "Assurance flotte" }, 130000, d(1, 1, 2026), d(31, 1, 2027), d(31, 5, 2026), EX5, "").ecritures;
var qF = attend(fecDe(esF), [fl]), aF = qF.l[0], rF = C.estime(aF, aF.montant, aF.debut, aF.fin, d(31, 5, 2026), EX5, "");
verifie("13 mois : ancienne estimation rattachée", [qF.l.length, aF.code, C.dateFr(aF.debut), !!aF.estimation], [1, "B8X0T8", "01/02/2026", true]);
verifie("13 mois, au 31/05 : janvier repris, rien d'autre", [rF.deja, rF.nouveau, rF.corrige, rF.total, C.dateFr(rF.corrections[0].date)], [50000, 0, -10000, 40000, "01/01/2026"]);
rF = C.estime(aF, aF.montant, aF.debut, aF.fin, EX5.cloture, EX5, "");
verifie("13 mois, au 31/12 : onze mois de charge", [rF.nouveau, rF.total, rF.net, 50000 + solde(rF.ecritures, "616000")], [70000, 110000, 60000, 110000]);
var lF = fecDe(esF).concat(fecDe(rF.ecritures)), aF2 = attend(lF, [fl]).l[0], rF2 = C.estime(aF2, aF2.montant, aF2.debut, aF2.fin, EX5.cloture, EX5, "");
verifie("13 mois, FEC suivant : plus rien à passer ni à reprendre", [rF2.ecritures.length, rF2.total], [0, 110000]);
var fnF = C.estime(aF, aF.montant, aF.debut, aF.fin, EX5.cloture, EX5, "fnp"), lFn = fecDe(esF).concat(fecDe(fnF.ecritures));
verifie("13 mois, facture non parvenue", [solde(lFn, "616000"), solde(lFn, "4886D1"), solde(lFn, "408100")], [110000, 0, -110000]);
[fecDe(esF), lF].forEach(function (l, i) {
  var f = ligne({ date: d(10, 6, 2026), piece: "FLO26", tiers: "ASSU", debit: 143000, libelle: "Assurance flotte" }), q = attend([f].concat(l), [fl]), x = q.n.lignes[0];
  verifie("13 mois, facture sans période : suite proposée " + i, [x.estimation, C.dateFr(x.attendue.debut), C.dateFr(x.attendue.fin)], ["B8X0T8", "01/02/2026", "28/02/2027"]);
  var g = [f].concat(l, fecDe(C.etale(x, x.attendue.debut, x.attendue.fin, EX5, q.n.parCode.B8X0T8).ecritures));
  verifie("13 mois, facture étalée " + i, [solde(g, "616000"), solde(g, "4886D1")], [121000, 22000]);
});
// Même contrat en cours de mois : du 01/01/2025 au 15/01/2026, janvier 2026 n'est attendu que du 16 au 31.
var fm15 = n1({ libelle: "Contrat 01.01.25 au 15.01.26", debit: 130000 }), a15b = attend([], [fm15]).l[0];
var e15b = fecDe(C.estime({ code: a15b.code, compte: "616000", libelle: "Contrat" }, 130000, d(1, 1, 2026), d(15, 1, 2027), d(31, 3, 2026), EX5, "").ecritures);
var b15 = attend(e15b, [fm15]).l[0], neuf = C.estime(a15b, 130000, a15b.debut, a15b.fin, d(31, 3, 2026), EX5, "").parts[0].montant, r15 = C.estime(b15, 130000, b15.debut, b15.fin, d(31, 3, 2026), EX5, "");
verifie("13 mois en cours de mois : janvier ramené à sa part", [r15.nouveau, r15.corrections.length, b15.estimation.parMois[2026 * 12] + r15.corrige], [0, 1, neuf]);
// Estimation dont le code n'est pas reconnu : la période attendue d'après N-1 n'est pas remplacée par douze mois.
var qI = attend([ligne({ date: d(10, 6, 2026), tiers: "ASSU", debit: 143000, libelle: "Assurance flotte" })].concat(fecDe(esF).map(function (l) { return Object.assign(l, { piece: "ZZZ999", libelle: l.libelle.replace("B8X0T8", "ZZZ999") }); })), [fl]).n.lignes[0];
verifie("période attendue gardée avec une estimation d'un autre code", [qI.estimation, C.dateFr(qI.attendue.debut), C.dateFr(qI.attendue.fin)], ["ZZZ999", "01/02/2026", "28/02/2027"]);

// Deux contrats du même fournisseur : la facture N-1 de l'un n'est pas la suite de l'autre.
function assu(libelle, debit, o) { return n1(Object.assign({ tiers: "ASSU", compte: "616000", piece: libelle.slice(0, 14), libelle: libelle, debit: debit }, o)); }
function resume(l) { return vues({ l: l.l }).map(function (v) { return v.join(" "); }).sort(); }
var LOC = assu("Assurance locaux 01.01.25 au 31.12.25", 120000), PLEIN = "01/01/2026 31/12/2026 120000 false";
[["01.07.25 au 30.06.26", "01/07/2026 30/06/2027"], ["01.11.25 au 31.10.26", "01/11/2026 31/10/2027"]].forEach(function (v) {
  verifie("locaux et flotte " + v[0], resume(attend([], [LOC, assu("Assurance flotte " + v[0], 180000)])), [PLEIN, v[1] + " 180000 false"]);
  verifie("deux contrats de même libellé, en cours en même temps, " + v[0], resume(attend([], [assu("Assurance véhicule 01.01.25 au 31.12.25", 120000), assu("Assurance véhicule " + v[0], 180000)])), [PLEIN, v[1] + " 180000 false"]);
});
verifie("autre contrat facturé d'avance en N-1 : les locaux restent attendus", resume(attend([], [LOC, assu("Assurance flotte 01.01.26 au 31.12.26", 180000)])), [PLEIN]);
["Assurance locaux", "Prime locaux", "Appel trimestriel", "Assurance loc."].forEach(function (t) {
  verifie("facturation devenue trimestrielle dès N-1, « " + t + " »", resume(attend([], [LOC, assu(t + " 01.01.26 au 31.03.26", 30000)])).slice(-1), ["01/04/2026 31/12/2026 90000 false"]);
});
verifie("renouvellement facturé d'avance en N-1 : couvert", attend([], [LOC, assu("Prime locaux 01.01.26 au 31.12.26", 126000)]).l.map(function (a) { return a.recue; }), [true]);
// Même fournisseur, même libellé, un contrat annuel et un plus court : la facture annuelle n'est pas celle du court.
function copieur(per, debit, o) { return Object.assign({ date: d(5, 1, 2026), compte: "616000", compteLib: "", journal: "AC", piece: per, tiers: "ASSU", libelle: "Location copieur " + per, debit: debit, credit: 0 }, o); }
[["01.01.25 au 31.12.25", "01.01.26 au 31.12.26"], ["01.07.24 au 30.06.25", "01.07.25 au 30.06.26"]].forEach(function (v) {
  var pr = [copieur(v[0], 120000, { date: d(5, 1, 2025) }), copieur("01.10.25 au 31.12.25", 31500, { date: d(2, 10, 2025) })];
  var a = copieur(v[1], 126000), b = copieur("01.10.26 au 31.12.26", 31800, { date: d(2, 10, 2026) });
  var l = function (n) { return attend(n, pr).l.map(function (x) { return [x.montantN1, x.recue, x.factures.map(function (f) { return f.montant; })]; }); };
  // Contrat annuel renouvelé au 1er juillet 2026 : cette échéance est attendue aussi, comme avec deux libellés distincts.
  var renouvele = v[1] === "01.07.25 au 30.06.26" ? [[126000, false, []]] : [];
  verifie("copieur annuel et trimestriel, tous deux reçus, " + v[1], l([a, b]), renouvele.concat([[120000, true, [126000]], [31500, true, [31800]]]));
  verifie("copieur annuel et trimestriel, seul l'annuel reçu, " + v[1], l([a]), renouvele.concat([[120000, true, [126000]], [31500, false, []]]));
});

// Contrat facturé moins souvent qu'en N-1 : la facture groupée solde toutes les attentes de sa période.
function suiteN1(n, mt) {
  for (var l = [], m = 0; m < 12; m += n) { var p = { a: 2025, m: m + 1, j: 1 }; l.push(copieur([p, C.finApres(p, n)].map(function (v) { return C.dateFr(v); }).join(" au "), mt, { date: p })); }
  return l;
}
function reste(n, p) { return attend(n, p).l.filter(function (a) { return !a.recue; }).map(function (a) { return [C.dateFr(a.debut), a.montant]; }); }
var AN = "01/01/2026 au 31/12/2026", T3 = [["01/07/2026", 30000], ["01/10/2026", 30000]];
verifie("semestres, trimestres, bimestres devenus une année", [reste([copieur(AN, 111948)], suiteN1(6, 55974)), reste([copieur(AN, 120000)], suiteN1(3, 30000)), reste([copieur(AN, 120000)], suiteN1(2, 20000))], [[], [], []]);
verifie("trimestres devenus semestres", [reste([copieur("01/01/2026 au 30/06/2026", 60000), copieur("01/07/2026 au 31/12/2026", 60000)], suiteN1(3, 30000)), reste([copieur("01/01/2026 au 30/06/2026", 60000)], suiteN1(3, 30000))], [[], T3]);
verifie("année facturée d'avance en N-1, après des trimestres", reste([], suiteN1(3, 30000).concat(copieur(AN, 120000, { date: d(20, 12, 2025) }))), []);
verifie("semestres décalés devenus une année", reste([copieur("01/04/2026 au 31/03/2027", 120000)], [copieur("01/04/2025 au 30/09/2025", 60000), copieur("01/10/2025 au 31/03/2026", 60000)]), []);
[[suiteN1(6, 55974), 111948, "31/12/2026"], [suiteN1(3, 30000), 126000, "31/12/2026"], [suiteN1(3, 30000), 60000, "30/06/2026"], [suiteN1(3, 30000), 31500, "31/03/2026"]].forEach(function (v) {
  var q = attend([copieur("", v[1])], v[0]), x = q.n.lignes[0];
  verifie("facture sans période de " + v[1] / 100 + " après " + v[0].length + " échéances", [C.dateFr(x.attendue.debut), C.dateFr(x.attendue.fin)], ["01/01/2026", v[2]]);
});
verifie("autre dépense du même fournisseur, sans période : les trimestres restent attendus", reste([copieur("", 120000, { libelle: "Fournitures diverses" })], suiteN1(3, 30000)).length, 4);
["01/01/2026 au 31/12/2026", ""].forEach(function (per) {
  var p = suiteN1(3, 30000), l = [];
  attend([], p).l.forEach(function (a) { l = l.concat(fecDe(C.estime(a, a.montant, a.debut, a.fin, d(31, 8, 2026), EX5, "").ecritures)); });
  var f = copieur(per, 120000, { date: d(10, 9, 2026) }), q = attend([f].concat(l), p), x = q.n.lignes[0], per2 = x.periode || x.attendue, tous = [f].concat(l, fecDe(C.etale(x, per2.debut, per2.fin, EX5, q.n.parCode[x.estimation]).ecritures));
  var autres = q.n.etalements.filter(function (e) { return e.groupee; });
  autres.forEach(function (e) { tous = tous.concat(fecDe(C.estime({ code: e.code, compte: e.compte, libelle: e.libelle, estimation: e }, 0, d(1, 1, 2026), d(1, 1, 2026), EX5.cloture, EX5, "annule").ecritures)); });
  verifie("trois estimations, une facture " + (per || "sans période") + " : une reprise, deux à annuler", [!!x.estimation, autres.length, solde(tous, "616000"), solde(tous, "4886D1")], [true, 2, 120000, 0]);
  verifie("FEC suivant : plus rien en attente", [reste(tous, p), attend(tous, p).n.etalements.filter(function (e) { return e.attente; }).length], [[], 0]);
});

// Deux contrats du même fournisseur, l'un change de rythme : sa facture solde ses échéances, pas celles de l'autre.
function echeances(nom, n, mt) { return suiteN1(n, mt).map(function (x) { return Object.assign({}, x, { libelle: nom + " " + x.piece, piece: nom + x.piece }); }); }
function facture26(nom, per, mt, o) { return copieur(per, mt, Object.assign({ libelle: nom + " " + per, piece: nom }, o)); }
function chargeAn(n, p) {
  var q = attend(n, p);
  return Math.round((q.n.lignes.reduce(function (t, x) { return t + x.montant + (x.periode ? C.effet(x, C.etale(x, x.periode.debut, x.periode.fin, EX5, null), EX5.cloture).net : 0); }, 0)
    + q.l.reduce(function (t, a) { return t + (a.recue ? 0 : C.estime(a, a.montant, a.debut, a.fin, EX5.cloture, EX5, "").net); }, 0)) / 100);
}
var LX = "Assurance locaux", FX = "Assurance flotte", CX = "Assurance cyber", S1 = "01/01/2026 au 30/06/2026", S2 = "01/07/2026 au 31/12/2026";
verifie("locaux passés à l'année, flotte annuelle", chargeAn([facture26(LX, AN, 120000), facture26(FX, AN, 240000)], echeances(LX, 3, 30000).concat(echeances(FX, 12, 240000))), 3600);
verifie("locaux passés au semestre, flotte au semestre", chargeAn([facture26(LX, S1, 60000), facture26(LX, S2, 60000), facture26(FX, S1, 63000), facture26(FX, S2, 63000)], echeances(LX, 3, 30000).concat(echeances(FX, 6, 63000))), 2460);
verifie("copieur reçu à l'année, camion semestriel attendu", chargeAn([facture26("Location copieur", AN, 120000)], echeances("Location copieur", 3, 30000).concat(echeances("Location camion", 6, 60000))), 2400);
verifie("copieur reçu à l'année, camion annuel attendu", chargeAn([facture26("Location copieur", AN, 120000)], echeances("Location copieur", 3, 30000).concat(echeances("Location camion", 12, 240000))), 3600);
verifie("nouveau contrat annuel : les trimestres de l'autre restent attendus", chargeAn([facture26(CX, AN, 132000)], echeances(LX, 3, 30000)), 2520);
[["Assurance multirisque", "Assurance MRP bureaux", true], [LX, LX, false]].forEach(function (v) {
  verifie("facture reçue, nom d'un autre contrat signalé : « " + v[1] + " »", attend([facture26(v[1], AN, 126000)], echeances(v[0], 12, 120000)).l.map(function (a) { return [a.recue, a.autre]; }), [[true, v[2]]]);
});
verifie("même libellé, tarif double : la facture solde les échéances dont elle fait le total", chargeAn([copieur(AN, 120000)], suiteN1(3, 30000).concat(suiteN1(6, 120000))), 3600);
// Estimation des locaux passée, facture cyber refusée : elle ne reprend pas l'estimation.
(function () {
  var p = echeances(LX, 12, 120000), a = attend([], p).l[0], e = fecDe(C.estime(a, a.montant, a.debut, a.fin, d(31, 5, 2026), EX5, "").ecritures), refus = {};
  refus[a.codes[0]] = true;
  var n = C.analyse([facture26(CX, AN, 132000)].concat(e), 2026), l = C.attendues(n, C.analyse(p, 2025), Object.assign({ refus: refus }, EX5));
  verifie("facture d'un autre contrat refusée : estimation gardée, à compléter", [n.lignes[0].estimation, l[0].recue, C.estime(l[0], l[0].montant, l[0].debut, l[0].fin, EX5.cloture, EX5, "").net], ["", false, 70000]);
})();
// Facture qui commence en cours d'échéance : seuls les jours d'avant restent attendus. Déjà estimés, janvier et février
// gardent leur montant ; mars est ramené à ses 15 jours (15/31, au lieu d'un demi-mois).
[["01/03/2026 au 28/02/2027", ["01/01/2026", "28/02/2026", 20000], 20000], ["16/03/2026 au 15/03/2027", ["01/01/2026", "15/03/2026", 25000], 24870]].forEach(function (v) {
  var p = suiteN1(3, 30000), f = copieur(v[0], 120000, { date: d(5, 3, 2026) }), l = attend([f], p).l.filter(function (a) { return !a.recue; });
  verifie("échéance coupée, " + v[0], l.map(function (a) { return [C.dateFr(a.debut), C.dateFr(a.fin), a.montant]; }), [v[1]]);
  var a0 = attend([], p).l.filter(function (a) { return a.debut.m === 1; })[0], e = fecDe(C.estime(a0, a0.montant, a0.debut, a0.fin, d(31, 3, 2026), EX5, "").ecritures);
  var a1 = attend([f].concat(e), p).l.filter(function (a) { return !a.recue; })[0], r = C.estime(a1, a1.montant, a1.debut, a1.fin, EX5.cloture, EX5, "");
  verifie("échéance coupée déjà estimée : le reste est repris", [r.total, solde(e.concat(fecDe(r.ecritures)), "616000")], [v[2], v[2]]);
  var tous = [f].concat(e, fecDe(r.ecritures)), a2 = attend(tous, p).l.filter(function (a) { return !a.recue; })[0];
  verifie("échéance coupée, FEC suivant : rien à passer", C.estime(a2, a2.montant, a2.debut, a2.fin, EX5.cloture, EX5, "").ecritures.length, 0);
});

// Estimations passées par la version 1.160.2, dont le début suivait la facture d'un autre contrat.
function reprend(p, passees, jusqua) {
  var l = [];
  passees.forEach(function (v) { l = l.concat(fecDe(C.estime({ code: v[0], compte: "616000", libelle: v[1] }, v[2], v[3], v[4], v[5], EX5, "").ecritures)); });
  var q = attend(l, p), r = q.l.map(function (a) { return C.estime(a, a.montant, a.debut, a.fin, jusqua, EX5, ""); });
  r.forEach(function (x) { l = l.concat(fecDe(x.ecritures)); });
  var q2 = attend(l, p);
  return { codes: q.l.map(function (a) { return a.code; }), deja: r.map(function (x) { return x.deja; }), nouveau: r.map(function (x) { return x.nouveau; }), solde: solde(l, "616000"),
    apres: q2.l.reduce(function (t, a) { return t + C.estime(a, a.montant, a.debut, a.fin, jusqua, EX5, "").ecritures.length; }, 0) };
}
function anciens(l, debut) {     // code d'alors : facture N-1 et début déplacé
  return C.code6(["estimation", C.rang(l.date), l.compte, l.piece, l.libelle, l.debit].join("|") + "|1|" + C.rang(debut));
}
var cam = assu("Assurance camion 01.01.25 au 31.01.26", 130000), rem = assu("Assurance remorque 01.01.25 au 31.01.26", 260000), fev = d(1, 2, 2026);
var qR = reprend([cam, rem], [[anciens(cam, fev), "Assurance camion", 120000, fev, d(31, 1, 2027), d(31, 5, 2026)], [anciens(rem, fev), "Assurance remorque", 240000, fev, d(31, 1, 2027), d(31, 5, 2026)]], EX5.cloture);
verifie("camion et remorque : anciennes estimations complétées", [qR.deja, qR.nouveau, qR.solde, qR.apres], [[80000, 40000], [140000, 70000], 330000, 0]);
verifie("camion et remorque : anciens codes gardés", qR.codes, [anciens(rem, fev), anciens(cam, fev)]);
var mi = assu("Assurance flotte 16.06.25 au 15.06.26", 180000), jn = d(16, 6, 2026);
qR = reprend([LOC, mi], [[anciens(LOC, jn), "Assurance locaux", 65000, jn, d(31, 12, 2026), d(31, 8, 2026)]], EX5.cloture);
verifie("ancien début en cours de mois : mois complété, année entière", [qR.solde, qR.apres], [120000 + 97500, 0]);
var fc = ligne({ date: d(10, 6, 2026), piece: "CAM26", tiers: "ASSU", debit: 130000, libelle: "Assurance camion 01.02.26 au 28.02.27" });
var qC = attend([fc].concat(fecDe(C.estime({ code: anciens(cam, fev), compte: "616000", libelle: "Assurance camion" }, 120000, fev, d(31, 1, 2027), d(31, 5, 2026), EX5, "").ecritures)), [cam, rem]);
verifie("camion reçu : la facture reprend l'ancienne estimation", qC.n.lignes[0].estimation, anciens(cam, fev));

// Écritures passées au 31/03/2026, FEC repris avec les factures « suite », puis abonnement jusqu'à la clôture.
// Renvoie la charge en euros et les échéances encore attendues.
function enDeux(p, suiteFactures, passe) {
  var l = [];
  if (passe) attend([], p).l.forEach(function (a) { l = l.concat(fecDe(C.estime(a, a.montant, a.debut, a.fin, d(31, 3, 2026), EX5, "").ecritures)); });
  l = l.concat(suiteFactures);
  var q = attend(l, p), tous = l;
  q.n.lignes.forEach(function (x) {
    var per = x.etalement ? null : x.periode || (x.estimation && x.attendue);
    if (per) tous = tous.concat(fecDe(C.etale(x, per.debut, per.fin, EX5, q.n.parCode[x.estimation]).ecritures));
  });
  q.l.forEach(function (a) { if (!a.recue) tous = tous.concat(fecDe(C.estime(a, a.montant, a.debut, a.fin, EX5.cloture, EX5, "").ecritures)); });
  return [Math.round(tous.filter(function (x) { return /^6/.test(x.compte) && C.rang(x.date) <= C.rang(EX5.cloture); }).reduce(function (t, x) { return t + x.debit - x.credit; }, 0)) / 100,
    q.l.filter(function (a) { return !a.recue; }).map(function (a) { return C.dateFr(a.debut); }).sort()];
}
function fact(tiers, compte, date, libelle, mt) { return { date: date, compte: compte, compteLib: "", journal: "AC", piece: C.dateFr(date), tiers: tiers, libelle: libelle, debit: mt, credit: 0 }; }
// La facture d'un autre fournisseur, au même libellé, ne reprend pas l'estimation en cours.
var TEL = [fact("ORANGE", "626000", d(5, 1, 2025), "Abonnement téléphone 01.01.25 au 31.12.25", 120000)], AVR = d(5, 4, 2026);
[false, true].forEach(function (passe) {
  verifie("autre fournisseur sans période, estimation passée : " + passe, enDeux(TEL, [fact("SFR", "626000", AVR, "Abonnement téléphone", 40000)], passe), [1600, ["01/01/2026"]]);
  verifie("autre fournisseur avec période, estimation passée : " + passe, enDeux(TEL, [fact("SFR", "626000", AVR, "Abonnement téléphone 01.03.26 au 28.02.27", 60000)], passe), [1700, ["01/01/2026"]]);
});
verifie("même fournisseur : la facture reprend l'estimation", enDeux(TEL, [fact("ORANGE", "626000", AVR, "Abonnement téléphone 01.01.26 au 31.12.26", 126000)], true), [1260, []]);
// Échéances au 15 : la facture du trimestre fini le 14/03 ne reprend pas l'estimation du trimestre qui commence le 15.
var BEN = [[d(2, 4, 2025), "15.03.25 au 14.06.25"], [d(2, 7, 2025), "15.06.25 au 14.09.25"], [d(2, 10, 2025), "15.09.25 au 14.12.25"]].map(function (v) { return fact("BEN", "613500", v[0], "Location benne " + v[1], 30000); });
var BENS = [false, true].map(function (passe) { return enDeux(BEN, [fact("BEN", "613500", AVR, "Location benne 15.12.25 au 14.03.26", 30000)], passe); });
verifie("échéances au 15 : même charge, estimation passée ou non", BENS[1], BENS[0]);
verifie("échéances au 15 : trois trimestres, et décembre à partir du 15", BENS[0], [1254.84, ["15/03/2026", "15/06/2026", "15/09/2026", "15/12/2026"]]);
// Terme échu : la facture de l'exercice qui porte sur la fin de N-1 donne l'échéance de l'année suivante.
function asc(j, per) { return fact("ASC", "615600", j, "Maintenance ascenseur " + per, 30000); }
var ASC1 = [asc(d(7, 4, 2025), "01.01.25 au 31.03.25"), asc(d(6, 7, 2025), "01.04.25 au 30.06.25"), asc(d(5, 10, 2025), "01.07.25 au 30.09.25")];
var ASC2 = [asc(d(5, 1, 2026), "01.10.25 au 31.12.25"), asc(d(7, 4, 2026), "01.01.26 au 31.03.26"), asc(d(6, 7, 2026), "01.04.26 au 30.06.26"), asc(d(5, 10, 2026), "01.07.26 au 30.09.26")];
verifie("terme échu : quatrième trimestre attendu", enDeux(ASC1, ASC2, false), [1500, ["01/10/2026"]]);
verifie("terme échu : attendu une seule fois si N-1 le donne déjà", enDeux([asc(d(5, 1, 2025), "01.10.24 au 31.12.24")].concat(ASC1), ASC2, false), [1500, ["01/10/2026"]]);
verifie("terme échu : quatrième trimestre reçu", enDeux(ASC1, ASC2.concat(asc(d(30, 12, 2026), "01.10.26 au 31.12.26")), false), [1500, []]);
verifie("facture de N-1 reçue en retard : année en cours attendue", enDeux([], [fact("AXA", "616000", d(10, 2, 2026), "Assurance RC pro 01.01.25 au 31.12.25", 123000)], false), [2460, ["01/01/2026"]]);
verifie("facture d'une période bien antérieure, ou de l'exercice : rien d'attendu", enDeux([], [fact("AXA", "616000", d(10, 2, 2026), "Assurance 01.01.23 au 31.12.23", 100000), fact("ZED", "616000", d(10, 2, 2026), "Licence 01.01.26 au 30.06.26", 60000)], false), [1600, []]);
// Terme échu à cheval sur deux exercices, facture suivante non reçue : la période d'après est attendue aussi.
function jma(t) { var v = t.split("/").map(Number); return d(v[0], v[1], v[2]); }
function ech(compte, tiers, nom, l) { return l.map(function (v) { return fact(tiers, compte, jma(v[0]), nom + " " + v[1], v[2]); }); }
var CHA = ech("615600", "CH", "Maintenance chaudière", [["05/07/2025", "01.07.24 au 30.06.25", 120000]]), CHA6 = ech("615600", "CH", "Maintenance chaudière", [["05/07/2026", "01.07.25 au 30.06.26", 132000]]);
[false, true].forEach(function (passe) {
  verifie("échu, douze mois, rien de reçu, estimation passée : " + passe, enDeux(CHA, [], passe), [1200, ["01/07/2025", "01/07/2026"]]);
  verifie("échu, douze mois, facture reçue, estimation passée : " + passe, enDeux(CHA, CHA6, passe), [1980, ["01/07/2026"]]);
  verifie("échu, facture reçue sans période : " + passe, enDeux(CHA, [fact("CH", "615600", d(5, 7, 2026), "Maintenance chaudière", 120000)], passe)[1], ["01/07/2026"]);
});
verifie("échu, de décembre à novembre", enDeux(ech("616000", "ASSU", LX, [["05/12/2025", "01.12.24 au 30.11.25", 120000]]), [], false), [1200, ["01/12/2025", "01/12/2026"]]);
var BENT = ech("613500", "BEN", "Location benne", [["05/03/2025", "01.12.24 au 28.02.25", 30000], ["05/06/2025", "01.03.25 au 31.05.25", 30000], ["05/09/2025", "01.06.25 au 31.08.25", 30000], ["05/12/2025", "01.09.25 au 30.11.25", 30000]]);
verifie("échu, quatre trimestres décalés", enDeux(BENT, [], false), [1200, ["01/03/2026", "01/06/2026", "01/09/2026", "01/12/2025", "01/12/2026"]]);
verifie("échu, trimestres devenus une année : tout est soldé", enDeux(BENT, ech("613500", "BEN", "Location benne", [["05/01/2026", "01.01.26 au 31.12.26", 120000]]), false)[1].filter(function (v) { return /2026$/.test(v) && v !== "01/12/2026"; }), []);
verifie("échu, recalé sur l'année civile : une seule charge", enDeux(CHA, ech("615600", "CH", "Maintenance chaudière", [["05/01/2026", "01.01.26 au 31.12.26", 120000]]), false)[0], 1200);
// Estimations passées jusqu'en septembre, puis facture reçue en octobre : la période suivante garde son code.
(function () {
  var l = [], q;
  attend([], CHA).l.forEach(function (a) { l = l.concat(fecDe(C.estime(a, a.montant, a.debut, a.fin, d(30, 9, 2026), EX5, "").ecritures)); });
  verifie("échu, au 30/09 : neuf mois", solde(l, "615600"), 90000);
  l = l.concat(ech("615600", "CH", "Maintenance chaudière", [["05/10/2026", "01.07.25 au 30.06.26", 120000]]));
  q = attend(l, CHA);
  var a = q.l.filter(function (v) { return !v.recue; });
  verifie("échu, facture reçue en octobre : estimation de juillet à septembre gardée", [a.length, a[0].estimation && -a[0].estimation.attente, C.estime(a[0], a[0].montant, a[0].debut, a[0].fin, EX5.cloture, EX5, "").nouveau], [1, 30000, 30000]);
})();
verifie("deux contrats semblables à terme échu, une facture reçue", enDeux(CHA.concat(CHA), CHA6, false)[0], 1980 + 1200);
verifie("période de treize mois échue, puis la suivante", enDeux(ech("615600", "CH", "Maintenance chaudière", [["05/07/2025", "01.06.24 au 30.06.25", 130000]]), [], false), [1200, ["01/07/2025", "01/08/2026"]]);

// Facture soldée par un avoir : elle ne sert pas de base à une facture attendue.
var P25 = "01.01.25 au 31.12.25", f12 = ["10/01/2025", P25, 120000], av = function (j, nom, mt) { return fact("ASSU", "616000", jma(j), nom, -mt); };
function annule(l, nom, suite) { return enDeux(ech("616000", "ASSU", LX, l).concat(av("20/01/2025", nom, 120000), ech("616000", "ASSU", LX, suite)), [], false); }
[["Avoir Assurance locaux " + P25], ["Avoir Assurance locaux"], ["Avoir erreur de facturation"]].forEach(function (v) {
  verifie("« " + v[0] + " », refacturé 1 150,00", annule([f12], v[0], [["22/01/2025", P25, 115000]]), [1150, ["01/01/2026"]]);
  verifie("« " + v[0] + " », refacturé au même montant", annule([f12], v[0], [["22/01/2025", P25, 120000]]), [1200, ["01/01/2026"]]);
  verifie("« " + v[0] + " », sans refacturation", annule([f12], v[0], []), [0, []]);
});
verifie("avoir d'un autre contrat, d'une autre période ou d'un autre montant : rien n'est annulé", [annule([f12], "Avoir Assurance flotte", []), annule([f12], "Avoir Assurance locaux 01.01.24 au 31.12.24", []),
  enDeux(ech("616000", "ASSU", LX, [f12]).concat(av("20/01/2025", "Avoir Assurance locaux", 10000)), [], false)].map(function (v) { return v[0]; }), [1200, 1200, 1200]);
var TRI = [["05/01/2025", "01.01.25 au 31.03.25", 30000], ["05/04/2025", "01.04.25 au 30.06.25", 30000], ["05/07/2025", "01.07.25 au 30.09.25", 30000]];
verifie("avoir sans période, plusieurs échéances possibles : toutes restent attendues", enDeux(ech("616000", "ASSU", LX, TRI).concat(av("20/07/2025", "Avoir Assurance locaux", 30000)), [], false)[0], 900);
verifie("avoir sans période, échéance refacturée", enDeux(ech("616000", "ASSU", LX, TRI).concat(av("20/07/2025", "Avoir Assurance locaux", 30000), ech("616000", "ASSU", LX, [["22/07/2025", "01.04.25 au 30.06.25", 33000]])), [], false)[0], 930);
verifie("facture de l'exercice annulée puis refacturée", enDeux(ech("616000", "ASSU", LX, [["05/12/2025", "01.12.24 au 30.11.25", 120000]]), ech("616000", "ASSU", LX, [["05/12/2026", "01.12.25 au 30.11.26", 120000]])
  .concat(av("06/12/2026", "Avoir Assurance locaux 01.12.25 au 30.11.26", 120000), ech("616000", "ASSU", LX, [["07/12/2026", "01.12.25 au 30.11.26", 126000]])), false), [1365, ["01/12/2026"]]);
verifie("avoir gardé dans le FEC N-1, sur tout compte de charge", [C.utileN1({ compte: "606300", libelle: "Avoir", debit: 0, credit: 100 }, 2025), C.utileN1({ compte: "606300", libelle: "Achat", debit: 100, credit: 0 }, 2025)], [true, false]);
// Avoir sans période sur une facture de l'exercice étalée au-delà de la clôture : il prend la période de cette facture.
(function () {
  var P = "01.07.26 au 30.06.27", f = ech("616000", "ASSU", LX, [["05/07/2026", P, 120000]]), r = ech("616000", "ASSU", LX, [["12/07/2026", P, 132000]]);
  var N = ech("616000", "ASSU", LX, [["05/07/2025", "01.07.25 au 30.06.26", 120000]]);
  var net = function (n, p) {
    var a = C.analyse(n, 2026);
    C.attendues(a, p ? C.analyse(p, 2025) : null, EX5);
    return a.lignes.reduce(function (t, x) { var q = x.periode || x.attendue; return t + x.montant + (q ? C.effet(x, C.etale(x, q.debut, q.fin, EX5), EX5.cloture).net : 0); }, 0);
  };
  var v = av("10/07/2026", "Avoir Assurance locaux", 120000);
  verifie("avoir sans période, refacturé : 1 320,00 × 6 / 12", [net(f.concat(v, r)), net(f.concat(v, r), N)], [66000, 66000]);
  verifie("avoir sans période, sans refacturation : charge nulle", [net(f.concat(v)), net(f.concat(v), N)], [0, 0]);
  // Refacturation sans période : elle prend celle de la facture annulée, à vérifier.
  var s = function (date, nom, mt) { return fact("ASSU", "616000", jma(date), nom, mt); }, r0 = s("12/07/2026", LX, 132000), vp = av("10/07/2026", "Avoir Assurance locaux " + P, 120000);
  verifie("refacturation sans période : six mois sur douze", [net(f.concat(v, r0)), net(f.concat(v, r0), N), net(f.concat(v, s("12/07/2026", LX, 120000))), net(f.concat(vp, r0)), net(f.concat(v, s("08/07/2026", LX, 132000)))], [66000, 66000, 60000, 66000, 66000]);
  verifie("autre contrat, franchise ou petite facture après l'avoir : montant entier", [["12/07/2026", FX, 90000], ["05/11/2026", LX + " franchise sinistre", 8000], ["05/11/2026", LX + " franchise sinistre", 90000], ["12/07/2026", LX, 8000]].map(function (w) { return net(f.concat(v, s(w[0], w[1], w[2]))); }), [90000, 8000, 90000, 8000]);
  verifie("refacturation déjà faite avec sa période : une facture suivante garde son montant", net(f.concat(v, r, s("05/11/2026", LX, 100000))), 166000);
  verifie("facture sans avoir : aucune période proposée", net(f.concat(r0)), 60000 + 132000);
  verifie("avoir partiel, d'un autre contrat ou antérieur à la facture : aucune période proposée", [av("10/07/2026", "Avoir Assurance locaux", 24000), av("10/07/2026", "Avoir Assurance flotte", 120000), av("01/07/2026", "Avoir Assurance locaux", 120000)].map(function (w) {
    var a = C.analyse(f.concat(w), 2026);
    C.attendues(a, null, EX5);
    return [a.lignes[1].attendue, C.visee(a.lignes[1], a.lignes[0])];
  }), [[null, true], [null, false], [null, false]]);
})();
// Deux contrats au même libellé, l'un annuel et l'autre au semestre ou au trimestre : la facture annuelle de N-1 ne couvre
// pas les échéances du contrat court, facturé en même temps qu'elle.
verifie("annuel et semestre au même libellé", enDeux(ech("613500", "LOC", "Location copieur", [["01/10/2025", "01.10.25 au 30.09.26", 240000], ["01/02/2025", "01.02.25 au 31.07.25", 80000], ["01/08/2025", "01.08.25 au 31.01.26", 80000]]), [], false)[0], 2066.65);
verifie("annuel et trimestre au même libellé", enDeux(ech("613500", "LOC", "Location copieur", [["05/01/2025", "01.01.25 au 31.03.25", 30000], ["05/04/2025", "01.04.25 au 30.06.25", 30000], ["05/07/2025", "01.07.25 au 30.09.25", 30000], ["05/10/2025", "01.10.25 au 31.12.25", 30000], ["02/07/2025", "01.07.25 au 30.06.26", 240000]]), [], false)[0], 2400);
// Contrat passé du trimestre à l'année en cours de N-1, sans chevauchement : un seul contrat, la facture annuelle couvre.
verifie("trimestre devenu annuel en N-1 : un seul contrat", enDeux(ech("613500", "LOC", "Location copieur", [["05/01/2025", "01.01.25 au 31.03.25", 30000], ["05/04/2025", "01.04.25 au 30.06.25", 30000], ["02/07/2025", "01.07.25 au 30.06.26", 120000]]), [], false)[0], 600);
// Deux contrats au même libellé, l'un à échoir et l'autre à terme échu : la dernière échéance du second est attendue aussi.
(function () {
  var K = function (l, nom) { return ech("613500", "LOC", nom || "Location copieur", l); }, som = function (n, p) { return enDeux(p, n, false)[0]; };
  var TR = ["01.01.25 au 31.03.25", "01.04.25 au 30.06.25", "01.07.25 au 30.09.25", "01.10.25 au 31.12.25"], J = ["05/01/", "05/04/", "05/07/", "05/10/"];
  var vers26 = function (q) { return q.replace(/\.25/g, ".26"); };
  var echu25 = [1, 2, 3].map(function (i) { return [J[i] + "2025", TR[i - 1], 30000]; });
  var echu26 = [["06/01/2026", TR[3], 30000]].concat([1, 2, 3].map(function (i) { return [J[i] + "2026", vers26(TR[i - 1]), 30000]; }));
  var A25 = [["05/01/2025", "01.01.25 au 31.12.25", 120000]], A26 = [["05/01/2026", "01.01.26 au 31.12.26", 120000]];
  ["Location copieur", "Location vehicule"].forEach(function (nom) {
    verifie("annuel à échoir et trimestre échu, « " + nom + " »", som(K(A26).concat(K(echu26, nom)), K(A25).concat(K(echu25, nom))), 2700);
    verifie("trimestre à échoir et trimestre échu, « " + nom + " »", som(K(TR.map(function (q, i) { return [J[i] + "2026", vers26(q), 60000]; })).concat(K(echu26, nom)),
      K(TR.map(function (q, i) { return [J[i] + "2025", q, 60000]; })).concat(K([["05/01/2025", "01.10.24 au 31.12.24", 30000]].concat(echu25), nom))), 3900);
    verifie("annuel à échoir et annuel échu, « " + nom + " »", som(K(A26).concat(K([["05/01/2026", "01.01.25 au 31.12.25", 60000]], nom)), K(A25).concat(K([["05/01/2025", "01.01.24 au 31.12.24", 60000]], nom))), 2400);
    verifie("annuels séparés de six mois en N-1, « " + nom + " »", som([], K([["05/12/2025", "01.12.25 au 30.11.26", 120000]]).concat(K([["05/06/2025", "01.06.24 au 31.05.25", 240000]], nom))), 2500);
  });
  // Même période facturée dans les deux exercices : régularisation isolée, ou provision de N-1 au même libellé. Un seul contrat.
  verifie("régularisation de N-1 reçue en N : pas de second contrat", som(K(A26).concat(K([["10/02/2026", "01.01.25 au 31.12.25", 60000]])), K(A25)), 1800);
  verifie("dernier trimestre provisionné en N-1 puis reçu : attendu une seule fois", som(K(echu26), K(echu25.concat([["31/12/2025", TR[3], 31000]]))), 1510);
})();
// Deux contrats au même libellé : l'échéance écartée au profit d'un autre rythme est signalée quand une période reste sans facture.
(function () {
  var K = function (l, nom) { return ech("613500", "LOC", nom || "Location copieur", l); };
  var A = ["02/01/2025", "01.07.24 au 30.06.25", 120000], T = ["05/10/2025", "01.10.25 au 31.12.25", 31500];
  var ecartees = function (n, p) { return attend(n, p).l.ecartees.map(function (a) { return [C.dateFr(a.debut), C.dateFr(a.fin), a.montant]; }); };
  verifie("annuel puis trimestre, trois mois sans facture : échéance signalée", [enDeux(K([A, T]), [], false)[0], ecartees([], K([A, T]))], [915, [["01/07/2026", "30/06/2027", 120000]]]);
  verifie("annuel puis trimestre : même alerte sans attente sur le début de l'exercice", ecartees([], K([["05/01/2025", "01.01.24 au 31.12.24", 120000], ["05/07/2025", "01.07.25 au 30.09.25", 31500]])), [["01/01/2026", "31/12/2026", 120000]]);
  verifie("sans trou, ou facture annuelle reçue, ou deux libellés : rien à signaler", [ecartees([], K([A, ["05/07/2025", "01.07.25 au 30.09.25", 30000], T])), ecartees(K([["02/07/2026", "01.07.26 au 30.06.27", 120000]]), K([A, T])), ecartees([], K([A]).concat(K([T], "Maintenance serveur")))], [[], [], []]);
  // Annuels à terme échu décalés d'un mois : chaque facture solde l'échéance de sa période et de son montant.
  ["Location copieur", "Maintenance serveur"].forEach(function (nom) {
    verifie("annuels échus décalés d'un mois, « " + nom + " »", enDeux(K([["05/01/2025", "01.01.24 au 31.12.24", 120000]]).concat(K([["05/02/2025", "01.02.24 au 31.01.25", 240000]], nom)),
      K([["05/01/2026", "01.01.25 au 31.12.25", 120000]]).concat(K([["05/02/2026", "01.02.25 au 31.01.26", 240000]], nom)), false)[0], 7000);
  });
  // Deux contrats échus décalés d'un mois, tarifs proches ou égaux : les factures de l'un ne s'enchaînent pas avec celles de l'autre.
  ["Location copieur", "Maintenance serveur"].forEach(function (nom) {
    var total = function (a, b, c, e) { return enDeux(K(a).concat(K(b, nom)), K(c).concat(K(e, nom)), false)[0]; };
    [[120000, 180000, 5900], [180000, 120000, 5850]].forEach(function (v) {
      verifie("annuels échus décalés d'un mois, " + v[0] / 100 + " et " + v[1] / 100 + ", « " + nom + " »", total([["05/02/2025", "01.02.24 au 31.01.25", v[0]]], [["05/01/2025", "01.01.24 au 31.12.24", v[1]]],
        [["05/02/2026", "01.02.25 au 31.01.26", v[0]]], [["05/01/2026", "01.01.25 au 31.12.25", v[1]]]), v[2]);
    });
    verifie("semestres échus décalés d'un mois, « " + nom + " »", total([["05/01/2025", "01.07.24 au 31.12.24", 60000], ["05/07/2025", "01.01.25 au 30.06.25", 60000]], [["05/02/2025", "01.08.24 au 31.01.25", 60000], ["05/08/2025", "01.02.25 au 31.07.25", 60000]],
      [["05/01/2026", "01.07.25 au 31.12.25", 60000], ["05/07/2026", "01.01.26 au 30.06.26", 60000]], [["05/02/2026", "01.08.25 au 31.01.26", 60000], ["05/08/2026", "01.02.26 au 31.07.26", 60000]]), 3500);
  });
  // Même période facturée en N-1 et en N au même tarif : doublon ou second contrat, signalé.
  (function () {
    var P24 = "01.01.24 au 31.12.24", P5 = "01.01.25 au 31.12.25", P6 = "01.01.26 au 31.12.26", v = function (j, q, nom) { return K([[j, q, 120000]], nom); };
    var dbl = function (n, p) { return attend(n, p).l.doubles.map(function (a) { return [C.dateFr(a.debut), C.dateFr(a.fin), a.montant]; }); };
    var N = v("05/01/2026", P5).concat(v("05/01/2026", P6)), N1 = v("05/01/2025", P24).concat(v("05/01/2025", P5));
    verifie("à échoir et échu, mêmes dates et même tarif : facture signalée", dbl(N, N1), [["01/01/2025", "31/12/2025", 120000]]);
    verifie("un seul contrat à échoir ou échu, ou deux libellés : rien à signaler", [dbl(v("05/01/2026", P6), v("05/01/2025", P5)), dbl(v("05/01/2026", P5), v("05/01/2025", P24)),
      dbl(v("05/01/2026", P5, "Maintenance serveur").concat(v("05/01/2026", P6)), v("05/01/2025", P24, "Maintenance serveur").concat(v("05/01/2025", P5)))], [[], [], []]);
  })();
  // Deux contrats prouvés par leurs factures, même si la facture à terme échu est seule en N-1.
  (function () {
    var Q = ["01.01 au 31.03", "01.04 au 30.06", "01.07 au 30.09", "01.10 au 31.12"], M4 = ["01", "04", "07", "10"];
    var trim = function (a, mt) { return Q.map(function (q, i) { return ["05/" + M4[i] + "/20" + a, q.replace(/(\d\d\.\d\d) au (.*)/, "$1." + a + " au $2." + a), mt]; }); };
    var P24 = "01.01.24 au 31.12.24", P5 = "01.01.25 au 31.12.25", P6 = "01.01.26 au 31.12.26";
    ["Location copieur", "Maintenance serveur"].forEach(function (nom) {
      var tot = function (n, n2, p, p2) { return enDeux(K(p).concat(K(p2, nom)), K(n).concat(K(n2, nom)), false)[0]; };
      verifie("annuel échu seul en N-1 et trimestres, « " + nom + " »", [["05/04/2025", "01.04.24 au 31.03.25", 360000], ["05/07/2025", "01.07.24 au 30.06.25", 360000]].map(function (v) { return tot([], trim(26, 60000), [v], trim(25, 60000)); }), [6000, 6000]);
      verifie("semestres échus et trimestres, rien de reçu, « " + nom + " »", tot([], [], [["05/01/2025", "01.07.24 au 31.12.24", 120000], ["05/07/2025", "01.01.25 au 30.06.25", 120000]], trim(25, 60000)), 4800);
      verifie("annuels échu et à échoir décalés d'un mois, « " + nom + " »", tot([["05/01/2026", P5, 144000]], [["05/02/2026", "01.02.26 au 31.01.27", 120000]], [["05/01/2025", P24, 144000]], [["05/02/2025", "01.02.25 au 31.01.26", 120000]]), 3980);
      verifie("à échoir et échu, tarifs dans un rapport de 1,5, « " + nom + " »", [
        tot([["05/01/2026", P5, 180000]], [["05/01/2026", P6, 120000]], [["05/01/2025", P24, 180000]], [["05/01/2025", P5, 120000]]),
        tot([["05/01/2026", "01.07.25 au 31.12.25", 90000], ["05/07/2026", "01.01.26 au 30.06.26", 90000]], [["05/01/2026", "01.01.26 au 30.06.26", 60000], ["05/07/2026", "01.07.26 au 31.12.26", 60000]],
          [["05/01/2025", "01.07.24 au 31.12.24", 90000], ["05/07/2025", "01.01.25 au 30.06.25", 90000]], [["05/01/2025", "01.01.25 au 30.06.25", 60000], ["05/07/2025", "01.07.25 au 31.12.25", 60000]])], [4800, 3900]);
    });
    // Un complément isolé, plus court que le contrat, ne prouve pas un second contrat.
    verifie("complément isolé d'un trimestre sur un contrat annuel", enDeux(K([["05/01/2025", P5, 120000]]), K([["05/01/2026", P6, 120000], ["10/02/2026", "01.10.25 au 31.12.25", 60000]]), false)[0], 1800);
    // Facture de N-1 annulée dans l'exercice puis refacturée : ni doublon, ni second contrat.
    var an = K([["05/01/2025", P5, 120000]]), an6 = K([["05/01/2026", P6, 120000]]), nb = function (l) { return attend(an6.concat(l), an).l.doubles.length; };
    var neg = function (j, lib, mt) { return [Object.assign(av(j, lib, mt), { tiers: "LOC", compte: "613500" })]; }, refait = function (mt) { return K([["12/02/2026", P5, mt]]); };
    var AV = "Avoir Location copieur", AVP = AV + " " + P5;
    verifie("facture de N-1 annulée puis refacturée : rien à signaler", [nb(neg("10/02/2026", AVP, 120000).concat(refait(115000))), nb(neg("10/02/2026", AVP, 120000).concat(refait(120000))),
      nb(neg("10/02/2026", AVP, 100000).concat(refait(100000))), nb(neg("10/02/2026", AV, 120000).concat(refait(115000))), nb(neg("01/01/2026", "Extourne Location copieur " + P5, 120000).concat(refait(120000)))], [0, 0, 0, 0, 0]);
    verifie("sans avoir, avoir d'une autre période, ou avoir d'un doublon de l'exercice : toujours signalé", [nb(refait(115000)), nb(neg("10/02/2026", AV + " " + P6, 120000).concat(refait(115000))),
      nb(K([["06/01/2026", P5, 120000]]).concat(neg("10/02/2026", AVP, 120000), refait(115000))), nb(neg("10/02/2026", AVP, 120000).concat(refait(115000), refait(115000)))], [1, 1, 1, 1]);
  })();
  // Exercice N-1 de moins de douze mois.
  var court = function (n, p, cloture, ouvertureN1) {
    var o = { ouverture: EX5.ouverture, cloture: cloture, ouvertureN1: ouvertureN1 }, a = C.analyse(n, 2026), l = C.attendues(a, C.analyse(p, 2025), o).filter(function (x) { return !x.recue; });
    return [Math.round(l.reduce(function (t, x) { return t + C.estime(x, x.montant, x.debut, x.fin, cloture, o, "").net; }, 0)) / 100, l.map(function (x) { return x.code; }).filter(function (c, i, t) { return t.indexOf(c) !== i; }).length];
  };
  var T3 = ["05/07/2025", "01.07.25 au 30.09.25", 30000], T4 = ["05/10/2025", "01.10.25 au 31.12.25", 30000], JUIL = d(1, 7, 2025), JUIN = d(30, 6, 2026), DEC = EX5.cloture;
  verifie("N-1 de six mois, trimestre", [court([], K([T3, T4]), DEC, JUIL), court([], K([T3, T4]), JUIN, JUIL), court([], K([T4]), DEC, JUIL)], [[1200, 0], [600, 0], [1200, 0]]);
  verifie("N-1 de six mois, semestre", court([], K([["05/07/2025", "01.07.25 au 31.12.25", 60000]]), DEC, JUIL), [1200, 0]);
  verifie("N-1 de six mois, trimestre à terme échu", [court([], K([["05/10/2025", "01.07.25 au 30.09.25", 30000]]), DEC, JUIL)[0], court(K([["05/01/2026", "01.10.25 au 31.12.25", 30000]]), K([["05/10/2025", "01.07.25 au 30.09.25", 30000]]), DEC, JUIL)[0]], [1200, 1200]);
  verifie("N-1 de six mois, deux trimestres reçus, ou une année", [court(K([["05/01/2026", "01.01.26 au 31.03.26", 30000], ["05/04/2026", "01.04.26 au 30.06.26", 30000]]), K([T3, T4]), DEC, JUIL)[0], court(K([["05/01/2026", "01.01.26 au 31.12.26", 120000]]), K([T3, T4]), DEC, JUIL)[0]], [600, 0]);
  verifie("N-1 de six mois, contrat annuel ou arrêté en septembre : rien de plus", [court([], K([["05/07/2025", "01.07.25 au 30.06.26", 120000]]), DEC, JUIL)[0], court([], K([T3]), DEC, JUIL)[0]], [600, 300]);
  verifie("N-1 de douze mois : inchangé", [court([], K([T3, T4]), DEC, d(1, 1, 2025))[0], court([], K([T3, T4]), DEC)[0]], [600, 600]);
  // Exercice de neuf mois : la facture annuelle de N-1 ne couvre pas les échéances du contrat court, même si la suivante tombe après la clôture.
  (function () {
    var SEPT = d(30, 9, 2026), an = ["05/10/2025", "01.10.25 au 30.09.26", 120000], Q = ["01.01.25 au 31.03.25", "01.04.25 au 30.06.25", "01.07.25 au 30.09.25", "01.10.25 au 31.12.25"];
    ["Location copieur", "Maintenance serveur"].forEach(function (nom) {
      verifie("neuf mois, annuel et semestre ou trimestre, « " + nom + " »", [
        court([], K([an]).concat(K([["05/04/2025", "01.04.25 au 30.09.25", 63000], ["05/10/2025", "01.10.25 au 31.03.26", 63000]], nom)), SEPT)[0],
        court([], K([an]).concat(K(Q.map(function (q, i) { return ["05/" + ["01", "04", "07", "10"][i] + "/2025", q, 31500]; }), nom)), SEPT)[0]], [630, 945]);
    });
  })();
  // Estimations passées au 31/03, FEC repris : les échéances ajoutées gardent leur code, rien n'est passé deux fois.
  (function () {
    var o = { ouverture: EX5.ouverture, cloture: DEC, ouvertureN1: JUIL }, p = K([T3, T4]), l = [], codes = [];
    [d(31, 3, 2026), DEC, DEC].forEach(function (jusqua, i) {
      var n = C.analyse(l, 2026), e = [];
      C.attendues(n, C.analyse(p, 2025), o).forEach(function (a) { e = e.concat(C.estime(a, a.montant, a.debut, a.fin, jusqua, o, "").ecritures); });
      l = l.concat(fecDe(e));
      codes.push([solde(l, "613500"), e.length > 0]);
    });
    verifie("N-1 de six mois, estimation en deux fois", codes, [[30000, true], [120000, true], [120000, false]]);
  })();
  // Refacturation en plusieurs factures sans période.
  var f = ech("616000", "ASSU", LX, [["05/07/2026", "01.07.26 au 30.06.27", 120000]]).concat(av("10/07/2026", "Avoir Assurance locaux", 120000));
  var suite = function (l) { var a = C.analyse(f.concat(l.map(function (v) { return fact("ASSU", "616000", jma(v[0]), v[1], v[2]); })), 2026); C.attendues(a, null, EX5); return a.lignes.slice(2).map(function (x) { return x.attendue ? "période" : x.refactureDouteuse ? "doute" : ""; }); };
  var J = "12/07/2026";
  verifie("refacturée en deux factures du même jour", [suite([[J, LX, 70000], [J, LX, 62000]]), suite([[J, LX, 80000], [J, LX, 40000]])], [["période", "période"], ["période", "période"]]);
  verifie("refacturation à trancher : signalée", [suite([[J, LX, 132000], ["20/07/2026", LX, 90000]]), suite([[J, LX + " Nancy", 70000], [J, LX + " Epinal", 62000]]), suite([[J, LX, 120000], [J, LX, 120000]])], [["doute", "doute"], ["doute", "doute"], ["doute", "doute"]]);
  verifie("refacturation simple, petite facture ou autre contrat : rien à signaler", [suite([[J, LX, 132000], [J, LX, 8000]]), suite([[J, LX, 8000]]), suite([[J, FX, 90000]])], [["période", ""], [""], [""]]);
})();
// Deux contrats au même libellé et de tarif proche.
(function () {
  ["Location copieur", "Maintenance serveur"].forEach(function (nom) {
    // N-1 de dix-huit mois : l'année déjà facturée en N-1 n'est pas estimée une seconde fois.
    var K = function (l, autre) { return ech("613500", "LOC", autre ? nom : "Location copieur", l); };
    verifie("N-1 de dix-huit mois, deux contrats annuels, « " + nom + " »", enDeux(
      K([["05/08/2024", "01.08.24 au 31.07.25", 360000], ["05/08/2025", "01.08.25 au 31.07.26", 360000]]).concat(K([["05/12/2024", "01.12.24 au 30.11.25", 378000], ["05/12/2025", "01.12.25 au 30.11.26", 378000]], true)),
      K([["05/08/2026", "01.08.26 au 31.07.27", 360000]]).concat(K([["05/12/2026", "01.12.26 au 30.11.27", 378000]], true)), false)[0], 1815);
    verifie("N-1 de dix-huit mois, contrats à l'année et au semestre, « " + nom + " »", enDeux(
      K([["05/09/2024", "01.09.24 au 31.08.25", 120000], ["05/09/2025", "01.09.25 au 31.08.26", 120000]]).concat(K([["05/12/2024", "01.12.24 au 31.05.25", 60000], ["05/06/2025", "01.06.25 au 30.11.25", 60000], ["05/12/2025", "01.12.25 au 31.05.26", 60000]], true)),
      K([["05/09/2026", "01.09.26 au 31.08.27", 120000]]).concat(K([["05/06/2026", "01.06.26 au 30.11.26", 60000], ["05/12/2026", "01.12.26 au 31.05.27", 60000]], true)), false)[0], 1100);
  });
  // Même période facturée deux fois en N-1, une seule facture pour la suivante : signalée.
  var A = [["05/06/2025", "01.06.25 au 30.11.25", 60000], ["05/12/2025", "01.12.25 au 31.05.26", 60000]], B = [["06/06/2025", "01.12.24 au 31.05.25", 72000], ["06/12/2025", "01.06.25 au 30.11.25", 72000]];
  var iso = function (n, p) { return attend(n, p).l.isolees.map(function (a) { return [C.dateFr(a.debut), C.dateFr(a.fin), a.montant]; }); }, S = function (l, nom) { return ech("616000", "ASSU", nom || LX, l); };
  verifie("semestres à échoir et échu au même libellé : échéance signalée", iso([], S(A.concat(B))), [["01/12/2025", "31/05/2026", 60000]]);
  verifie("deux libellés, un seul contrat, ou facture reçue : rien à signaler", [iso([], S(A).concat(S(B, FX))), iso([], S(A)), iso(S([["06/06/2026", "01.12.25 au 31.05.26", 72000]]), S(A.concat(B)))], [[], [], []]);
})();
// Estimation reconnue sans son FEC N-1 : aucune part nulle.
(function () {
  var e = C.reconnait(fecDe(C.estime(at, at.montant, at.debut, at.fin, d(30, 6, 2026), EX5, "").ecritures.filter(function (x) { return x.jour.m > 3; }))).liste[0];
  var v = C.estime({ code: e.code, compte: e.compte, libelle: e.libelle, estimation: e }, 0, d(1, 1, 2026), d(1, 1, 2026), EX5.cloture, EX5, "");
  verifie("estimation sans N-1 : rien à passer", [v.parts.length, v.nouveau, v.total], [0, 0, 30000]);
})();

// Une estimation n'est reprise que par une seule ligne.
var P1 = { code: "A", on: true, choisie: false }, P2 = { code: "A", on: true, choisie: true }, P0 = { code: "A", on: false, choisie: true }, PB = { code: "B", on: false, choisie: false };
verifie("une estimation, une seule ligne", [C.porteurs([P1, P2, PB]), C.porteurs([P2, P1]), C.porteurs([P0, P1]), C.porteurs([P1, P1]), C.porteurs([{ code: "" }])], [{ A: 1, B: 2 }, { A: 0 }, { A: 1 }, { A: 0 }, {}]);

// Décisions du 24/12/2026. Exercice de plus de douze mois : un contrat commencé dans l'exercice est prolongé jusqu'à la clôture.
(function () {
  var L18 = { ouverture: d(1, 1, 2026), cloture: d(30, 6, 2027) }, K = function (l, nom) { return ech("616000", "ASSU", nom || LX, l); };
  // Échéances encore attendues, estimation jusqu'à la clôture en euros, factures seules non prolongées.
  var vu = function (n, p, o) {
    var a = C.analyse(n, 2027), l = C.attendues(a, p ? C.analyse(p, 2025) : null, o || L18), q = l.filter(function (x) { return !x.recue; });
    return [q.map(function (x) { return C.dateFr(x.debut); }).sort(), Math.round(q.reduce(function (t, x) { return t + C.estime(x, x.montant, x.debut, x.fin, (o || L18).cloture, o || L18, "").net; }, 0)) / 100, l.courtes.length];
  };
  var A26 = ["10/01/2026", "01.01.26 au 31.12.26", 120000], A27 = ["10/01/2027", "01.01.27 au 31.12.27", 126000];
  verifie("dix-huit mois, contrat annuel commencé dans l'exercice : 1 200,00 × 6 / 12", [vu(K([A26])), vu(K([A26]), [])], [[["01/01/2027"], 600, 0], [["01/01/2027"], 600, 0]]);
  verifie("dix-huit mois, renouvellement reçu, ou exercice de douze mois : rien de plus", [vu(K([A26, A27])), vu(K([A26]), null, EX5)], [[[], 0, 0], [[], 0, 0]]);
  verifie("dix-huit mois, contrat annuel commencé en avril : 1 200,00 × 3 / 12", vu(K([["10/04/2026", "01.04.26 au 31.03.27", 120000]])), [["01/04/2027"], 300, 0]);
  verifie("dix-huit mois, contrat connu en N-1 : attendu une seule fois, au dernier prix connu (1 320,00 × 6 / 12)", vu(K([["10/01/2026", "01.01.26 au 31.12.26", 132000]]), K([["10/01/2025", "01.01.25 au 31.12.25", 120000]])), [["01/01/2027"], 660, 0]);
  verifie("dix-huit mois, deux trimestres qui se suivent : 2 × 300,00", vu(K([["05/07/2026", "01.07.26 au 30.09.26", 30000], ["05/10/2026", "01.10.26 au 31.12.26", 30000]])), [["01/01/2027", "01/04/2027"], 600, 0]);
  verifie("dix-huit mois, facture seule de deux mois : signalée, pas prolongée", vu(K([["05/02/2026", "01.02.26 au 31.03.26", 30000]])), [[], 0, 1]);
  verifie("dix-huit mois, facture sans période bien antérieure : ce n'est pas le renouvellement", vu(K([A26]).concat(fact("ASSU", "616000", d(5, 3, 2026), LX, 110000))), [["01/01/2027"], 600, 0]);
  // Estimations passées au 30/06/2027, puis factures reçues : tout se solde sur le réel. 1 200,00 + 1 260,00 × 6 / 12 ; 4 × 300,00.
  [[[A26], [A27], 183000], [[["05/07/2026", "01.07.26 au 30.09.26", 30000], ["05/10/2026", "01.10.26 au 31.12.26", 30000]], [["05/01/2027", "01.01.27 au 31.03.27", 30000]], 120000]].forEach(function (v, i) {
    var l = K(v[0]), passe = function () {
      var a = C.analyse(l, 2027);
      C.attendues(a, null, L18).forEach(function (x) { if (!x.recue) l = l.concat(fecDe(C.estime(x, x.montant, x.debut, x.fin, L18.cloture, L18, "").ecritures)); });
      a.lignes.forEach(function (x) { if (x.estimation) l = l.concat(fecDe(C.etale(x, x.periode.debut, x.periode.fin, L18, a.parCode[x.estimation]).ecritures)); });
    };
    passe();
    l = l.concat(K(v[1]));
    passe();
    // Le renouvellement annuel porte jusqu'au 31/12/2027 : seule la part d'avant la clôture reste en charge.
    verifie("dix-huit mois, estimation passée puis facture reçue, cas " + (i + 1), solde(l.filter(function (x) { return C.rang(x.date) <= C.rang(L18.cloture); }), "616000"), v[2]);
  });
})();
// À vérifier, estimation inchangée : avoir de résiliation, contrat interrompu, forte hausse, facture qui regroupe des échéances.
(function () {
  var K = function (l) { return ech("616000", "ASSU", LX, l); }, A25 = K([["10/01/2025", P25, 120000]]);
  var vu = function (n, p) { return attend(n, p).l.filter(function (a) { return !a.recue; }).map(function (a) { return [a.montant, a.avoir ? -a.avoir.montant : 0, a.doute ? a.doute.sorte : ""]; }); };
  verifie("avoir de résiliation en N-1 ou dans l'exercice : estimation gardée et signalée", [
    vu([], A25.concat(av("05/09/2025", "Avoir Assurance locaux 01.09.25 au 31.12.25", 40000))), vu([], A25.concat(av("05/09/2025", "Avoir résiliation contrat", 40000))),
    vu([av("10/02/2026", "Avoir Assurance locaux " + P25, 120000)], A25)], [[[120000, 40000, ""]], [[120000, 40000, ""]], [[120000, 120000, ""]]]);
  verifie("avoir d'un autre contrat, sur le début de la période, ou suivi d'une facture : rien à signaler", [
    vu([], A25.concat(av("05/09/2025", "Avoir Assurance flotte", 40000))), vu([], A25.concat(av("05/09/2025", "Avoir Assurance locaux 01.01.25 au 31.03.25", 10000))),
    vu([av("10/02/2026", "Avoir Assurance locaux " + P25, 120000)].concat(K([["12/02/2026", P25, 115000]])), A25)], [[[120000, 0, ""]], [[120000, 0, ""]], [[120000, 0, ""]]]);
  verifie("contrat interrompu puis repris : ancienne échéance signalée", vu([], K([["01/02/2025", "01.02.24 au 31.01.25", 120000], ["01/06/2025", "01.06.25 au 31.05.26", 120000]])).map(function (v) { return v[2]; }).sort(), ["", "interrompu", "interrompu"]);
  var T = [["05/01/2025", "01.01.25 au 31.03.25", 30000], ["05/04/2025", "01.04.25 au 30.06.25", 30000], ["05/07/2025", "01.07.25 au 30.09.25", 51000], ["05/10/2025", "01.10.25 au 31.12.25", 51000]], A26 = K([["05/01/2026", "01.01.26 au 31.12.26", 204000]]);
  verifie("tarif relevé de 70 % en N-1, puis facture annuelle : deux échéances signalées", vu(A26, K(T)), [[30000, 0, "couverte"], [30000, 0, "couverte"]]);
  var rg = function (n, p) { return attend(n, p).n.lignes.map(function (x) { return x.regroupe; }); }, T4 = T.map(function (v) { return [v[0], v[1], 30000]; });
  verifie("facture qui solde quatre trimestres : signalée ; contrat annuel : rien", [rg(K([["05/01/2026", "01.01.26 au 31.12.26", 132000]]), K(T4)), rg(K([["05/01/2026", "01.01.26 au 31.12.26", 132000]]), A25)], [[4], [0]]);
  // Facture reçue alors que l'estimation est déjà passée en facture non parvenue.
  var a0 = attend([], A25).l[0], fnp = fecDe(C.estime(a0, a0.montant, a0.debut, a0.fin, EX5.cloture, EX5, "fnp").ecritures), f = K([["20/12/2026", "01.01.26 au 31.12.26", 126000]]);
  var double = function (n, p) { return attend(n, p).n.etalements.map(function (e) { return !!e.factureFnp; }); };
  verifie("FNP passée et facture reçue : charge comptée deux fois, signalée, avec ou sans FEC N-1", [double(fnp.concat(f), A25), double(fnp.concat(f), [])], [[true], [true]]);
  var inverse = [["408100", 120000, 0], ["4886D1", 0, 120000]].map(function (v) { return { date: EX5.cloture, compte: v[0], compteLib: "", journal: "OD", piece: a0.code, libelle: "Annulation FNP", debit: v[1], credit: v[2] }; });
  verifie("FNP sans facture, ou annulée : rien à signaler", [double(fnp, A25), double(fnp.concat(inverse, f), A25)], [[false], [false]]);
  verifie("FNP annulée : la facture reprend l'estimation", attend(fnp.concat(inverse, f), A25).n.lignes.filter(function (x) { return !x.etalement; })[0].estimation, a0.code);
})();

// Dernier prix connu : terme échu reçu dans l'exercice à 1 230,00, l'année suivante n'est plus estimée au prix de N-1.
(function () {
  var K = function (l, nom) { return ech("615600", "CH", nom || "Maintenance chaudière", l); }, E = ["05/07/2025", "01.07.24 au 30.06.25", 118000], R = ["05/07/2026", "01.07.25 au 30.06.26", 123000];
  var vu = function (n, p) { var l = attend(n, p).l; return [l.filter(function (a) { return !a.recue; }).map(function (a) { return [C.dateFr(a.debut), a.montant]; }), l.ecartees.map(function (a) { return [C.dateFr(a.debut), !!a.ensemble]; })]; };
  verifie("dernier prix connu : 1 230,00, et non 1 180,00", vu(K([R]), K([E])), [[["01/07/2026", 123000]], []]);
  verifie("dernier prix connu : sans facture dans l'exercice, prix de N-1", vu([], K([E])), [[["01/07/2025", 118000], ["01/07/2026", 118000]], []]);
  // Deux années facturées ensemble en N-1 : un contrat rattrapé, ou deux contrats. Signalé ; pas si les factures ont un an d'écart.
  var A = ["05/01/2025", "01.01.24 au 31.12.24", 240000], B = ["05/01/2025", "01.01.25 au 31.12.25", 240000];
  verifie("deux années facturées ensemble en N-1 : échéance remplacée signalée", vu([], K([A, B]))[1], [["01/01/2026", true]]);
  verifie("deux années facturées à un an d'écart : rien à signaler", vu([], K([["05/01/2024", A[1], A[2]], B]))[1], []);
})();

// Résultat de chaque mois : exercice décalé, exercice long, dates hors de l'exercice.
(function () {
  var J = function (t) { var c = t.split("/"); return { j: +c[0], m: +c[1], a: +c[2] }; };
  var L = function (d, c, de, cr) { return { date: J(d), compte: c, debit: de, credit: cr }; }, W = function (d, c, de, cr) { return { jour: J(d), compte: c, debit: de, credit: cr }; };
  var dit = function (r) { return r.mois.map(function (m) { return m.fec + ">" + m.apres; }).join(" ") + (r.avant ? " | " + r.avant.apres : ""); };
  var fact = L("10/07/2025", "616000", 1200, 0), ecr = [W("10/07/2025", "616000", 0, 1200), W("10/07/2025", "488601", 1200, 0)];
  for (var i = 0; i < 12; i++) ecr.push(W("01/" + ((i + 6) % 12 + 1) + "/" + (2025 + (i > 5)), "616000", 100, 0));
  var r = C.parMois([fact, L("05/09/2025", "706000", 0, 5000)], ecr, J("01/07/2025"), J("30/06/2026"));
  verifie("mois : exercice de juillet à juin", dit(r), "-1200>-100 0>-100 5000>4900 0>-100 0>-100 0>-100 0>-100 0>-100 0>-100 0>-100 0>-100 0>-100");
  verifie("mois : la somme égale l'exercice", r.mois.reduce(function (t, m) { return t + m.apres; }, 0), 3800);
  r = C.parMois([fact, L("31/12/2026", "706000", 0, 70)], ecr, J("15/06/2025"), J("31/12/2026"));
  verifie("mois : exercice de 19 mois, ouvert en cours de mois", [r.mois.length, r.mois[0].fec, r.mois[1].apres, r.mois[18].apres], [19, 0, -100, 70]);
  verifie("mois : avant l'ouverture à part, après la clôture écarté", dit(C.parMois([L("31/12/2025", "606100", 10, 0), L("05/01/2026", "606100", 20, 0), L("01/03/2026", "606100", 40, 0), L("05/01/2026", "512000", 0, 20)], [], J("01/01/2026"), J("28/02/2026"))), "-20>-20 0>0 | -10");
})();

console.log(echecs ? echecs + " échec(s)" : "Tous les contrôles passent.");
process.exit(echecs ? 1 : 0);
