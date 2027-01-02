/* Le Fil d’Ariane — moteur de « Valorisation et transmission » (transmission.html).
   Fonctions de calcul pures, sans lien avec la page : elles se testent seules (scripts/controle-transmission.js).
   Montants en euros (nombres décimaux), pourcentages en fraction (0,75 pour 75 %).
   Une valeur absente vaut null : elle n'est pas comptée comme un zéro dans les moyennes. */
(function (racine) {
  "use strict";

  // ---------- Barèmes ----------
  // Droits de donation en ligne directe (CGI, art. 777, tableau I) et abattement par enfant (art. 779, I).
  var BAREME_LIGNE_DIRECTE = [
    { jusqua: 8072, taux: 0.05 },
    { jusqua: 12109, taux: 0.10 },
    { jusqua: 15932, taux: 0.15 },
    { jusqua: 552324, taux: 0.20 },
    { jusqua: 902838, taux: 0.30 },
    { jusqua: 1805677, taux: 0.40 },
    { jusqua: Infinity, taux: 0.45 }
  ];
  var ABATTEMENT_ENFANT = 100000;
  var RAPPEL_FISCAL_ANS = 15;
  // Émoluments proportionnels de l'acte de donation (code de commerce, art. A444-67 et tableau
  // annexé), hors taxes. Ce sont les taux de la vente multipliés par 1,25. À vérifier sur l'arrêté
  // tarifaire en vigueur : l'outil les affiche et les laisse modifier.
  var BAREME_EMOLUMENTS_DONATION = [
    { jusqua: 6500, taux: 0.04837 },
    { jusqua: 17000, taux: 0.01995 },
    { jusqua: 60000, taux: 0.01330 },
    { jusqua: Infinity, taux: 0.00998 }
  ];
  var TVA = 0.20;
  // Valeur de la nue-propriété selon l'âge de l'usufruitier (CGI, art. 669, I).
  var NUE_PROPRIETE = [
    { moinsDe: 21, np: 0.10 }, { moinsDe: 31, np: 0.20 }, { moinsDe: 41, np: 0.30 }, { moinsDe: 51, np: 0.40 },
    { moinsDe: 61, np: 0.50 }, { moinsDe: 71, np: 0.60 }, { moinsDe: 81, np: 0.70 }, { moinsDe: 91, np: 0.80 },
    { moinsDe: Infinity, np: 0.90 }
  ];
  var TAUX_DUTREIL = 0.75;       // exonération partielle (CGI, art. 787 B)
  var AGE_REDUCTION_790 = 70;    // réduction de 50 % des droits (CGI, art. 790)

  // ---------- Outils ----------
  function nombre(x) { return typeof x === "number" && isFinite(x); }
  // Texte saisi (« 1 234,56 », « 20 % », « +10 000 », « −10 000 ») -> nombre, ou null si vide ou
  // illisible. Les points sont des séparateurs de milliers quand la saisie ne laisse pas de doute
  // (« 85.000,00 », « 1.250.000 ») ; un point seul reste une décimale (« 4.837 »).
  function lit(txt) {
    if (nombre(txt)) return txt;
    var s = String(txt === undefined || txt === null ? "" : txt).replace(/[\s  €%]/g, "").replace(/\u2212/g, "-").replace(/^\+/, "");
    if (/^-?\d{1,3}(\.\d{3})+,\d*$/.test(s) || /^-?\d{1,3}(\.\d{3}){2,}$/.test(s)) s = s.replace(/\./g, "");
    s = s.replace(",", ".");
    if (s === "" || !/^-?\d*\.?\d*$/.test(s) || s === "." || s === "-" || s === "-.") return null;
    return parseFloat(s);
  }
  // Même lecture pour un montant en euros, avec les écritures admises dans tous les outils (ecritureMontant, commun.js) :
  // point des milliers (« 12.000 », « 1.250,00 »), négatif entre parenthèses ou avec le moins à la fin, « EUR ».
  function litMontant(txt) {
    if (nombre(txt)) return txt;
    var t = String(txt === undefined || txt === null ? "" : txt).trim();
    if (/[\t\r\n]/.test(t)) return null;   // plusieurs cellules collées
    var s = t.replace(/[\s\u00a0\u202f€]/g, "").replace(/^EUR|EUR$/i, "").replace(/[\u2212\u2013]/g, "-");
    var p = /^\(([\d.,]+)\)$/.exec(s), m = /^([\d.,]+)-$/.exec(s);
    if (p) s = "-" + p[1]; else if (m) s = "-" + m[1];
    if (/^[+-]?[1-9]\d{0,2}(\.\d{3})+(,\d*)?$/.test(s)) s = s.replace(/\./g, "");
    return lit(s);
  }
  function arrondi(x) { return Math.round(x); }

  // Moyenne pondérée des seules valeurs renseignées : le diviseur est la somme des pondérations
  // des exercices qui ont une valeur. Un exercice vide ne compte donc ni au numérateur ni au
  // dénominateur (correction du classeur d'origine : moyenne sur trois ans avec un exercice vide,
  // diviseur 10 écrit en dur).
  // valeurs : tableau de nombres ou null ; poids : tableau de pondérations (null ou 0 : exercice écarté).
  function moyennePonderee(valeurs, poids) {
    var somme = 0, total = 0, n = 0;
    for (var i = 0; i < valeurs.length; i++) {
      var v = valeurs[i], p = poids[i];
      if (!nombre(v) || !nombre(p) || p <= 0) continue;
      somme += v * p; total += p; n++;
    }
    return total > 0 ? { valeur: somme / total, exercices: n, diviseur: total } : { valeur: null, exercices: 0, diviseur: 0 };
  }

  // Barème progressif : montant imposé par tranches.
  function parTranches(base, bareme) {
    var reste = Math.max(0, base), bas = 0, du = 0, detail = [];
    for (var i = 0; i < bareme.length && reste > 0; i++) {
      var largeur = bareme[i].jusqua - bas, dans = Math.min(reste, largeur);
      if (dans > 0) { du += dans * bareme[i].taux; detail.push({ de: bas, a: bas + dans, taux: bareme[i].taux, montant: dans * bareme[i].taux }); }
      reste -= dans; bas = bareme[i].jusqua;
    }
    return { montant: du, detail: detail };
  }

  function tauxNuePropriete(age) {
    if (!nombre(age)) return null;
    for (var i = 0; i < NUE_PROPRIETE.length; i++) if (age < NUE_PROPRIETE[i].moinsDe) return NUE_PROPRIETE[i].np;
    return 0.9;
  }

  // ---------- Société d'exploitation ----------
  // s : { exercices: [{ poids, ca, ebe, rex, cp, remReel, remNorm, loyerReel, loyerMarche, cbRedev, cbAmort,
  //                     nrCharges, nrProduits, participation, autres, … }], coefReel, coefNorm, mEbe, mRex, mCa, methode, decote }
  // Retraitements, exercice par exercice, avant la moyenne :
  //  - rémunération du dirigeant : écart entre la rémunération réelle chargée et la normative chargée ;
  //  - loyer : écart entre le loyer réel et le loyer de marché ;
  //  - crédit-bail : redevances ajoutées à l'EBE ; au REX, redevances moins l'amortissement théorique ;
  //  - éléments non récurrents : charges non récurrentes moins produits non récurrents ;
  //  - participation des salariés : déduite (charge de personnel, sous le REX dans le compte de résultat) ;
  //  - autres retraitements : montant signé, ajouté tel quel (provisions de confort, crédits d'impôt…).
  // Liste reprise du guide de la DGFiP « L'évaluation des entreprises et des titres de sociétés » (fiche 1).
  // Tous s'ajoutent à l'EBE et au REX, sauf le crédit-bail qui n'a pas le même effet sur les deux.
  // Approches par l'EBE et le REX : multiple − dette nette (dettes financières − trésorerie nette). Les provisions
  // (comptes 15) n'en sont pas retirées : elles sont signalées, et déduites de l'actif net réévalué et de la holding.
  // Dettes financières ou trésorerie non renseignées : pas de valeur, plutôt qu'une dette comptée pour zéro.
  function valoriseExploitation(s) {
    var ex = s.exercices || [], poids = ex.map(function (e) { return e.poids; });
    var coefR = nombre(s.coefReel) ? s.coefReel : 1, coefN = nombre(s.coefNorm) ? s.coefNorm : 1;
    var n = function (v) { return nombre(v) ? v : 0; };
    var aucun = function (e, cles) { return cles.every(function (c) { return !nombre(e[c]); }); };
    var ecarts = ex.map(function (e) {
      if (aucun(e, ["remReel", "remNorm"])) return 0;
      return n(e.remReel) * coefR - n(e.remNorm) * coefN;
    });
    var loyer = ex.map(function (e) { return aucun(e, ["loyerReel", "loyerMarche"]) ? 0 : n(e.loyerReel) - n(e.loyerMarche); });
    var cbEbe = ex.map(function (e) { return n(e.cbRedev); });
    var cbRex = ex.map(function (e) { return n(e.cbRedev) - n(e.cbAmort); });
    var nr = ex.map(function (e) { return n(e.nrCharges) - n(e.nrProduits); });
    var part = ex.map(function (e) { return -n(e.participation); });
    var autres = ex.map(function (e) { return n(e.autres); });
    var ajoutsEbe = ex.map(function (e, i) { return ecarts[i] + loyer[i] + cbEbe[i] + nr[i] + part[i] + autres[i]; });
    var ajoutsRex = ex.map(function (e, i) { return ecarts[i] + loyer[i] + cbRex[i] + nr[i] + part[i] + autres[i]; });
    var ebeN = ex.map(function (e, i) { return nombre(e.ebe) ? e.ebe + ajoutsEbe[i] : null; });
    var rexN = ex.map(function (e, i) { return nombre(e.rex) ? e.rex + ajoutsRex[i] : null; });
    var ca = moyennePonderee(ex.map(function (e) { return e.ca; }), poids);
    var ebe = moyennePonderee(ebeN, poids), rex = moyennePonderee(rexN, poids);
    var dettesFin = derniere(ex, "dettesFin"), treso = derniere(ex, "treso"), provisions = derniere(ex, "provisions");
    var detteNette = nombre(dettesFin.valeur) && nombre(treso.valeur) ? dettesFin.valeur - treso.valeur : null;
    var m = {};
    m.ebe = nombre(ebe.valeur) && detteNette !== null ? s.mEbe * ebe.valeur - detteNette : null;
    m.rex = nombre(rex.valeur) && detteNette !== null ? s.mRex * rex.valeur - detteNette : null;
    m.ca = nombre(ca.valeur) ? s.mCa * ca.valeur : null;
    m.moyenne = nombre(m.ebe) && nombre(m.rex) ? (m.ebe + m.rex) / 2 : null;
    var avant = m[s.methode], decote = nombre(s.decote) ? s.decote : 0;
    return {
      moyennes: { ca: ca, ebeNormatif: ebe, rexNormatif: rex }, ebeNormatifs: ebeN, rexNormatifs: rexN, ecarts: ecarts,
      retraitements: { loyer: loyer, cbEbe: cbEbe, cbRex: cbRex, nr: nr, part: part, autres: autres }, ajoutsEbe: ajoutsEbe, ajoutsRex: ajoutsRex,
      dettesFin: dettesFin, treso: treso, detteNette: detteNette, provisions: provisions, methodes: m, avantDecote: nombre(avant) ? avant : null,
      decote: nombre(avant) ? -avant * decote : null, valeur: nombre(avant) ? avant * (1 - decote) : null,
      coefsDifferents: nombre(s.coefReel) && nombre(s.coefNorm) && s.coefReel !== s.coefNorm &&
        ex.some(function (e) { return !aucun(e, ["remReel", "remNorm"]); })
    };
  }
  // Dernier exercice renseigné pour une rubrique (le plus à droite).
  function derniere(ex, cle) {
    for (var i = ex.length - 1; i >= 0; i--) if (nombre(ex[i][cle])) return { valeur: ex[i][cle], index: i };
    return { valeur: null, index: -1 };
  }

  // ---------- Société immobilière ----------
  // La valeur comptable brute du bien est affichée pour mémoire : elle n'entre pas dans la moyenne,
  // qui ne réunit que des valeurs de marché (rendement, expertise).
  // s : { exercices, valeurBrute, loyer, taux, expertise, methode: rendement|expertise|moyenne, plancher, decote }
  function valoriseImmobiliere(s) {
    var ex = s.exercices || [];
    var loyer = nombre(s.loyer) ? s.loyer : derniere(ex, "ca").valeur;
    var rendement = nombre(loyer) && nombre(s.taux) && s.taux > 0 ? loyer / s.taux : null;
    var expertise = nombre(s.expertise) && s.expertise > 0 ? s.expertise : null;
    var bien = null;
    if (s.methode === "rendement") bien = rendement;
    else if (s.methode === "expertise") bien = expertise;
    else {
      var l = [rendement, expertise].filter(nombre);
      bien = l.length ? l.reduce(function (a, b) { return a + b; }, 0) / l.length : null;
    }
    var ac = derniere(ex, "ac"), dettes = derniere(ex, "dettes"), provisions = derniere(ex, "provisions");
    var anr = nombre(bien) ? bien + (ac.valeur || 0) - (dettes.valeur || 0) - (provisions.valeur || 0) : null;
    var avant = nombre(anr) ? (s.plancher && anr < 0 ? 0 : anr) : null, decote = nombre(s.decote) ? s.decote : 0;
    return {
      loyer: loyer, loyerDuCA: !nombre(s.loyer) && nombre(loyer), rendement: rendement, expertise: expertise,
      valeurBrute: nombre(s.valeurBrute) ? s.valeurBrute : derniere(ex, "aib").valeur, bien: bien,
      actifCirculant: ac, dettes: dettes, provisions: provisions, anr: anr, plancherApplique: !!(s.plancher && nombre(anr) && anr < 0),
      avantDecote: avant, decote: nombre(avant) ? -avant * decote : null, valeur: nombre(avant) ? avant * (1 - decote) : null
    };
  }

  // ---------- Holding transmise et Dutreil ----------
  // actifs : [{ libelle, montant, eligible, participation }] — participations (valeur retenue × détention)
  // et autres actifs ; dettes ; decote ; pctTransmis.
  // Le ratio Dutreil rapporte les actifs cochés « éligibles » au total des actifs (bruts de dettes).
  // Le choix des actifs éligibles reste celui du collaborateur : il est affiché ligne par ligne.
  function valoriseHolding(h) {
    var actifs = h.actifs || [], total = 0, eligibles = 0;
    actifs.forEach(function (a) { if (nombre(a.montant)) { total += a.montant; if (a.eligible) eligibles += a.montant; } });
    var dettes = nombre(h.dettes) ? h.dettes : 0, decote = nombre(h.decote) ? h.decote : 0;
    var avant = total - dettes, valeur = avant * (1 - decote), pct = nombre(h.pctTransmis) ? h.pctTransmis : 1;
    return {
      totalActifs: total, actifsEligibles: eligibles, dettes: dettes, avantDecote: avant, decote: -avant * decote, valeur: valeur,
      quotePart: valeur * pct, ratioDutreil: total > 0 ? Math.max(0, Math.min(1, eligibles / total)) : 0
    };
  }

  // ---------- Donation ----------
  // d : { quotePart (valeur en pleine propriété transmise), dutreil (bool), ratio, tauxDutreil, age, enfants,
  //       anterieur (donations du même donateur depuis moins de 15 ans, par enfant), mode: "np"|"pp",
  //       baremeEmoluments, remise (fraction, sur la part d'assiette au-delà de 100 000 €), tva,
  //       clauseUsufruit : false si les statuts ne limitent pas le vote de l'usufruitier à l'affectation des bénéfices ;
  //       une donation en nue-propriété perd alors le Dutreil (CGI, art. 787 B). La pleine propriété n'est pas concernée. }
  function donation(d) {
    if (d.mode === "np" && d.clauseUsufruit === false) d = Object.assign({}, d, { dutreil: false });
    var enfants = Math.max(1, Math.round(d.enfants || 1));
    var abattementDutreil = d.dutreil ? (nombre(d.ratio) ? d.ratio : 0) * (nombre(d.tauxDutreil) ? d.tauxDutreil : TAUX_DUTREIL) : 0;
    var apresDutreil = d.quotePart * (1 - abattementDutreil);
    var np = tauxNuePropriete(d.age);
    var fraction = d.mode === "np" ? (np === null ? 1 : np) : 1;
    var imposable = apresDutreil * fraction, parEnfant = imposable / enfants;
    // Rappel fiscal : les donations des quinze dernières années consomment d'abord l'abattement,
    // puis les premières tranches du barème. Les droits dus sont la différence entre le barème
    // appliqué au cumul et le barème appliqué aux donations antérieures.
    var anterieur = nombre(d.anterieur) && d.anterieur > 0 ? d.anterieur : 0;
    var abattementDispo = Math.max(0, ABATTEMENT_ENFANT - anterieur);
    var taxableAnterieur = Math.max(0, anterieur - ABATTEMENT_ENFANT);
    var taxable = Math.max(0, parEnfant - abattementDispo);
    var droitsBruts = parTranches(taxableAnterieur + taxable, BAREME_LIGNE_DIRECTE).montant - parTranches(taxableAnterieur, BAREME_LIGNE_DIRECTE).montant;
    // Réduction de 50 % (CGI, art. 790) : donation en pleine propriété de titres sous Dutreil, donateur de moins de 70 ans.
    // Exclue dès qu'il y a démembrement, et si aucun titre n'est exonéré au titre du Dutreil.
    // Holding interposée : la réduction ne porte que sur les droits de la fraction éligible (BOI-ENR-DMTG-20-30-20-50, § 40).
    // Comme dans l'exemple du § 45, cette fraction (après exonération) est liquidée en premier, dans les tranches basses ;
    // les droits du reste s'y ajoutent. L'abattement imputé d'abord sur elle est une interprétation : le BOFiP ne le règle pas.
    var eligibleParEnfant = d.dutreil ? d.quotePart * (nombre(d.ratio) ? d.ratio : 0) * (1 - (nombre(d.tauxDutreil) ? d.tauxDutreil : TAUX_DUTREIL)) * fraction / enfants : 0;
    var droitsEligibles = parTranches(taxableAnterieur + Math.max(0, eligibleParEnfant - abattementDispo), BAREME_LIGNE_DIRECTE).montant - parTranches(taxableAnterieur, BAREME_LIGNE_DIRECTE).montant;
    var conditions790 = { pleinePropriete: d.mode === "pp", dutreil: !!d.dutreil, titres: abattementDutreil > 0, age: nombre(d.age) && d.age < AGE_REDUCTION_790 };
    var reduction790 = conditions790.pleinePropriete && conditions790.dutreil && conditions790.titres && conditions790.age ? droitsEligibles * 0.5 : 0;
    var droitsParEnfant = droitsBruts - reduction790;
    var emol = emoluments(d.quotePart, d.baremeEmoluments || BAREME_EMOLUMENTS_DONATION, d.remise, nombre(d.tva) ? d.tva : TVA);
    return {
      mode: d.mode, tauxNP: np, fraction: fraction, abattementDutreil: abattementDutreil, exonereDutreil: d.quotePart * abattementDutreil,
      apresDutreil: apresDutreil, imposable: imposable, parEnfant: parEnfant, enfants: enfants,
      abattementDispo: abattementDispo, abattementUtilise: Math.min(parEnfant, abattementDispo), taxableParEnfant: taxable, taxableAnterieur: taxableAnterieur,
      droitsBrutsParEnfant: droitsBruts, eligibleParEnfant: eligibleParEnfant, droitsEligiblesParEnfant: droitsEligibles, conditions790: conditions790, reduction790ParEnfant: reduction790,
      droitsParEnfant: droitsParEnfant, droits: droitsParEnfant * enfants, emoluments: emol, total: droitsParEnfant * enfants + emol.ttc
    };
  }

  // Émoluments proportionnels de l'acte, calculés sur la valeur en pleine propriété des biens
  // donnés, même en cas de démembrement. remise : fraction accordée sur la part d'émoluments qui
  // correspond à l'assiette au-delà de 100 000 € (code de commerce, art. L444-2), 0 par défaut.
  function emoluments(assiette, bareme, remise, tva) {
    var b = parTranches(assiette, bareme), r = nombre(remise) && remise > 0 ? remise : 0;
    var auDela = r ? parTranches(assiette, bareme).montant - parTranches(Math.min(assiette, 100000), bareme).montant : 0;
    var ht = b.montant - auDela * r;
    return { assiette: assiette, bruts: b.montant, detail: b.detail, remise: auDela * r, ht: ht, tva: ht * tva, ttc: ht * (1 + tva) };
  }

  // ---------- Lecture d'une balance collée ----------
  // Une ligne par compte : le numéro de compte est la première cellule faite de chiffres, les
  // montants sont en fin de ligne, chacun dans sa colonne (cellule vide : zéro). format : "comparative" (solde N, solde N-1), "solde" (un solde),
  // "debitcredit" (débit, crédit). Soldes signés : débit positif, crédit négatif ; une balance
  // dont les produits sont positifs et les charges négatives est retournée.
  // Les points suivent la règle des champs en euros (litMontant) : « 85.000 » vaut 85 000.
  function montant(t) {
    var s = String(t).replace(/[\s  €]/g, "").replace(/\u2212/g, "-");
    if (/^\(.*\)$/.test(s)) s = "-" + s.slice(1, -1);
    if (/-$/.test(s)) s = "-" + s.slice(0, -1);
    if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
    if (/^-?[\d.]*,\d+$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
    else if (/^-?[1-9]\d{0,2}(\.\d{3})+-?$/.test(s)) s = s.replace(/\./g, "");
    else s = s.replace(/,/g, "");
    return s !== "" && /^-?\d*\.?\d+$/.test(s) ? parseFloat(s) : NaN;
  }
  // Tiret seul dans sa cellule (« - », « -   € » : zéro au format Comptabilité d'un tableur) : une cellule vide.
  function cellulesBalance(ligne) {
    return ligne.split(ligne.indexOf("\t") !== -1 ? "\t" : ";").map(function (x) { return /^[-\u2212–—][\s€]*$/.test(x.trim()) ? "" : x.trim(); });
  }
  // Ligne de total (« TOTAL » avant tout numéro) : son montant sans décimales n'est pas un compte.
  function indexCompte(c) {
    for (var i = 0; i < c.length; i++) {
      if (/^(sous[- ]?)?tota(l|ux)(?![a-zà-ÿ])/i.test(c[i])) return -1;
      if (/^\d{2,12}$/.test(c[i])) return i;
    }
    return -1;
  }
  // Lignes sans numéro de compte (« Résultat », « Classe 2 ») : leur premier montant sans décimales serait pris pour
  // un compte. Elles ont un texte avant ce nombre, qui est à droite de la colonne des comptes, la plus fréquente
  // (à égalité, la plus à gauche). Rend une fonction ligne -> vrai si la ligne n'est pas un compte.
  function sansCompte(lignes) {
    var rangs = {}, rang = null;
    lignes.forEach(function (ligne) { var k = indexCompte(cellulesBalance(ligne)); if (k >= 0) rangs[k] = (rangs[k] || 0) + 1; });
    Object.keys(rangs).map(Number).sort(function (a, b) { return a - b; }).forEach(function (k) { if (rang === null || rangs[k] > rangs[rang]) rang = k; });
    return function (ligne) {
      var c = cellulesBalance(ligne), k = indexCompte(c);
      return k > rang && c.slice(0, k).some(Boolean);
    };
  }
  // Colonnes de montants du tableau collé : celles qui suivent la dernière colonne de texte. Une
  // cellule vide y garde sa place (« Débit » vide et « Crédit » rempli) : elle vaut zéro.
  function colonnesMontants(lignes) {
    var textes = [], montants = [], rangs = {}, rang = 0, debut, largeur = 0, cols = [];
    lignes.forEach(function (ligne) {
      var c = cellulesBalance(ligne), k = indexCompte(c);
      if (k < 0) return;
      rangs[k] = (rangs[k] || 0) + 1;
      if (!(rangs[rang] >= rangs[k])) rang = k;
      largeur = Math.max(largeur, c.length);
      for (var i = k + 1; i < c.length; i++) {
        if (c[i] === "") continue;
        if (isNaN(montant(c[i]))) textes[i] = (textes[i] || 0) + 1; else montants[i] = (montants[i] || 0) + 1;
      }
    });
    debut = rang + 1;
    for (var i = debut; i < largeur; i++) if ((textes[i] || 0) > (montants[i] || 0)) debut = i + 1;
    for (i = debut; i < largeur; i++) cols.push(i);
    var remplies = cols.filter(function (i) { return montants[i]; });
    return { remplies: remplies, toutes: cols };
  }
  // Clôtures lues dans un texte : [exercice N, exercice N-1]. Avec une période (« du … au … »,
  // « ouvert le … et clos le … »), N est la date de fin, N-1 la veille de l'ouverture. Sans période,
  // les deux premières dates du texte.
  function clotures(texte) {
    var re = /\d{2}\/\d{2}\/\d{4}/g, l = [], m;
    while ((m = re.exec(texte))) {
      var d = new Date(Date.UTC(+m[0].slice(6), +m[0].slice(3, 5) - 1, +m[0].slice(0, 2)));
      l.push({ texte: m[0], jour: d, debut: m.index, fin: m.index + 10 });
    }
    var veille = function (x, n) { return new Date(x.getTime() + n * 86400000); };
    for (var i = 0; i + 1 < l.length; i++) {
      var a = l[i], b = l[i + 1], entre = texte.slice(a.fin, b.debut), jours = (b.jour - a.jour) / 86400000;
      if (!(jours > 0 && jours < 732) || entre.length > 60) continue;
      var finDeMois = veille(a.jour, 1).getUTCDate() === 1;
      if (/^\s*au(?![a-zà-ÿ])/i.test(entre) || /^[^.\d]*cl(os|ôtur)/i.test(entre) && /ouver[^\d]*$/i.test(texte.slice(0, a.debut)) || (/^[\s;:\-–]*$/.test(entre) && !finDeMois)) {
        var v = veille(a.jour, -1), deux = function (x) { return (x < 10 ? "0" : "") + x; };
        return [b.texte, deux(v.getUTCDate()) + "/" + deux(v.getUTCMonth() + 1) + "/" + v.getUTCFullYear()];
      }
    }
    return l.slice(0, 2).map(function (x) { return x.texte; });
  }
  // Balance à six colonnes (ouverture, mouvements, soldes, chacun en débit et crédit) : reconnue par le calcul,
  // sur toutes les lignes, ouverture + mouvements = solde (ou total des mouvements, ouverture comprise = solde).
  // Rend les six colonnes, ou null.
  function sixColonnes(lignes, cols) {
    for (var d = 0; d + 6 <= cols.length; d++) {
      var six = cols.slice(d, d + 6), net = true, cumul = true, remplie = false;
      lignes.forEach(function (ligne) {
        var c = cellulesBalance(ligne), k = indexCompte(c);
        if (k < 0 || k >= six[0]) return;
        var v = six.map(function (i) { return c[i] ? montant(c[i]) : 0; });
        if (v.some(isNaN)) return;
        var solde = v[4] - v[5], mouvement = v[2] - v[3];
        if (Math.abs(solde) > 0.005) remplie = true;
        if (Math.abs(v[0] - v[1] + mouvement - solde) > 0.011) net = false;
        if (Math.abs(mouvement - solde) > 0.011) cumul = false;
      });
      if (remplie && (net || cumul)) return six;
    }
    return null;
  }
  // Sous-totaux collés avec les comptes (« 10 », « 512 ») : écartés, ils compteraient deux fois. Un sous-total est
  // égal à la somme des comptes plus longs de même racine, en N comme en N-1 ; un compte court sans compte plus
  // long, ou d'un autre montant, est un compte. Montants en euros entiers : chaque compte et le sous-total sont arrondis
  // à part, d'où un écart d'un demi-euro au plus pour chacun. Seul cas écarté sans cette égalité : deux ou trois chiffres
  // au-dessus de comptes plus longs, dans un plan à six chiffres ou plus. Un compte écarté dont l'absence, à elle
  // seule, déséquilibre la balance est repris, sauf une racine de deux chiffres ou si d'autres sous-totaux sont
  // écartés : le compte manquant est alors ailleurs.
  // Rend { comptes, repris (écartés à tort par l'égalité), douteux (écartés sans égalité), ecartN, ecartP (somme des soldes, 0 à l'arrondi près) }.
  function sansSousTotaux(comptes) {
    var gardes = [], ecartes = [], douteux = [], maxi = Math.max.apply(null, comptes.map(function (l) { return l.compte.length; }).concat([0]));
    var somme = function (l, cle) { return l.reduce(function (t, x) { return t + (x[cle] || 0); }, 0); };
    var egal = function (a, b, marge) { return Math.abs(a - b) < 0.011 + (marge || 0); };
    var entier = function (l) { return l.n % 1 === 0 && (l.p || 0) % 1 === 0; }, arrondie = comptes.every(entier);
    comptes.slice().sort(function (a, b) { return b.compte.length - a.compte.length; }).forEach(function (l) {
      var longs = gardes.filter(function (x) { return x.compte.length > l.compte.length && x.compte.indexOf(l.compte) === 0; });
      var marge = arrondie ? (longs.length + 1) / 2 : (entier(l) ? 0.5 : 0);
      if (longs.length && egal(somme(longs, "n"), l.n, marge) && egal(somme(longs, "p"), l.p || 0, marge)) ecartes.push(l);
      else if (longs.length && maxi >= 6 && l.compte.length < 4) douteux.push(l);
      else gardes.push(l);
    });
    // Arrondis d'une balance en euros entiers : ils se compensent en partie, l'écart croît comme la racine du nombre de comptes.
    var marge = arrondie ? Math.max(1, Math.sqrt(gardes.length)) : 0;
    var manque = -somme(gardes, "n"), repris = [];
    if (!egal(manque, 0, marge)) {
      if (douteux.length && egal(somme(douteux, "n"), manque, marge)) repris = douteux;
      else {
        repris = (ecartes.length === 1 && ecartes[0].compte.length > 2 ? ecartes : []).concat(douteux).filter(function (l) { return egal(l.n, manque, marge); });
        if (repris.length !== 1) repris = [];
      }
    }
    var retenus = comptes.filter(function (l) { return gardes.indexOf(l) !== -1 || repris.indexOf(l) !== -1; });
    var ecart = function (cle) { var t = somme(retenus, cle); return egal(t, 0, marge) ? 0 : Math.round(t * 100) / 100; };
    var numeros = function (l) { return l.map(function (x) { return x.compte; }); };
    return { comptes: retenus, repris: numeros(repris.filter(function (l) { return ecartes.indexOf(l) !== -1; })),
             douteux: numeros(douteux.filter(function (l) { return repris.indexOf(l) === -1; })), ecartN: ecart("n"), ecartP: ecart("p") };
  }
  function lireBalance(texte, format) {
    var comptes = [], rejets = 0, perdues = [], entetes = [], lignes = String(texte || "").split(/\r?\n/), horsCompte = sansCompte(lignes);
    function perd(ligne) { rejets++; perdues.push(ligne); }
    lignes = lignes.filter(function (ligne) { if (!horsCompte(ligne)) return true; perd(ligne); return false; });
    var colonnes = colonnesMontants(lignes), cols = colonnes.remplies;
    // Débit ou crédit entièrement vide : la position de la colonne dit lequel des deux est rempli.
    if (format === "debitcredit" && cols.length < 2) cols = colonnes.toutes;
    // Six colonnes : le solde de clôture est dans les deux dernières, quel que soit le format choisi.
    var six = sixColonnes(lignes, colonnes.toutes);
    if (six) cols = six;
    // Plus de colonnes que le format n'en lit, sans qu'une troisième soit la différence des deux premières.
    var enTrop = !six && cols.length > 2, ecart = enTrop && format !== "solde";
    lignes.forEach(function (ligne) {
      if (!ligne.trim()) return;
      var c = cellulesBalance(ligne), iCompte = indexCompte(c);
      if (iCompte < 0) {
        if (/\d{2}\/\d{2}\/\d{4}/.test(ligne)) entetes.push(ligne);
        else if (!/compte|intitul|total/i.test(ligne)) perd(ligne);
        return;
      }
      var fin = c.length;
      while (fin > iCompte + 1 && c[fin - 1] === "") fin--;
      var debut = fin;
      while (debut > iCompte + 1 && !isNaN(montant(c[debut - 1]))) debut--;
      var m = c.slice(debut, fin).map(montant);
      // Ligne alignée sur le tableau : montants pris à leur colonne. Sinon (ligne décalée), en fin de ligne.
      var places = cols.map(function (i) { return c[i] || ""; });
      if (cols.length && iCompte < cols[0] && places.some(Boolean) && places.every(function (x) { return x === "" || !isNaN(montant(x)); })) {
        m = places.map(function (x) { return x === "" ? 0 : montant(x); });
        debut = cols[0];
        if (six) m = [m[4] - m[5]];
        else if (ecart && Math.abs(Math.abs(m[0] - m[1]) - Math.abs(m[2])) > 0.011) ecart = false;
      } else if (six) { perd(ligne); return; }
      if (!m.length) { perd(ligne); return; }
      var intitule = c.slice(iCompte + 1, debut).filter(Boolean)[0] || "";
      var n, p = null;
      if (six) n = m[0];
      else if (format === "debitcredit") { if (m.length < 2) { perd(ligne); return; } n = m[0] - m[1]; }
      else if (format === "solde") n = m[0];
      else { n = m[0]; p = m.length > 1 ? m[1] : null; }
      comptes.push({ compte: c[iCompte], intitule: intitule, n: n, p: p });
    });
    var tri = sansSousTotaux(comptes);
    comptes = tri.comptes;
    var retourne = false, sens = "inconnu";
    var s6 = 0, s7 = 0;
    comptes.forEach(function (l) { if (l.compte[0] === "6") s6 += l.n; if (l.compte[0] === "7") s7 += l.n; });
    if (s6 >= 0 && s7 <= 0) sens = "debit";
    else if (s6 <= 0 && s7 >= 0) { sens = "credit"; retourne = true; }
    if (retourne) comptes.forEach(function (l) { l.n = -l.n; if (l.p !== null) l.p = -l.p; });
    // Colonne N-1 faite de zéros (premier exercice) : pas d'exercice N-1.
    if (!comptes.some(function (l) { return l.p; })) comptes.forEach(function (l) { l.p = null; });
    return { comptes: comptes, rejets: rejets, lignesRejetees: perdues, dates: clotures(entetes.join("\n")), sens: sens, retourne: retourne, comparative: comptes.some(function (l) { return l.p !== null; }),
             sixColonnes: !!six, colonnesEnTrop: enTrop && !ecart ? cols.length : 0,
             ecartN: retourne ? -tri.ecartN : tri.ecartN, ecartP: retourne ? -tri.ecartP : tri.ecartP, repris: tri.repris, douteux: tri.douteux };
  }

  // Rubriques d'un exercice tirées des soldes (débit positif) : cle "n" ou "p".
  function agregats(comptes, cle) {
    var S = function () {
      var prefixes = Array.prototype.slice.call(arguments), t = 0;
      comptes.forEach(function (l) {
        var v = l[cle];
        if (!nombre(v)) return;
        for (var i = 0; i < prefixes.length; i++) if (l.compte.indexOf(prefixes[i]) === 0) { t += v; return; }
      });
      return t;
    };
    var present = comptes.some(function (l) { return nombre(l[cle]); });
    if (!present) return null;
    var r = {};
    r.ca = -S("70");
    r.personnel = S("64");
    // Quote-part de subvention d'investissement (747) : produit sans encaissement, hors de l'EBE sauf choix du
    // cabinet (option de l'outil, qui ajoute q747). Elle reste dans le résultat d'exploitation.
    r.q747 = -S("747");
    r.ebe = -S("70", "71", "72", "74") - S("60", "61", "62", "63", "64") - r.q747;
    // Quotes-parts de résultat sur opérations faites en commun (755, 655) : après le résultat
    // d'exploitation (cases GH et GI de la 2052), mais dans le résultat courant.
    var commun = -S("755", "655");
    r.rex = -S("70", "71", "72", "73", "74", "75", "781", "791") - S("60", "61", "62", "63", "64", "65", "681") - commun;
    // Cessions d'immobilisations (757 − 657) : dans le résultat d'exploitation depuis le règlement ANC 2022-06, mais ponctuelles.
    r.cessions = -S("757", "657");
    r.rf = -S("76", "786", "796") - S("66", "686");
    r.rcai = r.rex + commun + r.rf;
    r.rexc = -S("77", "787", "797") - S("67", "687");
    r.is = S("69") - S("691");   // hors participation des salariés (691), comme la case HK de la 2053
    r.resultat = -S("6", "7");
    r.cp = -S("10", "11", "12", "13", "14") + (S("6", "7") !== 0 ? r.resultat : 0);
    // Versements restant à effectuer sur titres non libérés (269, 279) : une dette, pas une
    // diminution des titres (« Dettes sur immobilisations », case DZ de la 2051).
    var aVerser = -S("269", "279");
    r.aib = S("20", "21", "22", "23", "25", "26", "27") + aVerser;
    r.ain = r.aib + S("28", "29");
    r.treso = S("50", "51", "52", "53", "54", "59");   // nette des dépréciations (59), comme les cases CF et CD nettes
    // Hors de l'actif circulant et des dettes, comme sur la 2050 et la 2051 : primes de remboursement
    // (169, case CM), frais d'émission (481, CW), différences de conversion (476, CN et 477, ED).
    var emprunts = -S("16", "17") + S("169"), ac = S("3"), dettes = emprunts + aVerser, soldes45 = [], tresoActif = 0;
    // Détail du passif : emprunts (16, 17, hors 169), titres à libérer (269, 279, 509), comptes courants créditeurs (45, un par compte),
    // fournisseurs (40), dettes fiscales et sociales (42 à 44), concours bancaires (5), autres.
    var passif = { emprunts: emprunts, titresALiberer: aVerser, comptesCourants: [], fournisseurs: 0, fiscalesSociales: 0, banques: 0, autres: 0 };
    comptes.forEach(function (l) {
      var v = l[cle], k = l.compte;
      if (!nombre(v) || v === 0 || /^(476|477|481)/.test(k)) return;
      if ((k[0] === "4" && k.indexOf("49") !== 0) || (k[0] === "5" && k.indexOf("59") !== 0)) {
        if (v > 0) ac += v; else dettes -= v;
        if (v < 0) {
          if (k.indexOf("45") === 0) passif.comptesCourants.push({ compte: k, intitule: l.intitule, montant: -v });
          else if (k.indexOf("40") === 0) passif.fournisseurs -= v;
          else if (/^4[234]/.test(k)) passif.fiscalesSociales -= v;
          else if (k.indexOf("509") === 0) {   // versements restant à effectuer sur VMP : ni concours bancaire, ni trésorerie négative (EH)
            passif.titresALiberer -= v;
            r.treso -= v;
          }
          else if (k[0] === "5") passif.banques -= v;
          else passif.autres -= v;
        }
        if (k[0] === "5" && v > 0) tresoActif += v;
        if (k.indexOf("45") === 0 && v > 0) soldes45.push({ compte: k, intitule: l.intitule, montant: v });
      }
      if (/^(49|59)/.test(k)) ac += v;   // dépréciations (créditrices) : en moins de l'actif circulant
      if (k.indexOf("59") === 0) tresoActif += v;   // et, pour les comptes financiers, de la trésorerie
    });
    r.ac = ac;
    r.tresoActif = tresoActif;
    r.dettes = dettes;
    // Dettes financières, pour la dette nette : emprunts et comptes courants créditeurs. Les découverts sont déjà dans la trésorerie nette.
    r.dettesFin = passif.comptesCourants.reduce(function (t, x) { return t + x.montant; }, emprunts);
    r.provisions = -S("15");   // provisions pour risques et charges : hors des dettes (case DR de la 2051)
    r.bilan = r.ain + ac + S("169", "476", "481");
    // Créances rattachées (267, 268 et leurs dépréciations) : des créances, pas des titres du cadre 02
    // (case BB de la 2050, distincte de CS). Elles restent dans les autres immobilisations.
    r.participations = S("26") - S("267", "268", "269") + S("296") - S("2967", "2968");
    r.autresImmo = r.ain - r.participations;
    r.comptesCourants = soldes45;
    r.passif = passif;
    return r;
  }

  // ---------- Lecture d'une liasse fiscale ----------
  // Codes des cases relevés sur les formulaires DGFiP 2026 : 2050-SD à 2053-SD (régime réel
  // normal) et 2033-A-SD, 2033-B-SD (régime simplifié). Le texte vient d'un PDF (lu ligne à
  // ligne, deux espaces entre deux cases) ou d'un collage. Sur une ligne, chaque code de case
  // est suivi des montants de ses colonnes, jusqu'au code suivant :
  //   - bilan actif : code du brut, brut ; code des amortissements, amortissements, net N, net N-1 ;
  //   - bilan passif et compte de résultat : code, montant N, montant N-1.
  // Les montants lus sont montrés dans l'aperçu avec leur ligne : ils se vérifient avant l'import.
  var LIASSE = {
    normal: {
      nom: "Régime réel normal (2050 à 2053)",
      codes: /^(?:[A-H][A-Z]|1A|F1|G1)$/,
      // Paires de l'actif : code du brut -> code des amortissements.
      actif: { BJ: "BK", CJ: "CK", CF: "CG", CD: "CE", CS: "CT", CU: "CV", CO: "1A" },
      voisines: {},
      rubriques: {
        ca: [["+", "FL"]],
        personnel: [["+", "FY"], ["+", "FZ"]],
        // EBE recalculé : résultat d'exploitation + dotations − reprises et transferts − autres produits + autres charges,
        // hors cessions d'immobilisations (F1 et G1, créées au millésime 2026 : règlement ANC 2022-06).
        ebe: [["+", "GG"], ["+", "GA"], ["+", "GB"], ["+", "GC"], ["+", "GD"], ["-", "FP"], ["-", "F1"], ["-", "FQ"], ["+", "G1"], ["+", "GE"]],
        rex: [["+", "GG"]], rf: [["+", "GV"]], rcai: [["+", "GW"]], rexc: [["+", "HI"]], is: [["+", "HK"]], resultat: [["+", "HN"]],
        cp: [["+", "DL"]], dettes: [["+", "EC"]],
        // Emprunts et dettes financières, hors concours bancaires (EH) : déjà retirés de la trésorerie nette.
        dettesFin: [["+", "DS"], ["+", "DT"], ["+", "DU"], ["+", "DV"], ["-", "EH"]], provisions: [["+", "DP"], ["+", "DQ"]],
        treso: [["+", "net:CF"], ["+", "net:CD"], ["-", "EH"]],
        ac: [["+", "net:CJ"]], aib: [["+", "brut:BJ"]], ain: [["+", "net:BJ"]], participations: [["+", "net:CS"]],
        tresoActif: [["+", "net:CF"], ["+", "net:CD"]], bilan: [["+", "net:CO"]], passif: [["+", "EE"]]
      },
      // Avant le millésime 2026, CS est « Participations évaluées par mise en équivalence » et CU
      // « Autres participations » ; depuis, CS est « Participations » et CU les titres de portefeuille.
      rubriquesAvant2026: { participations: [["+", "net:CS"], ["+", "net:CU"]] },
      requis: ["FL", "GG", "HN", "DL"]
    },
    simplifie: {
      nom: "Régime simplifié (2033-A et 2033-B)",
      codes: /^\d{3}$/,
      actif: { "040": "042", "044": "048", "096": "098", "084": "086", "080": "082", "110": "112" },
      // Cases voisines sur une même ligne, hors actif (« dont export » puis total).
      voisines: { "209": "210", "169": "172" },
      // Cases non reprises (« dont … ») imprimées sur la ligne d'une case reprise, sans libellé entre les deux.
      voisinesMuettes: { "215": "214", "217": "218", "255": "254", "259": ["260", "262"], "260": "262", "347": "300", "380": "252" },
      rubriques: {
        ca: [["+", "210"], ["+", "214"], ["+", "218"]],
        personnel: [["+", "250"], ["+", "252"]],
        ebe: [["+", "270"], ["+", "254"], ["+", "256"], ["-", "230"], ["+", "262"]],
        rex: [["+", "270"]], rf: [["+", "280"], ["-", "294"]], rcai: [["+", "270"], ["+", "280"], ["-", "294"]],
        rexc: [["+", "290"], ["-", "300"]], is: [["+", "306"]], resultat: [["+", "310"]],
        cp: [["+", "142"]], dettes: [["+", "176"]],
        // Emprunts et dettes assimilées, et comptes courants d'associés (169, « dont » des autres dettes).
        dettesFin: [["+", "156"], ["+", "169"]], provisions: [["+", "154"]],
        treso: [["+", "net:084"], ["+", "net:080"]],
        ac: [["+", "net:096"]], aib: [["+", "brut:044"]], ain: [["+", "net:044"]],
        // La 2033 n'isole pas les participations : elles sont dans les immobilisations financières (040).
        immoFinancieres: [["+", "net:040"]],
        tresoActif: [["+", "net:084"], ["+", "net:080"]], bilan: [["+", "net:110"]], passif: [["+", "180"]]
      },
      requis: ["270", "310", "142"]
    }
  };
  function codesDe(spec) {
    var l = {};
    Object.keys(spec.rubriques).forEach(function (k) { spec.rubriques[k].forEach(function (t) { l[t[1].replace(/^(net|brut):/, "")] = true; }); });
    [spec.actif, spec.voisines].forEach(function (m) { Object.keys(m).forEach(function (k) { l[k] = true; l[m[k]] = true; }); });
    return l;
  }
  // Feuille où figure une case : sert à savoir si une rubrique absente est une case non lue ou
  // une feuille qui n'a pas été collée.
  function feuille(cle, code) {
    if (cle === "simplifie") return +code < 200 ? "2033-A" : "2033-B";
    if (/^(H[I-N])$/.test(code)) return "2053";
    return /^[FG]/.test(code) ? "2052" : (/^[DE]/.test(code) ? "2051" : "2050");
  }
  // Une ligne -> cases : [{ code, montants: [..], colonnes: [..] }]. « colonnes » : écart, en cellules
  // de tabulation, entre le code et chaque montant (null quand deux montants partagent une cellule). Les colonnes sont séparées par deux espaces
  // ou une tabulation ; dans une colonne, les mots faits de chiffres forment un seul montant
  // (« 1 234 567 »). Un code de case peut être collé à son libellé ou à son montant (« FL 700 000 »).
  // Un code numérique (2033) placé en tête de colonne après des montants n'est un code que s'il est
  // la case des amortissements de la case en cours : sinon c'est un montant.
  // muets (2033) : cases « dont » et leur total ; une case non reprise (068, 156, 234…) ouvre aussi une case, écartée à la fin ; sans
  // cela, la tête de son montant (« 142 500 ») serait prise pour le code d'une autre case.
  function casesLigne(ligne, connus, paires, muets) {
    var cases = [], courante = null, chiffre = /^\(?-?[\d.,]+\)?-?$/, morceaux = [], tabulee = String(ligne).indexOf("\t") !== -1;
    // Bordure du tableau lue comme un trait vertical : une séparation de colonnes. Signe moins typographique : un tiret.
    ligne = String(ligne).replace(/[|¦]/g, "  ").replace(/\u2212/g, "-");
    var voisine = function (code, w) { return [].concat(paires[code] || []).indexOf(w) !== -1; };
    String(ligne).split("\t").forEach(function (cellule, rang) {
      // Cellule de tableur qui ne contient qu'un signe moins, des espaces et un montant (format Comptabilité,
      // « -   30 000 ») : un montant négatif.
      var signe = tabulee && /^\s*[-–—]\s+(\d[\d.,]*)((?:\s\d{3}(?:[.,]\d+)?)*\s*€?\s*)$/.exec(cellule);
      if (signe && morceaux.some(function (m) { return m.mots.some(function (w) { return connus[w]; }); }) &&
        !morceaux.some(function (m) { return m.mots.some(function (w) { return voisine(w, signe[1]); }); })) cellule = "-" + signe[1] + signe[2];
      cellule.split(/ {2,}/).forEach(function (m) { morceaux.push({ rang: rang, mots: m.trim().split(/\s+/).filter(Boolean) }); });
    });
    // Code de la case voisine en tête d'un montant de la case en cours (« 110 [112 500] 112 ») : le
    // vrai code vient plus loin, en tête d'une autre colonne. Un « dont » ne dépasse pas son total :
    // « 217 [vide] 218 940 000 [218 500] » se lit donc 940 000 en 218, et 218 500 pour N-1.
    var teteMontant = function (k, i) {
      var w = morceaux[k].mots[i];
      if (courante.montants.length || !/^\d{3}$/.test(w) || !/^\d{3}$/.test(morceaux[k].mots[i + 1] || "")) return false;
      if (muets && !muets[courante.code] && morceaux[k].mots.indexOf(w, i + 2) !== -1) return true;   // « 110  112 500 112  100 000 »
      var autre = morceaux.slice(k + 1).filter(function (m) { return m.mots[0] === w; })[0];
      if (!autre) return false;
      if (i || !muets || !muets[courante.code] || autre.mots.length < 2) return true;
      return !(montant(morceaux[k].mots.slice(i).join("")) > montant(autre.mots.slice(1).join("")));
    };
    // « Dont » égal au numéro de la case de son total (« 347 [300] 300 [361] [118] ») : le code est la seconde des deux
    // colonnes identiques. Il faut la colonne du « dont » remplie (tabulation) ou deux montants après la seconde.
    var dontEgalCode = function (k, i) {
      var mots = morceaux[k].mots, w = mots[i], suite = morceaux.slice(k + 1, k + 4).map(function (m) { return m.mots; });
      if (!muets || !muets[courante.code] || courante.montants.length || i || mots.length > 1 || suite.length < 2) return false;
      if (suite[0].length !== 1 || suite[0][0] !== w || !(montant(suite[1].join("")) >= +w)) return false;
      return tabulee ? morceaux[k].rang === courante.rang + 1 : suite.length > 2 && !isNaN(montant(suite[2].join("")));
    };
    // Code imprimé à la suite d'un montant aligné à droite, séparé par un seul espace (« 096  15 000 098  15 000 ») :
    // code des amortissements après le brut, ou du total après son « dont ». Il ressemble au dernier groupe
    // du montant ; ce qui le suit tranche. Actif : amortissements et net ne dépassent pas le brut.
    // « Dont » : il ne dépasse pas son total. lu : montant lu avant ce mot.
    // Montants séparés par le même espace que les milliers (document scanné) : « 120 000 360 000 » après le code
    // des amortissements. Amortissements + net = brut donne la coupure ; un net égal au brut aussi (case des
    // amortissements vide). L'égalité exacte passe avant l'écart d'un euro d'arrondi : « 60 000 1 850 » pour un brut
    // de 60 000 est un net suivi de N-1, et non 60 000 d'amortissements et 1 de net. Rend le nombre de mots de chaque montant, ou null si aucune coupure n'est prouvée.
    var decoupe = function (mots, brut) {
      var n = 0, a, b, seul, ecart;
      while (n < mots.length && chiffre.test(mots[n])) n++;
      var bout = function (x, y) { return (mots[x] !== "0" || y === x + 1) && mots.slice(x + 1, y).every(function (m) { return /^\d{3}$/.test(m); }) ? montant(mots.slice(x, y).join("")) : NaN; };
      if (!(brut > 0)) return null;
      for (ecart = 0; ecart <= 1; ecart++) {
        seul = null;
        for (a = 1; a <= n; a++) {
          var v = bout(0, a);
          for (b = a + 1; b <= n; b++) if (!/^0\d/.test(mots[a]) && Math.abs(v + bout(a, b) - brut) <= ecart + 0.005) return [a, b - a];
          if (!seul && Math.abs(v - brut) <= ecart + 0.005 && !/^0\d/.test(mots[a] || "")) seul = [a];
        }
        if (seul) return seul;
      }
      return null;
    };
    var valeurTete = function (mots) { var n = 0; while (n < mots.length && chiffre.test(mots[n])) n++; return n ? montant(mots.slice(0, n).join("")) : NaN; };
    var codeColle = function (k, j, lu) {
      var mots = morceaux[k].mots, w = mots[j];
      if (!muets || !courante || courante.montants.length || !voisine(courante.code, w)) return false;
      if (!muets[courante.code] && decoupe(mots.slice(j + 1), lu)) return true;
      // « Dont » qui irait jusqu'au mot q : dépasserait-il alors son total, lu dans « reste » ? (« 217 60 000 218 940 000 218 500 »)
      var depasse = function (de, q, reste) { return !!muets[courante.code] && !(montant(String(lu) + mots.slice(de, q).join("")) <= valeurTete(reste)); };
      var suite = morceaux.slice(k + 1).map(function (m) { return m.mots; });
      if (j + 1 < mots.length) {
        // Groupe du milieu (« 255  1 254 651  254  1 254 651 ») : le vrai code vient en tête d'une autre colonne.
        if (mots[j + 1] !== w && suite.some(function (m, x) { return m[0] === w && !depasse(j, mots.length, m.length > 1 ? m.slice(1) : suite[x + 1] || []); })) return false;
        suite.unshift(mots.slice(j + 1));
      }
      var apres = suite[0] || [], v = valeurTete(apres);
      // Le même nombre plus loin est le vrai code, sauf si le « dont » dépassait alors son total.
      var plusLoin = mots.some(function (m, q) {
        return m === w && q >= j + 2 && !depasse(j, q, mots.slice(q + 1));
      });
      if (plusLoin || (apres[0] === w && apres.length < 2)) return false;      // le code est imprimé plus loin
      if (muets[courante.code]) return !isNaN(v) && (apres[0] !== w || valeurTete(apres.slice(1)) < montant(String(lu) + w));
      if (apres[0] === w) return Math.abs(v - lu) <= 1 || Math.abs(v + valeurTete(suite[1] || []) - lu) <= 1;
      return isNaN(v) || v <= lu + 1;
    };
    // Grand montant (v) seul dans sa colonne, avec un montant du même ordre dans une autre colonne de la case : les
    // colonnes sont séparées, ce n'est pas une réunion de N et N-1 (elle vaudrait au moins mille fois chacun d'eux).
    var confirme = function (k, v, avant) {
      var autres = courante.montants.concat(avant && voisine(avant.code, courante.code) ? avant.montants : []), x, m;
      for (x = k + 1; x < morceaux.length; x++) {
        m = morceaux[x].mots;
        if (voisine(courante.code, m[0])) { m = m.slice(1); if (!m.length) continue; }
        if (!m.length || !m.every(function (w, i) { return i ? /^\d{3}\)?-?$/.test(w) : chiffre.test(w); })) break;
        autres.push(montant(m.join("")));
      }
      return Math.abs(v) < 1e11 && autres.some(function (y) { return nombre(y) && Math.abs(y) >= Math.abs(v) / 10 && Math.abs(y) <= Math.abs(v) * 10; });
    };
    morceaux.forEach(function (morceau, k) {
      var mots = morceau.mots, rang = morceau.rang, i = 0;
      while (i < mots.length) {
        var w = mots[i], numerique = /^\d+$/.test(w), code = false;
        if (connus[w] || (muets && /^\d{3}$/.test(w))) {
          if (!numerique) code = true;
          // Après un tiret accolé qui suit les montants d'une case (« 310  40 000 - 254 300 ») : un montant, sauf case voisine.
          else if (i > 1 && /^[-–—]$/.test(mots[i - 1]) && chiffre.test(mots[i - 2]) && cases.length && cases[cases.length - 1].montants.length && !voisine(cases[cases.length - 1].code, w)) code = false;
          else if (i > 0 && !chiffre.test(mots[i - 1])) code = true;          // juste après un libellé
          else if (courante && voisine(courante.code, w)) code = !teteMontant(k, i) && !dontEgalCode(k, i);      // case voisine sur la même ligne
          else code = !courante;                                              // sinon, après une case : un montant
        }
        if (code) { courante = { code: w, montants: [], colonnes: [], rang: rang }; cases.push(courante); i++; continue; }
        if (chiffre.test(w)) {
          var j = i, groupes = [], avant = cases[cases.length - 2];
          // Après le code des amortissements : coupure prouvée par le brut.
          var brut = courante && avant && !courante.montants.length && !(muets && muets[avant.code]) && voisine(avant.code, courante.code) ? avant.montants[0] : null;
          var coupes = nombre(brut) ? decoupe(mots.slice(i), brut) : null;
          if (coupes) {
            coupes.forEach(function (n) { courante.montants.push(montant(mots.slice(i, i + n).join(""))); courante.colonnes.push(rang - courante.rang); i += n; });
            continue;
          }
          // Un montant continue tant que le mot suivant est un groupe de trois chiffres (« 480 000 »).
          // Un « 0 » imprimé ne se poursuit pas. Sauf un code collé à la suite du montant (« 217 600 218 90000 », « 084  12 500 086  12 500 »).
          do { groupes.push(mots[j]); j++; } while (j < mots.length && !(courante && groupes[0] === "0") && !codeColle(k, j, montant(groupes.join(""))) && !/\)$/.test(mots[j - 1]) && /^\d{3}(?:[.,]\d+)?\)?-?$/.test(mots[j]));
          var v = montant(groupes.join("")), fusion = false;
          // Groupe de plus de trois chiffres après un premier groupe (« 940 000910 500 ») : N et N-1 imprimés sans espace.
          // « 500 45000 » reste lu comme deux montants.
          var colle = mots[j] || "";
          if (courante && /^\d{1,3}$/.test(groupes[groupes.length - 1]) && (/^0\d{3,5}$/.test(colle) || /^\d{3}[-(]\d{1,3}\)?$/.test(colle) || (/^\d{4,6}$/.test(colle) && /^\d{3}$/.test(mots[j + 1] || "") && !connus[mots[j + 1]]))) {
            fusion = true;
            while (j < mots.length && /^[\d()-]+$/.test(mots[j])) j++;
          }
          else if (courante && !tabulee && !isNaN(v)) {
            // « 118000 110 000 » : un nombre écrit sans espace ne se poursuit pas par des groupes de trois chiffres.
            if (/^-?\d{4,}$/.test(groupes[0]) && groupes.length > 1 && groupes[1][0] !== "0") {
              if (Math.abs(v) >= 1e9) { j = i + 1; groupes = [groupes[0]]; v = montant(groupes[0]); } else fusion = true;
            }
            // Deux montants réunis (N et N-1, ou un code mal reconnu entre les deux) : nombre hors de proportion qui
            // peut se couper en deux. La coupure n'est pas sûre : la case est rendue sans montant, et signalée.
            var coupable = groupes.length === 1 || groupes.some(function (g, x) { return x && g[0] !== "0"; }), seul = !i && j === mots.length;
            if (coupable && ((Math.abs(v) >= (seul ? 1e9 : 1e8) && !(j === mots.length && confirme(k, v, avant))) || (nombre(brut) && brut > 0 && groupes.length > 1 && v > brut + 1))) fusion = true;
            // Code des amortissements pris dans le brut, sans être retrouvé plus loin.
            if (muets && !muets[courante.code] && !courante.montants.length && [].concat(paires[courante.code] || []).some(function (c) {
              return groupes.indexOf(c) > 0 && mots.indexOf(c, j) === -1 && !morceaux.slice(k + 1).some(function (m) { return m.mots.indexOf(c) !== -1; });
            })) fusion = true;
          }
          if (fusion) { courante.fusion = true; v = null; }
          // Petit nombre qui peut aussi se lire « N puis N-1 » (« 500 400 ») : repris, avec une mise en garde.
          else if (courante && !tabulee && groupes.slice(1).some(function (g) { return g[0] !== "0"; })) courante.coupable = true;
          if (courante && (fusion || !isNaN(v))) { courante.montants.push(v); courante.colonnes.push(rang - courante.rang); }
          i = j;
          continue;
        }
        if (/^(?:[_:\[\]]+|€)$/.test(w)) { i++; continue; }   // reste de bordure, ou symbole après un montant
        // Tiret seul dans sa colonne : un montant nul, contrôlé ensuite par tiretsProuves.
        if (courante && mots.length === 1 && /^[-–—]+$/.test(w)) {
          (courante.tirets = courante.tirets || []).push(courante.montants.length);
          courante.montants.push(0); courante.colonnes.push(rang - courante.rang); i++;
          continue;
        }
        // Tiret accolé par un seul espace, ou autre signe, entre le code et ses montants : bordure mal lue, signe moins ou
        // case vide, rien ne le dit. La case est rendue sans montant, et signalée.
        // Même signe après le montant N : le montant N-1 n'est pas repris (signeN1). Après un seul tiret, rien n'est sûr.
        var tires = courante && courante.tirets && courante.tirets.length === courante.montants.length, precedente = cases[cases.length - 2];
        var attendus = courante && precedente && !(muets && muets[precedente.code]) && voisine(precedente.code, courante.code) ? 3 : 2;
        if (courante && courante.montants.length < attendus && /^[^\wÀ-ÿ]/.test(w)) {
          var suivant = i + 1 < mots.length ? mots[i + 1] : ((morceaux[k + 1] || {}).mots || [])[0] || "", seulSigne = !/[\wÀ-ÿ]/.test(w);
          if (seulSigne ? chiffre.test(suivant) && !voisine(courante.code, suivant) : /^[^\wÀ-ÿ]+\d/.test(w)) {
            if (courante.montants.length && !tires) courante.signeN1 = true;
            else { courante.perdu = courante.fusion = true; courante.montants = [null]; courante.colonnes = [rang - courante.rang]; }
          }
        }
        courante = null;   // libellé : la case précédente est close
        i++;
      }
    });
    cases = cases.filter(function (c) { return connus[c.code]; });
    cases.forEach(function (c) {
      c.tabulee = String(ligne).indexOf("\t") !== -1 && c.colonnes.every(function (x, i) { return !i || x > c.colonnes[i - 1]; });
    });
    return cases;
  }
  // Tirets seuls dans leur colonne, comptés pour zéro par casesLigne. Une case qui n'a que des tirets est vide. Sinon le
  // zéro doit tenir dans le tableau, faute de quoi le tiret est un signe égaré ou un signe moins, et la case est signalée :
  //   - pas plus de montants que de colonnes (un tiret final en trop est écarté, sauf si la case commence par un
  //     tiret : « 270  -  30 000  - » peut être un montant négatif) ;
  //   - après le code des amortissements : amortissements + net = brut ;
  //   - ailleurs, tiret en tête : une autre case du même tableau a bien deux colonnes (N et N-1).
  // colonnes(c) : 1 pour un brut, 3 après le code des amortissements, 2 ailleurs. tableau(c) : tableau de la case.
  function tiretsProuves(cases, colonnes, brutDe, tableau) {
    cases.forEach(function (c) {
      if (!c.tirets || c.fusion) return;
      var max = colonnes(c), m = c.montants, faux;
      if (c.tirets.length === m.length) { c.montants = []; c.colonnes = []; return; }
      while (m.length > max && !(max === 2 && c.tirets[0] === 0) && c.tirets[c.tirets.length - 1] === m.length - 1) { m.pop(); c.colonnes.pop(); c.tirets.pop(); }
      if (!c.tirets.length || max === 1 && c.tirets[0] > 0) return;
      faux = m.length > max;
      if (max === 3) faux = faux || Math.abs(m[0] + (m[1] || 0) - brutDe(c)) > 1;
      else if (c.tirets[0] === 0) faux = faux || !cases.some(function (x) {
        return x !== c && colonnes(x) === 2 && tableau(x) === tableau(c) && x.montants.length > 1 && !(x.tirets && x.tirets[0] === 0);
      });
      if (faux) { c.perdu = c.fusion = true; c.montants = [null]; c.colonnes = [c.colonnes[0]]; }
    });
  }
  // Texte tabulé : la place d'une colonne est connue. Une case qui a moins de montants que de
  // colonnes les reçoit à leur place (N vide, N-1 rempli), d'après les lignes complètes ; sans ligne
  // complète, d'après le rang de la cellule. Place ambiguë : montants gardés dans l'ordre.
  // largeur : 2 (N, N-1), ou 3 après un code d'amortissements (amortissements, net N, net N-1).
  // brutDe (actif) : montant brut de la case, pour situer les colonnes d'une liasse sans N-1.
  function placeColonnes(cases, largeur, brutDe) {
    var tab = cases.filter(function (c) { return c.tabulee && c.montants.length; }), rangs = {}, min = Infinity, max = 0;
    tab.forEach(function (c) {
      c.colonnes.forEach(function (x, i) {
        min = Math.min(min, x); max = Math.max(max, x);
        if (c.montants.length === largeur) (rangs[x] = rangs[x] || {})[i] = true;
      });
    });
    var complet = Object.keys(rangs).length > 0;
    var direct = !complet && min >= 1 && max === largeur && (min === 1 || largeur === 3);
    if (!complet && !direct && brutDe) {
      // Pas de colonne N-1 : une ligne où brut = amortissements + net situe ces deux colonnes.
      tab.forEach(function (c) {
        var m = c.montants;
        if (m.length === 2 && m[0] && m[1] && Math.abs(m[0] + m[1] - brutDe(c)) < 0.005) c.colonnes.forEach(function (x, i) { (rangs[x] = rangs[x] || {})[i] = true; });
      });
      tab.forEach(function (c) {
        var r = c.montants.length === 1 ? Object.keys(rangs[c.colonnes[0]] || {}) : [];
        // Entièrement amorti, avec un net « 0 » imprimé : les deux montants sont dans ces colonnes.
        if (c.montants.length === 2 && c.montants[1] === 0 && c.colonnes.every(function (x, i) { return Object.keys(rangs[x] || {}).join() === String(i); })) c.situee = true;
        if (r.length !== 1) return;
        if (r[0] === "1") c.montants = [null, c.montants[0]];
        c.situee = true;
      });
    }
    if (!complet && !direct) return;   // une seule colonne remplie : rien ne situe N-1
    tab.forEach(function (c) {
      if (c.montants.length >= largeur) return;
      var places = c.colonnes.map(function (x) {
        if (direct) return x - 1;
        var r = Object.keys(rangs[x] || {});
        return r.length === 1 ? +r[0] : -1;
      });
      if (places.some(function (x, i) { return x < 0 || (i && x <= places[i - 1]); })) return;
      var l = [];
      places.forEach(function (x, i) { while (l.length < x) l.push(null); l.push(c.montants[i]); });
      c.montants = l;
      c.placee = true;
    });
  }
  // Numéro SIREN ou SIRET écrit par groupes (« SIRET 310 456 789 00012 ») : ce n'est pas une case.
  // Sans libellé, un SIRET se reconnaît à son dernier groupe, qui commence par un zéro, ce qu'aucun
  // montant ne fait (« 255 800 254 20000 » : deux cases et leurs montants).
  function sansSiren(ligne) {
    return String(ligne).replace(/\b(SIRE[NT]|R\.?C\.?S\b)([^\d\n]{0,60})\d{3}\s\d{3}\s\d{3}(?:\s\d{5})?(?!\d)/gi, "$1$2")
      .replace(/(^|[^\d])\d{3}[^\S\t]\d{3}[^\S\t]\d{3}[^\S\t]0\d{4}(?!\d)/g, "$1");
  }
  // SIREN sans libellé sur sa ligne (« SARL X 310 456 789 », suivi ou non du « Néant * » du formulaire) : écarté s'il précède toutes les cases de
  // la feuille et que la même case figure plus loin.
  function sansSirenIsole(cases, cle, lignes) {
    var vues = {};
    cases.forEach(function (c) {
      var f = feuille(cle, c.code);
      // Le formulaire imprime « article 302 septies A bis » sur cette ligne : des chiffres peuvent précéder.
      var m = /(?:^|[^\d\s])\s*([03]\d\d)[^\S\t]\d{3}[^\S\t]\d{3}(?!\d)\D*$/.exec(lignes[c.ligne]);
      c.siren = !vues[f] && !!m && m[1] === c.code;
      if (!c.siren) vues[f] = true;
    });
    return cases.filter(function (c) { return !c.siren || !cases.some(function (x) { return x.code === c.code && !x.siren; }); });
  }
  // En-tête d'une feuille (« N° 2033-A-SD 2026 ») : son numéro, sans le suffixe SD. Un simple renvoi
  // (« ligne 322 du tableau n° 2033-B-SD ») n'en est pas un. Un titre « Annexe » clôt la feuille en cours.
  function entete(ligne) {
    if (/^\W*annexes?\b/i.test(ligne)) return "annexe";
    if (/tableau|notice|\bcf\b|ligne/i.test(ligne)) return null;
    // Titre de la feuille suivi du numéro, sans année : « BILAN SIMPLIFIÉ 2033-A ».
    var titre = /^\W*(?:bilan|compte\s+de\s+r[ée]sultat)\b(?!.*(?:voir|report))\D*2033-?([AB])(?![a-z])/i.exec(ligne);
    if (titre) return "2033-" + titre[1].toUpperCase();
    var m = /\b(20[3-6]\d(?:-[A-Z]\b)?)(?:-bis)?-SD\s+20\d\d\b/i.exec(ligne) || /^\s*(?:DGFiP\s+)?(?:N\s?°\s*)?(20(?:33-[A-G]|65(?:-bis)?-SD))(?:-SD)?(?![\w-])/i.exec(ligne);
    return m ? m[1].toUpperCase() : null;
  }
  // 2033 : une tête de montant (« 142 500 » sur la 2065, une annexe…) ressemble à un code. Quand la
  // feuille d'une case est située par son en-tête et que ses cases y sont pour la plupart, celles lues
  // ailleurs sont écartées.
  function dansLeurFeuille(cases, cle, lignes) {
    var cours = null, zones = lignes.map(function (l) { return (cours = entete(l) || cours); });
    var toutes = {}, dedans = {};
    cases.forEach(function (c) {
      var f = feuille(cle, c.code);
      (toutes[f] = toutes[f] || {})[c.code] = true;
      if (zones[c.ligne] === f) (dedans[f] = dedans[f] || {})[c.code] = true;
    });
    return cases.filter(function (c) {
      var f = feuille(cle, c.code);
      return zones[c.ligne] === f || Object.keys(dedans[f] || {}).length * 2 <= Object.keys(toutes[f]).length;
    });
  }
  function lireLiasse(lignes) {
    if (typeof lignes === "string") lignes = lignes.split(/\r?\n/);
    var texte = lignes.join("\n");
    var essais = ["normal", "simplifie"].map(function (cle) {
      var spec = LIASSE[cle], connus = codesDe(spec), trouves = {}, vides = {}, amort = {};
      Object.keys(spec.actif).forEach(function (b) { amort[spec.actif[b]] = true; });
      var toutes = [];
      lignes.forEach(function (ligne, i) {
        casesLigne(sansSiren(ligne), connus, Object.assign({}, spec.actif, spec.voisines, spec.voisinesMuettes), spec.voisinesMuettes && Object.assign({}, spec.voisines, spec.voisinesMuettes)).forEach(function (c) { c.ligne = i; toutes.push(c); });
      });
      if (cle === "simplifie") toutes = sansSirenIsole(dansLeurFeuille(toutes, cle, lignes), cle, lignes);
      var auPassif = function (c) { return /^(2050|2051|2033-A)$/.test(feuille(cle, c.code)); };
      tiretsProuves(toutes, function (c) { return amort[c.code] ? 3 : (spec.actif[c.code] ? 1 : 2); }, function (c) {
        var b = toutes.filter(function (x) { return x.ligne === c.ligne && spec.actif[x.code] === c.code; })[0];
        return b && b.montants[0] || 0;
      }, auPassif);
      // Case dont les montants suivent un tiret : écartée si la même case est lue ailleurs.
      toutes = toutes.filter(function (c) { return !c.perdu || !toutes.some(function (x) { return x.code === c.code && x.montants.length && !x.perdu; }); });
      // Une case qui a des montants sur une ligne et son seul code sur une autre est remplie.
      toutes = toutes.filter(function (c) {
        if (!c.montants.length) { vides[c.code] = true; return false; }
        if (trouves[c.code]) return false;
        return (trouves[c.code] = c);
      });
      // Passif et compte de résultat séparément : la 2033-A n'a qu'une colonne au passif, sans N-1.
      [true, false].forEach(function (bilan) {
        placeColonnes(toutes.filter(function (c) { return !spec.actif[c.code] && !amort[c.code] && auPassif(c) === bilan; }), 2);
      });
      var brutDe = function (c) {
        var b = Object.keys(spec.actif).filter(function (k) { return spec.actif[k] === c.code; })[0];
        return trouves[b] ? trouves[b].montants[0] : NaN;
      };
      placeColonnes(toutes.filter(function (c) { return amort[c.code]; }), 3, brutDe);
      toutes.forEach(function (c) { trouves[c.code] = { montants: c.montants, placee: !!c.placee, situee: !!(c.placee || c.situee), decalee: c.tabulee && c.colonnes[0] > 1, fusion: !!c.fusion, perdu: !!c.perdu, signeN1: !!c.signeN1, coupable: !!c.coupable, ligne: c.ligne, texte: lignes[c.ligne] }; });
      Object.keys(trouves).forEach(function (c) { delete vides[c]; });
      var requis = spec.requis.filter(function (c) { return trouves[c]; }).length;
      return { cle: cle, spec: spec, trouves: trouves, vides: vides, score: requis * 10 + Object.keys(trouves).length };
    });
    if (/2033-[AB]/.test(texte)) essais[1].score += 100;
    if (/205[0-3]/.test(texte)) essais[0].score += 100;
    var e = essais[0].score >= essais[1].score ? essais[0] : essais[1], spec = e.spec, t = e.trouves, blanc = e.vides;
    // Millésime de la 2050 : libellé de la case CU ou CS, sinon année imprimée après le numéro.
    var millesime = (texte.match(/20(?:5\d|33)(?:-[A-Z])?-SD\s+(20\d\d)/) || [])[1] || null;
    var libelles = (t.CU ? t.CU.texte : "") + " " + (t.CS ? t.CS.texte : ""), avant2026 = false, participationsIncertaines = false;
    if (e.cle === "normal") {
      if (/autres participations|quivalence/i.test(libelles)) avant2026 = true;
      else if (/portefeuille/i.test(libelles)) avant2026 = false;
      else if (millesime) avant2026 = +millesime < 2026;
      else participationsIncertaines = !!t.CU;
    }
    var rubriques = avant2026 ? Object.assign({}, spec.rubriques, spec.rubriquesAvant2026) : spec.rubriques;
    var amortDe = {};
    Object.keys(spec.actif).forEach(function (b) { amortDe[spec.actif[b]] = b; });
    // Montant après le code des amortissements égal au brut, sans colonne pour le situer : net d'un poste
    // sans amortissement, ou amortissements d'un poste entièrement amorti. Un net supérieur à celui du
    // total qui contient le poste est impossible : ce sont alors les amortissements.
    var totalDe = { "040": "044", "080": "096", CS: "BJ", CU: "BJ", CD: "CJ" };
    // Total de l'actif circulant : le total général et celui des immobilisations tranchent (total général =
    // immobilisations + actif circulant, dans la colonne des amortissements comme dans les autres).
    var generalDe = { "044": "110", "096": "110", BJ: "CO", CJ: "CO" }, immoDe = { "096": "044", CJ: "BJ" };
    // Amortissements d'un total, si la ligne le prouve (brut = amortissements + net) ; null si on ne sait pas.
    function amortSur(code) {
      var a = t[spec.actif[code]], brut = t[code] ? t[code].montants[0] : null, general = generalDe[code];
      if (!nombre(brut) || (t[code].fusion) || (a && a.fusion)) return null;
      if (!a) return blanc[spec.actif[code]] ? 0 : null;
      var m = a.montants;
      if (a.situee) return m[0] || 0;
      if (m[0] !== brut) return m.length > 1 && Math.abs(m[0] + m[1] - brut) <= 1 ? m[0] : null;
      // Montant égal au brut : c'est le net si les amortissements du total général sont inférieurs à ce brut.
      var g = general ? amortSur(general) : null;
      return g !== null && g < brut - 1 ? 0 : null;
    }
    // Amortissements du total qui contient le poste ou, s'ils ne sont pas sûrs, du total général.
    function amortDuTotal(code) {
      for (var c = totalDe[code] || generalDe[code]; c; c = generalDe[c]) { var a = amortSur(c); if (a !== null) return a; }
      return 0;
    }
    function netEgalBrut(code) {
      var a = t[spec.actif[code]], brut = t[code] ? t[code].montants[0] : null;
      if (!a || a.situee || !a.montants.length || a.montants.length > 2 || brut === null || a.montants[0] !== brut) return false;
      if (immoDe[code]) {
        var g = amortSur(generalDe[code]), im = amortSur(immoDe[code]);
        if (g !== null && im !== null && g - im > 0 && g - im >= brut - 1) return false;   // entièrement déprécié
      }
      var total = totalDe[code] && t[totalDe[code]] ? valeur("net:" + totalDe[code], 0) : null;
      return !(nombre(total) && total >= 0 && brut > total + 1);
    }
    // Valeur d'une case pour la colonne N (0) ou N-1 (1). Le code imprimé sans montant est une case
    // vide : elle vaut zéro. Un code absent du texte rend null : la case n'a pas été lue.
    function valeur(ref, col) {
      var genre = /^(net|brut):/.test(ref) ? ref.split(":")[0] : "simple", code = ref.replace(/^(net|brut):/, "");
      if (genre === "simple") { var c = t[code]; return c ? (nombre(c.montants[col]) ? c.montants[col] : (c.placee && !c.fusion && !c.signeN1 ? 0 : null)) : (blanc[code] ? 0 : null); }
      var brut = t[code] ? t[code].montants[0] : null, a = t[spec.actif[code]];
      if (genre === "net" && a && a.fusion) return null;
      var am = a ? a.montants : [];
      if (!t[code] && blanc[code] && am.length < 2) {
        // Brut vide : rien en N ; un montant seul après les amortissements est donc celui de N-1.
        return genre === "brut" ? (col ? null : 0) : (col && am.length ? am[0] : 0);
      }
      if (genre === "brut") return col === 0 ? (brut === null && blanc[code] ? 0 : brut) : null;
      // Après le code des amortissements : amortissements, net N, net N-1. Sans amortissement,
      // la case est vide : net N, net N-1 (le net N est alors égal au brut).
      if (netEgalBrut(code)) return am.length > col ? am[col] : null;
      // Amortissements égaux au brut : le net N est nul, imprimé ou non ; un second montant non nul est celui de N-1.
      if (brut && am.length === 2 && am[0] === brut) return col ? am[1] || (a.placee && !a.signeN1 ? 0 : null) : 0;
      if (col === 0) return nombre(am[1]) ? am[1] : (brut !== null ? brut - (am[0] || 0) : (blanc[code] ? 0 : null));
      return am.length >= 3 ? am[2] : (a && a.placee && !a.signeN1 ? 0 : null);
    }
    // Case (elle-même ou ses amortissements) dont deux montants sont réunis en un seul nombre ou, en N-1 (col = 1), dont
    // le montant suit un signe isolé.
    function reunie(code, col) { return [t[code], t[spec.actif[code]]].some(function (c) { return !!c && (c.fusion || (col === 1 && c.signeN1)); }); }
    function colonne(col) {
      var r = {}, detail = {}, vides = [], nonLues = [], incompletes = [], feuilles = {};
      // Feuilles lues pour cette colonne : celles dont une case au moins y porte un montant.
      Object.keys(t).forEach(function (c) {
        var ref = spec.actif[c] ? "net:" + c : c;
        if (!amortDe[c] && (valeur(ref, col) || t[c].montants.length > col)) feuilles[feuille(e.cle, c)] = true;
      });
      Object.keys(rubriques).forEach(function (k) {
        var total = 0, un = false, tous = true, sources = [], reunis = false, absentes = [];
        rubriques[k].forEach(function (terme) {
          var v = valeur(terme[1], col), code = terme[1].replace(/^(net|brut):/, "");
          if (v === null) {
            tous = false;
            if (reunie(code, col)) reunis = true;
            // F1 et G1 n'existent que depuis le millésime 2026.
            else if (!t[code] && !blanc[code] && (!/^(F1|G1)$/.test(code) || +millesime >= 2026)) absentes.push(code);
            return;
          }
          if (t[terme[1].replace(/^(net|brut):/, "")]) un = true;
          total += terme[0] === "-" ? -v : v;
          sources.push(terme[0] + terme[1].replace(/^(net|brut):/, ""));
        });
        // Des cases toutes vides font zéro ; vides pour les unes et absentes pour les autres, rien n'est sûr.
        // Une case dont les montants sont réunis ne se remplace pas par zéro : rubrique non lue.
        r[k] = (un || tous) && !reunis ? total : null;
        detail[k] = r[k] === null ? "" : sources.join(" ").replace(/^\+/, "") + (un ? "" : " (vide)");
        // Le formulaire imprime tous ses codes : un code absent est une lecture ratée, la somme est partielle.
        if (r[k] !== null && absentes.length) incompletes.push({ rubrique: k, cases: absentes });
        if (r[k] !== null && !un) vides.push(k);
        if (r[k] === null && rubriques[k].some(function (x) { return feuilles[feuille(e.cle, x[1].replace(/^(net|brut):/, ""))]; })) nonLues.push(k);
      });
      var titres = e.cle === "normal" ? "participations" : "immoFinancieres", titresReunis = rubriques[titres].some(function (x) { return reunie(x[1].replace(/^net:/, ""), col); });
      if (r.ain !== null && !titresReunis && nonLues.indexOf(titres) !== -1) incompletes.push({ rubrique: "autresImmo", cases: rubriques[titres].map(function (x) { return x[1].replace(/^net:/, ""); }) });
      r.autresImmo = r.ain !== null && !titresReunis ? r.ain - (r.participations || 0) - (r.immoFinancieres || 0) : null;
      r.comptesCourants = [];
      return { valeurs: r, codes: detail, vides: vides, nonLues: nonLues, incompletes: incompletes };
    }
    var n = colonne(0), p = colonne(1);
    // Colonne N-1 faite de tirets ou de zéros (premier exercice) : pas d'exercice N-1.
    var aN1 = Object.keys(p.valeurs).some(function (k) { return k !== "comptesCourants" && nombre(p.valeurs[k]) && p.valeurs[k] !== 0; });
    var manquants = spec.requis.filter(function (c) { return !t[c] && !blanc[c]; });
    // Montant seul sur sa ligne alors que d'autres lignes ont deux colonnes, sans tabulation pour
    // situer la sienne : il est pris en N, à vérifier.
    var simples = Object.keys(t).filter(function (c) { return !spec.actif[c] && !amortDe[c] && !spec.voisines[c]; });
    var deuxColonnes = simples.some(function (c) { return t[c].montants.length > 1 || t[c].fusion; });
    var colonneIncertaine = deuxColonnes ? simples.filter(function (c) { return t[c].montants.length === 1 && t[c].montants[0] !== 0 && !t[c].fusion && !t[c].placee; }) : [];
    // Parmi eux, ceux qui peuvent réunir N et N-1.
    var reunionPossible = colonneIncertaine.filter(function (c) { return t[c].coupable; });
    // Postes qui peuvent être entièrement amortis ou dépréciés, dont le net lu n'est pas sûr.
    var utilises = {};
    Object.keys(rubriques).forEach(function (k) { rubriques[k].forEach(function (x) { utilises[x[1]] = true; }); });
    // Avec un N-1, ou pour le total de l'actif circulant, le doute n'existe que si les amortissements du total atteignent le brut.
    var netIncertain = ["040", "044", "080", "096", "BJ", "CS", "CU", "CD", "CJ"].filter(function (c) {
      if (!utilises["net:" + c] || !t[c] || !t[c].montants[0] || !netEgalBrut(c) || t[spec.actif[c]].decalee) return false;
      if (immoDe[c]) return amortSur(immoDe[c]) === null && amortDuTotal(c) >= t[c].montants[0] - 1;
      return !t[spec.actif[c]].montants[1] || amortDuTotal(c) >= t[c].montants[0] - 1;
    });
    var fusionnees = Object.keys(t).filter(function (c) { return !amortDe[c] && !spec.voisines[c] && reunie(c, 1); });
    // Parmi elles, celles dont un montant suit un signe isolé.
    var perdues = fusionnees.filter(function (c) { return [t[c], t[spec.actif[c]]].some(function (x) { return !!x && (x.perdu || x.signeN1); }); });
    fusionnees = fusionnees.filter(function (c) { return perdues.indexOf(c) === -1; });
    var desequilibre = nombre(n.valeurs.bilan) && nombre(n.valeurs.passif) && Math.abs(n.valeurs.bilan - n.valeurs.passif) > 1;
    return { formulaire: e.cle, nom: spec.nom, cases: t, nbCases: Object.keys(t).length, n: n.valeurs, p: aN1 ? p.valeurs : null,
             codes: n.codes, vides: n.vides, nonLues: n.nonLues, incompletes: n.incompletes, fusionnees: fusionnees, perdues: perdues, nonLuesN1: aN1 ? p.nonLues : [], colonneIncertaine: colonneIncertaine, reunionPossible: reunionPossible, netIncertain: netIncertain, millesime: millesime, participationsIncertaines: participationsIncertaines, manquants: manquants, desequilibre: desequilibre, dates: clotures(texte) };
  }

  var api = {
    BAREME_LIGNE_DIRECTE: BAREME_LIGNE_DIRECTE, ABATTEMENT_ENFANT: ABATTEMENT_ENFANT, RAPPEL_FISCAL_ANS: RAPPEL_FISCAL_ANS,
    BAREME_EMOLUMENTS_DONATION: BAREME_EMOLUMENTS_DONATION, TVA: TVA, NUE_PROPRIETE: NUE_PROPRIETE, TAUX_DUTREIL: TAUX_DUTREIL,
    AGE_REDUCTION_790: AGE_REDUCTION_790,
    lit: lit, litMontant: litMontant, arrondi: arrondi, moyennePonderee: moyennePonderee, parTranches: parTranches, tauxNuePropriete: tauxNuePropriete,
    valoriseExploitation: valoriseExploitation, valoriseImmobiliere: valoriseImmobiliere, valoriseHolding: valoriseHolding,
    donation: donation, emoluments: emoluments, lireBalance: lireBalance, agregats: agregats, montant: montant,
    LIASSE: LIASSE, lireLiasse: lireLiasse
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MoteurTransmission = api;
})(this);
