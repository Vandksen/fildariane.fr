// Le Fil d’Ariane — lettrage : lecture du détail collé d'un compte de tiers et recherche des lignes
// dont la somme vaut un montant donné. Partagé par le « Chercheur de combinaisons »
// (combinaisons.html) et la « Revue assistée des tiers » (revue-tiers.html).
//
// Montants en centimes. Le fichier ne touche pas à la page : il sert au navigateur
// (window.Lettrage) comme aux contrôles lancés avec node (scripts/controle-revue-tiers.js).
(function (racine) {
  "use strict";

  // Place des colonnes (à partir de 0) ; -1 : colonne absente.
  // Format court : date, journal, pièce, libellé, débit, crédit (une colonne « compte » en plus : sept colonnes).
  var SIX_COLONNES = { date: 0, journal: 1, piece: 2, libelle: 3, debit: 4, credit: 5, lettrage: -1 };
  var SEPT_COLONNES = { date: 0, journal: 1, piece: 3, libelle: 4, debit: 5, credit: 6, lettrage: -1 };
  // Consultation de compte ACD : Date>, Jnl, Pièce, Facture, Libellé, Débit, Lettrage, Crédit, Solde cumulé…
  var CONSULTATION_ACD = { date: 0, journal: 1, piece: 2, libelle: 4, debit: 5, credit: 7, lettrage: 6 };

  function simplifie(t) {
    return String(t).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z ]/g, "").trim();
  }

  // Lit une ligne de titres et repère chaque colonne par son nom, quel que soit l'ordre.
  // Renvoie null si la ligne n'a ni date, ni débit, ni crédit reconnus.
  function lireTitres(c) {
    var p = { date: -1, journal: -1, piece: -1, facture: -1, libelle: -1, debit: -1, credit: -1, lettrage: -1 };
    c.forEach(function (t, k) {
      var n = simplifie(t);
      if (p.date === -1 && /^date/.test(n)) p.date = k;
      else if (p.journal === -1 && /^(jnl|journal|code journal|jal|jl)$/.test(n)) p.journal = k;
      else if (p.piece === -1 && /^(piece|n piece|numero de piece|pce)$/.test(n)) p.piece = k;
      else if (p.facture === -1 && /^(facture|n facture|numero de facture|reference|ref)$/.test(n)) p.facture = k;
      else if (p.libelle === -1 && /^libelle/.test(n)) p.libelle = k;
      else if (p.debit === -1 && n === "debit") p.debit = k;
      else if (p.credit === -1 && n === "credit") p.credit = k;
      else if (p.lettrage === -1 && /^(lettrage|lettre|let|lett)$/.test(n)) p.lettrage = k;
    });
    return p.date === -1 || (p.debit === -1 && p.credit === -1) ? null : p;
  }

  // Format retenu pour une ligne sans titres, d'après son nombre de colonnes.
  function formatParDefaut(c) {
    return c.length >= 8 ? CONSULTATION_ACD : (c.length === 7 ? SEPT_COLONNES : SIX_COLONNES);
  }

  // Cherche les ensembles de lignes dont la somme (champ v) vaut l'une des cibles, à la
  // tolérance près. Les lignes sont triées par montant décroissant : pour « r lignes encore à
  // prendre », la plus grande somme possible est celle des r suivantes et la plus petite celle
  // des r dernières, ce qui écarte tôt les branches sans issue. Les combinaisons les plus
  // courtes sont cherchées d'abord.
  // o (facultatif) : maxSolutions (20), maxEssais (20 000 000).
  // Renvoie { trouvees: [{ lignes, somme }], arret: false | "solutions" | "essais" }.
  function cherche(lignes, cibles, tolerance, maxK, o) {
    o = o || {};
    var MAX_SOLUTIONS = o.maxSolutions || 20, MAX_ESSAIS = o.maxEssais || 20000000;
    var t = lignes.slice().sort(function (a, b) { return b.v - a.v; });
    var n = t.length, cumulV = [0];
    t.forEach(function (l, i) { cumulV.push(cumulV[i] + l.v); });
    var trouvees = [], essais = 0, arret = false, pris = [];
    if (!n || !cibles.length) return { trouvees: trouvees, arret: arret };
    var bas = Math.min.apply(null, cibles) - tolerance, haut = Math.max.apply(null, cibles) + tolerance;
    var bonne = function (s) { return cibles.some(function (c) { return Math.abs(s - c) <= tolerance; }); };
    var descend = function (i, r, s) {
      if (arret) return;
      if (r === 0) {
        if (bonne(s)) {
          trouvees.push({ lignes: pris.slice(), somme: s });
          if (trouvees.length >= MAX_SOLUTIONS) arret = "solutions";
        }
        return;
      }
      if (r === 1) {
        // Dernière ligne : les montants sont triés, elle se trouve par dichotomie, sans tout essayer.
        var g = i, d = n;
        while (g < d) { var m = (g + d) >> 1; if (t[m].v > haut - s) g = m + 1; else d = m; }
        for (; g < n && t[g].v >= bas - s; g++) {
          if (++essais > MAX_ESSAIS) { arret = "essais"; return; }
          if (!bonne(s + t[g].v)) continue;
          trouvees.push({ lignes: pris.concat([t[g]]), somme: s + t[g].v });
          if (trouvees.length >= MAX_SOLUTIONS) { arret = "solutions"; return; }
        }
        return;
      }
      for (var k = i; k <= n - r; k++) {
        if (++essais > MAX_ESSAIS) { arret = "essais"; return; }
        // Avec la ligne k et les r - 1 suivantes (les plus grandes) on reste sous la cible : les suivantes, plus petites, aussi.
        if (s + cumulV[k + r] - cumulV[k] < bas) return;
        // Avec la ligne k et les r - 1 dernières (les plus petites) on dépasse encore : essayer une ligne plus petite.
        if (s + t[k].v + cumulV[n] - cumulV[n - r + 1] > haut) continue;
        pris.push(t[k]);
        descend(k + 1, r - 1, s + t[k].v);
        pris.pop();
        if (arret) return;
      }
    };
    for (var taille = 1; taille <= Math.min(maxK, n) && !arret; taille++) descend(0, taille, 0);
    return { trouvees: trouvees, arret: arret, essais: essais };
  }

  var api = { SIX_COLONNES: SIX_COLONNES, SEPT_COLONNES: SEPT_COLONNES, CONSULTATION_ACD: CONSULTATION_ACD,
              lireTitres: lireTitres, formatParDefaut: formatParDefaut, cherche: cherche, simplifie: simplifie };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.Lettrage = api;
})(typeof window !== "undefined" ? window : this);
