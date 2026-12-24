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
  // Texte saisi (« 1 234,56 », « 20 % ») -> nombre, ou null si vide ou illisible.
  function lit(txt) {
    if (nombre(txt)) return txt;
    var s = String(txt === undefined || txt === null ? "" : txt).replace(/[\s  €%]/g, "").replace(",", ".");
    if (s === "" || !/^-?\d*\.?\d*$/.test(s) || s === "." || s === "-") return null;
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
    if (/^-?[1-9]\d{0,2}(\.\d{3})+(,\d*)?$/.test(s)) s = s.replace(/\./g, "");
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
    var cp = derniere(ex, "cp");
    var m = {};
    m.ebe = nombre(ebe.valeur) && nombre(cp.valeur) ? cp.valeur + s.mEbe * ebe.valeur : null;
    m.rex = nombre(rex.valeur) && nombre(cp.valeur) ? cp.valeur + s.mRex * rex.valeur : null;
    m.ca = nombre(ca.valeur) ? s.mCa * ca.valeur : null;
    m.moyenne = nombre(m.ebe) && nombre(m.rex) ? (m.ebe + m.rex) / 2 : null;
    var avant = m[s.methode], decote = nombre(s.decote) ? s.decote : 0;
    return {
      moyennes: { ca: ca, ebeNormatif: ebe, rexNormatif: rex }, ebeNormatifs: ebeN, rexNormatifs: rexN, ecarts: ecarts,
      retraitements: { loyer: loyer, cbEbe: cbEbe, cbRex: cbRex, nr: nr, part: part, autres: autres }, ajoutsEbe: ajoutsEbe, ajoutsRex: ajoutsRex,
      capitauxPropres: cp, methodes: m, avantDecote: nombre(avant) ? avant : null,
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
    var ac = derniere(ex, "ac"), dettes = derniere(ex, "dettes");
    var anr = nombre(bien) ? bien + (ac.valeur || 0) - (dettes.valeur || 0) : null;
    var avant = nombre(anr) ? (s.plancher && anr < 0 ? 0 : anr) : null, decote = nombre(s.decote) ? s.decote : 0;
    return {
      loyer: loyer, loyerDuCA: !nombre(s.loyer) && nombre(loyer), rendement: rendement, expertise: expertise,
      valeurBrute: nombre(s.valeurBrute) ? s.valeurBrute : derniere(ex, "aib").valeur, bien: bien,
      actifCirculant: ac, dettes: dettes, anr: anr, plancherApplique: !!(s.plancher && nombre(anr) && anr < 0),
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
  //       baremeEmoluments, remise (fraction, sur la part d'assiette au-delà de 100 000 €), tva }
  function donation(d) {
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
    // Exclue dès qu'il y a démembrement.
    var conditions790 = { pleinePropriete: d.mode === "pp", dutreil: !!d.dutreil, age: nombre(d.age) && d.age < AGE_REDUCTION_790 };
    var reduction790 = conditions790.pleinePropriete && conditions790.dutreil && conditions790.age ? droitsBruts * 0.5 : 0;
    var droitsParEnfant = droitsBruts - reduction790;
    var emol = emoluments(d.quotePart, d.baremeEmoluments || BAREME_EMOLUMENTS_DONATION, d.remise, nombre(d.tva) ? d.tva : TVA);
    return {
      mode: d.mode, tauxNP: np, fraction: fraction, abattementDutreil: abattementDutreil, exonereDutreil: d.quotePart * abattementDutreil,
      apresDutreil: apresDutreil, imposable: imposable, parEnfant: parEnfant, enfants: enfants,
      abattementDispo: abattementDispo, abattementUtilise: Math.min(parEnfant, abattementDispo), taxableParEnfant: taxable, taxableAnterieur: taxableAnterieur,
      droitsBrutsParEnfant: droitsBruts, conditions790: conditions790, reduction790ParEnfant: reduction790,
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
  // montants sont en fin de ligne. format : "comparative" (solde N, solde N-1), "solde" (un solde),
  // "debitcredit" (débit, crédit). Soldes signés : débit positif, crédit négatif ; une balance
  // dont les produits sont positifs et les charges négatives est retournée.
  function montant(t) {
    var s = String(t).replace(/[\s  €]/g, "");
    if (/^\(.*\)$/.test(s)) s = "-" + s.slice(1, -1);
    if (/^-?[\d.]*,\d+$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
    else if (/^-?[1-9]\d{0,2}(\.\d{3})+-?$/.test(s)) s = s.replace(/\./g, "");
    else s = s.replace(/,/g, "");
    if (/-$/.test(s)) s = "-" + s.slice(0, -1);
    return s !== "" && /^-?\d*\.?\d+$/.test(s) ? parseFloat(s) : NaN;
  }
  function lireBalance(texte, format) {
    var comptes = [], rejets = 0, dates = [];
    String(texte || "").split(/\r?\n/).forEach(function (ligne) {
      if (!ligne.trim()) return;
      var c = ligne.split(ligne.indexOf("\t") !== -1 ? "\t" : ";").map(function (x) { return x.trim(); });
      var iCompte = -1;
      for (var i = 0; i < c.length && iCompte < 0; i++) if (/^\d{2,12}$/.test(c[i])) iCompte = i;
      if (iCompte < 0) {
        var trouve = ligne.match(/\d{2}\/\d{2}\/\d{4}/g);
        if (trouve && !dates.length) dates = trouve;
        else if (!/compte|intitul|total/i.test(ligne)) rejets++;
        return;
      }
      var fin = c.length;
      while (fin > iCompte + 1 && c[fin - 1] === "") fin--;
      var debut = fin;
      while (debut > iCompte + 1 && !isNaN(montant(c[debut - 1]))) debut--;
      var m = c.slice(debut, fin).map(montant);
      if (!m.length) { rejets++; return; }
      var intitule = c.slice(iCompte + 1, debut).filter(Boolean)[0] || "";
      var n, p = null;
      if (format === "debitcredit") { if (m.length < 2) { rejets++; return; } n = m[0] - m[1]; }
      else if (format === "solde") n = m[0];
      else { n = m[0]; p = m.length > 1 ? m[1] : null; }
      comptes.push({ compte: c[iCompte], intitule: intitule, n: n, p: p });
    });
    // Sous-totaux de classe (« 6 », « 60 ») collés avec les comptes : écartés, ils compteraient deux fois.
    var longueurs = comptes.map(function (l) { return l.compte.length; });
    var maxi = Math.max.apply(null, longueurs.concat([0]));
    if (maxi >= 6) comptes = comptes.filter(function (l) { return l.compte.length >= 4; });
    var retourne = false, sens = "inconnu";
    var s6 = 0, s7 = 0;
    comptes.forEach(function (l) { if (l.compte[0] === "6") s6 += l.n; if (l.compte[0] === "7") s7 += l.n; });
    if (s6 >= 0 && s7 <= 0) sens = "debit";
    else if (s6 <= 0 && s7 >= 0) { sens = "credit"; retourne = true; }
    if (retourne) comptes.forEach(function (l) { l.n = -l.n; if (l.p !== null) l.p = -l.p; });
    return { comptes: comptes, rejets: rejets, dates: dates, sens: sens, retourne: retourne, comparative: comptes.some(function (l) { return l.p !== null; }) };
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
    r.ebe = -S("70", "71", "72", "74") - S("60", "61", "62", "63", "64");
    r.rex = -S("70", "71", "72", "73", "74", "75", "781", "791") - S("60", "61", "62", "63", "64", "65", "681");
    r.rf = -S("76", "786", "796") - S("66", "686");
    r.rcai = r.rex + r.rf;
    r.rexc = -S("77", "787", "797") - S("67", "687");
    r.is = S("69");
    r.resultat = -S("6", "7");
    r.cp = -S("10", "11", "12", "13", "14") + (S("6", "7") !== 0 ? r.resultat : 0);
    r.aib = S("20", "21", "22", "23", "25", "26", "27");
    r.ain = r.aib + S("28", "29");
    r.treso = S("50", "51", "52", "53", "54");
    var ac = S("3"), dettes = -S("16", "17"), soldes45 = [], tresoActif = 0;
    // Détail du passif : emprunts (16, 17), comptes courants créditeurs (45, un par compte),
    // fournisseurs (40), dettes fiscales et sociales (42 à 44), concours bancaires (5), autres.
    var passif = { emprunts: -S("16", "17"), comptesCourants: [], fournisseurs: 0, fiscalesSociales: 0, banques: 0, autres: 0 };
    comptes.forEach(function (l) {
      var v = l[cle], k = l.compte;
      if (!nombre(v) || v === 0) return;
      if ((k[0] === "4" && k.indexOf("49") !== 0) || (k[0] === "5" && k.indexOf("59") !== 0)) {
        if (v > 0) ac += v; else dettes -= v;
        if (v < 0) {
          if (k.indexOf("45") === 0) passif.comptesCourants.push({ compte: k, intitule: l.intitule, montant: -v });
          else if (k.indexOf("40") === 0) passif.fournisseurs -= v;
          else if (/^4[234]/.test(k)) passif.fiscalesSociales -= v;
          else if (k[0] === "5") passif.banques -= v;
          else passif.autres -= v;
        }
        if (k[0] === "5" && v > 0) tresoActif += v;
        if (k.indexOf("45") === 0 && v > 0) soldes45.push({ compte: k, intitule: l.intitule, montant: v });
      }
      if (/^(49|59)/.test(k)) ac += v;   // dépréciations (créditrices) : en moins de l'actif circulant
    });
    r.ac = ac;
    r.tresoActif = tresoActif;
    r.dettes = dettes;
    r.bilan = r.ain + ac;
    r.participations = S("26") + S("296");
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
      codes: /^(?:[A-H][A-Z]|1A)$/,
      // Paires de l'actif : code du brut -> code des amortissements.
      actif: { BJ: "BK", CJ: "CK", CF: "CG", CD: "CE", CS: "CT", CO: "1A" },
      voisines: {},
      rubriques: {
        ca: [["+", "FL"]],
        personnel: [["+", "FY"], ["+", "FZ"]],
        // EBE recalculé : résultat d'exploitation + dotations − reprises et transferts − autres produits + autres charges.
        ebe: [["+", "GG"], ["+", "GA"], ["+", "GB"], ["+", "GC"], ["+", "GD"], ["-", "FP"], ["-", "FQ"], ["+", "GE"]],
        rex: [["+", "GG"]], rf: [["+", "GV"]], rcai: [["+", "GW"]], rexc: [["+", "HI"]], is: [["+", "HK"]], resultat: [["+", "HN"]],
        cp: [["+", "DL"]], dettes: [["+", "EC"]],
        treso: [["+", "net:CF"], ["+", "net:CD"], ["-", "EH"]],
        ac: [["+", "net:CJ"]], aib: [["+", "brut:BJ"]], ain: [["+", "net:BJ"]], participations: [["+", "net:CS"]],
        tresoActif: [["+", "net:CF"], ["+", "net:CD"]], bilan: [["+", "net:CO"]], passif: [["+", "EE"]]
      },
      requis: ["FL", "GG", "HN", "DL"]
    },
    simplifie: {
      nom: "Régime simplifié (2033-A et 2033-B)",
      codes: /^\d{3}$/,
      actif: { "044": "048", "096": "098", "084": "086", "080": "082", "110": "112" },
      // Cases voisines sur une même ligne, hors actif (« dont export » puis total).
      voisines: { "209": "210" },
      rubriques: {
        ca: [["+", "210"], ["+", "214"], ["+", "218"]],
        personnel: [["+", "250"], ["+", "252"]],
        ebe: [["+", "270"], ["+", "254"], ["+", "256"], ["-", "230"], ["+", "262"]],
        rex: [["+", "270"]], rf: [["+", "280"], ["-", "294"]], rcai: [["+", "270"], ["+", "280"], ["-", "294"]],
        rexc: [["+", "290"], ["-", "300"]], is: [["+", "306"]], resultat: [["+", "310"]],
        cp: [["+", "142"]], dettes: [["+", "176"]],
        treso: [["+", "net:084"], ["+", "net:080"]],
        ac: [["+", "net:096"]], aib: [["+", "brut:044"]], ain: [["+", "net:044"]],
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
  // Une ligne -> cases : [{ code, montants: [..] }]. Les colonnes sont séparées par deux espaces
  // ou une tabulation ; dans une colonne, les mots faits de chiffres forment un seul montant
  // (« 1 234 567 »). Un code de case peut être collé à son libellé ou à son montant (« FL 700 000 »).
  // Un code numérique (2033) placé en tête de colonne après des montants n'est un code que s'il est
  // la case des amortissements de la case en cours : sinon c'est un montant.
  function casesLigne(ligne, connus, paires) {
    var cases = [], courante = null, chiffre = /^\(?-?[\d.,]+\)?-?$/;
    String(ligne).split(/\t| {2,}/).forEach(function (morceau) {
      var mots = morceau.trim().split(/[  ]+/).filter(Boolean), i = 0;
      while (i < mots.length) {
        var w = mots[i], numerique = /^\d+$/.test(w), code = false;
        if (connus[w]) {
          if (!numerique) code = true;
          else if (i > 0 && !chiffre.test(mots[i - 1])) code = true;          // juste après un libellé
          else if (courante && paires[courante.code] === w) code = true;      // case voisine sur la même ligne
          else code = !courante;                                              // sinon, après une case : un montant
        }
        if (code) { courante = { code: w, montants: [] }; cases.push(courante); i++; continue; }
        if (chiffre.test(w)) {
          var j = i, morceaux = [];
          // Un montant continue tant que le mot suivant est un groupe de trois chiffres (« 480 000 »).
          do { morceaux.push(mots[j]); j++; } while (j < mots.length && !/\)$/.test(mots[j - 1]) && /^\d{3}(?:[.,]\d+)?\)?-?$/.test(mots[j]));
          var v = montant(morceaux.join(""));
          if (courante && !isNaN(v)) courante.montants.push(v);
          i = j;
          continue;
        }
        courante = null;   // libellé : la case précédente est close
        i++;
      }
    });
    return cases;
  }
  function lireLiasse(lignes) {
    if (typeof lignes === "string") lignes = lignes.split(/\r?\n/);
    var texte = lignes.join("\n");
    var essais = ["normal", "simplifie"].map(function (cle) {
      var spec = LIASSE[cle], connus = codesDe(spec), trouves = {};
      lignes.forEach(function (ligne, i) {
        casesLigne(ligne, connus, Object.assign({}, spec.actif, spec.voisines)).forEach(function (c) {
          if (c.montants.length && !trouves[c.code]) trouves[c.code] = { montants: c.montants, ligne: i, texte: ligne };
        });
      });
      var requis = spec.requis.filter(function (c) { return trouves[c]; }).length;
      return { cle: cle, spec: spec, trouves: trouves, score: requis * 10 + Object.keys(trouves).length };
    });
    if (/2033-[AB]/.test(texte)) essais[1].score += 100;
    if (/205[0-3]/.test(texte)) essais[0].score += 100;
    var e = essais[0].score >= essais[1].score ? essais[0] : essais[1], spec = e.spec, t = e.trouves;
    var amortDe = {};
    Object.keys(spec.actif).forEach(function (b) { amortDe[spec.actif[b]] = b; });
    // Valeur d'une case pour la colonne N (0) ou N-1 (1).
    function valeur(ref, col) {
      var genre = /^(net|brut):/.test(ref) ? ref.split(":")[0] : "simple", code = ref.replace(/^(net|brut):/, "");
      if (genre === "simple") { var c = t[code]; return c && c.montants.length > col ? c.montants[col] : null; }
      var brut = t[code] ? t[code].montants[0] : null, a = t[spec.actif[code]];
      var am = a ? a.montants : [];
      if (genre === "brut") return col === 0 ? brut : null;
      // Après le code des amortissements : amortissements, net N, net N-1. Sans amortissement,
      // la case est vide : net N, net N-1 (le net N est alors égal au brut).
      var sansAmort = am.length && am.length < 3 && brut !== null && am[0] === brut;
      if (sansAmort) return am.length > col ? am[col] : null;
      if (col === 0) return am.length >= 2 ? am[1] : (brut !== null ? brut - (am[0] || 0) : null);
      return am.length >= 3 ? am[2] : null;
    }
    function colonne(col) {
      var r = {}, detail = {};
      Object.keys(spec.rubriques).forEach(function (k) {
        var total = 0, un = false, sources = [];
        spec.rubriques[k].forEach(function (terme) {
          var v = valeur(terme[1], col);
          if (v === null) return;
          un = true; total += terme[0] === "-" ? -v : v;
          sources.push(terme[0] + terme[1].replace(/^(net|brut):/, ""));
        });
        r[k] = un ? total : null;
        detail[k] = sources.join(" ").replace(/^\+/, "");
      });
      r.autresImmo = r.ain !== null ? r.ain - (r.participations || 0) : null;
      r.comptesCourants = [];
      return { valeurs: r, codes: detail };
    }
    var n = colonne(0), p = colonne(1);
    var aN1 = Object.keys(p.valeurs).some(function (k) { return k !== "comptesCourants" && nombre(p.valeurs[k]); });
    var manquants = spec.requis.filter(function (c) { return !t[c]; });
    var desequilibre = nombre(n.valeurs.bilan) && nombre(n.valeurs.passif) && Math.abs(n.valeurs.bilan - n.valeurs.passif) > 1;
    return { formulaire: e.cle, nom: spec.nom, cases: t, nbCases: Object.keys(t).length, n: n.valeurs, p: aN1 ? p.valeurs : null,
             codes: n.codes, manquants: manquants, desequilibre: desequilibre, dates: (texte.match(/\d{2}\/\d{2}\/\d{4}/g) || []).slice(0, 2) };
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
