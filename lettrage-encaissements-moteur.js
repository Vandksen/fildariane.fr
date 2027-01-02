// Le Fil d’Ariane — moteur du « Lettrage des encaissements » (portail client, espace ERA@C3, 1.139.0).
//
// Entrée : le détail d'un compte client collé depuis ACDCompta (consultation de compte : Date, Jnl,
// Pièce, Facture, Libellé, Débit, Lettrage, Crédit…, ou format court). Au débit, les règlements
// attendus par facture, passés en OD (« Paiement FACT 2602649 », « Zahlung RG 2605030 »,
// « Versement AV 0003178 » pour un avoir) ; au crédit, les encaissements de la banque, dont le
// libellé reprend souvent le numéro de facture (entier, coupé par des espaces, avec ou sans FACT/RG).
//
// Le moteur propose un lettrage, en passes successives, de la plus sûre à la moins sûre :
//   0. « remise LCR » : bordereau de remise déposé (détail des LCR : factures et montants), la
//      remise au crédit et les factures du bordereau, quand le tout se solde ;
//   1. « référence » : lignes qui citent le même numéro de facture ou d'avoir, et qui se soldent ;
//   2. « réf. tronquée » : libellé coupé en fin de ligne, début de numéro et montant identiques ;
//   3. « montant et date » : une seule facture du même jour et du même montant ;
//   4. « journée » : reste d'une journée qui se solde (remises LCR, chèques), comme l'historique.
// Il ne touche pas à la page : window.MoteurLettrageEncaissements, ou module.exports sous node.
(function (racine) {
  "use strict";

  // ---------- Lecture du collage ----------

  // Montant au format français (« 1 234,56 », « -284,4 », « 1234.56 ») en centimes ; 0 si vide.
  function centimes(t) {
    var s = String(t == null ? "" : t).replace(/[\s  €]/g, "");
    if (!s) return 0;
    if (/^-?\d+(\.\d{3})*,\d+$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
    else if (/^-?\d+,\d+$/.test(s)) s = s.replace(",", ".");
    else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");   // « 12.000 » : point des milliers
    else s = s.replace(/,/g, "");
    var n = Number(s);
    return isFinite(n) ? Math.round(n * 100) : NaN;
  }

  function simplifie(t) {
    return String(t).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z ]/g, "").trim();
  }

  // Repère les colonnes d'après la ligne de titres (n'importe quel ordre). null si ce n'en est pas une.
  function lireTitres(c) {
    var p = { date: -1, journal: -1, piece: -1, libelle: -1, debit: -1, credit: -1, lettrage: -1 };
    c.forEach(function (t, k) {
      var n = simplifie(t);
      if (p.date === -1 && /^date/.test(n)) p.date = k;
      else if (p.journal === -1 && /^(jnl|journal|code journal|jal|jl)$/.test(n)) p.journal = k;
      else if (p.piece === -1 && /^(piece|n piece|numero de piece|pce)$/.test(n)) p.piece = k;
      else if (p.libelle === -1 && /^libelle/.test(n)) p.libelle = k;
      else if (p.debit === -1 && /^(montant )?(au )?debit( eur| euros?)?$/.test(n)) p.debit = k;
      else if (p.credit === -1 && /^(montant )?(au )?credit( eur| euros?)?$/.test(n)) p.credit = k;
      else if (p.lettrage === -1 && /^(lettrage|lettre|let|lett)$/.test(n)) p.lettrage = k;
    });
    return p.libelle === -1 || (p.debit === -1 && p.credit === -1) ? null : p;
  }

  // Écriture datée : une date en première colonne et au moins trois cases remplies.
  function datee(c) {
    return /^\d{4}-/.test(normDate(c[0].trim())) && c.filter(function (x) { return x.trim(); }).length >= 3;
  }

  // Ligne de total, de solde ou de report du compte : sa première case remplie porte cet intitulé, là où une
  // écriture porte sa date. Sans colonne de date, rien ne la distingue d'une écriture : elle reste lue.
  function estTotal(c, format) {
    var tete = c.filter(function (x) { return x.trim(); })[0] || "";
    return format.date !== -1 && /^(sous ?)?(total|totaux|soldes?|cumuls?|report|a reporter)\b/.test(simplifie(tete));
  }

  // Lit le texte collé (colonnes séparées par des tabulations, comme une copie d'ACDCompta ou
  // d'Excel). Rend { lignes, titres, colonnes, ignorees, totaux, rangs, titresRequis }. Chaque ligne garde son
  // texte d'origine (cellules) pour être recopiée telle quelle avec le lettrage proposé. « rangs » reprend toutes
  // les lignes collées sous les titres, dans l'ordre : { cellules, n } ; n est null pour une ligne sans
  // montant (ou vide) ou de total, qui n'est pas lettrée mais garde sa place dans les copies. Si un en-tête
  // (« Compte 411000 ») précède les titres, « rangs » commence à cet en-tête et comprend la ligne de titres.
  // titresRequis : sans titres, rien n'est lu ; la page demande le rôle de chaque colonne.
  function lit(texte) {
    var rangees = String(texte || "").replace(/\r/g, "").split("\n").map(function (b) { return b.trim() ? b.split("\t") : []; });
    while (rangees.length && !rangees[0].length) rangees.shift();
    while (rangees.length && !rangees[rangees.length - 1].length) rangees.pop();
    var lu = { lignes: [], titres: null, colonnes: null, ignorees: 0, totaux: 0, rangs: [], titresRequis: false };
    // Titres : cherchés jusqu'à la première écriture, sous un éventuel en-tête.
    var iTitres = -1;
    for (var i = 0; i < rangees.length && iTitres === -1; i++) {
      if (!rangees[i].length) continue;
      if (lireTitres(rangees[i])) iTitres = i;
      else if (datee(rangees[i])) break;
    }
    if (iTitres === -1) { lu.titresRequis = rangees.some(function (c) { return c.length; }); return lu; }
    lu.titres = rangees[iTitres];
    var format = lireTitres(lu.titres);
    lu.colonnes = format;
    rangees.forEach(function (c, i) {
      if (i === iTitres) { if (i) lu.rangs.push({ cellules: c, n: null, titres: true }); return; }
      if (!c.length) { lu.rangs.push({ cellules: c, n: null }); return; }
      if (i > iTitres && estTotal(c, format)) { lu.totaux++; lu.rangs.push({ cellules: c, n: null, total: true }); return; }
      var val = function (k) { return format[k] >= 0 && format[k] < c.length ? String(c[format[k]]).trim() : ""; };
      var d = centimes(val("debit")), cr = centimes(val("credit"));
      if (i < iTitres || isNaN(d) || isNaN(cr) || (!d && !cr)) { lu.ignorees++; lu.rangs.push({ cellules: c, n: null }); return; }
      lu.rangs.push({ cellules: c, n: lu.lignes.length });
      lu.lignes.push({ n: lu.lignes.length, cellules: c, date: normDate(val("date")), journal: val("journal"), piece: val("piece"),
                       libelle: val("libelle"), debit: d, credit: cr, net: d - cr, lettrageExistant: val("lettrage") });
    });
    return lu;
  }

  // Textes des deux copies, une ligne par ligne collée. Compte lettré : les colonnes collées, complétées
  // jusqu'à la ligne la plus large (une copie peut omettre les cellules vides de fin), puis le lettrage
  // proposé et la méthode, toujours dans les deux mêmes colonnes.
  function copieCodes(lu, resultat) {
    return lu.rangs.map(function (x) { return x.n === null ? "" : resultat.lignes[x.n].code; }).join("\n");
  }
  function copieCompte(lu, resultat) {
    var large = lu.rangs.reduce(function (m, x) { return Math.max(m, x.cellules.length); }, lu.titres ? lu.titres.length : 0);
    var rangee = function (cellules, code, methode) {
      var c = cellules.slice();
      while (c.length < large) c.push("");
      return c.concat([code, methode]).join("\t");
    };
    var r = lu.rangs.map(function (x) {
      if (x.titres) return rangee(x.cellules, "Lettrage proposé", "Méthode");
      if (x.n === null) return rangee(x.cellules, "", x.total ? "total, non repris" : x.cellules.length ? "sans montant" : "");
      var l = resultat.lignes[x.n];
      return rangee(x.cellules, l.code, l.code ? l.methode : "non lettrée" + (l.doute ? " : " + l.doute : ""));
    });
    if (lu.titres && !lu.rangs.some(function (x) { return x.titres; })) r.unshift(rangee(lu.titres, "Lettrage proposé", "Méthode"));
    return r.join("\n");
  }

  // Date en AAAA-MM-JJ pour comparer (« 05/01/2026 », « 05/01/26 », « 2026-01-05 »…).
  function normDate(t) {
    var m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/.exec(t);
    if (m) { var a = m[3].length === 2 ? "20" + m[3] : m[3]; return a + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2); }
    m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
    return m ? m[0] : String(t || "");
  }

  // ---------- Numéros de facture et d'avoir ----------

  // Réglages par défaut : préfixes des règlements attendus (lignes « facture » du débit), longueur
  // des numéros. Modifiables dans la page (Règles), gardés sur le poste.
  var REGLES = {
    prefixesFacture: ["Paiement FACT", "Zahlung RG", "Paiement", "Acompte", "Storno BE", "Doublon"],
    prefixesAvoir: ["Versement AV"],
    chiffresMin: 6, chiffresMax: 8,
    // Libellés de la banque coupés par ACDCompta : un numéro qui touche la fin d'un libellé au moins
    // aussi long que ceci peut être un début de numéro.
    longueurTronquee: 45
  };

  function echappe(t) { return String(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function sansZeros(n) { return String(n).replace(/^0+(?=\d)/, ""); }

  // Numéro du règlement attendu sur une ligne « facture » : clé « F2602649 » ou « A3178 », ou null.
  function cleFacture(libelle, r) {
    var lib = String(libelle || "").trim(), m;
    var av = new RegExp("^(?:" + r.prefixesAvoir.map(echappe).join("|") + ")\\s*0*(\\d{1,8})\\b", "i");
    if ((m = av.exec(lib))) return { cle: "A" + sansZeros(m[1]), numero: "AV " + sansZeros(m[1]), sorte: "avoir" };
    var fa = new RegExp("^(?:" + r.prefixesFacture.map(echappe).join("|") + ")\\s*[A-Z]{0,3}\\s*0*(\\d{" + (r.chiffresMin - 1) + "," + r.chiffresMax + "})\\b", "i");
    if ((m = fa.exec(lib)) && sansZeros(m[1]).length >= r.chiffresMin) {
      var pre = /\bFACT\b/i.test(m[0]) ? "FACT " : /\bRG\b/i.test(m[0]) ? "RG " : /\bBE/i.test(m[0]) ? "BE " : "";
      return { cle: "F" + sansZeros(m[1]), numero: pre + sansZeros(m[1]), sorte: "facture" };
    }
    return null;
  }

  // Découpe une suite de chiffres en numéros connus (« 26011372601354 » → 2601137 + 2601354).
  // Rend la liste des clés, ou null si la suite ne se découpe pas entièrement.
  function decoupe(ch, connus, r) {
    var memo = {};
    var essai = function (i) {
      if (i === ch.length) return [];
      if (i in memo) return memo[i];
      memo[i] = null;
      for (var l = r.chiffresMax + 1; l >= r.chiffresMin; l--) {
        if (i + l > ch.length) continue;
        var bout = ch.substr(i, l), cle = "F" + sansZeros(bout);
        if (sansZeros(bout).length < r.chiffresMin || !connus[cle]) continue;
        var suite = essai(i + l);
        if (suite) { memo[i] = [cle].concat(suite); break; }
      }
      return memo[i];
    };
    return essai(0);
  }

  // Numéros cités par une ligne de la banque. forts : numéros entiers connus ; tronques : débuts de
  // numéro en fin de libellé coupé.
  function references(libelle, connus, r) {
    var lib = String(libelle || ""), forts = {}, tronques = [], m;
    // Avoirs : « AV3178 », « AVOIR 3195 », « IR 3195 ».
    var rav = /\b(?:AV|AVOIR|IR)\s*[-:N°]*\s*0*(\d{2,6})\b/gi;
    while ((m = rav.exec(lib))) if (connus["A" + sansZeros(m[1])]) forts["A" + sansZeros(m[1])] = true;
    // Factures : suites de chiffres, coupées ou non par une espace ou un point.
    var rch = /\d(?:[ .]?\d)*/g;
    while ((m = rch.exec(lib))) {
      var brut = m[0], ch = brut.replace(/[ .]/g, "");
      var fin = m.index + brut.length >= lib.trimEnd().length && lib.length >= r.longueurTronquee;
      var cles = decoupe(ch, connus, r);
      // Morceaux séparés par des espaces pris un à un, si la suite entière ne se découpe pas.
      if (!cles) {
        cles = [];
        brut.split(" ").forEach(function (p) {
          var k = decoupe(p.replace(/\./g, ""), connus, r);
          if (k) cles = cles.concat(k);
        });
      }
      cles.forEach(function (k) { forts[k] = true; });
      // Au moins quatre chiffres : « OR 2 » en fin de libellé ne désigne pas une facture.
      if (!cles.length && fin && sansZeros(ch).length >= 4 && ch.length < r.chiffresMax) tronques.push(sansZeros(ch));
    }
    return { forts: Object.keys(forts), tronques: tronques };
  }

  // ---------- Codes de lettrage ----------

  // Code suivant (« A » → « B », « Z » → « AA », « AZ » → « BA », « ZZ » → « AAA »).
  function suivant(code) {
    var c = String(code || "").toUpperCase().replace(/[^A-Z]/g, "");
    if (!c) return "A";
    var t = c.split(""), i = t.length - 1;
    while (i >= 0) {
      if (t[i] !== "Z") { t[i] = String.fromCharCode(t[i].charCodeAt(0) + 1); return t.join(""); }
      t[i] = "A"; i--;
    }
    return "A" + t.join("");
  }

  // ---------- Bordereaux de remise LCR ----------

  // Champs d'une ligne CSV : un champ entre guillemets peut contenir le séparateur, un guillemet y est
  // doublé. Un guillemet jamais refermé est un caractère ordinaire.
  function champsCsv(ligne, sep) {
    var r = [], i = 0;
    while (i <= ligne.length) {
      var m = /^\s*"((?:[^"]|"")*)"\s*/.exec(ligne.slice(i)), f = m ? i + m[0].length : -1;
      if (m && (f === ligne.length || ligne.charAt(f) === sep)) r.push(m[1].replace(/""/g, '"'));
      else { f = ligne.indexOf(sep, i); if (f === -1) f = ligne.length; r.push(ligne.slice(i, f)); }
      i = f + 1;
    }
    return r;
  }

  // Lit un bordereau de remise (CSV ou texte collé : « Buchungsdatum;Buchungsbetrag;Kundenname;
  // Rechnungsnummer », ou Date, Montant, Client, Facture), séparateur ; , ou tabulation. La ligne de
  // total (sans numéro de facture) sert de contrôle. nom : nom du fichier, d'où la date de remise
  // (« … 08-09-REMISE … »). Rend { nom, dateRemise, dateValeur, lignes: [{ facture, cle, montant }],
  // total, totalLu, erreurs } ou null si le texte n'est pas un bordereau.
  function litBordereau(texte, nom) {
    var brutes = String(texte || "").replace(/^\uFEFF/, "").replace(/\r/g, "").split("\n").filter(function (b) { return b.trim(); });
    if (!brutes.length) return null;
    var nue = brutes[0].replace(/"[^"]*"/g, ""), sep = nue.indexOf(";") !== -1 ? ";" : nue.indexOf("\t") !== -1 ? "\t" : ",";
    var titres = champsCsv(brutes[0], sep).map(simplifie), col = { date: -1, montant: -1, facture: -1 };
    titres.forEach(function (t, k) {
      if (col.date === -1 && /(buchungsdatum|^date)/.test(t)) col.date = k;
      else if (col.montant === -1 && /(betrag|montant)/.test(t)) col.montant = k;
      else if (col.facture === -1 && /(rechnung|facture)/.test(t)) col.facture = k;
    });
    if (col.montant === -1 || col.facture === -1) return null;
    var b = { nom: nom || "", dateRemise: "", dateValeur: "", lignes: [], total: 0, totalLu: null, erreurs: [] };
    brutes.slice(1).forEach(function (l) {
      var c = champsCsv(l, sep), num = String(c[col.facture] || "").replace(/\D/g, ""), m = centimes(c[col.montant]);
      if (isNaN(m)) { b.erreurs.push("Ligne illisible : " + l); return; }
      if (!num) { if (m) b.totalLu = m; return; }
      if (!b.dateValeur && col.date !== -1) b.dateValeur = normDate(String(c[col.date] || "").trim());
      b.lignes.push({ facture: num, cle: "F" + sansZeros(num), montant: m });
      b.total += m;
    });
    if (!b.lignes.length) return null;
    var d = /(\d{1,2})[-.](\d{1,2})[- ._]*REMISE/i.exec(b.nom) || /REMISE[- ._]*(\d{1,2})[-.](\d{1,2})/i.exec(b.nom);
    // Date de remise du nom de fichier : jour-mois (« 08-09 », 8 septembre) ou mois-jour (« 08-10 »,
    // 10 août) selon les envois ; on retient la lecture la plus proche de la date des lignes, d'une
    // année à l'autre (remise du 28 décembre, valeur en janvier).
    if (d) {
      var an = b.dateValeur ? +b.dateValeur.slice(0, 4) : new Date().getFullYear(), essais = [];
      [[d[1], d[2]], [d[2], d[1]]].filter(function (jm) { return +jm[0] >= 1 && +jm[0] <= 31 && +jm[1] >= 1 && +jm[1] <= 12; })
        .forEach(function (jm) {
          (b.dateValeur ? [an, an - 1, an + 1] : [an]).forEach(function (a) {
            var x = a + "-" + ("0" + jm[1]).slice(-2) + "-" + ("0" + jm[0]).slice(-2);
            if (!isNaN(Date.parse(x))) essais.push(x);
          });
        });
      var ecart = function (x) { return b.dateValeur ? Math.abs(Date.parse(x) - Date.parse(b.dateValeur)) : 0; };
      essais.sort(function (x, y) { return ecart(x) - ecart(y); });
      b.dateRemise = essais[0] || "";
    }
    if (b.totalLu !== null && b.totalLu !== b.total) b.erreurs.push("Le total du bordereau ne correspond pas à la somme de ses lignes.");
    return b;
  }

  // Centimes en « 1 636,20 € » pour les messages.
  function euros(c) { return (c / 100).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+,)/g, " ") + " €"; }

  // ---------- Rapprochement ----------

  // o : { regles, premierCode, garderExistant (true : les lignes déjà lettrées le restent),
  //       passes : { tronquee, montantDate, journee } (toutes par défaut),
  //       bordereaux : bordereaux de remise LCR lus par litBordereau }.
  // Rend aussi .bordereaux : pour chacun, { etat (« lettré », « remise introuvable »…), code, detail }.
  // Rend { lignes (avec .facture, .refs, .code, .methode, .doute), groupes, stats }. .doute : encaissement
  // laissé non lettré parce que plusieurs solutions conviennent, ou que la recherche n'a pas pu tout essayer.
  function rapproche(lignesLues, o) {
    o = o || {};
    var r = o.regles || REGLES, passes = o.passes || {};
    var avec = function (k) { return passes[k] !== false; };
    var L = lignesLues.map(function (l) {
      var x = {}; Object.keys(l).forEach(function (k) { x[k] = l[k]; });
      x.code = ""; x.methode = ""; x.doute = ""; x.facture = null; x.refs = []; x.groupe = -1;
      return x;
    });
    var garder = o.garderExistant !== false;
    var pris = {};                       // codes déjà employés (« a » compris), à ne pas reprendre
    L.forEach(function (l) { if (l.lettrageExistant) pris[l.lettrageExistant.toUpperCase()] = true; });
    // Codes proposés : à partir du premier code choisi (« A » par défaut), sans reprendre un code déjà employé.
    var debut = String(o.premierCode || "A").toUpperCase().replace(/[^A-Z]/g, "") || "A", code = "", premier = true;
    var prochain = function () {
      code = premier ? debut : suivant(code);
      premier = false;
      while (pris[code]) code = suivant(code);
      pris[code] = true;
      return code;
    };

    var libre = function (l) { return !l.code && !(garder && l.lettrageExistant); };
    var groupes = [];
    var lettre = function (membres, methode) {
      var c = prochain(), g = groupes.length;
      membres.forEach(function (l) { l.code = c; l.methode = methode; l.groupe = g; });
      groupes.push({ code: c, methode: methode, lignes: membres.map(function (l) { return l.n; }) });
    };
    if (garder) L.forEach(function (l) { if (l.lettrageExistant) { l.code = l.lettrageExistant; l.methode = "existant"; } });
    // Propositions [{ b (encaissement), f (factures) }] : deux encaissements qui réclament la même facture
    // ne sont pas départagés, aucun n'est lettré. Rend le nombre de groupes lettrés.
    var PLUSIEURS = "plusieurs solutions", INTERROMPUE = "recherche interrompue";
    var doutes = [];                     // { b, f } : doute levé si b, ou l'une de ses factures, est lettré ensuite
    var lettreSansConflit = function (props, methode) {
      var vus = {}, fait = 0;
      props.forEach(function (p) { p.f.forEach(function (x) { vus[x.n] = (vus[x.n] || 0) + 1; }); });
      props.forEach(function (p) {
        if (p.f.some(function (x) { return vus[x.n] > 1; })) doutes.push(p);
        else { lettre([p.b].concat(p.f), methode); fait++; }
      });
      return fait;
    };

    // Numéros des règlements attendus.
    var connus = {};
    L.forEach(function (l) {
      var f = cleFacture(l.libelle, r);
      if (f) { l.facture = f; (connus[f.cle] = connus[f.cle] || []).push(l); }
    });
    // Numéros cités par les autres lignes (banque, remboursements de doublons…).
    L.forEach(function (l) {
      var refs = references(l.libelle, connus, r);
      l.refs = refs.forts.filter(function (k) { return !l.facture || k !== l.facture.cle; });
      l.tronques = l.facture ? [] : refs.tronques;
    });

    // 0. Remise LCR : chaque bordereau déposé désigne ses factures ; la remise est l'encaissement libre
    //    du montant total, de préférence au libellé « REMISE », daté le jour de valeur ou le plus près
    //    après la date de remise. Lettré seulement si toutes les factures sont trouvées et que tout se solde.
    //    Remise ambiguë : ses factures et ses encaissements possibles ne servent pas aux passes 3 et 4.
    var reserve = {};
    var suiviBordereaux = (o.bordereaux || []).map(function (bd) {
      // lignes : pour chaque facture du bordereau, son état et la ligne du compte trouvée (n), ou -1.
      var res = { nom: bd.nom, dateRemise: bd.dateRemise, factures: bd.lignes.length, total: bd.total, etat: "", code: "", detail: "", lignes: [], remise: -1 };
      var factures = [], manquantes = [], dejaLettrees = [], ecarts = [];
      bd.lignes.forEach(function (x) {
        var cand = (connus[x.cle] || []).filter(function (f) { return libre(f) && factures.indexOf(f) === -1; });
        var exact = cand.filter(function (f) { return f.net === x.montant; });
        var f = exact[0] || cand[0];
        if (!f) {
          var toutes = connus[x.cle] || [];
          (toutes.length ? dejaLettrees : manquantes).push(x.facture);
          res.lignes.push({ facture: x.facture, montant: x.montant, etat: toutes.length ? "déjà lettrée" : "absente du compte", n: toutes.length ? toutes[0].n : -1 });
          return;
        }
        if (f.net !== x.montant) ecarts.push(x.facture);
        res.lignes.push({ facture: x.facture, montant: x.montant, etat: f.net !== x.montant ? "montant différent" : "trouvée", n: f.n });
        factures.push(f);
      });
      if (manquantes.length) { res.etat = "factures absentes"; res.detail = manquantes.join(", "); return res; }
      if (dejaLettrees.length) { res.etat = "factures déjà lettrées"; res.detail = dejaLettrees.join(", "); return res; }
      var somme = factures.reduce(function (t, f) { return t + f.net; }, 0);
      var remises = L.filter(function (l) { return libre(l) && !l.facture && l.net === -somme; });
      if (remises.length > 1) {
        var note = function (l) {
          var n = 0, jm = bd.dateRemise ? bd.dateRemise.slice(8, 10) + "." + bd.dateRemise.slice(5, 7) : "";
          if (/remise|lcr/i.test(l.libelle)) n += 4;
          if (jm && l.libelle.replace(/\s/g, "").indexOf(jm) !== -1) n += 8;
          if (bd.dateValeur && l.date === bd.dateValeur) n += 2;
          if (bd.dateRemise && l.date >= bd.dateRemise) n += 1;
          return n;
        };
        remises.sort(function (a, c) { return note(c) - note(a) || (a.date < c.date ? -1 : 1); });
        // À égalité, la date ne départage que deux remises postérieures à une date de remise connue.
        if (note(remises[0]) === note(remises[1]) && (remises[0].date === remises[1].date || !bd.dateRemise || remises[0].date < bd.dateRemise)) {
          remises.concat(factures).forEach(function (l) { reserve[l.n] = true; });
          remises.forEach(function (l) { doutes.push({ b: l, f: factures }); });
          res.etat = "remise ambiguë"; res.detail = remises.length + " encaissements de " + euros(somme); return res;
        }
      }
      if (!remises.length) { res.etat = "remise introuvable"; res.detail = "aucun encaissement libre de " + euros(somme); return res; }
      lettre([remises[0]].concat(factures), "remise LCR");
      res.etat = "lettré"; res.code = remises[0].code; res.remise = remises[0].n;
      if (ecarts.length) res.detail = "montant différent du bordereau : " + ecarts.join(", ");
      return res;
    });

    // 1. Référence : composantes reliées par un même numéro, qui se soldent.
    var parent = L.map(function (l, i) { return i; });
    var chef = function (i) { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    var unit = function (a, b) { a = chef(a); b = chef(b); if (a !== b) parent[b] = a; };
    L.forEach(function (l) {
      if (!libre(l) || !l.refs.length) return;
      l.refs.forEach(function (k) { (connus[k] || []).forEach(function (f) { if (libre(f)) unit(l.n, f.n); }); });
    });
    var compos = {};
    L.forEach(function (l) { if (libre(l)) (compos[chef(l.n)] = compos[chef(l.n)] || []).push(l); });
    Object.keys(compos).forEach(function (k) {
      var c = compos[k];
      if (c.length < 2) return;
      var s = c.reduce(function (t, l) { return t + l.net; }, 0);
      if (s === 0) { lettre(c, "référence"); return; }
      // Ne se solde pas : chaque ligne de la banque, seule avec ses propres factures, peut se solder.
      var props;
      do {
        props = [];
        c.forEach(function (b) {
          if (b.facture || !b.refs.length || !libre(b)) return;
          var f = [];
          b.refs.forEach(function (key) { (connus[key] || []).forEach(function (x) { if (libre(x) && f.indexOf(x) === -1) f.push(x); }); });
          if (f.length && b.net + f.reduce(function (t, x) { return t + x.net; }, 0) === 0) { props.push({ b: b, f: f }); return; }
          // Plusieurs lignes pour un même numéro (doublon) : une seule, du montant exact.
          var une = f.filter(function (x) { return x.net === -b.net; });
          if (une.length === 1) props.push({ b: b, f: une });
          else if (une.length) doutes.push({ b: b, f: une });
        });
      } while (lettreSansConflit(props, "référence"));
    });

    // 2. Référence tronquée : début de numéro en fin de libellé, même montant.
    var tronquees = [];
    if (avec("tronquee")) L.forEach(function (b) {
      if (!libre(b) || !b.tronques || !b.tronques.length) return;
      var cand = [];
      Object.keys(connus).forEach(function (k) {
        if (k.charAt(0) !== "F") return;
        b.tronques.forEach(function (debut) {
          if (k.substr(1, debut.length) !== debut) return;
          connus[k].forEach(function (f) { if (libre(f) && f.net === -b.net && cand.indexOf(f) === -1) cand.push(f); });
        });
      });
      if (cand.length === 1) tronquees.push({ b: b, f: cand });
      else if (cand.length) doutes.push({ b: b, f: cand });
    });
    lettreSansConflit(tronquees, "réf. tronquée");

    // Un encaissement qui cite une facture du compte ne paie pas, faute de preuve, une autre facture : sans elle dans le groupe,
    // ni le montant, ni la date, ni la journée ne suffisent. Il reste à lettrer, avec son motif.
    var contredits = {};
    var contredit = function (banque, factures) {
      return banque.some(function (b) {
        if (!b.refs.length || factures.some(function (f) { return f.facture && b.refs.indexOf(f.facture.cle) !== -1; })) return false;
        contredits[b.n] = b;
        return true;
      });
    };

    // Passes 3 à 5, répétées tant qu'elles lettrent : chaque lettrage peut lever une ambiguïté.
    var montantDate = function () {
      // 3. Montant et date : autant de lignes de la banque que de factures libres du même jour et du
      //    même montant. Une de chaque : lettrées ensemble ; plusieurs : lettrées en un seul groupe
      //    (le compte se solde, mais rien ne dit quel virement paie quelle facture).
      var cleMD = function (l, signe) { return l.date + "|" + (signe * l.net); };
      var factMD = {}, banqMD = {}, fait = 0;
      L.forEach(function (l) {
        if (!libre(l) || reserve[l.n]) return;
        if (l.facture) (factMD[cleMD(l, 1)] = factMD[cleMD(l, 1)] || []).push(l);
        else (banqMD[cleMD(l, -1)] = banqMD[cleMD(l, -1)] || []).push(l);
      });
      Object.keys(banqMD).forEach(function (k) {
        var b = banqMD[k], f = factMD[k] || [];
        if (!f.length || b.length !== f.length || contredit(b, f)) return;
        lettre(b.concat(f), b.length === 1 ? "montant et date" : "montants du jour"); fait++;
      });
      return fait;
    };
    var pasRestants = 60000000, doutesJour = [];   // borne de temps pour tout le compte
    // Factures dont la somme vaut la cible, une à quatre lignes ; s'arrête à la deuxième solution.
    // borne : tout n'a pas pu être essayé, l'absence d'une autre solution n'est donc pas prouvée.
    var solutionsJour = function (factures, cible) {
      var trouvees = [], pas = 0, borne = false, pris = [];
      var t = factures.filter(function (x) { return x.net > 0 && x.net <= cible; }).sort(function (a, c) { return c.net - a.net; });
      var cherche = function (i, reste, k) {
        if (reste === 0) { trouvees.push(pris.slice()); return; }
        if (k === 0) return;
        for (var j = i; j < t.length; j++) {
          if (++pas > 2000000 || pas > pasRestants) { borne = true; return; }
          if (t[j].net > reste) continue;
          if (t[j].net * k < reste) return;   // montants décroissants : le reste n'est plus atteignable
          pris.push(t[j]); cherche(j + 1, reste - t[j].net, k - 1); pris.pop();
          if (trouvees.length > 1 || borne) return;
        }
      };
      cherche(0, cible, 4);
      pasRestants -= pas;
      return { trouvees: trouvees, borne: borne };
    };
    var sommeJour = function () {
      // 4. Somme du jour : un encaissement qui paie deux à quatre factures du même jour, sans les
      //    citer ; retenu seulement si une seule combinaison convient, et si aucun autre encaissement
      //    du jour n'a besoin des mêmes factures.
      var parJour = {}, banques = {}, fait = 0;
      doutesJour = [];
      L.forEach(function (l) {
        if (!libre(l) || reserve[l.n]) return;
        if (l.facture) (parJour[l.date] = parJour[l.date] || []).push(l);
        else if (l.net < 0) (banques[l.date] = banques[l.date] || []).push(l);
      });
      Object.keys(banques).forEach(function (d) {
        var f = parJour[d] || [], parMontant = {}, retenues = [];
        if (!f.length || f.length > 120) return;
        var S = banques[d].map(function (b) { return parMontant[b.net] || (parMontant[b.net] = solutionsJour(f, -b.net)); });
        banques[d].forEach(function (b, i) {
          var s = S[i];
          if (!s.trouvees.length && !s.borne) return;
          if (s.trouvees.length !== 1 || s.borne) { doutesJour.push({ b: b, f: [], motif: s.trouvees.length > 1 ? PLUSIEURS : INTERROMPUE }); return; }
          var dispute = banques[d].some(function (c, j) {
            if (j === i) return false;
            var autres = S[j], hors = function (x) { return s.trouvees[0].indexOf(x) === -1; };
            if (!autres.trouvees.length) return autres.borne;
            if (autres.trouvees.some(function (sol) { return sol.every(hors); })) return false;
            if (autres.trouvees.length === 1 && !autres.borne) return true;
            return !solutionsJour(f.filter(hors), -c.net).trouvees.length;
          });
          if (dispute) doutesJour.push({ b: b, f: [] });
          else if (s.trouvees[0].length > 1) retenues.push([b].concat(s.trouvees[0]));
        });
        retenues.forEach(function (g) { if (contredit([g[0]], g.slice(1))) return; lettre(g, "somme du jour"); fait++; });
      });
      return fait;
    };
    var journee = function () {
      // 5. Journée : ce qui reste d'un même jour et se solde (remises LCR, chèques, virements sans référence).
      var jours = {}, fait = 0;
      L.forEach(function (l) { if (libre(l)) (jours[l.date] = jours[l.date] || []).push(l); });
      Object.keys(jours).forEach(function (d) {
        var j = jours[d];
        if (j.length < 2 || !j.some(function (l) { return l.net > 0; }) || !j.some(function (l) { return l.net < 0; })) return;
        if (j.reduce(function (t, l) { return t + l.net; }, 0) === 0 && !contredit(j.filter(function (l) { return !l.facture; }), j.filter(function (l) { return l.facture; }))) { lettre(j, "journée"); fait++; }
      });
      return fait;
    };
    for (var tour = 0; tour < 10; tour++) {
      var n = (avec("montantDate") ? montantDate() : 0) + (avec("sommeJour") ? sommeJour() : 0) + (avec("journee") ? journee() : 0);
      if (!n) break;
    }
    doutes.concat(doutesJour).forEach(function (x) { if (libre(x.b) && x.f.every(libre)) x.b.doute = x.motif || PLUSIEURS; });
    Object.keys(contredits).forEach(function (k) { if (libre(contredits[k])) contredits[k].doute = "cite une autre facture"; });

    var stats = { lignes: L.length, lettrees: 0, nouvelles: 0, doutes: L.filter(function (l) { return l.doute; }).length, groupes: groupes.length, parMethode: {} };
    L.forEach(function (l) {
      if (l.code) stats.lettrees++;
      if (l.code && l.methode !== "existant") { stats.nouvelles++; stats.parMethode[l.methode] = (stats.parMethode[l.methode] || 0) + 1; }
    });
    return { lignes: L, groupes: groupes, stats: stats, bordereaux: suiviBordereaux };
  }

  // Compare un lettrage proposé à l'historique (lettrage existant ignoré pendant le calcul) : un
  // groupe proposé est « conforme » si toutes ses lignes portent le même code dans l'historique.
  function compare(resultat) {
    var conformes = 0, contraires = 0, lignesConformes = 0, erreurs = [];
    resultat.groupes.forEach(function (g) {
      var codes = {};
      g.lignes.forEach(function (n) { codes[resultat.lignes[n].lettrageExistant || "(vide)"] = true; });
      if (Object.keys(codes).length === 1 && !codes["(vide)"]) { conformes++; lignesConformes += g.lignes.length; }
      else { contraires++; if (erreurs.length < 200) erreurs.push(g); }
    });
    return { groupes: resultat.groupes.length, conformes: conformes, contraires: contraires, lignesConformes: lignesConformes, erreurs: erreurs };
  }

  var api = { lit: lit, copieCodes: copieCodes, copieCompte: copieCompte, litBordereau: litBordereau, centimes: centimes, cleFacture: cleFacture, references: references, decoupe: decoupe,
              rapproche: rapproche, compare: compare, suivant: suivant, REGLES: REGLES };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MoteurLettrageEncaissements = api;
})(typeof window !== "undefined" ? window : this);
