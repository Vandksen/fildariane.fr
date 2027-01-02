/* Contrôle de non-régression du lettrage des encaissements (moteur et copies).
   Usage : node scripts/controle-lettrage-encaissements.js */
"use strict";
var assert = require("assert"), path = require("path");
var E = require(process.env.MOTEUR || path.join(__dirname, "../lettrage-encaissements-moteur.js"));
var TITRES = ["Date", "Jnl", "Pièce", "Facture", "Libellé", "Débit", "Lettrage", "Crédit"].join("\t");
var J = "12/03/2027", K = "13/03/2027";
function facture(d, n, m) { return [d, "OD", "", "", "Paiement FACT " + n, m, "", ""].join("\t"); }
function banque(d, t, m) { return [d, "BQ", "", "", t, "", "", m].join("\t"); }
function lettre(lignes, o) { var lu = E.lit([TITRES].concat(lignes).join("\n")); return { lu: lu, r: E.rapproche(lu.lignes, o || {}) }; }
function codes(x) { return x.r.lignes.map(function (l) { return l.code; }).join(","); }
// Chaque groupe proposé se solde au centime.
function solde(x) { x.r.groupes.forEach(function (g) { assert.strictEqual(g.lignes.reduce(function (t, n) { return t + x.r.lignes[n].net; }, 0), 0, "groupe " + g.code + " non soldé"); }); }

// 10. Copies : une ligne sans montant garde sa place (banque-5-1).
var x = lettre([facture(J, "2703118", "60,00"), [J, "OD", "", "", "Report", "", "", ""].join("\t"), banque(K, "DURAND 2703118", "60,00"), facture(J, "2703119", "41,00"), banque(K, "PETIT 2703119", "41,00")]);
assert.strictEqual(E.copieCodes(x.lu, x.r), "A\n\nA\nB\nB", "codes seuls : une ligne par ligne collée");
assert.strictEqual(E.copieCompte(x.lu, x.r).split("\n").length, 6, "compte lettré : titres et cinq lignes");
assert.deepStrictEqual(E.copieCompte(x.lu, x.r).split("\n")[2].split("\t").slice(8), ["", "sans montant"]);

// 20. Copies : une ligne collée sans ses cellules vides de fin (banque-5-2).
x = lettre([[J, "OD", "", "", "Paiement FACT 2703118", "60,00"].join("\t"), banque(K, "DURAND 2703118", "60,00")]);
var copie = E.copieCompte(x.lu, x.r).split("\n").map(function (l) { return l.split("\t"); });
copie.forEach(function (l) { assert.strictEqual(l.length, 10, "dix colonnes sur chaque ligne"); });
assert.deepStrictEqual(copie[0].slice(8), ["Lettrage proposé", "Méthode"]);
assert.deepStrictEqual(copie[1].slice(5), ["60,00", "", "", "A", "référence"]);
assert.deepStrictEqual(copie[2].slice(5), ["", "", "60,00", "A", "référence"]);

// 30. Une méthode par passe.
[
  ["référence", [facture(J, "2703118", "60,00"), banque(K, "DURAND 27 03 118", "60,00")], "A,A"],
  ["référence", [facture(J, "2703118", "60,00"), facture(J, "2703119", "41,00"), banque(K, "DURAND 27031182703119", "101,00")], "A,A,A"],
  ["réf. tronquée", [facture(J, "2703118", "310,40"), banque(K, "GARAGE".padEnd(35, " Z") + " FACT 2703", "310,40")], "A,A"],
  ["montant et date, mais l'encaissement cite une autre facture", [facture(J, "2703118", "75,00"), facture("05/03/2026", "2703120", "90,00"), banque(J, "VIR A 2703120", "75,00")], ",,"],
  ["montant et date", [facture(J, "2703118", "75,00"), banque(J, "VIR A", "75,00")], "A,A"],
  ["montants du jour", [facture(J, "2703118", "75,00"), facture(J, "2703119", "75,00"), banque(J, "VIR A", "75,00"), banque(J, "VIR B", "75,00")], "A,A,A,A"],
  ["somme du jour", [facture(J, "2703118", "75,10"), facture(J, "2703119", "24,95"), facture(J, "2703120", "12,00"), banque(J, "VIR A", "100,05")], "A,A,,A"],
  ["journée", [facture(J, "2703118", "100,00"), facture(J, "2703119", "50,00"), facture(J, "2703120", "30,00"), banque(J, "CHQ 1", "110,00"), banque(J, "CHQ 2", "70,00")], "A,A,A,A,A"]
].forEach(function (c) {
  var y = lettre(c[1]);
  assert.strictEqual(codes(y), c[2], c[0]);
  y.r.lignes.forEach(function (l) { if (l.code) assert.strictEqual(l.methode, c[0]); });
  solde(y);
});
// Rien n'est lettré si le montant diffère d'un centime, ou si deux factures conviennent.
assert.strictEqual(codes(lettre([facture(J, "2703118", "75,00"), banque(J, "DURAND 2703118", "75,01")])), ",");
assert.strictEqual(codes(lettre([facture(J, "2703118", "75,00"), facture(J, "2703119", "75,00"), banque(J, "VIR A", "75,00")])), ",,");

// 35. Plusieurs solutions possibles (décision 41) : rien n'est lettré, l'encaissement est signalé.
function doutes(y) { return y.r.lignes.map(function (l) { return l.doute ? "?" : l.code; }).join(","); }
var F3 = [facture(J, "2703118", "60,00"), facture(J, "2703119", "40,00")];
[
  ["deux virements pour une somme (banque-2-8)", F3.concat(banque(J, "VIR A", "100,00"), banque(J, "VIR B", "100,00")), ",,?,?"],
  ["deux factures exactes et une somme (banque-3-5)", [facture(J, "2703101", "100,00"), facture(J, "2703102", "100,00")].concat(F3, banque(J, "VIR X", "100,00")), ",,,,?"],
  ["deux sommes pour un virement", F3.concat(facture(J, "2703120", "70,00"), facture(J, "2703121", "30,00"), banque(J, "VIR X", "100,00")), ",,,,?"],
  // 60 + 40 pour l'un, 60 + 25 pour l'autre : la facture de 60,00 ne sert qu'une fois.
  ["facture disputée", F3.concat(facture(J, "2703120", "25,00"), banque(J, "VIR A", "100,00"), banque(J, "VIR B", "85,00")), ",,,?,?"],
  // 60 + 40 pour l'un ; l'autre garde 55 + 30 : une seule répartition.
  ["somme restante", F3.concat(facture(J, "2703120", "25,00"), facture(J, "2703121", "55,00"), facture(J, "2703122", "30,00"), banque(J, "VIR A", "100,00"), banque(J, "VIR B", "85,00")), "A,A,,B,B,A,B"],
  ["facture payée deux fois", [facture(J, "2703118", "60,00"), banque(K, "DURAND 2703118", "60,00"), banque(K, "DUPONT 2703118", "60,00")], ",?,?"],
  ["deux libellés coupés", [facture(J, "2703118", "60,00"), banque(K, "GARAGE".padEnd(35, " Z") + " FACT 2703", "60,00"), banque(K, "ATELIER".padEnd(35, " Z") + " FACT 2703", "60,00")], ",?,?"]
].forEach(function (c) {
  var y = lettre(c[1]);
  assert.strictEqual(doutes(y), c[2], c[0]);
  solde(y);
});
x = lettre(F3.concat(banque(J, "VIR A", "100,00"), banque(J, "VIR B", "100,00")));
assert.ok(/\tnon lettrée : plusieurs solutions$/.test(E.copieCompte(x.lu, x.r)), "motif dans la copie");
// Bordereau ambigu : ses factures ne sont pas lettrées par la somme du jour (banque-6-3).
var amb = E.litBordereau("Date;Montant;Client;Facture\n12/03/2027;60,00;DURAND;2703118\n12/03/2027;40,00;PETIT;2703119", "LCR.csv");
x = lettre(F3.concat(banque(J, "REMISE LCR 1", "100,00"), banque(J, "REMISE LCR 2", "100,00")), { bordereaux: [amb] });
assert.deepStrictEqual([x.r.bordereaux[0].etat, doutes(x)], ["remise ambiguë", ",,?,?"]);
// Recherche bornée : au-delà, aucune conclusion, et un temps raisonnable.
var gros = [], t0 = Date.now();
for (var i = 0; i < 120; i++) gros.push(facture(J, String(2703200 + i), (500 + 2 * i) + ",00"));
for (i = 0; i < 40; i++) gros.push(banque(J, "VIR " + i, (1980 + 2 * i) + ",01"));
x = lettre(gros);
assert.strictEqual(x.r.groupes.length, 0);
assert.ok(Date.now() - t0 < 10000, "temps borné");

// 40. Bordereau LCR : guillemets, total, remise de fin d'année (banque-1-11 et 3-3).
var b = E.litBordereau('"Date";"Montant";"Client";"Facture"\n"04/01/2027";"1.234,56";"DUPONT; FILS";"2703118"\n"04/01/2027";"90,50";"PETIT";"2703119"\n;"1.325,06";;', "LCR 28-12-REMISE.csv");
assert.deepStrictEqual([b.lignes.length, b.total, b.totalLu, b.erreurs.length, b.dateRemise], [2, 132506, 132506, 0, "2026-12-28"]);
x = lettre([facture("29/12/2026", "2703118", "1 234,56"), facture("29/12/2026", "2703119", "90,50"), banque("20/12/2026", "REMISE LCR", "1 325,06"), banque("29/12/2026", "REMISE LCR", "1 325,06")], { bordereaux: [b] });
assert.strictEqual(codes(x), "A,A,,A");
assert.strictEqual(x.r.bordereaux[0].etat, "lettré");
solde(x);

// 50. Lettrage existant en minuscule rendu tel quel, et code neuf différent (banque-10-7).
function deja(d, t, deb, code, cre) { return [d, "BQ", "", "", t, deb, code, cre].join("\t"); }
x = lettre([deja(J, "Paiement FACT 2602640", "100,00", "A", ""), deja(J, "VIR 2602640", "", "A", "100,00"), deja(J, "Paiement FACT 2602641", "300,00", "a", ""), deja(K, "VIR 2602641 acompte", "", "a", "100,00"),
  deja(J, "Paiement FACT 2602642", "50,00", "", ""), deja(J, "VIR 2602642", "", "", "50,00")]);
assert.strictEqual(E.copieCodes(x.lu, x.r), "A\nA\na\na\nB\nB");

// 60. Titres « Montant débit » ou « Débit EUR » (banque-13-2).
["Montant débit|Montant crédit", "Débit EUR|Crédit EUR"].forEach(function (t) {
  var c = E.lit(["Date", "Journal", "Compte", "Pièce", "Libellé"].concat(t.split("|"), "Lettrage").join("\t") + "\n" + [J, "VE", "411A", "1", "FACTURE", "100,00", "", ""].join("\t") + "\n" + [J, "BQ", "411A", "2", "VIR", "", "100,00", ""].join("\t"));
  assert.deepStrictEqual(c.lignes.map(function (l) { return l.net; }), [10000, -10000], t);
});

// 70. Collage sans titres : jamais lu, quelle que soit sa disposition ; avec titres, fins de ligne vides perdues admises (décision 91).
var P = ["Paiement FACT 2703118", "Paiement FACT 2703119", "DURAND 2703118", "PETIT 2703119"];
var COMPTE = [[J, "OD", "P1", P[0], "60,00", "", "60,00"], [J, "OD", "P2", P[1], "41,00", "", "101,00"], [K, "BQ", "P3", P[2], "", "60,00", "41,00"], [K, "BQ", "P4", P[3], "", "41,00", "0,00"]];
function colle(f, avant, apres) { return (avant || []).concat(COMPTE.map(f), apres || []).map(function (l) { return l.join("\t"); }).join("\n"); }
function sansFin(l) { l = l.slice(); while (l.length && !l[l.length - 1]) l.pop(); return l; }
function acd(l) { return [l[0], l[1], l[2], "", l[3], l[4], "", l[5]]; }
function deuxGroupes(texte, nom) {
  var lu = E.lit(texte), r = E.rapproche(lu.lignes, {});
  assert.strictEqual(r.lignes.map(function (l) { return l.code + l.methode; }).join(","), "Aréférence,Bréférence,Aréférence,Bréférence", nom);
  solde({ r: r });
  return { lu: lu, r: r };
}
var SIX = ["Date", "Jnl", "Pièce", "Libellé", "Débit", "Crédit"];
deuxGroupes(colle(function (l) { return sansFin(l.slice(0, 6)); }, [SIX]), "six colonnes sans cases vides");
deuxGroupes(colle(function (l) { return sansFin(acd(l)); }, [TITRES.split("\t")]), "ACD sans cases vides");
[["six colonnes", function (l) { return l.slice(0, 6); }], ["ACD", acd], ["solde en septième colonne", function (l) { return l; }],
 ["solde « 60,00 D »", function (l) { return l.slice(0, 6).concat(l[6] + " D"); }],
 ["lettrage vide puis solde", function (l) { return l.slice(0, 6).concat("", l[6]); }],
 ["sans la pièce", function (l) { return [l[0], l[1], l[3], l[4], l[5]]; }],
 ["sans la pièce, avec solde", function (l) { return [l[0], l[1], l[3], l[4], l[5], l[6]]; }],
 ["avec le compte", function (l) { return [l[0], l[1], "411000"].concat(l.slice(2, 6)); }]
].forEach(function (c) {
  var lu = E.lit(colle(c[1]));
  assert.deepStrictEqual([lu.titresRequis, lu.lignes.length], [true, 0], c[0]);
});

// 80. En-tête au-dessus des titres (banque-16-4) : lu, et à sa place dans les copies.
[[["Date", "Jnl", "Pièce", "Libellé", "Lettrage", "Débit", "Crédit"], function (l) { return l.slice(0, 4).concat("", l[4], l[5]); }], [TITRES.split("\t"), acd]].forEach(function (c) {
  var y = deuxGroupes(colle(c[1], [["Compte 411000 CLIENTS"], c[0]]), "en-tête");
  assert.strictEqual(E.copieCodes(y.lu, y.r), "\n\nA\nB\nA\nB");
  var t = E.copieCompte(y.lu, y.r).split("\n");
  assert.strictEqual(t.length, 6);
  assert.ok(/^Compte 411000/.test(t[0]) && /Lettrage proposé\tMéthode$/.test(t[1]));
});

// 90. Lignes de total, de solde ou de report (banque-16-5) : non reprises, à leur place ; un report daté reste une écriture.
[["Total", "", "", ""], ["", "", "", "Total"], ["Solde", "", "", ""], ["Totaux au 31/03/2027", "", "", ""]].forEach(function (d) {
  var y = deuxGroupes(colle(function (l) { return l.slice(0, 6); }, [SIX], [d.concat("101,00", "60,00")]), d.join(""));
  assert.strictEqual(y.lu.totaux, 1);
  assert.strictEqual(E.copieCodes(y.lu, y.r), "A\nB\nA\nB\n");
});
assert.strictEqual(E.lit(SIX.join("\t") + "\n" + ["01/01/2027", "AN", "", "Report à nouveau", "41,00", ""].join("\t")).lignes.length, 1);
assert.strictEqual(E.lit("Jnl\tLibellé\tDébit\tCrédit\n\tSolde FACT 2703118\t41,00\t").lignes.length, 1, "sans colonne de date");

console.log("Lettrage des encaissements : contrôle réussi.");
