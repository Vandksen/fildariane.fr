/* Le Fil d’Ariane — moteur de l'outil « Relevé du factor » (espace client Tarifold).

   Lit le relevé du compte courant vendeur (CCV) d'un contrat d'affacturage CIC Factoring
   Solutions et prépare l'écriture d'OD qui le reprend : chaque ligne du relevé passe au compte
   qui reflète, chez le vendeur, le compte tenu par le factor (achats et encours, compensation,
   fonds de garantie, réserves, financement, frais, TVA), et le compte courant du factor (467062)
   reçoit le solde net de chaque remise.

   Le relevé se lit à l'envers tel un relevé bancaire : une ligne au crédit du relevé est passée
   au crédit de son compte et au débit du 467062, et inversement.

   Lecture : le relevé peut être un scan, lu par reconnaissance de caractères, où des annotations
   à la main brouillent souvent les montants. Le montant de chaque ligne est donc déduit de l'écart
   entre deux soldes successifs du relevé (colonne « Solde », bien lue en général), et comparé au
   montant lu quand il y en a un. Tous les montants sont en centimes.

   Fonctions :
     lire(lignes, pages)         → { reconnu, precedent, final, numero, dateReleve, lignes, alertes } ;
                                   pages : page de chaque ligne, à donner si des pages n'ont pas été lues
     compteDe(libelle)           → code de compte (clé de COMPTES)
     mouvements(lignes, comptes) → débits et crédits par compte, avec la piste de calcul
     controles(lu, lignes)       → contrôles du relevé (solde, balance, TVA)
     ecritures(lignes, options)  → lignes d'écriture (une écriture par remise ou une pour le mois)
     exportX3(ecritures, options) → fichier d'import Sage X3 au modèle GAS (lignes G, D et A)
     relevesComptes(lignes, pages) → relevés des autres comptes (réserve URSSAF, fonds de garantie…)
     alerteCorriges(lignes, tableau) → alerte des montants corrigés par les soldes (page absente ?), ou null
     controlesCompte(b, avant)   → contrôles d'un de ces relevés (solde, suite des relevés)
     rapproche(lignesCcv, b)     → rapprochement d'un de ces relevés avec le compte courant
     lireSituation(lignes, pos)  → situation des comptes acheteurs (garantie, encours, retards, en k€)
     syntheseSituation(sit)      → totaux de la situation, encours non garanti, acheteurs en retard */
(function (racine) {
  "use strict";

  // Comptes du vendeur, d'après la note sur le contrat (méthode applicable à compter du 01/01/2027).
  var COMPTES = [
    { code: "ccv", compte: "467062", nom: "CIC Factor – compte courant (CCV)" },
    { code: "caf", compte: "467063", nom: "CIC Factor – compte d'affacturage (CAF)" },
    { code: "fdg", compte: "467064", nom: "CIC Factor – fonds de garantie 10 %" },
    { code: "reu", compte: "467065", nom: "CIC Factor – réserve 8 % RFA" },
    { code: "cca", compte: "467066", nom: "CIC Factor – compensation et ajustement (CCA)" },
    { code: "reb", compte: "467067", nom: "CIC Factor – réserve bis" },
    { code: "res", compte: "511500", nom: "Réserve disponible CIC Factor" },
    { code: "fin", compte: "517100", nom: "Compte courant CICL (financement)" },
    { code: "frais", compte: "627820", nom: "Frais d'affacturage" },
    { code: "cdf", compte: "668100", nom: "Charges financières CIC Factor" },
    { code: "tva", compte: "445666", nom: "TVA déductible sur services" },
    { code: "attente", compte: "471000", nom: "Compte d'attente (ligne non reconnue)" }
  ];

  // Libellés du relevé : forme canonique, compte et sens habituel (C : crédit du relevé, D : débit).
  // L'ordre compte : « TVA sur C.D.F. » est de la TVA, « Virement Réserve URSSAF sur Achat » n'est
  // pas la réserve disponible.
  var LIBELLES = [
    [/tva\s*sur\s*c\.?\s*d\.?\s*f/i, "TVA sur C.D.F. Débitrice", "tva", "D"],
    [/tva\s*sur\s*comm/i, "TVA sur Comm. Prestation de Service", "tva", "D"],
    [/tva\s*sur\s*achat/i, "TVA sur Achat", "tva", "D"],
    [/\btva\b/i, "TVA", "tva", "D"],
    [/achat\s*factures?/i, "Achat factures", "caf", "C"],
    [/^\W*avoirs?\b/i, "Avoirs", "caf", "D"],
    [/ajustement\s*positif\s*de\s*balance/i, "Ajustement Positif de Balance", "caf", "C"],
    [/ajustement\s*n.gatif\s*de\s*balance/i, "Ajustement Négatif de Balance", "caf", "D"],
    [/r.gularisation\s*de\s*balance/i, "Regularisation de Balance", "caf", null],
    [/r.gularisation\s*de\s*lettrage/i, "Regularisation de Lettrage", "caf", "D"],
    [/ajustement\s*positif\s*de\s*lettrage/i, "Ajustement Positif de Lettrage", "cca", "C"],
    [/ajustement\s*n.gatif\s*de\s*lettrage/i, "Ajustement Négatif de Lettrage", "cca", "D"],
    [/ajustement\s*positif\s*de\s*dilution/i, "Ajustement Positif de Dilution", "cca", "C"],
    [/ajustement\s*n.gatif\s*de\s*dilution/i, "Ajustement Négatif de Dilution", "cca", "D"],
    [/r.ajustement\s*fdg/i, "Réajustement FDG (Retrait)", "fdg", "C"],
    [/fonds?\s*de\s*garantie|\bfdg\b/i, "Virement Fonds De Garantie S/Achat", "fdg", "D"],
    [/ajustement\s*de\s*r.serve\s*u/i, "Ajustement de Réserve URSSAF", "reu", "C"],
    [/r.serve\s*u\.?\s*r\.?\s*s\.?\s*s\.?\s*a\.?\s*f|r.serve\s*rfa/i, "Virement Réserve URSSAF sur Achat", "reu", "D"],
    [/r.serve\s*bis/i, "Ajustement Réserve BIS", "reb", "D"],
    [/r.serve\s*sur\s*achat|r.serve\s*disponible/i, "Virement Réserve sur Achat", "res", "D"],
    [/virement\s*en\s*votre\s*faveur/i, "Virement en votre faveur", "fin", "D"],
    [/c\.?\s*d\.?\s*f\.?\s*d.bitrice|commission\s*de\s*financement/i, "C.D.F. Débitrice France HT", "cdf", "D"],
    [/commission\s*d.?\s*aff\w*\s*-?\s*sur\s*avoir/i, "Commission d'aff - sur Avoir", "frais", "D"],
    [/commission\s*d.?\s*aff\w*\s*-?\s*export/i, "Commission d'aff - Export", "frais", "D"],
    [/minimum\s*de\s*commission/i, "Minimum de commission", "frais", "D"],
    [/commission/i, "Commission d'affacturage", "frais", "D"],
    [/acc.s\s*internet/i, "Accès Internet transactionnel", "frais", "D"],
    [/forfait/i, "Forfait comptes acheteurs", "frais", "D"],
    [/frais|audit|revue\s*annuelle/i, null, "frais", "D"]
  ];
  // Libellé reconnu : { libelle, code, sens } ; null si la ligne ne ressemble à aucun libellé connu.
  function reconnait(texte) {
    for (var i = 0; i < LIBELLES.length; i++) {
      var l = LIBELLES[i];
      if (l[0].test(texte)) {
        // « Ajustement Réserve BIS (Complément) » ou « (Retrait) » : le complément est retenu.
        var lib = l[1];
        if (l[2] === "reb") lib = /retrait/i.test(texte) ? "Ajustement Réserve BIS (Retrait)" : "Ajustement Réserve BIS (Complément)";
        return { libelle: lib || propre(texte), code: l[2], sens: l[3] };
      }
    }
    return null;
  }
  function compteDe(libelle) { var r = reconnait(libelle || ""); return r ? r.code : "attente"; }
  function propre(t) { return String(t).replace(/[|_~«»“”"‘’*]+/g, " ").replace(/\s+/g, " ").trim(); }

  // ---------- Montants ----------
  // « 116.068,17 », « 101,743,38 » (point lu comme virgule), « 245,74DB », « ,84 ».
  // Séparateur de milliers : point (ou virgule mal lue), jamais l'espace, qui collerait au montant
  // les chiffres d'une annotation voisine.
  var RE_MONTANT = /(?:^|[^\d.,])(-?\d{1,3}(?:[.,]\d{3})*[.,]\d{2}|,\d{2})\s?(DB|D8|0B|DE)?(?=$|[^\d])/gi;
  function montantDe(txt) {
    var s = String(txt).replace(/\s/g, ""), neg = s.charAt(0) === "-";
    s = s.replace(/^-/, "");
    var ent = s.slice(0, -3).replace(/[.,]/g, ""), dec = s.slice(-2);
    var c = (parseInt(ent || "0", 10) * 100) + parseInt(dec, 10);
    return neg ? -c : c;
  }
  // Montants d'une ligne, dans l'ordre : { centimes, db (solde débiteur), texte, pos }.
  function montants(txt) {
    var r = [], m;
    RE_MONTANT.lastIndex = 0;
    while ((m = RE_MONTANT.exec(txt))) r.push({ centimes: montantDe(m[1]), db: !!m[2], texte: m[0].trim(), pos: m.index });
    return r;
  }
  // Solde signé, vu du factor : positif au crédit du relevé (dû au vendeur), négatif au débit (DB).
  function signe(m) { return m.db ? -m.centimes : m.centimes; }

  // ---------- Lecture du relevé ----------
  var RE_LIGNE = /(\d{2})[\/.](\d{2})[\/.](\d{2})\s+(\d{10,13})\s+(.+)$/;
  var RE_DATE = /\b\d{2}[\/.]\d{2}[\/.]\d{2}\b/;

  function lire(lignesTexte, pages) {
    var L = (lignesTexte || []).map(function (l) { return String(l); });
    // Le relevé du compte courant (CCV) commence à « RELEVES COMPTE COURANT » et finit à
    // « SOLDE DU RELEVE » ; les autres comptes (CCA, CAF, réserves) ont leurs propres relevés.
    var debut = -1;
    for (var i = 0; i < L.length; i++) if (/compte\s*courant/i.test(L[i]) && /relev/i.test(L[i])) { debut = i; break; }
    if (debut < 0) return { reconnu: false, precedent: null, final: null, numero: null, dateReleve: null, lignes: [], alertes: [] };
    var r = lireBloc(L, debut, true, pages), autres = [];
    r.debut = debut; r.pays = (titreReleve(L, debut) || {}).pays || "";
    // Autres relevés du compte courant du même document (autre mois, export…) : un seul est repris, les
    // autres sont annoncés. La page « Equivalent EUR de tous les comptes » est une copie, non comptée.
    for (i = r.fin + 1; i < L.length; i++) {
      if (!titreCcv(L, i)) continue;
      var b = lireBloc(L, i, true, pages);
      b.debut = i; b.pays = (titreReleve(L, i) || {}).pays || "";
      i = b.fin;
      if (!b.reconnu) continue;
      if (!r.reconnu) { r = b; continue; }
      if (/[ée]quivalent\s+eur/i.test(b.zone || "")) continue;
      if ([r].concat(autres).some(function (x) { return x.numero === b.numero && x.precedent === b.precedent && x.final === b.final && x.lignes.length === b.lignes.length; })) continue;
      autres.push(b);
    }
    if (autres.length) r.alertes.unshift((autres.length + 1) + " relevés du compte courant dans ce fichier : seul le " + nomCcv(r) + " est repris. Non repris : " + autres.map(function (x) { return nomCcv(x) + ", " + x.lignes.length + " ligne" + (x.lignes.length > 1 ? "s" : ""); }).join(" ; ") + ". Déposez chaque relevé dans un PDF à part, une fois cette écriture copiée.");
    return r;
  }
  // En-tête d'un relevé du compte courant, suivi de près par son numéro.
  function titreCcv(L, i) {
    if (!/compte\s*courant/i.test(L[i]) || !/relev/i.test(L[i]) || RE_LIGNE.test(L[i])) return false;
    return /relev.\s*num.ro/i.test(L.slice(i, i + 3).join("\n"));
  }
  // « n° 6 du 31/10/2026 (Allemagne Export) » ; r : relevé lu, ou { numero, dateReleve, pays, zone }.
  function nomCcv(r) {
    var q = [r.pays, r.zone].filter(Boolean).join(" ");
    return (r.numero ? "n° " + r.numero : "relevé") + (r.dateReleve ? " du " + jjmmaaaa(r.dateReleve) : "") + (q ? " (" + q + ")" : "");
  }

  // Un relevé de compte, de son titre à « SOLDE DU RELEVE ». ccv : true pour le compte courant
  // (libellés ramenés à leur forme canonique, export repéré, compte d'attente signalé) ; pour les
  // autres comptes, le libellé est gardé tel qu'il est écrit sur le relevé.
  // pages (facultatif) : page de chaque ligne de L. Une page absente entre deux lignes coupe le relevé.
  function lireBloc(L, debut, ccv, pages) {
    var r = { reconnu: false, precedent: null, datePrecedent: null, final: null, numero: null, dateReleve: null, lignes: [], alertes: [] };
    var precedent = null, rangPrecedent = -1, fin = -1, i;
    for (i = debut; i < L.length; i++) {
      var t = L[i];
      if (r.numero === null) {
        var n = /relev.\s*num.ro\s*(\S+)\s*du\s*(\d{2})[\/.](\d{2})[\/.](\d{2})\s*(.*)$/i.exec(t);
        if (n) {
          r.numero = /^\d+$/.test(n[1]) ? parseInt(n[1], 10) : null; r.dateReleve = { j: +n[2], m: +n[3], a: 2000 + +n[4] };
          // Zone du relevé (« Domestique », « Export »…), écrite après la date.
          r.zone = propre(n[5]) || "";
        }
      }
      if (/solde\s*du\s*pr.c.dent/i.test(t)) {
        var mp = montants(t); if (mp.length) { precedent = signe(mp[mp.length - 1]); rangPrecedent = i; }
        var dp = /(\d{2})[\/.](\d{2})[\/.](\d{2})/.exec(t);
        if (dp) r.datePrecedent = { j: +dp[1], m: +dp[2], a: 2000 + +dp[3] };
        continue;
      }
      if (/solde\s*du\s*relev/i.test(t) && !/pr.c.dent/i.test(t)) {
        var mf = montants(t); if (mf.length) r.final = signe(mf[mf.length - 1]);
        fin = i; break;
      }
      var m = RE_LIGNE.exec(t);
      if (!m) continue;
      var reste = m[5];
      // Libellé : jusqu'à la date de valeur, ou au premier montant.
      var coupe = reste.search(RE_DATE), ms = montants(reste);
      var finLib = coupe >= 0 ? coupe : (ms.length ? ms[0].pos : reste.length);
      var brut = reste.slice(0, finLib);
      var rec = ccv ? reconnait(brut) || reconnait(reste) : { libelle: propre(brut), code: null, sens: null };
      var apres = coupe >= 0 ? reste.slice(coupe + 8) : reste.slice(finLib);
      var am = montants(apres);
      r.lignes.push({
        date: { j: +m[1], m: +m[2], a: 2000 + +m[3] }, piece: m[4],
        libelle: rec ? rec.libelle : propre(brut), code: rec ? rec.code : "attente", sensHabituel: rec ? rec.sens : null,
        soldeLu: am.length ? signe(am[am.length - 1]) : null, montantLu: am.length > 1 ? am[0].centimes : null,
        texte: t.trim(), rang: i
      });
    }
    r.precedent = precedent;
    // Dernière ligne lue : les en-têtes répétés en haut de chaque page appartiennent au même relevé.
    r.fin = fin >= 0 ? fin : L.length - 1;
    r.finLue = fin >= 0;
    if (!r.lignes.length) return r;
    r.reconnu = true;

    // Montants : écart entre deux soldes successifs. Sans solde lu, le montant lu et le sens
    // habituel du libellé ; le solde est alors recalculé pour la ligne suivante.
    var avant = precedent;
    // Page non lue entre la ligne k et celle d'avant (le solde précédent pour la première, le solde du relevé
    // après la dernière) : l'écart des soldes couvrirait aussi les lignes de cette page.
    var coupure = function (k) {
      if (!pages) return false;
      var a = k ? r.lignes[k - 1].rang : rangPrecedent, b = k < r.lignes.length ? r.lignes[k].rang : fin;
      if (a < 0 || b < 0) return false;
      for (var p = pages[a] + 1; p < pages[b]; p++) if (pages.indexOf(p) === -1) return true;
      return false;
    };
    // Un seul montant lu sur une ligne, ou sur plusieurs de suite : solde (montant illisible) ou montant
    // (solde illisible) ? La ligne suivante complète, ou le solde du relevé après la dernière, tranche :
    // l'écart des soldes doit redonner son montant. Entre plusieurs lectures possibles, celle qui
    // respecte le mieux le sens habituel des libellés est proposée, et les lignes qui changent d'une lecture
    // à l'autre sont toujours à vérifier. Au-delà de six lignes de suite, tout n'est pas essayé : à vérifier aussi.
    // Rend la lecture de chaque ligne de la suite commençant en k, ou null si rien ne tranche.
    var lectures = function (depart, k) {
      var f = k, seul = function (l) { return l && l.soldeLu !== null && l.montantLu === null; };
      do f++; while (seul(r.lignes[f]) && !coupure(f));
      if (coupure(f)) return null;
      var suivante = r.lignes[f], court = f - k <= 6, bonnes = [];
      if (suivante ? suivante.montantLu === null : r.final === null || fin < 0) return null;
      var contraire = function (l, ecart) { return ecart === 0 || l.sensHabituel && l.sensHabituel !== (ecart > 0 ? "C" : "D") ? 1 : 0; };
      (function essaie(n, solde, choix, cout) {
        if (n === f) {
          // Sans solde de départ connu, une suite de montants ne se contrôle pas : dernier recours.
          if (solde === null) { bonnes.push({ choix: choix, cout: 1000 + cout }); return; }
          if (!suivante) { if (solde === r.final) bonnes.push({ choix: choix, cout: cout }); return; }
          var e = suivante.soldeLu - solde;
          if (Math.abs(e) === Math.abs(suivante.montantLu)) bonnes.push({ choix: choix, sens: e >= 0 ? "C" : "D", cout: cout + (suivante.montantLu ? contraire(suivante, e) : 0) });
          return;
        }
        var l = r.lignes[n], x = l.soldeLu, h = l.sensHabituel || "D";
        if (x >= 0) (court && solde !== null ? [h, h === "D" ? "C" : "D"] : [h]).forEach(function (s) {
          var v = s === "C" ? x : -x;
          essaie(n + 1, solde === null ? null : solde + v, choix.concat({ montant: x, sens: s, solde: null }), cout + contraire(l, v));
        });
        if (court || x < 0) {
          var d = solde === null ? null : x - solde;
          essaie(n + 1, x, choix.concat({ montant: d === null ? null : Math.abs(d), sens: d >= 0 ? "C" : "D", solde: x }), cout + (d === null ? 0 : contraire(l, d)));
        }
      })(k, depart, [], 0);
      if (!bonnes.length) return null;
      var mini = Math.min.apply(null, bonnes.map(function (b) { return b.cout; }));
      // Toutes les lectures contrôlées par les soldes comptent ; celles de dernier recours, seulement à défaut.
      if (mini < 1000) bonnes = bonnes.filter(function (b) { return b.cout < 1000; });
      bonnes.sort(function (a, b) { return a.cout - b.cout; });
      // Le sens de la ligne suivante change avec la lecture retenue : elle est à vérifier aussi.
      if (bonnes.some(function (b) { return b.sens !== bonnes[0].sens; })) sensDouteux = f;
      return bonnes[0].choix.map(function (c, n) {
        c.doute = mini >= 1000 ? "solde illisible : montant lu et sens habituel du libellé"
          : bonnes.some(function (b) { return b.choix[n].montant !== c.montant || b.choix[n].sens !== c.sens; }) ? "plusieurs lectures possibles du montant et du solde"
          : !court ? "trop de lignes à un seul montant à la suite pour exclure une autre lecture" : null;
        return c;
      });
    };
    // Solde mal lu sur la ligne k : en ajoutant au solde d'avant les montants lus, dans leur sens habituel (à défaut,
    // celui de l'écart), on retombe exactement sur un solde lu plus bas, ou sur le solde du relevé après la dernière
    // ligne. Les montants lus sont alors les bons. Une page absente ne donne pas cet accord.
    // Règle écartée quand les soldes s'accordent entre eux d'une ligne à l'autre, ou quand les montants lus
    // s'annulent (un ajustement et sa régularisation, lus au même mauvais montant) : l'écart des soldes est gardé.
    var soldeMalLu = function (k, depart) {
      var s = depart, precedente = depart;
      for (var n = k; n < r.lignes.length; n++) {
        var l = r.lignes[n];
        if (n > k && coupure(n) || l.montantLu === null || l.soldeLu === null) return false;
        s += (l.sensHabituel ? l.sensHabituel === "C" : l.soldeLu >= precedente) ? l.montantLu : -l.montantLu;
        if (s === l.soldeLu) return n > k && s !== depart;
        if (n > k && Math.abs(l.soldeLu - precedente) === Math.abs(l.montantLu)) return false;
        precedente = l.soldeLu;
      }
      return fin >= 0 && !coupure(n) && s === r.final;
    };
    // incertain : le solde de départ vient d'une ligne à vérifier, il ne permet pas de corriger la suivante.
    // trou : une ligne sans montant ni solde lisible précède ; l'écart jusqu'au prochain solde la couvre aussi.
    // sensDouteux : rang d'une ligne dont le sens dépend de la lecture retenue pour les lignes d'avant.
    var incertain = false, trou = false, sensDouteux = -1, suite = [], malLus = [];
    r.lignes.forEach(function (l, k) {
      var montant = null, sens = null, coupe = coupure(k);
      // Après une page non lue, le solde d'avant ne sert plus : le montant lu est gardé.
      if (coupe) { avant = null; incertain = trou = false; suite = []; }
      if (l.soldeLu !== null && l.montantLu === null) {
        if (!suite.length) suite = lectures(trou ? null : avant, k) || (incertain && lectures(null, k)) || [];
        var lue = suite.shift();
        if (lue) {
          if (lue.montant !== null) { montant = lue.montant; sens = lue.sens; }
          l.soldeLu = lue.solde;
          if (lue.doute) l.aVerifier = lue.doute;
        } else if (avant !== null) l.aVerifier = "un seul montant lu, pris pour le solde";
      }
      if (montant === null && avant !== null && l.soldeLu !== null) {
        var ecart = l.soldeLu - avant;
        if (!incertain && !trou && l.montantLu !== null && Math.abs(ecart) !== Math.abs(l.montantLu) && soldeMalLu(k, avant)) {
          ecart = (l.sensHabituel ? l.sensHabituel === "C" : ecart >= 0) ? l.montantLu : -l.montantLu;
          l.soldeLu = avant + ecart;
          malLus.push(jjmm(l.date));
        }
        if (!incertain || l.montantLu === null || Math.abs(ecart) === Math.abs(l.montantLu)) {
          montant = Math.abs(ecart); sens = ecart >= 0 ? "C" : "D";
          if (trou && !l.aVerifier && (l.montantLu === null || l.sensHabituel !== sens)) l.aVerifier = "écart des soldes, qui couvre aussi une ligne illisible au-dessus";
          else if (sensDouteux === k && !l.aVerifier) l.aVerifier = "sens incertain : plusieurs lectures possibles au-dessus";
        }
      }
      if (montant === null && l.montantLu !== null) {
        montant = l.montantLu; sens = l.sensHabituel || "D";
        if (!coupe || l.soldeLu === null || !l.sensHabituel) l.aVerifier = (l.soldeLu === null ? "solde illisible" : coupe ? "page non lue au-dessus" : avant === null ? "solde précédent illisible" : "solde précédent incertain") + " : montant lu et " + (l.sensHabituel ? "sens habituel du libellé" : "sens inconnu, débit par défaut");
      }
      if (montant === null) { montant = 0; sens = l.sensHabituel || "D"; l.aVerifier = "montant illisible"; }
      l.debit = sens === "D" ? montant : 0;
      l.credit = sens === "C" ? montant : 0;
      if (l.montantLu !== null && l.montantLu !== montant && !l.aVerifier) l.corrige = l.montantLu;
      trou = l.soldeLu === null && (trou || l.aVerifier === "montant illisible");
      // Le solde lu fait foi pour la ligne suivante ; à défaut, il est recalculé, s'il y a un départ connu.
      avant = l.soldeLu !== null ? l.soldeLu : avant === null ? null : avant + l.credit - l.debit;
      // Un solde lu à côté de son montant fait foi ; une lecture à vérifier laisse un départ incertain.
      incertain = l.soldeLu !== null && l.montantLu !== null ? false : !!l.aVerifier || incertain && l.soldeLu === null;
      if (ccv && l.code === "attente") r.alertes.push("Ligne non reconnue, passée au compte d'attente : « " + l.libelle + " » du " + jjmm(l.date) + ". Choisissez son compte dans le tableau 03.");
      delete l.sensHabituel; delete l.soldeLu; delete l.montantLu;
      l.n = k + 1;
    });
    if (ccv) marqueExport(r.lignes); else r.lignes.forEach(function (l) { delete l.code; });
    if (malLus.length) r.alertes.push((malLus.length > 1 ? malLus.length + " soldes mal lus" : "Un solde mal lu") + " (ligne" + (malLus.length > 1 ? "s" : "") + " du " +
      malLus.filter(function (x, i) { return malLus.indexOf(x) === i; }).join(", ") + ") : les montants lus sont retenus, car ils relient exactement le solde d'avant au solde d'après.");
    if (fin < 0) r.alertes.push("Fin du relevé (« SOLDE DU RELEVE ») non trouvée : vérifiez que toutes les lignes ont été lues.");
    return r;
  }

  // Une remise traite les factures France, puis les factures export : le bloc qui commence par un
  // second « Achat factures » de la même date, après la régularisation de lettrage, est l'export.
  function marqueExport(lignes) {
    var parDate = {};
    lignes.forEach(function (l) {
      var k = jjmm(l.date), e = parDate[k] = parDate[k] || { lettrage: false, achat: 0, exp: false };
      if (/^Achat factures/.test(l.libelle)) { e.achat++; if (e.achat > 1 && e.lettrage) e.exp = true; }
      if (/^Regularisation de Lettrage/.test(l.libelle)) e.lettrage = true;
      if (e.exp || /Export/.test(l.libelle)) l["export"] = true;
    });
  }

  // ---------- Relevés des autres comptes (réserves, fonds de garantie…) ----------
  // Chaque compte tenu par le factor a son relevé, au même dessin que celui du compte courant :
  // titre (« RESERVE U. », suivi du pays, de la devise et d'un code de trois lettres), numéro et
  // date, solde précédent, lignes, solde du relevé. Le relevé d'un autre compte ne donne pas
  // d'écriture : ses mouvements arrivent déjà par le compte courant (virement de réserve,
  // fonds de garantie). Il sert à rapprocher le compte du vendeur qui le reflète (467065…).
  var CODES_RELEVE = { CCV: "ccv", REU: "reu", FDG: "fdg", CAF: "caf", CCA: "cca", REB: "reb", RBI: "reb", RES: "res", RDI: "res" };
  function codeReleve(titre, code) {
    var c = CODES_RELEVE[String(code || "").toUpperCase()];
    if (c) return c;
    var t = String(titre || "");
    if (/compte\s*courant/i.test(t)) return "ccv";
    if (/r.serve\s*u\b|urssaf|r.serve\s*rfa/i.test(t)) return "reu";
    if (/r.serve\s*bis/i.test(t)) return "reb";
    if (/garantie|\bfdg\b/i.test(t)) return "fdg";
    if (/compensation|ajustement/i.test(t)) return "cca";
    if (/affacturage|\bcaf\b/i.test(t)) return "caf";
    if (/r.serve/i.test(t)) return "res";
    return null;
  }
  // Titre d'un relevé : « RESERVE U.  Pays : FRANCE  Devise : EUR  REU », la ligne suivante
  // portant « Relevé numéro ». Rend { titre, code } ou null.
  function titreReleve(L, i) {
    var t = L[i], m = /^\s*(.+?)\s+pays\s*:\s*(.*?)\s*devise\s*:?\s*[A-Z]{3}\s+([A-Za-z]{2,4})\s*$/i.exec(t);
    if (!m || /situation\s*comptes/i.test(t)) return null;
    for (var k = i + 1; k < Math.min(L.length, i + 3); k++) if (/relev.\s*num.ro/i.test(L[k])) return { titre: propre(m[1]), code: m[3].toUpperCase(), pays: m[2] ? nomPays(m[2]) : "" };
    return null;
  }
  // Alerte des montants lus différemment de l'écart des soldes (« corrige »), ou null s'il n'y en a pas.
  // Le solde du relevé reste juste : sans cette alerte, une page absente du PDF passerait inaperçue.
  function alerteCorriges(lignes, tableau) {
    var c = lignes.filter(function (l) { return l.corrige; }), s = c.length > 1 ? "s" : "";
    if (!c.length) return null;
    var dates = c.map(function (l) { return jjmm(l.date); }).filter(function (x, i, t) { return t.indexOf(x) === i; });
    return c.length + " montant" + s + " lu" + s + " différemment de l'écart des soldes : le montant retenu est celui des soldes (« lu » sous le montant, tableau " + tableau + "). Si le montant lu est bien celui du relevé, un solde est mal lu à cette ligne ou juste avant, ou une page ou des lignes manquent juste avant : vérifiez sur le relevé (ligne" + s + " du " +
      dates.slice(0, 6).join(", ") + (dates.length > 6 ? "…" : "") + ").";
  }
  // Tous les relevés d'un document, sauf celui du compte courant (lu par lire()).
  function relevesComptes(lignesTexte, pages) {
    var L = (lignesTexte || []).map(function (l) { return String(l); }), r = [];
    for (var i = 0; i < L.length; i++) {
      var t = titreReleve(L, i);
      if (!t) continue;
      var code = codeReleve(t.titre, t.code);
      var b = lireBloc(L, i, code === "ccv", pages);
      // Le titre et le numéro sont répétés en haut de chaque page : on reprend après la fin du relevé.
      if (b.fin > i) i = b.fin;
      if (code === "ccv") continue;
      if (!b.reconnu && b.precedent === null) continue;
      // Page récapitulative « Equivalent EUR de tous les comptes » : copie d'un relevé déjà lu.
      var zoneNette = propre(String(b.zone || "").replace(/\s*[ée]quivalent\s+eur.*$/i, ""));
      var double = r.some(function (x) {
        return x.code === (code || "attente") && x.numero === b.numero && x.precedent === b.precedent && x.final === b.final && x.lignes.length === b.lignes.length;
      });
      if (double) continue;
      b.zone = zoneNette;
      // Un même compte peut avoir plusieurs relevés du même numéro dans un document (un par pays
      // ou par zone) : le pays et la zone les distinguent.
      b.titre = t.titre; b.codeReleve = t.code; b.code = code || "attente"; b.pays = t.pays;
      b.reconnu = true;
      var ac = alerteCorriges(b.lignes, "06");
      if (ac) b.alertes.push(ac);
      r.push(b);
    }
    return r;
  }

  // Contrôles d'un relevé d'un autre compte : solde, suite avec le relevé du mois précédent.
  // Chaque contrôle au format de controles().
  function controlesCompte(b, precedent) {
    var r = [], tc = 0, td = 0;
    b.lignes.forEach(function (l) { tc += l.credit || 0; td += l.debit || 0; });
    if (b.precedent !== null && b.final !== null) {
      var calc = b.precedent + tc - td;
      r.push({ cle: "solde", titre: "Solde du relevé", ok: calc === b.final ? accordSolde(b.lignes).ok : false,
        texte: calc === b.final ? accordSolde(b.lignes).texte : "Écart de " + euros(Math.abs(calc - b.final)) + " € entre le solde calculé et le solde du relevé.",
        piste: [["", "Solde du précédent relevé", b.precedent], ["+", "Crédits du relevé", tc], ["−", "Débits du relevé", td], ["=", "Solde calculé", calc], ["", "Solde du relevé (lu)", b.final]] });
    } else {
      r.push(soldeNonControle(b, b.lignes));
    }
    if (precedent) {
      // Un solde non lu ne prouve ni la suite ni la rupture : seuls les numéros restent contrôlés.
      var manque = [];
      if (precedent.final === null) manque.push("le solde du relevé" + (precedent.numero ? " n° " + precedent.numero : " d'avant"));
      if (b.precedent === null) manque.push("le solde précédent" + (b.numero ? " du n° " + b.numero : " de ce relevé"));
      var suite = precedent.final === b.precedent, num = !precedent.numero || !b.numero || b.numero === precedent.numero + 1;
      r.push({ cle: "suite", titre: "Suite des relevés", ok: !num ? false : manque.length ? null : suite, attente: manque.length > 0,
        texte: (manque.length ? "Reprise du solde non contrôlée : " + manque.join(" et ") + (manque.length > 1 ? " ne sont pas lus." : " n'est pas lu.") : suite ? "Le solde précédent reprend le solde du relevé" + (precedent.numero ? " n° " + precedent.numero : "") + "." : "Le solde précédent (" + euros(b.precedent) + " €) ne reprend pas le solde du relevé" + (precedent.numero ? " n° " + precedent.numero : "") + " (" + euros(precedent.final) + " €).") +
               (num ? "" : " Numéros non consécutifs : un relevé manque entre le n° " + precedent.numero + " et le n° " + b.numero + ".") });
    }
    return r;
  }

  // Rapprochement d'un relevé d'un autre compte avec les lignes du compte courant de la même
  // période : un débit du compte courant vers la réserve (virement de réserve) est un crédit du
  // relevé de la réserve, et inversement. Les lignes sont appariées par montant, à la même date
  // d'abord, puis à trois jours près.
  function rapproche(lignesCcv, b) {
    var debut = b.datePrecedent ? cle(b.datePrecedent) : 0, fin = b.dateReleve ? cle(b.dateReleve) : 99999999;
    var cote = (lignesCcv || []).filter(function (l) { return l.code === b.code && cle(l.date) > debut && cle(l.date) <= fin && (l.debit || l.credit); })
      .map(function (l) { return { l: l, m: (l.debit || 0) - (l.credit || 0), pris: false }; });
    var rel = b.lignes.filter(function (l) { return l.debit || l.credit; }).map(function (l) { return { l: l, m: (l.credit || 0) - (l.debit || 0), pris: false }; });
    var paires = [];
    [0, 3].forEach(function (tol) {
      rel.forEach(function (x) {
        if (x.pris) return;
        for (var k = 0; k < cote.length; k++) {
          var y = cote[k];
          if (y.pris || y.m !== x.m || Math.abs(jour(y.l.date) - jour(x.l.date)) > tol) continue;
          x.pris = y.pris = true; paires.push({ releve: x.l, ccv: y.l, montant: x.m }); break;
        }
      });
    });
    // Un relevé détaillé facture par facture (compte d'affacturage) ne retrouve pas ses lignes une à
    // une au compte courant, qui n'en porte que le total : les lignes restantes sont alors
    // rapprochées par pièce (référence de remise), quand les deux totaux de la pièce sont égaux.
    var parPiece = function (liste) { var g = {}; liste.forEach(function (z) { if (z.pris) return; (g[z.l.piece] = g[z.l.piece] || []).push(z); }); return g; };
    var gRel = parPiece(rel), gCcv = parPiece(cote);
    Object.keys(gRel).forEach(function (pc) {
      var a = gRel[pc], b = gCcv[pc];
      if (!b) return;
      var sa = a.reduce(function (s, z) { return s + z.m; }, 0), sb = b.reduce(function (s, z) { return s + z.m; }, 0);
      if (sa !== sb || !sa) return;
      a.forEach(function (z) { z.pris = true; paires.push({ releve: z.l, ccv: b[0].l, montant: z.m, parPiece: true }); });
      b.forEach(function (z) { z.pris = true; });
    });
    // Lignes du relevé qui s'annulent entre elles (encaissement d'un acheteur puis virement au
    // compte dédié, même montant, à trois jours au plus) : sans effet sur le solde, elles n'ont pas
    // à paraître au compte courant.
    var compensees = [];
    rel.forEach(function (x) {
      if (x.pris) return;
      for (var k = 0; k < rel.length; k++) {
        var y = rel[k];
        if (y === x || y.pris || y.m !== -x.m || Math.abs(jour(y.l.date) - jour(x.l.date)) > 3) continue;
        x.pris = y.pris = true; compensees.push(x.m > 0 ? { credit: x.l, debit: y.l, montant: x.m } : { credit: y.l, debit: x.l, montant: y.m }); break;
      }
    });
    var tCcv = cote.reduce(function (s, y) { return s + y.m; }, 0), tRel = rel.reduce(function (s, x) { return s + x.m; }, 0);
    return { paires: paires, compensees: compensees, releveSeuls: rel.filter(function (x) { return !x.pris; }).map(function (x) { return x.l; }),
             ccvSeuls: cote.filter(function (y) { return !y.pris; }).map(function (y) { return y.l; }),
             totalCcv: tCcv, totalReleve: tRel, ecart: tRel - tCcv };
  }

  // ---------- Situation des comptes acheteurs (SCA) ----------
  // État mensuel du factor : pour chaque acheteur (client du vendeur), la garantie accordée, l'encours
  // de factures achetées, le disponible (garantie moins encours) et le retard de plus d'un mois,
  // en milliers d'euros, pays par pays. Une case vide vaut zéro : la colonne d'un nombre se lit à
  // sa position sous les titres (PDF à texte) ; à défaut, par la règle disponible = garantie − encours.
  var CHAMPS_SCA = ["garantie", "encours", "disponible", "retard"];
  var PAYS = { "REPUBLIQUE TCHE": "République tchèque", "CROATIE (HRVATS": "Croatie", "COTE D IVOIRE": "Côte d'Ivoire", SLOVENIE: "Slovénie", "REPUBLIQUE TCHEQUE": "République tchèque" };
  function nomPays(p) {
    p = propre(p).toUpperCase();
    if (PAYS[p]) return PAYS[p];
    return p.toLowerCase().replace(/(^|[\s-])([a-zà-ÿ])/g, function (x, a, b) { return a + b.toUpperCase(); });
  }
  // Morceaux d'une ligne découpés en mots, chacun avec son x estimé (largeur moyenne d'un caractère).
  function mots(pos) {
    var r = [];
    (pos || []).forEach(function (m) {
      var t = String(m.t), w = t.length ? (m.fin - m.x) / t.length : 0, re = /\S+/g, x;
      while ((x = re.exec(t))) r.push({ t: x[0], x: m.x + x.index * w, fin: m.x + (x.index + x[0].length) * w });
    });
    return r;
  }
  // Colonnes lues sur la ligne de titres : bornes de début de chaque colonne de montants.
  function colonnesSca(pos) {
    var w = mots(pos), x = {};
    w.forEach(function (m) {
      var k = /^garantie/i.test(m.t) ? "garantie" : /^date/i.test(m.t) ? "date" : /^encours/i.test(m.t) ? "encours" : /^disponible/i.test(m.t) ? "disponible" : /^retard/i.test(m.t) ? "retard" : null;
      if (k && x[k] === undefined) x[k] = m.x;
    });
    if (x.garantie === undefined || x.encours === undefined || x.disponible === undefined || x.retard === undefined) return null;
    return x;
  }
  function colonneDe(col, xm) {
    if (xm >= col.retard) return "retard";
    if (xm >= col.disponible) return "disponible";
    if (xm >= col.encours) return "encours";
    if (col.date !== undefined && xm >= col.date) return "date";
    if (xm >= col.garantie - 4) return "garantie";
    return null;
  }
  // Règle du relevé : disponible = garantie − encours, à 1 près (arrondi au millier), et nul quand
  // l'encours dépasse la garantie ; un encours négatif (avoirs non imputés) laisse toute la garantie
  // disponible ; le retard ne dépasse pas l'encours.
  function coherent(v, exact) {
    var tol = exact ? 0 : 1;
    return Math.abs(v.disponible - Math.max(0, v.garantie - Math.max(0, v.encours))) <= tol && v.retard <= Math.max(0, v.encours) + tol;
  }
  // Sans position : chaque façon de ranger les nombres, dans l'ordre, sous les quatre colonnes ;
  // gardées celles qui suivent la règle (« SANS LIGNE » : ni garantie, ni disponible). Plusieurs façons possibles : la ligne est à vérifier.
  function devine(nombres, sansLigne) {
    var sol = [];
    (function essaie(i, champ, v) {
      if (i === nombres.length) { if (coherent(v) && !(sansLigne && v.disponible)) sol.push(JSON.parse(JSON.stringify(v))); return; }
      for (var c = champ; c < 4; c++) {
        if (sansLigne && c === 0) continue;
        var k = CHAMPS_SCA[c], a = v[k]; v[k] = nombres[i];
        essaie(i + 1, c + 1, v);
        v[k] = a;
      }
    })(0, 0, { garantie: 0, encours: 0, disponible: 0, retard: 0 });
    // Une lecture exacte est proposée avant celles qui ne tiennent qu'à l'arrondi près.
    return sol.filter(function (v) { return coherent(v, true); }).concat(sol.filter(function (v) { return !coherent(v, true); }));
  }
  var RE_ACHETEUR = /^(.+?)\s+([0-9A-Z]{9})\s+(\d{5})((?:\s+-?\d{1,6})*)\s*$/;
  // Première situation d'un document ; lireSituations les rend toutes, une par date.
  function lireSituation(lignesTexte, positions) { return lireSituations(lignesTexte, positions)[0]; }
  function lireSituations(lignesTexte, positions) {
    var L = (lignesTexte || []).map(function (l) { return String(l); }), P = positions || [];
    var r = { reconnu: false, date: null, acheteurs: [], alertes: [] }, pays = "", col = null, dernier = null;
    // Date de la situation : écrite en haut de page, juste avant ou juste après le titre, toujours avec les
    // mêmes mots. Une autre date (pied de page, « édité le ») ne change pas de situation.
    var mots1 = null, attente = null, entete = false;
    for (var i = 0; i < L.length; i++) {
      var t = L[i], pos = P[i] || null;
      // Repères de marge (« 2 », « 0 », « X ») collés au début d'une ligne : ignorés.
      if (pos) pos = pos.filter(function (m) { return m.x > 30; });
      var net = pos ? pos.map(function (m) { return m.t; }).join("  ") : t.replace(/^\s*[0-9A-Z]\s{2,}(?=\S)/, "");
      var sca = /situation\s*comptes\s*acheteurs/i.test(net);
      if (sca) { r.reconnu = true; var mp = /pays\s*:\s*(.+?)\s{2,}devise/i.exec(net) || /pays\s*:\s*(.+?)\s+devise/i.exec(net); if (mp) pays = nomPays(mp[1]); if (attente) { r.date = attente; attente = null; } entete = true; continue; }
      var md = /\ble\s+(\d{2})[\/.](\d{2})[\/.](\d{2,4})\b/i.exec(net);
      if (md) {
        var avantDate = net.slice(0, md.index + 2).toLowerCase().replace(/[^a-zà-ÿ]/g, ""), dj = { j: +md[1], m: +md[2], a: md[3].length === 2 ? 2000 + +md[3] : +md[3] };
        if (mots1 === null) { mots1 = avantDate; r.date = dj; }
        else if (avantDate === mots1) { if (entete) { r.date = dj; attente = null; } else attente = dj; }
      }
      if (!r.reconnu) continue;
      if (/garantie/i.test(net) && /encours/i.test(net)) { col = pos ? colonnesSca(pos) : null; continue; }
      var a = RE_ACHETEUR.exec(net.replace(/\s+/g, " ").trim());
      // Code de l'acheteur : SIREN, ou zéros pour un acheteur étranger, parfois lettres mêlées (« 280B0B921 »).
      if (a && a[2].replace(/\D/g, "").length >= 6) {
        var nombres = a[4].trim() ? a[4].trim().split(/\s+/).map(Number) : [];
        dernier = { pays: pays, nom: propre(a[1]), siren: /^0{9}$/.test(a[2]) ? "" : a[2], code: a[3], garantie: 0, encours: 0, disponible: 0, retard: 0, sansLigne: false, ville: "", reference: "", _nombres: nombres, _pos: null, _date: r.date };
        entete = false;
        if (pos && col) {
          var w = mots(pos), apres = w.filter(function (m) { return m.t === a[3]; })[0];
          dernier._pos = w.filter(function (m) { return apres && m.x > apres.x && /^-?\d+$/.test(m.t); }).map(function (m) { return { n: +m.t, k: colonneDe(col, m.x) }; });
        }
        r.acheteurs.push(dernier);
        continue;
      }
      var adr = /^(.*?)\s*\/(\d{6,8})\/\s*(sans\s*ligne)?/i.exec(net);
      if (adr && dernier && !dernier.reference) {
        dernier.reference = adr[2]; dernier.sansLigne = !!adr[3];
        dernier.ville = propre(adr[1]).replace(/^(\S+)\s+/, "$1 ");
      }
    }
    // Montants de chaque acheteur, une fois « SANS LIGNE » connu (il est sur la ligne d'adresse).
    r.acheteurs.forEach(function (x) {
      var v = null;
      if (x._pos && x._pos.length === x._nombres.length && x._pos.every(function (p) { return p.k && p.k !== "date"; })) {
        v = { garantie: 0, encours: 0, disponible: 0, retard: 0 };
        x._pos.forEach(function (p) { v[p.k] = p.n; });
        if (!coherent(v)) { x.aVerifier = "colonnes lues incohérentes (disponible ≠ garantie − encours)"; }
      } else {
        var sol = devine(x._nombres, x.sansLigne);
        if (sol.length) { v = sol[0]; if (sol.length > 1) x.aVerifier = "colonnes déduites : " + sol.length + " lectures possibles, vérifiez sur le relevé"; }
        else { v = { garantie: 0, encours: 0, disponible: 0, retard: 0 }; x.aVerifier = "montants illisibles : " + x._nombres.join(" "); }
      }
      CHAMPS_SCA.forEach(function (k) { x[k] = v[k]; });
      delete x._nombres; delete x._pos;
    });
    // Une situation par date ; un acheteur lu avant toute date suit la première.
    var sits = [];
    r.acheteurs.forEach(function (x) {
      var dt = x._date || premiere(r.acheteurs) || r.date, s = sits.filter(function (y) { return y.date === dt || y.date && dt && cle(y.date) === cle(dt); })[0];
      if (!s) sits.push(s = { reconnu: true, date: dt, acheteurs: [], alertes: [] });
      s.acheteurs.push(x);
    });
    r.acheteurs.forEach(function (x) { delete x._date; });
    if (!sits.length) sits.push(r);
    sits.forEach(alerteSituation);
    return sits;
  }
  function premiere(acheteurs) { for (var i = 0; i < acheteurs.length; i++) if (acheteurs[i]._date) return acheteurs[i]._date; return null; }
  // Une seule alerte pour les lignes à vérifier, qui portent chacune leur motif.
  function alerteSituation(r) {
    var av = r.acheteurs.filter(function (x) { return x.aVerifier; });
    if (av.length === 1) r.alertes.push("Situation des comptes acheteurs : " + av[0].nom + ", " + av[0].aVerifier + ".");
    else if (av.length) r.alertes.push("Situation des comptes acheteurs : " + av.length + " lignes à vérifier sur le document (colonnes déduites, « à vérifier » dans la liste de tous les acheteurs, tableau 07) : " +
      av.slice(0, 8).map(function (x) { return x.nom; }).join(", ") + (av.length > 8 ? "…" : "") + ".");
  }

  // Ajoute une situation (d'un document, sit.doc) à la liste. Un factor peut remettre un PDF par pays : à la même
  // date, seuls les pays présents dans la nouvelle remplacent ceux déjà lus. Rend { situations, remplacees :
  // [{ doc, pays, noms }] }, les acheteurs remplacés que la nouvelle ne reprend pas.
  function ajouteSituation(situations, sit) {
    var remplacees = [], meme = function (x, y) { return x.pays === y.pays && x.nom === y.nom && x.code === y.code; };
    var garde = (situations || []).filter(function (s) {
      if ((s.date && cle(s.date)) !== (sit.date && cle(sit.date))) return true;
      var ote = s.acheteurs.filter(function (x) { return sit.acheteurs.some(function (y) { return y.pays === x.pays; }); });
      var perdus = ote.filter(function (x) { return !sit.acheteurs.some(function (y) { return meme(x, y); }); });
      if (perdus.length) remplacees.push({ doc: s.doc, pays: perdus.map(function (x) { return x.pays; }).filter(function (p, i, t) { return p && t.indexOf(p) === i; }), noms: perdus.map(function (x) { return x.nom; }) });
      s.acheteurs = s.acheteurs.filter(function (x) { return ote.indexOf(x) === -1; });
      return s.acheteurs.length > 0;
    });
    return { situations: garde.concat([sit]), remplacees: remplacees };
  }
  // Une situation par date : les acheteurs de tous les documents de cette date.
  function situationsParDate(situations) {
    var r = [];
    (situations || []).forEach(function (s) {
      var m = r.filter(function (x) { return (x.date && cle(x.date)) === (s.date && cle(s.date)); })[0];
      if (m) m.acheteurs = m.acheteurs.concat(s.acheteurs); else r.push({ date: s.date, acheteurs: s.acheteurs });
    });
    return r;
  }

  // Synthèse d'une situation : totaux, encours non garanti (dépassement de la garantie, ou encours
  // d'un acheteur sans ligne de garantie), retards, et acheteurs à suivre. En milliers d'euros.
  function syntheseSituation(sit) {
    var t = { acheteurs: 0, garantie: 0, encours: 0, disponible: 0, retard: 0, nonGaranti: 0, enRetard: 0, depassements: 0, sansLigneEncours: 0, pays: {} };
    (sit.acheteurs || []).forEach(function (x) {
      var ng = Math.max(0, x.encours - x.garantie), p = t.pays[x.pays] = t.pays[x.pays] || { garantie: 0, encours: 0, disponible: 0, retard: 0, nonGaranti: 0, acheteurs: 0 };
      t.acheteurs++; p.acheteurs++;
      CHAMPS_SCA.forEach(function (k) { t[k] += x[k]; p[k] += x[k]; });
      t.nonGaranti += ng; p.nonGaranti += ng;
      if (x.retard) t.enRetard++;
      if (ng && !x.sansLigne) t.depassements++;
      if (ng && x.sansLigne) t.sansLigneEncours++;
    });
    return t;
  }
  function nonGaranti(x) { return Math.max(0, x.encours - x.garantie); }

  // ---------- Mouvements par compte ----------
  function mouvements(lignes, comptes) {
    var par = {};
    lignes.forEach(function (l) {
      var c = l.code || "attente", x = par[c] = par[c] || { code: c, debit: 0, credit: 0, piste: [], n: 0 };
      x.debit += l.debit || 0; x.credit += l.credit || 0; x.n++;
    });
    var ccv = { code: "ccv", debit: 0, credit: 0, n: 0 };
    lignes.forEach(function (l) { ccv.debit += l.credit || 0; ccv.credit += l.debit || 0; });
    return COMPTES.map(function (c) {
      if (c.code === "ccv") return ccv.debit || ccv.credit ? { code: "ccv", compte: (comptes && comptes.ccv) || c.compte, nom: c.nom, debit: ccv.debit, credit: ccv.credit } : null;
      var x = par[c.code];
      if (!x) return null;
      return { code: c.code, compte: (comptes && comptes[c.code]) || c.compte, nom: c.nom, debit: x.debit, credit: x.credit, n: x.n };
    }).filter(Boolean);
  }

  // ---------- Contrôles ----------
  // Solde retrouvé alors que des lignes restent à vérifier, ou gardent un montant lu différent (« corrige ») :
  // leurs montants viennent des soldes, l'accord ne les confirme pas. Le contrôle n'est alors pas « conforme » (ok : null).
  function accordSolde(lignes) {
    var n = lignes.filter(function (l) { return l.aVerifier; }).length, c = lignes.filter(function (l) { return l.corrige && !l.aVerifier; }).length, motifs = [];
    if (n) motifs.push(n > 1 ? n + " lignes restent à vérifier" : "une ligne reste à vérifier");
    if (c) motifs.push(c > 1 ? c + " montants, déduits des soldes, diffèrent des montants lus" : "un montant, déduit des soldes, diffère du montant lu");
    return { ok: n + c ? null : true, texte: "Le solde précédent plus les lignes redonne le solde du relevé" + (n + c ? ", mais " + motifs.join(" et ") + " : l'accord des soldes ne confirme pas " + (n + c > 1 ? "ces montants." : "ce montant.") : ".") };
  }
  // Un des deux soldes n'est pas lu : le contrôle reste affiché, en attente, avec son motif.
  function soldeNonControle(lu, lignes) {
    var doutes = lignes.filter(function (l) { return l.aVerifier; }).length;
    return { cle: "solde", titre: "Solde du relevé", ok: null, attente: true,
      texte: "Non contrôlé : " + (lu.precedent !== null ? "le solde du relevé n'est pas lu" : lu.final !== null ? "le solde précédent n'est pas lu" : "ni le solde précédent ni le solde du relevé ne sont lus") + "." +
             (doutes ? " " + (doutes > 1 ? doutes + " lignes sont" : "Une ligne est") + " à vérifier dans le détail du relevé." : "") };
  }
  // Chaque contrôle : { cle, titre, ok (true, false ou null si non applicable), texte, piste }.
  function controles(lu, lignes) {
    var r = [], tc = 0, td = 0;
    lignes.forEach(function (l) { tc += l.credit || 0; td += l.debit || 0; });
    // 1. Solde du relevé.
    if (lu && lu.precedent !== null && lu.final !== null) {
      var calc = lu.precedent + tc - td;
      r.push({ cle: "solde", titre: "Solde du relevé", ok: calc === lu.final ? accordSolde(lignes).ok : false,
        texte: calc === lu.final ? accordSolde(lignes).texte : "Écart de " + euros(Math.abs(calc - lu.final)) + " € entre le solde calculé et le solde du relevé : une ligne manque ou est mal lue, ou le solde précédent ou le solde du relevé est mal lu. Vérifiez sur le document.",
        piste: [["", "Solde du précédent relevé", lu.precedent], ["+", "Crédits du relevé", tc], ["−", "Débits du relevé", td], ["=", "Solde calculé", calc], ["", "Solde du relevé (lu)", lu.final]] });
    } else if (lu && lignes.length) r.push(soldeNonControle(lu, lignes));
    // 2. Ajustements de balance et régularisations : ils s'annulent dans chaque remise.
    var bal = {};
    lignes.forEach(function (l) {
      if (!/Balance/.test(l.libelle)) return;
      var k = jjmm(l.date) + (l["export"] ? " export" : ""), b = bal[k] = bal[k] || { aj: 0, reg: 0 };
      var v = (l.credit || 0) - (l.debit || 0);
      if (/^Ajustement/.test(l.libelle)) b.aj += v; else b.reg += v;
    });
    var ecartsBal = Object.keys(bal).filter(function (k) { return bal[k].aj + bal[k].reg !== 0; });
    if (Object.keys(bal).length) r.push({ cle: "balance", titre: "Ajustements de balance", ok: !ecartsBal.length,
      texte: ecartsBal.length ? "L'ajustement et sa régularisation ne s'annulent pas pour : " + ecartsBal.join(", ") + "." : "Chaque ajustement de balance est annulé par sa régularisation dans la même remise." });
    // 3. TVA : 20 % des frais et de la commission de financement (facture mensuelle du factor, FOA).
    var ht = 0, tva = 0;
    lignes.forEach(function (l) {
      var v = (l.debit || 0) - (l.credit || 0);
      if (l.code === "frais" || l.code === "cdf") ht += v;
      if (l.code === "tva") tva += v;
    });
    if (ht || tva) {
      var attendu = Math.round(ht * 0.2), ecart = tva - attendu, tolere = Math.max(5, lignes.filter(function (l) { return l.code === "tva"; }).length);
      r.push({ cle: "tva", titre: "TVA des frais", ok: Math.abs(ecart) <= tolere,
        texte: "Frais HT " + euros(ht) + " €, TVA " + euros(tva) + " €, TTC " + euros(ht + tva) + " € : à rapprocher de la facture mensuelle du factor (FOA)." + (Math.abs(ecart) > tolere ? " La TVA s'écarte de " + euros(Math.abs(ecart)) + " € de 20 % des frais." : ""),
        piste: [["", "Frais d'affacturage et commission de financement HT", ht], ["×", "Taux de TVA", null, "20 %"], ["=", "TVA attendue", attendu], ["", "TVA du relevé", tva]] });
    }
    // 4. Compte courant du factor en fin de mois.
    if (lu && lu.final !== null) r.push({ cle: "ccv", titre: "Compte courant du factor (467062)", ok: null,
      texte: lu.final < 0 ? "Après saisie, le 467062 doit être créditeur de " + euros(-lu.final) + " € (dû au factor, solde débiteur du relevé)." : lu.final > 0 ? "Après saisie, le 467062 doit être débiteur de " + euros(lu.final) + " € (dû par le factor)." : "Après saisie, le 467062 doit être soldé." });
    return r;
  }

  // Une ligne à montant négatif passe de l'autre côté, en positif ; une ligne qui porte un débit et
  // un crédit donne deux lignes. Rend [{ debit, credit }], un seul des deux rempli.
  function parSens(l) {
    var r = [], d = l.debit || 0, c = l.credit || 0;
    if (d) r.push(d > 0 ? { debit: d, credit: null } : { debit: null, credit: -d });
    if (c) r.push(c > 0 ? { debit: null, credit: c } : { debit: -c, credit: null });
    return r;
  }

  // ---------- Écritures ----------
  // options : { comptes, regroupement ("remise" ou "mois"), journal } ; date d'une remise : sa date ;
  // pièce : la référence de remise la plus fréquente du groupe.
  function ecritures(lignes, options) {
    var o = options || {}, comptes = o.comptes || {};
    function cpt(code) { return comptes[code] || compteDefaut(code); }
    var groupes = [], index = {};
    lignes.forEach(function (l) {
      var k = o.regroupement === "mois" ? "mois" : cle(l.date);
      if (!index[k]) { index[k] = { lignes: [], date: l.date }; groupes.push(index[k]); }
      index[k].lignes.push(l);
      if (o.regroupement === "mois" && cle(l.date) > cle(index[k].date)) index[k].date = l.date;
    });
    var r = [];
    groupes.forEach(function (g) {
      var date = jjmmaaaa(g.date), freq = {}, piece = "", net = 0;
      g.lignes.forEach(function (l) { freq[l.piece] = (freq[l.piece] || 0) + 1; });
      Object.keys(freq).forEach(function (p) { if (!piece || freq[p] > freq[piece]) piece = p; });
      if (o.regroupement === "mois") piece = o.piece || piece;
      var premier = true;
      g.lignes.forEach(function (l) {
        if (!l.debit && !l.credit) return;
        net += (l.credit || 0) - (l.debit || 0);
        // origine : rang de la ligne du relevé dans la liste reçue (justificatif de la ligne d'écriture).
        parSens(l).forEach(function (v) {
          r.push({ date: date, piece: piece, compte: cpt(l.code), libelle: l.libelle + (l["export"] && !/Export/.test(l.libelle) ? " (export)" : ""),
                   debit: v.debit, credit: v.credit, debut: premier, origine: lignes.indexOf(l) });
          premier = false;
        });
      });
      if (net) r.push({ date: date, piece: piece, compte: cpt("ccv"),
        libelle: o.regroupement === "mois" ? "Relevé CCV du " + date : (/^\d{12}$/.test(piece) && g.lignes.some(function (l) { return l.code === "caf"; }) ? "Remise " + piece + " du " + jjmm(g.date) + "/" + deux(g.date.a % 100) : "Relevé CCV du " + date),
        debit: net > 0 ? net : null, credit: net < 0 ? -net : null, debut: premier });
    });
    return r;
  }

  // ---------- Export Sage X3 (modèle d'import GAS) ----------
  // Une pièce par écriture : une ligne G (en-tête GACCENTRY), puis une ligne D par compte
  // (GACCENTRYD), suivie de ses lignes A (analytique GACCENTRYA) s'il y en a. Les champs de chaque
  // ligne suivent l'ordre du modèle d'import du cabinet (fichier « Modèles import_export », 1.142.0),
  // réglable pour suivre une autre copie du modèle (ZGAS…). Un champ inconnu reste vide. Le sens se
  // donne par SNS (1 débit, -1 crédit) et le montant AMTCUR est toujours positif.
  // Analytique : une écriture porte e.analytique = [{ axes: [[axe, section], …], qte, montant }]
  // (montant en centimes, celui de la ligne par défaut). Sans analytique, pas de ligne A : c'est le
  // cas des écritures du relevé du factor.
  var X3_CHAMPS_A = ["ANALIN"];
  for (var ax = 0; ax <= 8; ax++) X3_CHAMPS_A.push("DIE(" + ax + ")", "CCE(" + ax + ")");
  X3_CHAMPS_A.push("QTY", "AMTCUR");
  // Site TO par défaut (site du dossier Tarifold), modifiable dans les paramètres.
  var X3_DEFAUT = { modele: "GAS", site: "TO", journal: "OD", type: "ODG", devise: "EUR", tiers: "", collectif: "",
                    referentiel: "1", transaction: "",
                    champsG: "TYP;NUM;FCY;JOU;ACCDAT;REF;CUR;DACDIA",
                    champsD: "LIN;LEDTYP;IDTLIN;FCYLIN;SAC;ACC;BPR;DES;SNS;AMTCUR;CUR;CSLBPR;CSLFLO",
                    champsA: X3_CHAMPS_A.join(";"),
                    separateur: ";", decimal: ".", date: "JJMMAA" };
  function dateX3(t, format) {
    var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t || "");
    if (!m) return t || "";
    if (format === "AAAAMMJJ") return m[3] + m[2] + m[1];
    if (format === "JJ/MM/AAAA") return t;
    return m[1] + m[2] + m[3].slice(2);
  }
  function exportX3(liste, options) {
    var o = {}, k;
    for (k in X3_DEFAUT) o[k] = X3_DEFAUT[k];
    for (k in (options || {})) if (options[k] !== undefined && options[k] !== null && String(options[k]).trim() !== "") o[k] = String(options[k]).trim();
    var sep = o.separateur === "tab" ? "\t" : o.separateur;
    function champs(t) { return String(t).toUpperCase().split(/[;,\s]+/).filter(Boolean); }
    var cg = champs(o.champsG), cd = champs(o.champsD), ca = champs(o.champsA);
    // Le séparateur de champs ne doit pas apparaître dans un texte.
    function txt(v) { return String(v === undefined || v === null ? "" : v).split(sep).join(" ").replace(/[\r\n]+/g, " "); }
    function mnt(c) { var a = Math.abs(c), e = Math.floor(a / 100), ct = a % 100; return (c < 0 ? "-" : "") + e + o.decimal + (ct < 10 ? "0" : "") + ct; }
    var pieces = [];
    (liste || []).forEach(function (e) {
      if (!e.debit && !e.credit) return;
      if (e.debut || !pieces.length) pieces.push([]);
      pieces[pieces.length - 1].push(e);
    });
    var sortie = [], erreurs = [];
    if (!o.site && ["FCY", "FCYLIN"].some(function (f) { return cg.indexOf(f) !== -1 || cd.indexOf(f) !== -1; })) erreurs.push("Indiquez le code du site Sage X3.");
    var lignesA = 0;
    pieces.forEach(function (p) {
      var d = 0, c = 0;
      p.forEach(function (e) { d += e.debit || 0; c += e.credit || 0; });
      if (d !== c) erreurs.push("Pièce " + p[0].piece + " du " + p[0].date + " déséquilibrée.");
      var bilan = p.filter(function (e) { return /^(Remise|Relevé)/.test(e.libelle); })[0] || p[p.length - 1];
      var date = dateX3(p[0].date, o.date);
      var vg = { TYP: o.type, NUM: "", FCY: o.site, JOU: o.journal, ACCDAT: date, CUR: o.devise, DESVCR: bilan.libelle, REF: p[0].piece,
                 DACDIA: o.transaction };
      sortie.push(["G"].concat(cg.map(function (f) { return txt(vg[f]); })).join(sep));
      var i = -1;
      p.forEach(function (e) { parSens(e).forEach(function (v, rang) {
        i++;
        var tiers = /^467/.test(e.compte) ? o.tiers : "", montant = v.debit || v.credit;
        // Ligne négative passée de l'autre côté : son analytique change de signe avec elle.
        var inverse = (rang || !e.debit ? e.credit : e.debit) < 0 ? -1 : 1;
        var vd = { LIN: i + 1, LEDTYP: o.referentiel, IDTLIN: i + 1, FCYLIN: o.site, SAC: tiers ? o.collectif : "",
                   ACC: e.compte, BPR: tiers, SNS: v.debit ? 1 : -1, AMTCUR: mnt(montant), DES: e.libelle,
                   CUR: o.devise, CSLBPR: "", CSLFLO: "", FCY: o.site, ACCDAT: date, TYP: o.type, JOU: o.journal };
        sortie.push(["D"].concat(cd.map(function (f) { return f === "AMTCUR" ? vd[f] : txt(vd[f]); })).join(sep));
        (rang ? [] : e.analytique || []).forEach(function (a, n) {
          var va = { ANALIN: n + 1, QTY: a.qte === undefined || a.qte === null ? "" : a.qte,
                     AMTCUR: mnt(a.montant === undefined || a.montant === null ? montant : inverse * a.montant) };
          (a.axes || []).forEach(function (x, k) { va["DIE(" + k + ")"] = x[0]; va["CCE(" + k + ")"] = x[1]; });
          sortie.push(["A"].concat(ca.map(function (f) { return f === "AMTCUR" ? va[f] : txt(va[f]); })).join(sep));
          lignesA++;
        });
      }); });
    });
    return { texte: sortie.length ? sortie.join("\r\n") + "\r\n" : "", pieces: pieces.length, lignes: sortie.length, lignesA: lignesA, erreurs: erreurs, options: o };
  }

  function compteDefaut(code) { for (var i = 0; i < COMPTES.length; i++) if (COMPTES[i].code === code) return COMPTES[i].compte; return "471000"; }
  function deux(n) { return (n < 10 ? "0" : "") + n; }
  function jjmm(d) { return deux(d.j) + "/" + deux(d.m); }
  function jjmmaaaa(d) { return deux(d.j) + "/" + deux(d.m) + "/" + d.a; }
  function cle(d) { return d.a * 10000 + d.m * 100 + d.j; }
  function jour(d) { return Math.round(Date.UTC(d.a, d.m - 1, d.j) / 864e5); }
  function euros(c) {
    var s = c < 0 ? "-" : "", a = Math.abs(c), e = Math.floor(a / 100), ct = a % 100;
    // Espace insécable : un montant ne se coupe pas en fin de ligne.
    return s + String(e).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0") + "," + deux(ct);
  }

  // ---------- Facture des opérations d'affacturage (FOA) ----------
  // Facture mensuelle du factor : une ligne par commission ou frais (date, identifiant, code
  // d'opération, libellé, montant HT), puis les totaux HT, TVA et TTC. Elle se paie par
  // prélèvement sur le compte courant : ses lignes doivent s'y retrouver une à une, et ses
  // totaux égaler les frais (627820), la commission de financement (668100) et la TVA du mois.
  var MOIS_FR = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
  function lireFacture(lignesTexte) {
    var L = (lignesTexte || []).map(function (l) { return String(l); }), tout = L.join("\n"), m;
    if (!/facture\s*op.rations\s*affacturage/i.test(tout)) return null;
    function total(re) { var x = re.exec(tout); return x ? montantDe(x[1].replace(/^-/, "")) * (/^-/.test(x[1]) ? -1 : 1) : null; }
    var f = { reconnu: true, numero: (m = /facture\s*n\.?\s*([A-Z0-9]{6,})/i.exec(tout)) ? m[1] : "",
      date: (m = /date\s*facture\s*(\d{2})\/(\d{2})\/(\d{4})/i.exec(tout)) ? { j: +m[1], m: +m[2], a: +m[3] } : null,
      produit: (m = /produit\s*:\s*(\S+)/i.exec(tout)) ? propre(m[1]) : "",
      totalHt: total(/montant\s*total\s*ht\s*:?\s*(-?[\d.,]+\d{2})/i), totalTva: total(/montant\s*total\s*tva\s*:?\s*(-?[\d.,]+\d{2})/i),
      totalTtc: total(/montant\s*total\s*ttc\s*:?\s*(-?[\d.,]+\d{2})/i), lignes: [], alertes: [] };
    // Période facturée : « Opérations pour la période de Octobre 2026 », sinon le mois de la facture.
    var p = /p.riode\s*de\s*([A-Za-zéûÉÛ]+)\s*(\d{4})/i.exec(tout), k = p ? MOIS_FR.indexOf(p[1].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")) : -1;
    f.periode = k >= 0 ? { m: k + 1, a: +p[2] } : f.date ? { m: f.date.m, a: f.date.a } : null;
    L.forEach(function (t) {
      var x = /(\d{2})\/(\d{2})\/(\d{2})\s+(\d{12,})\s+([A-Z0-9]{2,4})\s+(.+?)\s+(-?\d{1,3}(?:\.\d{3})*,\d{2})(?:\s+(-?\d{1,3}(?:\.\d{3})*,\d{2}))?\s*$/.exec(t);
      if (!x) return;
      var mt = x[8] || x[7], v = montantDe(mt.replace(/^-/, "")) * (/^-/.test(mt) ? -1 : 1);
      f.lignes.push({ date: { j: +x[1], m: +x[2], a: 2000 + +x[3] }, ident: x[4], ope: x[5], libelle: propre(x[6]), ht: v });
    });
    var somme = f.lignes.reduce(function (s, l) { return s + l.ht; }, 0);
    if (f.totalHt !== null && somme !== f.totalHt) f.alertes.push("facture " + f.numero + " : les lignes lues font " + euros(somme) + " € HT, le total de la facture " + euros(f.totalHt) + " € HT ; une ligne est peut-être mal lue.");
    return f;
  }

  // Toutes les factures d'un document : une par numéro, sans les relevés qui les accompagnent.
  // Chaque document du factor commence par son titre, répété en haut de ses pages.
  function lireFactures(lignesTexte) {
    var L = (lignesTexte || []).map(function (l) { return String(l); }), parts = [], cours = null, autre = false;
    L.forEach(function (t, i) {
      if (/facture\s*op.rations\s*affacturage/i.test(t) && !RE_LIGNE.test(t)) parts.push(cours = { numero: "", lignes: [] });
      else if (titreCcv(L, i) || titreReleve(L, i) || /situation\s*comptes\s*acheteurs|positions\s*et\s*synth.se|op.rations\s*diverses\s+pays/i.test(t)) { cours = null; autre = true; }
      if (!cours) return;
      cours.lignes.push(t);
      var m = /facture\s*n\.?\s*([A-Z0-9]{6,})/i.exec(t);
      if (m && !cours.numero) cours.numero = m[1];
    });
    var groupes = [];
    parts.forEach(function (p) {
      var g = p.numero ? groupes.filter(function (x) { return x.numero === p.numero; })[0] : groupes[groupes.length - 1];
      if (g) g.lignes = g.lignes.concat(p.lignes); else groupes.push(p);
    });
    if (!autre && groupes.length < 2) { var seule = lireFacture(L); return seule ? [seule] : []; }
    return groupes.map(function (g) { return lireFacture(g.lignes); }).filter(function (f) { return f && (f.numero || f.lignes.length); });
  }

  // Contrôle des factures d'un mois avec les lignes du compte courant du même mois.
  // Rend { periode, factures, controles (format de controles()), lignes: [{ facture, ccv }], ccvSeules }.
  function controleFactures(factures, lignes, periode) {
    var fs = (factures || []).filter(function (f) { return f.periode && periode && f.periode.m === periode.m && f.periode.a === periode.a; });
    var r = { periode: periode, factures: fs, controles: [], lignes: [], ccvSeules: [] };
    if (!fs.length) return r;
    var duMois = (lignes || []).filter(function (l) { return l.date.m === periode.m && l.date.a === periode.a; });
    var cote = duMois.filter(function (l) { return (l.code === "frais" || l.code === "cdf") && (l.debit || l.credit); })
      .map(function (l) { return { l: l, m: (l.debit || 0) - (l.credit || 0), pris: false }; });
    var fl = [];
    fs.forEach(function (f) { f.lignes.forEach(function (l) { fl.push({ l: l, pris: null }); }); });
    // Une ligne de facture se retrouve au compte courant au même montant, le même jour, puis à
    // trois jours, puis dans le mois.
    [0, 3, 31].forEach(function (tol) {
      fl.forEach(function (x) {
        if (x.pris) return;
        for (var k = 0; k < cote.length; k++) {
          var y = cote[k];
          if (y.pris || y.m !== x.l.ht || Math.abs(jour(y.l.date) - jour(x.l.date)) > tol) continue;
          y.pris = true; x.pris = y.l; break;
        }
      });
    });
    r.lignes = fl.map(function (x) { return { facture: x.l, ccv: x.pris }; });
    r.ccvSeules = cote.filter(function (y) { return !y.pris; }).map(function (y) { return y.l; });
    var htF = 0, tvaF = 0, ttcF = 0, htC = 0, tvaC = 0, sansTotal = false;
    fs.forEach(function (f) {
      if (f.totalHt === null || f.totalTva === null) sansTotal = true;
      htF += f.totalHt !== null ? f.totalHt : f.lignes.reduce(function (s, l) { return s + l.ht; }, 0);
      tvaF += f.totalTva || 0; ttcF += f.totalTtc !== null ? f.totalTtc : (f.totalHt || 0) + (f.totalTva || 0);
    });
    duMois.forEach(function (l) {
      var v = (l.debit || 0) - (l.credit || 0);
      if (l.code === "frais" || l.code === "cdf") htC += v;
      if (l.code === "tva") tvaC += v;
    });
    var nom = fs.length > 1 ? "des factures " + fs.map(function (f) { return f.numero; }).join(", ") : "de la facture " + fs[0].numero;
    var absentes = r.lignes.filter(function (x) { return !x.ccv; });
    var liste = function (t, montant) { return t.slice(0, 5).map(function (l) { return l.libelle + " du " + jjmm(l.date) + " (" + euros(Math.abs(montant(l))) + " €)"; }).join(" ; ") + (t.length > 5 ? " ; et " + (t.length - 5) + " autres" : ""); };
    var morceaux = [];
    if (r.lignes.length - absentes.length) morceaux.push((r.lignes.length - absentes.length) + " ligne" + (r.lignes.length - absentes.length > 1 ? "s" : "") + " sur " + r.lignes.length + " retrouvée" + (r.lignes.length - absentes.length > 1 ? "s" : "") + " au compte courant.");
    if (absentes.length) morceaux.push("Sur la facture, absentes du compte courant : " + liste(absentes.map(function (x) { return x.facture; }), function (l) { return l.ht; }) + ".");
    if (r.ccvSeules.length) morceaux.push("Au compte courant (tableau 03), absentes de la facture : " + liste(r.ccvSeules, function (l) { return (l.debit || 0) - (l.credit || 0); }) + ".");
    r.controles.push({ cle: "foa.ht", titre: "Frais HT " + nom, ok: htF === htC && !absentes.length && !r.ccvSeules.length,
      texte: (htF === htC ? "Les frais et la commission de financement du compte courant égalent le total HT de la facture. " : "Écart de " + euros(Math.abs(htF - htC)) + " € entre le total HT de la facture et les frais du compte courant. ") + morceaux.join(" "),
      piste: [["", "Total HT de la facture", htF], ["−", "Frais et commission de financement HT du compte courant", htC], ["=", "Écart", htF - htC]] });
    if (!sansTotal) r.controles.push({ cle: "foa.tva", titre: "TVA " + nom, ok: tvaF === tvaC,
      texte: tvaF === tvaC ? "La TVA du compte courant égale la TVA de la facture : " + euros(tvaF) + " €, à déduire en 445666 (TVA sur les débits)." : "Écart de " + euros(Math.abs(tvaF - tvaC)) + " € entre la TVA de la facture et celle du compte courant : la TVA déductible est celle de la facture.",
      piste: [["", "Total TVA de la facture", tvaF], ["−", "TVA du compte courant", tvaC], ["=", "Écart", tvaF - tvaC]] });
    return r;
  }

  // ---------- Documents d'information du factor ----------
  // Titre imprimé en haut de chaque document du factor, tel qu'il figure sur le PDF.
  var TITRES_PDF = {
    ccv: "RELEVES COMPTE COURANT", caf: "RELEVES COMPTE AFFACTURAGE", reu: "RESERVE U.",
    sca: "SITUATION COMPTES ACHETEURS", foa: "FACTURE OPERATIONS AFFACTURAGE",
    pso: "POSITIONS ET SYNTHESE OPERATIONS", od: "OPERATIONS DIVERSES"
  };
  // Facture des commissions (FOA), positions et synthèse (PSO), opérations diverses (OD) :
  // reconnus et résumés, sans écriture ni contrôle. Rend { code, titre, date, resume } ou null.
  function documentInformatif(lignesTexte) {
    var L = (lignesTexte || []).map(function (l) { return String(l); }), tout = L.join("\n"), m;
    function dateIn(re) { var x = re.exec(tout); return x ? { j: +x[1], m: +x[2], a: x[3].length === 2 ? 2000 + +x[3] : +x[3] } : null; }
    function dd(x) { return x ? ("0" + x.j).slice(-2) + "/" + ("0" + x.m).slice(-2) + "/" + x.a : ""; }
    if (/facture\s*op.rations\s*affacturage/i.test(tout)) {
      var num = (m = /facture\s*n\.?\s*([A-Z0-9]{6,})/i.exec(tout)) ? m[1] : "";
      var df = dateIn(/date\s*facture\s*(\d{2})\/(\d{2})\/(\d{4})/i);
      var ttc = (m = /montant\s*total\s*ttc\s*:?\s*([\d.,]+\d{2})/i.exec(tout)) ? montantDe(m[1]) : null;
      var prod = (m = /produit\s*:\s*(\S+)/i.exec(tout)) ? propre(m[1]) : "";
      return { code: "foa", titre: TITRES_PDF.foa, date: df,
        resume: "Facture" + (num ? " n° " + num : "") + (df ? " du " + dd(df) : "") + (prod ? " · " + prod : "") + (ttc !== null ? " · " + euros(ttc) + " € TTC" : "") };
    }
    if (/positions\s*et\s*synth.se\s*op.rations/i.test(tout)) {
      var dp = dateIn(/\bau\s*(\d{2})\/(\d{2})\/(\d{2,4})/i);
      return { code: "pso", titre: TITRES_PDF.pso, date: dp, resume: "Positions des comptes" + (dp ? " au " + dd(dp) : "") };
    }
    if (/op.rations\s*diverses/i.test(tout)) {
      var dl = dateIn(/\ble\s*(\d{2})\/(\d{2})\/(\d{2,4})/i);
      var n = L.filter(function (l) { return /(^|\s)\d{2}\/\d{2}\/\d{2}\s+\S+\s+\d{10,}/.test(l); }).length;
      return { code: "od", titre: TITRES_PDF.od, date: dl, resume: "Opérations diverses" + (dl ? " du " + dd(dl) : "") + (n ? " · " + n + " ligne" + (n > 1 ? "s" : "") : "") };
    }
    return null;
  }

  var api = { COMPTES: COMPTES, lire: lire, compteDe: compteDe, reconnait: reconnait, montants: montants, mouvements: mouvements,
              controles: controles, ecritures: ecritures, compteDefaut: compteDefaut, exportX3: exportX3, X3_DEFAUT: X3_DEFAUT,
              relevesComptes: relevesComptes, alerteCorriges: alerteCorriges, codeReleve: codeReleve, controlesCompte: controlesCompte, rapproche: rapproche,
              lireSituation: lireSituation, lireSituations: lireSituations, ajouteSituation: ajouteSituation, situationsParDate: situationsParDate, nomCcv: nomCcv, syntheseSituation: syntheseSituation, nonGaranti: nonGaranti, euros: euros,
              documentInformatif: documentInformatif, TITRES_PDF: TITRES_PDF,
              lireFacture: lireFacture, lireFactures: lireFactures, controleFactures: controleFactures };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MoteurAffacturage = api;
})(typeof window !== "undefined" ? window : this);
