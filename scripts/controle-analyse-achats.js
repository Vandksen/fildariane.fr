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
console.log("Analyse des achats : contrôles réussis.");
