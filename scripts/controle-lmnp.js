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

// Déficits : 2016 (500), 2020 (1 000) et 2025 (300) ; bénéfice 2026 de 1 200 : 500 puis 700, reste 300 + 300.
var d = L.deficits([{ a: 2025, montant: 30000 }, { a: 2016, montant: 50000 }, { a: 2020, montant: 100000 }, { a: 2021, montant: 0 }], [{ a: 2026, fiscal: 120000 }, { a: 2027, fiscal: -40000 }]);
assert.deepStrictEqual(d[0].detail.map(function (x) { return [x.a, x.impute, x.perdu, x.fin, x.limite]; }), [[2016, 50000, 0, 0, 2026], [2020, 70000, 0, 30000, 2030], [2025, 0, 0, 30000, 2035]]);
assert.deepStrictEqual([d[0].debut, d[0].impute, d[0].imposable, d[0].fin], [180000, 120000, 0, 60000]);
assert.deepStrictEqual([d[1].debut, d[1].cree, d[1].impute, d[1].fin, d[1].detail.length], [60000, 40000, 0, 100000, 3]);
// Dixième année : le solde de 2016 est perdu fin 2026, celui de 2017 reste ; bénéfice supérieur aux déficits.
d = L.deficits([{ a: 2016, montant: 50000 }, { a: 2017, montant: 10000 }], [{ a: 2026, fiscal: 20000 }, { a: 2027, fiscal: 25000 }]);
assert.deepStrictEqual([d[0].impute, d[0].perdu, d[0].fin, d[1].impute, d[1].imposable, d[1].fin], [20000, 30000, 10000, 10000, 15000, 0]);
// Année sautée : un déficit hors délai ne s'impute pas.
d = L.deficits([{ a: 2015, montant: 50000 }], [{ a: 2026, fiscal: 90000 }]);
assert.deepStrictEqual([d[0].impute, d[0].perdu, d[0].imposable], [0, 50000, 90000]);
// Deux exercices clos la même année : le déficit de la dixième année sert encore au second, et n'est perdu qu'à la fin de celui-ci.
d = L.deficits([{ a: 2016, montant: 50000 }], [{ a: 2026, fiscal: 0 }, { a: 2026, fiscal: 80000 }]);
assert.deepStrictEqual([d[0].perdu, d[0].fin, d[1].impute, d[1].perdu, d[1].imposable], [0, 50000, 50000, 0, 30000]);
d = L.deficits([{ a: 2016, montant: 50000 }], [{ a: 2026, fiscal: 0 }, { a: 2026, fiscal: 20000 }]);
assert.deepStrictEqual([d[1].impute, d[1].perdu], [20000, 30000]);

// Déficits d'abord : [bénéfice avant imputation, maximum, déficits, exercice] → [imputation conseillée, déficits de plus, baisse de l'imposable].
[[[5000, 4000, { 2018: 3000 }, 2026], [2000, 2000, 0]], [[10000, 4000, { 2018: 3000 }, 2026], [4000, 0, 0]], [[3000, 3000, { 2018: 3000 }, 2026], [0, 3000, 0]],
 [[9000, 6000, { 2016: 1000, 2019: 1500, 2023: 2500 }, 2026], [4000, 2000, 0]], [[5000, 4000, { 2018: 2000, 2020: 7000 }, 2026], [0, 4000, 0]], [[6000, 5000, { 2022: 2000, 2027: 3000 }, 2028], [4000, 1000, 0]],
 [[5000, 4000, { 2015: 3000 }, 2026], [4000, 0, 0]], [[5000, 4000, { 2026: 3000 }, 2028], [4000, 0, 0]]].forEach(function (x) {
  var q = x[0], o = Object.keys(q[2]).map(function (a) { return { a: +a, montant: q[2][a] * 100 }; }), e = { loyers: q[0] * 100, externes: 0, taxes: 0, interets: 0, dotation: 0, comptable: q[0] * 100, stock: q[1] * 100, imputation: null };
  var c = L.conseille(e, q[3], L.deficits(o, [{ a: q[3], fiscal: L.calcule(e).fiscal }])[0].detail);
  assert.deepStrictEqual([c.impute, c.deplus, c.baisse], x[1].map(function (n) { return n * 100; }), JSON.stringify(q));
  // L'imputation conseillée n'augmente jamais le bénéfice imposable.
  var imposable = function (i) { return L.deficits(o, [{ a: q[3], fiscal: L.calcule(Object.assign({}, e, { imputation: i })).fiscal }])[0].imposable; };
  assert.ok(imposable(c.impute) <= imposable(null), "imposable");
});

// Balance : classement des comptes du plan du cabinet, puis montants repris.
[["706000", "", "loyers", false], ["708300", "", "loyers", false], ["752000", "", "loyers", false], ["758000", "", "loyers", true], ["757000", "", "cession", true], ["757200", "Produits des cessions", "cession", true], ["657200", "", "cession", true], ["675200", "", "cession", true], ["757000", "Indemnité", "hors", true], ["657000", "Quote-part des opérations en commun", "hors", true], ["755000", "", "hors", true], ["758700", "Indemnités d'assurance", "hors", true], ["628100", "Cotisations professionnelles", "hors", true], ["628000", "Divers", "externes", false], ["775000", "", "cession", true],
 ["606100", "", "externes", false], ["614000", "", "externes", false], ["616610", "", "externes", false], ["622610", "Honoraires comptable", "hors", false], ["622600", "Honoraires", "hors", false], ["622600", "Honoraires de gérance", "externes", false],
 ["622800", "Honoraires de gestion", "externes", false], ["627800", "Frais bancaires", "externes", true], ["635110", "Cotisation foncière des entreprises", "hors", false], ["635100", "Taxe foncière", "taxes", false], ["635120", "Taxes foncières", "taxes", false],
 ["635130", "", "taxes", false], ["661100", "", "interets", false], ["681120", "", "dotation", false], ["681000", "", "dotation", true], ["681700", "", "hors", true], ["641000", "", "hors", true], ["695000", "", "hors", true]
].forEach(function (x) { assert.deepStrictEqual(L.classe(x[0], x[1]), { poste: x[2], doute: x[3] }, x[0] + " " + x[1]); });
assert.strictEqual(L.classe("512000", "Banque"), null);
// Un produit ne se range pas en charges, ni une charge en loyers.
assert.deepStrictEqual(["loyers", "externes", "taxes", "interets", "dotation", "hors"].map(function (p) { return [L.permis("758700", p), L.permis("615110", p)]; }),
  [[true, false], [false, true], [false, true], [false, true], [false, true], [true, true]]);
var soldes = [["706000", -1440000], ["614000", 260000], ["622600", 78000], ["635120", 110000], ["661100", 320000], ["681100", 900000], ["512000", 5000]].map(function (x) { return { compte: x[0], n: x[1] }; }), choix = {};
soldes.forEach(function (l) { var c = L.classe(l.compte); if (c) choix[l.compte] = c.poste; });
assert.deepStrictEqual(L.reprend(soldes, choix), { loyers: 1440000, externes: 260000, taxes: 110000, interets: 320000, dotation: 900000, hors: 78000, comptable: -228000, cession: 0, prix: 0, valeur: 0 });
// « Cession » : proposé aux seuls comptes où passe une vente, et aux listes du classeur Excel (classe entière).
assert.deepStrictEqual(["675200", "775200", "657200", "757200", "758700", "615110", "706000", "641000", "6", "7"].map(function (c) { return L.permis(c, "cession"); }), [true, true, true, true, true, false, false, false, true, true]);

// Cession : loyers 12 000 ; copropriété 3 000 ; taxe foncière 1 000 ; intérêts 2 000 ; dotation 5 000 ; honoraires 600. La
// plus-value (prix − valeur comptable) sort du résultat : sans elle, 400 de bénéfice et 600 d'autres charges.
var vente = function (prix, valeur, stock, nouveau) {
  var l = [["706000", -1200000], ["614000", 300000], ["635120", 100000], ["661160", 200000], ["681120", 500000], ["622600", 60000], [nouveau ? "757200" : "775200", -prix], [nouveau ? "657200" : "675200", valeur]].map(function (x) { return { compte: x[0], n: x[1] }; }), q = {};
  l.forEach(function (x) { q[x.compte] = L.classe(x.compte, "").poste; });
  var t = L.reprend(l, q), x = L.calcule(Object.assign({ stock: stock || 0, imputation: null }, t));
  return [t.comptable, t.cession, x.fiscal, x.autresCharges, x.stockFin].map(function (c) { return c / 100; });
};
[false, true].forEach(function (n) {
  assert.deepStrictEqual(vente(25000000, 16000000, 0, n), [90400, 90000, 400, 600, 0]);
  assert.deepStrictEqual(vente(15000000, 16000000, 0, n), [-9600, -10000, 400, 600, 0]);
});
assert.deepStrictEqual(vente(25000000, 16000000, 250000), [90400, 90000, -600, 600, 1500]);
assert.deepStrictEqual(v({ cession: 0 }, ["fiscal", "autresCharges"]), v({}, ["fiscal", "autresCharges"]));

// Réforme 2027, préparée : 2,5 % de 200 000 = 5 000 ; 800 de meubles ; 5 800 admis sur 7 500 ; 3 200 perdus.
var p = L.projette(ex({}), { nature: "longue", valeur: 20000000, dotationLocaux: 820000 });
assert.deepStrictEqual([p.plafond, p.locaux, p.meubles, p.deduit, p.perdu, p.ecart], [500000, 500000, 80000, 580000, 320000, 170000]);
// Plafond en euros : 2,5 % de 600 000 = 15 000, ramenés à 10 000 ; tourisme : 1,5 % de 600 000 = 9 000, ramenés à 5 000.
assert.strictEqual(L.projette(ex({}), { nature: "longue", valeur: 60000000, dotationLocaux: 820000 }).plafond, 1000000);
assert.strictEqual(L.projette(ex({}), { nature: "tourisme", valeur: 60000000, dotationLocaux: 820000 }).plafond, 500000);
assert.strictEqual(L.REFORME.enVigueur, false, "articles 17 et 105 non lus : simulation seulement");
assert.deepStrictEqual([L.concerne({ a: 2026, m: 12, j: 31 }), L.concerne({ a: 2027, m: 1, j: 1 }), L.concerne(null)], [false, true, false]);
// Alerte à part pour le 31/12/2026, et pour ce seul jour.
assert.deepStrictEqual([{ a: 2026, m: 12, j: 31 }, { a: 2026, m: 12, j: 30 }, { a: 2027, m: 12, j: 31 }, null].map(L.aConfirmer), [true, false, false, false]);
// Export Excel : montants des feuilles égaux à ceux du moteur ; un montant qui ne suit pas le classement est écrit tel quel.
var X = require("../lmnp-excel.js"), base = { loyers: 1440000, externes: 260000, taxes: 110000, interets: 320000, dotation: 900000, comptable: -228000, stock: 400000, imputation: null };
var POSTES = [["loyers", "Loyers"], ["externes", "Charges externes"], ["taxes", "Impôts et taxes"], ["interets", "Intérêts"], ["dotation", "Dotations"], ["hors", "Sans effet"]];
function classeurDe(e, reserve) {
  var S6 = soldes.filter(function (l) { return choix[l.compte]; }).map(function (l) { return { compte: l.compte, libelle: "", n: l.n, poste: choix[l.compte] }; });
  return X.feuilles({ dossier: "A", cloture: "31/12/2026", etabli: "01/01/2027", reserve: reserve, soldes: S6, postes: POSTES, e: e, r: L.calcule(e), repris: L.reprend(soldes, choix), refs: ["r"] });
}
var F = classeurDe(base), R0 = L.calcule(base);
assert.deepStrictEqual(F.map(function (f) { return f.nom; }), ["LMNP"], "un seul onglet");
function montant(F, libelle) { return F[0].lignes.filter(function (l) { return l[0] && l[0].t === libelle; })[0][2]; }
assert.deepStrictEqual(["Amortissement déductible (limite)", "Amortissement non déductible, à réintégrer", "Déficit fiscal", "Amortissements à reporter"].map(function (x) { return montant(F, x).n; }), [R0.limite, R0.nonDeduit, R0.fiscal, R0.stockFin].map(function (c) { return c / 100; }));
assert.ok(montant(F, "Loyers").f && montant(F, "Résultat comptable de l'exercice").f, "montants issus du classement : formules");
F[0].lignes.forEach(function (l) { l.forEach(function (c) { if (c.f) assert.ok(!/\b[ki]\d/.test(c.f), c.f); }); });
var F2 = classeurDe(Object.assign({}, base, { loyers: 1500000 }));
assert.deepStrictEqual([montant(F2, "Loyers").f, montant(F2, "Loyers").n], [undefined, 15000]);
// Cession : une ligne de plus, prix moins valeur comptable, et les renvois suivants décalés d'une ligne.
(function () {
  var S7 = soldes.filter(function (l) { return choix[l.compte]; }).concat([{ compte: "775200", n: -25000000 }, { compte: "675200", n: 16000000 }]), q = Object.assign({ 775200: "cession", 675200: "cession" }, choix);
  var t = L.reprend(S7, q), e = Object.assign({}, base, { comptable: t.comptable, cession: t.cession }), r = L.calcule(e);
  var F = X.feuilles({ dossier: "A", cloture: "31/12/2026", etabli: "01/01/2027", reserve: "", cession: { prix: t.prix, valeur: t.valeur }, soldes: S7.map(function (l) { return { compte: l.compte, libelle: "", n: l.n, poste: q[l.compte] }; }), postes: POSTES.concat([["cession", "Cession"]]), e: e, r: r, repris: t, refs: [] });
  assert.strictEqual(r.fiscal, R0.fiscal, "la vente ne change pas le résultat fiscal");
  var no = function (d) { return F[0].lignes.findIndex(function (l) { return l[0] && (l[0].t || "").indexOf(d) === 0; }) + 1; }, v = no("− Plus-value de cession");
  assert.deepStrictEqual([F[0].lignes[v - 1][2].n, F[0].lignes[v][2].f], [90000, "C" + (v - 3) + "+C" + (v - 2) + "-C" + (v - 1) + "-C" + v]);
  assert.ok(/^SUMIF\(D\d+:D\d+,"Cession",C\d+:C\d+\)-SUMIF\(/.test(F[0].lignes[v - 1][2].f));
  assert.strictEqual(F[0].lignes[no("Réponse :") - 1][2].f, "C" + (v + 1), "réponse : la ligne du résultat fiscal");
})();
// Réserve du cadre 05 : écrite juste sous la réponse, et les formules suivent le décalage d'une ligne.
var F3 = classeurDe(base, "Résultat à confirmer : essai."), iR = F3[0].lignes.findIndex(function (l) { return l[0] && l[0].t === "Résultat à confirmer : essai."; });
assert.ok(iR > 0 && /^Réponse/.test(F3[0].lignes[iR - 1][0].t), "réserve sous la réponse");
assert.strictEqual(F3[0].lignes.length, F[0].lignes.length + 1);
var total = function (F) { var c = montant(F, "Produits"), no = F[0].lignes.findIndex(function (l) { return l[2] === c; }) + 1; return [c.f.match(/C(\d+):/)[1] - no, c.n]; };
assert.deepStrictEqual(total(F3), total(F));
// Statut du loueur : non vérifié sans les autres revenus, même sous 23 000 € ; professionnel si les loyers dépassent les deux montants.
var statut = function (l, a) { return L.statut(l, a).etat; };
assert.deepStrictEqual([statut(1440000, null), statut(3120000, null), statut(3120000, undefined)], ["nonverifie", "nonverifie", "nonverifie"]);
assert.deepStrictEqual([statut(3120000, 2400000), statut(3120000, 3120000), statut(3120000, 5000000), statut(2300000, 0), statut(2300001, 0)], ["pro", "nonpro", "nonpro", "nonpro", "pro"]);
var ST = { etat: "pro", titre: "Loueur professionnel (LMP) probable", bref: "Professionnel (LMP) probable", texte: "Essai." }, F4 = X.feuilles({ dossier: "A", cloture: "31/12/2026", etabli: "01/01/2027", reserve: "", statut: ST, soldes: [], postes: POSTES, e: base, r: R0, repris: {}, refs: ["r"] });
assert.strictEqual(F4[0].lignes.filter(function (l) { return l[0] && /^Statut du loueur/.test(l[0].t); }).length, 2, "statut dans l'en-tête et sous la réponse");
// Loueur professionnel probable : le déficit de l'exercice n'entre pas dans le report ; les déficits antérieurs restent suivis.
var dp = function (pro, fiscal2) { return L.deficits([{ a: 2024, montant: 100000 }], [{ a: 2026, fiscal: -628000, pro: pro }, { a: 2027, fiscal: fiscal2 }]); };
assert.deepStrictEqual(dp(false, 0).map(function (t) { return [t.fin, t.horsReport, t.detail.length]; }), [[728000, 0, 2], [728000, 0, 2]]);
assert.deepStrictEqual(dp(true, 0).map(function (t) { return [t.fin, t.horsReport, t.detail.length]; }), [[100000, 628000, 1], [100000, 0, 1]]);
assert.deepStrictEqual([dp(true, 700000)[1].impute, dp(true, 700000)[1].imposable], [100000, 600000], "seul le déficit antérieur s'impute");
// Bénéfice professionnel : les déficits antérieurs de la location non professionnelle ne s'y imputent pas et restent en report.
assert.deepStrictEqual(L.deficits([{ a: 2024, montant: 100000 }], [{ a: 2026, fiscal: 500000, pro: true }]).map(function (t) { return [t.impute, t.imposable, t.fin]; }), [[0, 500000, 100000]]);
// Page : textes et bandeau, fonctions de lmnp.html exécutées telles quelles.
var html = require("fs").readFileSync(require("path").join(__dirname, "../lmnp.html"), "utf8");
var bloc = html.slice(html.indexOf("  var DEFICIT_PRO ="), html.indexOf("  function clotureFr("));
var champ = { classList: { toggle: function () {} } }, M = { centimes: function (t) { return Math.round(parseFloat(t) * 100); } };
var P = new Function("L", "M", "$", "euros", bloc + "return { statut: statutLoueur, pro: estPro };")(L, M, function () { return champ; }, function (c) { return c / 100 + ",00 €"; });
var st = function (autres) { return P.statut({ loyers: "31200", autresRevenus: autres }, { loyers: 3120000 }, []); };
assert.deepStrictEqual(["24000", "50000", "", "-5"].map(function (a) { return [st(a).etat, P.pro({ autresRevenus: a }, { loyers: 3120000 })]; }), [["pro", true], ["nonpro", false], ["nonverifie", false], ["nonverifie", false]]);
assert.ok(/s'impute en principe sur le revenu global/.test(st("24000").texte) && !/dix ans/.test(st("24000").texte));
["24000", "50000", ""].forEach(function (a) { assert.ok(/ne vérifie ni le début ou la fin d'activité, ni l'effet d'une cession sur ce statut, ni un exercice décalé/.test(st(a).texte) && /ne vérifie ni le début/.test(st(a).avis.texte), "réserve visible, hors du repli"); });
assert.ok(/à confirmer/.test(st("50000").titre) && /à confirmer/.test(st("50000").bref));
var bandeau = /boite\.className = [^;]+;/.exec(html)[0];
assert.ok(!/succes/.test(bandeau) && /"alerte"|" alerte"/.test(bandeau), "bandeau neutre, jamais vert");
// Report affiché : lignes et note excluent le déficit d'un loueur professionnel, à l'écran comme dans le PDF.
["if (!D.pro || D.debut) phrases.push(", "if (!D.pro || D.debut) l(", "if (!d.D.pro || d.D.debut) f.ligne("].forEach(function (t) { assert.ok(html.indexOf(t) > 0, t); });
console.log("Contrôle LMNP : tout est juste.");
