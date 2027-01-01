// Contrôles de « Tableau de flux de trésorerie » (tresorerie-moteur.js). Attendus calculés à la main, données fictives.
// À lancer depuis la racine du dépôt : node scripts/controle-tresorerie.js
"use strict";
var T = require("../tresorerie-moteur.js"), F = require("../fec-moteur.js"), echecs = 0, faits = 0;
function verifie(nom, obtenu, attendu) { faits++; if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) { echecs++; console.log("KO  " + nom + "\n    obtenu  " + JSON.stringify(obtenu) + "\n    attendu " + JSON.stringify(attendu)); } }
// Écriture : e(journal, numéro, date, libellé, [[compte, débit, crédit, intitulé]]) ; montants en euros.
function e(j, num, d, lib, l) { return l.map(function (x) { return [j, "", num, d, x[0], x[3] || "Compte " + x[0], "", "", "P" + num, d, lib, String(x[1]).replace(".", ","), String(x[2]).replace(".", ","), "", "", d, "", ""].join("\t"); }); }
var TITRES = "JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise";
function lignes(l) { return F.lire([TITRES].concat([].concat.apply([], l)).join("\n"), "").lignes; }
function passe(l, o, c) { var a = T.analyse(lignes(l), o); return a.refus ? a : T.compose(a, c || {}); }
// Toute composition de ce fichier passe par ce contrôle : étapes, postes et lignes disent le même total, au centime.
var somme = function (l, k) { return l.reduce(function (t, x) { return t + x[k]; }, 0); }, compositions = 0, compose = T.compose;
function defauts(r) {
  var d = [], T0 = r.tresorerie, x = r.sansAN ? 0 : T0.ouverture;
  if (somme(r.etapes, "montant") !== T0.variation) d.push("somme des étapes ≠ variation");
  if (T0.ouverture + somme(r.etapes, "montant") !== T0.cloture) d.push("départ + étapes ≠ arrivée");
  r.etapes.forEach(function (e, i) {
    if (e.numero !== i + 1 || e.de !== x || e.a !== x + e.montant) d.push("enchaînement, " + e.nom);
    x = e.a;
    if (!i) { if (e.cle !== "resultat" || e.montant !== r.resultat) d.push("première étape"); return; }
    if (!e.postes.length || e.seul !== (e.postes.length === 1) || somme(e.postes, "montant") !== e.montant) d.push("postes ≠ étape, " + e.nom);
    e.postes.forEach(function (p) { if (!p.montant || somme(p.lignes, "m") !== p.montant) d.push("lignes ≠ poste, " + p.nom); });
    if (!e.explication || !e.icone || e.postes.some(function (p) { return !p.libelle; })) d.push("texte absent, " + e.nom);
  });
  r.phrases.forEach(function (p) { var g = r.groupes.filter(function (x) { return x.cle === p.cle; })[0]; if (!g || /^Le poste «/.test(p.texte) && p.texte.indexOf("« " + g.nom + " » représente " + T.euros(Math.abs(g.montant)) + " ") < 0) d.push("phrase ≠ détail, " + p.cle); });
  if (somme(r.groupes, "montant") !== somme(r.postes, "montant") || somme(r.groupes.map(function (g) { return { n: g.lignes.length }; }), "n") !== somme(r.postes.map(function (g) { return { n: g.lignes.length }; }), "n")) d.push("groupes ≠ postes");
  return d;
}
// Plaquette : mêmes montants, trois flux. Sans compte déplacé, chaque montant a sa ligne : rien ne va au reste.
function defautsPlaquette(r, b, c) {
  var p = T.plaquette(r, b), m = function (k) { return p.par[k].montant; }, d = [];
  if (m("var") !== r.tresorerie.variation || m("var") !== somme(r.etapes, "montant")) d.push("plaquette : (e) ≠ variation du graphique");
  if (m("clo") !== r.tresorerie.cloture || m("clo") !== m("ouv") + m("var")) d.push("plaquette : (f) ≠ (a) + (e)");
  if (m("var") !== m("fe") + m("fi") + m("ff") + m("prec") || m("fe") !== m("res") + m("elim") + m("bfr")) d.push("plaquette : flux ≠ variation");
  if (p.faux.length) d.push("plaquette : garde-fou");
  if (m("prec") !== r.postes.filter(function (x) { return x.cle === "aclasser"; })[0].montant) d.push("plaquette : montants à préciser");
  p.lignes.forEach(function (l) { if (!l.somme && (somme(l.detail, "montant") !== l.montant || l.detail.some(function (x) { return /undefined|NaN/.test(x.nom); }))) d.push("plaquette : détail, " + l.nom); });
  if (!Object.keys((c || {}).choix || {}).length && JSON.stringify(p.lignes).indexOf("à la main") >= 0) d.push("plaquette : montant sans ligne");
  return d;
}
T.compose = function (b, c) { var r = compose(b, c), d = defauts(r).concat(defautsPlaquette(r, b, c)); compositions++; if (d.length) verifie("étapes, composition n° " + compositions, d, []); return r; };
// Étapes, en euros, sans le résultat.
function etapes(r) { var o = {}; r.etapes.slice(1).forEach(function (e) { o[e.cle] = e.montant / 100; }); return o; }
// Postes non nuls, en euros.
function postes(r) { if (r.refus) return r.refus; var x = {}; r.presents.forEach(function (p) { if (p.montant) x[p.cle] = p.montant / 100; }); return x; }
function etats(r) { return r.recoupements.map(function (x) { return x.etat; }).join(" "); }

// 10. Exemple du chapitre lu (résultat 3 000, amortissement 2 000, stocks, clients, fournisseurs…) refait avec d'autres chiffres :
//     résultat 900 = 5 000 − 3 000 − 700 − 400 ; banque : 1 000 + 4 200 − 3 100 − 2 500 + 2 000 − 300 − 200 = 1 100.
var AN = e("AN", 1, "20260101", "À nouveaux", [[101000, 0, 5000], [110000, 0, 1000], [120000, 0, 200], [164000, 0, 1000], [215400, 8000, 0], [281540, 0, 2000], [370000, 600, 0], [411000, 900, 0], [401000, 0, 1300], [512000, 1000, 0], [445660, 0, 0]]);
var BASE = [AN,
  e("VE", 2, "20260215", "Ventes", [[411000, 5000, 0], [707000, 0, 5000]]), e("BQ", 3, "20260315", "Clients", [[512000, 4200, 0], [411000, 0, 4200]]),
  e("AC", 4, "20260216", "Achats", [[607000, 3300, 0], [401000, 0, 3300]]), e("BQ", 5, "20260316", "Fournisseurs", [[401000, 3100, 0], [512000, 0, 3100]]),
  e("OD", 6, "20261231", "Stock", [[370000, 300, 0], [603700, 0, 300]]), e("OD", 7, "20261231", "Amortissement", [[681120, 700, 0], [281540, 0, 700]]),
  e("AC", 8, "20260601", "Machine", [[215400, 3000, 0], [404000, 0, 3000]]), e("BQ", 9, "20260701", "Machine payée", [[404000, 2500, 0], [512000, 0, 2500]]),
  e("BQ", 10, "20260602", "Emprunt", [[512000, 2000, 0], [164000, 0, 2000]]), e("BQ", 11, "20261201", "Échéance", [[164000, 300, 0], [661100, 40, 0], [512000, 0, 340]]),
  e("OD", 12, "20260630", "Affectation du résultat en report à nouveau", [[120000, 200, 0], [457000, 0, 200]]), e("BQ", 13, "20260710", "Dividendes", [[457000, 160, 0], [512000, 0, 160]])];
var r = passe(BASE);
// Résultat : 5 000 − 3 300 + 300 − 700 − 40 = 1 260. Banque : 4 200 − 3 100 − 2 500 + 2 000 − 340 − 160 = 100.
verifie("10 résultat", r.resultat, 126000);
verifie("10 postes", postes(r), { sans: 700, clients: -800, stocks: -300, fournisseurs: 200, invest: -2500, recus: 2000, rembourses: -300, associes: -160 });
verifie("10 trésorerie", [r.tresorerie.ouverture, r.tresorerie.variation, r.tresorerie.cloture, r.ecart], [100000, 10000, 110000, 0]);
verifie("10 recoupements", etats(r), "ok ok sans ok");
verifie("10 phrases", r.phrases.map(function (x) { return x.cle; }), ["invest", "recus", "clients"]);
verifie("10 période", r.periode, "du 01/01/2026 au 31/12/2026");

// 11. « Affectation … à nouveau » n'est pas un à-nouveau, même sans journal AN (repli sur le libellé).
var sansJournal = BASE.map(function (x) { return x.map(function (l) { return l.replace(/^AN\t/, "OD\t"); }); });
verifie("11 repli sur le libellé", postes(passe(sansJournal)), postes(r));

// 12. Écritures de clôture écartées : même résultat ; résultat déjà soldé sans pouvoir l'isoler : refus.
var CLO = e("OD", 90, "20261231", "Solde des comptes de gestion", [[707000, 5000, 0], [603700, 300, 0], [607000, 0, 3300], [681120, 0, 700], [661100, 0, 40], [120000, 0, 1260]]);
var clos = passe(BASE.concat([CLO]));
verifie("12 clôture", [postes(clos), clos.resultat, /clôture/.test(clos.alertes[0])], [postes(r), 126000, true]);
verifie("12 clôture non isolée", passe(BASE.concat([CLO.map(function (l, i) { return l; }).concat(e("OD", 90, "20261231", "Divers", [[467000, 1, 0], [471000, 0, 1]]))])).refus, "cloture");

// 13. Refus : sans à-nouveaux, déséquilibre, plusieurs exercices, aucune charge, vide.
var SANS = BASE.slice(1), sansAN = passe(SANS);
verifie("13 sans à-nouveaux", [sansAN.refus, sansAN.candidats.length], ["sansAN", 0]);
var force = passe(SANS, { sansAN: true });
verifie("13 sans à-nouveaux, accepté", [postes(force), force.tresorerie.variation, force.sansAN, /de 1/.test(T.ouverture(force).split("trésorerie")[1].split("€")[1])], [postes(r), 10000, true, false]);
verifie("13 déséquilibre", passe(BASE.concat([e("OD", 50, "20260901", "Bancale", [[606000, 10, 0], [401000, 0, 9.99]])])).refus, "desequilibre");
verifie("13 deux exercices", passe(BASE.concat([e("AN", 60, "20270101", "À nouveaux", [[512000, 10, 0], [101000, 0, 10]])])).refus, "plusieurs");
verifie("13 aucune charge", passe([AN]).refus, "sansResultat");
verifie("13 vide", T.analyse([], {}).refus, "vide");
verifie("13 à-nouveaux mêlés", passe(BASE.concat([e("AN", 61, "20260101", "Reprise", [[512000, 10, 0], [706000, 0, 10]])])).refus, "melees");
// Journal d'ouverture sous un autre nom : proposé, puis retenu.
var autre = BASE.map(function (x) { return x.map(function (l) { return l.replace(/^AN\t/, "ZZ\t").replace("À nouveaux", "Ouverture"); }); }), q = passe(autre);
verifie("13 journal proposé", [q.refus, q.candidats.map(function (c) { return c.code; })], ["sansAN", ["ZZ"]]);
verifie("13 journal retenu", postes(passe(autre, { journalAN: "ZZ" })), postes(r));

// 20. Cession : brut 1 000, amorti 600, valeur nette 400, prix 550 dont 150 encore dus. Une ou deux écritures, anciens ou nouveaux comptes.
var une = [e("OD", 20, "20260901", "Sortie", [[281540, 600, 0], [657000, 400, 0], [215400, 0, 1000]]), e("OD", 21, "20260901", "Prix", [[462000, 550, 0], [757000, 0, 550]]), e("BQ", 22, "20260902", "Encaissé", [[512000, 400, 0], [462000, 0, 400]])];
var c1 = passe(BASE.concat(une));
verifie("20 cession", [postes(c1), etats(c1)], [{ sans: 550, clients: -800, stocks: -300, fournisseurs: 200, invest: -2500, cessions: 400, recus: 2000, rembourses: -300, associes: -160 }, "ok ok ok ok"]);
var deux = [e("OD", 20, "20260901", "Sortie 1", [[281540, 600, 0], [215400, 0, 600]]), e("OD", 23, "20260901", "Sortie 2", [[675000, 400, 0], [215400, 0, 400]]), e("BQ", 21, "20260901", "Prix", [[512000, 400, 0], [462000, 150, 0], [775000, 0, 550]])];
var c2 = passe(BASE.concat(deux));
verifie("20 cession en deux temps, 675 et 775", [postes(c2), etats(c2)], [postes(c1), "ok ok ok ok"]);
// Sortie avec dotation de l'année dans la même écriture, et bien racheté dans la même écriture.
var trois = [e("OD", 20, "20260901", "Sortie", [[681120, 50, 0], [281540, 0, 50], [281540, 650, 0], [657000, 350, 0], [215400, 0, 1000], [215400, 1200, 0], [404000, 0, 1200]])];
var c3 = passe(BASE.concat(trois));
verifie("20 sortie, dotation et achat mêlés", [postes(c3).sans, postes(c3).invest, postes(c3).aclasser, c3.ecart], [1100, -2500, undefined, 0]);
// 657 sans immobilisation (aides financières des associations) : reste dans le résultat.
verifie("20 autre emploi du 657", postes(passe(BASE.concat([e("BQ", 25, "20260901", "Aide versée", [[657000, 70, 0], [512000, 0, 70]])]))).sans, 700);
// Prix sans sortie du bien : signalé.
verifie("20 prix sans sortie", passe(BASE.concat([e("BQ", 26, "20260901", "Vente", [[512000, 70, 0], [775000, 0, 70]])])).recoupements[2].etat, "voir");

// 30. Provisions : dotation et reprise neutres ; provision soldée par la banque : à classer, et recoupement en écart.
var prov = [e("OD", 30, "20261231", "Provision", [[681500, 90, 0], [151200, 0, 90]]), e("OD", 31, "20261231", "Créance douteuse", [[681700, 40, 0], [491000, 0, 40]]), e("OD", 32, "20261231", "Reprise", [[491000, 15, 0], [781700, 0, 15]])];
var p1 = passe(BASE.concat(prov));
verifie("30 provisions", [postes(p1).sans, postes(p1).clients, postes(p1).aclasser, etats(p1)], [815, -800, undefined, "ok ok sans ok"]);
var p2 = passe(BASE.concat(prov, [e("BQ", 33, "20261130", "Litige payé", [[151200, 25, 0], [512000, 0, 25]])]));
verifie("30 provision soldée par la banque", [postes(p2).aclasser, p2.ecart, p2.recoupements[1].etat, p2.recoupements[1].ecart], [-25, 0, "voir", -2500]);
// Subvention : reçue 500, quote-part 50. Ancien et nouveau compte. 747 sans 139 : une subvention d'exploitation, laissée au résultat.
["747000", "777000"].forEach(function (c) {
  verifie("30 subvention " + c, postes(passe(BASE.concat([e("BQ", 34, "20260401", "Subvention", [[512000, 500, 0], [131000, 0, 500]]), e("OD", 35, "20261231", "Quote-part", [[139000, 50, 0], [c, 0, 50]])]))), { sans: 650, clients: -800, stocks: -300, fournisseurs: 200, invest: -2500, recus: 2000, rembourses: -300, associes: -160, autres: 500 });
});
verifie("30 subvention soldée", postes(passe(BASE.concat([e("OD", 36, "20261231", "Solde", [[131000, 80, 0], [139000, 0, 80]])]))), postes(r));

// 40. Numéro par ligne : les écritures non équilibrées sont réunies par journal et par jour.
var parLigne = BASE.map(function (x, i) { return i ? x.map(function (l, k) { var c = l.split("\t"); c[2] = c[2] + "-" + k; return c.join("\t"); }) : x; });
verifie("40 un numéro par ligne", postes(passe(parLigne)), postes(r));
// Montants négatifs : un débit négatif est un crédit.
verifie("40 montants négatifs", postes(passe(BASE.concat([e("VE", 40, "20260501", "Avoir", [[411000, -120, 0], [707000, 0, -120]])]))).clients, -680);

// 50. Découverts, placements, virements internes, intérêts courus, TVA, social, impôt.
var div = passe(BASE.concat([e("BQ", 41, "20261115", "Découvert", [[512000, 700, 0], [519000, 0, 700]]), e("BQ", 42, "20261116", "Placement", [[503000, 250, 0], [512000, 0, 250]]), e("BQ", 43, "20261117", "Virement", [[580000, 60, 0], [512000, 0, 60]]), e("CA", 44, "20261117", "Virement", [[530000, 60, 0], [580000, 0, 60]]),
  e("OD", 45, "20261231", "Intérêts courus", [[661100, 9, 0], [168800, 0, 9]]), e("OD", 46, "20261231", "TVA", [[411000, 20, 0], [445710, 0, 20]]), e("OD", 47, "20261231", "Paie", [[641000, 100, 0], [421000, 0, 80], [431000, 0, 20]]), e("OD", 48, "20261231", "IS", [[695000, 30, 0], [444000, 0, 30]])]));
verifie("50 postes", postes(div), { sans: 700, clients: -820, stocks: -300, fournisseurs: 200, tva: 20, is: 30, social: 100, invest: -2500, recus: 2000, rembourses: -300, associes: -160, placements: -250, autres: 9 });
verifie("50 découvert neutre, VMP hors trésorerie", [div.tresorerie.variation, div.ecart], [-15000, 0]);
var base50 = T.analyse(lignes(BASE.concat([e("BQ", 42, "20261116", "Placement", [[503000, 250, 0], [512000, 0, 250]])])), {}), avec = T.compose(base50, { vmp: true });
verifie("50 VMP dans la trésorerie", [avec.tresorerie.variation, postes(avec).placements, avec.ecart], [10000, undefined, 0]);
var demi = passe(BASE.concat([e("BQ", 43, "20261117", "Virement", [[580000, 60, 0], [512000, 0, 60]])]));
verifie("50 virement d'un seul côté", [postes(demi).aclasser, demi.alertes.some(function (t) { return /virements internes \(58\)/.test(t); })], [-60, true]);
verifie("50 emprunt n° 8 et intérêts courus", [T.poste("164800", "Emprunt BNP 8"), T.poste("164800", "Intérêts courus sur emprunt"), T.poste("168800", ""), T.poste("404100", ""), T.poste("408400", ""), T.poste("408100", ""), T.poste("442300", ""), T.poste("442100", ""), T.poste("509000", ""), T.poste("520000", ""), T.poste("181000", "")],
  ["emprunts", "autres", "autres", "invest", "invest", "fournisseurs", "associes", "social", "placements", "aclasser", "aclasser"]);
// Renégociation : un emprunt en remplace un autre. Seul le net est une entrée d'argent.
verifie("50 virement d'emprunt à emprunt", postes(passe(BASE.concat([e("OD", 49, "20260801", "Reclassement", [[164000, 100, 0], [164100, 0, 100]])]))), postes(r));

// 60. Exploitant individuel et recettes-dépenses (Montant et Sens, sans tiers).
var BNC = ["JournalCode\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tPieceRef\tEcritureLib\tMontant\tSens"], pb = function (n, d, l) { l.forEach(function (x) { BNC.push([n === 1 ? "AN" : "BQ", n, d, x[0], "Compte", "P" + n, "Libellé", x[1], x[2]].join("\t")); }); };
pb(1, "20260101", [[512000, "1000", "D"], [101000, "1000", "C"]]); pb(2, "20260301", [[512000, "800", "D"], [706000, "800", "C"]]); pb(3, "20260401", [[108000, "650", "D"], [512000, "650", "C"]]); pb(4, "20261231", [[681100, "90", "D"], [281800, "90", "C"]]);
var lu = F.lire(BNC.join("\n"), ""), bnc = T.compose(T.analyse(lu.lignes, { format: lu.format }), {});
verifie("60 recettes et dépenses", [postes(bnc), bnc.exploitant, bnc.ecart, bnc.alertes.some(function (t) { return /recettes et dépenses/.test(t); })], [{ sans: 90, associes: -650 }, true, 0, true]);
verifie("60 phrase de l'exploitant", /^L'exploitant a prélevé 650,00/.test(bnc.phrases[0].texte), true);

// 70. Exercice décalé, FEC trimestriel, perte.
var decale = BASE.map(function (x) { return x.map(function (l) { return l.replace(/2026(\d\d)(\d\d)/g, function (_, m, j) { var k = +m + 6; return (k > 12 ? 2027 : 2026) + ("0" + (k > 12 ? k - 12 : k)).slice(-2) + (j === "31" ? "30" : j); }); }); });
var dec = passe(decale, { cloture: { a: 2027, m: 6, j: 30 } });
verifie("70 exercice décalé", [postes(dec), dec.periode], [postes(r), "du 01/07/2026 au 30/06/2027"]);
var tri = passe(BASE.slice(0, 5), { cloture: { a: 2026, m: 12, j: 31 } });
verifie("70 premier trimestre", [postes(tri), tri.periode, tri.tresorerie.variation, tri.alertes.some(function (t) { return /s'arrête au 16\/03\/2026/.test(t); })], [{ clients: -800, fournisseurs: 200 }, "du 01/01/2026 au 16/03/2026", 110000, true]);
var perte = passe(BASE.concat([e("BQ", 70, "20260701", "Loyers", [[613200, 2000, 0], [512000, 0, 2000]])]));
verifie("70 perte", [perte.resultat, perte.ecart, T.cascade(perte).barres[0].nom, /une perte de 740,00/.test(T.ouverture(perte))], [-74000, 0, "Perte", true]);

// 80. Déplacer un compte : le total ne bouge pas ; un emprunt se partage en reçu et remboursé ; la trésorerie se limite aux comptes 5.
var b80 = T.analyse(lignes(BASE.concat([e("BQ", 80, "20260801", "Attente", [[512000, 45, 0], [471000, 0, 45]])])), {}), d1 = T.compose(b80, { choix: { 471000: "clients", 404000: "fournisseurs" } }), d2 = T.compose(b80, { choix: { 471000: "emprunts" } }), d3 = T.compose(b80, { choix: { 471000: "tresorerie" } });
verifie("80 déplacés", [postes(d1).clients, postes(d1).fournisseurs, postes(d1).invest, postes(d1).aclasser, d1.ecart], [-755, 700, -3000, undefined, 0]);
verifie("80 vers emprunts", [postes(d2).recus, d2.ecart], [2045, 0]);
verifie("80 vers trésorerie, refusé", postes(d3).aclasser, 45);
verifie("80 à classer signalé", /^À classer : un compte, 45,00/.test(T.compose(b80, {}).alertes[0]), true);

// 85. Achat financé par emprunt sans banque ; correction en capitaux propres.
var dir = passe(BASE.concat([e("OD", 85, "20260801", "Machine financée", [[215400, 900, 0], [164000, 0, 900]]), e("OD", 86, "20260801", "Correction", [[110000, 33, 0], [401000, 0, 33]])]));
verifie("85 achat direct", [postes(dir).invest, postes(dir).recus, dir.alertes.filter(function (t) { return /sans passer par la banque|capitaux propres/.test(t); }).length], [-3400, 2900, 2]);

// 90. Cascade : départ, arrivée et enchaînement ; exemple de la page.
var a90 = T.analyse(F.lire(T.exemple(), "").lignes, {}), ex = T.compose(a90, {}), k = T.cascade(ex).barres;
verifie("90 exemple", [ex.resultat, ex.tresorerie.ouverture, ex.tresorerie.cloture, ex.ecart, etats(ex)], [4375000, 7523000, 740000, 0, "ok ok ok ok"]);
verifie("90 cascade", [k[0].a, k[k.length - 1].a, k.slice(1, -1).every(function (b, i) { return b.de === (i ? k[i].a : ex.resultat); })], [4375000, -6783000, true]);
// La base s'enregistre dans un dossier : même résultat après un aller-retour.
verifie("90 enregistrement", T.compose(JSON.parse(JSON.stringify(a90)), {}), ex);

// 100. Relecture : une phrase n'affirme que ce que les écritures prouvent. AN : banque 10 000, capital 10 000, plus « an ».
function cas(an, l, o, c) { var t = an.reduce(function (t, x) { return t + x[1] - x[2]; }, 0); return passe([e("AN", 1, "20260101", "À nouveaux", [[512000, 10000, 0], [101000, 0, 10000 + t]].concat(an)), e("VE", 2, "20260215", "Vente", [[512000, 5000, 0], [707000, 0, 5000]])].concat(l), o, c); }
function dit(r, cle) { var b = r.phrases.filter(function (p) { return p.cle === cle; })[0]; return b ? b.texte.replace(/\u00a0/g, " ") : ""; }
function interdit(r) { return r.phrases.some(function (p) { return /entrée en banque|encore en banque|pas encore pay|payé d'avance|versés d'avance|amortissements\.$/.test(p.texte); }); }
function L(tiers, let_, l) { return l.map(function (x) { var c = x.split("\t"); if (/^401/.test(c[4])) { c[6] = tiers; c[13] = let_; } return c.join("\t"); }); }
var ACHAT = [[215000, 10000, 0], [445620, 2000, 0], [401000, 0, 12000]], REGLE = [[401000, 12000, 0], [512000, 0, 12000]], PAYE = { tva: -2000, invest: -10000 };
var i1 = cas([], [e("AC", 3, "20260901", "Machine", ACHAT)]);
verifie("101 immobilisation au 401, impayée", [postes(i1), interdit(i1), dit(i1, "invest")], [{}, false, ""]);
verifie("101 réglée, même montant", postes(cas([], [e("AC", 3, "20260901", "Machine", ACHAT), e("BQ", 4, "20260930", "Règlement", REGLE)])), PAYE);
verifie("101 réglée en deux fois, compte soldé", postes(cas([], [e("AC", 3, "20260901", "Machine", ACHAT), e("BQ", 4, "20260930", "Règlement", [[401000, 5000, 0], [512000, 0, 5000]]), e("BQ", 5, "20261030", "Règlement", [[401000, 7000, 0], [512000, 0, 7000]])])), PAYE);
verifie("101 acompte lettré", postes(cas([], [L("A", "AA", e("AC", 3, "20260901", "Machine", ACHAT)), L("A", "AA", e("BQ", 4, "20260930", "Règlement", [[401000, 5000, 0], [512000, 0, 5000]])), e("AC", 6, "20260901", "Achat", [[607000, 300, 0], [401000, 0, 300]])])), { fournisseurs: 300, tva: -833.33, invest: -4166.67 });
var doute = cas([], [e("AC", 3, "20260901", "Machine", ACHAT), e("AC", 6, "20260901", "Achat", [[607000, 300, 0], [401000, 0, 300]]), e("BQ", 4, "20260930", "Règlement", [[401000, 700, 0], [512000, 0, 700]])]);
verifie("101 règlement non prouvé", [postes(doute), interdit(doute), dit(doute, "invest"), doute.alertes.some(function (t) { return /sans que son règlement soit prouvé/.test(t); })], [{ fournisseurs: 11600, tva: -2000, invest: -10000 }, false, "Les immobilisations nouvelles s'élèvent à 10 000,00 €. Elles n'entrent pas dans les charges au moment de l'achat.", true]);
var p654 = cas([[411000, 12000, 0]], [e("OD", 3, "20260901", "Perte", [[654000, 10000, 0], [445710, 2000, 0], [411000, 0, 12000]])]);
verifie("102 créance irrécouvrable", [postes(p654), interdit(p654)], [{ sans: 10000 }, false]);
verifie("102 perte et règlement partiel", postes(cas([[411000, 1200, 0]], [e("BQ", 3, "20260901", "Solde", [[512000, 900, 0], [654000, 300, 0], [411000, 0, 1200]])])), { sans: 300, clients: 900 });
var BIEN = [[215000, 10000, 0], [281500, 0, 6000]], SORTIE = e("OD", 3, "20260901", "Sortie", [[281500, 6000, 0], [657000, 4000, 0], [215000, 0, 10000]]), PRIX = e("OD", 4, "20260901", "Prix", [[462000, 6000, 0], [757000, 0, 5000], [445710, 0, 1000]]);
verifie("103 vente non encaissée", postes(cas(BIEN, [SORTIE, PRIX])), { sans: -1000 });
var moitie = cas(BIEN, [SORTIE, PRIX, e("BQ", 5, "20260902", "Acompte", [[512000, 3000, 0], [462000, 0, 3000]])]);
verifie("103 vente à moitié encaissée", [postes(moitie), dit(moitie, "cessions")], [{ sans: -1000, cessions: 3000 }, "Les ventes d'immobilisations ont rapporté 3 000,00 € en banque, TVA comprise."]);
var dep = cas([[275000, 1000, 0]], [e("BQ", 3, "20260301", "Dépôts", [[512000, 2500, 0], [165000, 0, 1500], [275000, 0, 1000]]), e("BQ", 4, "20260301", "Titres et prêt", [[261000, 9000, 0], [274000, 1000, 0], [512000, 0, 10000]])]);
verifie("104 dépôts, titres et prêts", [postes(dep), dit(dep, "depotsRecus"), dit(dep, "depots"), dit(dep, "titres")], [{ depots: 2500, titres: -10000 }, "Les dépôts de garantie reçus ont augmenté de 1 500,00 €.", "Les dépôts de garantie versés ont diminué de 1 000,00 €.", "Les titres et les prêts accordés ont augmenté de 10 000,00 €."]);
verifie("105 crédit d'impôt non encaissé", dit(cas([], [e("OD", 3, "20261231", "Crédit d'impôt", [[444000, 3000, 0], [699000, 0, 3000]])]), "is"), "L'impôt sur les bénéfices à récupérer a augmenté de 3 000,00 €.");
verifie("105 remboursement reçu", dit(cas([[444000, 3000, 0]], [e("BQ", 3, "20260301", "Remboursement", [[512000, 3000, 0], [444000, 0, 3000]])]), "is"), "L'impôt sur les bénéfices à récupérer a diminué de 3 000,00 €.");
verifie("105 solde qui change de sens", dit(cas([[444000, 0, 500]], [e("BQ", 3, "20260301", "Acompte", [[444000, 1200, 0], [512000, 0, 1200]])]), "is"), "Au départ, 500,00 € restaient à payer. À l'arrivée, 700,00 € sont à récupérer (impôt sur les bénéfices).");
var tvaImp = cas([], [e("VE", 3, "20260301", "Vente", [[411000, 1200, 0], [707000, 0, 1000], [445710, 0, 200]])]);
verifie("106 TVA sans encaissement", [dit(tvaImp, "tva"), interdit(tvaImp)], ["La TVA à payer, moins la TVA à récupérer, a augmenté de 200,00 €.", false]);
verifie("107 dividende porté en compte courant", dit(cas([[120000, 0, 4000]], [e("OD", 3, "20260601", "Vote", [[120000, 4000, 0], [457000, 0, 4000]]), e("OD", 4, "20260602", "Inscription", [[457000, 4000, 0], [455000, 0, 4000]])]), "associes"), "");
var dv = cas([[120000, 0, 4000]], [e("OD", 3, "20260601", "Vote", [[120000, 4000, 0], [457000, 0, 4000]]), e("BQ", 4, "20260701", "Dividendes", [[457000, 4000, 0], [512000, 0, 4000]])]);
verifie("107 dividende voté et payé", dit(dv, "associes"), "Les associés ont reçu 4 000,00 € de plus qu'ils n'ont apporté, par la banque ou la caisse. Ces sommes ne sont pas des charges.");
var frais = cas([], [e("OD", 3, "20261231", "Intérêts", [[661500, 400, 0], [455800, 0, 400]]), e("OD", 4, "20260501", "Frais", [[625000, 700, 0], [455000, 0, 700]])]);
verifie("107 intérêts et frais avancés", [postes(frais), dit(frais, "associes")], [{ associes: 1100 }, "Des écritures sans mouvement de banque ont augmenté de 1 100,00 € les sommes portées aux comptes des associés."]);
verifie("108 écriture de banque mensuelle", postes(cas([[164000, 0, 10000]], [e("BQ", 3, "20260310", "Déblocage", [[164000, 0, 20000]]).concat(e("BQ", 3, "20260315", "Échéance", [[164000, 900, 0], [661100, 100, 0]]), e("BQ", 3, "20260331", "Contrepartie", [[512000, 19000, 0]]))])), { recus: 20000, rembourses: -900 });
verifie("108 échéance contre-passée", postes(cas([[164000, 0, 10000]], [e("BQ", 3, "20260301", "Échéance", [[164000, 900, 0], [512000, 0, 900]]), e("BQ", 4, "20260302", "Contre-passation", [[512000, 900, 0], [164000, 0, 900]]), e("BQ", 5, "20260401", "Échéance", [[164000, 900, 0], [512000, 0, 900]])])), { rembourses: -900 });
var VMP = [[[503000, 2000, 0]], [e("BQ", 3, "20260301", "Vente de titres", [[512000, 2600, 0], [503000, 0, 2000], [767000, 0, 600]])]], pl = cas(VMP[0], VMP[1]), plv = cas(VMP[0], VMP[1], {}, { vmp: true });
verifie("109 placement vendu", [postes(pl), dit(pl, "placements"), postes(plv), plv.tresorerie.variation, plv.ecart], [{ sans: -600, placements: 2600 }, "Les ventes de placements, moins les achats, ont rapporté 2 600,00 €.", {}, 560000, 0]);
var i404 = cas([], [e("AC", 3, "20260901", "Machine", [[215000, 10000, 0], [445620, 2000, 0], [404000, 0, 12000]])]);
verifie("110 facture au 404, impayée", [postes(i404), dit(i404, "tva"), dit(i404, "invest")], [{}, "", ""]);
var gie = cas(BIEN, [SORTIE, e("BQ", 4, "20260901", "Prix", [[512000, 5000, 0], [757000, 0, 5000]]), e("BQ", 5, "20260801", "GIE", [[512000, 800, 0], [757100, 0, 800, "Quote-part GIE"]])]);
verifie("111 autre produit au 757", [postes(gie), gie.alertes.some(function (t) { return /aucune vente d'immobilisation : 800,00/.test(t); })], [{ sans: -1000, cessions: 5000 }, true]);
verifie("112 total exact dans tous ces cas", [i1, doute, p654, moitie, dep, tvaImp, frais, pl, plv, i404, gie].map(function (x) { return x.ecart; }).join(""), "00000000000");

// 120. Seconde relecture : contre-passation, TVA mise à part, règlement au compte collectif, avoirs.
var ECH = function (n, d) { return e("BQ", n, d, "Échéance", [[164000, 1000, 0], [512000, 0, 1000]]); }, PRET = function (n, lib) { return e("BQ", n, "20260310", lib, [[512000, 1000, 0], [164000, 0, 1000]]); }, DU = [[164000, 0, 10000]];
var vrai = cas(DU, [ECH(3, "20260110"), ECH(4, "20260210"), PRET(5, "Nouveau prêt")]), dit120 = function (r, re) { return r.alertes.some(function (t) { return re.test(t); }); };
verifie("121 prêt égal à une mensualité", [postes(vrai), dit120(vrai, /inverse exact/)], [{ recus: 1000, rembourses: -2000 }, true]);
var annule = cas(DU, [ECH(3, "20260110"), ECH(4, "20260210"), PRET(5, "Annulation échéance")]);
verifie("121 contre-passation au libellé", [postes(annule), dit120(annule, /inverse exact/)], [{ rembourses: -1000 }, false]);
verifie("121 contre-passation, même pièce", postes(cas(DU, [ECH(3, "20260110"), PRET(5, "Banque").map(function (l) { return l.replace("\tP5\t", "\tP3\t"); })])), {});
verifie("121 prêt remplacé dans une écriture", postes(cas(DU, [e("BQ", 3, "20260610", "Refinancement", [[512000, 5000, 0], [164100, 0, 5000], [164000, 5000, 0], [661100, 80, 0], [512000, 0, 5080]])])), { recus: 5000, rembourses: -5000 });
var rev = cas(BIEN, [SORTIE, PRIX, e("BQ", 5, "20260930", "Prix", [[512000, 6000, 0], [462000, 0, 6000]]), e("BQ", 6, "20261015", "TVA", [[445710, 1000, 0], [512000, 0, 1000]])]);
verifie("122 TVA de la vente reversée", [postes(rev).tva, dit(rev, "tva")], [-1000, "Le poste « TVA » représente 1 000,00 € de moins en trésorerie que dans le résultat."]);
var mixte = cas([[411000, 12000, 0]], [e("BQ", 3, "20260901", "Solde du client", [[512000, 6000, 0], [654000, 5000, 0], [445710, 1000, 0], [411000, 0, 12000]])]);
verifie("122 perte et encaissement ensemble", [postes(mixte), dit(mixte, "clients")], [{ sans: 5000, clients: 6000 }, "Hors créances perdues, les clients doivent 6 000,00 € de moins qu'au départ."]);
var mele = cas([[411000, 12000, 0]], [e("BQ", 3, "20260901", "Solde du client", [[512000, 5990, 0], [627000, 10, 0], [654000, 5000, 0], [445710, 1000, 0], [411000, 0, 12000]])]);
verifie("122 perte mêlée à d'autres comptes", dit(mele, "clients"), "Le poste « Clients » représente 7 000,00 € de plus en trésorerie que dans le résultat.");
var MACH = e("AC", 3, "20260301", "Machine", ACHAT), coll = [[401000, 0, 12500]], autreF = e("BQ", 4, "20260401", "Autre fournisseur", REGLE), flou = /règlement soit prouvé/;
var c123 = cas(coll, [MACH, autreF]);
verifie("123 compte collectif avec ouverture", [postes(c123), dit120(c123, flou), dit(c123, "invest")], [{ tva: -2000, invest: -10000 }, true, "Les immobilisations nouvelles s'élèvent à 10 000,00 €. Elles n'entrent pas dans les charges au moment de l'achat."]);
var c123b = cas(coll, [L("", "AA", MACH), L("", "AA", autreF)]);
verifie("123 le lettrage prouve", [postes(c123b), dit120(c123b, flou)], [PAYE, false]);
var AVOIR = function (ttc, ht, t) { return e("AC", 5, "20260315", "Avoir", [[401000, ttc, 0], [215000, 0, ht], [445620, 0, t]]); }, av = cas([], [MACH, AVOIR(12000, 10000, 2000)]);
verifie("124 avoir total", [postes(av), dit120(av, flou)], [{}, false]);
var av2 = cas([], [MACH, AVOIR(2400, 2000, 400), e("BQ", 6, "20260401", "Solde", [[401000, 9600, 0], [512000, 0, 9600]])]), av3 = cas([], [MACH, AVOIR(2400, 2000, 400)]);
verifie("124 avoir partiel, payé puis impayé", [postes(av2), postes(av3), dit120(av2, flou) || dit120(av3, flou)], [{ tva: -1600, invest: -8000 }, {}, false]);
var ac = cas([], [e("BQ", 6, "20260201", "Acompte", [[409100, 4000, 0], [512000, 0, 4000]]), MACH, e("OD", 7, "20260302", "Acompte repris", [[401000, 4000, 0], [409100, 0, 4000]]), e("BQ", 8, "20260401", "Solde", [[401000, 8000, 0], [512000, 0, 8000]])]);
verifie("124 facture soldée par un acompte", [postes(ac), dit120(ac, flou)], [PAYE, false]);
var cc = cas(BIEN, [SORTIE, e("OD", 4, "20260901", "Prix en compte courant", [[455000, 6000, 0], [757000, 0, 5000], [445710, 0, 1000]])]);
verifie("125 vente réglée par compte courant", dit(cc, "cessions"), "Une vente d'immobilisation a été réglée à hauteur de 6 000,00 €, TVA comprise, par le compte d'un associé, sans passer par la banque.");
verifie("126 liste des charges sans mouvement", /\(amortissements, provisions et créances perdues\)/.test(dit(cas([[411000, 100, 0]], [e("OD", 3, "20261231", "Dotation", [[681100, 50, 0], [281500, 0, 50]]), e("OD", 4, "20261231", "Perte", [[654000, 100, 0], [411000, 0, 100]])]), "sans")), true);
verifie("127 total exact", [vrai, annule, rev, mixte, mele, c123, c123b, av, av2, av3, ac, cc].every(function (x) { return x.ecart === 0; }), true);

// 130. Étapes : les postes réunis par thème, dans l'ordre du graphique.
verifie("131 exemple", ex.etapes.map(function (e) { return [e.cle, e.montant]; }), [["resultat", 4375000], ["clients", -5280000], ["autre-moment", -588667], ["biens", -3133333], ["emprunts", 760000], ["associes", -3000000], ["aclasser", 84000]]);
verifie("131 arrivée", [ex.etapes[0].de, ex.etapes[6].a], [7523000, 740000]);
verifie("131 postes d'une étape, du plus lourd au plus léger", ex.etapes[2].postes.map(function (p) { return p.cle; }), ["stocks", "sans", "fournisseurs", "is", "social", "autres", "tva"]);
verifie("131 enchaînement du cas 10", etapes(r), { clients: -800, "autre-moment": 600, biens: -2500, emprunts: 1700, associes: -160 });
// Subvention reçue 500, quote-part 50 : 500 à part, la quote-part reste avec les écarts sans paiement. Le poste « autres » ne change pas.
var aide = passe(BASE.concat([e("BQ", 34, "20260401", "Subvention", [[512000, 500, 0], [131000, 0, 500]]), e("OD", 35, "20261231", "Quote-part", [[139000, 50, 0], [777000, 0, 50]]), e("BQ", 36, "20261230", "Avance", [[512000, 7, 0], [467000, 0, 7]])]));
verifie("132 subvention à part", [etapes(aide), postes(aide).autres], [{ clients: -800, "autre-moment": 557, biens: -2500, subventions: 500, emprunts: 1700, associes: -160 }, 507]);
var promise = passe(BASE.concat([e("OD", 34, "20260401", "Subvention notifiée", [[441100, 500, 0], [131000, 0, 500]]), e("BQ", 35, "20260601", "Acompte", [[512000, 200, 0], [441100, 0, 200]])]));
verifie("132 subvention à recevoir : seule l'aide encaissée", etapes(promise).subventions, 200);
verifie("132 subvention notifiée, rien d'encaissé", etapes(passe(BASE.concat([e("OD", 34, "20260401", "Subvention notifiée", [[441100, 500, 0], [131000, 0, 500]])]))).subventions, undefined);
verifie("132 nom proposé pour le compte", [T.cibles("131000"), T.cibles("467000")].map(function (l) { return l.filter(function (x) { return x.cle === "autres"; })[0].nom; }), ["Subventions d'investissement", "Autres décalages"]);
verifie("133 sans à-nouveaux : départ de zéro, mêmes étapes", [force.etapes[0].de, force.etapes[force.etapes.length - 1].a, etapes(force), force.duDepart], [0, 10000, etapes(r), null]);
verifie("133 sans à-nouveaux : pas de sens « à payer »", force.etapes[2].postes.filter(function (p) { return p.cle === "fournisseurs"; })[0].libelle, "Fournisseurs");
// Découvert : 10 000 + 5 000 − 24 000 = −9 000 à l'arrivée ; puis 10 000 − 13 000 = −3 000 au départ, + 5 000 + 5 000 = 7 000.
var rouge = cas([], [e("BQ", 3, "20260901", "Loyers", [[613200, 24000, 0], [512000, 0, 24000]])]);
verifie("134 découvert à l'arrivée", [rouge.etapes[0].nom, rouge.etapes[0].montant, etapes(rouge), rouge.tresorerie.cloture], ["Perte", -1900000, {}, -900000]);
var avant = cas([[519000, 0, 13000]], [e("BQ", 3, "20260901", "Client", [[512000, 5000, 0], [411000, 0, 5000]])]);
verifie("134 découvert au départ", [avant.etapes[0].de, avant.tresorerie.cloture], [-300000, 700000]);
// Dettes envers les vendeurs d'immobilisations : « encore dus » seulement si rien n'était dû au départ et si l'achat dépasse la dette.
var M404 = e("AC", 3, "20260901", "Machine", [[215000, 10000, 0], [404000, 0, 10000]]), P404 = function (m) { return e("BQ", 4, "20260930", "Règlement", [[404000, m, 0], [512000, 0, m]]); };
var libelle = function (r) { return r.etapes.filter(function (x) { return x.cle === "biens"; })[0].postes[0].libelle; }, phraseDue = "10 000,00 € de biens nouveaux, moins 4 000,00 € encore dus aux vendeurs : 6 000,00 €. Un bien durable n'entre pas dans les charges au moment de l'achat.";
var d0 = cas([], [M404, P404(6000)]), d1b = cas([[404000, 0, 3000]], [M404, P404(6000)]), suite = function (r) { return (r.phrases.filter(function (p) { return p.cle === "invest"; })[0].suite || "").replace(/\u00a0/g, " "); };
verifie("135 rien dû au départ", [d0.duDepart, dit(d0, "invest"), suite(d0), libelle(d0)], [0, phraseDue, "", "Biens nouveaux, moins ce qui reste dû aux vendeurs"]);
verifie("135 déjà dû au départ : aucun « encore dus »", [d1b.duDepart, /encore dus/.test(dit(d1b, "invest")), suite(d1b), libelle(d1b)], [300000, false, "Au total : 6 000,00 € de moins en trésorerie.", "Biens nouveaux, et sommes dues aux vendeurs"]);
verifie("135 facture au 401 : départ inconnu", [i1.duDepart, /encore dus/.test(dit(i1, "invest"))], [null, false]);
verifie("135 compte déplacé : départ inconnu", cas([[404000, 0, 3000]], [M404, P404(6000)], {}, { choix: { 404000: "fournisseurs" } }).duDepart, null);
verifie("135 sans à-nouveaux : départ inconnu", passe([e("VE", 2, "20260215", "Vente", [[512000, 5000, 0], [707000, 0, 5000]]), M404, P404(6000)], { sansAN: true }).duDepart, null);
verifie("136 compte déplacé : nom neutre", passe(BASE, {}, { choix: { 404000: "clients" } }).etapes[1].explication, "évolution des comptes clients");
verifie("136 exploitant", bnc.etapes.map(function (x) { return x.nom; }), ["Bénéfice", "Payé ou reçu à un autre moment", "Exploitant"]);
verifie("137 étapes contrôlées sur toutes les compositions", compositions > 60, true);

// 140. Tableau pour la plaquette. Lignes non nulles, en euros, hors totaux.
var montre = function (p) { var o = {}; p.lignes.forEach(function (l) { if (!l.total && l.montant) o[l.cle] = l.montant / 100; }); return o; };
var plaq = function (l, o, c) { var b = T.analyse(lignes(l), o || {}); return T.plaquette(T.compose(b, c || {}), b); }, plaqCas = function (an, l, o, c) { return plaq([e("AN", 1, "20260101", "À nouveaux", an.concat([[512000, 10000, 0], [101000, 0, 10000 + an.reduce(function (t, x) { return t + x[1] - x[2]; }, 0)]])), e("VE", 2, "20260215", "Vente", [[512000, 5000, 0], [707000, 0, 5000]])].concat(l), o, c); };
var pb = plaq(BASE), tt = function (p) { return ["ouv", "mba", "fe", "fi", "ff", "var", "clo"].map(function (k) { return p.par[k].montant / 100; }); };
// Cas 10, à la main : 1 260 + 700 = 1 960 ; BFR −800 −300 +200 = −900 ; −3 000 + 500 dus = −2 500 ; 2 000 − 300 − 160 = 1 540.
verifie("141 lignes", montre(pb), { res: 1260, elim: 700, bfr: -900, ac: -3000, df: 500, div: -160, dp: 2000, dm: -300 });
verifie("141 totaux", tt(pb), [1000, 1960, 1060, -2500, 1540, 100, 1100]);
verifie("141 modèle entier, puis sans les lignes à zéro", [T.lignesPlaquette(pb).length, T.lignesPlaquette(pb, null, true).length, T.lignesPlaquette(pb).filter(function (x) { return x.n.facultative; }).length], [25, 15, 0]);
verifie("141 affichage", [T.entier(pb.par.bfr), T.entier(pb.par.ouv), T.entier(pb.par.ci), T.entier(T.plaquette(r, T.analyse(lignes(BASE), {})).par.prec)], ["(900)", "1\u00a0000", "", ""]);
// Cessions : corporelle payée le mois suivant, incorporelle au comptant, titres à perte.
var trois = [[205000, 3000, 0], [215000, 10000, 0], [281500, 0, 6000], [261000, 4000, 0]], VENTES = [SORTIE, PRIX, e("BQ", 5, "20261002", "Prix", [[512000, 6000, 0], [462000, 0, 6000]]),
  e("OD", 6, "20260401", "Sortie", [[657000, 3000, 0], [205000, 0, 3000]]), e("BQ", 7, "20260401", "Marque vendue", [[512000, 3500, 0], [757000, 0, 3500]]),
  e("BQ", 8, "20260501", "Titres", [[512000, 3200, 0], [667100, 4000, 0], [261000, 0, 4000], [767100, 0, 3200]])];
// Résultat : 5 000 + (5 000 − 4 000) + (3 500 − 3 000) + (3 200 − 4 000) = 5 700 ; banque : 5 000 + 6 000 + 3 500 + 3 200 = 17 700.
verifie("142 cessions par nature, TVA comprise", montre(plaqCas(trois, VENTES)), { res: 5700, elim: 4000 - 5000 + 3000 - 3500 + 4000 - 3200, ci: 3500, cc: 6000, cf: 3200 });
verifie("142 prix non encaissé : aucune cession", montre(plaqCas(BIEN, [SORTIE, PRIX])), { res: 6000, elim: -1000 });
verifie("142 créance d'un exercice passé, nature inconnue", montre(plaqCas([[462000, 700, 0]], [e("BQ", 3, "20260301", "Prix 2025", [[512000, 700, 0], [462000, 0, 700]])])), { res: 5000, cx: 700 });
// Deux natures vendues et un encaissement global : la nature n'est pas devinée.
verifie("142 encaissement global de deux natures", montre(plaqCas(trois.slice(0, 3), [SORTIE, PRIX, e("OD", 6, "20260401", "Sortie", [[657000, 3000, 0], [205000, 0, 3000]]), e("OD", 7, "20260401", "Prix marque", [[462000, 3500, 0], [757000, 0, 3500]]), e("BQ", 8, "20261002", "Prix", [[512000, 9500, 0], [462000, 0, 9500]])])), { res: 6500, elim: -1500, cx: 9500 });
// Capital : 2 000 souscrits, 1 500 versés ; réserves incorporées ; dividende dont une part laissée en compte courant.
var CAP = [e("OD", 3, "20260301", "Souscription", [[456100, 2000, 0], [101300, 0, 2000]]), e("BQ", 4, "20260302", "Versement", [[512000, 1500, 0], [456100, 0, 1500]])];
verifie("143 capital souscrit et versé en partie", montre(plaqCas([], CAP)), { res: 5000, kp: 2000, dec: -500 });
verifie("143 réserves incorporées : aucun flux", montre(plaqCas([[106100, 0, 3000]], [e("OD", 3, "20260301", "Incorporation", [[106100, 3000, 0], [101300, 0, 3000]])])), { res: 5000 });
verifie("143 compte courant transformé en capital : aucun flux", montre(plaqCas([[455000, 0, 3000]], [e("OD", 3, "20260301", "Capital", [[455000, 3000, 0], [101300, 0, 3000]])])), { res: 5000 });
verifie("143 dividende : seule la part payée", montre(plaqCas([[120000, 0, 4000]], [e("OD", 3, "20260601", "Vote", [[120000, 4000, 0], [457000, 0, 4000]]), e("OD", 4, "20260602", "Inscription", [[457000, 1500, 0], [455000, 0, 1500]]), e("BQ", 5, "20260701", "Dividendes", [[457000, 2500, 0], [512000, 0, 2500]])])), { res: 5000, div: -2500 });
verifie("143 comptes courants, sommes reçues et rendues", montre(plaqCas([[455000, 0, 3000]], [e("BQ", 3, "20260301", "Apport", [[512000, 800, 0], [455000, 0, 800]]), e("BQ", 4, "20260401", "Retrait", [[455000, 1200, 0], [512000, 0, 1200]]), e("OD", 5, "20260501", "Frais avancés", [[625000, 70, 0], [455000, 0, 70]])])), { res: 4930, dp: 870, dm: -1200 });
verifie("144 avance conditionnée, dépôt reçu, prêt et dépôt versés", montre(plaqCas([[274000, 900, 0]], [e("BQ", 3, "20260301", "Divers", [[512000, 1000, 0], [167300, 0, 1000]]), e("BQ", 4, "20260302", "Dépôt reçu", [[512000, 200, 0], [165000, 0, 200]]), e("BQ", 5, "20260303", "Prêt remboursé", [[512000, 300, 0], [274000, 0, 300]]), e("BQ", 6, "20260304", "Dépôt versé", [[275000, 150, 0], [512000, 0, 150]])])), { res: 5000, cf: 300, af: -150, dp: 200, avp: 1000 });
var pAide = plaq(BASE.concat([e("BQ", 34, "20260401", "Subvention", [[512000, 500, 0], [131000, 0, 500]]), e("OD", 35, "20261231", "Quote-part", [[139000, 50, 0], [777000, 0, 50]])]));
verifie("145 subvention : ligne propre en financement", [montre(pAide).sub, montre(pAide).elim, montre(pAide).bfr, pAide.par.ff.montant], [500, 650, -900, 204000]);
var pPrec = plaqCas([], [e("BQ", 3, "20261203", "À identifier", [[512000, 840, 0], [471000, 0, 840]])]);
verifie("146 montants à préciser entre (d) et (e)", [montre(pPrec), tt(pPrec), T.lignesPlaquette(pPrec).map(function (x) { return x.n.cle; }).slice(-4)], [{ res: 5000, prec: 840 }, [10000, 5000, 5000, 0, 0, 5840, 15840], ["ff", "prec", "var", "clo"]]);
verifie("146 dépréciation du stock dans le BFR, provision dans (1)", montre(plaqCas([[370000, 900, 0]], [e("OD", 3, "20261231", "Dépréciation", [[681700, 100, 0], [397000, 0, 100]]), e("OD", 4, "20261231", "Provision", [[681500, 40, 0], [151200, 0, 40]])])), { res: 4860, elim: 40, bfr: 100 });
verifie("146 compte déplacé : total constant", (function () { var p = plaqCas([[455000, 0, 3000]], [e("BQ", 4, "20260401", "Retrait", [[455000, 1200, 0], [512000, 0, 1200]])], {}, { choix: { 455000: "autres" } }); return [montre(p), p.par["var"].montant]; })(), [{ res: 5000, bfr: -1200 }, 380000]);
// Arrondis : 0,50 + 0,50 + 0,50 s'affichent 1 + 1 + 1, le total 1,50 s'affiche 2. Rien n'est forcé, une note le dit.
var pArr = plaqCas([], [e("BQ", 3, "20260301", "A", [[512000, 0.5, 0], [164000, 0, 0.5]]), e("BQ", 4, "20260302", "B", [[512000, 0.5, 0], [167300, 0, 0.5]]), e("BQ", 5, "20260303", "C", [[512000, 0.5, 0], [101300, 0, 0.5]])]), dite = function (p, a) { return T.notesPlaquette(p, a).some(function (t) { return /arrondis à l'euro/.test(t); }); };
verifie("147 arrondis", [["dp", "avp", "kp", "ff"].map(function (k) { return T.entier(pArr.par[k]); }), pArr.par.ff.montant, pArr.ecartArrondi, dite(pArr), dite(pb)], [["1", "1", "1", "2"], 150, 1, true, false]);
// N et N-1. Clôture de 2025 : 600 + 400 = 1 000, l'ouverture du cas 10 ; puis un écart de 50.
var N1 = function (m) { return [e("AN", 1, "20250101", "À nouveaux", [[512000, 600, 0], [101000, 0, 600]]), e("VE", 2, "20250601", "Vente", [[512000, m, 0], [707000, 0, m]])]; }, p1 = plaq(N1(400)), p2 = plaq(N1(450));
verifie("148 N-1 : raccord et écart", [tt(p1), T.raccord(pb, p1), T.raccord(pb, p2)], [[600, 400, 400, 0, 0, 400, 1000], 0, -5000]);
verifie("148 lignes communes aux deux exercices", T.lignesPlaquette(pb, p1, true).length, 15);
var pSans = plaq(SANS, { sansAN: true });
verifie("149 sans à-nouveaux : soldes inconnus, variation juste", [T.entier(pSans.par.ouv), T.entier(pSans.par.clo), T.entier(pSans.par["var"]), T.raccord(pb, pSans)], ["—", "—", "100", null]);
verifie("149 base enregistrée avant ce tableau", (function () { var b = T.analyse(lignes(BASE), {}); delete b.flux; return T.plaquette(compose(b, {}), b); })(), null);
// Généré et consommé : leur somme est la variation ; montant nul et perte.
verifie("150 généré, consommé", [ex.bilan, ex.bilan.genere + ex.bilan.consomme === ex.tresorerie.variation, rouge.bilan, [1, -1, 0].map(T.sens)], [{ genere: 5219000, consomme: -12002000 }, true, { genere: 0, consomme: -1900000 }, ["genere", "consomme", "nul"]]);

// 160. Relecture. Un cas par défaut corrigé ; attendus calculés à la main.
// 161. 462 déplacé : (e) = résultat 5 000 + 2 000 encaissés, une seule fois, où que le compte aille.
var B161 = [e("AN", 1, "20260101", "À nouveaux", [[512000, 5000, 0], [462000, 2000, 0], [101300, 0, 7000]]), e("VE", 2, "20260301", "Vente", [[512000, 1000, 0], [706000, 0, 1000]]), e("BQ", 3, "20260601", "Prix encaissé", [[512000, 2000, 0], [462000, 0, 2000]])];
var b161 = T.analyse(lignes(B161), {}), vers161 = function (cle) { return T.plaquette(compose(b161, { choix: { 462000: cle } }), b161); };
verifie("161 462 vers « Autres décalages »", [montre(vers161("autres")), tt(vers161("autres")).slice(-2)], [{ res: 1000, bfr: 2000 }, [3000, 8000]]);
verifie("161 462 vers chacun des postes", T.cibles("462000").map(function (x) { return vers161(x.cle).par["var"].montant; }).filter(function (m) { return m !== 300000; }), []);
// Garde-fou : une base abîmée (flux ajouté) est signalée sur (e) et sur (f), avec les deux montants.
var b162 = JSON.parse(JSON.stringify(b161)); b162.flux.push({ c: "*", p: "cessions", l: "c", m: 700 });
verifie("161 garde-fou", [vers161("autres").faux, T.plaquette(compose(b162, {}), b162).faux], [[], [["(e)", 300700, 300000], ["(f)", 800700, 800000]]]);
// 162. Clôture : celle du fichier, pas la dernière écriture ; sans elle, la période.
var clos = function (o) { var b = T.analyse(lignes(B161), o), p = T.plaquette(T.compose(b, {}), b); return [T.titreExercice(p), T.dateColonne(p), b.cloture]; };
verifie("162 clôture connue", clos({ cloture: { a: 2026, m: 12, j: 31 } }), ["Exercice clos le 31/12/2026", "31/12/2026", 20261231]);
verifie("162 clôture inconnue : rien n'est inventé", clos({}), ["Période du 01/01/2026 au 01/06/2026", "01/06/2026", 0]);
verifie("162 clôture corrigée dans la page", (function () { var b = T.analyse(lignes(B161), {}); b.cloture = 20260630; var x = T.compose(b, {}); return [T.titreExercice(x), x.periode]; })(), ["Exercice clos le 30/06/2026", "du 01/01/2026 au 30/06/2026"]);
// 163. N-1 : la page compare l'ouverture de N à la clôture de N-1, gardée par l'analyse même si la dernière écriture est loin.
verifie("163 clôture de N-1 gardée", (function () { var b = T.analyse(lignes(N1(400)), { cloture: { a: 2025, m: 12, j: 31 } }); return [b.cloture, b.derniere]; })(), [20251231, 20250601]);
// 164. Phrases et détail : 3 000 de subvention, 500 au 467.
var c164 = passe([AN2(), VENTE2(), e("BQ", 3, "20260601", "Subvention", [[512000, 3000, 0], [131000, 0, 3000]]), e("BQ", 4, "20260602", "Divers", [[512000, 500, 0], [467000, 0, 500]])]);
verifie("164 phrases", c164.phrases.map(function (x) { return x.texte.replace(/\u00a0/g, " "); }), ["Le poste « Subventions d'investissement » représente 3 000,00 € de plus en trésorerie que dans le résultat.", "Le poste « Autres décalages » représente 500,00 € de plus en trésorerie que dans le résultat."]);
// 166. Sans banque : 404 soldé par un emprunt.
function AN2(plus) { var l = (plus || []).concat([[512000, 5000, 0]]), s = l.reduce(function (t, x) { return t + x[1] - x[2]; }, 0); return e("AN", 1, "20260101", "À nouveaux", l.concat([[101300, s < 0 ? -s : 0, s > 0 ? s : 0]])); }
function VENTE2() { return e("VE", 2, "20260301", "Vente", [[512000, 1000, 0], [706000, 0, 1000]]); }
function tab(plus, mouvements, o) { var b = T.analyse(lignes([AN2(plus), VENTE2()].concat(mouvements)), o || {}), x = T.compose(b, {}); return { b: b, r: x, p: T.plaquette(x, b) }; }
var ACHAT = e("AC", 3, "20260601", "Machine", [[215400, 3000, 0], [404000, 0, 3000]]), c166 = tab([], [ACHAT, e("OD", 4, "20260602", "Déblocage au vendeur", [[404000, 3000, 0], [164000, 0, 3000]])]), direct = function (x) { return [montre(x.p), x.r.alertes.some(function (t) { return /sans passer par la banque.* 3\u00a0000,00/.test(t); }), T.notesPlaquette(x.p).some(function (t) { return /sans passer par la banque : 3\u00a0000,00/.test(t); })]; };
verifie("166 404 soldé par un 164 : alerte et note", direct(c166), [{ res: 1000, ac: -3000, dp: 3000 }, true, true]);
verifie("166 achat payé par la banque : ni alerte ni note", direct(tab([], [ACHAT, e("BQ", 4, "20260602", "Règlement", [[404000, 3000, 0], [512000, 0, 3000]])])), [{ res: 1000, ac: -3000 }, false, false]);
verifie("166 note de N-1", /: 3\u00a0000,00\u00a0€ sur l'exercice précédent\./.test(T.notesPlaquette(pb, c166.p).join(" ")), true);
// 167. Avances accordées, frais d'emprunt, subvention à recevoir.
verifie("167 avance à une filiale", montre(tab([], [e("BQ", 3, "20260601", "Avance", [[451000, 800, 0], [512000, 0, 800]])]).p), { res: 1000, acc: -800 });
verifie("167 compte courant de 300 créditeur, retrait de 800 : 300 de dette, 500 d'avance", montre(tab([[455100, 0, 300]], [e("BQ", 3, "20260601", "Retrait", [[455100, 800, 0], [512000, 0, 800]])]).p), { res: 1000, dm: -300, acc: -500 });
verifie("167 avance de 2025 rendue, puis apport", montre(tab([[451000, 600, 0]], [e("BQ", 3, "20260601", "Retour", [[512000, 1000, 0], [451000, 0, 1000]])]).p), { res: 1000, dp: 400, acc: 600 });
verifie("167 avance accordée puis rendue : ligne absente", T.lignesPlaquette(tab([], [e("BQ", 3, "20260601", "Avance", [[455100, 800, 0], [512000, 0, 800]]), e("BQ", 4, "20260901", "Retour", [[512000, 800, 0], [455100, 0, 800]])]).p).some(function (x) { return x.n.cle === "acc" || x.n.montant && /^d[pm]$/.test(x.n.cle); }), false);
verifie("167 frais d'emprunt : pas un remboursement", (function () { var x = tab([], [e("BQ", 3, "20260601", "Emprunt", [[512000, 980, 0], [481600, 20, 0], [164000, 0, 1000]]), e("OD", 4, "20261231", "Étalement", [[681200, 5, 0], [481600, 0, 5]])]); return [montre(x.p), x.p.par.fem.nom, x.r.phrases.some(function (y) { return /capital des emprunts|remboursements d'emprunts/i.test(y.texte); })]; })(), [{ res: 995, elim: 5, dp: 1000, fem: -20 }, "Frais et primes d'emprunts, charges à répartir", false]);
var AIDE = e("OD", 3, "20260601", "Subvention notifiée", [[441000, 2000, 0], [131000, 0, 2000]]), dite441 = function (x) { return x.r.alertes.some(function (t) { return /Un compte 441 autre/.test(t); }); };
verifie("167 subvention au 441000 non encaissée : aucun flux", (function () { var x = tab([], [AIDE]); return [montre(x.p), dite441(x)]; })(), [{ res: 1000 }, false]);
verifie("167 subvention au 441000 encaissée en partie", (function () { var x = tab([], [AIDE, e("BQ", 4, "20260701", "Acompte", [[512000, 1200, 0], [441000, 0, 1200]])]); return [montre(x.p), dite441(x)]; })(), [{ res: 1000, sub: 1200 }, false]);
verifie("167 441000 mêlé à une aide d'exploitation : signalé, pas deviné", (function () { var x = tab([], [AIDE, e("OD", 4, "20260701", "Aide à l'embauche", [[441000, 300, 0], [740000, 0, 300]])]); return [montre(x.p), dite441(x)]; })(), [{ res: 1300, bfr: -2300, sub: 2000 }, true]);
// 168. 590 déplacé vers la trésorerie : 150 de dépréciation, la variation est 1 000 − 150 des deux côtés.
verifie("168 590 en trésorerie", (function () { var x = tab([[503000, 2000, 0]], [e("OD", 3, "20261231", "Dépréciation", [[686650, 150, 0], [590000, 0, 150]])]), s = T.compose(x.b, { choix: { 590000: "tresorerie" } }), v = T.compose(x.b, { vmp: true, choix: { 590000: "tresorerie" } }); return [s.ecart, s.tresorerie.variation, v.ecart, montre(T.plaquette(s, x.b))]; })(), [0, 85000, 0, { res: 850 }]);
// 169. Dotation : la phrase est là, et seulement là.
verifie("169 charge sans paiement", [].concat.apply([], r.etapes.map(function (x) { return x.postes.map(function (p) { return p.aide; }); })).filter(Boolean), ["Amortissement\u00a0: une charge sans paiement, l'argent n'est pas sorti."]);

// 170. Tirage à graine fixe, comptes déplacés compris : chaque composition passe par defauts() et defautsPlaquette().
var graine = 20261231, hasard = function () { graine = graine * 48271 % 2147483647; return graine / 2147483647; }, un = function (l) { return l[Math.floor(hasard() * l.length)]; }, montant = function () { return hasard() < 0.4 ? un([1000, 200, 1200]) : Math.round(hasard() * 1e6) / 100; };
var PLAN = "101300 109000 456100 106800 108000 110000 120000 131000 139000 151000 164000 167400 168840 169000 205000 215400 261000 274000 275000 281540 370000 397000 401000 404000 411000 421000 441000 441100 442500 444000 445620 445710 451000 455100 457000 462000 467000 471000 481600 486000 491000 503000 590000 512000 512000 512000 519000 580000 607000 654000 657000 661100 667000 675000 681100 681740 686650 706000 706000 747000 757000 767000 775000 777000 781500".split(" "), BILAN = PLAN.filter(function (c) { return c < "6"; }), tires = 0, avantTirage = compositions, echecsAvant = echecs;
for (var i170 = 0; i170 < 1500 && echecs === echecsAvant; i170++) {
  var mv170 = [[512000, 5000, 0]], pieces = [VENTE2()], equilibre = function (l, c) { var s = Math.round(l.reduce(function (t, x) { return t + (x[1] - x[2]) * 100; }, 0)); return s ? l.concat([[c, s < 0 ? -s / 100 : 0, s > 0 ? s / 100 : 0]]) : l; };
  for (var j170 = 0; j170 < 4; j170++) { var m170 = montant(); mv170.push(hasard() < 0.5 ? [un(BILAN), m170, 0] : [un(BILAN), 0, m170]); }
  pieces.unshift(e("AN", 1, "20260101", "À nouveaux", equilibre(mv170, 101300)));
  for (var k170 = 0, n170 = 1 + Math.floor(hasard() * 6); k170 < n170; k170++) {
    var l170 = []; for (var h170 = 0, q170 = 1 + Math.floor(hasard() * 3); h170 < q170; h170++) { var x170 = montant(); l170.push(hasard() < 0.5 ? [un(PLAN), x170, 0] : [un(PLAN), 0, x170]); }
    pieces.push(e(un(["BQ", "OD"]), 3 + k170, un(["20260401", "20260402", "20260601"]), un(["Vente", "Cession machine", "Annulation", "OD"]), equilibre(l170, un(PLAN))));
  }
  var b170 = T.analyse(lignes(pieces), {}); if (b170.refus) continue;
  var c170 = { vmp: hasard() < 0.5, choix: {} }; for (var g170 = 0; g170 < 3; g170++) { var y170 = un(b170.comptes); c170.choix[y170.c] = un(T.cibles(y170.c)).cle; }
  if (T.compose(b170, { vmp: c170.vmp }).ecart || T.compose(b170, c170).ecart) verifie("170 écart, tirage " + i170, c170, "aucun écart"); tires++;
}
verifie("170 tirage : assez de cas, tous justes", [tires > 1200, compositions - avantTirage >= 2 * tires, echecs - echecsAvant], [true, true, 0]);

// Mot du cabinet proposé : le plus gros consommateur, jamais « Montants à préciser », et la trésorerie négative dite.
var faux = function (e, o) { return T.motPropose(Object.assign({ resultat: 100, etapes: e.map(function (x) { return { cle: x[0], montant: x[1] }; }), tresorerie: { variation: 1, cloture: 1 } }, o), {}); };
verifie("171 mot : le plus gros consommateur", [/: les échéances d'emprunt\./.test(faux([["clients", -5], ["emprunts", -9]])), /en perte/.test(faux([["clients", -5]], { resultat: -50 })), /préciser/.test(faux([["aclasser", -99], ["clients", -5]])), /^La trésorerie est négative/.test(faux([], { tresorerie: { variation: -1, cloture: -1 } })), /progressé/.test(faux([]))], [true, true, false, true, true]);

// 180. TVA d'un bien acheté et pas encore payé : 30 000 HT, 6 000 de TVA, 36 000 au 404. Ce qui n'est pas payé ne bouge pas la trésorerie.
var M180 = e("AC", 3, "20261220", "Machine", [[215400, 30000, 0], [445620, 6000, 0], [404000, 0, 36000]]), R180 = function (m) { return e("BQ", 4, "20261228", "Règlement", [[404000, m, 0], [512000, 0, m]]); };
verifie("181 impayée, moitié payée, payée", [postes(cas([], [M180])), postes(cas([], [M180, R180(18000)])), postes(cas([], [M180, R180(36000)]))], [{}, { tva: -3000, invest: -15000 }, { tva: -6000, invest: -30000 }]);
var anc = cas([[404000, 0, 12000]], [M180, R180(12000)]);
verifie("182 le règlement éteint d'abord la dette d'ouverture", [postes(anc), anc.alertes.some(function (t) { return /avant l'exercice ont été payés.*12 000,00/.test(t.replace(/\u00a0/g, " ")); })], [{ invest: -12000 }, true]);
verifie("183 autoliquidation : la dette est hors taxes", postes(cas([], [e("AC", 3, "20261220", "Machine UE", [[215400, 30000, 0], [445662, 6000, 0], [445200, 0, 6000], [404000, 0, 30000]])])), {});
verifie("184 facture à recevoir au 4084", postes(cas([], [e("OD", 3, "20261231", "Machine à recevoir", [[215400, 1000, 0], [445860, 200, 0], [408400, 0, 1200]])])), {});
verifie("185 avoir non payé", postes(cas([], [M180, e("AC", 5, "20261222", "Avoir", [[404000, 7200, 0], [215400, 0, 6000], [445620, 0, 1200]])])), {});
// 186. Exploitant qui tient son compte au 455 : la page le choisit, les mots et la plaquette suivent.
var L186 = lignes([e("AN", 1, "20260101", "AN", [[512000, 1000, 0], [455000, 0, 1000]]), e("VE", 2, "20260215", "Vente", [[512000, 9000, 0], [707000, 0, 9000]]), e("BQ", 3, "20260301", "Prélèvement", [[455000, 4000, 0], [512000, 0, 4000]])]), b186 = T.analyse(L186, {});
var s186 = T.compose(b186, { exploitant: false }), x186 = T.compose(b186, { exploitant: true }), p186 = T.plaquette(x186, b186);
verifie("186 mots", [s186, x186].map(function (r) { return [r.etapes[r.etapes.length - 1].nom, dit(r, "associes").slice(0, 21)]; }), [["Associés", "Les associés ont reçu"], ["Exploitant", "L'exploitant a prélev"]]);
verifie("186 plaquette", [p186.par.km.nom, p186.par.km.montant, p186.par.dm.montant, p186.par.clo.montant, p186.faux.length], ["Prélèvements de l'exploitant", -400000, 0, 600000, 0]);
var d187 = cas([], [e("BQ", 3, "20260301", "Dépôt du locataire", [[512000, 800, 0], [165000, 0, 800]])]);
verifie("187 dépôt reçu : du côté du financement", etapes(d187), { emprunts: 800 });
verifie("187 nom", d187.etapes[1].nom, "Dépôts de garantie reçus");

console.log(echecs ? echecs + " échec(s) sur " + faits : "Tableau de flux de trésorerie : " + faits + " contrôles, tout est juste.");
process.exit(echecs ? 1 : 0);
