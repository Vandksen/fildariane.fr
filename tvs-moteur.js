// Moteur des taxes sur l'affectation des véhicules de tourisme (ex-TVS, ou TVTS) :
// taxe annuelle sur les émissions de CO2 et taxe annuelle sur les polluants atmosphériques
// (code des impositions sur les biens et services, art. L. 421-93 et suivants).
//
// Montants en centimes, sauf les tarifs annuels des barèmes, en euros entiers.
// Le fichier ne touche pas à la page : il sert au navigateur (window.MoteurTVS) comme aux
// contrôles lancés avec node (scripts/controle-tvs.js).
(function (racine) {
  "use strict";

  // ---------- Barèmes. Quand une année change : tout est ici. ----------
  // Barèmes CO2 : tarif marginal par tranche. Chaque tranche est [borne haute incluse, tarif en
  // euros par gramme] ; le dernier tarif s'applique au-delà de la dernière borne. Une borne
  // haute négative signifie qu'il n'y a pas de tranche à 0 € cette année-là.
  // Sources : CIBS art. L. 421-120 (WLTP), L. 421-121 (NEDC), L. 421-122 (puissance
  // administrative), dans leur rédaction issue de la loi de finances pour 2024 ; exemples du
  // BOFiP (100 g/km WLTP : 193 € en 2025, 213 € en 2026, 232 € en 2027).
  var TARIFS_CO2 = [0, 1, 2, 3, 4, 10, 50, 60, 65];
  var BAREMES = {
    2025: {
      wltp: [9, 50, 58, 90, 110, 130, 150, 170],
      nedc: [7, 41, 48, 74, 91, 107, 124, 140],
      pa: [1750, 2500, 4250, 5000, 6250],
      // Taxe polluants : tarif annuel en euros par catégorie.
      polluants: [{ du: "01-01", E: 0, un: 100, autre: 500 }]
    },
    2026: {
      wltp: [4, 45, 53, 85, 105, 125, 145, 165],
      nedc: [3, 37, 44, 70, 87, 103, 120, 136],
      pa: [2000, 3000, 4500, 5250, 6500],
      // Loi n° 2026-103 du 19 février 2026 (loi de finances pour 2026), art. 58 : tarifs relevés
      // à compter du 1er mars 2026. Les jours d'affectation sont répartis entre les deux périodes.
      polluants: [{ du: "01-01", E: 0, un: 100, autre: 500 }, { du: "03-01", E: 0, un: 130, autre: 650 }]
    },
    2027: {
      wltp: [0, 40, 48, 80, 100, 120, 140, 160],
      nedc: [-1, 33, 40, 66, 83, 99, 116, 132],
      pa: [2250, 3250, 4750, 5500, 6750],
      polluants: [{ du: "01-01", E: 0, un: 160, autre: 800 }]
    }
  };
  // Barème de la puissance administrative : tranches de chevaux fiscaux (borne haute incluse).
  var TRANCHES_PA = [3, 6, 10, 15];
  var ANNEES = Object.keys(BAREMES).map(Number);

  // Abattement des véhicules au superéthanol E85 (CIBS art. L. 421-125 ; BOFiP BOI-AIS-MOB-10-30-20
  // § 240) : 40 % des émissions, sauf au-delà de 250 g/km ; 2 chevaux administratifs pour le barème
  // de la puissance administrative, sauf au-delà de 12 CV. Codes énergie concernés (rubrique P.3) :
  // BOI-AIS-MOB-10-20-40 § 160.
  var E85 = { taux: 40, plafond: 250, cv: 2, plafondCV: 12, codes: ["FE", "FG", "FN", "FL", "FH", "FR", "FQ", "FM", "FP"] };
  // Véhicules personnels des salariés et dirigeants remboursés en indemnités kilométriques : la
  // proportion d'affectation (jours) est multipliée par un coefficient selon les kilomètres
  // remboursés dans l'année, puis le montant total dû pour ces véhicules est minoré de 15 000 €
  // (CIBS art. L. 421-110 et L. 421-111 ; BOI-AIS-MOB-10-30-10 § 260 ; BOI-AIS-MOB-10-30-20 § 30-40).
  var SALARIE = { tranches: [[15000, 0], [25000, 25], [35000, 50], [45000, 75], [Infinity, 100]], abattement: 1500000 };

  // Codes énergie (rubrique P.3 de la carte grise) : famille retenue pour la taxe polluants.
  // Électricité ou hydrogène exclusivement : EL, H2, HE, HH ; codes comprenant l'électricité :
  // BOI-AIS-MOB-10-10 § 410.
  var ENERGIES = {
    ES: "Essence", GO: "Gazole", EL: "Électricité", H2: "Hydrogène", HE: "Hydrogène-électricité (hybride rechargeable)",
    HH: "Hydrogène-électricité (hybride non rechargeable)", EE: "Essence-électricité (hybride rechargeable)",
    EH: "Essence-électricité (hybride non rechargeable)", ER: "Essence-électricité (hybride)", EM: "Essence-électricité (hybride)",
    EQ: "Essence-électricité (hybride)", EP: "Essence-électricité (hybride)", GE: "Gazole-électricité (hybride rechargeable)",
    GH: "Gazole-électricité (hybride non rechargeable)", GL: "Gazole-électricité (hybride)", GM: "Gazole-électricité (hybride)",
    GQ: "Gazole-électricité (hybride)", GP: "GPL", EG: "Bicarburation essence-GPL",
    GN: "Gaz naturel (GNV)", EN: "Bicarburation essence-GNV", NE: "GNV-électricité (hybride rechargeable)",
    NH: "GNV-électricité (hybride non rechargeable)", FE: "Superéthanol E85", FG: "Bicarburation superéthanol-GPL",
    FN: "Bicarburation superéthanol-GNV", FL: "Superéthanol-électricité (hybride rechargeable)",
    FH: "Superéthanol-électricité (hybride non rechargeable)", FR: "Superéthanol-électricité (hybride)",
    FQ: "Superéthanol-électricité (hybride)", FM: "Superéthanol-électricité (hybride)", FP: "Superéthanol-électricité (hybride)",
    BL: "Bioéthanol-électricité (hybride)", BH: "Bioéthanol-électricité (hybride)", PE: "GPL-électricité (hybride rechargeable)",
    PH: "GPL-électricité (hybride non rechargeable)", GA: "Gazogène", GF: "Gazole-GNV (bicarburation)"
  };
  var GAZOLE = ["GO", "GE", "GH", "GL", "GM", "GQ", "GA", "GF"];
  var ELECTRIQUE = ["EL", "H2", "HE", "HH"];
  var HYBRIDES = ["EE", "EH", "ER", "EM", "EQ", "EP", "GE", "GH", "GL", "GM", "GQ", "NE", "NH", "FL", "FH", "FR", "FQ", "FM", "FP",
                  "BL", "BH", "PE", "PH", "HE", "HH"];
  // Famille de l'énergie : "electrique" (catégorie E), "gazole" ou "essence" (allumage commandé :
  // essence, GPL, gaz naturel, superéthanol et leurs hybrides).
  function famille(code) {
    code = String(code || "").toUpperCase();
    if (!code) return "";
    if (ELECTRIQUE.indexOf(code) !== -1) return "electrique";
    if (GAZOLE.indexOf(code) !== -1) return "gazole";
    return "essence";
  }

  // ---------- Dates ----------
  function jour(d) { return Math.round(Date.UTC(d.a, d.m - 1, d.j) / 86400000); }
  // Date jj/mm/aaaa d'un numéro de jour rendu par jour().
  function texteDate(n) { return new Date(n * 86400000).toISOString().slice(0, 10).split("-").reverse().join("/"); }
  function joursAnnee(a) { return jour({ a: a + 1, m: 1, j: 1 }) - jour({ a: a, m: 1, j: 1 }); }

  // Jours d'affectation dans l'année : périodes [{debut, fin}] (dates {a, m, j}), ramenées à
  // l'année et fusionnées quand elles se chevauchent. Rend aussi les jours de chaque sous-période
  // de tarif (taxe polluants changée en cours d'année).
  function jours(periodes, annee) {
    var debutAn = jour({ a: annee, m: 1, j: 1 }), finAn = jour({ a: annee, m: 12, j: 31 });
    var p = periodes.map(function (x) {
      return [Math.max(debutAn, x.debut ? jour(x.debut) : debutAn), Math.min(finAn, x.fin ? jour(x.fin) : finAn)];
    }).filter(function (x) { return x[1] >= x[0]; }).sort(function (x, y) { return x[0] - y[0]; });
    var fusion = [];
    p.forEach(function (x) {
      var der = fusion[fusion.length - 1];
      if (der && x[0] <= der[1] + 1) der[1] = Math.max(der[1], x[1]);
      else fusion.push([x[0], x[1]]);
    });
    return fusion;
  }
  function compte(intervalles, de, a) {
    return intervalles.reduce(function (t, x) { var d = Math.max(x[0], de), f = Math.min(x[1], a); return t + (f >= d ? f - d + 1 : 0); }, 0);
  }

  // ---------- Barèmes progressifs ----------
  // Détail tranche par tranche d'un barème CO2 (en grammes) : [{ de, a, taux, quantite, montant }].
  function detailCO2(bornes, grammes) {
    var res = [];
    for (var k = 0; k <= bornes.length; k++) {
      // La tranche k couvre les grammes au-dessus de la borne précédente (0 pour la première),
      // jusqu'à sa propre borne incluse ; la dernière n'a pas de borne haute.
      var bas = k === 0 ? 0 : Math.max(0, bornes[k - 1]), haut = k < bornes.length ? bornes[k] : Infinity;
      var q = Math.max(0, Math.min(grammes, haut) - bas);
      if (q > 0) res.push({ de: bas + 1, a: haut, taux: TARIFS_CO2[k], quantite: q, montant: q * TARIFS_CO2[k] });
      if (grammes <= haut) break;
    }
    return res;
  }
  // Barème de la puissance administrative : tarif marginal par cheval fiscal.
  function detailPA(tarifs, cv) {
    var res = [], bas = 0;
    for (var k = 0; k < tarifs.length; k++) {
      var haut = k < TRANCHES_PA.length ? TRANCHES_PA[k] : Infinity;
      var q = Math.max(0, Math.min(cv, haut) - bas);
      if (q > 0) res.push({ de: bas + 1, a: haut, taux: tarifs[k], quantite: q, montant: q * tarifs[k] });
      bas = haut;
      if (cv <= haut) break;
    }
    return res;
  }
  // Montant en centimes arrondi à l'euro le plus proche (0,50 € compte pour 1).
  function arrondiEuro(c) { return Math.floor((c + 50) / 100) * 100; }
  // Montant exact d'une taxe, porté par la fraction n / d en euros (n et d entiers) : le montant en
  // centimes sert à l'affichage ; l'arrondi à l'euro se fait sur la fraction, en un seul arrondi
  // (8,4986 € donne 8 €, et non 8,50 € puis 9 €).
  function arrondiFraction(n, d) { return Math.floor((2 * n + d) / (2 * d)) * 100; }
  // Décimales utiles à l'affichage du montant exact : 2, ou 4 quand l'arrondi au centime ferait
  // croire à un autre arrondi à l'euro. Les 4 décimales sont tronquées. Rend le texte, sans l'unité.
  function texteExact(n, d, affiche) {
    var c = Math.round(n * 100 / d);
    if (arrondiEuro(c) === arrondiFraction(n, d)) return affiche(c);
    var q = Math.floor(n * 10000 / d);
    return affiche(Math.floor(q / 100)) + ("0" + q % 100).slice(-2);
  }
  function somme(l) { return l.reduce(function (t, x) { return t + x.montant; }, 0); }

  // ---------- Qualification du véhicule ----------
  // Véhicule de tourisme au sens des taxes (CIBS art. L. 421-2, D. 421-0 et D. 421-1 ;
  // BOI-AIS-MOB-10-10 § 90 à 130 ; notice 2857-FC-NOT-SD, I-2-a) : véhicule de catégorie M1 (sauf
  // usage spécial non accessible en fauteuil roulant et « DERIV VP »), ou véhicule N1 qui peut
  // transporter des personnes : camion pick-up d'au moins 5 places, camion hors route (N1G) d'au
  // moins 5 places immatriculé depuis le 1er janvier 2026, camionnette d'au moins trois rangs de
  // places (depuis 2025, sans condition d'usage).
  function soumis(v) {
    if (v.soumis === "oui") return { oui: true, pourquoi: "Déclaré soumis aux taxes dans la saisie." };
    if (v.soumis === "non") return { oui: false, pourquoi: "Déclaré non soumis aux taxes dans la saisie." };
    var cat = String(v.categorie || "").toUpperCase(), genre = String(v.genre || "").toUpperCase();
    var carrosserie = String(v.carrosserie || "").toUpperCase(), places = +v.places || 0;
    if (/DERIV/.test(carrosserie))
      return { oui: false, pourquoi: "Carrosserie « DERIV VP » (rubrique J.3) : voiture adaptée de façon réversible à un usage utilitaire, ce n'est pas un véhicule de tourisme." };
    // Usage spécial : carrosserie européenne (J.2) dont le code de deux lettres commence par S, sauf SH
    // (accessible en fauteuil roulant), véhicule de tourisme exonéré (BOI-AIS-MOB-10-10 § 40, 60 et 90).
    // Le genre national VASP n'en est qu'un indice : J.2 seule fait foi.
    if (/^M1/.test(cat) && /^S[A-GI-Z]$/.test(carrosserie.trim()))
      return { oui: false, pourquoi: "Carrosserie européenne « " + carrosserie.trim() + " » (rubrique J.2) : véhicule à usage spécial (camping-car, ambulance, corbillard…), ce n'est pas un véhicule de tourisme." };
    if (/^M1/.test(cat) && genre.trim() === "VASP" && !/^(A[A-G]|SH)$/.test(carrosserie.trim()))
      return { oui: true, aVerifier: true, pourquoi: "Genre VASP (rubrique J.1) : vérifiez la carrosserie européenne (rubrique J.2). Si son code commence par S (SA camping-car, SB véhicule blindé, SC ambulance, SD corbillard…), le véhicule est à usage spécial et n'est pas taxé : saisissez ce code dans « Carrosserie ». Le code SH (accessible en fauteuil roulant) est exonéré. À défaut, il est taxé comme une voiture particulière." };
    if (/^M1/.test(cat) || (!cat && genre === "VP"))
      return { oui: true, pourquoi: "Voiture particulière" + (cat ? " de catégorie " + cat + " (rubrique J)" : " (genre VP, rubrique J.1)") + " : c'est un véhicule de tourisme." };
    if (/^N1/.test(cat) || (!cat && genre === "CTTE")) {
      if (/PICK|BE\b/.test(carrosserie) && places >= 5)
        return { oui: true, pourquoi: "Camion pick-up de " + places + " places : véhicule de tourisme (au moins 5 places assises)." };
      if (/^N1G/.test(cat) && places >= 5 && v.b && jour(v.b) >= jour({ a: 2026, m: 1, j: 1 }))
        return { oui: true, pourquoi: "Camion hors route (N1G) de " + places + " places, immatriculé depuis le 1er janvier 2026 : véhicule de tourisme." +
                 (/CAMION|\bBA\b/.test(carrosserie) ? "" : " Vérifiez la carrosserie européenne (J.2) : la règle vise le « Camion » ; une « Camionnette » de moins de trois rangs de places n'est pas taxée (choisissez alors « Non » dans « Soumis aux taxes »)."),
                 aVerifier: !/CAMION|\bBA\b/.test(carrosserie) };
      return { oui: false, pourquoi: "Camionnette (N1) : elle n'est un véhicule de tourisme que si c'est un pick-up d'au moins 5 places, un camion hors route (N1G) d'au moins 5 places immatriculé depuis 2026, ou une camionnette qui comporte (ou peut comporter après une manipulation aisée) au moins trois rangs de places assises. Choisissez « Oui » dans « Soumis aux taxes » dans ce dernier cas.", aVerifier: true };
    }
    if (!cat && !genre) return { oui: true, pourquoi: "Catégorie (J) et genre (J.1) non renseignés : le véhicule est traité comme une voiture particulière.", aVerifier: true };
    return { oui: false, pourquoi: "Catégorie « " + (cat || genre) + " » : ce n'est pas un véhicule de tourisme (voiture particulière M1 ou camionnette N1 transportant des personnes)." };
  }

  // Barème CO2 applicable (CIBS art. L. 421-119-1 ; BOI-AIS-MOB-10-30-20 § 210 et 220 ; notice
  // 2857-FC-NOT-SD, II-1), pour les véhicules M1 comme pour les N1 taxables :
  // - WLTP pour un véhicule immatriculé selon la méthode WLTP, c'est-à-dire de première
  //   immatriculation en France depuis le 1er mars 2020 ;
  // - NEDC pour un véhicule de réception européenne, immatriculé pour la première fois depuis le
  //   1er juin 2004, et que l'entreprise n'affectait pas déjà à son activité avant le 1er janvier 2006 ;
  // - puissance administrative pour tous les autres.
  function methode(v) {
    if (v.methode === "wltp" || v.methode === "nedc" || v.methode === "pa")
      return { cle: v.methode, pourquoi: "Barème choisi dans la saisie." };
    if (!v.reception) return { cle: "pa", pourquoi: "Pas de réception européenne : barème de la puissance administrative." };
    if (!v.b) return { cle: "", pourquoi: "Date de première immatriculation (B) manquante : le barème ne peut pas être choisi." };
    var jb = jour(v.b);
    if (jb >= jour({ a: 2020, m: 3, j: 1 })) return { cle: "wltp", pourquoi: "Réception européenne et première immatriculation (B) depuis le 1er mars 2020 : émissions mesurées selon la méthode WLTP. Si le véhicule a d'abord été immatriculé hors de France, c'est la date de première immatriculation en France qui compte." };
    if (v.avant2006) return { cle: "pa", pourquoi: "Véhicule que l'entreprise affectait déjà à son activité avant le 1er janvier 2006 : barème de la puissance administrative." };
    if (jb >= jour({ a: 2004, m: 6, j: 1 })) return { cle: "nedc", pourquoi: "Réception européenne et première immatriculation (B) entre le 1er juin 2004 et le 29 février 2020 : émissions mesurées selon la méthode NEDC." };
    return { cle: "pa", pourquoi: "Première immatriculation (B) avant le 1er juin 2004 : barème de la puissance administrative." };
  }

  // Catégorie de la taxe polluants : E (électricité, hydrogène), 1 (allumage commandé, c'est-à-dire
  // essence, gaz ou superéthanol et leurs hybrides, aux normes Euro 5 ou 6), ou véhicules les
  // plus polluants (tous les autres, dont tous les gazoles).
  function categorie(v) {
    if (v.classe === "E" || v.classe === "1" || v.classe === "autre")
      return { cle: v.classe, pourquoi: "Catégorie choisie dans la saisie." };
    var fam = v.famille || famille(v.energie);
    if (fam === "electrique") return { cle: "E", pourquoi: "Véhicule électrique ou à hydrogène : catégorie E." };
    if (fam === "gazole") return { cle: "autre", pourquoi: "Moteur gazole (allumage par compression) : véhicule parmi les plus polluants, quelle que soit sa norme Euro." };
    if (!fam) return { cle: "", pourquoi: "Énergie (P.3) non renseignée : la catégorie ne peut pas être déterminée." };
    var euro = +v.euro || 0;
    if (euro >= 5) return { cle: "1", pourquoi: "Allumage commandé (essence, gaz ou superéthanol) à la norme Euro " + euro + " : catégorie 1." };
    if (euro) return { cle: "autre", pourquoi: "Allumage commandé à la norme Euro " + euro + ", antérieure à Euro 5 : véhicule parmi les plus polluants." };
    if (v.b && jour(v.b) >= jour({ a: 2011, m: 1, j: 1 }))
      return { cle: "1", pourquoi: "Allumage commandé, norme Euro non lue (V.9) mais première immatriculation depuis le 1er janvier 2011 : véhicule présumé Euro 5 ou 6, catégorie 1." };
    return { cle: "autre", pourquoi: "Allumage commandé, norme Euro non lue (V.9) et première immatriculation avant 2011 : véhicule traité comme parmi les plus polluants. Renseignez la norme Euro si elle est 5 ou 6." };
  }

  // Exonérations reconnues, par motif : CO2 et polluants exonérés ensemble.
  var EXONERATIONS = {
    "": "",
    courte: "Location de courte durée (un mois civil ou 30 jours consécutifs au plus)",
    handicap: "Véhicule accessible en fauteuil roulant",
    interet: "Véhicule affecté aux opérations exonérées de TVA d'un organisme d'intérêt général (CGI, art. 261, 4-9° et 7)",
    location: "Véhicule affecté à l'activité de location",
    transport: "Véhicule affecté au transport public de personnes (taxi, VTC…)",
    ecole: "Véhicule affecté à l'enseignement de la conduite",
    competition: "Véhicule affecté aux compétitions sportives",
    agricole: "Véhicule affecté à une activité agricole ou forestière",
    autre: "Autre exonération (motif à préciser dans la note)"
  };

  // ---------- Calcul d'un véhicule ----------
  // v : { annee, b {a,m,j}, categorie (J), genre (J.1), carrosserie (J.3, ou code J.2), places (S.1), energie (P.3),
  //       famille ("" auto, "essence", "gazole", "electrique"), co2 (V.7, g/km), cv (P.6), euro (V.9),
  //       reception (bool), avant2006 (bool, déjà affecté par l'entreprise avant 2006), methode ("" auto, "wltp", "nedc", "pa"), classe ("" auto, "E", "1", "autre"),
  //       soumis ("" auto, "oui", "non"), e85 (bool), detention ("propriete", "location", "salarie"),
  //       km (kilomètres remboursés, véhicule de salarié), periodes [{debut, fin}], exoneration (clé),
  //       ei (bool, entreprise individuelle) }
  function calcule(v) {
    var annee = v.annee, B = BAREMES[annee], r = { annee: annee, alertes: [], datesAVerifier: [], blocage: "" };
    if (!B) { r.blocage = "Année " + annee + " non prise en charge : barèmes connus pour " + ANNEES.join(", ") + "."; return r; }
    r.soumis = soumis(v);
    r.methode = methode(v);
    r.categorie = categorie(v);
    r.joursAnnee = joursAnnee(annee);
    r.salarie = v.detention === "salarie";

    // Proportion annuelle d'affectation : jours d'affectation sur jours de l'année. Pour le véhicule
    // personnel d'un salarié, les jours de prise en charge comptent de la même façon, puis la
    // proportion est multipliée par le coefficient des kilomètres remboursés.
    var inter = jours(v.periodes && v.periodes.length ? v.periodes : [{}], annee);
    r.jours = compte(inter, -Infinity, Infinity);
    r.intervalles = inter;
    if (r.salarie) {
      var km = +v.km || 0;
      r.km = km;
      r.coefficient = SALARIE.tranches.filter(function (t) { return km <= t[0]; })[0][1];
    }

    // Exonérations : entreprise individuelle, véhicule électrique (CO2), motifs déclarés.
    r.exoneration = "";
    if (!r.soumis.oui) r.exoneration = "Véhicule non soumis : " + r.soumis.pourquoi;
    else if (v.ei) r.exoneration = "Entreprise individuelle : les véhicules qu'elle affecte sont exonérés des deux taxes.";
    else if (/^M1/i.test(v.categorie || "") && /^\s*SH\s*$/i.test(v.carrosserie || "")) r.exoneration = EXONERATIONS.handicap + " (carrosserie européenne SH, rubrique J.2) : exonéré des deux taxes.";
    else if (v.exoneration && EXONERATIONS[v.exoneration]) r.exoneration = EXONERATIONS[v.exoneration] + " : exonéré des deux taxes.";
    var fam = v.famille || famille(v.energie);
    var e85 = !!v.e85 || E85.codes.indexOf(String(v.energie || "").toUpperCase()) !== -1;
    // Électricité et hydrogène combinés (HE, HH) : exonérés, ce ne sont pas les hybrides visés ici.
    if (fam !== "electrique" && HYBRIDES.indexOf(String(v.energie || "").toUpperCase()) !== -1 && annee >= 2025)
      r.alertes.push("Véhicule hybride : l'exonération temporaire des hybrides a pris fin le 31 décembre 2024, il est taxé comme les autres.");

    // ----- Taxe CO2 -----
    var co2 = { tranches: [], tarif: 0, assiette: null, retenu: null, unite: "" };
    r.co2 = co2;
    // Champs de la fiche nécessaires au calcul et non renseignés : b (B), co2 (V.7), cv (P.6), energie (P.3).
    r.manquants = [];
    if (r.methode.cle === "" && !v.b) r.manquants.push("b");
    if (r.methode.cle === "wltp" || r.methode.cle === "nedc") {
      co2.unite = "g/km";
      co2.assiette = v.co2 === "" || v.co2 === null || v.co2 === undefined || isNaN(+v.co2) ? null : +v.co2;
      // Un véhicule électrique ou à hydrogène n'a pas besoin de ses émissions : il est exonéré.
      if (co2.assiette === null && fam === "electrique") co2.assiette = 0;
      if (co2.assiette === null) { r.blocage = "Renseignez le taux d'émission de CO₂ (rubrique V.7)."; r.manquants.push("co2"); }
      else {
        co2.retenu = co2.assiette;
        if (fam === "electrique") co2.retenu = 0;
        else if (e85 && co2.assiette <= E85.plafond) {
          co2.abattementE85 = true;
          co2.retenu = Math.round(co2.assiette * (100 - E85.taux) / 100);
        } else if (e85) r.alertes.push("Superéthanol E85 : émissions supérieures à " + E85.plafond + " g/km, l'abattement de " + E85.taux + " % ne s'applique pas.");
        co2.tranches = detailCO2(B[r.methode.cle], co2.retenu);
        co2.tarif = somme(co2.tranches);
      }
    } else if (r.methode.cle === "pa") {
      co2.unite = "CV";
      co2.assiette = v.cv === "" || v.cv === null || v.cv === undefined || isNaN(+v.cv) ? null : +v.cv;
      if (co2.assiette === null || co2.assiette <= 0) { r.blocage = "Renseignez la puissance administrative en chevaux fiscaux (rubrique P.6)."; r.manquants.push("cv"); }
      else {
        co2.retenu = co2.assiette;
        if (e85 && fam !== "electrique" && co2.assiette <= E85.plafondCV) {
          co2.abattementE85 = true;
          co2.retenu = Math.max(0, co2.assiette - E85.cv);
        } else if (e85 && fam !== "electrique") r.alertes.push("Superéthanol E85 : puissance supérieure à " + E85.plafondCV + " CV, l'abattement de " + E85.cv + " CV ne s'applique pas.");
        co2.tranches = detailPA(B.pa, co2.retenu);
        co2.tarif = fam === "electrique" ? 0 : somme(co2.tranches);
      }
    } else r.blocage = r.methode.pourquoi;
    if (fam === "electrique") co2.electrique = true;

    // ----- Taxe polluants -----
    var pol = { periodes: [], tarifMoyen: 0 };
    r.polluants = pol;
    var cle = r.categorie.cle === "1" ? "un" : r.categorie.cle;
    if (!cle) {
      if (!r.blocage) r.blocage = r.categorie.pourquoi;
      if (!fam) r.manquants.push("energie");
    }
    else {
      B.polluants.forEach(function (t, k) {
        var md = t.du.split("-"), de = jour({ a: annee, m: +md[0], j: +md[1] });
        var suivant = B.polluants[k + 1], a = jour({ a: annee, m: 12, j: 31 });
        if (suivant) { var ms = suivant.du.split("-"); a = jour({ a: annee, m: +ms[0], j: +ms[1] }) - 1; }
        pol.periodes.push({ du: { a: annee, m: +md[0], j: +md[1] }, tarif: t[cle], joursPeriode: a - de + 1, jours: compte(inter, de, a) });
      });
    }

    // Véhicule exonéré ou non soumis : la taxe est nulle sans connaître ses émissions, sa puissance ou son
    // énergie. La date B reste demandée : la qualification d'un N1G en dépend.
    r.nonChiffre = false;
    if (r.exoneration && r.blocage && v.b) { r.nonChiffre = true; r.blocage = ""; r.manquants = []; }

    // ----- Montants dus -----
    // Taxe = tarif annuel × proportion d'affectation (jours / jours de l'année), en centimes
    // (CIBS art. L. 421-107). Quand le tarif change en cours d'année, chaque tarif compte pour ses
    // jours d'affectation (art. L. 421-108). Pour un véhicule de salarié, le résultat est multiplié
    // par le coefficient des kilomètres remboursés (art. L. 421-110 ; fiche 2858-FC-SD, colonne N).
    // Chaque taxe de chaque véhicule est arrondie à l'euro le plus proche, 0,50 € comptant pour 1
    // (CIBS art. L. 131-1 ; BOI-AIS-MOB-10-30-10 § 150) ; le montant exact reste en mémoire pour
    // le détail du calcul.
    r.taxeCO2 = 0; r.taxePolluants = 0; r.exactCO2 = 0; r.exactPolluants = 0;
    if (r.nonChiffre) { if (r.jours === 0) r.alertes.push("Aucun jour d'affectation dans l'année " + annee + " : vérifiez les périodes."); }
    else if (!r.blocage) {
      var coef = r.salarie ? r.coefficient : 100, d = r.joursAnnee * 100;
      var nCO2 = co2.tarif * r.jours * coef;
      var nPol = pol.periodes.reduce(function (t, p) { return t + p.tarif * p.jours; }, 0) * coef;
      r.fractionCO2 = [nCO2, d]; r.fractionPolluants = [nPol, d];
      r.exactCO2 = Math.round(nCO2 * 100 / d);
      r.exactPolluants = Math.round(nPol * 100 / d);
      r.taxeCO2 = arrondiFraction(nCO2, d);
      r.taxePolluants = arrondiFraction(nPol, d);
      if (r.exoneration) { r.exonereCO2 = r.taxeCO2; r.exonerePolluants = r.taxePolluants; r.taxeCO2 = 0; r.taxePolluants = 0; }
      if (!r.salarie && !r.exoneration && v.detention === "location" && r.jours > 0 && r.jours <= 30)
        r.alertes.push("Location de " + r.jours + " jours dans l'année : si la location ne dépasse pas un mois civil ou 30 jours consécutifs, choisissez l'exonération « Location de courte durée ».");
      // Dates de la fiche qui se contredisent, signalées sans bloquer le calcul : période dont la fin
      // précède le début (aucun jour compté), ou affectation avant la première immatriculation (B),
      // cas d'une période laissée vide pour un véhicule mis en circulation dans l'année.
      if (!r.exoneration) {
        (v.periodes || []).forEach(function (x) {
          if (x.debut && x.fin && jour(x.fin) < jour(x.debut))
            r.datesAVerifier.push("Période d'affectation du " + texteDate(jour(x.debut)) + " au " + texteDate(jour(x.fin)) + " : la fin précède le début, aucun jour n'est compté pour cette période. Corrigez les dates.");
        });
        if (v.b && r.taxeCO2 + r.taxePolluants > 0 && inter[0][0] < jour(v.b))
          r.datesAVerifier.push("L'affectation est comptée à partir du " + texteDate(inter[0][0]) + ", avant la première immatriculation du véhicule (B : " + texteDate(jour(v.b)) + ") : renseignez la date de début d'affectation, ou corrigez la date B.");
        r.alertes = r.alertes.concat(r.datesAVerifier);
      }
      if ((!r.salarie || r.coefficient > 0) && r.jours === 0) r.alertes.push("Aucun jour d'affectation dans l'année " + annee + " : vérifiez les périodes.");
    }
    r.total = r.taxeCO2 + r.taxePolluants;
    return r;
  }

  // ---------- Parc ----------
  // Additionne les véhicules calculés (montants déjà arrondis à l'euro) et applique l'abattement
  // de 15 000 € aux véhicules des salariés. L'arrondi final des totaux ne change alors plus rien ;
  // il est gardé pour la déclaration (notice 2857-FC-NOT-SD, « Arrondis fiscaux »).
  function parc(resultats) {
    var t = { co2: 0, polluants: 0, salaries: 0, abattement: 0 };
    resultats.forEach(function (r) {
      if (r.blocage) return;
      t.co2 += r.taxeCO2; t.polluants += r.taxePolluants;
      if (r.salarie) t.salaries += r.total;
    });
    // L'abattement porte sur le montant dû au titre des véhicules des salariés ; il est imputé
    // d'abord sur la taxe CO2, puis sur la taxe polluants.
    t.abattement = Math.min(t.salaries, SALARIE.abattement);
    var surCO2 = Math.min(t.abattement, resultats.reduce(function (s, r) { return s + (r.salarie && !r.blocage ? r.taxeCO2 : 0); }, 0));
    t.co2Net = t.co2 - surCO2;
    t.polluantsNet = t.polluants - (t.abattement - surCO2);
    t.co2Declare = Math.round(t.co2Net / 100) * 100;
    t.polluantsDeclare = Math.round(t.polluantsNet / 100) * 100;
    t.total = t.co2Declare + t.polluantsDeclare;
    return t;
  }

  var api = { BAREMES: BAREMES, TARIFS_CO2: TARIFS_CO2, TRANCHES_PA: TRANCHES_PA, ANNEES: ANNEES, E85: E85, SALARIE: SALARIE,
              ENERGIES: ENERGIES, EXONERATIONS: EXONERATIONS, famille: famille, jour: jour, joursAnnee: joursAnnee,
              detailCO2: detailCO2, detailPA: detailPA, soumis: soumis, methode: methode, categorie: categorie,
              calcule: calcule, parc: parc, arrondiEuro: arrondiEuro, texteExact: texteExact };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MoteurTVS = api;
})(typeof window !== "undefined" ? window : this);
