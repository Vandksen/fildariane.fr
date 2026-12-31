// Moteur de la reprise des subventions d'investissement (page subventions.html).
//
// Règles du PCG (règlement ANC 2014-03, version au 1er janvier 2026) :
//   - art. 312-1, 1° : la subvention qui finance un bien amortissable est reprise sur la même
//     durée et au même rythme que l'amortissement du bien. Reprise de l'exercice = subvention
//     × dotation de l'exercice / montant amortissable ;
//   - art. 312-1, 2° : pour un bien non amortissable, reprise sur la durée d'inaliénabilité du
//     contrat ; sans clause, un dixième de la subvention par exercice ;
//   - comptes : 131 crédité à l'octroi, 139 débité par le crédit de 747 à chaque reprise,
//     131 et 139 soldés l'un par l'autre à la fin (fonctionnement du compte 13).
// Sortie du bien avant la fin du plan : reprise au prorata jusqu'à la sortie, puis solde repris sur
// le même exercice. En cas de cession, ce solde est compris dans le bénéfice imposable
// (BOI-BIC-PDSTK-10-30-10-20, § 130) ; le PCG n'a pas de règle expresse pour la sortie.
//
// Montants en centimes. Dates en objets { a, m, j }. Exercices de douze mois, clos chaque
// année au même jour et au même mois. Prorata du premier exercice en jours, sur une année de
// 360 jours (mois de 30 jours), comme l'amortissement linéaire courant.
// Les arrondis portent sur les cumuls : la somme des dotations égale le montant amortissable,
// la somme des reprises égale la subvention, au centime.
// Le fichier ne touche pas à la page : il sert au navigateur (window.MoteurSubventions) comme
// aux contrôles lancés avec node (scripts/controle-subventions.js).
(function (racine) {
  "use strict";

  var SANS_CLAUSE = 10;   // à défaut de clause d'inaliénabilité : un dixième par exercice

  function finMois(a, m) { return new Date(Date.UTC(a, m, 0)).getUTCDate(); }
  function cle(d) { return d.a * 10000 + d.m * 100 + d.j; }
  function compare(d1, d2) { return cle(d1) - cle(d2); }
  // Date de clôture de l'année a, au jour et au mois donnés. Un jour de fin de mois reste en fin
  // de mois chaque année (28 ou 29 février).
  function clotureAnnee(a, cloture) {
    var dernier = cloture.j >= finMois(cloture.a, cloture.m);
    var fin = finMois(a, cloture.m);
    return { a: a, m: cloture.m, j: dernier ? fin : Math.min(cloture.j, fin) };
  }
  // Première clôture à la date d ou après.
  function premiereCloture(d, cloture) {
    var c = clotureAnnee(d.a, cloture);
    return compare(c, d) >= 0 ? c : clotureAnnee(d.a + 1, cloture);
  }
  // Jours de d1 à d2, les deux inclus, sur la base de 360 jours (mois de 30 jours).
  function jours360(d1, d2) {
    var j1 = Math.min(d1.j, 30);
    var j2 = d2.j >= finMois(d2.a, d2.m) ? 30 : Math.min(d2.j, 30);
    return (d2.a - d1.a) * 360 + (d2.m - d1.m) * 30 + (j2 - j1) + 1;
  }

  function lendemain(d) {
    var t = new Date(Date.UTC(d.a, d.m - 1, d.j + 1));
    return { a: t.getUTCFullYear(), m: t.getUTCMonth() + 1, j: t.getUTCDate() };
  }

  // p : { subvention, type: "amortissable" | "non", cout, duree, inalienabilite (0 : pas de
  //       clause), debut (mise en service ou acquisition), cloture (date de clôture d'un
  //       exercice), attribution (date d'attribution, facultative), sortie (vente ou mise au
  //       rebut du bien, facultative) }
  // Rend { lignes, joursPremier, nbExercices, base, rattrapage, sortie, sortieApres, erreur }.
  // sortie : { date, cloture, jours (de l'exercice), joursTotal (depuis la mise en service), reprise
  // (jusqu'à la sortie), cumul (à la sortie), solde } ; la reprise de sa ligne comprend le solde.
  function calcule(p) {
    var non = p.type === "non";
    if (!(p.subvention > 0)) return { erreur: "Renseignez le montant de la subvention." };
    if (!p.debut) return { erreur: non ? "Renseignez la date d'acquisition du bien." : "Renseignez la date de mise en service du bien." };
    if (!p.cloture) return { erreur: "Renseignez la date de clôture de l'exercice." };
    if (!non) {
      if (!(p.cout > 0)) return { erreur: "Renseignez le coût d'entrée du bien." };
      if (!(p.duree >= 1)) return { erreur: "Renseignez la durée d'amortissement du bien, en années." };
    }
    if (p.sortie && compare(p.sortie, p.debut) < 0) return { erreur: "La sortie du bien ne peut pas précéder " + (non ? "son acquisition." : "sa mise en service.") };
    if (p.sortie && p.attribution && compare(p.sortie, p.attribution) < 0) return { erreur: "Le bien sort avant l'attribution de la subvention : vérifiez les dates." };
    var n = non ? (p.inalienabilite >= 1 ? p.inalienabilite : SANS_CLAUSE) : 0;

    var c0 = premiereCloture(p.debut, p.cloture);
    var joursPremier = non ? null : Math.max(1, Math.min(360, jours360(p.debut, c0)));
    var clotureSortie = p.sortie ? premiereCloture(p.sortie, p.cloture) : null, sortie = null;
    var lignes = [], cumDot = 0, cumRep = 0, k = 0;
    // Bien amortissable : dotations linéaires, prorata du premier exercice. Cumul théorique
    // après k exercices = annuité × (fraction du premier + k), plafonné au montant amortissable.
    var annuite = non ? 0 : p.cout / p.duree, fraction = non ? 0 : joursPremier / 360;
    while (true) {
      var cloture = clotureAnnee(c0.a + k, p.cloture);
      var dotation = null, cible, sort = clotureSortie && compare(cloture, clotureSortie) === 0, jours = null, joursTotal = null;
      if (sort && !non) {
        jours = Math.min(360, jours360(k ? lendemain(clotureAnnee(c0.a + k - 1, p.cloture)) : p.debut, p.sortie));
        joursTotal = k ? joursPremier + (k - 1) * 360 + jours : jours;
      }
      if (non) {
        cible = Math.round(p.subvention * (k + 1) / n);
      } else {
        var cumTheo = sort ? Math.min(p.cout, Math.round(annuite * joursTotal / 360)) : k === 0 ? Math.round(annuite * fraction) : Math.min(p.cout, Math.round(annuite * (fraction + k)));
        dotation = cumTheo - cumDot;
        cumDot = cumTheo;
        cible = Math.round(p.subvention * cumDot / p.cout);
      }
      lignes.push({ cloture: cloture, dotation: dotation, cumulDotation: non ? null : cumDot, reprise: cible - cumRep, cumul: cible });
      if (sort) {
        sortie = { date: p.sortie, cloture: cloture, jours: jours, joursTotal: joursTotal, reprise: cible - cumRep, cumul: cible, solde: p.subvention - cible };
        lignes[k].reprise += sortie.solde;
        lignes[k].cumul = p.subvention;
        lignes[k].sortie = sortie;
      }
      cumRep = cible;
      k++;
      if (sort) break;
      if (non ? k >= n : cumDot >= p.cout) break;
      if (k > 200) return { erreur: "Le plan dépasse 200 exercices : vérifiez la durée." };
    }

    // Subvention attribuée après le premier exercice du plan : les reprises des exercices
    // passés sont rattrapées sur l'exercice d'attribution (la documentation ne tranche pas).
    var rattrapage = null;
    if (p.attribution) {
      var ka = 0;
      while (ka < lignes.length && compare(lignes[ka].cloture, p.attribution) < 0) ka++;
      if (ka >= lignes.length) return { erreur: "La subvention est attribuée après la fin du plan de reprise : elle serait reprise en une fois. Vérifiez les dates." };
      if (ka > 0) {
        var report = 0;
        for (var i = 0; i < ka; i++) { report += lignes[i].reprise; lignes[i].reprise = 0; lignes[i].cumul = 0; lignes[i].avant = true; }
        lignes[ka].reprise += report;
        lignes[ka].rattrapage = report;
        if (lignes[ka].sortie) lignes[ka].sortie.reprise += report;
        rattrapage = { exercice: lignes[ka].cloture, montant: report, nb: ka };
      }
    }
    lignes.forEach(function (l) { l.nette = l.avant ? null : p.subvention - l.cumul; });
    lignes[lignes.length - 1].derniere = true;
    return { lignes: lignes, joursPremier: joursPremier, nbExercices: lignes.length, base: n || null, rattrapage: rattrapage,
             sortie: sortie, sortieApres: !!clotureSortie && !sortie };
  }

  var api = { calcule: calcule, jours360: jours360, premiereCloture: premiereCloture, clotureAnnee: clotureAnnee,
              compare: compare, SANS_CLAUSE: SANS_CLAUSE };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MoteurSubventions = api;
})(typeof window !== "undefined" ? window : this);
