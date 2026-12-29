/* Contrôle du moteur LMNP (lmnp-moteur.js). Attendus calculés à la main, montants en centimes.
   Usage : node scripts/controle-lmnp.js */
"use strict";
var assert = require("assert"), L = require("../lmnp-moteur.js");
function ex(o) { return Object.assign({ loyers: 1440000, externes: 260000, taxes: 110000, interets: 320000, dotation: 900000, comptable: -228000, stock: 400000, imputation: null }, o); }
function v(o, cles) { var r = L.calcule(ex(o)); return cles.map(function (c) { return r[c]; }); }

// Limite 14 400 − 2 600 − 1 100 − 3 200 = 7 500 ; dotation 9 000 : 1 500 écartés ; −2 280 + 1 500 = −780.
assert.deepStrictEqual(v({}, ["limite", "deduit", "nonDeduit", "impute", "fiscal", "stockFin", "autresCharges"]), [750000, 750000, 150000, 0, -78000, 550000, 78000]);
// Dotation de 5 000 : place de 2 500 pour le stock de 4 000 ; comptable 1 720, fiscal −780, reste 1 500.
assert.deepStrictEqual(v({ dotation: 500000, comptable: 172000 }, ["nonDeduit", "place", "impute", "fiscal", "stockFin"]), [0, 250000, 250000, -78000, 150000]);
// Imputation choisie, puis demandée au-delà du maximum ou du stock.
assert.deepStrictEqual(v({ dotation: 500000, comptable: 172000, imputation: 100000 }, ["impute", "fiscal", "stockFin"]), [100000, 72000, 300000]);
assert.deepStrictEqual(v({ dotation: 500000, comptable: 172000, imputation: 900000 }, ["impute"]), [250000]);
assert.deepStrictEqual(v({ dotation: 500000, comptable: 172000, stock: 50000 }, ["impute", "stockFin"]), [50000, 0]);
assert.deepStrictEqual(v({ dotation: 500000, comptable: 172000, imputation: 0 }, ["impute", "fiscal"]), [0, 172000]);
// Charges supérieures aux loyers : limite nulle, jamais plus que la dotation réintégrée.
assert.deepStrictEqual(v({ loyers: 500000, comptable: -1168000 }, ["solde", "limite", "nonDeduit", "impute", "fiscal", "stockFin"]), [-190000, 0, 900000, 0, -268000, 1300000]);
// Dotation égale à la limite ; biens entièrement amortis : le stock s'impute seul.
assert.deepStrictEqual(v({ dotation: 750000 }, ["nonDeduit", "impute"]), [0, 0]);
assert.deepStrictEqual(v({ dotation: 0, comptable: 672000 }, ["impute", "stockFin", "fiscal"]), [400000, 0, 272000]);

// Réforme 2027, préparée : 2,5 % de 200 000 = 5 000 ; 800 de meubles ; 5 800 admis sur 7 500 ; 3 200 perdus.
var p = L.projette(ex({}), { nature: "longue", valeur: 20000000, dotationLocaux: 820000 });
assert.deepStrictEqual([p.plafond, p.locaux, p.meubles, p.deduit, p.perdu, p.ecart], [500000, 500000, 80000, 580000, 320000, 170000]);
// Plafond en euros : 2,5 % de 600 000 = 15 000, ramenés à 10 000 ; tourisme : 1,5 % de 600 000 = 9 000, ramenés à 5 000.
assert.strictEqual(L.projette(ex({}), { nature: "longue", valeur: 60000000, dotationLocaux: 820000 }).plafond, 1000000);
assert.strictEqual(L.projette(ex({}), { nature: "tourisme", valeur: 60000000, dotationLocaux: 820000 }).plafond, 500000);
assert.strictEqual(L.REFORME.enVigueur, false, "loi non promulguée : règles préparées seulement");
assert.deepStrictEqual([L.concerne({ a: 2026, m: 12, j: 31 }), L.concerne({ a: 2027, m: 1, j: 1 }), L.concerne(null)], [false, true, false]);
console.log("Contrôle LMNP : tout est juste.");
