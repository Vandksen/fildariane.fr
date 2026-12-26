// Moteur de la « Revue assistée des tiers » : lecture du grand livre des comptes fournisseurs
// ou clients (classeur Excel, ou édition PDF d'ACD), type des journaux, puis, compte par compte,
// situation des pièces non lettrées et question proposée au client.
//
// Étapes :
//   lireTableau(lignes) ou lire(texte) -> comptes et lignes, lignes écartées avec leur motif ;
//   journaux(lecture, referentiel)     -> codes journaux trouvés, avec le type proposé ;
//   analyser(lecture, reglages) -> une fiche par compte : situations, lignes utiles, question.
//
// Règles de détection (cahier des charges, sections 30 et 40) : seules les lignes non lettrées
// à la date d'analyse sont examinées. Côté fournisseurs, les factures sont au crédit et les
// paiements au débit ; côté clients, l'inverse. Les règles sont appliquées dans l'ordre de
// SITUATIONS (plus bas), qu'on peut faire évoluer sans toucher au reste.
//
// Montants en centimes ; dates { a, m, j }. Le fichier ne touche pas à la page : il sert au
// navigateur (window.MoteurRevueTiers) comme aux contrôles lancés avec node
// (scripts/controle-revue-tiers.js). Il s'appuie sur lettrage.js et questions-donnees.js ; le
// classeur Excel est lu par tableur.js.
(function (racine) {
  "use strict";

  var L = typeof module !== "undefined" && module.exports ? require("./lettrage.js") : racine.Lettrage;

  // ---------- Montants et dates ----------
  function deux(n) { return (n < 10 ? "0" : "") + n; }
  // Montant en euros -> centimes, demi-centime à l'écart de zéro. Le produit par 100 est ramené à
  // 14 chiffres : 1,005 × 100 vaut 100,49999999999999 en binaire, et doit donner 101.
  function enCentimes(v) {
    var n = Math.round(Number((Math.abs(v) * 100).toPrecision(14)));
    return v < 0 && n ? -n : n;
  }
  // "1 234,56", "1.234,56", "1,234.56", "1234.56", "(1 234,56)", "1 234,56-" -> centimes ; vide -> 0 ;
  // sinon NaN. Quand le point et la virgule sont tous deux présents, le dernier est la décimale ; un
  // même signe répété devant des groupes de trois chiffres ("1.234.567") sépare les milliers.
  function centimes(txt) {
    var s = String(txt === undefined || txt === null ? "" : txt).replace(/[\s  €]/g, "").replace(/EUR$/i, "").replace(/[\u2212\u2013]/g, "-");
    if (s === "") return 0;
    var negatif = false;
    if (/^\(.*\)$/.test(s)) { negatif = true; s = s.slice(1, -1); }
    if (/-$/.test(s)) { negatif = true; s = s.slice(0, -1); }
    if (/^-?\d{1,3}(,\d{3}){2,}$/.test(s) || /^-?\d{1,3}(\.\d{3}){2,}$/.test(s)) s = s.replace(/[.,]/g, "");
    else if (s.indexOf(",") !== -1 && s.lastIndexOf(".") > s.lastIndexOf(",")) s = s.replace(/,/g, "");
    else if (s.indexOf(",") !== -1 || /^-?[1-9]\d{0,2}\.\d{3}$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
    if (!/^-?\d*\.?\d*$/.test(s) || s === "." || s === "-" || s === "") return NaN;
    var c = enCentimes(parseFloat(s));
    return negatif ? -c : c;
  }
  // Affichage "1 234,56", comme le reste du site.
  function affiche(c) {
    var a = Math.abs(c), e = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    return (c < 0 ? "-" : "") + e + "," + deux(a % 100);
  }
  // "15/10/2026", "15.10.26", "15-10-2026", "2026-10-15", "20261015" (FEC) -> { a, m, j } ou null.
  function lireDate(txt) {
    txt = String(txt || "").trim();
    var d, r = null;
    if ((d = /^(\d{4})-(\d{2})-(\d{2})/.exec(txt))) r = { a: +d[1], m: +d[2], j: +d[3] };
    else if ((d = /^(\d{4})(\d{2})(\d{2})$/.exec(txt))) r = { a: +d[1], m: +d[2], j: +d[3] };
    else if ((d = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2}|\d{4})$/.exec(txt))) r = { a: d[3].length === 2 ? 2000 + +d[3] : +d[3], m: +d[2], j: +d[1] };
    if (!r || r.m < 1 || r.m > 12 || r.j < 1 || r.j > new Date(r.a, r.m, 0).getDate()) return null;
    return r;
  }
  function rang(d) { return d.a * 10000 + d.m * 100 + d.j; }
  function dateFr(d) { return deux(d.j) + "/" + deux(d.m) + "/" + d.a; }
  function datePoints(d) { return deux(d.j) + "." + deux(d.m) + "." + d.a; }
  // n mois avant la date d, au même jour (ramené à la fin du mois si besoin).
  function moisAvant(d, n) {
    var t = (d.m - 1) - n, an = d.a + Math.floor(t / 12), mo = ((t % 12) + 12) % 12;
    return { a: an, m: mo + 1, j: Math.min(d.j, new Date(an, mo + 1, 0).getDate()) };
  }
  function pluriel(n, mot, mots) { return n + " " + (n > 1 ? (mots || mot + "s") : mot); }

  // ---------- Lecture d'un grand livre en tableau (classeur Excel) ----------
  // Une ligne par écriture, une colonne par rubrique, repérée par son titre : « Compte »,
  // « Débit », « Crédit », « Date », « Libellé », « N° Piece », « Type » (FF, RF…), « Lettr.
  // Provisoire », « Lettr. Définitif », « Code Journal »… Les titres reconnus, du plus précis
  // au plus large, pour chaque rubrique (écrits comme les rend titreSimple()) :
  var TITRES_TABLEAU = {
    compte: [/^(compauxnum|((numero|code) )?(compte )?(auxiliaire|(de )?tiers))$/, /^(compte|numero compte|comptenum|code compte)$/],
    nom: [/^(compauxlib|nom|nom du tiers|intitule|intitule compte|intitule du compte|libelle compte|raison sociale)$/, /^(nom|libelle|intitule) (du |de )?(compte )?(auxiliaire|tiers)$/, /^comptelib$/],
    date: [/^(date|date ecriture|ecrituredate|date comptable)$/],
    dateFacture: [/^(date facture|date piece|piecedate)$/],
    debit: [/^(debit|montant debit|debits?)$/],
    credit: [/^(credit|montant credit|credits?)$/],
    libelle: [/^(libelle|libelle ecriture|ecriturelib)$/],
    piece: [/^(numero piece|piece|pieceref|reference piece)$/],
    facture: [/^(numero )?facture$/, /^reference facture$/],
    journal: [/^(code journal|journal|jnl|journalcode|code jnl)$/],
    type: [/^(type|type piece|type de piece)$/],
    lettrage: [/^(lettr|lettrage) definiti?f$/, /^(lettrage|lettre|let|ecriturelet|code lettrage)$/, /^(((numero|code) )?(lettrage|lettre|lettr))$/],
    provisoire: [/^(lettr|lettrage) provisoire$/]
  };
  // Nom du tiers quand le compte lu est l'auxiliaire : « Libellé compte » et « Intitulé » peuvent être ceux du
  // compte général (« FOURNISSEURS »).
  var NOMS_TIERS = [/^(compauxlib|(nom|libelle|intitule) (du |de )?(compte )?(auxiliaire|tiers))$/, /^(nom|raison sociale)$/];
  // Colonne qui dit seulement si la ligne est lettrée (« Oui », « Non »), sans lettre.
  // « O » et « N » peuvent être des lettres : lus ainsi sous un titre « Lettré » (accentué) seulement.
  var OUI_NON = /^(oui|non|vrai|faux|true|false)$/i, OUI_NON_COURT = /^(oui|non|vrai|faux|true|false|o|n)$/i, PAS_LETTRE = /^(non|faux|false|n)$/i;
  function simplifie(t) {
    return String(t === null || t === undefined ? "" : t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ").trim();
  }
  // Titre sans ses variantes d'écriture : « N° de facture », « Num facture » et « Numéro facture » se
  // lisent « numero facture », comme « Facture n° » ; « Réf. facture » se lit « reference facture », « Date
  // d'écriture » « date ecriture ».
  function titreSimple(t) {
    return simplifie(t).replace(/^(facture|piece|compte) (n|no|num|numero)$/, "numero $1").replace(/^(n|no|num)(?= )/, "numero").replace(/^ref(?= )/, "reference").replace(/^(numero|date|code|libelle|reference) (de la|de l|de|du|d|l) /, "$1 ");
  }
  // Place de chaque rubrique dans une ligne de titres, ou null si ce n'en est pas une.
  function titresTableau(ligne) {
    var noms = (ligne || []).map(titreSimple), p = {};
    Object.keys(TITRES_TABLEAU).forEach(function (cle) {
      TITRES_TABLEAU[cle].some(function (re) {
        var k = noms.findIndex(function (n, i) { return re.test(n) && Object.keys(p).every(function (c) { return p[c] !== i; }); });
        if (k !== -1) p[cle] = k;
        return k !== -1;
      });
    });
    return p.compte !== undefined && p.date !== undefined && p.debit !== undefined && p.credit !== undefined ? p : null;
  }
  // Valeur d'une cellule : nombre (montant en euros) ou texte ; date en texte ou n° de série Excel.
  function texteCellule(v) { return v === null || v === undefined ? "" : String(v).trim(); }
  function montantCellule(v) {
    if (typeof v === "number") return enCentimes(v);
    return centimes(texteCellule(v));
  }
  function dateCellule(v) {
    if (typeof v === "number" && v > 20000 && v < 80000) {
      // Partie entière : le jour ; partie décimale : l'heure, sans effet sur la date.
      var d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000);
      return { a: d.getUTCFullYear(), m: d.getUTCMonth() + 1, j: d.getUTCDate() };
    }
    return lireDate(texteCellule(v).replace(/[ T].*$/, ""));
  }
  // Type de pièce (colonne « Type ») : FF/FC facture, RF/RC règlement.
  function genrePiece(t) {
    t = texteCellule(t).toUpperCase();
    if (/^(FF|FC|FA|FAC)$/.test(t)) return "facture";
    if (/^(RF|RC|RG|REG)$/.test(t)) return "reglement";
    return "";
  }

  // Ligne de report en tête d'un compte (« Report », « Solde initial », « À nouveau »), libellé simplifié ;
  // « Total », « Cumul », « Solde » seul ou « Solde final » n'en sont pas.
  var REPORT_INITIAL = /^(reports?( (a nouveaux?|soldes?|des? soldes?|initial|anterieurs?|precedents?|au|du|n 1|((de )?l )?exercice(?!.*suivant)|debut)\b.*)?|a nouveaux?( .*)?|ran( (au|du|n 1|exercice|\d{4})\b.*)?|soldes? (initial|initiaux|anterieurs?|precedents?|reportes?|a nouveau|d ouverture|a l ouverture|de depart)\b.*)$/;
  // Solde d'ouverture daté ou nommé par sa période (« Solde au 31/12/2025 », « Solde N-1 », « Solde début de
  // période ») : le même libellé peut être un solde final, d'où les conditions de soldeOuverture() ci-dessous.
  var SOLDE_ANTERIEUR = /^soldes? (n 1|((en|de|du|au) )?debut|((de )?l )?exercice (n 1|precedent|anterieur)|(au|du) (\d{1,2})(er)? (\d{1,2}|[a-z]+) (\d{4}|\d{2}))\b/;
  var MOIS_TEXTE = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
  // Rang de la date d'un « Solde au … » ; 0 sans date, null si la date est impossible ; undefined : autre libellé.
  function dateSolde(t) {
    var m = SOLDE_ANTERIEUR.exec(t);
    if (!m) return undefined;
    if (!m[8]) return 0;
    var mois = /^\d/.test(m[10]) ? +m[10] : MOIS_TEXTE.indexOf(m[10]) + 1, a = +m[11] + (m[11].length === 2 ? 2000 : 0);
    var d = lireDate(deux(+m[8]) + "/" + deux(mois) + "/" + a);
    return d ? rang(d) : null;
  }
  // Libellés qui ne désignent que l'ouverture du compte, jamais un report de page (« Report », « Solde précédent »).
  var OUVERTURE = /^((reports? )?a nouveaux?( .*)?|ran( .*)?|(reports?|soldes?) (initial|initiaux)\b.*|soldes? (a nouveau|d ouverture|a l ouverture|de depart)\b.*)$/;
  // Libellé simplifié d'un report, sans son sens : « Solde créditeur au 31/12/2025 » se lit « Solde au 31/12/2025 ».
  function libelleReport(t) { return simplifie(t).replace(/^(soldes?|reports?|ran) (crediteur|debiteur)s?\b/, "$1"); }
  function motifReport(c) { return "report : le compte part de " + affiche(c) + ", sans le détail des écritures antérieures"; }

  // lignes : les lignes d'une feuille, chacune un tableau de cellules (tableur.js).
  // Renvoie { format: "tableau", comptes, ecartees }, comme lire().
  function lireTableau(lignes) {
    lignes = lignes || [];
    var p = null, debut = 0;
    for (var i = 0; i < Math.min(lignes.length, 30) && !p; i++) { p = titresTableau(lignes[i]); debut = i + 1; }
    if (!p) return { format: "tableau", comptes: [], ecartees: [], titresManquants: true };
    // Colonne entièrement vide (titres répétés en haut de page mis à part) : la suivante qui répond à la même
    // rubrique et qui est remplie la remplace (« N° facture » vide, « Réf. facture » remplie ; compte auxiliaire
    // vide, le tiers est dans « Compte »). Un lettrage définitif vide reste vide : rien n'est lettré.
    var titres = (lignes[debut - 1] || []).map(titreSimple);
    var remplie = function (k) { return lignes.slice(debut).some(function (c) { var t = c && texteCellule(c[k]); return t && titreSimple(t) !== titres[k]; }); };
    Object.keys(p).forEach(function (cle) {
      if (/definiti?f$/.test(titres[p[cle]])) return;
      var autres = [];
      TITRES_TABLEAU[cle].forEach(function (re) {
        titres.forEach(function (n, k) { if (re.test(n) && autres.indexOf(k) === -1 && Object.keys(p).every(function (c) { return p[c] !== k; })) autres.push(k); });
      });
      if (!autres.length || remplie(p[cle])) return;
      var autre = autres.filter(remplie)[0];
      if (autre !== undefined) p[cle] = autre;
    });
    if (TITRES_TABLEAU.compte[0].test(titres[p.compte])) NOMS_TIERS.some(function (re) {
      var k = titres.findIndex(function (n, i) { return re.test(n) && remplie(i) && Object.keys(p).every(function (c) { return c === "nom" || p[c] !== i; }); });
      if (k !== -1) p.nom = k;
      return k !== -1;
    });
    // Compte auxiliaire vide sur une ligne : le compte général est repris s'il porte lui-même le tiers (« 401000 »,
    // « 411DUPONT », « FDUPONT ») ; un autre compte général (« 445660 », « 512000 ») n'est pas un tiers.
    var general = -1, nomGeneral = -1;
    if (TITRES_TABLEAU.compte[0].test(titres[p.compte])) {
      general = titres.findIndex(function (n, i) { return i !== p.compte && TITRES_TABLEAU.compte[1].test(n); });
      nomGeneral = titres.findIndex(function (n, i) { return i !== p.nom && /^(comptelib|intitule|intitule compte|intitule du compte|libelle compte)$/.test(n); });
    }
    var numeroDe = function (c) {
      var n = texteCellule(cell(c, "compte")).toUpperCase(), g = n || general === -1 ? "" : texteCellule(c[general]).toUpperCase();
      return n || (/^(401|411|[A-Z])/.test(g) ? g : "");
    };
    var nomDe = function (c) { return texteCellule(cell(c, "nom")) || (nomGeneral !== -1 && !texteCellule(cell(c, "compte")) ? texteCellule(c[nomGeneral]) : ""); };
    // Une colonne remplie seulement de « Oui » et de « Non » : « Non » n'est pas une lettre.
    var motifOuiNon = p.lettrage !== undefined && /^lettrée?$/i.test(texteCellule(lignes[debut - 1][p.lettrage]).normalize("NFC")) ? OUI_NON_COURT : OUI_NON;
    var ouiNon = p.lettrage !== undefined && lignes.slice(debut).every(function (c) {
      var t = c && texteCellule(c[p.lettrage]);
      return !t || titreSimple(t) === titres[p.lettrage] || motifOuiNon.test(t);
    });
    var comptes = [], parNumero = {}, ecartees = [], enTete = {}, ordre = 0, marques = {};
    var cell = function (c, cle) { return p[cle] === undefined ? null : c[p[cle]]; };
    var apercu = function (c) { return (c || []).map(texteCellule).filter(Boolean).join("  "); };
    var nouveau = function (numero, c) {
      var compte = parNumero[numero] = { numero: numero, nom: nomDe(c), lignes: [] };
      comptes.push(compte);
      return compte;
    };
    // « Solde au … » en tête de compte, sans autre report : c'est l'ouverture, sauf si une écriture du compte
    // est antérieure à sa date (solde final placé au-dessus des écritures).
    var premieres = null;   // date de la première écriture de chaque compte
    var premiereDe = function (numero) {
      if (!premieres) {
        premieres = {};
        lignes.slice(debut).forEach(function (s) {
          var d = s && dateCellule(cell(s, "date")), n = d && numeroDe(s);
          if (n && !(premieres[n] <= rang(d))) premieres[n] = rang(d);
        });
      }
      return premieres[numero] || Infinity;
    };
    var soldeOuverture = function (c, numero) {
      var connu = parNumero[numero];
      if (connu && (connu.lignes.length || connu.sansDetail)) return false;
      return c.some(function (x, k) {
        var r = k === p.compte || k === p.nom ? undefined : dateSolde(libelleReport(x));
        return r !== undefined && r !== null && r <= premiereDe(numero);
      });
    };
    for (i = debut; i < lignes.length; i++) {
      var c = lignes[i] || [];
      if (!c.some(function (x) { return texteCellule(x); })) continue;
      var numero = numeroDe(c), date = dateCellule(cell(c, "date"));
      var debit = montantCellule(cell(c, "debit")), credit = montantCellule(cell(c, "credit"));
      if (!date && numero && debit - credit && (c.some(function (x, k) { return k !== p.compte && k !== p.nom && REPORT_INITIAL.test(libelleReport(x)); }) || soldeOuverture(c, numero))) {
        // Report sans date en tête d'un compte : compris dans son solde, comme dans une édition. Répété pour le
        // même montant (ligne identique, ou simple « Report » de page), il n'est compté qu'une fois. Après une
        // écriture du compte, c'est un report de page, sauf une ligne d'ouverture en fin de compte sans report
        // en tête : un classeur trié par date met les lignes sans date à la fin.
        var repris = debit - credit, ouvert = parNumero[numero] || nouveau(numero, c);
        var dejaRepris = (ouvert.sansDetail || []).reduce(function (t, s) { return t + s.montant; }, 0);
        var contenu = c.map(function (x, k) { return k === p.compte || k === p.nom ? "" : texteCellule(x); }).join("\u0001").replace(/\u0001+$/, "");
        var libelles = c.filter(function (x, k) { return k !== p.compte && k !== p.nom; }).map(libelleReport);
        var ouverture = libelles.some(function (t) { return OUVERTURE.test(t); });
        var repete = dejaRepris === repris && (!ouverture && !texteCellule(cell(c, "piece")) ||
                                               ouvert.sansDetail.some(function (s) { return s.contenu === contenu; }));
        if (!repete && (!ouvert.lignes.length || ouverture && (!ouvert.sansDetail || ouvert.reportsFin))) {
          var note = { numero: i + 1, texte: apercu(c), motif: motifReport(repris) };
          (ouvert.sansDetail = ouvert.sansDetail || []).push({ date: null, montant: repris, report: true, incertain: false, contenu: contenu });
          if (ouvert.lignes.length) (ouvert.reportsFin = ouvert.reportsFin || []).push(note);
          ecartees.push(note);
          continue;
        }
      }
      // Ligne sans date écartée avant la première écriture du compte : peut-être un report au libellé inconnu.
      if (!date && numero && debit - credit && !(parNumero[numero] && parNumero[numero].lignes.length))
        (enTete[numero] = enTete[numero] || []).push({ montant: debit - credit, source: i + 1 });
      if (!date) { ecartees.push({ numero: i + 1, texte: apercu(c), motif: c.some(function (x) { return /^(total|sous total|cumul|solde|report)/.test(simplifie(x)); }) ? "total, report ou solde" : "ligne sans date d'écriture" }); continue; }
      if (isNaN(debit) || isNaN(credit)) { ecartees.push({ numero: i + 1, texte: apercu(c), motif: "débit ou crédit illisible" }); continue; }
      if (!debit && !credit) { ecartees.push({ numero: i + 1, texte: apercu(c), motif: "ligne sans montant" }); continue; }
      if (!numero) { ecartees.push({ numero: i + 1, texte: apercu(c), motif: general !== -1 && texteCellule(c[general]) ? "compte auxiliaire vide" : "compte vide" }); continue; }
      var compte = parNumero[numero];
      if (!compte) compte = nouveau(numero, c);
      if (!compte.nom) compte.nom = nomDe(c);
      // Lettrage : le lettrage définitif seul compte ; un lettrage provisoire non validé laisse
      // la ligne ouverte. Le code provisoire (« 03B ») sert de clé au groupe, la lettre
      // définitive (« B ») pouvant revenir d'un groupe à l'autre.
      var definitif = texteCellule(cell(c, "lettrage")), provisoire = texteCellule(cell(c, "provisoire"));
      if (definitif && !ouiNon) {
        var parCompte = marques[definitif] = marques[definitif] || {};
        parCompte[numero] = (parCompte[numero] || 0) + debit - credit;
      }
      if (ouiNon) definitif = PAS_LETTRE.test(definitif) ? "" : definitif.toUpperCase();   // une lettre en minuscules serait un lettrage partiel
      var type = texteCellule(cell(c, "type")).toUpperCase();
      // Débit et crédit sur la même ligne : seul le solde compte ; nul, la ligne n'apporte rien.
      var net = debit - credit;
      if (!net) { ecartees.push({ numero: i + 1, texte: apercu(c), motif: "ligne sans montant (débit égal au crédit)" }); continue; }
      // Une écriture suit les lignes d'ouverture trouvées après d'autres écritures : le solde les compte déjà.
      if (compte.reportsFin) {
        compte.reportsFin.forEach(function (e) { e.motif = "total, report ou solde"; });
        delete compte.reportsFin;
        compte.sansDetail = [];   // vide, mais présent : un solde initial de plus en fin de compte ne sera pas repris
      }
      compte.lignes.push({ date: date, dateFacture: dateCellule(cell(c, "dateFacture")), journal: texteCellule(cell(c, "journal")).toUpperCase(),
                           piece: texteCellule(cell(c, "piece")), facture: texteCellule(cell(c, "facture")), libelle: texteCellule(cell(c, "libelle")),
                           debit: net > 0 ? net : 0, credit: net < 0 ? -net : 0, lettrage: definitif ? (p.provisoire !== undefined && provisoire ? provisoire : definitif) : "",
                           typePiece: type, genre: genrePiece(type), ordre: ordre++, source: i + 1 });
    }
    // Signalées sur la fiche, sauf un rappel du report déjà repris ou le solde final du compte.
    comptes.forEach(function (compte) {
      var repris = (compte.sansDetail || []).reduce(function (t, s) { return t + s.montant; }, 0);
      var solde = compte.lignes.reduce(function (t, l) { return t + l.debit - l.credit; }, repris);
      var liste = (enTete[compte.numero] || []).filter(function (s) { return s.montant !== repris && s.montant !== solde; });
      if (compte.lignes.length && liste.length) compte.enTete = liste;
    });
    // Une ou deux valeurs en tout dans la colonne, sans que leurs lignes se soldent : peut-être « lettré ou non »
    // (« O » et « N », « 1 » et « 0 ») plutôt que des lettres. Signalé, sans changer la lecture. Une lettre en
    // minuscules est un lettrage partiel : sa ligne reste ouverte.
    var valeurs = Object.keys(marques);
    var douteuses = valeurs.length <= 2 && valeurs.some(function (v) {
      return !(/[a-z]/.test(v) && !/[A-Z]/.test(v)) && Object.keys(marques[v]).some(function (n) { return marques[v][n]; });
    });
    return { format: "tableau", comptes: comptes, ecartees: ecartees, sansLettrage: p.lettrage === undefined, lettrageDouteux: douteuses ? valeurs : [] };
  }

  // ---------- Édition PDF d'un grand livre (ACD « Edition des grands livres ») ----------
  // Texte copié d'un PDF, ou lu par lecteur.js : pas de tabulation, des colonnes devinées.
  // Chaque écriture commence par une date ; les lignes suivantes sans date (suite du libellé,
  // ou montants renvoyés à la ligne dans une copie brute) lui sont rattachées. Le montant et son
  // sens se déduisent de l'écart entre deux soldes cumulés (dernier nombre de l'écriture) : le
  // solde repart de zéro à chaque compte, mais pas sur la suite d'un compte à la page suivante.
  // Un montant déduit qui n'est pas imprimé dans la ligne n'est jamais retenu : la ligne est écartée.
  // Ce que les soldes imprimés comptent sans qu'une ligne retenue le détaille (report, lignes
  // écartées) est gardé dans compte.sansDetail : [{ date, montant, report, incertain }], date nulle
  // avant la première écriture ; incertain : solde imprimé illisible, ou de sens douteux, à cet endroit.
  // Point des milliers admis (« 1.920,00 », espace lu en point sur un scan) : la virgule et deux décimales lèvent le doute.
  var NOMBRE_FR = "-?(?:\\d{1,3}(?:\\.\\d{3})+|\\d{1,3}(?: \\d{3})*),\\d{2}";
  var FIN_SOLDE = new RegExp("(?:^|\\s)(" + NOMBRE_FR + ")\\s*$");
  var DEBUT_ECRITURE = /^(\d{2}\/\d{2}\/\d{4})\s+(.*)$/;
  // Montant imprimé juste avant le solde, avec un lettrage éventuel.
  var FIN_MONTANT = new RegExp("(?:^|\\s)" + NOMBRE_FR + "(?:\\s+[A-Za-z]{1,3})?\\s*$");
  // Date impossible (« 31/09/2026 ») ou mal lue (« 1O/10/2026 ») en tête de ligne : quatre chiffres au moins.
  var DATE_DOUTEUSE = /^([^\s\/]{2}\/[^\s\/]{2}\/[^\s\/]{4})\s+(.*)$/;
  function dateDouteuse(t) { var d = DATE_DOUTEUSE.exec(t); return !!d && d[1].replace(/\D/g, "").length >= 4 && !lireDate(d[1]); }
  // « Compte FDUPONT DUPONT SA », « Com pte 401000 Fournisseurs » (crénage du PDF), avec
  // « (Suite) » en fin de ligne sur les pages suivantes. Le code est en majuscules (accentuées ou non) et
  // chiffres, avec quelques signes (« FH&M », « FL'ECRIN », « F+SIMPLE »).
  var ENTETE_EDITION = /^Com\s?pte\s*(?:n[°o]\s*)?:?\s*([A-Z0-9À-ÖØ-Þ][A-Z0-9À-ÖØ-Þ._\/&'’+*#@$%-]*(?:\s+[A-Z0-9À-ÖØ-Þ._\/&'’+*#@$%-]+)*)\s*$/;
  // Titre de colonnes répété en haut de page (« Compte  Libellé  Débit  Crédit »), et non titre d'un compte.
  var TITRE_COLONNE = /^(dates?|journal|jnl|jal|code|n°|num[eé]ro|libell[eé]s?|intitul[eé]|pi[eè]ces?|r[eé]f[eé]rence|d[eé]bits?|cr[eé]dits?|soldes?|lettrage|g[eé]n[eé]ral|auxiliaire|tiers|contrepartie)(?![a-zà-ÿ0-9(])/i;
  var PIED_PAGE = /\bPage\s*-?\s*\d+(\s*\/\s*\d+)?\s*$/i;
  var JOURNAL_CANDIDAT = /^(?:[A-Z][A-Z0-9]{0,4}|[1-9]\d{0,2})$/;

  // « FBOIS NORD  BOIS NORD » (mise en page : deux espaces au moins entre code et nom) ou
  // « FBOIS NORD BOIS NORD » (copie brute) : le code peut avoir plusieurs mots. En copie
  // brute, on rattache au code les mots suivants tant qu'ils se retrouvent dans le nom.
  function codeEtNom(reste) {
    var suite = /\(\s*suite\s*\)\s*$/i.test(reste);
    reste = reste.replace(/\(\s*suite\s*\)\s*$/i, "").trim();
    var colonnes = reste.split(/\s{2,}/);
    if (colonnes.length > 1) return { code: colonnes[0], nom: colonnes.slice(1).join(" "), suite: suite };
    var mots = reste.split(/\s+/), n = 1;
    while (n < mots.length - 1 && n <= 2 && mots.slice(n + 1).indexOf(mots[n]) !== -1 && /^[A-Z0-9]+$/.test(mots[n])) n++;
    return { code: mots.slice(0, n).join(" "), nom: mots.slice(n).join(" "), suite: suite };
  }

  function lireEdition(lignesTexte) {
    var comptes = [], ecartees = [], courant = null, ouverte = null, brutes = [], ordre = 0;
    // Dernière ligne « Compte … » au code non reconnu : { numero, nom, texte, source }, oubliée au titre reconnu
    // suivant. Les soldes diront si elle ouvrait un compte (titresIncertains, ouvert) ou non (titre de colonnes) ;
    // quand ils ne le disent pas, elle est signalée (titresIncertains, sans compte ouvert). avant : le titre non
    // reconnu qui la précède, dont le compte peut continuer après un titre de colonnes.
    var titre = null, titresIncertains = [];
    var apresTotal = false;   // un total avec son montant est imprimé depuis la dernière écriture : le compte est fini
    var ecarte = function (i, texte, motif) { ecartees.push({ numero: i + 1, texte: texte.replace(/\s+/g, " ").trim(), motif: motif }); };
    var ferme = function () { if (ouverte) { brutes.push(ouverte); ouverte = null; } };
    lignesTexte.forEach(function (brut, i) {
      var ligne = brut.replace(/[\u00a0\u202f]/g, " ").replace(/\s+$/, "");
      var t = ligne.trim();
      if (!t) return;
      var d = DEBUT_ECRITURE.exec(t);
      if (d && lireDate(d[1])) {
        ferme();
        apresTotal = false;
        ouverte = { compte: courant, titre: titre, lignes: [t], source: i + 1 };
        return;
      }
      if (dateDouteuse(t)) {
        ferme();
        apresTotal = false;
        ouverte = { compte: courant, titre: titre, lignes: [t], source: i + 1, sansDate: true };
        return;
      }
      var m = /^Com\s?pte\s+(.+)$/.exec(t);
      if (m) {
        var suitEcriture = !!ouverte;
        ferme();
        var cn = codeEtNom(m[1]), entete = m[1].replace(/\s+/g, " ");
        // Suite d'un compte sur une nouvelle page : même code (en copie brute, le code peut
        // venir seul, sans « (Suite) »).
        if (courant && (cn.suite || entete === courant.numero || entete.indexOf(courant.numero + " ") === 0)) {
          if (entete.indexOf(courant.numero) === 0) titre = null;
          return;
        }
        if (!ENTETE_EDITION.test("Compte " + cn.code)) {
          var deja = titre;
          // Titre répété en haut de page : même code, et même nom s'il est imprimé (« Dupont Jean », « Dupont Paul »).
          while (deja && (deja.numero !== cn.code || cn.nom && deja.nom !== cn.nom || deja !== titre && TITRE_COLONNE.test(entete))) deja = deja.avant;
          titre = deja || { numero: cn.code, nom: cn.nom, texte: entete, source: i + 1, avant: titre, apresTotal: apresTotal };
          ecarte(i, t, "en-tête ou pied de page");
          return;
        }
        // Juste après une écriture, ce peut être la suite de son libellé (« VIREMENT EMIS DU / Compte 512000 ») :
        // les soldes le diront. De même pour le titre du compte répété en haut de page après cette suite.
        var repris = courant && courant.precedent && courant.precedent.compte && courant.precedent.compte.numero === cn.code;
        var precedent = (courant || titre) && (suitEcriture || repris) ? { compte: courant, titre: titre, texte: t, source: i + 1 } : null;
        titre = null;
        courant = { numero: cn.code, nom: cn.nom, lignes: [], precedent: precedent };
        comptes.push(courant);
        return;
      }
      if (/^total\b/i.test(t)) { apresTotal = /,\d{2}(?!\d)/.test(t) && !/\b(page|reporter|report)\b/i.test(t); ferme(); ecarte(i, t, "total, report ou solde"); return; }
      if (PIED_PAGE.test(t)) { ferme(); ecarte(i, t, "numéro de page"); return; }
      if (/^\(\s*suite\s*\)$/i.test(t)) { ferme(); return; }
      if (ouverte) { ouverte.lignes.push(t); return; }
      // Report de solde sans date (« Report -500,00 ») : départ possible des soldes du compte.
      var rep = (courant || titre && !TITRE_COLONNE.test(titre.texte)) && /^(?:reports?|soldes?|cumuls?|(?:a|à) nouveaux?)(?![a-zà-ÿ])/i.test(t) ? FIN_SOLDE.exec(t.replace(/\s+/g, " ")) : null;
      if (rep) { brutes.push({ compte: courant, titre: titre, report: centimes(rep[1]), texte: t, source: i + 1 }); return; }
      // Hors écriture : en-têtes de page et de colonnes, nom du compte répété, fin d'un total.
      ecarte(i, t, new RegExp("^" + NOMBRE_FR + "(\\s+" + NOMBRE_FR + ")*$").test(t) ? "total, report ou solde" : "en-tête ou pied de page");
    });
    ferme();

    // Codes journaux : le premier mot de forme « AC », « BQ », « 245 » après la pièce est
    // compté ; les codes qui reviennent le plus sont les journaux.
    var frequence = {};
    brutes.forEach(function (e) {
      if (!e.lignes || e.sansDate) return;
      var mots = DEBUT_ECRITURE.exec(e.lignes[0])[2].split(/\s+/).slice(1, 5);
      for (var p = 0; p < mots.length; p++) if (JOURNAL_CANDIDAT.test(mots[p])) { frequence[mots[p]] = (frequence[mots[p]] || 0) + 1; break; }
    });

    // Montant, sens et lettrage de chaque écriture, d'après le solde cumulé.
    var parCompte = [], sansCompte = null;
    // Solde imprimé, comparé au total des lignes retenues : l'écart est la part sans détail.
    var constate = function (compte, solde, date, report, sur) {
      var montant = solde - (compte.compteLu || 0);
      if (montant || compte.incertain || !sur) (compte.sansDetail = compte.sansDetail || []).push({ date: date || null, montant: montant, report: !!report, incertain: !sur });
      compte.compteLu = solde;
      compte.incertain = !sur;
    };
    // Compte réel d'une ligne : celui d'un titre non reconnu ouvert d'après les soldes, ou celui que continue
    // une suite de libellé prise pour un titre (compte.suiteDe).
    var compteReel = function (compte, titre) {
      while (titre && !titre.compte) titre = titre.avant;
      if (titre) compte = titre.compte;
      while (compte && compte.suiteDe) compte = compte.suiteDe;
      return compte;
    };
    var signaleTitre = function (t, ouvert) {
      if (!t.note) titresIncertains.push(t.note = { numero: t.source, texte: t.texte });
      t.note.ouvert = ouvert;
    };
    brutes.forEach(function (e) {
      e.compte = compteReel(e.compte, e.titre) || sansCompte;
      if (!e.compte && e.titre && !TITRE_COLONNE.test(e.titre.texte)) {
        // Premier titre du grand livre, au code non reconnu : aucun autre compte ne peut continuer dessous.
        e.compte = e.titre.compte = { numero: e.titre.numero, nom: e.titre.nom, lignes: [] };
        comptes.unshift(e.compte);
        signaleTitre(e.titre, true);
      }
      if (!e.lignes) {
        // Report égal au solde déjà lu (suite d'un compte) : rien à changer. Sinon, la ligne suivante
        // le confirme ou non.
        var connu = "soldeLu" in e.compte ? e.compte.soldeLu : 0;
        if (connu === e.report) { ecarte(e.source - 1, e.texte, "total, report ou solde"); return; }
        // Plusieurs montants (« Report 0,00 500,00 ») : le sens du dernier n'est sûr que s'il est l'écart des précédents.
        var nombres = (e.texte.replace(/\s+/g, " ").match(new RegExp(NOMBRE_FR, "g")) || []).map(centimes);
        // Report différent du solde lu, sous un titre non reconnu : sans doute un autre compte.
        if (e.titre && !e.titre.compte && !TITRE_COLONNE.test(e.titre.texte)) signaleTitre(e.titre, false);
        e.compte.report = { solde: e.report, titre: e.titre, sur: nombres.length < 2 || nombres.length === 3 && nombres[0] - nombres[1] === e.report, note: { numero: e.source, texte: e.texte.replace(/\s+/g, " "), motif: "total, report ou solde" } };
        ecartees.push(e.compte.report.note);
        return;
      }
      var texteSource = e.lignes.join(" ");
      if (!e.compte) {
        // Écritures avant tout en-tête de compte : un compte sans numéro, le même pour toutes.
        e.compte = sansCompte = { numero: "", nom: "", lignes: [] };
        comptes.unshift(sansCompte);
      }
      var date = e.sansDate ? null : lireDate(DEBUT_ECRITURE.exec(e.lignes[0])[1]), datePrecedente = e.compte.dateLue;
      if (date) e.compte.dateLue = date;
      // Premier solde d'un compte ouvert par son en-tête : le compte part de zéro. Sans
      // en-tête (copie qui commence en cours de compte), la première écriture est inconnue.
      var avant = "soldeLu" in e.compte ? e.compte.soldeLu : (e.compte.numero ? 0 : undefined);
      // Ligne des montants : en mise en page, la ligne datée ; en copie brute, les montants
      // arrivent après la suite du libellé, donc à la fin du tout. Les deux lectures sont
      // essayées : la bonne est celle où le montant (écart de soldes) précède le solde.
      var essais = [{ corps: e.lignes.join(" "), suite: "" }];
      if (e.lignes.length > 1) essais[FIN_SOLDE.test(e.lignes[e.lignes.length - 1]) ? "push" : "unshift"]({ corps: e.lignes[0], suite: e.lignes.slice(1).join(" ") });
      var lisDepuis = function (depart) {
        var lu = null;
        essais.forEach(function (x) {
          if (lu && lu.r) return;
          var corps = x.corps.replace(/\s+/g, " "), s = FIN_SOLDE.exec(corps);
          if (!s) return;
          var solde = centimes(s[1]), ecart = depart === undefined ? NaN : solde - depart;
          corps = corps.slice(0, s.index).replace(/^\S+\s+/, "");
          // Montant écrit juste avant le solde, avec le lettrage après un débit ou avant un crédit.
          var r = null;
          if (ecart) {
            var motif = affiche(Math.abs(ecart)).replace(/ /g, "[ .]?");
            r = ecart > 0 ? new RegExp("(?:^|\\s)" + motif + "(?:\\s+([A-Za-z]{1,3}))?\\s*$").exec(corps)
                          : new RegExp("(?:(?:^|\\s)([A-Za-z]{1,3}))?(?:^|\\s)" + motif + "\\s*$").exec(corps);
          }
          if (!lu || r) lu = { solde: solde, ecart: ecart, r: r, sur: !!r || FIN_MONTANT.test(corps), corps: r ? corps.slice(0, r.index) : corps, suite: x.suite, lettrage: r ? r[1] || "" : "" };
        });
        return lu;
      };
      // « Compte … » juste après une écriture, dont la première écriture continue le solde d'avant au lieu de partir
      // de zéro : une suite de libellé, pas un compte.
      var pre = e.compte.precedent;
      delete e.compte.precedent;
      if (pre && !e.titre && !e.compte.report) {
        var origine = compteReel(pre.compte, pre.titre), depuisZero = lisDepuis(0);
        if (origine && origine.soldeLu && depuisZero && !depuisZero.r && lisDepuis(origine.soldeLu).r) {
          comptes.splice(comptes.indexOf(e.compte), 1);
          e.compte.suiteDe = origine;
          ecarte(pre.source - 1, pre.texte, "suite de libellé : les soldes continuent le compte " + origine.numero);
          e.compte = origine;
          avant = origine.soldeLu;
          datePrecedente = origine.dateLue;
          if (date) origine.dateLue = date;
        }
      }
      // Première écriture sous un titre au code non reconnu : son montant part de zéro, ou du report imprimé sous
      // ce titre, et non du solde du compte précédent. C'est donc un autre compte, ouvert sous le code imprimé et
      // signalé. Si les soldes ne tranchent pas, le titre est signalé sans ouvrir de compte ; quand le montant
      // confirme les deux départs (il est la moitié du solde précédent), un total imprimé avant le titre en ouvre un.
      if (e.titre && !e.titre.compte && !e.sansDate) {
        var sousTitre = e.compte.report && e.compte.report.titre === e.titre ? e.compte.report : null;
        var deZero = lisDepuis(0), deSuite = avant ? lisDepuis(avant) : null, deReport = sousTitre && lisDepuis(sousTitre.solde);
        var premiere = !e.titre.vu;
        e.titre.vu = true;
        var confirme = !!deZero && !!(deZero.r || deReport && deReport.r);
        var deuxDeparts = premiere && confirme && !!deSuite && !!deSuite.r && !TITRE_COLONNE.test(e.titre.texte);
        if (deuxDeparts) signaleTitre(e.titre, false);
        else if (deSuite && deSuite.r) { if (premiere && e.titre.note) { titresIncertains.splice(titresIncertains.indexOf(e.titre.note), 1); e.titre.note = null; } }
        else if (premiere && "soldeLu" in e.compte && !TITRE_COLONNE.test(e.titre.texte)) signaleTitre(e.titre, false);
        if (confirme && (avant ? !deSuite.r || deuxDeparts && e.titre.apresTotal : /[A-Z0-9]{2}/.test(e.titre.numero))) {
          var neuf = e.titre.compte = { numero: e.titre.numero, nom: e.titre.nom, lignes: [], dateLue: date };
          comptes.splice(comptes.indexOf(e.compte) + 1, 0, neuf);
          signaleTitre(e.titre, true);
          if (sousTitre) { neuf.report = sousTitre; delete e.compte.report; }
          e.compte = neuf;
          avant = 0;
          datePrecedente = null;
        }
      }
      var lu = lisDepuis(avant), report = e.compte.report;
      // Report de solde juste au-dessus : il sert de départ si le montant de la ligne le confirme. Quand
      // la ligne ne confirme ni ce départ ni l'autre, son montant n'est pas deviné.
      delete e.compte.report;
      if (report && lu) {
        var luReport = lisDepuis(report.solde);
        if (luReport.r) {
          lu = luReport; avant = report.solde;
          constate(e.compte, avant, datePrecedente, true, true);
          report.note.motif = motifReport(report.solde);
        } else if (avant !== undefined && !lu.r) {
          e.compte.soldeLu = lu.solde;
          e.compte.douteux = e.compte.illisible = false;
          constate(e.compte, lu.solde, date || datePrecedente, false, lu.sur);
          ecarte(e.source - 1, texteSource, "montant différent de l'écart entre les soldes, après un report");
          return;
        }
      }
      if (!lu) {
        // Le solde de départ de l'écriture suivante manque : son montant et son sens ne se
        // déduisent plus. Une ligne datée sans aucun montant (titre de page) ne touche pas au
        // solde ; le montant suivant doit alors se retrouver dans sa ligne.
        ecarte(e.source - 1, texteSource, (e.sansDate ? "date invalide et " : "") + "solde cumulé illisible");
        e.compte.douteux = true;
        if (/,\d{2}(?!\d)/.test(texteSource)) {
          e.compte.soldeLu = undefined;
          e.compte.illisible = true;
          constate(e.compte, e.compte.compteLu || 0, date || datePrecedente, false, false);
        } else if (report) e.compte.report = report;
        return;
      }
      var ecarteLue = function (motif) { constate(e.compte, lu.solde, date || datePrecedente, false, lu.sur || !lu.ecart); ecarte(e.source - 1, texteSource, motif); };
      var douteux = e.compte.douteux, illisible = e.compte.illisible;
      e.compte.douteux = e.compte.illisible = false;
      e.compte.soldeLu = lu.solde;
      if (e.sansDate) { ecarteLue("date invalide"); return; }
      if (avant === undefined) { ecarteLue(illisible ? "solde de la ligne précédente illisible : montant et sens à vérifier" : "solde précédent inconnu : copier le compte depuis son début"); return; }
      if (lu.ecart && !lu.r) { ecarteLue("montant différent de l'écart entre les soldes" + (douteux ? ", après une ligne illisible" : "")); return; }
      var ecart = lu.ecart, lettrage = lu.lettrage, corps = lu.corps, suiteLibelle = lu.suite;
      if (!ecart) { ecarteLue("ligne sans montant"); return; }
      // Pièce puis journal : le journal est le mot, parmi les cinq premiers, le plus fréquent
      // (le premier quand la pièce est vide).
      var mots = corps.trim().split(/\s+/), j = -1, meilleur = 0;
      for (var p = 0; p < Math.min(5, mots.length); p++) {
        if (JOURNAL_CANDIDAT.test(mots[p]) && (frequence[mots[p]] || 0) > meilleur) { meilleur = frequence[mots[p]]; j = p; }
      }
      // Code vu une seule fois : retenu s'il a la forme d'un journal connu (« RAN », « BQ2 »).
      if (meilleur < 2 && !(j !== -1 && devineJournal(mots[j]).devine)) j = -1;
      var ligne = { date: date, dateFacture: null,
                    journal: j === -1 ? "" : mots[j], piece: j === -1 ? mots[0] || "" : mots.slice(0, j).join(" "), facture: "",
                    libelle: (j === -1 ? mots.slice(1) : mots.slice(j + 1)).join(" "), suite: suiteLibelle,
                    debit: ecart > 0 ? ecart : 0, credit: ecart < 0 ? -ecart : 0, lettrage: lettrage, ordre: ordre++, source: e.source };
      // Le montant lu confirme aussi le solde de départ.
      constate(e.compte, avant, datePrecedente, false, true);
      e.compte.compteLu = lu.solde;
      e.compte.lignes.push(ligne);
      if (parCompte.indexOf(e.compte) === -1) parCompte.push(e.compte);
    });
    // Compte sans aucun mouvement : le report que rien ne suit est son solde.
    comptes.forEach(function (c) {
      if (!c.report || "soldeLu" in c) return;
      constate(c, c.report.solde, null, true, c.report.sur);
      if (c.report.sur) c.report.note.motif = motifReport(c.report.solde);
    });

    // Lettrage : un jeton n'est retenu que s'il marque au moins deux lignes du compte, au débit
    // et au crédit (ou dont le total est nul). Les fausses lettres nées du crénage du PDF
    // (« décorativ e ») ou la fin d'un libellé (« … SA ») sont ainsi écartées.
    parCompte.forEach(function (compte) {
      var groupes = {};
      compte.lignes.forEach(function (l) { if (l.lettrage) (groupes[l.lettrage] = groupes[l.lettrage] || []).push(l); });
      Object.keys(groupes).forEach(function (cle) {
        var g = groupes[cle], debit = g.some(function (l) { return l.debit; }), credit = g.some(function (l) { return l.credit; });
        var total = g.reduce(function (t, l) { return t + l.debit - l.credit; }, 0);
        if (g.length < 2 || !(debit && credit) && total !== 0) g.forEach(function (l) {
          l.libelle += " " + l.lettrage;
          l.lettrage = "";
        });
      });
      compte.lignes.forEach(function (l) { l.libelle = (l.libelle + " " + l.suite).trim(); delete l.suite; });
    });
    comptes.forEach(function (c) { delete c.soldeLu; delete c.douteux; delete c.illisible; delete c.report; delete c.compteLu; delete c.incertain; delete c.dateLue; delete c.precedent; });
    return { format: "edition", comptes: comptes.filter(function (c) { return c.lignes.length || c.numero || c.sansDetail; }), ecartees: ecartees, titresIncertains: titresIncertains };
  }

  // texte : le texte d'une édition PDF du grand livre (lu par lecteur.js, ou copié du PDF).
  // Renvoie { format, comptes: [{ numero, nom, lignes }], ecartees: [{ numero, texte, motif }] }.
  function lire(texte) {
    return lireEdition(String(texte || "").replace(/\r\n?/g, "\n").split("\n"));
  }

  // ---------- Journaux ----------
  // À nouveaux : reprise en début d'exercice du solde de l'exercice précédent, ligne à ligne ou
  // en un solde par compte.
  var TYPES_JOURNAL = { achats: "Achats", ventes: "Ventes", banque: "Banque", od: "Opérations diverses", an: "À nouveaux" };
  // Sigles de banques et de caisse reconnus comme journaux de banque.
  var BANQUES = ["BQ", "BNQ", "BAN", "BANQ", "BANQUE", "CM", "CMB", "CMA", "CA", "CIC", "LCL", "SG", "BNP", "BP", "BPO", "CE", "CEP", "LBP",
                 "CCP", "HSBC", "CDN", "BRED", "CRCA", "QONTO", "SHINE", "CAISSE", "CAI", "CAIS", "CS", "CB"];
  // Type deviné d'un code journal : { type, devine } ; devine faux pour un journal numéroté
  // (« 245 ») ou inconnu, que l'utilisateur doit confirmer.
  function devineJournal(code) {
    var c = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!c) return { type: "od", devine: false };
    if (/^\d+$/.test(c)) return { type: "od", devine: false };
    if (/^(AC|ACH|HA|ACHAT|ACHATS|AA|FF|FRS)\d*$/.test(c)) return { type: "achats", devine: true };
    if (/^(VT|VE|VEN|VTE|VENTE|VENTES|FC|CLI)\d*$/.test(c)) return { type: "ventes", devine: true };
    var lettres = c.replace(/\d+$/, "");
    if (/^BQ/.test(c) || BANQUES.indexOf(lettres) !== -1) return { type: "banque", devine: true };
    if (/^(AN|RAN|ANO|ANX|ANV|REP)\d*$/.test(c)) return { type: "an", devine: true };
    if (/^(OD|ODS|SAL|PAIE|EX|EXT|INV|CLO)\d*$/.test(c)) return { type: "od", devine: true };
    return { type: "od", devine: false };
  }
  // Référentiel des codes journaux du dossier (« Liste des codes journaux » imprimée depuis le
  // logiciel) : « 10  BP  512100  BANQUE POPULAIRE ». Le grand livre en tableau donne parfois
  // le journal par son numéro (« 010 ») : le référentiel en donne le code, le libellé et le type.
  // Renvoie [{ numero, code, libelle, compte, type }], type null quand rien ne le dit.
  function lireJournaux(texte) {
    var liste = [];
    String(texte || "").replace(/\r\n?/g, "\n").split("\n").forEach(function (ligne) {
      var t = ligne.replace(/[  ]/g, " ").trim(), m = /^(\d{1,3})\s+([A-Z][A-Z0-9]{0,4})(?:\s+(.*))?$/.exec(t);
      if (!m) return;
      var reste = (m[3] || "").trim(), compte = "", sorte = "";
      var cm = /(?:^|\s)(\d{6,10})(?:\s|$)/.exec(reste);
      if (cm) { compte = cm[1]; reste = (reste.slice(0, cm.index) + " " + reste.slice(cm.index + cm[0].length)).trim(); }
      // Colonne « Type » du référentiel (AN, CL, EX…) : deux lettres séparées du libellé.
      var tm = /^([A-Z]{2})\s{2,}(.+)$/.exec(reste);
      if (tm) { sorte = tm[1]; reste = tm[2]; }
      var libelle = reste.replace(/\s+/g, " ").trim();
      if (!libelle) return;
      liste.push({ numero: +m[1], code: m[2], libelle: libelle, compte: compte, type: typeReferentiel(m[2], libelle, compte, sorte) });
    });
    return liste;
  }
  function typeReferentiel(code, libelle, compte, sorte) {
    var lib = simplifie(libelle);
    if (/^5(1|3)/.test(compte) || /\b(banque|caisse|effets? a payer|cheques?|chq|lcr)\b/.test(lib)) return "banque";
    if (sorte === "AN" || /\b(a nouveaux?|reports? a nouveau|ran)\b/.test(lib)) return "an";
    if (/^(EX|AX|CL)$/.test(sorte) || /\b(operations diverses|od|paie|extourner|extra comptables?)\b/.test(lib)) return "od";
    // « ACHATS TVA 20 % » est un journal d'achats ; « TVA SUR ACHATS », un journal de TVA, sauf si
    // le code dit le contraire (« HA2 »).
    var d = devineJournal(code), pieces = /\b(?:(achats?|frais generaux|fournisseurs?|immobilisations?)|ventes?)\b/.exec(lib), tva = lib.search(/\btva\b/);
    if (tva !== -1 && (!pieces || tva < pieces.index && d.type !== "achats" && d.type !== "ventes")) return "od";
    if (/\b(achats?|frais generaux|fournisseurs?|immobilisations?)\b/.test(lib)) return "achats";
    if (/\bventes?\b/.test(lib)) return "ventes";
    return d.devine ? d.type : null;
  }
  // Entrée du référentiel pour un code du grand livre : par numéro (« 010 » = 10) ou par code.
  function journalDuReferentiel(referentiel, code) {
    if (!referentiel || !referentiel.length) return null;
    var n = /^\d+$/.test(code) ? +code : null;
    return referentiel.filter(function (r) { return n !== null ? r.numero === n : r.code === code; })[0] || null;
  }

  // Codes journaux du grand livre, dans l'ordre d'apparition, avec leur nombre de lignes et le
  // type proposé : d'après le référentiel des codes journaux, sinon d'après la colonne « Type »
  // du tableau (factures FF ou FC, règlements RF ou RC), sinon d'après le code. devine est faux
  // quand le type reste à confirmer (journal numéroté ou inconnu).
  function journaux(lecture, referentiel) {
    var vus = {}, liste = [];
    lecture.comptes.forEach(function (compte) {
      compte.lignes.forEach(function (l) {
        if (!vus[l.journal]) { vus[l.journal] = { code: l.journal, lignes: 0, genres: {} }; liste.push(vus[l.journal]); }
        vus[l.journal].lignes++;
        var g = l.typePiece || "";
        vus[l.journal].genres[g] = (vus[l.journal].genres[g] || 0) + 1;
      });
    });
    return liste.map(function (j) {
      var d = devineJournal(j.code), r = journalDuReferentiel(referentiel, j.code);
      var o = { code: j.code, lignes: j.lignes, type: d.type, devine: d.devine, libelle: r ? r.code + " — " + r.libelle : "", source: d.devine ? "code" : "" };
      if (r && r.type) { o.type = r.type; o.devine = true; o.source = "référentiel"; return o; }
      // Colonne « Type » : la sorte de pièce la plus fréquente du journal, si elle couvre au moins
      // la moitié de ses lignes.
      var haut = Object.keys(j.genres).sort(function (a, b) { return j.genres[b] - j.genres[a]; })[0];
      if (!d.devine && haut !== undefined && j.genres[haut] * 2 >= j.lignes) {
        var t = { FF: "achats", FC: "ventes", RF: "banque", RC: "banque", "": "od" }[haut];
        if (t) { o.type = t; o.source = "colonne Type"; }
      }
      return o;
    });
  }

  // ---------- Référentiel de questions ----------
  var REFERENTIEL = null;
  function referentiel() {
    if (REFERENTIEL) return REFERENTIEL;
    var Q = typeof module !== "undefined" && module.exports ? (function () { var w = global.window = global.window || {}; require("./questions-donnees.js"); return w.QUESTIONS; })() : racine.QUESTIONS;
    REFERENTIEL = {};
    Q.questions.forEach(function (q) { if (q[3]) REFERENTIEL[q[3]] = { code: q[3], situation: q[1], texte: q[2], cycle: Q.cycles[q[0]] }; });
    return REFERENTIEL;
  }
  // Texte d'une question du référentiel, variables remplies.
  function question(code, v) {
    var q = referentiel()[code];
    if (!q) return "";
    v = v || {};
    return q.texte.replace(/\{(montant|date|cloture|nb)\}/g, function (t, nom) { return v[nom] !== undefined ? String(v[nom]) : t; });
  }

  // ---------- Analyse ----------
  // Nature d'une ligne ouverte, du point de vue du tiers : facture, avoir ou règlement.
  // v : montant signé, positif pour une facture (crédit côté fournisseurs, débit côté clients).
  var MENTION_AVOIR = /\bavoirs?\b/i;
  function estAvoirMentionne(l) {
    return MENTION_AVOIR.test(l.libelle) || /^AV[\s\-_./]?\d/i.test(l.piece) || /^AV[\s\-_./]?\d/i.test(l.facture) || /(^|\s)AV(\s|$)/.test(l.libelle);
  }
  // Natures internes au cabinet, jamais soumises au client :
  //   * « an » : solde repris de l'exercice précédent (journal d'à nouveaux) ;
  //   * « od » : écriture d'opérations diverses (« pour solde compte », reclassement…), ou pièce
  //     d'achat ou de vente dans le mauvais sens qui n'est pas un avoir (« FAC 123 » au débit d'un
  //     fournisseur) : à justifier au cabinet.
  // « remboursement » : mouvement de banque dans le sens d'une facture (crédit d'un fournisseur,
  // débit d'un client) : un remboursement reçu ou versé, jamais un règlement.
  var MENTION_FACTURE = /\b(?:FAC|FACT|FACTURE|FA|FC)\b/i;
  function nature(l, type) {
    if (type === "an") return "an";
    // Type de pièce du tableau (FF, RF…) : il prime sur celui du journal, mais pas sur le sens.
    if (l.genre === "reglement") return l.v < 0 ? "reglement" : "remboursement";
    if (l.genre === "facture") return l.v > 0 ? "facture" : "avoir";
    if (type === "banque") return l.v < 0 ? "reglement" : "remboursement";
    if (l.v < 0 && estAvoirMentionne(l)) return "avoir";
    // Journal d'OD reconnu (code, référentiel, colonne Type ou choix du collaborateur) : écriture
    // interne. Journal inconnu, classé en OD faute de mieux : on garde la lecture par le sens.
    if (type === "od" && !l.journalIncertain) return "od";
    if (l.v > 0) return "facture";
    if (type === "achats" || type === "ventes") return MENTION_FACTURE.test(l.libelle || "") ? "od" : "avoir";
    return "reglement";
  }
  function interne(l) { return l.nature === "an" || l.nature === "od"; }
  // Une seule pièce visée : « cette facture » devient « la facture 40444Z044966 du 02.04.2024 de
  // 656,23 Euros », « ce règlement » devient « le règlement du … de … Euros ». Le numéro de facture
  // est pris dans la colonne N° Facture quand elle est remplie, sinon dans le libellé (« FAC
  // 40444Z044966 »), sinon la pièce : un « fac 09 » du libellé ne passe pas avant le vrai numéro.
  function referenceFacture(l) {
    if (l.facture && String(l.facture).trim()) return String(l.facture).trim();
    var m = /\b(?:FAC|FACT|FACTURE|FA|FC)\b\.?\s*(?:N[°O]\.?\s*)?([A-Z0-9][A-Z0-9\/._-]*\d[A-Z0-9\/._-]*)/i.exec(l.libelle || "");
    return m ? m[1] : (l.piece || "");
  }
  function precise(texte, l) {
    var montant = affiche(Math.abs(l.v)) + " Euros";
    // Ligne d'à nouveaux : le solde repris de l'exercice précédent, pas une pièce de l'exercice.
    if (l.type === "an") {
      var an = "le solde repris de l'exercice précédent (à nouveau du " + datePoints(l.date) + " de " + montant + ")";
      if (/cette facture/i.test(texte)) return texte.replace(/cette facture sera réglée/i, an + " sera réglé").replace(/(s)i elle l'a déjà été/i, function (t, s) { return s + "'il l'a déjà été"; }).replace(/cette facture/i, an);
      if (/ce règlement/i.test(texte)) return texte.replace(/à ce règlement/i, "au " + an.slice(3)).replace(/ce règlement/i, an);
      return texte;
    }
    if (/cette facture/i.test(texte)) {
      var ref = referenceFacture(l);
      return texte.replace(/cette facture/i, "la facture " + (ref ? ref + " " : "") + "du " + datePoints(l.dateRef || l.date) + " de " + montant);
    }
    if (/ce règlement/i.test(texte)) return texte.replace(/à ce règlement/i, "au règlement").replace(/ce règlement/i, "le règlement").replace(/(au|le) règlement/i, "$1 règlement du " + datePoints(l.date) + " de " + montant);
    return texte;
  }
  // Avoirs : moins de trois, ils sont cités (« l'avoir AV-12 du 16.11.2026 de 120,00 Euros ») et la
  // phrase s'accorde ; à partir de trois, la question générique du référentiel est gardée.
  function referenceAvoir(l) {
    var m = /\b(?:AVOIRS?|AV)\b\.?\s*(?:N[°O]\.?\s*)?([A-Z0-9][A-Z0-9\/._-]*\d[A-Z0-9\/._-]*)/i.exec(l.libelle || "");
    return m ? m[1] : (l.facture || l.piece || "");
  }
  function texteAvoirs(avoirs, clients) {
    var designe = avoirs.map(function (l) {
      var ref = referenceAvoir(l);
      return (ref ? ref + " " : "") + "du " + datePoints(l.dateRef || l.date) + " de " + affiche(Math.abs(l.v)) + " Euros";
    });
    var un = avoirs.length === 1;
    var sujet = un ? "l'avoir " + designe[0] : "les avoirs " + designe.join(" et ");
    var accord = un ? "n'a pas été déduit" : "n'ont pas été déduits", pronom = un ? "le" : "les";
    return clients
      ? "Merci de me confirmer que " + sujet + " " + accord + ". Dans l'affirmative, veillez à " + pronom + " faire déduire des prochains règlements ou à envisager un remboursement."
      : "Merci de me confirmer que " + sujet + " " + accord + ".\nDans l'affirmative, veillez à " + pronom + " déduire des prochains paiements ou à en demander le remboursement.";
  }
  // Rapprochement validé dans le même compte : ses pièces sont à lettrer, plus de question au client.
  function aLettrerRappro(r) { return !!r.valide && !r.autreCompte; }
  // Clé stable d'un rapprochement (pour garder la décision du collaborateur) : compte, date,
  // pièce et montant du règlement.
  function cleRapprochement(compte, p) { return [compte, rang(p.date), p.piece, p.v].join("|"); }

  // Doublons probables : une facture restée ouverte qui reprend le montant d'une autre facture du
  // compte (ouverte ou déjà lettrée) et qui semble être la même pièce :
  //   * les deux portent un numéro de facture (colonne N° Facture ou « FAC 123 » du libellé) :
  //     doublon seulement si c'est le même numéro ; deux numéros différents ne sont jamais un doublon ;
  //   * sinon : même date de facture et même libellé (sans tenir compte des espaces ni de la casse).
  // Le numéro de pièce comptable n'entre pas en compte : il change à chaque saisie.
  // Quand les deux sont ouvertes, seule la seconde saisie est signalée. Chaque facture signalée
  // reçoit l.doublon = { ligne (l'autre saisie), motif } et sort des autres situations.
  function refDoublon(l) {
    var brut = l.facture && String(l.facture).trim() ? String(l.facture) : "";
    if (!brut) {
      var m = /\b(?:FAC|FACT|FACTURE|FA|FC)\b\.?\s*(?:N[°O]\.?\s*)?([A-Z0-9][A-Z0-9\/._-]*\d[A-Z0-9\/._-]*)/i.exec(l.libelle || "");
      brut = m ? m[1] : "";
    }
    var r = brut.toUpperCase().replace(/[^A-Z0-9]/g, "");
    return r.length >= 3 && /\d/.test(r) ? r : "";
  }
  function libelleDoublon(l) { return String(l.libelle || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function chercheDoublons(f, restent) {
    var factures = f.avant.filter(function (l) { return l.type !== "an" && (l.nature || nature(l, l.type)) === "facture"; });
    var trouves = [];
    restent.filter(function (l) { return l.nature === "facture" && l.type !== "an"; }).forEach(function (o) {
      var ro = refDoublon(o);
      for (var i = 0; i < factures.length; i++) {
        var p = factures[i];
        if (p === o || p.v !== o.v || p.doublonDe) continue;
        // Deux saisies ouvertes : la plus ancienne dans le grand livre reste la « vraie ».
        if (restent.indexOf(p) !== -1 && p.ordre > o.ordre) continue;
        var rp = refDoublon(p), motif = "";
        if (ro && rp) { if (ro === rp) motif = "même montant et même numéro de facture"; }
        else if (rang(p.dateRef || p.date) === rang(o.dateRef || o.date) && libelleDoublon(p) && libelleDoublon(p) === libelleDoublon(o)) motif = "même montant, même date et même libellé";
        if (!motif) continue;
        o.doublon = { ligne: p, motif: motif };
        o.doublonDe = true;
        trouves.push(o);
        return;
      }
    });
    return trouves;
  }

  // Situations, dans l'ordre où elles sont examinées. Chacune dit si elle s'applique au compte
  // (après le lettrage automatique) et ce qu'elle ajoute : partie de question, lignes visées,
  // blocs du PDF. f : la fiche en cours ; F, A, P : factures, avoirs et règlements restés ouverts ;
  // anciennes / recentes : factures de plus ou de moins du délai de retard.
  var SITUATIONS = [
    { numero: { fournisseurs: 34, clients: 44 }, nom: "Rapprochement proposé",
      teste: function (f) { return f.rapprochements.some(function (r) { return !aLettrerRappro(r); }); },
      applique: function (f, x) {
        f.rapprochements.filter(function (r) { return !aLettrerRappro(r); }).forEach(function (r) {
          var texte = question(x.clients ? "E13" : "C14", { montant: affiche(Math.abs(r.reglement.v)), date: datePoints(r.reglement.date) });
          if (r.lignes.length === 1) texte = texte.replace("aux factures ci-dessus", r.lignes[0].nature === "avoir" ? "à l'avoir ci-dessus" : "à la facture ci-dessus");
          else if (r.lignes.some(function (l) { return l.nature !== "facture"; })) texte = texte.replace("aux factures ci-dessus", "aux pièces ci-dessus");
          f.parties.push({ code: x.clients ? "E13" : "C14", texte: texte });
        });
      } },
    { numero: { fournisseurs: 38, clients: 48 }, nom: "Doublon probable",
      teste: function (f, s) { return s.doublons.length > 0; },
      applique: function (f, x, s) {
        var code = x.clients ? "E14" : "C17";
        s.doublons.forEach(function (l) {
          var ref = referenceFacture(l), texte = question(code, { montant: affiche(Math.abs(l.v)), date: datePoints(l.dateRef || l.date) });
          // Les cases du référentiel (« [ ] Oui … [ ] Non … ») deviennent de vraies cases du PDF.
          texte = texte.replace(/ : \[ \] Oui[\s\S]*$/, " en cochant « Oui, en double » ou « Non » ci-dessous" +
            (x.clients ? "." : " (deux factures distinctes : merci de me transmettre la seconde)."));
          f.parties.push({ code: code, texte: ref ? texte.replace(/^La facture de/, "La facture " + ref + " de") : texte });
          l.visee = true;
        });
      } },
    { numero: { fournisseurs: 35, clients: 45 }, nom: "Uniquement des paiements",
      teste: function (f, s) { return s.P.length > 0 && s.Fmixte.length === 0; },
      applique: function (f, x, s) {
        var code = x.clients ? (s.P.length > 1 ? "E6" : "E5") : (s.P.length > 1 ? "C11" : "C10");
        f.parties.push({ code: code, texte: s.P.length === 1 ? precise(question(code), s.P[0]) : question(code) });
        s.P.forEach(function (l) { l.visee = true; });
      } },
    { numero: { fournisseurs: 33, clients: 43 }, nom: "Factures et paiements sans correspondance",
      teste: function (f, s) { return s.P.length > 0 && s.Fmixte.length > 0; },
      applique: function (f, x, s) {
        var plusieurs = s.P.length > 1 || s.Fmixte.length > 1;
        var code = x.clients ? (plusieurs ? "E12" : "E9") : (plusieurs ? "C13" : "C6");
        f.parties.push({ code: code, texte: question(code) });
        s.P.concat(s.Fmixte).forEach(function (l) { l.visee = true; });
      } },
    { numero: { fournisseurs: 32, clients: 42 }, nom: "Avoirs restés ouverts",
      teste: function (f, s) { return s.A.length > 0; },
      applique: function (f, x, s) {
        var code = x.clients ? "E2" : "C1";
        f.parties.push({ code: code, texte: s.A.length < 3 ? texteAvoirs(s.A, x.clients) : question(code) });
        s.A.forEach(function (l) { l.visee = true; });
      } },
    { numero: { fournisseurs: 39, clients: 49 }, nom: "Remboursement à confirmer",
      teste: function (f, s) { return s.R.length > 0; },
      applique: function (f, x, s) {
        var designe = s.R.map(function (l) { return "de " + affiche(Math.abs(l.v)) + " Euros " + (x.clients ? "versé" : "reçu") + " le " + datePoints(l.date); });
        var un = s.R.length === 1, colonne = x.clients ? "Débit" : "Crédit";
        var sujet = un ? "Le mouvement de banque " + designe[0] : "Les mouvements de banque " + designe.join(" et ");
        var texte = sujet + " (colonne " + colonne + ") " + (un ? "semble être un remboursement" : "semblent être des remboursements") +
          (x.clients ? " à ce client" : " de ce fournisseur") + ". Merci de me le confirmer et de m'en indiquer l'origine (avoir, trop-perçu, acompte rendu…).";
        f.parties.push({ code: x.clients ? "E-R" : "C-R", texte: texte });
        s.R.forEach(function (l) { l.visee = true; });
      } },
    { numero: { fournisseurs: 36, clients: 46 }, nom: "Factures ouvertes de plus de " + "{delai} mois",
      teste: function (f, s) { return s.anciennes.length > 0; },
      applique: function (f, x, s) {
        // Avec des paiements, la question « Mixte » demande déjà quand les factures seront réglées.
        if (!s.Fmixte.length) {
          var code = x.clients ? (s.anciennes.length > 1 ? "E8" : "E7") : (s.anciennes.length > 1 ? "C5" : "C4");
          f.parties.push({ code: code, texte: s.anciennes.length === 1 ? precise(question(code), s.anciennes[0]) : question(code) });
        }
        s.anciennes.forEach(function (l) { l.visee = true; });
        if (x.clients) f.blocs.douteuse = true;
      } },
    { numero: { fournisseurs: 37, clients: null }, nom: "Dette ouverte depuis plus de {seuil} mois",
      teste: function (f, s, x) { return !x.clients && s.litige.length > 0; },
      applique: function (f, x, s) {
        f.blocs.litige = { code: s.litige.length > 1 ? "C16" : "C15", lignes: s.litige };
        s.litige.forEach(function (l) { l.visee = true; });
      } }
  ];

  // reglages : { sens: "fournisseurs" | "clients", dateAnalyse: { a, m, j }, delai: 3, seuilLitige: 6,
  //   journaux: { CODE: "achats" | "ventes" | "banque" | "od" | "an" }, referentiel: lireJournaux(…), maxPieces: 6, tolerance: 0 (centimes),
  //   journauxProposes: journaux() de tout le grand livre, quand lecture n'en contient qu'un compte,
  //   autresComptes: false, rejets: { cle: true } (rapprochements rejetés par le collaborateur),
  //   valides: { cle: true } (rapprochements validés : leurs pièces sont « à lettrer », sans question) }.
  // Renvoie { fiches: [...], recap } ; une fiche par compte qui a des lignes ouvertes à la date
  // d'analyse, ou un solde sans le détail des écritures (édition), dans l'ordre du grand livre :
  //   { numero, nom, solde, report (part du solde reprise d'un report, sans détail),
  //     ecarte (part du solde des lignes écartées à la lecture), soldeIncertain (dernier solde imprimé illisible),
  //     enTete (lignes sans date écartées avant la première écriture, hors du solde : [{ montant, source }]), ouvertes: [lignes], situations: [{ numero, nom }], ok (pas de question),
  //     motifOk, okPartiel (texte des factures récentes quand une question vise les autres),
  //     rapprochements: [{ cle, reglement, lignes, autreCompte }], parties: [{ code, texte }],
  //     question (texte proposé), blocs: { litige, douteuse }, od, an (ligne d'à nouveaux ouverte), partiel, apres }.
  var ESSAIS_REGLEMENT = 2000000, ESSAIS_ANALYSE = 40000000;
  function analyser(lecture, reglages) {
    var x = {
      clients: reglages.sens === "clients", date: reglages.dateAnalyse, delai: reglages.delai || 3,
      seuil: reglages.seuilLitige || 6, journaux: reglages.journaux || {}, maxPieces: reglages.maxPieces || 6,
      tolerance: reglages.tolerance || 0, rejets: reglages.rejets || {}, valides: reglages.valides || {}
    };
    // Recherche des combinaisons du lettrage automatique : au plus ESSAIS_REGLEMENT essais par
    // règlement et ESSAIS_ANALYSE pour toute l'analyse, pour que la page reste fluide sur 150
    // comptes chargés de petites factures. Au-delà, pas de proposition : la fiche le signale
    // (rechercheInterrompue) et le paiement reste à examiner comme les autres.
    var budget = reglages.essaisAnalyse || ESSAIS_ANALYSE;
    var cherche = function (f, libres, cible) {
      if (budget <= 0) { f.rechercheInterrompue = true; return { trouvees: [], arret: "budget" }; }
      var res = L.cherche(libres, [cible], x.tolerance, x.maxPieces, { maxSolutions: 2, maxEssais: Math.min(reglages.essaisReglement || ESSAIS_REGLEMENT, budget) });
      budget -= res.essais || 0;
      if (res.arret === "essais") f.rechercheInterrompue = true;
      return res;
    };
    // Factures réglées en plusieurs paiements postérieurs : budget à part, pour ne rien ôter au lettrage.
    var budgetApres = Math.min(budget, ESSAIS_ANALYSE / 4);
    var chercheApres = function (f, libres, cible) {
      if (budgetApres <= 0) { f.rechercheInterrompue = true; return { trouvees: [], arret: "budget" }; }
      var res = L.cherche(libres, [cible], x.tolerance, x.maxPieces, { maxSolutions: 2, maxEssais: Math.min(reglages.essaisReglement || ESSAIS_REGLEMENT, ESSAIS_REGLEMENT / 4, budgetApres) });
      budgetApres -= res.essais || 0;
      if (res.arret === "essais") f.rechercheInterrompue = true;
      return res;
    };
    var limiteRetard = rang(moisAvant(x.date, x.delai)), limiteLitige = rang(moisAvant(x.date, x.seuil)), fin = rang(x.date);
    var propose = {}, incertain = {};
    (reglages.journauxProposes || journaux(lecture, reglages.referentiel)).forEach(function (j) { propose[j.code] = j.type; incertain[j.code] = !j.devine && (!j.source || (j.source === "colonne Type" && j.type === "od")); });
    var typeDe = function (code) { return x.journaux[code] || propose[code] || devineJournal(code).type; };

    var fiches = lecture.comptes.map(function (compte) {
      var f = { numero: compte.numero, nom: compte.nom, solde: 0, ouvertes: [], situations: [], ok: false, motifOk: "", okPartiel: "",
                rapprochements: [], parties: [], question: "", blocs: {}, od: false, partiel: false, apres: [], reglesApres: [] };
      var lignes = compte.lignes.map(function (l) {
        var copie = {};
        for (var k in l) copie[k] = l[k];
        copie.v = x.clients ? l.debit - l.credit : l.credit - l.debit;
        copie.type = typeDe(l.journal);
        copie.journalIncertain = !x.journaux[l.journal] && incertain[l.journal] !== false;
        copie.partiel = !!l.lettrage && /[a-z]/.test(l.lettrage) && !/[A-Z]/.test(l.lettrage);
        copie.lettre = !!l.lettrage && !copie.partiel;
        copie.dateRef = l.dateFacture || l.date;
        return copie;
      });
      var avant = lignes.filter(function (l) { return rang(l.date) <= fin; });
      var apres = lignes.filter(function (l) { return rang(l.date) > fin; });
      // Report, et lignes écartées d'une édition (montants sans le détail des écritures) : compris dans
      // le solde du compte, qui est ainsi le dernier solde imprimé.
      f.report = f.ecarte = 0;
      f.enTete = compte.enTete || [];
      f.soldeIncertain = false;
      (compte.sansDetail || []).forEach(function (s) {
        if (s.date && rang(s.date) > fin) return;
        f[s.report ? "report" : "ecarte"] += s.montant;
        f.soldeIncertain = s.incertain;
      });
      f.solde = avant.reduce(function (t, l) { return t + l.debit - l.credit; }, f.report + f.ecarte);
      // Lettrage qui ne s'équilibre pas : ni sur toutes les lignes du compte, ni sur celles d'avant la date
      // d'analyse. Le compte n'est alors pas dit soldé : l'écart est signalé, à justifier au cabinet.
      f.ecartsLettrage = [];
      var totaux = {};
      lignes.forEach(function (l) {
        if (!l.lettre) return;
        var t = totaux[l.lettrage] = totaux[l.lettrage] || { lettrage: l.lettrage, montant: 0, avant: 0, nb: 0 };
        t.montant += l.debit - l.credit; t.nb++;
        if (rang(l.date) <= fin) t.avant += l.debit - l.credit;
      });
      Object.keys(totaux).forEach(function (k) {
        var t = totaux[k];
        if (Math.abs(t.montant) > x.tolerance && Math.abs(t.avant) > x.tolerance) f.ecartsLettrage.push({ lettrage: t.lettrage, montant: t.montant, nb: t.nb });
      });
      // Groupes lettrés après la date d'analyse : les lignes d'avant étaient ouvertes à cette date,
      // réglées ensuite par une ligne postérieure.
      var groupes = {};
      apres.forEach(function (l) { if (l.lettre) groupes[l.lettrage] = groupes[l.lettrage] && rang(groupes[l.lettrage]) > rang(l.date) ? groupes[l.lettrage] : l.date; });
      // Une lettre peut resservir : les lignes d'un groupe déjà soldé à une date antérieure ou égale
      // à la date d'analyse le restent. Le total de la lettre est suivi ligne à ligne, dans l'ordre du
      // grand livre ; soldees : lignes jusqu'à la dernière qui ramène ce total à zéro.
      var soldees = [], parLettre = {};
      avant.forEach(function (l) { if (l.lettre && groupes[l.lettrage]) (parLettre[l.lettrage] = parLettre[l.lettrage] || []).push(l); });
      Object.keys(parLettre).forEach(function (lettre) {
        var cumul = 0, nb = 0;
        var liste = parLettre[lettre].sort(function (a, b) { return rang(a.date) - rang(b.date) || a.ordre - b.ordre; });
        liste.forEach(function (l, k) { cumul += l.v; if (cumul === 0) nb = k + 1; });
        soldees = soldees.concat(liste.slice(0, nb));
      });
      avant.forEach(function (l) {
        if (!l.lettre) f.ouvertes.push(l);
        else if (groupes[l.lettrage] && soldees.indexOf(l) === -1) { l.regleApres = groupes[l.lettrage]; f.ouvertes.push(l); }
      });
      f.ouvertes.forEach(function (l) { l.nature = nature(l, l.type); l.ancienne = l.nature === "facture" && rang(l.dateRef) < limiteRetard;
                                        l.litige = l.nature === "facture" && rang(l.dateRef) < limiteLitige; });
      f.apres = apres;
      f.avant = avant;
      f.od = f.ouvertes.some(function (l) { return l.type === "od"; });
      f.an = f.ouvertes.some(function (l) { return l.type === "an"; });
      f.partiel = f.ouvertes.some(function (l) { return l.partiel; });
      return f;
    }).filter(function (f) { return f.ouvertes.length > 0 || f.ecartsLettrage.length > 0 || f.soldeIncertain || f.enTete.length > 0 || f.solde !== 0 && (f.report !== 0 || f.ecarte !== 0); });

    // Comptes soldés mais non lettrés : groupes de pièces à lettrer parmi les lignes « restent » d'un
    // compte, sans question au client. Les paiements d'un rapprochement rejeté par le collaborateur
    // n'y entrent pas. Renvoie [{ lignes, motif }].
    var groupesInternes = function (f, restent) {
      var groupes = [], rejetes = (f.rejetes || []).map(function (r) { return r.reglement; });
      var lettrables = function (l) { return rejetes.indexOf(l) === -1; };
      //   * plusieurs paiements, postérieurs à la facture, qui la soldent exactement (une seule combinaison) ;
      restent.filter(function (l) { return l.nature === "facture"; }).sort(function (a, b) { return rang(a.dateRef) - rang(b.dateRef) || a.ordre - b.ordre; }).forEach(function (fac) {
        if (restent.indexOf(fac) === -1) return;
        var paiements = restent.filter(function (l) { return l.nature === "reglement" && lettrables(l) && rang(l.date) >= rang(fac.dateRef); });
        if (paiements.length < 2) return;
        var res = cherche(f, paiements, -fac.v);
        if (res.trouvees.length !== 1 || res.arret || res.trouvees[0].lignes.length < 2) return;
        var groupe = [fac].concat(res.trouvees[0].lignes).sort(function (a, b) { return a.ordre - b.ordre; });
        groupes.push({ lignes: groupe, motif: "facture soldée par plusieurs paiements" });
        restent = restent.filter(function (l) { return groupe.indexOf(l) === -1; });
      });
      //   * pièces restantes qui se soldent entre elles (solde nul, au moins un débit et un crédit).
      var total = restent.reduce(function (t, l) { return t + l.v; }, 0);
      if (restent.length >= 2 && Math.abs(total) <= x.tolerance && restent.every(lettrables) &&
          restent.some(function (l) { return l.v > 0; }) && restent.some(function (l) { return l.v < 0; }))
        groupes.push({ lignes: restent.slice(), motif: "pièces qui se soldent entre elles" });
      return groupes;
    };

    // Recherche d'un paiement, refaite seulement quand les pièces libres ont changé de façon utile : elles
    // ne font que diminuer d'un tour à l'autre, une recherche sans résultat le reste donc.
    var rejuge = function (f, memo, p, libres) {
      var m = memo.filter(function (o) { return o.p === p; })[0];
      if (!m) memo.push(m = { p: p });
      var complete = m.res && m.res.arret !== "essais" && m.res.arret !== "budget";
      if (m.res && (m.nb === libres.length || complete && m.res.trouvees.every(function (t) { return t.lignes.every(function (l) { return libres.indexOf(l) !== -1; }); }))) return m.res;
      m.nb = libres.length;
      return (m.res = cherche(f, libres, -p.v));
    };

    // Vrai si, sans « lignes », l'un des « paiements » du compte perdrait sa dernière combinaison
    // possible parmi les pièces « libres » : ces lignes lui restent alors réservées.
    var prive = function (f, memo, paiements, libres, lignes) {
      var garde = function (l) { return lignes.indexOf(l) === -1; };
      return paiements.some(function (p) {
        var possibles = libres.filter(function (l) { return rang(l.dateRef) <= rang(p.date); });
        if (possibles.every(garde)) return false;
        var trouvees = rejuge(f, memo, p, possibles).trouvees;
        if (!trouvees.length || trouvees.some(function (t) { return t.lignes.every(garde); })) return false;
        return !cherche(f, possibles.filter(garde), -p.v).trouvees.length;
      });
    };

    // Lettrage automatique : chaque règlement ouvert est rapproché des factures et avoirs ouverts
    // du compte dont le total le solde, quand une seule combinaison convient.
    //   * Dates : seules les pièces datées au plus tard du jour du paiement sont candidates (un
    //     paiement ne règle pas une facture postérieure ; un acompte n'est pas rapproché).
    //   * Ordre : par tours. À chaque tour, chaque paiement restant cherche ses combinaisons parmi
    //     les pièces encore libres ; ceux qui n'en ont qu'une, sans partager de pièce avec un autre,
    //     sont retenus et prennent leurs pièces ; les autres sont rejugés au tour suivant. Un
    //     paiement ancien ne prend plus les factures qu'un paiement plus récent soldait exactement.
    //   * Paiements postérieurs à la date d'analyse, non lettrés : ils passent après ceux d'avant, et
    //     jamais sur une facture que les paiements d'avant soldent déjà, ni sur la dernière que l'un
    //     d'eux peut solder, même si plusieurs se la disputent. Mêmes tours ; quand tous se
    //     disputent les mêmes pièces, le plus ancien les prend. Leurs pièces sont « réglées après »
    //     (l.regleApres), et les paiements d'avant restés ambigus sont alors rejugés.
    var enAttente = [];
    fiches.forEach(function (f, rangFiche) {
      var pris = [], memo = [];
      var chrono = function (a, b) { return rang(a.date) - rang(b.date) || a.ordre - b.ordre; };
      var restants = f.ouvertes.filter(function (l) { return !l.regleApres && l.nature === "reglement"; }).sort(chrono);
      var suivants = f.apres.filter(function (l) { return !l.lettre && nature(l, l.type) === "reglement"; })
        .sort(function (a, b) { return rang(a.date) - rang(b.date) || Math.abs(a.v) - Math.abs(b.v) || a.ordre - b.ordre; });
      var pieces = function () { return f.ouvertes.filter(function (l) { return !l.regleApres && (l.nature === "facture" || l.nature === "avoir" || l.nature === "an") && pris.indexOf(l) === -1; }); };
      // Paiements de la liste qui n'ont qu'une combinaison, chacun avec ses pièces et u.conflit.
      var uniquesDe = function (liste, memoire, libres) {
        var uniques = [];
        liste.forEach(function (p) {
          var res = rejuge(f, memoire, p, libres.filter(function (l) { return rang(l.dateRef) <= rang(p.date); }));
          if (res.trouvees.length === 1 && !res.arret) uniques.push({ p: p, lignes: res.trouvees[0].lignes });
        });
        uniques.forEach(function (u) {
          u.conflit = uniques.some(function (w) { return w !== u && w.lignes.some(function (l) { return u.lignes.indexOf(l) !== -1; }); });
        });
        return uniques;
      };
      var lettreAvant = function () {
        var avance = true;
        while (avance && restants.length) {
          avance = false;
          uniquesDe(restants, memo, pieces()).filter(function (u) { return !u.conflit; }).forEach(function (u) {
            var cle = cleRapprochement(f.numero, u.p);
            var r = { cle: cle, reglement: u.p, lignes: u.lignes.slice().sort(function (a, b) { return a.ordre - b.ordre; }), rejete: !!x.rejets[cle], valide: !!x.valides[cle] };
            restants.splice(restants.indexOf(u.p), 1);
            avance = true;
            if (r.rejete) { f.rejetes = (f.rejetes || []).concat([r]); return; }
            pris = pris.concat(r.lignes, [r.reglement]);
            f.rapprochements.push(r);
          });
        }
      };
      var lettreApres = function () {
        var reserves = [], memoire = [], avance = true, faits = 0;
        groupesInternes(f, f.ouvertes.filter(function (l) { return !l.regleApres && pris.indexOf(l) === -1; }))
          .forEach(function (g) { reserves = reserves.concat(g.lignes); });
        while (avance && suivants.length) {
          // Pièces de la seule combinaison d'un paiement d'avant : hors du choix des suivants.
          restants.forEach(function (p) {
            var res = rejuge(f, memo, p, pieces().filter(function (l) { return rang(l.dateRef) <= rang(p.date); }));
            if (res.trouvees.length === 1 && !res.arret) reserves = reserves.concat(res.trouvees[0].lignes);
          });
          var permis = function (u) { return !prive(f, memo, restants, pieces(), u.lignes); };
          var uniques = uniquesDe(suivants, memoire, pieces().filter(function (l) { return reserves.indexOf(l) === -1; })).filter(permis);
          var retenus = uniques.filter(function (u) { return !u.conflit; });
          if (!retenus.length) retenus = uniques.slice(0, 1);
          avance = false;
          retenus.forEach(function (u) {
            // Les pièces prises à l'instant par un autre peuvent rendre celles-ci indispensables.
            if (avance && !permis(u)) return;
            avance = true;
            u.lignes.forEach(function (l) { l.regleApres = u.p.date; });
            suivants.splice(suivants.indexOf(u.p), 1);
            faits++;
          });
        }
        return faits;
      };
      // Facture soldée exactement par plusieurs paiements et avoirs postérieurs à la date d'analyse : elle est
      // « réglée après » si une seule combinaison convient. Rien n'est conclu si un paiement d'avant ou un autre
      // choix convient aussi, si une autre facture ouverte réclame l'un de ces paiements, si l'un d'eux règle
      // exactement d'autres pièces (une facture postérieure, par exemple), ou si la recherche est interrompue.
      var avoirsApres = f.apres.filter(function (l) { return !l.lettre && nature(l, l.type) === "avoir"; });
      var facturesApres = f.apres.filter(function (l) { return !l.lettre && (nature(l, l.type) === "facture" || nature(l, l.type) === "avoir"); });
      var reglePlusieurs = function () {
        var libres = pieces(), hors = [], choix = [], faits = 0;
        libres.filter(function (l) { return l.nature === "facture"; }).forEach(function (fac) {
          var candidats = suivants.concat(avoirsApres, restants).filter(function (l) { return !l.regle && rang(l.date) >= rang(fac.dateRef); });
          if (candidats.length < 2) return;
          var res = chercheApres(f, candidats, -fac.v);
          choix.push({ fac: fac, trouvees: res.trouvees, unique: res.trouvees.length === 1 && !res.arret, inconnue: !res.trouvees.length && !!res.arret });
        });
        choix = choix.filter(function (c) { return c.trouvees.length || c.inconnue; });
        if (choix.some(function (c) { return c.unique && c.trouvees[0].lignes.length > 1; }))
          groupesInternes(f, f.ouvertes.filter(function (l) { return !l.regleApres && pris.indexOf(l) === -1; })).forEach(function (g) { hors = hors.concat(g.lignes); });
        choix.forEach(function (c) {
          var lignes = c.unique ? c.trouvees[0].lignes : [];
          if (lignes.length < 2 || hors.indexOf(c.fac) !== -1) return;
          if (lignes.some(function (l) { return restants.indexOf(l) !== -1; }) || !lignes.some(function (l) { return suivants.indexOf(l) !== -1; })) return;
          if (choix.some(function (a) { return a !== c && (a.inconnue || a.trouvees.some(function (t) { return t.lignes.some(function (l) { return lignes.indexOf(l) !== -1; }); })); })) return;
          var ailleurs = libres.concat(facturesApres).filter(function (l) { return l !== c.fac && lignes.indexOf(l) === -1; });
          if (lignes.some(function (p) {
            var r = p.v < 0 && avoirsApres.indexOf(p) === -1 && chercheApres(f, ailleurs.filter(function (l) { return rang(l.dateRef) <= rang(p.date); }), -p.v);
            return r && (r.trouvees.length || r.arret);
          })) return;
          if (prive(f, memo, restants, pieces(), [c.fac])) return;
          c.fac.regleApres = lignes.reduce(function (d, l) { return rang(l.date) > rang(d) ? l.date : d; }, lignes[0].date);
          c.fac.reglePar = lignes.length;
          lignes.forEach(function (l) { l.regle = true; if (suivants.indexOf(l) !== -1) suivants.splice(suivants.indexOf(l), 1); });
          faits++;
        });
        return faits;
      };
      lettreAvant();
      var faits;
      do {
        faits = suivants.length && pieces().length ? lettreApres() : 0;
        if (suivants.length && pieces().length && !(faits && restants.length)) faits = reglePlusieurs();
        if (faits && restants.length) lettreAvant();
      } while (faits);
      f.rapprochements.sort(function (a, b) { return chrono(a.reglement, b.reglement); });
      enAttente[rangFiche] = restants;
    });

    // Recherche dans les autres comptes (facultative) : une facture restée seule face à un
    // règlement du même montant, seule ligne ouverte d'un autre compte. Une facture que les pièces
    // de son propre compte soldent déjà, ou la dernière qu'un paiement de ce compte peut solder, n'y
    // est pas proposée.
    if (reglages.autresComptes) {
      var seuls = [];
      fiches.forEach(function (g) {
        if (g.ouvertes.length === 1 && g.ouvertes[0].nature === "reglement" && !g.ouvertes[0].regleApres) seuls.push({ fiche: g, ligne: g.ouvertes[0] });
      });
      fiches.forEach(function (f, rangFiche) {
        var utilisees = [], internes = null, memo = [];
        f.rapprochements.forEach(function (r) { utilisees = utilisees.concat(r.lignes, [r.reglement]); });
        f.ouvertes.filter(function (l) { return l.nature === "facture" && !l.regleApres && utilisees.indexOf(l) === -1; }).forEach(function (fac) {
          var candidats = seuls.filter(function (s) { return s.fiche !== f && !s.pris && Math.abs(s.ligne.v + fac.v) <= x.tolerance && rang(fac.dateRef) <= rang(s.ligne.date); });
          if (candidats.length !== 1) return;
          if (!internes) {
            internes = [];
            groupesInternes(f, f.ouvertes.filter(function (l) { return !l.regleApres && utilisees.indexOf(l) === -1; }))
              .forEach(function (g) { internes = internes.concat(g.lignes); });
          }
          if (internes.indexOf(fac) !== -1) return;
          var libres = f.ouvertes.filter(function (l) { return !l.regleApres && (l.nature === "facture" || l.nature === "avoir" || l.nature === "an") && utilisees.indexOf(l) === -1; });
          if (prive(f, memo, enAttente[rangFiche], libres, [fac])) return;
          var s = candidats[0], cle = cleRapprochement(s.fiche.numero, s.ligne) + "|" + f.numero;
          var r = { cle: cle, reglement: s.ligne, lignes: [fac], autreCompte: { numero: s.fiche.numero, nom: s.fiche.nom }, rejete: !!x.rejets[cle] };
          if (r.rejete) { f.rejetes = (f.rejetes || []).concat([r]); return; }
          s.pris = true;
          f.rapprochements.push(r);
          s.fiche.rapprocheAilleurs = { numero: f.numero, nom: f.nom, cle: cle };
          utilisees.push(fac);
        });
      });
    }

    // Situations et question de chaque compte.
    fiches.forEach(function (f) {
      // Rapprochements validés par le collaborateur : leurs pièces sont à lettrer, sans question
      // (sauf un paiement enregistré sur un autre compte : c'est un reclassement, pas un lettrage).
      f.aLettrer = [];
      f.rapprochements.forEach(function (r) {
        r.valide = !!x.valides[r.cle];
        if (r.valide && !r.autreCompte) f.aLettrer.push({ lignes: r.lignes.concat([r.reglement]).sort(function (a, b) { return a.ordre - b.ordre; }), motif: "rapprochement validé" });
      });
      var dansRappro = [];
      f.rapprochements.forEach(function (r) { if (!aLettrerRappro(r)) dansRappro = dansRappro.concat(r.lignes, r.autreCompte ? [] : [r.reglement]); });
      var dejaLettrees = [];
      f.aLettrer.forEach(function (g) { dejaLettrees = dejaLettrees.concat(g.lignes); });
      var restent = f.ouvertes.filter(function (l) { return !l.regleApres && dansRappro.indexOf(l) === -1 && dejaLettrees.indexOf(l) === -1 && !(f.rapprocheAilleurs && l.nature === "reglement"); });
      // Comptes soldés mais non lettrés : pièces à lettrer, sans question au client.
      groupesInternes(f, restent).forEach(function (g) {
        f.aLettrer.push(g);
        restent = restent.filter(function (l) { return g.lignes.indexOf(l) === -1; });
      });
      f.aLettrer.forEach(function (g) { g.lignes.forEach(function (l) { l.aLettrer = true; }); });
      // Écritures internes (à nouveaux, OD) : jamais soumises au client, à justifier au cabinet.
      f.interne = restent.filter(interne);
      restent = restent.filter(function (l) { return !interne(l); });
      var doublons = chercheDoublons(f, restent);
      restent = restent.filter(function (l) { return doublons.indexOf(l) === -1; });
      f.doublons = doublons;
      var s = {
        doublons: doublons,
        F: restent.filter(function (l) { return l.nature === "facture"; }),
        A: restent.filter(function (l) { return l.nature === "avoir"; }),
        P: restent.filter(function (l) { return l.nature === "reglement"; }),
        R: restent.filter(function (l) { return l.nature === "remboursement"; })
      };
      s.anciennes = s.F.filter(function (l) { return l.ancienne; });
      // Factures mises en regard des paiements (question « Mixte ») : les anciennes, et les
      // récentes datées au plus tard du dernier paiement. Une facture plus récente que tous les
      // paiements ne peut pas être réglée par eux : elle reste « OK, moins de N mois ».
      var dernierP = s.P.reduce(function (m, l) { return Math.max(m, rang(l.date)); }, -Infinity);
      s.Fmixte = s.P.length ? s.F.filter(function (l) { return l.ancienne || rang(l.dateRef) <= dernierP; }) : [];
      s.recentes = s.F.filter(function (l) { return !l.ancienne && s.Fmixte.indexOf(l) === -1; });
      s.litige = s.F.filter(function (l) { return l.litige; });
      dansRappro.forEach(function (l) { l.visee = true; });
      SITUATIONS.forEach(function (sit) {
        var numero = x.clients ? sit.numero.clients : sit.numero.fournisseurs;
        if (!numero || !sit.teste(f, s, x)) return;
        sit.applique(f, x, s);
        f.situations.push({ numero: numero, nom: sit.nom.replace("{delai}", x.delai).replace("{seuil}", x.seuil) });
      });
      // Factures récentes, sans paiement en face : rien à demander, citées sur une ligne « OK ».
      var recentesOk = s.recentes;
      var reglees = f.ouvertes.filter(function (l) { return l.regleApres; });
      var motif = function (liste) {
        var plusVieille = liste.reduce(function (a, b) { return rang(a.dateRef) <= rang(b.dateRef) ? a : b; });
        return pluriel(liste.length, "facture") + (liste.length > 1 ? ", la plus ancienne du " : " du ") + dateFr(plusVieille.dateRef);
      };
      var complements = [];
      if (reglees.length) complements.push(pluriel(reglees.length, "pièce réglée", "pièces réglées") + " après le " + dateFr(x.date));
      if (f.rapprocheAilleurs) complements.push("paiement rapproché d'une facture du compte " + f.rapprocheAilleurs.numero);
      var nbLettrer = f.aLettrer.reduce(function (t, g) { return t + g.lignes.length; }, 0);
      if (nbLettrer) complements.push(pluriel(nbLettrer, "pièce à lettrer", "pièces à lettrer"));
      if (f.interne.length) f.interneTexte = "À justifier au cabinet, hors PDF client : " +
        pluriel(f.interne.length, "écriture interne", "écritures internes") + " (" +
        [f.interne.some(function (l) { return l.nature === "an"; }) ? "à nouveaux" : "", f.interne.some(function (l) { return l.nature === "od"; }) ? "opérations diverses" : ""].filter(Boolean).join(", ") + ")";
      var texteEcarts = f.ecartsLettrage.length ? (f.ecartsLettrage.length > 1 ? "lettrages qui ne s'équilibrent pas (" : "lettrage qui ne s'équilibre pas (") +
        f.ecartsLettrage.slice(0, 5).map(function (e) { return e.lettrage + " : écart de " + affiche(Math.abs(e.montant)) + " Euros " + (e.montant > 0 ? "débiteur" : "créditeur") + " sur " + pluriel(e.nb, "ligne"); }).join(" ; ") +
        (f.ecartsLettrage.length > 5 ? " ; et " + (f.ecartsLettrage.length - 5) + " autres" : "") + ")" : "";
      if (texteEcarts && f.ouvertes.length) f.interneTexte = f.interneTexte ? f.interneTexte + " ; " + texteEcarts : "À justifier au cabinet, hors PDF client : " + texteEcarts;
      if (!f.ouvertes.length) {
        // Solde sans aucune ligne ouverte (report ou lignes écartées d'une édition), ou lettrage en écart : à justifier au cabinet.
        f.situations.unshift({ numero: x.clients ? 40 : 30, nom: texteEcarts ? "Lettrage à justifier" : "Écritures internes à justifier" });
        f.interneTexte = "À justifier au cabinet, hors PDF client : " + (texteEcarts ? texteEcarts : f.enTete.length ? "ligne sans date écartée en tête du compte" : f.solde ? "solde sans le détail des écritures" : "dernier solde illisible dans l'édition");
      } else if (!f.parties.length && (f.interne.length || texteEcarts)) {
        f.situations.unshift({ numero: x.clients ? 40 : 30, nom: f.interne.length ? "Écritures internes à justifier" : "Lettrage à justifier" });
        if (recentesOk.length || complements.length) f.okPartiel = "OK : " + (recentesOk.length ? motif(recentesOk) : "") + (complements.length ? (recentesOk.length ? " ; " : "") + complements.join(" ; ") : "");
      } else if (!f.parties.length) {
        f.ok = true;
        f.situations.unshift({ numero: x.clients ? 41 : 31, nom: "Compte OK" });
        f.motifOk = "OK" + (recentesOk.length ? " : " + motif(recentesOk) : "") + (complements.length ? (recentesOk.length ? " ; " : " : ") + complements.join(" ; ") : "");
      } else {
        if (recentesOk.length) f.okPartiel = "OK : " + motif(recentesOk) + " de moins de " + x.delai + " mois";
        if (complements.length) f.okPartiel = (f.okPartiel ? f.okPartiel + " ; " : "OK : ") + complements.join(" ; ");
      }
      f.question = f.parties.map(function (p) { return p.texte; }).join("\n\n");
      f.codes = f.parties.map(function (p) { return p.code; });
      f.situations.sort(function (a, b) { return a.numero - b.numero; });
    });

    var avecQuestion = fiches.filter(function (f) { return !f.ok; });
    return {
      fiches: fiches,
      recap: {
        comptes: lecture.comptes.length, ouverts: fiches.length, soldes: lecture.comptes.length - fiches.length,
        ok: fiches.length - avecQuestion.length, questions: avecQuestion.length,
        montant: avecQuestion.reduce(function (t, f) { return t + f.ouvertes.filter(function (l) { return l.visee; }).reduce(function (u, l) { return u + Math.abs(l.v); }, 0); }, 0)
      }
    };
  }

  var api = { centimes: centimes, affiche: affiche, lireDate: lireDate, dateFr: dateFr, datePoints: datePoints, moisAvant: moisAvant, rang: rang,
              lire: lire, lireEdition: lireEdition, lireTableau: lireTableau, lireJournaux: lireJournaux, journaux: journaux, devineJournal: devineJournal, TYPES_JOURNAL: TYPES_JOURNAL,
              analyser: analyser, question: question, nature: nature, referenceFacture: referenceFacture, referentiel: referentiel, SITUATIONS: SITUATIONS, cleRapprochement: cleRapprochement };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MoteurRevueTiers = api;
})(typeof window !== "undefined" ? window : this);
