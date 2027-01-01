// Contrôles de « Présentation des comptes » (presentation-comptes-moteur.js) sur les FEC fictifs de exemple-fec-presentation.js.
// Les montants attendus sont posés ici, jamais dans le moteur. À lancer depuis la racine du dépôt : node scripts/controle-presentation.js
"use strict";
var P = require("../presentation-comptes-moteur.js"), X = require("./exemple-fec-presentation.js"), F = require("../fec-moteur.js"), echecs = 0, faits = 0;
function verifie(nom, obtenu, attendu) { faits++; if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) { echecs++; console.log("KO  " + nom + "\n    obtenu  " + JSON.stringify(obtenu) + "\n    attendu " + JSON.stringify(attendu)); } }
function vrai(nom, ok) { verifie(nom, !!ok, true); }

// En euros, 2024 puis 2025 et 2026 : ventes, achats, marge, frais, taxes, salaires, charges sociales, cotisations de l'exploitant, reste après l'équipe,
// amortissements, intérêts, impôt, résultat, argent dégagé, variation de banque, banque, immobilisations, ce qui reste dettes déduites.
var CHAMPS = ["ventes", "achats", "marge", "externes", "taxes", "salaires", "chargesSociales", "cotisationsExploitant", "ebe", "amortissements", "interets", "impot", "resultat", "caf"];
var ATTENDUS = {
  GENERAL_benefice: [[620000, 313400, 306600, 81600, 4700, 128000, 46000, 0, 46300, 15000, 2500, 7110, 26290, 39090, 23890, 59000, 81000, 109600], [680000, 339000, 341000, 88000, 5000, 138000, 50000, 0, 60000, 16000, 2100, 6525, 36575, 51375, 11400, 70400, 65000, 144975], [760000, 380800, 379200, 94500, 5300, 146000, 53000, 0, 83400, 19000, 2400, 11575, 51725, 69425, 9275, 79675, 86500, 177500]],
  GENERAL_perte: [[445000, 185600, 259400, 59200, 3600, 117000, 42000, 0, 37600, 9500, 1600, 4095, 23405, 33105, 23605, 29500, 38000, 68000], [430000, 181500, 248500, 61500, 3700, 120000, 43000, 0, 20300, 9500, 1300, 1425, 8075, 17575, -6400, 23100, 28500, 76075], [350000, 166500, 183500, 60200, 3800, 122000, 44000, 0, -44500, 9500, 1000, 0, -63500, -48500, -14325, 8775, 19000, 12575]],
  BIC_benefice: [[198000, 69000, 129000, 32500, 2800, 29600, 10400, 13500, 40200, 8000, 1600, 0, 30600, 38600, -500, 12500, 68000, 48200], [205000, 71000, 134000, 33000, 2900, 30300, 10700, 14000, 43100, 8000, 1300, 0, 33800, 41800, -500, 12000, 60000, 48000], [220000, 78000, 142000, 34000, 3000, 31000, 11000, 15000, 48000, 8000, 1000, 0, 39000, 47000, 3000, 15000, 52000, 51000]],
  BIC_perte: [[198000, 74000, 124000, 34000, 3000, 28000, 10000, 16000, 33000, 8000, 1600, 0, 23400, 31400, -1000, 22000, 68000, 58300], [185000, 70000, 115000, 35000, 3000, 28800, 10200, 15000, 23000, 8000, 1300, 0, 13700, 21700, -6000, 16000, 60000, 52000], [150000, 60000, 90000, 36000, 3000, 28000, 10000, 14000, -1000, 8000, 1000, 0, -10000, -2000, -13000, 3000, 52000, 34000]],
  BNC_benefice: [[124000, 0, 124000, 35000, 1800, 12700, 4300, 25000, 45200, 5000, 1000, 0, 39200, 44200, 200, 8700, 25000, 3700], [131000, 0, 131000, 36500, 1900, 13000, 4500, 27000, 48100, 5000, 800, 0, 42300, 47300, 300, 9000, 20000, 5000], [140000, 0, 140000, 38000, 2000, 13400, 4600, 30000, 52000, 5000, 600, 0, 46400, 51400, 1400, 10400, 15000, 7400]],
  BNC_perte: [[104000, 0, 104000, 36000, 2000, 6000, 2000, 21000, 37000, 5000, 1000, 0, 31000, 36000, 1000, 11800, 25000, 6800], [98000, 0, 98000, 37000, 2000, 6000, 2000, 20000, 31000, 5000, 800, 0, 25200, 30200, -2800, 9000, 20000, 5000], [62000, 0, 62000, 39000, 2000, 6000, 2000, 16000, -3000, 5000, 600, 0, -8600, -3600, -7600, 1400, 15000, -1600]],
  SCI_benefice: [[36000, 0, 36000, 3900, 3000, 0, 0, 0, 29100, 10000, 8500, 0, 10600, 20600, 1600, 6600, 280000, 50100], [36000, 0, 36000, 4000, 3100, 0, 0, 0, 28900, 10000, 8000, 0, 10900, 20900, 1400, 8000, 270000, 55000], [33000, 0, 33000, 5300, 3200, 0, 0, 0, 24500, 10000, 7500, 0, 7000, 17000, 3000, 11000, 260000, 62000]],
  SCI_perte: [[36000, 0, 36000, 3900, 3000, 0, 0, 0, 29100, 10000, 8500, 0, 10600, 20600, 1600, 6600, 280000, 50100], [36000, 0, 36000, 4000, 3100, 0, 0, 0, 28900, 10000, 8000, 0, 10900, 20900, 1400, 8000, 270000, 55000], [21000, 0, 21000, 26300, 3200, 0, 0, 0, -8500, 10000, 7500, 0, -26000, -16000, -2000, 6000, 260000, 57000]]
};
function releve(a) {
  var g = a.flux !== undefined, b = g ? a.bilan : a.cloture;
  return CHAMPS.map(function (c) { return a.plat[c] / 100; }).concat([(g ? a.flux.variationBanque : a.variationBanque) / 100, b ? (g ? a.flux.banqueCloture : b.banque) / 100 : null, b ? (g ? b.immobilise : b.immob) / 100 : null, b ? (g ? b.capitauxPropres : b.propres) / 100 : null]);
}
function reglages(cle, plus) { var d = X.DOSSIERS[cle]; return Object.assign({ format: d.format, tenue: d.tenue, nom: d.nom, forme: d.forme }, d.reglages, plus || {}); }
function ecran(r, id) { return r.donnees && r.donnees.ecrans.filter(function (e) { return e.id === id; })[0]; }
function absent(r, id) { return r.donnees.absents.some(function (a) { return a.id === id && a.raison; }); }
function somme(l, k) { return l.reduce(function (t, x) { return t + x[k]; }, 0); }

// ---------- Ce que toute présentation doit respecter ----------
var INTERDITS = /valeur ajoutée|excédent brut|autofinancement|immobilis|provision|capitaux propres|débiteur|créditeur|\bEBE\b|\bCAF\b|vacance|undefined|null|\[object| {2}|'/i;
function textes(e) {
  var t = [e.titre, e.phrase]; (e.calcul || []).forEach(function (l) { t.push(l[1]); }); if (e.cascade) e.cascade.marches.forEach(function (m) { t.push(m[0]); }); if (e.passage) e.passage.pas.forEach(function (m) { t.push(m[0]); });
  (e.cartes || []).forEach(function (c) { t.push(c.action, c.sens, c.quoi, c.date); }); return t.concat(e.marches || []);
}
function defauts(r) {
  var d = [], D = r.donnees, C = D.exercices;
  if (r.bloquants.length) d.push("bloquant");
  D.ecrans.forEach(function (e, i) {
    var dit = function (x) { d.push(e.id + " : " + x); };
    if (e.n !== i + 1) dit("numéro"); if (!e.titre || e.phrase === undefined) dit("texte absent"); if (!r.comptesParEcran[e.id]) dit("comptes absents");
    textes(e).forEach(function (t) { if (typeof t !== "string" || INTERDITS.test(t) || /NaN/.test(t)) dit("mot interdit dans « " + t + " »"); });
    if (/(^|[^\d ,] |^)0 €/.test(e.titre + " " + e.phrase)) dit("montant nul écrit");
    if (e.calcul && e.calcul.length && e.total !== undefined && somme(e.calcul, 2) !== e.total) dit("calcul ≠ total");
    if (e.calcul && e.calcul.some(function (l) { return !l[2] && e.id !== "declare" && e.id !== "effets" && e.id !== "parts"; })) dit("ligne nulle");
    if (e.avantImpot && somme(e.avantImpot.calcul, 2) !== e.avantImpot.total) dit("avant impôt");
    if (e.passage && e.passage.de + somme(e.passage.pas, 1) !== e.passage.a) dit("passage");
    if (e.cascade && e.cascade.debut + somme(e.cascade.marches, 1) !== e.cascade.fin) dit("cascade");
    if (e.cartes && e.cartes.length > 3) dit("plus de trois cartes");
    ["serie", "serieRetraits"].forEach(function (s) { if (e[s] && C.some(function (k) { return e[s][k] === undefined; })) dit(s); });
    if (e.sig) {
      var l = {}; if (e.sig.length !== P.SIG.length) dit("lignes du SIG"); e.sig.forEach(function (x, k) { l[P.SIG[k][0]] = x; });
      C.forEach(function (k) {
        var v = function (c) { return l[c][k]; }, ok = v("ca") === v("vm") + v("pv") && v("margeCom") === v("vm") - v("am") - v("vsm") && v("production") === v("pv") + v("ps") + v("pi") && v("margeProd") === v("production") - v("aa") - v("vsa") - v("st") && v("marges") === v("margeCom") + v("margeProd") && v("conso") === v("ans") + v("ace") && v("va") === v("marges") - v("conso") &&
          v("ebe") === v("va") + v("se") - v("ir") - v("ai") - v("sal") - v("cs") && v("rex") === v("ebe") + v("rep") + v("ap") + v("tc") - v("dot") - v("ac") && v("rcai") === v("rex") + v("com") + v("pf") - v("cf") && v("exc") === v("pe") - v("ce") && v("res") === v("rcai") + v("exc") - v("part") - v("is") && v("res") === D.annees[k].plat.resultat;
        if (!ok) dit("total du SIG " + k);
      });
    }
    if (e.tableau) C.forEach(function (k) { var t = 0; e.tableau.forEach(function (x) { if (x.signe === "=") { if (x[k] !== t) dit("tableau " + k + ", " + x.libelle); } else t += x.signe === "−" ? -x[k] : x[k]; }); });
  });
  C.forEach(function (k) {
    var a = D.annees[k], f = a.flux, b = a.bilan;
    if (f && f.capaciteAutofinancement + f.clientsStocksDettes + f.investissementsNets + f.emprunts + f.subventions + f.associes !== f.variationBanque) d.push("flux " + k);
    if (b && b.actif !== b.passif) d.push("bilan " + k);
    if (a.autres && a.plat.ebe - a.plat.amortissements + a.autres.effet !== a.avantImpot.resultatAvantImpot) d.push("bloc « autres » " + k);
    ["ouverture", "cloture"].forEach(function (c) { var m = a[c]; if (m && m.immob + m.stocks + m.creances + m.banque !== m.emprunt + m.dettes + m.propres) d.push(c + " " + k); });
  });
  return d;
}
function passe(nom, ex, r) { var c = P.calcule(ex, r); if (c.bloquants.length) { verifie(nom + " : rien de bloquant", c.bloquants, []); return c; } verifie(nom + " : cohérence", defauts(c), []); return c; }

// ---------- Les huit dossiers, sur trois, deux et un exercices ----------
var R = {};
Object.keys(X.DOSSIERS).forEach(function (cle) {
  var ex = X.exercices(cle), d = X.DOSSIERS[cle], r = R[cle] = passe(cle, ex, reglages(cle)), p = P.propose(ex);
  [2024, 2025, 2026].forEach(function (a, i) { verifie(cle + " " + a, releve(r.donnees.annees[a]), ATTENDUS[cle][i]); });
  verifie(cle + " : format proposé", [p.format, p.tenue], [d.format, d.tenue]); vrai(cle + " : raisons", p.raisons.length);
  verifie(cle + " : années et durées", [r.donnees.exercices, r.donnees.durees, r.donnees.fin], [["2026", "2025", "2024"], { 2026: 12, 2025: 12, 2024: 12 }, { 2026: "20261231", 2025: "20251231", 2024: "20241231" }]);
  var deux = passe(cle + ", deux exercices", ex.slice(0, 2), reglages(cle)), un = passe(cle + ", un exercice", ex.slice(0, 1), reglages(cle));
  verifie(cle + " : N inchangé sans N-2, sans N-1", [releve(deux.donnees.annees[2026]), releve(un.donnees.annees[2026])], [ATTENDUS[cle][2], ATTENDUS[cle][2]]);
  vrai(cle + " : un exercice seul ne parle pas d'une autre année", !un.donnees.ecrans.some(function (e) { return /2025|2024/.test(textes(e).join(" ")); }));
  if (d.format === "GENERAL" || d.format === "BIC") vrai(cle + " : pas d'effets sans N-1", absent(un, "effets"));
  // Le même dossier avec son écriture de clôture : mêmes montants.
  var fin = ex.map(function (e) { var g = {}, t = 0, l = e.lignes.slice(); l.forEach(function (x) { if (/^[67]/.test(x.compte)) g[x.compte] = (g[x.compte] || 0) + x.debit - x.credit; }); Object.keys(g).forEach(function (c) { t += g[c]; l.push(ligne(e, 1231, "CLO1", c, -g[c])); }); l.push(ligne(e, 1231, "CLO1", "120000", t)); return Object.assign({}, e, { lignes: l }); });
  verifie(cle + " : clôture écartée", passe(cle + ", avec clôture", fin, reglages(cle)).donnees, r.donnees);
  passe(cle + ", réglages inverses", ex, reglages(cle, { sousTraitance: "marge", q747: "ebe", nommerTiers: false, phraseCapital: true, cotisationsRattrapage: 0, recommandations: [] }));
});
// Ligne d'écriture : date MMJJ dans l'année de clôture, montant signé en centimes (débit positif).
function ligne(ex, mj, num, compte, m, aux) {
  var a = Math.floor(+ex.fin / 10000);
  return { ligne: 0, journal: "OD", journalLib: "Opérations diverses", num: num, date: { a: a, m: Math.floor(mj / 100), j: mj % 100 }, compte: compte, compteLib: "Compte " + compte, aux: aux || "", auxLib: aux || "", piece: num, pieceDate: null, libelle: "Écriture ajoutée", debit: Math.max(0, m), credit: Math.max(0, -m), lettrage: "", dateLet: null, validDate: null, validTexte: "" };
}
function ajoute(ex, l) { return ex.map(function (e, i) { return i ? e : Object.assign({}, e, { lignes: e.lignes.concat(l.map(function (x, k) { return ligne(e, x[3] || 1130, "Z" + Math.floor(k / 2), x[0], x[1], x[2]); })) }); }); }
function change(ex, g) { return ex.map(function (e, i) { return Object.assign({}, e, { lignes: e.lignes.map(function (l) { return Object.assign({}, l, g(l, i)); }) }); }); }
var GB = X.exercices("GENERAL_benefice"), GP = X.exercices("GENERAL_perte"), rb = reglages("GENERAL_benefice"), rp = reglages("GENERAL_perte");

// ---------- Textes et cartes ----------
verifie("titre des ventes", ecran(R.GENERAL_benefice, "ventes").titre, "Vous avez vendu 760 000 €, 80 000 € de plus qu’en 2025");
verifie("premier client nommé", ecran(R.GENERAL_benefice, "ventes").phrase, "ATELIER DES VOSGES, votre premier client, fait 38 % de ces ventes, contre 35 % en 2025.");
verifie("premier client sans nom", ecran(P.calcule(GB, reglages("GENERAL_benefice", { nommerTiers: false })), "ventes").phrase, "Votre premier client fait 38 % de ces ventes, contre 35 % en 2025.");
vrai("aucun nom de tiers sans accord", !/VOSGES|LORIOT|KELLER|BOIS/.test(JSON.stringify(P.calcule(GB, reglages("GENERAL_benefice", { nommerTiers: false })).donnees)));
verifie("perte", ecran(R.GENERAL_perte, "resultat").titre, "La société a perdu 63 500 €");
verifie("effets sur la marge", ecran(R.GENERAL_benefice, "effets").calcul.map(function (l) { return l[2]; }), [34100000, 4011765, -191765]);
verifie("vente d'un véhicule nommée à part", ecran(R.GENERAL_benefice, "impot").passage.pas, [["Gain sur la vente d’un véhicule", 500000], ["Risques, intérêts et divers", -610000]]);
verifie("impôt", ecran(R.GENERAL_benefice, "impot").calcul, [["", "Déjà payé", 650000], ["", "Reste à payer", 507500]]);
vrai("pas d'écran d'impôt sans impôt", !ecran(R.GENERAL_perte, "impot") && absent(R.GENERAL_perte, "impot"));
verifie("versement aux associés : le plus petit des deux montants", ecran(R.GENERAL_benefice, "decisions").cartes.filter(function (c) { return /versement/.test(c.action); }).map(function (c) { return [c.chiffre, c.distribuable, c.banque]; }), [[7967500, 11530000, 7967500]]);
verifie("impôt à récupérer : un seul montant", ecran(R.GENERAL_perte, "decisions").cartes.filter(function (c) { return /impôt/.test(c.action); }).map(function (c) { return c.chiffre; }), [140000]);
vrai("phrase du capital masquée", !/moitié/.test(ecran(R.GENERAL_perte, "patrimoine").phrase) && /moitié du capital/.test(R.GENERAL_perte.alertes.join()));
vrai("phrase du capital demandée", /moins de la moitié du capital de 60 000 €/.test(ecran(P.calcule(GP, reglages("GENERAL_perte", { phraseCapital: true })), "patrimoine").phrase));
verifie("montant imposé de la SCI", [ecran(R.SCI_benefice, "deux-resultats").total, ecran(R.SCI_perte, "deux-resultats").total], [1696000, -1604000]);
verifie("parts", ecran(R.SCI_perte, "parts").calcul.map(function (l) { return l[2]; }), [-962400, -641600]);

// Deux années identiques : « comme », « autant », jamais « contre » le même chiffre ni un écart nul.
Object.keys(X.DOSSIERS).forEach(function (cle) {
  var ex = X.exercices(cle), an = Object.assign({}, ex[0], { debut: "20250101", fin: "20251231", lignes: ex[0].lignes.map(function (l) { return Object.assign({}, l, { date: { a: 2025, m: l.date.m, j: l.date.j } }); }) }), c = passe(cle + ", deux années identiques", [ex[0], an], reglages(cle, { logements: [] })), t = c.donnees.ecrans.filter(function (e) { return e.id !== "decisions"; }).map(function (e) { return e.titre + " " + e.phrase; }).join(" ");
  vrai(cle + " : années identiques, aucun écart écrit", !/contre|de plus|de moins|augmente de|baisse de/.test(t) && /autant qu’en 2025/.test(t)); if (cle === "GENERAL_benefice") vrai("premier client : même part", /fait 38 % de ces ventes, comme en 2025\./.test(t));
});

verifie("mots expliqués", [ecran(R.BNC_perte, "ventes").mot, ecran(R.BNC_perte, "paliers").mot, ecran(R.BIC_benefice, "paliers").mot, ecran(R.SCI_perte, "paliers").mot, ecran(R.GENERAL_perte, "tableau").mot, ecran(R.GENERAL_perte, "couverture").mot],
  ["Encaissé : reçu en banque dans l’année", "Perte : ce qui manque quand tout est compté", "Bénéfice : ce qui reste quand tout est compté", "Échéance : ce que vous payez à la banque, dette remboursée et intérêts", "", ""]);

// ---------- Réglages ----------
var m = P.calcule(GB, reglages("GENERAL_benefice", { sousTraitance: "marge", q747: "ebe" })).donnees.annees;
verifie("611 dans la marge, toutes les années", [2024, 2025, 2026].map(function (a) { return [m[a].marge.montant, m[a].chargesExternes.total, m[a].chargesExternes.valeurAjoutee]; }), [[29660000, 7160000, 22500000], [32900000, 7600000, 25300000], [36420000, 7950000, 28470000]]);
verifie("747 dans l'EBE, 777 en 2024 compris", [2024, 2025, 2026].map(function (a) { return [m[a].equipe.ebe, m[a].resultat.montant, m[a].resultat.caf]; }), [[4750000, 2629000, 3909000], [6120000, 3657500, 5137500], [8460000, 5172500, 6942500]]);
var z = P.calcule(GB, reglages("GENERAL_benefice", { masques: ["effets", "couverture"], ordre: ["banque", "ventes"], pourquoi: { marge: "Le prix du bois a monté." }, recommandations: [{ id: "a", titre: "Un", texte: "T", montant: null, echeance: "" }, { id: "b", titre: "Deux", texte: "T", montant: 100, echeance: "mars 2027" }, { titre: "Trois" }, { titre: "Quatre" }] }));
verifie("masques et ordre", [z.donnees.ecrans.slice(0, 3).map(function (e) { return e.id; }), !!ecran(z, "effets")], [["couverture", "banque", "ventes"], false]);
verifie("recommandations : trois cartes", ecran(z, "decisions").cartes.map(function (c) { return [c.action, c.chiffre, c.rang]; }), [["Un", null, 999999], ["Deux", 100, 202703], ["Trois", null, 999999]]);
// Décisions proposées et recommandations mêlées : cartes choisies = cartes montrées, dans l'ordre, montants du moteur intacts.
["GENERAL_benefice", "GENERAL_perte", "BIC_benefice", "BNC_benefice", "SCI_benefice"].forEach(function (c) {
  var ex = X.exercices(c), props = P.calcule(ex, reglages(c, { recommandations: [] })).propositions, p0 = props[props.length - 1], p1 = props[0];
  var q = P.calcule(ex, reglages(c, { recommandations: [{ proposition: p0.cle, montant: 1, chiffre: 1, quoi: "Phrase du cabinet.", date: "Juin 2027", rang: 0 }, { id: "a", titre: "Conseil", texte: "T", montant: 100, rang: 1 }, { proposition: "disparue", rang: 2 }, { proposition: p1.cle, rang: 3 }] }));
  verifie(c + " : cartes mêlées", ecran(q, "decisions").cartes.map(function (x) { return [x.action, x.chiffre, x.sens, x.quoi, x.date, x.rang]; }), [[p0.action, p0.chiffre, p0.sens, "Phrase du cabinet.", "Juin 2027", 0], ["Conseil", 100, "", "T", "Date à fixer pendant ce rendez-vous", 1], [p1.action, p1.chiffre, p1.sens, p1.quoi, p1.date, 3]]);
  vrai(c + " : comptes des cartes mêlées", q.comptesParEcran.decisions.length > 0);
});
verifie("explication du cabinet", ecran(z, "marge").pourquoi, "Le prix du bois a monté.");
vrai("aucune recommandation : écran absent", absent(P.calcule(GB, reglages("GENERAL_benefice", { recommandations: [] })), "decisions"));

// ---------- Cas limites ----------
function mois(d, k) { var n = d.a * 12 + d.m - 1 + k; return { a: Math.floor(n / 12), m: n % 12 + 1, j: Math.min(d.j, 28) }; }
var BB = X.exercices("BIC_benefice"), long = change(BB.slice(0, 2), function (l, i) { return i ? { date: mois(l.date, -6) } : l.journal === "AN" ? { date: { a: 2025, m: 7, j: 1 } } : l.date.m < 7 ? { date: mois(l.date, -6) } : {}; });
long[0].debut = "20250701"; long[1].debut = "20240701"; long[1].fin = "20250630";
var c18 = passe("exercice de 18 mois", long, reglages("BIC_benefice"));
verifie("18 mois : durée, effets absents, montants inchangés", [c18.donnees.durees[2026], absent(c18, "effets"), c18.donnees.annees[2026].parMois.length, releve(c18.donnees.annees[2026])], [18, true, 18, ATTENDUS.BIC_benefice[2]]);
vrai("18 mois : aucune variation écrite", !/de plus qu|de moins qu/.test(JSON.stringify(c18.donnees.ecrans)) && /exercice 2026/.test(ecran(c18, "couverture").titre) && /^Entreprise individuelle\. Dix-huit mois/.test(ecran(c18, "couverture").phrase));
// Deux clôtures la même année civile.
var court = change(BB.slice(0, 2), function (l, i) { return i ? { date: { a: 2026, m: 1, j: l.date.j } } : { date: { a: 2026, m: Math.max(2, l.date.m), j: l.journal === "AN" ? 1 : l.date.j } }; }); court[0].debut = "20260201"; court[1].debut = "20260101"; court[1].fin = "20260131";
var c2 = passe("deux clôtures la même année", court, reglages("BIC_benefice")); verifie("clés et libellés distincts", [c2.donnees.exercices, c2.donnees.libelles], [["2026-12", "2026-01"], { "2026-12": "décembre 2026", "2026-01": "janvier 2026" }]);
// Montants nuls : une société sans vente, puis un résultat à zéro.
var mini = function (l) { return [{ debut: "20260101", fin: "20261231", nom: "MIRABELLE ENTREPRISE", lignes: [ligne({ fin: 20261231 }, 101, "AN1", "512000", 1000000), ligne({ fin: 20261231 }, 101, "AN1", "101300", -1000000)].map(function (x) { x.journal = "AN"; return x; }).concat(l.map(function (x, k) { return ligne({ fin: 20261231 }, 615, "M" + Math.floor(k / 2), x[0], x[1]); })) }]; };
var c0 = passe("aucune vente", mini([["622600", 50000], ["512000", -50000]]), { format: "GENERAL", tenue: "engagement" }); vrai("aucune vente : écrans absents", ["ventes", "marge", "effets", "impot", "amortissement"].every(function (i) { return absent(c0, i); }));
passe("résultat à zéro", mini([["706000", -50000], ["512000", 50000], ["622600", 50000], ["512000", -50000]]), { format: "GENERAL", tenue: "engagement" });
["BIC", "BNC", "SCI"].forEach(function (f) { passe("dossier minimal " + f, mini([["706000", -80000], ["512000", 80000], ["613200", 50000], ["512000", -50000]]), { format: f, tenue: "tresorerie" }); passe("dossier minimal sans vente " + f, mini([["613200", 50000], ["512000", -50000]]), { format: f, tenue: "tresorerie" }); });
passe("montants aux centimes", ajoute(GB, [["707000", -33333], ["411000", 33333, "HÔTEL DU LAC"], ["661100", 1249], ["512000", -1249], ["758000", -57], ["512000", 57], ["695000", 49], ["444000", -49]]), rb);
// Production stockée : base « vendus ou produits », un seul effet quand le taux ne bouge pas.
var ps = passe("production stockée", mini([["701000", -100000], ["512000", 100000], ["713000", -20000], ["355000", 20000], ["601000", 60000], ["512000", -60000]]), { format: "GENERAL", tenue: "tresorerie" }); verifie("marge sur 100 € vendus ou produits", [ecran(ps, "marge").surCent, /vendus ou produits/.test(ecran(ps, "marge").titre)], [[50, null], true]);
// Tiers sans compte auxiliaire : part non prouvée, mois les plus forts à la place.
var sansAux = passe("tiers sans auxiliaire", change(GB, function () { return { aux: "", auxLib: "" }; }), rb); verifie("tiers sans auxiliaire", [ecran(sansAux, "ventes").phrase, sansAux.donnees.annees[2026].ventes.partRattachee, sansAux.donnees.annees[2026].ventes.premierClient], ["Plus forte hausse : octobre, + 8 000 €.", 0, null]);
var demi = P.calcule(ajoute(GB, [["707000", -20000000], ["411000", 20000000]]), rb); vrai("premier client incertain : non cité", !/premier client/.test(ecran(demi, "ventes").phrase) && demi.donnees.annees[2026].ventes.partRattachee < 1);
// À-nouveaux absents : repris de la clôture précédente, sinon la banque n'est pas montrée.
var sansAN = GB.map(function (e, i) { return i ? e : Object.assign({}, e, { lignes: e.lignes.filter(function (l) { return !F.estAN(l); }) }); }), rep = passe("à-nouveaux repris", sansAN, rb); verifie("à-nouveaux repris : mêmes montants", releve(rep.donnees.annees[2026]), ATTENDUS.GENERAL_benefice[2]);
var seul = passe("sans à-nouveaux", sansAN.slice(0, 1), rb); vrai("sans à-nouveaux : banque et patrimoine absents", absent(seul, "banque") && absent(seul, "patrimoine") && seul.donnees.annees[2026].flux.banqueCloture === null);
// Compte courant débiteur, bien pas encore payé, SCI à l'impôt sur les sociétés, impôt non comptabilisé.
var cc = passe("compte 455 débiteur", ajoute(GB, [["455100", 700000], ["512000", -700000]]), rb); vrai("compte 455 débiteur signalé", /compte courant.*débiteur de 7 000,00 €/.test(cc.alertes.join()));
var du = passe("bien pas encore payé", ajoute(GB, [["215400", 1000000], ["404000", -1200000], ["445620", 200000]]), rb); verifie("bien pas encore payé : la banque ne bouge pas", [du.donnees.annees[2026].flux.variationBanque, du.donnees.annees[2026].flux.detail.achatsDeBiens], [927500, -4200000]);
// Dépôts de garantie (165 reçu, 275 versé) : une ligne à part, jamais mêlée aux biens achetés ni aux emprunts.
["GENERAL_perte", "BIC_benefice", "BNC_perte", "SCI_benefice"].forEach(function (cle) {
  [["165000", -70000, cle === "SCI_benefice" ? "Dépôts des locataires" : "Dépôts de garantie"], ["275000", 70000, "Dépôts de garantie"]].forEach(function (x) {
    var c = passe(cle + ", dépôt " + x[0], ajoute(X.exercices(cle), [[x[0], x[1]], ["512000", -x[1]]]), reglages(cle)), e = ecran(c, cle === "GENERAL_perte" || cle === "SCI_benefice" ? "banque" : "retraits-banque");
    verifie(cle + " : ligne du dépôt " + x[0], e.cascade.marches.filter(function (m) { return /^Dépôts/.test(m[0]); }), [[x[2], -x[1]]]);
  });
});
// Un exploitant qui tient son compte au 455 : un retrait, pas une dette.
var x455 = passe("exploitant au 455", ajoute(BB, [["455000", 70000], ["512000", -70000]]), reglages("BIC_benefice")); verifie("exploitant au 455 : retrait", x455.donnees.annees[2026].retraits, 3670000);
// La banque : une variation, jamais un solde négatif à lire.
verifie("banque : variation en mots", [ecran(R.GENERAL_perte, "banque").titre, ecran(R.GENERAL_benefice, "banque").titre, ecran(R.SCI_perte, "banque").titre], ["Perte de 63 500 €, la banque a baissé de 14 325 €", "Bénéfice de 51 725 €, la banque a augmenté de 9 275 €", "La banque a baissé de 2 000 €"]);
vrai("BNC : mots de la profession libérale", ["BNC_benefice", "BNC_perte"].every(function (c) { return !/chiffre d’affaires|frais généraux|vos ventes/i.test(JSON.stringify(R[c].donnees.ecrans.filter(function (e) { return e.id !== "tableau"; }))); }));
var is = passe("SCI à l'impôt sur les sociétés", ajoute(X.exercices("SCI_benefice"), [["695000", 105000], ["444000", -105000]]), reglages("SCI_benefice", { impotIS: true })); verifie("SCI à l'impôt sur les sociétés", [ecran(is, "resultat").titre, !!ecran(is, "parts"), !!ecran(is, "deux-resultats")], ["La SCI a gagné 5 950 €, impôt déduit", false, false]);
vrai("impôt jamais estimé", /Aucun montant d'impôt n'est estimé/.test(P.calcule(X.exercices("SCI_benefice"), reglages("SCI_benefice", { impotIS: true })).alertes.join()));
var anc = P.calcule(ajoute(GB, [["675200", 100000], ["775200", -300000], ["671200", 5000], ["777000", -4000], ["791000", -6000], ["771000", -200000], ["512000", 405000]]), rb); verifie("ancien plan admis", [anc.bloquants, anc.donnees.annees[2026].avantImpot.exceptionnel, anc.donnees.annees[2026].avantImpot.transferts], [[], 399000, 6000]);

// ---------- Ce qui doit bloquer : une erreur glissée exprès est vue ----------
function bloque(nom, ex, r, mot) { var c = P.calcule(ex, r); verifie(nom + " : bloqué", [c.donnees, mot.test(c.bloquants.join(" "))], [null, true]); }
bloque("compte 693 inconnu", ajoute(GB, [["693000", 10000], ["512000", -10000]]), rb, /693000/);
["730000", "799000", "650900"].forEach(function (c) { verifie("compte " + c, P.compteConnu(c), false); });
["640000", "707100", "671000", "675200", "775000", "777000", "791000", "657200", "757200", "699300"].forEach(function (c) { verifie("compte " + c, P.compteConnu(c), true); });
bloque("FEC déséquilibré d'un centime", change(GB, function (l, i) { return !i && l.compte === "616000" ? { debit: l.debit + 1 } : {}; }), rb, /déséquilibrées/);
bloque("clôture non reconnue", (function () { var e = GB[0], g = {}, t = 0, l = e.lignes.slice(); l.forEach(function (x) { if (/^[67]/.test(x.compte)) g[x.compte] = (g[x.compte] || 0) + x.debit - x.credit; }); Object.keys(g).forEach(function (c) { t += g[c]; l.push(ligne(e, 1231, "C", c, -g[c])); }); l.push(ligne(e, 1231, "C", "110000", t)); return [Object.assign({}, e, { lignes: l })]; })(), rb, /[Cc]lôture|soldés/);
bloque("aucun exercice", [], rb, /Aucune comptabilité/); bloque("exercice ouvert deux fois", [GB[0], GB[0]], rb, /chevauchent/); bloque("format inconnu", GB, { format: "LMNP" }, /Format/);
vrai("ouverture différente de la clôture précédente signalée", /clôture précédente/.test(P.calcule(change(GB, function (l, i) { return !i && l.journal === "AN" && l.compte === "106100" ? { credit: l.credit + 5000 } : !i && l.journal === "AN" && l.compte === "512000" ? { debit: l.debit + 5000 } : {}; }), rb).alertes.join()));
// 100 € passés d'un loyer aux achats : tout reste équilibré, seul l'attendu voit l'erreur.
var fausse = P.calcule(ajoute(GB, [["607000", 10000], ["613200", -10000]]), rb).donnees.annees[2026]; vrai("reclassement à tort vu par les attendus", JSON.stringify(releve(fausse)) !== JSON.stringify(ATTENDUS.GENERAL_benefice[2]));
// Un calcul faux d'un centime dans un écran est vu par le contrôle de cohérence.
var copie = JSON.parse(JSON.stringify(R.GENERAL_benefice)); copie.donnees.ecrans[3].calcul[0][2] += 1; copie.donnees.ecrans[2].sig[1][2026] += 1; copie.donnees.annees[2025].flux.emprunts += 1; verifie("centimes faux vus", defauts(copie).length, 3);

// Montant déclaré : saisi, jamais supposé. Vide, l'écran n'existe pas.
var nonSaisi = P.calcule(X.exercices("BNC_benefice"), reglages("BNC_benefice", { resultatDeclare: null })).donnees, autre = P.calcule(X.exercices("BNC_benefice"), reglages("BNC_benefice", { resultatDeclare: 4700000 })).donnees, ed = autre.ecrans.filter(function (e) { return e.id === "declare"; })[0];
verifie("2035 non saisie : pas d'écran", [nonSaisi.ecrans.some(function (e) { return e.id === "declare"; }), nonSaisi.absents.some(function (a) { return a.id === "declare"; })], [false, true]);
verifie("2035 différente des comptes", [ed.total, ed.calcul[0][2], ed.calcul[1][0], ed.calcul[1][2]], [4700000, 4640000, "+", 60000]);

// ---------- Petits dossiers posés à la main (euros) : [journal, AAAAMMJJ, [[compte, montant, tiers, libellé du compte]]] ----------
function pose(debut, fin, ecritures) {
  var n = 0, l = [];
  ecritures.forEach(function (e) { n++; e[2].forEach(function (x) { var y = ligne({ fin: e[1] }, +e[1].slice(4), e[0] + n, x[0], Math.round(x[1] * 100), x[2]); y.journal = e[0]; y.journalLib = e[0]; if (x[3]) y.compteLib = x[3]; l.push(y); }); });
  return { lignes: l, debut: debut, fin: fin, nom: "MIRABELLE ENTREPRISE" };
}
function an26(l) { return ["AN", "20260101", l]; }
function bq(mj, c, m) { return ["BQ", "2026" + mj, [[c, -m], ["512000", m]]]; }   // m > 0 : encaissé
var SO = { format: "GENERAL", tenue: "tresorerie" }, VT = bq("0210", "706000", 100000), OUV = an26([["101300", -50000], ["512000", 50000]]);
function un(nom, l, r, debut) { return passe(nom, [pose(debut || "20260101", "20261231", l)], r || SO); }
function marches(r, id, re) { return (ecran(r, id || "banque").cascade || { marches: [] }).marches.filter(function (m) { return re.test(m[0]); }).map(function (m) { return [m[0], m[1] / 100]; }); }

// 11. Aucun libellé du fichier dans les données tant que les tiers ne sont pas nommés.
Object.keys(X.DOSSIERS).forEach(function (cle) {
  var t = change(X.exercices(cle), function (l) { return { compteLib: "TEMOIN " + l.compteLib, libelle: "TEMOIN", journalLib: l.journal === "AN" ? l.journalLib : "TEMOIN", piece: "TEMOIN", auxLib: l.auxLib && "TEMOIN " + l.auxLib, aux: l.aux && "TEMOIN" + l.aux }; });
  vrai(cle + " : aucun libellé du fichier sans accord", !/temoin/i.test(JSON.stringify(P.calcule(t, reglages(cle, { nommerTiers: false })).donnees)));
});
var HON = [OUV, VT, ["BQ", "20260310", [["622600", 5000, "", "Honoraires Maître DURANTON"], ["512000", -5000]]]];
verifie("famille d'un seul compte", [false, true].map(function (x) { return ecran(un("honoraires", HON, { format: "GENERAL", tenue: "tresorerie", nommerTiers: x }), "frais").calcul[0][1]; }), ["Honoraires", "Honoraires Maître DURANTON"]);

// 13. Un exercice d'avant inutilisable est écarté ; un défaut du dernier bloque.
var N1 = pose("20250101", "20251231", [["AN", "20250101", [["101300", -50000], ["512000", 50000]]]]), N0 = pose("20260101", "20261231", [OUV, VT]), ec1 = passe("exercice d'avant sans activité", [N0, N1], SO);
verifie("exercice d'avant sans activité : écarté", [ec1.donnees.exercices, /Exercice 2025 écarté.*Aucune charge ni aucun produit/.test(ec1.alertes.join())], [["2026"], true]);
var ec2 = passe("N-2 faux", change(GB, function (l, i) { return i === 2 && l.compte === "616000" ? { debit: l.debit + 1 } : {}; }), rb), ec3 = passe("N-1 faux", change(GB, function (l, i) { return i === 1 && l.compte === "616000" ? { debit: l.debit + 1 } : {}; }), rb);
verifie("N-2 ou N-1 faux : écartés avec les plus anciens", [ec2.donnees.exercices, ec3.donnees.exercices, releve(ec3.donnees.annees[2026])], [["2026", "2025"], ["2026"], ATTENDUS.GENERAL_benefice[2]]);
bloque("dernier exercice sans compte 6 ni 7", [pose("20260101", "20261231", [OUV])].concat(GB[1]), SO, /2026 : Aucune charge ni aucun produit/);

// 21 et 22. Impôt : payé et reste à payer seulement s'ils sont prouvés.
function is26(l) { var r = un("impôt", l), e = ecran(r, "impot"); return [e.phrase.replace(/^.*avant impôt\.\s*/, ""), e.calcul.map(function (x) { return [x[1], x[2] / 100]; }), ecran(r, "decisions").cartes.filter(function (c) { return /impôt de côté/.test(c.action); }).map(function (c) { return c.chiffre / 100; })]; }
var RIEN = ["", [["Impôt de l’année", 20000]], []], OU = function (c) { return ["OD", "20261231", [["695000", 20000], [c, -20000]]]; };
verifie("impôt au 4486", is26([OUV, VT, OU("448600")]), RIEN); verifie("impôt au 455", is26([OUV, VT, OU("455100")]), RIEN);
verifie("impôt au 444 puis soldé par le 455", is26([OUV, VT, OU("444000"), ["OD", "20261231", [["444000", 20000], ["455100", -20000]]]]), RIEN);
verifie("impôt payé directement", is26([OUV, VT, OU("512000")]), ["Il est entièrement payé.", [["Déjà payé", 20000]], []]);
var OUV5 = an26([["101300", -45000], ["444000", -5000], ["512000", 50000]]);
verifie("impôt d'avant impayé", is26([OUV5, VT, OU("444000")]), ["Reste 20 000 € à payer en mai 2027. L’impôt de l’exercice précédent, 5 000 €, n’est pas encore payé.", [["Reste à payer", 20000]], [20000]]);
verifie("impôt d'avant payé, puis acomptes", is26([OUV5, VT, bq("0515", "444000", -5000), bq("0915", "444000", -8000), OU("444000")]), ["Reste 12 000 € à payer en mai 2027.", [["Déjà payé", 8000], ["Reste à payer", 12000]], [12000]]);
verifie("versement plus petit que l'impôt d'avant : non attribué", is26([OUV5, VT, bq("0515", "444000", -3000), OU("444000")]), RIEN);

// 23. Ce qui est vraiment payé à la banque : ni intérêts courus, ni intérêts de compte courant.
var sciIn = [an26([["101000", -1000], ["213100", 200000], ["164000", -150000], ["168840", -200], ["455100", -56800], ["512000", 8000]]), bq("0211", "706000", 24000), ["BQ", "20260610", [["164000", 9000], ["661100", 4300], ["168840", 200], ["512000", -13500]]], ["OD", "20261231", [["661500", 1000], ["455100", -1000]]], ["OD", "20261231", [["661100", 300], ["168840", -300]]]];
var eIn = ecran(un("intérêts courus", sciIn, { format: "SCI", tenue: "tresorerie" }), "emprunt");
verifie("SCI : payé à la banque", [eIn.echeance, eIn.total, eIn.phrase], [1350000, 1050000, "Vous avez payé 13 500 € à la banque : 9 000 € de dette remboursée et 4 500 € d’intérêts."]);
["GENERAL", "BIC", "BNC"].forEach(function (f) { var r = un("intérêts courus " + f, [OUV, VT, bq("0610", "164000", 20000), ["BQ", "20261210", [["164000", 9000], ["661100", 4500], ["512000", -13500]]], ["OD", "20261231", [["661100", 300], ["168840", -300]]]], { format: f, tenue: "tresorerie" }); verifie(f + " : intérêts courus hors de la dette remboursée", marches(r, f === "GENERAL" ? "banque" : "retraits-banque", /mprunt/), f === "GENERAL" ? [["Emprunté, moins remboursé", 11000]] : [["Emprunté", 20000], ["Emprunt remboursé", -9000]]); });

// 24. Subvention d'investissement, 25. mois civils, 26. capital et avances.
["GENERAL", "BIC", "SCI"].forEach(function (f) {
  var r = un("subvention " + f, [OUV, VT, ["OD", "20260301", [["441100", 30000], ["131000", -30000]]], bq("0401", "441100", 20000)], { format: f, tenue: "tresorerie" });
  verifie(f + " : subvention reçue", marches(r, f === "BIC" ? "retraits-banque" : "banque", /^(Subvention|Stocks|Payé)/), [["Subvention reçue", 20000]]);
});
// Quote-part reprise au résultat : reçue 20 000, reprise 1 200, seule la somme reçue passe en banque. Sans encaissement, aucune ligne.
["GENERAL", "BIC", "SCI"].forEach(function (f) { ["747000", "777000"].forEach(function (c) {
  var qp = ["OD", "20261231", [["139100", 1200], [c, -1200]]], e = f === "BIC" ? "retraits-banque" : "banque", o = { format: f, tenue: "tresorerie" };
  verifie(f + " : quote-part " + c, [[bq("0401", "131000", 20000), qp], [qp]].map(function (l) { return marches(un("quote-part " + f + c + l.length, [OUV, VT].concat(l), o), e, /^(Subvention|Stocks|Payé)/); }), [[["Subvention reçue", 20000]], []]);
}); });
// Mois comparés à ceux de l'année d'avant : mars 3 000 contre 5 000, mai 4 000 contre 1 500, juin − 200 contre 300.
var mv = function (an, l) { return l.map(function (x) { return ["BQ", an + x[0] + "15", [["706000", -x[1]], ["512000", x[1]]]]; }); }, m26 = pose("20260101", "20261231", [an26([["512000", 6800], ["101300", -6800]])].concat(mv("2026", [["03", 3000], ["05", 4000], ["06", -200]])));
var m25 = function (d) { return pose(d || "20250101", "20251231", mv("2025", [["03", 5000], ["05", 1500], ["06", 300]])); }, vm = function (r) { var e = ecran(r, "ventes"); return [e.parMoisAvant && e.parMoisAvant.map(function (v) { return v / 100; }), e.phrase]; };
verifie("mois comparés à l'année d'avant", vm(passe("mois comparés", [m26, m25()], { format: "BIC", tenue: "tresorerie" })), [[0, 0, 5000, 0, 1500, 300, 0, 0, 0, 0, 0, 0], "Plus forte hausse : mai, + 2 500 €. Plus forte baisse : mars, − 2 000 €."]);
verifie("année d'avant commencée en février : mois non comparés", vm(passe("mois non comparés", [m26, m25("20250201")], { format: "BIC", tenue: "tresorerie" }))[0], null);
var j20 = un("début le 20 janvier", [["BQ", "20260120", [["512000", 5000], ["101300", -5000]]]].concat([2, 11, 12].map(function (k) { return bq(("0" + k).slice(-2) + "15", "706000", k * 100); })), SO, "20260120");
verifie("du 20 janvier au 31 décembre : douze mois civils", [ecran(j20, "ventes").parMois.map(function (x) { return x / 100; }), j20.donnees.moisCivils, ecran(j20, "couverture").phrase], [[0, 200, 0, 0, 0, 0, 0, 0, 0, 0, 1100, 1200], { 2026: 12 }, "Du 20 janvier au 31 décembre."]);
var cap = [OUV, VT, bq("0401", "101300", 1000), bq("0401", "455100", 50000)];
verifie("société : capital et avances", marches(un("capital", cap), "banque", /associés/), [["Capital apporté par les associés", 1000], ["Avancé par les associés", 50000]]);
verifie("SCI : capital et avances", marches(un("capital SCI", cap, { format: "SCI", tenue: "tresorerie" }), "banque", /associés/), [["Capital apporté par les associés", 1000], ["Avancé par les associés", 50000]]);
// Intérêts et impôt portés au compte courant : rien n'est entré en banque, la somme est « laissée ».
["GENERAL", "SCI"].forEach(function (f) { verifie(f + " : intérêts portés au compte courant", marches(un("laissé " + f, [OUV, VT, ["OD", "20261231", [["661500", 1000], ["455100", -1000]]]], { format: f, tenue: "tresorerie" }), "banque", /associés/), [["Avancé ou laissé par les associés", 1000]]); });
verifie("société en perte : phrase", ecran(un("capital, perte", [OUV, bq("0201", "622600", -60000)].concat(cap.slice(2))), "banque").phrase, "Les associés ont apporté 1 000 € de capital et avancé 50 000 €. La banque baisse quand même.");

// 31 à 34.
var av = un("avoirs", [OUV, bq("0210", "707000", 10000), bq("0610", "609700", 1500)]);
verifie("achats négatifs", [ecran(av, "marge").phrase, ecran(av, "marge").calcul[1]], ["Marchandises, matières et sous-traitance ont rapporté 1 500 €.", ["+", "Achats", 150000]]);
verifie("réserve légale : les pertes d'avant comptent, le 1068 ne les efface pas", ecran(un("distribuable", [an26([["101000", -100000], ["106800", -60000], ["119000", 50000], ["512000", 110000]]), VT]), "decisions").cartes[0].distribuable, 10750000);
vrai("cotisations créditrices : pas d'alerte de rattrapage", !/rattrapage/.test(un("646 créditeur", [OUV, VT, bq("0501", "646000", 500)], { format: "BIC", tenue: "tresorerie" }).alertes.join()));
verifie("sans salaire ni taxe", [ecran(un("sans taxe", [OUV, VT]), "equipe").titre, ecran(un("frais seuls", HON), "equipe").titre], ["Il reste 100 000 €", "Les frais payés, il reste 95 000 €"]);
vrai("aucune égalité vide", !/(^|: )([\d ]+ €) = \2\.?$/.test(ecran(un("SCI sans emprunt", [OUV, VT], { format: "SCI", tenue: "tresorerie" }), "deux-resultats").mot));

// ---------- Textes juridiques, mention, comptes des écrans ----------
verifie("mention", ["GENERAL_benefice", "SCI_benefice", "BIC_benefice", "BNC_benefice"].map(function (c) { return [R[c].donnees.mention, P.calcule(X.exercices(c), reglages(c, { comptesApprouves: true })).donnees.mention]; }), [["Projet de comptes, non approuvés", "Comptes approuvés"], ["Projet de comptes, non approuvés", "Comptes approuvés"], ["Projet de comptes, à valider ensemble", "Comptes définitifs"], ["Projet de comptes, à valider ensemble", "Comptes définitifs"]]);
var fe = un("frais d'établissement", [an26([["101300", -50000], ["201000", 1000], ["512000", 49000]]), VT]); vrai("frais d'établissement : pas de versement proposé", /R\. 123-187/.test(fe.alertes.join()) && !/versement/.test(JSON.stringify(fe.propositions)) && /versement/.test(JSON.stringify(un("sans frais", [OUV, VT]).propositions)));
vrai("SNC : jamais la moitié du capital", !/moitié/i.test(JSON.stringify(P.calcule(GP, reglages("GENERAL_perte", { forme: "SNC", phraseCapital: true })))));
vrai("déficit de la SCI", /Hors intérêts d’emprunt.*10 700 €/.test(ecran(R.SCI_perte, "parts").mot));
verifie("comptes des écrans", [R.GENERAL_perte.comptesParEcran.paliers, R.SCI_perte.comptesParEcran.parts, R.GENERAL_perte.comptesParEcran.decisions.length > 0], [["6", "7"], ["6", "7"], true]);

console.log(echecs ? echecs + " échec(s) sur " + faits : "Présentation des comptes : " + faits + " contrôles, tout est juste.");
process.exit(echecs ? 1 : 0);
