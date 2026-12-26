/* Le Fil d’Ariane — moteur de l'outil « Cotisations Urssaf ».

   1. lire(lignes) : lit le courrier Urssaf « calendrier de paiement de vos cotisations définitives
      N-1 et provisionnelles N », remis en lignes par lecteur.js. Deux présentations :
      - artistes-auteurs : montant dû par nature dans chaque tableau, total des provisionnels N-1
        déjà appelés, calendrier en trois colonnes (provisionnel N, régularisation N-1, reste) ;
      - travailleurs indépendants (TNS) : tableau définitif en trois colonnes (définitif, déjà
        appelé, régularisation), ligne unique CSG/CRDS à 9,70 %, CSG déductible annoncée, calendrier
        en deux parties (échéances déjà appelées d'un seul montant, échéances à venir détaillées).
   2. ventiler(donnees, options) : charges N-1 et N par ligne d'écriture, CSG coupée entre part
      déductible et part non déductible, avec le calcul posé de chaque montant.
   3. ecritures(ventilation, options) : charges par nature au débit, compte Urssaf au crédit
      échéance par échéance (pour le lettrage avec la banque).

   Logique des montants. Le calendrier d'une année N regroupe tout ce qui est payé en N :
   provisionnel N, régularisation N-1 et, quand l'activité a démarré tard ou que l'appel a été
   recalculé, une partie des provisionnels N-1 encore appelés en N. Les charges passées sont donc
   égales au total du calendrier :
     charges N   = provisionnel N, par nature ;
     charges N-1 = régularisation N-1 par nature + provisionnels N-1 appelés dans le calendrier,
                   répartis au prorata des provisionnels N-1 déjà appelés de chaque nature
                   (s'ils sont en moins, au prorata des régularisations positives).

   Montants en centimes. Le moteur tourne dans le navigateur (window.MoteurUrssaf) et sous Node
   (scripts/controle-urssaf.js). */
(function (racine) {
  "use strict";

  // ---------- Natures de cotisations ----------
  // Ordre d'affichage. « groupe » : ligne d'écriture qui reçoit la nature.
  var NATURES = [
    { code: "vieillesse", nom: "Retraite de base", groupe: "retraite", motif: /vieillesse\s+plafonn|retraite\s+de\s+base|assurance\s+vieillesse(?!\s+d[ée]plafonn)/i },
    { code: "vieillesseDeplaf", nom: "Vieillesse déplafonnée", groupe: "retraite", motif: /vieillesse\s+d[ée]plafonn/i },
    { code: "complementaire", nom: "Retraite complémentaire", groupe: "retraite", motif: /retraite\s+compl[ée]mentaire/i },
    { code: "invalidite", nom: "Invalidité-décès", groupe: "retraite", motif: /invalidit[ée]/i },
    { code: "maladie", nom: "Maladie", groupe: "maladie", motif: /maladie/i },
    { code: "ij", nom: "Indemnités journalières", groupe: "maladie", motif: /indemnit[ée]s\s+journali[èe]res/i },
    { code: "famille", nom: "Allocations familiales", groupe: "famille", motif: /allocations?\s+familiales/i },
    { code: "csg", nom: "CSG", groupe: "csg", motif: /contribution\s+sociale\s+g[ée]n[ée]ralis[ée]e|\bcsg\b/i },
    { code: "crds", nom: "CRDS", groupe: "csgNd", motif: /remboursement\s+de\s+la\s+dette|\bcrds\b/i },
    { code: "cfp", nom: "Formation professionnelle", groupe: "cfp", motif: /formation\s+professionnelle|\bcfp\b/i },
    { code: "curps", nom: "CURPS", groupe: "curps", motif: /\bc?urps\b|unions?\s+r[ée]gionales/i }
  ];
  // Lignes d'écriture, dans l'ordre. compte : compte proposé par défaut (plan de comptes du site).
  var GROUPES = [
    { code: "retraite", nom: "Retraite", compte: "646200" },
    { code: "maladie", nom: "Maladie", compte: "646100" },
    { code: "famille", nom: "Allocations familiales", compte: "646100" },
    { code: "csgDed", nom: "Csg déductible", compte: "637810" },
    { code: "csgNd", nom: "Csg-Crds non déductible", compte: "637830" },
    { code: "cfp", nom: "Cfp", compte: "633300" },
    { code: "curps", nom: "Curps", compte: "646100" }
  ];
  var MOIS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];

  function sansAccent(t) { return String(t).normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function propre(t) { return String(t).replace(/[  ]/g, " "); }
  function deux(n) { return (n < 10 ? "0" : "") + n; }
  function somme(o) { return Object.keys(o || {}).reduce(function (t, k) { return t + (o[k] || 0); }, 0); }
  function valeurs(o) { return Object.keys(o || {}).map(function (k) { return o[k]; }); }
  // Courrier en euros ronds : les répartitions restent en euros ronds.
  function unite(liste) { return liste.every(function (v) { return !v || v % 100 === 0; }) ? 100 : 1; }

  // « 71 141 € », « - 504 € », « -473 € », « 0€ », « 1 234,56 € » -> centimes.
  var MONTANT = "(-\\s?)?(\\d{1,3}(?:[ .]\\d{3})+(?:,\\d{1,2})?|\\d+(?:,\\d{1,2})?)\\s?€";
  function valeur(m) { var v = Math.round(parseFloat(m[2].replace(/[ .]/g, "").replace(",", ".")) * 100); return m[1] ? -v : v; }
  function euros(ligne) {
    var r = [], m, re = new RegExp(MONTANT, "g");
    while ((m = re.exec(ligne))) r.push(valeur(m));
    return r;
  }
  // Montants d'une ligne du calendrier, « - » valant une case vide. Suivi d'un seul espace, le tiret peut
  // aussi être le signe du montant (« - 1 504 € ») : il n'est une case vide que si les trois colonnes
  // tombent alors juste (provisionnel N + régularisation N-1 = reste à payer).
  function cellulesCalendrier(texte) {
    function lues(vide) {
      var r = [], c, re = new RegExp(MONTANT + "|(?:^|\\s)[-–—](?=" + vide + "|$)", "g");
      while ((c = re.exec(texte))) r.push(c[2] ? valeur(c) : 0);
      return r;
    }
    var r = lues("\\s");
    return r.length === 3 && r[0] + r[1] === r[2] ? r : lues("\\s{2}");
  }
  // Taux de CSG de la ligne : 9,2 (CSG seule) ou 9,7 (CSG et CRDS réunies), ou null. Sur un scan, la
  // virgule peut manquer ou devenir un point : « 970% », « 97 % » et « 9.70 % » valent 9,7.
  function tauxCsgLu(ligne) {
    var m = /(?:^|[^\d.,])9\s?[.,]?\s?([27])0?\s?%/.exec(ligne);
    return m ? (m[1] === "7" ? 9.7 : 9.2) : null;
  }
  function nature(ligne) {
    for (var i = 0; i < NATURES.length; i++) if (NATURES[i].motif.test(ligne)) return NATURES[i];
    return null;
  }

  // Date du courrier dans une ligne sans accent, en minuscules : en lettres (« ler » pour « 1er » sur
  // un scan) ou en chiffres (01/10/2026, 01.10.2026). Seulement en fin de mention « Strasbourg, le 1er octobre
  // 2026 », « Le 1er octobre 2026 » ou « Date : 1er octobre 2026 » : « prélèvement effectué le 5 octobre
  // 2026 » ou « à payer avant le 05/02/2026 » n'est pas la date du courrier.
  function dateLue(s) {
    var m = /(?:(?:^|,\s*)le|\bdate\s*:)\s*(?:(\d{1,2})(?:er)?|[il|]er)\s+([a-z]+)\s+(\d{4})(?=\s*$|\s{2,})/.exec(s), r = null;
    if (m && MOIS.indexOf(m[2]) >= 0) r = { a: +m[3], m: MOIS.indexOf(m[2]) + 1, j: +(m[1] || 1) };
    else if ((m = /(?:(?:^|,\s*)le|\bdate\s*:)\s*(\d{1,2})([\/.])(\d{1,2})\2(\d{4})(?=\s*$|\s{2,})/.exec(s))) r = { a: +m[4], m: +m[3], j: +m[1] };
    return r && r.m >= 1 && r.m <= 12 && r.j >= 1 && r.j <= new Date(r.a, r.m, 0).getDate() ? r : null;
  }

  // ---------- Lecture du courrier ----------
  function lire(lignes) {
    var d = { modele: null, dateCourrier: null, anneeDef: null, anneeProv: null, compte: "",
              def: {}, appele: {}, prov: {}, tauxCsg: {}, csgDeductible: {},
              appeleTotal: null, totalDef: null, totalProv: null, echeances: [], alertes: [] };
    var section = null, zone = null, appeleParNature = false, ecartsCal = [];
    lignes.forEach(function (brute) {
      // Sur un scan, le bord gauche d'un tableau à cadres se lit « | » (ou un guillemet) devant la date ou le libellé.
      var l = propre(brute).replace(/^[\s|¦\[\]{}"“”]+/, ""), s = sansAccent(l).toLowerCase().trim(), m;
      if (!d.modele && /artiste-auteur/.test(s)) d.modele = "artistes";
      if (!d.modele && /travailleur independant/.test(s)) d.modele = "tns";
      if (!d.dateCourrier) d.dateCourrier = dateLue(s);
      if (!d.compte && (m = /n°\s*compte\s*:?\s*(\d[\d ]{5,}\d)/i.exec(l))) d.compte = m[1].trim();
      // Années, d'après l'objet du courrier.
      if (!d.anneeDef && (m = /definitives?\s+(\d{4})/.exec(s))) d.anneeDef = +m[1];
      if (!d.anneeProv && (m = /provisionnelles?\s+(\d{4})/.exec(s))) d.anneeProv = +m[1];

      // Titres de page (TNS) : « VOS COTISATIONS DEFINITIVES 2025 », « … PROVISIONNELLES 2026 ».
      if (/^vos cotisations definitives/.test(s)) { zone = "def"; section = null; return; }
      if (/^vos cotisations provisionnelles/.test(s)) { zone = "prov"; section = null; return; }
      if (/^votre calendrier|calendrier de vos paiements/.test(s)) { zone = null; section = "cal"; return; }
      // Tableaux détaillés : « Montant détaillé de vos cotisations et contributions [définitives] 2025 ».
      if (/montant detaille/.test(s)) {
        section = /definitives?/.test(s) ? "def" : /provisionnelles?/.test(s) ? "prov" : zone;
        if (!section && (m = /(\d{4})\s*$/.exec(s))) section = +m[1] === d.anneeDef ? "def" : +m[1] === d.anneeProv ? "prov" : null;
        return;
      }
      if (/^comment sont calculees/.test(s)) { section = null; return; }
      // « Le montant de CSG déductible fiscalement est de 453 €. »
      if ((m = /csg deductible fiscalement est de\s*([\d ]+)\s*€/.exec(s)) && zone) { d.csgDeductible[zone] = parseInt(m[1].replace(/ /g, ""), 10) * 100; return; }

      // Calendrier : « 15 juillet 2026  4 927 €  4 772 €  9 699 € » ou « 5 août 2026  1 151 € ».
      if (section === "cal") {
        if ((m = /^(\d{1,2})(?:er)?\s+([a-z]+)\s+(\d{4})\b/.exec(s)) && MOIS.indexOf(m[2]) >= 0) {
          var reste = l.trim().replace(/^\S+\s+\S+\s+\d{4}/, ""), cellules = cellulesCalendrier(reste);
          var date = { a: +m[3], m: MOIS.indexOf(m[2]) + 1, j: +m[1] };
          // Trois colonnes : provisionnel N, régularisation N-1, reste à payer. Une seule : montant global.
          if (cellules.length > 2 && cellules[0] + cellules[1] !== cellules[2]) ecartsCal.push(deux(date.j) + "/" + deux(date.m) + "/" + date.a);
          if (cellules.length >= 2) d.echeances.push({ date: date, prov: cellules[0], regul: cellules[1] });
          else if (cellules.length === 1) d.echeances.push({ date: date, montant: cellules[0], global: true });
        }
        return;
      }

      if (section !== "def" && section !== "prov") return;
      var e = euros(l);
      if (/^total des montants dus/.test(s)) { if (e.length) d[section === "def" ? "totalDef" : "totalProv"] = e[e.length - 1]; return; }
      if (/deja appeles?/.test(s) && !/^montant des/.test(s)) {
        if (e.length && section === "def") d.appeleTotal = Math.abs(e[e.length - 1]);
        return;
      }
      if (/^solde a payer/.test(s)) { section = null; return; }
      // Total du tableau TNS : « Total  2 899 €  400 €  2 499 € » (définitif) ou « Total  32 290 € ».
      if (/^total\b/.test(s)) {
        if (section === "def" && e.length >= 3) { d.totalDef = e[e.length - 3]; d.appeleTotal = e[e.length - 2]; }
        else if (e.length) d[section === "def" ? "totalDef" : "totalProv"] = e[e.length - 1];
        section = null;
        return;
      }
      var n = nature(l);
      // Ligne de cotisation : un libellé reconnu et au moins un montant. Montant dû : le dernier ;
      // tableau définitif TNS : définitif, déjà appelé, régularisation (les trois derniers).
      if (!n || !e.length) return;
      if (section === "def" && d.modele === "tns" && e.length >= 4) {
        d.def[n.code] = (d.def[n.code] || 0) + e[e.length - 3];
        d.appele[n.code] = (d.appele[n.code] || 0) + e[e.length - 2];
        appeleParNature = true;
      } else {
        var cible = section === "def" ? d.def : d.prov;
        cible[n.code] = (cible[n.code] || 0) + e[e.length - 1];
      }
      if (n.code === "csg") {
        var t = tauxCsgLu(l);
        if (t) d.tauxCsg[section] = t;
        else if (/%/.test(l)) d.tauxCsgIllisible = true;
      }
    });

    // Provisionnels N-1 déjà appelés donnés en total seulement (artistes-auteurs) : répartis au
    // prorata des cotisations définitives.
    if (!appeleParNature && d.appeleTotal) {
      d.appele = prorata(d.appeleTotal, d.def, unite([d.appeleTotal].concat(valeurs(d.def))));
      d.appeleReparti = true;
    }
    // Contrôles de lecture.
    if (d.tauxCsgIllisible) d.alertes.push("Taux de CSG du courrier mal lu ou inhabituel : " + ["def", "prov"].filter(function (k) { return d[k].csg && !d.tauxCsg[k]; }).map(function (k) {
      return virgule(tauxCsgDe(d, k)) + " % retenu pour " + (k === "def" ? "le définitif" : "le provisionnel");
    }).join(", ") + ". Vérifiez la part de CSG déductible.");
    if (d.totalDef !== null && somme(d.def) !== d.totalDef) d.alertes.push("Le total des cotisations définitives lu (" + affiche(d.totalDef) + " €) ne correspond pas à la somme des lignes (" + affiche(somme(d.def)) + " €) : vérifiez les montants.");
    if (d.totalProv !== null && somme(d.prov) !== d.totalProv) d.alertes.push("Le total des cotisations provisionnelles lu (" + affiche(d.totalProv) + " €) ne correspond pas à la somme des lignes (" + affiche(somme(d.prov)) + " €) : vérifiez les montants.");
    if (d.appeleTotal !== null && somme(d.appele) !== d.appeleTotal) d.alertes.push("Le total des provisionnels déjà appelés lu (" + affiche(d.appeleTotal) + " €) ne correspond pas à la somme des lignes (" + affiche(somme(d.appele)) + " €).");
    // Totaux imprimés, comparés dans la page aux montants du tableau 03 : l'écriture attend tant qu'ils se contredisent.
    d.totaux = { def: d.totalDef, appele: d.appeleReparti ? null : d.appeleTotal, prov: d.totalProv };
    if (ecartsCal.length) d.alertes.push("Calendrier : le reste à payer lu ne correspond pas à la somme du provisionnel et de la régularisation (" + ecartsCal.join(", ") + ") : vérifiez ces échéances et leur signe.");
    // Tableaux lus sans leur ligne de total : la somme des lignes n'a pas pu être contrôlée.
    d.sansTotal = [];
    if (Object.keys(d.def).length && d.totalDef === null) d.sansTotal.push("définitives");
    if (Object.keys(d.prov).length && d.totalProv === null) d.sansTotal.push("provisionnelles");
    // Provisionnelles annoncées par le courrier (objet ou titre) mais dont aucune ligne n'est lue : page absente de
    // la photo ou du PDF, ou tableau illisible.
    d.provNonLu = !!d.anneeProv && !(d.anneeDef >= d.anneeProv) && !Object.keys(d.prov).length;
    d.reconnu = Object.keys(d.def).length > 0 || Object.keys(d.prov).length > 0;
    return d;
  }

  // Totaux lus que la somme des lignes contredit : [{ cle, nom, total, somme }]. totaux : { def, appele, prov }, null si non lu.
  function totauxContredits(totaux, montants) {
    return [["def", "cotisations définitives"], ["appele", "provisionnels déjà appelés"], ["prov", "cotisations provisionnelles"]].map(function (x) {
      return { cle: x[0], nom: x[1], total: totaux ? totaux[x[0]] : null, somme: somme(montants[x[0]] || {}) };
    }).filter(function (x) { return typeof x.total === "number" && x.total !== x.somme; });
  }

  // ---------- Ventilation ----------
  // Répartit total entre les clés de base au prorata, au plus fort reste, par pas de u centimes.
  // Seules les bases positives reçoivent une part.
  function prorata(total, base, u) {
    u = u || 1;
    var cles = Object.keys(base).filter(function (k) { return base[k] > 0; });
    var tot = cles.reduce(function (t, k) { return t + base[k]; }, 0), r = {};
    if (!tot || !total) { cles.forEach(function (k) { r[k] = 0; }); return r; }
    var signe = total < 0 ? -1 : 1, pas = Math.floor(Math.abs(total) / u), parts = [], distribue = 0;
    cles.forEach(function (k) {
      var exact = pas * base[k] / tot, ent = Math.floor(exact);
      parts.push({ k: k, ent: ent, reste: exact - ent });
      distribue += ent;
    });
    parts.slice().sort(function (a, b) { return b.reste - a.reste; }).slice(0, pas - distribue).forEach(function (p) { p.ent++; });
    parts.forEach(function (p) { r[p.k] = signe * p.ent * u; });
    // Reliquat de centimes si total n'est pas un multiple de u : sur la plus grosse part.
    var ecart = total - parts.reduce(function (t, p) { return t + r[p.k]; }, 0);
    if (ecart) { var max = cles.reduce(function (a, b) { return base[b] > base[a] ? b : a; }); r[max] += ecart; }
    return r;
  }
  // Répartit la part d'échéances déjà comptabilisées : même proportion pour chaque nature, négatives
  // comprises, pour qu'aucune ne dépasse son montant ni ne change de signe. Si cette proportion n'a
  // pas de sens (total nul, ou échéances de signes contraires), au prorata des valeurs absolues.
  function prorataSigne(total, base, u) {
    var tot = somme(base), r = {}, reste = Math.round(total / u);
    if (!total) return r;
    if (!tot || total / tot < 0 || total / tot > 1) {
      var absolues = {};
      Object.keys(base).forEach(function (k) { absolues[k] = Math.abs(base[k]); });
      return prorata(total, absolues, u);
    }
    var parts = Object.keys(base).map(function (k) {
      var exact = total * base[k] / (tot * u), ent = Math.floor(exact);
      reste -= ent;
      return { k: k, ent: ent, reste: exact - ent };
    });
    parts.slice().sort(function (a, b) { return b.reste - a.reste; }).slice(0, reste).forEach(function (p) { p.ent++; });
    parts.forEach(function (p) { r[p.k] = p.ent * u; });
    return r;
  }
  // Taux de CSG du courrier ; à défaut, 9,7 pour la ligne unique CSG/CRDS d'un travailleur
  // indépendant, 9,2 quand la CRDS a sa propre ligne (artistes-auteurs). Un autre taux ne peut
  // venir que d'une mauvaise lecture, gardée dans un ancien dossier : il est ignoré.
  function tauxCsgDe(donnees, cle) {
    var lu = donnees.tauxCsg && donnees.tauxCsg[cle];
    if (lu === 9.2 || lu === 9.7) return lu;
    return donnees.modele === "tns" && !(donnees[cle] && donnees[cle].crds) ? 9.7 : 9.2;
  }
  function arrondi(v, u) { return Math.round(v / u) * u; }
  function nomNature(code) { for (var i = 0; i < NATURES.length; i++) if (NATURES[i].code === code) return NATURES[i].nom; return code; }

  // Partage des échéances entre provisionnel N et part N-1. Échéance détaillée : ses colonnes.
  // Échéances globales (déjà appelées, un seul montant) : le provisionnel N qu'elles portent est
  // le provisionnel N total moins celui des échéances détaillées ; le reste relève de N-1. Ce reste
  // est négatif quand un trop-versé N-1 (régularisation négative) est déduit des échéances globales :
  // il faut alors que ces échéances égalent le provisionnel, trop-versé déduit. Si elles sont
  // inférieures au provisionnel sans tomber sur ce net, le calendrier est incertain : échéance
  // manquante, ou trop-versé déduit en partie seulement (alerte de ventiler, écriture déséquilibrée).
  function resteGlobales(ech, provTotal, regulTotal) {
    var r = { prov: provTotal, regul: regulTotal || 0, montant: 0 }, globales = false;
    ech.forEach(function (e) {
      if (e.global) { globales = true; r.montant += e.montant || 0; }
      else { r.prov -= e.prov || 0; r.regul -= e.regul || 0; }
    });
    r.deduit = globales && r.regul < 0 && r.montant === r.prov + r.regul;
    r.incertain = globales && r.regul < 0 && r.prov >= 0 && r.montant < r.prov && !r.deduit;
    return r;
  }
  function partageEcheances(ech, provTotal, u, regulTotal) {
    var reste = resteGlobales(ech, provTotal, regulTotal), base = {}, absolues = {};
    ech.forEach(function (e, i) {
      if (e.global) { if (e.montant > 0) base[i] = e.montant; absolues[i] = Math.abs(e.montant || 0) || 1; }
    });
    var provGlobal = Math.max(0, reste.deduit ? reste.prov : Math.min(reste.montant, reste.prov));
    if (!Object.keys(base).length) base = absolues;   // trop-versé supérieur aux échéances
    var parts = prorata(provGlobal, base, u);
    return ech.map(function (e, i) {
      if (!e.global) return { date: e.date, montant: (e.prov || 0) + (e.regul || 0), prov: e.prov || 0, n1: e.regul || 0, global: false };
      var p = parts[i] || 0;
      return { date: e.date, montant: e.montant || 0, prov: p, n1: (e.montant || 0) - p, global: true };
    });
  }

  // donnees : { modele, anneeDef, anneeProv, def, appele, prov, tauxCsg, echeances }
  // options : { tauxCsgDed (6,8), exclues: [indices d'échéances déjà comptabilisées en charges] }
  function ventiler(donnees, options) {
    options = options || {};
    var tauxDed = options.tauxCsgDed || 6.8, exclues = options.exclues || [];
    var def = donnees.def || {}, appele = donnees.appele || {}, prov = donnees.prov || {}, ech = donnees.echeances || [];
    var tous = valeurs(def).concat(valeurs(appele), valeurs(prov));
    ech.forEach(function (e) { tous.push(e.prov || 0, e.regul || 0, e.montant || 0); });
    var u = unite(tous);
    // Année non renseignée : « N-1 » et « N », comme les titres du tableau de ventilation.
    var aDef = donnees.anneeDef || "N-1", aProv = donnees.anneeProv || "N";
    var provTotal = somme(prov), regulTotal = somme(def) - somme(appele);

    // Échéances : provisionnel N et part N-1 de chacune.
    var credits = partageEcheances(ech, provTotal, u, regulTotal);
    credits.forEach(function (c, i) { c.exclue = exclues.indexOf(i) >= 0; });
    var avecCalendrier = credits.length > 0;
    var n1Calendrier = credits.reduce(function (t, c) { return t + c.n1; }, 0);
    var provCalendrier = credits.reduce(function (t, c) { return t + c.prov; }, 0);
    // Provisionnels N-1 appelés dans le calendrier, en plus de la régularisation. Aucun quand le
    // calendrier est incertain : les charges restent celles du courrier, et l'écart apparaît.
    var globalesReste = resteGlobales(ech, provTotal, regulTotal), incertain = globalesReste.incertain;
    var supplement = avecCalendrier && !incertain ? n1Calendrier - regulTotal : 0;
    var exclN1 = 0, exclProv = 0;
    credits.forEach(function (c) { if (c.exclue) { exclN1 += c.n1; exclProv += c.prov; } });

    // Montants N-1 par nature : régularisation, plus la part du supplément, moins la part exclue.
    // Supplément positif : au prorata des provisionnels N-1 déjà appelés. Supplément négatif (le
    // calendrier porte moins que la régularisation, par exemple après correction d'un définitif) :
    // déduit au prorata des régularisations positives, pour qu'aucune nature ne passe en négatif
    // (une nature sans régularisation, comme la formation professionnelle, ne reçoit rien).
    var periodes = { n1: {}, prov: {} }, regul = {}, avantExcl = {}, baseSupp = {};
    // Une nature à zéro en définitif mais déjà appelée porte une régularisation négative.
    var natN1 = NATURES.map(function (n) { return n.code; }).filter(function (k) { return def[k] || appele[k]; });
    natN1.forEach(function (k) { regul[k] = (def[k] || 0) - (appele[k] || 0); });
    if (supplement < 0) Object.keys(regul).forEach(function (k) { if (regul[k] > 0) baseSupp[k] = regul[k]; });
    else baseSupp = appele;
    var partSupp = prorata(supplement, baseSupp, u);
    natN1.forEach(function (k) { avantExcl[k] = regul[k] + (partSupp[k] || 0); });
    // Sans aucun montant N-1 à charger (définitif égal au déjà appelé), la part exclue se répartit au
    // prorata des cotisations définitives, à défaut du déjà appelé : elle ne doit pas se perdre.
    var baseExcl = [avantExcl, def, appele].filter(function (b) { return valeurs(b).some(Boolean); })[0] || {};
    var partExclN1 = prorataSigne(exclN1, baseExcl, u), partExclProv = prorataSigne(exclProv, prov, u);
    // Calcul posé sans sous-total : plusieurs natures s'enchaînent dans une même ligne d'écriture.
    natN1.forEach(function (k) {
      var nom = nomNature(k), lignes = [["", nom + " définitive " + aDef, def[k] || 0]];
      if (appele[k]) lignes.push(["−", nom + " provisionnelle " + aDef + " déjà appelée", appele[k]]);
      var v = regul[k];
      if (partSupp[k]) {
        lignes.push([partSupp[k] < 0 ? "−" : "+", supplement < 0 ? "Part de l'écart avec le calendrier " + aProv : "Provisionnels " + aDef + " appelés au calendrier " + aProv, Math.abs(partSupp[k]),
          "dont " + affiche(Math.abs(supplement)) + " × " + affiche(baseSupp[k]) + " ÷ " + affiche(somme(baseSupp))]);
        v += partSupp[k];
      }
      if (partExclN1[k]) { lignes.push(ligneExclue(partExclN1[k])); v -= partExclN1[k]; }
      periodes.n1[k] = { montant: v, lignes: lignes };
    });
    Object.keys(prov).forEach(function (k) {
      var lignes = [["", nomNature(k) + " provisionnelle " + aProv, prov[k]]], v = prov[k];
      if (partExclProv[k]) { lignes.push(ligneExclue(partExclProv[k])); v -= partExclProv[k]; }
      periodes.prov[k] = { montant: v, lignes: lignes };
    });

    // Regroupement par ligne d'écriture ; la CSG est coupée en part déductible et non déductible.
    var libN1 = supplement ? " " + aDef : " régul " + aDef;
    var lignesEcr = [];
    ["n1", "prov"].forEach(function (p) {
      var suffixe = p === "n1" ? libN1 : " prov " + aProv;
      var tauxCsg = tauxCsgDe(donnees, p === "n1" ? "def" : "prov");
      var acc = {};
      GROUPES.forEach(function (g) { acc[g.code] = { montant: 0, lignes: [] }; });
      NATURES.forEach(function (n) {
        var x = periodes[p][n.code];
        if (!x || !x.montant) return;
        if (n.code === "csg") {
          var nomCsg = tauxCsg > 9.5 ? "CSG/CRDS" : "CSG";
          var ded = arrondi(x.montant * tauxDed / tauxCsg, u), nd = x.montant - ded;
          var lignes = x.lignes.map(function (l) { return [l[0], l[1].replace(/^CSG\b/, nomCsg)].concat(l.slice(2)); });
          acc.csgDed.montant += ded;
          acc.csgDed.lignes = acc.csgDed.lignes.concat(lignes, [["=", nomCsg + suffixe, x.montant], ["×", "Part déductible " + virgule(tauxDed) + " ÷ " + virgule(tauxCsg)], ["=", "Csg déductible" + suffixe, ded]]);
          acc.csgNd.montant += nd;
          acc.csgNd.lignes.push(["", nomCsg + suffixe, x.montant], ["−", "Csg déductible" + suffixe, ded], ["=", nomCsg + " non déductible" + suffixe, nd]);
          return;
        }
        var g = acc[n.groupe];
        g.lignes = g.lignes.concat(x.lignes);
        g.montant += x.montant;
      });
      GROUPES.forEach(function (g) {
        var a = acc[g.code];
        if (!a.montant) return;
        // Calcul posé : chaque nature qui s'ajoute commence par « + » ; la dernière ligne
        // « = » donne le montant de l'écriture (pas de doublon si elle y est déjà).
        var piste = a.lignes.map(function (l, i) { return [i > 0 && l[0] === "" ? "+" : l[0]].concat(l.slice(1)); });
        var fin = piste[piste.length - 1];
        if (fin[0] === "=" && fin[2] === a.montant) fin[1] = g.nom + suffixe;
        else piste.push(["=", g.nom + suffixe, a.montant]);
        lignesEcr.push({ groupe: g.code, nom: g.nom, periode: p, libelle: g.nom + suffixe, montant: a.montant, piste: piste });
      });
    });

    var totalCharges = lignesEcr.reduce(function (t, l) { return t + l.montant; }, 0);
    var totalCredits = credits.reduce(function (t, c) { return t + (c.exclue ? 0 : c.montant); }, 0);
    // Contrôles entre les tableaux détaillés et le calendrier.
    var alertes = [];
    if (avecCalendrier) {
      var globales = credits.some(function (c) { return c.global; });
      if (incertain) {
        var totalCal = provCalendrier + n1Calendrier, net = provTotal + regulTotal, tropVerse = "le trop-versé " + aDef;
        alertes.push("Le calendrier " + aProv + " totalise " + affiche(totalCal) + " €, soit " + affiche(globalesReste.prov - globalesReste.montant) + " € de moins que si " + tropVerse + " n'était pas déduit des échéances globales (" + affiche(totalCal + globalesReste.prov - globalesReste.montant) + " €) et " +
          affiche(Math.abs(totalCal - net)) + " € de " + (totalCal > net ? "plus" : "moins") + " que s'il l'était en entier (" + affiche(net) + " €) : une échéance manque peut-être" +
          (totalCal > net ? ", ou " + tropVerse + " n'est déduit qu'en partie. Ajoutez l'échéance manquante, ou la part du trop-versé à rembourser, en négatif dans « Année précédente »." : "."));
      } else if (provCalendrier !== provTotal) alertes.push("Le provisionnel " + aProv + " du calendrier (" + affiche(provCalendrier) + " €) diffère du total des cotisations provisionnelles (" + affiche(provTotal) + " €)" + (globales ? "" : " : vérifiez les échéances") + ".");
      if (supplement < 0) alertes.push("Le calendrier porte " + affiche(n1Calendrier) + " € au titre de " + aDef + ", moins que la régularisation (" + affiche(regulTotal) + " €) : une échéance manque peut-être.");
      else if (supplement > somme(appele)) alertes.push("Le calendrier porte " + affiche(supplement) + " € de provisionnels " + aDef + ", plus que les provisionnels déjà appelés (" + affiche(somme(appele)) + " €) : vérifiez les échéances.");
    } else if (totalCharges) {
      // Sans calendrier : un seul crédit, du total des charges.
      credits.push({ date: null, montant: totalCharges, prov: provTotal, n1: regulTotal, global: true, exclue: false, seul: true });
      totalCredits = totalCharges;
    }
    return { lignes: lignesEcr, credits: credits, totalCharges: totalCharges, totalCredits: totalCredits, unite: u,
             regulTotal: regulTotal, provTotal: provTotal, supplement: supplement, alertes: alertes,
             n1: periodes.n1, prov: periodes.prov };
  }
  function ligneExclue(part) { return [part < 0 ? "+" : "−", "Part des échéances déjà comptabilisées", Math.abs(part)]; }
  function virgule(x) { return String(x).replace(".", ","); }

  // ---------- Écriture ----------
  // options : { date: {a,m,j}, piece, tiers, prefixe, comptes: { groupe: compte } }
  function ecritures(v, options) {
    var o = options || {}, comptes = o.comptes || {}, prefixe = o.prefixe || "Urssaf - ";
    var date = o.date ? deux(o.date.j) + "/" + deux(o.date.m) + "/" + o.date.a : "";
    var r = [];
    v.credits.forEach(function (c) {
      if (c.exclue || !c.montant) return;
      r.push({ date: date, piece: o.piece || "", compte: o.tiers || "431600",
               libelle: prefixe + (c.seul ? "Cotisations" : "Echéance " + deux(c.date.j) + "/" + deux(c.date.m) + "/" + c.date.a),
               debit: c.montant < 0 ? -c.montant : null, credit: c.montant < 0 ? null : c.montant, debut: !r.length });
    });
    v.lignes.forEach(function (l) {
      var compte = comptes[l.groupe] || compteDefaut(l.groupe);
      r.push({ date: date, piece: o.piece || "", compte: compte, libelle: prefixe + l.libelle,
               debit: l.montant < 0 ? null : l.montant, credit: l.montant < 0 ? -l.montant : null, debut: !r.length });
    });
    return r;
  }
  function compteDefaut(g) { for (var i = 0; i < GROUPES.length; i++) if (GROUPES[i].code === g) return GROUPES[i].compte; return ""; }

  function affiche(c) {
    var s = c < 0 ? "-" : "", a = Math.abs(c), e = Math.floor(a / 100), ct = a % 100;
    return s + String(e).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + (ct ? "," + deux(ct) : "");
  }

  var api = { NATURES: NATURES, GROUPES: GROUPES, lire: lire, totauxContredits: totauxContredits, ventiler: ventiler, ecritures: ecritures,
              partageEcheances: partageEcheances, prorata: prorata, tauxCsgDe: tauxCsgDe, euros: euros, affiche: affiche, nomNature: nomNature };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MoteurUrssaf = api;
})(typeof window !== "undefined" ? window : this);
