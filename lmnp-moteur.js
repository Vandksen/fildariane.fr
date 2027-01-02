// Moteur de l'outil LMNP (page lmnp.html) : résultat fiscal d'un loueur en meublé non professionnel au réel.
//
// Règles appliquées (avant la loi de finances pour 2027) :
//   - CGI, art. 39 C, II-2 ; BOI-BIC-AMT-20-40-10-20 (01/03/2017), n° 40 à 100 : l'amortissement est déduit dans la
//     limite du loyer acquis, diminué des autres charges afférentes aux biens loués (différence positive), pour
//     l'ensemble des biens. Frais de comptabilité et charges générales de l'activité : hors du calcul (n° 70) ;
//   - CGI, art. 39 C, II-3 ; BOI-BIC-AMT-20-40-10-30 (12/09/2012), n° 10 : l'amortissement écarté se déduit les
//     exercices suivants, en sus de l'annuité, dans la même limite, jusqu'au 31/12/2036 pour un loueur non professionnel
//     (exercices clos avant 2027) ;
//   - CGI, art. 156, I-1° ter ; BOI-BIC-CHAMP-40-20 (19/08/2026), n° 240 et 250 : le déficit s'impute sur les seuls
//     bénéfices de location meublée non professionnelle, pendant les dix années suivantes. L'ordre d'imputation n'est
//     pas fixé par ces textes : l'outil commence par le plus ancien, qui se perd en premier ;
//   - CGI, art. 151 septies, VII : la plus-value de cession d'un loueur non professionnel suit le régime des particuliers.
//     Elle sort donc du résultat, comme la moins-value. L'outil ne la calcule pas.
//
// Réforme préparée, jamais appliquée au résultat : voir REFORME, plus bas.
//
// Montants en centimes. Le fichier ne touche pas à la page : il sert au navigateur (window.MoteurLmnp) comme à node
// (scripts/controle-lmnp.js).
(function (racine) {
  "use strict";

  // Un exercice : { loyers, externes, taxes, interets, dotation, comptable, stock, imputation, cession }.
  // « imputation » : amortissements antérieurs que l'on choisit d'imputer ; null pour le maximum.
  // « cession » : prix − valeur comptable des biens cédés, compris dans le résultat comptable et à en retirer ; 0 sans cession.
  function calcule(e) {
    var cession = e.cession || 0;
    var solde = e.loyers - e.externes - e.taxes - e.interets;
    var limite = Math.max(0, solde);
    var deduit = Math.min(e.dotation, limite), nonDeduit = e.dotation - deduit;
    var place = limite - deduit, maximum = Math.min(e.stock, place);
    var impute = e.imputation === null || e.imputation === undefined ? maximum : Math.min(e.imputation, maximum);
    return {
      solde: solde, limite: limite, deduit: deduit, nonDeduit: nonDeduit, place: place, maximum: maximum, impute: impute,
      fiscal: e.comptable + nonDeduit - impute - cession,
      stockFin: e.stock + nonDeduit - impute,
      // Ce que le résultat comptable, hors cession, contient en plus des montants saisis : honoraires, CET… (négatif : saisie à revoir).
      autresCharges: solde - e.dotation - (e.comptable - cession)
    };
  }

  // ---------- Déficits antérieurs, avant les amortissements ----------
  // Les déficits d'avant 2026 se perdent avant les amortissements reportés (31/12/2036) : ils gagnent à servir d'abord.
  // e : exercice ; a : son année ; detail : deficits(…).detail, dont « debut » est le déficit disponible. Rend l'imputation qui
  // laisse ces déficits servir en entier, sans augmenter le bénéfice imposable, et ce qu'ils y gagnent.
  function conseille(e, a, detail) {
    var r = calcule(e), avant = r.fiscal + r.impute, anciens = detail.filter(function (d) { return d.debut > 0 && d.a <= DERNIER_DEFICIT_ANCIEN && a <= d.limite; });
    var total = anciens.reduce(function (t, d) { return t + d.debut; }, 0), impute = Math.min(r.maximum, Math.max(0, avant - total));
    var sert = function (i) { return Math.min(total, Math.max(0, avant - i)); }, imposable = function (i) { return Math.max(0, avant - i) - sert(i); };
    return { impute: impute, deplus: sert(impute) - sert(r.impute), premier: anciens[0] || null, baisse: imposable(r.impute) - imposable(impute) };
  }
  var DERNIER_DEFICIT_ANCIEN = 2025;

  // ---------- Statut du loueur ----------
  // CGI, art. 155, IV-2 ; BOI-BIC-CHAMP-40-10 (15/04/2026), n° 110 à 160 : professionnel si les recettes annuelles dépassent
  // 23 000 € et dépassent les autres revenus d'activité du foyer. Autres revenus inconnus (null) : statut non vérifié,
  // quel que soit le montant des loyers. Les loyers de l'outil ne couvrent que cette activité.
  var SEUIL_LMP = 2300000;
  function statut(loyers, autres) {
    var seuil = loyers > SEUIL_LMP, inconnu = autres === null || autres === undefined, plus = !inconnu && loyers > autres;
    return { etat: inconnu ? "nonverifie" : seuil && plus ? "pro" : "nonpro", seuil: seuil, plus: plus };
  }

  // ---------- Déficits reportables ----------
  // ouverture : [{ a: année du déficit, montant }] au début du premier exercice ; exercices : [{ a: année, fiscal }],
  // du plus ancien au plus récent. Rend, par exercice : le détail par année de déficit et les totaux.
  var DUREE_DEFICIT = 10;
  // pro : exercice d'un loueur professionnel probable ; son déficit (horsReport) n'entre pas dans le report sur dix ans.
  function deficits(ouverture, exercices) {
    var stock = ouverture.filter(function (d) { return d.montant > 0; }).map(function (d) { return { a: d.a, montant: d.montant }; });
    return exercices.map(function (x, rang) {
      // Deux exercices clos la même année : un déficit sert jusqu'au dernier des deux.
      var dernier = !exercices[rang + 1] || exercices[rang + 1].a !== x.a;
      stock.sort(function (d1, d2) { return d1.a - d2.a; });
      // Les déficits de la location non professionnelle ne s'imputent jamais sur un bénéfice professionnel : ils restent en report.
      var reste = x.pro ? 0 : Math.max(0, x.fiscal), t = { a: x.a, fiscal: x.fiscal, debut: 0, impute: 0, perdu: 0, cree: x.pro ? 0 : Math.max(0, -x.fiscal), horsReport: x.pro ? Math.max(0, -x.fiscal) : 0, fin: 0 };
      t.detail = stock.map(function (d) {
        var ouvert = x.a <= d.a + DUREE_DEFICIT, impute = ouvert ? Math.min(d.montant, reste) : 0;
        reste -= impute;
        // Dernière année d'imputation : ce qui reste à la clôture est perdu.
        var solde = d.montant - impute, perdu = dernier && x.a >= d.a + DUREE_DEFICIT ? solde : 0;
        t.debut += d.montant; t.impute += impute; t.perdu += perdu;
        return { a: d.a, debut: d.montant, impute: impute, perdu: perdu, fin: solde - perdu, limite: d.a + DUREE_DEFICIT };
      });
      if (t.cree) t.detail.push({ a: x.a, debut: 0, cree: t.cree, impute: 0, perdu: 0, fin: t.cree, limite: x.a + DUREE_DEFICIT });
      t.imposable = Math.max(0, x.fiscal) - t.impute;
      t.fin = t.debut - t.impute - t.perdu + t.cree;
      stock = t.detail.filter(function (d) { return d.fin > 0; }).map(function (d) { return { a: d.a, montant: d.fin }; });
      return t;
    });
  }

  // ---------- Reprise d'une balance ----------
  // Classement proposé pour un compte de charges ou de produits : { poste, doute }. Postes : loyers, externes, taxes,
  // interets, dotation, hors (hors de la limite de l'article 39 C, mais compris dans le résultat comptable), cession (prix et
  // valeur comptable d'un bien cédé : sortis du résultat).
  // La première règle qui convient l'emporte ; doute : à vérifier par l'utilisateur.
  var CLASSEMENT = [
    [/^(675|775|657|757)/, "cession", true], [/^755/, "hors", true], [/^(70|752)/, "loyers", false], [/^75/, "loyers", true], [/^7/, "hors", true],
    [/^6226[56]/, "externes", true], [/^6226/, "hors", false],
    [/^62(3|4|5|6|7|1)/, "externes", true], [/^(60|61|62)/, "externes", false],
    [/^63511|^63510/, "hors", false], [/^6351[235]/, "taxes", false], [/^63514|^63[13]/, "hors", true], [/^63/, "taxes", true],
    [/^661/, "interets", false],
    [/^6811/, "dotation", false], [/^(68|680|681|6810+|6871\d*)$/, "dotation", true],
    [/^6/, "hors", true]
  ];
  function classe(compte, libelle) {
    var c = String(compte), t = String(libelle || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    // Le libellé tranche quand le numéro du cabinet s'écarte du plan : CFE, taxe foncière, honoraires.
    if (/^63/.test(c) && /\b(cfe|cvae|cet)\b|cotisation fonciere|contribution economique/.test(t)) return { poste: "hors", doute: false };
    if (/^63/.test(c) && /taxes? foncieres?|ordures menageres/.test(t)) return { poste: "taxes", doute: false };
    if (/^62/.test(c) && /comptab|juridique|avocat/.test(t)) return { poste: "hors", doute: false };
    if (/^62/.test(c) && /gerance|gestion locative|conciergerie/.test(t)) return { poste: "externes", doute: false };
    // Une indemnité d'assurance n'est pas un loyer acquis, une cotisation professionnelle pas une charge du bien : à confirmer.
    if (/^75/.test(c) && /indemnit|sinistre/.test(t)) return { poste: "hors", doute: true };
    // Comptes 657, 757, 675 et 775 : d'autres opérations que la vente d'un bien y passent aussi.
    if (CESSION.test(c) && /indemnit|sinistre|quotes?[- ]?parts?/.test(t)) return { poste: "hors", doute: true };
    if (/^628/.test(c) && /cotisation|adhesion/.test(t)) return { poste: "hors", doute: true };
    for (var i = 0; i < CLASSEMENT.length; i++) if (CLASSEMENT[i][0].test(c)) return { poste: CLASSEMENT[i][1], doute: CLASSEMENT[i][2] };
    return null;
  }
  // Classements ouverts à un compte. Un produit rangé en charges les diminuerait, jusqu'à un total négatif : il est soit
  // un loyer, soit sans effet. À l'inverse, une charge n'est jamais un loyer.
  // « Cession » : seulement les comptes où passe une vente, ou une classe entière (« 6 », « 7 », listes du classeur Excel).
  var CESSION = /^(675|775|657|757)/;
  function permis(compte, poste) { return poste === "cession" ? /^[67]([57]|$)/.test(compte) : /^7/.test(compte) ? poste === "loyers" || poste === "hors" : poste !== "loyers"; }
  // soldes : [{ compte, n }] en centimes, débit positif ; choix : { compte: poste }. Rend les montants de l'exercice.
  function reprend(soldes, choix) {
    var t = { loyers: 0, externes: 0, taxes: 0, interets: 0, dotation: 0, hors: 0, comptable: 0, cession: 0, prix: 0, valeur: 0 };
    soldes.forEach(function (l) {
      if (!/^[67]/.test(l.compte)) return;
      var poste = choix[l.compte];
      if (poste === "cession") { if (l.compte[0] === "7") t.prix -= l.n; else t.valeur += l.n; }
      else t[poste] += poste === "loyers" ? -l.n : l.n;
      t.comptable -= l.n;
    });
    t.cession = t.prix - t.valeur;
    return t;
  }

  // ---------- Loi de finances pour 2027 : simulation ----------
  // Loi n° 2026-1330 du 30/12/2026, art. 17 ; plafonds et fin du report relus le 01/01/2027 dans la décision n° 2026-919 DC, § 97 et 98.
  // Articles 17 et 105 non lus. Avant de passer enVigueur à true : lire ces articles, vérifier chaque valeur et chaque
  // hypothèse, puis appliquer les règles aux exercices clos à compter de « depuis » (calcule() reste la règle d'avant).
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
  // Clôture du 31/12/2026 : l'application du plafond reste à confirmer (décision n° 2026-919 DC, § 99 et 100).
  function aConfirmer(d) { return !!d && d.a === 2026 && d.m === 12 && d.j === 31; }

  var api = { calcule: calcule, statut: statut, SEUIL_LMP: SEUIL_LMP, projette: projette, concerne: concerne, aConfirmer: aConfirmer, conseille: conseille, classe: classe, permis: permis, reprend: reprend, deficits: deficits, DUREE_DEFICIT: DUREE_DEFICIT, REFORME: REFORME };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MoteurLmnp = api;
})(typeof window !== "undefined" ? window : this);
