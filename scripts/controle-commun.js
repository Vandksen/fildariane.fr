/* Contrôle de non-régression des fonctions communes : montants saisis, dates lues, carte grise,
   numéros de date Excel, en-tête cabinet et annexes des PDF, cadres effacés d'un scan, texte d'un Word.
   Usage : node scripts/controle-commun.js */
"use strict";
var assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
var racine = path.join(__dirname, "..");
function source(nom) { return fs.readFileSync(path.join(racine, nom), "utf8"); }
// commun.js pose l'interface dès son chargement : on n'en exécute que les fonctions de calcul.
function fonction(code, nom) {
  var debut = code.indexOf("\n  function " + nom + "(");
  assert.ok(debut >= 0, "commun.js : fonction " + nom + " introuvable");
  var uneLigne = /^\n  function .*\}\n/.exec(code.slice(debut));
  return uneLigne ? uneLigne[0] : code.slice(debut, code.indexOf("\n  }\n", debut) + 5);
}
var commun = source("commun.js"), M = {};
vm.runInNewContext(["ecritureMontant", "centimes", "centiemes", "deux", "lireDate", "dateFr"].map(function (n) { return fonction(commun, n); }).join("") +
  "\nM.centimes = centimes; M.taux = centiemes; M.deux = deux; M.lireDate = lireDate; M.dateFr = dateFr;", { M: M });

// 10. centimes() : demi-centime à l'écart de zéro, saisie invalide refusée.
[["1,005", 101], ["-1,005", -101], ["-0,005", -1], ["0,004", 0], ["1,004", 100], ["8,165", 817], ["1 234,56", 123456], ["1\u00a0234,56 €", 123456],
 ["1\u202f234,5", 123450], ["-12", -1200], [",5", 50], ["12,", 1200], ["", 0], ["99999999,99", 9999999999]].forEach(function (c) {
  assert.strictEqual(M.centimes(c[0]), c[1], "centimes(" + c[0] + ")");
});
["-.", ".", "-", "abc", "12O", "1,2,3", "--1"].forEach(function (t) { assert.ok(isNaN(M.centimes(t)), "centimes(" + t + ") refusé"); });
// Écritures admises en euros : point des milliers, négatif entre parenthèses ou signe à la fin. Un taux garde le point décimal.
[["1.250,00", 125000], ["12.000", 1200000], ["(12)", -1200], ["12,50-", -1250], ["0.125", 13]].forEach(function (c) { assert.strictEqual(M.centimes(c[0]), c[1], "centimes(" + c[0] + ")"); });
assert.strictEqual(M.taux("4.125"), 413, "taux(4.125)");
assert.ok(isNaN(M.centimes("12\t13")), "deux cellules collées refusées");

// 20. dates() et carteGrise() de lecteur.js.
var fen = { MiniOutils: M };
vm.runInNewContext(source("lecteur.js"), { window: fen, document: { currentScript: { src: "http://localhost/lecteur.js" } }, location: { href: "http://localhost/" }, URL: URL });
var L = fen.MiniLecteur;
function lues(t) { return L.dates(t).map(function (d) { return M.dateFr(d.d); }); }
[["2026-03-15", ["15/03/2026"]], ["15/03/2026", ["15/03/2026"]], ["15.03.2026", ["15/03/2026"]], ["15-03-26", ["15/03/2026"]],
 ["1er mars 2026", ["01/03/2026"]], ["le 5 août 2026", ["05/08/2026"]], ["31/02/2021", []], ["29/02/2024 et 29/02/2023", ["29/02/2024"]],
 ["du 01/01/2026 au 31/12/2026", ["01/01/2026", "31/12/2026"]]].forEach(function (c) {
  assert.deepStrictEqual(Array.from(lues(c[0])), c[1], "dates(" + c[0] + ")");
});
function grise(lignes) { return L.carteGrise({ lignes: lignes, texte: lignes.join("\n") }); }
var cg = grise(["A AB-123-CD", "B 15/03/2021", "I 20/04/2022", "J.1 VP", "P.3 ES", "P.6 7", "V.7 125"]);
assert.strictEqual(cg.immat.valeur, "AB-123-CD");
assert.strictEqual(M.dateFr(cg.b.valeur), "15/03/2021");
assert.strictEqual(M.dateFr(cg.i.valeur), "20/04/2022");
assert.deepStrictEqual([cg.genre.valeur, cg.energie.valeur, cg.cv.valeur, cg.co2.valeur], ["VP", "ES", "7", "125"]);
// Une date impossible est une rubrique non lue ; la date I ne remplace pas la date B.
cg = grise(["A AB-123-CD", "B 31/02/2021", "I 20/04/2022"]);
assert.strictEqual(cg.b, undefined, "B 31/02/2021 non lue");
assert.strictEqual(M.dateFr(cg.i.valeur), "20/04/2022");
cg = grise(["A AB-123-CD", "B 15/03/2021", "I 31/04/2022"]);
assert.strictEqual(cg.i, undefined, "I 31/04/2022 non lue");
assert.strictEqual(M.dateFr(cg.b.valeur), "15/03/2021");
// Sans rubrique B lisible, aucune autre date du document ne la remplace ; B égale à I est gardée.
[["B 12/O9/2018", "I 07/02/2024"], ["I 07/02/2024"], ["B 12/O9/2018", "I 07/02/2024", "X.1 VISITE AVANT LE 11/09/2022"], ["12/09/2018", "I 07/02/2024"]].forEach(function (l) {
  cg = grise(["A AB-123-CD", "J.1 VP"].concat(l));
  assert.strictEqual(cg.b, undefined, l.join(" | ") + " : B non lue");
  assert.strictEqual(M.dateFr(cg.i.valeur), "07/02/2024");
  assert.ok(cg.reconnue);
});
assert.strictEqual(M.dateFr(grise(["B 07/02/2024", "I 07/02/2024"]).b.valeur), "07/02/2024", "véhicule neuf : B égale à I");
// Carrosserie européenne (J.2), usages spéciaux compris.
["AA", "AC", "AF", "BB", "BE", "SA", "SB", "SC", "SD", "SG", "SH"].forEach(function (c) {
  assert.strictEqual(grise(["J.1 VP", "J.2 " + c, "J.3 CI"]).carrosserieCE.valeur, c, "J.2 " + c);
});
["J.2 SAS", "J.2 SX", "J.2"].forEach(function (l) { assert.strictEqual(grise([l, "J.3 CI"]).carrosserieCE, undefined, l + " : rien"); });
// Plusieurs cartes grises : la première seule est lue, sans emprunter une rubrique à la suivante.
var UNE = ["A FA-123-BC", "D.3 CLIO", "J.1 VP", "V.7 134"], DEUX = ["C.1 SAS ESSAI", "A GB-456-CD", "B 15/03/2023", "J.1 VP", "J.2 SH", "V.7 110"];
cg = L.carteGrise({ lignes: UNE.concat(DEUX), pages: [1, 1, 1, 1, 2, 2, 2, 2, 2, 2], texte: UNE.concat(DEUX).join("\n") });
assert.deepStrictEqual([cg.immat.valeur, cg.b, cg.carrosserieCE, cg.titulaire, cg.co2.valeur], ["FA-123-BC", undefined, undefined, undefined, "134"]);
assert.deepStrictEqual(Array.from(cg.autres), ["GB-456-CD"]);
cg = grise(UNE.concat(DEUX.slice(1)));
assert.strictEqual(cg.b, undefined, "deux cartes sur la même page : B non lue");
// Le coupon détachable répète l'immatriculation : c'est la même carte.
cg = grise(["A FA-123-BC", "J.1 VP", "A FA 123 BC", "B 12/09/2018"]);
assert.strictEqual(M.dateFr(cg.b.valeur), "12/09/2018", "coupon de la même carte");
assert.strictEqual(cg.autres.length, 0);
// Ancienne immatriculation ou rubrique A mal lue : les deux cartes restent séparées (rubrique A ou B répétée avec une autre valeur).
[ // [page 1, page 2, immatriculation, B, CO₂, autres]
  [["A 1234 AB 57", "B 14/05/2007", "V.7 158"], ["A GB-456-CD", "B 15/03/2023", "V.7 0"], "1234 AB 57", "14/05/2007", "158", ["GB-456-CD"]],
  [["A FA-123-BC", "V.7 134"], ["C.1 SAS ESSAI", "A 987 XYZ 54", "B 15/03/2023"], "FA-123-BC", "", "134", ["987 XYZ 54"]],
  [["A FA-123-BC", "V.7 134"], ["A GB-4S6-CD", "B 15/03/2023"], "FA-123-BC", "", "134", ["GB-4S6-CD (lecture incertaine)"]],
  [["A FA-1Z3-BC", "B 12/09/2018"], ["A GB-456-CD", "B 15/03/2023", "V.7 0"], "", "12/09/2018", "", ["GB-456-CD"]],
  [["A ~~~", "B 12/09/2018"], ["A GB-456-CD", "B 15/03/2023", "V.7 0"], "", "12/09/2018", "", ["GB-456-CD"]],
  [["A FA-123-BC", "B 12/09/2018"], ["C.1 SAS ESSAI", "A ~~~", "B 15/03/2023", "V.7 0"], "FA-123-BC", "12/09/2018", "", ["véhicule immatriculé pour la première fois le 15/03/2023"]],
  // Même carte : coupon mal lu, date B répétée ; une adresse n'est pas une immatriculation.
  [["A FA-1Z3-BC", "B 12/09/2018"], ["A FA-123-BC", "B 12/09/2018", "V.7 134"], "FA-123-BC", "12/09/2018", "134", []],
  [["A FA-123-BC", "B 12/09/2018"], ["A 12 RUE DES LILAS", "V.7 134"], "FA-123-BC", "12/09/2018", "134", []]
].forEach(function (c) {
  [true, false].forEach(function (parPage) {
    var l = c[0].concat(c[1]), d = { lignes: l, texte: l.join("\n") };
    if (parPage) d.pages = c[0].map(function () { return 1; }).concat(c[1].map(function () { return 2; }));
    var g = L.carteGrise(d);
    assert.deepStrictEqual([g.immat ? g.immat.valeur : "", g.b ? M.dateFr(g.b.valeur) : "", g.co2 ? g.co2.valeur : "", Array.from(g.autres)], c.slice(2), l.join(" | "));
  });
});

// Rubriques A et B insuffisantes : la rubrique E, à défaut une page d'un autre véhicule, ouvre l'autre carte.
var CLIO = ["A FA-123-BC", "B 12/09/2018", "D.1 RENAULT", "D.3 CLIO", "E VF15RBF0A12345678", "I 07/02/2024", "J M1", "J.1 VP", "J.3 CI", "P.6 7", "P.3 GO", "V.7 134", "V.9 EURO6"];
var PEUGEOT = ["D.1 PEUGEOT", "D.3 E-208", "E VR3UHZKXZPT012345", "J M1", "J.1 VP", "J.2 SH", "P.6 4", "P.3 EL", "V.7 0"];
function sans(l, code) { return l.filter(function (x) { return !code.test(x); }); }
[ // [page 1, page 2, immatriculation, B, J.2, CO₂, autres (deux pages), autres (même page)]
  [sans(CLIO, /^B /), ["B 15/03/2023"].concat(PEUGEOT), "FA-123-BC", "", "", "134", ["véhicule immatriculé pour la première fois le 15/03/2023"]],
  [CLIO, PEUGEOT, "FA-123-BC", "12/09/2018", "", "134", ["PEUGEOT E-208 (page 2)"], ["PEUGEOT E-208"]],
  [sans(CLIO, /^A /), ["A GB-456-CD"].concat(PEUGEOT), "", "12/09/2018", "", "134", ["GB-456-CD"]],
  [sans(CLIO, /^[AB] /), ["A GB-456-CD", "B 15/03/2023"].concat(PEUGEOT), "", "", "", "134", ["GB-456-CD"]],
  [CLIO, sans(PEUGEOT, /^E /), "FA-123-BC", "12/09/2018", "", "134", ["PEUGEOT E-208 (page 2)"], null],
  // Même véhicule : seconde copie, coupon au numéro de série mal lu, suite de la carte, légende du verso.
  [CLIO, sans(CLIO, /^[AB] /).concat("J.2 AA"), "FA-123-BC", "12/09/2018", "AA", "134", []],
  [CLIO, ["A FA-123-BC", "D.1 RENAUIT", "D.3 CLIO", "E VF15RBF0A1234S67B", "J.2 AA"], "FA-123-BC", "12/09/2018", "AA", "134", []],
  [CLIO, ["A FA-123-BC", "E VF15RBF0A12345999", "J.2 AA"], "FA-123-BC", "12/09/2018", "AA", "134", []],
  [CLIO.slice(0, 5), CLIO.slice(5).concat("J.2 AA"), "FA-123-BC", "12/09/2018", "AA", "134", []],
  [CLIO, ["D.1 Marque", "D.3 Dénomination commerciale", "E Numéro d'identification", "P.6 Puissance"], "FA-123-BC", "12/09/2018", "", "134", []]
].forEach(function (c) {
  [true, false].forEach(function (parPage) {
    var attendu = parPage || c[7] === undefined ? c[6] : c[7], l = c[0].concat(c[1]), d = { lignes: l, texte: l.join("\n") };
    if (!attendu) return;
    if (parPage) d.pages = c[0].map(function () { return 1; }).concat(c[1].map(function () { return 2; }));
    var g = L.carteGrise(d);
    assert.deepStrictEqual([g.immat ? g.immat.valeur : "", g.b ? M.dateFr(g.b.valeur) : "", g.carrosserieCE ? g.carrosserieCE.valeur : "", g.co2.valeur, Array.from(g.autres)],
      c.slice(2, 6).concat([attendu]), (parPage ? "deux pages : " : "même page : ") + l.join(" | "));
  });
});
// Une adresse (« A 4 AV 11 NOVEMBRE ») n'est pas une ancienne immatriculation ; « 1234 AV 57 » en reste une.
["A 4 AV 11 NOVEMBRE 67000 STRASBOURG", "A 120 RTE 83 COLMAR", "A 10 BD 14 JUILLET"].forEach(function (v) {
  [CLIO.slice(0, 3).concat(v, CLIO.slice(3)), [v].concat(CLIO)].forEach(function (l) {
    var g = grise(l);
    assert.deepStrictEqual([g.immat.valeur, g.co2.valeur, g.autres.length], ["FA-123-BC", "134", 0], v);
  });
});
["A 1234 AV 57", "A 1234 AV 57 B 14/05/2007", "A 1234 AV 57  D.1 RENAULT", "A 1234 AB 57 RENAULT"].forEach(function (l) { assert.ok(/^1234 A[BV] 57$/.test(grise([l, "V.7 158"]).immat.valeur), l); });
// Ancienne forme sans type de voie connu (« A 5 RN 83 ») : une adresse tant que rien ne contredit la carte en cours.
["A 5 RN 83", "A 5 RD 83 COLMAR", "A 3 QAI 20 PORT", "A 4 HAM 12 CHENES"].forEach(function (v) {
  var l = CLIO.slice(0, 3).concat(v, CLIO.slice(3)), g = grise(l);
  assert.deepStrictEqual([g.immat.valeur, g.cv.valeur, g.co2.valeur, g.autres.length], ["FA-123-BC", "7", "134", 0], v);
  g = L.carteGrise({ lignes: l.concat(l), pages: l.map(function () { return 1; }).concat(l.map(function () { return 2; })), texte: "" });
  assert.strictEqual(g.autres.length, 0, v + ", deux copies");
});
[["A 1234 AB 57", "V.7 158"], ["A 1234 AB 57", "D.1 PEUGEOT"], ["A 1234 AB 57", "B 14/05/2007"]].forEach(function (l) {
  assert.deepStrictEqual(Array.from(grise(CLIO.concat(l)).autres), ["1234 AB 57"], "seconde carte : " + l.join(" | "));
});
assert.strictEqual(grise(["A 1234 PL 67 RENAULT"].concat(CLIO.slice(1))).immat.valeur, "1234 PL 67");
// Même numéro de série (E), ou même immatriculation : même véhicule, malgré une rubrique A ou B mal lue.
var INCOMPLETE = sans(CLIO, /^(P\.|V\.7)/);
function change(l, avant, apres) { return l.map(function (x) { return x.replace(avant, apres); }); }
[[INCOMPLETE, change(CLIO, "FA-123", "FA-128"), []], [INCOMPLETE, change(CLIO, "12/09", "13/09"), []], [INCOMPLETE, change(sans(CLIO, /^E /), "12/09", "13/09"), []],
 // Deux véhicules jumeaux achetés le même jour : immatriculation et numéro de série se suivent, ce sont deux cartes.
 [CLIO, change(change(CLIO, "FA-123", "FA-124"), "45678", "45679"), ["FA-124-BC"]],
 [CLIO, sans(change(CLIO, "FA-123", "FA-124"), /^E /), ["FA-124-BC"]]
].forEach(function (c) {
  [true, false].forEach(function (parPage) {
    var l = c[0].concat(c[1]), d = { lignes: l, texte: l.join("\n") };
    if (parPage) d.pages = c[0].map(function () { return 1; }).concat(c[1].map(function () { return 2; }));
    var g = L.carteGrise(d);
    assert.deepStrictEqual([g.immat.valeur, M.dateFr(g.b.valeur), g.cv.valeur, g.co2.valeur, Array.from(g.autres)], ["FA-123-BC", "12/09/2018", "7", "134", c[2]], l.join(" | "));
  });
});
// Pages non lues d'un document de cartes grises : signalées une seule fois.
var notes = [];
M.notifie = function (t) { notes.push(t); };
var docScan = { lignes: CLIO, texte: CLIO.join("\n"), total: 2, scanneesNonLues: 1, reste: 0, suffisant: true, arretPage: 0 };
L.carteGrise(docScan); L.carteGrise(docScan);
assert.strictEqual(notes.length, 1);
assert.ok(/^1 page non lue/.test(notes[0]), notes[0]);
notes = [];
L.carteGrise({ lignes: CLIO, texte: CLIO.join("\n"), total: 1, scanneesNonLues: 0, reste: 0 });
assert.strictEqual(notes.length, 0, "document lu en entier : aucun message");
delete M.notifie;

// 25. Champs reçus du Mini-scanner : tout champ d'une cible figure dans CHAMPS_CARTE (vidé ou signalé s'il n'est pas lu).
var bacCarte = {};
vm.runInNewContext(/\n  var CHAMPS_CARTE = [\s\S]*?\n  \};/.exec(commun)[0] + fonction(commun, "champsNonLus") + "\nb.table = CHAMPS_CARTE; b.nonLus = champsNonLus;",
  { b: bacCarte, Event: function () {}, $: function (id) { return bacCarte.champs[id]; } });
source("mini-scanner.html").split(/\{ page: "/).slice(1).forEach(function (bloc) {
  var page = bloc.split('"')[0], corps = bloc.split("return c;")[0], r = /c\.push\(\{ id: "(\w+)"/g, m, n = 0;
  while ((m = r.exec(corps))) { n++; assert.ok(bacCarte.table[page] && bacCarte.table[page][m[1]], page + " : champ " + m[1] + " absent de CHAMPS_CARTE"); }
  assert.ok(n, page + " : champs trouvés");
});
bacCarte.champs = {};
Object.keys(bacCarte.table["plafond-vehicule.html"]).forEach(function (id) { bacCarte.champs[id] = { value: "exemple", dispatchEvent: function () {} }; });
var phrase = bacCarte.nonLus("plafond-vehicule.html", [{ id: "vehicule" }]);
assert.deepStrictEqual([bacCarte.champs.co2.value, bacCarte.champs.norme.value, bacCarte.champs.vehicule.value], ["", "exemple", "exemple"]);
assert.ok(/CO₂ \(V\.7\)/.test(phrase) && /WLTP ou NEDC/.test(phrase) && !/véhicule \(A\)/.test(phrase), phrase);

// 30. dateExcel() : faux 29/02/1900 d'Excel, date avec heure, calendrier 1904.
var T = require("../tableur.js");
[[1, "01/01/1900"], [59, "28/02/1900"], [60, "28/02/1900"], [61, "01/03/1900"], [46387, "31/12/2026"], [46387.75, "31/12/2026"]].forEach(function (c) {
  assert.strictEqual(T.dateExcel(c[0]), c[1], "dateExcel(" + c[0] + ")");
});
assert.strictEqual(T.dateExcel(0, true), "01/01/1904");
assert.strictEqual(T.dateExcel(46387 - 1462, true), "31/12/2026");

// 40. En-tête cabinet des PDF : la référence reste entre le logo (x = 198) et la marge droite, au-dessus du titre.
var dossier = { value: "" }, page = {};
vm.runInNewContext(source("pdf.js"), { window: page, MutationObserver: function () { this.observe = function () {}; },
  document: { documentElement: { classList: { contains: function (c) { return c === "categorie-cabinet"; } } }, querySelector: function () { return null; },
              getElementById: function (id) { return id === "dossier" ? dossier : null; } } });
var P = page.MiniPdf;
function reference(nom) {
  dossier.value = nom;
  var poses = [], doc = { texte: function (x, y, t, o) {
    var l = P.largeur(t, o.taille, o.gras);
    poses.push({ x: o.align === "droite" ? x - l : x, fin: o.align === "droite" ? x : x + l, y: y, t: t, taille: o.taille });
    return doc;
  } };
  P.entete(doc, "Justificatif de calcul", "Titre");
  return poses.filter(function (p) { return p.y >= 66 && p.y < 112; });
}
var LONG = "SOCIETE CIVILE IMMOBILIERE DES TROIS MIRABELLIERS";
["DUPONT", LONG + " DE STRASBOURG", LONG + " ET DE LA GRANDE FORGE DE STRASBOURG 012345", new Array(91).join("W"), new Array(20).join(LONG + " ")].forEach(function (nom) {
  var ref = reference(nom);
  assert.ok(ref.length >= 4, nom + " : référence écrite");
  ref.forEach(function (p) {
    assert.ok(p.x >= 198 && p.fin <= 547.5 && p.y < 98, nom + " : « " + p.t + " » hors de sa place (x = " + p.x + ", y = " + p.y + ")");
  });
});
assert.ok(reference("DUPONT").every(function (p) { return p.taille === 10 && p.y === 66; }), "nom court inchangé");
assert.strictEqual(reference(LONG + " ET DE LA GRANDE FORGE DE STRASBOURG 012345").filter(function (p) { return !/^([/_]|Réf)$/.test(p.t); })
  .map(function (p) { return p.t; }).join(" "), LONG + " ET DE LA GRANDE FORGE DE STRASBOURG 012345", "nom long écrit en entier");

// 70. Document scanné : l'écart entre deux colonnes est gardé, et rendu par deux espaces comme pour un PDF à texte.
// Taches de numérisation : retirées entre une date et un numéro de pièce, et après un montant entier en fin de ligne ; gardées ailleurs.
var reglages = {}, TACHES = [
  ["10/03/26 … 260310000002   Achat factures   10/03/26   116.068,17   128.611,95", "10/03/26  260310000002  Achat factures  10/03/26  116.068,17  128.611,95"],
  ["10/03/26 …— 260310000002   Avoirs", "10/03/26  260310000002  Avoirs"], ["31/03/26 — 260331000003   Regularisation", "31/03/26  260331000003  Regularisation"],
  ["Ventes   | 0979 |   132 352.", "Ventes  | 0979 |  132 352"],
  ["20 _ Autres biens et services   4 300", "20 Autres biens et services  4 300"], ["F2 _ Livraisons   8 000", "F2 Livraisons  8 000"], ["9B  _ Taux 10 %", "9B Taux 10 %"], ["120 _ Autres", "120 _ Autres"],
  ["05/01/2026   —   1 234,00", "05/01/2026  —  1 234,00"], ["28 … 8901   300", "28 … 8901  300"], ["Soit un total de 1 234.", "Soit un total de 1 234."], ["Total   12.543.", "Total  12.543."]
];
fen.Tesseract = { createWorker: function () {
  return Promise.resolve({ setParameters: function (p) { Object.assign(reglages, p); return Promise.resolve(); },
    recognize: function () { return Promise.resolve({ data: { text: "   05/11/2026      LECLERC METZ 57         120,50  \n\n Total  1 664,40\n" + TACHES.map(function (x) { return x[0]; }).join("\n") } }); } });
} };
var ocrLu = L.lireDocument({ name: "x.png", type: "image/png" }).then(function (doc) {
  assert.strictEqual(reglages.preserve_interword_spaces, "1");
  assert.deepStrictEqual(Array.from(doc.lignes), ["05/11/2026  LECLERC METZ 57  120,50", "Total  1 664,40"].concat(TACHES.map(function (x) { return x[1]; })));
});

// 71. Arrêt demandé pendant le chargement du moteur : aucune reconnaissance n'est lancée. Arrêt après la fin : le moteur reste en service.
ocrLu = ocrLu.then(function () {
  var fenArret = { MiniOutils: fen.MiniOutils }, prets = [], lances = 0, arretes = 0, attends = function () { return new Promise(function (ok) { setImmediate(ok); }); };
  fenArret.Tesseract = { createWorker: function () {
    return new Promise(function (ok) { prets.push(function () { ok({ setParameters: function () { return Promise.resolve(); }, terminate: function () { arretes++; },
      recognize: function () { lances++; return Promise.resolve({ data: { text: "Total  12,00" } }); } }); }); });
  } };
  vm.runInNewContext(source("lecteur.js"), { window: fenArret, document: { currentScript: { src: "http://localhost/lecteur.js" } }, location: { href: "http://localhost/" }, URL: URL });
  var lit = function () { return fenArret.MiniLecteur.lireDocument({ name: "x.png", type: "image/png" }); };
  var p = lit(), message = "";
  p.catch(function (e) { message = e.message; });
  return attends().then(function () { p.arreter(); return attends(); }).then(function () { prets[0](); return attends(); }).then(function () {
    assert.deepStrictEqual([message, lances, arretes], ["Lecture arrêtée.", 0, 1], "arrêt pendant le chargement");
    p = lit();
    return attends();
  }).then(function () { prets[1](); return p; }).then(function () {
    p.arreter();
    return attends();
  }).then(function () { assert.deepStrictEqual([lances, arretes], [1, 1], "arrêt après la fin"); return lit(); })
    .then(function (doc) { assert.strictEqual(doc.lignes[0], "Total  12,00", "lecture suivante"); });
});

// 80. Pièce jointe d'un PDF réenregistré : compressée ou non, quel que soit l'ordre des entrées de son dictionnaire.
var bacPiece = {}, dossiers = source("dossiers.js"), CONTENU = '{"format":"essai","é":1}';
vm.runInNewContext(fonction(dossiers, "estPdf") + fonction(dossiers, "lisFichier") + "\nb.lis = lisFichier;",
  { b: bacPiece, Uint8Array: Uint8Array, String: String, TextDecoder: TextDecoder, Response: Response, Blob: Blob, DecompressionStream: DecompressionStream });
var pieces = Promise.all([false, true].map(function (compresse) {
  var flux = compresse ? require("zlib").deflateSync(Buffer.from(CONTENU)) : Buffer.from(CONTENU);
  var T = "/Type /EmbeddedFile", S = "/Subtype /application#2Fx-mini-outils", N = "/Length " + flux.length, F = compresse ? "/Filter /FlateDecode" : "", P = "/Params << /Size 24 >>";
  return Promise.all([[T, S, F, N, P], [F, N, P, S, T], [P, S, N, F, T], [N, S, F]].map(function (ordre) {
    var pdf = Buffer.concat([Buffer.from("%PDF-1.7\n3 0 obj\n<< /Filter /FlateDecode /Length 3 >>\nstream\nabc\nendstream\nendobj\n4 0 obj\n<< " + ordre.join(" ") + " >>\nstream\n"), flux, Buffer.from("\nendstream\nendobj\n")]);
    return bacPiece.lis({ name: "x.pdf", arrayBuffer: function () { return Promise.resolve(new Uint8Array(pdf).buffer); } })
      .then(function (t) { assert.strictEqual(t, CONTENU, ordre.join(" ")); });
  }));
}));

// 81. Import : seuls un fichier « .ariane » et un PDF du site sont lus ; toute autre extension est refusée, même avec le bon contenu.
var extensions = Promise.all(["x.ariane", "x.ARIANE", "x.txt", "x.json", "x", "ariane"].map(function (nom, i) {
  return bacPiece.lis({ name: nom, text: function () { return Promise.resolve(CONTENU); } }).then(
    function (t) { assert.ok(i < 2, nom + " doit être refusé"); assert.strictEqual(t, CONTENU, nom); },
    function (e) { assert.ok(i >= 2 && /ni un fichier/.test(e.message), nom + " : " + e.message); });
}));

// 90. effaceCadres() : les traits d'un tableau sont effacés, le texte reste, sur papier blanc, gris, ombré ou dans une cellule teintée.
var bacCadres = {};
vm.runInNewContext(["fondLocal", "zonesFoncees", "inverseBandes", "effaceCadres", "penchant"].map(function (n) { return fonction(source("lecteur.js"), n); }).join("") + "\nb.efface = effaceCadres; b.penchant = penchant;",
  { b: bacCadres, Uint8Array: Uint8Array, Int32Array: Int32Array, Uint32Array: Uint32Array, Math: Math });
[["blanc", function () { return 255; }], ["gris", function () { return 215; }], ["ombre", function (x) { return 250 - x / 10; }],
 ["cellule teintée", function (x, y) { return y > 60 && y < 120 ? 222 : 255; }]].forEach(function (c) {
  var w = 600, h = 200, d = new Uint8ClampedArray(w * h * 4), i;
  var trait = function (x, y) { return (x >= 50 && x < 552 && y >= 60 && y < 122 && (y < 62 || y >= 120 || x < 52 || x >= 550)); };   // cadre
  var lettre = function (x, y) { return y >= 80 && y < 100 && (x === 200 || x === 201 || (x >= 200 && x < 212 && (y < 82 || y >= 98))); };   // « [ »
  for (i = 0; i < w * h; i++) { var x = i % w, y = (i - x) / w, v = c[1](x, y) * (trait(x, y) || lettre(x, y) ? 0.2 : 1); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  bacCadres.efface({ width: w, height: h, getContext: function () { return { getImageData: function () { return { data: d }; }, putImageData: function () {} }; } });
  for (i = 0; i < w * h; i++) {
    x = i % w; y = (i - x) / w;
    assert.ok(lettre(x, y) ? d[i * 4] < 70 : d[i * 4] > 245, "effaceCadres, " + c[0] + " : point " + x + ", " + y + " = " + d[i * 4]);
  }
});

// 91. effaceCadres() : une bande foncée écrite en blanc devient du texte noir sur blanc, sans le cadre posé dessus ni dessous ;
// un texte noir sur une couleur foncée reste tel quel.
[[0, 255], [60, 255], [128, 255], [140, 0]].forEach(function (c) {
  var w = 1200, h = 400, d = new Uint8ClampedArray(w * h * 4), i, x, y, nom = "bande " + c[0] + ", texte " + c[1];
  var bande = function (x, y) { return x >= 50 && x < 1150 && y >= 100 && y < 160; };
  var lettre = function (x, y) { return x >= 200 && x < 500 && y >= 120 && y < 141 && x % 12 < 5; };   // lettres serrées
  var trait = function (x, y) { return x >= 50 && x < 1150 && y >= 160 && y < 240 && (y >= 237 || x < 53 || x >= 1147 || (x >= 600 && x < 603)); };
  var blanc = function (x, y) { return c[1] && x >= 800 && x < 803 && y >= 100 && y < 160; };   // filet blanc entre deux cellules de la bande
  for (i = 0; i < w * h; i++) { x = i % w; y = (i - x) / w; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = blanc(x, y) ? 255 : lettre(x, y) ? c[1] : bande(x, y) ? c[0] : trait(x, y) ? 0 : 255; d[i * 4 + 3] = 255; }
  bacCadres.efface({ width: w, height: h, getContext: function () { return { getImageData: function () { return { data: d }; }, putImageData: function () {} }; } });
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
    var v = d[(y * w + x) * 4], ici = nom + " : point " + x + ", " + y + " = " + v;
    if (lettre(x, y)) assert.ok(v < 30, ici);
    else if (c[1] || y < 98) assert.ok(v > 240, ici);
    else if (y >= 104 && y < 156 && x >= 60 && x < 1140) assert.strictEqual(v, c[0], ici);
  }
});

// 92. penchant() : angle d'un scan penché, avec ou sans tableau ; 0 pour une page droite, vide ou unie.
[[0, 1], [0.05, 1], [0.3, 1], [-1, 1], [2, 0], [-3, 0]].forEach(function (c) {
  var w = 1200, h = 900, gris = new Uint8Array(w * h).fill(255), t = Math.tan(c[0] * Math.PI / 180), cos = Math.cos(c[0] * Math.PI / 180);
  assert.strictEqual(bacCadres.penchant(gris, w, h), 0, "penchant : page vide");
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
    var v = Math.round((y - h / 2 - (x - w / 2) * t) * cos) + h / 2, u = Math.round((x - w / 2 + (y - h / 2) * t) * cos) + w / 2;
    if (u < 100 || u >= 1100 || v < 100 || v >= 800) continue;
    var rang = (v - 100) % 60;
    if ((c[1] && rang < 3) || (rang >= 20 && rang < 40 && u % 14 < 6 && (u * 7 + Math.floor(v / 60) * 31) % 5)) gris[y * w + x] = 0;
  }
  var lu = bacCadres.penchant(gris, w, h);
  if (Math.abs(c[0]) < 0.1) assert.strictEqual(lu, 0, "penchant : page droite"); else assert.ok(Math.abs(lu - c[0]) <= 0.05, "penchant " + c[0] + " : " + lu);
});

// 93. effaceCadres() : le bord gris d'un trait et d'une bande part avec eux ; un
// filet blanc entre deux cellules d'une bande, prolongé par le cadre noir des lignes voisines, est effacé.
(function () {
  var w = 1200, h = 400, d = new Uint8ClampedArray(w * h * 4), i, x, y;
  var valeur = function (x, y) {
    if (x >= 50 && x < 1150 && y >= 100 && y < 160) return x >= 800 && x < 803 ? 255 : y >= 120 && y < 141 && x >= 200 && x < 500 && x % 12 < 5 ? 255 : 60;   // bande
    if (x >= 50 && x < 1150 && (y === 99 || y === 160)) return 150;                                             // son bord gris
    if (x >= 50 && x < 1150 && y > 160 && y < 300) return y >= 296 || x < 53 || x >= 1147 || (x >= 800 && x < 803) ? 0 : y === 295 || x === 53 || x === 803 ? 180 : 255;
    return 255;
  };
  for (i = 0; i < w * h; i++) { x = i % w; y = (i - x) / w; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = valeur(x, y); d[i * 4 + 3] = 255; }
  bacCadres.efface({ width: w, height: h, getContext: function () { return { getImageData: function () { return { data: d }; }, putImageData: function () {} }; } });
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
    var lettre = x >= 200 && x < 500 && y >= 120 && y < 141 && x % 12 < 5, v = d[(y * w + x) * 4];
    assert.ok(lettre ? v < 30 : v > 240, "bords gris : point " + x + ", " + y + " = " + v);
  }
})();

// 94. effaceCadres() : un trait en escalier (scan en noir et blanc redressé) est effacé, le texte de la cellule reste.
(function () {
  var w = 1600, h = 600, d = new Uint8ClampedArray(w * h * 4), i, x, y;
  var trait = function (x, y) {
    var dy = Math.floor(x / 45) % 2, dx = Math.floor(y / 13) % 2;   // marches plus courtes que les longueurs exigées d'un trait droit
    return x >= 100 && x < 1504 && y >= 100 && y < 204 && ([100, 200].some(function (b) { return y >= b + dy && y < b + dy + 2; }) || (y >= 102 && y < 201 && [100, 800, 1500].some(function (b) { return x >= b + dx && x < b + dx + 2; })));
  };
  var lettre = function (x, y) { return y >= 135 && y < 160 && x >= 900 && x < 1100 && x % 16 < 4; };
  for (i = 0; i < w * h; i++) { x = i % w; y = (i - x) / w; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = trait(x, y) || lettre(x, y) ? 0 : 255; d[i * 4 + 3] = 255; }
  bacCadres.efface({ width: w, height: h, getContext: function () { return { getImageData: function () { return { data: d }; }, putImageData: function () {} }; } });
  var reste = 0;
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
    var v = d[(y * w + x) * 4];
    if (lettre(x, y)) assert.ok(v < 30, "trait en escalier, texte : point " + x + ", " + y + " = " + v); else if (v < 200) reste++;
  }
  assert.strictEqual(reste, 0, "trait en escalier : " + reste + " points restent");
})();

// 95. lignesOcr() : point isolé après un montant entier, codes « 9B » et « A1 » de la CA3 ; le reste n'est pas touché.
var bacOcr = {};
vm.runInNewContext(fonction(source("lecteur.js"), "lignesOcr") + "\nb.lignes = lignesOcr;", { b: bacOcr });
[["20 Autres biens et services  6 875 .", "20 Autres biens et services  6 875"], ["Total  132 352.", "Total  132 352"], ["Total  132 352,50 .", "Total  132 352,50 ."],
 ["9oB — Taux réduit 10 %  18 400  1840", "9B — Taux réduit 10 %  18 400  1840"], ["oB Taux réduit 10 %  18 400", "9B Taux réduit 10 %  18 400"], ["oB Taux normal 20 %  62 350", "oB Taux normal 20 %  62 350"],
 [", 5 août 2026  7178€", "5 août 2026  7178€"], [",50", ",50"], ["| 12/05/2021", "| 12/05/2021"],
 ["Al  Ventes  87 950", "A1  Ventes  87 950"], ["Al Dente  12,00", "Al Dente  12,00"]].forEach(function (c) {
  assert.strictEqual(bacOcr.lignes(c[0])[0], c[1], "lignesOcr : " + c[0]);
});

// 100. Annexe d'un PDF : titre entier, sous l'en-tête de suite et dans les marges, dans les deux modes ; l'image est posée dessous.
[false, true].forEach(function (cab) {
  var fenPdf = {}, vus = [];
  vm.runInNewContext(source("pdf.js"), { window: fenPdf, MutationObserver: function () { this.observe = function () {}; }, location: { href: "http://localhost/" },
    document: { documentElement: { classList: { contains: function (c) { return cab && c === "categorie-cabinet"; } } }, querySelector: function () { return null; }, getElementById: function () { return null; } },
    TextEncoder: TextEncoder, Uint8Array: Uint8Array, Image: function () {}, URL: URL });
  ["court", "extrait du BOFiP BOI-AIS-MOB-10-30-20-20250528, page 10 — tarifs de la taxe polluants et véhicules des salariés (§ 280 et 290)", new Array(12).join("extrait du BOFiP page 10 ").trim()].forEach(function (titre) {
    var f = fenPdf.MiniPdf.fiche("Titre"), texte = f.doc.texte, yImage = 0;
    vus = [];
    f.doc.texte = function (x, y, t, o) { if (o && o.gras) vus.push({ x: x, y: y, t: t, fin: x + fenPdf.MiniPdf.largeur(t, o.taille, true) }); return texte.apply(f.doc, arguments); };
    f.doc.image = function (x, y, l, h) { yImage = y; assert.ok(y + h <= 774.01, "annexe : image au-dessus du pied de page"); return f.doc; };
    f.annexe(titre, { largeur: 595, hauteur: 842 });
    assert.strictEqual(vus.map(function (p) { return p.t; }).join(" "), "Annexe — " + titre, "annexe : titre entier");
    vus.forEach(function (p) { assert.ok(p.x === 48 && p.fin <= 547.01 && p.y >= 50 && p.y < yImage, "annexe : « " + p.t + " » à sa place"); });
  });
});

// 110. Document Word : un caractère de contrôle collé ne rend pas le fichier illisible ; U+000B est un saut de ligne.
var fenDocx = {};
vm.runInNewContext(source("docx.js"), { window: fenDocx, document: {}, TextEncoder: TextEncoder, Uint8Array: Uint8Array, Uint32Array: Uint32Array, Date: Date });
var word = Buffer.from(fenDocx.MiniDocx.creer({}).paragraphe("Solde.\u000BCordialement\u0000\u0007\u000C\u001F\uFFFE, a\tb\nc é").octets()).toString("utf8");
var corpsWord = word.slice(word.indexOf("<w:body>"), word.indexOf("</w:body>"));
assert.deepStrictEqual(corpsWord.match(/<w:t [^>]*>[^<]*|<w:br\/>/g).map(function (t) { return t.replace(/^<w:t [^>]*>/, ""); }), ["Solde.", "<w:br/>", "Cordialement, a\tb", "<w:br/>", "c é"]);

// 120. Outils PRO : chacun a sa colonne dans l'administration (liste outilsPro) et un verrou à la même clé sur sa page.
var brut = {}, listes = commun.slice(commun.indexOf("\n  var ONBOARDING = "), commun.indexOf("\n  var OUTILS = "));
["ANALYSE", "CONTROLES_FEC", "WIKI", "WIKI_OUTIL", "REFERENTIEL"].forEach(function (n) {
  var d = commun.indexOf("\n  var " + n + " = ["); listes += commun.slice(d, commun.indexOf("];", d) + 2);
});
var construit = /outilsPro: ([\s\S]*?\n\s*\}\))/.exec(commun)[1];
vm.runInNewContext(listes + "\nvar OUTILS = ONBOARDING.concat(PRODUCTION, CLOTURE, FISCALITE, CONSEIL), FEC_OUTIL = [CONTROLES_FEC[0]];" +
  "B.tous = OUTILS.concat(ANALYSE, CONTROLES_FEC, REFERENTIEL, WIKI); B.pro = " + construit + ";", { B: brut });
var clesPro = Array.from(brut.pro, function (o) { return o.cle; });
assert.strictEqual(new Set(clesPro).size, clesPro.length, "outils PRO : une seule colonne par outil");
Array.from(brut.tous).filter(function (o) { return o.pro; }).forEach(function (o) {
  var cle = o.fichier.replace(/\.html$/, ""), page = source(o.fichier);
  assert.ok(clesPro.indexOf(cle) >= 0, "outil PRO absent de l'administration : " + o.nom);
  var v = /verrouPro\((?:"([^"]+)"|OUTIL)/.exec(page);
  if (!v) { console.log("À voir : « " + o.nom + " » est marqué PRO, mais sa page n'a pas de verrou."); return; }
  assert.strictEqual(v[1] || /var OUTIL = "([^"]+)"/.exec(page)[1], cle, "outil PRO, clé du verrou : " + o.nom);
});

// 130. Modèle d'import des immobilisations (ACDCompta) : mêmes positions et mêmes réglages que le CSV de Décomposition d'un immeuble.
var modele = source("modeles/le-fil-d-ariane.int"), positions = {}, colonnes = {};
assert.ok(/^#INTERFACE_GENERAL\r\n/.test(modele) && !/[^\r]\n/.test(modele), "modèle ACDCompta : fins de ligne d'origine (CRLF)");
modele.split("\r\n").forEach(function (l) { var c = l.split(";"); if (/^IM_/.test(c[0]) && +c[1]) positions[c[1]] = c[0]; });
vm.runInNewContext("B.immo = " + /var IMMO = (\[\[[\s\S]*?\]\]);/.exec(source("decomposition-immeuble.html"))[1] + ";", { B: colonnes });
var CODES_IMMO = { "Code immobilisation": "IM_NUM", "Désignation immobilisation": "IM_LIB", "Date d'immobilisation": "IM_DATE", "Numéro de plan comptable d'immobilisation": "IM_NPCI", "Valeur immobilisée": "IM_VAL" };
[["économique", "IM_ECO_"], ["fiscal", "IM_FIS_"]].forEach(function (p) {
  [["Mode d'amortissement ", "MODE"], ["Date de début d'amortissement ", "DATE"], ["Durée d'amortissement ", "DUR"], ["Taux d'amortissement ", "TAUX"], ["Base d'amortissement ", "BASE"]]
    .forEach(function (i) { CODES_IMMO[i[0] + p[0]] = p[1] + i[1]; });
});
assert.deepStrictEqual(Object.keys(positions).sort(function (a, b) { return a - b; }).map(function (k) { return positions[k]; }),
  Array.from(colonnes.immo, function (i) { return CODES_IMMO[i[0]]; }), "modèle ACDCompta : positions différentes du CSV");
["INT_SEP;P;", "INT_NB_LIG_IGNORE;1;", "INT_SUPPR_EXIST;Faux;", "INT_LIN;L;", "INT_NA;N;", "INT_DUREE;A;", "INT_FORMAT_DATES;JJMMAAAA;"].forEach(function (r) {
  assert.ok(modele.indexOf("\r\n" + r) > 0, "modèle ACDCompta, réglage attendu : " + r);
});

Promise.all([ocrLu, pieces, extensions]).then(function () { console.log("Contrôle des fonctions communes : tout est juste."); });
