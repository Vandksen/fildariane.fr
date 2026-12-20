// Contrôles du moteur de la Supervision de la tenue, sur le FEC de démonstration.
// À lancer depuis la racine du dépôt : node scripts/controle-supervision-tenue.js
"use strict";
var F = require("../fec-moteur.js");
var S = require("../supervision-tenue-moteur.js");
var D = require("../supervision-tenue-demo.js");
var echecs = 0;
function verifie(nom, obtenu, attendu) {
  var bon = obtenu === attendu;
  if (!bon) echecs++;
  console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : obtenu " + JSON.stringify(obtenu) + ", attendu " + JSON.stringify(attendu)));
}
var r = F.lire(D.texte(), D.nom);
verifie("FEC de démonstration lu sans rejet", r.rejets.length, 0);
var a = S.analyser(r);
function de(ctrl, mot) { return a.constats.filter(function (c) { return c.controle === ctrl && (!mot || (c.compte + " " + c.correction).indexOf(mot) !== -1); }); }

verifie("Exercice 2026", a.exercice.debut + "-" + a.exercice.fin, "01/01/2026-31/12/2026");
verifie("Arrêté au 30/09/2026", a.exercice.arrete, "30/09/2026");
verifie("Régime de TVA détecté : mensuel", a.regimeTva, "mensuel");
verifie("Salariés détectés", a.salaries, true);

verifie("21 numéro FA0020 en double", de("21", "FA0020").length, 1);
verifie("21 trou FA0012", de("21", "FA0012").length, 1);
verifie("22 TTC faux sur FA0008", de("22", "FA0008").length, 1);
verifie("22 écart de 100 €", de("22", "FA0008")[0].montant, 10000);
verifie("23 vente sans TVA FA0010", de("23", "FA0010").length, 1);
verifie("24 pièce hors exercice FA0016", de("24", "FA0016").length, 1);
verifie("24 en rouge", de("24", "FA0016")[0].importance, "rouge");
verifie("31 achat en double BUREAU PLUS", de("31", "BUREAU PLUS").length, 1);
verifie("32 vente en double FA0020", de("32", "FA0020").length, 1);
verifie("33 prélèvement importé deux fois", de("33", "FREE MOBILE").length, 1);
verifie("41 client C004 non lettré ancien", de("41", "C004").length, 1);
verifie("41 hors paires : rien pour C002", de("41", "C002").length, 0);
verifie("42 paire FA0018 sur C002", de("42", "C002").length, 1);
verifie("43 GARAGE CENTRAL débiteur de 600 €", de("43", "GARAGE")[0].montant, 60000);
verifie("51 caisse créditrice le 10/02", de("51", "10/02/2026").length, 1);
verifie("51 solde de −100 €", de("51")[0].montant, -10000);
verifie("51 piste égale au montant", de("51")[0].piste.lignes[3][2], -10000);
verifie("52 caisse au-delà de 5 000 €", de("52", "7 100,00").length, 1);
verifie("61 compte d'attente de −1 200 €", de("61")[0].montant, -120000);
verifie("62 piste vers FA0004", de("62", "FA0004").length, 1);
verifie("71 taux de 19 % sur FA0014", de("71", "FA0014").length, 1);
verifie("71 achat à taux mêlés EP-4410 : pas d'alerte", de("71", "EP-4410").length, 0);
verifie("71 achat avec TVA au-delà de 20 % EP-5120", de("71", "EP-5120").length, 1);
verifie("31 loyer mensuel à référence « Bail » : pas de doublon", de("31", "SCI DU MARCHÉ").length + de("31", "Bail").length, 0);
verifie("72 cadeaux", de("72", "Cadeaux").length, 1);
verifie("72 hébergement", de("72", "VC-301").length, 1);
verifie("72 essence", de("72", "SP-9021").length, 1);
verifie("72 pas d'alerte sur l'entretien du garage", de("72", "GC-112").length, 0);
verifie("73 écart de TVA de mars : 100 €", de("73", "mars")[0].montant, 10000);
verifie("73 seul mois en écart", de("73").length, 1);
verifie("81 paie d'avril manquante", de("81", "avril").length, 1);
verifie("81 seul mois manquant", de("81").length, 1);
verifie("82 OD de TVA de juin manquante", de("82", "juin").length, 1);
verifie("82 seule période manquante", de("82").length, 1);

// Chaque constat suit le format de la revue : « compte : correction », puis la justification.
verifie("Colonne fusionnée « compte : correction »", a.constats.every(function (c) { return c.point === c.compte + " : " + c.correction; }), true);
verifie("Tous les constats ont compte, correction et justification", a.constats.every(function (c) { return c.compte && c.correction && c.justification; }), true);
verifie("Identifiants uniques", a.constats.length, Object.keys(a.constats.reduce(function (o, c) { o[c.id] = 1; return o; }, {})).length);
// Chaque piste de calcul tombe juste : la dernière ligne « = » égale le résultat des lignes qui précèdent.
var pistesJustes = a.constats.filter(function (c) { return c.piste; }).every(function (c) {
  var l = c.piste.lignes, der = l[l.length - 1];
  if (der[0] !== "=" || false) return true;
  var t = 0;
  l.slice(0, -1).forEach(function (x) { t += x[0] === "−" ? -x[2] : x[2]; });
  return t === der[2];
});
verifie("Pistes de calcul justes au centime", pistesJustes, true);

// Réglages : régime forcé, sans salariés, plafond de caisse relevé.
var b = S.analyser(r, { regimeTva: "trimestriel", salaries: "non", plafondCaisse: 1000000 });
verifie("Régime forcé trimestriel", b.regimeTva, "trimestriel");
verifie("Sans salariés : pas de contrôle 81", b.constats.filter(function (c) { return c.controle === "81"; }).length, 0);
verifie("Plafond 10 000 € : pas de contrôle 52", b.constats.filter(function (c) { return c.controle === "52"; }).length, 0);
verifie("Démo détectée en engagement", a.methodeDetectee, "engagement");

// Comptabilité de trésorerie : petit FEC fictif, écritures de banque centralisées par jour.
var tl = ["JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise"];
var nt = 0;
function lt2(num, date, compte, lib, d, c) { tl.push(["BQ", "Banque", num, date, compte, "Compte " + compte, "", "", "R" + num, date, lib, d, c, "", "", date, "", ""].join("\t")); }
for (var mt = 1; mt <= 6; mt++) {
  var dm = "2026" + (mt < 10 ? "0" : "") + mt + "10", n0 = "B" + mt;
  lt2(n0, dm, "70620000", "VIR HONORAIRES A" + mt, "0,00", "1000,00");
  lt2(n0, dm, "44571200", "VIR HONORAIRES A" + mt, "0,00", "200,00");
  lt2(n0, dm, "70620000", "VIR HONORAIRES B" + mt, "0,00", "500,00");
  lt2(n0, dm, "44571200", "VIR HONORAIRES B" + mt, "0,00", "100,00");
  if (mt !== 4) lt2(n0, dm, "64110000", "VIR SALAIRE", "1500,00", "0,00");     // 81 : avril sans salaire
  lt2(n0, dm, "51210000", "Centralisation", mt === 4 ? "1800,00" : "300,00", "0,00");
}
lt2("B9", "20260620", "70620000", "VIR HONORAIRES SANS TVA", "0,00", "800,00");   // 23
lt2("B9", "20260620", "70620000", "VIR HONORAIRES TAUX FAUX", "0,00", "1000,00"); // 71 : 15 %
lt2("B9", "20260620", "44571200", "VIR HONORAIRES TAUX FAUX", "0,00", "150,00");
lt2("B9", "20260620", "51210000", "Centralisation", "1950,00", "0,00");
lt2("B10", "20260705", "62600000", "PRLV TELEPHONE", "50,00", "0,00");          // 31 : prélèvement en double
lt2("B10", "20260705", "44566000", "PRLV TELEPHONE", "10,00", "0,00");
lt2("B10", "20260705", "51210000", "Centralisation", "0,00", "60,00");
lt2("B11", "20260706", "62600000", "PRLV TELEPHONE", "50,00", "0,00");
lt2("B11", "20260706", "44566000", "PRLV TELEPHONE", "10,00", "0,00");
lt2("B11", "20260706", "51210000", "Centralisation", "0,00", "60,00");
var rt = F.lire(tl.join("\n") + "\n", "888888888FEC20261231.txt");
verifie("FEC de trésorerie lu sans rejet", rt.rejets.length, 0);
var at = S.analyser(rt, { regimeTva: "aucun" });
function deT(ctrl, mot) { return at.constats.filter(function (c) { return c.controle === ctrl && (!mot || (c.compte + " " + c.correction).indexOf(mot) !== -1); }); }
verifie("Trésorerie détectée", at.methode, "tresorerie");
verifie("Trésorerie : un seul point 23 pour les recettes sans TVA", deT("23").length, 1);
verifie("Trésorerie : 71 sur la recette à 15 %", deT("71", "TAUX FAUX").length, 1);
verifie("Trésorerie : pas de 71 sur les recettes à 20 % regroupées", deT("71", "HONORAIRES A").length + deT("71", "HONORAIRES B").length, 0);
verifie("Trésorerie : 31 sur le prélèvement en double", deT("31", "TELEPHONE").length, 1);
verifie("Trésorerie : 81 seulement pour avril", deT("81").length === 1 && deT("81", "avril").length === 1, true);
verifie("Trésorerie : pas de contrôles de tiers", deT("41").length + deT("42").length + deT("43").length, 0);
verifie("Méthode forcée en engagement", S.analyser(rt, { methode: "engagement", regimeTva: "aucun" }).methode, "engagement");

// ---- Corrections du tour 1 (agent de contrôle) : petits FEC fictifs ----
var ENTETE = "JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise";
function fec(lignes) {
  // ligne : [journal, num, date AAAAMMJJ, compte, débit, crédit, aux, pièce, libellé, lettrage]
  return F.lire([ENTETE].concat(lignes.map(function (x) {
    var e = function (v) { return (v || 0).toFixed(2).replace(".", ","); };
    return [x[0], x[0], x[1], x[2], x[3], "Compte " + x[3], x[6] || "", x[6] ? "Tiers " + x[6] : "", x[7] || "P" + x[1], x[2], x[8] || "Opération " + x[1], e(x[4]), e(x[5]), x[9] || "", x[9] ? x[2] : "", x[2], "", ""].join("\t");
  })).join("\n") + "\n", "777777777FEC20261231.txt");
}
function cnt(res, ctrl, imp) { return res.constats.filter(function (c) { return c.controle === ctrl && (!imp || c.importance === imp); }).length; }
var opt = { regimeTva: "aucun", salaries: "non" };
// Assez de lignes de tiers pour être détecté en engagement
var tiersFond = [];
for (var q = 1; q <= 6; q++) {
  tiersFond.push(["AC", "T" + q, "2026010" + q, "40100000", 0, 120, "F9", "FT" + q, "", "A"]);
  tiersFond.push(["AC", "T" + q, "2026010" + q, "60610000", 100, 0]);
  tiersFond.push(["AC", "T" + q, "2026010" + q, "44566000", 20, 0]);
  tiersFond.push(["BQ", "R" + q, "2026010" + q, "40100000", 120, 0, "F9", "", "", "A"]);
  tiersFond.push(["BQ", "R" + q, "2026010" + q, "51200000", 0, 120]);
}
// C1 : tickets Z
var z = fec(tiersFond.concat([
  ["VE", "Z1", "20260131", "53000000", 240, 0], ["VE", "Z1", "20260131", "51130000", 960, 0], ["VE", "Z1", "20260131", "70100000", 0, 1000], ["VE", "Z1", "20260131", "44571000", 0, 200],
  ["VE", "Z2", "20260228", "53000000", 240, 0], ["VE", "Z2", "20260228", "51130000", 1000, 0], ["VE", "Z2", "20260228", "70100000", 0, 1000], ["VE", "Z2", "20260228", "44571000", 0, 200],
  ["VE", "Z3", "20260331", "53000000", 500, 0], ["VE", "Z3", "20260331", "70100000", 0, 500],
  ["VE", "Z4", "20260430", "51130000", 600, 0], ["VE", "Z4", "20260430", "70100000", 0, 500], ["VE", "Z4", "20260430", "44571000", 0, 100],
  ["VE", "Z5", "20260430", "51130000", 600, 0], ["VE", "Z5", "20260430", "70100000", 0, 500], ["VE", "Z5", "20260430", "44571000", 0, 100]
]));
var az = S.analyser(z, opt);
verifie("C1 : FEC fictif à tickets Z en engagement", az.methode, "engagement");
verifie("C1 : Z correct sans alerte 22, 23, 71", az.constats.filter(function (c) { return /^(22|23|71)$/.test(c.controle) && c.correction.indexOf("Z1") === -1 && (c.compte.indexOf("Z1 ") !== -1 || c.compte.indexOf("n° Z1 ") !== -1); }).length, 0);
verifie("C1 : Z faux donne un 22 rouge de 40 €", az.constats.filter(function (c) { return c.controle === "22" && c.importance === "rouge"; }).map(function (c) { return c.montant; }).join(), "4000");
verifie("C1 : Z sans TVA donne un 23", cnt(az, "23"), 1);
verifie("C1 : deux Z identiques le même jour donnent un 32", cnt(az, "32", "rouge"), 1);
// C2 : TVA juste sur la journée, saisie sous un autre libellé (trésorerie)
var tj = fec([
  ["BQ", "J1", "20260110", "70620000", 0, 1000, "", "", "VIR A"], ["BQ", "J1", "20260110", "44571200", 0, 300, "", "", "VIR A"],
  ["BQ", "J1", "20260110", "70620000", 0, 500, "", "", "VIR B"], ["BQ", "J1", "20260110", "51200000", 1800, 0, "", "", "Centralisation"],
  ["BQ", "J2", "20260111", "62600000", 10, 0, "", "", "PRLV X"], ["BQ", "J2", "20260111", "44566000", 30, 0, "", "", "PRLV X"],
  ["BQ", "J2", "20260111", "60610000", 200, 0, "", "", "CB Y"], ["BQ", "J2", "20260111", "64110000", 3000, 0, "", "", "VIR SAL"],
  ["BQ", "J2", "20260111", "51200000", 0, 3240, "", "", "Centralisation"],
  ["BQ", "J3", "20260112", "62600000", 10, 0, "", "", "PRLV X"], ["BQ", "J3", "20260112", "44566000", 30, 0, "", "", "PRLV X"],
  ["BQ", "J3", "20260112", "60610000", 100, 0, "", "", "CB Y"], ["BQ", "J3", "20260112", "64110000", 3000, 0, "", "", "VIR SAL"],
  ["BQ", "J3", "20260112", "51200000", 0, 3140, "", "", "Centralisation"]
]);
var atj = S.analyser(tj, opt);
verifie("C2 : trésorerie détectée", atj.methode, "tresorerie");
verifie("C2 : recette sans TVA d'une journée juste : pas de 23", cnt(atj, "23"), 0);
verifie("C2 : TVA de la journée juste : pas de 71 en vente", atj.constats.filter(function (c) { return c.controle === "71" && c.compte.indexOf("10/01") !== -1; }).length, 0);
verifie("C2 : achat juste sur la journée (606 de 200) : pas de 71", atj.constats.filter(function (c) { return c.controle === "71" && c.compte.indexOf("11/01") !== -1; }).length, 0);
verifie("C2 : achat faux sur la journée (606 de 100) : un 71", atj.constats.filter(function (c) { return c.controle === "71" && c.compte.indexOf("12/01") !== -1; }).length, 1);
verifie("C2 : le cas B9 garde son 23 et son 71", deT("23").length + deT("71", "TAUX FAUX").length, 2);
// C3 : caisse centralisée en fin de mois
function caisse(z) {
  return fec(tiersFond.concat([
    ["AN", "A0", "20260101", "53000000", 100, 0], ["AN", "A0", "20260101", "10100000", 0, 100],
    ["BQ", "C1", "20260110", "51200000", 300, 0], ["BQ", "C1", "20260110", "53000000", 0, 300],
    ["BQ", "C2", "20260120", "51200000", 200, 0], ["BQ", "C2", "20260120", "53000000", 0, 200],
    ["VE", "ZC", "20260131", "53000000", z, 0], ["VE", "ZC", "20260131", "70100000", 0, z / 1.2], ["VE", "ZC", "20260131", "44571000", 0, z - z / 1.2]
  ]));
}
var ac1 = S.analyser(caisse(800), opt), ac2 = S.analyser(caisse(300), opt);
verifie("C3 : Z de 800 en fin de mois : pas de 51 rouge", cnt(ac1, "51", "rouge"), 0);
verifie("C3 : Z de 800 : un 51 vert (centralisation)", cnt(ac1, "51", "vert"), 1);
verifie("C3 : Z de 300 : caisse négative en fin de mois, 51 rouge", cnt(ac2, "51", "rouge"), 1);
// C4 : mois sans TVA (trésorerie)
var m25 = [];
for (q = 1; q <= 7; q++) {
  var dq = "20260" + q + "15", sansT = q === 7;
  m25.push(["BQ", "M" + q, dq, "70620000", 0, sansT ? 1500 : 1000, "", "", "VIR CLIENT " + q]);
  if (!sansT) m25.push(["BQ", "M" + q, dq, "44571200", 0, 200, "", "", "VIR CLIENT " + q]);
  m25.push(["BQ", "M" + q, dq, "51200000", sansT ? 1500 : 1200, 0, "", "", "Centralisation"]);
}
var a25 = S.analyser(fec(m25), opt);
verifie("C4 : mois sans TVA : un 25 rouge sur juillet", a25.constats.filter(function (c) { return c.controle === "25" && c.importance === "rouge" && c.compte.indexOf("juillet") !== -1; }).length, 1);
verifie("C4 : ses opérations sortent du 23", cnt(a25, "23"), 0);
// C5 : doublons d'achat
function achat(num, date, piece, ht, tva, tiers) { return [["AC", num, date, "40100000", 0, ht + tva, tiers || "F1", piece], ["AC", num, date, "60610000", ht, 0, "", piece], ["AC", num, date, "44566000", tva, 0, "", piece]]; }
var a31 = S.analyser(fec(tiersFond.concat(achat("X1", "20260301", "F-101", 100, 20), achat("X2", "20260301", "F-102", 100, 20),
  achat("Y1", "20260305", "7097", 9.10, 0.50, "F2"), achat("Y2", "20260307", "79950", 9.08, 0.52, "F2"))), opt);
verifie("C5 : doublon de la démo (BP-778 / BP778) toujours rouge", de("31", "BUREAU PLUS")[0].importance, "rouge");
verifie("C5 : F-101 et F-102 même ventilation : un 31 jaune", a31.constats.filter(function (c) { return c.controle === "31" && c.importance === "jaune" && c.compte.indexOf("F1") !== -1; }).length, 1);
verifie("C5 : ventilations différentes : pas de 31", a31.constats.filter(function (c) { return c.controle === "31" && c.compte.indexOf("F2") !== -1; }).length, 0);
// C6 : vente à plusieurs taux
function vente2(num, t1, t2) { return [["VE", num, "20260310", "41100000", 1500 + t1 + t2, 0, "C1", num], ["VE", num, "20260310", "70110000", 0, 1000, "", num], ["VE", num, "20260310", "44571100", 0, t1, "", num], ["VE", num, "20260310", "70120000", 0, 500, "", num], ["VE", num, "20260310", "44571200", 0, t2, "", num]]; }
var a71 = S.analyser(fec(tiersFond.concat(vente2("V1", 150, 25), vente2("V2", 100, 100))), opt);
verifie("C6 : vente à 15 % et 5 % : un 71", a71.constats.filter(function (c) { return c.controle === "71" && c.compte.indexOf("V1") !== -1; }).length, 1);
verifie("C6 : vente à 10 % et 20 % : aucun 71", a71.constats.filter(function (c) { return c.controle === "71" && c.compte.indexOf("V2") !== -1; }).length, 0);
// C7 : compensation longue ou importante (73)
function tva73(ecarts) {
  var l = [];
  ecarts.forEach(function (ec, i) {
    var m = i + 1, d = "20260" + m + "10", f = "20260" + m + "28";
    l.push(["BQ", "S" + m, d, "51200000", 6000, 0], ["BQ", "S" + m, d, "70620000", 0, 5000], ["BQ", "S" + m, d, "44571200", 0, 1000]);
    l.push(["OD", "D" + m, f, "44571200", 1000 - ec, 0, "", "", "TVA " + ["janvier", "février", "mars", "avril", "mai", "juin"][i] + " 2026"], ["OD", "D" + m, f, "44551000", 0, 1000 - ec]);
  });
  l.push(["BQ", "FIN", "20261130", "51200000", 1, 0], ["BQ", "FIN", "20261130", "75800000", 0, 1]);
  return S.analyser(fec(l), { regimeTva: "mensuel", salaries: "non" });
}
verifie("C7 : écarts +1 000, −400, −300, −300 : 73 jaune", cnt(tva73([1000, -400, -300, -300]), "73", "jaune"), 1);
verifie("C7 : écarts +99,55 et −99,55 : 73 vert", cnt(tva73([99.55, -99.55, 0, 0]), "73", "vert"), 1);
// C8 : immobilisation passée en charges
var a91 = S.analyser(fec([["BQ", "I1", "20260210", "60630000", 650, 0], ["BQ", "I1", "20260210", "51200000", 0, 650],
  ["BQ", "I2", "20260211", "60630000", 450, 0], ["BQ", "I2", "20260211", "51200000", 0, 450],
  ["BQ", "I3", "20260212", "60610000", 900, 0], ["BQ", "I3", "20260212", "51200000", 0, 900]]), opt);
verifie("C8 : 6063 de 650 € : un 91, rien pour 450 € ni pour 6061", cnt(a91, "91") === 1 && a91.constats.filter(function (c) { return c.controle === "91"; })[0].montant === 65000, true);
// C9 : TVA attendue calculée sur le TTC
var a9 = S.analyser(fec(tiersFond.concat([["AC", "K1", "20260301", "40100000", 0, 10.25, "F3", "K1"], ["AC", "K1", "20260301", "60630000", 1.05, 0], ["AC", "K1", "20260301", "44566000", 9.20, 0]])), opt);
verifie("C9 : inversion HT/TVA : écart de 7,49 €", a9.constats.filter(function (c) { return c.controle === "71"; }).map(function (c) { return c.montant; }).join(), "749");
// C10 : extournes d'ouverture
var an83 = [["AN", "A1", "20260101", "40800000", 0, 300], ["AN", "A1", "20260101", "10100000", 300, 0]];
var a83a = S.analyser(fec(tiersFond.concat(an83)), opt);
var a83b = S.analyser(fec(tiersFond.concat(an83, [["OD", "E1", "20260101", "40800000", 300, 0], ["OD", "E1", "20260101", "60610000", 0, 300]])), opt);
verifie("C10 : à-nouveau 408 non extourné : un 83", cnt(a83a, "83"), 1);
verifie("C10 : avec l'extourne : aucun 83", cnt(a83b, "83"), 0);
// C11 : seuil de 50 €
var a11 = S.analyser(fec(tiersFond.concat([["BQ", "L1", "20260301", "51200000", 30, 0], ["BQ", "L1", "20260301", "41100000", 0, 30, "C7"]])), opt);
verifie("C11 : client créditeur de 30 € : 43 vert", a11.constats.filter(function (c) { return c.controle === "43"; }).map(function (c) { return c.importance; }).join(), "vert");

// C12 : caisse à plusieurs taux en trésorerie
var a12 = S.analyser(fec([["CA", "Q1", "20260315", "53000000", 1800, 0, "", "", "Z"], ["CA", "Q1", "20260315", "70110000", 0, 1000, "", "", "Z ventes 10"], ["CA", "Q1", "20260315", "44571100", 0, 100, "", "", "TVA 10"],
  ["CA", "Q1", "20260315", "70120000", 0, 500, "", "", "Z ventes 20"], ["CA", "Q1", "20260315", "44571200", 0, 100, "", "", "TVA 20"],
  ["CA", "Q1", "20260315", "53000000", 0, 100, "", "", "Arrondi"], ["CA", "Q1", "20260315", "75800000", 0, 0, "", "", "Arrondi"]]), opt);
verifie("C12 : caisse à 10 et 20 % en trésorerie : ni 23 ni 71", cnt(a12, "23") + cnt(a12, "71"), 0);
// C13 : extourne globale
var a13 = S.analyser(fec(tiersFond.concat([["AN", "A2", "20260101", "40800000", 0, 100], ["AN", "A2", "20260101", "40800000", 0, 200], ["AN", "A2", "20260101", "10100000", 300, 0],
  ["OD", "E2", "20260101", "40800000", 300, 0], ["OD", "E2", "20260101", "60610000", 0, 300]])), opt);
verifie("C13 : extourne globale de deux à-nouveaux : aucun 83", cnt(a13, "83"), 0);
// C14 : cadeaux de faible valeur
var a14 = S.analyser(fec(tiersFond.concat([["AC", "G1", "20260401", "40100000", 0, 60, "F4", "G1"], ["AC", "G1", "20260401", "62340000", 50, 0], ["AC", "G1", "20260401", "44566000", 10, 0],
  ["AC", "G2", "20260402", "40100000", 0, 120, "F4", "G2"], ["AC", "G2", "20260402", "62340000", 100, 0], ["AC", "G2", "20260402", "44566000", 20, 0]])), opt);
verifie("C14 : cadeau de 60 € TTC : pas de 72 ; de 120 € : un 72", a14.constats.filter(function (c) { return c.controle === "72"; }).map(function (c) { return c.compte.indexOf("G2") !== -1; }).join(), "true");

verifie("FEC vide : aucun constat", S.analyser({ lignes: [] }).constats.length, 0);

console.log(echecs ? "\n" + echecs + " échec(s)" : "\nTous les contrôles passent.");
process.exit(echecs ? 1 : 0);
