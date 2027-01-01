// FEC fictifs pour « Présentation des comptes » : huit dossiers (société, BIC, BNC, SCI ; en bénéfice et en perte), 2024 à 2026.
// Chaque dossier part d'une ouverture 2024, puis de ses opérations en euros. Sert à scripts/controle-presentation.js.
// fec(cle, annee) : { nom, texte } ; exercices(cle) : ce qu'attend MoteurPresentation, du plus récent au plus ancien.
"use strict";
var F = require("../fec-moteur.js");
var TITRES = "JournalCode|JournalLib|EcritureNum|EcritureDate|CompteNum|CompteLib|CompAuxNum|CompAuxLib|PieceRef|PieceDate|EcritureLib|Debit|Credit|EcritureLet|DateLet|ValidDate|Montantdevise|Idevise".split("|").join("\t");
var JOURNAUX = { AN: "À-nouveaux", VE: "Ventes", AC: "Achats", BQ: "Banque", OD: "Opérations diverses" };
var NOMS = { 101000: "Capital", 101300: "Capital", 106100: "Réserve légale", 108000: "Compte de l'exploitant", 110000: "Report à nouveau", 120000: "Résultat de l'exercice", 131000: "Subvention d'investissement", 139000: "Subvention inscrite au résultat", 151200: "Provision garantie clients", 164000: "Emprunt bancaire", 165000: "Dépôts de garantie reçus",
  213100: "Immeuble", 215400: "Matériel", 218200: "Véhicules", 218300: "Matériel informatique", 281310: "Amort. immeuble", 281540: "Amort. matériel", 281820: "Amort. véhicules", 281830: "Amort. informatique", 310000: "Matières premières", 370000: "Marchandises", 397000: "Dépréciation du stock",
  401000: "Fournisseurs", 404000: "Fournisseurs d'immobilisations", 411000: "Clients", 421000: "Personnel", 431000: "Urssaf", 444000: "État, impôt sur les bénéfices", 445510: "TVA à décaisser", 445620: "TVA déductible sur immobilisations", 455100: "Compte courant d'associé", 457000: "Dividendes à payer", 462000: "Créances sur cessions", 491000: "Dépréciation des clients", 512000: "Banque",
  601000: "Matières premières", 603100: "Variation du stock de matières", 603700: "Variation du stock de marchandises", 604000: "Prestations sous-traitées", 606100: "Énergie et carburant", 606300: "Petit équipement", 607000: "Achats de marchandises", 611000: "Sous-traitance générale", 613200: "Loyer", 615000: "Travaux et entretien", 615500: "Véhicule", 616000: "Assurances", 622000: "Gestion locative", 622200: "Rétrocessions d'honoraires", 622600: "Honoraires", 623100: "Publicité", 625100: "Déplacements", 626000: "Téléphone et internet", 627000: "Frais bancaires",
  631200: "Taxe d'apprentissage", 633300: "Formation professionnelle", 635110: "CFE", 635120: "Taxe foncière", 641100: "Salaires", 645100: "Charges sociales", 646000: "Cotisations personnelles", 654000: "Créances perdues", 657200: "Valeur comptable des biens cédés", 661100: "Intérêts d'emprunt", 671200: "Pénalités et amendes", 675200: "Valeur comptable des biens cédés", 681120: "Dotations aux amortissements", 681500: "Dotation provision garantie", 681700: "Dépréciations de l'actif circulant", 695000: "Impôt sur les bénéfices",
  706000: "Prestations de services", 706100: "Loyers, logement A", 706200: "Loyers, logement B", 707000: "Ventes de marchandises", 741000: "Subvention d'exploitation", 747000: "Quote-part de subvention d'investissement", 757200: "Cession d'immobilisation", 775200: "Prix de cession des biens", 777000: "Quote-part de subvention d'investissement", 791000: "Transfert de charges d'exploitation" };
var POIDS = [7, 7, 8, 8, 9, 9, 8, 5, 9, 10, 10, 10];   // ventes de chaque mois, en centièmes
function deux(n) { return ("0" + n).slice(-2); }
function cent(x) { return Math.round(x * 100) / 100; }

// Un exercice en cours d'écriture : e(journal, « MMJJ », libellé, [[compte, montant signé, tiers]]) ; débit positif.
function livre(annee, ouverture, noms) {
  var lignes = [], soldes = {}, n = 0;
  function e(j, mj, lib, l) {
    n++;
    l.forEach(function (x) {
      var m = cent(x[1]), c = String(x[0]), t = x[2] || "", k = c + (t ? "|" + t : ""); if (!m) return;
      soldes[k] = cent((soldes[k] || 0) + m);
      var d = function (v) { return v.toFixed(2).replace(".", ","); }, code = t.normalize("NFD").replace(/[^A-Za-z]/g, "").slice(0, 8).toUpperCase();
      lignes.push([j, JOURNAUX[j], j + n, annee + mj, c, (noms || {})[c] || NOMS[c], code, t, "P" + n, annee + mj, lib, d(Math.max(0, m)), d(Math.max(0, -m)), "", "", annee + mj, "", ""].join("\t"));
    });
  }
  e("AN", "0101", "À nouveau", Object.keys(ouverture).map(function (k) { return [k.split("|")[0], ouverture[k], k.split("|")[1]]; }));
  return { e: e, soldes: soldes, solde: function (c) { return soldes[c] || 0; }, banque: function (mj, lib, c, m, t) { e("BQ", mj, lib, [[c, m, t], ["512000", -m]]); }, texte: function () { return [TITRES].concat(lignes).join("\r\n"); } };
}
// Soldes repris à l'ouverture suivante : le résultat va au compte « ou ».
function cloture(soldes, ou) {
  var s = {}, r = 0;
  Object.keys(soldes).forEach(function (k) { if (/^[67]/.test(k)) r += soldes[k]; else if (soldes[k]) s[k] = soldes[k]; });
  s[ou] = cent((s[ou] || 0) + r);
  return s;
}

// ---------- Sociétés : TVA, tiers, stocks, provisions, impôt ----------
function societe(l, p, annee) {
  var e = l.e, an = Object.assign({}, l.soldes), vieux = annee < 2025, o = function (k) { return an[k] || 0; };
  p.ventes.forEach(function (v) {
    var cl = v[0], ht = v[2], perdu = p.perdu && p.perdu[0] === cl ? p.perdu[1] : 0, reg = (o("411000|" + cl) + ht * 1.2 - perdu * 1.2 - v[3]) / 4;
    POIDS.forEach(function (w, k) { var h = ht * w / 100; e("VE", deux(k + 1) + "28", "Ventes " + cl, [["411000", h * 1.2, cl], [v[1], -h], ["445510", -h * .2]]); });
    if (perdu) e("OD", "1130", "Créance perdue " + cl, [["654000", perdu], ["445510", perdu * .2], ["411000", -perdu * 1.2, cl]]);
    for (var k = 0; k < 4; k++) e("BQ", deux(k * 3 + 2) + "25", "Règlement " + cl, [["512000", reg], ["411000", -reg, cl]]);
  });
  p.achats.forEach(function (v) {
    var fo = v[0], ht = v[2], reg = (-o("401000|" + fo) + ht * 1.2 - v[3]) / 4;
    for (var k = 0; k < 4; k++) { e("AC", deux(k * 3 + 1) + "20", "Achats " + fo, [[v[1], ht / 4], ["445510", ht * .05], ["401000", -ht * .3, fo]]); l.banque(deux(k * 3 + 2) + "15", "Paiement " + fo, "401000", reg, fo); }
  });
  e("OD", "1228", "Salaires", [["641100", p.salaires], ["421000", -p.salaires * .78], ["431000", -p.salaires * .22]]); e("OD", "1228", "Charges sociales", [["645100", p.sociales], ["431000", -p.sociales]]);
  l.banque("1229", "Salaires payés", "421000", -l.solde("421000") - p.du421); l.banque("1229", "Urssaf payée", "431000", -l.solde("431000") - p.du431);
  [["631200", p.t631], ["633300", p.t633], ["635110", p.t635]].forEach(function (x) { l.banque("1215", "Taxes", x[0], x[1]); });
  if (p.subv) l.banque("0610", "Aide à l'emploi", "741000", -p.subv);
  if (p.transfert) l.banque("0620", "Remboursement de formation", "791000", -p.transfert);
  if (p.penalite) l.banque("0920", "Pénalité", "671200", p.penalite);
  if (p.qp) e("OD", "1231", "Quote-part de subvention", [["139000", p.qp], [vieux ? "777000" : "747000", -p.qp]]);
  if (p.machine) { e("AC", "0610", "Nouvelle machine", [["215400", p.machine], ["445620", p.machine * .2], ["404000", -p.machine * 1.2]]); e("OD", "0630", "TVA déduite", [["445510", p.machine * .2], ["445620", -p.machine * .2]]); l.banque("0710", "Nouvelle machine", "404000", p.machine * 1.2); }
  if (p.cession) {
    var c = p.cession; e("OD", "0914", "Sortie du véhicule", [["218200", -c[0]], ["281820", c[0] - c[1]], [vieux ? "675200" : "657200", c[1]]]);
    e("VE", "0914", "Vente du véhicule", [["462000", c[2]], [vieux ? "775200" : "757200", -c[2]]]); l.banque("0921", "Prix du véhicule", "462000", -c[2]);
  }
  Object.keys(p.dot).forEach(function (k) { e("OD", "1231", "Amortissements", [["681120", p.dot[k]], [k, -p.dot[k]]]); });
  [["681500", "151200", p.provision], ["681700", "397000", p.dep397], ["681700", "491000", p.dep491]].forEach(function (x) { var v = x[2] + o(x[1]); if (v) e("OD", "1231", "Provision", [[x[0], v], [x[1], -v]]); });
  [["370000", "603700", p.stockM], ["310000", "603100", p.stockA]].forEach(function (x) { var v = o(x[0]) - x[2]; e("OD", "1231", "Stock", [[x[1], v], [x[0], -v]]); });
  if (p.emprunt) l.banque("0612", "Emprunt", "164000", -p.emprunt);
  e("BQ", "1205", "Échéances d'emprunt", [["164000", p.rembourse], ["661100", p.interets], ["512000", -p.rembourse - p.interets]]);
  if (o("120000")) { var r = -o("120000"), d = p.dividendes || 0; e("OD", "0615", "Affectation du résultat", [["120000", r], ["110000", d - r], ["457000", -d]]); if (d) l.banque("0705", "Dividendes", "457000", d); }
  if (p.courant) l.banque("1001", "Compte courant", "455100", -p.courant);
  if (o("444000")) l.banque("0515", "Impôt, solde", "444000", -o("444000"));
  if (p.is) e("OD", "1231", "Impôt", [["695000", p.is], ["444000", -p.is]]);
  if (p.acomptes) l.banque("1215", "Acomptes d'impôt", "444000", p.acomptes);
  l.banque("1219", "TVA payée", "445510", -l.solde("445510") - p.tva);   // jusqu'au reste dû voulu
}
// Trois années d'achats ou de ventes : [tiers, compte, [montants hors taxes], [restes dus TTC]].
function tiers(l, i) { return l.map(function (x) { return [x[0], x[1], x[2][i], x[3] ? x[3][i] : 0]; }); }
var V1 = [["ATELIER DES VOSGES", "707000", [215000, 240000, 290000], [38000, 42000, 58000]], ["MAISON LORIOT", "707000", [172000, 180000, 185000], [21000, 24000, 25000]], ["CLIENTS DIVERS", "707000", [138000, 150000, 155000], [0, 18000, 17000]], ["HÔTEL DU LAC", "706000", [95000, 110000, 130000], [0, 15000, 20000]]];
var A1 = [["BOIS DE L'EST", "607000", [166000, 176000, 206000], [26000, 28000, 32000]], ["FONDERIE KELLER", "607000", [108000, 118000, 124000], [14000, 16000, 15000]], ["ACIERS MOSELLE", "601000", [30000, 34000, 41000], [0, 5000, 6000]], ["ATELIER RENAUD", "604000", [13000, 16000, 18000], [0, 2400, 2700]],
  ["TRANSPORTS DU VAL", "611000", [10000, 12000, 15000], [0, 1800, 2100]], ["ÉNERGIE SERVICES", "606100", [11500, 13000, 16500], [0, 1500, 1900]], ["OUTILLAGE PRO", "606300", [5000, 6000, 5500], [0, 600, 500]], ["LOCAUX DES ROSEAUX", "613200", [29400, 30000, 31200]], ["ASSURANCES DU PARC", "616000", [8700, 9000, 9600]], ["CABINET DES ARCADES", "622600", [10500, 11000, 11500], [0, 2400, 2400]], ["IMAGE ET CO", "623100", [6500, 7000, 5200], [0, 600, 500]]];
var V2 = [["GALERIE DU PORT", "707000", [175000, 170000, 118000], [30000, 31000, 26000]], ["CAFÉS LEROUX", "707000", [128000, 120000, 109000], [18000, 17000, 15000]], ["CLIENTS DIVERS", "707000", [86000, 80000, 72000], [0, 9000, 8000]], ["VILLE DE MONTFAUCON", "706000", [56000, 60000, 51000], [0, 8000, 6000]]];
var A2 = [["COMPTOIR DU NORD", "607000", [145000, 142000, 124000], [19000, 20000, 24000]], ["EMBALLAGES RHIN", "601000", [31000, 30000, 26000], [7000, 5000, 5500]], ["STUDIO CARMIN", "604000", [11500, 12000, 10000], [0, 1500, 1500]], ["ÉNERGIE SERVICES", "606100", [7400, 8000, 9500], [0, 900, 1100]], ["OUTILLAGE PRO", "606300", [3800, 4000, 2500], [0, 300, 200]],
  ["LOCAUX DES ROSEAUX", "613200", [25500, 26000, 27000], [0, 0, 2700]], ["ASSURANCES DU PARC", "616000", [6200, 6500, 6900]], ["CABINET DES ARCADES", "622600", [8800, 9000, 9800], [0, 1800, 1800]], ["IMAGE ET CO", "623100", [7500, 8000, 4500], [0, 900, 400]]];

// ---------- Exploitants et SCI : sans TVA, pour garder des montants simples ----------
// « frais » : [compte, nom, [2024, 2025, 2026]]. Montants en euros.
function simple(l, d, i) {
  var e = l.e, creances = d.creances, an = Object.assign({}, l.soldes), paye = function (mj, lib, c, m) { if (m) l.banque(mj, lib, c, m); };
  d.ventes.forEach(function (v) {
    if (v[2]) for (var k = 0; k < 12; k++) { if ((v[3][i] || []).indexOf(k + 1) < 0) l.banque(deux(k + 1) + "05", "Loyer", v[0], -v[2]); }   // loyer mensuel, mois vides
    else POIDS.forEach(function (w, k) { var m = v[1][i] * w / 100; if (creances) e("VE", deux(k + 1) + "28", "Ventes", [["411000", m], [v[0], -m]]); else l.banque(deux(k + 1) + "28", "Recettes", v[0], -m); });
  });
  if (creances) { var tot = d.ventes.reduce(function (t, v) { return t + v[1][i]; }, 0) + (an[411000] || 0) - creances[i]; for (var k = 0; k < 4; k++) l.banque(deux(k * 3 + 3) + "30", "Règlements des clients", "411000", -tot / 4); }
  var achats = (d.achats || []).concat(d.frais), du = 0;
  achats.forEach(function (x) { if (!x[2][i]) return; if (d.dettes) { e("AC", "0620", x[1], [[x[0], x[2][i]], ["401000", -x[2][i]]]); du += x[2][i]; } else paye("0620", x[1], x[0], x[2][i]); });
  if (d.dettes) paye("1010", "Paiement des fournisseurs", "401000", du - (an[401000] || 0) - d.dettes[i]);
  if (d.stocks) { var v = (an[310000] || 0) - d.stocks[i]; if (v) e("OD", "1231", "Stock", [["603100", v], ["310000", -v]]); }
  [["641100", "Salaires", d.salaires], ["645100", "Charges sociales", d.sociales], [d.compteTaxe || "635110", "Taxes", d.taxes], ["646000", "Cotisations personnelles", d.cotisations]].forEach(function (x) { if (x[2]) paye("1015", x[1], x[0], x[2][i]); });
  e("OD", "1231", "Amortissements", [["681120", d.usure], [d.compteUsure, -d.usure]]);
  e("BQ", "1205", "Échéances d'emprunt", [["164000", d.rembourse[i]], ["661100", d.interets[i]], ["512000", -d.rembourse[i] - d.interets[i]]]);
  if (d.associes) {
    var r = -(an[120000] || 0); if (r) e("OD", "0615", "Affectation du résultat", [["120000", r], ["110000", -r]]);
    if (d.retraits[i]) { e("OD", "0616", "Distribution", [["110000", d.retraits[i]], ["457000", -d.retraits[i]]]); l.banque("0620", "Versement aux associés", "457000", d.retraits[i]); }
    if (d.apports[i]) l.banque("0910", "Avance des associés", "455100", -d.apports[i]);
  } else { for (var q = 1; q < 5; q++) paye(deux(q * 3) + "02", "Retrait", "108000", d.retraits[i] / 4); if (d.apports[i]) l.banque("0910", "Apport", "108000", -d.apports[i]); }
}

var DOSSIERS = {
  GENERAL_benefice: { format: "GENERAL", tenue: "engagement", nom: "MIRABELLE ENTREPRISE", forme: "SARL", siren: "900000001", reglages: { nommerTiers: true },
    an: { 101300: -50000, 106100: -5000, 110000: -18710, 131000: -12000, 139000: 1200, 151200: -2500, 164000: -83500, 215400: 120000, 218200: 43000, 281540: -37200, 281820: -28800, 310000: 8400, 370000: 39000, 397000: -1000, 491000: -1000, 421000: -7600, 431000: -6200, 445510: -7000, 444000: -2200, 512000: 35110, "411000|ATELIER DES VOSGES": 33000, "411000|MAISON LORIOT": 20000, "401000|BOIS DE L'EST": -24000, "401000|FONDERIE KELLER": -13000 },
    ventes: V1, achats: A1, annees: [
      { salaires: 128000, sociales: 46000, du421: 8000, du431: 6500, tva: 7400, t631: 800, t633: 1300, t635: 2600, transfert: 2400, qp: 1200, cession: [15000, 1000, 3000], dot: { 281540: 10800, 281820: 4200 }, provision: 3000, dep397: 1500, dep491: 1000, stockM: 42000, stockA: 9000, rembourse: 13500, interets: 2500, is: 7110, acomptes: 4110 },
      { salaires: 138000, sociales: 50000, du421: 8400, du431: 6900, tva: 7800, t631: 900, t633: 1400, t635: 2700, qp: 1200, dot: { 281540: 12000, 281820: 4000 }, provision: 3000, dep397: 1500, dep491: 1000, stockM: 46000, stockA: 10000, rembourse: 14000, interets: 2100, is: 6525, acomptes: 4000 },
      { salaires: 146000, sociales: 53000, du421: 8900, du431: 7300, tva: 9100, t631: 1000, t633: 1500, t635: 2800, subv: 3000, qp: 1200, machine: 42000, cession: [28000, 1500, 6500], dot: { 281540: 15500, 281820: 3500 }, provision: 4500, dep397: 2300, dep491: 3600, stockM: 53000, stockA: 11200, emprunt: 30000, rembourse: 17000, interets: 2400, dividendes: 18000, is: 11575, acomptes: 6500 }] },
  GENERAL_perte: { format: "GENERAL", tenue: "engagement", nom: "PEGASE CONSEIL", forme: "SAS", siren: "900000027", reglages: { nommerTiers: true },
    an: { 101300: -60000, 106100: -2000, 110000: 17405, 164000: -46800, 215400: 52000, 218300: 9000, 281540: -13500, 310000: 5600, 370000: 28500, 397000: -600, 491000: -500, 421000: -6800, 431000: -5900, 444000: -700, 445510: -4100, 512000: 5895, "411000|GALERIE DU PORT": 28000, "411000|CAFÉS LEROUX": 19000, "401000|COMPTOIR DU NORD": -18000, "401000|EMBALLAGES RHIN": -6500 },
    ventes: V2, achats: A2, annees: [
      { salaires: 117000, sociales: 42000, du421: 7000, du431: 6000, tva: 4300, t631: 700, t633: 1000, t635: 1900, transfert: 1500, penalite: 300, dot: { 281540: 6500, 281830: 3000 }, provision: 0, dep397: 800, dep491: 500, stockM: 30000, stockA: 6000, rembourse: 8800, interets: 1600, is: 4095, acomptes: 3195 },
      { salaires: 120000, sociales: 43000, du421: 7300, du431: 6300, tva: 4200, t631: 700, t633: 1100, t635: 1900, dot: { 281540: 6500, 281830: 3000 }, provision: 0, dep397: 800, dep491: 500, stockM: 32000, stockA: 6500, rembourse: 9000, interets: 1300, is: 1425, acomptes: 900 },
      { salaires: 122000, sociales: 44000, du421: 7400, du431: 8800, tva: 3600, t631: 700, t633: 1100, t635: 2000, subv: 2000, perdu: ["GALERIE DU PORT", 3000], dot: { 281540: 6500, 281830: 3000 }, provision: 2500, dep397: 2600, dep491: 1700, stockM: 27000, stockA: 5000, rembourse: 9200, interets: 1000, courant: 20000, is: 0, acomptes: 1400 }] },
  BIC_benefice: { format: "BIC", tenue: "engagement", nom: "ATELIER DES TILLEULS", forme: "Entreprise individuelle", siren: "900000035", reglages: { cotisationsRattrapage: 150000 },
    an: { 101000: -48600, 164000: -48000, 215400: 96000, 281540: -20000, 310000: 8000, 411000: 11000, 401000: -11400, 512000: 13000 },
    ventes: [["707000", [36000, 37000, 40000]], ["706000", [162000, 168000, 180000]]], achats: [["607000", "Marchandises", [18000, 18500, 20000]], ["601000", "Matières", [46500, 47500, 53000]], ["604000", "Sous-traitance", [5000, 5500, 6000]]],
    frais: [["613200", "Loyer", [13800, 14100, 14400]], ["606100", "Énergie", [6800, 6900, 7200]], ["616000", "Assurances", [2800, 2900, 3000]], ["622600", "Honoraires", [2700, 2700, 2800]], ["626000", "Téléphone", [2400, 2400, 2500]], ["623100", "Publicité", [2200, 2200, 2300]], ["627000", "Frais bancaires", [1800, 1800, 1800]]], noms: { 606100: "Énergie" },
    stocks: [8500, 9000, 10000], creances: [11000, 11000, 11000], dettes: [12800, 14000, 16000], taxes: [2800, 2900, 3000], salaires: [29600, 30300, 31000], sociales: [10400, 10700, 11000], cotisations: [13500, 14000, 15000], usure: 8000, compteUsure: "281540", interets: [1600, 1300, 1000], rembourse: [9000, 9000, 9000], retraits: [31000, 34000, 36000], apports: [0, 0, 0] },
  BIC_perte: { format: "BIC", tenue: "engagement", nom: "COMPTOIR DU LAVOIR", forme: "Entreprise individuelle", siren: "900000043", reglages: { cotisationsRattrapage: 300000 },
    an: { 101000: -58900, 164000: -48000, 215400: 96000, 281540: -20000, 310000: 9000, 411000: 13000, 401000: -14100, 512000: 23000 },
    ventes: [["707000", [38000, 36000, 30000]], ["706000", [160000, 149000, 120000]]], achats: [["607000", "Marchandises", [19000, 18000, 15000]], ["601000", "Matières", [50000, 46500, 39500]], ["604000", "Sous-traitance", [5000, 5000, 4000]]],
    frais: [["613200", "Loyer", [15600, 16200, 16800]], ["606100", "Énergie", [6600, 6800, 6900]], ["622600", "Honoraires", [3900, 4000, 4200]], ["616000", "Assurances", [2900, 3000, 3100]], ["626000", "Téléphone", [2600, 2600, 2600]], ["623100", "Publicité", [2400, 2400, 2400]]], noms: { 606100: "Énergie" },
    stocks: [9000, 8500, 7000], creances: [13000, 11500, 9000], dettes: [14700, 14000, 16000], taxes: [3000, 3000, 3000], salaires: [28000, 28800, 28000], sociales: [10000, 10200, 10000], cotisations: [16000, 15000, 14000], usure: 8000, compteUsure: "281540", interets: [1600, 1300, 1000], rembourse: [9000, 9000, 9000], retraits: [24000, 20000, 18000], apports: [0, 0, 10000] },
  BNC_benefice: { format: "BNC", tenue: "tresorerie", nom: "Madame CLAIRE MARTINET", forme: "Infirmière libérale", siren: "900000050", reglages: { cotisationsRattrapage: 400000, resultatDeclare: 4640000 },
    an: { 101000: -2500, 164000: -36000, 218200: 40000, 281820: -10000, 512000: 8500 }, ventes: [["706000", [124000, 131000, 140000]]],
    frais: [["622200", "Rétrocessions d'honoraires", [11000, 11500, 12000]], ["615500", "Véhicule", [8400, 8700, 9000]], ["613200", "Loyer du cabinet", [8000, 8200, 8400]], ["616000", "Assurances", [4000, 4300, 4600]], ["626000", "Téléphone", [3600, 3800, 4000]]], noms: { 613200: "Loyer du cabinet" },
    taxes: [1800, 1900, 2000], salaires: [12700, 13000, 13400], sociales: [4300, 4500, 4600], cotisations: [25000, 27000, 30000], usure: 5000, compteUsure: "281820", interets: [1000, 800, 600], rembourse: [6000, 6000, 6000], retraits: [38000, 41000, 44000], apports: [0, 0, 0] },
  BNC_perte: { format: "BNC", tenue: "tresorerie", nom: "Monsieur PAUL SERVANE", forme: "Consultant libéral", siren: "900000068", reglages: { cotisationsRattrapage: 500000, resultatDeclare: -860000 },
    an: { 101000: -4800, 164000: -36000, 218200: 40000, 281820: -10000, 512000: 10800 }, ventes: [["706000", [104000, 98000, 62000]]],
    frais: [["613200", "Loyer du bureau", [12600, 12900, 13200]], ["625100", "Déplacements", [8900, 9000, 9500]], ["622600", "Honoraires", [5200, 5600, 6300]], ["616000", "Assurances", [4800, 4900, 5200]], ["626000", "Téléphone", [4500, 4600, 4800]]], noms: { 613200: "Loyer du bureau" },
    taxes: [2000, 2000, 2000], salaires: [6000, 6000, 6000], sociales: [2000, 2000, 2000], cotisations: [21000, 20000, 16000], usure: 5000, compteUsure: "281820", interets: [1000, 800, 600], rembourse: [6000, 6000, 6000], retraits: [29000, 27000, 12000], apports: [0, 0, 14000] }
};
[["SCI_benefice", "SCI DES GLYCINES", "900000076", [5, 6], [2000, 2000, 2000], [1150, 1200, 2500], [0, 0, 0]], ["SCI_perte", "SCI DU VIEUX PORT", "900000084", [3, 4, 5, 6, 7, 8, 9, 10, 11, 12], [2000, 2000, 1500], [1150, 1200, 24000], [0, 0, 28000]]].forEach(function (x) {
  DOSSIERS[x[0]] = { format: "SCI", tenue: "tresorerie", nom: x[1], forme: "SCI à l'impôt sur le revenu, deux logements nus", siren: x[2], associes: true,
    reglages: { associes: [{ nom: "Associé A", part: 0.6 }, { nom: "Associé B", part: 0.4 }], logements: [{ nom: "Logement A", loyerMensuel: 150000, moisVides: [] }, { nom: "Logement B", loyerMensuel: 150000, moisVides: x[3] }] },
    an: { 101000: -10000, 110000: -35500, 164000: -246500, 165000: -3000, 213100: 320000, 281310: -30000, 512000: 5000 }, ventes: [["706100", null, 1500, [[], [], []]], ["706200", null, 1500, [[], [], x[3]]]],
    frais: [["615000", "Travaux et entretien", x[5]], ["622000", "Gestion locative", x[4]], ["616000", "Assurance", [750, 800, 800]]], compteTaxe: "635120", taxes: [3000, 3100, 3200], usure: 10000, compteUsure: "281310", interets: [8500, 8000, 7500], rembourse: [13000, 13500, 14000], retraits: [6000, 6000, 0], apports: x[6] };
});

var memoire = {};
function ecrits(cle) {
  if (memoire[cle]) return memoire[cle];
  var d = DOSSIERS[cle], an = d.an;
  return memoire[cle] = [2024, 2025, 2026].map(function (a, i) {
    var l = livre(a, an, d.noms);
    if (d.annees) societe(l, Object.assign({ ventes: tiers(d.ventes, i), achats: tiers(d.achats, i) }, d.annees[i]), a); else simple(l, d, i);
    an = cloture(l.soldes, d.format === "BIC" || d.format === "BNC" ? "108000" : "120000");
    return { nom: d.siren + "FEC" + a + "1231.txt", texte: l.texte() };
  });
}
function fec(cle, annee) { return ecrits(cle)[annee - 2024]; }
function exercices(cle) {
  var d = DOSSIERS[cle];
  return [2026, 2025, 2024].map(function (a) { var x = fec(cle, a); return { lignes: F.lire(x.texte, x.nom).lignes, debut: a + "0101", fin: a + "1231", nom: d.nom, siren: d.siren }; });
}
module.exports = { DOSSIERS: DOSSIERS, fec: fec, exercices: exercices, TITRES: TITRES };
