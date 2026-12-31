// Moteur du Tableau de passage 2072 (tableau-2072.html) : d'une comptabilité d'engagement (créances et
// dettes) aux loyers encaissés et aux charges payées, base du résultat foncier d'une SCI à l'IR.
//
//   Moteur2072.analyse(lignes, precedentes) -> { comptes, detail, nonVentiles, encaisse, … }
//     lignes : lignes lues par MoteurFec.lire ; precedentes : celles du FEC N-1, ou null.
//   Moteur2072.tableau(analyse, choix, corrections, lots) -> { sections, hors, forfait, foncier, … }
//   Moteur2072.repartit(montant, associes) -> parts en centimes, dont la somme est exacte.
//
// Signes : ceux du modèle. Un produit est positif, une charge négative, et chaque régularisation porte
// le signe de son effet : le solde de la déclaration est la somme de sa ligne. Montants en centimes.
//
// Principe : ce qui reste ouvert à la clôture dans un compte de tiers ou de régularisation n'est ni
// encaissé ni payé. L'écriture d'origine donne le compte de charge ou de produit et le montant hors taxes.
// À l'ouverture, c'est l'inverse : ce qui restait ouvert est encaissé ou payé dans l'exercice.
(function (racine) {
  "use strict";
  var NODE = typeof module !== "undefined" && module.exports;
  var F = NODE ? require("./fec-moteur.js") : racine.MoteurFec;

  var FORFAIT = 2000;   // 20 € par local, CGI, art. 31, I-1°-e
  // Sections du tableau, dans l'ordre des modèles. avance et attente : titres des deux paires de colonnes.
  var FNP = "Charges à payer (FNP)", CCA = "Charges payées d'avance (CCA)";
  var SECTIONS = [
    { cle: "loyers", nom: "Loyers encaissés", avance: "Loyers versés d'avance", attente: "Loyers à recevoir", base: true },
    { cle: "admin", nom: "Frais administratifs et de gestion", avance: FNP, attente: CCA, base: true },
    { cle: "copro", nom: "Charges de copropriété", avance: FNP, attente: CCA },
    { cle: "entretien", nom: "Entretien et réparations", avance: FNP, attente: CCA, base: true },
    { cle: "assurance", nom: "Primes d'assurance", avance: FNP, attente: CCA },
    { cle: "taxes", nom: "Taxe foncière et autres impôts", avance: FNP, attente: CCA, base: true },
    { cle: "interets", nom: "Intérêts d'emprunt", avance: "Intérêts courus", attente: "Intérêts payés d'avance", base: true }
  ];
  var HORS = "hors";
  // Colonnes de régularisation : a, + de N ; b, − de N-1 ; c, − de N ; d, + de N-1.
  var COLONNES = ["a", "b", "c", "d"];

  // ---------- Classement des comptes 6 et 7 ----------
  // Renvoie { section, motif, doute }. doute : à classer par l'utilisateur, signalé tant qu'il n'a pas choisi.
  // Règle : [compte, section, motif, à classer, libellé attendu, seuil en centimes]. La première qui convient l'emporte.
  //   Règle certaine : classée, le motif dit pourquoi. « À classer » : la réponse dépend d'un fait absent du FEC.
  //   Seuil : en dessous, un solde n'est pas soumis à l'utilisateur (100 €, la tolérance déjà retenue pour les loyers).
  var FORFAITAIRE = "Frais de gestion courante, couverts par le forfait de 20 € par local", SEUIL = 10000;
  var REGLES = [
    [/^654/, "loyers", "Loyer jamais encaissé : vient en moins des loyers facturés"],
    [/^70/, "loyers", "Remboursé par le locataire : en recettes si la dépense est aussi déduite", false, /charge|provision|refact/i],
    [/^(70|752)/, "loyers", "Imposé l'année de l'encaissement"],
    [/^74/, HORS, "Subvention : imposable ou non selon son objet", true],
    [/^(71|72)/, HORS, "Production : sans encaissement"],
    [/^75/, HORS, "Dépôt de garantie gardé : imposable s'il couvre des loyers ou des charges impayés", true, /d[ée]p[ôo]t.*garantie|caution/i],
    [/^75/, HORS, "Autre produit de gestion : loyer ou non, à vérifier", true],
    [/^76/, HORS, "Produit financier : déclaré à part, hors revenus fonciers"],
    [/^77/, HORS, "Produit exceptionnel : une cession relève des plus-values", true],
    [/^78/, HORS, "Reprise : sans encaissement"],
    [/^79/, HORS, "Transfert de charges : à rattacher à la charge remboursée", true],
    [/^614/, "copro", "Provisions versées au syndic, régularisées l'année suivante"],
    [/^615/, "entretien", "Entretien et réparations : déductibles une fois payés"],
    [/^6169/, "interets", "Assurance d'un emprunt : se déclare avec les intérêts"],
    [/^616/, "interets", "Assurance d'un emprunt : se déclare avec les intérêts", false, /emprunt|\bADI\b/i],
    [/^616/, "assurance", "Prime sur l'immeuble : déductible une fois payée"],
    [/^(621|622)/, "admin", "Gestion, comptabilité, procédure : déductibles au réel une fois payées"],
    [/^(623|625|626)/, HORS, FORFAITAIRE],
    [/^627/, "interets", "Frais d'emprunt : se déclarent avec les intérêts", false, /emprunt|\bpr[êe]t\b/i],
    [/^627/, HORS, "Tenue de compte : retenue comme couverte par le forfait de 20 € ; des frais d'emprunt se classent en intérêts"],
    [/^(63[57]|69)/, "taxes", "Contribution sur les revenus locatifs : déductible une fois payée", false, /revenus? locatif|\bCRL\b/i],
    [/^63515/, "taxes", "Contribution sur les revenus locatifs : déductible une fois payée"],
    [/^63[57]/, "taxes", "Taxe foncière : déductible, sauf la part d'ordures ménagères", false, /fonci[èe]re?s?\b(?!.*entreprise)/i],
    // Taxe sur les bureaux : écartée sans question si le libellé cite l'Île-de-France, jamais dans un 63512 (taxe foncière probable).
    [/^63(5(?!12)|7)/, HORS, "Taxe sur les bureaux d'Île-de-France : non déductible", false, /bureaux.*([îi]le.de.france|\bidf\b)/i],
    [/^63512/, "taxes", "Taxe foncière, ou taxe sur les bureaux d'Île-de-France, non déductible : à vérifier", true, /bureaux/i],
    [/^63[57]/, HORS, "Taxe sur les bureaux : non déductible en Île-de-France. À vérifier", true, /taxe.*bureaux/i],
    [/^63[57]/, HORS, "Ordures ménagères : à la charge du locataire, non déductibles. À reprendre si leur remboursement est dans les loyers", true, /ordures|\bTEOM\b/i],
    [/^63512/, "taxes", "Taxe foncière : déductible, sauf la part d'ordures ménagères"],
    [/^63511/, "taxes", "CFE et CVAE : retenues en impôts. Le BOFiP ne les cite pas"],
    [/^63[57]/, "taxes", "CFE et CVAE : retenues en impôts. Le BOFiP ne les cite pas", false, /\bCFE\b|\bCVAE\b|cotisation fonci/i],
    [/^6354/, HORS, "Droits de mutation : non déductibles ; enregistrement d'un bail : couvert par le forfait de 20 €"],
    [/^63[57]/, "taxes", "Autre impôt : déductible s'il porte sur l'immeuble et revient au propriétaire", true],
    [/^(631|633)/, HORS, "Taxe sur les salaires : à vérifier", true],
    [/^6615/, "interets", "Comptes courants : déductibles si l'avance a financé l'immeuble et si l'intérêt est payé", true],
    [/^661/, "interets", "Déductibles si l'emprunt finance l'immeuble loué"], [/^66/, HORS, "Autre charge financière : à vérifier", true],
    [/^(658|671)/, HORS, "Indemnité d'éviction : déductible si elle permet de mieux relouer", true, /[ée]viction/i, SEUIL],
    [/^658/, HORS, "Pénalité, indemnité ou écart de règlement : à classer selon sa nature", true, null, SEUIL],
    [/^658/, HORS, "Écart de règlement de faible montant, sans lien avec l'immeuble"],
    [/^671/, HORS, "Pénalité, indemnité ou don : à classer selon sa nature", true, null, SEUIL],
    [/^671/, HORS, "Charge exceptionnelle de faible montant, sans lien avec l'immeuble"],
    [/^68/, HORS, "Dotation : non déductible des revenus fonciers, aucun paiement"],
    [/^69/, HORS, "Impôt sur les bénéfices : non déductible"],
    [/^6/, HORS, "Charge à classer selon sa nature", true], [/^7/, HORS, "Produit à classer selon sa nature", true]
  ];
  function classe(compte, libelle, solde) {
    for (var i = 0; i < REGLES.length; i++) {
      var r = REGLES[i];
      if (r[0].test(compte) && (!r[4] || r[4].test(libelle || "")) && (!r[5] || Math.abs(solde || 0) >= r[5])) return { section: r[1], motif: r[2] || "", doute: !!r[3] };
    }
    return { section: HORS, motif: "", doute: true };
  }
  // Règles d'avant leur révision (dossiers enregistrés jusqu'à la 1.224.0) : la section alors proposée, si elle a changé.
  var REGLES_VERSION = 1, AVANT = [[/^70/, "loyers"], [/^63[57]/, "taxes"], [/^616/, "assurance"], [/^(627|658|671|69)/, HORS]];
  function classementRevu(a, choix) {
    return Object.keys(a.comptes).sort().map(function (c) {
      var r = AVANT.filter(function (x) { return x[0].test(c); })[0];
      return r && !(choix && choix[c]) ? { compte: c, avant: r[1], apres: classe(c, a.comptes[c].libelle, a.comptes[c].solde).section } : null;
    }).filter(function (x) { return x && x.avant !== x.apres; });
  }
  // Lignes des notices 2026 (revenus 2025) : [2072-S, 2072-C]. À relire à chaque millésime.
  var LIGNES = { loyers: ["1", "1"], admin: ["6", "6"], assurance: ["8", "8"], entretien: ["9", "9"], taxes: ["12", "13"], copro: ["13", "14"], interets: ["17", "20"] };
  function ligne2072(section, complete) { return LIGNES[section] ? "ligne " + LIGNES[section][complete ? 1 : 0] : ""; }
  // Parts proposées d'après l'affectation du résultat aux comptes courants (débit 12, crédit 455) : { compte: % }, ou null.
  function partsAffectees(lignes) {
    var ecr = {}, par = {}, total = 0;
    lignes.forEach(function (l) { var k = [l.journal, l.num, l.date.a, l.date.m, l.date.j].join("|"); (ecr[k] = ecr[k] || []).push(l); });
    Object.keys(ecr).forEach(function (k) {
      var e = ecr[k];
      if (e.some(function (l) { return !/^(11|12|455)/.test(l.compte); }) || !e.some(function (l) { return /^12/.test(l.compte); })) return;
      e.forEach(function (l) { if (/^455/.test(l.compte)) { par[l.compte] = (par[l.compte] || 0) + l.credit - l.debit; total += l.credit - l.debit; } });
    });
    var c = Object.keys(par);
    if (!c.length || !total || c.some(function (x) { return par[x] / total <= 0; })) return null;
    c.forEach(function (x) { par[x] = Math.round(par[x] / total * 1e4) / 100; });
    return par;
  }
  // Nombre de lots proposé : un par compte de loyers mouvementé, hors charges refacturées.
  function lotsProposes(a) {
    return Object.keys(a.comptes).filter(function (c) { var x = a.comptes[c]; return /^(706|708|752)/.test(c) && x.solde && !/charge|provision|refact|taxe|accessoire/i.test(x.libelle); }).length;
  }
  // Un produit ne se range pas en charges, sauf un remboursement (79), ni une charge en loyers, sauf la perte sur créances (654).
  function permis(compte, section) {
    return section === HORS || (section === "loyers" ? /^(7|654)/.test(compte) : /^(6(?!54)|79)/.test(compte));
  }

  // ---------- Comptes qui portent un décalage entre facture et règlement ----------
  // Fournisseurs (hors immobilisations), locataires, personnel et organismes sociaux.
  function estTiers(c) { return (/^40/.test(c) && !/^(404|405|4084)/.test(c)) || /^41/.test(c) || /^4[23]/.test(c); }
  // Régularisations : leur ouverture se reprend par une écriture inverse, qui donne le compte d'origine.
  function estRegul(c) { return /^(408[^4]|418|428|438|447|448|468|486|487|1688|5186)/.test(c) || c === "408"; }
  function estLien(c) { return estRegul(c) || estTiers(c); }
  function estGestion(c) { return /^[67]/.test(c); }
  // Ce que la facture constate : charge, produit, TVA, immobilisation, capital. Le reste la règle ou la doit.
  function estObjet(c) { return estGestion(c) || /^445/.test(c) || (/^[12]/.test(c) && !/^1688/.test(c)); }

  function cleTiers(l) { return l.compte + "\u0001" + (l.aux || ""); }
  function solde(l) { return l.debit - l.credit; }

  // Lignes restées ouvertes d'un compte : les groupes lettrés soldés sortent ; le reste se compense du plus
  // ancien au plus récent, d'abord à montant égal. La somme des restes est toujours le solde du compte.
  function ouvertes(lignes) {
    var groupes = {};
    lignes.forEach(function (l) { if (l.lettrage) groupes[l.lettrage] = (groupes[l.lettrage] || 0) + solde(l); });
    var reste = lignes.filter(function (l) { return solde(l) && !(l.lettrage && groupes[l.lettrage] === 0); })
      .map(function (l) { return { l: l, s: solde(l) }; }).sort(function (x, y) { return F.rang(x.l.date) - F.rang(y.l.date) || x.l.ligne - y.l.ligne; });
    var par = {};
    reste.forEach(function (x) {
      var jumeaux = par[-x.s] || [];
      if (jumeaux.length) { jumeaux.shift().s = 0; x.s = 0; } else (par[x.s] = par[x.s] || []).push(x);
    });
    reste = reste.filter(function (x) { return x.s; });
    var debits = reste.filter(function (x) { return x.s > 0; }), credits = reste.filter(function (x) { return x.s < 0; }), i = 0, j = 0;
    while (i < debits.length && j < credits.length) {
      var m = Math.min(debits[i].s, -credits[j].s);
      debits[i].s -= m; credits[j].s += m;
      if (!debits[i].s) i++;
      if (!credits[j].s) j++;
    }
    return reste.filter(function (x) { return x.s; });
  }

  // Prépare un exercice : écritures, comptes de liens, à-nouveaux.
  function prepare(toutes) {
    var lignes = F.sansCloture(toutes), e = { lignes: lignes, ecritures: {}, liens: {}, an: {} }, soldes = {};
    lignes.forEach(function (l) {
      if (F.estAN(l)) e.an[l.ligne] = true;
      var k = F.cleEcriture(l);
      (e.ecritures[k] = e.ecritures[k] || []).push(l);
      if (estLien(l.compte)) (e.liens[cleTiers(l)] = e.liens[cleTiers(l)] || []).push(l);
    });
    // Un numéro peut réunir plusieurs factures : la pièce les sépare quand elle s'équilibre.
    var cleP = function (l) { return F.cleEcriture(l) + "\u0001" + l.piece; }, pieces = {};
    lignes.forEach(function (l) { soldes[cleP(l)] = (soldes[cleP(l)] || 0) + solde(l); (pieces[cleP(l)] = pieces[cleP(l)] || []).push(l); });
    e.ecriture = function (l) { return soldes[cleP(l)] === 0 ? pieces[cleP(l)] : e.ecritures[F.cleEcriture(l)]; };
    e.estAN = function (l) { return !!e.an[l.ligne]; };
    return e;
  }

  // Part de l'écriture qui revient à un montant ouvert s d'une de ses lignes : [{ compte, r }], r dans le sens
  // du résultat (crédit moins débit). null si l'écriture ne le permet pas ; [] si elle ne touche pas le résultat.
  function origine(e, l, s) {
    var ec = e.ecriture(l), total = 0, gestion = [], objets = false;
    ec.forEach(function (x) {
      if (estObjet(x.compte)) { objets = true; if (estGestion(x.compte)) gestion.push(x); }
      else total += solde(x);
    });
    if (!objets) return null;
    if (!gestion.length) return [];
    var part = total ? s / total : 0;
    if (!(part > 0) || part > 1.000001) return null;
    return gestion.map(function (x) { return { compte: x.compte, r: -solde(x) * part }; });
  }

  // Habitudes d'un compte de tiers dans l'exercice : montant facturé et comptes touchés, pour répartir un montant
  // sans facture dans le fichier (ouverture, acompte).
  function habitudes(e, garde) {
    var h = { ttc: 0, r: {} };
    Object.keys(e.liens).forEach(function (k) {
      if (!garde(k)) return;
      e.liens[k].forEach(function (l) {
        if (e.estAN(l)) return;
        var o = origine(e, l, solde(l));
        if (!o || !o.length) return;
        h.ttc += solde(l);
        o.forEach(function (x) { h.r[x.compte] = (h.r[x.compte] || 0) + x.r; });
      });
    });
    return h.ttc ? h : null;
  }

  function analyse(lignes, precedentes) {
    var e = prepare(lignes), prev = precedentes ? analyse(precedentes, null) : null;
    var comptes = {}, detail = [], nonVentiles = [], memo = {};
    function compte(c, lib) {
      var x = comptes[c] = comptes[c] || { compte: c, libelle: "", solde: 0 };
      if (!x.libelle && lib) x.libelle = lib;
      return x;
    }
    e.lignes.forEach(function (l) { if (estGestion(l.compte)) compte(l.compte, l.compteLib).solde -= solde(l); });

    // Répartition d'un montant sans facture d'origine dans ce fichier.
    function estime(k, s) {
      if (prev && prev.cloture[k]) return part(prev.cloture[k], s);
      if (!(k in memo)) memo[k] = habitudes(e, function (x) { return x === k; }) || (/^41/.test(k) ? habitudes(e, function (x) { return /^41/.test(x); }) : null);
      return memo[k] ? part(memo[k], s) : null;
    }
    function part(h, s) { return Object.keys(h.r).map(function (c) { return { compte: c, r: h.r[c] * s / h.ttc }; }); }

    // Pose un montant : quand = "N" (clôture) ou "N-1" (ouverture).
    function pose(quand, l, s, o, estimation) {
      var tiers = l.auxLib || (estRegul(l.compte) ? "" : l.compteLib);
      if (!o) { nonVentiles.push({ quand: quand, compte: l.compte, tiers: tiers, piece: l.piece, date: l.date, libelle: l.libelle, ttc: s }); return; }
      var total = {};
      o.forEach(function (x) { total[x.compte] = (total[x.compte] || 0) + x.r; });
      Object.keys(total).forEach(function (c) {
        var m = Math.round(quand === "N" ? -total[c] : total[c]);
        if (!m) return;
        compte(c);
        detail.push({ compte: c, colonne: quand === "N" ? (m > 0 ? "a" : "c") : (m < 0 ? "b" : "d"), montant: m, source: l.compte, tiers: tiers, piece: l.piece, date: l.date, libelle: l.libelle, ttc: s, estime: !!estimation });
      });
    }

    var cloture = {}, encaisse = { ttc: 0, ht: 0, sans: 0 };
    Object.keys(e.liens).sort().forEach(function (k) {
      var toutes = e.liens[k], regul = estRegul(toutes[0].compte);
      // ----- Clôture -----
      ouvertes(toutes).forEach(function (x) {
        var o = e.estAN(x.l) ? null : origine(e, x.l, x.s), estimation = false;
        if (!o) { o = estime(k, x.s); estimation = true; }
        pose("N", x.l, x.s, o, estimation);
        var c = cloture[k] = cloture[k] || { ttc: 0, r: {} };
        if (o) { c.ttc += x.s; o.forEach(function (y) { c.r[y.compte] = (c.r[y.compte] || 0) + y.r; }); }
      });
      if (cloture[k] && !cloture[k].ttc) delete cloture[k];
      // ----- Ouverture : avec le FEC N-1, sa clôture donne le détail exact -----
      if (prev) return;
      var reprises = regul ? toutes.filter(function (l) { return !e.estAN(l); }).map(function (l) { return { l: l, s: solde(l) }; }) : [];
      ouvertes(toutes.filter(e.estAN)).forEach(function (x) {
        reprises.forEach(function (v) {
          if (!x.s || !v.s || (v.s > 0) === (x.s > 0)) return;
          var m = Math.min(Math.abs(x.s), Math.abs(v.s)) * (x.s > 0 ? 1 : -1), o = origine(e, v.l, -m);
          if (!o || !o.length) return;
          pose("N-1", x.l, m, o.map(function (y) { return { compte: y.compte, r: -y.r }; }));
          x.s -= m; v.s += m;
        });
        if (x.s) pose("N-1", x.l, x.s, estime(k, x.s), true);
      });
    });
    if (prev) {
      prev.detail.forEach(function (d) {
        if (d.colonne !== "a" && d.colonne !== "c") return;
        compte(d.compte, prev.comptes[d.compte] && prev.comptes[d.compte].libelle);
        detail.push(Object.assign({}, d, { montant: -d.montant, colonne: d.colonne === "a" ? "b" : "d" }));
      });
      prev.nonVentiles.forEach(function (d) { if (d.quand === "N") nonVentiles.push(Object.assign({}, d, { quand: "N-1" })); });
    }

    // Contrôle : règlements des locataires lus en banque ou en caisse, ramenés hors taxes.
    Object.keys(e.liens).forEach(function (k) {
      if (!/^41/.test(k)) return;
      e.liens[k].forEach(function (l) {
        if (e.estAN(l) || !e.ecriture(l).some(function (x) { return /^5/.test(x.compte); }) || e.ecriture(l).some(function (x) { return estGestion(x.compte); })) return;
        var s = -solde(l), o = estime(k, -s);
        encaisse.ttc += s;
        if (o) o.forEach(function (x) { encaisse.ht -= x.r; }); else encaisse.sans += s;
      });
    });
    // Loyers passés directement de la banque au produit.
    Object.keys(e.ecritures).forEach(function (k) {
      var ec = e.ecritures[k];
      if (!ec.some(function (x) { return /^5/.test(x.compte); }) || ec.some(function (x) { return estLien(x.compte); })) return;
      ec.forEach(function (x) { if (classe(x.compte).section === "loyers") { encaisse.ht -= solde(x); encaisse.ttc -= solde(x); } else if (/^4457/.test(x.compte)) encaisse.ttc -= solde(x); });
    });
    encaisse.ht = Math.round(encaisse.ht);

    var immobilise = 0, mandataire = 0;
    e.lignes.forEach(function (l) {
      if (/^(20|21|23)/.test(l.compte) && !/^211/.test(l.compte) && !e.estAN(l)) immobilise += solde(l);
      if (/^467/.test(l.compte)) mandataire += solde(l);
    });
    var resultat = 0;
    Object.keys(comptes).forEach(function (c) { resultat += comptes[c].solde; });
    return { comptes: comptes, detail: detail, nonVentiles: nonVentiles, encaisse: encaisse, immobilise: immobilise, mandataire: mandataire, resultat: resultat, cloture: cloture, avecN1: !!prev, ecartN1: prev ? ecartOuverture(e, precedentes) : [] };
  }

  // Comptes dont l'ouverture ne reprend pas la clôture du FEC N-1.
  function ecartOuverture(e, precedentes) {
    var t = {};
    e.lignes.forEach(function (l) { if (e.estAN(l) && estLien(l.compte)) t[l.compte] = (t[l.compte] || 0) + solde(l); });
    F.sansCloture(precedentes).forEach(function (l) { if (estLien(l.compte)) t[l.compte] = (t[l.compte] || 0) - solde(l); });
    return Object.keys(t).filter(function (c) { return t[c]; }).sort();
  }

  // ---------- Tableau ----------
  // choix : { compte: section } ; corrections : [{ compte, colonne, montant (centimes, signé), motif }].
  function tableau(a, choix, corrections, lots) {
    choix = choix || {}; corrections = (corrections || []).filter(function (c) { return /^[67]\d*$/.test(c.compte) && c.montant && COLONNES.indexOf(c.colonne) >= 0; });
    var par = {}, t = { sections: [], hors: [], lots: lots || 0, resultat: a.resultat };
    function ligne(c, lib, s) {
      if (par[c]) return par[c];
      var k = classe(c, lib, s), libre = choix[c] && permis(c, choix[c]);
      return (par[c] = { compte: c, libelle: lib || "Compte " + c, section: libre ? choix[c] : k.section, motif: libre ? "Classé par vous" : k.motif, doute: !libre && k.doute, solde: 0, a: 0, b: 0, c: 0, d: 0, total: 0, detail: [] });
    }
    Object.keys(a.comptes).sort().forEach(function (c) { ligne(c, a.comptes[c].libelle, a.comptes[c].solde).solde = a.comptes[c].solde; });
    a.detail.forEach(function (d) { var l = ligne(d.compte); l[d.colonne] += d.montant; l.detail.push(d); });
    corrections.forEach(function (d) { var l = ligne(d.compte); l[d.colonne] += d.montant; l.detail.push(Object.assign({ correction: true }, d)); });
    Object.keys(par).forEach(function (c) { var l = par[c]; l.total = l.solde + l.a + l.b + l.c + l.d; });
    var liste = Object.keys(par).sort().map(function (c) { return par[c]; }).filter(function (l) { return l.solde || l.detail.length; });
    var somme = function (lignes) {
      var s = { solde: 0, a: 0, b: 0, c: 0, d: 0, total: 0 };
      lignes.forEach(function (l) { Object.keys(s).forEach(function (k) { s[k] += l[k]; }); });
      return s;
    };
    t.foncier = 0; t.regul = 0;
    SECTIONS.forEach(function (s) {
      var lignes = liste.filter(function (l) { return l.section === s.cle; }), T = somme(lignes);
      t.sections.push({ cle: s.cle, nom: s.nom, avance: s.avance, attente: s.attente, base: !!s.base, lignes: lignes, totaux: T });
      t.foncier += T.total; t.regul += T.a + T.b + T.c + T.d;
    });
    t.hors = liste.filter(function (l) { return l.section === HORS; });
    t.totalHors = somme(t.hors).solde;
    t.forfait = -FORFAIT * t.lots;
    t.foncier += t.forfait;
    return t;
  }

  // Répartit un montant au prorata des parts ; les centimes d'arrondi vont aux plus gros restes.
  // associes : [{ parts }] ; total : parts de la société. Les parts non attribuées restent hors répartition.
  function repartit(montant, associes, total) {
    if (!(total > 0)) return associes.map(function () { return null; });
    var bruts = associes.map(function (x) { return montant * (x.parts || 0) / total; }), l = bruts.map(Math.floor);
    var reste = Math.round(bruts.reduce(function (x, y) { return x + y; }, 0)) - l.reduce(function (x, y) { return x + y; }, 0);
    bruts.map(function (b, i) { return [b - l[i], i]; }).sort(function (x, y) { return y[0] - x[0] || x[1] - y[1]; }).slice(0, Math.max(0, reste)).forEach(function (x) { l[x[1]]++; });
    return l;
  }

  // Annexe 2 de la 2072, au centime : [revenus bruts, frais et charges, intérêts d'emprunt] de chaque associé. Les frais donnent
  // le solde : revenus − frais − intérêts = part du résultat foncier (parts, dans le même ordre), et les totaux restent exacts.
  function annexe2(t, associes, total, parts) {
    var A = t.sections[0].totaux.total, D = -t.sections.filter(function (s) { return s.cle === "interets"; })[0].totaux.total;
    var pa = repartit(A, associes, total), pd = repartit(D, associes, total);
    return associes.map(function (x, i) { return total > 0 ? [pa[i], pa[i] - pd[i] - parts[i], pd[i]] : null; });
  }
  // Déclaration 2044 de l'associé, « Parts de sociétés immobilières » : lignes 111, 112, 113 et 114, en euros entiers. Chaque montant
  // s'arrondit à l'euro le plus proche ; la 114 se calcule sur les montants arrondis, comme sur le formulaire (111 − 112 − 113).
  // Elle peut donc s'écarter de deux euros au plus de la part au centime.
  function report2044(q) {
    var e = q.map(function (c) { return c < 0 ? -Math.round(-c / 100) : Math.round(c / 100); });
    return { l111: e[0], l112: e[1], l113: e[2], l114: e[0] - e[1] - e[2] };
  }

  var api = { annexe2: annexe2, report2044: report2044, SECTIONS: SECTIONS, COLONNES: COLONNES, HORS: HORS, FORFAIT: FORFAIT, classe: classe, classementRevu: classementRevu, REGLES_VERSION: REGLES_VERSION, ligne2072: ligne2072, permis: permis, analyse: analyse, tableau: tableau, partsAffectees: partsAffectees, lotsProposes: lotsProposes, repartit: repartit, ouvertes: ouvertes };
  if (NODE) module.exports = api;
  else racine.Moteur2072 = api;
})(typeof window !== "undefined" ? window : this);
