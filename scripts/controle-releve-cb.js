/* Contrôle de non-régression du relevé de carte à débit différé.
   Usage : node scripts/controle-releve-cb.js */
"use strict";
var assert = require("assert"), E = require("../releve-cb-moteur.js");
var T = "Relevé des opérations par carte bancaire au 30/11/2026";
function lis(t) { return E.lire([T].concat(t.split(" / "))); }
function verifie(nom, t, montants, debit, cartes) {
  var r = lis(t);
  assert.deepStrictEqual(r.paiements.map(function (p) { return p.montant; }), montants, nom + " : paiements");
  assert.strictEqual(r.debit && r.debit.montant, debit, nom + " : débit");
  assert.deepStrictEqual(r.cartes.map(function (c) { return c.numero; }), cartes, nom + " : cartes");
  assert.deepStrictEqual(r.alertes, [], nom + " : alertes");
  return r;
}

// 10. Numéro masqué suivi du porteur : le moins reste un remboursement.
["CB*1234 M DUPONT", "Carte n° 4974 01** **** 1234 M DUPONT", "Carte Visa n° 4974 01XX XXXX 1234 M DUPONT"].forEach(function (c) {
  verifie(c, c + " / 05/11/2026 METRO 100,00 / 12/11/2026 AMAZON -30,00 / Montant débité le 30/11/2026 : 70,00", [10000, -3000], 7000, ["1234"]);
  verifie(c, c + " / 05/11/2026 METRO 100,00 / 12/11/2026 AMAZON 30,00 CR / Montant débité le 30/11/2026 : 70,00", [10000, -3000], 7000, ["1234"]);
  assert.strictEqual(lis(c + " / 12/11/2026 AMAZON -30,00 / Montant débité le 30/11/2026 : -30,00").debit.montant, -3000);
  assert.strictEqual(lis(c + " / 12/11/2026 AMAZON -30,00 / Montant débité le 30/11/2026 : -30,00").paiements[0].montant, -3000);
});
// Débit annoncé avant chaque carte masquée avec porteur.
verifie("débit avant la carte", "Montant débité le 30/11/2026 : 20,00 / Carte n° 4974 01** **** 1234 M DUPONT / 05/11/2026 METRO 20,00 / Montant débité le 30/11/2026 : 30,00 / Carte n° 4974 01** **** 5678 M DURAND / 12/11/2026 AMAZON 30,00", [2000, 3000], 5000, ["1234", "5678"]);

// 20. Espace personnel Crédit Mutuel / CIC : l'achat est écrit avec un moins.
[["Carte Business 5137 42xx xxxx 6425 M DUPONT -70,00 EUR", ""], ["Carte Business 5137 42xx xxxx 6425 M DUPONT", "Prélevé fin novembre 2026 : -70,00 EUR / "],
 ["Carte Business 5137 42xx xxxx 6425 M DUPONT", "Date Commerce Ville Débit Crédit / "]].forEach(function (x) {
  var r = lis(x[0] + " / " + x[1] + "05/11/2026 METRO -100,00 EUR / 12/11/2026 AMAZON +30,00 EUR");
  assert.deepStrictEqual(r.paiements.map(function (p) { return p.montant; }), [10000, -3000], "Crédit Mutuel : " + x.join(" "));
});

// Page collée en partie : le repère suit les paiements, ou manque.
(function () {
  var c = "Carte Business 5137 42xx xxxx 6425 M DUPONT / ", a = "05/11/2026 METRO -100,00 EUR", b = " / 12/11/2026 AMAZON +30,00 EUR";
  function lu(t) { return E.lire(t.split(" / ")); }
  function m(r) { return r.paiements.map(function (p) { return p.montant; }); }
  var r = lu(c + a + b + " / Prélevé fin novembre 2026 : -70,00 EUR");
  assert.deepStrictEqual([m(r), r.debit.montant, r.alertes], [[10000, -3000], 7000, []], "prélevé après les paiements");
  r = lu("Achats effectués sur la période du 01/11/2026 au 30/11/2026 / " + c + a);
  assert.deepStrictEqual([m(r), r.alertes], [[10000], []], "période, achats seuls");
  r = lu(c + "05/11/2026 METRO -30,00 EUR / 12/11/2026 AMAZON +100,00 EUR");
  assert.deepStrictEqual([m(r), r.alertes.length], [[3000, -10000], 1], "remboursements supérieurs aux achats");
  assert.deepStrictEqual(m(lu("Carte n° 4974 01** **** 1234 M DUPONT / 05/11/2026 METRO +100,00 / 12/11/2026 AMAZON -30,00")), [10000, -3000], "masque à étoiles");
  // Autre banque : achats sans signe, ou débit qui confirme que le plus est un achat.
  assert.deepStrictEqual(m(lu("Achats effectués sur la période du 01/11/2026 au 30/11/2026 / " + c + "05/11/2026 METRO 100,00 / 12/11/2026 AMAZON -30,00")), [10000, -3000]);
  assert.deepStrictEqual(m(lu(c + "05/11/2026 METRO +100,00 / 12/11/2026 AMAZON -30,00 / Montant débité le 30/11/2026 : 70,00")), [10000, -3000]);
  assert.deepStrictEqual(m(lu(c + "05/11/2026 METRO 100,00 / 12/11/2026 AMAZON -130,00 / Carte n° 4974 01** **** 1234 M DUPONT -30,00")), [10000, -13000]);
})();

// 30. Intitulés de carte : deux cartes, un total ou un débit sous chacune.
["CB*#", "Carte n° XXXX XXXX XXXX #", "Carte n° 4974 XXXX XXXX #", "Carte #", "Carte n° 4974 XXXX XXXX # 05/2028", "Carte Visa n° 4974 XXXX XXXX #", "Carte Visa Business n° 4974 XXXX XXXX #", "Carte bancaire n° 497401XXXXXX#",
 "CB n° 4974 XXXX XXXX #", "Carte Business *#", "Carte Visa **** **** **** # M DUPONT", "Carte se terminant par #", "Carte Visa n° #", "Carte Visa n° 4974 0112 3456 #",
 "Carte Mastercard 5137 42XX XXXX #", "Relevé de votre carte Visa n° 4974 XXXX XXXX #"].forEach(function (c) {
  var a = c.replace("#", "1234"), b = c.replace("#", "5678");
  ["TOTAL ", "Montant débité le 30/11/2026 : "].forEach(function (t) {
    var r = verifie(c + " " + t, a + " / 05/11/2026 METRO 20,00 / " + t + "20,00 / " + b + " / 12/11/2026 AMAZON 30,00 / " + t + "30,00", [2000, 3000], 5000, ["1234", "5678"]);
    assert.deepStrictEqual(r.paiements.map(function (p) { return p.carte; }), ["1234", "5678"]);
  });
});
// Débit qui nomme sa carte : après les paiements, ou en en-tête, sans autre ligne de carte.
["CB*#", "carte n° 4974 XXXX XXXX #", "carte Visa n° 4974 XXXX XXXX #", "carte n° #"].forEach(function (c) {
  var a = c.replace("#", "1234"), b = c.replace("#", "5678"), A = "05/11/2026 METRO 20,00", B = "12/11/2026 AMAZON 30,00", D = " / Montant débité ", J = "Montant débité le 30/11/2026 ";
  [[a, A, b, B].join(" / ") + D + a + " : 20,00" + D + b + " : 30,00", [J + a + " : 20,00", A, J + b + " : 30,00", B].join(" / "),
   [J + a + " : 20,00", J + b + " : 30,00", a, A, b, B].join(" / "), ["Montant débité le 30/11/2026 : 50,00", J + a + " : 20,00", A, J + b + " : 30,00", B].join(" / ")].forEach(function (t) {
    var r = verifie(t, t, [2000, 3000], 5000, ["1234", "5678"]);
    assert.deepStrictEqual(r.paiements.map(function (p) { return p.carte; }), ["1234", "5678"], t);
  });
});
// Débit qui nomme sa carte après ses paiements, sans ligne de carte ; ou débits groupés à la fin.
["CB*#", "carte n° 4974 XXXX XXXX #"].forEach(function (c) {
  var D = "Montant débité le 30/11/2026 ", A = "05/11/2026 METRO 20,00", B = "12/11/2026 AMAZON 30,00";
  var d1 = D + c.replace("#", "1234") + " : 20,00", d2 = D + c.replace("#", "5678") + " : 30,00", G = "Montant débité le 30/11/2026 : 50,00";
  [[A, d1, B, d2], [A, d1, B, d2, "TOTAL 50,00"], [A, d1, B, d2, G], [G, A, d1, B, d2]].forEach(function (t) {
    var r = verifie(t.join(" / "), t.join(" / "), [2000, 3000], 5000, ["1234", "5678"]);
    assert.deepStrictEqual(r.paiements.map(function (p) { return p.carte; }), ["1234", "5678"], t.join(" / "));
  });
  [[A, B, d1, d2], [G, A, B, d1, d2], [A, B, d1, d2, G]].forEach(function (t) { assert.strictEqual(lis(t.join(" / ")).debit.montant, 5000, t.join(" / ")); });
  // Une seule carte, son débit répété à chaque page.
  var u = D + c.replace("#", "1234") + " : 50,00";
  verifie("débit répété", [A, u, B, u].join(" / "), [2000, 3000], 5000, ["1234"]);
});
// Montant ou téléphone après le mot « carte » : jamais un numéro de carte.
["Plafond de paiement de votre carte : 3000 €", "Plafond de votre carte : 3000,00 EUR", "Plafond carte n° : 3000 euros", "Pour toute question sur votre carte : 3225 (service gratuit)"].forEach(function (x) {
  ["TOTAL ", "Montant débité le 30/11/2026 : "].forEach(function (t) {
    var r = verifie(x, "CB*1234 / " + x + " / 05/11/2026 METRO 20,00 / " + t + "20,00 / CB*5678 / " + x + " / 12/11/2026 AMAZON 30,00 / " + t + "30,00", [2000, 3000], 5000, ["1234", "5678"]);
    assert.deepStrictEqual(r.paiements.map(function (p) { return p.carte; }), ["1234", "5678"], x);
  });
});
["Carte n° 1234 SERVICE ACHATS", "Carte n° 1234 M EUROPE"].forEach(function (x) { verifie(x, x + " / 05/11/2026 METRO 20,00 / TOTAL 20,00", [2000], 2000, ["1234"]); });
// Le compte débité n'est pas une carte.
verifie("compte débité", "CB*1234 / 05/11/2026 METRO 20,00 / Montant débité de la carte sur le compte ****9999 : 20,00 / CB*5678 / 12/11/2026 AMAZON 30,00 / Montant débité de la carte sur le compte ****9999 : 30,00", [2000, 3000], 5000, ["1234", "5678"]);
// Phrases qui ne désignent pas une carte.
["Carte perdue ou volée : appelez le numéro 3639", "En cas de perte de votre carte, appelez le 09 69 39 12 34", "Votre carte, prix 2026 : voir la brochure",
 "Carte Visa : tarifs au 01/01/2027", "Service carte 0969 39 12 34", "Carte perdue 09 69 39 12 34", "Relevé de carte 2026"].forEach(function (p) {
  verifie(p, "CB*1234 M DUPONT / " + p + " / 05/11/2026 METRO 20,00 / TOTAL 20,00", [2000], 2000, ["1234"]);
  assert.deepStrictEqual(lis("CB*1234 / " + p + " / 05/11/2026 METRO 20,00 / TOTAL 20,00").paiements[0].carte, "1234", p);
});

// 40. Paiements d'une carte non lus : les débits des cartes s'additionnent, l'écart se voit.
(function () {
  var D = "Montant débité le 30/11/2026", X = "5/11/2026 METRO 50,00", B = "12/11/2026 AMAZON 20,00", G = D + " : 70,00";
  var n1 = D + " CB*1234 : 50,00", n2 = D + " CB*5678 : 20,00", d1 = D + " : 50,00", d2 = D + " : 20,00", c1 = "CB*1234", c2 = "CB*5678";
  [[c1, X, d1, c2, B, d2], [d1, c1, X, d2, c2, B], [c1, X, n1, c2, B, n2], [n1, c1, X, n2, c2, B], [n1, n2, c1, X, c2, B], [c1, X, c2, B, n1, n2],
   [X, n1, B, n2], [X, B, n1, n2], [G, c1, X, d1, c2, B, d2], [c1, X, d1, c2, B, d2, G], [G, c1, X, c2, B, d2], [c1, X, d1, c2, B, d2, "TOTAL 70,00"]].forEach(function (t) {
    var r = lis(t.join(" / "));
    assert.deepStrictEqual([E.somme(r.paiements), r.debit.montant], [2000, 7000], t.join(" / "));
  });
  var r = lis([c1, X, d1, c2, "12/11/2026 AMAZON 50,00", d1].join(" / "));
  assert.deepStrictEqual([r.debit.montant, r.alertes.length], [5000, 1], "même débit deux fois, une carte sans paiement : signalé");
  // Débit général répété sous chaque carte, ou écrit sous la dernière.
  var A = "05/11/2026 METRO 50,00";
  verifie("général répété", [c1, A, G, c2, B, G].join(" / "), [5000, 2000], 7000, ["1234", "5678"]);
  verifie("général en haut de page", [G, c1, A, G, c2, B].join(" / "), [5000, 2000], 7000, ["1234", "5678"]);
  assert.strictEqual(lis([c1, A, d1, c2, B, G].join(" / ")).debit.montant, 7000, "général sous la dernière carte");
  // Carte sans opération.
  verifie("carte à zéro", [c1, A, d1, c2, D + " : 0,00"].join(" / "), [5000], 5000, ["1234", "5678"]);
  verifie("carte à zéro d'abord", [c1, D + " : 0,00", c2, A, d1].join(" / "), [5000], 5000, ["1234", "5678"]);
  verifie("carte à zéro, débits avant", [d1, c1, A, d2, c2, B, D + " : 0,00", "CB*9012"].join(" / "), [5000, 2000], 7000, ["1234", "5678", "9012"]);
  // Débits nommés groupés à la fin, carte créditrice ou paiement manquant.
  ["CB*#", "carte n° 4974 XXXX XXXX #", "Carte Visa n° 4974 XXXX XXXX #"].forEach(function (c) {
    var a = D + " " + c.replace("#", "1234") + " : ", b = D + " " + c.replace("#", "5678") + " : ";
    [["100,00", "-30,00", "100,00", "-30,00", 7000], ["20,00", "30,00", "25,00", "30,00", 5500], ["-100,00 EUR", "+30,00 EUR", "-100,00 EUR", "+30,00 EUR", 7000], ["-20,00", "-30,00", "-20,00", "-30,00", -5000]].forEach(function (x) {
      assert.strictEqual(lis(["05/11/2026 METRO " + x[0], "12/11/2026 AMAZON " + x[1], a + x[2], b + x[3]].join(" / ")).debit.montant, x[4], c + " " + x.join(" "));
    });
  });
  assert.strictEqual(lis(["05/11/2026 METRO 50,00", "12/11/2026 AMAZON -25,00", D + " CB*1234 : 50,00", D + " CB*5678 : -25,00"].join(" / ")).debit.montant, 2500);
  // Téléphone ou plafond sans euros ni tarif.
  ["Assistance carte 3639", "Plafond carte : 3000 par mois", "Paiements par carte : 3000 par mois", "Opposition carte n° 3639"].forEach(function (x) {
    var r = verifie(x, [c1, A, x, d1, c2, x, B, d2].join(" / "), [5000, 2000], 7000, ["1234", "5678"]);
    assert.deepStrictEqual(r.paiements.map(function (p) { return p.carte; }), ["1234", "5678"], x);
  });
  verifie("plafond, numéro masqué", ["Plafond carte Visa n° 4974 XXXX XXXX 1234", A, d1].join(" / "), [5000], 5000, ["1234"]);
})();

console.log("Relevé de carte : contrôle réussi.");
