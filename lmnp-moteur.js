// Moteur de l'outil LMNP (page lmnp.html) : résultat fiscal d'un loueur en meublé non professionnel au réel.
//
// Règles appliquées (avant la loi de finances pour 2027) :
//   - CGI, art. 39 C, II-2 ; BOI-BIC-AMT-20-40-10-20 (01/03/2017), n° 40 à 100 : l'amortissement est déduit dans la
//     limite du loyer acquis, diminué des autres charges afférentes aux biens loués (différence positive), pour
//     l'ensemble des biens. Frais de comptabilité et charges générales de l'activité : hors du calcul (n° 70) ;
//   - CGI, art. 39 C, II-3 ; BOI-BIC-AMT-20-40-10-30 (12/09/2012), n° 10 : l'amortissement écarté se déduit les
//     exercices suivants, en sus de l'annuité, dans la même limite, sans durée.
//
// Réforme préparée, jamais appliquée au résultat : voir REFORME, plus bas.
//
// Montants en centimes. Le fichier ne touche pas à la page : il sert au navigateur (window.MoteurLmnp) comme à node
// (scripts/controle-lmnp.js).
(function (racine) {
  "use strict";

  // Un exercice : { loyers, externes, taxes, interets, dotation, comptable, stock, imputation }.
  // « imputation » : amortissements antérieurs que l'on choisit d'imputer ; null pour le maximum.
  function calcule(e) {
    var solde = e.loyers - e.externes - e.taxes - e.interets;
    var limite = Math.max(0, solde);
    var deduit = Math.min(e.dotation, limite), nonDeduit = e.dotation - deduit;
    var place = limite - deduit, maximum = Math.min(e.stock, place);
    var impute = e.imputation === null || e.imputation === undefined ? maximum : Math.min(e.imputation, maximum);
    return {
      solde: solde, limite: limite, deduit: deduit, nonDeduit: nonDeduit, place: place, maximum: maximum, impute: impute,
      fiscal: e.comptable + nonDeduit - impute,
      stockFin: e.stock + nonDeduit - impute,
      // Ce que le résultat comptable contient en plus des montants saisis : honoraires, CET… (négatif : saisie à revoir).
      autresCharges: solde - e.dotation - e.comptable
    };
  }

  // ---------- Loi de finances pour 2027 : règles préparées ----------
  // Adoptée définitivement le 18/12/2026 (texte n° 413), Conseil constitutionnel saisi le 21/12/2026 (n° 2026-919 DC),
  // non promulguée au 29/12/2026. Texte définitif non lu : les valeurs ci-dessous viennent de sources secondaires.
  // À la publication au Journal officiel : vérifier chaque valeur et chaque hypothèse, puis appliquer les règles aux
  // exercices clos à compter de « depuis » (calcule() reste la règle des exercices antérieurs) et passer enVigueur à true.
  var REFORME = {
    enVigueur: false,
    depuis: { a: 2027, m: 1, j: 1 },
    finStock: "31/12/2036",
    longue: { nom: "Location meublée (hors tourisme)", taux: 250, plafond: 1000000 },     // 2,5 %, 10 000 €
    tourisme: { nom: "Meublé de tourisme", taux: 150, plafond: 500000 }                    // 1,5 %, 5 000 €
  };
  // Hypothèses : taux et plafond sur les seuls locaux (hors terrain et meubles) ; limite de l'article 39 C maintenue ;
  // part non déduite perdue. p : { nature, valeur, dotationLocaux }.
  function projette(e, p) {
    var regle = REFORME[p.nature] || REFORME.longue, r = calcule(e);
    var auTaux = Math.round(p.valeur * regle.taux / 10000), plafond = Math.min(auTaux, regle.plafond);
    var locaux = Math.min(p.dotationLocaux, plafond), meubles = e.dotation - p.dotationLocaux;
    var admis = locaux + meubles, deduit = Math.min(admis, r.limite);
    return { regle: regle, auTaux: auTaux, plafond: plafond, locaux: locaux, meubles: meubles, admis: admis, limite: r.limite,
             deduit: deduit, perdu: e.dotation - deduit, deduitActuel: r.deduit, ecart: r.deduit - deduit };
  }
  function concerne(d) { return !!d && d.a >= REFORME.depuis.a; }

  var api = { calcule: calcule, projette: projette, concerne: concerne, REFORME: REFORME };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MoteurLmnp = api;
})(typeof window !== "undefined" ? window : this);
