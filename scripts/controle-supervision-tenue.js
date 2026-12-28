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
  // ligne : [journal, num, date AAAAMMJJ, compte, débit, crédit, aux, pièce, libellé, lettrage, date de pièce]
  return F.lire([ENTETE].concat(lignes.map(function (x) {
    var e = function (v) { return (v || 0).toFixed(2).replace(".", ","); };
    return [x[0], x[0], x[1], x[2], x[3], "Compte " + x[3], x[6] || "", x[6] ? "Tiers " + x[6] : "", x[7] || "P" + x[1], x[10] || x[2], x[8] || "Opération " + x[1], e(x[4]), e(x[5]), x[9] || "", x[9] ? x[2] : "", x[2], "", ""].join("\t");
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

// ---- Revue des calculs de décembre 2026 ----
function lisSous(lignes, nom) { var x = fec(lignes); x.cloture = F.lireNom(nom).cloture; return x; }
function points(res, ctrl) { return res.constats.filter(function (c) { return c.controle === ctrl; }); }
function vte(num, date, tva) { return [["VE", num, date, "41100000", tva * 6, 0, "C1", num], ["VE", num, date, "70600000", 0, tva * 5, "", num], ["VE", num, date, "44571000", 0, tva, "", num]]; }
function odTva(num, date, tva, lib) { return [["OD", num, date, "44571000", tva, 0, "", "", lib], ["OD", num, date, "44551000", 0, tva, "", "", lib]]; }
function banal(num, date) { return [["BQ", num, date, "62700000", 1, 0], ["BQ", num, date, "51200000", 0, 1]]; }
// D1 : acomptes du régime simplifié
function ca12(debut, fin, nom, plus) {
  return points(S.analyser(lisSous(banal("D1", debut).concat(plus || [], banal("D9", fin)), nom), { regimeTva: "ca12", salaries: "non" }), "82")
    .map(function (c) { return /TVA de (\S+ \d{4})/.exec(c.correction)[1]; }).join();
}
verifie("D1 : acomptes de juillet et décembre 2026", ca12("20260105", "20261231", "777777777FEC20261231.txt"), "juillet 2026,décembre 2026");
verifie("D1 : exercice clos le 30/06/2026", ca12("20250705", "20260630", "777777777FEC20260630.txt"), "juillet 2025,décembre 2025");
verifie("D1 : exercice clos le 31/01/2026", ca12("20250205", "20260131", "777777777FEC20260131.txt"), "juillet 2025,décembre 2025");
verifie("D1 : acompte de décembre payé en janvier", ca12("20250205", "20260131", "777777777FEC20260131.txt", [["BQ", "AC", "20260105", "44581000", 100, 0], ["BQ", "AC", "20260105", "51200000", 0, 100]]), "juillet 2025");
verifie("D1 : arrêté au 27/12/2026, décembre pas encore attendu", ca12("20260105", "20261227", "777777777FEC20261231.txt"), "juillet 2026");
// D2 : période de l'OD de TVA lue dans son libellé
["TVA 1er trimestre 2026|TVA 2e trimestre 2026", "TVA T1 2026|TVA T2 2026", "Trimestre 1 2026|deuxième trimestre"].forEach(function (x) {
  var l = x.split("|");
  var res = S.analyser(fec(vte("V1", "20260110", 200).concat(vte("V2", "20260410", 100), odTva("O1", "20260430", 200, l[0]), odTva("O2", "20260720", 100, l[1]), banal("Z", "20260930"))), { regimeTva: "trimestriel", salaries: "non" });
  verifie("D2 : " + x + " : ni 73 ni 82", cnt(res, "73") + cnt(res, "82"), 0);
});
var d2 = S.analyser(fec(vte("V1", "20260110", 200).concat(odTva("O1", "20260227", 200, "TVA 01/2026"), banal("Z", "20260304"))), { regimeTva: "mensuel", salaries: "non" });
verifie("D2 : « TVA 01/2026 » passée le 27/02 : ni 73 ni 82", cnt(d2, "73") + cnt(d2, "82"), 0);
// D3 : nombre exact de factures manquantes
verifie("D3 : 391 numéros manquants de Z-0221 à Z-0611", de("21", "Z-0220")[0].correction.indexOf("391 numéros manquants") === 0, true);
// D4 : durée des soldes de caisse
var d4 = S.analyser(fec([["OD", "K1", "20260110", "53000000", 6000, 0], ["OD", "K1", "20260110", "10800000", 0, 6000], ["OD", "K2", "20260630", "53000000", 0, 6500], ["OD", "K2", "20260630", "10800000", 6500, 0]].concat(banal("Z", "20260930"))), opt);
verifie("D4 : caisse haute 171 jours", points(d4, "52")[0].correction.indexOf("pendant 171 jours") !== -1, true);
verifie("D4 : caisse créditrice 93 jours", points(d4, "51")[0].correction.indexOf("créditrice 93 jours") !== -1, true);
// D5 et D6 : bornes de l'exercice
function bornes(debut, fin, nom) { var x = S.analyser(lisSous(banal("A", debut).concat(banal("B", fin)), nom), opt).exercice; return x.debut + "-" + x.fin; }
verifie("D5 : sans date de clôture, premier jour du mois", bornes("20260105", "20260930", "export.txt"), "01/01/2026-31/12/2026");
verifie("D6 : clôture au 28/02/2029", bornes("20280301", "20290228", "777777777FEC20290228.txt"), "01/03/2028-28/02/2029");
verifie("D6 : clôture au 29/02/2028", bornes("20270301", "20280229", "777777777FEC20280229.txt"), "01/03/2027-29/02/2028");
verifie("D6 : clôture au 15/06/2026", bornes("20250616", "20260615", "777777777FEC20260615.txt"), "16/06/2025-15/06/2026");
// D7 : tolérance de 500 € HT comprise
verifie("D7 : 500,00 € admis, 500,01 € signalé", points(S.analyser(fec([["BQ", "I1", "20260210", "60630000", 500, 0], ["BQ", "I1", "20260210", "51200000", 0, 500],
  ["BQ", "I2", "20260211", "60630000", 500.01, 0], ["BQ", "I2", "20260211", "51200000", 0, 500.01]]), opt), "91").map(function (c) { return c.montant; }).join(), "50001");
// D8 : dépense exclue sur une facture mixte
function mixte(compte, ht, lib, autre, tva) { return points(S.analyser(fec(tiersFond.concat([["AC", "G", "20260401", "40100000", 0, ht + autre + tva, "F4", "G"], ["AC", "G", "20260401", compte, ht, 0, "", "G", lib], ["AC", "G", "20260401", "60640000", autre, 0], ["AC", "G", "20260401", "44566000", tva, 0]])), opt), "72"); }
verifie("D8 : cadeau de 60 € TTC sur une facture de 300 € : pas de 72", mixte("62340000", 50, "Cadeau", 200, 50).length, 0);
var d8 = mixte("62340000", 100, "Cadeau", 200, 60)[0];
verifie("D8 : cadeau de 100 € HT : 20 € de TVA, piste juste", d8.montant === 2000 && d8.piste.lignes[2][2] === 2000 && d8.piste.lignes[0][2] - d8.piste.lignes[1][2] === 2000, true);
verifie("D8 : hôtel de 100 € HT avec un repas de 100 € HT : 10 €", mixte("62510000", 100, "Hôtel", 100, 20)[0].montant, 1000);
// D9 : gazole
function plein(lib, tva) { return points(S.analyser(fec(tiersFond.concat([["AC", "G", "20260401", "40100000", 0, 120, "F4", "G"], ["AC", "G", "20260401", "60610000", 120 - tva, 0, "", "G", lib], ["AC", "G", "20260401", "44566000", tva, 0]])), opt), "72").length; }
verifie("D9 : gazole et essence déduits à 100 % : un 72", plein("Total gazole", 20) + "," + plein("Total essence", 20), "1,1");
verifie("D9 : gazole à 80 %, gazole non routier : pas de 72", plein("Total gazole", 16) + plein("Gazole non routier", 20), 0);
// D10 : piste du non lettré ancien au-delà de 20 lignes
var l10 = [];
for (q = 0; q < 22; q++) l10.push(["VE", "N" + q, "20260110", "41100000", 120 + q / 100, 0, "C1", "N" + q], ["VE", "N" + q, "20260110", "70600000", 0, 120 + q / 100]);
var p10 = points(S.analyser(fec(tiersFond.concat(l10, banal("Z", "20260930"))), opt), "41")[0], der10 = p10.piste.lignes.slice(-2);
verifie("D10 : « Autres (2) » puis le total de 2 642,31 €", der10[0][1] + " " + der10[1].join(" ") + " " + p10.montant, "Autres (2) = Net non lettré 264231 264231");

// ---- Revue des calculs, tour 2 ----
function achatLib(lignes, ttc) { return points(S.analyser(fec(tiersFond.concat([["AC", "G", "20260401", "40100000", 0, ttc, "F4", "G"]], lignes.map(function (l) { return ["AC", "G", "20260401", l[0], l[1], 0, "", "G", l[2]]; }))), opt), "72"); }
// E1 : carburants cherchés en mots entiers
["Amazon facture FE1023", "Super U fournitures", "Supermarché"].forEach(function (lib) { verifie("E1 : « " + lib + " » n'est pas un carburant", achatLib([["60640000", 80, lib], ["44566000", 16]], 96).length, 0); });
["E10", "SP95-E10", "SP 98", "Superéthanol E85", "Super 95", "Essence"].forEach(function (lib) { verifie("E1 : « " + lib + " » est un carburant", achatLib([["60610000", 80, lib], ["44566000", 16]], 96).length, 1); });
// E2 : carburant, seuls 20 % de la TVA à réintégrer
var e2 = achatLib([["60610000", 150, "Gazole VP"], ["44566000", 30]], 180)[0];
verifie("E2 : gazole de 150 € HT : 30 − 24 = 6 €", e2.montant + " " + e2.piste.lignes.map(function (l) { return l[2]; }).join(), "600 3000,2400,600");
e2 = achatLib([["60610000", 150, "SP95"], ["61550000", 40, "lavage"], ["44566000", 38]], 228)[0];
verifie("E2 : avec un lavage de 40 € HT : 6 €", e2.montant + " " + e2.piste.lignes.map(function (l) { return l[2]; }).join(), "600 3800,800,3000,2400,600");
verifie("E2 : pièce mixte déjà à 80 % : pas de 72", achatLib([["60610000", 156, "SP95"], ["61550000", 40, "lavage"], ["44566000", 32]], 228).length, 0);
verifie("E2 : petit plein déjà à 80 % : pas de 72", achatLib([["60610000", 20.8, "SP95"], ["44566000", 3.2]], 24).length, 0);
// E3 : autoliquidation, TVA attendue sur le HT
var e3 = points(S.analyser(fec(tiersFond.concat([["AC", "I", "20260401", "60700000", 1000, 0], ["AC", "I", "20260401", "44566200", 210, 0], ["AC", "I", "20260401", "44520000", 0, 210], ["AC", "I", "20260401", "40100000", 0, 1000, "F4", "I"]])), opt), "71")[0];
verifie("E3 : achat intracommunautaire : 210 − 200 = 10 €", e3.montant + " " + e3.piste.lignes[1][2], "1000 20000");
// E4 : vente à deux taux, quel que soit l'ordre des lignes de TVA
function deuxTaux(t1, t2) { return points(S.analyser(fec(tiersFond.concat([["VE", "T", "20260401", "41100000", 1500 + t1 + t2, 0, "C1", "T"], ["VE", "T", "20260401", "70710000", 0, 1000], ["VE", "T", "20260401", "70720000", 0, 500], ["VE", "T", "20260401", "44571100", 0, t1], ["VE", "T", "20260401", "44571200", 0, t2]])), opt), "71").length; }
verifie("E4 : 100 puis 55, 55 puis 100, 100 puis 70", deuxTaux(100, 55) + "," + deuxTaux(55, 100) + "," + deuxTaux(100, 70), "0,0,1");
// E5 et E6 : libellés d'OD sans accents, « 1T2026 »
function periodesOd(regime, ods) { var x = S.analyser(fec([].concat.apply([], ods).concat(banal("Z", "20260515"))), { regimeTva: regime, salaries: "non" }); return cnt(x, "73") + cnt(x, "82"); }
var vt = [vte("V1", "20260110", 200), vte("V2", "20260210", 400), vte("V3", "20260310", 600)];
["FEVRIER", "FÉVRIER", "février"].forEach(function (m) { verifie("E5 : OD « TVA " + m + " 2026 » du 31/03", periodesOd("mensuel", vt.concat([odTva("O1", "20260220", 200, "TVA JANVIER 2026"), odTva("O2", "20260331", 400, "TVA " + m + " 2026"), odTva("O3", "20260424", 600, "TVA MARS 2026")])), 0); });
["1T2026", "1T 2026", "1ère trimestre 2026"].forEach(function (t) { verifie("E6 : OD « TVA " + t + " »", periodesOd("trimestriel", vt.concat([odTva("O1", "20260430", 1200, "TVA " + t)])), 0); });
// E7 : à-nouveaux datés de la veille de l'ouverture
var an7 = [["AN", "1", "20251231", "51200000", 100, 0], ["AN", "1", "20251231", "10100000", 0, 100]];
function bornes7(nom, plus) { var x = S.analyser(lisSous(an7.concat(plus), nom), opt).exercice; return x.debut + "-" + x.fin; }
verifie("E7 : à-nouveaux du 31/12/2025, clôture connue", bornes7("777777777FEC20261231.txt", banal("B", "20260331")), "01/01/2026-31/12/2026");
verifie("E7 : à-nouveaux du 31/12/2025, sans clôture", bornes7("export.txt", banal("B", "20261210")), "01/01/2026-31/12/2026");
// E8 : « La Nouveauté » n'est pas un à-nouveau
function vente8(lib) { return points(S.analyser(fec(tiersFond.concat([["VE", "N", "20260401", "41100000", 130, 0, "C1", "N", lib], ["VE", "N", "20260401", "70600000", 0, 100, "", "N", lib], ["VE", "N", "20260401", "44571000", 0, 20, "", "N", lib]])), opt), "22").length; }
verifie("E8 : « Vente La Nouveauté » contrôlée, « A-nouveau », « Reports à nouveaux » et « À nouveau 2025 » écartés", ["Vente La Nouveauté", "VENTE LA NOUVEAUTE", "A-nouveau", "Reports à nouveaux", "À nouveau 2025"].map(vente8).join(), "1,1,0,0,0");
// E9 : paie et OD de TVA dues quand le mois civil suivant est écoulé
function paies(n, arrete) { var l = []; for (var m = 1; m <= n; m++) { var d = "20260" + m + "28"; l.push(["OD", "P" + m, d, "64110000", 100, 0], ["OD", "P" + m, d, "42100000", 0, 100]); } return points(S.analyser(lisSous(l.concat(banal("Z", arrete)), "777777777FEC20261231.txt"), { regimeTva: "aucun", salaries: "oui" }), "81").length; }
verifie("E9 : paie de juin due au 31/07, pas au 02/07", paies(5, "20260702") + "," + paies(5, "20260730") + "," + paies(5, "20260731"), "0,0,1");
function tva9(num, arrete) { return points(S.analyser(fec(vte("V", num, 2).concat(banal("Z", arrete))), { regimeTva: "mensuel", salaries: "non" }), "82").length; }
verifie("E9 : TVA de mai due au 30/06 (5 périodes au lieu de 4), de janvier au 28/02", [tva9("20260510", "20260629"), tva9("20260510", "20260630"), tva9("20260110", "20260227"), tva9("20260110", "20260228")].join(), "4,5,0,1");
// E10 : contrepartie d'une ligne en attente
verifie("E10 : 401 de la même écriture : pas de piste", points(S.analyser(fec(tiersFond.concat([["OD", "X", "20260310", "47100000", 333, 0], ["OD", "X", "20260310", "40100000", 0, 333, "F9", "OD1"]])), opt), "62").length, 0);
verifie("E10 : 401 d'une autre écriture : une piste", points(S.analyser(fec(tiersFond.concat([["OD", "X", "20260310", "47100000", 333, 0], ["OD", "X", "20260310", "51200000", 0, 333], ["OD", "Y", "20260310", "61000000", 333, 0], ["OD", "Y", "20260310", "40100000", 0, 333, "F9", "OD1"]])), opt), "62").length, 1);
// E11 : caisse centralisée, mois d'arrêté non terminé
function caisse11(arrete, plus) { var l = []; [["20260131", 1200], ["20260228", 480], ["20260331", 7200]].forEach(function (z) { l.push(["VE", "Z" + z[0], z[0], "53000000", z[1], 0], ["VE", "Z" + z[0], z[0], "70700000", 0, z[1] / 1.2], ["VE", "Z" + z[0], z[0], "44571000", 0, z[1] - z[1] / 1.2]); });
  [["20260110", 300], ["20260215", 1500], ["20260310", 200]].concat(plus || []).forEach(function (z) { l.push(["OD", "R" + z[0], z[0], "58000000", z[1], 0], ["OD", "R" + z[0], z[0], "53000000", 0, z[1]]); });
  return / pendant ([^(]*) \(| (à la date d'arrêté) \(/.exec(points(S.analyser(fec(l.concat(banal("Z", arrete))), opt), "52")[0].correction).slice(1).join(""); }
verifie("E11 : arrêté au 20/05", caisse11("20260520"), "2 fins de mois et à la date d'arrêté");
verifie("E11 : arrêté au 31/05", caisse11("20260531"), "3 fins de mois");
verifie("E11 : remise du 10/05, arrêté au 20/05", caisse11("20260520", [["20260510", 100]]), "2 fins de mois et à la date d'arrêté");

// F1 : extourne globale (83), régularisations de l'exercice laissées de côté
function ext83(an, cours, cpt) {
  cpt = cpt || "40810000"; var l = [], t = 0;
  an.forEach(function (m) { l.push(["AN", "1", "20260101", cpt, Math.max(m, 0), Math.max(-m, 0)]); t += m; });
  l.push(["AN", "1", "20260101", "51200000", Math.max(-t, 0), Math.max(t, 0)]);
  cours.forEach(function (c, i) { l.push(["OD", "O" + i, c[0], cpt, Math.max(c[1], 0), Math.max(-c[1], 0)], ["OD", "O" + i, c[0], "60700000", Math.max(-c[1], 0), Math.max(c[1], 0)]); });
  return points(S.analyser(fec(tiersFond.concat(l)), { regimeTva: "aucun", salaries: "non", methode: "engagement" }), "83").length;
}
verifie("F1 : 408, extourne de 300 puis FNP de 500", ext83([-100, -200], [["20260102", 300], ["20261231", -500]]), 0);
verifie("F1 : FNP de clôture du montant de l'extourne", ext83([-100, -200], [["20260102", 300], ["20261231", -300]]), 0);
verifie("F1 : 486, extourne de 300 puis CCA de 450", ext83([100, 200], [["20260102", -300], ["20261231", 450]], "48600000"), 0);
verifie("F1 : FNP de mars reprise en avril, puis clôture", ext83([-100, -200], [["20260102", 300], ["20260331", -700], ["20260401", 700], ["20261231", -500]]), 0);
verifie("F1 : sans extourne, ou extourne partielle : deux points", ext83([-100, -200], [["20261231", -500]]) + "," + ext83([-100, -200], [["20260102", 250], ["20261231", -500]]), "2,2");

// G1 : « S.A. NOUVEAU … » est un tiers, pas un à-nouveau ; le libellé du journal ne se lit pas collé à celui de la ligne
verifie("G1 : ventes à « S.A. NOUVEAU MONDE » et « VILLA NOUVEAU PORT » contrôlées", ["S.A. NOUVEAU MONDE", "S. A. NOUVEAU MONDE", "VILLA NOUVEAU PORT", "S.A. MONDE"].map(vente8).join(), "1,1,1,1");
function g1(journalLib, lib) {
  var x = fec(tiersFond.concat([["VE", "N", "20260401", "41100000", 130, 0, "C1", "N", lib], ["VE", "N", "20260401", "70600000", 0, 100, "", "N", lib], ["VE", "N", "20260401", "44571000", 0, 20, "", "N", lib]]));
  x.lignes.forEach(function (l) { if (l.journal === "VE") l.journalLib = journalLib; });
  return points(S.analyser(x, opt), "22").map(function (c) { return c.montant; }).join();
}
verifie("G1 : journal « Ventes site A », libellé « NOUVEAU CLIENT DUPONT »", g1("Ventes site A", "NOUVEAU CLIENT DUPONT"), "1000");
verifie("G1 : journal « Report à nouveau » écarté", g1("Report à nouveau", "Reprise"), "");
// G2 : codes du journal d'à-nouveaux
function g2(code) {
  return points(S.analyser(fec(tiersFond.concat([[code, "1", "20260101", "40800000", 0, 300, "", "", "Reprise"], [code, "1", "20260101", "40100000", 300, 0, "F1", "", "Reprise"]], banal("Z", "20260630"))),
    { regimeTva: "aucun", salaries: "non", methode: "engagement" }), "83").map(function (c) { return c.montant; }).join();
}
verifie("G2 : 408 non extourné, journaux AN, RAN, ANO, A-NOUV et ANOUV", ["AN", "RAN", "ANO", "A-NOUV", "ANOUV"].map(g2).join(), "-30000,-30000,-30000,-30000,-30000");

// ---- Revue des calculs, tour 5 ----
// H1 : une ligne de l'OD de TVA cite le crédit reporté d'un autre mois
function h1(report, tva, inverse) {
  var l = vte("V6", "20260630", 20);
  ["janvier", "fevrier", "mars", "avril", "mai"].forEach(function (nom, i) {
    var m = i + 1, d = "20260" + (m + 1) + "20", lib = tva.replace("MOIS", nom).replace("MM", "0" + m);
    var o = [["OD", "T" + m, d, "44571000", 200, 0, "", "", lib], ["OD", "T" + m, d, "44567000", 0, 50, "", "", m === 3 ? report : lib], ["OD", "T" + m, d, "44551000", 0, 150, "", "", lib]];
    l = l.concat(vte("V" + m, "20260" + m + "10", 200), inverse ? o.reverse() : o);
  });
  var x = S.analyser(fec(l), { regimeTva: "mensuel", salaries: "non" });
  return cnt(x, "73") + "," + cnt(x, "82");
}
verifie("H1 : témoin, tous les libellés au même mois", h1("TVA mars 2026", "TVA MOIS 2026"), "0,0");
verifie("H1 : « Report credit de TVA fevrier 2026 » dans l'OD de mars", h1("Report credit de TVA fevrier 2026", "TVA MOIS 2026"), "0,0");
verifie("H1 : même OD, lignes dans l'autre sens", h1("Report credit de TVA fevrier 2026", "TVA MOIS 2026", true), "0,0");
verifie("H1 : « Report credit 02/2026 » dans l'OD « TVA 03/2026 »", h1("Report credit 02/2026", "TVA MM/2026"), "0,0");
verifie("H1 : deux mois dans le même libellé, le premier cité", h1("TVA mars 2026", "TVA MOIS 2026 apres report de janvier"), "0,0");
var h1t = [["OD", "Q1", "20260428", "44571000", 1200, 0, "", "", "CA3 T1 2026"], ["OD", "Q1", "20260428", "44567000", 0, 100, "", "", "Report credit T4 2025"], ["OD", "Q1", "20260428", "44551000", 0, 1100, "", "", "CA3 T1 2026"]];
verifie("H1 : trimestre, « Report credit T4 2025 » dans l'OD « CA3 T1 2026 »", [h1t, h1t.slice().reverse()].map(function (o) { return periodesOd("trimestriel", vt.concat([o])); }).join(), "0,0");
// H2 : deux OD mensuelles de part et d'autre du 31 décembre
function h2(ods) {
  var l = [];
  ["20251110", "20251210", "20260110", "20260210"].forEach(function (d, i) { l = l.concat(vte("V" + i, d, 200)); });
  ods.forEach(function (o, i) { l = l.concat(odTva("O" + i, o[0], o[1], o[2])); });
  return S.analyser(lisSous(l.concat(banal("Z", "20260228")), "123456789FEC20261031.txt"), { salaries: "non" });
}
var h2m = h2([["20251220", 200, "Declaration TVA novembre"], ["20260120", 200, "Declaration TVA decembre"]]);
verifie("H2 : OD de décembre et de janvier : mensuel, janvier réclamé", h2m.regimeDetecte + " " + points(h2m, "82").map(function (c) { return c.compte; }).join(), "mensuel 445 TVA – janvier 2026");
verifie("H2 : OD d'octobre et de janvier : trimestriel", h2([["20251020", 200, "CA3 T3 2025"], ["20260120", 200, "CA3 T4 2025"]]).regimeDetecte, "trimestriel");
// Régime simplifié tenu sans 44581 : acomptes payés au 44551, une OD de TVA à la clôture
function ca12Sans(acomptes) {
  var l = [];
  for (var m = 1; m <= 12; m++) l = l.concat(vte("V" + m, "2026" + (m < 10 ? "0" : "") + m + "10", 200));
  acomptes.forEach(function (d, i) { l = l.concat([["BQ", "T" + i, d, "44551000", 500, 0], ["BQ", "T" + i, d, "51200000", 0, 500]]); });
  return S.analyser(lisSous(l.concat(odTva("OD", "20261231", 200, "TVA annuelle 2026")), "123456789FEC20261231.txt"), { salaries: "non" });
}
var sans81 = ca12Sans(["20260505", "20260720", "20261218"]);
verifie("CA12 sans 44581 : détecté, à confirmer, aucun acompte réclamé", sans81.regimeDetecte + " " + sans81.regimeAConfirmer + " " + points(sans81, "82").length, "ca12 true 0");
verifie("CA12 sans 44581 : acompte de décembre manquant réclamé", points(ca12Sans(["20260505", "20260720"]), "82").length, 1);
verifie("Paiements de TVA chaque mois : le régime reste mensuel", ca12Sans(["20260120", "20260220", "20260320", "20260420", "20260520", "20260620", "20260720", "20260820"]).regimeDetecte, "mensuel");
// H3 : FEC sans numéro d'écriture
function h3(num, memeJour) {
  var l = [];
  [["FA001", "20260110", 200], ["FA002", "20260210", 200], ["FA003", "20260310", 200], ["FA009", "20260430", 260]].forEach(function (f, i) {
    var n = num ? "V" + i : "", d = memeJour ? "20260430" : f[1];
    l.push(["VE", n, d, "41100000", 1000 + f[2], 0, "C" + i, f[0]], ["VE", n, d, "70600000", 0, 1000, "", f[0]], ["VE", n, d, "44571000", 0, f[2], "", f[0]]);
  });
  var x = S.analyser(fec(l), { regimeTva: "aucun", salaries: "non", methode: "engagement" });
  return x.nbEcritures + " | " + points(x, "21").map(function (c) { return c.correction.slice(0, 19); }).join() + " | " + points(x, "71").map(function (c) { return c.montant; }).join();
}
verifie("H3 : témoin numéroté", h3(true), "4 | 5 numéros manquants | 6000");
verifie("H3 : sans numéro, quatre dates", h3(false), "4 | 5 numéros manquants | 6000");
verifie("H3 : sans numéro, même jour, quatre pièces", h3(false, true), "4 | 5 numéros manquants | 6000");
verifie("H3 : sans numéro, pièce portée par une seule ligne : une écriture", S.analyser(fec([["VE", "", "20260110", "41100000", 1200, 0, "C1", "FA1"], ["VE", "", "20260110", "70600000", 0, 1000, "", "X"], ["VE", "", "20260110", "44571000", 0, 200, "", "X"]]), opt).nbEcritures, 1);
// H4 : lignes à zéro en compte d'attente
function h4(m) {
  var x = S.analyser(fec(vte("F1", "20260110", 200).concat(vte("F2", "20260210", 100), [["OD", "2", "20260311", "47100000", m, 0, "", "", "ligne"], ["OD", "2", "20260311", "47100000", 0, m, "", "", "ligne"]])), { regimeTva: "aucun", salaries: "non", methode: "engagement" });
  return cnt(x, "61") + "," + cnt(x, "62");
}
verifie("H4 : 471 à 0,00 € : ni 61 ni 62 ; à 1 200 € : un 61 et une piste", h4(0) + " " + h4(1200), "0,0 1,1");

// I1 : mois abrégé, année à deux chiffres ou année d'abord dans le libellé de l'OD, passée à partir du 25
function i1(libs) {
  var l = [];
  [["20260110", 1000], ["20260210", 400], ["20260310", 700], ["20260410", 900]].forEach(function (v, i) { l = l.concat(vte("V" + i, v[0], v[1])); });
  [["20260228", 1000], ["20260331", 400], ["20260430", 700]].forEach(function (o, i) { l = l.concat(odTva("O" + i, o[0], o[1], libs[i])); });
  var x = S.analyser(lisSous(l, "123456789FEC20261231.txt"), { regimeTva: "mensuel", salaries: "non", methode: "engagement" });
  return cnt(x, "73") + "," + cnt(x, "82");
}
["TVA 0#/2026", "TVA 0#/26", "TVA 0#-26", "TVA-0#/26", "CA3 2026-0#", "TVA 2026/0#", "TVA 0#/26 payée le 24/05/26"].forEach(function (t) { verifie("I1 : « " + t + " »", i1([1, 2, 3].map(function (m) { return t.replace("#", m); })), "0,0"); });
[["TVA janv. 2026", "TVA févr. 2026", "TVA mars 2026"], ["TVA JAN 26", "TVA FEV 26", "TVA MARS 26"], ["Déc. TVA janv.", "Déc. TVA févr.", "Déc. TVA mars"]].forEach(function (t) { verifie("I1 : « " + t[0] + " »", i1(t), "0,0"); });
// Une seule OD de janvier, ou d'un autre mois : période réclamée au 82
function i1seule(date, lib, vente) { return points(S.analyser(lisSous(vte("V", vente || "20260110", 200).concat(odTva("O", date, 200, lib), banal("Z", "20261231")), "123456789FEC20261231.txt"), { regimeTva: "mensuel", salaries: "non", methode: "engagement" }), "82").map(function (c) { return c.compte.slice(10); }); }
function i1lue(date, lib) { var m = i1seule(date, lib), tous = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre"]; return tous.filter(function (n) { return m.join().indexOf(n) === -1; }).join(); }
[["avr.", "20260531", "avril"], ["juil.", "20260831", "juillet"], ["JUILL", "20260831", "juillet"], ["sept.", "20261031", "septembre"], ["oct.", "20261130", "octobre"], ["nov.", "20261231", "novembre"]].forEach(function (t) { verifie("I1 : « TVA " + t[0] + " 2026 »", i1lue(t[1], "TVA " + t[0] + " 2026"), t[2]); });
[["TVA au 31/01/26", "20260131", "janvier"], ["TVA 05/01/26", "20260228", "février"], ["TVA payée 10/03", "20260320", "février"], ["TVA 2026-01-31", "20260228", "février"], ["Déc. TVA", "20260320", "février"], ["Déc 01 TVA", "20260320", "février"], ["TVA 12/26", "20260320", "février"], ["Déc. 2026 TVA", "20260320", "février"]].forEach(function (t) { verifie("I1 : « " + t[0] + " » du " + t[1] + ", rattachée par la date", i1lue(t[1], t[0]), t[2]); });
// Décembre abrégé, avec son année
verifie("I1 : « TVA déc. 2025 » et « TVA 12/25 » du 31/01/2026", ["TVA déc. 2025", "TVA DEC 25", "TVA 12/25", "TVA 2025-12"].map(function (t) {
  var x = S.analyser(lisSous(vte("V", "20251210", 200).concat(odTva("O", "20260131", 200, t)), "123456789FEC20260630.txt"), { regimeTva: "mensuel", salaries: "non", methode: "engagement" });
  return points(x, "82").concat(points(x, "73")).some(function (c) { return /décembre/.test(c.compte); }) ? "non" : "oui";
}).join(), "oui,oui,oui,oui");

// J1 : l'exercice cité n'est pas la période ; « # » : mois, « @ » : mois en chiffres, année de l'OD
function j1(libs, regime) {
  var l = [];
  [["20251210", 1000], ["20260110", 400], ["20260210", 700]].forEach(function (v, i) { l = l.concat(vte("V" + i, v[0], v[1])); });
  (regime ? [["20260120", 1000], ["20260420", 1100]] : [["20260120", 1000], ["20260220", 400], ["20260320", 700]]).forEach(function (o, i) { l = l.concat(odTva("O" + i, o[0], o[1], libs[i])); });
  var x = S.analyser(lisSous(l.concat(banal("Z", regime ? "20260430" : "20260331")), "123456789FEC20260630.txt"), { regimeTva: regime || "mensuel", salaries: "non", methode: "engagement" });
  return points(x, "73").concat(points(x, "82")).filter(function (c) { return /décembre|janvier|février|trimestre (4 2025|1 2026)/.test(c.compte); }).length;
}
["TVA # exercice 2025/2026", "Exercice 2025-2026 TVA #", "TVA # ex. 2025/26", "TVA exercice 06/2026", "TVA exercice clos le 30/06/2026", "TVA exercice juin 2026", "CA3 exercice 06/26", "TVA # exercice 2026", "TVA 06/2026"].forEach(function (t) {
  verifie("J1 : « " + t + " »", j1(["décembre", "janvier", "février"].map(function (m) { return t.replace("#", m); })), 0);
});
verifie("J1 : « exercice 06/2026 TVA 12/2025 »", j1(["12/2025", "01/2026", "02/2026"].map(function (m) { return "Exercice 06/2026 TVA " + m; })), 0);
verifie("J1 : « TVA T1 exercice 2025/2026 », trimestriel", j1(["TVA T4 exercice 2025/2026", "TVA T1 exercice 2025/2026"], "trimestriel"), 0);
verifie("J1 : « TVA mars 2026 » passée un an après, année respectée", i1seule("20270320", "TVA mars 2026", "20260310").indexOf("mars 2026"), -1);
// J2 : seule la ligne du crédit reporté cite un mois
["Crédit TVA janvier 2026", "Report crédit 01/26", "Report de crédit"].forEach(function (t) {
  ["TVA à payer", "TVA à payer 02/2026"].forEach(function (p) {
    var x = S.analyser(lisSous(vte("V1", "20260110", 1000).concat(vte("V2", "20260210", 1600), [
      ["OD", "O1", "20260220", "44571000", 1000, 0, "", "", "TVA janvier 2026"], ["OD", "O1", "20260220", "44566000", 0, 1300, "", "", "TVA janvier 2026"], ["OD", "O1", "20260220", "44567000", 300, 0, "", "", "TVA janvier 2026"],
      ["OD", "O2", "20260320", "44571000", 1600, 0, "", "", "TVA collectée"], ["OD", "O2", "20260320", "44566000", 0, 500, "", "", "TVA déductible"], ["OD", "O2", "20260320", "44567000", 0, 300, "", "", t], ["OD", "O2", "20260320", "44551000", 0, 800, "", "", p]
    ], banal("Z", "20260331")), "123456789FEC20261231.txt"), { regimeTva: "mensuel", salaries: "non", methode: "engagement" });
    verifie("J2 : « " + t + " », « " + p + " »", cnt(x, "73") + "," + cnt(x, "82"), "0,0");
  });
});
// J3 : numéro d'écriture repris chaque mois
function j3(a, b, ods) {
  var l = ods ? vte("V1", "20260110", 1000).concat(vte("V2", "20260210", 400), odTva(a, "20260131", 1000, "TVA 01/2026"), odTva(b, "20260228", 400, "TVA 02/2026"))
    : [["20260110", 5000, 1000, "F01", a], ["20260210", 1000, 130, "F02", b]].reduce(function (s, v) { return s.concat([["VE", v[4], v[0], "41100000", v[1] + v[2], 0, "C1", v[3]], ["VE", v[4], v[0], "70600000", 0, v[1], "", v[3]], ["VE", v[4], v[0], "44571000", 0, v[2], "", v[3]]]); }, []);
  var x = S.analyser(lisSous(l.concat(banal("Z", "20260331")), "123456789FEC20261231.txt"), { regimeTva: ods ? "mensuel" : "aucun", salaries: "non", methode: "engagement" });
  return ods ? cnt(x, "73") + "," + cnt(x, "82") : points(x, "71").map(function (c) { return c.montant + (/F02/.test(c.compte) ? " F02" : " autre"); }).join();
}
verifie("J3 : OD de TVA n° 1 chaque mois", j3("1", "1", true) + " " + j3("1", "2", true), "0,0 0,0");
verifie("J3 : ventes n° 1 chaque mois", j3("1", "1") + " | " + j3("1", "2"), "3000 F02 | 3000 F02");
verifie("J3 : une écriture étalée sur deux dates reste entière", S.analyser(fec([["VE", "1", "20260110", "41100000", 1200, 0, "C1", "FA1"], ["VE", "1", "20260111", "70600000", 0, 1000, "", "FA1"], ["VE", "1", "20260111", "44571000", 0, 200, "", "FA1"]]), opt).nbEcritures, 1);

// K1 : le « 3 » de « CA3 » n'est pas un numéro de trimestre
function k1(l1, l2, d1, d2) {
  var l = [];
  [1000, 400, 700, 900, 650, 333].forEach(function (t, i) { l = l.concat(vte("V" + i, "20260" + (i + 1) + "10", t)); });
  l = l.concat(odTva("O1", d1 || "20260420", 2100, l1), odTva("O2", d2 || "20260720", 1883, l2), banal("Z", "20260731"));
  var x = S.analyser(lisSous(l, "123456789FEC20261231.txt"), { regimeTva: "trimestriel", salaries: "non", methode: "engagement" });
  return cnt(x, "73") + "," + cnt(x, "82");
}
["CA3 trimestre # 2026", "CA3 trim # 2026", "CA3 trim. #", "TVA CA3 trimestre #", "CA 3 trimestre # 2026", "CA-3 trimestre n° #", "3310-CA3 trimestre #", "CA3 #er trimestre 2026", "CA3 T# 2026", "CA3 #T2026", "CA3T# 2026", "TVA trimestre # 2026", "TVA #e trim. 2026", "TVA CA #e trimestre 2026", "CA3 trimestriel"].forEach(function (t) {
  verifie("K1 : « " + t + " »", k1(t.replace("#", 1), t.replace("#", 2)) + " " + (/#/.test(t) ? k1(t.replace("#", 1), t.replace("#", 2), "20260331", "20260630") : "0,0"), "0,0 0,0");
});
verifie("K1 : « CA3 trimestrielle mars 2026 »", k1("CA3 trimestrielle mars 2026", "CA3 trimestrielle juin 2026"), "0,0");
verifie("K1 : « CA 3e trimestre » reste le trimestre 3", points(S.analyser(lisSous(vte("V", "20260710", 200).concat(odTva("O", "20261020", 200, "TVA CA 3e trimestre 2026"), banal("Z", "20261031")), "123456789FEC20261231.txt"), { regimeTva: "trimestriel", salaries: "non", methode: "engagement" }), "82").map(function (c) { return c.compte.slice(10); }).join(), "trimestre 1 2026,trimestre 2 2026");
// K2 : l'identifiant d'un point ne dépend pas du nombre d'écritures placées avant
function k2(ctrl, nb) {
  var l = [], i;
  for (i = 0; i < nb; i++) l.push(["AC", "A" + i, "20260110", "62600000", 10 + i, 0], ["AC", "A" + i, "20260110", "40100000", 0, 10 + i, "F1", "", "", "A"]);
  [120, 240, 360, 240].forEach(function (m, k) {
    l.push(["BQ", "B" + k, "2026030" + Math.min(k + 1, 3), "51200000", m, 0], ["BQ", "B" + k, "2026030" + Math.min(k + 1, 3), "47100000", 0, m, "", "", "VIR " + k], ["VE", "V" + k, "20260201", "41100000", m, 0, "K" + k], ["VE", "V" + k, "20260201", "70600000", 0, m]);
    l.push(["AN", "", "20260101", "48600000", m, 0, "", "R", "CCA"], ["AC", "M", "20260401", "60630000", 1000 + m, 0, "", "PM", "Outil"]);
  });
  var x = S.analyser(fec(l), { regimeTva: "aucun", salaries: "non", methode: "engagement" });
  return points(x, ctrl).map(function (c) { return c.montant + "=" + c.id; }).sort().join(" ; ");
}
["62", "83", "91"].forEach(function (c) {
  var r1 = k2(c, 1);
  verifie("K2 : " + c + ", quatre points distincts", r1.split(" ; ").length, 4);
  verifie("K2 : " + c + ", mêmes identifiants avec 0, 2 ou 5 achats avant", [0, 2, 5].every(function (n) { return k2(c, n) === r1; }), true);
});
// K3 : identifiant stable quand le numéro est repris le mois suivant ; ancien identifiant toujours reconnu
function k3(suite) {
  var l = [["VE", "1", "20260110", "41100000", 1000, 0, "C1", "F01"], ["VE", "1", "20260110", "70600000", 0, 1000, "", "F01"]];
  if (suite) l.push(["VE", suite, "20260210", "41100000", 1000, 0, "C2", "F02"], ["VE", suite, "20260210", "70600000", 0, 1000, "", "F02"]);
  return points(S.analyser(fec(l), { regimeTva: "aucun", salaries: "non", methode: "engagement" }), "23");
}
verifie("K3 : 23 sur F01, même identifiant", [k3("1")[0].id, k3("2")[0].id].join(), k3()[0].id + "," + k3()[0].id);
verifie("K3 : ancien identifiant rendu à la première écriture seule", k3("1").map(function (c) { return c.ancienId; }).join(), "23:VE|1,");
function k3ca(fin) { return points(S.analyser(lisSous(banal("D1", "20250405").concat(banal("D9", fin)), "777777777FEC20260331.txt"), { regimeTva: "ca12", salaries: "non" }), "82")[0]; }
verifie("K3 : acompte de juillet 2025, arrêté en 2025 puis en 2026", [k3ca("20251031"), k3ca("20260228")].map(function (c) { return c.id + " " + c.ancienId; }).join(), "82:ca12|2025|7 82:ca12|7,82:ca12|2025|7 82:ca12|7");
// K4 : numéro repris chaque mois, écarts de sens opposés : deux écritures, deux points 22
var k4 = S.analyser(fec([["01", 1210, "F1"], ["02", 1190, "F2"]].reduce(function (s, v) { var d = "2026" + v[0] + "10"; return s.concat([["VE", "1", d, "41100000", v[1], 0, "C1", v[2]], ["VE", "1", d, "70600000", 0, 1000, "", v[2]], ["VE", "1", d, "44571000", 0, 200, "", v[2]]]); }, [])), { regimeTva: "aucun", salaries: "non", methode: "engagement" });
verifie("K4 : écarts de +10 € et −10 € non compensés", k4.nbEcritures + " " + points(k4, "22").map(function (c) { return c.montant; }).join(), "2 1000,-1000");

// L1 : trésorerie, une opération ajoutée en tête de l'écriture ne déplace pas l'identifiant des autres
function l1(plus, ctrl) {
  var ops = (plus ? [["PEAGE", 50, 5]] : []).concat([["HOTEL LYON", 100, 10], ["HOTEL PARIS", 300, 30], ["HOTEL PARIS ", 40, 30]]), l = [], t = 0;
  ops.forEach(function (o, i) { l.push(["BQ", "1", "20260131", "62510000", o[1], 0, "", "P" + o[0].charAt(0), o[0]], ["BQ", "1", "20260131", "44566000", o[2], 0, "", "", o[0]]); t += o[1] + o[2]; });
  l.push(["BQ", "1", "20260131", "51200000", 0, t]);
  return points(S.analyser(fec(l), { regimeTva: "aucun", salaries: "non", methode: "tresorerie" }), ctrl).filter(function (c) { return !/PEAGE/.test(c.compte); }).map(function (c) { return c.montant + "=" + c.id; }).join(" ; ");
}
verifie("L1 : 72 sur deux hôtels, mêmes identifiants après l'ajout d'un péage", l1(true, "72") + " " + l1(true, "72").split(" ; ").length, l1(false, "72") + " 2");
// L2 : facture insérée et écritures du jour renumérotées : l'identifiant ne passe pas à une autre facture
function l2(factures) {
  var l = [];
  factures.forEach(function (f, i) { l.push(["VE", String(i + 1), "20260110", "41100000", 100 * (f + 4), 0, "C" + f, "FA0" + f], ["VE", String(i + 1), "20260110", "70600000", 0, 100 * (f + 4), "", "FA0" + f]); });
  return points(S.analyser(fec(l), { regimeTva: "aucun", salaries: "non", methode: "engagement" }), "23");
}
var l2a = l2([1, 3]), l2b = l2([1, 2, 3]);
verifie("L2 : FA01 retrouvée, FA02 et FA03 sans l'identifiant d'une autre", l2b.map(function (c) { var m = l2a.filter(function (x) { return x.id === c.id; })[0]; return m ? m.montant === c.montant : "neuf"; }).join(), "true,neuf,neuf");
// L3 : exercice de plus de douze mois, clôture connue
function l3(an, clot) {
  var l = (an || []).reduce(function (s, d) { return s.concat([["AN", "1", d, "51200000", 1000, 0], ["AN", "1", d, "10100000", 0, 1000]]); }, []);
  [["F1", "20250710", "20250703"], ["F2", "20250712", "20250705"], ["F3", "20261230", "20261230"]].forEach(function (f) { l.push(["VE", f[0], f[1], "41100000", 1200, 0, "C1", f[0], "", "", f[2]], ["VE", f[0], f[1], "70600000", 0, 1000, "", f[0], "", "", f[2]], ["VE", f[0], f[1], "44571000", 0, 200, "", f[0], "", "", f[2]]); });
  var x = S.analyser(lisSous(l, "777777777FEC20261231.txt"), { regimeTva: "aucun", salaries: "non", methode: "engagement" });
  return x.exercice.debut + " " + cnt(x, "24");
}
verifie("L3 : à-nouveaux du 01/07, du 30/06, détaillés, ou absents", [["20250701"], ["20250630"], ["20240315", "20250701"], []].map(function (a) { return l3(a); }).join(), "01/07/2025 0,01/07/2025 0,01/07/2025 0,01/07/2025 0");

// M1 : exercice de moins de douze mois, ouvert à la date des à-nouveaux ; écriture mal datée avant l'ouverture
function m1(nom, ans, plus) {
  var l = [], an = function (n, d, c) { l.push(["AN", n, d, c, 1000, 0, "", "", "A nouveau"], ["AN", n, d, "45500000", 0, 1000, "", "", "A nouveau"]); };
  ans.forEach(function (d, i) { an("A" + i, d, i === ans.length - 1 ? "51200000" : "41100000"); });
  for (var m = 1; m <= 9; m++) {
    var f = "20260" + m + (m === 2 ? "28" : [4, 6, 9].indexOf(m) !== -1 ? "30" : "31");
    l.push(["VE", "V" + m, "20260" + m + "10", "41100000", 1200, 0, "C1", "V" + m], ["VE", "V" + m, "20260" + m + "10", "70600000", 0, 1000], ["VE", "V" + m, "20260" + m + "10", "44571000", 0, 200]);
    l.push(["OD", "P" + m, f, "64100000", 1000, 0], ["OD", "P" + m, f, "42100000", 0, 800], ["OD", "P" + m, f, "43100000", 0, 200]);
    l.push(["OD", "T" + m, f, "44571000", 200, 0, "", "", "TVA 0" + m + "/2026"], ["OD", "T" + m, f, "44551000", 0, 200, "", "", "TVA 0" + m + "/2026"]);
  }
  var x = S.analyser(lisSous(l.concat(plus || []), "777777777FEC" + nom + ".txt"));
  return x.exercice.debut + " " + cnt(x, "81") + cnt(x, "82");
}
verifie("M1 : exercice de neuf mois, à-nouveaux du 01/01, du 31/12, détaillés", [["20260101"], ["20251231"], ["20251115", "20260101"]].map(function (a) { return m1("20260930", a); }).join(), "01/01/2026 00,01/01/2026 00,01/01/2026 00");
verifie("M1 : douze mois, à-nouveaux détaillés ou du 05/01", [["20251115", "20260101"], ["20251115", "20251220"], ["20260105"]].map(function (a) { return m1("20261231", a); }).join(), "01/01/2026 00,01/01/2026 00,01/01/2026 00");
var malDatee = [["BQ", "B1", "20251215", "62700000", 10, 0], ["BQ", "B1", "20251215", "51200000", 0, 10]];
verifie("M1 : écriture du 15/12/2025, à-nouveaux du 01/01, du 31/12", [["20260101"], ["20251231"]].map(function (a) { return m1("20261231", a, malDatee); }).join(), "01/01/2026 00,01/01/2026 00");
// Une affectation « Report à nouveau » n'est pas une ouverture
var affecte = function (d) { return [["OD", "R", d, "12000000", 500, 0, "", "", "Report à nouveau"], ["OD", "R", d, "11000000", 0, 500, "", "", "Report à nouveau"]]; };
var m18 = [["AN", "1", "20250701", "51200000", 1000, 0], ["AN", "1", "20250701", "10100000", 0, 1000]].concat(banal("A", "20250710"), affecte("20251231"), banal("Z", "20261230"));
verifie("M1 : dix-huit mois, affectation du 31/12/2025", S.analyser(lisSous(m18, "777777777FEC20261231.txt"), opt).exercice.debut, "01/07/2025");
verifie("M1 : sans à-nouveaux, affectation du 30/06 en première écriture", S.analyser(lisSous(affecte("20260630").concat(banal("Z", "20260930")), "777777777FEC20261231.txt"), opt).exercice.debut, "01/01/2026");

// N1 : écriture isolée mal datée avant les à-nouveaux, exercice court ou long
var isole = function (d) { return [["AC", "X", d, "60100000", 300, 0], ["AC", "X", d, "44566000", 60, 0], ["AC", "X", d, "40100000", 0, 360]]; };
verifie("N1 : neuf mois, écriture du 15/12, à-nouveaux du 01/01, du 31/12, du 05/01", ["20260101", "20251231", "20260105"].map(function (d) { return m1("20260930", [d], isole("20251215")); }).join(), "01/01/2026 00,01/01/2026 00,01/01/2026 00");
verifie("N1 : neuf mois, à-nouveaux du 05/01, écriture du 02/01", m1("20260930", ["20260105"], isole("20260102")), "01/01/2026 00");
verifie("N1 : douze mois, à-nouveaux du 05/01, écriture du 15/12", m1("20261231", ["20260105"], isole("20251215")), "01/01/2026 00");
verifie("N1 : quinze mois, écriture du 15/09/2025", m1("20261231", ["20251001"], isole("20250915").concat(banal("O", "20251010"), banal("P", "20251110"))).slice(0, 10), "01/10/2025");
verifie("N1 : neuf mois, « à nouveau » du 01/06 après cinq mois d'écritures", m1("20260930", ["20260101", "20260601"]), "01/01/2026 00");
// N2 : caisse, mouvement daté avant l'ouverture
function n2(an, depense) {
  var l = [["AN", "1", an, "51200000", 1000, 0], ["AN", "1", an, "53000000", 200, 0], ["AN", "1", an, "10100000", 0, 1200]];
  [["2", "20251220", 0, depense], ["3", "20260110", 100, 0], ["4", "20260301", 0, 20]].forEach(function (x) { l.push(["CA", x[0], x[1], "53000000", x[2], x[3]], ["CA", x[0], x[1], x[2] ? "58000000" : "62600000", x[3], x[2]]); });
  return S.analyser(lisSous(l, "777777777FEC20261231.txt"), opt).constats.filter(function (c) { return c.controle === "51"; }).map(function (c) { return c.importance + " " + c.montant; }).join();
}
verifie("N2 : timbres de 50 € du 20/12, à-nouveaux du 01/01 ou du 31/12", n2("20260101", 50) + "|" + n2("20251231", 50), "jaune null|jaune null");
verifie("N2 : dépense de 250 € : caisse créditrice de 50 €", n2("20260101", 250), "rouge -5000,jaune null");

// Tour 12 : une écriture à plusieurs pièces reste une seule écriture ; nom de fichier sans date de clôture
var bqPieces = function (num, n) { var l = []; for (var i = 0; i < n; i++) l.push(["BQ", num, "20251215", "40100000", 100, 0, "", "R" + i]); return l.concat([["BQ", num, "20251215", "51200000", 0, 100 * n, "", "R0"]]); };
verifie("T12 : neuf mois, une écriture de banque à trois ou huit pièces, sans numéro", [bqPieces("900", 3), bqPieces("900", 8), bqPieces("", 3)].map(function (p) { return m1("20260930", ["20260101"], p).slice(0, 10); }).join(), "01/01/2026,01/01/2026,01/01/2026");
var an12 = function (d) { return [["AN", "1", d, "51200000", 1000, 0], ["AN", "1", d, "10100000", 0, 1000]]; }, t12 = function (l) {
  for (var m = 1; m <= 12; m++) { var d = "2026" + (m < 10 ? "0" : "") + m; l = l.concat(banal("V" + m, d + "10"), banal("W" + m, d + "12")); }
  var x = S.analyser(lisSous(l, "FEC 2026.txt"), opt); return x.exercice.debut + "-" + x.exercice.fin + " " + cnt(x, "24");
};
verifie("T12 : nom sans date de clôture, achat du 15/12/2025, à-nouveaux du 01/01, du 31/12", [an12("20260101"), an12("20251231")].map(function (a) { return t12(a.concat(isole("20251215"))); }).join(), "01/01/2026-31/12/2026 0,01/01/2026-31/12/2026 0");
verifie("T12 : nom sans date de clôture, sans à-nouveaux : premier mois", t12(isole("20251215")).slice(0, 10), "01/12/2025");

// Tour 13 : écriture mal datée sans à-nouveaux ; à-nouveaux saisis en cours de mois ; exercice long
verifie("T13 : douze mois sans à-nouveaux, achat du 15/12/2025, du 15/06/2025", ["20251215", "20250615"].map(function (d) { return m1("20261231", [], isole(d)); }).join(), "01/01/2026 00,01/01/2026 00");
verifie("T13 : création, capital du 20/11/2025", m1("20261231", [], [["OD", "K", "20251120", "51200000", 1000, 0], ["OD", "K", "20251120", "10130000", 0, 1000]]).slice(0, 10), "01/11/2025");
verifie("T13 : neuf mois, à-nouveaux du 05/01, facture du 02/01 saisie le 10", (function () {
  var l = [["AN", "1", "20260105", "51200000", 1000, 0], ["AN", "1", "20260105", "10100000", 0, 1000]];
  ["20260110", "20260930"].forEach(function (d, i) { var p = i ? d : "20260102"; l.push(["VE", "F" + i, d, "41100000", 1200, 0, "C1", "F" + i, "", "", p], ["VE", "F" + i, d, "70600000", 0, 1000, "", "F" + i, "", "", p], ["VE", "F" + i, d, "44571000", 0, 200, "", "F" + i, "", "", p]); });
  var x = S.analyser(lisSous(l, "777777777FEC20260930.txt"), opt); return x.exercice.debut + " " + cnt(x, "24");
})(), "01/01/2026 0");
var long13 = ["10", "11", "12"].reduce(function (l, m) { return l.concat(banal("L" + m, "2025" + m + "05"), banal("M" + m, "2025" + m + "12")); }, []);
verifie("T13 : quinze mois, à-nouveaux du 05/10 et achat du 14/09, ou à-nouveaux détaillés", [m1("20261231", ["20251005"], long13.concat(isole("20250914"))), m1("20261231", ["20250919", "20251005"], long13)].map(function (t) { return t.slice(0, 10); }).join(), "01/10/2025,01/10/2025");
verifie("T13 : douze mois, à-nouveaux détaillés du 15/11 et du 20/12, achat du 14/12", m1("20261231", ["20251115", "20251220"], isole("20251214")), "01/01/2026 00");

// Tour 14 : première période de TVA commencée avant l'ouverture, TVA reprise en à-nouveau
function k14(nom, regime, an, ventes, ods) {
  var l = [["AN", "1", an[0], "51200000", 5000 + an[1], 0], ["AN", "1", an[0], "10100000", 0, 5000], ["AN", "1", an[0], "44571000", 0, an[1]]];
  ventes.forEach(function (v, i) { l = l.concat(vte("V" + i, v[0], v[1])); });
  ods.forEach(function (o, i) { l = l.concat(odTva("O" + i, o[0], o[1], o[2])); });
  var x = S.analyser(lisSous(l.concat(banal("Z", nom.slice(12, 20))), nom), { regimeTva: regime, salaries: "non", methode: "engagement" });
  return points(x, "73").map(function (c) { var p = c.piste.lignes; return c.importance + " " + c.montant + (p[p.length - 1][2] === c.montant ? "" : " piste fausse"); }).join();
}
var k14v = [["20260210", 200], ["20260310", 200]], k14t = function (an, od, plus) { return k14("123456789FEC20270131.txt", "trimestriel", ["20260201", an], k14v, [["20260331", od, "TVA T1 2026"]].concat(plus || [])); };
verifie("T14 : trimestre ouvert le 01/02, TVA de janvier en à-nouveau", k14t(200, 600), "");
verifie("T14 : même dossier, TVA de janvier non déclarée", k14t(200, 400), "rouge 20000");
verifie("T14 : T4 2025 encore en à-nouveau, soldé par une OD de février", k14t(700, 600, [["20260220", 500, "TVA T4 2025"]]), "");
verifie("T14 : janvier soldé avant l'ouverture", k14t(0, 400), "");
// Clôture au 30/09 ou au 31/12 : ouverture incertaine, la reprise est citée et non comptée (tour 16).
verifie("T14 : mensuel, ouverture au 16/09/2025, clôture au 15/09, au 30/09, au 31/12/2026", ["20260915", "20260930", "20261231"].map(function (f) { return k14("123456789FEC" + f + ".txt", "mensuel", ["20250916", 100], [["20250920", 200]], [["20250930", 300, "TVA 09/2025"]]); }).join(), ",jaune -10000,jaune -10000");
// Clôture absente du nom du fichier (supervision-16-2) : la reprise est citée ; l'ouverture saisie tranche.
(function () {
  var l = [["AN", "A1", "20250915", "44571000", 0, 100], ["AN", "A1", "20250915", "51200000", 100, 0]].concat(vte("V1", "20250920", 100), odTva("T1", "20250930", 200, "TVA septembre 2025"), banal("Z", "20251130"));
  var x = function (ouv, nom) { var a = S.analyser(lisSous(l, nom || "export.txt"), { regimeTva: "mensuel", salaries: "non", ouverture: ouv || null }); return [a.exercice.debut + " " + a.exercice.fin, points(a, "73").map(function (c) { return c.importance + " " + c.montant + " " + /Ouverture de l'exercice/.test(c.correction); }).join()].join(" | "); };
  verifie("16-2 : sans date de clôture, reprise citée, à vérifier", x(), "01/09/2025 31/08/2026 | jaune -10000 true");
  verifie("16-2 : ouverture saisie au 15/09/2025, reprise comptée", x({ a: 2025, m: 9, j: 15 }), "15/09/2025 14/09/2026 | ");
  verifie("16-2 : ouverture saisie au 01/09/2025, écart confirmé", x({ a: 2025, m: 9, j: 1 }), "01/09/2025 31/08/2026 | rouge -10000 false");
  verifie("16-2 : clôture dans le nom, rien de changé", x(null, "123456789FEC20260914.txt"), "15/09/2025 14/09/2026 | ");
})();
verifie("T14 : à-nouveaux saisis le 05/01, TVA de décembre soldée en janvier", k14("123456789FEC20261231.txt", "mensuel", ["20260105", 500], [["20260110", 200]], [["20260120", 500, "TVA décembre 2025"], ["20260220", 200, "TVA janvier 2026"]]), "");
verifie("T14 : exercice civil, à-nouveau du 4457 hors comparaison", k14("123456789FEC20261231.txt", "trimestriel", ["20260101", 500], [["20260110", 200]], [["20260120", 500, "TVA T4 2025"], ["20260420", 200, "TVA T1 2026"]]), "");

// Tour 15 : à-nouveaux saisis en cours de mois, à-nouveau du 4457 débiteur, OD antérieure tardive
verifie("T15 : exercice civil, à-nouveaux du 02/01, 05/01 ou 31/01, 4457 ancien non repris", ["20260102", "20260105", "20260131"].map(function (d) { return k14("123456789FEC20261231.txt", "mensuel", [d, 450], [["20260110", 200]], [["20260120", 300, "TVA decembre 2025"], ["20260220", 200, "TVA janvier 2026"]]); }).join(), ",,");
verifie("T15 : même dossier, trimestriel", k14("123456789FEC20261231.txt", "trimestriel", ["20260102", 1100], [["20260110", 600]], [["20260120", 900, "TVA T4 2025"], ["20260420", 600, "TVA T1 2026"]]), "");
verifie("T15 : même dossier, TVA de décembre déclarée avec janvier", k14("123456789FEC20261231.txt", "mensuel", ["20260102", 450], [["20260110", 200]], [["20260220", 650, "TVA janvier 2026"]]), "rouge -45000");
verifie("T15 : neuf mois, à-nouveaux du 05/01", k14("123456789FEC20260930.txt", "mensuel", ["20260105", 450], [["20260110", 200]], [["20260120", 300, "TVA decembre 2025"], ["20260220", 200, "TVA janvier 2026"]]), "");
verifie("T15 : à-nouveau du 4457 débiteur de 150 €, déclaré 250 €, puis 400 €", [k14t(-150, 250), k14t(-150, 400)].join("/"), "/rouge -15000");
verifie("T15 : à-nouveau débiteur de 50 €", k14t(-50, 350), "");
verifie("T15 : T4 2025 soldé par une OD d'avril", k14t(700, 600, [["20260410", 500, "TVA T4 2025"]]), "");
verifie("T15 : OD antérieure supérieure à la reprise", k14t(300, 400, [["20260220", 500, "TVA T4 2025"]]), "");

// Tour 16 : situation d'un exercice civil, à-nouveaux du 02/01 : la reprise ne masque pas une erreur de TVA
var k16 = function (d, an, od, fev) { return k14("123456789FEC20260930.txt", "mensuel", [d, an], [["20260110", 200], ["20260210", 200]], [["20260220", od, "TVA janvier 2026"], ["20260320", fev || 200, "TVA fevrier 2026"]]); };
verifie("T16 : reprise de 200 € et déclaré 400 €, à-nouveaux du 01/01, 02/01, 05/01", ["20260101", "20260102", "20260105"].map(function (d) { return k16(d, 200, 400); }).join(), "rouge -20000,jaune -20000,jaune -20000");
verifie("T16 : reprise de 200 €, déclaré 350 €", k16("20260102", 200, 350), "rouge -15000");
verifie("T16 : reprise possible, puis février non déclaré : pas de compensation", k16("20260102", 200, 400, 50), "rouge 15000,jaune -20000");
verifie("T16 : reprise sans effet, janvier juste", k16("20260102", 200, 200), "");

// ---- Décisions 51 à 54 ----
function paieDe(d) { return [["OD", "S" + d, d, "64110000", 100, 0], ["OD", "S" + d, d, "42100000", 0, 100]]; }
function mm(m) { return (m < 10 ? "0" : "") + m; }
var NOM26 = "777777777FEC20261231.txt";
function comptes(res, ctrl) { return points(res, ctrl).map(function (c) { return c.importance + " " + c.compte.replace(/^.*? – (paie de )?/, ""); }).join(); }
// 51 : paie de janvier à novembre, OD de TVA de janvier à octobre et novembre ; FEC arrêté à la clôture, puis la veille.
function annee(arrete, plus) {
  var l = [];
  for (var m = 1; m <= 12; m++) {
    l = l.concat(vte("V" + m, "2026" + mm(m) + "10", 200));
    if (m < 12) l = l.concat(paieDe("2026" + mm(m) + "28"), odTva("T" + m, "2026" + mm(m) + "28", 200, "TVA " + mm(m) + "/2026"));
  }
  return S.analyser(lisSous(l.concat(plus || [], banal("Z", arrete)), NOM26), { regimeTva: "mensuel", salaries: "oui", methode: "engagement" });
}
verifie("51 : arrêté à la clôture, paie et TVA de décembre", comptes(annee("20261231"), "81") + " | " + comptes(annee("20261231"), "82"), "rouge décembre 2026 | jaune décembre 2026");
verifie("51 : arrêté au 30/12, décembre pas encore dû", comptes(annee("20261230"), "81") + comptes(annee("20261230"), "82"), "");
var a51 = annee("20261231", paieDe("20261228").concat(odTva("T12", "20261231", 150, "TVA 12/2026")));
verifie("51 : décembre complet, OD de 150 € pour 200 € collectés", comptes(a51, "81") + comptes(a51, "82") + points(a51, "73").map(function (c) { return c.compte.slice(-13) + " " + c.montant; }).join(), "décembre 2026 5000");
// 52 : première écriture en mai, à l'ouverture en janvier par le nom du fichier ; paie et TVA à partir de mai.
function creee(o) {
  var l = [["OD", "K", "20260504", "51200000", 1000, 0], ["OD", "K", "20260504", "10100000", 0, 1000]];
  [5, 6].forEach(function (m) { l = l.concat(vte("V" + m, "2026" + mm(m) + "10", 200), paieDe("2026" + mm(m) + "28"), odTva("T" + m, "2026" + mm(m) + "28", 200, "TVA " + mm(m) + "/2026")); });
  var x = S.analyser(lisSous(l.concat(banal("Z", "20260731")), NOM26), Object.assign({ regimeTva: "mensuel", salaries: "oui", methode: "engagement" }, o));
  return cnt(x, "81") + "," + cnt(x, "82");
}
verifie("52 : sans date, janvier à avril réclamés", creee({}), "4,4");
verifie("52 : début d'activité au 04/05/2026", creee({ debutActivite: { a: 2026, m: 5, j: 4 } }), "0,0");
verifie("52 : début au 15/03/2026, mars et avril réclamés", creee({ debutActivite: { a: 2026, m: 3, j: 15 } }), "2,2");
var acomptes52 = S.analyser(lisSous(banal("D1", "20260105").concat(banal("D9", "20261231")), NOM26), { regimeTva: "ca12", salaries: "non", debutActivite: { a: 2026, m: 9, j: 1 } });
verifie("52 : acompte de juillet non réclamé avant le début d'activité", points(acomptes52, "82").map(function (c) { return /TVA de (\S+ \d{4})/.exec(c.correction)[1]; }).join(), "décembre 2026");
// 53 : factures de 400, 600 et 800 € de TVA au 44574 ; 200, 400 et 600 € encaissés, virés au 44571 et déclarés.
function attente(compte, vire2) {
  var l = [];
  [[2, 400, 200], [3, 600, 400], [4, 800, 600]].forEach(function (x) {
    var d = "2026" + mm(x[0]), v = vte("V" + x[0], d + "05", x[1]);
    v[2][3] = compte;
    l = l.concat(v, [["OD", "E" + x[0], d + "20", compte, x[2], 0], ["OD", "E" + x[0], d + "20", "44571000", 0, x[2]]],
      vire2 ? [["OD", "E" + x[0], d + "20", "44566000", 50, 0], ["OD", "E" + x[0], d + "20", "44564000", 0, 50]] : [], odTva("T" + x[0], d + "28", x[2], "TVA " + mm(x[0]) + "/2026"));
  });
  return points(S.analyser(lisSous(l.concat(banal("Z", "20260531")), NOM26), { regimeTva: "mensuel", salaries: "non", methode: "engagement" }), "73").length;
}
verifie("53 : TVA en attente au 44574, comme au 44588", attente("44574000") + "," + attente("44588000"), "0,0");
verifie("53 : virement groupé avec la TVA déductible en attente", attente("44574000", true), 0);
// 54 : numéros manquants d'une série datée.
function serie(l) {
  var x = points(S.analyser(lisSous([].concat.apply([], l.map(function (n) { return vte(n[0], n[1], 200 + +n[1].slice(-2)); })).concat(banal("Z", "20261130")), "777777777FEC20261130.txt"), opt), "21");
  return x.map(function (c) { return c.correction.split(".")[0]; }).join();
}
verifie("54 : numérotation annuelle", serie([["FA2025119", "20251215"], ["FA2025120", "20251220"], ["FA2026001", "20260105"], ["FA2026002", "20260110"]]), "");
verifie("54 : numérotation mensuelle, deux formes", serie([["F2601001", "20260105"], ["F2601002", "20260110"], ["F2602001", "20260205"], ["F2602002", "20260210"]]) + serie([["F202601001", "20260105"], ["F202601002", "20260110"], ["F202602001", "20260205"]]), "");
verifie("54 : trou dans un mois toujours signalé", serie([["F2601001", "20260105"], ["F2601003", "20260110"], ["F2602001", "20260205"], ["F2602002", "20260210"]]), "1 numéro manquant dans la suite : F2601002");
verifie("54 : compteur sans période, suite non coupée", serie([["F2601", "20260105"], ["F2604", "20260110"], ["F2702", "20260205"]]).slice(0, 21), "99 numéros manquants ");

verifie("FEC vide : aucun constat", S.analyser({ lignes: [] }).constats.length, 0);

console.log(echecs ? "\n" + echecs + " échec(s)" : "\nTous les contrôles passent.");
process.exit(echecs ? 1 : 0);
