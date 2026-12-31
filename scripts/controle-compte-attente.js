// Contrôles de la liste du compte d'attente (compte-attente-moteur.js), jointe par Points en suspens.
// À lancer depuis la racine du dépôt : node scripts/controle-compte-attente.js
// FEC fictifs ; montants attendus calculés à la main. Le classeur est relu par tableur.js.
"use strict";
var F = require("../fec-moteur.js"), A = require("../compte-attente-moteur.js"), fs = require("fs"), path = require("path");
var echecs = 0;
function verifie(nom, obtenu, attendu) {
  var bon = JSON.stringify(obtenu) === JSON.stringify(attendu);
  if (!bon) echecs++;
  console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : obtenu " + JSON.stringify(obtenu) + ", attendu " + JSON.stringify(attendu)));
}
var TITRES = "JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise";
// ecr(journal, numéro, date, libellé, [[compte, débit, crédit, lettrage, date de lettrage]]), montants en euros.
function fec(nom) {
  var l = [TITRES];
  var o = { ecr: function (j, num, date, lib, ls) { ls.forEach(function (x) { l.push([j, j, num, date, x[0], x[0] + " lib", "", "", "P" + num, date, lib, String(x[1]).replace(".", ","), String(x[2]).replace(".", ","), x[3] || "", x[4] || "", date, "", ""].join("\t")); }); return o; },
            lit: function (jusque) { return A.lit(F.lire(l.join("\n"), nom || "123456789FEC20261231.txt"), { jusque: jusque }); } };
  return o;
}
function sorti(f, n, date, lib, m, c, lt, dl) { return f.ecr("BQ", n, date, lib, [[c || "471000", m, 0, lt, dl], ["512000", 0, m]]); }
function recu(f, n, date, lib, m, c, lt, dl) { return f.ecr("BQ", n, date, lib, [["512000", m, 0], [c || "471000", 0, m, lt, dl]]); }
function court(a) { return a.lignes.map(function (x) { return x.origine + "|" + x.v + "|" + x.sens + "|" + x.nature + (x.coche ? "|x" : ""); }); }
function bilan(a) { var t = A.rapproche(a).total; return [t.solde, t.envoye.v, t.ecart, t.soldees.v, t.internes.v, t.decochees.v, t.introuvable]; }

// 10. Sens : un débit du 471 est une sortie de banque, un crédit une entrée.
var f = fec(); sorti(f, 1, "20260210", "CB OUTILLAGE", 120.5); recu(f, 2, "20260305", "VIR RECU", 300);
f.ecr("CA", 3, "20260306", "RETRAIT CAISSE", [["472000", 40, 0], ["530000", 0, 40]]);
var a = f.lit(20261231);
verifie("sens et proposition", court(a), ["CB OUTILLAGE|12050|sorti|demande|x", "VIR RECU|-30000|recu|demande|x", "RETRAIT CAISSE|4000|caisseSorti|demande|x"]);
verifie("solde 120,50 + 40,00 − 300,00 = −139,50, tout expliqué", bilan(a), [-13950, -13950, 0, 0, 0, 0, 0]);
verifie("un solde par compte", A.rapproche(a).comptes.map(function (c) { return [c.compte, c.solde]; }), [["471000", -17950], ["472000", 4000]]);

// 20. Lettrage, lignes qui se soldent, écriture sans banque, report.
f = fec();
f.ecr("AN", 1, "20260101", "A nouveau", [["512000", 1000, 0], ["471000", 75, 0], ["101000", 0, 1075]]);
sorti(f, 2, "20260112", "LETTREE", 50, "", "A", "20260130"); f.ecr("OD", 3, "20260130", "LETTREE OD", [["606000", 50, 0], ["471000", 0, 50, "A", "20260130"]]);
sorti(f, 4, "20260210", "PRLV REJETE", 89.9); recu(f, 5, "20260214", "REJET PRLV", 89.9);
sorti(f, 6, "20260301", "ACHAT X", 200); f.ecr("OD", 7, "20260315", "RECLASSEMENT", [["606000", 30, 0], ["471000", 0, 30]]);
sorti(f, 8, "20260401", "CARTE 1", 12); sorti(f, 9, "20260402", "CARTE 2", 12); recu(f, 10, "20260403", "REMB CARTE", 12);
a = f.lit(20261231);
verifie("natures", court(a), ["A nouveau|7500|autre|interne", "PRLV REJETE|8990|sorti|solde", "REJET PRLV|-8990|recu|solde", "ACHAT X|20000|sorti|demande|x", "RECLASSEMENT|-3000|autre|interne",
  "CARTE 1|1200|sorti|demande|x", "CARTE 2|1200|sorti|demande|x", "REMB CARTE|-1200|recu|demande|x"]);
verifie("groupe soldé : même numéro", a.lignes.filter(function (x) { return x.groupe; }).map(function (x) { return x.groupe; }), [1, 1]);
verifie("montant en nombre inégal : mention, rien d'écarté", /2 au débit et 1 au crédit/.test(a.lignes[5].motif), true);
// 75 + 50 − 50 + 0 + 200 − 30 + 12 = 257 ; envoyé 200 + 12 = 212 ; écart 45 = 75 − 30.
verifie("rapprochement", bilan(a), [25700, 21200, 4500, 0, 4500, 0, 0]);
a.lignes[3].coche = false;
verifie("ligne décochée : elle passe dans l'écart", bilan(a), [25700, 1200, 24500, 0, 4500, 20000, 0]);
verifie("lignes lettrées comptées", a.comptes[0].lettrees, 2);

// 30. Date choisie : lettrage posé après, code de lettrage repris, écritures postérieures.
f = fec();
sorti(f, 1, "20260110", "REGLEE EN MAI", 60, "", "A", "20260505"); f.ecr("OD", 2, "20260505", "OD MAI", [["606000", 60, 0], ["471000", 0, 60, "A", "20260505"]]);
sorti(f, 3, "20260120", "GROUPE B", 10, "", "B", "20260131"); f.ecr("OD", 4, "20260131", "OD B", [["606000", 10, 0], ["471000", 0, 10, "B", "20260131"]]);
sorti(f, 5, "20260220", "GROUPE B BIS", 25, "", "B", "20260630"); f.ecr("OD", 6, "20260630", "OD B BIS", [["606000", 25, 0], ["471000", 0, 25, "B", "20260630"]]);
sorti(f, 7, "20260331", "DU JOUR", 5); sorti(f, 8, "20260401", "DU LENDEMAIN", 7);
a = f.lit(20260331);
verifie("au 31/03 : réglées plus tard, non proposées", court(a), ["REGLEE EN MAI|6000|sorti|solde", "GROUPE B BIS|2500|sorti|solde", "DU JOUR|500|sorti|demande|x"]);
verifie("au 31/03 : 60 + 25 + 5 = 90", bilan(a), [9000, 500, 8500, 8500, 0, 0, 0]);
verifie("au 31/12 : reste 5 + 7", bilan(f.lit(20261231)), [1200, 1200, 0, 0, 0, 0, 0]);
f = fec(); sorti(f, 1, "20260110", "PAYE", 100, "", "C"); f.ecr("OD", 2, "20260111", "PARTIEL", [["606000", 60, 0], ["471000", 0, 60, "C"]]);
a = f.lit(20261231);
verifie("lettrage incomplet : lignes gardées", [a.lignes.length, bilan(a)], [2, [4000, 10000, -6000, 0, -6000, 0, 0]]);

// 40. Débit négatif, écriture sans numéro, compte vide, compte à zéro, écriture de clôture, exercice décalé.
f = fec(); f.ecr("BQ", 1, "20260110", "ANNULATION", [["471000", -20, 0], ["512000", 0, -20]]);
verifie("débit négatif : somme reçue", court(f.lit(20261231)), ["ANNULATION|-2000|recu|demande|x"]);
f = fec(); sorti(f, "", "20260110", "SANS NUMERO", 33);
verifie("sans numéro d'écriture", court(f.lit(20261231)), ["SANS NUMERO|3300|sorti|demande|x"]);
f = fec(); f.ecr("VE", 1, "20260110", "VENTE", [["411000", 10, 0], ["706000", 0, 10]]);
a = f.lit(20261231);
verifie("aucun compte d'attente", [a.comptes.length, a.lignes.length, bilan(a)], [0, 0, [0, 0, 0, 0, 0, 0, 0]]);
f = fec(); sorti(f, 1, "20260110", "A", 100); sorti(f, 2, "20260111", "B", 50); f.ecr("OD", 3, "20260131", "OD", [["606000", 150, 0], ["471000", 0, 150]]);
verifie("compte à zéro sans lettrage : rien de proposé", f.lit(20261231).lignes.map(function (x) { return x.nature + x.coche; }), ["soldefalse", "soldefalse", "soldefalse"]);
f = fec("123456789FEC20260630.txt"); sorti(f, 1, "20250715", "DECALE", 80);
f.ecr("OD", 2, "20260630", "Bilan de clôture", [["890000", 80, 0], ["471000", 0, 80], ["512000", 80, 0], ["890000", 0, 80]]);
a = f.lit(20260630);
verifie("exercice décalé, bilan de clôture écarté", [court(a), a.cloture, bilan(a)[0]], [["DECALE|8000|sorti|demande|x"], 1, 8000]);
f = fec(); f.ecr("BQ", 1, "20260110", "ACOMPTE CLIENT", [["512000", 1000, 0], ["471000", 200, 0], ["411000", 0, 1200]]);
verifie("la banque bouge dans l'autre sens : pas une sortie", court(f.lit(20261231)), ["ACOMPTE CLIENT|20000|autre|interne"]);
f = fec(); f.ecr("BQ", 1, "20260110", "474", [["474000", 10, 0], ["512000", 0, 10]]);
verifie("474 et suivants : hors du compte d'attente", f.lit(20261231).lignes.length, 0);

// 50. Libellés et liste du client.
f = fec(); sorti(f, 1, "20260310", "471000 - CB GARAGE", 45); recu(f, 2, "20260201", "VIR M DURAND FR7630001007941234567890185", 90); f.ecr("AN", 3, "20260101", "A nouveau", [["471000", 7, 0], ["101000", 0, 7]]);
a = f.lit(20261231);
verifie("numéro de compte retiré du libellé", a.lignes[2].libelle, "CB GARAGE");
verifie("libellés à relire", [A.aRelire(a.lignes[1].libelle), A.aRelire("VIR MME PETIT"), A.aRelire("tel 06 12 34 56 78"), A.aRelire("CB GARAGE 12/03"), A.aRelire("CHQ 1234567")], ["un numéro de compte ou de carte", "un nom de personne", "un mail ou un téléphone", "", ""]);
a.lignes[0].coche = true;
var c = A.lignesClient(a);
verifie("ordre, numéros et sens dit au client", c.map(function (x) { return [x.no, x.date, x.sensDit, x.montant]; }), [[1, "Avant le 01/01/2026", "Opération à préciser", 700], [2, "01/02/2026", "Reçu sur votre banque", 9000], [3, "10/03/2026", "Sorti de votre banque", 4500]]);
verifie("aucun compte dans la liste du client", /471|compte"/.test(JSON.stringify(c)), false);
a.lignes[1].libelle = "Virement reçu"; a.lignes[1].corrige = true; a.lignes[2].coche = false; a.lignes[2].choisi = true;
var b = f.lit(20261231), n = A.garde(A.releve(a, {}), b);
verifie("nouvelle lecture : choix gardés", [n, b.lignes[1].libelle, b.lignes[2].coche, b.lignes[0].coche], [2, "Virement reçu", false, false]);
verifie("liste enregistrée relue à l'identique", bilan(A.valide(JSON.parse(JSON.stringify(b)))), bilan(b));
verifie("liste absente ou abîmée", [A.valide(undefined), A.valide({}), A.valide("x")], [null, null, null]);

// 55. La banque doit expliquer le montant ; au moindre doute, cabinet.
var sens = function (f) { return court(f.lit(20261231)).map(function (t) { return t.split("|").slice(1).join("|"); }); };
var od = [["471000", 1000, 0], ["411000", 0, 1000]], frais = [["627000", 5, 0], ["512000", 0, 5]];
[["à la suite", od.concat(frais)], ["mêlées", [od[0], frais[0], od[1], frais[1]]], ["frais d'abord", frais.concat(od)]].forEach(function (c) {
  verifie("471 / 411 et frais de banque, lignes " + c[0], sens(fec().ecr("BQ", 1, "20260110", "X", c[1])), ["100000|autre|interne"]);
});
verifie("sans numéro ni pièce, même jour : écritures séparées", sens(fec().ecr("BQ", "", "20260110", "OD", od).ecr("BQ", "", "20260110", "FRAIS", frais).ecr("BQ", "", "20260110", "CB", [["471000", 30, 0], ["512000", 0, 30]])), ["100000|autre|interne", "3000|sorti|demande|x"]);
verifie("471 100 + 200 / 512 300", sens(fec().ecr("BQ", 1, "20260110", "X", [["471000", 100, 0], ["471000", 200, 0], ["512000", 0, 300]])), ["10000|sorti|demande|x", "20000|sorti|demande|x"]);
verifie("471 100 + 627 2 / 512 102", sens(fec().ecr("BQ", 1, "20260110", "X", [["471000", 100, 0], ["627000", 2, 0], ["512000", 0, 102]])), ["10000|sorti|demande|x"]);
verifie("banque au net : 471 D 100, 471 C 40 / 512 C 60", sens(fec().ecr("BQ", 1, "20260110", "X", [["471000", 100, 0], ["471000", 0, 40], ["512000", 0, 60]])), ["10000|sorti|demande|x", "-4000|recu|demande|x"]);
verifie("banque au net avec un tiers : doute", sens(fec().ecr("BQ", 1, "20260110", "X", [["471000", 100, 0], ["411000", 0, 40], ["512000", 0, 60]])), ["10000|autre|interne"]);
verifie("471 contre 471 et banque sans rapport : doute", sens(fec().ecr("BQ", 1, "20260110", "X", [["471000", 100, 0], ["627000", 5, 0], ["472000", 0, 100], ["512000", 0, 5]])), ["10000|autre|interne", "-10000|autre|interne"]);
verifie("même montant pour un tiers et la banque : doute", sens(fec().ecr("BQ", 1, "20260110", "X", [["471000", 100, 0], ["401000", 100, 0], ["411000", 0, 100], ["512000", 0, 100]])), ["10000|autre|interne"]);

// 56. Rapprochement de deux lignes : délai court ou indice.
var deux = function (d1, d2, l2) { var f = fec(); sorti(f, 1, d1, "VIR LOYER", 50); recu(f, 2, d2, l2, 50); return f.lit(20261231).lignes; };
verifie("3 janvier et 15 novembre, sans lien : proposées", deux("20260103", "20261115", "VIR DUPUIS").map(function (x) { return x.nature + x.coche + /autre date/.test(x.motif); }), ["demandetruetrue", "demandetruefalse"]);
verifie("3 janvier et 13 janvier : 10 jours, rapprochées", deux("20260103", "20260113", "VIR").map(function (x) { return x.nature + /10 jours/.test(x.motif); }), ["soldetrue", "soldetrue"]);
verifie("11 jours : non", deux("20260103", "20260114", "VIR").map(function (x) { return x.nature; }), ["demande", "demande"]);
verifie("rejet deux mois après : rapprochées", deux("20260103", "20260303", "REJET VIR").map(function (x) { return x.nature + /rejet/.test(x.motif); }), ["soldetrue", "soldetrue"]);

// 57. Lettrage commun à deux comptes, relecture, choix gardés.
f = fec(); sorti(f, 1, "20260110", "CB", 50, "471000", "Z"); f.ecr("OD", 2, "20260601", "VIREMENT DE COMPTE", [["606000", 50, 0], ["472000", 0, 50, "Z"]]);
var l57 = f.lit(20261231);
verifie("lettrage 471 et 472 : réglées, soldes gardés", [l57.lignes.map(function (x) { return x.nature; }), A.rapproche(l57).comptes.map(function (c) { return [c.solde, c.introuvable]; })], [["solde", "solde"], [[5000, 0], [-5000, 0]]]);
verifie("relecture : comptes, mentions internes, cartes, +33", ["VIR 411DUPONT", "CPT 455", "OD RECTIF", "à régulariser", "CB XXXX1234", "+33 6 12 34 56 78", "+33612345678", "CB MODERNE", "CB 450 EUR"].map(A.aRelire),
  ["un numéro de compte comptable", "un numéro de compte comptable", "une mention interne", "une mention interne", "un numéro de compte ou de carte", "un mail ou un téléphone", "un mail ou un téléphone", "", ""]);
f = fec(); sorti(f, 1, "20260110", "UN", 10); sorti(f, 2, "20260610", "DEUX", 20);
l57 = f.lit(20261231); l57.lignes[1].libelle = "Corrigé"; l57.lignes[1].corrige = true;
var memo = A.releve(l57, {}), t1 = f.lit(20260331); A.garde(memo, t1); A.releve(t1, memo); var t2 = f.lit(20261231); A.garde(memo, t2);
verifie("autre date puis retour : libellé gardé", [t1.lignes.length, t2.lignes[1].libelle], [1, "Corrigé"]);
verifie("empreinte du contenu", [A.empreinte("abc") === A.empreinte("abc"), A.empreinte("abc") === A.empreinte("abd")], [true, false]);

// 58. Une seule lecture possible, sinon cabinet.
var un = function (ls, num) { return sens(fec().ecr("BQ", num === undefined ? 1 : num, "20260203", "X", ls)).map(function (t) { return t.split("|")[1]; }).join(" "); };
[["virement de compte à compte et frais", [["471000", 1000, 0], ["472000", 0, 600], ["472000", 0, 395], ["512000", 0, 5]], "autre autre autre"],
 ["encaissement client et imputation, même numéro", [["401000", 400, 0], ["606000", 600, 0], ["512000", 1000, 0], ["411000", 0, 1000], ["471000", 0, 1000]], "autre"],
 ["id., banque et attente côte à côte", [["512000", 1000, 0], ["471000", 0, 1000], ["606000", 600, 0], ["401000", 400, 0], ["411000", 0, 700], ["411000", 0, 300]], "autre"],
 ["banque au net : reçu 300, sorti 120, banque 180", [["471000", 0, 300], ["471000", 120, 0], ["512000", 180, 0]], "recu sorti"],
 ["id. avec un tiers", [["471000", 0, 300], ["471000", 120, 0], ["411000", 50, 0], ["512000", 130, 0]], "autre autre"],
 ["frais et leur TVA", [["471000", 100, 0], ["627000", 2, 0], ["445660", 0.4, 0], ["512000", 0, 102.4]], "sorti"],
 ["remise nette de frais : la banque n'a pas reçu ce montant", [["512000", 980, 0], ["627000", 20, 0], ["471000", 0, 1000]], "autre"],
 ["déséquilibrée", [["471000", 70, 0], ["512000", 0, 69]], "autre"]].forEach(function (c) { verifie(c[0], un(c[1]), c[2]); });
var tries = [["411000", 0, 70], ["411000", 0, 70], ["471000", 70, 0], ["512000", 70, 0]];
verifie("sans numéro, trié par compte ou débits d'abord", [un(tries, ""), un([["606000", 40, 0], ["606000", 30, 0], ["512000", 70, 0], ["471000", 0, 70], ["411000", 0, 70]], "")], ["autre", "autre"]);
f = fec(); sorti(f, 1, "20260103", "CB A", 100); f.ecr("OD", 2, "20260203", "IMPUTATION", [["606000", 100, 0], ["471000", 0, 100]]); sorti(f, 3, "20260503", "CB B", 44); sorti(f, 4, "20261103", "CB C", 100);
verifie("imputation 31 jours après : réglées, décochées ; achat postérieur gardé", court(f.lit(20261231)).map(function (t) { return t.split("|").filter(function (x, k) { return k !== 1; }).join("|"); }),
  ["CB A|sorti|solde", "IMPUTATION|autre|solde", "CB B|sorti|demande|x", "CB C|sorti|demande|x"]);

// 59. Tirage au hasard, graine fixe : écritures simples du même jour réunies sans numéro ou sous un numéro commun, dans
// l'ordre, triées par compte ou débits d'abord. Aucun sens faux ; le nombre de lignes laissées au cabinet est affiché.
var graine = 7, hasard = function (n) { return (graine = graine * 48271 % 2147483647) % n; }, stats = {}, faux = 0, perdues = 0, exemple = "";
for (var k = 0; k < 1800; k++) {
  var ls = [], vrai = {}, mode = ["dans l'ordre", "trié par compte", "débits d'abord", "une écriture par numéro"][k % 4], nb = 2 + hasard(3);
  var g = [TITRES], ajoute = function (x, num) { g.push(["BQ", "BQ", num, "20260203", x[0], "c", "", "", "", "20260203", x[3], x[1], x[2], "", "", "20260203", "", ""].join("\t")); };
  for (var i = 0; i < nb; i++) {
    var m = [10, 20, 30, 50][hasard(4)], t = hasard(7), L = "E" + i, D = function (c, v) { ls.push([c, v, 0, L, i]); }, C = function (c, v) { ls.push([c, 0, v, L, i]); };
    if (t === 0) { D("471000", m); C("512000", m); vrai[L] = "sorti"; }
    if (t === 1) { D("512000", m); C("471000", m); vrai[L] = "recu"; }
    if (t === 2) { D("512000", m); C("411000", m); }
    if (t === 3) { D("606000", m - 5); D("445660", 5); C("471000", m); vrai[L] = "autre"; }
    if (t === 4) { D("471000", m); C("706000", m - 5); C("445710", 5); vrai[L] = "autre"; }
    if (t === 5) { D("627000", m); C("512000", m); }
    if (t === 6) { D("401000", m); C("512000", m); }
  }
  if (k % 4 === 1) ls.sort(function (x, y) { return x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0; });
  if (k % 4 === 2) ls.sort(function (x, y) { return (y[1] > 0) - (x[1] > 0); });
  var commun = hasard(2) ? "" : 9;
  ls.forEach(function (x) { ajoute(x, k % 4 === 3 ? x[4] + 1 : commun); });
  var rendu = A.lit(F.lire(g.join("\n"), "x"), { jusque: 20261231 }).lignes, st = stats[mode] = stats[mode] || { banque: 0, cabinet: 0 };
  if (rendu.length !== Object.keys(vrai).length) perdues++;
  rendu.forEach(function (x) {
    if (vrai[x.origine] !== "autre") { st.banque++; if (x.sens === "autre") st.cabinet++; }
    if (x.sens !== "autre" && x.sens !== vrai[x.origine]) { faux++; exemple = exemple || mode + " " + JSON.stringify(ls); }
  });
}
verifie("tirage au hasard : aucun sens faux, aucune ligne perdue", [faux, perdues, exemple], [0, 0, ""]);
Object.keys(stats).forEach(function (x) { console.log("      " + x + " : " + stats[x].cabinet + " mouvements de banque sur " + stats[x].banque + " laissés au cabinet"); });
verifie("une écriture par numéro : tous les mouvements de banque reconnus", stats["une écriture par numéro"].cabinet, 0);

// 60. Classeur : liste déroulante sous la limite d'Excel, texte du point toujours reconnu.
["sorti", "recu", "caisseSorti", "autre"].forEach(function (s) { var t = A.reponses(s); verifie("réponses « " + s + " »", [t.join(",").length <= 255, t.some(function (x) { return x.indexOf(",") !== -1; })], [true, false]); });
global.window = global; require("../docx.js");
var T = require("../tableur.js"), o = A.classeur({ client: "MIRABELLE & FILS", date: "31/12/2026", retour: "", lignes: A.lignesClient(a) }, null);
if (process.env.CLASSEUR) fs.writeFileSync(process.env.CLASSEUR, Buffer.from(o));
Promise.resolve(T.lireXlsx(o)).then(function (lu) {
  var t = JSON.stringify(lu);
  verifie("classeur relu : en-têtes, libellé, montant", [/C'était quoi/.test(t), /Virement reçu/.test(t), /MIRABELLE & FILS/.test(t), /471000/.test(t)], [true, true, true, false]);
  global.window = { }; var src = fs.readFileSync(path.join(__dirname, "../points-suspens-donnees.js"), "utf8"); new Function("window", src)(global.window);
  var p = global.window.POINTS_SUSPENS.points.filter(function (x) { return x.id === "aut-attente"; })[0];
  verifie("point « aut-attente » : passages remplacés à l'envoi", [p.texte.indexOf("de la liste ci-jointe") !== -1, p.texte.indexOf("mouvements de votre banque") !== -1], [true, true]);
  console.log(echecs ? echecs + " échec(s)" : "Tout est juste");
  process.exit(echecs ? 1 : 0);
}).catch(function (e) { console.log("ÉCHEC classeur : " + e.message); process.exit(1); });
