// Moteur de la Supervision de la tenue : contrôles de la tenue comptable sur un FEC provisoire.
// Entrée : le résultat de MoteurFec.lire(). Sortie : une liste de constats au format de la revue, en deux colonnes :
// « compte : correction à apporter » (champ point), puis la justification (méthode et approche pédagogique).
// Montants en centimes. Fonctionne dans le navigateur (window.MoteurSupervision) et sous node.
(function (racine) {
  "use strict";

  var REGLAGES = {
    plafondCaisse: 500000,   // 5 000 € : solde de caisse au-delà duquel on alerte
    delaiLettrage: 60,       // jours : ligne de tiers non lettrée au-delà de ce délai
    toleranceTva: 100,       // 1 € : écart admis entre TVA calculée et TVA comptabilisée
    ecartDoublon: 3,         // jours : écart de dates entre deux factures d'achat jugées en double
    ecartPiece: 30,          // jours : écart admis entre date de pièce et date d'écriture
    regimeTva: "auto",       // auto | mensuel | trimestriel | ca12 | aucun
    salaries: "auto",        // auto | oui | non
    methode: "auto"          // auto | engagement | tresorerie
  };
  var TAUX = [2000, 1000, 550, 210]; // taux de TVA en centièmes de pour cent (20 %, 10 %, 5,5 %, 2,1 %)
  var MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  var MAX_DETAIL = 12;

  // ---- Outils -------------------------------------------------------------------------------
  function deux(n) { return (n < 10 ? "0" : "") + n; }
  function rang(d) { return d ? d.a * 10000 + d.m * 100 + d.j : 0; }
  function jour(d) { return Math.round(Date.UTC(d.a, d.m - 1, d.j) / 864e5); }
  function deJour(n) { var x = new Date(n * 864e5); return { a: x.getUTCFullYear(), m: x.getUTCMonth() + 1, j: x.getUTCDate() }; }
  function dateFr(d) { return d ? deux(d.j) + "/" + deux(d.m) + "/" + d.a : ""; }
  function euros(c) {
    var s = c < 0 ? "−" : "", v = Math.abs(Math.round(c));
    var e = String(Math.floor(v / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    return s + e + "," + deux(v % 100) + " €";
  }
  function commence(compte, racines) {
    for (var i = 0; i < racines.length; i++) if (compte.indexOf(racines[i]) === 0) return true;
    return false;
  }
  function tiersDe(l) { return l.aux ? l.aux : l.compte; }
  function nomTiers(l) {
    var lib = l.aux ? (l.auxLib || l.aux) : (l.compteLib || l.compte);
    return compteCourt(l.compte) + (l.aux ? " " + l.aux : "") + " " + lib;
  }
  function compteCourt(c) { return String(c).replace(/0+$/, "") || c; }
  function estTiers(c) { return commence(c, ["401", "403", "404", "405", "411", "413", "416"]); }
  function estClient(c) { return commence(c, ["411", "413", "416"]); }
  function estFournisseur(c) { return commence(c, ["401", "403", "404", "405"]); }
  function estAN(l) {
    return /^(AN|RAN|A-NOUV|ANO)$/i.test(l.journal) || /a.?nouveau|report a nouveau|à nouveau/i.test(l.journalLib + " " + l.libelle);
  }
  function refLigne(l) { return { journal: l.journal, num: l.num, date: dateFr(l.date), piece: l.piece, libelle: l.libelle, compte: l.compte, aux: l.aux, debit: l.debit, credit: l.credit }; }
  function libPeriode(p) { return p.libelle; }

  // ---- Écritures et natures ----------------------------------------------------------------
  function ecritures(lignes) {
    var par = {}, liste = [];
    lignes.forEach(function (l) {
      var k = l.journal + "|" + l.num;
      if (!par[k]) { par[k] = { cle: k, journal: l.journal, num: l.num, date: l.date, piece: l.piece, pieceDate: l.pieceDate, libelle: l.libelle, lignes: [] }; liste.push(par[k]); }
      par[k].lignes.push(l);
      if (rang(l.date) < rang(par[k].date)) par[k].date = l.date;
    });
    liste.forEach(function (e) {
      var a = function (r) { return e.lignes.some(function (l) { return commence(l.compte, r); }); };
      e.an = e.lignes.every(estAN);
      e.tresorerie = a(["5"]);
      // Vente : facture client (41) ou vente au comptant soldée en caisse ou en valeurs à encaisser
      // (ticket Z : 53, 511), jamais une recette passée directement en banque (512).
      e.vente = !e.an && a(["70"]) && !a(["512"]) && (a(["41"]) || a(["53", "511"]));
      e.achat = !e.an && !e.tresorerie && a(["40"]) && a(["6", "2"]);
      e.odTva = !e.an && !e.tresorerie && (a(["44551", "44567"]) || (a(["4457"]) && a(["4456"]) && !e.vente && !e.achat));
      e.paie = !e.an && a(["641", "644"]) && a(["421", "425", "431"]);
    });
    return liste;
  }
  function somme(e, racines, sens) {
    return e.lignes.reduce(function (s, l) {
      if (!commence(l.compte, racines)) return s;
      return s + (sens === "credit" ? l.credit - l.debit : l.debit - l.credit);
    }, 0);
  }

  // ---- Exercice, régime de TVA, salariés ----------------------------------------------------
  function exercice(r, lignes) {
    var min = null, max = null;
    lignes.forEach(function (l) {
      if (!min || rang(l.date) < rang(min)) min = l.date;
      if (!max || rang(l.date) > rang(max)) max = l.date;
    });
    var fin = r.cloture || null, debut;
    if (fin) {
      debut = deJour(jour({ a: fin.a - 1, m: fin.m, j: fin.j }) + 1);
      if (fin.m === 2 && fin.j === 29) debut = { a: fin.a - 1, m: 3, j: 1 };
      if (min && rang(min) < rang(debut)) debut = min;
    } else {
      debut = min;
      fin = min ? deJour(jour({ a: min.a + 1, m: min.m, j: min.j }) - 1) : null;
    }
    return { debut: debut, fin: fin, arrete: max };
  }
  function moisListe(debut, jusqua) {
    var out = [], a = debut.a, m = debut.m;
    while (a * 100 + m <= jusqua.a * 100 + jusqua.m) {
      out.push({ a: a, m: m });
      m++; if (m > 12) { m = 1; a++; }
    }
    return out;
  }
  function detecteRegime(ecr) {
    var od = ecr.filter(function (e) { return e.odTva; });
    var acomptes = ecr.some(function (e) { return !e.an && e.lignes.some(function (l) { return commence(l.compte, ["44581"]) && l.debit > 0; }); });
    if (!od.length) return acomptes ? "ca12" : "aucun";
    var mois = {};
    od.forEach(function (e) { mois[e.date.a * 100 + e.date.m] = 1; });
    var n = Object.keys(mois).length;
    if (acomptes && n <= 1) return "ca12";
    var trimestriels = Object.keys(mois).every(function (k) { var m = k % 100; return m % 3 === 0 || m % 3 === 1; });
    if (n >= 2 && trimestriels) {
      // Des OD au mois 1 et 3 d'un même trimestre indiquent plutôt un régime mensuel.
      var suivis = Object.keys(mois).some(function (k) { return mois[+k + 1] || mois[+k + 2]; });
      if (!suivis) return "trimestriel";
    }
    return "mensuel";
  }
  function periodesTva(regime, ex) {
    var out = [];
    if (!ex.debut || !ex.arrete) return out;
    var limite = jour(ex.arrete);
    if (regime === "mensuel") {
      moisListe(ex.debut, ex.arrete).forEach(function (x) {
        var fin = deJour(jour({ a: x.m === 12 ? x.a + 1 : x.a, m: x.m === 12 ? 1 : x.m + 1, j: 1 }) - 1);
        out.push({ debut: { a: x.a, m: x.m, j: 1 }, fin: fin, libelle: MOIS[x.m - 1] + " " + x.a });
      });
    } else if (regime === "trimestriel") {
      moisListe(ex.debut, ex.arrete).forEach(function (x) {
        if (x.m % 3 !== 0) return;
        var d = { a: x.a, m: x.m - 2, j: 1 };
        var fin = deJour(jour({ a: x.m === 12 ? x.a + 1 : x.a, m: x.m === 12 ? 1 : x.m + 1, j: 1 }) - 1);
        out.push({ debut: d, fin: fin, libelle: "trimestre " + (x.m / 3) + " " + x.a });
      });
    }
    // Une période n'est due que si le mois qui suit sa fin est écoulé à la date d'arrêté.
    return out.filter(function (p) { return jour(p.fin) + 31 <= limite; });
  }

  // ---- Constats ---------------------------------------------------------------------------
  function Revue() { this.constats = []; this.ids = {}; }
  Revue.prototype.ajoute = function (c) {
    var id = c.controle + ":" + c.cle;
    if (this.ids[id]) return;
    this.ids[id] = 1;
    this.constats.push({
      id: id, controle: c.controle, categorie: c.categorie, importance: c.importance,
      compte: c.compte, correction: c.correction, point: c.compte + " : " + c.correction, justification: c.justification,
      montant: c.montant == null ? null : c.montant, piste: c.piste || null,
      details: (c.details || []).slice(0, MAX_DETAIL), nbDetails: (c.details || []).length
    });
  };

  var CATEGORIES = {
    ventes: "Saisie des ventes", doublons: "Doublons", lettrage: "Comptes de tiers",
    caisse: "Caisse", attente: "Comptes d'attente", tva: "TVA", od: "OD périodiques", charges: "Charges"
  };

  // 21 à 24 : saisie des ventes
  function controlesVentes(ecr, ex, rv, R, tresorerie) {
    // En trésorerie, les ventes en caisse sont contrôlées par opération (controlesTresorerie).
    var ventes = ecr.filter(function (e) { return e.vente && (!tresorerie || !e.tresorerie); });
    // 21 : numérotation des factures, par journal et par préfixe
    var groupes = {};
    ventes.forEach(function (e) {
      var m = /^(.*?)(\d+)\s*$/.exec(e.piece || "");
      if (!m) return;
      var k = e.journal + "|" + m[1];
      (groupes[k] = groupes[k] || []).push({ e: e, prefixe: m[1], n: parseInt(m[2], 10), largeur: m[2].length });
    });
    Object.keys(groupes).forEach(function (k) {
      var g = groupes[k], journal = k.split("|")[0], prefixe = g[0].prefixe;
      var vus = {};
      g.forEach(function (x) { (vus[x.n] = vus[x.n] || []).push(x); });
      Object.keys(vus).forEach(function (n) {
        if (vus[n].length < 2) return;
        rv.ajoute({ controle: "21", categorie: CATEGORIES.ventes, importance: "rouge", cle: journal + "|" + prefixe + n + "|double",
          compte: "Journal " + journal + " : facture " + vus[n][0].e.piece,
          correction: "Le même numéro de facture porte " + vus[n].length + " écritures. Vérifier s'il s'agit d'une double saisie (à supprimer) ou d'une erreur de numéro (à corriger d'après la facture).",
          justification: "Les factures sont numérotées selon une séquence chronologique et continue, sans doublon (CGI, art. 242 nonies A de l'annexe II). Deux écritures sous le même numéro signalent soit une vente comptée deux fois, ce qui gonfle le chiffre d'affaires et la TVA collectée, soit une facture mal référencée, introuvable en cas de contrôle.",
          details: vus[n].map(function (x) { return refLigne(x.e.lignes[0]); }) });
      });
      var nums = Object.keys(vus).map(Number).sort(function (a, b) { return a - b; });
      var trous = [];
      for (var i = 1; i < nums.length; i++) for (var t = nums[i - 1] + 1; t < nums[i] && trous.length < 50; t++) trous.push(t);
      if (trous.length) {
        var larg = g[0].largeur;
        var pad = function (n) { var s = String(n); while (s.length < larg) s = "0" + s; return prefixe + s; };
        rv.ajoute({ controle: "21", categorie: CATEGORIES.ventes, importance: "jaune", cle: journal + "|" + prefixe + "|trous",
          compte: "Journal " + journal + " : factures " + pad(nums[0]) + " à " + pad(nums[nums.length - 1]),
          correction: trous.length + " numéro" + (trous.length > 1 ? "s" : "") + " manquant" + (trous.length > 1 ? "s" : "") + " dans la suite : " + trous.slice(0, 15).map(pad).join(", ") + (trous.length > 15 ? "…" : "") + ". Demander les factures au client, ou la preuve de leur annulation (facture annulée par avoir).",
          justification: "Un trou dans la numérotation peut cacher une vente non comptabilisée : c'est le premier point que vérifie un contrôleur sur le chiffre d'affaires. La numérotation doit être continue (CGI, ann. II, art. 242 nonies A) ; une facture annulée reste dans la suite et s'annule par un avoir.",
          details: [] });
      }
      var tri = g.slice().sort(function (a, b) { return rang(a.e.date) - rang(b.e.date) || a.n - b.n; });
      var desordre = [];
      for (var j = 1; j < tri.length; j++) if (tri[j].n < tri[j - 1].n && rang(tri[j].e.date) > rang(tri[j - 1].e.date)) desordre.push(tri[j]);
      if (desordre.length) {
        rv.ajoute({ controle: "21", categorie: CATEGORIES.ventes, importance: "jaune", cle: journal + "|" + prefixe + "|ordre",
          compte: "Journal " + journal + " : numérotation des factures",
          correction: desordre.length + " facture" + (desordre.length > 1 ? "s portent" : " porte") + " un numéro plus petit qu'une facture antérieure. Vérifier les dates de facture saisies.",
          justification: "La séquence est chronologique : une facture plus récente porte un numéro plus grand. Un désordre révèle le plus souvent une date mal saisie, qui fausse la période de TVA et le rattachement à l'exercice.",
          details: desordre.map(function (x) { return refLigne(x.e.lignes[0]); }) });
      }
    });

    ventes.forEach(function (e) {
      var ttc = somme(e, ["41", "53", "511"], "debit"), ht = somme(e, ["70"], "credit"), tva = somme(e, ["4457"], "credit");
      var autres = e.lignes.filter(function (l) { return !commence(l.compte, ["41", "70", "4457", "53", "511"]); });
      var ref = refLigne(e.lignes[0]);
      // 22 : structure de la facture
      if (Math.abs(ttc - ht - tva) > 1 && !autres.length) {
        rv.ajoute({ controle: "22", categorie: CATEGORIES.ventes, importance: "rouge", cle: e.cle,
          compte: "Journal " + e.journal + " n° " + e.num + " (pièce " + (e.piece || "?") + ")",
          correction: "Le TTC du client ne correspond pas au HT plus la TVA. Reprendre la facture et corriger le montant erroné.",
          justification: "Une facture se décompose toujours en HT, TVA et TTC, et le TTC porté au client doit égaler la somme des deux autres. Un écart signale une faute de frappe ou une ligne oubliée : le client, le chiffre d'affaires ou la TVA est faux.",
          montant: ttc - ht - tva,
          piste: { titre: "Écart de la facture " + (e.piece || e.num), lignes: [["", "TTC au client (41, 53, 511)", ttc], ["−", "HT (comptes 70)", ht], ["−", "TVA collectée (4457)", tva], ["=", "Écart", ttc - ht - tva]] },
          details: e.lignes.map(refLigne) });
      }
      // 23 : vente sans TVA
      if (ht > 0 && tva === 0) {
        rv.ajoute({ controle: "23", categorie: CATEGORIES.ventes, importance: "jaune", cle: e.cle,
          compte: "Journal " + e.journal + " n° " + e.num + " (pièce " + (e.piece || "?") + ")",
          correction: "Vente de " + euros(ht) + " sans TVA collectée. Vérifier sur la facture la mention d'exonération ou d'autoliquidation (export, livraison intracommunautaire, sous-traitance BTP) ; à défaut, comptabiliser la TVA.",
          justification: "Toute vente est soumise à la TVA sauf exonération prévue par la loi, et la facture doit alors en citer le motif (CGI, art. 242 nonies A de l'annexe II). Sans motif, la TVA reste due par l'entreprise sur le prix encaissé.",
          montant: ht, details: e.lignes.map(refLigne) });
      }
      // 71 : taux incohérent (ventes)
      if (ht > 0 && tva > 0) controleTaux(e, ht, tva, "vente", rv, R);
      // 24 : date de pièce
      controleDatePiece(e, ex, rv, R);
      void ref;
    });
  }
  // Vente à un seul taux (une ligne de HT, une ligne de TVA) : la TVA doit tomber sur l'un des taux.
  // Achat, ou vente à plusieurs lignes (taux mêlés, frais non soumis) : seule une TVA supérieure à 20 % des
  // montants HT au débit est signalée, car elle ne peut s'expliquer par aucun mélange de taux.
  // Vente à plusieurs taux : renvoie la première ligne de TVA qui ne répond à aucune ligne de HT
  // libre à un taux légal (à la tolérance près), ou null si toutes s'apparient.
  function tvaOrpheline(lignesHt, lignesTva, R) {
    var libres = lignesHt.map(function (l) { return l.credit - l.debit; });
    var orpheline = null;
    lignesTva.forEach(function (lt) {
      if (orpheline) return;
      var v = lt.credit - lt.debit;
      var k = libres.findIndex(function (h) { return h != null && TAUX.some(function (t) { return Math.abs(Math.round(h * t / 10000) - v) <= R.toleranceTva; }); });
      if (k < 0) orpheline = lt; else libres[k] = null;
    });
    return orpheline;
  }
  function controleTaux(e, ht, tva, sens, rv, R) {
    var racinesHt = sens === "achat" ? ["6", "2"] : ["70"], racinesTva = sens === "achat" ? ["4456"] : ["4457"];
    var lignesHt = e.lignes.filter(function (l) { return commence(l.compte, racinesHt); });
    var lignesTva = e.lignes.filter(function (l) { return commence(l.compte, racinesTva); });
    // En achat, une seule ligne de charge regroupe souvent plusieurs taux (épicerie, fournitures) : pas de contrôle strict.
    var simple = sens !== "achat" && lignesHt.length === 1 && lignesTva.length === 1;
    // Vente à plusieurs taux (ticket Z) : chaque ligne de TVA doit répondre à une ligne de HT à un taux légal.
    if (sens !== "achat" && lignesHt.length >= 2 && lignesTva.length === lignesHt.length) {
      var orpheline = tvaOrpheline(lignesHt, lignesTva, R);
      if (!orpheline) return;
      rv.ajoute({ controle: "71", categorie: CATEGORIES.tva, importance: "jaune", cle: e.cle,
        compte: e.titre || "Journal " + e.journal + " n° " + e.num + " (pièce " + (e.piece || "?") + ")",
        correction: "Vente à plusieurs taux : la ligne de TVA " + compteCourt(orpheline.compte) + " de " + euros(orpheline.credit - orpheline.debit) + " ne correspond à aucune ligne de HT à un taux légal (20 %, 10 %, 5,5 %, 2,1 %). Reprendre la ventilation par taux sur la pièce (ticket Z, facture).",
        justification: "Sur une vente à plusieurs taux, chaque base HT porte sa propre TVA. Une TVA qui ne répond à aucune base trahit une base ou un taux mal saisi, et fausse la TVA collectée déclarée.",
        montant: orpheline.credit - orpheline.debit, details: e.lignes.map(refLigne) });
      return;
    }
    var bon = simple
      ? TAUX.some(function (t) { return Math.abs(Math.round(ht * t / 10000) - tva) <= R.toleranceTva; })
      : tva <= Math.round(lignesHt.reduce(function (s, l) { return s + (sens === "achat" ? l.debit : l.credit); }, 0) * 0.2) + R.toleranceTva;
    if (bon) return;
    var taux = ht ? Math.round(tva * 10000 / ht) / 100 : 0;
    // À l'achat, le TTC du fournisseur fait foi : la TVA attendue se calcule sur lui (juste même si HT et TVA sont inversés).
    var ttc = sens === "achat" ? somme(e, ["40"], "credit") : 0;
    var attenduDe = function (t) { return ttc > 0 ? Math.round(ttc * t / (10000 + t)) : Math.round(ht * t / 10000); };
    var proche = TAUX.reduce(function (m, t) { return Math.abs(attenduDe(t) - tva) < Math.abs(attenduDe(m) - tva) ? t : m; });
    var attendu = attenduDe(proche), tauxFr = String(proche / 100).replace(".", ",");
    rv.ajoute({ controle: "71", categorie: CATEGORIES.tva, importance: "jaune", cle: e.cle,
      compte: e.titre || "Journal " + e.journal + " n° " + e.num + " (pièce " + (e.piece || "?") + ")",
      correction: "La TVA représente " + String(taux).replace(".", ",") + " % du HT, ce qui ne correspond à aucun taux (20 %, 10 %, 5,5 %, 2,1 %). Vérifier les montants sur la facture" + (sens === "achat" ? ", ou une TVA partiellement récupérable (carburant, facture à plusieurs taux)." : ", ou une facture à plusieurs taux."),
      justification: "La TVA d'une facture se calcule sur le HT au taux de l'opération. Un rapport TVA/HT hors des taux légaux signale une erreur de saisie du HT ou de la TVA, sauf facture à plusieurs taux, qu'il faut alors pouvoir justifier ligne par ligne.",
      montant: tva - attendu,
      piste: { titre: "TVA de la pièce " + (e.piece || e.num), lignes: [["", "TVA comptabilisée", tva], ["−", "TVA attendue au taux de " + tauxFr + " % " + (ttc > 0 ? "sur un TTC de " + euros(ttc) : "sur un HT de " + euros(ht)), attendu], ["=", "Écart", tva - attendu]], note: "Taux constaté : " + String(taux).replace(".", ",") + " % du HT." },
      details: e.lignes.map(refLigne) });
  }
  function controleDatePiece(e, ex, rv, R) {
    var pd = e.pieceDate;
    if (!pd || !ex.debut) return;
    var hors = (rang(pd) < rang(ex.debut) || (ex.fin && rang(pd) > rang(ex.fin)));
    var ecart = Math.abs(jour(pd) - jour(e.date));
    if (!hors && ecart <= R.ecartPiece) return;
    rv.ajoute({ controle: "24", categorie: CATEGORIES.ventes, importance: hors ? "rouge" : "jaune", cle: e.cle,
      compte: "Journal " + e.journal + " n° " + e.num + " (pièce " + (e.piece || "?") + ")",
      correction: hors
        ? "La pièce est datée du " + dateFr(pd) + ", hors de l'exercice (" + dateFr(ex.debut) + " au " + dateFr(ex.fin) + "). Vérifier la date de la facture et l'exercice de rattachement."
        : "La pièce est datée du " + dateFr(pd) + " et l'écriture du " + dateFr(e.date) + " (" + ecart + " jours d'écart). Vérifier la date saisie.",
      justification: "Une écriture se rattache à l'exercice et à la période de TVA de la facture qu'elle enregistre (principe d'indépendance des exercices). Une date de pièce éloignée de la date d'écriture fausse la déclaration de TVA du mois et peut faire glisser un produit sur le mauvais exercice.",
      details: [refLigne(e.lignes[0])] });
  }

  // 31 à 33 : doublons
  function controlesDoublons(ecr, rv, R, tresorerie) {
    var achats = ecr.filter(function (e) { return e.achat; }).map(function (e) {
      var l = e.lignes.filter(function (x) { return commence(x.compte, ["40"]); })[0];
      return { e: e, tiers: tiersDe(l), nom: nomTiers(l), ttc: somme(e, ["40"], "credit") };
    });
    var norm = function (p) { return String(p || "").toUpperCase().replace(/[\s.\-_\/]/g, ""); };
    var ventil = function (e) {
      var m = {};
      e.lignes.forEach(function (l) { if (commence(l.compte, ["6", "2", "4456"])) m[l.compte] = (m[l.compte] || 0) + l.debit - l.credit; });
      return Object.keys(m).sort().map(function (k) { return k + "=" + m[k]; }).join(";");
    };
    for (var i = 0; i < achats.length; i++) for (var j = i + 1; j < achats.length; j++) {
      var a = achats[i], b = achats[j];
      if (a.tiers !== b.tiers || a.ttc !== b.ttc || !a.ttc) continue;
      var ecartJ = Math.abs(jour(a.e.date) - jour(b.e.date)), proche = ecartJ <= R.ecartDoublon;
      var ra = norm(a.e.piece), rb = norm(b.e.piece), importance = null, motif = "";
      if (ra && rb && ra === rb) {
        // Même référence : une référence de facture (avec un chiffre) à moins de 25 jours ; une référence
        // générique (loyer « Bail » chaque mois) seulement si les dates sont proches.
        if ((/\d/.test(ra) && ecartJ < 25) || proche) { importance = "rouge"; motif = " sous la même référence " + a.e.piece; }
      } else if (ra && rb) {
        // Références différentes : deux factures, sauf si tout est identique (montants par compte).
        if (proche && ventil(a.e) === ventil(b.e)) { importance = "jaune"; motif = " ventilées à l'identique, sous deux références (" + a.e.piece + " et " + b.e.piece + ")"; }
      } else if (proche) { importance = "rouge"; motif = " à " + ecartJ + " jour(s) d'intervalle, dont l'une sans référence"; }
      if (!importance) continue;
      rv.ajoute({ controle: "31", categorie: CATEGORIES.doublons, importance: importance, cle: [a.e.cle, b.e.cle].sort().join("+"),
        compte: a.nom,
        correction: "Deux factures d'achat de " + euros(a.ttc) + motif + ". " + (importance === "rouge"
          ? "Vérifier sur les pièces ; si c'est la même facture, supprimer l'une des deux saisies."
          : "Vérifier sur les pièces s'il s'agit de deux factures distinctes ou de l'échéance suivante (charge constatée d'avance en 486 si elle dépasse la clôture) ; supprimer l'une des saisies s'il s'agit de la même facture."),
        justification: "Une facture saisie deux fois double la charge et la TVA déductible, et le fournisseur paraît créancier à tort. Le risque est fréquent quand la même facture arrive par courrier et par courriel, ou par la reconnaissance automatique de pièces. Deux références distinctes rendent le doublon moins probable sans l'exclure.",
        montant: a.ttc, details: [refLigne(a.e.lignes[0]), refLigne(b.e.lignes[0])] });
    }
    var ventes = ecr.filter(function (e) { return e.vente && (!tresorerie || !e.tresorerie); }).map(function (e) {
      var l = e.lignes.filter(function (x) { return commence(x.compte, ["41"]); })[0] || e.lignes.filter(function (x) { return commence(x.compte, ["53", "511"]); })[0];
      return { e: e, tiers: tiersDe(l), nom: nomTiers(l), ttc: somme(e, ["41", "53", "511"], "debit") };
    });
    for (i = 0; i < ventes.length; i++) for (j = i + 1; j < ventes.length; j++) {
      var v = ventes[i], w = ventes[j];
      if (v.tiers !== w.tiers || v.ttc !== w.ttc || !v.ttc || rang(v.e.date) !== rang(w.e.date)) continue;
      rv.ajoute({ controle: "32", categorie: CATEGORIES.doublons, importance: "rouge", cle: [v.e.cle, w.e.cle].sort().join("+"),
        compte: v.nom,
        correction: "Deux ventes de " + euros(v.ttc) + " au même client le " + dateFr(v.e.date) + " (pièces " + (v.e.piece || "?") + " et " + (w.e.piece || "?") + "). Vérifier qu'il s'agit bien de deux factures distinctes.",
        justification: "Une vente saisie deux fois gonfle le chiffre d'affaires et la TVA collectée, et laisse au client un solde qu'il ne doit pas : la relance qui suivrait le mettrait en difficulté avec son client.",
        montant: v.ttc, details: [refLigne(v.e.lignes[0]), refLigne(w.e.lignes[0])] });
    }
    var banque = [];
    ecr.forEach(function (e) {
      if (e.an) return;
      e.lignes.forEach(function (l) { if (commence(l.compte, ["512"])) banque.push({ e: e, l: l }); });
    });
    var parCle = {};
    banque.forEach(function (x) {
      var k = x.l.compte + "|" + rang(x.l.date) + "|" + x.l.debit + "|" + x.l.credit + "|" + String(x.l.libelle).toLowerCase().replace(/\s+/g, " ").trim();
      (parCle[k] = parCle[k] || []).push(x);
    });
    Object.keys(parCle).forEach(function (k) {
      var g = parCle[k];
      var ecrs = {};
      g.forEach(function (x) { ecrs[x.e.cle] = 1; });
      if (Object.keys(ecrs).length < 2) return;
      var l = g[0].l;
      rv.ajoute({ controle: "33", categorie: CATEGORIES.doublons, importance: "jaune", cle: k,
        compte: compteCourt(l.compte) + " " + (l.compteLib || "Banque"),
        correction: g.length + " mouvements bancaires identiques le " + dateFr(l.date) + " (" + euros(l.debit || l.credit) + ", « " + l.libelle + " »). Pointer avec le relevé : si le relevé n'en porte qu'un, supprimer le doublon.",
        justification: "Le compte de banque doit reproduire le relevé, ligne pour ligne. Un mouvement importé deux fois (relevé chargé deux fois, synchronisation bancaire) fausse le solde de trésorerie et le rapprochement bancaire.",
        montant: l.debit || l.credit, details: g.map(function (x) { return refLigne(x.l); }) });
    });
  }

  // 41 à 43 : comptes de tiers
  function controlesTiers(lignes, ex, rv, R) {
    var tiers = lignes.filter(function (l) { return estTiers(l.compte); });
    if (!tiers.length) return;
    var lettrees = tiers.filter(function (l) { return l.lettrage; }).length;
    var limite = jour(ex.arrete) - R.delaiLettrage;
    var comptes = {};
    tiers.forEach(function (l) {
      var k = l.compte + "|" + l.aux;
      (comptes[k] = comptes[k] || { nom: nomTiers(l), client: estClient(l.compte), lignes: [] }).lignes.push(l);
    });
    if (!lettrees) {
      rv.ajoute({ controle: "41", categorie: CATEGORIES.lettrage, importance: "rouge", cle: "aucun",
        compte: "Comptes 401 et 411",
        correction: "Aucune ligne de tiers n'est lettrée. Lettrer les comptes clients et fournisseurs (facture avec règlement) avant toute analyse des soldes.",
        justification: "Le lettrage rapproche chaque facture de son règlement : c'est lui qui montre ce qui reste dû. Sans lettrage, on ne peut ni relancer les impayés, ni justifier les soldes à la clôture, ni repérer un doublon ou un règlement mal affecté.",
        details: [] });
    }
    Object.keys(comptes).forEach(function (k) {
      var c = comptes[k];
      var ouvertes = c.lignes.filter(function (l) { return !l.lettrage; });
      var solde = c.lignes.reduce(function (s, l) { return s + l.debit - l.credit; }, 0);
      // 41 : non lettré ancien (hors paires de même montant, traitées par le contrôle 42)
      if (lettrees) {
        // 42 : débit et crédit de même montant non lettrés
        var deb = ouvertes.filter(function (l) { return l.debit > 0; }), cre = ouvertes.filter(function (l) { return l.credit > 0; });
        var paires = [], pris = {};
        deb.forEach(function (d) {
          for (var i = 0; i < cre.length; i++) if (!pris[i] && cre[i].credit === d.debit) { pris[i] = 1; paires.push([d, cre[i]]); break; }
        });
        var apparies = {};
        paires.forEach(function (p) { apparies[p[0].ligne] = 1; apparies[p[1].ligne] = 1; });
        var vieilles = ouvertes.filter(function (l) { return jour(l.date) < limite && !apparies[l.ligne]; });
        if (vieilles.length) {
          var tot = vieilles.reduce(function (s, l) { return s + l.debit - l.credit; }, 0);
          rv.ajoute({ controle: "41", categorie: CATEGORIES.lettrage, importance: Math.abs(tot) >= 100000 ? "rouge" : Math.abs(tot) >= 5000 ? "jaune" : "vert", cle: k,
            compte: c.nom,
            correction: vieilles.length + " ligne" + (vieilles.length > 1 ? "s" : "") + " non lettrée" + (vieilles.length > 1 ? "s" : "") + " de plus de " + R.delaiLettrage + " jours (net " + euros(tot) + "). " + (c.client ? "Rechercher l'encaissement ; à défaut, relancer le client et apprécier le risque d'impayé." : "Rechercher le règlement ; à défaut, demander un relevé au fournisseur."),
            justification: "Une ligne non lettrée depuis plus de " + R.delaiLettrage + " jours est soit une facture impayée, soit un règlement mal affecté. Le délai de paiement de droit commun est de 60 jours au plus (code de commerce, art. L441-10) : au-delà, la créance devient douteuse ou le règlement a été imputé ailleurs.",
            montant: tot,
            piste: { titre: "Non lettré ancien – " + c.nom, lignes: vieilles.slice(0, 20).map(function (l, i) { return [i ? (l.debit - l.credit < 0 ? "−" : "+") : "", (l.piece || l.num) + " du " + dateFr(l.date), i ? Math.abs(l.debit - l.credit) : l.debit - l.credit]; }).concat(vieilles.length <= 20 ? [["=", "Net non lettré", tot]] : []) },
            details: vieilles.map(refLigne) });
        }
        if (paires.length) {
          rv.ajoute({ controle: "42", categorie: CATEGORIES.lettrage, importance: "vert", cle: k,
            compte: c.nom,
            correction: paires.length + " débit" + (paires.length > 1 ? "s" : "") + " et crédit" + (paires.length > 1 ? "s" : "") + " de même montant restent non lettrés (" + paires.slice(0, 4).map(function (p) { return euros(p[0].debit); }).join(", ") + (paires.length > 4 ? "…" : "") + "). Les lettrer s'ils se correspondent.",
            justification: "Un débit et un crédit de même montant sur le même tiers sont presque toujours une facture et son règlement. Les lettrer allège le compte et fait ressortir ce qui reste vraiment ouvert.",
            details: [].concat.apply([], paires.map(function (p) { return p.map(refLigne); })) });
        }
      }
      // 43 : solde inversé
      var inverse = c.client ? solde < -100 : (estFournisseur(k) && solde > 100);
      if (inverse) {
        rv.ajoute({ controle: "43", categorie: CATEGORIES.lettrage, importance: Math.abs(solde) >= 5000 ? "jaune" : "vert", cle: k,
          compte: c.nom,
          correction: (c.client ? "Client créditeur de " : "Fournisseur débiteur de ") + euros(Math.abs(solde)) + ". Rechercher un règlement en double, un avoir non imputé ou une facture non saisie ; reclasser en " + (c.client ? "419 (avance ou avoir à rembourser)" : "409 (avance ou avoir à recevoir)") + " s'il est justifié.",
          justification: "Un client doit normalement à l'entreprise (solde débiteur) et l'entreprise doit à son fournisseur (solde créditeur). Le sens inverse traduit une anomalie de saisie ou une situation particulière (acompte, avoir) qui se présente au bilan dans les comptes 409 et 419 (PCG, art. 1214-40 et 1214-41).",
          montant: solde,
          piste: { titre: "Solde de " + c.nom, lignes: [["", "Débits", c.lignes.reduce(function (s, l) { return s + l.debit; }, 0)], ["−", "Crédits", c.lignes.reduce(function (s, l) { return s + l.credit; }, 0)], ["=", "Solde", solde]] },
          details: [] });
      }
    });
  }

  // 51 et 52 : caisse
  function finDeMois(d) { return d.j === new Date(Date.UTC(d.a, d.m, 0)).getUTCDate(); }
  function controlesCaisse(lignes, ecr, ex, rv, R) {
    var ventes = {};
    ecr.forEach(function (e) { if (e.vente) ventes[e.cle] = 1; });
    var caisses = {};
    lignes.forEach(function (l) { if (commence(l.compte, ["53"])) (caisses[l.compte] = caisses[l.compte] || []).push(l); });
    Object.keys(caisses).forEach(function (compte) {
      var ls = caisses[compte].slice().sort(function (a, b) { return rang(a.date) - rang(b.date) || (estAN(b) - estAN(a)); });
      var nom = compteCourt(compte) + " " + (ls[0].compteLib || "Caisse");
      var parJour = [], cur = null, solde = 0;
      ls.forEach(function (l) {
        if (!cur || rang(cur.date) !== rang(l.date)) { cur = { date: l.date, avant: solde, entrees: 0, sorties: 0 }; parJour.push(cur); }
        cur.entrees += l.debit; cur.sorties += l.credit; solde += l.debit - l.credit; cur.apres = solde;
      });
      // Recettes centralisées en fin de mois (ticket Z mensuel) : le solde au jour le jour n'a pas de
      // sens, seul compte le solde de fin de mois (et celui de la date d'arrêté).
      var debits = 0, debitsZ = 0;
      ls.forEach(function (l) { if (estAN(l)) return; debits += l.debit; if (ventes[l.journal + "|" + l.num] && finDeMois(l.date)) debitsZ += l.debit; });
      var centralisee = debits > 0 && debitsZ >= debits * 0.8;
      if (centralisee) {
        parJour = parJour.filter(function (j, i) { var s2 = parJour[i + 1]; return !s2 || s2.date.m !== j.date.m || s2.date.a !== j.date.a; });
        rv.ajoute({ controle: "51", categorie: CATEGORIES.caisse, importance: "vert", cle: compte + "|centralisee",
          compte: nom,
          correction: "Les recettes en espèces sont comptabilisées en une fois en fin de mois (" + Math.round(debitsZ * 100 / debits) + " % des entrées en caisse). Le solde n'est donc contrôlé qu'en fin de mois. Demander le brouillard de caisse pour s'assurer d'une tenue au jour le jour.",
          justification: "Les recettes au comptant doivent être enregistrées jour par jour (code de commerce, art. R123-174 ; BOI-BIC-DECLA-30-10-20-40). Une centralisation mensuelle est admise si un brouillard de caisse quotidien la justifie ; sans lui, la comptabilité peut être jugée non probante.",
          details: [] });
      }
      var negatifs = parJour.filter(function (j) { return j.apres < 0; });
      if (negatifs.length) {
        var pire = negatifs.reduce(function (a, b) { return b.apres < a.apres ? b : a; });
        rv.ajoute({ controle: "51", categorie: CATEGORIES.caisse, importance: "rouge", cle: compte,
          compte: nom,
          correction: "La caisse est créditrice " + negatifs.length + (centralisee ? " fin" + (negatifs.length > 1 ? "s" : "") + " de mois" : " jour" + (negatifs.length > 1 ? "s" : "")) + ", la première fois le " + dateFr(negatifs[0].date) + " ; au pire " + euros(pire.apres) + " le " + dateFr(pire.date) + ". Rechercher les recettes en espèces non saisies, ou des dépenses payées en réalité par un autre moyen (carte, compte personnel).",
          justification: "On ne peut pas sortir de la caisse plus d'espèces qu'elle n'en contient : son solde est débiteur ou nul (PCG, compte 53 « Caisse », titre XII, p. 174). Un solde créditeur est le signe d'une caisse non tenue au jour le jour ou de recettes omises, et peut conduire à écarter la comptabilité lors d'un contrôle fiscal.",
          montant: pire.apres,
          piste: { titre: "Caisse au " + dateFr(pire.date), lignes: [["", "Solde de la veille", pire.avant], ["+", "Encaissements du jour", pire.entrees], ["−", "Décaissements du jour", pire.sorties], ["=", "Solde du soir", pire.apres]] },
          details: negatifs.map(function (j) { return { date: dateFr(j.date), libelle: "Solde du soir", debit: 0, credit: -j.apres }; }) });
      }
      var hauts = parJour.filter(function (j) { return j.apres > R.plafondCaisse; });
      if (hauts.length) {
        var max = hauts.reduce(function (a, b) { return b.apres > a.apres ? b : a; });
        rv.ajoute({ controle: "52", categorie: CATEGORIES.caisse, importance: "jaune", cle: compte,
          compte: nom,
          correction: "La caisse dépasse " + euros(R.plafondCaisse) + " pendant " + hauts.length + " jour" + (hauts.length > 1 ? "s" : "") + " (au plus " + euros(max.apres) + " le " + dateFr(max.date) + "). Vérifier les remises en banque oubliées et demander un comptage de caisse.",
          justification: "Un solde de caisse élevé est rarement réel : il cache souvent des remises d'espèces en banque non saisies ou des dépenses non comptabilisées. Il expose aussi l'entreprise au vol et à la critique en cas de contrôle. Le procès-verbal de comptage permet de confirmer le solde.",
          montant: max.apres,
          piste: { titre: "Caisse au " + dateFr(max.date), lignes: [["", "Solde de la veille", max.avant], ["+", "Encaissements du jour", max.entrees], ["−", "Décaissements du jour", max.sorties], ["=", "Solde du soir", max.apres]] },
          details: [] });
      }
    });
  }

  // 61 et 62 : comptes d'attente
  function controlesAttente(lignes, rv) {
    var comptes = {};
    lignes.forEach(function (l) { if (commence(l.compte, ["471", "472", "473"])) (comptes[l.compte] = comptes[l.compte] || []).push(l); });
    var tiersOuverts = lignes.filter(function (l) { return estTiers(l.compte) && !l.lettrage; });
    Object.keys(comptes).forEach(function (compte) {
      var ls = comptes[compte];
      var solde = ls.reduce(function (s, l) { return s + l.debit - l.credit; }, 0);
      var ouvertes = ls.filter(function (l) { return !l.lettrage; });
      if (!solde && !ouvertes.length) return;
      var nom = compteCourt(compte) + " " + (ls[0].compteLib || "Compte d'attente");
      rv.ajoute({ controle: "61", categorie: CATEGORIES.attente, importance: Math.abs(solde) >= 100000 ? "rouge" : "jaune", cle: compte,
        compte: nom,
        correction: "Solde de " + euros(solde) + " sur " + ouvertes.length + " ligne" + (ouvertes.length > 1 ? "s" : "") + " en attente. Identifier chaque opération (relevé, pièce, client) et la reclasser dans le compte définitif.",
        justification: "Le compte d'attente ne sert qu'à titre exceptionnel, pour une opération qu'on ne sait pas encore imputer ; elle doit rejoindre son compte définitif dans les moindres délais, et le compte est soldé à la clôture (PCG, art. 1214-47). Un solde qui dure fausse les comptes de tiers, les charges ou les produits.",
        montant: solde,
        piste: { titre: "Solde de " + nom, lignes: [["", "Débits", ls.reduce(function (s, l) { return s + l.debit; }, 0)], ["−", "Crédits", ls.reduce(function (s, l) { return s + l.credit; }, 0)], ["=", "Solde", solde]] },
        details: ouvertes.map(refLigne) });
      // 62 : pistes de correspondance
      ouvertes.forEach(function (l) {
        var montant = l.debit || l.credit;
        var cand = tiersOuverts.filter(function (t) { return l.credit ? t.debit === montant : t.credit === montant; });
        if (!cand.length) return;
        var t = cand[0];
        rv.ajoute({ controle: "62", categorie: CATEGORIES.attente, importance: "vert", cle: compte + "|" + l.ligne,
          compte: nom + " → " + nomTiers(t),
          correction: "La ligne du " + dateFr(l.date) + " (" + euros(montant) + ", « " + l.libelle + " ») correspond peut-être à la pièce " + (t.piece || t.num) + " du " + dateFr(t.date) + (cand.length > 1 ? " (" + cand.length + " pistes possibles)" : "") + ". Si c'est confirmé, reclasser en " + compteCourt(t.compte) + (t.aux ? " " + t.aux : "") + " puis lettrer.",
          justification: "Un montant en attente qui égale une facture non lettrée est le plus souvent son règlement. Le rapprochement par le montant est une piste, pas une preuve : la confirmer avec le relevé bancaire ou l'avis de paiement avant de reclasser.",
          montant: montant, details: [refLigne(l)].concat(cand.slice(0, 3).map(refLigne)) });
      });
    });
  }

  // 72 : TVA déduite sur des dépenses exclues ; 71 pour les achats
  var EXCLUSIONS = [
    { test: function (l) { return commence(l.compte, ["6234"]); }, cle: "cadeaux", texte: "cadeaux", seuilTtc: 7300,
      correction: "TVA déduite sur des cadeaux. Elle n'est récupérable que pour les cadeaux de faible valeur (73 € TTC au plus par bénéficiaire et par an) ; au-delà, la réintégrer dans la charge.",
      justification: "La TVA sur les biens cédés sans contrepartie est exclue du droit à déduction, sauf objets de très faible valeur (CGI, ann. II, art. 206 IV-2-3° ; seuil de 73 € TTC par bénéficiaire et par an). Il faut donc connaître le bénéficiaire et la valeur unitaire." },
    { test: function (l) { return commence(l.compte, ["625"]) && /h[oô]tel|logement|nuit[ée]e|airbnb|h[ée]bergement/i.test(l.libelle); }, cle: "logement", texte: "logement",
      correction: "TVA déduite sur un hébergement. La TVA sur le logement des dirigeants et du personnel n'est pas récupérable : la réintégrer dans la charge.",
      justification: "Les dépenses de logement ou d'hébergement des dirigeants et du personnel sont exclues du droit à déduction (CGI, ann. II, art. 206 IV-2-1°). Les frais de restaurant, en revanche, ouvrent droit à déduction sur facture." },
    { test: function (l) { return commence(l.compte, ["2182"]); }, cle: "vehicule", texte: "véhicule",
      correction: "TVA déduite sur l'achat d'un matériel de transport. Vérifier qu'il s'agit d'un véhicule utilitaire ; pour une voiture de tourisme, la TVA n'est pas récupérable et s'ajoute au coût de l'immobilisation.",
      justification: "Les véhicules conçus pour transporter des personnes sont exclus du droit à déduction, sauf activité de transport ou de location (CGI, ann. II, art. 206 IV-2-6°). La carte grise (genre « VP » ou « CTTE ») tranche la question." },
    { test: function (l) { return commence(l.compte, ["606", "6022", "625"]) && /essence|sp ?9[58]|e10|e85|super|sans plomb|carburant/i.test(l.libelle) && !/gazole|gasoil|diesel/i.test(l.libelle); }, cle: "essence", texte: "carburant",
      correction: "TVA déduite à 100 % sur un carburant. Pour l'essence et le gazole utilisés dans un véhicule de tourisme, la TVA n'est déductible qu'à 80 % : réintégrer 20 % de la TVA dans la charge.",
      justification: "La TVA sur les carburants des véhicules de tourisme est déductible à 80 % (CGI, art. 298, 4-1°) ; elle l'est à 100 % pour les véhicules utilitaires. Le libellé seul ne suffit pas : vérifier le véhicule concerné.", plein: true }
  ];
  function controlesTvaAchats(ecr, rv, R, sansTaux) {
    ecr.forEach(function (e) {
      if (!e.achat) return;
      var tva = somme(e, ["4456"], "debit");
      var ht = somme(e, ["6", "2"], "debit");
      if (tva <= 0) return;
      if (!(sansTaux && sansTaux(e))) controleTaux(e, ht, tva, "achat", rv, R);
      EXCLUSIONS.forEach(function (x) {
        var vise = e.lignes.filter(x.test);
        if (!vise.length) return;
        var base = vise.reduce(function (s, l) { return s + l.debit - l.credit; }, 0);
        if (x.plein && Math.abs(Math.round(base * 0.2) - tva) > R.toleranceTva) return; // déjà à 80 % ou taux différent
        if (x.seuilTtc && base + tva <= x.seuilTtc) return; // cadeau de faible valeur : TVA récupérable
        rv.ajoute({ controle: "72", categorie: CATEGORIES.tva, importance: "jaune", cle: e.cle + "|" + x.cle,
          compte: compteCourt(vise[0].compte) + " " + (vise[0].compteLib || x.texte) + " – " + (e.titre || "pièce " + (e.piece || e.num)),
          correction: x.correction, justification: x.justification, montant: tva,
          details: e.lignes.map(refLigne) });
      });
    });
  }

  // 73 et 82 : TVA déclarée, OD de TVA par période
  function controlesTvaPeriodes(ecr, ex, regime, rv, R) {
    if (regime === "aucun") return;
    var od = ecr.filter(function (e) { return e.odTva; });
    var hors = ecr.filter(function (e) { return !e.odTva && !e.an; });
    if (regime === "ca12") {
      var acomptes = ecr.filter(function (e) { return !e.an && e.lignes.some(function (l) { return commence(l.compte, ["44581"]) && l.debit > 0; }); });
      var dues = [{ m: 7, lib: "juillet" }, { m: 12, lib: "décembre" }].filter(function (x) {
        var d = { a: ex.arrete.a, m: x.m, j: 25 };
        return jour(d) + 10 <= jour(ex.arrete) && rang(d) >= rang(ex.debut);
      });
      dues.forEach(function (x) {
        if (acomptes.some(function (e) { return e.date.m === x.m || e.date.m === x.m + 1; })) return;
        rv.ajoute({ controle: "82", categorie: CATEGORIES.od, importance: "jaune", cle: "ca12|" + x.m,
          compte: "44581 Acomptes de TVA",
          correction: "Aucun acompte de TVA de " + x.lib + " n'est comptabilisé. Vérifier le paiement sur le relevé bancaire et l'imputer en 44581.",
          justification: "Au régime simplifié, la TVA se paie par deux acomptes, en juillet et en décembre, avant la déclaration annuelle CA12 (CGI, art. 287, 3). Un acompte non imputé en 44581 fausse la dette de TVA et se retrouve souvent en compte d'attente.",
          details: [] });
      });
      return;
    }
    var periodes = periodesTva(regime, ex);
    // Rattache chaque OD à sa période : d'après le mois cité dans le libellé, sinon d'après sa date
    // (une OD datée avant le 25 du mois enregistre en principe la déclaration du mois précédent).
    var toutes = periodesTva(regime, { debut: ex.debut, arrete: deJour(jour(ex.arrete) + 400) });
    var rattache = {};
    od.forEach(function (e) {
      var texte = (e.libelle + " " + e.lignes.map(function (l) { return l.libelle; }).join(" ")).toLowerCase();
      var cible = null;
      MOIS.forEach(function (nom, i) {
        if (cible) return;
        if (new RegExp("(^|[^a-zé])" + nom + "([^a-zé]|$)").test(texte)) {
          var a = e.date.a - (i + 1 > e.date.m ? 1 : 0);
          var an = /(20\d\d)/.exec(texte);
          cible = { a: an ? +an[1] : a, m: i + 1, j: 15 };
        }
      });
      if (!cible) cible = e.date.j >= 25 ? e.date : deJour(jour({ a: e.date.a, m: e.date.m, j: 1 }) - 1);
      toutes.forEach(function (p) {
        if (rang(cible) >= rang(p.debut) && rang(cible) <= rang(p.fin)) (rattache[rang(p.debut)] = rattache[rang(p.debut)] || []).push(e);
      });
    });
    var ecarts = [];
    periodes.forEach(function (p) {
      var a = jour(p.debut), b = jour(p.fin);
      var ods = rattache[rang(p.debut)] || [];
      if (!ods.length) {
        rv.ajoute({ controle: "82", categorie: CATEGORIES.od, importance: "rouge", cle: "tva|" + rang(p.debut),
          compte: "445 TVA – " + libPeriode(p),
          correction: "Pas d'OD de TVA pour " + libPeriode(p) + ". Passer l'écriture de liquidation d'après la déclaration déposée (soldes des 4457 et 4456 vers 44551 ou 44567).",
          justification: "Chaque déclaration de TVA se traduit par une écriture qui solde la TVA collectée et la TVA déductible de la période vers la TVA à payer (44551) ou le crédit de TVA (44567) (PCG, art. 1214-44). Sans elle, on ne peut pas rapprocher la comptabilité des déclarations, et le paiement à l'État reste en suspens.",
          details: [] });
        return;
      }
      // 73 : TVA collectée de la période comparée à la TVA déclarée (débit 4457 de l'OD)
      var collectee = 0;
      hors.forEach(function (e) {
        var j = jour(e.date);
        if (j < a || j > b) return;
        collectee += somme(e, ["4457"], "credit");
      });
      var declaree = ods.reduce(function (s, e) { return s + somme(e, ["4457"], "debit"); }, 0);
      ecarts.push({ p: p, ods: ods, collectee: collectee, declaree: declaree, ecart: collectee - declaree });
    });
    // Des écarts qui s'annulent sur plusieurs périodes sont un décalage de rattachement (vente ou
    // encaissement comptabilisé un mois, déclaré le suivant) : un seul point, en vert.
    var suite = [], cumul = 0;
    ecarts.forEach(function (x) {
      if (!suite.length && Math.abs(x.ecart) <= R.toleranceTva) return;
      suite.push(x); cumul += x.ecart;
      if (suite.length > 1 && Math.abs(cumul) <= R.toleranceTva) {
        var de = libPeriode(suite[0].p), a = libPeriode(suite[suite.length - 1].p);
        // Un rattrapage étalé (plus de deux périodes) ou un premier écart important reste à vérifier.
        var etale = suite.filter(function (y) { return Math.abs(y.ecart) > R.toleranceTva; }).length > 2 || Math.abs(suite[0].ecart) >= 100000;
        rv.ajoute({ controle: "73", categorie: CATEGORIES.tva, importance: etale ? "jaune" : "vert", cle: "tva-compense|" + rang(suite[0].p.debut),
          compte: "4457 TVA collectée – " + de + " à " + a,
          correction: "Les écarts entre TVA collectée comptabilisée et TVA déclarée se compensent de " + de + " à " + a + " (" +
            suite.map(function (y) { return libPeriode(y.p) + " " + euros(y.ecart); }).join(", ") + "). Vérifier qu'il s'agit d'un décalage de date (opération comptabilisée sur un mois, déclarée sur le suivant) ; aucun rappel de TVA n'est à prévoir.",
          justification: "Un écart qui s'annule sur les périodes suivantes ne change pas le total de TVA due : elle a été déclarée, mais sur une autre période. Il faut vérifier que chaque opération est rattachée à la bonne déclaration (date de facture en engagement, date d'encaissement en trésorerie). Un rattrapage étalé sur plusieurs mois ou portant sur un montant important constitue un retard de paiement, passible de l'intérêt de retard (CGI, art. 1727).",
          montant: etale ? suite[0].ecart : 0,
          piste: { titre: "Écarts de TVA collectée de " + de + " à " + a, lignes: suite.map(function (y, i) { return [i ? (y.ecart < 0 ? "−" : "+") : "", "Écart de " + libPeriode(y.p), i ? Math.abs(y.ecart) : y.ecart]; }).concat([["=", "Écart cumulé", cumul]]) },
          details: [] });
        suite = []; cumul = 0;
      }
    });
    suite.forEach(function (x) {
      var p = x.p, ods = x.ods, collectee = x.collectee, declaree = x.declaree;
      if (Math.abs(x.ecart) > R.toleranceTva) {
        rv.ajoute({ controle: "73", categorie: CATEGORIES.tva, importance: Math.abs(collectee - declaree) >= 10000 ? "rouge" : "jaune", cle: "tva|" + rang(p.debut),
          compte: "4457 TVA collectée – " + libPeriode(p),
          correction: "La TVA collectée comptabilisée (" + euros(collectee) + ") diffère de la TVA reprise dans l'OD de déclaration (" + euros(declaree) + "), soit " + euros(collectee - declaree) + ". Rapprocher la déclaration du grand livre : vente saisie après le dépôt, erreur de déclaration ou OD erronée.",
          justification: "La TVA déclarée doit correspondre à la TVA comptabilisée sur la période. Un écart non expliqué devient soit un rappel de TVA (déclaration trop faible), soit une perte (TVA payée en trop). On le corrige sur la déclaration suivante ou par une déclaration rectificative.",
          montant: collectee - declaree,
          piste: { titre: "TVA collectée – " + libPeriode(p), lignes: [["", "TVA collectée comptabilisée", collectee], ["−", "TVA collectée déclarée (OD)", declaree], ["=", "Écart", collectee - declaree]] },
          details: ods.map(function (e) { return refLigne(e.lignes[0]); }) });
      }
    });
  }

  // 91 : petit matériel passé en charges au-delà du seuil des biens de faible valeur
  function controlesCharges(lignes, rv) {
    lignes.forEach(function (l) {
      if (estAN(l) || !commence(l.compte, ["6063", "6068"]) || l.debit - l.credit < 50000) return;
      rv.ajoute({ controle: "91", categorie: CATEGORIES.charges, importance: "jaune", cle: l.journal + "|" + l.num + "|" + l.ligne,
        compte: compteCourt(l.compte) + " " + (l.compteLib || "Petit équipement") + " – " + dateFr(l.date) + " (pièce " + (l.piece || l.num) + ")",
        correction: "Achat de " + euros(l.debit - l.credit) + " HT passé en charges. Vérifier sur la facture : un bien durable d'une valeur unitaire supérieure à 500 € HT s'immobilise (compte 21) et s'amortit.",
        justification: "Les biens de faible valeur (moins de 500 € HT l'unité) peuvent être passés en charges (BOI-BIC-CHG-20-30-10, § 10). Au-delà, un bien destiné à servir durablement est une immobilisation (PCG, art. 212-1) : le passer en charges minore le résultat de l'exercice.",
        montant: l.debit - l.credit, details: [refLigne(l)] });
    });
  }
  // 83 : charges à payer et produits ou charges constatés d'avance repris en à-nouveau, non extournés
  function controlesExtournes(lignes, ex, rv) {
    var regul = ["408", "418", "4286", "4386", "4486", "4686", "486", "487"];
    var an = lignes.filter(function (l) { return estAN(l) && commence(l.compte, regul) && !l.lettrage && (l.debit || l.credit); });
    var cours = lignes.filter(function (l) { return !estAN(l) && commence(l.compte, regul); });
    var pris = {}, restants = [];
    an.forEach(function (l) {
      var k = -1;
      for (var i = 0; i < cours.length; i++) {
        var c = cours[i];
        if (!pris[i] && c.compte === l.compte && c.debit === l.credit && c.credit === l.debit) { k = i; break; }
      }
      if (k >= 0) pris[k] = 1; else restants.push(l);
    });
    // Extourne globale : une seule écriture qui reprend plusieurs à-nouveaux du même compte.
    var parCompte = {};
    restants.forEach(function (l) { (parCompte[l.compte] = parCompte[l.compte] || { an: 0, inverse: 0 }).an += l.debit - l.credit; });
    cours.forEach(function (c, i) { if (!pris[i] && parCompte[c.compte]) parCompte[c.compte].inverse += c.credit - c.debit; });
    restants.forEach(function (l) {
      var pc = parCompte[l.compte];
      if (pc.an !== 0 && pc.inverse === pc.an) return;
      rv.ajoute({ controle: "83", categorie: CATEGORIES.od, importance: "jaune", cle: l.compte + "|" + l.ligne,
        compte: compteCourt(l.compte) + " " + (l.compteLib || "Régularisation") + " – à-nouveau",
        correction: "L'à-nouveau de " + euros(l.debit || l.credit) + " (" + (l.libelle || "régularisation de clôture") + ") n'est pas extourné dans l'exercice. Passer l'écriture inverse à l'ouverture, ou lettrer l'à-nouveau avec la facture ou l'écriture qui le solde.",
        justification: "Les régularisations de la clôture précédente (factures non parvenues, charges et produits constatés d'avance) s'annulent à l'ouverture de l'exercice suivant (PCG, art. 1214-48 et 1214-41). Sans extourne, la charge ou le produit est compté deux fois.",
        montant: l.debit - l.credit, details: [refLigne(l)] });
    });
  }

  // ---- Comptabilité de trésorerie ------------------------------------------------------------
  // Les recettes et les dépenses sont saisies au relevé : une écriture de banque regroupe souvent
  // toute une journée, avec une ligne de banque centralisée. On reconstitue chaque opération en
  // rassemblant les lignes de même libellé (produit ou charge, et sa TVA).
  function operations(ecr) {
    var out = [];
    ecr.forEach(function (e) {
      if (e.an || !e.tresorerie) return;
      var groupes = {}, ordre = [];
      e.lignes.forEach(function (l) {
        if (commence(l.compte, ["5"])) return;
        var k = String(l.libelle || "").toLowerCase().replace(/\s+/g, " ").trim();
        if (!groupes[k]) { groupes[k] = []; ordre.push(k); }
        groupes[k].push(l);
      });
      ordre.forEach(function (k, i) {
        var lg = groupes[k], o = { ecriture: e, cle: e.cle + "#" + i, journal: e.journal, num: e.num, date: lg[0].date, piece: lg[0].piece, libelle: lg[0].libelle, lignes: lg };
        o.titre = "Banque du " + dateFr(o.date) + " – « " + o.libelle + " »";
        o.ht = somme(o, ["70"], "credit");
        o.tvaVente = somme(o, ["4457"], "credit");
        o.charge = somme(o, ["6", "2"], "debit");
        o.vente = o.ht > 0;
        o.achat = o.charge > 0;
        out.push(o);
      });
    });
    return out;
  }
  function controlesTresorerie(ops, rv, R) {
    // La TVA est souvent saisie sous le libellé d'une autre opération du même jour : on juge d'abord
    // l'écriture de banque entière. Si sa TVA est juste, ses opérations ne donnent ni 23 ni 71.
    var juge = {};
    ops.forEach(function (o) {
      var e = o.ecriture;
      if (juge[e.cle]) return;
      var ht = somme(e, ["70"], "credit"), tva = somme(e, ["4457"], "credit");
      var tvaD = somme(e, ["4456"], "debit"), base = somme(e, ["60", "61", "62", "21", "22", "23"], "debit");
      var l70 = e.lignes.filter(function (l) { return commence(l.compte, ["70"]); }), l4457 = e.lignes.filter(function (l) { return commence(l.compte, ["4457"]); });
      juge[e.cle] = {
        vente: ht > 0 && tva > 0 && (TAUX.some(function (t) { return Math.abs(Math.round(ht * t / 10000) - tva) <= R.toleranceTva; }) ||
          (l70.length >= 2 && l4457.length === l70.length && !tvaOrpheline(l70, l4457, R))),
        achat: tvaD <= Math.round(base * 0.2) + R.toleranceTva
      };
    });
    // 25 : mois sans TVA collectée, alors que les autres mois en portent
    // (totaux pris sur les écritures entières : la TVA d'une recette peut porter le libellé d'une autre)
    var mois = {}, vues = {};
    ops.forEach(function (o) {
      if (!o.vente) return;
      var e = o.ecriture, k = e.date.a * 100 + e.date.m;
      var m = mois[k] = mois[k] || { k: k, ht: 0, tva: 0, ops: [] };
      m.ops.push(o);
      if (vues[e.cle]) return;
      vues[e.cle] = 1;
      m.ht += somme(e, ["70"], "credit"); m.tva += somme(e, ["4457"], "credit");
    });
    var retenus = Object.keys(mois).map(function (k) { return mois[k]; }).filter(function (m) { return m.ht >= 100000; });
    var exclus = {};
    var pct = function (x) { return String(Math.round(x * 1000) / 10).replace(".", ",") + " %"; };
    if (retenus.length >= 3) {
      retenus.forEach(function (m) {
        var autres = retenus.filter(function (x) { return x !== m; }).map(function (x) { return x.tva / x.ht; }).sort(function (a, b) { return a - b; });
        var med = autres.length % 2 ? autres[(autres.length - 1) / 2] : (autres[autres.length / 2 - 1] + autres[autres.length / 2]) / 2;
        if (med < 0.02 || m.tva / m.ht >= med / 4) return;
        m.ops.forEach(function (o) { exclus[o.cle] = 1; });
        var attendu = Math.round(m.ht * med), lib = MOIS[m.k % 100 - 1] + " " + Math.floor(m.k / 100);
        rv.ajoute({ controle: "25", categorie: CATEGORIES.ventes, importance: "rouge", cle: "mois|" + m.k,
          compte: "4457 TVA collectée – recettes de " + lib,
          correction: "Les recettes de " + lib + " (" + euros(m.ht) + ") ne portent que " + euros(m.tva) + " de TVA collectée, soit " + pct(m.tva / m.ht) + ", contre " + pct(med) + " pour les autres mois (médiane). Vérifier la ventilation de la TVA de ce mois et la déclaration correspondante.",
          justification: "Une activité stable garde un rapport TVA collectée / recettes à peu près constant. Un mois qui s'en écarte nettement signale le plus souvent une TVA non ventilée à la saisie : la TVA due n'est alors pas déclarée, ce qui expose à un rappel avec intérêts de retard.",
          montant: attendu - m.tva,
          piste: { titre: "TVA collectée attendue – " + lib, lignes: [["", "Recettes HT du mois au taux habituel de " + pct(med), attendu], ["−", "TVA collectée comptabilisée", m.tva], ["=", "TVA manquante estimée", attendu - m.tva]] },
          details: m.ops.map(function (o) { return refLigne(o.lignes[0]); }) });
      });
    }
    // 23 : recettes sans TVA, regroupées en un seul point
    var sans = ops.filter(function (o) { return o.vente && o.tvaVente === 0 && !juge[o.ecriture.cle].vente && !exclus[o.cle]; });
    if (sans.length) {
      var total = sans.reduce(function (s, o) { return s + o.ht; }, 0);
      rv.ajoute({ controle: "23", categorie: CATEGORIES.ventes, importance: "jaune", cle: "tresorerie-sans-tva",
        compte: "70 Recettes encaissées sans TVA",
        correction: sans.length + " encaissement" + (sans.length > 1 ? "s" : "") + " en produits sans TVA collectée (" + euros(total) + " au total), sur des journées dont la TVA ne couvre pas les recettes. Vérifier pour chacun le motif : exonération, débours, acompte déjà taxé ou remboursement ; à défaut, ventiler la TVA.",
        justification: "En trésorerie, la TVA sur les prestations de services est due à l'encaissement (CGI, art. 269, 2-c) : chaque recette taxable doit porter sa TVA collectée. Une recette sans TVA doit pouvoir être justifiée par un motif d'exonération ou par sa nature (débours, remboursement).",
        montant: total, details: sans.map(function (o) { return refLigne(o.lignes[0]); }) });
    }
    // 71 et 72 : taux et exclusions, sur chaque opération
    ops.forEach(function (o) { if (o.vente && o.tvaVente > 0 && !juge[o.ecriture.cle].vente) controleTaux(o, o.ht, o.tvaVente, "vente", rv, R); });
    controlesTvaAchats(ops, rv, R, function (o) { return juge[o.ecriture.cle].achat; });
    // 31 : même dépense (même libellé, même montant) comptabilisée deux fois à quelques jours d'écart
    var dep = ops.filter(function (o) { return o.achat; });
    var par = {};
    dep.forEach(function (o) {
      var k = String(o.libelle).toLowerCase().replace(/\s+/g, " ").trim() + "|" + o.charge;
      (par[k] = par[k] || []).push(o);
    });
    Object.keys(par).forEach(function (k) {
      var g = par[k].sort(function (a, b) { return jour(a.date) - jour(b.date); });
      for (var i = 1; i < g.length; i++) {
        var a = g[i - 1], b = g[i];
        if (jour(b.date) - jour(a.date) > R.ecartDoublon) continue;
        rv.ajoute({ controle: "31", categorie: CATEGORIES.doublons, importance: "rouge", cle: [a.cle, b.cle].sort().join("+"),
          compte: compteCourt(a.lignes[0].compte) + " " + (a.lignes[0].compteLib || "Charge") + " – « " + a.libelle + " »",
          correction: "Même dépense de " + euros(a.charge) + " comptabilisée deux fois (" + dateFr(a.date) + " et " + dateFr(b.date) + "). Pointer avec le relevé : si le relevé ne porte qu'un paiement, supprimer le doublon.",
          justification: "En trésorerie, chaque dépense suit le relevé ligne pour ligne. Une opération importée deux fois (relevé chargé deux fois, synchronisation bancaire) double la charge et la TVA déductible.",
          montant: a.charge, details: a.lignes.concat(b.lignes).map(refLigne) });
      }
    });
  }
  function detecteMethode(lignes) {
    var tiers = lignes.filter(function (l) { return !estAN(l) && estTiers(l.compte); }).length;
    return tiers >= 10 ? "engagement" : "tresorerie";
  }

  // 81 : OD de paie mensuelles
  // En trésorerie, les salaires se paient directement par la banque (641 au débit, sans 421) :
  // le mois est couvert dès qu'un salaire y est comptabilisé.
  function controlesPaie(ecr, ex, salaries, tresorerie, rv) {
    if (!salaries) return;
    var paie = ecr.filter(function (e) { return tresorerie ? !e.an && somme(e, ["641", "644"], "debit") > 0 : e.paie; });
    var fin = deJour(jour(ex.arrete) - 31);
    if (rang(fin) < rang(ex.debut)) return;
    var mois = moisListe(ex.debut, fin);
    // Le dernier mois n'est dû que s'il est entièrement écoulé avant l'arrêté.
    mois.forEach(function (x) {
      var fait = paie.some(function (e) { return e.date.a === x.a && e.date.m === x.m; });
      if (fait) return;
      rv.ajoute({ controle: "81", categorie: CATEGORIES.od, importance: "rouge", cle: "paie|" + (x.a * 100 + x.m),
        compte: (tresorerie ? "641 Salaires" : "641 / 421 / 431") + " – paie de " + MOIS[x.m - 1] + " " + x.a,
        correction: tresorerie
          ? "Aucun salaire comptabilisé en " + MOIS[x.m - 1] + " " + x.a + ". Vérifier sur le relevé le virement des salaires du mois et son imputation (641 plutôt qu'un compte d'attente ou un compte de l'exploitant)."
          : "Pas d'écriture de paie pour " + MOIS[x.m - 1] + " " + x.a + ". Demander le journal de paie du mois et passer l'OD (salaires bruts, charges, net à payer).",
        justification: "Les salaires et les charges sociales se rattachent au mois où le travail est fait (indépendance des exercices ; fonctionnement des comptes 42 et 43 : PCG, art. 1214-42 et 1214-43). Un mois manquant sous-estime les charges, fausse les dettes sociales et empêche de rapprocher les DSN.",
        details: [] });
    });
  }

  // ---- Analyse --------------------------------------------------------------------------------
  function analyser(r, options) {
    var R = {};
    Object.keys(REGLAGES).forEach(function (k) { R[k] = options && options[k] != null ? options[k] : REGLAGES[k]; });
    var lignes = (r && r.lignes) || [];
    var rv = new Revue();
    var res = { reglages: R, constats: rv.constats, exercice: null, regimeTva: "aucun", regimeDetecte: "aucun", salaries: false, salariesDetectes: false, methode: "engagement", methodeDetectee: "engagement", nbEcritures: 0 };
    if (!lignes.length) return res;
    var ex = exercice(r, lignes);
    var ecr = ecritures(lignes);
    res.exercice = { debut: dateFr(ex.debut), fin: dateFr(ex.fin), arrete: dateFr(ex.arrete) };
    res.nbEcritures = ecr.length;
    res.regimeDetecte = detecteRegime(ecr);
    res.regimeTva = R.regimeTva === "auto" ? res.regimeDetecte : R.regimeTva;
    res.salariesDetectes = lignes.some(function (l) { return commence(l.compte, ["641", "421", "431"]) && !estAN(l); });
    res.salaries = R.salaries === "auto" ? res.salariesDetectes : R.salaries === "oui";
    res.methodeDetectee = detecteMethode(lignes);
    res.methode = R.methode === "auto" ? res.methodeDetectee : R.methode;
    var tresorerie = res.methode === "tresorerie";

    controlesVentes(ecr, ex, rv, R, tresorerie);
    controlesDoublons(ecr, rv, R, tresorerie);
    if (tresorerie) controlesTresorerie(operations(ecr), rv, R);
    else controlesTiers(lignes, ex, rv, R); // sans comptes de tiers suivis en trésorerie
    controlesCaisse(lignes, ecr, ex, rv, R);
    controlesCharges(lignes, rv);
    if (!tresorerie) controlesExtournes(lignes, ex, rv);
    controlesAttente(lignes, rv);
    controlesTvaAchats(ecr, rv, R);
    controlesTvaPeriodes(ecr, ex, res.regimeTva, rv, R);
    controlesPaie(ecr, ex, res.salaries, tresorerie, rv);

    var ordre = { rouge: 0, jaune: 1, vert: 2 };
    rv.constats.sort(function (a, b) { return ordre[a.importance] - ordre[b.importance] || (a.controle < b.controle ? -1 : a.controle > b.controle ? 1 : 0); });
    res.resume = { rouge: 0, jaune: 0, vert: 0 };
    rv.constats.forEach(function (c) { res.resume[c.importance]++; });
    return res;
  }

  var api = { analyser: analyser, REGLAGES: REGLAGES, CATEGORIES: CATEGORIES, euros: euros };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MoteurSupervision = api;
})(typeof window !== "undefined" ? window : this);
