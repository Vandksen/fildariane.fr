// Contrôle du moteur Cotisations Urssaf : une échéance « déjà en charges » est déduite des charges
// pour son montant exact, et l'écriture reste équilibrée. Lancer : node scripts/controle-urssaf.js
var U = require("../urssaf-moteur.js"), assert = require("assert");

var DEF = { vieillesse: 580000, vieillesseDeplaf: 270000, complementaire: 40000, invalidite: 260000, maladie: 15000, ij: 110000, csg: 350000, cfp: 11800 };
function copie(o) { return JSON.parse(JSON.stringify(o)); }
function cas(def, appele, reguls, exclues) {
  return U.ventiler({ modele: "tns", anneeDef: 2025, anneeProv: 2026, def: def, appele: appele, prov: { vieillesse: 60000, csg: 30000 },
    echeances: reguls.map(function (r, i) { return { date: { a: 2026, m: 10 + i, j: 5 }, prov: 30000, regul: r }; }) }, { exclues: exclues });
}
function verifie(nom, v, totalN1) {
  var n1 = Object.keys(v.n1).reduce(function (t, k) { return t + v.n1[k].montant; }, 0);
  assert.strictEqual(n1, totalN1, nom + " : total N-1");
  assert.strictEqual(v.totalCharges, v.totalCredits, nom + " : écriture équilibrée");
  v.lignes.forEach(function (l) {
    assert.strictEqual(l.piste[l.piste.length - 1][2], l.montant, nom + " : piste de « " + l.libelle + " »");
  });
}

// Régularisation nulle pour chaque nature : la part N-1 exclue ne se perd pas.
verifie("nulle, sans exclusion", cas(DEF, DEF, [15000, -15000, 0], []), 0);
verifie("nulle, échéance positive exclue", cas(DEF, DEF, [15000, -15000, 0], [0]), -15000);
verifie("nulle, échéance négative exclue", cas(DEF, DEF, [15000, -15000, 0], [1]), 15000);
verifie("nulle, les deux exclues", cas(DEF, DEF, [15000, -15000, 0], [0, 1]), 0);
// Régularisations qui se compensent entre natures.
var d = copie(DEF); d.vieillesse += 10000; d.vieillesseDeplaf -= 10000;
verifie("compensée, échéance exclue", cas(d, DEF, [15000, -15000, 0], [0]), -15000);
// Cas courant : régularisation positive, au prorata des natures régularisées.
d = copie(DEF); d.vieillesse += 20000; d.maladie += 10000;
var v = cas(d, DEF, [15000, 15000, 0], [0]);
verifie("courante, échéance exclue", v, 15000);
assert.strictEqual(v.n1.vieillesse.montant, 10000);
assert.strictEqual(v.n1.maladie.montant, 5000);
assert.strictEqual(v.n1.cfp.montant, 0);

// Trop-versé N-1 déduit des échéances globales : leur part N-1 est négative, l'écriture reste juste.
function tropVerse(montants, details, exclues) {
  return U.ventiler({ modele: "tns", anneeDef: 2025, anneeProv: 2026, def: { vieillesse: 610000, maladie: 290000 }, appele: { vieillesse: 741000, maladie: 259000 },
    prov: { vieillesse: 1200000, csg: 631000 },
    echeances: montants.map(function (m, i) { return { date: { a: 2026, m: 2 + i, j: 5 }, montant: m, global: true }; })
      .concat(details.map(function (p, i) { return { date: { a: 2026, m: 10 + i, j: 5 }, prov: p, regul: 0 }; })) }, { exclues: exclues || [] });
}
[["globales et détaillées", [120000, 120000, 110000], [460000, 460000, 461000]], ["toutes globales", [577000, 577000, 577000], []]].forEach(function (c) {
  v = tropVerse(c[1], c[2]);
  verifie("trop-versé, " + c[0], v, -100000);
  assert.strictEqual(v.supplement, 0);
  assert.strictEqual(v.alertes.length, 0);
  assert.strictEqual(v.n1.vieillesse.montant, -131000);
  assert.strictEqual(v.n1.maladie.montant, 31000);
  assert.strictEqual(v.credits.reduce(function (t, x) { return t + x.prov; }, 0), 1831000);
  v = tropVerse(c[1], c[2], [0]);
  assert.strictEqual(v.totalCharges, v.totalCredits, "trop-versé, " + c[0] + ", première échéance exclue");
});
// Trop-versé supérieur au provisionnel des échéances globales : échéance remboursée.
verifie("trop-versé, échéance négative", tropVerse([-50000], [600000, 600000, 581000]), -100000);
// Trop-versé absent du calendrier : le partage ne change pas, l'écart reste signalé en supplément.
v = tropVerse([150000, 150000, 150000], [460000, 460000, 461000]);
assert.strictEqual(v.supplement, 100000);
assert.strictEqual(v.totalCharges, v.totalCredits);
// Échéance manquante : l'alerte et l'écart restent.
v = tropVerse([120000, 120000], [460000, 460000, 461000]);
assert.ok(v.alertes.length > 0 && v.totalCharges !== v.totalCredits, "échéance manquante signalée");

// Calendrier entre le net du trop-versé et le provisionnel : ni complet, ni sans déduction. Les
// charges restent celles du courrier, l'écriture est déséquilibrée et l'alerte cite les deux écarts.
[[[195000, 195000], [460000, 460000, 461000]], [[600000, 600000, 571000], []]].forEach(function (c) {
  [[], [0]].forEach(function (exclues) {
    v = tropVerse(c[0], c[1], exclues);
    assert.strictEqual(v.supplement, 0);
    assert.strictEqual(v.totalCredits - v.totalCharges, 40000, "calendrier incertain : écart");
    assert.strictEqual(v.alertes.length, 1);
    assert.ok(/600 € de moins/.test(v.alertes[0]) && /400 € de plus/.test(v.alertes[0]) && /échéance manque/.test(v.alertes[0]), v.alertes[0]);
  });
});
// Complété par l'échéance manquante, ou par la part remboursée : tout est juste.
verifie("incertain, échéance retrouvée", tropVerse([60000, 195000, 195000], [460000, 460000, 461000]), 0);
function rembourse(regul) {
  return U.ventiler({ modele: "tns", anneeDef: 2025, anneeProv: 2026, def: { vieillesse: 900000 }, appele: { vieillesse: 1000000 }, prov: { vieillesse: 1831000 },
    echeances: [{ date: { a: 2026, m: 2, j: 5 }, montant: 1771000, global: true }, { date: { a: 2026, m: 12, j: 5 }, prov: 0, regul: regul }] });
}
v = rembourse(-40000);
verifie("trop-versé en partie remboursé", v, -100000);
assert.strictEqual(v.alertes.length, 0);

// Taux de CSG d'un courrier scanné : virgule perdue ou lue comme un point.
function courrier(taux, modele) {
  return U.lire(["Activité " + (modele || "travailleur indépendant"), "Cotisations définitives 2025", "Montant détaillé de vos cotisations définitives 2025",
    modele ? "Contribution sociale généralisée 29 478 € " + taux + " 2 712 €" : "CSG/CRDS 25 000 € " + taux + " 2 425 € 1 819 € 606 €"]);
}
function csg(d) {
  return U.ventiler(d, {}).lignes.map(function (l) { return l.montant; });
}
["9,70 %", "9.70 %", "970%", "970 %", "97%", "9,7 %", "9, 70 %"].forEach(function (t) {
  d = courrier(t);
  assert.strictEqual(d.tauxCsg.def, 9.7, t);
  assert.strictEqual(d.alertes.length, 0, t);
  assert.deepStrictEqual(csg(d), [42500, 18100], t);
});
["9,20 %", "9.20 %", "920%", "92 %"].forEach(function (t) {
  d = courrier(t, "artiste-auteur");
  assert.strictEqual(d.tauxCsg.def, 9.2, t);
  assert.deepStrictEqual(csg(d), [200500, 70700], t);
});
// Taux illisible : celui du modèle est retenu, avec une alerte ; un nombre plus long n'est pas coupé.
["70 %", "1970%", "19,70 %"].forEach(function (t) {
  d = courrier(t);
  assert.strictEqual(d.tauxCsg.def, undefined, t);
  assert.ok(d.alertes.length === 1 && /9,7 % retenu pour le définitif\./.test(d.alertes[0]), t);
  assert.deepStrictEqual(csg(d), [42500, 18100], t);
});
// Dossier enregistré avec un taux mal lu.
d = courrier("9,70 %"); d.tauxCsg.def = 70;
assert.deepStrictEqual(csg(d), [42500, 18100]);

// Date du courrier : en lettres, en chiffres, et « 1er » mal reconnu sur un scan. Une date de
// paiement ou une date citée dans une phrase, et une date impossible, ne sont pas retenues.
[["Strasbourg, le 15 septembre 2026", "2026-9-15"], ["Strasbourg, le 1er octobre 2026", "2026-10-1"], ["le ler octobre 2026", "2026-10-1"],
 ["Date : 12 octobre 2026", "2026-10-12"], ["Strasbourg, le 01/10/2026", "2026-10-1"], ["Le 01/10/2026", "2026-10-1"], ["Date : 01/10/2026", "2026-10-1"],
 ["Strasbourg, le 01.10.2026", "2026-10-1"], ["12 rue du Port  Strasbourg, le 1er octobre 2026  Page 1", "2026-10-1"],
 ["Votre prochain prélèvement sera effectué le 5 octobre 2026.", null], ["Vous avez déclaré vos revenus 2025 le 12 juin 2026.", null],
 ["Montant à régler avant le 5 novembre 2026", null], ["selon la loi entrée en vigueur le 1er janvier 2026", null], ["À payer avant le 05.02.2026", null],
 ["Strasbourg", null], ["À payer avant le 05/02/2026", null], ["Date d'échéance : 05/02/2026", null], ["Strasbourg, le 31/02/2026", null]].forEach(function (c) {
  var x = U.lire([c[0]]).dateCourrier;
  assert.strictEqual(x && [x.a, x.m, x.j].join("-"), c[1], c[0]);
});

// Courrier entier : la date de l'en-tête l'emporte sur celle d'une phrase placée avant ou après.
d = U.lire(["Votre prélèvement sera effectué le 5 octobre 2026.", "Strasbourg, le 01.10.2026", "Vous avez déclaré vos revenus le 12 juin 2026."]).dateCourrier;
assert.deepStrictEqual([d.a, d.m, d.j], [2026, 10, 1]);

// Tableau lu sans sa ligne de total (scan) : signalé, car une nature oubliée ne se verrait pas.
var tableaux = ["Activité travailleur indépendant", "Montant détaillé de vos cotisations définitives 2025", "Maladie 25 000 € 900 € 700 € 200 €", "Total 900 € 700 € 200 €",
  "Montant détaillé de vos cotisations provisionnelles 2026", "Maladie 25 000 € 900 €", "Total 900 €"];
function sansTotal(retirees) { return U.lire(tableaux.filter(function (l, i) { return retirees.indexOf(i) < 0; })).sansTotal; }
assert.deepStrictEqual(sansTotal([]), []);
assert.deepStrictEqual(sansTotal([3]), ["définitives"]);
assert.deepStrictEqual(sansTotal([6]), ["provisionnelles"]);
assert.deepStrictEqual(sansTotal([3, 6]), ["définitives", "provisionnelles"]);
assert.deepStrictEqual(sansTotal([4, 5, 6]), []);

// Tableaux à cadres d'un scan : le bord gauche lu « | » (ou un guillemet) ne fait perdre ni échéance ni total.
var cadres = tableaux.map(function (l) { return /^(Maladie|Total)/.test(l) ? "| " + l + " |" : l; })
  .concat(["Votre calendrier de paiement", "| 5 février 2026  450 € |", "“5 novembre 2026  450 €  200 €  650 €"]);
d = U.lire(cadres);
assert.deepStrictEqual([d.totalDef, d.appeleTotal, d.totalProv, d.sansTotal.length], [90000, 70000, 90000, 0]);
assert.deepStrictEqual(d.echeances, [{ date: { a: 2026, m: 2, j: 5 }, montant: 45000, global: true }, { date: { a: 2026, m: 11, j: 5 }, prov: 45000, regul: 20000 }]);

// Provisionnelles annoncées par l'objet du courrier, mais aucune ligne lue (photo de la seule page 1).
var objet = "Calendrier de paiement de vos cotisations définitives 2025 et provisionnelles 2026";
assert.strictEqual(U.lire([objet].concat(tableaux.slice(0, 4))).provNonLu, true);
assert.strictEqual(U.lire([objet].concat(tableaux)).provNonLu, false);
assert.strictEqual(U.lire(["Vos cotisations provisionnelles 2025 ont été appelées"].concat(tableaux.slice(0, 4))).provNonLu, false);
assert.strictEqual(U.lire([objet].concat(tableaux.slice(0, 5), ["Maladie 0 € 0 €", "Total 0 €"])).provNonLu, false);

// Calendrier : signe moins suivi d'une espace, à ne pas confondre avec le tiret d'une case vide.
// Reste à payer différent de la somme des deux colonnes : signalé.
[["3 657 €  - 1 504 €  2 153 €", 365700, -150400, 0], ["3 657 € - 1 504 € 2 153 €", 365700, -150400, 0], ["3 657 €  -1 504 €  2 153 €", 365700, -150400, 0],
 ["- 504 €", -50400, null, 0], ["0 €  - 504 €  - 504 €", 0, -50400, 0], ["3 657 €   -   3 657 €", 365700, 0, 0], ["3 657 € - 3 657 €", 365700, 0, 0],
 ["-  504 €  504 €", 0, 50400, 0], ["- 504 € 504 €", 0, 50400, 0], ["4 304 €  - 4 304 €  0 €", 430400, -430400, 0], ["3 657 €  –  3 657 €", 365700, 0, 0],
 ["450 €  200 €  650 €", 45000, 20000, 0], ["3 657 €  1 504 €  2 153 €", 365700, 150400, 1]].forEach(function (c) {
  var x = U.lire(["Travailleur indépendant", "VOTRE CALENDRIER DE PAIEMENT", "5 novembre 2026  " + c[0]]), e = x.echeances[0];
  assert.deepStrictEqual([e.global ? e.montant : e.prov, e.global ? null : e.regul, x.alertes.length], c.slice(1), c[0]);
});

// Total lu contredit par la somme des lignes : rendu tant que le tableau n'est pas corrigé.
var contredits = function (l, def) { var x = U.lire(l); return U.totauxContredits(x.totaux, { def: def || x.def, appele: x.appele, prov: x.prov }).map(function (c) { return [c.cle, c.total, c.somme]; }); };
assert.deepStrictEqual(contredits(tableaux), []);
var faux = tableaux.map(function (l, i) { return i === 2 ? l.replace(/900/, "400") : l; });
assert.notDeepStrictEqual(faux, tableaux);
assert.deepStrictEqual(contredits(faux), [["def", 90000, 40000]]);
assert.deepStrictEqual(contredits(faux, { maladie: 90000 }), []);
assert.deepStrictEqual(U.totauxContredits(undefined, { def: { maladie: 1 } }), []);

console.log("Contrôle Urssaf : tout est juste.");
