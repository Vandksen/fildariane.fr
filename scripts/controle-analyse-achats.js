/* Contrôle de non-régression de l'analyse des achats et des ventes : numérotation des factures.
   La lecture du collage est contrôlée par controle-format-collage.js.
   Usage : node scripts/controle-analyse-achats.js */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var racine = path.join(__dirname, "..");
function source(nom) { return fs.readFileSync(path.join(racine, nom), "utf8"); }
function extrait(code, debut, fin) {
  var a = code.indexOf(debut), b = code.indexOf(fin, a);
  assert.ok(a >= 0 && b > a, "introuvable : " + debut);
  return code.slice(a, b + fin.length);
}
var page = source("analyse-achats.html");
// 10. Numérotation qui repart à chaque période (décision 54).
var bacNum = { BigInt: BigInt, M: { dateFr: function (d) { return d.j + "/" + d.m + "/" + d.a; } } };
vm.runInNewContext(extrait(page, "  function periodesNumeros(", "\n  }\n") + extrait(page, "  function numerotation(", "\n  }\n") + "M.num = numerotation;", bacNum);
function anomalies(l) {
  return bacNum.M.num(l.map(function (x, i) { var d = x[1].split("/"); return { facture: x[0], piece: "", nom: "ALPHA", n: Date.UTC(d[2], d[1] - 1, d[0]) / 864e5, date: { a: +d[2], m: +d[1], j: +d[0] } }; }))
    .anomalies.map(function (a) { return a.type + " " + a.detail; }).join(" ; ");
}
assert.strictEqual(anomalies([["F2601001", "05/01/2026"], ["F2601002", "10/01/2026"], ["F2602001", "05/02/2026"]]), "", "série mensuelle");
assert.strictEqual(anomalies([["FA2025120", "20/12/2025"], ["FA2026001", "05/01/2026"]]), "", "série annuelle");
assert.strictEqual(anomalies([["F2601001", "05/01/2026"], ["F2601003", "10/01/2026"], ["F2602001", "05/02/2026"]]), "Numéro manquant n° 2601002, entre F2601001 et F2601003", "trou dans un mois");
// 20. Mois sans facture : présence d'un tiers mois par mois.
var bacMois = { M: {}, simple: function (t) { return String(t).toLowerCase(); } }, bout = function (nom) { var a = page.indexOf("  function " + nom + "("), l = page.indexOf("\n", a); assert.ok(a >= 0, nom); return page.slice(a, l + 1); };
vm.runInNewContext(extrait(page, "  function presence(", "\n  }\n") + bout("nomMois") + bout("phraseArret") + bout("phrasePeriode") + extrait(page, "  var MOIS = [", "];") + "M.p = presence; M.arret = phraseArret; M.periode = phrasePeriode;", bacMois);
function sans(mois, avoirs, du, au) {   // mois avec facture, comptés de janvier 2026
  var l = mois.map(function (m) { return [m, 100]; }).concat((avoirs || []).map(function (m) { return [m, -100]; })), jour = function (m) { return { a: 2026 + Math.floor((m - 1) / 12), m: (m - 1) % 12 + 1, j: 5 }; };
  var r = bacMois.M.p([{ lignes: l.map(function (x) { return { date: jour(x[0]), montant: x[1] }; }) }], jour(du || 1), jour(au || 12));
  return r ? r.groupes[0].sans.map(function (i) { return i + (du || 1); }).join(",") + (r.groupes[0].arret >= 0 ? "|" + (r.groupes[0].arret + (du || 1)) : "") : "court";
}
assert.strictEqual(sans([1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12]), "8", "un mois vide");
assert.strictEqual(sans([1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12], [8]), "8", "un avoir n'est pas une facture");
assert.strictEqual(sans([1, 4, 7, 10]), "", "trimestriel : pas d'alerte");
assert.strictEqual(sans([5, 6, 7, 9, 10, 11, 12]), "8", "contrat commencé en mai : rien avant");
assert.strictEqual(sans([9, 10, 12]), "", "trois factures : trop peu");
assert.strictEqual(sans([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]), "|11", "dernier mois vide : arrêt possible, pas une pièce à réclamer");
assert.strictEqual(sans([1, 2, 3, 4, 5, 6, 7, 8]), "|8", "arrêté fin août");
assert.strictEqual(sans([1, 2, 3, 4, 6, 7, 8, 9, 10]), "5|10", "un trou, puis un arrêt");
(function () {
  var L = function (m, no, piece) { return { date: { a: 2026, m: m, j: 5 }, montant: 100, facture: no, piece: piece }; }, tout = function (n) { var l = []; for (var m = 1; m <= n; m++) l.push(L(m, "F" + m, "P" + m)); return l; };
  var r = bacMois.M.p([{ nom: "ALPHA", lignes: tout(11) }], { a: 2026, m: 1, j: 5 }, { a: 2026, m: 11, j: 5 });
  assert.strictEqual(bacMois.M.periode(r), "Période contrôlée : de janvier à novembre 2026, de la première à la dernière ligne collée", "période dite : décembre n'est pas collé");
  r = bacMois.M.p([{ nom: "ALPHA", lignes: tout(8) }], { a: 2026, m: 1, j: 5 }, { a: 2026, m: 12, j: 5 });
  assert.strictEqual(bacMois.M.arret(r, r.groupes[0]), "ALPHA (plus de facture depuis août 2026)");
  // Factures distinctes : même numéro de facture, même pièce sans numéro de facture, puis lignes sans numéro.
  r = bacMois.M.p([{ nom: "ALPHA", lignes: tout(12).concat([L(3, "f3", "P90"), L(4, "F40", "P4"), L(5, "", "P50"), L(5, "", "P50"), L(6, "", ""), L(6, "", "")]) }], { a: 2026, m: 1, j: 5 }, { a: 2026, m: 12, j: 5 });
  assert.strictEqual(Array.from(r.groupes[0].cases).join(""), "111223111111", "factures distinctes par mois");
})();
assert.strictEqual(sans([1, 2, 3, 5], [], 1, 5), "court", "moins de six mois");
assert.strictEqual(sans([7, 8, 9, 10, 11, 12, 14, 15, 16, 17, 18], [], 7, 18), "13", "exercice décalé, de juillet à juin");
console.log("Analyse des achats : contrôles réussis.");
