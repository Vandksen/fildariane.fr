/* Contrôle de quatre outils dont le calcul est dans la page : Régularisation de TVA, Avantage en nature véhicule,
   Plus-values à l'IS et Marchand de biens. Le script de la page est exécuté tel quel, avec un faux document
   réduit à ses champs. Attendus calculés à la main.
   Usage : node scripts/controle-pages-fiscalite.js */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), racine = path.join(__dirname, ".."), echecs = 0;
function source(nom) { return fs.readFileSync(path.join(racine, nom), "utf8"); }
function verifie(nom, obtenu, attendu) {
  var bon = JSON.stringify(obtenu) === JSON.stringify(attendu);
  if (!bon) echecs++;
  console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : obtenu " + JSON.stringify(obtenu) + ", attendu " + JSON.stringify(attendu)));
}
var commun = source("commun.js");
function fonction(nom) {
  var debut = commun.indexOf("\n  function " + nom + "("), uneLigne = /^\n  function .*\}\n/.exec(commun.slice(debut));
  if (debut < 0) throw new Error("commun.js : fonction " + nom + " introuvable");
  return uneLigne ? uneLigne[0] : commun.slice(debut, commun.indexOf("\n  }\n", debut) + 5);
}
var CALCULS = vm.runInNewContext("(function () {" + ["ecritureMontant", "centimes", "centiemes", "deux", "lireDate", "dateFr"].map(fonction).join("") +
  "\nreturn { centimes: centimes, taux: centiemes, deux: deux, lireDate: lireDate, dateFr: dateFr }; })()");

// Faux élément : juste ce que les quatre pages emploient.
function Element(tag) {
  this.tagName = String(tag).toUpperCase(); this.children = []; this.style = {}; this.dataset = {}; this.attributs = {}; this.classes = {};
  this.value = ""; this.checked = false; this.hidden = false; this.texte = "";
  var e = this;
  this.classList = { toggle: function (c, v) { e.classes[c] = !!v; }, add: function (c) { e.classes[c] = true; }, remove: function (c) { e.classes[c] = false; } };
}
Element.prototype = {
  get textContent() { return this.texte + this.children.map(function (c) { return typeof c === "string" ? c : c.textContent; }).join(""); },
  set textContent(t) { this.texte = String(t); this.children = []; },
  set innerHTML(t) { this.texte = ""; this.children = []; },
  get firstChild() { return this.children[0] || new Element("span"); },
  appendChild: function (x) { this.children.push(x); return x; },
  append: function () { Array.prototype.forEach.call(arguments, this.appendChild, this); },
  setAttribute: function (a, v) { this.attributs[a] = v; }, getAttribute: function (a) { return this.attributs[a]; },
  addEventListener: function () {}, dispatchEvent: function () {}, insertAdjacentHTML: function () {}, focus: function () {},
  closest: function () { return new Element("table"); },
  // Tableau des cessions : « tr », « .c-pv » et « [data-k="…"] » suffisent.
  tous: function () { return this.children.reduce(function (l, c) { return c instanceof Element ? l.concat(c, c.tous()) : l; }, []); },
  querySelectorAll: function (s) { return this.tous().filter(function (c) { return c.tagName === s.toUpperCase(); }); },
  querySelector: function (s) {
    var k = /data-k="(\w+)"/.exec(s);
    return this.tous().filter(function (c) { return k ? c.dataset.k === k[1] : (" " + c.className + " ").indexOf(" " + s.replace(".", "") + " ") >= 0; })[0] || null;
  }
};

// Charge une page et rend calcule(champs, etat) : les champs absents gardent la valeur de l'exemple.
function page(nom) {
  var html = source(nom), els = {}, relance, etat, sortie = {}, segment = function () { return new Element("div"); };
  html.replace(/<(input|select)\b([^>]*)>([\s\S]*?)(?=<input|<select|<\/select>|$)/g, function (t, tag, att, suite) {
    var id = /\bid="([^"]+)"/.exec(att), e = new Element(tag);
    if (!id) return t;
    e.type = (/type="([^"]+)"/.exec(att) || [])[1];
    e.value = (/\bvalue="([^"]*)"/.exec(att) || ["", ""])[1].replace(/&#39;/g, "'");
    e.checked = /\bchecked\b/.test(att);
    if (tag === "select") {
      var choix = suite.match(/<option[^>]*>/g) || [], choisi = choix.filter(function (o) { return / selected/.test(o); })[0] || choix[0] || "";
      e.value = (/value="([^"]*)"/.exec(choisi) || ["", ""])[1];
    }
    els[id[1]] = e;
    return t;
  });
  var $ = function (id) { return els[id] || (els[id] = new Element("div")); };
  var rien = function () { return ""; };
  var M = Object.assign({}, CALCULS, {
    $: $, affiche: function (c) { var s = Math.abs(c); return (c < 0 ? "-" : "") + Math.floor(s / 100) + "," + CALCULS.deux(s % 100); },
    code6: function () { return "ABC123"; }, aLaLigne: function (t) { return t; }, icone: rien, pisteCalcul: rien, navigationFleches: rien, detailPistes: rien, annexePistes: rien,
    afficheNote: function (e, t) { sortie.note = t; }, etatDossier: function (o) { etat = o; },
    rendre: function (ecritures, blocage, alertes) { sortie.ecritures = ecritures; sortie.blocage = blocage; sortie.alertes = alertes || []; },
    brancher: function (ids, f) { relance = f; f(); }
  });
  var doc = { createElement: function (t) { return new Element(t); }, createTextNode: function (t) { return String(t); }, addEventListener: rien, body: new Element("body"),
              querySelectorAll: function () { return []; }, querySelector: function () { return segment(); } };
  var fen = { MiniOutils: M, MiniCompte: { verrouPro: rien } };
  (html.match(/<script src="([^"]+)"/g) || []).forEach(function (s) {
    var f = s.slice(13, -1).split("?")[0];
    if (/donnees/.test(f)) vm.runInNewContext(source(f), { window: fen });
  });
  var scripts = html.match(/<script>([\s\S]*?)<\/script>/g);
  vm.runInNewContext(scripts[scripts.length - 1].replace(/<\/?script>/g, ""), { window: fen, document: doc, navigator: {}, Event: function () {}, setTimeout: rien});
  return function (champs, lignes) {
    Object.keys(champs || {}).forEach(function (k) {
      if (!els[k]) throw new Error(nom + " : champ " + k + " absent");
      if (typeof champs[k] === "boolean") els[k].checked = champs[k]; else els[k].value = champs[k];
    });
    if (lignes) etat.ecrit(lignes);
    relance();
    sortie.lignes = etat && etat.lit ? etat.lit() : null;
    sortie.$ = function (id) { return $(id).textContent.replace(/[\s\u00a0\u202f]/g, ""); };
    return sortie;
  };
}
function alerte(r, motif) { return r.alertes.some(function (a) { return motif.test(a); }); }

// 15. Cession taxée, exemple du BOI-TVA-DED-60-20-30, n° 60 : 196 000 × (1 − 0,5) × 16 / 20 = 78 400 €, sans plafond.
var reg = page("regularisation-tva.html");
var r = reg({ cas: "cession", nature: "immeuble", base: "1000000", taux: "1960", deduction: "partielle", coefInitial: "50", dateAcq: "2023-03-15", dateEvt: "2026-11-25", taxee: "oui" });
verifie("15. Complément de l'exemple du BOFiP, écriture", r.ecritures.map(function (e) { return e.debit || e.credit; }), [7840000, 7840000]);
verifie("15. Article 207 cité à l'écran et dans la note", alerte(r, /article 207, III-2, 2°/) && /article 207, III-2, 2°/.test(r.note), true);
// 23. 64 % à 54,4 %, admission de 80 % : 9,60 / 0,8 = 12 points ; 2 000 × 9,6 % / 5 = 38,40, déclarés 38 €.
var an = { cas: "annuelle", nature: "meuble", base: "10000", taux: "2000", coefInitial: "64", coefNouveau: "54,4", dateAcq: "2024-03-15" };
verifie("23. Admission de 100 % : écart de 9,60 points, rien", reg(an).ecritures.length, 0);
verifie("23. Admission de 80 % : écart de 12 points, 38 €", reg({ coefAdmission: "80" }).ecritures[0].debit, 3800);
verifie("23. Admission de 80 %, 56 % : 10 points juste, rien", reg({ coefNouveau: "56" }).ecritures.length, 0);
verifie("23. Coefficient de déduction supérieur à l'admission : refusé", /admission/.test(reg({ coefAdmission: "60" }).blocage), true);
verifie("23. Admission vide : 100 %", reg({ coefAdmission: "", coefNouveau: "53" }).ecritures[0].debit, 4400);
// 22. Cessation, bien meuble : 2 000 × 2 / 5 = 800 €, avec la réserve de la livraison à soi-même ; rien pour un immeuble.
r = reg({ cas: "cessation", deduction: "totale" });
verifie("22. Bien meuble : 800 € et réserve", [r.ecritures[0].debit, alerte(r, /livraison à soi-même/), /livraison à soi-même/.test(r.note)], [80000, true, true]);
verifie("22. Immeuble : pas de réserve", alerte(reg({ nature: "immeuble" }), /livraison à soi-même/), false);

// 17. Avantage en nature : mois et éco-score. Crédit-bail de l'exemple : 7 200 × 50 % = 3 600 ; abattement de 70 % : 1 080.
var avn = page("avantage-nature.html");
r = avn();
verifie("17. Éco-score sans réponse : pas d'abattement, alerte", [r.ecritures[0].debit, alerte(r, /non renseigné/)], [360000, true]);
verifie("17. Éco-score non atteint", avn({ ecoscore: "non" }).ecritures[0].debit, 360000);
verifie("17. Éco-score atteint", avn({ ecoscore: "oui" }).ecritures[0].debit, 108000);
var achat = { electrique: false, mode: "achat", coutAchat: "42000" };
verifie("17. 42 000 × 15 %, douze mois par défaut", avn(achat).ecritures[0].debit, 630000);
verifie("17. … pour 11 mois : 5 775 €", avn({ mois: "11" }).ecritures[0].debit, 577500);
verifie("17. … case vide : douze mois", avn({ mois: "" }).ecritures[0].debit, 630000);
verifie("17. 0, 13 ou 1,5 mois : refusés", ["0", "13", "1,5"].map(function (m) { return avn({ mois: m }).ecritures.length; }), [0, 0, 0]);
// 61 000 × 15 % = 9 150 ; moins 4 641,60 = 4 508,40 ; × 11 / 12 = 4 132,70.
r = avn({ mois: "11", electrique: true, coutAchat: "61000" });
verifie("17. Plafond de l'abattement et 11 mois", [r.ecritures[0].debit, alerte(r, /plafond annuel/)], [413270, true]);

// 27. Plus-values : prix vide, ligne incomplète ; prix de 0, moins-value de 7 500 €, économie de 1 875 €.
var pv = page("plus-values-is.html"), bien = { lib: "Véhicule", nat: "autre", acq: "10/01/2023", ces: "20/05/2026", prix: "", vnc: "7500,00" };
r = pv({}, [bien]);
verifie("27. Prix vide : ni écriture ni impôt, alerte", [r.ecritures.length, r.$("montant"), alerte(r, /Prix de cession à renseigner.*Véhicule/)], [0, "0€", true]);
r = pv({}, [Object.assign({}, bien, { prix: "0" })]);
verifie("27. Prix de 0 : sortie de 7 500 €, 1 875 € d'économie", [r.ecritures.length, r.ecritures[0].debit, r.$("montant")], [2, 750000, "1875€"]);

// 82. Immobilisation amortie : 22 000 − 14 500 = 7 500 de valeur nette ; 28, 657 et 757 ; sans détail, la sortie nette d'avant.
var ecr = function (r) { return r.ecritures.map(function (e) { return e.compte + (e.debit ? " D " + e.debit : " C " + e.credit); }); }, amorti = Object.assign({}, bien, { prix: "12000,00", vnc: "", brut: "22000,00", amort: "14500,00" });
r = pv({}, [amorti]);
verifie("82. Écritures ventilées", ecr(r), ["462000 D 1200000", "757000 C 1200000", "281800 D 1450000", "657000 D 750000", "218000 C 2200000"]);
verifie("82. Impôt sur 4 500 € et alerte ACDCompta", [r.$("montant"), alerte(r, /peut déjà générer/)], ["1125€", true]);
verifie("82. Entièrement amortie : ni 657 ni valeur nette", ecr(pv({}, [Object.assign({}, amorti, { amort: "22000" })])).slice(2), ["281800 D 2200000", "218000 C 2200000"]);
r = pv({}, [Object.assign({}, amorti, { amort: "23000" })]);
verifie("82. Amortissements supérieurs au brut : ligne non comptée, alerte", [r.ecritures.length, alerte(r, /dépassent la valeur brute/)], [0, true]);
verifie("82. Brut seul : ligne non comptée, alerte", alerte(pv({}, [Object.assign({}, amorti, { amort: "" })]), /saisissez la valeur brute et les amortissements/), true);
verifie("82. Compte d'amortissement choisi", ecr(pv({}, [Object.assign({}, amorti, { cptAmort: "281820" })]))[2], "281820 D 1450000");
verifie("82. Sans détail : sortie nette, comme avant", ecr(pv({}, [Object.assign({}, bien, { prix: "12000,00" })])).slice(2), ["657000 D 750000", "218000 C 750000"]);
verifie("82. Titres : détail ignoré", ecr(pv({}, [Object.assign({}, amorti, { nat: "tp", vnc: "7500" })])).slice(2), ["667100 D 750000", "261000 C 750000"]);
// Valeur saisie de 80 000, détail 129 999,50 − 50 000 = 79 999,50 ; repassée en « Titres », la ligne retrouve 80 000.
var repasse = pv({}, [Object.assign({}, amorti, { vnc: "80000", brut: "129999,50", amort: "50000" })]).lignes[0];
verifie("82. Détail : valeur nette calculée", repasse.vnc, "79999,50");
r = pv({}, [Object.assign({}, repasse, { nat: "tp" })]);
verifie("82. Repassée en « Titres » : la valeur saisie revient", [r.lignes[0].vnc, "vncSaisie" in r.lignes[0], ecr(r)[2]], ["80000", false, "667100 D 8000000"]);
verifie("82. Détail vidé : la valeur saisie revient", pv({}, [Object.assign({}, repasse, { brut: "", amort: "" })]).lignes[0].vnc, "80000");

// 16. Terrain acquis non à bâtir, revendu à bâtir : prix total, 425 000 / 6 = 70 833,33 €, quel que soit le vendeur.
var mdb = page("marchand-de-biens.html");
function tva(x) { return x.ecritures.length ? x.ecritures[x.ecritures.length - 1].credit : x.blocage; }
["particulier", "assujetti"].forEach(function (vendeur) {
  r = mdb({ nature: "tnab", identique: false, vendeur: vendeur });
  verifie("16. Vendeur " + vendeur + " : verdict, TVA et réserve", [r.$("verdict"), tva(r), alerte(r, /BOFiP admet la marge/), /Régime retenu : TVA sur le prix total/.test(r.note)], ["TVAsurleprixtotal.", 7083333, true, true]);
});
// 24. Deux lots, clé des valeurs : alerte ; un seul lot : aucune.
r = mdb({ nature: "tab", identique: true, prix1: "300000", lot2: "B", prix2: "125000" });
verifie("24. Répartition selon les prix de vente : alerte sur les surfaces", alerte(r, /règle générale les surfaces/), true);
verifie("24. Clé « surfaces », % encore proposés : alerte", alerte(mdb({ cle: "surfaces" }), /encore proposés/), true);
verifie("24. Un seul lot : aucune alerte", alerte(mdb({ cle: "valeurs", lot2: "", prix2: "" }), /surfaces/), false);
// Acquéreur qui récupère la TVA : prix de 425 000 € lu hors taxe. Prix total : 425 000 × 20 % = 85 000, payé 510 000.
var simple = { nature: "ancien", vendeur: "assujetti", identique: true, redevenu: "non", cle: "valeurs", prix1: "425000", lot2: "", prix2: "", qp1: "100", regimeEcriture: "total" };
r = mdb(Object.assign({}, simple, { acqRecupere: "non" }));
verifie("Acquéreur : « Non », prix TTC", /au même prix payé par l'acquéreur/.test(r.note), true);
r = mdb({ acqRecupere: "oui" });
verifie("Acquéreur : « Oui », prix hors taxe", [/prix hors taxe/.test(r.note), r.ecritures.reduce(function (t, e) { return t + (e.debit || 0) - (e.credit || 0); }, 0), r.ecritures.filter(function (e) { return e.compte === "707000"; })[0].credit], [true, 0, 42500000]);

console.log(echecs ? "\n" + echecs + " contrôle(s) en échec." : "\nTous les contrôles sont bons.");
process.exitCode = echecs ? 1 : 0;
