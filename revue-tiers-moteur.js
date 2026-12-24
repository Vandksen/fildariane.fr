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
  // "1 234,56", "1.234,56", "1234.56", "(1 234,56)", "1 234,56-" -> centimes ; vide -> 0 ; sinon NaN.
  function centimes(txt) {
    var s = String(txt === undefined || txt === null ? "" : txt).replace(/[\s  €]/g, "").replace(/EUR$/i, "").replace(/[\u2212\u2013]/g, "-");
    if (s === "") return 0;
    var negatif = false;
    if (/^\(.*\)$/.test(s)) { negatif = true; s = s.slice(1, -1); }
    if (/-$/.test(s)) { negatif = true; s = s.slice(0, -1); }
    if (s.indexOf(",") !== -1 || /^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
    if (!/^-?\d*\.?\d*$/.test(s) || s === "." || s === "-" || s === "") return NaN;
    var c = Math.round(parseFloat(s) * 100);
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
  // au plus large, pour chaque rubrique :
  var TITRES_TABLEAU = {
    compte: [/^(compauxnum|compte auxiliaire|code auxiliaire|auxiliaire|code tiers|tiers)$/, /^(compte|n compte|no compte|numero compte|numero de compte|comptenum|code compte)$/],
    nom: [/^(compauxlib|nom|nom du tiers|intitule|intitule compte|intitule du compte|libelle compte|raison sociale)$/],
    date: [/^(date|date ecriture|ecrituredate|date comptable)$/],
    dateFacture: [/^(date facture|date piece|piecedate)$/],
    debit: [/^(debit|montant debit|debits?)$/],
    credit: [/^(credit|montant credit|credits?)$/],
    libelle: [/^(libelle|libelle ecriture|ecriturelib)$/],
    piece: [/^(n piece|no piece|num piece|numero piece|numero de piece|piece|pieceref|reference piece)$/],
    facture: [/^(n facture|no facture|numero facture|facture)$/],
    journal: [/^(code journal|journal|jnl|journalcode|code jnl)$/],
    type: [/^(type|type piece|type de piece)$/],
    lettrage: [/^(lettr|lettrage) definiti?f$/, /^(lettrage|lettre|let|ecriturelet|code lettrage)$/],
    provisoire: [/^(lettr|lettrage) provisoire$/]
  };
  function simplifie(t) {
    return String(t === null || t === undefined ? "" : t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ").trim();
  }
  // Place de chaque rubrique dans une ligne de titres, ou null si ce n'en est pas une.
  function titresTableau(ligne) {
    var noms = (ligne || []).map(simplifie), p = {};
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
    if (typeof v === "number") return Math.round(v * 100);
    return centimes(texteCellule(v));
  }
  function dateCellule(v) {
    if (typeof v === "number" && v > 20000 && v < 80000) {
      var d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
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

  // lignes : les lignes d'une feuille, chacune un tableau de cellules (tableur.js).
  // Renvoie { format: "tableau", comptes, ecartees }, comme lire().
  function lireTableau(lignes) {
    lignes = lignes || [];
    var p = null, debut = 0;
    for (var i = 0; i < Math.min(lignes.length, 30) && !p; i++) { p = titresTableau(lignes[i]); debut = i + 1; }
    if (!p) return { format: "tableau", comptes: [], ecartees: [], titresManquants: true };
    var comptes = [], parNumero = {}, ecartees = [], ordre = 0;
    var cell = function (c, cle) { return p[cle] === undefined ? null : c[p[cle]]; };
    var apercu = function (c) { return (c || []).map(texteCellule).filter(Boolean).join("  "); };
    for (i = debut; i < lignes.length; i++) {
      var c = lignes[i] || [];
      if (!c.some(function (x) { return texteCellule(x); })) continue;
      var numero = texteCellule(cell(c, "compte")).toUpperCase(), date = dateCellule(cell(c, "date"));
      var debit = montantCellule(cell(c, "debit")), credit = montantCellule(cell(c, "credit"));
      if (!date) { ecartees.push({ numero: i + 1, texte: apercu(c), motif: c.some(function (x) { return /^(total|sous total|cumul|solde|report)/.test(simplifie(x)); }) ? "total, report ou solde" : "ligne sans date d'écriture" }); continue; }
      if (isNaN(debit) || isNaN(credit)) { ecartees.push({ numero: i + 1, texte: apercu(c), motif: "débit ou crédit illisible" }); continue; }
      if (!debit && !credit) { ecartees.push({ numero: i + 1, texte: apercu(c), motif: "ligne sans montant" }); continue; }
      if (!numero) { ecartees.push({ numero: i + 1, texte: apercu(c), motif: "compte vide" }); continue; }
      var compte = parNumero[numero];
      if (!compte) { compte = parNumero[numero] = { numero: numero, nom: texteCellule(cell(c, "nom")), lignes: [] }; comptes.push(compte); }
      // Lettrage : le lettrage définitif seul compte ; un lettrage provisoire non validé laisse
      // la ligne ouverte. Le code provisoire (« 03B ») sert de clé au groupe, la lettre
      // définitive (« B ») pouvant revenir d'un groupe à l'autre.
      var definitif = texteCellule(cell(c, "lettrage")), provisoire = texteCellule(cell(c, "provisoire"));
      var type = texteCellule(cell(c, "type")).toUpperCase();
      // Débit et crédit sur la même ligne : seul le solde compte ; nul, la ligne n'apporte rien.
      var net = debit - credit;
      if (!net) { ecartees.push({ numero: i + 1, texte: apercu(c), motif: "ligne sans montant (débit égal au crédit)" }); continue; }
      compte.lignes.push({ date: date, dateFacture: dateCellule(cell(c, "dateFacture")), journal: texteCellule(cell(c, "journal")).toUpperCase(),
                           piece: texteCellule(cell(c, "piece")), facture: texteCellule(cell(c, "facture")), libelle: texteCellule(cell(c, "libelle")),
                           debit: net > 0 ? net : 0, credit: net < 0 ? -net : 0, lettrage: definitif ? (p.provisoire !== undefined && provisoire ? provisoire : definitif) : "",
                           typePiece: type, genre: genrePiece(type), ordre: ordre++, source: i + 1 });
    }
    return { format: "tableau", comptes: comptes, ecartees: ecartees };
  }

  // ---------- Édition PDF d'un grand livre (ACD « Edition des grands livres ») ----------
  // Texte copié d'un PDF, ou lu par lecteur.js : pas de tabulation, des colonnes devinées.
  // Chaque écriture commence par une date ; les lignes suivantes sans date (suite du libellé,
  // ou montants renvoyés à la ligne dans une copie brute) lui sont rattachées. Le montant et son
  // sens se déduisent de l'écart entre deux soldes cumulés (dernier nombre de l'écriture) : le
  // solde repart de zéro à chaque compte, mais pas sur la suite d'un compte à la page suivante.
  var NOMBRE_FR = "-?\\d{1,3}(?: \\d{3})*,\\d{2}";
  var FIN_SOLDE = new RegExp("(?:^|\\s)(" + NOMBRE_FR + ")\\s*$");
  var DEBUT_ECRITURE = /^(\d{2}\/\d{2}\/\d{4})\s+(.*)$/;
  // « Compte FDUPONT DUPONT SA », « Com pte 401000 Fournisseurs » (crénage du PDF), avec
  // « (Suite) » en fin de ligne sur les pages suivantes. Le code est en majuscules et chiffres.
  var ENTETE_EDITION = /^Com\s?pte\s*(?:n[°o]\s*)?:?\s*([A-Z0-9][A-Z0-9._\/-]*(?:\s+[A-Z0-9][A-Z0-9._\/-]*)*)\s*$/;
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
    var ecarte = function (i, texte, motif) { ecartees.push({ numero: i + 1, texte: texte.replace(/\s+/g, " ").trim(), motif: motif }); };
    var ferme = function () { if (ouverte) { brutes.push(ouverte); ouverte = null; } };
    lignesTexte.forEach(function (brut, i) {
      var ligne = brut.replace(/[\u00a0\u202f]/g, " ").replace(/\s+$/, "");
      var t = ligne.trim();
      if (!t) return;
      var d = DEBUT_ECRITURE.exec(t);
      if (d && lireDate(d[1])) {
        ferme();
        ouverte = { compte: courant, lignes: [t], source: i + 1 };
        return;
      }
      var m = /^Com\s?pte\s+(.+)$/.exec(t);
      if (m) {
        ferme();
        var cn = codeEtNom(m[1]), entete = m[1].replace(/\s+/g, " ");
        // Suite d'un compte sur une nouvelle page : même code (en copie brute, le code peut
        // venir seul, sans « (Suite) »).
        if (courant && (cn.suite || entete === courant.numero || entete.indexOf(courant.numero + " ") === 0)) return;
        if (!ENTETE_EDITION.test("Compte " + cn.code)) { ecarte(i, t, "en-tête ou pied de page"); return; }
        courant = { numero: cn.code, nom: cn.nom, lignes: [] };
        comptes.push(courant);
        return;
      }
      if (/^total\b/i.test(t)) { ferme(); ecarte(i, t, "total, report ou solde"); return; }
      if (PIED_PAGE.test(t)) { ferme(); ecarte(i, t, "numéro de page"); return; }
      if (/^\(\s*suite\s*\)$/i.test(t)) { ferme(); return; }
      if (ouverte) { ouverte.lignes.push(t); return; }
      // Hors écriture : en-têtes de page et de colonnes, nom du compte répété, fin d'un total.
      ecarte(i, t, new RegExp("^" + NOMBRE_FR + "(\\s+" + NOMBRE_FR + ")*$").test(t) ? "total, report ou solde" : "en-tête ou pied de page");
    });
    ferme();

    // Codes journaux : le premier mot de forme « AC », « BQ », « 245 » après la pièce est
    // compté ; les codes qui reviennent le plus sont les journaux.
    var frequence = {};
    brutes.forEach(function (e) {
      var mots = DEBUT_ECRITURE.exec(e.lignes[0])[2].split(/\s+/).slice(1, 5);
      for (var p = 0; p < mots.length; p++) if (JOURNAL_CANDIDAT.test(mots[p])) { frequence[mots[p]] = (frequence[mots[p]] || 0) + 1; break; }
    });

    // Montant, sens et lettrage de chaque écriture, d'après le solde cumulé.
    var parCompte = [], sansCompte = null;
    brutes.forEach(function (e) {
      var texteSource = e.lignes.join(" ");
      if (!e.compte) {
        // Écritures avant tout en-tête de compte : un compte sans numéro, le même pour toutes.
        if (!sansCompte) { sansCompte = { numero: "", nom: "", lignes: [] }; comptes.unshift(sansCompte); }
        e.compte = sansCompte;
      }
      // Premier solde d'un compte ouvert par son en-tête : le compte part de zéro. Sans
      // en-tête (copie qui commence en cours de compte), la première écriture est inconnue.
      var avant = "soldeLu" in e.compte ? e.compte.soldeLu : (e.compte.numero ? 0 : undefined);
      // Ligne des montants : en mise en page, la ligne datée ; en copie brute, les montants
      // arrivent après la suite du libellé, donc à la fin du tout. Les deux lectures sont
      // essayées : la bonne est celle où le montant (écart de soldes) précède le solde.
      var essais = [{ corps: e.lignes.join(" "), suite: "" }];
      if (e.lignes.length > 1) essais[FIN_SOLDE.test(e.lignes[e.lignes.length - 1]) ? "push" : "unshift"]({ corps: e.lignes[0], suite: e.lignes.slice(1).join(" ") });
      var lu = null;
      essais.forEach(function (x) {
        if (lu && lu.r) return;
        var corps = x.corps.replace(/\s+/g, " "), s = FIN_SOLDE.exec(corps);
        if (!s) return;
        var solde = centimes(s[1]), ecart = avant === undefined ? NaN : solde - avant;
        corps = corps.slice(0, s.index).replace(/^\S+\s+/, "");
        // Montant écrit juste avant le solde, avec le lettrage après un débit ou avant un crédit.
        var r = null;
        if (ecart) {
          var motif = affiche(Math.abs(ecart)).replace(/ /g, " ?");
          r = ecart > 0 ? new RegExp("(?:^|\\s)" + motif + "(?:\\s+([A-Za-z]{1,3}))?\\s*$").exec(corps)
                        : new RegExp("(?:(?:^|\\s)([A-Za-z]{1,3}))?(?:^|\\s)" + motif + "\\s*$").exec(corps);
        }
        if (!lu || r) lu = { solde: solde, ecart: ecart, r: r, corps: r ? corps.slice(0, r.index) : corps, suite: x.suite, lettrage: r ? r[1] || "" : "" };
      });
      if (!lu) { ecarte(e.source - 1, texteSource, "solde cumulé illisible"); return; }
      e.compte.soldeLu = lu.solde;
      if (avant === undefined) { ecarte(e.source - 1, texteSource, "solde précédent inconnu : copier le compte depuis son début"); return; }
      var ecart = lu.ecart, lettrage = lu.lettrage, corps = lu.corps, suiteLibelle = lu.suite;
      if (!ecart) { ecarte(e.source - 1, texteSource, "ligne sans montant"); return; }
      // Pièce puis journal : le journal est le mot, parmi les cinq premiers, le plus fréquent
      // (le premier quand la pièce est vide).
      var mots = corps.trim().split(/\s+/), j = -1, meilleur = 0;
      for (var p = 0; p < Math.min(5, mots.length); p++) {
        if (JOURNAL_CANDIDAT.test(mots[p]) && (frequence[mots[p]] || 0) > meilleur) { meilleur = frequence[mots[p]]; j = p; }
      }
      // Code vu une seule fois : retenu s'il a la forme d'un journal connu (« RAN », « BQ2 »).
      if (meilleur < 2 && !(j !== -1 && devineJournal(mots[j]).devine)) j = -1;
      var ligne = { date: lireDate(DEBUT_ECRITURE.exec(e.lignes[0])[1]), dateFacture: null,
                    journal: j === -1 ? "" : mots[j], piece: j === -1 ? mots[0] || "" : mots.slice(0, j).join(" "), facture: "",
                    libelle: (j === -1 ? mots.slice(1) : mots.slice(j + 1)).join(" "), suite: suiteLibelle,
                    debit: ecart > 0 ? ecart : 0, credit: ecart < 0 ? -ecart : 0, lettrage: lettrage, ordre: ordre++, source: e.source };
      e.compte.lignes.push(ligne);
      if (parCompte.indexOf(e.compte) === -1) parCompte.push(e.compte);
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
    comptes.forEach(function (c) { delete c.soldeLu; });
    return { format: "edition", comptes: comptes.filter(function (c) { return c.lignes.length || c.numero; }), ecartees: ecartees };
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
    if (/^(EX|AX|CL)$/.test(sorte) || /\b(operations diverses|od|paie|tva|extourner|extra comptables?)\b/.test(lib)) return "od";
    if (/\b(achats?|frais generaux|fournisseurs?|immobilisations?)\b/.test(lib)) return "achats";
    if (/\bventes?\b/.test(lib)) return "ventes";
    var d = devineJournal(code);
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
  //   autresComptes: false, rejets: { cle: true } (rapprochements rejetés par le collaborateur),
  //   valides: { cle: true } (rapprochements validés : leurs pièces sont « à lettrer », sans question) }.
  // Renvoie { fiches: [...], recap } ; une fiche par compte qui a des lignes ouvertes à la date
  // d'analyse, dans l'ordre du grand livre :
  //   { numero, nom, solde, ouvertes: [lignes], situations: [{ numero, nom }], ok (pas de question),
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
    var limiteRetard = rang(moisAvant(x.date, x.delai)), limiteLitige = rang(moisAvant(x.date, x.seuil)), fin = rang(x.date);
    var propose = {}, incertain = {};
    journaux(lecture, reglages.referentiel).forEach(function (j) { propose[j.code] = j.type; incertain[j.code] = !j.devine && (!j.source || (j.source === "colonne Type" && j.type === "od")); });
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
      avant.forEach(function (l) { f.solde += l.debit - l.credit; });
      // Groupes lettrés après la date d'analyse : les lignes d'avant étaient ouvertes à cette date,
      // réglées ensuite par une ligne postérieure.
      var groupes = {};
      apres.forEach(function (l) { if (l.lettre) groupes[l.lettrage] = groupes[l.lettrage] && rang(groupes[l.lettrage]) > rang(l.date) ? groupes[l.lettrage] : l.date; });
      avant.forEach(function (l) {
        if (!l.lettre) f.ouvertes.push(l);
        else if (groupes[l.lettrage]) { l.regleApres = groupes[l.lettrage]; f.ouvertes.push(l); }
      });
      f.ouvertes.forEach(function (l) { l.nature = nature(l, l.type); l.ancienne = l.nature === "facture" && rang(l.dateRef) < limiteRetard;
                                        l.litige = l.nature === "facture" && rang(l.dateRef) < limiteLitige; });
      // Règlements postérieurs non lettrés : s'ils soldent exactement une facture ouverte (une
      // seule possibilité), la facture est réglée après la clôture.
      apres.filter(function (l) { return !l.lettre && nature(l, l.type) === "reglement"; }).forEach(function (r) {
        var libres = f.ouvertes.filter(function (l) { return !l.regleApres && (l.nature === "facture" || l.nature === "avoir" || l.nature === "an"); });
        var res = cherche(f, libres, -r.v);
        if (res.trouvees.length === 1 && !res.arret) res.trouvees[0].lignes.forEach(function (l) { l.regleApres = r.date; });
      });
      f.apres = apres;
      f.avant = avant;
      f.od = f.ouvertes.some(function (l) { return l.type === "od"; });
      f.an = f.ouvertes.some(function (l) { return l.type === "an"; });
      f.partiel = f.ouvertes.some(function (l) { return l.partiel; });
      return f;
    }).filter(function (f) { return f.ouvertes.length > 0; });

    // Lettrage automatique : chaque règlement ouvert est rapproché des factures et avoirs ouverts
    // du compte dont le total le solde, quand une seule combinaison convient.
    //   * Dates : seules les pièces datées au plus tard du jour du paiement sont candidates (un
    //     paiement ne règle pas une facture postérieure ; un acompte n'est pas rapproché).
    //   * Ordre : par tours. À chaque tour, chaque paiement restant cherche ses combinaisons parmi
    //     les pièces encore libres ; ceux qui n'en ont qu'une, sans partager de pièce avec un autre,
    //     sont retenus et prennent leurs pièces ; les autres sont rejugés au tour suivant. Un
    //     paiement ancien ne prend plus les factures qu'un paiement plus récent soldait exactement.
    fiches.forEach(function (f) {
      var pris = [];
      var restants = f.ouvertes.filter(function (l) { return !l.regleApres && l.nature === "reglement"; })
        .sort(function (a, b) { return rang(a.date) - rang(b.date) || a.ordre - b.ordre; });
      var avance = true;
      while (avance && restants.length) {
        avance = false;
        var uniques = [];
        restants.forEach(function (p) {
          var libres = f.ouvertes.filter(function (l) { return !l.regleApres && (l.nature === "facture" || l.nature === "avoir" || l.nature === "an") && pris.indexOf(l) === -1 && rang(l.dateRef) <= rang(p.date); });
          var res = cherche(f, libres, -p.v);
          if (res.trouvees.length === 1 && !res.arret) uniques.push({ p: p, lignes: res.trouvees[0].lignes });
        });
        uniques.forEach(function (u) {
          u.conflit = uniques.some(function (w) { return w !== u && w.lignes.some(function (l) { return u.lignes.indexOf(l) !== -1; }); });
        });
        uniques.filter(function (u) { return !u.conflit; }).forEach(function (u) {
          var cle = cleRapprochement(f.numero, u.p);
          var r = { cle: cle, reglement: u.p, lignes: u.lignes.slice().sort(function (a, b) { return a.ordre - b.ordre; }), rejete: !!x.rejets[cle], valide: !!x.valides[cle] };
          restants.splice(restants.indexOf(u.p), 1);
          avance = true;
          if (r.rejete) { f.rejetes = (f.rejetes || []).concat([r]); return; }
          pris = pris.concat(r.lignes);
          f.rapprochements.push(r);
        });
      }
      f.rapprochements.sort(function (a, b) { return rang(a.reglement.date) - rang(b.reglement.date) || a.reglement.ordre - b.reglement.ordre; });
    });

    // Recherche dans les autres comptes (facultative) : une facture restée seule face à un
    // règlement du même montant, seule ligne ouverte d'un autre compte.
    if (reglages.autresComptes) {
      var seuls = [];
      fiches.forEach(function (g) {
        if (g.ouvertes.length === 1 && g.ouvertes[0].nature === "reglement" && !g.ouvertes[0].regleApres) seuls.push({ fiche: g, ligne: g.ouvertes[0] });
      });
      fiches.forEach(function (f) {
        var utilisees = [];
        f.rapprochements.forEach(function (r) { utilisees = utilisees.concat(r.lignes, [r.reglement]); });
        f.ouvertes.filter(function (l) { return l.nature === "facture" && !l.regleApres && utilisees.indexOf(l) === -1; }).forEach(function (fac) {
          var candidats = seuls.filter(function (s) { return s.fiche !== f && !s.pris && Math.abs(s.ligne.v + fac.v) <= x.tolerance && rang(fac.dateRef) <= rang(s.ligne.date); });
          if (candidats.length !== 1) return;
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
      // Comptes soldés mais non lettrés : pièces à lettrer, sans question au client. Les paiements
      // d'un rapprochement rejeté par le collaborateur n'y entrent pas.
      var rejetes = (f.rejetes || []).map(function (r) { return r.reglement; });
      var lettrables = function (l) { return rejetes.indexOf(l) === -1; };
      //   * plusieurs paiements, postérieurs à la facture, qui la soldent exactement (une seule combinaison) ;
      restent.filter(function (l) { return l.nature === "facture"; }).sort(function (a, b) { return rang(a.dateRef) - rang(b.dateRef) || a.ordre - b.ordre; }).forEach(function (fac) {
        if (restent.indexOf(fac) === -1) return;
        var paiements = restent.filter(function (l) { return l.nature === "reglement" && lettrables(l) && rang(l.date) >= rang(fac.dateRef); });
        if (paiements.length < 2) return;
        var res = cherche(f, paiements, -fac.v);
        if (res.trouvees.length !== 1 || res.arret || res.trouvees[0].lignes.length < 2) return;
        var groupe = [fac].concat(res.trouvees[0].lignes).sort(function (a, b) { return a.ordre - b.ordre; });
        f.aLettrer.push({ lignes: groupe, motif: "facture soldée par plusieurs paiements" });
        restent = restent.filter(function (l) { return groupe.indexOf(l) === -1; });
      });
      //   * pièces restantes qui se soldent entre elles (solde nul, au moins un débit et un crédit).
      var total = restent.reduce(function (t, l) { return t + l.v; }, 0);
      if (restent.length >= 2 && Math.abs(total) <= x.tolerance && restent.every(lettrables) &&
          restent.some(function (l) { return l.v > 0; }) && restent.some(function (l) { return l.v < 0; })) {
        f.aLettrer.push({ lignes: restent.slice(), motif: "pièces qui se soldent entre elles" });
        restent = [];
      }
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
      if (!f.parties.length && f.interne.length) {
        f.situations.unshift({ numero: x.clients ? 40 : 30, nom: "Écritures internes à justifier" });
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
