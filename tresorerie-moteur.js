// Moteur de « Tableau de flux de trésorerie » : du résultat à la variation de trésorerie, à partir d'un seul exercice.
//
// Principe. Chaque écriture est équilibrée : ce qui entre en trésorerie est donc égal, au centime, au mouvement de tous les
// autres comptes. Pour un compte de bilan, l'effet sur la trésorerie est « crédits − débits » de la période, hors à-nouveaux
// et hors écritures de clôture. L'égalité est toujours vraie : elle prouve l'addition, pas le classement des comptes.
//
// Charges et produits sans mouvement d'argent (dotations, reprises, valeur nette des biens cédés, prix de cession, quote-part
// de subvention) : ils sont retirés du résultat, et leur contrepartie est neutralisée écriture par écriture. Dans une même
// écriture, dotation et amortissement s'annulent ; valeur brute, amortissements repris et valeur nette aussi. Ce qui reste
// sur un compte 2 est l'investissement ; ce qui reste ailleurs (une provision soldée par la banque) est « À classer ».
//
// Parts déplacées : une fraction d'un compte peut relever d'un autre poste que le reste (immobilisation facturée au 401, TVA
// d'une vente d'immobilisation, gain sur un placement). Elle est posée à part, seulement quand l'écriture le prouve.
// Phrases : elles partent au client. Elles disent un constat (une dette a augmenté), et ne parlent de banque que si chaque
// montant du poste vient d'une écriture de trésorerie (« q »).
//
//   var a = MoteurTresorerie.analyse(lignes, { sansAN, journalAN, cloture, format }) -> { refus } ou la base (petite, enregistrable)
//   var r = MoteurTresorerie.compose(a, { choix: { compte: poste }, vmp: vrai })     -> postes, trésorerie, recoupements, phrases
//
// Montants en centimes. Ne touche pas à la page : scripts/controle-tresorerie.js le lance avec node.
(function (racine) {
  "use strict";
  var F = typeof module !== "undefined" && module.exports ? require("./fec-moteur.js") : racine.MoteurFec;

  // Postes, dans l'ordre de la cascade. « nom » : mots du client ; « comptes » : numéros, pour le collaborateur.
  var POSTES = [
    { cle: "sans", nom: "Charges et produits sans mouvement d'argent", comptes: "68, 78, 654, 657 ou 675, 757 ou 775, 667, 767, 747 ou 777" },
    { cle: "clients", nom: "Clients", comptes: "41" },
    { cle: "stocks", nom: "Stocks", comptes: "3" },
    { cle: "fournisseurs", nom: "Fournisseurs", comptes: "40, sauf 404, 405 et 4084" },
    { cle: "tva", nom: "TVA", comptes: "445" },
    { cle: "is", nom: "Impôt sur les bénéfices", comptes: "444" },
    { cle: "social", nom: "Salaires, charges sociales et autres taxes", comptes: "42, 43, 442, 446 à 448" },
    { cle: "invest", nom: "Investissements", comptes: "20 à 24, 404, 405, 4084" },
    { cle: "cessions", nom: "Ventes d'immobilisations", comptes: "757 ou 775, 7671, 462" },
    { cle: "recus", nom: "Emprunts reçus", comptes: "16 et 17, sauf 165 et intérêts courus" },
    { cle: "rembourses", nom: "Emprunts remboursés", comptes: "16 et 17, sauf 165 et intérêts courus" },
    { cle: "depots", nom: "Dépôts et cautions", comptes: "165, 275" },
    { cle: "titres", nom: "Titres et prêts accordés", comptes: "26, 27, sauf 275" },
    { cle: "associes", nom: "Associés", comptes: "10, 11, 12, 45, 4423" },
    { cle: "placements", nom: "Placements", comptes: "50, 464, 465" },
    { cle: "autres", nom: "Autres décalages", comptes: "13, 441, 467, 468, 486, 487, 1688…" },
    { cle: "aclasser", nom: "À classer", comptes: "47, 52, 58 et écritures non reconnues" }
  ];
  var PAR_CLE = {}; POSTES.forEach(function (p) { PAR_CLE[p.cle] = p; });
  // Postes proposés pour déplacer un compte : les emprunts se partagent seuls entre reçus et remboursés.
  var CIBLES = [["clients"], ["stocks"], ["fournisseurs"], ["tva"], ["is"], ["social"], ["invest"], ["cessions"], ["emprunts", "Emprunts (reçus ou remboursés)"], ["depots"], ["titres"], ["associes"], ["placements"], ["autres"], ["aclasser"]]
    .map(function (x) { return { cle: x[0], nom: x[1] || PAR_CLE[x[0]].nom }; });
  var TRESORERIE = { cle: "tresorerie", nom: "Trésorerie" };
  function cibles(compte) { return /^5/.test(compte) ? [TRESORERIE].concat(CIBLES) : CIBLES; }

  function est(re) { return function (c) { return re.test(c); }; }
  var gestion = est(/^[67]/), brut = est(/^2(?![89])/), amort = est(/^2[89]/), calcule = est(/^(14|15|28|29|39|49|59)/);
  var capitaux = est(/^(10|11|12|45|4423)/);
  function euros(c) { return (c < 0 ? "−" : "") + Math.floor(Math.abs(c) / 100).toString().replace(/\B(?=(\d{3})+$)/g, "\u00a0") + "," + ("0" + Math.abs(c) % 100).slice(-2) + "\u00a0€"; }

  // Poste d'un compte de bilan, d'après son numéro. « interets » : le libellé parle d'intérêts courus.
  function poste(c, lib) {
    var t = String(lib || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), interets = /int(erets?|\.)? *cour|icne|interets? *(non *)?echus?/.test(t);
    if (/^(51|53|54)/.test(c)) return "tresorerie";
    if (/^(1688|1674)/.test(c) || /^(16[1-6]8|2678|2688|2768)/.test(c) && interets) return "autres";
    if (/^(165|275)/.test(c)) return "depots";
    if (/^(16|17|481)/.test(c)) return "emprunts";
    if (/^2[67]/.test(c)) return "titres";
    if (/^(10|11|12|45|4423)/.test(c)) return "associes";
    if (/^13/.test(c)) return "autres";
    if (/^(2(?![89])|404|405|4084)/.test(c)) return "invest";
    if (/^3(?!9)/.test(c)) return "stocks";
    if (/^40/.test(c)) return "fournisseurs";
    if (/^41/.test(c)) return "clients";
    if (/^445/.test(c)) return "tva";
    if (/^444/.test(c)) return "is";
    if (/^(42|43|442|446|447|448)/.test(c)) return "social";
    if (/^(441|449)/.test(c)) return "autres";
    if (/^462/.test(c)) return "cessions";
    if (/^(50|464|465)/.test(c)) return "placements";
    if (/^(46|476|477|486|487|488)/.test(c)) return "autres";
    return "aclasser";
  }

  // Écritures : même journal et même numéro. Une écriture qui ne s'équilibre pas seule (un numéro par ligne, pièce étalée)
  // est réunie avec les autres du même journal et du même jour, puis du même mois, puis avec tout le reste.
  function ecritures(lignes) {
    var niveaux = [F.cleEcriture, function (l) { return l.journal + "\u0001" + F.rang(l.date) + "\u0001" + l.piece; }, function (l) { return l.journal + "\u0001" + F.rang(l.date); }, function (l) { return l.journal + "\u0001" + (l.date.a * 100 + l.date.m); }, function () { return "reste"; }];
    var bonnes = [], reste = lignes;
    niveaux.forEach(function (cle, n) {
      var par = {}, ordre = [];
      reste.forEach(function (l) { var k = cle(l); if (!par[k]) { par[k] = []; ordre.push(k); } par[k].push(l); });
      reste = [];
      ordre.forEach(function (k) {
        var s = par[k].reduce(function (t, l) { return t + l.debit - l.credit; }, 0);
        if (s === 0 || n === niveaux.length - 1) { par[k].niveau = n; bonnes.push(par[k]); } else par[k].forEach(function (l) { reste.push(l); });
      });
    });
    return bonnes;
  }

  // Sépare les à-nouveaux. Le code ou le nom du journal passe avant le libellé : « Affectation en report à nouveau » est un
  // mouvement de l'exercice, pas une ouverture.
  function separeAN(lignes, journalAN) {
    var min = Infinity; lignes.forEach(function (l) { min = Math.min(min, F.rang(l.date)); });
    var duJournal = function (l) { return journalAN ? l.journal === journalAN : F.estAN({ journal: l.journal, journalLib: l.journalLib, libelle: "" }); };
    var parJournal = lignes.some(duJournal), par = {}, ordre = [];
    lignes.forEach(function (l) {
      var k = F.cleEcriture(l) + (duJournal(l) ? "\u0001" + F.rang(l.date) : "");
      if (!par[k]) { par[k] = { l: [], an: false, gestion: false, bilan: false, affectation: true, date: F.rang(l.date) }; ordre.push(k); }
      var e = par[k]; e.l.push(l);
      if (parJournal ? duJournal(l) : F.rang(l.date) === min && F.estAN(l)) e.an = true;
      if (gestion(l.compte)) e.gestion = true;
      if (/^[15]/.test(l.compte)) e.bilan = true;
      if (!/^(10|11|12|455|457|4423)/.test(l.compte)) e.affectation = false;
    });
    var r = { an: [], mouvements: [], melees: 0, hors: 0, min: min }, premier = Infinity;
    ordre.forEach(function (k) { if (par[k].an) premier = Math.min(premier, par[k].date); });
    ordre.forEach(function (k) {
      var e = par[k], dedans = e.an;
      if (dedans && e.gestion) { if (e.bilan) r.melees++; else r.hors++; dedans = false; }
      if (dedans && e.affectation && (e.date > premier || !parJournal)) dedans = false;
      e.l.forEach(function (l) { (dedans ? r.an : r.mouvements).push(l); });
    });
    // Aucun à-nouveau reconnu : journaux qui en ont la forme (tout au premier jour, bilan seul, avec de la trésorerie).
    r.candidats = [];
    if (!r.an.length && !r.melees) {
      var j = {};
      lignes.forEach(function (l) { var x = j[l.journal] = j[l.journal] || { nom: l.journalLib, ok: true, t: false, b: false }; if (F.rang(l.date) !== min || gestion(l.compte)) x.ok = false; if (/^5/.test(l.compte)) x.t = true; if (/^[12]/.test(l.compte)) x.b = true; });
      Object.keys(j).forEach(function (k) { if (j[k].ok && j[k].t && j[k].b) r.candidats.push({ code: k, nom: j[k].nom }); });
    }
    return r;
  }

  function refus(code, titre, texte, plus) { return Object.assign({ refus: code, titre: titre, texte: texte }, plus || {}); }
  function somme(l) { return l.reduce(function (t, x) { return t + x.debit - x.credit; }, 0); }

  function analyse(lignes, o) {
    o = o || {};
    lignes = lignes.filter(function (l) { return l.debit || l.credit; });
    if (!lignes.length) return refus("vide", "Aucune écriture", "Le fichier ne contient aucun montant.");
    var alertes = [], clo = F.ecrituresCloture(lignes), utiles = F.sansCloture(lignes, clo);
    var fin = 0; lignes.forEach(function (l) { fin = Math.max(fin, F.rang(l.date)); });
    var s = separeAN(utiles, o.journalAN), min = s.min;
    var ecartMois = (Math.floor(fin / 10000) - Math.floor(min / 10000)) * 12 + Math.floor(fin / 100) % 100 - Math.floor(min / 100) % 100;
    var ouvertures = {}; s.an.forEach(function (l) { ouvertures[l.date.a] = true; });
    if (ecartMois >= 24 || Object.keys(ouvertures).length > 1) return refus("plusieurs", "Plusieurs exercices dans le même fichier", "Ouvrez un seul exercice à la fois : le résultat et la trésorerie doivent porter sur la même période.");
    if (s.melees) return refus("melees", "À-nouveaux mêlés à des charges ou à des produits", "Une même écriture du journal d'à-nouveaux porte des soldes d'ouverture et des comptes 6 ou 7. L'ouverture ne peut pas être séparée des mouvements. Numérotez ces écritures à part, puis exportez le FEC à nouveau.");
    var g = {}, auMoins = false;
    s.mouvements.forEach(function (l) { if (gestion(l.compte)) { g[l.compte] = (g[l.compte] || 0) + l.credit - l.debit; auMoins = true; } });
    if (!auMoins) return refus("sansResultat", "Aucune charge ni aucun produit", "Le fichier ne contient pas de compte 6 ou 7 : il n'y a pas de résultat à expliquer.");
    if (Object.keys(g).every(function (c) { return !g[c]; })) return refus("cloture", "Comptes de charges et de produits déjà soldés", "L'écriture de clôture a remis les comptes 6 et 7 à zéro, et elle n'a pas pu être isolée. Exportez le FEC avant la clôture, ou avec un numéro par écriture.");
    var ecart = somme(s.mouvements), ecartAN = somme(s.an);
    if (ecart || ecartAN) return refus("desequilibre", "Écritures déséquilibrées", "L'écart entre débits et crédits est de " + euros(Math.abs(ecart || ecartAN)) + (ecart ? " sur les mouvements" : " sur les à-nouveaux") + ". Le passage du résultat à la banque serait faux de ce montant. Corrigez les écritures, puis exportez le FEC à nouveau.");
    if (!s.an.length && !o.sansAN) return refus("sansAN", "Pas d'à-nouveaux dans ce fichier", "Les soldes d'ouverture sont absents, ou leur journal n'est pas reconnu. S'il s'agit d'un premier exercice ou d'une tenue en recettes et dépenses sans report, vous pouvez continuer : seule la variation sera donnée, sans le solde de départ.", { candidats: s.candidats });
    var soldes = {}, mouv = {}, noms = {};
    utiles.forEach(function (l) { if (!gestion(l.compte)) soldes[l.compte] = (soldes[l.compte] || 0) + l.debit - l.credit; });
    if (Object.keys(soldes).every(function (c) { return !soldes[c]; }) && !Object.keys(g).every(function (c) { return !g[c]; }) ) return refus("cloture", "Comptes de bilan déjà soldés", "L'écriture de clôture du bilan a remis tous les comptes à zéro, et elle n'a pas pu être isolée. Exportez le FEC avant la clôture.");

    // ---------- Comptes : ouverture, débits et crédits de la période ----------
    function compte(l) { var x = mouv[l.compte]; if (!x) x = mouv[l.compte] = { c: l.compte, lib: "", an: 0, d: 0, k: 0, v: 0, q: 0, r: 0, b: 0, qr: 0, qb: 0 }; if (!x.lib && l.compteLib) x.lib = l.compteLib; return x; }
    s.an.forEach(function (l) { compte(l).an += l.debit - l.credit; });
    s.mouvements.forEach(function (l) { var x = compte(l); x.d += l.debit; x.k += l.credit; });
    Object.keys(mouv).forEach(function (c) { noms[c] = mouv[c].lib; });
    // Comptes hors bilan (8, 9, 0) équilibrés entre eux : sans effet, écartés.
    var horsBilan = Object.keys(mouv).filter(function (c) { return /^[089]/.test(c); });
    var ignores = horsBilan.length && horsBilan.reduce(function (t, c) { return t + mouv[c].k - mouv[c].d; }, 0) === 0;

    // ---------- Écriture par écriture ----------
    var sans = {}, unites = ecritures(s.mouvements), K = { brutSorti: 0, amortSortis: 0, vnc: 0, prix: 0, prixClient: 0, tvaCession: 0, tvaDoute: 0, pertes: 0, pertesDoute: 0, perteMixte: 0, tvaPerte: 0, tvaDate: 0, tvaPayee: 0, inverses: 0, cessionCompte: 0, autres757: 0, immo401: 0, immoDoute: 0, immoDouteNb: 0, votes: 0, payes: 0, an457: 0, directs: 0, directsNb: 0, capitaux: 0, capitauxNb: 0 };
    var sorties = {}, parts = {}, tiers401 = {}, signes = {};
    function plat(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
    unites.forEach(function (u) {
      u.banque = u.niveau < 4 && u.some(function (l) { return /^5[134]/.test(l.compte); });
      if (u.some(function (l) { return brut(l.compte) && l.credit; }) && u.some(function (l) { return amort(l.compte) && l.debit || /^(657|675|6671)/.test(l.compte); })) u.forEach(function (l) { sorties[F.rang(l.date)] = true; });
      u.forEach(function (l) { if (poste(l.compte) === "fournisseurs") (tiers401[l.compte + "|" + l.aux] = tiers401[l.compte + "|" + l.aux] || []).push({ l: l, u: u }); });
    });
    var ouvert401 = {}; s.an.forEach(function (l) { var k = l.compte + "|" + l.aux; ouvert401[k] = (ouvert401[k] || 0) + l.credit - l.debit; });
    var cessionDansExo = Object.keys(sorties).length > 0;
    // Pose une fraction d'un compte dans un autre poste. « q » : sa part passée par une écriture de trésorerie.
    function part(c, vers, montant, nature, q, plus) {
      var k = c + "|" + vers + "|" + nature, x = parts[k] = parts[k] || Object.assign({ c: c, lib: nature, p: vers, v: 0, q: 0 }, plus);
      x.v += montant; x.q += q;
    }
    function deplace(c, vers, montant, nature, banque) { mouv[c].v -= montant; if (banque) mouv[c].q -= montant; part(c, vers, montant, nature, banque ? montant : 0); }
    // Facture (sens 1) ou avoir (sens -1) d'immobilisation au 401 : compte, auxiliaire, montant au 401 et part de l'immobilisation.
    function immo401(u, sens) {
      if (u.niveau > 2) return null;
      var v = {}; u.forEach(function (l) { v[l.compte] = (v[l.compte] || 0) + sens * (l.credit - l.debit); });
      var T = Object.keys(v), a = function (re) { return T.some(function (c) { return re.test(c); }); };
      if (sens < 0 && a(/^(28|29|657|675|68|462)/)) return null;   // une sortie, pas un avoir
      var biens = T.filter(function (c) { return brut(c) && poste(c, noms[c]) === "invest" && v[c]; }), four = T.filter(function (c) { return poste(c, noms[c]) === "fournisseurs" && v[c] > 0; }).sort(function (x, y) { return v[y] - v[x]; })[0];
      if (!four || !biens.length || biens.some(function (c) { return v[c] > 0; })) return null;
      var debits = function (re) { return -T.filter(function (c) { return re.test(c) && v[c] < 0; }).reduce(function (t, c) { return t + v[c]; }, 0); };
      var L = u.filter(function (l) { return l.compte === four && (sens > 0 ? l.credit : l.debit); });
      return { u: u, four: four, cle: four + "|" + L[0].aux, seul: L.every(function (l) { return l.aux === L[0].aux; }), lettre: L[0].lettrage, montant: v[four], avoir: 0, avoirs: [],
               du: Math.min(v[four], -biens.reduce(function (t, c) { return t + v[c]; }, 0) + debits(a(/^6/) || a(/^44562/) ? /^44562/ : /^445/)) };
    }
    // Un avoir réduit la facture de même lettrage, sinon la seule facture d'immobilisation du fournisseur qui puisse le porter.
    var factures = [];
    unites.forEach(function (u) { var f = immo401(u, 1); if (f) { factures.push(f); u.facture = f; } });
    unites.forEach(function (u) {
      var x = factures.length ? immo401(u, -1) : null; if (!x) return;
      var c = factures.filter(function (f) { return f.cle === x.cle && f.montant - f.avoir >= x.montant && f.du >= x.du; }), l = c.filter(function (f) { return x.lettre && f.lettre === x.lettre; });
      var f = l.length === 1 ? l[0] : c.length === 1 ? c[0] : null;
      if (f) { f.avoir += x.montant; f.du -= x.du; f.avoirs.push(u); }
    });
    // Ce qui a été réglé par la banque sur une facture au 401 : un montant ; « soldee » si elle est éteinte sans que la banque
    // l'explique seule ; null si les écritures ne le disent pas.
    function regle(f) {
      var L = tiers401[f.cle], autres = L.filter(function (x) { return x.u !== f.u && f.avoirs.indexOf(x.u) < 0; }), debits = autres.filter(function (x) { return x.l.debit; }), facture = f.montant - f.avoir, avant = ouvert401[f.cle] || 0;
      var banque = function (l) { return l.every(function (x) { return !x.l.debit || x.u.banque; }); }, total = function (l) { return l.reduce(function (t, x) { return t + x.l.debit - x.l.credit; }, 0); };
      if (!debits.length || !facture) return 0;
      if (f.lettre) {
        var m = autres.filter(function (x) { return x.l.lettrage === f.lettre; });
        if (m.length && banque(m) && (m.every(function (x) { return x.l.debit; }) || total(m) === facture)) return Math.min(f.du, total(m) === facture ? f.du : total(m));
        if (m.length && total(m) === facture) return "soldee";
      } else if (debits.every(function (x) { return x.l.lettrage; })) return 0;
      // Compte collectif sans auxiliaire, avec des dettes d'ouverture : un montant égal peut payer un autre fournisseur.
      if (/\|$/.test(f.cle) && avant) return null;
      var exact = debits.filter(function (x) { return x.l.debit === facture && x.u.banque && F.rang(x.l.date) >= F.rang(f.u[0].date); });
      if (exact.length === 1 && !autres.some(function (x) { return x.l.credit === facture; }) && avant !== facture) return f.du;
      if (total(L) === avant) return banque(autres) ? f.du : "soldee";
      return null;
    }
    unites.forEach(function (u) {
      var a = function (re) { return u.some(function (l) { return re.test(l.compte); }); };
      var immo = a(/^2/), v = {}, groupe = {}, touche = [], q = u.banque;
      u.forEach(function (l) { if (v[l.compte] === undefined) { v[l.compte] = 0; touche.push(l.compte); } v[l.compte] += l.credit - l.debit; });
      // Créance irrécouvrable : la perte et la baisse du compte client s'annulent, TVA comprise si l'écriture ne porte rien d'autre.
      var perte = touche.filter(function (c) { return /^654/.test(c); }), pertes = -perte.reduce(function (t, c) { return t + v[c]; }, 0), seule = false, client = null;
      if (perte.length && u.niveau < 4) {
        client = touche.filter(function (c) { return /^41(?!9)/.test(c); }).sort(function (x, y) { return v[y] - v[x]; })[0];
        var fisc = -touche.reduce(function (t, c) { return t + (/^445/.test(c) ? v[c] : 0); }, 0);
        seule = client && touche.every(function (c) { return /^(654|41|49|68|78|445)/.test(c); });
        // Perte et encaissement dans une même écriture : la TVA au débit est celle de la perte, si rien d'autre n'y figure.
        var avecBanque = !seule && client && fisc > 0 && fisc <= Math.round(pertes * 0.2) + 1 && touche.every(function (c) { return /^(654|41|445|5[134])/.test(c); }) && v[client] >= pertes + fisc;
        if (!seule && !(client && pertes > 0 && v[client] >= pertes)) client = null;
        if (client) K.pertes += pertes; else K.pertesDoute += pertes;
        if (client && !seule && !avecBanque && fisc) K.perteMixte++;
        if (client && fisc && (seule || avecBanque)) { K.tvaPerte += fisc; K.tvaDate = Math.min(K.tvaDate || Infinity, F.rang(u[0].date)); }
      }
      // Comptes de résultat sans mouvement d'argent. 657, 747 et 757 ont eu d'autres emplois : l'écriture doit le confirmer.
      var calc = function (c) { return /^(68|78|675|6671|777)/.test(c) || /^657/.test(c) && immo || /^747/.test(c) && a(/^139/) || client && /^654/.test(c); };
      var prix = function (c) {
        if (/^(775|7671)/.test(c)) return true;
        if (!/^757/.test(c)) return false;
        var l = u.filter(function (x) { return x.compte === c; }), t = plat(noms[c] + " " + l.map(function (x) { return x.libelle; }).join(" "));
        if (/quote|\bgie\b|commun|redevance|brevet/.test(t)) return false;
        return a(/^462/) || u.some(function (x) { return brut(x.compte) && x.credit; }) || cessionDansExo && (/cession|cede|vente|vendu/.test(t) || l.every(function (x) { return sorties[F.rang(x.date)]; }));
      };
      touche.forEach(function (c) {
        if (/^757/.test(c) && !prix(c)) K.autres757 += v[c];
        if (calc(c) || prix(c)) {
          var x = sans[c] = sans[c] || { c: c, lib: noms[c], d: 0, k: 0, m: 0 };
          u.forEach(function (l) { if (l.compte === c) { x.d += l.debit; x.k += l.credit; } });
          x.m -= v[c];
        }
        if (prix(c)) { mouv[c].v += v[c]; if (q) mouv[c].q += v[c]; mouv[c].p = "cessions"; K.prix += v[c]; }
        else if (seule && /^(654|41|445)/.test(c) || calc(c) && !(client && /^654/.test(c)) || calcule(c) || brut(c) && /^(invest|titres|depots)$/.test(poste(c, noms[c])) || /^(13|169|481)/.test(c)) groupe[c] = v[c];
      });
      var cles = Object.keys(groupe), g = cles.reduce(function (t, c) { return t + groupe[c]; }, 0);
      var porte = function (re) { return cles.filter(function (c) { return re.test(c) && !calc(c); }); };
      // Ce qui ne s'annule pas revient au compte qui en est la cause : l'immobilisation, puis la subvention, l'emprunt, la provision.
      var garde = [], reel = {};
      if (g) {
        garde = [/^2(?![89])/, /^13[0-8]/, /^(169|481)/, /./].map(porte).filter(function (l) { return l.length; })[0] || cles.slice();
        var propre = garde.reduce(function (t, c) { return t + groupe[c]; }, 0);
        garde.sort(function (x, y) { return Math.abs(groupe[y]) - Math.abs(groupe[x]) || (x < y ? -1 : 1); });
        garde.forEach(function (c, i) { reel[c] = groupe[c] + (i ? 0 : g - propre); });
        garde.forEach(function (c) { if (gestion(c)) mouv[c].p = "aclasser"; });
      }
      touche.forEach(function (c) { if (groupe[c] === undefined && !gestion(c)) reel[c] = v[c]; });
      if (client && !seule) reel[client] -= pertes + (avecBanque ? fisc : 0);
      if (client && avecBanque) touche.forEach(function (c) { if (/^445/.test(c)) reel[c] = 0; });
      Object.keys(reel).forEach(function (c) { mouv[c].v += reel[c]; if (q) mouv[c].q += reel[c]; });

      // Emprunts. Avec la banque : ligne à ligne, un déblocage et une échéance réunis dans une écriture mensuelle restent
      // séparés ; une écriture contre-passée annule la première. Sans la banque : en net, un virement de compte à compte s'annule.
      var dette = Object.keys(reel).filter(function (c) { return poste(c, noms[c]) === "emprunts"; });
      if (dette.length) {
        var cote = function (c, m, recu) { var x = mouv[c]; if (recu) { x.r += m; if (q) x.qr += m; } else { x.b += m; if (q) x.qb += m; } };
        if (!q) { var net = dette.reduce(function (t, c) { return t + reel[c]; }, 0); dette.forEach(function (c) { cote(c, reel[c], net > 0); }); }
        else {
          // Contre-passation : l'image inverse d'une écriture entière, banque comprise, et un indice (libellé, même pièce).
          var signe = function (n) { return touche.filter(function (c) { return v[c]; }).sort().map(function (c) { return c + ":" + n * v[c]; }).join(";"); };
          var indice = function (l) { return l.some(function (x) { return /contre.?pass|annul|extourn|erreur|rejet/.test(plat(x.libelle)); }); }, piece = u[0].piece;
          var images = signes[signe(-1)] || [], choisie = images.filter(function (x) { return piece && x[0].piece === piece; })[0] || images.filter(function (x) { return indice(u) || indice(x); }).pop(), inverse = !!choisie;
          if (inverse) images.splice(images.indexOf(choisie), 1); else { if (images.length) K.inverses++; (signes[signe(1)] = signes[signe(1)] || []).push(u); }
          var L = u.filter(function (l) { return dette.indexOf(l.compte) >= 0; }), pris = [];
          L.forEach(function (l, i) { if (l.credit && !pris[i]) L.some(function (m, j) { if (pris[j] || m.debit !== l.credit || m.compte !== l.compte || !indice([l, m])) return false; pris[i] = pris[j] = true; cote(l.compte, l.credit, inverse); cote(m.compte, -m.debit, inverse); return true; }); });
          L.forEach(function (l, i) { if (!pris[i]) cote(l.compte, l.credit - l.debit, l.credit > l.debit !== inverse); });
          dette.forEach(function (c) { var reste = reel[c] - v[c]; if (reste) cote(c, reste, reel[c] > 0); });
        }
      }

      // Gain ou perte sur un placement ou un titre : le produit de la vente est le coût plus le gain.
      var titre = a(/^50/) ? "placements" : a(/^2[67]/) ? "titres" : "";
      if (titre && u.niveau < 3) touche.forEach(function (c) {
        if (!/^[67]67/.test(c) || /^[67]671/.test(c) || !v[c]) return;
        var k = c + titre, x = sans[k] = sans[k] || { c: c, lib: noms[c], d: 0, k: 0, m: 0, vmp: titre === "placements" };
        u.forEach(function (l) { if (l.compte === c) { x.d += l.debit; x.k += l.credit; } }); x.m -= v[c];
        part(c, titre, v[c], v[c] > 0 ? "Gain sur la vente" : "Perte sur la vente", q ? v[c] : 0, { vmp: titre === "placements" });
      });

      // TVA d'une vente d'immobilisation : elle suit le prix, toutes taxes comprises, tant que rien d'autre n'est vendu dans l'écriture.
      if (touche.some(prix)) {
        var tva = touche.filter(function (c) { return /^445/.test(c) && v[c] > 0; }), seul = u.niveau < 3 && !touche.some(function (c) { return /^7/.test(c) && !prix(c) && !calc(c); });
        if (a(/^41/)) K.prixClient += touche.filter(prix).reduce(function (t, c) { return t + v[c]; }, 0);
        else if (tva.length && seul) tva.forEach(function (c) { deplace(c, "cessions", v[c], "TVA sur la vente d'immobilisations", q); K.tvaCession += v[c]; K.tvaDate = Math.min(K.tvaDate || Infinity, F.rang(u[0].date)); });
        else if (tva.length) K.tvaDoute++;
      }

      // Prix d'une vente porté au compte d'un associé ou de l'exploitant.
      if (!q && u.niveau < 3 && (touche.some(prix) || a(/^462/)) && touche.every(function (c) { return /^(45|108|462|445|2|657|675)/.test(c) || prix(c); })) K.cessionCompte -= touche.reduce(function (t, c) { return t + (/^(45|108)/.test(c) ? v[c] : 0); }, 0);

      // Immobilisation facturée au 401 : la part de la facture et son règlement, s'il est prouvé, suivent l'investissement.
      if (u.facture) {
        var f401 = u.facture, paye = f401.seul ? regle(f401) : null;
        if (paye === null) { K.immoDoute += f401.du; K.immoDouteNb++; }
        else if (paye !== "soldee" && f401.du) { K.immo401 += f401.du; deplace(f401.four, "invest", f401.du, "Factures d'immobilisations au compte fournisseur", false); if (paye) deplace(f401.four, "invest", -paye, "Règlement de ces factures", true); }
      }
      if (q && touche.some(function (c) { return /^445(?!6)/.test(c) && v[c] < 0; }) && !(client && touche.some(function (c) { return /^654/.test(c); }))) K.tvaPayee = Math.max(K.tvaPayee, F.rang(u[0].date));

      // ---------- Montants des recoupements, lus dans les comptes ----------
      var valeurNette = a(/^(675|6671)/) || a(/^657/) && immo, reprise = u.some(function (l) { return amort(l.compte) && l.debit; }), sortie = u.some(function (l) { return brut(l.compte) && l.credit; });
      var tresor = a(/^5[0134]/);
      u.forEach(function (l) {
        if (brut(l.compte) && l.credit && (valeurNette || reprise)) K.brutSorti += l.credit;
        if (amort(l.compte) && l.debit && (sortie || valeurNette)) K.amortSortis += l.debit;
        if (/^(675|6671)/.test(l.compte) || /^657/.test(l.compte) && immo) K.vnc += l.debit - l.credit;
        if (/^457/.test(l.compte) && a(/^1[012]/)) K.votes += l.credit - l.debit;
        else if (/^457/.test(l.compte)) K.payes += l.debit - l.credit;
      });
      // Achat financé sans passer par la banque : compté dans les investissements et dans l'autre poste à la fois.
      var achat = -touche.filter(brut).reduce(function (t, c) { return t + v[c]; }, 0), apport = touche.filter(function (c) { return /^(10|16|17|45)/.test(c) && v[c] > 0; }).reduce(function (t, c) { return t + v[c]; }, 0);
      if (achat > 0 && apport > 0 && !tresor && !a(/^40/)) { K.directs += Math.min(achat, apport); K.directsNb++; }
      if (a(/^1(0[4-7]|1|2)/) && !a(/^5[0134]/) && touche.some(function (c) { return !capitaux(c); })) { K.capitauxNb++; K.capitaux += Math.abs(touche.filter(capitaux).reduce(function (t, c) { return t + v[c]; }, 0)); }
    });

    // ---------- Mise en forme ----------
    var liste = Object.keys(mouv).sort().map(function (c) { return mouv[c]; }).filter(function (x) { return !(ignores && /^[089]/.test(x.c)); });
    var produits = 0, charges = 0; liste.forEach(function (x) { if (/^7/.test(x.c)) produits += x.k - x.d; else if (/^6/.test(x.c)) charges += x.d - x.k; });
    var resultat = produits - charges;
    var tot = function (re, f) { return liste.filter(function (x) { return re.test(x.c); }).reduce(function (t, x) { return t + f(x); }, 0); };
    var net = function (x) { return x.k - x.d; };
    K.dotations = -tot(/^(68|78)/, net);
    K.calcules = tot(/^(14|15|28|29|39|49|59)/, net);
    K.etalement = -tot(/^(686[12]|7861|7862)/, net);
    K.an457 = -tot(/^457/, function (x) { return x.an; });
    K.fin457 = K.an457 + tot(/^457/, net);
    K.an12 = -tot(/^12/, function (x) { return x.an; }); K.mv12 = tot(/^12/, net);
    K.virements = tot(/^58/, function (x) { return x.an + x.d - x.k; });
    var a45 = liste.some(function (x) { return /^45/.test(x.c) && (x.d || x.k || x.an); }), a108 = liste.some(function (x) { return /^108/.test(x.c) && (x.d || x.k); });
    var tiers = liste.some(function (x) { return /^4[01]/.test(x.c) && (x.d || x.k || x.an); });

    if (clo.ecritures) alertes.push((clo.ecritures > 1 ? clo.ecritures + " écritures de clôture ont été mises" : "Une écriture de clôture a été mise") + " de côté : elle" + (clo.ecritures > 1 ? "s soldent" : " solde") + " les comptes sans mouvement d'argent.");
    if (!s.an.length) alertes.push("Pas d'à-nouveaux : seule la variation de trésorerie est donnée. Le solde de départ et celui d'arrivée sont à lire sur les relevés. Si un journal d'ouverture existe sous un autre nom, ses soldes sont comptés à tort comme des mouvements.");
    if (s.hors) alertes.push("Le journal d'à-nouveaux porte " + (s.hors > 1 ? s.hors + " écritures" : "une écriture") + " avec des comptes 6 ou 7 (extournes) : comptées comme des mouvements de la période.");
    if (o.format === "montantsens" || !tiers) alertes.push("Aucun compte client ni fournisseur mouvementé, ou FEC en recettes et dépenses : le résultat suit déjà les encaissements et les paiements. L'écart avec la banque vient alors surtout des amortissements, des investissements, des emprunts et des prélèvements.");
    if (K.immoDouteNb) alertes.push((K.immoDouteNb > 1 ? "Des immobilisations sont facturées" : "Une immobilisation est facturée") + " au compte fournisseur (401), sans que " + (K.immoDouteNb > 1 ? "leur" : "son") + " règlement soit prouvé par le lettrage ou les montants : " + euros(K.immoDoute) + ". La dette est restée dans « Fournisseurs ». Lettrez le compte, ou passez la facture au 404.");
    if (K.inverses) alertes.push((K.inverses > 1 ? K.inverses + " écritures d'emprunt sont l'inverse exact d'une autre" : "Une écriture d'emprunt est l'inverse exact d'une autre") + ", sans libellé ni pièce qui montre une annulation : les deux mouvements sont comptés. S'il s'agit d'une contre-passation, les emprunts reçus et remboursés sont trop élevés du même montant.");
    if (K.prixClient) alertes.push("Un prix de vente d'immobilisation est passé par un compte client (41) au lieu du 462 : " + euros(K.prixClient) + ". Ce qui reste à encaisser est compté dans « Clients ».");
    if (K.tvaDoute) alertes.push("La TVA d'une vente d'immobilisation n'a pas pu être séparée : elle est restée dans « TVA ».");
    if (K.pertesDoute) alertes.push("Une perte sur créance (654) n'a pas de compte client en face : " + euros(K.pertesDoute) + ". Elle est restée dans le résultat.");
    if (K.autres757 && cessionDansExo) alertes.push("Des produits au compte 757 ne sont rattachés à aucune vente d'immobilisation : " + euros(K.autres757) + ". Ils sont restés dans le résultat. S'il s'agit d'un prix de vente, passez-le par le 462.");
    if (K.directsNb) alertes.push("Achat d'immobilisation financé sans passer par la banque (emprunt, apport ou compte courant) : " + euros(K.directs) + ". Le montant est compté en moins dans « Investissements payés » et en plus dans le poste du financement. L'effet total est nul.");
    if (K.capitauxNb) alertes.push("Écriture passée directement en capitaux propres (comptes 104 à 107, 11 ou 12) avec un compte qui n'est pas un compte d'associé : " + euros(K.capitaux) + ". Vérifiez que « Associés » est le bon poste.");
    if (K.an12 && K.an12 + K.mv12) alertes.push("Le résultat précédent (" + euros(K.an12) + ") n'est pas entièrement affecté : le compte 12 garde " + euros(Math.abs(K.an12 + K.mv12)) + ". Sans effet sur la trésorerie.");
    var cloture = o.cloture ? F.rang(o.cloture) : 0, borne = fin;
    if (cloture && cloture > fin) { if (Math.floor(cloture / 100) === Math.floor(fin / 100)) borne = cloture; else alertes.push("Le FEC s'arrête au " + dateRang(fin) + ", avant la clôture du " + dateRang(cloture) + " : le passage porte sur cette période seulement."); }
    if (cloture && fin > cloture) alertes.push("Des écritures sont datées après la clôture du " + dateRang(cloture) + " : elles sont comptées.");
    return {
      debut: min, fin: borne, resultat: resultat, produits: produits, charges: charges, sansAN: !s.an.length, exploitant: a108 && !a45, K: K, alertes: alertes,
      sans: Object.keys(sans).sort().map(function (c) { return sans[c]; }).filter(function (x) { return x.d || x.k; }),
      parts: Object.keys(parts).sort().map(function (k) { return parts[k]; }).filter(function (x) { return x.v || x.q; }),
      comptes: liste.filter(function (x) { return x.v || x.r || x.b || !gestion(x.c) && (x.d || x.k || x.an); }).map(function (x) { return { c: x.c, lib: x.lib, an: x.an, d: x.d, k: x.k, v: x.v, q: x.q, r: x.r, b: x.b, qr: x.qr, qb: x.qb, p: x.p || (calcule(x.c) ? "aclasser" : poste(x.c, x.lib)) }; })
    };
  }
  function dateRang(r) { return ("0" + r % 100).slice(-2) + "/" + ("0" + Math.floor(r / 100) % 100).slice(-2) + "/" + Math.floor(r / 10000); }

  // ---------- Passage ----------
  function compose(base, o) {
    o = o || {};
    var choix = o.choix || {}, postes = POSTES.map(function (p) { return { cle: p.cle, nom: p.cle === "associes" && base.exploitant ? "Exploitant : apports et prélèvements" : p.nom, comptes: p.comptes, montant: 0, q: 0, an: 0, lignes: [] }; }), par = {};
    postes.forEach(function (p) { par[p.cle] = p; });
    var T = { ouverture: 0, variation: 0, cloture: 0, comptes: [] };
    function pose(cle, x, m, plus) { par[cle].montant += m; par[cle].q += plus.q || 0; par[cle].lignes.push(Object.assign({ c: x.c, lib: x.lib, d: x.d, k: x.k, m: m }, plus)); }
    base.sans.forEach(function (x) { if (!(o.vmp && x.vmp)) pose("sans", x, x.m, { fixe: true, charge: true, neutre: 0 }); });
    (base.parts || []).forEach(function (x) { if (!(o.vmp && x.vmp)) pose(x.p, { c: x.c, lib: x.lib, d: 0, k: 0 }, x.v, { fixe: true, nature: true, neutre: x.v, q: x.q }); });
    base.comptes.forEach(function (x) {
      var fixe = gestion(x.c) && x.p === "cessions", p = x.p;
      if (o.vmp && /^50/.test(x.c)) p = "tresorerie";
      var origine = p;
      if (!fixe && choix[x.c] && cibles(x.c).some(function (y) { return y.cle === choix[x.c]; })) p = choix[x.c];
      if (p === "tresorerie") {
        var mv = x.d - x.k;
        T.comptes.push({ c: x.c, lib: x.lib, an: x.an, d: x.d, k: x.k, m: mv, fin: x.an + mv, deplace: p !== x.p });
        T.ouverture += x.an; T.variation += mv; return;
      }
      if (p !== "emprunts") par[p].an += x.an;
      if (p === "emprunts" && !x.r && !x.b && x.v) { if (x.v > 0) x = Object.assign({}, x, { r: x.v, qr: x.q }); else x = Object.assign({}, x, { b: x.v, qb: x.q }); }
      if (p === "emprunts" ? !x.r && !x.b : !x.v) { if (p !== "emprunts") par[p].q += x.q || 0; return; }   // dividendes votés puis payés : solde nul, mais passage en banque
      var plus = { fixe: fixe, neutre: x.v - (x.k - x.d), deplace: p !== origine, choix: p, origine: origine, q: x.q };
      if (p === "emprunts") {
        if (x.r) pose("recus", x, x.r, Object.assign({ part: x.b ? "r" : "" }, plus, { q: x.qr }));
        if (x.b) pose("rembourses", x, x.b, Object.assign({ part: x.r ? "b" : "" }, plus, { q: x.qb }));
      } else pose(p, x, x.v, plus);
    });
    T.cloture = T.ouverture + T.variation;
    var total = base.resultat + postes.reduce(function (t, p) { return t + p.montant; }, 0);
    var r = { debut: base.debut, fin: base.fin, periode: "du " + dateRang(base.debut) + " au " + dateRang(base.fin), resultat: base.resultat, exploitant: base.exploitant, sansAN: base.sansAN, vmp: !!o.vmp,
              postes: postes, presents: postes.filter(function (p) { return p.lignes.length; }), tresorerie: T, total: total, ecart: total - T.variation, alertes: base.alertes.slice() };
    var c = par.aclasser;
    if (c.lignes.length) r.alertes.unshift("À classer : " + (c.lignes.length > 1 ? c.lignes.length + " comptes" : "un compte") + ", " + euros(c.montant) + " au total. Déplacez " + (c.lignes.length > 1 ? "chaque compte" : "ce compte") + " vers son poste avant d'envoyer le PDF au client.");
    var v50 = base.comptes.filter(function (x) { return /^50/.test(x.c); });
    if (v50.length) r.alertes.push(o.vmp ? "Les valeurs mobilières de placement (50) sont comptées dans la trésorerie, à votre demande. Vérifiez qu'elles sont disponibles à tout moment." : "Des valeurs mobilières de placement (50) existent : elles sont hors de la trésorerie, dans le poste « Placements ».");
    if (base.comptes.some(function (x) { return /^518|^5198/.test(x.c) && x.d - x.k; })) r.alertes.push("Des intérêts courus (518 ou 5198) sont compris dans la trésorerie : c'est un montant dû ou à recevoir, pas un solde de banque. Vous pouvez les déplacer.");
    if (base.K.virements) r.alertes.push("Le compte de virements internes (58) n'est pas soldé : " + euros(base.K.virements) + ". Un virement est passé d'un seul côté ; la trésorerie est fausse de ce montant tant qu'il n'est pas corrigé.");
    r.definition = definition(o.vmp);
    r.recoupements = recoupements(base, r);
    r.phrases = phrases(r, base);
    return r;
  }
  function definition(vmp) {
    return "Trésorerie : banques, chèques à encaisser et caisse (comptes 51, 53 et 54), moins les découverts et crédits bancaires courants (519). " +
      (vmp ? "Les valeurs mobilières de placement (50) sont comprises." : "Les valeurs mobilières de placement (50) n'en font pas partie.") + " Les virements d'un compte à l'autre (58) n'ont pas d'effet.";
  }
  function definitionClient(vmp) {
    return "La trésorerie, ici, est l'argent disponible en banque et en caisse, chèques à encaisser compris, moins les découverts et crédits bancaires à court terme. Les placements financiers " + (vmp ? "sont compris." : "sont comptés à part.");
  }

  // ---------- Recoupements : par d'autres comptes que ceux du passage ----------
  function recoupements(b, r) {
    var K = b.K, l = [], T = r.tresorerie;
    function pose(cle, nom, lignes, nomRecalcul, attendu, nomTotal, texte, present) {
      var s = lignes.reduce(function (t, x) { return t + x[1]; }, 0);
      l.push({ cle: cle, nom: nom, lignes: lignes, nomRecalcul: nomRecalcul, nomTotal: nomTotal, total: s, attendu: attendu, ecart: s - attendu, etat: !present ? "sans" : s === attendu ? "ok" : "voir", texte: texte });
    }
    pose("tresorerie", "Trésorerie", [["Résultat", r.resultat], ["Total des postes", r.total - r.resultat]], "Variation expliquée", T.variation, "Variation lue dans les comptes de trésorerie", "Comparée au mouvement des comptes de trésorerie. L'égalité prouve l'addition, pas le classement.", true);
    pose("dotations", "Dotations et provisions", [["Mouvement des comptes 14, 15, 28, 29, 39, 49 et 59", K.calcules], ["Amortissements repris sur les biens sortis", K.amortSortis], ["Frais et primes d'emprunt étalés", K.etalement]], "Dotations moins reprises recalculées", K.dotations, "Comptes 68 moins 78",
      "Comparées aux comptes 68 moins 78. Un écart vient d'une provision passée par un autre compte que 68 ou 78.", !!(K.dotations || K.calcules));
    pose("cessions", "Biens sortis", [["Valeur brute des biens sortis", K.brutSorti], ["Amortissements repris", -K.amortSortis]], "Valeur nette recalculée", K.vnc, "Comptes 657, 675 et 6671",
      "Comparée aux comptes 657, 675 et 6671. Un écart vient d'une sortie incomplète.", !!(K.brutSorti || K.vnc || K.prix));
    if (K.prix && !K.brutSorti) { var c = l[l.length - 1]; c.etat = "voir"; c.texte = "Un prix de cession est passé en produit (" + euros(K.prix) + "), sans sortie du bien à l'actif."; }
    pose("dividendes", "Dividendes", [["Restant à payer à l'ouverture", K.an457], ["Dividendes votés (457 par 10, 11 ou 12)", K.votes], ["Payés, retenus ou portés en compte courant", -K.payes]], "Restant à payer recalculé", K.fin457, "Solde du compte 457",
      "Comparé au solde du compte 457.", !!(K.an457 || K.votes || K.payes));
    return l;
  }

  // ---------- Phrases : ce que prouvent les écritures, sans cause supposée, conseil ni jugement ----------
  // Une dette ou une créance : son évolution, entre ses soldes de départ et d'arrivée quand elle change de sens.
  function solde(p, r, hors, dette, creance) {
    var m = euros(Math.abs(p.montant)), sens = p.montant > 0 ? " augmenté de " : " diminué de ", debut = -p.an, fin = debut + p.montant, plur = dette.pluriel;
    var texte = function (n, s) { return (hors ? "Hors " + hors + ", " + n.charAt(0).toLowerCase() + n.slice(1) : n) + s + m + "."; };
    if (hors || r.sansAN || debut >= 0 && fin >= 0) return texte(dette.nom, (plur ? " ont" : " a") + sens);
    if (debut <= 0 && fin <= 0) return creance + " a" + (p.montant < 0 ? " augmenté de " : " diminué de ") + m + ".";
    return (debut > 0 ? "Au départ, " + euros(debut) + " restaient à payer. À l'arrivée, " + euros(-fin) + " sont à récupérer" : "Au départ, " + euros(-debut) + " étaient à récupérer. À l'arrivée, " + euros(fin) + " restent à payer") + " (" + dette.court + ").";
  }
  function phrase(p, r, b) {
    var m = euros(Math.abs(p.montant)), plus = p.montant > 0, K = b.K, a = function (re) { return p.lignes.some(function (x) { return re.test(x.c); }); };
    var tous = function (re) { return p.lignes.every(function (x) { return re.test(x.c); }); }, total = function (re) { return p.lignes.reduce(function (t, x) { return t + (re.test(x.c) ? x.m : 0); }, 0); };
    var banque = p.q === p.montant, evolue = function (v) { return (v > 0 ? "augmenté de " : "diminué de ") + euros(Math.abs(v)); };
    var liste = function (t) { return t.length < 2 ? t.join("") : t.slice(0, -1).join(", ") + " et " + t[t.length - 1]; };
    var neutre = "Le poste « " + p.nom + " » représente " + m + (plus ? " de plus" : " de moins") + " en trésorerie que dans le résultat.";
    switch (p.cle) {
      case "sans":
        return "Le résultat contient des montants qui ne passent pas par la banque ou qui sont comptés à part (" + liste([a(/^(68|78)/) && "amortissements", a(/^(68|78)/) && "provisions", a(/^654/) && "créances perdues", a(/^(657|675|6671)/) && "valeur des biens vendus", a(/^(757|775|7671)/) && "prix des biens vendus", a(/^[67]67(?!1)/) && "gains et pertes sur placements", a(/^(747|777)/) && "quote-part de subvention"].filter(Boolean)) + ") : les retirer " + (plus ? "ajoute " : "enlève ") + m + ".";
      case "clients":
        if (!tous(/^4[19]/) || K.perteMixte) return neutre;
        return (K.pertes ? "Hors créances perdues, les" : "Les") + " clients doivent " + m + (plus ? " de moins" : " de plus") + " qu'au départ" + (a(/^419/) ? ", avances reçues déduites" : "") + "." + (plus ? "" : " Une vente compte dans le résultat dès la facture, même si elle n'est pas encore réglée.");
      case "stocks": return tous(/^3/) ? "Le stock a " + evolue(-p.montant) + "." + (plus ? "" : " Le stock restant n'est pas une charge.") : neutre;
      case "fournisseurs": return tous(/^40/) ? solde(p, r, K.immo401 ? "factures d'immobilisations" : "", { nom: "Les sommes dues aux fournisseurs, avances versées déduites,", court: "fournisseurs", pluriel: true }, "Le montant à recevoir des fournisseurs, avances versées comprises,") : neutre;
      case "tva":
        // La TVA mise à part a pu être reversée depuis : « hors TVA des ventes… » ne serait plus vrai.
        if ((K.tvaCession || K.tvaPerte) && K.tvaPayee >= K.tvaDate) return neutre;
        return tous(/^445/) ? solde(p, r, liste([K.tvaCession && "TVA des ventes d'immobilisations", K.tvaPerte && "TVA des créances perdues"].filter(Boolean)), { nom: "La TVA à payer, moins la TVA à récupérer,", court: "TVA" }, "La TVA à récupérer, moins la TVA à payer,") : neutre;
      case "is": return tous(/^444/) ? solde(p, r, "", { nom: "L'impôt sur les bénéfices restant à payer", court: "impôt sur les bénéfices" }, "L'impôt sur les bénéfices à récupérer") : neutre;
      case "social": return tous(/^4[234]/) ? solde(p, r, "", { nom: "Les salaires, charges sociales et taxes restant à payer", court: "salaires, charges sociales et taxes", pluriel: true }, "Le montant à recevoir au titre des salaires, charges sociales et taxes") : neutre;
      case "invest":
        if (!tous(/^(2|40)/)) return neutre;
        var achats = -total(/^2/), du = total(/^40/);
        return [achats > 0 ? "Les immobilisations nouvelles s'élèvent à " + euros(achats) + ". Elles n'entrent pas dans les charges au moment de l'achat." : achats < 0 ? "Les immobilisations ont diminué de " + euros(-achats) + ", hors biens vendus." : "", du ? "Les sommes dues à " + (achats > 0 ? "leurs fournisseurs" : "des fournisseurs d'immobilisations") + ", taxes comprises, ont " + evolue(du) + "." : ""].filter(Boolean).join(" ");
      case "cessions":
        if (plus && K.cessionCompte > 0 && p.q + K.cessionCompte === p.montant && tous(/^(462|757|775|7671|445)/)) return "Une vente d'immobilisation a été réglée à hauteur de " + euros(K.cessionCompte) + (K.tvaCession ? ", TVA comprise," : "") + " par le compte " + (b.exploitant ? "de l'exploitant" : "d'un associé") + ", sans passer par la banque." + (p.q > 0 ? " Les ventes d'immobilisations ont aussi rapporté " + euros(p.q) + " en banque." : "");
        return plus && banque && tous(/^(462|757|775|7671|445)/) ? "Les ventes d'immobilisations ont rapporté " + m + " en banque" + (K.tvaCession ? ", TVA comprise" : "") + "." : neutre;
      case "recus": return banque ? "Les emprunts reçus s'élèvent à " + m + ". Un emprunt n'est pas un produit." : "Les emprunts nouveaux s'élèvent à " + m + ". Un emprunt n'est pas un produit.";
      case "rembourses": return banque ? "Les remboursements d'emprunts s'élèvent à " + m + ". Le capital remboursé n'est pas une charge." : "Le capital des emprunts a diminué de " + m + ".";
      case "depots":
        if (!tous(/^(165|275)/)) return neutre;
        var recus = total(/^165/), verses = -total(/^275/);
        return [recus ? "Les dépôts de garantie reçus ont " + evolue(recus) + "." : "", verses ? "Les dépôts de garantie versés ont " + evolue(verses) + "." : ""].filter(Boolean).join(" ");
      case "titres": return tous(/^2[67]/) ? "Les titres et les prêts accordés ont " + evolue(-p.montant) + "." : neutre;
      case "associes":
        if (!p.lignes.every(function (x) { return capitaux(x.c); })) return neutre;
        var sansBanque = p.montant - p.q, qui = b.exploitant ? "L'exploitant a" : a(/^451/) ? "Les associés et les sociétés du groupe ont" : "Les associés ont";
        return [p.q ? qui + (p.q > 0 ? " apporté " : b.exploitant ? " prélevé " : " reçu ") + euros(Math.abs(p.q)) + " de plus qu'" + (b.exploitant ? "il n'a " : "ils n'ont ") + (p.q > 0 ? b.exploitant ? "prélevé" : "reçu" : "apporté") + ", par la banque ou la caisse." + (p.q < 0 ? " Ces sommes ne sont pas des charges." : "") : "",
                sansBanque ? "Des écritures sans mouvement de banque ont " + (sansBanque > 0 ? "augmenté" : "diminué") + " de " + euros(Math.abs(sansBanque)) + " les sommes portées " + (b.exploitant ? "à son compte." : "aux comptes des associés.") : ""].filter(Boolean).join(" ");
      case "placements": return banque && tous(/^(50|[67]67)/) ? plus ? "Les ventes de placements, moins les achats, ont rapporté " + m + "." : "Les achats de placements, moins les ventes, s'élèvent à " + m + ". Un placement n'est pas une charge." : neutre;
      default: return neutre;
    }
  }
  function phrases(r, b) {
    return r.presents.filter(function (p) { return p.montant && p.cle !== "aclasser"; }).sort(function (x, y) { return Math.abs(y.montant) - Math.abs(x.montant); }).slice(0, 3).map(function (p) { return { cle: p.cle, texte: phrase(p, r, b) }; });
  }
  function ouverture(r) {   // phrase d'ouverture du PDF client et de la page
    var v = r.tresorerie.variation;
    return "Du " + dateRang(r.debut) + " au " + dateRang(r.fin) + ", l'entreprise a " + (r.resultat < 0 ? "une perte de " + euros(-r.resultat) : "un bénéfice de " + euros(r.resultat)) + ". Sur la même période, sa trésorerie " + (v ? "a " + (v > 0 ? "augmenté" : "baissé") + " de " + euros(Math.abs(v)) : "n'a pas bougé") +
      (r.sansAN ? "." : ", de " + euros(r.tresorerie.ouverture) + " à " + euros(r.tresorerie.cloture) + ".");
  }

  // Barres de la cascade : [{ cle, nom, montant, de, a, genre: total | plus | moins }], du résultat à la variation.
  function cascade(r) {
    var l = [{ cle: "resultat", nom: r.resultat < 0 ? "Perte" : "Bénéfice", montant: r.resultat, de: 0, a: r.resultat, genre: "total" }], x = r.resultat;
    r.presents.forEach(function (p) { if (!p.montant) return; l.push({ cle: p.cle, nom: p.nom, montant: p.montant, de: x, a: x + p.montant, genre: p.montant > 0 ? "plus" : "moins" }); x += p.montant; });
    l.push({ cle: "variation", nom: "Variation de la trésorerie", montant: x, de: 0, a: x, genre: "total" });
    var min = 0, max = 0; l.forEach(function (b) { min = Math.min(min, b.de, b.a); max = Math.max(max, b.de, b.a); });
    return { barres: l, min: min, max: max === min ? min + 1 : max };
  }

  var REFERENCES = [
    "PCG au 1er janvier 2026, art. 811-6, p. 93 : le tableau des flux de trésorerie est facultatif, en annexe des comptes.",
    "PCG, art. 911-1, p. 127 : le tableau de financement est réservé aux entités des articles L. 232-2 et L. 612-2 du code de commerce.",
    "PCG, art. 1121-1, p. 133 à 149 : numéros et intitulés des comptes. Le compte 54 (régies d'avances) n'y figure plus ; il est encore lu.",
    "PCG, art. 1214-46, p. 169-170, et fonctionnement des comptes 657 et 757, p. 177 et 181 : cession d'immobilisation, prix au 462.",
    "PCG, art. 1215-51, p. 173 (banques et 519) ; art. 1215-58, p. 174 (virements internes, à solder).",
    "Méthode : M. Sion, Réaliser un diagnostic financier, Dunod, 2e éd., 2017, p. 167 à 172 (présentation dite indirecte et contrôle par les soldes)."
  ];

  // ---------- Exemple fictif ----------
  function exemple() {
    var LIB = { 101300: "Capital", 106100: "Réserve légale", 110000: "Report à nouveau", 120000: "Résultat de l'exercice", 131000: "Subvention d'investissement", 139000: "Subvention inscrite au résultat", 151200: "Provision garantie clients", 164000: "Emprunt bancaire", 168800: "Intérêts courus sur emprunts", 215400: "Matériel industriel", 218200: "Matériel de transport", 281540: "Amort. matériel industriel", 281820: "Amort. matériel de transport", 370000: "Stock de marchandises", 397000: "Dépréciation du stock",
      401000: "Fournisseurs", 404000: "Fournisseurs d'immobilisations", 408100: "Factures non parvenues", 411000: "Clients", 421000: "Personnel, rémunérations dues", 431000: "Urssaf", 444000: "État, impôt sur les bénéfices", 445510: "TVA à décaisser", 445620: "TVA sur immobilisations", 445660: "TVA déductible", 445710: "TVA collectée", 445860: "TVA sur factures non parvenues", 447000: "Autres impôts et taxes", 455100: "C/c Henri MARCHAL", 457000: "Dividendes à payer", 462000: "Créances sur cessions", 471000: "Compte d'attente", 486000: "Charges constatées d'avance", 512000: "Banque", 530000: "Caisse", 580000: "Virements internes",
      603700: "Variation du stock", 607000: "Achats de marchandises", 613200: "Loyers", 616000: "Assurances", 622600: "Honoraires", 635110: "CFE", 641000: "Salaires", 645000: "Charges sociales", 657000: "Valeur comptable des biens cédés", 661100: "Intérêts d'emprunt", 681120: "Dotations aux amortissements", 681500: "Dotations aux provisions", 681700: "Dotations, dépréciation du stock", 695000: "Impôt sur les bénéfices", 707000: "Ventes de marchandises", 747000: "Quote-part de subvention", 757000: "Prix des biens cédés", 781700: "Reprise, dépréciation du stock" };
    var t = [["JournalCode", "JournalLib", "EcritureNum", "EcritureDate", "CompteNum", "CompteLib", "CompAuxNum", "CompAuxLib", "PieceRef", "PieceDate", "EcritureLib", "Debit", "Credit", "EcritureLet", "DateLet", "ValidDate", "Montantdevise", "Idevise"].join("\t")], n = 0;
    var NOMS = { AN: "À nouveaux", VE: "Ventes", AC: "Achats", BQ: "Banque", CA: "Caisse", OD: "Opérations diverses" };
    // Une ligne : [compte, débit, crédit].
    function e(j, d, lib, lignes) { n++; lignes.forEach(function (x) { t.push([j, NOMS[j], n, d, x[0], LIB[x[0]], "", "", j + n, d, lib, x[1].toFixed(2).replace(".", ","), x[2].toFixed(2).replace(".", ","), "", "", d, "", ""].join("\t")); }); }
    e("AN", "20260101", "À nouveaux", [[101300, 0, 20000], [106100, 0, 2000], [110000, 0, 41000], [120000, 0, 38500], [131000, 0, 12000], [139000, 4800, 0], [164000, 0, 62000], [168800, 0, 180], [215400, 96000, 0], [218200, 28000, 0], [281540, 0, 41000], [281820, 0, 21000], [370000, 46000, 0], [397000, 0, 2300], [401000, 0, 43200], [408100, 0, 1800], [445860, 300, 0], [411000, 76800, 0], [421000, 0, 9100], [431000, 0, 6700], [444000, 0, 4200], [445510, 0, 5300], [455100, 0, 18000], [486000, 1150, 0], [512000, 74930, 0], [530000, 300, 0]]);
    var V = [38000, 36500, 41000, 42000, 43500, 45000, 41000, 33000, 47000, 49500, 52000, 56000], A = [20100, 19000, 21800, 22400, 23000, 23500, 20500, 16000, 26000, 28500, 30500, 31000];
    for (var m = 1; m <= 12; m++) {
      var mm = "2026" + ("0" + m).slice(-2), v = V[m - 1], a = A[m - 1];
      e("VE", mm + "28", "Ventes du mois", [[411000, v * 1.2, 0], [707000, 0, v], [445710, 0, v * 0.2]]);
      e("AC", mm + "20", "Achats du mois", [[607000, a, 0], [445660, a * 0.2, 0], [401000, 0, a * 1.2]]);
      e("BQ", mm + "05", "Loyer", [[613200, 2100, 0], [445660, 420, 0], [512000, 0, 2520]]);
      e("OD", mm + "28", "Paie", [[641000, 9400, 0], [421000, 0, 7300], [431000, 0, 2100]]);
      e("OD", mm + "28", "Charges sociales", [[645000, 3650, 0], [431000, 0, 3650]]);
      // Clients réglés à deux mois, fournisseurs à un mois et demi.
      e("BQ", mm + "25", "Règlements clients", [[512000, m < 3 ? 38400 : V[m - 3] * 1.2, 0], [411000, 0, m < 3 ? 38400 : V[m - 3] * 1.2]]);
      e("BQ", mm + "15", "Règlements fournisseurs", [[401000, m === 1 ? 43200 : A[m - 2] * 1.2, 0], [512000, 0, m === 1 ? 43200 : A[m - 2] * 1.2]]);
      e("BQ", mm + "02", "Salaires du mois précédent", [[421000, m === 1 ? 9100 : 7300, 0], [512000, 0, m === 1 ? 9100 : 7300]]);
      e("BQ", mm + "10", "Urssaf", [[431000, m === 1 ? 6700 : 5750, 0], [512000, 0, m === 1 ? 6700 : 5750]]);
      var tva = v * 0.2 - a * 0.2 - 420 - (m === 6 ? 8400 : 0);
      e("OD", mm + "28", "TVA du mois", [[445710, v * 0.2, 0], [445660, 0, a * 0.2 + 420]].concat(m === 6 ? [[445620, 0, 8400], [445510, -tva, 0]] : [[445510, 0, tva]]));
      if (m !== 7) e("BQ", mm + "19", "TVA payée", [[445510, m === 1 ? 5300 : m === 8 ? V[6] * 0.2 - A[6] * 0.2 - 420 - (8400 + 420 + A[5] * 0.2 - V[5] * 0.2) : V[m - 2] * 0.2 - A[m - 2] * 0.2 - 420, 0], [512000, 0, m === 1 ? 5300 : m === 8 ? V[6] * 0.2 - A[6] * 0.2 - 420 - (8400 + 420 + A[5] * 0.2 - V[5] * 0.2) : V[m - 2] * 0.2 - A[m - 2] * 0.2 - 420]]);
      e("BQ", mm + "08", "Échéance d'emprunt", [[164000, 1450, 0], [661100, 165, 0], [512000, 0, 1615]]);
    }
    e("OD", "20260101", "Extournes", [[168800, 180, 0], [661100, 0, 180]]);
    e("OD", "20260101", "Extourne assurance", [[616000, 1150, 0], [486000, 0, 1150]]);
    e("OD", "20260102", "Extourne honoraires", [[408100, 1800, 0], [622600, 0, 1500], [445860, 0, 300]]);
    e("BQ", "20260210", "Honoraires 2025", [[622600, 1500, 0], [445660, 300, 0], [512000, 0, 1800]]);
    e("BQ", "20260301", "Assurance", [[616000, 4600, 0], [512000, 0, 4600]]);
    e("BQ", "20260515", "Solde de l'impôt 2025", [[444000, 4200, 0], [512000, 0, 4200]]);
    e("AC", "20260610", "Nouvelle machine", [[215400, 42000, 0], [445620, 8400, 0], [404000, 0, 50400]]);
    e("BQ", "20260612", "Emprunt machine", [[512000, 25000, 0], [164000, 0, 25000]]);
    e("BQ", "20260630", "Règlement de la machine", [[404000, 45400, 0], [512000, 0, 45400]]);
    e("OD", "20260615", "Affectation du résultat 2025", [[120000, 38500, 0], [110000, 0, 14500], [457000, 0, 24000]]);
    e("BQ", "20260705", "Dividendes", [[457000, 24000, 0], [512000, 0, 24000]]);
    e("BQ", "20260720", "Remboursement compte courant", [[455100, 6000, 0], [512000, 0, 6000]]);
    e("VE", "20260914", "Vente du fourgon", [[462000, 6500, 0], [757000, 0, 6500]]);
    e("OD", "20260914", "Sortie du fourgon", [[281820, 21000, 0], [657000, 2000, 0], [218200, 0, 23000]]);
    e("BQ", "20260921", "Prix du fourgon", [[512000, 6500, 0], [462000, 0, 6500]]);
    e("BQ", "20261001", "Retrait d'espèces", [[580000, 200, 0], [512000, 0, 200]]);
    e("CA", "20261001", "Retrait d'espèces", [[530000, 200, 0], [580000, 0, 200]]);
    e("BQ", "20261203", "Virement reçu à identifier", [[512000, 840, 0], [471000, 0, 840]]);
    e("BQ", "20261215", "CFE", [[635110, 1320, 0], [512000, 0, 1320]]);
    e("OD", "20261231", "Honoraires 2026", [[622600, 1600, 0], [445860, 320, 0], [408100, 0, 1920]]);
    e("OD", "20261231", "Assurance 2027", [[486000, 770, 0], [616000, 0, 770]]);
    e("OD", "20261231", "Intérêts courus", [[661100, 150, 0], [168800, 0, 150]]);
    e("OD", "20261231", "Stock d'ouverture", [[603700, 46000, 0], [370000, 0, 46000]]);
    e("OD", "20261231", "Stock de clôture", [[370000, 58500, 0], [603700, 0, 58500]]);
    e("OD", "20261231", "Dépréciation du stock", [[397000, 2300, 0], [781700, 0, 2300], [681700, 1900, 0], [397000, 0, 1900]]);
    e("OD", "20261231", "Amortissements", [[681120, 14600, 0], [281540, 0, 14600]]);
    e("OD", "20261231", "Provision garantie", [[681500, 1500, 0], [151200, 0, 1500]]);
    e("OD", "20261231", "Subvention, quote-part", [[139000, 1200, 0], [747000, 0, 1200]]);
    e("OD", "20261231", "Impôt sur les bénéfices", [[695000, 9300, 0], [444000, 0, 9300]]);
    return t.join("\n");
  }

  var api = { analyse: analyse, compose: compose, cascade: cascade, cibles: cibles, poste: poste, POSTES: POSTES, euros: euros, dateRang: dateRang, ouverture: ouverture, definition: definition, definitionClient: definitionClient, REFERENCES: REFERENCES, exemple: exemple };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MoteurTresorerie = api;
})(typeof window !== "undefined" ? window : this);
