// Moteur du plafonnement de la CET en fonction de la valeur ajoutée (page cfe-plafonnement.html).
//
// Sources :
//   - CGI, art. 1647 B sexies : CET plafonnée à un pourcentage de la valeur ajoutée ; le
//     dégrèvement ne peut ramener la CET sous la cotisation minimum de l'art. 1647 D ;
//   - BOI-IF-CFE-40-30-20-30 (version du 29 avril 2026), § 190 : taux de 1,531 % pour 2024,
//     1,438 % pour 2025, 1,531 % pour 2026 et 2027, 1,438 % pour 2028, 1,344 % pour 2029 ;
//   - formulaires 1327-CET-SD (CET 2025 : n° 14108*16 ; CET 2026 : n° 14108*17) et
//     1327-S-CET-SD (micro-entreprises et régime déclaratif spécial) : lignes du calcul,
//     limitation de la valeur ajoutée à 80 % (85 % au-delà de 7,6 M€) du chiffre d'affaires,
//     correction pour une année pleine (tout mois commencé compte pour un mois), cadre G
//     de limitation du dégrèvement.
//
// Montants en euros entiers, comme sur le formulaire (« ne portez pas de centimes »).
// Le fichier ne touche pas à la page : il sert au navigateur (window.MoteurCFE) comme aux
// contrôles lancés avec node (scripts/controle-cfe.js).
(function (racine) {
  "use strict";

  // Taux de plafonnement par année d'imposition, en pour cent (BOFiP, § 190).
  var TAUX = { 2024: 1.531, 2025: 1.438, 2026: 1.531, 2027: 1.531, 2028: 1.438, 2029: 1.344 };
  // Années proposées : celles dont la demande est encore dans le délai ou à venir.
  var ANNEES = [2025, 2026];
  // Numéros des lignes de l'avis de CFE cités par le formulaire de chaque année : total de la
  // CFE de l'établissement (colonne 5 du cadre B), cotisation minimum (ligne 62), montant à
  // payer (cadre H).
  var LIGNES_AVIS = { 2025: { total: 25, minimum: 189, aPayer: 196 }, 2026: { total: 23, minimum: 183, aPayer: 186 } };
  var SEUIL_CA = 7600000;

  // Cadre D-I du 1327-CET-SD : postes de la valeur ajoutée, avec leur numéro de ligne pour la
  // CET 2025 et pour la CET 2026 (null : poste absent du formulaire de cette année-là).
  // ca : le poste entre dans le chiffre d'affaires de la ligne 28b.
  var REEL = [
    { id: "ventes", sens: 1, ca: true, lignes: { 2025: 5, 2026: 5 }, libelle: "Ventes de produits fabriqués, prestations de services et marchandises" },
    { id: "redevances", sens: 1, ca: true, lignes: { 2025: 6, 2026: 6 }, libelle: "Redevances pour concessions, brevets, licences et assimilées" },
    { id: "pv", sens: 1, ca: true, lignes: { 2025: 7, 2026: 7 }, libelle: "Plus-values de cession d'immobilisations rattachées à l'activité normale et courante" },
    { id: "refact", sens: 1, ca: true, lignes: { 2025: 8, 2026: null }, libelle: "Refacturations de frais inscrites au compte de transfert de charges" },
    { id: "autresProduits", sens: 1, lignes: { 2025: 9, 2026: 8 }, libelle: "Autres produits de gestion courante (hors quotes-parts sur opérations faites en commun)" },
    { id: "prodImmo", sens: 1, lignes: { 2025: 10, 2026: 9 }, libelle: "Production immobilisée, à hauteur des charges déductibles" },
    { id: "subExpl", sens: 1, lignes: { 2025: 11, 2026: 10 }, libelle: "Subventions d'exploitation reçues" },
    { id: "stockPlus", sens: 1, lignes: { 2025: 12, 2026: 11 }, libelle: "Variation positive des stocks" },
    { id: "transferts", sens: 1, lignes: { 2025: 13, 2026: null }, libelle: "Transferts de charges déductibles de la valeur ajoutée" },
    { id: "rentrees", sens: 1, lignes: { 2025: 14, 2026: 12 }, libelle: "Rentrées sur créances amorties (résultat d'exploitation)" },
    { id: "achats", sens: -1, lignes: { 2025: 15, 2026: 13 }, libelle: "Achats" },
    { id: "stockMoins", sens: -1, lignes: { 2025: 16, 2026: 14 }, libelle: "Variation négative des stocks" },
    { id: "services", sens: -1, lignes: { 2025: 17, 2026: 15 }, libelle: "Services extérieurs, hors loyers et redevances" },
    { id: "loyers", sens: -1, lignes: { 2025: 18, 2026: 16 }, libelle: "Loyers et redevances, hors crédit-bail, location-gérance et locations de plus de 6 mois" },
    { id: "taxes", sens: -1, lignes: { 2025: 19, 2026: 17 }, libelle: "Taxes déductibles de la valeur ajoutée" },
    { id: "autresCharges", sens: -1, lignes: { 2025: 20, 2026: 18 }, libelle: "Autres charges de gestion courante (hors quotes-parts sur opérations faites en commun)" },
    { id: "chProdImmo", sens: -1, lignes: { 2025: 21, 2026: 19 }, libelle: "Charges déductibles afférentes à la production immobilisée déclarée" },
    { id: "dotLoc", sens: -1, lignes: { 2025: 22, 2026: 20 }, libelle: "Fraction déductible des dotations aux biens donnés en location-gérance, crédit-bail ou location de plus de 6 mois" },
    { id: "mv", sens: -1, lignes: { 2025: 23, 2026: 21 }, libelle: "Moins-values de cession d'immobilisations rattachées à l'activité normale et courante" }
  ];
  // Cadre D-II : BNC sans option pour la comptabilité d'engagement (mêmes lignes en 2025 et 2026).
  var BNC = [
    { id: "recettes", sens: 1, ca: 1, ligne: 29, libelle: "Honoraires ou recettes nets des rétrocessions" },
    { id: "gains", sens: 1, ca: 1, ligne: 30, libelle: "Gains divers (hors remboursements de crédits de TVA)" },
    { id: "tvaDed", sens: 1, ligne: 31, libelle: "TVA déductible sur les dépenses des lignes 33 à 38 (comptabilité TVA incluse)" },
    { id: "pvBnc", sens: 1, ca: 1, ligne: 32, libelle: "Plus-values de cession d'immobilisations (activité normale et courante)" },
    { id: "achatsBnc", sens: -1, ligne: 33, libelle: "Achats" },
    { id: "stockBnc", sens: -1, ligne: 34, libelle: "Variation de stock (diminution ; une augmentation se saisit en négatif)" },
    { id: "servicesBnc", sens: -1, ligne: 35, libelle: "Services extérieurs, hors loyers et redevances" },
    { id: "loyersBnc", sens: -1, ligne: 36, libelle: "Loyers et redevances, hors crédit-bail, location-gérance et locations de plus de 6 mois" },
    { id: "transport", sens: -1, ligne: 37, libelle: "Frais de transport et de déplacement (hors frais forfaitaires)" },
    { id: "gestion", sens: -1, ligne: 38, libelle: "Frais divers de gestion" },
    { id: "tvaRecettes", sens: -1, ca: -1, ligne: 39, libelle: "TVA incluse dans les recettes de la ligne 29" },
    { id: "taxesBnc", sens: -1, ligne: 40, libelle: "Taxes sur le chiffre d'affaires et assimilées, contributions indirectes, TICPE" },
    { id: "dotBnc", sens: -1, ligne: 41, libelle: "Dotations aux biens donnés en location-gérance, crédit-bail ou location de plus de 6 mois" },
    { id: "mvBnc", sens: -1, ligne: 42, libelle: "Moins-values de cession d'immobilisations (activité normale et courante)" }
  ];

  function arrondi(x) { return Math.round(x); }
  function nombre(x) { return typeof x === "number" && isFinite(x) ? x : 0; }
  function postesReel(annee) { return REEL.filter(function (p) { return p.lignes[annee] !== null && p.lignes[annee] !== undefined; }); }

  // Montant sans lequel la valeur ajoutée n'est pas renseignée : le chiffre d'affaires (au moins un
  // de ses postes), les recettes totales en micro, la valeur ajoutée elle-même si elle est connue.
  // saisi(id) dit si le champ est rempli : un 0 saisi compte, un champ vide non.
  // Rend null si tout va bien, sinon { champ, message }.
  function vaManquante(regime, annee, saisi) {
    if (regime === "directe") return saisi("vaDirecte") ? null : { champ: "vaDirecte",
      message: "Renseignez la valeur ajoutée : sans elle, le plafond ne peut pas être calculé. Saisissez 0 si elle est nulle." };
    if (regime === "micro") return saisi("recettesMicro") ? null : { champ: "recettesMicro",
      message: "Renseignez les recettes totales : sans elles, la valeur ajoutée et le plafond ne peuvent pas être calculés. Saisissez 0 s'il n'y en a pas." };
    var ca = (regime === "bnc" ? BNC : postesReel(annee)).filter(function (p) { return p.ca > 0; });
    if (ca.some(function (p) { return saisi(p.id); })) return null;
    return { champ: ca[0].id, message: "Renseignez la valeur ajoutée, en commençant par " + (regime === "bnc" ? "les recettes" : "les ventes") + " (ligne " + (regime === "bnc" ? ca[0].ligne : ca[0].lignes[annee]) +
      ") : sans chiffre d'affaires, le plafond ne peut pas être calculé. Saisissez 0 s'il n'y en a pas." };
  }

  // Valeur ajoutée retenue (ligne 28e, 43e, ou ligne 7 × 80 % du 1327-S).
  // p : { annee, regime: "reel" | "bnc" | "micro" | "directe", postes: { id: montant },
  //       vaDirecte, mois (durée de la période de référence ; 12 par défaut), cession (bool),
  //       recettesMicro, achatsMicro, retroMicro }
  function valeurAjoutee(p) {
    var r = { regime: p.regime, details: [] };
    if (p.regime === "directe") {
      r.produite = arrondi(nombre(p.vaDirecte));
      r.retenue = r.produite;
      return r;
    }
    if (p.regime === "micro") {
      // 1327-S-CET-SD, cadre C : recettes totales – (achats + rétrocessions d'honoraires) ;
      // plafond (cadre D) : ligne 7 × 80 % × taux.
      r.produite = arrondi(nombre(p.recettesMicro) - nombre(p.achatsMicro) - nombre(p.retroMicro));
      r.retenue = Math.max(0, arrondi(r.produite * 0.8));
      r.micro = true;
      return r;
    }
    var liste = p.regime === "bnc" ? BNC : postesReel(p.annee);
    var total1 = 0, total2 = 0, ca = 0;
    liste.forEach(function (poste) {
      var v = arrondi(nombre(p.postes && p.postes[poste.id]));
      if (poste.sens > 0) total1 += v; else total2 += v;
      if (p.regime === "bnc") { if (poste.ca) ca += poste.ca * v; }
      else if (poste.ca) ca += v;
      r.details.push({ ligne: p.regime === "bnc" ? poste.ligne : poste.lignes[p.annee], libelle: poste.libelle, montant: v, sens: poste.sens });
    });
    var l = p.regime === "bnc" ? "43" : "28";
    r.l = l;
    r.total1 = total1;
    r.total2 = total2;
    r.produite = total1 - total2;                      // ligne a
    r.ca = ca;                                         // ligne b
    r.pctCa = ca > SEUIL_CA ? 85 : 80;
    var limite = arrondi(ca * r.pctCa / 100);
    r.corrigee = r.produite > limite ? limite : null;  // ligne c
    var avantAnnee = r.corrigee !== null ? r.corrigee : r.produite;
    var mois = p.mois >= 1 ? Math.ceil(p.mois) : 12;
    r.mois = mois;
    r.anneePleine = mois !== 12 && !p.cession ? arrondi(avantAnnee * 12 / mois) : null;   // ligne d
    r.retenue = r.anneePleine !== null ? r.anneePleine : avantAnnee;                       // ligne e
    return r;
  }

  // Reprise d'une balance (régime réel) : chaque compte de gestion va à son poste, à la main du
  // professionnel, ou hors de la valeur ajoutée (BOI-CVAE-BASE-20-20, comptes du plan comptable admis).
  // Un compte au classement incertain n'est jamais repris d'office : il est rendu avec sa raison.
  // Rend { poste } (repris), { poste, question } (à vérifier, non repris sans accord), { raison } (non repris) ou null (hors valeur ajoutée).
  function posteDuCompte(compte, solde) {
    var c = String(compte || "");
    if (!/^[67]/.test(c)) return null;
    if (/^649/.test(c)) return { raison: "Remboursement de charges de personnel : classement à faire à la main." };
    if (/^(64|66|68|69|76|78)/.test(c)) return null;   // personnel, financier, dotations et reprises, impôt sur les bénéfices
    if (/^70/.test(c)) return { poste: "ventes" };
    if (/^751/.test(c)) return { poste: "redevances" };
    if (/^75[2348]/.test(c)) return { poste: "autresProduits" };
    if (/^72/.test(c)) return { poste: "prodImmo" };
    if (/^74/.test(c) && !/^747/.test(c)) return { poste: "subExpl" };
    if (/^(603|713)/.test(c)) return { poste: solde > 0 ? "stockMoins" : "stockPlus" };
    if (/^60/.test(c)) return { poste: "achats" };
    if (/^612/.test(c)) return { raison: "Crédit-bail : non déductible de la valeur ajoutée." };
    if (/^613/.test(c)) return { poste: "loyers", question: "Déductible si la location ne dépasse pas 6 mois." };
    if (/^6(11|1[4-9]|2)/.test(c)) return { poste: "services" };
    if (/^6351/.test(c)) return { raison: "Impôt direct : non déductible de la valeur ajoutée." };
    if (/^63/.test(c)) return { poste: "taxes", question: "Déductible si la taxe s'ajoute au prix de vente." };
    if (/^65/.test(c) && !/^65[57]/.test(c)) return { poste: "autresCharges" };
    return { raison: "Classement à faire à la main." };
  }
  // comptes : [{ compte, libelle, solde }], soldes en centimes, positifs au débit. accords : { compte: true } pour les comptes à vérifier retenus.
  // Rend { postes: { id: { montant (euros), comptes } }, aVerifier: [{ compte, libelle, solde, poste, texte, retenu }], hors (nombre de comptes) }.
  function repriseComptes(comptes, accords) {
    var r = { postes: {}, aVerifier: [], hors: 0 }, sommes = {};
    (comptes || []).forEach(function (b) {
      if (!b.solde || !/^[67]/.test(b.compte)) return;
      var x = posteDuCompte(b.compte, b.solde), retenu = !!(x && x.poste && (!x.question || (accords && accords[b.compte])));
      if (!x) { r.hors++; return; }
      if (!x.poste || x.question) r.aVerifier.push({ compte: b.compte, libelle: b.libelle || "", solde: b.solde, poste: x.poste || "", texte: x.question || x.raison, retenu: retenu });
      if (!retenu) return;
      var p = REEL.filter(function (y) { return y.id === x.poste; })[0];
      sommes[x.poste] = (sommes[x.poste] || 0) - p.sens * b.solde;
      (r.postes[x.poste] = r.postes[x.poste] || { montant: 0, comptes: [] }).comptes.push(b.compte);
    });
    Object.keys(sommes).forEach(function (id) { r.postes[id].montant = arrondi(sommes[id] / 100); });
    return r;
  }

  // Calcul du plafonnement, cadres B à G du 1327-CET-SD (ou B à F du 1327-S-CET-SD).
  // p : { annee, etablissements: [{ libelle, montant (col. 5), degrevBase (col. 6),
  //       degrevAutres (col. 7) }], assujettiMinimum (bool : établissement principal imposé sur
  //       la base minimum), cotisationMinimum, cvae, + les champs de valeurAjoutee }
  function calcule(p) {
    var taux = TAUX[p.annee];
    if (!taux) return { erreur: "Année d'imposition non prise en charge." };
    var etabs = (p.etablissements || []).filter(function (e) { return nombre(e.montant) > 0; });
    if (!etabs.length) return { erreur: "Renseignez le montant de la CFE d'au moins un établissement (total de cotisation foncière des entreprises de l'avis)." };
    var micro = p.regime === "micro";
    // Cotisations, dégrèvements, cotisation minimum et CVAE due : jamais négatifs (cadres B et C).
    if ((p.etablissements || []).some(function (e) { return e.montant < 0 || e.degrevBase < 0 || e.degrevAutres < 0; }) ||
        p.cotisationMinimum < 0 || (!micro && p.cvae < 0)) {
      return { erreur: "Les cotisations de CFE, les dégrèvements obtenus, la cotisation minimum et la CVAE ne peuvent pas être négatifs." };
    }
    // 1327-S, cadre C : recettes, achats et rétrocessions se portent en positif (1er total – 2e total).
    if (micro && (p.recettesMicro < 0 || p.achatsMicro < 0 || p.retroMicro < 0)) {
      return { erreur: "Les recettes, les achats et les rétrocessions d'honoraires se saisissent en positif : les achats et les rétrocessions sont déduits par le calcul." };
    }
    // Ligne 2 : établissement principal imposé sur la base minimum, la cotisation minimum est due
    // et exclue du plafonnement ; sans elle, la ligne 3 et le dégrèvement seraient surévalués.
    if (p.assujettiMinimum && !(arrondi(nombre(p.cotisationMinimum)) > 0)) {
      return { erreur: "Renseignez la cotisation minimum : l'établissement principal est imposé sur la base minimum, et cette cotisation est exclue du plafonnement (ligne 2 du formulaire)." };
    }
    var r = { annee: p.annee, taux: taux, micro: micro };
    r.l1 = { montant: 0, degrevBase: 0, degrevAutres: 0 };
    etabs.forEach(function (e) {
      r.l1.montant += arrondi(nombre(e.montant));
      r.l1.degrevBase += arrondi(nombre(e.degrevBase));
      r.l1.degrevAutres += arrondi(nombre(e.degrevAutres));
    });
    var minimum = arrondi(nombre(p.cotisationMinimum));
    r.assujettiMinimum = !!p.assujettiMinimum;
    r.l2 = r.assujettiMinimum ? minimum : 0;
    r.l3 = Math.max(0, r.l1.montant - r.l1.degrevBase - r.l1.degrevAutres - r.l2);
    r.l4 = micro ? 0 : arrondi(nombre(p.cvae));
    r.va = valeurAjoutee(p);
    if (r.va.retenue < 0) r.va.retenue = 0;
    // Ligne 60 (8 en micro) : plafond. Le taux est en pour cent ; arrondi à l'euro.
    r.plafond = arrondi(r.va.retenue * taux / 100);
    r.cet = r.l3 + r.l4;
    r.degrevement = Math.max(0, r.cet - r.plafond);   // ligne 61 (9 en micro)
    // Cadre G : limitation. Entreprise non assujettie à la cotisation minimum : la CET ne
    // descend pas sous la cotisation minimum de l'établissement principal (ligne 62).
    if (r.assujettiMinimum) {
      r.l62 = null;
      r.l63 = null;
      r.demande = r.degrevement;                        // ligne 65
    } else {
      r.l62 = minimum;
      r.l63 = Math.max(0, r.cet - minimum);
      r.demande = Math.min(r.degrevement, r.l63);       // ligne 64
    }
    // Renvoi 15 : le dégrèvement porte sur la CFE seule ; il ne peut excéder les cotisations de
    // CFE laissées à la charge de l'entreprise (ligne 3).
    r.limiteCfe = r.demande > r.l3;
    if (r.limiteCfe) r.demande = r.l3;
    r.limiteMinimum = !r.assujettiMinimum && r.degrevement > r.l63;
    // Délai : la demande vaut réclamation, jusqu'au 31 décembre de l'année qui suit la mise en
    // recouvrement de l'avis (LPF, art. R* 196-2 ; mention de l'avis).
    r.delai = { a: p.annee + 1, m: 12, j: 31 };
    // Acompte de CFE de l'année suivante réductible de la moitié du dégrèvement attendu
    // (BOFiP, § 240 ; renvoi 18 du formulaire).
    r.reductionAcompte = Math.floor(r.demande / 2);
    r.formulaire = micro ? "1327-S-CET-SD" : "1327-CET-SD";
    r.lignesAvis = LIGNES_AVIS[p.annee] || null;
    return r;
  }

  // ---------- Lecture d'un avis de CFE ----------
  // lignes : lignes de texte du PDF (MiniLecteur). Les rubriques sont cherchées par leur
  // libellé, qui ne change pas d'une année à l'autre, alors que leur numéro change
  // (total de la CFE : ligne 25 en 2025, 23 en 2026).
  function simple(s) { return String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, "'"); }
  // Montant ou borne de tranche : « 1 167 », « 1 167,00 € », « 341 » ou « 1167 » (espace des milliers
  // perdue à la lecture). Les espaces fines et insécables séparent les milliers. Un nombre mal formé
  // (« 12 5400 ») n'est pas lu, plutôt que tronqué.
  var BORNE = "(?:\\d{1,3}(?:[ \\u00a0\\u202f.]\\d{3})+|\\d+)(?:,\\d{2})?(?![.,]?\\d|[ \\u00a0\\u202f]\\d{3})";
  var NOMBRE = "(" + BORNE + ")";
  // Montant de 1 000 € et plus écrit sans séparateur : sur un scan, un trait de cadre lu « 1 » peut s'y être collé.
  function colle(txt) { return /^\d{4}/.test(txt); }
  function lireNombre(txt) {
    var t = String(txt).replace(/[   .]/g, "").replace(",", ".");
    var n = parseFloat(t);
    return isFinite(n) ? Math.round(n) : null;
  }
  // Colonne suivante serrée contre un montant : dans « 612 183 - INFORMATION », 183 est un numéro de ligne
  // (100 à 199 sur l'avis), pas un groupe de milliers. Deux espaces rétablissent la séparation des colonnes.
  function separe(s) { return s.replace(/(\d)[ \u00a0\u202f](?=1\d{2} ?[-\u2013] ?[A-Z])/g, "$1  "); }
  function cherche(lignes, motif) {
    for (var i = 0; i < lignes.length; i++) {
      var m = motif.exec(separe(simple(lignes[i])));
      if (m) return { m: m, ligne: lignes[i] };
    }
    return null;
  }
  function lisAvis(lignes) {
    var a = { reconnu: false, rubriques: [] };
    var titre = cherche(lignes, /AVIS D'IMPOT (\d{4})/i);
    var cfe = cherche(lignes, /COTISATION FONCIERE DES ENTREPRISES/i);
    a.reconnu = !!(titre && cfe);
    if (!a.reconnu) return a;
    function note(cle, libelle, valeur, trouve) {
      a[cle] = valeur;
      a.rubriques.push({ cle: cle, libelle: libelle, valeur: valeur, ligne: trouve ? trouve.ligne : "",
                         colle: typeof valeur === "number" && cle !== "annee" && colle(trouve.m[1]) });
    }
    var annee = parseInt(titre.m[1], 10);
    note("annee", "Année d'imposition", annee, titre);
    var t;
    t = cherche(lignes, /Date de mise en recouvrement\s*:?\s*(\d{2})\/(\d{2})\/(\d{4})/i);
    if (t) note("recouvrement", "Date de mise en recouvrement", { j: +t.m[1], m: +t.m[2], a: +t.m[3] }, t);
    t = cherche(lignes, /Imposition sur la base minimum[^A-Za-z]*?(OUI|NON)\b/i);
    if (t) note("baseMinimum", "Imposition sur la base minimum", t.m[1].toUpperCase() === "OUI", t);
    t = cherche(lignes, new RegExp("Chiffre d'affaires retenu pour la base minimum\\s*(?:\\(\\d+\\))?\\s+([<>]=?\\s*" + BORNE +
      "(?:\\s*et\\s*[<>]=?\\s*" + BORNE + ")?)(?!\\s*et\\s*[<>])", "i"));
    if (t) note("trancheCa", "Chiffre d'affaires retenu pour la base minimum", t.m[1].replace(/\s+/g, " ").trim(), t);
    t = cherche(lignes, new RegExp("Base minimum applicable\\s*(?:\\(\\d+\\))?\\s+" + NOMBRE, "i"));
    if (t) note("baseMinimumMontant", "Base minimum applicable", lireNombre(t.m[1]), t);
    t = cherche(lignes, new RegExp("Frais de gestion\\s*(?:\\(\\d+\\))?\\s+" + NOMBRE, "i"));
    if (t) note("frais", "Frais de gestion", lireNombre(t.m[1]), t);
    t = cherche(lignes, new RegExp("Total de cotisation fonciere des entreprises\\s*(?:\\(\\d+\\))?\\s+" + NOMBRE, "i"));
    if (t) note("totalCfe", "Total de cotisation foncière des entreprises", lireNombre(t.m[1]), t);
    t = cherche(lignes, new RegExp("COTISATION MINIMUM CFE\\s*(?:\\(\\d+\\))?\\s+" + NOMBRE, "i"));
    if (t) note("cotisationMinimum", "Cotisation minimum de CFE (information)", lireNombre(t.m[1]), t);
    t = cherche(lignes, new RegExp("MONTANT DE VOTRE IMPOT\\s*(?:\\(\\d+\\))?\\s+" + NOMBRE, "i"));
    if (t) note("montantImpot", "Montant de votre impôt", lireNombre(t.m[1]), t);
    // Un total lu sur deux lignes : « 23 - Total des cotisations … 331  24 - Frais de gestion 10 ».
    var totalCot = cherche(lignes, new RegExp("Total des cotisations \\d{4} lissees de la ligne \\d+\\s+" + NOMBRE, "i"));
    if (totalCot) a.cotisationsLissees = lireNombre(totalCot.m[1]);
    // Contrôle arithmétique : cotisations lissées + frais de gestion = total de la CFE.
    if (a.totalCfe !== undefined && a.cotisationsLissees !== undefined && a.frais !== undefined) {
      a.ecartTotal = a.totalCfe - a.cotisationsLissees - a.frais;
    }
    // Montants sans séparateur de milliers que l'addition de l'avis ne confirme pas : à relire sur un scan.
    a.aVerifier = a.rubriques.filter(function (r) {
      return r.colle && !(a.ecartTotal === 0 && (r.cle === "frais" || r.valeur === a.totalCfe));
    });
    return a;
  }

  // Tranche de chiffre d'affaires lue sur l'avis (« <= 32 600 », « > 32 600 et <= 100 000 ») :
  // rend { min, max, minInclus, maxInclus } (bornes en euros, null si ouverte), ou null si illisible.
  function tranche(txt) {
    if (!txt) return null;
    var t = String(txt).replace(/[\s  .]/g, ""), r = { min: null, max: null, minInclus: false, maxInclus: false }, m, ok = false;
    var re = /(<=|>=|<|>)(\d+)/g;
    while ((m = re.exec(t))) {
      ok = true;
      if (m[1][0] === "<") { r.max = parseInt(m[2], 10); r.maxInclus = m[1] === "<="; }
      else { r.min = parseInt(m[2], 10); r.minInclus = m[1] === ">="; }
    }
    return ok ? r : null;
  }
  // Place d'un chiffre d'affaires dans une tranche : -1 en dessous, 0 dedans, 1 au-dessus.
  function placeTranche(t, ca) {
    if (t.min !== null && (t.minInclus ? ca < t.min : ca <= t.min)) return -1;
    if (t.max !== null && (t.maxInclus ? ca > t.max : ca >= t.max)) return 1;
    return 0;
  }

  var api = { calcule: calcule, vaManquante: vaManquante, repriseComptes: repriseComptes, valeurAjoutee: valeurAjoutee, lisAvis: lisAvis, tranche: tranche, placeTranche: placeTranche, lireNombre: lireNombre,
              postesReel: postesReel, REEL: REEL, BNC: BNC, TAUX: TAUX, ANNEES: ANNEES, LIGNES_AVIS: LIGNES_AVIS, SEUIL_CA: SEUIL_CA };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MoteurCFE = api;
})(typeof window !== "undefined" ? window : this);
