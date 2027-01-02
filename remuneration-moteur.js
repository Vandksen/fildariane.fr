// Moteur de comparaison de la rémunération du dirigeant : rémunération de gérant majoritaire
// (travailleur non salarié), salaire de président de SAS (assimilé salarié) et dividendes.
//
// Principe repris de la présentation « Dirigeants : les clés pour optimiser sa rémunération »
// (Maison Herez, 20/09/2023) : on raisonne à coût constant pour la société. Une même somme, le
// résultat avant rémunération du dirigeant et avant impôt sur les sociétés, est répartie entre
// rémunération et dividendes ; on compare ce qu'il reste au dirigeant après cotisations, impôt
// sur les sociétés, prélèvements sociaux et impôt sur le revenu, et ce qui part en cotisations
// de retraite (les droits acquis ne sont pas les mêmes d'un mode à l'autre).
//
// Les cotisations sont calculées au barème, tranche par tranche, et non avec un taux moyen.
// Montants en centimes, taux en centièmes de pour cent (17,87 % -> 1787).
// Le fichier ne touche pas à la page : il sert au navigateur (window.MoteurRemuneration) comme
// aux contrôles lancés avec node (scripts/controle-remuneration.js).
(function (racine) {
  "use strict";

  // ---------- Barèmes 2026. Quand une année change : tout est ici. ----------
  var B = {
    annee: 2026,
    pass: 4806000,                         // plafond annuel de la sécurité sociale 2026 : 48 060 €

    // Impôt sur les revenus de 2026, payé en 2027, par part (loi de finances pour 2027, n° 2026-1330 du 30 décembre 2026, art. 2).
    // Valeurs reprises de sources secondaires concordantes le 01/01/2027 : à relire au Journal officiel. Revenus de 2025 : 11 600, 29 579, 84 577, 181 917 €.
    ir: [[1185500, 0], [3023000, 1100], [8643800, 3000], [18591900, 4100], [Infinity, 4500]],
    // Décote : forfait moins 45,25 % de l'impôt, pour une personne seule ou un couple.
    decote: { seul: 91500, couple: 151300, taux: 4525 },
    // Plafonnement du quotient familial : avantage maximal par demi-part supplémentaire (cas général).
    quotient: { plafond: 184700 },
    // Déduction forfaitaire de 10 % sur les salaires et sur la rémunération de l'article 62.
    frais: { taux: 1000, min: 50900, max: 1455500 },
    // Contribution exceptionnelle sur les hauts revenus (CGI, art. 223 sexies) : 3 % puis 4 %.
    cehr: { seul: [25000000, 50000000], couple: [50000000, 100000000], taux: [300, 400] },
    // Contribution différentielle sur les hauts revenus (CGI, art. 224 ; BOI-IR-CDHR-10) : complète l'impôt
    // sur le revenu et la contribution exceptionnelle jusqu'à 20 % du revenu de référence. Décote jusqu'à
    // « finDecote » : le minimum est limité à 82,5 % de la part au-delà du seuil. L'impôt déjà dû est majoré de
    // 12 500 € pour un couple ; la majoration de 1 500 € par personne à charge n'est pas comptée (non saisie).
    cdhr: { seuil: { seul: 25000000, couple: 50000000 }, finDecote: { seul: 33000000, couple: 66000000 },
            taux: 2000, tauxDecote: 8250, majorationCouple: 1250000 },

    // Plan d'épargne retraite individuel du dirigeant : versements déductibles du revenu imposable dans
    // la limite d'un plafond. Assimilé salarié (CGI, art. 163 quatervicies) : 10 % des revenus d'activité
    // de l'année précédente, plafonnés à 8 PASS de cette année-là, au moins 10 % de ce PASS (PASS 2025 :
    // 47 100 €). Indépendant (CGI, art. 154 bis) : 10 % du bénéfice de l'année dans la limite de 8 PASS,
    // plus 15 % de la part comprise entre 1 et 8 PASS, au moins 10 % du PASS de l'année.
    // Le revenu de l'année précédente est supposé égal à celui de l'année.
    per: { taux: 1000, tauxTns: 1500, plafondPass: 8, passPrecedent: 4710000 },

    // Impôt sur les sociétés (CGI, art. 219) : 15 % jusqu'à 42 500 € pour les PME qui y ont droit, puis 25 %.
    is: { reduit: 1500, plafondReduit: 4250000, normal: 2500 },

    // Dividendes : prélèvement forfaitaire de 12,8 %, prélèvements sociaux de 18,6 % depuis le
    // 1er janvier 2026. Au barème : abattement de 40 % et CSG déductible de 6,8 %.
    dividendes: { pfu: 1280, ps: 1860, abattement: 4000, csgDeductible: 680 },

    // Travailleur non salarié, artisan ou commerçant (Urssaf, barème 2026 ; décret 2024-688).
    // Assiette unique : revenu avant cotisations, moins un abattement de 26 % compris entre
    // 1,76 % et 130 % du PASS. Les taux « progressifs » montent en ligne droite entre deux bornes
    // et s'appliquent à toute l'assiette.
    tns: {
      abattement: 2600, abattementMin: 176, abattementMax: 13000,       // min et max en centièmes de % du PASS
      // Maladie-maternité : [borne en % du PASS, taux atteint à cette borne].
      maladie: [[20, 0], [40, 150], [60, 400], [110, 650], [200, 770], [300, 850]],
      maladieAuDela: 650,                  // sur la part au-delà de 3 PASS
      ij: { taux: 50, plafondPass: 5, assietteMinPass: 40 },            // indemnités journalières
      retraiteBase: { taux: 1787, tauxAuDela: 72, assietteMin: 540900 }, // 450 heures de Smic
      retraiteCompl: { taux1: 810, taux2: 910, plafondPass: 4 },
      invalidite: { taux: 130, assietteMinPass: 1150 },                 // 11,5 % du PASS, en centièmes de %
      af: [[110, 0], [140, 310]],          // allocations familiales
      csg: 970, csgNonDeductible: 290,     // CSG-CRDS 9,70 %, dont 2,90 % non déductibles
      cfp: 25,                             // formation : 0,25 % du PASS (commerçant ; 0,29 % artisan)
      seuilDividendes: 1000                // dividendes au-delà de 10 % du capital, des primes et du compte courant
    },

    // Assimilé salarié, cadre, entreprise de moins de 11 salariés (régime général au 1er janvier 2026).
    // Pas d'assurance chômage pour un mandataire social, ni de réduction de cotisations patronales.
    // Chaque ligne : [nom, tranche, taux patronal, taux salarial, retraite ?].
    // Tranches : "tout", "t1" (jusqu'au PASS), "t2" (de 1 à 8 PASS), "t12" (jusqu'à 8 PASS), "apec" (jusqu'à 4 PASS).
    salarie: {
      lignes: [
        ["Maladie, maternité, invalidité, décès", "tout", 1300, 0, false],
        ["Contribution solidarité autonomie", "tout", 30, 0, false],
        ["Vieillesse plafonnée", "t1", 855, 690, true],
        ["Vieillesse déplafonnée", "tout", 211, 40, true],
        ["Allocations familiales", "tout", 525, 0, false],
        ["FNAL", "t1", 10, 0, false],
        ["Retraite complémentaire tranche 1", "t1", 472, 315, true],
        ["Retraite complémentaire tranche 2", "t2", 1295, 864, true],
        ["Contribution d'équilibre général tranche 1", "t1", 129, 86, true],
        ["Contribution d'équilibre général tranche 2", "t2", 162, 108, true],
        ["Contribution d'équilibre technique", "cet", 21, 14, true],
        ["APEC", "apec", 3.6, 2.4, false],
        // Prévoyance des cadres (accord du 17 novembre 2017) : obligatoire pour les cadres salariés,
        // discutée pour un président sans contrat de travail. Facultative dans l'outil (p.prevoyance).
        ["Prévoyance décès des cadres", "t1", 150, 0, false, "prevoyance"],
        ["Formation professionnelle", "tout", 55, 0, false],
        ["Taxe d'apprentissage", "tout", 68, 0, false],
        ["Contribution au dialogue social", "tout", 1.6, 0, false]
      ],
      accidents: 100,                      // accidents du travail : taux propre à l'entreprise, 1 % par défaut
      csg: 970, csgNonDeductible: 290,     // sur 98,25 % du brut jusqu'à 4 PASS, 100 % au-delà
      csgAssiette: 9825, csgPlafondPass: 4
    },

    // Droits acquis en contrepartie des cotisations (estimation, aux valeurs de l'année).
    smic: 1202,                            // Smic horaire brut au 1er janvier 2026 : 12,02 € (seuils des trimestres)
    smicActuel: 1251,                      // Smic horaire brut depuis le 1er décembre 2026 : 12,51 € (décret n° 2026-1082 ; plafond des indemnités journalières)
    droits: {
      heuresTrimestre: 150,                // un trimestre de retraite de base par tranche de 150 heures de Smic cotisées, 4 au plus
      dureeRequise: 172,                   // trimestres pour le taux plein (générations 1966 et suivantes)
      tauxPlein: 5000,                     // pension de base : 50 % du revenu annuel moyen, plafonné au PASS
      // Retraite complémentaire : points = cotisation au taux de calcul / prix d'achat ; pension = points × valeur de service.
      agirc: { achat: 20.1877, service: 1.4587, taux1: 620, taux2: 1700 },   // salarié (Agirc-Arrco, point au 1er novembre 2026)
      rci: { achat: 21.726, service: 1.347 },                                // indépendant (régime complémentaire, valeurs 2026)
      // Indemnité journalière de maladie. Salarié : 50 % du salaire journalier (3 mois / 91,25), salaire
      // retenu dans la limite de 1,4 Smic ; ouverte si le salaire de l'année atteint 2 030 heures de Smic
      // (1 015 heures sur six mois). Indépendant : 1/730 du revenu cotisé, plafonné au PASS ; nulle
      // sous 4 582,03 € de revenu (10 % de la moyenne des trois derniers plafonds).
      ijSalarie: { taux: 5000, plafondSmic: 140, heuresMois: 151.67, heuresOuverture: 2030 },
      ijTns: { diviseur: 730, seuil: 458203 }
    }
  };

  // Jeux par année, toujours entiers : jamais l'impôt d'une année avec les cotisations d'une autre. Cotisations de 2027 relues le
  // 02/01/2027 : indépendants inchangés ; salariés, maladie patronale de 13 % à 12,93 % (décret n° 2026-1364 du 30 décembre 2026),
  // Agirc-Arrco inchangée (circulaire 2026-4-SG-DRJ du 19 novembre 2026) ; valeurs reprises de LégiSocial, page de l'Urssaf indisponible.
  // Une rémunération versée en 2027 reste une estimation pour l'impôt (barème des revenus de 2027 non voté), les frais de 10 % et les
  // points du régime complémentaire des indépendants, repris de 2026. « estimation » : ce que la page doit dire.
  // maladie : taux patronal, en centièmes de pour cent.
  var ANNEES = {
    2026: { annee: 2026, pass: B.pass, passPrecedent: B.per.passPrecedent, assietteMin: B.tns.retraiteBase.assietteMin, smic: B.smic, seuilIj: B.droits.ijTns.seuil, maladie: 1300, estimation: "" },
    2027: { annee: 2027, pass: 4890000, passPrecedent: 4806000, assietteMin: 562950, smic: 1251, seuilIj: 471760, maladie: 1293,   // 48 900 € ; 450 h et Smic à 12,51 € ; 10 % de la moyenne des plafonds 2024 à 2026
            estimation: "Année 2027 : plafond de la sécurité sociale (48 900 €), Smic (12,51 €) et cotisations de 2027. Estimation pour le reste : impôt au barème des revenus de 2026, celui des revenus de 2027 n'étant pas voté, et points de retraite complémentaire des indépendants de 2026." }
  };
  function choisitAnnee(a) {
    var x = ANNEES[a] || ANNEES[2026];
    B.annee = x.annee; B.pass = x.pass; B.per.passPrecedent = x.passPrecedent; B.tns.retraiteBase.assietteMin = x.assietteMin; B.smic = x.smic; B.droits.ijTns.seuil = x.seuilIj;
    B.salarie.lignes[0][2] = x.maladie;
    return x.estimation;
  }

  function taux(montant, t) { return Math.round(montant * t / 10000); }
  function copie(o) { var c = {}; for (var k in o) c[k] = o[k]; return c; }
  function borne(x, min, max) { return Math.max(min, Math.min(max, x)); }

  // Taux progressif : nul sous la première borne, puis en ligne droite d'une borne à la suivante.
  function tauxProgressif(assiette, paliers, pass) {
    var r = assiette * 100 / pass, bas = paliers[0];
    if (r <= bas[0]) return bas[1];
    for (var i = 1; i < paliers.length; i++) {
      var haut = paliers[i];
      if (r <= haut[0]) return bas[1] + (haut[1] - bas[1]) * (r - bas[0]) / (haut[0] - bas[0]);
      bas = haut;
    }
    return bas[1];
  }

  // ---------- Impôts ----------
  // Impôt sur le revenu du foyer : revenu net imposable en centimes, parts en centièmes.
  // Barème par part, plafonnement de l'avantage des demi-parts au-delà de 1 part (2 pour un couple),
  // puis décote. Le détail sert à la page pour écrire le calcul.
  function baremeParPart(q) {
    var total = 0, bas = 0;
    B.ir.forEach(function (t) {
      if (q > bas) total += (Math.min(q, t[0]) - bas) * t[1] / 10000;
      bas = t[0];
    });
    return total;
  }
  function impotDetail(revenu, parts, couple) {
    var r = Math.max(0, revenu), d = { parts: parts };
    d.bareme = Math.round(baremeParPart(r * 100 / parts) * parts / 100);
    d.brut = d.bareme;
    var reference = couple ? 200 : 100;
    if (parts > reference) {
      // L'avantage tiré des demi-parts supplémentaires est limité à un montant par demi-part.
      d.sansDemiParts = Math.round(baremeParPart(r * 100 / reference) * reference / 100);
      d.avantageMax = Math.round(B.quotient.plafond * (parts - reference) / 50);
      if (d.sansDemiParts - d.avantageMax > d.brut) { d.brut = d.sansDemiParts - d.avantageMax; d.plafonne = true; }
    }
    var dc = couple ? B.decote.couple : B.decote.seul;
    d.decoteFormule = dc - taux(d.brut, B.decote.taux);          // avant limite, pour le calcul posé
    d.decote = d.brut > 0 ? borne(d.decoteFormule, 0, d.brut) : 0;
    d.impot = d.brut - d.decote;
    return d;
  }
  function impotRevenu(revenu, parts, couple) { return impotDetail(revenu, parts, couple).impot; }
  // Taux de la tranche où tombe le revenu par part.
  function tauxMarginal(revenu, parts) {
    var q = Math.max(0, revenu) * 100 / parts;
    for (var i = 0; i < B.ir.length; i++) if (q <= B.ir[i][0]) return B.ir[i][1];
    return B.ir[B.ir.length - 1][1];
  }
  // Tranche où tombe le revenu imposable du foyer : taux, bornes pour le foyer (borne par part ×
  // parts), taux de la tranche suivante et marge avant d'y entrer (null dans la dernière tranche).
  // Avec « couple » (vrai ou faux), le plafonnement du quotient familial est pris en compte : au-delà d'un
  // certain revenu, l'impôt est celui des parts de référence (1 ou 2) moins un forfait, et le dernier euro
  // est taxé au taux lu sur ces parts.
  function trancheDetail(revenu, parts, couple) {
    var reference = couple ? 200 : 100;
    if (couple !== undefined && parts > reference) return trancheFoyer(Math.max(0, revenu), parts, reference);
    var q = Math.max(0, revenu) * 100 / parts, i = 0;
    while (i < B.ir.length - 1 && q > B.ir[i][0]) i++;
    var foyer = function (borneParPart) { return Math.round(borneParPart * parts / 100); };
    var t = { taux: B.ir[i][1], bas: i ? foyer(B.ir[i - 1][0]) : 0, haut: B.ir[i][0] === Infinity ? null : foyer(B.ir[i][0]) };
    t.suivant = i < B.ir.length - 1 ? B.ir[i + 1][1] : null;
    t.marge = t.haut === null ? null : Math.max(0, t.haut - Math.max(0, revenu));
    return t;
  }
  // Revenu du foyer à partir duquel l'avantage des demi-parts est plafonné : l'écart entre l'impôt sur les
  // parts de référence et l'impôt avec toutes les parts ne fait que croître, un seul point l'atteint.
  // Infinity : jamais atteint.
  var memoTranches = {};
  function debutPlafonnement(parts, reference) {
    var max = B.quotient.plafond * (parts - reference) / 50;
    var atteint = function (r) { return (baremeParPart(r * 100 / reference) * reference - baremeParPart(r * 100 / parts) * parts) / 100 > max; };
    var bas = 0, haut = Math.round(B.ir[B.ir.length - 2][0] * parts / 100);
    if (!atteint(haut)) return Infinity;
    while (haut - bas > 1) { var m = Math.floor((bas + haut) / 2); if (atteint(m)) haut = m; else bas = m; }
    return bas;
  }
  // Tranches du foyer : celles de toutes les parts jusqu'au plafonnement, puis celles des parts de référence.
  function trancheFoyer(r, parts, reference) {
    var cle = parts + "|" + reference, l = memoTranches[cle];
    if (!l) {
      var debut = debutPlafonnement(parts, reference);
      l = memoTranches[cle] = [];
      var ajoute = function (taux, haut, plafonne) {
        var d = l[l.length - 1];
        if (d && d.taux === taux) { d.haut = haut; d.plafonne = plafonne; } else l.push({ taux: taux, bas: d ? d.haut : 0, haut: haut, plafonne: plafonne });
      };
      var bornes = function (p, plafonne) {
        B.ir.forEach(function (t) {
          var h = t[0] === Infinity ? Infinity : Math.round(t[0] * p / 100);
          if (plafonne ? h > debut : !l.length || l[l.length - 1].haut < debut) ajoute(t[1], plafonne ? h : Math.min(h, debut), plafonne);
        });
      };
      bornes(parts, false);
      if (debut !== Infinity) bornes(reference, true);
      l.debut = debut;
    }
    var i = 0;
    while (r > l[i].haut) i++;
    var x = l[i], s = l[i + 1];
    return { taux: x.taux, bas: x.bas, haut: s ? x.haut : null, suivant: s ? s.taux : null, marge: s ? x.haut - r : null,
             plafonne: r > l.debut, reference: reference, debutPlafonnement: l.debut };
  }
  function hautsRevenus(revenuReference, couple) {
    var s = couple ? B.cehr.couple : B.cehr.seul, r = Math.max(0, revenuReference);
    return taux(borne(r - s[0], 0, s[1] - s[0]), B.cehr.taux[0]) + taux(Math.max(0, r - s[1]), B.cehr.taux[1]);
  }
  // Contribution différentielle : revenu de référence, impôt sur le revenu et contribution exceptionnelle du foyer.
  function differentielle(reference, ir, cehr, couple) {
    var c = B.cdhr, qui = couple ? "couple" : "seul", r = Math.max(0, reference);
    var d = { reference: r, ir: ir, cehr: cehr, majoration: couple ? c.majorationCouple : 0, minimum: 0, decote: 0, montant: 0 };
    if (r <= c.seuil[qui]) return d;
    d.minimum = taux(r, c.taux);
    if (r <= c.finDecote[qui]) d.decote = Math.max(0, d.minimum - taux(r - c.seuil[qui], c.tauxDecote));
    d.montant = Math.max(0, d.minimum - d.decote - ir - cehr - d.majoration);
    return d;
  }
  function impotSocietes(benefice, reduit) {
    if (benefice <= 0) return 0;
    var tranche = reduit ? Math.min(benefice, B.is.plafondReduit) : 0;
    return taux(tranche, B.is.reduit) + taux(benefice - tranche, B.is.normal);
  }
  // Plafond de déduction des versements sur un plan d'épargne retraite individuel, pour un revenu
  // d'activité net de frais professionnels.
  function plafondPER(forme, activite) {
    var t = B.per, r = Math.max(0, activite);
    if (forme === "sarl") {
      var P = B.pass;
      return Math.max(taux(Math.min(r, t.plafondPass * P), t.taux) + taux(borne(r - P, 0, (t.plafondPass - 1) * P), t.tauxTns), taux(P, t.taux));
    }
    var Q = t.passPrecedent;
    return Math.max(taux(Math.min(r, t.plafondPass * Q), t.taux), taux(Q, t.taux));
  }
  function deductionFrais(remuneration) {
    if (remuneration <= 0) return 0;
    return Math.min(remuneration, borne(taux(remuneration, B.frais.taux), B.frais.min, B.frais.max));
  }

  // ---------- Travailleur non salarié ----------
  // Assiette des cotisations pour un revenu avant cotisations (rémunération, cotisations comprises,
  // plus la part des dividendes au-delà du seuil de 10 %).
  function assietteTNS(revenuBrut) {
    if (revenuBrut <= 0) return 0;
    var t = B.tns, a = borne(taux(revenuBrut, t.abattement), taux(B.pass, t.abattementMin), taux(B.pass, t.abattementMax));
    return Math.max(0, revenuBrut - a);
  }
  // Cotisations de l'année pour une assiette, minimales comprises (le gérant majoritaire reste
  // affilié même sans rémunération).
  function cotisationsTNS(assiette) {
    var t = B.tns, P = B.pass, a = Math.max(0, assiette), c = { lignes: [] };
    // Un poste : somme de « base × taux », chaque produit arrondi au centime. Les lignes gardent
    // les bases et les taux pour que la page puisse écrire le calcul.
    function poste(cle, nom, parts, retraite) {
      var montant = 0;
      parts.forEach(function (x) { montant += Math.round(x[0] * x[1] / 10000); });
      c[cle] = montant;
      c.lignes.push({ cle: cle, nom: nom, parts: parts.filter(function (x) { return x[0] && x[1]; }), montant: montant, retraite: !!retraite });
    }
    var triplePass = 3 * P, baseRetraite = Math.max(a, t.retraiteBase.assietteMin);
    poste("maladie", "Maladie et maternité", [[Math.min(a, triplePass), tauxProgressif(Math.min(a, triplePass), t.maladie, P)],
                                              [Math.max(0, a - triplePass), t.maladieAuDela]]);
    poste("ij", "Indemnités journalières", [[borne(a, Math.round(P * t.ij.assietteMinPass / 100), P * t.ij.plafondPass), t.ij.taux]]);
    poste("retraiteBase", "Retraite de base", [[Math.min(baseRetraite, P), t.retraiteBase.taux], [Math.max(0, baseRetraite - P), t.retraiteBase.tauxAuDela]], true);
    poste("retraiteCompl", "Retraite complémentaire", [[Math.min(a, P), t.retraiteCompl.taux1],
                                                        [borne(a - P, 0, (t.retraiteCompl.plafondPass - 1) * P), t.retraiteCompl.taux2]], true);
    poste("invalidite", "Invalidité et décès", [[borne(a, taux(P, t.invalidite.assietteMinPass), P), t.invalidite.taux]]);
    poste("af", "Allocations familiales", [[a, tauxProgressif(a, t.af, P)]]);
    poste("csg", "CSG et CRDS", [[a, t.csg]]);
    poste("cfp", "Formation professionnelle", [[P, t.cfp]]);
    c.csgNonDeductible = taux(a, t.csgNonDeductible);
    c.retraite = c.retraiteBase + c.retraiteCompl;
    c.total = c.maladie + c.ij + c.retraite + c.invalidite + c.af + c.csg + c.cfp;
    return c;
  }

  // ---------- Assimilé salarié ----------
  function tranche(brut, nom) {
    var P = B.pass;
    if (nom === "t1") return Math.min(brut, P);
    if (nom === "t2") return borne(brut - P, 0, 7 * P);
    if (nom === "t12") return Math.min(brut, 8 * P);
    if (nom === "cet") return brut > P ? Math.min(brut, 8 * P) : 0;
    if (nom === "apec") return Math.min(brut, 4 * P);
    return brut;
  }
  // Bulletin annuel pour un salaire brut. tauxAccidents facultatif (centièmes de %) ;
  // sansPrevoyance : pas de prévoyance des cadres.
  function bulletin(brut, tauxAccidents, sansPrevoyance) {
    var s = B.salarie, r = { brut: brut, patronales: 0, salariales: 0, retraite: 0, lignes: [] }, prevoyance = 0;
    s.lignes.forEach(function (l) {
      if (l[5] === "prevoyance" && sansPrevoyance) return;
      var base = tranche(brut, l[1]), pat = taux(base, l[2]), sal = taux(base, l[3]);
      if (l[5] === "prevoyance") prevoyance = pat;
      r.patronales += pat;
      r.salariales += sal;
      if (l[4]) r.retraite += pat + sal;
      r.lignes.push({ nom: l[0], base: base, tauxPatronal: l[2], tauxSalarial: l[3], patronale: pat, salariale: sal, retraite: l[4] });
    });
    var at = taux(brut, tauxAccidents === undefined ? s.accidents : tauxAccidents);
    r.patronales += at;
    r.lignes.push({ nom: "Accidents du travail", base: brut, tauxPatronal: tauxAccidents === undefined ? s.accidents : tauxAccidents, tauxSalarial: 0, patronale: at, salariale: 0 });
    // CSG et CRDS : 98,25 % du brut jusqu'à 4 PASS, la totalité au-delà, plus la contribution
    // patronale de prévoyance, sans abattement.
    var plafond = s.csgPlafondPass * B.pass;
    var assietteCsg = taux(Math.min(brut, plafond), s.csgAssiette) + Math.max(0, brut - plafond) + prevoyance;
    r.csg = taux(assietteCsg, s.csg);
    r.csgNonDeductible = taux(assietteCsg, s.csgNonDeductible);
    r.lignes.push({ nom: "CSG et CRDS", base: assietteCsg, tauxPatronal: 0, tauxSalarial: s.csg, patronale: 0, salariale: r.csg });
    r.salariales += r.csg;
    r.cout = brut + r.patronales;
    r.net = brut - r.salariales;
    r.imposable = r.net + r.csgNonDeductible;
    return r;
  }
  // Plus grand salaire brut dont le coût pour la société, charges patronales comprises, ne dépasse pas « cout ».
  function bulletinPourCout(cout, tauxAccidents, sansPrevoyance) {
    if (cout <= 0) return bulletin(0, tauxAccidents, sansPrevoyance);
    var bas = 0, haut = cout;
    while (haut - bas > 1) {
      var milieu = Math.floor((bas + haut) / 2);
      if (bulletin(milieu, tauxAccidents, sansPrevoyance).cout <= cout) bas = milieu; else haut = milieu;
    }
    return bulletin(bas, tauxAccidents, sansPrevoyance);
  }

  // ---------- Une répartition ----------
  // p : { enveloppe, base, parts, couple, autres, imposition, isReduit, tauxAccidents }
  //   enveloppe : résultat avant rémunération du dirigeant et avant impôt sur les sociétés ;
  //   base      : capital, primes d'émission et compte courant détenus par le gérant (seuil de 10 %) ;
  //   parts     : parts de quotient familial, en centièmes ; couple : imposition commune ;
  //   autres    : autres revenus nets imposables du foyer ;
  //   imposition : des dividendes, "pfu", "bareme" ou "mieux" (le moins élevé des deux).
  // forme : "sarl" (gérant majoritaire, travailleur non salarié) ou "sas" (président, assimilé salarié).
  // cout  : somme consacrée à la rémunération, cotisations comprises, en centimes.
  // reserve : part du bénéfice après impôt sur les sociétés laissée dans la société ; le reste est distribué.
  var memoBulletins = {};
  function bulletinMemo(cout, tauxAccidents, sansPrevoyance) {
    var cle = cout + "|" + tauxAccidents + "|" + !!sansPrevoyance;
    return memoBulletins[cle] || (memoBulletins[cle] = bulletinPourCout(cout, tauxAccidents, sansPrevoyance));
  }
  // p.cotisDivSociete (SARL) : les cotisations dues sur les dividendes au-delà du seuil de 10 % sont
  // prises en charge par la société. C'est alors un complément de rémunération : une charge pour
  // l'impôt sur les sociétés, une rémunération pour le gérant (dans l'assiette des cotisations et
  // dans son revenu imposable, d'où elles se déduisent). Sinon, le gérant les paie sur ses deniers.
  function repartition(forme, cout, p, reserve) {
    var d = B.dividendes, s = { forme: forme };
    var decide = borne(Math.round(cout), 0, p.enveloppe);   // rémunération décidée, cotisations de la rémunération comprises
    var seuil = taux(p.base || 0, B.tns.seuilDividendes);
    var charge = function (priseEnCharge) {                    // ce qui découle du coût total pour la société
      s.cout = borne(decide + priseEnCharge, 0, p.enveloppe);
      s.part = p.enveloppe ? s.cout * 100 / p.enveloppe : 0;
      s.is = impotSocietes(p.enveloppe - s.cout, p.isReduit);
      s.distribuable = p.enveloppe - s.cout - s.is;
      s.reserve = borne(Math.round(reserve || 0), 0, s.distribuable);
      s.dividende = s.distribuable - s.reserve;
    };
    charge(0);
    s.priseEnCharge = 0;
    var imposableRemuneration;
    if (forme === "sarl") {
      // Dividendes au-delà du seuil : cotisations sociales au lieu des prélèvements sociaux
      // (code de la sécurité sociale, art. L. 131-6).
      var calculeTNS = function () {
        s.soumis = Math.max(0, s.dividende - seuil);
        s.revenuBrut = s.cout + s.soumis;                     // avant l'abattement de 26 %
        s.assiette = assietteTNS(s.revenuBrut);
        s.detail = cotisationsTNS(s.assiette);
      };
      calculeTNS();
      if (p.cotisDivSociete && s.soumis) {
        // La prise en charge réduit le dividende et entre dans l'assiette : on cherche le point fixe
        // où elle couvre exactement les cotisations dues en plus de celles de la rémunération décidée.
        var surDecide = cotisationsTNS(assietteTNS(decide)).total;
        for (var tour = 0; tour < 40; tour++) {
          var voulu = Math.max(0, s.detail.total - surDecide);
          if (Math.abs(voulu - s.priseEnCharge) <= 1) break;
          s.priseEnCharge = voulu;
          charge(s.priseEnCharge);
          calculeTNS();
        }
        s.priseEnCharge = s.cout - decide;
      }
      s.cotisations = s.detail.total;
      s.retraite = s.detail.retraite;
      var surRemuneration = cotisationsTNS(assietteTNS(s.cout)).total;      // ce que la rémunération seule aurait coûté
      s.cotisationsDividendes = s.cotisations - surRemuneration;            // supplément dû aux dividendes au-delà du seuil
      // Ce que la rémunération ne couvre pas est payé par le gérant sur ses deniers.
      s.cotisationsPersonnelles = p.cotisDivSociete ? Math.max(0, s.cotisations - s.cout)
                                                    : Math.max(0, s.cotisations - Math.min(s.cout, surRemuneration));
      s.remuneration = s.cout - (s.cotisations - s.cotisationsPersonnelles);
      // Les cotisations, celles des dividendes comprises, se déduisent de la rémunération imposable
      // (CGI, art. 62 et 154 bis) ; le solde peut être négatif.
      imposableRemuneration = s.cout - s.cotisations + s.detail.csgNonDeductible;
    } else {
      s.soumis = 0;
      s.detail = bulletinMemo(s.cout, p.tauxAccidents, p.prevoyance === false);
      // Le brut est trouvé au centime : les quelques centimes de coût qui peuvent manquer (un par ligne au plus) sont
      // un arrondi de charges patronales. Au-delà, aucun brut n'a ce coût : la contribution d'équilibre technique
      // porte sur tout le salaire dès qu'il dépasse le plafond, le coût saute alors d'une centaine d'euros. Ce que
      // le bulletin ne coûte pas n'est dû à aucun organisme : il reste dans le bénéfice.
      if (s.cout - s.detail.cout > s.detail.lignes.length) charge(s.detail.cout - decide);
      s.detail.patronales += s.cout - s.detail.cout;
      s.detail.cout = s.cout;
      s.brut = s.detail.brut;
      s.cotisations = s.detail.patronales + s.detail.salariales;
      s.retraite = s.detail.retraite;
      s.cotisationsPersonnelles = 0;
      s.cotisationsDividendes = 0;                             // pas de cotisations sur les dividendes d'une SAS
      s.remuneration = s.detail.net;
      imposableRemuneration = s.detail.imposable;
    }
    var basePS = s.dividende - s.soumis;
    s.ps = taux(basePS, d.ps);
    // Impôt sur le revenu : prélèvement forfaitaire ou barème pour les dividendes ; « mieux » retient
    // le moins élevé des deux (l'option pour le barème vaut pour tous les revenus de capitaux du foyer).
    var autres = p.autres || 0;
    var activite = imposableRemuneration - deductionFrais(imposableRemuneration);   // revenu d'activité net de frais
    // Versement sur un plan d'épargne retraite. Gérant : il se déduit de la rémunération, avant la déduction de
    // 10 %, qui baisse donc aussi (CGI, art. 62 et 154 bis ; BOI-RSA-GER-20, § 220). Président : il se déduit du
    // revenu global, après la déduction de 10 % (CGI, art. 163 quatervicies).
    var fraisApres = function (ded) { return deductionFrais(imposableRemuneration - (forme === "sarl" ? ded : 0)); };
    var revenuNet = function (ded) { return autres + imposableRemuneration - ded - fraisApres(ded); };
    // Les contributions sur les hauts revenus portent sur le revenu fiscal de référence. Les versements déduits
    // du revenu global (art. 163 quatervicies) y sont réintégrés ; ceux déduits de la rémunération du gérant
    // (art. 154 bis) n'y sont pas réintégrés : une charge déductible ne l'est que si la loi la cite (BOI-IR-CDHR-10).
    // Texte de l'article 1417 non lu. L'abattement de 40 % est réintégré aussi, mais pas la CSG déductible des dividendes au barème (CGI, art. 1417, IV).
    var csgDividende = taux(basePS, d.csgDeductible);
    var dividendeImposable = Math.max(0, s.dividende - taux(s.dividende, d.abattement) - csgDividende);
    var irAutres = impotRevenu(autres, p.parts, p.couple), cehrAutres = hautsRevenus(autres, p.couple);
    var cdhrAutres = differentielle(autres, irAutres, cehrAutres, p.couple).montant;
    // Impôt dû en plus de celui des autres revenus : impôt sur le revenu et les deux contributions. Le revenu
    // de référence de la contribution différentielle ne réintègre pas l'abattement de 40 % (CGI, art. 224, II).
    var option = function (ir, refCehr, refCdhr) {
      var cehr = hautsRevenus(refCehr, p.couple), cdhr = differentielle(refCdhr, ir, cehr, p.couple);
      return { total: ir + cehr + cdhr.montant - irAutres - cehrAutres - cdhrAutres, cehr: cehr - cehrAutres, cdhr: cdhr.montant - cdhrAutres, detail: cdhr };
    };
    // Impôt sur le revenu pour une déduction donnée au titre du plan d'épargne retraite.
    var calculeIR = function (ded) {
      var base = revenuNet(ded), imposable = forme === "sarl" ? base : revenuNet(0), r = {};
      var forfait = option(impotRevenu(base, p.parts, p.couple) + taux(s.dividende, d.pfu), imposable + s.dividende, imposable + s.dividende);
      var bareme = option(impotRevenu(base + dividendeImposable, p.parts, p.couple), imposable + s.dividende - csgDividende, imposable + dividendeImposable);
      r.auForfait = forfait.total;
      r.auBareme = bareme.total;
      r.bareme = p.imposition === "bareme" || (p.imposition === "mieux" && r.auBareme < r.auForfait);
      r.ir = r.bareme ? r.auBareme : r.auForfait;
      r.retenue = r.bareme ? bareme : forfait;
      r.imposable = Math.max(0, base + (r.bareme ? dividendeImposable : 0));
      return r;
    };
    // Plan d'épargne retraite : le versement sort du revenu disponible en entier, sa part déductible
    // réduit le revenu imposable.
    var per = { versement: Math.max(0, Math.round(p.per || 0)), plafond: plafondPER(forme, activite), activite: activite, fraisPlafond: deductionFrais(imposableRemuneration) };
    per.deductible = Math.min(per.versement, per.plafond);
    var ir = calculeIR(per.deductible);
    per.economie = calculeIR(0).ir - ir.ir;
    s.per = per;
    s.bareme = ir.bareme;
    s.ir = ir.ir;                                              // contributions sur les hauts revenus comprises
    s.cehr = ir.retenue.cehr;
    s.cdhr = ir.retenue.cdhr;
    s.cdhrDetail = ir.retenue.detail;                          // calcul pour tout le foyer
    s.cdhrAutres = cdhrAutres;
    var auForfait = ir.auForfait, auBareme = ir.auBareme;
    // Éléments du calcul, pour l'affichage : base des prélèvements sociaux, revenu soumis au barème
    // (autres revenus du foyer compris) et impôt dans chacune des deux options.
    s.basePS = basePS;
    s.imposableRemuneration = imposableRemuneration;
    s.deduction = fraisApres(per.deductible);
    s.dividendeImposable = s.bareme ? dividendeImposable : 0;
    s.irAutres = irAutres;
    s.imposable = ir.imposable;
    s.tranche = trancheDetail(s.imposable, p.parts, !!p.couple);
    s.tmi = s.tranche.taux;
    // Versement qui ramènerait le foyer dans la tranche inférieure : déduction en plus pour descendre
    // au début de la tranche, et l'impôt qu'elle économise. Pour un gérant, la déduction de 10 % baisse avec le
    // versement : il faut verser plus que l'écart de revenu imposable (plus petit versement qui suffit).
    if (s.tranche.taux > 0 && s.imposable > s.tranche.bas) {
      var ecart = s.imposable - s.tranche.bas, enPlus = ecart;
      if (forme === "sarl") {
        var vise = revenuNet(per.deductible) - ecart, trop = -1;
        enPlus = ecart + s.deduction;                          // suffit toujours
        while (enPlus - trop > 1) {
          var milieu = Math.floor((trop + enPlus) / 2);
          if (revenuNet(per.deductible + milieu) <= vise) enPlus = milieu; else trop = milieu;
        }
      }
      var apres = calculeIR(per.deductible + enPlus);
      var trancheApres = trancheDetail(apres.imposable, p.parts, !!p.couple).taux;
      if (trancheApres < s.tranche.taux) {
        per.versTranche = { ecart: ecart, enPlus: enPlus, total: per.deductible + enPlus, taux: trancheApres,
                            economie: s.ir - apres.ir, dansPlafond: per.deductible + enPlus <= per.plafond };
      }
    }
    s.irForfait = auForfait;
    s.irBareme = auBareme;
    s.net = s.remuneration + s.dividende - s.cotisationsPersonnelles - s.ps - s.ir - per.versement;
    // Prélevé : le versement sur le plan d'épargne retraite reste au dirigeant, il n'est pas prélevé.
    s.preleve = p.enveloppe ? (p.enveloppe - s.net - per.versement - s.reserve) * 10000 / p.enveloppe : 0;
    s.droits = droits(s);
    return s;
  }
  // part : part de l'enveloppe consacrée à la rémunération, en % ; le reste est distribué en totalité.
  function scenario(forme, part, p) {
    var s = repartition(forme, Math.round(p.enveloppe * part / 100), p, 0);
    s.part = part;
    return s;
  }

  // ---------- Droits acquis sur l'année ----------
  // Ce que les cotisations rapportent : trimestres de retraite de base, points de retraite
  // complémentaire, pension annuelle estimée et indemnité journalière de maladie.
  // Pension de base : on suppose une carrière complète au taux plein et une année comptée dans le
  // revenu annuel moyen ; l'année apporte alors 50 % × revenu plafonné × trimestres / 172.
  function droits(s) {
    var D = B.droits, P = B.pass, r = {};
    var seuil = D.heuresTrimestre * B.smic;
    if (s.forme === "sarl") {
      r.revenu = Math.max(s.assiette, B.tns.retraiteBase.assietteMin);     // la cotisation minimale valide des trimestres
      r.cotisationPoints = s.detail.retraiteCompl;
      r.points = r.cotisationPoints / (D.rci.achat * 100);
      r.valeurPoint = D.rci.service;
      r.ij = s.assiette >= D.ijTns.seuil ? Math.round(Math.min(s.assiette, P) / D.ijTns.diviseur) : 0;
    } else {
      r.revenu = s.brut;
      r.cotisationPoints = taux(tranche(s.brut, "t1"), D.agirc.taux1) + taux(tranche(s.brut, "t2"), D.agirc.taux2);
      r.points = r.cotisationPoints / (D.agirc.achat * 100);
      r.valeurPoint = D.agirc.service;
      // Salaire du mois et plafond arrondis au centime, comme sur le bulletin de paie : la piste part du même montant.
      var plafondMois = Math.round(D.ijSalarie.plafondSmic / 100 * B.smicActuel * D.ijSalarie.heuresMois);
      r.salaireIj = Math.min(Math.round(s.brut / 12), plafondMois);
      r.ij = s.brut >= D.ijSalarie.heuresOuverture * B.smic ? Math.round(r.salaireIj * 3 / 91.25 * D.ijSalarie.taux / 10000) : 0;
    }
    r.trimestres = Math.min(4, Math.floor(r.revenu / seuil));
    r.plafonne = Math.min(r.revenu, P);
    r.pensionBase = Math.round(r.plafonne * D.tauxPlein / 10000 * r.trimestres / D.dureeRequise);
    r.pensionCompl = Math.round(r.points * r.valeurPoint * 100);
    r.pension = r.pensionBase + r.pensionCompl;
    // « Au plafond » se juge sur la rémunération seule, sans les dividendes soumis à cotisations.
    r.auPlafond = (s.forme === "sarl" ? assietteTNS(s.cout) : s.brut) >= P;
    return r;
  }

  // ---------- Étude : trois scénarios nommés par forme, et la courbe ----------
  // Deux questions possibles.
  //   Sans cible : toute la somme est distribuée, on cherche ce qu'il reste au dirigeant.
  //   Avec p.cible (revenu disponible visé sur l'année) : on ne distribue que le dividende
  //   nécessaire pour l'atteindre, on cherche ce qu'il reste dans la société.
  // Un point : la répartition pour un coût de rémunération donné.
  // Valeur nette de la réserve : ce que le dirigeant toucherait en plus si elle était distribuée
  // aussi cette année, avec la même rémunération. Elle supporte alors l'impôt sur le revenu et les
  // prélèvements sociaux, et en SARL les cotisations au-delà du seuil de 10 %.
  function point(forme, cout, p) {
    var tout = repartition(forme, cout, p, 0), s = tout;
    s.reserveNette = 0;
    s.netToutDistribue = tout.net;
    if (!p.cible) { s.atteint = true; return s; }
    if (s.net < p.cible) { s.atteint = false; return s; }   // même en distribuant tout, la cible n'est pas atteinte
    var bas = 0, haut = s.distribuable;                       // plus grande réserve qui laisse la cible atteinte
    if (repartition(forme, cout, p, haut).net >= p.cible) bas = haut;
    while (haut - bas > 1) {
      var milieu = Math.floor((bas + haut) / 2);
      if (repartition(forme, cout, p, milieu).net >= p.cible) bas = milieu; else haut = milieu;
    }
    s = repartition(forme, cout, p, bas);
    s.atteint = true;
    s.netToutDistribue = tout.net;
    s.reserveNette = tout.net - s.net;
    return s;
  }
  // Classement de deux points : avec une cible, d'abord l'atteindre, puis laisser le plus dans la
  // société, en valeur nette pour le dirigeant ; sinon le revenu disponible le plus élevé.
  // Rémunération décidée : le coût sans les cotisations sur dividendes prises en charge par la société. C'est
  // elle, et non le coût, que point() et repartition() attendent.
  function decidee(s) { return s.cout - (s.priseEnCharge || 0); }
  function vaut(s, p) { return p.cible && s.atteint ? 1e15 + s.reserveNette : s.net; }
  // En dessous de cet écart (100 €), un optimum ne justifie pas une répartition plus compliquée.
  var MATERIALITE = 10000;
  var STRATEGIES = [
    { cle: "net", nom: "Maximum de net", nomCible: "Moindre coût", filtre: function () { return true; } },
    { cle: "trimestres", nom: "Quatre trimestres", nomCible: "Quatre trimestres", filtre: function (s, max) { return s.droits.trimestres >= max; } },
    { cle: "plafond", nom: "Jusqu'au plafond", nomCible: "Jusqu'au plafond", filtre: function (s) { return s.droits.auPlafond; }, moindreCout: true }
  ];
  function analyse(forme, p) {
    var PAS = 200, pas = p.enveloppe / PAS, points = [], i;
    for (i = 0; i <= PAS; i++) points.push(point(forme, Math.round(i * pas), p));
    var maxTrimestres = 0;
    points.forEach(function (s) { maxTrimestres = Math.max(maxTrimestres, s.droits.trimestres); });
    var r = { forme: forme, points: points, scenarios: {} };
    STRATEGIES.forEach(function (st) {
      // Meilleur point de la grille, puis deux affinages autour de lui (au dixième, puis au centième du pas).
      var choisi = null, largeur = pas;
      var essaie = function (s) {
        if (!st.filtre(s, maxTrimestres)) return;
        if (!choisi) { choisi = s; return; }
        if (st.moindreCout) {
          // Le plus petit coût qui respecte la contrainte ; avec une cible, à condition de l'atteindre si c'est possible.
          if (p.cible && s.atteint !== choisi.atteint) { if (s.atteint) choisi = s; return; }
          if (s.cout < choisi.cout) choisi = s;
        } else if (vaut(s, p) > vaut(choisi, p)) choisi = s;
      };
      points.forEach(essaie);
      for (var tour = 0; choisi && tour < 2; tour++) {
        var centre = decidee(choisi);
        largeur /= 10;
        for (i = -10; i <= 10; i++) if (i) essaie(point(forme, centre + i * largeur, p));
      }
      if (!choisi) {                                       // contrainte hors de portée : tout en rémunération
        choisi = points[PAS];
        choisi = point(forme, decidee(choisi), p);
        choisi.horsPortee = true;
      }
      // Maximum de net : si tout en dividendes ou tout en rémunération fait presque aussi bien
      // (moins de 100 € d'écart), on retient cette répartition plus simple.
      if (st.cle === "net" && !choisi.horsPortee) {
        [points[0], points[PAS]].forEach(function (x) {
          var ecart = vaut(choisi, p) - vaut(x, p);
          if (x !== choisi && ecart >= 0 && ecart < MATERIALITE && (!choisi.ecartOptimum || ecart < choisi.ecartOptimum)) {
            var optimum = choisi;
            choisi = point(forme, decidee(x), p);
            choisi.ecartOptimum = ecart;
            choisi.optimum = optimum;
          }
        });
      }
      // Copie : deux stratégies peuvent retenir le même point, chacune garde son nom.
      choisi = copie(choisi);
      choisi.strategie = st.cle;
      choisi.nom = p.cible ? st.nomCible : st.nom;
      r.scenarios[st.cle] = choisi;
    });
    // Scénario dominé : un autre fait au moins aussi bien sur tout (revenu ou réserve, trimestres,
    // pension, indemnité journalière) et mieux sur un point.
    STRATEGIES.forEach(function (a) {
      var sa = r.scenarios[a.cle];
      STRATEGIES.forEach(function (b) {
        var sb = r.scenarios[b.cle];
        if (a === b || sa.domineePar) return;
        var ga = [vaut(sa, p), sa.droits.trimestres, sa.droits.pension, sa.droits.ij], gb = [vaut(sb, p), sb.droits.trimestres, sb.droits.pension, sb.droits.ij];
        var auMoins = gb.every(function (x, k) { return x >= ga[k]; }), mieux = gb.some(function (x, k) { return x > ga[k]; });
        if (auMoins && mieux) sa.domineePar = b.cle;
      });
    });
    r.maxTrimestres = maxTrimestres;
    // Seuils qui cassent la courbe, repérés d'un point de la grille au suivant.
    r.seuils = [];
    var seuilIS = p.isReduit && p.enveloppe > B.is.plafondReduit ? (p.enveloppe - B.is.plafondReduit) * 100 / p.enveloppe : null;
    if (seuilIS !== null) r.seuils.push({ cle: "is", part: seuilIS, court: "IS", nom: "Le bénéfice passe sous 42 500 € : il n'est plus imposé qu'à 15 %" });
    for (i = 1; i <= PAS; i++) {
      var a = points[i - 1], b = points[i], part = b.part;
      if (a.droits.trimestres < 4 && b.droits.trimestres >= 4) r.seuils.push({ cle: "trimestres", part: part, court: "4 trim.", nom: "Quatre trimestres de retraite validés" });
      if (!a.droits.auPlafond && b.droits.auPlafond) r.seuils.push({ cle: "plafond", part: part, court: "Plafond", nom: "La rémunération atteint le plafond de la sécurité sociale" });
      if (a.soumis > 0 && b.soumis === 0) r.seuils.push({ cle: "seuil10", part: part, court: "10 %", nom: "Les dividendes passent sous le seuil de 10 % : plus de cotisations sur les dividendes" });
      if (a.tmi !== b.tmi) r.seuils.push({ cle: "tmi", part: part, court: (b.tmi / 100) + " %", nom: "Impôt sur le revenu : passage de la tranche à " + (a.tmi / 100) + " % à la tranche à " + (b.tmi / 100) + " %" });
    }
    return r;
  }

  // Les quatre modes de la présentation (toute la somme distribuée), puis l'analyse de chaque forme.
  function etude(p) {
    memoBulletins = {};
    var tout = {};
    for (var k in p) tout[k] = p[k];
    tout.cible = 0;
    var r = { modes: [
      { nom: "Président de SAS", court: "Salaire SAS", s: scenario("sas", 100, tout) },
      { nom: "Dividendes de SAS", court: "Dividendes SAS", s: scenario("sas", 0, tout) },
      { nom: "Gérant majoritaire de SARL", court: "Rémunération SARL", s: scenario("sarl", 100, tout) },
      { nom: "Dividendes de SARL", court: "Dividendes SARL", s: scenario("sarl", 0, tout) }
    ] };
    r.sas = analyse("sas", p);
    r.sarl = analyse("sarl", p);
    return r;
  }

  var api = { BAREMES: B, choisitAnnee: choisitAnnee, taux: taux, tauxProgressif: tauxProgressif, impotRevenu: impotRevenu, impotDetail: impotDetail, tauxMarginal: tauxMarginal, trancheDetail: trancheDetail, hautsRevenus: hautsRevenus, differentielle: differentielle, decidee: decidee, impotSocietes: impotSocietes, plafondPER: plafondPER,
              assietteTNS: assietteTNS, cotisationsTNS: cotisationsTNS, bulletin: bulletin, bulletinPourCout: bulletinPourCout,
              repartition: repartition, scenario: scenario, droits: droits, point: point, analyse: analyse, etude: etude, STRATEGIES: STRATEGIES };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MoteurRemuneration = api;
})(typeof window !== "undefined" ? window : this);
