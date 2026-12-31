// Contrôles du moteur « Résultat exceptionnel et comptes supprimés » (page Résultat exceptionnel).
// À lancer depuis la racine du dépôt : node scripts/controle-resultat-exceptionnel.js
// Cas calculés à la main (MIRABELLE ENTREPRISE, fictive) ; la table des comptes est comparée au texte du PCG
// (reglement-pcg-donnees.js, tiré de sources/ANC-PCG-2026-01-01.pdf) et à la page Plan de comptes (pcg-donnees.js).
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm");
var F = require("../fec-moteur.js"), X = require("../resultat-exceptionnel-moteur.js");
var echecs = 0, faits = 0;
function verifie(nom, obtenu, attendu) {
  var bon = JSON.stringify(obtenu) === JSON.stringify(attendu);
  faits++;
  if (!bon) echecs++;
  console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : obtenu " + JSON.stringify(obtenu) + ", attendu " + JSON.stringify(attendu)));
}
var TITRES = "JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise";
// Une écriture : [journal, date AAAAMMJJ, libellé, [[compte, intitulé, débit, crédit], …]], montants en centimes.
function fec(ecritures) {
  var l = [TITRES], m = function (c) { return c ? (c / 100).toFixed(2).replace(".", ",") : ""; };
  ecritures.forEach(function (e, i) {
    e[3].forEach(function (c) { l.push([e[0], e[0], i + 1, e[1], c[0], c[1], "", "", "P" + (i + 1), e[1], e[2], m(c[2]), m(c[3]), "", "", e[1], "", ""].join("\t")); });
  });
  return F.lire(l.join("\n"), "123456782FEC.txt");
}
function jour(t) { return { a: +t.slice(0, 4), m: +t.slice(4, 6), j: +t.slice(6, 8) }; }
function ex(d, f) { return { debut: jour(d), fin: jour(f) }; }
function niv(r) { var o = {}; r.niveaux.forEach(function (n) { o[n.cle] = [n.avant, n.effet, n.apres]; }); return o; }
function compte(r, c) { return r.comptes.filter(function (x) { return x.compte === c; })[0]; }
function equilibre(r) { return r.ecritures.reduce(function (t, e) { return t + (e.debit || 0) - (e.credit || 0); }, 0); }
function choix(rel, liste) {   // [[compte, libellé, décision], …]
  var d = {};
  liste.forEach(function (x) { rel.lignes.forEach(function (l) { if (l.compte === x[0] && (!x[1] || l.libelle === x[1])) d[l.cle] = x[2]; }); });
  return d;
}

// ---- 10. La table face au texte du règlement --------------------------------------------------
var bac = { window: {} };
vm.createContext(bac);
vm.runInContext(fs.readFileSync(path.join(__dirname, "../reglement-pcg-donnees.js"), "utf8"), bac);
vm.runInContext(fs.readFileSync(path.join(__dirname, "../pcg-donnees.js"), "utf8"), bac);
var P = bac.window.REGLEMENT_PCG.pages, prevus = {}, racines = {};
function plat(t) { return String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, "'").replace(/[^a-z0-9']+/g, " ").trim(); }
for (var i = 132; i < 149; i++) P[i].split("\n").forEach(function (l) {
  var s = l.trim(), m = /^(\d{3}) à (\d{3})\s/.exec(s), k;
  if (m) { for (k = +m[1]; k <= +m[2]; k++) racines[k] = true; return; }
  m = /^\(?(\d{2,6})\s+(\(?[A-ZÉÀa-z«(].*)/.exec(s);
  if (!m || !/^[1-7]/.test(m[1]) || /^20[012]\d/.test(m[1])) return;
  racines[m[1].slice(0, 3)] = true;
  prevus[m[1]] = m[2];
});
verifie("11. racines à deux et trois chiffres : celles du plan, ni plus ni moins", X.RACINES.slice().sort(), Object.keys(racines).sort());
Object.keys(X.COMPTES).forEach(function (c) {
  var sub = /subdivision du (\d+)/.exec(X.COMPTES[c][0]), page = [], re = /p\. (\d+)|et (\d+)/g, m;
  verifie("12. " + c + " figure au plan" + (sub ? " (racine " + sub[1] + ")" : ""), !!prevus[sub ? sub[1] : c], true);
  while ((m = re.exec(X.COMPTES[c][1]))) page.push(+(m[1] || m[2]));
  verifie("13. " + c + " est cité à la page donnée", page.length > 0 && page.every(function (p) { return P[p - 1].indexOf((sub ? sub[1] : c).slice(0, 3)) !== -1; }), true);
});
// Compte dit supprimé : absent du plan, sauf les 4811 à 4818 où seule la racine 481 reste.
X.REGLES.filter(function (r) { return r.etat === "supprime"; }).forEach(function (r) {
  verifie("14. " + r.racine + " n'est plus au plan", r.racine === "67" || r.racine === "77" ? prevus[r.racine] !== undefined : prevus[r.racine] === undefined, true);
});
verifie("15. 67 : seulement 672 et 678", Object.keys(prevus).filter(function (c) { return /^67./.test(c); }), ["672", "678"]);
verifie("16. 77 : seulement 772 et 778", Object.keys(prevus).filter(function (c) { return /^77./.test(c); }), ["772", "778"]);
verifie("17. aucun compte 79", Object.keys(prevus).filter(function (c) { return /^79/.test(c); }), []);
X.REGLES.forEach(function (r) {
  var arts = r.ref.match(/\d{3,4}-\d+/g) || [];
  verifie("18. " + r.racine + " : articles cités présents aux pages citées", arts.every(function (a) {
    if (a === "1121-1") return / p\. 1[34]\d/.test(r.ref);   // le plan lui-même, de la page 133 à la page 149
    var pages = []; r.ref.replace(/\d{2,3}(?=\D|$)/g, function (n, o) { if (!/[\d-]/.test(r.ref.charAt(o - 1)) && r.ref.charAt(o + n.length) !== "-") pages.push(+n); return n; });
    return pages.some(function (p) { return P[p - 1].indexOf(a) !== -1 || P[p - 2].indexOf("Art. " + a) !== -1; });
  }), true);
});
[["513-5", 42], ["122-6", 12], ["832-21", 116]].forEach(function (a) { verifie("19. art. " + a[0] + " est p. " + a[1], P[a[1] - 1].indexOf("Art. " + a[0]) !== -1, true); });

// ---- 20. Exemple calculé à la main -------------------------------------------------------------
// Avant : exploitation 120 000 − 68 000 + 860 (IJSS au 791) = 52 860 ; exceptionnel −4 200 + 6 500 − 135 − 980 + 1 500 − 600 = 2 085.
var e = X.exemple(), r = X.conclut(e.releve, e.decisions);
verifie("21. cession tranchée : +2 300 en exploitation, −2 300 en exceptionnel", niv(r), { exploitation: [5286000, 230000, 5516000], financier: [-124000, 0, -124000], exceptionnel: [208500, -230000, -21500], impots: [0, 0, 0] });
verifie("22. résultat net inchangé", r.net, { avant: 5370500, effet: 0, apres: 5370500 });
verifie("23. seules les deux lignes tranchées passent en écriture", r.ecritures.map(function (x) { return [x.compte, x.debit, x.credit]; }), [["657200", 420000, null], ["675200", null, 420000], ["775200", 650000, null], ["757200", null, 650000]]);
verifie("24. écriture équilibrée", equilibre(r), 0);
r = X.conclut(e.releve, {});
verifie("25. sans décision : aucune écriture, aucun effet", [r.ecritures.length, niv(r).exploitation[1], r.nb.trancher], [0, 0, 6]);
var prop = function (c, lib) { var l = e.releve.lignes.filter(function (x) { return x.compte === c && x.libelle === lib; })[0], p = X.propositions(l); return [p.choix && p.choix.compte, p.liste.length]; };
verifie("26. amende : 658200 proposé, à confirmer", prop("671800", "Amende stationnement")[0], "658200");
verifie("27. libellé insuffisant : aucun choix, plusieurs candidats", prop("671800", "Régularisation dossier 2024"), [null, 7]);
verifie("28. IJSS : 649000 proposé", prop("791000", "IJSS mai")[0], "649000");

// ---- 30. Date d'ouverture -------------------------------------------------------------------------
var vieux = fec([["BQ", "20240310", "Amende", [["671200", "Pénalités", 10000, 0], ["512000", "Banque", 0, 10000]]], ["VE", "20241231", "Ventes", [["411000", "Clients", 50000, 0], ["706000", "Prestations", 0, 50000]]]]);
var rel = X.releve(vieux, null, ex("20240101", "20241231"));
r = X.conclut(rel, choix(rel, [["671200", "", { d: "vers", c: "658200" }]]));
verifie("31. exercice ouvert avant 2025 : rien ne s'applique", [r.applicable, r.comptes.length, r.ecritures.length], [false, 0, 0]);
r = X.conclut(rel, choix(rel, [["671200", "", { d: "vers", c: "658200" }]]), { option: true });
verifie("32. option anticipée signalée : analyse faite", [r.applicable, r.anticipe, r.ecritures.length], [true, true, 2]);
verifie("33. exercice décalé ouvert le 01/07/2024 : ne s'applique pas", X.conclut(X.releve(vieux, null, ex("20240701", "20250630")), {}).applicable, false);
verifie("34. exercice ouvert le 01/01/2025 : s'applique", X.conclut(X.releve(vieux, null, ex("20250101", "20251231")), {}).applicable, true);

// ---- 40. Exercice décalé, à-nouveaux, clôture, extournes, comptes vides, plusieurs exercices --------
var N1 = fec([["VE", "20250930", "Ventes", [["411000", "Clients", 300000, 0], ["706000", "Prestations", 0, 300000]]],
  ["BQ", "20250315", "Dégrèvement CFE", [["512000", "Banque", 25000, 0], ["771700", "Dégrèvements d'impôts", 0, 25000]]]]);
var N = fec([
  ["AN", "20251001", "A nouveaux", [["512000", "Banque", 325000, 0], ["448700", "État produits à recevoir", 40000, 0], ["101000", "Capital", 0, 365000]]],
  ["VE", "20260131", "Ventes", [["411000", "Clients", 1200000, 0], ["706000", "Prestations", 0, 1200000]]],
  ["OD", "20260210", "Pénalité à reprendre", [["671200", "Pénalités", 30000, 0], ["467000", "Divers", 0, 30000]]],
  ["OD", "20260211", "Extourne pénalité", [["671200", "Pénalités", 0, 30000], ["467000", "Divers", 30000, 0]]],
  ["BQ", "20260305", "Dégrèvement CFE 2025", [["512000", "Banque", 18000, 0], ["771700", "Dégrèvements d'impôts", 0, 18000]]],
  ["OD", "20260331", "Dégrèvement CFE annulé", [["771700", "Dégrèvements d'impôts", 5000, 0], ["512000", "Banque", 0, 5000]]],
  ["OD", "20260930", "Virement subvention", [["139000", "Subventions inscrites", 70000, 0], ["777000", "Quote-part", 0, 70000]]],
  ["OD", "20260930", "Prix de vente titres", [["462000", "Cessions", 90000, 0], ["775600", "Cessions de titres", 0, 90000]]],
  ["OD", "20260930", "Titres cédés", [["675600", "Titres cédés", 60000, 0], ["261000", "Titres", 0, 60000]]],
  ["OD", "20260930", "Inondation du dépôt", [["671800", "Charges exceptionnelles", 45000, 0], ["512000", "Banque", 0, 45000]]],
  ["BQ", "20261002", "Amende hors exercice", [["671200", "Pénalités", 7000, 0], ["512000", "Banque", 0, 7000]]]]);
rel = X.releve(N, N1, ex("20251001", "20260930"));
var dec = choix(rel, [["771700", "", { d: "vers", c: "758400" }], ["777000", "", { d: "vers", c: "747000" }], ["775600", "", { d: "vers", c: "767100" }], ["675600", "", { d: "vers", c: "667100" }],
  ["671800", "", { d: "garder", m: "evenement", t: "Inondation du 12 septembre 2026" }], ["448700", "", { d: "vers", c: "448200" }]]);
r = X.conclut(rel, dec);
// Exceptionnel avant : 180 − 50 + 700 + 900 − 600 − 450 = 680. Après : −450 (inondation, au 678). Exploitation : 12 000 + 130 + 700. Financier : 900 − 600.
verifie("41. exercice décalé : les trois niveaux", niv(r), { exploitation: [1200000, 83000, 1283000], financier: [0, 30000, 30000], exceptionnel: [68000, -113000, -45000], impots: [0, 0, 0] });
verifie("42. résultat net inchangé, écriture équilibrée", [r.net.avant, r.net.apres, equilibre(r)], [1268000, 1268000, 0]);
verifie("43. compte soldé par une extourne : signalé, rien à trancher", [compte(r, "671200").etat, compte(r, "671200").solde, compte(r, "671200").decision], ["solde", 0, false]);
verifie("44. dégrèvement : net des annulations", [compte(r, "771700").solde, compte(r, "771700").avant], [13000, 25000]);
verifie("45. ligne hors de l'exercice écartée et comptée", rel.hors, 1);
verifie("46. gardé en exceptionnel : le 671 supprimé passe au 678", r.mouvements.filter(function (m) { return m.de === "671800"; }), [{ de: "671800", vers: "678800", montant: -45000, nb: 1 }]);
verifie("47. compte de bilan : solde à-nouveau compris, sans effet sur le résultat", r.mouvements.filter(function (m) { return m.de === "448700"; }), [{ de: "448700", vers: "448200", montant: -40000, nb: 1 }]);
verifie("48. dégrèvement « CFE » : 758400 proposé", X.propositions(rel.lignes.filter(function (l) { return l.libelle === "Dégrèvement CFE 2025"; })[0]).choix.compte, "758400");
var clo = fec([["VE", "20250630", "Ventes", [["411000", "Clients", 100000, 0], ["706000", "Prestations", 0, 100000]]], ["OD", "20251231", "Quote-part", [["139000", "Subventions", 20000, 0], ["777000", "Quote-part", 0, 20000]]],
  ["OD", "20251231", "Détermination du résultat", [["706000", "Prestations", 100000, 0], ["777000", "Quote-part", 20000, 0], ["120000", "Résultat", 0, 120000]]]]);
r = X.conclut(X.releve(clo, null, ex("20250101", "20251231")), {});
verifie("49. écriture de clôture écartée : le 777 garde son solde", [compte(r, "777000") && compte(r, "777000").solde, r.net.avant], [20000, 120000]);

// ---- 50. 672 et 772 : en cours d'exercice puis à la clôture ------------------------------------------
var parti = [["BQ", "20250220", "Facture 2024 oubliée", [["672000", "Charges sur exercices antérieurs", 12000, 0], ["512000", "Banque", 0, 12000]]], ["VE", "20250331", "Ventes T1", [["411000", "Clients", 90000, 0], ["706000", "Prestations", 0, 90000]]]];
r = X.conclut(X.releve(fec(parti), null, ex("20250101", "20251231")), {});
verifie("51. fichier trimestriel : 672 admis en cours d'exercice", [compte(r, "672000").decision, r.nb.regarder, r.nb.trancher], [false, 1, 0]);
r = X.conclut(X.releve(fec(parti.concat([["OD", "20251231", "Ventes T4", [["411000", "Clients", 10000, 0], ["706000", "Prestations", 0, 10000]]]])), null, ex("20250101", "20251231")), {});
verifie("52. à la clôture : 672 à réimputer", [compte(r, "672000").decision, r.nb.trancher], [true, 1]);

// ---- 60. Écritures fiscales, comptes tolérés, refus --------------------------------------------------
var et = function (c) { var x = X.regle(c); return x ? x.etat : ""; };
verifie("61. dérogatoires : écriture fiscale", ["687250", "787250", "687400"].map(et), ["fiscal", "fiscal", "fiscal"]);
verifie("62. 687100, 687500, 678000 et 778000 : sous condition", ["687100", "687500", "678000", "778000"].map(et), ["condition", "condition", "condition", "condition"]);
verifie("63. comptes du plan : rien à dire", ["606100", "626000", "658200", "657200", "747000", "757100", "667300", "448200", "467700", "425700", "481000", "695000", "600000", "120900", "512000", "530000"].map(et).join(""), "");
verifie("64. racines d'un autre règlement : à vérifier", ["754100", "194000", "730000", "791000", "658700"].map(et), ["", "inconnu", "inconnu", "supprime", ""]);
verifie("65. comptes de tiers renumérotés", ["428700", "438700", "448600", "468600", "740000", "667000"].map(et), ["renumerote", "renumerote", "renumerote", "", "preciser", "preciser"]);
var L = { compte: "671800" };
verifie("66. refus : compte supprimé, compte de bilan, même compte, 678 sans motif", ["675000", "471000", "671800", "678000", "12", "658200"].map(function (c) { return !!X.refus(L, c); }), [true, true, true, true, true, false]);
r = X.conclut(e.releve, choix(e.releve, [["671800", "Amende stationnement", { d: "vers", c: "471000" }], ["671800", "Régularisation dossier 2024", { d: "garder", m: "evenement" }]]));
verifie("67. décision incomplète ou refusée : la ligne reste à trancher", [r.nb.trancher, r.ecritures.length], [6, 0]);
r = X.conclut(e.releve, choix(e.releve, [["671800", "Régularisation dossier 2024", { d: "garder", m: "erreur", t: "Charge 2024 omise" }]]));
verifie("68. correction d'erreur : 678800, exceptionnel inchangé", [r.mouvements[0].vers, niv(r).exceptionnel[1], equilibre(r)], ["678800", 0, 0]);
var numeros = X.releve(fec([["OD", "20250105", "Double", [["7780001", "Produit", 0, 500], ["7780001", "Produit", 0, 500], ["512000", "Banque", 1000, 0]]]]), null, ex("20250101", "20251231"));
verifie("69. deux lignes identiques : deux clés", numeros.lignes[0].cle !== numeros.lignes[1].cle, true);

// ---- 70. Accord avec la page Plan de comptes du site ---------------------------------------------------
var ici = {}, page = fs.readFileSync(path.join(__dirname, "../pcg.html"), "utf8"), re2 = /"(\d{6})": "([^"]*)"/g, q;
while ((q = re2.exec(page))) if (/\[\d{6}\]/.test(q[2])) ici[q[1]] = q[2].match(/\[(\d{6})\]/g).map(function (x) { return x.slice(1, 7); });
verifie("71. équivalences lues dans pcg.html", Object.keys(ici).length > 15, true);
// Écarts voulus : le moteur propose la racine du règlement, la page un compte plus précis du cabinet.
var vues = {};
bac.window.PCG.comptes.forEach(function (c) {
  if (!/^\d{6}$/.test(c[0]) || vues[c[0]]) return;
  vues[c[0]] = true;
  var x = X.regle(c[0]);
  if (c[3] === 2) verifie("72. " + c[0] + ", ancien plan sur le site : relevé par le moteur", !!x, true);
  else if (x && (x.etat === "supprime" || x.etat === "renumerote")) verifie("73. " + c[0] + ", plan actuel sur le site, n'est pas dit supprimé", x.etat, "");
});
Object.keys(ici).forEach(function (c) {
  var x = X.regle(c);
  if (!x || !x.vers.length) { verifie("74. " + c + " : une proposition du moteur", false, true); return; }
  var l = X.propositions({ compte: c, libelle: "", nom: "", montant: 1 }).liste.map(function (y) { return y.compte; });
  if (X.compteGarde({ compte: c })) l.push(X.compteGarde({ compte: c }));
  ici[c].forEach(function (v) {
    verifie("74. " + c + " vers " + v + ", comme la page Plan de comptes", l.some(function (y) { var k = y.replace(/0+$/, ""); return v.indexOf(k) === 0 || k.indexOf(v.replace(/0+$/, "")) === 0; }), true);
  });
});

// Tout compte proposé, écrit sur six chiffres, existe dans le plan de comptes actuel du site.
var actuels = {};
bac.window.PCG.comptes.forEach(function (c) { if (c[3] !== 2) actuels[c[0]] = true; });
X.REGLES.forEach(function (x) { x.vers.forEach(function (v) { while (v.length < 6) v += "0"; if (!actuels[v]) verifie("75. " + x.racine + " : le " + v + " existe au plan du site", false, true); }); });
verifie("75. comptes gardés en exceptionnel : au plan du site", [X.compteGarde({ compte: "671800" }), X.compteGarde({ compte: "771800" })].map(function (c) { return [c, !!actuels[c]]; }), [["678800", true], ["778000", true]]);
verifie("76. 672 : le compte du site pour les exercices antérieurs est proposé, sans être choisi", [X.propositions({ compte: "672000", libelle: "Facture 2024", nom: "" }).liste.some(function (y) { return y.compte === "658702"; }), X.propositions({ compte: "672000", libelle: "Facture 2024", nom: "" }).choix], [true, null]);
verifie("77. vol d'un véhicule remboursé au 791 : 757200 parmi les comptes possibles", X.propositions({ compte: "791000", libelle: "Vol du véhicule", nom: "" }).choix.compte, "757200");

// ---- 80. Relecture du 30/12/2026 -------------------------------------------------------------------------
// Intitulés complets de l'ancien plan : ils ne doivent jamais mener à l'impôt sur les bénéfices.
var pr = function (c, nom, lib, m) { var x = X.propositions({ compte: c, nom: nom, libelle: lib, montant: m || 1 }).choix; return x && x.compte; };
var DEG = "Dégrèvements d'impôts autres qu'impôts sur les bénéfices", RAP = "Rappels d'impôts (autres qu'impôts sur les bénéfices)";
verifie("81. dégrèvement CFE 2024 : 758400", [pr("771700", DEG, "Dégrèvement CFE 2024"), pr("771700", DEG, DEG)], ["758400", "758400"]);
verifie("81. rappel CFE 2023 : 638000", [pr("671700", RAP, "Rappel CFE 2023"), pr("671700", RAP, RAP)], ["638000", "638000"]);
verifie("81. impôt sur les bénéfices : 695000", [pr("771700", DEG, "Dégrèvement IS 2022"), pr("671700", RAP, "Rappel IS 2022"), pr("771800", "", "Dégrèvement impôt sur les sociétés")], ["695000", "695000", "695000"]);
verifie("82. l'intitulé seul ne désigne rien", [pr("771700", DEG, "Remboursement"), pr("671800", "Pénalités et amendes", "Régularisation")], [null, null]);
verifie("83. 6238 pour un don courant, pas pour un mécénat", [pr("671300", "Dons", "Don courant kermesse"), pr("671300", "Dons, libéralités", "Don Fondation du patrimoine"), pr("671300", "Dons", "Mécénat")], ["623800", null, null]);
verifie("84. 681200 : relevé, frais d'émission au 686200 en financier, autre charge sans proposition", [et("681200"), pr("681200", "", "Dotation frais d'émission emprunt"), X.niveau("686200"), pr("681200", "Charges à répartir", "Étalement travaux")], ["supprime", "686200", "financier", null]);
verifie("84. 6862 et 44811 : au texte du plan", [plat(prevus["6862"]), plat(prevus["44811"])], [plat(X.COMPTES["6862"][0]), "charges fiscales sur conges a payer"]);
var bil = function (l) { return X.conclut(X.releve(fec(l.map(function (x) { return ["OD", "20251231", "Écriture", [x, ["631000", "Taxe", x[3], x[2]]]]; })), null, ex("20250101", "20251231")), {}); };
r = bil([["448200", "Charges fiscales sur congés à payer", 0, 9900], ["448700", "Produits à recevoir", 4000, 0]]);
verifie("85. 448200 créditeur : relevé, 448110 à vérifier, 448700 prévenu du mélange", [compte(r, "448200").decision, X.propositions(compte(r, "448200").lignes[0]).choix.compte, X.propositions(compte(r, "448200").lignes[0]).pourquoi, /mélanger/.test(compte(r, "448700").avis)], [true, "448110", "à vérifier", true]);
r = bil([["448200", "État - Produits à recevoir", 9900, 0], ["448700", "Produits à recevoir", 4000, 0]]);
verifie("85. 448200 débiteur au sens actuel : rien, et le 448700 y va", [!!compte(r, "448200"), compte(r, "448700").avis, X.refus({ compte: "448700" }, "448200")], [false, "", ""]);
verifie("86. 740000 : subdivision à préciser, à trancher, refusé comme destination", [et("740000"), !!X.refus({ compte: "791000" }, "740000"), pr("740000", "", "Subvention Région")], ["preciser", true, "741000"]);
var nul = function (a, b) { return compte(X.conclut(X.releve(fec([["BQ", "20250301", a, [["671800", "CE", 5000, 0], ["512000", "B", 0, 5000]]], ["BQ", "20250901", b, [["512000", "B", 5000, 0], ["671800", "CE", 0, 5000]]]]), null, ex("20250101", "20251231")), {}), "671800"); };
verifie("87. solde nul, natures différentes : à regarder ligne par ligne", [nul("Amende", "Indemnité reçue").decision, /même nature/.test(nul("Amende", "Indemnité reçue").avis)], [true, true]);
verifie("87. solde nul par extourne ou même libellé : rien à reclasser", [nul("Amende", "Extourne").etat, nul("Amende URSSAF", "Amende mars").etat], ["solde", "solde"]);
// Intitulé proposé : celui du plan mot pour mot, hors précision entre parenthèses et subdivisions du site.
var texte = plat(P.slice(132, 149).join(" "));
Object.keys(X.COMPTES).forEach(function (c) {
  var t = X.COMPTES[c][0];
  if (/subdivision du/.test(t)) return;
  verifie("88. " + c + " : intitulé du plan", [t, t.replace(/ \([^)]*\)$/, "")].some(function (x) { return texte.indexOf(c + " " + plat(x)) !== -1; }), true);
});

console.log(echecs ? "\n" + echecs + " échec(s) sur " + faits + "." : "\nTous les contrôles sont bons (" + faits + ").");
process.exit(echecs ? 1 : 0);
