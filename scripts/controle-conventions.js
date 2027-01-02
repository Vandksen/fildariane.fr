// Contrôles du moteur « Conventions réglementées » (conventions-moteur.js) et de la recherche commune avec le Navigateur
// (recherche-moteur.js). À lancer depuis la racine du dépôt : node scripts/controle-conventions.js
// Cas calculés à la main ; sociétés et personnes fictives.
"use strict";
var F = require("../fec-moteur.js"), S = require("../recherche-moteur.js"), C = require("../conventions-moteur.js");
var echecs = 0, faits = 0;
function verifie(nom, obtenu, attendu) {
  var bon = JSON.stringify(obtenu) === JSON.stringify(attendu);
  faits++;
  if (!bon) echecs++;
  console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : obtenu " + JSON.stringify(obtenu) + ", attendu " + JSON.stringify(attendu)));
}
var TITRES = "JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise";
// Une écriture : [journal, AAAAMMJJ, libellé, [[compte, intitulé, débit, crédit, aux, nom aux, pièce], …]], en euros.
function fec(ecritures) {
  var l = [TITRES];
  ecritures.forEach(function (e, i) { e[3].forEach(function (c) { l.push([e[0], e[0], i + 1, e[1], c[0], c[1], c[4] || "", c[5] || "", c[6] || "P" + (i + 1), e[1], e[2], c[2] || 0, c[3] || 0, "", "", e[1], "", ""].join("\t")); }); });
  return F.lire(l.join("\n"), "123456782FEC20251231.txt");
}
var EX = { debut: { a: 2025, m: 1, j: 1 }, fin: { a: 2025, m: 12, j: 31 } };
function classeDe(o, pers, forme) { return C.classe(C.propose(o, pers, forme)); }
function dossier(forme, pers, ops, plus) { return Object.assign({ forme: forme, personnes: pers, ops: ops, reponses: {}, textes: {}, motifs: {}, oubli: ["n", "n", "n", "n"], societe: "SOCIETE ESSAI", cloture: "31/12/2025", lu: true }, plus || {}); }
function texte(d, r) { return C.document(d, r).map(function (b) { return (b.texte || "") + (b.lignes || []).join("\n"); }).join("\n"); }

// ---- 10. Exemple du site --------------------------------------------------------------------
var e = C.exemple(), ops = C.releve(e.n, e.p, e.ex, e.personnes), par = {};
ops.forEach(function (o) { par[o.cle] = o; });
verifie("11. équilibre des deux exercices de l'exemple", [e.n, e.p].map(function (f) { return f.lignes.reduce(function (t, l) { return t + l.debit - l.credit; }, 0); }), [0, 0]);
verifie("12. opérations relevées : montant, N-1, écritures", ops.map(function (o) { return [o.cle, o.montant, o.avant, o.nb]; }), [
  ["a|cc", 41230, 0, 3], ["b|cc", 0, 0, 1], ["c|loyer", 1800000, 1740000, 12], ["d|prestation", 960000, 0, 4], ["a|bien", 1450000, 0, 1], ["a|remuneration", 3600000, 3600000, 12], ["b|vente", 64000, 0, 2], ["?613500|loyer", 360000, 360000, 12]]);
verifie("13. compte courant : ouverture, apports, retraits, intérêts, clôture", ["ouverture", "apports", "retraits", "interets", "cloture", "mini"].map(function (k) { return par["a|cc"].courant[k]; }), [1850000, 500000, 320000, 41230, 2071230, 0]);
verifie("14. classement proposé", ops.map(function (o) { return classeDe(o, e.personnes, "sarl"); }), ["reglementee", "reglementee", "reglementee", "trancher", "reglementee", "trancher", "trancher", "trancher"]);
// 87. Montant repris = total des écritures dépliées.
verifie("15. montant égal au total des lignes", ops.filter(function (o) { return o.nature !== "cc"; }).every(function (o) { return o.montant === o.lignes.reduce(function (t, l) { return t + l.montant; }, 0); }), true);
verifie("16. rythme", [par["c|loyer"].rythme, par["d|prestation"].rythme, par["a|bien"].rythme], ["chaque mois", "chaque trimestre", ""]);

// ---- 20. Recherche ---------------------------------------------------------------------------
var T = S.motsEntiers("VIR MARINE LOISIRS\nSCI-TILLEULS DUPONT/LOYER");
verifie("21. MARIN ne trouve pas MARINE", [S.trouveEntier(T, "MARIN"), S.trouveEntier(T, "marine"), S.trouveEntier(T, "sci tilleuls"), S.trouveEntier(T, "Dupont"), S.trouveEntier(T, "marin*"), S.trouveEntier(T, "loisirs sci")], [false, true, true, true, true, false]);
verifie("22. deux personnes citées : à attribuer", C.citees(S.motsEntiers("CLAIRE ET PAUL MARCHAL, CLAIRE MARCHAL"), e.personnes), { id: "", sur: false, ids: ["a", "b"] });
verifie("23. société dont le nom contient celui d'un associé", C.citees(S.motsEntiers("MARCHAL CONSEIL"), e.personnes).id, "d");
verifie("24. nom de famille seul, deux homonymes", C.citees(S.motsEntiers("VIR MARCHAL"), e.personnes), { id: "", sur: false, ids: ["a", "b"] });
verifie("25. recherche libre : mot, mot entier", [C.cherche([e.n], "tilleul").length, C.cherche([e.n], "tilleul", true).length, C.cherche([e.n], "scanner locamed").length], [60, 0, 12]);

// ---- 30. Montants ----------------------------------------------------------------------------
var P = [{ id: "g", civ: "Monsieur", nom: "Jean MARIN", type: "physique", dirigeant: true, associe: true, part: 50, lien: "", variantes: "" }, { id: "s", nom: "SCI DU PORT", type: "societe", part: null, lien: "g", variantes: "" }];
var f = fec([
  ["AN", "20250101", "A nouveau", [["401000", "Fournisseurs", 0, 1200, "FP", "SCI DU PORT"], ["512000", "Banque", 1200]]],
  ["ACH", "20250301", "FACTURE LOYER", [["613200", "Locations", 1000], ["445660", "TVA", 200], ["401000", "Fournisseurs", 0, 1200, "FP", "SCI DU PORT"]]],
  ["BQ", "20250315", "VIR SCI DU PORT", [["401000", "Fournisseurs", 600, 0, "FP", "SCI DU PORT"], ["512000", "Banque", 0, 600]]],
  ["BQ", "20250415", "VIR SCI DU PORT", [["401000", "Fournisseurs", 600, 0, "FP", "SCI DU PORT"], ["512000", "Banque", 0, 600]]],
  ["ACH", "20250501", "AVOIR SCI DU PORT", [["613200", "Locations", 0, 100], ["445660", "TVA", 0, 20], ["401000", "Fournisseurs", 120, 0, "FP", "SCI DU PORT"]]],
  ["ACH", "20250601", "MARINE LOISIRS", [["606300", "Fournitures", 50], ["401000", "Fournisseurs", 0, 50, "FM", "MARINE LOISIRS"]]],
  ["ACH", "20250630", "ACHATS JUIN", [["606400", "Fournitures", 70, 0, "", "", "X1"], ["401000", "Fournisseurs", 0, 70, "FM", "MARINE LOISIRS", "X1"], ["615000", "Entretien", 30, 0, "", "", "X2"], ["401000", "Fournisseurs", 0, 30, "FP", "SCI DU PORT", "X2"]]]
]);
var o = C.releve(f, null, EX, P);
verifie("31. facture réglée en deux fois, avoir déduit, à-nouveaux écartés", o.map(function (x) { return [x.cle, x.montant]; }), [["s|loyer", 90000], ["s|achat", 3000]]);
// 81. Loyer au nom du gérant : jamais « aucune convention ».
var d = dossier("sarl", P, o), r = C.conclut(d);
verifie("32. loyer du gérant : pas de phrase « aucune convention »", [r.complet, r.nb.reglementee, /Aucune convention/.test(texte(d, r))], [false, 1, false]);
d = dossier("sarl", P, [], {}); r = C.conclut(d);
verifie("33. rien relevé, tout répondu : phrase écrite", [r.complet, /Aucune convention visée à l'article L. 223-19/.test(texte(d, r))], [true, true]);
d = dossier("sarl", P, [], { oubli: ["n", "n", "", "n"] }); r = C.conclut(d);
verifie("34. une question sans réponse bloque", [r.complet, /Aucune convention/.test(texte(d, r))], [false, false]);
d = dossier("sarl", P, [], { oubli: ["n", "o", "n", "n"] });
verifie("35. caution signalée, non décrite : bloque", C.conclut(d).complet, false);
d = dossier("sarl", P, [], { lu: false });
verifie("36. aucune comptabilité : pas de phrase négative", C.conclut(d).complet, false);

// ---- 40. Personnes visées ---------------------------------------------------------------------
function assoc(part, plus) { return Object.assign({ id: "x", nom: "Luc BRUN", type: "physique", dirigeant: false, associe: true, part: part, lien: "" }, plus || {}); }
verifie("41. SAS : 10 % non visé, 10,01 % visé", [C.visee(assoc(10), [], "sas"), C.visee(assoc(10.01), [], "sas")], ["n", "o"]);
verifie("42. SAS : part inconnue, à trancher ; SARL : tout associé", [C.visee(assoc(null), [], "sas"), C.visee(assoc(1), [], "sarl")], ["", "o"]);
verifie("43. liens en boucle : pas de blocage", C.visee({ id: "m", lien: "n" }, [{ id: "m", lien: "n" }, { id: "n", lien: "m" }], "sas"), "");
verifie("44. société liée à un associé de SAS à 5 % : à trancher", C.visee({ id: "z", type: "societe", lien: "x" }, [assoc(5)], "sas"), "");

// ---- 50. Compte courant débiteur -----------------------------------------------------------------
var deb = fec([["BQ", "20250210", "RETRAIT", [["455100", "C/C Luc BRUN", 800], ["512000", "Banque", 0, 800]]], ["BQ", "20250220", "REMISE", [["512000", "Banque", 900], ["455100", "C/C Luc BRUN", 0, 900]]]]);
var b = [assoc(20)], od = C.releve(deb, null, EX, b);
verifie("51. SARL : débiteur en cours d'année, associé non gérant : interdit", [od[0].courant.mini, classeDe(od[0], b, "sarl")], [-80000, "interdite"]);
verifie("52. SAS : associé non dirigeant, question laissée ouverte", classeDe(od[0], b, "sas"), "trancher");
r = C.conclut(dossier("sarl", b, od));
verifie("53. alerte rouge", r.alertes.some(function (a) { return a.grave && /interdite/.test(a.t); }), true);

// ---- 60. Formes ---------------------------------------------------------------------------------
["sarlu", "sasu"].forEach(function (k) { var dd = dossier(k, P, [o[0]]), rr = C.conclut(dd), t = texte(dd, rr); verifie("61. " + k + " : mention au registre, sans rapport spécial", [rr.sortie, /RAPPORT SPÉCIAL/.test(t), /REGISTRE/.test(t)], ["registre", false, true]); });
r = C.conclut(dossier("sci", P, o));
verifie("62. SCI : liste seule et alerte", [r.sortie, r.alertes.length], ["liste", 1]);
var ngl = [Object.assign({}, P[0], { associe: false, part: null }), P[1]];
var direct = { cle: "m", manuelle: true, personne: "g", nature: "pret", comptes: [], montant: 0, lignes: [], tiers: [], candidats: [], incertaines: 0, nb: 0, rythme: "", avant: null, suivi: "nouvelle" };
verifie("63. gérant non associé, sans commissaire aux comptes : approbation préalable", C.conclut(dossier("sarl", ngl, [direct])).alertes.some(function (a) { return /préalable/.test(a.t); }), true);
r = C.conclut(dossier("sarl", e.personnes, ops));
verifie("64. vote : le bail exclut la gérante de la SCI", Object.keys(r.votes).map(function (k) { return [k, r.votes[k].map(function (x) { return x.cle; })]; }), [["a", ["a|cc", "c|loyer", "a|bien"]], ["b", ["b|cc"]]]);

// ---- 70. Tri --------------------------------------------------------------------------------------
[["n....", "champ"], ["oo...", "interdite"], ["ono..", "hors"], ["onnn.", "reglementee"], ["onnoo", "libre"], ["onnon", "reglementee"], ["onnox", "trancher"], ["x....", "trancher"], [".....", "trancher"]].forEach(function (c) { verifie("71. réponses " + c[0], C.classe(c[0].split("").map(function (x) { return x === "." ? "" : x; })), c[1]); });
d = dossier("sarl", e.personnes, [par["b|vente"]], { reponses: { "b|vente": ["o", "n", "n", "o", "o"] } });
verifie("72. libre sans motif : bloque ; avec motif : complet", [C.conclut(d).complet, C.conclut(Object.assign({}, d, { motifs: { "b|vente": "Tarif public" } })).complet], [false, true]);

console.log("\n" + faits + " contrôles, " + echecs + " échec" + (echecs > 1 ? "s" : ""));
if (echecs) process.exit(1);
