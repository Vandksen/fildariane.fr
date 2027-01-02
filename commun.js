/* Le Fil d’Ariane — fonctions communes : montants, dates, tableau d'écritures, copie pour ACDCompta ou Sage Génération Experts.
   Chaque page attend les éléments d'id : lignes, vide, copier, etat, alertes ; et, si elle
   affiche le bloc de contrôle, totDebit, totCredit, equilibre, nbLignes. */
window.MiniOutils = (function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var ecritures = [];

  // Numéro de version affiché en bas du menu. À augmenter à CHAQUE publication :
  // dernier chiffre pour une retouche, chiffre du milieu pour un nouvel outil.
  // C'est ce numéro qui déclenche la mise à jour automatique des pages déjà ouvertes
  // (voir verifieVersion) : sans changement de numéro, pas de mise à jour.
  // Mettre le MÊME numéro dans version.json : c'est ce petit fichier que les pages ouvertes
  // consultent pour savoir si une nouvelle version est publiée.
  // Ajouter aussi un bloc en tête de versions.html pour décrire ce qui change.
  var VERSION = "1.279.1";

  // Type de chaque outil (champ « type ») : ce sur quoi il travaille, affiché en étiquette sur
  // sa page et sur sa carte de l'accueil (voir etiquettesType).
  //   calcul  : des paramètres saisis (taux, montants, dates) ;
  //   balance : une balance collée ;
  //   detail  : le détail collé d'un compte (grand livre, relevé, écritures) ;
  //   document : un document déposé (PDF, scan ou photo).
  var TYPES = {
    calcul: { nom: "Calcul", aide: "Outil de calcul : il travaille sur les paramètres que vous saisissez." },
    balance: { nom: "Balance", aide: "Il travaille sur une balance collée." },
    detail: { nom: "Détail d'un compte", aide: "Il travaille sur le détail collé d'un compte : grand livre, relevé ou écritures." },
    document: { nom: "Document", aide: "Il lit un document déposé : PDF, scan ou photo." }
  };

  // Catégorie « Tenue » du menu : écritures courantes de la tenue.
  // Catégorie « Mission » (ancienne « Onboarding ») : arrivée d'un nouveau client (courrier de résiliation de la mission du
  // confrère, puis reprise du dossier auprès de lui), dans l'ordre où le cabinet les envoie.
  var ONBOARDING = [
    { fichier: "resiliation-mission.html", nom: "Résiliation de mission", type: "calcul", nouveau: "2026-12-15", mots: "onboarding resiliation resilier mission lettre de mission expert comptable courrier recommande preavis fin tva paie dsn changement cabinet" },
    { fichier: "reprise-dossier.html", nom: "Reprise de dossier", type: "calcul", nouveau: "2026-12-15", mots: "onboarding reprise dossier nouveau client confrere precedent expert comptable lettre de mission mail fec deontologie 163 relance ics" }
  ];
  // Pour ajouter un outil : une ligne ici, à sa place dans l'ordre d'affichage.
  // « sous » : sous-menu de la catégorie (titre dans le menu et sur l'accueil), dans toutes les
  // catégories sauf Mission ; les outils d'un même sous-menu se suivent.
  var PRODUCTION = [
    { fichier: "extournes.html", nom: "Extournes", sous: "Écritures courantes", type: "detail", mots: "contre-passation ouverture inventaire reprise extourne 4081 4181 4686 4687" },
    { fichier: "abo-mensuel.html", nom: "Abonnement mensuel", sous: "Écritures courantes", type: "calcul", mots: "abonnement charges constatees avance cca 486 etalement loyer 613 pca 487" },
    // Ex-Cutoff : étale les charges et produits lus dans un FEC (comptes 4886 et 4887) ; reprend « Cutter » (anciens-outils).
    { fichier: "cutoff.html", nom: "Abonnement sur FEC", sous: "Écritures courantes", type: "detail", nouveau: "2026-12-24", mots: "abonnement cutoff cut-off cutter etalement etaler charges periodiques produits periode 4886 fec tableau de bord dashboard" },
    { fichier: "loyer-bureau.html", nom: "Loyer du bureau à domicile", sous: "Charges du dirigeant", type: "calcul", mots: "domicile loyer quote-part bureau" },
    { fichier: "rem-gerance.html", nom: "Rémunération gérance", sous: "Charges du dirigeant", type: "calcul", mots: "gerant remuneration 644 108 compte courant 455 salaires dirigeant" },
    { fichier: "indemnites-km.html", nom: "Indemnités kilométriques", sous: "Charges du dirigeant", type: "calcul", mots: "ik km kilometres kilometriques bareme frais vehicule deplacement 6251 voiture dirigeant" },
    { fichier: "cotisations-urssaf.html", nom: "Cotisations Urssaf", sous: "Charges du dirigeant", type: "document", nouveau: "2026-12-14", mots: "urssaf cotisations sociales regularisation provisionnelles definitives artiste auteur tns csg crds cfp 431 646 6378" },
    { fichier: "import-banque.html", nom: "Import banque", sous: "Banque", type: "detail", mots: "releve banque 512 csv import rapprochement bancaire" },
    { fichier: "releve-carte.html", nom: "Relevé de carte différée", sous: "Banque", type: "document", nouveau: "2026-12-15", mots: "releve carte bancaire cb debit differe 467 467cb 467relcb paiements carte regroupement banque" }
  ];
  // Catégorie « Clôture » du menu : calculs et écritures d'inventaire, révision des comptes.
  var CLOTURE = [
    { fichier: "fnp.html", nom: "Calcul de FNP", sous: "Écritures d'inventaire", type: "calcul", mots: "factures non parvenues 408 4081 charges a payer provision prorata" },
    { fichier: "interets-courus.html", horsCabinet: true, nom: "Intérêts courus", sous: "Écritures d'inventaire", type: "detail", mots: "icne emprunt 1688 interets courus 66116 echeancier" },
    { fichier: "decomposition-immeuble.html", nom: "Décomposition immeuble", sous: "Écritures d'inventaire", type: "calcul", mots: "composants terrain amortissement batiment immeuble 2131 2135" },
    { fichier: "subventions.html", nom: "Reprise des subventions", sous: "Écritures d'inventaire", type: "calcul", mots: "subvention investissement 131 139 777 reprise" },
    { fichier: "revalorisation-loyer.html", nom: "Revalorisation de loyer", sous: "Écritures d'inventaire", type: "detail", mots: "irl ilc ilat indice loyer bail" },
    { fichier: "combinaisons.html", nom: "Chercheur de combinaisons", sous: "Révision", type: "detail", mots: "lettrage somme montants rapprochement pointage" },
    { fichier: "revue-tiers.html", nom: "Revue assistée des tiers", sous: "Révision", type: "detail", pro: true, mots: "401 411 lettrage fournisseurs clients balance agee" },
    { fichier: "points-suspens.html", nom: "Points en suspens", sous: "Révision", type: "calcul", nouveau: "2026-12-13", mots: "compte d'attente 471 lps points en suspens pieces manquantes liste client bilan tenue cycles relance pdf mail" },
    { fichier: "resultat-exceptionnel.html", nom: "Résultat exceptionnel", sous: "Révision", type: "calcul", nouveau: "2026-12-30", mots: "67 77 79 exceptionnel transfert de charges nouveau pcg comptes supprimes 671 675 771 775 777 791 658 678 778 reclassement cession penalites degrevement subvention fec" },
    { fichier: "reunion-synthese.html", nom: "Réunion de synthèse", sous: "Restitution", type: "calcul", pro: true, nouveau: "2026-12-18", mots: "reunion synthese revue dossier actions todo decisions client recap mail equipe bilan" },
    { fichier: "note-synthese.html", nom: "Note de synthèse", sous: "Restitution", type: "calcul", nouveau: "2026-12-18", mots: "note synthese revue dossier bilan points saillants associe visa enjeux bibliotheque sujets" },
    { fichier: "juridique-annuel.html", nom: "Juridique annuel", sous: "Restitution", type: "calcul", nouveau: "2026-12-19", mots: "juridique annuel approbation des comptes ago assemblee generale pv proces verbal affectation resultat dividendes reserve legale capitaux propres comptes courants associes 455" },
    { fichier: "conventions-reglementees.html", nom: "Conventions réglementées", sous: "Restitution", type: "calcul", nouveau: "2027-01-02", mots: "conventions reglementees courantes libres interdites rapport special gerant president associe dirigeant L. 223-19 L. 227-10 loyer compte courant 455 451 caution fec assemblee registre decisions" }
  ];
  // Catégorie « Fiscalité » : TVA, avantages, véhicules et taxes annuelles (ancienne catégorie « Taxes » comprise).
  var FISCALITE = [
    { fichier: "tva-annee.html", nom: "TVA de l'année", sous: "TVA", type: "detail", mots: "tva 4457 4456 44571 44566 ca3 rapprochement controle" },
    { fichier: "recap-ca3.html", nom: "Récapitulatif des CA3", sous: "TVA", type: "document", mots: "ca3 tva declarations" },
    { fichier: "tva-avantages-nature.html", nom: "TVA avantages en nature", sous: "TVA", type: "calcul", mots: "aen tva collectee vehicule" },
    { fichier: "marchand-de-biens.html", nom: "Marchand de biens", sous: "TVA", type: "calcul", pro: true, nouveau: "2026-12-12", mots: "mdb tva sur marge immobilier achat revente 268 1115 droits mutation lots immeuble neuf" },
    { fichier: "regularisation-tva.html", nom: "Régularisation de TVA", sous: "TVA", type: "calcul", pro: true, nouveau: "2026-12-22", mots: "regularisation tva immobilisation cession reversement complement deduction cinquieme vingtieme 207 annexe ii cibs coefficient changement affectation utilisation cessation ca3 ligne 15 21" },
    { fichier: "avantage-nature.html", nom: "Avantage en nature véhicule", sous: "Véhicules et avantages", type: "calcul", mots: "aen voiture vehicule logement dirigeant salaires paie" },
    { fichier: "plafond-vehicule.html", horsCabinet: true, nom: "Plafond véhicule", sous: "Véhicules et avantages", type: "calcul", mots: "tvs amortissement non deductible vehicule voiture dirigeant liasse 2035" },
    { fichier: "tvs.html", nom: "Taxes véhicules (ex-TVS)", sous: "Véhicules et avantages", type: "document", mots: "tvs taxe vehicules societes co2 taxes annuelles annuelle voiture" },
    { fichier: "medecins-secteur1.html", nom: "Médecins secteur 1", sous: "Impôts et taxes", type: "calcul", mots: "medecin 2035 bnc csg liasse" },
    { fichier: "taxes-marque.html", nom: "Taxes de dépôt de marque", sous: "Impôts et taxes", type: "calcul", pro: true, mots: "inpi marque depot" },
    { fichier: "plus-values-is.html", nom: "Plus-values à l'IS", sous: "Impôts et taxes", type: "calcul", pro: true, nouveau: "2026-12-22", mots: "plus-value moins-value cession impot societes is long terme court terme titres participation quote-part frais charges 12 % 219 a quinquies spi fcpr scr 15 19 238 quindecies branche complete exoneration liasse 2058" },
    { fichier: "lmnp.html", nom: "LMNP", sous: "Location", type: "calcul", nouveau: "2026-12-29", mots: "lmnp balance loueur meuble non professionnel location meublee resultat fiscal deficit reportable dix ans 156 2042 c pro 5ny 5na 5ga amortissement non deductible differe reporte 39 c 330 2033 bic reel plafonnement loyers loi de finances 2027 liasse" },
    { fichier: "tableau-2072.html", nom: "Tableau de passage 2072", sous: "Location", type: "calcul", nouveau: "2026-12-29", mots: "2072 sci ir location nue revenus fonciers resultat foncier tableau de passage engagement tresorerie loyers encaisses charges payees fec repartition associes bic 238 bis k i100 excel liasse" }
  ];
  // Catégorie « Conseil » : aide à la décision du dirigeant et recouvrement.
  var CONSEIL = [
    { fichier: "remuneration-dirigeant.html", nom: "Rémunération du dirigeant", sous: "Dirigeant", type: "calcul", mots: "dividendes salaires tns sas sarl is ir", nouveau: "2026-12-09" },
    { fichier: "recommandations.html", nom: "Recommandations", sous: "Dirigeant", pro: true, mots: "recommandations conseil mail cartes cheques vacances cesu prefinance prevoyance dirigeant", nouveau: "2026-12-10" },
    { fichier: "transmission.html", nom: "Valorisation et transmission", sous: "Dirigeant", type: "calcul", pro: true, mots: "evaluation cession valorisation titres" },
    { fichier: "presentation-comptes.html", nom: "Présentation des comptes", sous: "Dirigeant", type: "calcul", nouveau: "2027-01-01", mots: "rendez vous bilan client ecran projeter slides diaporama sig soldes intermediaires de gestion resultat benefice perte marge tresorerie annuel restitution bic bnc sci fec" },
    { fichier: "tableau-flux-tresorerie.html", nom: "Tableau de flux de trésorerie", sous: "Trésorerie", type: "calcul", nouveau: "2026-12-31", mots: "ou est passe l argent tft tresorerie resultat banque benefice variation passage cascade flux financement bfr besoin fonds de roulement clients stocks fournisseurs emprunts associes dividendes fec client explication" },
    { fichier: "penalites-retard.html", nom: "Pénalités de retard", sous: "Trésorerie", type: "calcul", mots: "interets moratoires retard paiement 40 indemnite forfaitaire recouvrement" }
  ];
  var OUTILS = ONBOARDING.concat(PRODUCTION, CLOTURE, FISCALITE, CONSEIL);
  // Outils retirés du site mais gardés pour un usage en local : absents du menu et de l'accueil,
  // ils gardent l'encadré « Menu » des dossiers (outilPage).
  // Pour en retirer un : sa ligne de OUTILS vient ici.
  // Contrôle de cohérence : remplacé par Minotaure en 1.168.0 ; la page reste pour rouvrir les dossiers sauvegardés.
  // Supervision de la tenue : remplacée par Minotaure en 1.170.2 ; même règle.
  var HORS_MENU = [
    { fichier: "controle-coherence.html", nom: "Contrôle de cohérence", sous: "Contrôles", type: "balance", mots: "balance controle anomalies" },
    { fichier: "supervision-tenue.html", nom: "Supervision de la tenue", sous: "Contrôles", type: "detail", mots: "supervision tenue fec provisoire doublons lettrage caisse attente 471 tva od paie numerotation factures cabinet" }
  ];
  // horsCabinet: true : outil masqué en mode cabinet (html.categorie-cabinet, comptes du domaine
  // du cabinet) : absent du menu, de l'accueil, des recherches et des « Étape suivante ».
  // Le masquage passe par la classe « hors-cabinet » (commun.css), posée par marqueHorsCabinet sur
  // chaque lien vers ces outils : il suit la connexion et la déconnexion sans recharger la page.
  // La page de l'outil reste ouverte à qui en a l'adresse.
  function estCabinet() { return document.documentElement.classList.contains("categorie-cabinet"); }
  function marqueHorsCabinet(racine) {
    ONBOARDING.concat(PRODUCTION, CLOTURE, FISCALITE, CONSEIL).forEach(function (o) {
      if (!o.horsCabinet) return;
      Array.prototype.forEach.call((racine || document).querySelectorAll('a[href="' + o.fichier + '"]'), function (a) { a.classList.add("hors-cabinet"); });
    });
  }
  // Sans compte connecté (1.195.0) : les outils PRO et « Mes dossiers » sont retirés du menu, de l'accueil, des
  // recherches et des « Étape suivante ». La classe « reserve-compte » est posée sur leurs liens et sur les titres
  // qui n'annonceraient plus rien ; commun.css la masque sous html.sans-compte (posée par avant.js, puis majCompte) :
  // l'affichage suit donc la connexion et la déconnexion sans recharger la page. Les pages restent ouvertes à qui en
  // a l'adresse, avec leur cadre « Outil PRO » (compte.js) ou l'invitation à se connecter (dossiers.html).
  function sansCompte() { return document.documentElement.classList.contains("sans-compte"); }
  function pagesReservees() {
    var p = { "dossiers.html": true };
    OUTILS.concat(ANALYSE, CONTROLES_FEC, REFERENTIEL, WIKI).forEach(function (o) { if (o.pro) p[o.fichier] = true; });
    return p;
  }
  function marqueReserves(racine) {
    var pages = pagesReservees(), tous = function (s, dans) { return Array.prototype.slice.call((dans || racine).querySelectorAll(s)); };
    var reserve = function (e, oui) { e.classList.toggle("reserve-compte", oui); };
    var toutReserve = function (l) { return l.length > 0 && l.every(function (a) { return a.classList.contains("reserve-compte"); }); };
    // « minotaure.html#controles » suit sa page.
    tous("a.entree, a.carte, .plus-utilises a, .autres-outils a").forEach(function (a) { reserve(a, !!pages[(a.getAttribute("href") || "").split("#")[0]]); });
    // Menu : sous-menus, puis catégories et leur titre.
    tous(".sous-menu:not(.pliable)").forEach(function (g) { reserve(g, toutReserve(tous("a.entree", g))); });
    tous(".groupe:not(.libres):not(.groupe-plus)").forEach(function (g) {
      var oui = toutReserve(tous("a.entree", g));
      reserve(g, oui);
      if (g.previousElementSibling) reserve(g.previousElementSibling, oui);
    });
    // Accueil : intertitres (les cartes qui suivent, jusqu'au prochain), puis rubriques.
    tous(".cartes").forEach(function (c) {
      tous(".cartes-sous", c).forEach(function (t) {
        var l = [];
        for (var n = t.nextElementSibling; n && !n.classList.contains("cartes-sous"); n = n.nextElementSibling) l.push(n);
        reserve(t, toutReserve(l));
      });
      var oui = toutReserve(tous("a.carte", c));
      reserve(c, oui);
      if (c.previousElementSibling && c.previousElementSibling.classList.contains("cartes-titre")) reserve(c.previousElementSibling, oui);
    });
  }
  // Ligne utilisable d'une barre d'actions : « Ouvrir un dossier » n'y est pas sans compte.
  function ligneActive() { return ".ba-ligne:not(:disabled)" + (sansCompte() ? ":not(.reserve-compte)" : ""); }
  // Outil à ne pas proposer à ce visiteur.
  function outilMasque(o) { return !!(o.horsCabinet && estCabinet()) || !!(o.pro && sansCompte()); }
  // Catégorie « Analyse et contrôles » du menu, avec CONTROLES_FEC : contrôles et revues à partir de données collées.
  // Pour y ajouter une page : une ligne ici, de la même forme que dans OUTILS.
  var ANALYSE = [
    { fichier: "dates-week-end.html", nom: "Dates de week-end", sous: "Contrôles", type: "detail", mots: "dimanche ferie dates" },
    { fichier: "navigateur-fec.html", nom: "Navigateur de comptabilité", sous: "Lecture des données", type: "detail", nouveau: "2026-12-26", mots: "fec cds acd sauvegarde exercice fichier ecritures lecteur navigateur balance grand livre ecriture cycles revision revue comptes" },
    { fichier: "analyse-achats.html", nom: "Analyse des achats et ventes", sous: "Lecture des données", type: "detail", mots: "achats ventes fournisseurs clients" }
  ];
  // En tête de la catégorie « Analyse et contrôles » : Minotaure et la liste expliquée de ses contrôles (une vue de la même page).
  // FEC_OUTIL : la seule entrée qui compte comme un outil (accès PRO, recherche, accueil), comme pour le wiki.
  var CONTROLES_FEC = [
    { fichier: "minotaure.html", nom: "Minotaure", sous: "Contrôles", pro: true, nouveau: "2026-12-24", mots: "minotaure minotaur controles du fec fichier ecritures comptables revision cloture anomalies tva lettrage caisse doublons numerotation" },
    { fichier: "minotaure.html#controles", nom: "Liste des contrôles", sous: "Contrôles", mots: "minotaure liste controles du fec fonctionnement regles explication" }
  ];
  var FEC_OUTIL = [CONTROLES_FEC[0]];
  // Catégorie « Référentiel » du menu : pages de consultation, lisibles aussi sur téléphone.
  // Pour y ajouter une page : une ligne ici, de la même forme que dans OUTILS.
  // pro: true (dans n'importe quelle catégorie) : outil PRO, réservé aux comptes qui y ont accès
  // (compte.js) ; il porte une pastille « PRO » dans le menu, sur l'accueil et sur sa page.
  // « sous » : sous-catégorie du menu ; les pages d'une même sous-catégorie se suivent dans la liste.
  // Catégorie « Wiki » du menu (1.150.0) : le wiki du cabinet, outil PRO à part. Son contenu est lu
  // dans une table protégée (wiki.html) ; les entrées suivantes ouvrent une page du wiki par l'adresse.
  // WIKI_OUTIL : la seule entrée qui compte comme un outil (accès PRO, recherche, accueil).
  var WIKI = [
    { fichier: "wiki.html", nom: "Accueil du wiki", pro: true, nouveau: "2026-12-20", mots: "wiki procedures fiches rubriques cabinet bibliotheque base documentaire documents formations" },
    { fichier: "wiki.html#sci", nom: "Sociétés civiles immobilières", mots: "wiki sci fiche" },
    { fichier: "wiki.html#formation-sci", nom: "Formation SCI en une heure", mots: "wiki formation sci nouveaux arrivants former apprendre" },
    { fichier: "wiki.html#lmnp", nom: "Loueur meublé non professionnel", mots: "wiki lmnp location meublee fiche" },
    { fichier: "wiki.html#formation-lmnp", nom: "Formation LMNP en une heure", mots: "wiki formation lmnp location meublee nouveaux arrivants former apprendre" },
    { fichier: "wiki.html#formation-saisie", nom: "Formation Saisie", mots: "wiki formation saisie achats ventes paie banque lettrage compte attente questions clients dext nouveaux arrivants former apprendre" },
    // Bibliothèque de mails (ex-Mail-to-Action du wiki Notion) : modèles de mails du cabinet, accès à part « mail-to-action » (données dans wiki_pages).
    { fichier: "mail-to-action.html", nom: "Bibliothèque de mails", pro: true, nouveau: "2026-12-23", mots: "mail-to-action bibliotheque mail modele courrier client relance copier messagerie etiquette" }
  ];
  var WIKI_OUTIL = [{ fichier: "wiki.html", nom: "Wiki du cabinet", pro: true, nouveau: "2026-12-20", mots: "wiki procedures fiches base documentaire sci lmnp formations" }];
  var REFERENTIEL = [
    { fichier: "pcg.html", nom: "Plan de comptes", sous: "Comptabilité", mots: "pcg comptes plan" },
    { fichier: "reglement-pcg.html", nom: "Règlement du PCG", sous: "Comptabilité", mots: "anc 2014-03 pcg reglement" },
    { fichier: "guide-bnc.html", nom: "Guide fiscal BNC", sous: "Fiscalité", pro: true, nouveau: "2026-12-10", mots: "2035 bnc liberal guide fiscal declaration controlee" },
    { fichier: "taux-interets.html", nom: "Taux d'intérêts déductibles", sous: "Fiscalité", mots: "cca taux maximal deductible 39-1 455 compte courant associe" },
    { fichier: "taux-interet-legal.html", nom: "Taux de l'intérêt légal", sous: "Fiscalité", mots: "taux legal" },
    { fichier: "veille.html", nom: "Veille comptable et fiscale", sous: "Veille et données", mots: "actualite fiscale" },
    { fichier: "ventes-immobilieres.html", nom: "Ventes immobilières", sous: "Veille et données", pro: true, mots: "dvf prix immobilier" },
    { fichier: "questions-clients.html", nom: "Questions aux clients", sous: "Relation client", mots: "questionnaire client" }
  ];
  // Icône du site : le « M » du logo, agrandi deux fois, avec son ombre dure, sur une
  // grille de 24 × 24 cases. "1" = couleur principale, "3" = ombre, "." = vide.
  // Les icônes de l'application sont Ariane depuis 1.151.2 (icones/generer-ariane.js) ; ce dessin reste
  // dans pdf.js (ICONE_M), en secours de l'icône d'Ariane des justificatifs.
  var PIXELS = [
    "........................",
    "........................",
    "........................",
    "........................",
    "...1111........1111.....",
    "...1111........1111.....",
    "...111111....11111133...",
    "...111111....11111133...",
    "...111111111111111133...",
    "...111111111111111133...",
    "...111133111133111133...",
    "...111133111133111133...",
    "...111133..3333111133...",
    "...111133..3333111133...",
    "...111133......111133...",
    "...111133......111133...",
    "...111133......111133...",
    "...111133......111133...",
    ".....3333........3333...",
    ".....3333........3333...",
    "........................",
    "........................",
    "........................",
    "........................"
  ];
  function iconeM(couleur, ombre) {
    // Deux tracés superposés plutôt qu'un carré par case : toute la forme dans la
    // couleur d'ombre, puis les cases principales par-dessus. Le dessin reste ainsi
    // sans liseré entre les cases quand il est affiché à une taille non multiple de 24.
    var forme = "", principal = "";
    PIXELS.forEach(function (ligne, y) {
      for (var x = 0; x < ligne.length; x++) {
        if (ligne[x] === ".") continue;
        var caseSvg = "M" + x + " " + y + "h1v1h-1z";
        forme += caseSvg;
        if (ligne[x] !== "3") principal += caseSvg;
      }
    });
    // Cadré au plus près du dessin, dans un carré de 20 cases. Sert à l'icône d'onglet ;
    // le logo du menu est le nom du site seul.
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 2 20 20" shape-rendering="crispEdges" aria-hidden="true">' +
      '<path fill="' + ombre + '" d="' + forme + '"/><path fill="' + couleur + '" d="' + principal + '"/></svg>';
  }

  // Le nom du site en lettres de 7 cases de haut, dessinées case par case comme la clé.
  // « OUTILS » est penché (les lignes du haut décalées vers la droite) pour garder
  // l'italique de l'ancien logo. Une ombre dure bleu foncé, décalée d'une case, donne le relief
  // sans boucher les jours d'une case (M, N, S) ; le tiret fait 2 cases pour aérer LE FIL D’ARIANE.
  var LETTRES = {
    M: ["11....11", "111..111", "11111111", "11.11.11", "11....11", "11....11", "11....11"],
    I: ["11", "11", "11", "11", "11", "11", "11"],
    N: ["11...11", "111..11", "1111.11", "11.1111", "11..111", "11...11", "11...11"],
    "-": ["..", "..", "..", "11", "..", "..", ".."],
    O: [".1111.", "11..11", "11..11", "11..11", "11..11", "11..11", ".1111."],
    U: ["11..11", "11..11", "11..11", "11..11", "11..11", "11..11", ".1111."],
    T: ["111111", "..11..", "..11..", "..11..", "..11..", "..11..", "..11.."],
    L: ["11...", "11...", "11...", "11...", "11...", "11...", "11111"],
    S: [".1111.", "11..11", "11....", ".1111.", "....11", "11..11", ".1111."],
    // Lettres et chiffres de « ERREUR 471 », affiché quand la recherche du menu ne trouve rien.
    E: ["11111", "11...", "11...", "1111.", "11...", "11...", "11111"],
    R: ["11111.", "11..11", "11..11", "11111.", "11.11.", "11..11", "11..11"],
    // 4 et 7 portent une colonne vide à droite : les chiffres sont espacés de deux cases au lieu d'une.
    "4": ["...11..", "..111..", ".1111..", "11.11..", "111111.", "...11..", "...11.."],
    "7": ["111111.", "....11.", "...11..", "..11...", "..11...", "..11...", "..11..."],
    "1": ["..11", ".111", "1111", "..11", "..11", "..11", "..11"],   // arête en escalier, bien visible
    " ": ["..", "..", "..", "..", "..", "..", ".."]
  };
  var PENTE = [2, 2, 1, 1, 1, 0, 0];
  function motPixel(droit, penche, couleur, ombre) {
    var trace = "", x0 = 0;
    (droit + penche).split("").forEach(function (lettre, i) {
      var dessin = LETTRES[lettre], incline = i >= droit.length;
      dessin.forEach(function (ligne, y) {
        for (var x = 0; x < ligne.length; x++) {
          if (ligne[x] === "1") trace += "M" + (x0 + x + (incline ? PENTE[y] : 0)) + " " + y + "h1v1h-1z";
        }
      });
      x0 += dessin[0].length + 1;
    });
    var l = x0 + 2, h = 8;
    return '<svg class="mot" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + l + ' ' + h + '" width="' + l * 2 + '" height="' + h * 2 +
      '" shape-rendering="crispEdges" aria-hidden="true"><path fill="' + ombre + '" transform="translate(1 1)" d="' + trace + '"/>' +
      '<path fill="' + couleur + '" d="' + trace + '"/></svg>';
  }
  // Logo du site : Ariane tenant le fil (images/fil-ariane-logo.svg), posée en masque CSS pour prendre
  // la couleur du texte (blanc sur le bleu du menu), suivie du nom « Le Fil d’Ariane », « Ariane » en italique.
  var MOT_LOGO = '<span class="mot marque" aria-hidden="true"><span class="silhouette"></span>' +
    '<span class="nom">Le Fil d’<em>Ariane</em></span></span>';
  // Recherche du menu sans résultat : « ERREUR 471 » en lettres pixel (« 471 » penché), aux couleurs du menu (commun.css, .erreur-471).
  var MOT_ERREUR = motPixel("ERREUR ", "471", "currentColor", "var(--ombre-erreur)").replace('class="mot"', 'class="mot erreur-471"');
  // Le « M » seul, pour le menu réduit en bandeau quand la fenêtre est étroite (voir replieMenu). Affiché plus grand que dans le nom,
  // il est dessiné sur une trame deux fois plus fine (demi-cases) : son centre est un vrai « V »,
  // deux diagonales qui descendent des montants et se rejoignent à mi-hauteur.
  // Bandeau étroit : la silhouette d’Ariane seule, sans le nom.
  var LETTRE_LOGO = '<span class="mot marque lettre-m" aria-hidden="true"><span class="silhouette"></span></span>';
  // Menu : le nom reste dix secondes à chaque ouverture de page, puis il rentre vers Ariane (styles dans commun.css).
  // Seul compte le temps où il est visible : pas l'écran de chargement, un onglet caché, le menu replié ni le téléphone.
  // Pendant une frappe, il attend une pause (1,5 s), cinq secondes de plus au maximum.
  var DUREE_NOM = 9600, pasNom = 0, frappeNom = 0;   // et 0,4 s avant de bouger (commun.css)
  function rembobineNom() {
    var logo = document.querySelector("#menu .logo"), vu = 0, PAS = 200;
    clearInterval(pasNom);
    if (!logo) return;
    logo.classList.remove("nom-rembobine");
    pasNom = setInterval(function () {
      if (document.hidden || $("chargement") || document.body.classList.contains("menu-ferme") || window.innerWidth <= 820) return;
      vu += PAS;
      if (vu < DUREE_NOM || (Date.now() - frappeNom < 1500 && vu < DUREE_NOM + 5000)) return;
      clearInterval(pasNom);
      logo.classList.add("nom-rembobine");
    }, PAS);
  }
  document.addEventListener("DOMContentLoaded", rembobineNom);
  document.addEventListener("keydown", function () { frappeNom = Date.now(); }, true);
  window.addEventListener("pageshow", function (e) { if (e.persisted) rembobineNom(); });   // page rendue par « Précédent »
  // Dictionnaire des icônes du site : bibliothèque Phosphor (viewBox 256), graisse Fill, sauf
  // « menu » et « rond » en Regular (un trait seul, faute d'équivalent plein lisible).
  // Une signification = une icône : valider se dit toujours « valide » (check-circle), fermer ou
  // effacer « fermer » (x-circle), retirer un élément « supprimer » (trash), etc. On ne recopie
  // jamais un tracé dans une page : M.icone("valide", 16) rend le SVG, en couleur du texte.
  var TRACES = {
    // Classement des comptes de l'outil LMNP (Phosphor, graisse Fill) : Hand Coins, Wrench, Stamp, Percent, Trend Down, Prohibit.
    loyers: "M128.09,57.38a36,36,0,0,1,55.17-27.82,4,4,0,0,1-.56,7A52.06,52.06,0,0,0,152,84c0,1.17,0,2.34.12,3.49a4,4,0,0,1-6,3.76A36,36,0,0,1,128.09,57.38ZM240,160.61a24.47,24.47,0,0,1-13.6,22l-.44.2-38.83,16.54a6.94,6.94,0,0,1-1.19.4l-64,16A7.93,7.93,0,0,1,120,216H16A16,16,0,0,1,0,200V160a16,16,0,0,1,16-16H44.69l22.62-22.63A31.82,31.82,0,0,1,89.94,112H140a28,28,0,0,1,27.25,34.45l41.84-9.62A24.61,24.61,0,0,1,240,160.61Zm-16,0a8.61,8.61,0,0,0-10.87-8.3l-.31.08-67,15.41a8.32,8.32,0,0,1-1.79.2H112a8,8,0,0,1,0-16h28a12,12,0,0,0,0-24H89.94a15.86,15.86,0,0,0-11.31,4.69L56,155.31V200h63l62.43-15.61,38-16.18A8.56,8.56,0,0,0,224,160.61ZM168,84a36,36,0,1,0,36-36A36,36,0,0,0,168,84Z",
    entretien: "M232,96a72,72,0,0,1-100.94,66L79,222.22c-.12.14-.26.29-.39.42a32,32,0,0,1-45.26-45.26c.14-.13.28-.27.43-.39L94,124.94a72.07,72.07,0,0,1,83.54-98.78,8,8,0,0,1,3.93,13.19L144,80l5.66,26.35L176,112l40.65-37.52a8,8,0,0,1,13.19,3.93A72.6,72.6,0,0,1,232,96Z",
    tampon: "M224,224a8,8,0,0,1-8,8H40a8,8,0,0,1,0-16H216A8,8,0,0,1,224,224Zm-16-96H151.57l15.71-73.29A32,32,0,0,0,136,16H120A32,32,0,0,0,88.72,54.71L104.43,128H48a16,16,0,0,0-16,16v40a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V144A16,16,0,0,0,208,128Z",
    pourcentage: "M176,172a12,12,0,1,1-12-12A12,12,0,0,1,176,172ZM92,96A12,12,0,1,0,80,84,12,12,0,0,0,92,96ZM224,48V208a16,16,0,0,1-16,16H48a16,16,0,0,1-16-16V48A16,16,0,0,1,48,32H208A16,16,0,0,1,224,48ZM64,84A28,28,0,1,0,92,56,28,28,0,0,0,64,84Zm128,88a28,28,0,1,0-28,28A28,28,0,0,0,192,172ZM189.66,66.34a8,8,0,0,0-11.32,0l-112,112a8,8,0,0,0,11.32,11.32l112-112A8,8,0,0,0,189.66,66.34Z",
    baisse: "M240,128v64a8,8,0,0,1-8,8H168a8,8,0,0,1-5.66-13.66L188.69,160,136,107.31l-34.34,34.35a8,8,0,0,1-11.32,0l-72-72A8,8,0,0,1,29.66,58.34L96,124.69l34.34-34.35a8,8,0,0,1,11.32,0L200,148.69l26.34-26.35A8,8,0,0,1,240,128Z",
    interdit: "M200,128a71.69,71.69,0,0,1-15.78,44.91L83.09,71.78A71.95,71.95,0,0,1,200,128ZM56,128a71.95,71.95,0,0,0,116.91,56.22L71.78,83.09A71.69,71.69,0,0,0,56,128Zm180,0A108,108,0,1,1,128,20,108.12,108.12,0,0,1,236,128Zm-20,0a88,88,0,1,0-88,88A88.1,88.1,0,0,0,216,128Z",
    // Flag Banner Fold (Phosphor, graisse Fill) : pastille « Nouveau ».
    nouveau: "M131.79,69.65l-43.63,96A4,4,0,0,1,84.52,168H28.23a8.2,8.2,0,0,1-6.58-3.13,8,8,0,0,1,.43-10.25L57.19,116,22.08,77.38a8,8,0,0,1-.43-10.26A8.22,8.22,0,0,1,28.23,64h99.92A4,4,0,0,1,131.79,69.65ZM237.56,42.24A8.3,8.3,0,0,0,231.77,40H168a8,8,0,0,0-7.28,4.69l-42.57,93.65a4,4,0,0,0,3.64,5.66h57.79l-34.86,76.69a8,8,0,1,0,14.56,6.62l80-176A8,8,0,0,0,237.56,42.24Z",
    // Text Superscript (Phosphor, graisse Fill) : étiquette « Calcul ».
    exposant: "M208,32H48A16,16,0,0,0,32,48V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32ZM126.55,179.41a8,8,0,1,1-13.1,9.18L92,158,70.55,188.59a8,8,0,1,1-13.1-9.18L82.23,144,57.45,108.59a8,8,0,1,1,13.1-9.18L92,130.05l21.45-30.64a8,8,0,0,1,13.1,9.18L101.77,144ZM192,160H152a8,8,0,0,1-6.4-12.8l36-48a12,12,0,1,0-19.15-14.46,13.06,13.06,0,0,0-2.58,4.81,8,8,0,1,1-15.68-3.18,28.17,28.17,0,1,1,50.2,22.44L168,144h24a8,8,0,0,1,0,16Z",
    calculatrice: "M200,24H56A16,16,0,0,0,40,40V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V40A16,16,0,0,0,200,24ZM88,200a12,12,0,1,1,12-12A12,12,0,0,1,88,200Zm0-40a12,12,0,1,1,12-12A12,12,0,0,1,88,160Zm40,40a12,12,0,1,1,12-12A12,12,0,0,1,128,200Zm0-40a12,12,0,1,1,12-12A12,12,0,0,1,128,160Zm40,40a12,12,0,1,1,12-12A12,12,0,0,1,168,200Zm0-40a12,12,0,1,1,12-12A12,12,0,0,1,168,160Zm16-56a8,8,0,0,1-8,8H80a8,8,0,0,1-8-8V64a8,8,0,0,1,8-8h96a8,8,0,0,1,8,8Z",
    valide: "M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm45.66,85.66-56,56a8,8,0,0,1-11.32,0l-24-24a8,8,0,0,1,11.32-11.32L112,148.69l50.34-50.35a8,8,0,0,1,11.32,11.32Z",
    fermer: "M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm37.66,130.34a8,8,0,0,1-11.32,11.32L128,139.31l-26.34,26.35a8,8,0,0,1-11.32-11.32L116.69,128,90.34,101.66a8,8,0,0,1,11.32-11.32L128,116.69l26.34-26.35a8,8,0,0,1,11.32,11.32L139.31,128Z",
    supprimer: "M216,48H176V40a24,24,0,0,0-24-24H104A24,24,0,0,0,80,40v8H40a8,8,0,0,0,0,16h8V208a16,16,0,0,0,16,16H192a16,16,0,0,0,16-16V64h8a8,8,0,0,0,0-16ZM112,168a8,8,0,0,1-16,0V104a8,8,0,0,1,16,0Zm48,0a8,8,0,0,1-16,0V104a8,8,0,0,1,16,0Zm0-120H96V40a8,8,0,0,1,8-8h48a8,8,0,0,1,8,8Z",
    info: "M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm-4,48a12,12,0,1,1-12,12A12,12,0,0,1,124,72Zm12,112a16,16,0,0,1-16-16V128a8,8,0,0,1,0-16,16,16,0,0,1,16,16v40a8,8,0,0,1,0,16Z",
    alerte: "M236.8,188.09,149.35,36.22h0a24.76,24.76,0,0,0-42.7,0L19.2,188.09a23.51,23.51,0,0,0,0,23.72A24.35,24.35,0,0,0,40.55,224h174.9a24.35,24.35,0,0,0,21.33-12.19A23.51,23.51,0,0,0,236.8,188.09ZM120,104a8,8,0,0,1,16,0v40a8,8,0,0,1-16,0Zm8,88a12,12,0,1,1,12-12A12,12,0,0,1,128,192Z",
    erreur: "M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm-8,56a8,8,0,0,1,16,0v56a8,8,0,0,1-16,0Zm8,104a12,12,0,1,1,12-12A12,12,0,0,1,128,184Z",
    copier: "M216,32H88a8,8,0,0,0-8,8V80H40a8,8,0,0,0-8,8V216a8,8,0,0,0,8,8H168a8,8,0,0,0,8-8V176h40a8,8,0,0,0,8-8V40A8,8,0,0,0,216,32Zm-8,128H176V88a8,8,0,0,0-8-8H96V48H208Z",
    pdf: "M224,152a8,8,0,0,1-8,8H192v16h16a8,8,0,0,1,0,16H192v16a8,8,0,0,1-16,0V152a8,8,0,0,1,8-8h32A8,8,0,0,1,224,152ZM92,172a28,28,0,0,1-28,28H56v8a8,8,0,0,1-16,0V152a8,8,0,0,1,8-8H64A28,28,0,0,1,92,172Zm-16,0a12,12,0,0,0-12-12H56v24h8A12,12,0,0,0,76,172Zm88,8a36,36,0,0,1-36,36H112a8,8,0,0,1-8-8V152a8,8,0,0,1,8-8h16A36,36,0,0,1,164,180Zm-16,0a20,20,0,0,0-20-20h-8v40h8A20,20,0,0,0,148,180ZM40,112V40A16,16,0,0,1,56,24h96a8,8,0,0,1,5.66,2.34l56,56A8,8,0,0,1,216,88v24a8,8,0,0,1-16,0V96H152a8,8,0,0,1-8-8V40H56v72a8,8,0,0,1-16,0ZM160,80h28.69L160,51.31Z",
    // Étapes du Tableau de flux de trésorerie (Phosphor, graisse Fill) : Scales, Users, Clock, Bank, Handshake, Wallet.
    // Les autres étapes reprennent « activite », « loyers » (Hand Coins) et « aide ». Aussi tracées dans les PDF (pdf.js, doc.icone).
    balance: "M239.43,133l-32-80A8,8,0,0,0,200,48a8.27,8.27,0,0,0-1.73.21L136,62V40a8,8,0,0,0-16,0V65.58L54.27,80.21A8,8,0,0,0,48.57,85l-32,80a7.92,7.92,0,0,0-.57,3c0,23.31,24.54,32,40,32s40-8.69,40-32a7.92,7.92,0,0,0-.57-3L66.92,93.77,120,82V208H104a8,8,0,0,0,0,16h48a8,8,0,0,0,0-16H136V78.42L187,67.1,160.57,133a7.92,7.92,0,0,0-.57,3c0,23.31,24.54,32,40,32s40-8.69,40-32A7.92,7.92,0,0,0,239.43,133Zm-160,35H32.62L56,109.54Zm97.24-32L200,77.54,223.38,136Z",
    personnes: "M164.47,195.63a8,8,0,0,1-6.7,12.37H10.23a8,8,0,0,1-6.7-12.37,95.83,95.83,0,0,1,47.22-37.71,60,60,0,1,1,66.5,0A95.83,95.83,0,0,1,164.47,195.63Zm87.91-.15a95.87,95.87,0,0,0-47.13-37.56A60,60,0,0,0,144.7,54.59a4,4,0,0,0-1.33,6A75.83,75.83,0,0,1,147,150.53a4,4,0,0,0,1.07,5.53,112.32,112.32,0,0,1,29.85,30.83,23.92,23.92,0,0,1,3.65,16.47,4,4,0,0,0,3.95,4.64h60.3a8,8,0,0,0,7.73-5.93A8.22,8.22,0,0,0,252.38,195.48Z",
    horloge: "M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm56,112H128a8,8,0,0,1-8-8V72a8,8,0,0,1,16,0v48h48a8,8,0,0,1,0,16Z",
    banque: "M248,208a8,8,0,0,1-8,8H16a8,8,0,0,1,0-16H240A8,8,0,0,1,248,208ZM16.3,98.18a8,8,0,0,1,3.51-9l104-64a8,8,0,0,1,8.38,0l104,64A8,8,0,0,1,232,104H208v64h16a8,8,0,0,1,0,16H32a8,8,0,0,1,0-16H48V104H24A8,8,0,0,1,16.3,98.18ZM144,160a8,8,0,0,0,16,0V112a8,8,0,0,0-16,0Zm-48,0a8,8,0,0,0,16,0V112a8,8,0,0,0-16,0Z",
    poignee: "M254.3,107.91,228.78,56.85a16,16,0,0,0-21.47-7.15L182.44,62.13,130.05,48.27a8.14,8.14,0,0,0-4.1,0L73.56,62.13,48.69,49.7a16,16,0,0,0-21.47,7.15L1.7,107.9a16,16,0,0,0,7.15,21.47l27,13.51,55.49,39.63a8.06,8.06,0,0,0,2.71,1.25l64,16a8,8,0,0,0,7.6-2.1l40-40,15.08-15.08,26.42-13.21a16,16,0,0,0,7.15-21.46Zm-54.89,33.37L165,113.72a8,8,0,0,0-10.68.61C136.51,132.27,116.66,130,104,122L147.24,80h31.81l27.21,54.41Zm-41.87,41.86L99.42,168.61l-49.2-35.14,28-56L128,64.28l9.8,2.59-45,43.68-.08.09a16,16,0,0,0,2.72,24.81c20.56,13.13,45.37,11,64.91-5L188,152.66Zm-25.72,34.8a8,8,0,0,1-7.75,6.06,8.13,8.13,0,0,1-1.95-.24L80.41,213.33a7.89,7.89,0,0,1-2.71-1.25L51.35,193.26a8,8,0,0,1,9.3-13l25.11,17.94L126,208.24A8,8,0,0,1,131.82,217.94Z",
    portefeuille: "M216,64H56a8,8,0,0,1,0-16H192a8,8,0,0,0,0-16H56A24,24,0,0,0,32,56V184a24,24,0,0,0,24,24H216a16,16,0,0,0,16-16V80A16,16,0,0,0,216,64Zm-36,80a12,12,0,1,1,12-12A12,12,0,0,1,180,144Z",
    // Table (Phosphor, graisse Fill) : export Excel.
    tableau: "M224,48H32a8,8,0,0,0-8,8V192a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A8,8,0,0,0,224,48ZM40,112H80v32H40Zm56,0H216v32H96ZM40,160H80v32H40Zm176,32H96V160H216v32Z",
    telecharger: "M213.66,82.34l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V88A8,8,0,0,0,213.66,82.34Zm-56,83.32-24,24a8,8,0,0,1-11.32,0l-24-24a8,8,0,0,1,11.32-11.32L120,164.69V120a8,8,0,0,1,16,0v44.69l10.34-10.35a8,8,0,0,1,11.32,11.32ZM152,88V44l44,44Z",
    importer: "M213.66,82.34l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V88A8,8,0,0,0,213.66,82.34Zm-56,67.32a8,8,0,0,1-11.32,0L136,139.31V184a8,8,0,0,1-16,0V139.31l-10.34,10.35a8,8,0,0,1-11.32-11.32l24-24a8,8,0,0,1,11.32,0l24,24A8,8,0,0,1,157.66,149.66ZM152,88V44l44,44Z",
    ajouter: "M128,24A104,104,0,1,0,232,128,104.13,104.13,0,0,0,128,24Zm40,112H136v32a8,8,0,0,1-16,0V136H88a8,8,0,0,1,0-16h32V88a8,8,0,0,1,16,0v32h32a8,8,0,0,1,0,16Z",
    modifier: "M227.31,73.37,182.63,28.68a16,16,0,0,0-22.63,0L36.69,152A15.86,15.86,0,0,0,32,163.31V208a16,16,0,0,0,16,16H92.69A15.86,15.86,0,0,0,104,219.31L227.31,96a16,16,0,0,0,0-22.63ZM192,108.68,147.31,64l24-24L216,84.68Z",
    // Chevrons du site : trait aux bouts arrondis (Phosphor Caret, Bold), comme --chevron dans commun.css.
    caret: "M216.49,104.49l-80,80a12,12,0,0,1-17,0l-80-80a12,12,0,0,1,17-17L128,159l71.51-71.52a12,12,0,0,1,17,17Z",
    caretGauche: "M168.49,199.51a12,12,0,0,1-17,17l-80-80a12,12,0,0,1,0-17l80-80a12,12,0,0,1,17,17L97,128Z",
    caretDroite: "M184.49,136.49l-80,80a12,12,0,0,1-17-17L159,128,87.51,56.49a12,12,0,1,1,17-17l80,80A12,12,0,0,1,184.49,136.49Z",
    caretDoubleGauche: "M128.49,199.51a12,12,0,0,1-17,17l-80-80a12,12,0,0,1,0-17l80-80a12,12,0,0,1,17,17L57,128ZM208.49,199.51a12,12,0,0,1-17,17l-80-80a12,12,0,0,1,0-17l80-80a12,12,0,0,1,17,17L137,128Z",
    caretDoubleDroite: "M144.49,136.49l-80,80a12,12,0,0,1-17-17L119,128,47.51,56.49a12,12,0,1,1,17-17l80,80A12,12,0,0,1,144.49,136.49ZM224.49,136.49l-80,80a12,12,0,0,1-17-17L199,128,127.51,56.49a12,12,0,1,1,17-17l80,80A12,12,0,0,1,224.49,136.49Z",
    // Arrow Square Left et Right (Phosphor, graisse Regular) : revenir, exercice précédent ou suivant.
    flecheGauche: "M208,32H48A16,16,0,0,0,32,48V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32Zm0,176H48V48H208ZM82.34,133.66a8,8,0,0,1,0-11.32l32-32a8,8,0,0,1,11.32,11.32L107.31,120H168a8,8,0,0,1,0,16H107.31l18.35,18.34a8,8,0,0,1-11.32,11.32Z",
    flecheDroite: "M208,32H48A16,16,0,0,0,32,48V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32Zm0,176H48V48H208ZM80,128a8,8,0,0,1,8-8h60.69l-18.35-18.34a8,8,0,0,1,11.32-11.32l32,32a8,8,0,0,1,0,11.32l-32,32a8,8,0,0,1-11.32-11.32L148.69,136H88A8,8,0,0,1,80,128Z",
    // Arrow Square Out (Phosphor) : s'ouvre dans une fenêtre à part.
    fenetreAPart: "M224,104a8,8,0,0,1-16,0V59.32l-66.33,66.34a8,8,0,0,1-11.32-11.32L196.68,48H152a8,8,0,0,1,0-16h64a8,8,0,0,1,8,8Zm-40,24a8,8,0,0,0-8,8v72H48V80h72a8,8,0,0,0,0-16H48A16,16,0,0,0,32,80V208a16,16,0,0,0,16,16H176a16,16,0,0,0,16-16V136A8,8,0,0,0,184,128Z",
    pleinEcran: "M93.66,202.34A8,8,0,0,1,88,216H48a8,8,0,0,1-8-8V168a8,8,0,0,1,13.66-5.66ZM88,40H48a8,8,0,0,0-8,8V88a8,8,0,0,0,13.66,5.66l40-40A8,8,0,0,0,88,40ZM211.06,160.61a8,8,0,0,0-8.72,1.73l-40,40A8,8,0,0,0,168,216h40a8,8,0,0,0,8-8V168A8,8,0,0,0,211.06,160.61ZM208,40H168a8,8,0,0,0-5.66,13.66l40,40A8,8,0,0,0,216,88V48A8,8,0,0,0,208,40Z",
    quitterPleinEcran: "M152,96V48a8,8,0,0,1,13.66-5.66l48,48A8,8,0,0,1,208,104H160A8,8,0,0,1,152,96ZM96,152H48a8,8,0,0,0-5.66,13.66l48,48A8,8,0,0,0,104,208V160A8,8,0,0,0,96,152ZM99.06,40.61a8,8,0,0,0-8.72,1.73l-48,48A8,8,0,0,0,48,104H96a8,8,0,0,0,8-8V48A8,8,0,0,0,99.06,40.61ZM208,152H160a8,8,0,0,0-8,8v48a8,8,0,0,0,13.66,5.66l48-48A8,8,0,0,0,208,152Z",
    // « lien » : le maillon d'origine du bouton « Copier le lien pour le partager », dessiné sur 32 (voir VUES).
    // « youtube » (Phosphor YouTube Logo, graisse Regular) : bouton « Voir la démo », en haut à droite des outils qui ont un GIF.
    youtube: "M164.44,121.34l-48-32A8,8,0,0,0,104,96v64a8,8,0,0,0,12.44,6.66l48-32a8,8,0,0,0,0-13.32ZM120,145.05V111l25.58,17ZM234.33,69.52a24,24,0,0,0-14.49-16.4C185.56,39.88,131,40,128,40s-57.56-.12-91.84,13.12a24,24,0,0,0-14.49,16.4C19.08,79.5,16,97.74,16,128s3.08,48.5,5.67,58.48a24,24,0,0,0,14.49,16.41C69,215.56,120.4,216,127.34,216h1.32c6.94,0,58.37-.44,91.18-13.11a24,24,0,0,0,14.49-16.41c2.59-10,5.67-28.22,5.67-58.48S236.92,79.5,234.33,69.52Zm-15.49,113a8,8,0,0,1-4.77,5.49c-31.65,12.22-85.48,12-86,12H128c-.54,0-54.33.2-86-12a8,8,0,0,1-4.77-5.49C34.8,173.39,32,156.57,32,128s2.8-45.39,5.16-54.47A8,8,0,0,1,41.93,68c30.52-11.79,81.66-12,85.85-12h.27c.54,0,54.38-.18,86,12a8,8,0,0,1,4.77,5.49C221.2,82.61,224,99.43,224,128S221.2,173.39,218.84,182.47Z",
    lien: "M30.0002 11.0287C29.9501 12.7695 29.2342 14.4248 28.0002 15.6537L23.6565 19.9999C23.0238 20.636 22.2713 21.1403 21.4424 21.4837C20.6136 21.827 19.7249 22.0024 18.8277 21.9999H18.8215C17.909 21.9993 17.0059 21.8158 16.1656 21.4603C15.3253 21.1048 14.5647 20.5844 13.9288 19.93C13.2929 19.2756 12.7947 18.5004 12.4634 17.6502C12.1322 16.8 11.9747 15.892 12.0002 14.9799C12.0077 14.7147 12.1202 14.4633 12.313 14.2811C12.5058 14.0988 12.7631 14.0006 13.0283 14.0081C13.2936 14.0155 13.545 14.128 13.7272 14.3209C13.9095 14.5137 14.0077 14.771 14.0002 15.0362C13.982 15.6811 14.0933 16.3231 14.3274 16.9243C14.5615 17.5255 14.9138 18.0736 15.3633 18.5364C15.8129 18.9991 16.3507 19.367 16.9448 19.6184C17.539 19.8698 18.1776 19.9995 18.8227 19.9999C19.4569 20.0016 20.0852 19.8775 20.6711 19.6348C21.2571 19.3921 21.7891 19.0357 22.2365 18.5862L26.5802 14.2424C27.4764 13.335 27.9772 12.1098 27.9732 10.8343C27.9692 9.55891 27.4608 8.33686 26.5589 7.435C25.6571 6.53313 24.435 6.0247 23.1596 6.02071C21.8842 6.01672 20.659 6.51749 19.7515 7.41369L18.3765 8.78869C18.1874 8.96831 17.9357 9.06697 17.6749 9.06363C17.4141 9.0603 17.165 8.95522 16.9806 8.77082C16.7962 8.58642 16.6911 8.33728 16.6878 8.07652C16.6844 7.81576 16.7831 7.56401 16.9627 7.37494L18.3377 5.99994C18.9721 5.36536 19.7253 4.86196 20.5542 4.51851C21.3832 4.17506 22.2717 3.99829 23.169 3.99829C24.0663 3.99829 24.9548 4.17506 25.7837 4.51851C26.6127 4.86196 27.3659 5.36536 28.0002 5.99994C28.6573 6.65864 29.1735 7.44416 29.5173 8.30868C29.8611 9.1732 30.0254 10.0986 30.0002 11.0287ZM13.6252 23.2074L12.2502 24.5824C11.8018 25.0339 11.268 25.3917 10.68 25.635C10.0921 25.8784 9.46157 26.0024 8.82522 25.9999C7.8706 25.9992 6.93763 25.7155 6.14418 25.1847C5.35073 24.6539 4.73242 23.8998 4.36737 23.0177C4.00232 22.1357 3.9069 21.1652 4.09319 20.2289C4.27947 19.2926 4.73909 18.4326 5.41398 17.7574L9.75023 13.4137C10.4332 12.7271 11.3069 12.2617 12.2577 12.0781C13.2086 11.8944 14.1927 12.0008 15.0823 12.3836C15.9718 12.7664 16.7258 13.4078 17.2461 14.2246C17.7665 15.0413 18.0292 15.9957 18.0002 16.9637C17.9928 17.2289 18.091 17.4862 18.2732 17.679C18.4555 17.8719 18.7069 17.9844 18.9721 17.9918C19.2373 17.9993 19.4946 17.9011 19.6874 17.7188C19.8803 17.5366 19.9928 17.2852 20.0002 17.0199C20.0242 16.0914 19.8593 15.1676 19.5155 14.3046C19.1717 13.4417 18.6562 12.6576 18.0002 11.9999C16.7192 10.7195 14.9821 10.0002 13.1708 10.0002C11.3596 10.0002 9.6225 10.7195 8.34148 11.9999L4.00023 16.3437C3.04551 17.298 2.39512 18.5139 2.13124 19.8378C1.86736 21.1616 2.00183 22.534 2.51766 23.7814C3.0335 25.0289 3.90754 26.0954 5.02934 26.8463C6.15113 27.5971 7.47033 27.9986 8.82022 27.9999C9.71756 28.0025 10.6065 27.8271 11.4356 27.4838C12.2647 27.1405 13.0174 26.6361 13.6502 25.9999L15.0252 24.6249C15.1871 24.4343 15.2716 24.19 15.2622 23.9401C15.2528 23.6902 15.1501 23.453 14.9744 23.275C14.7987 23.0971 14.5627 22.9915 14.3129 22.979C14.0632 22.9665 13.8178 23.048 13.6252 23.2074Z",
    installer: "M247.93,124.52C246.11,77.54,207.07,40,160.06,40A88.1,88.1,0,0,0,81.29,88.67h0A87.48,87.48,0,0,0,72,127.73,8.18,8.18,0,0,1,64.57,136,8,8,0,0,1,56,128a103.66,103.66,0,0,1,5.34-32.92,4,4,0,0,0-4.75-5.18A64.09,64.09,0,0,0,8,152c0,35.19,29.75,64,65,64H160A88.09,88.09,0,0,0,247.93,124.52Zm-50.27,25.14-32,32a8,8,0,0,1-11.32,0l-32-32a8,8,0,0,1,11.32-11.32L152,156.69V96a8,8,0,0,1,16,0v60.69l18.34-18.35a8,8,0,0,1,11.32,11.32Z",
    enregistrerSous: "M208,32H83.31A15.86,15.86,0,0,0,72,36.69L36.69,72A15.86,15.86,0,0,0,32,83.31V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32ZM128,184a32,32,0,1,1,32-32A32,32,0,0,1,128,184ZM172,80a4,4,0,0,1-4,4H88a4,4,0,0,1-4-4V48h88Z",
    calendrier: "M208,32H184V24a8,8,0,0,0-16,0v8H88V24a8,8,0,0,0-16,0v8H48A16,16,0,0,0,32,48V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32Zm0,48H48V48H72v8a8,8,0,0,0,16,0V48h80v8a8,8,0,0,0,16,0V48h24Z",
    // Liste numérotée (Phosphor List Numbers) : icône « Plan de comptes » à gauche de la recherche du menu.
    disquette: "M208,32H83.31A15.86,15.86,0,0,0,72,36.69L36.69,72A15.86,15.86,0,0,0,32,83.31V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32ZM128,184a32,32,0,1,1,32-32A32,32,0,0,1,128,184ZM172,80a4,4,0,0,1-4,4H88a4,4,0,0,1-4-4V48h88Z",
    listeNumeros: "M208,32H48A16,16,0,0,0,32,48V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32ZM56.84,75.58a8,8,0,0,1,3.58-10.74l16-8A8,8,0,0,1,88,64v48a8,8,0,0,1-16,0V76.94l-4.42,2.22A8,8,0,0,1,56.84,75.58ZM92,180a8,8,0,0,1,0,16H68a8,8,0,0,1-6.4-12.8l21.67-28.89A3.92,3.92,0,0,0,84,152a4,4,0,0,0-7.77-1.33,8,8,0,0,1-15.09-5.34,20,20,0,1,1,35,18.53L84,180Zm100,4H120a8,8,0,0,1,0-16h72a8,8,0,0,1,0,16Zm0-48H120a8,8,0,0,1,0-16h72a8,8,0,0,1,0,16Zm0-48H120a8,8,0,0,1,0-16h72a8,8,0,0,1,0,16Z",
    robot: "M200,48H136V16a8,8,0,0,0-16,0V48H56A32,32,0,0,0,24,80V192a32,32,0,0,0,32,32H200a32,32,0,0,0,32-32V80A32,32,0,0,0,200,48ZM172,96a12,12,0,1,1-12,12A12,12,0,0,1,172,96ZM96,184H80a16,16,0,0,1,0-32H96ZM84,120a12,12,0,1,1,12-12A12,12,0,0,1,84,120Zm60,64H112V152h32Zm32,0H160V152h16a16,16,0,0,1,0,32Z",
    dossier: "M245,110.64A16,16,0,0,0,232,104H216V88a16,16,0,0,0-16-16H130.67L102.94,51.2a16.14,16.14,0,0,0-9.6-3.2H40A16,16,0,0,0,24,64V208h0a8,8,0,0,0,8,8H211.1a8,8,0,0,0,7.59-5.47l28.49-85.47A16.05,16.05,0,0,0,245,110.64ZM93.34,64,123.2,86.4A8,8,0,0,0,128,88h72v16H69.77a16,16,0,0,0-15.18,10.94L40,158.7V64Z",
    commande: "M180,140H164V116h16a40,40,0,1,0-40-40V92H116V76a40,40,0,1,0-40,40H92v24H76a40,40,0,1,0,40,40V164h24v16a40,40,0,1,0,40-40ZM164,76a16,16,0,1,1,16,16H164ZM60,76a16,16,0,0,1,32,0V92H76A16,16,0,0,1,60,76ZM92,180a16,16,0,1,1-16-16H92Zm24-64h24v24H116Zm64,80a16,16,0,0,1-16-16V164h16a16,16,0,0,1,0,32Z",
    securite: "M208,40H48A16,16,0,0,0,32,56v56c0,52.72,25.52,84.67,46.93,102.19,23.06,18.86,46,25.26,47,25.53a8,8,0,0,0,4.2,0c1-.27,23.91-6.67,47-25.53C198.48,196.67,224,164.72,224,112V56A16,16,0,0,0,208,40Zm-34.32,69.66-56,56a8,8,0,0,1-11.32,0l-24-24a8,8,0,0,1,11.32-11.32L112,148.69l50.34-50.35a8,8,0,0,1,11.32,11.32Z",
    // X (Phosphor, graisse Bold) : fermer la comptabilité ouverte dans le menu.
    croix: "M208.49,191.51a12,12,0,0,1-17,17L128,145,64.49,208.49a12,12,0,0,1-17-17L111,128,47.51,64.49a12,12,0,0,1,17-17L128,111l63.51-63.52a12,12,0,0,1,17,17L145,128Z",
    // Livre ouvert (Phosphor Book Open Text, graisse Fill) : page « Mode d’emploi ».
    loupe: "M229.66,218.34l-50.07-50.06a88.11,88.11,0,1,0-11.31,11.31l50.06,50.07a8,8,0,0,0,11.32-11.32ZM40,112a72,72,0,1,1,72,72A72.08,72.08,0,0,1,40,112Z",
    livre: "M232,48H168a32,32,0,0,0-32,32v87.73a8.17,8.17,0,0,1-7.47,8.25,8,8,0,0,1-8.53-8V80A32,32,0,0,0,88,48H24a8,8,0,0,0-8,8V200a8,8,0,0,0,8,8H96a24,24,0,0,1,24,23.94,7.9,7.9,0,0,0,5.12,7.55A8,8,0,0,0,136,232a24,24,0,0,1,24-24h72a8,8,0,0,0,8-8V56A8,8,0,0,0,232,48ZM208,168H168.27a8.17,8.17,0,0,1-8.25-7.47,8,8,0,0,1,8-8.53h39.73a8.17,8.17,0,0,1,8.25,7.47A8,8,0,0,1,208,168Zm0-32H168.27a8.17,8.17,0,0,1-8.25-7.47,8,8,0,0,1,8-8.53h39.73a8.17,8.17,0,0,1,8.25,7.47A8,8,0,0,1,208,136Zm0-32H168.27A8.17,8.17,0,0,1,160,96.53,8,8,0,0,1,168,88h39.73A8.17,8.17,0,0,1,216,95.47,8,8,0,0,1,208,104Z",
    aide: "M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm0,168a12,12,0,1,1,12-12A12,12,0,0,1,128,192Zm8-48.72V144a8,8,0,0,1-16,0v-8a8,8,0,0,1,8-8c13.23,0,24-9,24-20s-10.77-20-24-20-24,9-24,20v4a8,8,0,0,1-16,0v-4c0-19.85,17.94-36,40-36s40,16.15,40,36C168,125.38,154.24,139.93,136,143.28Z",
    message: "M128,24A104,104,0,0,0,36.18,176.88L24.83,210.93a16,16,0,0,0,20.24,20.24l34.05-11.35A104,104,0,1,0,128,24Zm32,128H96a8,8,0,0,1,0-16h64a8,8,0,0,1,0,16Zm0-32H96a8,8,0,0,1,0-16h64a8,8,0,0,1,0,16Z",
    menu: "M224,128a8,8,0,0,1-8,8H40a8,8,0,0,1,0-16H216A8,8,0,0,1,224,128ZM40,72H216a8,8,0,0,0,0-16H40a8,8,0,0,0,0,16ZM216,184H40a8,8,0,0,0,0,16H216a8,8,0,0,0,0-16Z",
    // Apparence (Sun, Moon, Phosphor, graisse Regular).
    soleil: "M120,40V16a8,8,0,0,1,16,0V40a8,8,0,0,1-16,0Zm72,88a64,64,0,1,1-64-64A64.07,64.07,0,0,1,192,128Zm-16,0a48,48,0,1,0-48,48A48.05,48.05,0,0,0,176,128ZM58.34,69.66A8,8,0,0,0,69.66,58.34l-16-16A8,8,0,0,0,42.34,53.66Zm0,116.68-16,16a8,8,0,0,0,11.32,11.32l16-16a8,8,0,0,0-11.32-11.32ZM192,72a8,8,0,0,0,5.66-2.34l16-16a8,8,0,0,0-11.32-11.32l-16,16A8,8,0,0,0,192,72Zm5.66,114.34a8,8,0,0,0-11.32,11.32l16,16a8,8,0,0,0,11.32-11.32ZM48,128a8,8,0,0,0-8-8H16a8,8,0,0,0,0,16H40A8,8,0,0,0,48,128Zm80,80a8,8,0,0,0-8,8v24a8,8,0,0,0,16,0V216A8,8,0,0,0,128,208Zm112-88H216a8,8,0,0,0,0,16h24a8,8,0,0,0,0-16Z",
    lune: "M233.54,142.23a8,8,0,0,0-8-2,88.08,88.08,0,0,1-109.8-109.8,8,8,0,0,0-10-10,104.84,104.84,0,0,0-52.91,37A104,104,0,0,0,136,224a103.09,103.09,0,0,0,62.52-20.88,104.84,104.84,0,0,0,37-52.91A8,8,0,0,0,233.54,142.23ZM188.9,190.36A88,88,0,0,1,65.64,67.11a89,89,0,0,1,31.4-26A106,106,0,0,0,96,56,104.11,104.11,0,0,0,200,160a106,106,0,0,0,14.92-1.06A89,89,0,0,1,188.9,190.36Z",
    rond: "M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm0,192a88,88,0,1,1,88-88A88.1,88.1,0,0,1,128,216Z",
    // Choix à icône des sélecteurs (attribut « data-icone ») : biens immobiliers et types de locaux.
    tous: "M120,56v48a16,16,0,0,1-16,16H56a16,16,0,0,1-16-16V56A16,16,0,0,1,56,40h48A16,16,0,0,1,120,56Zm80-16H152a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V56A16,16,0,0,0,200,40Zm-96,96H56a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V152A16,16,0,0,0,104,136Zm96,0H152a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V152A16,16,0,0,0,200,136Z",
    maison: "M224,120v96a8,8,0,0,1-8,8H160a8,8,0,0,1-8-8V164a4,4,0,0,0-4-4H108a4,4,0,0,0-4,4v52a8,8,0,0,1-8,8H40a8,8,0,0,1-8-8V120a16,16,0,0,1,4.69-11.31l80-80a16,16,0,0,1,22.62,0l80,80A16,16,0,0,1,224,120Z",
    appartement: "M240,208h-8V72a8,8,0,0,0-8-8H184V40a8,8,0,0,0-8-8H80a8,8,0,0,0-8,8V96H32a8,8,0,0,0-8,8V208H16a8,8,0,0,0,0,16H240a8,8,0,0,0,0-16ZM80,176H64a8,8,0,0,1,0-16H80a8,8,0,0,1,0,16Zm0-32H64a8,8,0,0,1,0-16H80a8,8,0,0,1,0,16Zm64,64H112V168h32Zm-8-64H120a8,8,0,0,1,0-16h16a8,8,0,0,1,0,16Zm0-32H120a8,8,0,0,1,0-16h16a8,8,0,0,1,0,16Zm0-32H120a8,8,0,0,1,0-16h16a8,8,0,0,1,0,16Zm56,96H176a8,8,0,0,1,0-16h16a8,8,0,0,1,0,16Zm0-32H176a8,8,0,0,1,0-16h16a8,8,0,0,1,0,16Zm0-32H176a8,8,0,0,1,0-16h16a8,8,0,0,1,0,16Z",
    commerce: "M231.69,93.81,217.35,43.6A16.07,16.07,0,0,0,202,32H54A16.07,16.07,0,0,0,38.65,43.6L24.31,93.81A7.94,7.94,0,0,0,24,96v16a40,40,0,0,0,16,32v72a8,8,0,0,0,8,8H208a8,8,0,0,0,8-8V144a40,40,0,0,0,16-32V96A7.94,7.94,0,0,0,231.69,93.81ZM88,112a24,24,0,0,1-35.12,21.26,7.88,7.88,0,0,0-1.82-1.06A24,24,0,0,1,40,112v-8H88Zm64,0a24,24,0,0,1-48,0v-8h48Zm64,0a24,24,0,0,1-11.07,20.2,8.08,8.08,0,0,0-1.8,1.05A24,24,0,0,1,168,112v-8h48Z",
    terrain: "M227.81,52.19a28,28,0,0,0-39.6,0h0a28.14,28.14,0,0,0-4,5L148,47.33A28,28,0,0,0,100.2,28.19h0A28,28,0,0,0,94.7,60L54.58,96.1a28,28,0,0,0-34.39,4.1h0a28,28,0,0,0,36.7,42.12l76.75,56.28a28,28,0,1,0,46.17-10.39,27.66,27.66,0,0,0-3.33-2.84L206.63,100q.69,0,1.38,0a28,28,0,0,0,19.8-47.79ZM161.39,180.05a28,28,0,0,0-18.29,5.64L66.36,129.41A28.15,28.15,0,0,0,65.29,108l40.12-36.11a28,28,0,0,0,38.37-9.12L180,72.66a27.88,27.88,0,0,0,8.17,19.13,28.61,28.61,0,0,0,3.32,2.85Z",
    activite: "M232,208h-8V136c0-.05,0-.09,0-.14s0-.29,0-.43,0-.28,0-.41a.76.76,0,0,0,0-.15l-15-105.13A16.08,16.08,0,0,0,193.06,16H174.94A16.08,16.08,0,0,0,159.1,29.74l-11.56,80.91L108.8,81.6A8,8,0,0,0,96,88v32L44.8,81.6A8,8,0,0,0,32,88V208H24a8,8,0,0,0,0,16H232a8,8,0,0,0,0-16ZM108,184H80a8,8,0,0,1,0-16h28a8,8,0,0,1,0,16Zm68,0H148a8,8,0,0,1,0-16h28a8,8,0,0,1,0,16Zm-5.33-56-8.53-6.4L174.94,32h18.12l13.72,96Z",
    bureaux: "M248,208H232V96a8,8,0,0,0,0-16H184V48a8,8,0,0,0,0-16H40a8,8,0,0,0,0,16V208H24a8,8,0,0,0,0,16H248a8,8,0,0,0,0-16ZM80,72H96a8,8,0,0,1,0,16H80a8,8,0,0,1,0-16Zm-8,48a8,8,0,0,1,8-8H96a8,8,0,0,1,0,16H80A8,8,0,0,1,72,120Zm64,88H88V160h48Zm8-80H128a8,8,0,0,1,0-16h16a8,8,0,0,1,0,16Zm0-40H128a8,8,0,0,1,0-16h16a8,8,0,0,1,0,16Zm72,120H184V96h32Z",
    libre: "M32,80a8,8,0,0,1,8-8H77.17a28,28,0,0,1,53.66,0H216a8,8,0,0,1,0,16H130.83a28,28,0,0,1-53.66,0H40A8,8,0,0,1,32,80Zm184,88H194.83a28,28,0,0,0-53.66,0H40a8,8,0,0,0,0,16H141.17a28,28,0,0,0,53.66,0H216a8,8,0,0,0,0-16Z"
  };
  // Tracés dessinés sur une autre grille que 256 : leur taille de viewBox.
  var VUES = { lien: 32 };
  // Écran de veille (1.194.0) : même dessin que l'écran de chargement (avant.js), sans barre, sans fin.
  // Plein écran ; un clic, une touche, un toucher ou la sortie du plein écran le ferment.
  function ecranVeille() {
    // Même scène que l'écran de chargement (FilArianeAnimation.scene, avant.js) : textes, composition, couleurs,
    // mouvement et touches sont communs. Propre à la veille : sans fin, plein écran, pointeur masqué, fenêtre modale.
    var A = window.FilArianeAnimation;
    if (!A || document.getElementById("veille")) return;
    var bouton = document.getElementById("entree-veille");
    var sortiePleinEcran = function () { if (!document.fullscreenElement) sc.ferme(); };
    var sc = A.scene({
      id: "veille", apparition: true, delaiEcoutes: 400,   // le clic qui l'a lancé ne la referme pas
      attributs: { role: "dialog", "aria-modal": "true", "aria-label": "Écran de veille", "aria-describedby": "veille-aide", tabindex: "-1" },
      aide: "Un clic ou une touche pour revenir.",
      surFermeture: function () {
        document.removeEventListener("fullscreenchange", sortiePleinEcran);
        try { if (document.fullscreenElement) document.exitFullscreen().catch(function () {}); } catch (err) {}
      },
      apresFermeture: function () { if (bouton && bouton.offsetParent) bouton.focus({ preventScroll: true }); }
    });
    var e = sc.element;
    e.style.cursor = "none";
    e.focus({ preventScroll: true });
    // Les touches et clics passent par la scène ; la sortie du plein écran (Échap) ferme aussi, dès l'ouverture.
    document.addEventListener("fullscreenchange", sortiePleinEcran);
    try { if (document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(function () {}); } catch (err) {}
  }
  function icone(nom, taille, classe) {
    taille = taille || 16;
    var vue = VUES[nom] || 256;
    return '<svg class="icone' + (classe ? ' ' + classe : '') + '" width="' + taille + '" height="' + taille +
      '" viewBox="0 0 ' + vue + ' ' + vue + '" fill="currentColor" aria-hidden="true" focusable="false"><path d="' + TRACES[nom] + '"/></svg>';
  }

  // Barre du haut et volet du menu sur petit écran : trois traits pour ouvrir, une croix pour fermer.
  var ICONE_MENU = icone("menu", 20);
  var ICONE_FERMER = icone("fermer", 20);

  // Entrées « Nouveautés » (Robot) et « Logiciels compatibles » (Command) du menu.
  var ICONE_VERSIONS = icone("robot", 14);
  var ICONE_LOGICIELS = icone("commande", 14);
  // Icône de l'entrée « Manifeste » du menu : Chat Teardrop Text (Phosphor, graisse Fill).
  // Espace client (Storefront, Phosphor) : lien vers fildariane.fr/client.
  var ICONE_CLIENT = '<svg width="14" height="14" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M232,96a7.89,7.89,0,0,0-.3-2.2L217.35,43.6A16.07,16.07,0,0,0,202,32H54A16.07,16.07,0,0,0,38.65,43.6L24.31,93.8A7.89,7.89,0,0,0,24,96h0v16a40,40,0,0,0,16,32v72a8,8,0,0,0,8,8H208a8,8,0,0,0,8-8V144a40,40,0,0,0,16-32V96ZM54,48H202l11.42,40H42.61Zm50,56h48v8a24,24,0,0,1-48,0Zm-16,0v8a24,24,0,0,1-35.12,21.26,7.88,7.88,0,0,0-1.82-1.06A24,24,0,0,1,40,112v-8ZM200,208H56V151.2a40.57,40.57,0,0,0,8,.8,40,40,0,0,0,32-16,40,40,0,0,0,64,0,40,40,0,0,0,32,16,40.57,40.57,0,0,0,8-.8Zm4.93-75.8a8.08,8.08,0,0,0-1.8,1.05A24,24,0,0,1,168,112v-8h48v8A24,24,0,0,1,204.93,132.2Z"/></svg>';
  var ICONE_MANIFESTE = '<svg width="14" height="14" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M132,24A100.11,100.11,0,0,0,32,124v84a16,16,0,0,0,16,16h84a100,100,0,0,0,0-200Zm32,128H96a8,8,0,0,1,0-16h68a8,8,0,0,1,0,16Zm0-32H96a8,8,0,0,1,0-16h68a8,8,0,0,1,0,16Z"/></svg>';
  // Icônes du menu : bibliothèque Phosphor, graisse Fill comme le reste du site (fichier Figma de Simon :
  // https://www.figma.com/design/nO8Hxc4PzMOU5bTxXDJFJW). « Kit de communication » : Images.
  var ICONE_GOODIES = '<svg width="14" height="14" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M216,40H72A16,16,0,0,0,56,56V72H40A16,16,0,0,0,24,88V200a16,16,0,0,0,16,16H184a16,16,0,0,0,16-16V184h16a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40ZM172,72a12,12,0,1,1-12,12A12,12,0,0,1,172,72Zm12,128H40V88H56v80a16,16,0,0,0,16,16H184Zm32-32H72V120.69l30.34-30.35a8,8,0,0,1,11.32,0L163.31,140,189,114.34a8,8,0,0,1,11.31,0L216,130.07V168Z"/></svg>';
  // Pages « À propos » (Info), « Sécurité et confidentialité » (Shield Check) et « Aide » (Question).
  var ICONE_APROPOS = icone("info", 14);
  var ICONE_SECURITE = icone("securite", 14);
  var ICONE_AIDE = icone("aide", 14);
  var ICONE_LEGAL = icone("balance", 14);
  var ICONE_MODE_EMPLOI = icone("livre", 14);
  // Croix dans un rond plein (Phosphor X Circle) : la même pour effacer une recherche et pour fermer
  // une fenêtre, un volet ou une bulle.
  var ICONE_EFFACER = icone("fermer", 18);
  // Catégories du menu : Caret Down, tourné d'un quart de tour quand la catégorie est repliée.
  var CHEVRON = icone("caret", 12, "chevron");
  var ICONE_INSTALLER = icone("installer", 16, "icone-installer");
  var ICONE_LIEN = icone("lien", 18);
  // Pastille des outils PRO : au bout de leur entrée du menu, sur leur carte et sur leur page.
  var PASTILLE_PRO = '<span class="pastille-pro" title="Outil PRO : réservé aux comptes qui y ont accès">PRO</span>';
  // Outil en bêta (beta: true) : gratuit pendant la bêta, il passera ensuite dans l'offre PRO.
  // Pastille « Nouveau » : pendant 30 jours après la date « nouveau » d'un outil (ajouté ou refait).
  // Même dessin que le repère « Local » : pilule claire, icône puis mot.
  var PASTILLE_NOUVEAU = '<span class="pastille-nouveau" title="Outil ajouté ou refait récemment">' + icone("nouveau", 12) + '<span>Nouveau</span></span>';
  function estNouveau(o) { return !!o.nouveau && (Date.now() - new Date(o.nouveau).getTime()) < 30 * 864e5; }
  var PASTILLE_BETA = '<span class="pastille-pro pastille-beta" title="Outil en bêta : gratuit pendant la bêta, il passera ensuite dans l\u2019offre PRO">BÊTA</span>';
  // Compte (Phosphor User Circle, graisse Fill) : entrée « Connexion » du menu, page de connexion, verrou des outils PRO.
  // Réglages du bandeau : Sliders Horizontal (Phosphor, graisse Regular).
  var ICONE_REGLAGES = '<svg width="16" height="16" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M40,88H73a32,32,0,0,0,62,0h81a8,8,0,0,0,0-16H135a32,32,0,0,0-62,0H40a8,8,0,0,0,0,16Zm64-24A16,16,0,1,1,88,80,16,16,0,0,1,104,64ZM216,168H199a32,32,0,0,0-62,0H40a8,8,0,0,0,0,16h97a32,32,0,0,0,62,0h17a8,8,0,0,0,0-16Zm-48,24a16,16,0,1,1,16-16A16,16,0,0,1,168,192Z"/></svg>';
  var TRACE_COMPTE = "M172,120a44,44,0,1,1-44-44A44.05,44.05,0,0,1,172,120Zm60,8A104,104,0,1,1,128,24,104.11,104.11,0,0,1,232,128Zm-16,0a88.09,88.09,0,0,0-91.47-87.93C77.43,41.89,39.87,81.12,40,128.25a87.65,87.65,0,0,0,22.24,58.16A79.71,79.71,0,0,1,84,165.1a4,4,0,0,1,4.83.32,59.83,59.83,0,0,0,78.28,0,4,4,0,0,1,4.83-.32,79.71,79.71,0,0,1,21.79,21.31A87.62,87.62,0,0,0,216,128Z";
  var ICONE_COMPTE = '<svg width="14" height="14" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="' + TRACE_COMPTE + '"/></svg>';
  // Retour d'un lien de connexion arrivé sur une autre page que connexion.html (Supabase renvoie
  // vers l'accueil quand l'adresse de retour demandée n'est pas dans sa liste) : on y passe la
  // main, jetons compris, pour que la session s'ouvre quand même.
  if (/(^|[#&])(access_token|error_description)=/.test(location.hash) && !/\/connexion\.html$/.test(location.pathname)) {
    location.replace("connexion.html" + location.hash);
  }
  // Administration (Phosphor Gear, graisse Fill) : entrée « Administration » du menu, vers admin.html,
  // affichée pour un compte administrateur seulement.
  var ICONE_ADMIN = '<svg width="14" height="14" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M216,130.16q.06-2.16,0-4.32l14.92-18.64a8,8,0,0,0,1.48-7.06,107.6,107.6,0,0,0-10.88-26.25,8,8,0,0,0-6-3.93l-23.72-2.64q-1.48-1.56-3-3L186,40.54a8,8,0,0,0-3.94-6,107.29,107.29,0,0,0-26.25-10.86,8,8,0,0,0-7.06,1.48L130.16,40Q128,40,125.84,40L107.2,25.11a8,8,0,0,0-7.06-1.48A107.6,107.6,0,0,0,73.89,34.51a8,8,0,0,0-3.93,6L67.32,64.27q-1.56,1.49-3,3L40.54,70a8,8,0,0,0-6,3.94,107.71,107.71,0,0,0-10.87,26.25,8,8,0,0,0,1.49,7.06L40,125.84Q40,128,40,130.16L25.11,148.8a8,8,0,0,0-1.48,7.06,107.6,107.6,0,0,0,10.88,26.25,8,8,0,0,0,6,3.93l23.72,2.64q1.49,1.56,3,3L70,215.46a8,8,0,0,0,3.94,6,107.71,107.71,0,0,0,26.25,10.87,8,8,0,0,0,7.06-1.49L125.84,216q2.16.06,4.32,0l18.64,14.92a8,8,0,0,0,7.06,1.48,107.21,107.21,0,0,0,26.25-10.88,8,8,0,0,0,3.93-6l2.64-23.72q1.56-1.48,3-3L215.46,186a8,8,0,0,0,6-3.94,107.71,107.71,0,0,0,10.87-26.25,8,8,0,0,0-1.49-7.06ZM128,168a40,40,0,1,1,40-40A40,40,0,0,1,128,168Z"/></svg>';
  // Dossiers (Phosphor Folder, graisse Fill) : entrée « Mes dossiers » du menu.
  var ICONE_DOSSIERS = '<svg width="14" height="14" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M216,72H131.31L104,44.69A15.86,15.86,0,0,0,92.69,40H40A16,16,0,0,0,24,56V200.62A15.4,15.4,0,0,0,39.38,216H216.89A15.13,15.13,0,0,0,232,200.89V88A16,16,0,0,0,216,72Z"/></svg>';
  // Compte connecté sur ce poste, d'après la session gardée par compte.js (même clé), ou null.
  // Pastille de couleur d'un compte (menu et admin.html), choisie par un administrateur dans la palette
  // (table couleurs) ou, sinon, le bleu des avatars.
  // Palette d'origine, tant que celle de la base n'est pas lue.
  var PALETTE = [["Bleu Ariane", "#284ECC"], ["Indigo", "#584CAD"], ["Prune", "#7B4487"], ["Framboise", "#933861"], ["Terre cuite", "#944123"], ["Ocre", "#81520A"], ["Olive", "#61621C"], ["Sauge", "#3A6A45"], ["Lagon", "#086B6C"], ["Azur", "#006692"], ["Ardoise", "#515E75"], ["Taupe", "#6B5A4D"]].map(function (c, i) { return { id: i, nom: c[0], code: c[1] }; });
  var BLEU_COMPTE = { id: null, nom: "Bleu du site", code: "#1136DB" };
  function couleurCompte(id, choisie, palette) {
    var p = palette && palette.length ? palette : PALETTE, numero = function (n) { return p.filter(function (c) { return c.id === n; })[0]; };
    return (choisie != null && numero(choisie)) || BLEU_COMPTE;
  }
  function pastilleCompte(id, choisie, palette) { return pastille(couleurCompte(id, choisie, palette).code); }
  function pastille(code) { return '<i class="pastille-compte" style="--pastille:' + (/^#[0-9A-F]{6}$/.test(code) ? code : PALETTE[0].code) + '" aria-hidden="true"></i>'; }
  // Avatars des comptes : visages de tableaux du domaine public (images/avatars) : [fichier, personnage, peintre et date].
  var AVATARS = [
    ["achille", "Achille", "Benjamin West, 1804"], ["adonis", "Adonis", "Pierre Paul Rubens, vers 1635"], ["adonis-2", "Adonis", "Joos de Pape, 1629"],
    ["alcyone", "Alcyone", "Christoffer Wilhelm Eckersberg, 1813"], ["andromaque", "Andromaque", "Pierre Paul Prud'hon, 1813-1824"], ["aphrodite-2", "Aphrodite", "Alessandro Turchi, vers 1640"],
    ["aphrodite-4", "Aphrodite", "Sandro Botticelli, vers 1485"], ["aphrodite-5", "Aphrodite", "Titien, vers 1534"], ["apollon-2", "Apollon", "Charles Meynier, 1798"],
    ["ares", "Arès", "Rembrandt"], ["ares-2", "Arès", "Pompeo Batoni, 1776"], ["ares-3", "Arès", "Pierre Paul Rubens, vers 1620"],
    ["ares-4", "Arès", "Giovanni Francesco Romanelli"], ["ariane-1", "Ariane", "Evelyn De Morgan, 1877"], ["ariane-2", "Ariane", "Guido Reni, vers 1620"],
    ["ariane-4", "Ariane", "Gerard de Lairesse, vers 1680"], ["ariane-5", "Ariane", "Herbert James Draper"], ["arion", "Arion", "William Bouguereau, 1855"],
    ["artemis", "Artémis", "Pierre Paul Rubens, vers 1615"], ["artemis-2", "Artémis", "Simon Vouet, vers 1640"], ["atalante-2", "Atalante", "John William Godward, 1908"],
    ["athena", "Athéna", "Alessandro Turchi, vers 1640"], ["athena-2", "Athéna", "Ferdinand Bol, 1663"], ["bacchante", "Bacchante", "William Bouguereau, 1855"],
    ["bacchus", "Bacchus", "Guido Reni, vers 1620"], ["bacchus-2", "Bacchus", "Giovanni Antonio Pellegrini, années 1720"], ["bacchus-3", "Bacchus", "Gerard de Lairesse, vers 1680"],
    ["bacchus-4", "Bacchus", "Caravage, vers 1598"], ["belle-dame", "Belle Dame", "John William Waterhouse, 1893"], ["bellone", "Bellone", "Rembrandt, 1633"],
    ["calliope", "Calliope", "Charles Meynier, 1798"], ["calypso", "Calypso", "Angelica Kauffmann, 1783"], ["calypso-2", "Calypso", "Gerard de Lairesse, vers 1680"],
    ["circe", "Circé", "John William Waterhouse, 1911"], ["clio-1", "Clio", "Charles Meynier, 1800"], ["clio-2", "Clio", "Camille Corot, vers 1865"],
    ["clymene", "Clymène", "John William Godward, 1892"], ["cytheris", "Cythéris", "John William Godward, 1922"], ["dame-aux-roses", "Dame aux roses", "John William Waterhouse, 1908"],
    ["dame-de-shalott", "Dame de Shalott", "John William Waterhouse, 1888"], ["danae", "Danaé", "Orazio Gentileschi, vers 1623"], ["danaide", "Danaïde", "John William Waterhouse, 1906"],
    ["dedale", "Dédale", "Antoine van Dyck, 1615-1625"], ["eirene", "Eiréné", "Pompeo Batoni, 1776"], ["endymion", "Endymion", "Alice Pike Barney, 1910"],
    ["enee", "Énée", "Ferdinand Bol, vers 1661-1663"], ["erato", "Érato", "Charles Meynier, 1800"], ["eros-2", "Éros", "Jacques-Louis David, 1817"],
    ["europe", "Europe", "Johann Heinrich Tischbein, vers 1760"], ["flore", "Flore", "Rembrandt, vers 1654"], ["flore-2", "Flore", "John William Waterhouse, 1891"],
    ["flore-3", "Flore", "Sandro Botticelli, vers 1480"], ["galatee", "Galatée", "Anne-Louis Girodet"], ["galatee-2", "Galatée", "Artemisia Gentileschi (attribution)"],
    ["hebe", "Hébé", "Gustav-Adolphe Diez, 1820-1826"], ["hebe-2", "Hébé", "Jean-Marc Nattier, 1753"], ["helene", "Hélène", "Johann Heinrich Wilhelm Tischbein, vers 1787"],
    ["helene-2", "Hélène", "Evelyn De Morgan, 1898"], ["helene-3", "Hélène", "Simon Vouet, 1650"], ["hera", "Héra", "Alessandro Turchi, vers 1640"],
    ["heracles", "Héraclès", "Giuseppe Cammarano, 1835"], ["hermes-2", "Hermès", "Dirck van Baburen, 1623"], ["hypatie", "Hypatie", "Julius Kronberg, 1889"],
    ["icare-1", "Icare", "Antoine van Dyck, 1615-1625"], ["icare-2", "Icare", "Frederic Leighton, vers 1869"], ["icare-3", "Icare", "Andrea Sacchi, vers 1645"],
    ["iphigenie", "Iphigénie", "Louis Moritz, 1800-1813"], ["ismenia", "Isménia", "John William Godward, 1908"], ["juliette", "Juliette", "John William Waterhouse, 1898"],
    ["medee", "Médée", "Paulus Bor, vers 1640"], ["melissa", "Mélissa", "John William Godward, 1898"], ["menelas", "Ménélas", "Simon Vouet, 1650"],
    ["minotaure", "Minotaure", "George Frederic Watts, 1885"], ["muse-2", "Muse", "William Bouguereau, 1861"], ["myrrhina", "Myrrhina", "John William Godward, 1915"],
    ["nereide", "Néréide", "Evelyn De Morgan, vers 1886"], ["oedipe", "Œdipe", "Fulchran Jean Harriet, 1798"], ["oedipe-2", "Œdipe", "Gustave Moreau, 1864"],
    ["oreste", "Oreste", "William Bouguereau, 1862"], ["pandore-2", "Pandore", "Alexandre Cabanel, 1873"], ["paris", "Pâris", "Johann Heinrich Wilhelm Tischbein, vers 1787"],
    ["polymnie", "Polymnie", "Charles Meynier, 1800"], ["pompeienne", "Pompéienne", "John William Godward, 1901"], ["pompeienne-2", "Pompéienne", "John William Godward, 1904"],
    ["proserpine", "Proserpine", "Dante Gabriel Rossetti, 1874"], ["psyche", "Psyché", "John William Waterhouse, 1904"], ["rhea-silvia", "Rhéa Silvia", "Pierre Paul Rubens, vers 1620"],
    ["sirene", "Sirène", "John William Waterhouse, 1900"], ["sphinx", "Sphinx", "Gustave Moreau, 1864"], ["stesicrate", "Stésicrate", "John William Godward, 1914"],
    ["terpsichore", "Terpsichore", "Angelica Kauffmann, vers 1780"], ["thesee-1", "Thésée", "Charles-Édouard Chaise, vers 1791"], ["thesee-2", "Thésée", "anonyme, vers 1750"],
    ["thesee-3", "Thésée", "Angelica Kauffmann"], ["thisbe", "Thisbé", "John William Waterhouse, 1909"], ["tresseuse", "Tresseuse", "Frederic Leighton, vers 1872"],
    ["triton", "Triton", "Antoine van Dyck"], ["ulysse", "Ulysse", "Gerard de Lairesse, vers 1680"], ["victoire", "Victoire", "Jules Joseph Lefebvre"],
    ["voyante", "Voyante", "John William Waterhouse, 1902"]
  ].map(function (a) { return { id: a[0], nom: a[1], oeuvre: a[2] }; });
  function avatar(id) { return AVATARS.filter(function (a) { return a.id === id; })[0] || null; }
  // L'avatar choisi par un administrateur ; sans avatar (ou s'il n'existe plus), la pastille de couleur.
  function figureCompte(c, palette) { return avatar(c.avatar) ? '<img class="avatar-compte" src="images/avatars/' + c.avatar + '.webp" width="30" height="30" alt="">' : pastilleCompte(c.id, c.couleur, palette); }
  function compteConnecte() {
    try { var s = JSON.parse(localStorage.getItem("mini-outils-compte")); return s && s.email ? s : null; } catch (e) { return null; }
  }
  // Pile d'écritures : Cards Three (Phosphor, graisse Fill) identifie la fonction ; Broom la vide.
  var ICONE_PILE = '<svg width="16" height="16" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M224,104v96a16,16,0,0,1-16,16H48a16,16,0,0,1-16-16V104A16,16,0,0,1,48,88H208A16,16,0,0,1,224,104ZM56,72H200a8,8,0,0,0,0-16H56a8,8,0,0,0,0,16ZM72,40H184a8,8,0,0,0,0-16H72a8,8,0,0,0,0,16Z"/></svg>';
  var ICONE_BALAI = '<svg width="16" height="16" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M235.29,216.7C212.86,205.69,200,182.12,200,152V134.69a15.94,15.94,0,0,0-10.09-14.87l-28.65-11.46A8,8,0,0,1,156.79,98l22.32-56.67C184,28.79,178,14.21,165.34,9.51a24,24,0,0,0-30.7,13.71L112.25,80.08a8,8,0,0,1-10.41,4.5L73.11,73.08a15.91,15.91,0,0,0-17.38,3.66C34.68,98.4,24,123.71,24,152a111.53,111.53,0,0,0,31.15,77.53A8.06,8.06,0,0,0,61,232H232a8,8,0,0,0,8-7.51A8.21,8.21,0,0,0,235.29,216.7ZM115.11,216a87.52,87.52,0,0,1-24.26-41.71,8.21,8.21,0,0,0-9.25-6.18A8,8,0,0,0,75.28,178a105.33,105.33,0,0,0,18.36,38H64.44A95.62,95.62,0,0,1,40,152a85.92,85.92,0,0,1,7.73-36.3l137.8,55.13c3,18.06,10.55,33.5,21.89,45.19Z"/></svg>';
  // Bouton « Réinitialiser » des outils : Arrow Counter Clockwise (Phosphor, graisse Fill).
  var ICONE_REINIT = '<svg width="16" height="16" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M224,128a96,96,0,0,1-94.71,96H128A95.38,95.38,0,0,1,62.1,197.8a8,8,0,0,1,11-11.63A80,80,0,1,0,71.43,71.39a3.07,3.07,0,0,1-.26.25L60.63,81.29l17,17A8,8,0,0,1,72,112H24a8,8,0,0,1-8-8V56A8,8,0,0,1,29.66,50.3L49.31,70,60.25,60A96,96,0,0,1,224,128Z"/></svg>';
  // Icône de l'entrée « Accueil » du menu : House (Phosphor, graisse Fill).
  var ICONE_ACCUEIL = '<svg width="14" height="14" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M224,120v96a8,8,0,0,1-8,8H160a8,8,0,0,1-8-8V164a4,4,0,0,0-4-4H108a4,4,0,0,0-4,4v52a8,8,0,0,1-8,8H40a8,8,0,0,1-8-8V120a16,16,0,0,1,4.69-11.31l80-80a16,16,0,0,1,22.62,0l80,80A16,16,0,0,1,224,120Z"/></svg>';

  // Bouton « i » (Info) à côté d'un libellé et sa bulle d'explication, sur fond bleu comme le
  // bandeau « Menu ». Elle s'ouvre au survol, au clavier ou au toucher, et reste affichée tant
  // que la souris est sur l'icône ou sur la bulle (la fermeture attend un court instant).
  //   libelle.appendChild(M.boutonInfo("Titre", "Explication…"));
  var bulleInfo = null, fermetureBulle = null, surBulleInfo = false;
  var bulleCible = null, ouvertureBulle = null, bulleOuverteLe = 0, pisteEpinglee = false;
  function eteintSources() {
    Array.prototype.forEach.call(document.querySelectorAll(".piste-source, .piste-active"), function (e) { e.classList.remove("piste-source", "piste-active"); });
  }
  function cacheBulleInfo() {
    clearTimeout(fermetureBulle); clearTimeout(ouvertureBulle);
    surBulleInfo = false; pisteEpinglee = false; bulleCible = null;
    eteintSources();
    if (bulleInfo) { bulleInfo.hidden = true; bulleInfo.setAttribute("role", "tooltip"); }
  }
  function cacheBulleBientot() {
    clearTimeout(fermetureBulle);
    fermetureBulle = setTimeout(function () { if (!surBulleInfo && !pisteEpinglee) cacheBulleInfo(); }, 200);
  }
  // Place la bulle près de son élément. Piste de calcul : sur grand écran, à gauche du montant et à
  // sa hauteur, pour ne cacher aucun autre montant de la colonne ; sur téléphone, en panneau en bas
  // de l'écran, pour laisser le tableau visible. Sinon, dessous, ou dessus en bas d'écran.
  function placeBulle(el) {
    var b = bulleInfo, r = el.getBoundingClientRect(), piste = el.pisteCalcul;
    b.style.right = b.style.bottom = b.style.maxWidth = "";
    b.classList.remove("fleche-droite");
    if (piste && window.innerWidth < 820) {
      b.style.left = b.style.right = "8px";
      b.style.top = "auto";
      b.style.bottom = "calc(8px + env(safe-area-inset-bottom, 0px))";
      b.style.maxWidth = "none";
      return;
    }
    var l = b.offsetWidth, h = b.offsetHeight;
    if (piste && r.left - l - 12 >= 8) {
      var haut = Math.max(8, Math.min(r.top + r.height / 2 - h / 2, window.innerHeight - h - 8));
      b.style.left = (r.left - l - 12) + "px";
      b.style.top = haut + "px";
      // Flèche vers le montant, à sa hauteur (bornée aux coins arrondis de l'encart).
      b.style.setProperty("--fleche-y", Math.max(14, Math.min(r.top + r.height / 2 - haut, h - 14)) + "px");
      b.classList.add("fleche-droite");
      return;
    }
    b.style.left = Math.max(8, Math.min(r.left, window.innerWidth - l - 8)) + "px";
    b.style.top = (r.bottom + 8 + h > window.innerHeight ? Math.max(8, r.top - h - 8) : r.bottom + 8) + "px";
  }
  function montreBulleInfo(bouton, suit) {
    clearTimeout(fermetureBulle);
    if (!bulleInfo) {
      bulleInfo = document.createElement("div");
      bulleInfo.id = "bulle-info";
      bulleInfo.className = "bulle-aide";
      bulleInfo.setAttribute("role", "tooltip");
      bulleInfo.addEventListener("mouseenter", function () { surBulleInfo = true; clearTimeout(fermetureBulle); });
      bulleInfo.addEventListener("mouseleave", function () { surBulleInfo = false; cacheBulleBientot(); });
      // Au toucher, toucher la bulle (ailleurs que sur un bouton) la referme : elle peut recouvrir le montant.
      bulleInfo.addEventListener("click", function (e) { if (dernierPointeur !== "mouse" && dernierPointeur !== "clavier" && !e.target.closest("button")) cacheBulleInfo(); });
      // Défilement : une bulle épinglée, ou ouverte à l'instant (le focus clavier fait défiler jusqu'au
      // montant), suit son montant ; les autres se ferment. Le montant sorti de l'écran la ferme.
      window.addEventListener("scroll", function () {
        if (!bulleCible || bulleInfo.hidden) return;
        var r = bulleCible.getBoundingClientRect();
        if (!bulleCible.isConnected || r.bottom < 0 || r.top > window.innerHeight) { cacheBulleInfo(); return; }
        if (pisteEpinglee || Date.now() - bulleOuverteLe < 500) placeBulle(bulleCible);
        else cacheBulleInfo();
      }, true);
      // Échap ferme ; si le focus était dans la bulle, il revient au montant.
      document.addEventListener("keydown", function (e) {
        if (e.key !== "Escape" || bulleInfo.hidden) return;
        var cible = bulleCible, dedans = bulleInfo.contains(document.activeElement);
        cacheBulleInfo();
        if (dedans && cible && cible.isConnected) rendFocus(cible);
      });
      // Clic ou toucher ailleurs : une piste épinglée se referme.
      document.addEventListener("pointerdown", function (e) {
        if (!pisteEpinglee || bulleInfo.hidden || bulleInfo.contains(e.target) || (bulleCible && bulleCible.contains(e.target))) return;
        cacheBulleInfo();
      }, true);
      document.body.appendChild(bulleInfo);
    }
    if (suit && bulleCible === bouton && !bulleInfo.hidden) { placeBulle(bouton); return; }
    bulleOuverteLe = Date.now();
    var b = bulleInfo, piste = bouton.pisteCalcul;
    if (!piste) pisteEpinglee = false;
    bulleCible = bouton;
    b.className = "bulle-aide" + (piste ? " piste-calcul" + (pisteEpinglee ? " epinglee" : "") : "");
    b.setAttribute("role", piste && pisteEpinglee ? "dialog" : "tooltip");
    if (piste && pisteEpinglee) b.setAttribute("aria-label", "Calcul : " + (piste.titre || "")); else b.removeAttribute("aria-label");
    b.innerHTML = '<span class="bulle-icone">' + icone(piste ? "calculatrice" : "info", 18) + '</span>';
    eteintSources();
    if (piste) {
      b.appendChild(corpsPiste(piste));
      if (pisteEpinglee) b.appendChild(piedPiste(bouton, piste));
      // Les montants qui entrent dans le calcul s'éclairent dans le tableau.
      bouton.classList.add("piste-active");
      var cadre = bouton.closest("table") || document;
      (piste.sources || []).forEach(function (cle) {
        Array.prototype.forEach.call(cadre.querySelectorAll('[data-piste-cle="' + cle + '"]'), function (e) { if (e !== bouton) e.classList.add("piste-source"); });
      });
    } else {
      var titre = document.createElement("span"), texte = document.createElement("span");
      titre.className = "bulle-titre";
      titre.textContent = bouton.getAttribute("data-titre");
      texte.className = "bulle-texte";
      texte.textContent = bouton.getAttribute("data-info");
      b.appendChild(titre); b.appendChild(texte);
    }
    b.hidden = false;
    placeBulle(bouton);
  }
  // Contenu d'une piste de calcul : contexte, titre, puis le calcul posé, une opération par ligne
  // (signe, libellé, montant), le résultat en gras sous un filet, et une réserve éventuelle.
  function corpsPiste(p) {
    var corps = document.createElement("span");
    corps.className = "piste-corps";
    var ajoute = function (parent, classe, texte) {
      var e = document.createElement("span");
      e.className = classe;
      if (texte !== undefined) e.textContent = texte;
      parent.appendChild(e);
      return e;
    };
    if (p.contexte || p.numero) ajoute(corps, "piste-contexte", [p.numero, p.contexte].filter(Boolean).join(" · "));
    if (p.titre) ajoute(corps, "bulle-titre", p.titre);
    if (p.texte) ajoute(corps, "bulle-texte", p.texte);
    if (p.lignes && p.lignes.length) {
      var grille = ajoute(corps, "piste-lignes");
      p.lignes.forEach(function (lg, k) {
        var fin = k === p.lignes.length - 1 && lg[0] === "=" ? " piste-fin" : "";
        ajoute(grille, "piste-op" + fin, lg[0] || "");
        ajoute(grille, "piste-lib" + fin, lg[1] || "");
        ajoute(grille, "piste-mt" + fin, typeof lg[2] === "number" ? affiche(lg[2]) : (lg[2] || ""));
        if (lg[3]) ajoute(grille, "piste-dont", lg[3]);
      });
    }
    if (p.note) ajoute(corps, "piste-note", p.note);
    return corps;
  }
  // Texte brut d'une piste, pour « Copier le calcul » : prêt à coller dans une note ou un mail.
  function texteDePiste(el, p) {
    var t = [[p.numero, p.contexte, p.titre].filter(Boolean).join(" — ") + " : " + el.textContent.trim()];
    if (p.texte) t.push(p.texte);
    (p.lignes || []).forEach(function (lg) {
      t.push(((lg[0] || " ") + " " + (lg[1] || "")).trim() + (lg[2] !== undefined && lg[2] !== "" ? " : " + (typeof lg[2] === "number" ? affiche(lg[2]) : lg[2]) : ""));
      if (lg[3]) t.push("    " + lg[3]);
    });
    if (p.note) t.push(p.note);
    return t.join("\n");
  }
  // Pied d'une piste épinglée : « Copier le calcul » et « Fermer ».
  function piedPiste(el, p) {
    var pied = document.createElement("span");
    pied.className = "piste-pied";
    var copie = document.createElement("button");
    copie.type = "button";
    copie.className = "piste-bouton";
    copie.innerHTML = icone("copier", 14) + "<span>Copier le calcul</span>";
    copie.addEventListener("click", function () {
      pressePapiers(texteDePiste(el, p),
        function () { copie.innerHTML = icone("valide", 14) + "<span>Copié</span>"; },
        function () { copie.innerHTML = icone("erreur", 14) + "<span>Copie impossible</span>"; });
    });
    var fermer = document.createElement("button");
    fermer.type = "button";
    fermer.className = "piste-bouton";
    fermer.textContent = "Fermer";
    fermer.addEventListener("click", function () { cacheBulleInfo(); if (el.isConnected) rendFocus(el); });
    pied.appendChild(copie);
    pied.appendChild(fermer);
    return pied;
  }
  // Piste de calcul : sur un montant, la bulle donne son calcul posé, avec les vrais chiffres.
  //   M.pisteCalcul(cellule, { contexte: "TVA sur marge", titre: "TVA collectée sur la vente",
  //     lignes: [["", "Prix de vente", 42500000], ["−", "Prix d'achat retenu", 20142996, "dont acte …"],
  //              ["=", "Marge TTC", 22357004], ["÷", "1,20"], ["=", "Marge HT", 18630837],
  //              ["×", "20 %"], ["=", "TVA collectée", 3726167]],
  //     cle: "marge.collectee", sources: ["marge.prix"], note: "Réserve éventuelle" });
  // Montants en centimes. Une ligne : [signe, libellé, montant, sous-détail « dont … »]. Un cas sans
  // calcul : { titre, texte }. « cle » nomme le montant ; « sources » liste les clés des montants qui
  // entrent dans son calcul : ils s'éclairent quand la piste est ouverte. Règles d'écriture : une
  // opération par ligne, signes du tableau, libellés exacts des lignes, la dernière ligne « = » égale
  // au centime le montant affiché.
  // Souris : aperçu après 350 ms ; un clic épingle la piste (« Copier le calcul », « Fermer »).
  // Clavier : aperçu au focus, Entrée ou Espace épingle, flèches pour passer d'un montant à l'autre
  // (M.navigationFleches). Toucher : un toucher épingle, un second toucher ou un toucher ailleurs ferme.
  var dernierPointeur = "mouse";
  document.addEventListener("pointerdown", function (e) { dernierPointeur = e.pointerType || "mouse"; }, true);
  document.addEventListener("keydown", function (e) { if (e.key === "Tab" || e.key.indexOf("Arrow") === 0) dernierPointeur = "clavier"; }, true);
  // Rend le focus au montant après fermeture, sans rouvrir son aperçu.
  var sansApercu = false;
  function rendFocus(el) { sansApercu = true; el.focus(); sansApercu = false; }
  function epinglePiste(el) { clearTimeout(ouvertureBulle); pisteEpinglee = true; montreBulleInfo(el); }
  function pisteCalcul(el, piste) {
    if (typeof piste === "string") piste = { texte: piste };
    el.pisteCalcul = piste;
    el.classList.add("a-piste");
    if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "0");
    if (piste.cle) el.setAttribute("data-piste-cle", piste.cle);
    el.setAttribute("aria-describedby", "bulle-info");
    el.setAttribute("aria-label", [el.textContent.trim(), piste.contexte, piste.titre].filter(Boolean).join(", ") + " ; calcul disponible, Entrée pour l'épingler");
    if (el.pisteBranchee) return el;
    el.pisteBranchee = true;
    el.addEventListener("pointerenter", function (e) {
      if (e.pointerType !== "mouse" || pisteEpinglee) return;
      clearTimeout(ouvertureBulle); clearTimeout(fermetureBulle);
      if (bulleCible === el && bulleInfo && !bulleInfo.hidden) return;
      ouvertureBulle = setTimeout(function () { montreBulleInfo(el); }, 350);
    });
    el.addEventListener("pointerleave", function (e) {
      if (e.pointerType !== "mouse") return;
      clearTimeout(ouvertureBulle);
      if (!pisteEpinglee && document.activeElement !== el) cacheBulleBientot();
    });
    el.addEventListener("focus", function () {
      if (dernierPointeur !== "clavier" || sansApercu) return;
      if (pisteEpinglee && bulleCible !== el) pisteEpinglee = false;
      montreBulleInfo(el);
    });
    el.addEventListener("blur", function (e) {
      if (bulleCible !== el || pisteEpinglee) return;
      if (e.relatedTarget && bulleInfo && bulleInfo.contains(e.relatedTarget)) return;
      cacheBulleBientot();
    });
    el.addEventListener("click", function () {
      if (pisteEpinglee && bulleCible === el && bulleInfo && !bulleInfo.hidden) { cacheBulleInfo(); return; }
      epinglePiste(el);
    });
    el.addEventListener("keydown", function (e) {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      epinglePiste(el);
      var b = bulleInfo && bulleInfo.querySelector(".piste-bouton");
      if (b) b.focus();
    });
    return el;
  }
  // Menu : une page peut y avoir plusieurs entrées, qui ne diffèrent que par l'ancre (« Minotaure » et « Liste des contrôles »,
  // les fiches du Wiki). Celle de l'ancre affichée est surlignée ; sans entrée pour cette ancre, celle de la page.
  function menuIci() {
    var page = location.pathname.split("/").pop() || "index.html", L = Array.prototype.filter.call(document.querySelectorAll("#menu a.entree"), function (a) { return (a.getAttribute("href") || "").split("#")[0] === page; });
    if (!L.some(function (a) { return a.getAttribute("href").indexOf("#") > 0; })) return;
    var ancre = location.hash.split("~")[0];   // Wiki : « #fiche~paragraphe »
    var exact = ancre.length > 1 && L.some(function (a) { return a.getAttribute("href") === page + ancre; }), cible = page + (exact ? ancre : "");
    L.forEach(function (a) { if (a.getAttribute("href") === cible) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  }
  window.addEventListener("hashchange", menuIci);
  window.addEventListener("popstate", menuIci);
  // Flèches du clavier dans un tableau de montants : un seul arrêt de tabulation pour tout le
  // tableau, puis ← → ↑ ↓ d'un montant à l'autre (même ligne, ou même colonne). À rappeler après
  // chaque nouveau rendu du tableau.
  //   M.navigationFleches(corpsDuTableau, ".a-piste");
  function navigationFleches(conteneur, selecteur) {
    selecteur = selecteur || ".a-piste";
    Array.prototype.forEach.call(conteneur.querySelectorAll(selecteur), function (c, k) { c.setAttribute("tabindex", k ? "-1" : "0"); });
    if (conteneur.flechesBranchees) return;
    conteneur.flechesBranchees = true;
    conteneur.addEventListener("focusin", function (e) {
      var c = e.target.closest && e.target.closest(selecteur);
      if (!c) return;
      Array.prototype.forEach.call(conteneur.querySelectorAll(selecteur), function (x) { x.setAttribute("tabindex", x === c ? "0" : "-1"); });
    });
    var position = function (x) {
      var td = x.closest("td, th") || x, tr = td.parentNode;
      // « data-fleches » : colonne vue par l'utilisateur, quand des cellules fusionnées décalent le rang de la cellule.
      return [tr.rowIndex === undefined ? 0 : tr.rowIndex, td.hasAttribute("data-fleches") ? +td.getAttribute("data-fleches") : td.cellIndex === undefined ? 0 : td.cellIndex];
    };
    conteneur.addEventListener("keydown", function (e) {
      var sens = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
      var c = sens && e.target.closest && e.target.closest(selecteur);
      if (!c) return;
      if (!c.closest("td, th")) {   // montants hors d'un tableau : les flèches suivent l'ordre de lecture
        var suite = Array.prototype.filter.call(conteneur.querySelectorAll(selecteur), function (x) { return x.offsetParent; });
        var voisin = suite[suite.indexOf(c) + (sens[0] + sens[1])];
        e.preventDefault();
        if (voisin) voisin.focus();
        return;
      }
      var p = position(c), choisi = null, meilleur = Infinity;
      Array.prototype.forEach.call(conteneur.querySelectorAll(selecteur), function (x) {
        if (x === c || !x.offsetParent) return;
        var q = position(x), dl = q[0] - p[0], dc = q[1] - p[1];
        var ok = sens[0] ? dc === 0 && dl * sens[0] > 0 : dl === 0 && dc * sens[1] > 0;
        var d = Math.abs(dl) + Math.abs(dc);
        if (ok && d < meilleur) { meilleur = d; choisi = x; }
      });
      e.preventDefault();
      if (choisi) choisi.focus();
    });
  }
  // Piste de calcul hors de la bulle. Toutes les pistes d'un tableau, dépliées sous leurs montants
  // (mode « tout afficher », pour la revue d'un dossier), ou en annexe numérotée pour l'impression.
  //   M.detailPistes(tableau, true);  M.annexePistes(tableau, cadre, "Annexe — calculs du tableau 06");
  function detailPistes(table, actif) {
    Array.prototype.forEach.call(table.querySelectorAll("tr.piste-detail"), function (tr) { tr.parentNode.removeChild(tr); });
    if (!actif) return;
    Array.prototype.forEach.call(table.querySelectorAll("tbody tr"), function (tr) {
      if (!tr.querySelector(".a-piste")) return;
      var detail = document.createElement("tr");
      detail.className = "piste-detail";
      Array.prototype.forEach.call(tr.children, function (td) {
        var c = document.createElement("td");
        if (td.colSpan > 1) c.colSpan = td.colSpan;
        var e = td.classList.contains("a-piste") ? td : td.querySelector(".a-piste"), p = e && e.pisteCalcul;
        if (p) {
          var corps = corpsPiste({ texte: p.texte, lignes: p.lignes, note: p.note });
          corps.classList.add("piste-compacte");
          c.appendChild(corps);
        }
        detail.appendChild(c);
      });
      tr.parentNode.insertBefore(detail, tr.nextSibling);
    });
  }
  function annexePistes(table, cadre, titre) {
    cadre.textContent = "";
    var cellules = Array.prototype.slice.call(table.querySelectorAll(".a-piste")).filter(function (e) { return e.pisteCalcul; });
    cellules.sort(function (x, y) { return (x.pisteCalcul.numero || 0) - (y.pisteCalcul.numero || 0); });
    var h = document.createElement("p");
    h.className = "eyebrow";
    h.textContent = titre || "Annexe — détail des calculs";
    cadre.appendChild(h);
    cellules.forEach(function (el) {
      var p = el.pisteCalcul, bloc = document.createElement("div");
      bloc.className = "annexe-piste";
      var t = document.createElement("p");
      t.className = "annexe-titre";
      t.textContent = [p.numero, p.contexte, p.titre].filter(Boolean).join(" — ") + " : " + el.textContent.trim();
      bloc.appendChild(t);
      var corps = corpsPiste({ texte: p.texte, lignes: p.lignes, note: p.note });
      corps.classList.add("piste-compacte");
      bloc.appendChild(corps);
      cadre.appendChild(bloc);
    });
  }
  // Ancien nom (texte simple), gardé le temps de la migration.
  function bulleSur(el, titre, texte) { return pisteCalcul(el, { titre: titre, texte: texte }); }
  function boutonInfo(titre, texte) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "info";
    b.innerHTML = icone("info", 16);
    b.setAttribute("data-titre", titre);
    b.setAttribute("data-info", texte);
    b.setAttribute("aria-label", "Explication : " + titre);
    b.setAttribute("aria-describedby", "bulle-info");
    b.addEventListener("mouseenter", function () { montreBulleInfo(b); });
    b.addEventListener("focus", function () { montreBulleInfo(b); });
    // Le bouton est souvent dans un libellé : un clic ne doit pas cocher la case ni ouvrir la liste.
    b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); montreBulleInfo(b); });
    b.addEventListener("mouseleave", cacheBulleBientot);
    b.addEventListener("blur", cacheBulleBientot);
    return b;
  }

  // Accueil : nombre d'outils calculé depuis les listes du menu (jamais écrit en dur), et champ
  // « Que voulez-vous préparer ? » qui cherche dans les noms et les mots-clés des outils.
  // Les flèches parcourent les résultats, Entrée ouvre le premier (ou celui mis en avant), Échap vide.
  // Annonce discrète pour les lecteurs d'écran, sur l'accueil (résultats de recherche, filtre).
  var zoneAnnonceAccueil = null;
  function annonceAccueil(t) {
    if (!zoneAnnonceAccueil) {
      zoneAnnonceAccueil = document.createElement("span");
      zoneAnnonceAccueil.className = "sr-only";
      zoneAnnonceAccueil.setAttribute("role", "status");
      document.body.appendChild(zoneAnnonceAccueil);
    }
    zoneAnnonceAccueil.textContent = t;
  }
  // Barre de titre de l'application installée : la teinte du menu, claire ou sombre selon le thème (avant.js fait de même au chargement).
  function couleurFenetre() {
    var m = document.querySelector('meta[name="theme-color"]'), c = getComputedStyle(document.documentElement).getPropertyValue("--chip").trim();
    if (m && c && $("menu")) m.content = c;
  }
  // Apparence claire, sombre ou automatique (réglage de l'ordinateur) : choix gardé sur le poste.
  // avant.js pose la classe avant l'affichage ; ici, l'interrupteur du menu et le suivi du réglage.
  function apparence() {
    var CLE = "mini-outils-apparence", media = window.matchMedia ? matchMedia("(prefers-color-scheme: dark)") : null;
    var choix = function () { try { return localStorage.getItem(CLE) || ""; } catch (e) { return ""; } };
    var applique = function () {
      var c = choix(), sombre = c === "sombre" || (c !== "clair" && !!(media && media.matches));
      document.documentElement.classList.toggle("theme-sombre", sombre);
      couleurFenetre();
      Array.prototype.forEach.call(document.querySelectorAll(".choix-apparence button[data-apparence]"), function (b) {
        b.setAttribute("aria-pressed", String(b.getAttribute("data-apparence") === c));
      });
    };
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest(".choix-apparence button[data-apparence]");
      if (!b) return;
      try { var v = b.getAttribute("data-apparence"); if (v) localStorage.setItem(CLE, v); else localStorage.removeItem(CLE); } catch (er) {}
      applique();
    });
    if (media && media.addEventListener) media.addEventListener("change", applique);
    if (DANS_PANNEAU) window.addEventListener("storage", function (e) { if (e.key === CLE || e.key === null) applique(); });   // changée dans la page
    // Le papier est blanc : on imprime toujours en clair, puis on revient au thème choisi.
    window.addEventListener("beforeprint", function () { document.documentElement.classList.remove("theme-sombre"); });
    window.addEventListener("afterprint", applique);
    applique();
  }
  // Lien d'évitement, premier arrêt de la tabulation : « Aller au contenu » saute le menu.
  function lienEvitement() {
    var main = document.querySelector("main");
    if (!main || document.querySelector(".evitement")) return;
    if (!main.id) main.id = "contenu-principal";
    if (!main.hasAttribute("tabindex")) main.tabIndex = -1;
    var a = document.createElement("a");
    a.className = "evitement";
    a.href = "#" + main.id;
    a.textContent = "Aller au contenu";
    a.addEventListener("click", function (e) { e.preventDefault(); main.focus(); main.scrollIntoView(); });
    document.body.insertBefore(a, document.body.firstChild);
  }
  // Résultat de recherche qui ouvre le wiki (l'accueil ou une fiche) : pastille « WIKI », pour ne pas le prendre
  // pour un outil. La Bibliothèque de mails, rangée dans la même catégorie, la porte aussi.
  function marqueWiki(lien, fichier) {
    if (!/^(wiki|mail-to-action)\.html(#|$)/.test(fichier || "")) return;
    var p = document.createElement("span");
    p.className = "pastille-pro pastille-wiki";
    p.textContent = "WIKI";
    var pro = lien.querySelector(".pastille-pro");
    if (pro) pro.parentNode.insertBefore(p, pro); else lien.appendChild(p);
  }
  // Mot cherché, dans un texte en minuscules sans accents. Sous trois lettres (« is », « ik »), il doit commencer un
  // mot : cherché partout, « is » sortait trente outils.
  function contientMot(texte, mot) {
    for (var k = texte.indexOf(mot); k !== -1; k = texte.indexOf(mot, k + 1)) if (mot.length > 2 || !k || !/[a-z0-9]/.test(texte.charAt(k - 1))) return true;
    return false;
  }
  // Classement d'un résultat de recherche, du plus probable (0) au moins probable : nom qui commence par
  // ce qui est tapé, mot entier du nom, début d'un mot du nom, mot-clé entier, mot-clé partiel, puis le
  // reste (catégorie). « nom » et « cles » sont déjà en minuscules, sans accents.
  function rangRecherche(mots, nom, cles) {
    var tape = mots.join(" "), n = nom.split(/[^a-z0-9]+/), c = cles.split(/\s+/);
    var tous = function (f) { return mots.every(f); };
    if (n.join(" ").indexOf(tape) === 0) return 0;
    if (tous(function (m) { return n.indexOf(m) !== -1; })) return 1;
    if (tous(function (m) { return n.some(function (x) { return x.indexOf(m) === 0; }); })) return 2;
    if (tous(function (m) { return contientMot(nom, m); })) return 3;
    if (tous(function (m) { return n.indexOf(m) !== -1 || c.indexOf(m) !== -1; })) return 4;
    if (tous(function (m) { return contientMot(nom, m) || contientMot(cles, m); })) return 5;
    return 6;
  }
  function rechercheAccueil() {
    if ($("outils")) { marqueHorsCabinet($("outils")); marqueReserves($("outils")); }
    var compte = function () {
      var nombre = OUTILS.concat(ANALYSE, FEC_OUTIL).filter(function (o) { return !outilMasque(o); }).length;
      Array.prototype.forEach.call(document.querySelectorAll("[data-nombre-outils]"), function (n) { n.textContent = nombre; });
    };
    compte();
    document.addEventListener("fil-ariane-compte-affiche", compte);
    var champ = $("recherche-accueil"), liste = $("resultats-accueil");
    if (!champ || !liste) return;
    var simple = function (t) { return t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); };
    var tous = OUTILS.concat(ANALYSE, FEC_OUTIL, REFERENTIEL, WIKI_OUTIL);
    var trouves = [], active = 0;
    var dessine = function () {
      liste.textContent = "";
      trouves.forEach(function (o, k) {
        var li = document.createElement("li"), a = document.createElement("a");
        li.setAttribute("role", "option");
        li.id = "resultat-accueil-" + k;
        li.setAttribute("aria-selected", String(k === active));
        a.href = o.fichier;
        a.tabIndex = -1;
        a.textContent = o.nom;
        if (o.dossier) { var s = document.createElement("small"); s.textContent = o.dossier; a.appendChild(s); }
        marqueWiki(a, o.fichier);
        if (o.pro) { var p = document.createElement("span"); p.className = "pastille-pro"; p.textContent = "PRO"; a.appendChild(p); }
        li.appendChild(a);
        liste.appendChild(li);
      });
      if (!trouves.length && champ.value.trim()) {
        var rien = document.createElement("li");
        rien.className = "aucun";
        rien.textContent = "Aucun outil pour cette recherche. Essayez « TVA », « loyer » ou un numéro de compte.";
        liste.appendChild(rien);
      }
      liste.hidden = !champ.value.trim();
      champ.setAttribute("aria-expanded", String(!liste.hidden));
      annonceAccueil(liste.hidden ? "" : trouves.length ? trouves.length + (trouves.length > 1 ? " résultats" : " résultat") : "Aucun résultat");
      if (trouves.length && !liste.hidden) champ.setAttribute("aria-activedescendant", "resultat-accueil-" + active);
      else champ.removeAttribute("aria-activedescendant");
    };
    var cherche = function () {
      var mots = simple(champ.value).split(/\s+/).filter(Boolean);
      trouves = !mots.length ? [] : tous.filter(function (o) {
        if (outilMasque(o)) return false;
        var t = simple(o.nom + " " + (o.mots || ""));
        return mots.every(function (m) { return contientMot(t, m); });
      }).map(function (o, k) { return { o: o, rang: rangRecherche(mots, simple(o.nom), simple(o.mots || "")), k: k }; })
        .sort(function (x, y) { return x.rang - y.rang || x.k - y.k; }).map(function (x) { return x.o; }).slice(0, 8);
      // À la suite : les fiches du wiki avec son accès, puis les enregistrements de « Mes dossiers » avec un compte connecté.
      trouves = trouves.concat(chercheWiki(mots, 4).map(function (f) { return { fichier: f.adresse, nom: f.titre, dossier: f.sous }; }));
      trouves = trouves.concat(chercheFiches(mots, 5).map(function (f) { return { fichier: f.adresse, nom: f.titre, dossier: f.sous }; }));
      active = 0;
      dessine();
    };
    champ.setAttribute("role", "combobox");
    champ.setAttribute("aria-expanded", "false");
    champ.addEventListener("input", cherche);
    champ.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (!trouves.length) return;
        e.preventDefault();
        active = (active + (e.key === "ArrowDown" ? 1 : trouves.length - 1)) % trouves.length;
        dessine();
      } else if (e.key === "Enter") {
        if (trouves[active]) location.href = trouves[active].fichier;
      } else if (e.key === "Escape") {
        champ.value = ""; cherche();
      }
    });
    // Le clic sur un résultat ne fait pas perdre le focus au champ : la liste reste ouverte jusqu'au lien.
    liste.addEventListener("mousedown", function (e) { e.preventDefault(); });
    champ.addEventListener("blur", function () { liste.hidden = true; champ.setAttribute("aria-expanded", "false"); });
    champ.addEventListener("focus", function () { if (champ.value.trim()) cherche(); var relit = function () { if (champ.value.trim() && document.activeElement === champ) cherche(); }; chargeFiches(relit); chargeWiki(relit); });
  }

  // Coupe un paragraphe après sa première phrase : renvoie un paragraphe avec la suite (même classe), ou null.
  function apresPremierePhrase(p) {
    for (var n = p.firstChild; n; n = n.nextSibling) {
      var m = n.nodeType === 3 && /[^.\s]{3,}[.!?]\s+(?=[A-ZÀ-Ý«])/.exec(n.data);
      if (!m) continue;
      var suite = p.cloneNode(false), reste = n.splitText(m.index + m[0].length);
      n.data = n.data.replace(/\s+$/, "");
      while (reste) { var apres = reste.nextSibling; suite.appendChild(reste); reste = apres; }
      suite.removeAttribute("id");
      return suite;
    }
    return null;
  }
  // En-tête court : sur un outil, le titre et une phrase. Les paragraphes d'introduction suivants
  // (mode d'emploi) passent dans un bloc « Comment ça marche », replié, juste dessous. Il s'ouvre à droite (panneauAide).
  function enteteCourt() {
    if (!outilPage() || document.querySelector("details.mode-emploi")) return;   // mode d'emploi déjà écrit dans la page
    var h1 = document.querySelector("main > .conteneur > h1");
    if (!h1) return;
    var premier = h1.nextElementSibling;
    if (!premier || premier.tagName !== "P") return;
    // Introduction : la première phrase reste sous le titre ; la fin du paragraphe rejoint le mode d'emploi.
    var suite = [], fin = apresPremierePhrase(premier), el = premier.nextElementSibling;
    while (el && el.tagName === "P" && !el.classList.contains("eyebrow")) { suite.push(el); el = el.nextElementSibling; }
    if (fin) suite.unshift(fin);
    if (!suite.length) return;
    var bloc = document.createElement("details");
    bloc.className = "mode-emploi";
    bloc.innerHTML = '<summary class="btn ghost">Comment ça marche</summary>';
    premier.parentNode.insertBefore(bloc, premier.nextSibling);
    suite.forEach(function (p) { bloc.appendChild(p); });
  }
  // « Comment ça marche » s'ouvre dans le panneau de droite, à la place du Plan de comptes : même largeur, même fermeture.
  // Le panneau pousse la page s'il reste 720 px à l'outil, sinon il passe dessus. Le texte y est déplacé, puis rendu
  // au bloc à la fermeture. Sur téléphone, pas de panneau : le bloc se déplie dans la page.
  function panneauAide() {
    var bloc = document.querySelector("details.mode-emploi"), corps = document.body, panneau = null, contenu = null;
    if (!bloc || DANS_PANNEAU) return;
    var lien = bloc.querySelector("summary"), LARGEUR = 380, MINI = 720;
    var ouvert = function () { return corps.classList.contains("aide-ouverte"); };
    var place = function () {
      var large = window.innerWidth > 820, f = $("filtres");
      if (!large && ouvert()) ferme(false);
      if (large) { bloc.open = false; lien.setAttribute("role", "button"); lien.setAttribute("aria-expanded", String(ouvert())); }
      else { lien.removeAttribute("role"); lien.removeAttribute("aria-expanded"); }
      corps.classList.toggle("aide-pousse", ouvert() && window.innerWidth - LARGEUR - (corps.classList.contains("menu-ferme") || !$("menu") ? 0 : 260) - (corps.classList.contains("avec-filtres") && f ? f.offsetWidth : 0) >= MINI);
    };
    // La page change de largeur : ce qui s'y mesure se recale, le panneau compris.
    var recale = function () { place(); window.dispatchEvent(new Event("resize")); };
    var ferme = function (rendFocus) {
      if (!ouvert()) return;
      corps.classList.remove("aide-ouverte");
      while (contenu.firstChild) bloc.appendChild(contenu.firstChild);
      panneau.hidden = true;
      recale();
      if (rendFocus) lien.focus({ preventScroll: true });
    };
    var ouvre = function () {
      // Un seul panneau à droite : Plan de comptes, règles du LMNP, explication d'un contrôle de Minotaure.
      if (corps.classList.contains("pcg-ouvert") && window.MiniPanneauPcg) window.MiniPanneauPcg.ferme();
      ["#panneau-regles:not([hidden]) #fermerRegles", "#panneau-explication:not([hidden]) .explication-fermer"].forEach(function (q) { var b = document.querySelector(q); if (b) b.click(); });
      if (!panneau) {
        panneau = document.createElement("aside");
        panneau.id = "panneau-aide";
        panneau.setAttribute("aria-labelledby", "titre-aide");
        panneau.innerHTML = '<div class="aide-tete"><strong id="titre-aide">Comment ça marche</strong><button type="button" aria-label="Fermer l’aide" title="Fermer l’aide"><svg width="17" height="17" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 2.75h8a2 2 0 0 1 2 2v6.5a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-6.5a2 2 0 0 1 2-2zM10 2.75v10.5"/></svg></button></div><div class="aide-corps" tabindex="0" role="region" aria-labelledby="titre-aide"></div>';
        contenu = panneau.lastChild;
        panneau.querySelector("button").addEventListener("click", function () { ferme(true); });
        panneau.addEventListener("keydown", function (e) { if (e.key === "Escape" && !e.defaultPrevented) { e.stopPropagation(); ferme(true); } });
        corps.appendChild(panneau);
        lien.setAttribute("aria-controls", "panneau-aide");
      }
      Array.prototype.slice.call(bloc.childNodes).forEach(function (n) { if (n !== lien) contenu.appendChild(n); });
      panneau.hidden = false;
      corps.classList.add("aide-ouverte");
      contenu.scrollTop = 0;
      recale();
      panneau.querySelector("button").focus({ preventScroll: true });
    };
    lien.addEventListener("click", function (e) {
      if (window.innerWidth <= 820) return;
      e.preventDefault();
      if (ouvert()) ferme(true); else ouvre();
    });
    lien.addEventListener("keydown", function (e) { if (e.key === "Escape" && ouvert()) { e.stopPropagation(); ferme(true); } });
    // Un autre panneau s'ouvre à droite : il prend la place.
    new MutationObserver(function () {
      if (ouvert() && /\b(pcg-ouvert|regles-ouvertes|explication-ouverte)\b/.test(corps.className)) ferme(false);
    }).observe(corps, { attributes: true, attributeFilter: ["class"] });
    window.addEventListener("resize", place);
    place();
  }

  // Ligne de confiance en bas de chaque outil : le texte de référence quand l'outil en applique un
  // (cité tel qu'il figure déjà sur la page), la version du site et un lien « Signaler une erreur ».
  var REFERENCES = {
    "decomposition-immeuble.html": "BOFiP, BOI-ANNX-000115-20141013",
    "indemnites-km.html": "Barème kilométrique fiscal de l'année",
    "interets-courus.html": "CGI, art. 39-1-3°",
    "marchand-de-biens.html": "CGI, art. 257, 261-5 et 268 ; BOI-TVA-IMM-10-20-10",
    "lmnp.html": "CGI, art. 39 C ; BOI-BIC-AMT-20-40-10-20 et 30",
    "tableau-2072.html": "CGI, art. 28, 31 et 238 bis K ; BOI-RFPI-BASE-10-10 et 20-10",
    "plus-values-is.html": "CGI, art. 219, I-a, a ter et a quinquies ; art. 238 quindecies",
    "regularisation-tva.html": "CGI, ann. II, art. 207 ; CIBS, art. L. 223-24, L. 231-31 et L. 224-7 à L. 224-9",
    "medecins-secteur1.html": "Barème du groupe III, BOI-BAREME-000025 ; BOI-BNC-SECT-40",
    "plafond-vehicule.html": "CGI, art. 39-4 ; BOI-BIC-AMT-20-40-50",
    "rem-gerance.html": "Barème des travailleurs non salariés de l'année",
    "remuneration-dirigeant.html": "Barème 2026",
    "recommandations.html": "Plafonds 2026",
    "revalorisation-loyer.html": "Indices publiés par l'Insee",
    "resultat-exceptionnel.html": "PCG, art. 513-5, 832-21 et 1121-1",
    "conventions-reglementees.html": "C. com., art. L. 223-19 et L. 227-10 ; CNCC, février 2014",
    "penalites-retard.html": "Taux publiés sur service-public.gouv.fr",
    "taxes-marque.html": "Tarifs de l'INPI ; CGI, art. 267, II-2°",
    "presentation-comptes.html": "PCG, art. 513-5, 811-6, 821-2 et 1121-1 ; C. com., art. L. 223-42, L. 225-248 et R. 123-187",
    "tableau-flux-tresorerie.html": "PCG, art. 811-6, 911-1 et 1121-1",
    "transmission.html": "CGI, art. 787 B",
    "tvs.html": "BOFiP, BOI-AIS-MOB-10-30-20"
  };
  function ligneConfiance() {
    var o = outilPage(), main = document.querySelector("main > .conteneur");
    if (!o || !main || $("ligne-confiance")) return;
    var p = document.createElement("p");
    p.id = "ligne-confiance";
    p.className = "ligne-confiance";
    var ref = REFERENCES[o.fichier];
    p.innerHTML = '<span class="regles">Règles fixes, sans intelligence artificielle : même saisie, même résultat</span> · ' +
      (ref ? "<span>Référence : </span>" : "") + '<span class="version"></span> · <a></a>';
    if (ref) p.children[1].textContent = "Référence : " + ref + " · ";
    p.querySelector(".version").textContent = "Le Fil d’Ariane " + VERSION;
    var a = p.querySelector("a");
    a.textContent = "Signaler une erreur";
    a.href = "mailto:simon@structurre.fr?subject=" + encodeURIComponent("Erreur sur « " + o.nom + " » (version " + VERSION + ")") +
      "&body=" + encodeURIComponent("Bonjour,\n\nSur l'outil « " + o.nom + " », j'ai relevé : \n\n(décrivez la saisie, le résultat obtenu et le résultat attendu)\n\nMerci.");
    // « Recommander l'outil » : un courriel prérempli avec le lien de l'outil, rien d'autre.
    var reco = document.createElement("a");
    reco.textContent = "Recommander l'outil";
    reco.href = "mailto:?subject=" + encodeURIComponent("Un outil pour le cabinet : " + o.nom) +
      "&body=" + encodeURIComponent("Bonjour,\n\nJe te recommande « " + o.nom + " », un outil gratuit du Fil d’Ariane : les calculs se font dans le navigateur et les saisies ne sont jamais envoyées.\n\nhttps://fildariane.fr/" + o.fichier + "\n");
    p.appendChild(document.createTextNode(" · "));
    p.appendChild(reco);
    main.appendChild(p);
  }

  // Étape suivante : en bas d'un outil, l'outil qui vient d'habitude juste après, avec la raison.
  // Pour en ajouter une : une ligne ici, page de départ → [page d'arrivée, phrase].
  var SUITES = {
    "fnp.html": ["extournes.html", "À l'ouverture de l'exercice suivant, contre-passez la provision."],
    "abo-mensuel.html": ["extournes.html", "À l'ouverture, contre-passez les charges constatées d'avance."],
    "interets-courus.html": ["extournes.html", "À l'ouverture, contre-passez les intérêts courus."],
    "revalorisation-loyer.html": ["fnp.html", "Loyer revalorisé pas encore facturé à la clôture : provisionnez l'écart."],
    "avantage-nature.html": ["tva-avantages-nature.html", "Calculez la TVA collectée sur ces avantages."],
    "plafond-vehicule.html": ["tvs.html", "Préparez aussi les taxes annuelles du véhicule."],
    "tva-annee.html": ["recap-ca3.html", "Rapprochez avec les déclarations CA3 déposées."],
    "navigateur-fec.html": ["minotaure.html", "Passez ce FEC au contrôle avant la clôture."],
    "rem-gerance.html": ["remuneration-dirigeant.html", "Pour choisir entre salaire et dividendes, comparez les scénarios."],
    "remuneration-dirigeant.html": ["rem-gerance.html", "Rémunération décidée : préparez ses écritures."],
    "recommandations.html": ["remuneration-dirigeant.html", "Pour chiffrer la rémunération elle-même, comparez salaire et dividendes."]
  };
  function etapeSuivante() {
    var page = location.pathname.split("/").pop() || "index.html", suite = SUITES[page];
    var main = document.querySelector("main > .conteneur");
    if (!suite || !main) return;
    var cible = OUTILS.concat(ANALYSE, FEC_OUTIL, REFERENTIEL, WIKI_OUTIL).filter(function (o) { return o.fichier === suite[0]; })[0];
    if (!cible || (cible.horsCabinet && estCabinet())) return;
    var a = document.createElement("a");
    a.className = "etape-suivante" + (cible.horsCabinet ? " hors-cabinet" : "") + (cible.pro ? " reserve-compte" : "");
    a.href = cible.fichier;
    a.innerHTML = '<span class="eyebrow">Étape suivante</span><strong></strong><span class="raison"></span><span class="fleche" aria-hidden="true">→</span>';
    a.querySelector("strong").textContent = cible.nom;
    a.querySelector(".raison").textContent = suite[1];
    main.appendChild(a);
  }

  // Titres des cadres (« 01 — Configuration ») : des <p class="eyebrow"> dans le HTML, annoncés comme
  // titres de niveau 2 pour qu'un lecteur d'écran puisse passer d'un cadre à l'autre. Le dessin ne change pas.
  function titresDesCadres() {
    Array.prototype.forEach.call(document.querySelectorAll(".panel p.eyebrow"), function (p) {
      if (p.hasAttribute("role")) return;
      p.setAttribute("role", "heading");
      p.setAttribute("aria-level", "2");
    });
  }

  // Icônes écrites dans le HTML des pages : <span class="icone-texte" data-icone="info"></span>
  // reçoit le SVG du dictionnaire, à la taille du texte (les choix « option » des sélecteurs à
  // segments, qui portent aussi data-icone, sont traités par menusRecherche).
  function iconesDuTexte() {
    Array.prototype.forEach.call(document.querySelectorAll("span[data-icone]"), function (s) {
      var nom = s.getAttribute("data-icone");
      if (TRACES[nom] && !s.firstChild) s.innerHTML = icone(nom, 16);
    });
  }

  // Remplit <nav id="menu"> et branche l'ouverture du menu sur petit écran.
  // Raccourci de la recherche du menu : « / », comme sur GitHub ; ⌘K sur Mac, Ctrl+K ailleurs, marche aussi, même
  // depuis un champ. Une page dont la recherche prend déjà « / » l'annonce par aria-keyshortcuts="/" sur son champ :
  // la touche y reste, et le menu affiche ⌘K ou Ctrl+K.
  var SUR_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  var litExemple = null, parCommande = false;   // commande lancée depuis la recherche : mêmes avertissements qu'au clic
  var RACCOURCI = SUR_MAC ? "⌘K" : "Ctrl+K", RACCOURCI_RETABLIR = SUR_MAC ? "⇧ ⌘ Z" : "Ctrl Y";
  function barreObliquePrise() { return !!document.querySelector('input[aria-keyshortcuts="/"]'); }
  // Un raccourci cité dans un texte (« Ctrl+S », « Ctrl S ») : « ⌘S » sur Mac.
  function touches(texte) { return SUR_MAC ? String(texte).replace(/Ctrl[+ ]([A-Z])\b/g, "⌘$1") : texte; }
  // Bouton qui réduit ou rouvre le menu de gauche sur ordinateur : Square Half (Phosphor, graisse Fill).
  // Barre latérale (contour, façon Claude) : panneau à gauche pour le menu.
  var ICONE_REPLIER = '<svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2.75" width="12" height="10.5" rx="2"/><path d="M6 2.75v10.5"/></svg>';
  var replieMenu = function () {};
  var menuVoulu = function () { return true; }, poseMenu = function () {};   // voir panneauPcg
  // Plan de comptes affiché dans le panneau de droite d'un outil : ni nouveautés, ni mesure d'audience, c'est la page qui les porte.
  var DANS_PANNEAU = window.self !== window.top && document.documentElement.classList.contains("fenetre-pcg");
  function menu() {
    var nav = $("menu");
    if (!nav) return;
    var barre = document.querySelector("#barre-mobile > span");
    // Barre du haut sur petit écran : le nom du site dessiné comme dans le menu, lien vers l'accueil.
    if (barre && !barre.querySelector(".logo-barre")) {
      barre.innerHTML = '<a class="logo-barre" href="index.html" title="Accueil" aria-label="Le Fil d’Ariane, accueil">' + MOT_LOGO + '</a>';
    }
    var page = location.pathname.split("/").pop() || "index.html";
    // Chaque catégorie du menu est un accordéon : son titre est un bouton qui déplie ses
    // entrées. À chaque chargement, seule la catégorie de la page affichée est dépliée ;
    // toutes les autres sont repliées (toutes, si la page n'appartient à aucune catégorie).
    // Un clic sur un titre déplie sa catégorie et replie les autres (une seule ouverte à la
    // fois), ou la replie si elle était ouverte. Pendant une recherche, les autres catégories
    // restent comme la recherche les a mises, pour ne pas masquer ses résultats.
    // Menu réduit en bandeau (replieMenu) : les mêmes titres y sont côte à côte, et les entrées de
    // chacun s'ouvrent en liste dessous ; « ici » y marque la catégorie de la page affichée.
    // Entrées d'une catégorie d'outils ; « sous » : un titre avant le premier outil du groupe,
    // le groupe fermé après le dernier (les outils d'un même sous-menu se suivent).
    var entreesOutils = function (liste, classe) {
      return liste.map(function (o, i) {
        var entree = '<a class="' + (classe || 'entree outil') + (o.sous ? ' entree-sous' : '') + '" href="' + o.fichier + '"' + (o.fichier === page ? ' aria-current="page"' : '') +
               ' title="' + o.nom + '"' + (o.mots ? ' data-mots="' + o.mots + (o.sous ? ' ' + o.sous.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "") : '') + '"' : '') + '><span class="lib">' + o.nom + '</span></a>';
        var avant = liste[i - 1], apres = liste[i + 1];
        if (o.sous && (!avant || avant.sous !== o.sous)) entree = '<div class="sous-menu" role="group" aria-label="' + o.sous + '"><span class="sous-menu-titre" aria-hidden="true">' + o.sous + '</span>' + entree;
        if (o.sous && (!apres || apres.sous !== o.sous)) entree += '</div>';
        return entree;
      }).join("");
    };
    var rubrique = function (cle, titre, contenu, classe) {
      var ouverte = contenu.indexOf('aria-current="page"') !== -1;
      return '<h2' + (classe ? ' class="' + classe + '"' : '') + '><button type="button" class="rubrique' + (ouverte ? ' ici' : '') + '" data-cle="' + cle +
             '" aria-expanded="' + ouverte + '" aria-controls="rubrique-' + cle + '"><span>' + titre + '</span>' + CHEVRON + '</button></h2>' +
             '<div class="groupe' + (classe ? ' ' + classe : '') + '" id="rubrique-' + cle + '"' + (ouverte ? '' : ' hidden') + '>' + contenu + '</div>';
    };
    // Site, Mon espace et Réglages : titre qui déplie ses entrées, repliées au chargement sauf celui de la page
    // affichée (voir remetRubriques), dans le menu de gauche et sur téléphone. Dans le bandeau, la liste s'ouvre déjà sous son icône : simple intertitre.
    var pli = function (titre) {
      return '<button type="button" class="sous-menu-titre pli" aria-expanded="false"><span>' + titre + '</span>' + CHEVRON + '</button>';
    };
    nav.innerHTML =
      // Petit écran : croix qui referme le volet (le bouton de la barre du haut est dessous).
      '<button type="button" id="fermer-menu" aria-label="Fermer le menu" title="Fermer le menu">' + ICONE_FERMER + '</button>' +
      // Ordinateur : bouton qui replie le menu, façon Claude (1.187.0) ; #deplier-menu, hors du menu, le rouvre.
      '<button type="button" id="replier-menu" aria-controls="menu" aria-expanded="true" title="Replier le menu" aria-label="Replier le menu">' + ICONE_REPLIER + '</button>' +
      '<a class="logo" href="index.html" title="Accueil" aria-label="Le Fil d’Ariane, accueil"><span class="logo-mot">' + MOT_LOGO + LETTRE_LOGO + '</span></a>' +
      // Plan de comptes en fenêtre à part (petite icône à gauche de la recherche), à garder à côté
      // de l'outil pour lire les libellés des comptes.
      '<div class="recherche-menu"><button type="button" id="ouvrir-pcg" class="ouvrir-pcg" aria-label="Plan de comptes" ' +
      'title="Plan de comptes : ouvrir dans une fenêtre à part, pour lire les libellés des comptes">' + icone("listeNumeros", 16) + '</button>' +
      '<svg class="loupe" width="16" height="16" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M229.66,218.34l-50.07-50.06a88.11,88.11,0,1,0-11.31,11.31l50.06,50.07a8,8,0,0,0,11.32-11.32ZM40,112a72,72,0,1,1,72,72A72.08,72.08,0,0,1,40,112Z"/></svg>' +
      '<input id="recherche-menu" type="search" autocomplete="off" spellcheck="false" ' +
      'placeholder="Chercher un outil" aria-label="Rechercher un outil dans le menu" aria-keyshortcuts="' + (barreObliquePrise() ? "" : "/ ") + 'Control+K Meta+K" ' +
      'title="' + (barreObliquePrise() ? "" : "/ ou ") + RACCOURCI + '">' +
      // Invite dessinée sur le champ vide : « Pressez / pour chercher », ou plus court s'il est étroit (commun.css).
      '<span class="invite-recherche' + (barreObliquePrise() ? " longue" : "") + '" aria-hidden="true">' +
      '<span class="invite-phrase">Pressez <kbd>' + (barreObliquePrise() ? RACCOURCI : "/") + '</kbd> pour chercher</span>' +
      '<span class="invite-courte">Chercher <kbd>' + (barreObliquePrise() ? RACCOURCI : "/") + '</kbd></span></span>' +
      '<button type="button" id="effacer-recherche" class="effacer-recherche" aria-label="Annuler la recherche" title="Annuler la recherche" hidden>' +
      ICONE_EFFACER + '</button></div>' +
      // Prénom et nom du compte connecté, ou son adresse (voir majCompte) ; mène à « Mon compte ».
      '<a class="encart-compte" id="encart-compte" href="connexion.html" hidden><span></span></a>' +
      '<a class="lien-pcg" id="lien-pcg" href="pcg.html?fenetre" target="_blank" title="Plan de comptes : ouvrir dans une fenêtre à part, pour lire les libellés des comptes">' +
      icone("listeNumeros", 14) + '<span>Plan de comptes</span>' +
      icone("fenetreAPart", 13) + '</a>' +
      // Résultats de la recherche : sous le champ dans le bandeau, à la place des catégories à gauche.
      '<div class="resultats-bandeau" id="resultats-bandeau" hidden></div>' +
      '<div class="recents reserve-compte" id="dossiers-recents" role="group" aria-label="Dossiers récents" hidden></div>' +
      '<div class="defile">' +
      // Accueil, manifeste, compte et dossiers : dans le menu de gauche, repliés sous Site et Mon espace ;
      // dans le bandeau, une liste comme les autres, sous une icône de maison.
      '<h2 class="titre-site"><button type="button" class="rubrique' + (/^(index|manifeste|connexion|dossiers|admin)\.html$/.test(page) ? ' ici' : '') +
      '" data-cle="site" aria-expanded="false" aria-controls="rubrique-site" aria-label="Accueil, compte et dossiers" title="Accueil, compte et dossiers">' + ICONE_ACCUEIL + '</button></h2>' +
      // Deux sous-menus, comme dans les catégories d'outils : Site et Mon espace (Réglages : bouton à part).
      '<div class="groupe libres" id="rubrique-site" hidden>' +
      '<div class="sous-menu pliable" role="group" aria-label="Site">' + pli("Site") +
      '<a class="entree" href="index.html"' + (page === "index.html" ? ' aria-current="page"' : '') +
      ' title="Accueil"><span class="num">' + ICONE_ACCUEIL + '</span><span class="lib">Accueil</span></a>' +
      '<a class="entree" href="manifeste.html"' + (page === "manifeste.html" ? ' aria-current="page"' : '') +
      ' title="Manifeste"><span class="num">' + ICONE_MANIFESTE + '</span><span class="lib">Manifeste</span></a>' +
      '<a class="entree" href="client"' + (page === "client.html" ? ' aria-current="page"' : '') +
      ' title="Espace client"><span class="num">' + ICONE_CLIENT + '</span><span class="lib">Espace client</span></a></div>' +
      '<div class="sous-menu pliable" role="group" aria-label="Mon espace">' + pli("Mon espace") +
      '<a class="entree" id="entree-compte" href="connexion.html"' + (page === "connexion.html" ? ' aria-current="page"' : '') +
      '><span class="num">' + ICONE_COMPTE + '</span><span class="lib"></span></a>' +
      '<a class="entree" href="dossiers.html"' + (page === "dossiers.html" ? ' aria-current="page"' : '') +
      ' title="Mes dossiers : enregistrements gardés sur ce poste"><span class="num">' + ICONE_DOSSIERS + '</span><span class="lib">Mes dossiers</span></a></div>' +
      '</div>' +
      rubrique("onboarding", "Mission", entreesOutils(ONBOARDING), "outil") +
      rubrique("production", "Tenue", entreesOutils(PRODUCTION), "outil") +
      rubrique("cloture", "Clôture", entreesOutils(CLOTURE), "outil") +
      rubrique("fiscalite", "Fiscalité", entreesOutils(FISCALITE), "outil") +
      rubrique("conseil", "Conseil", entreesOutils(CONSEIL), "outil") +
      rubrique("analyse", "Analyse et contrôles", entreesOutils(CONTROLES_FEC.concat(ANALYSE)), "outil") +
      // Référentiel : entrées rangées par sous-catégorie (champ « sous »), comme les catégories d'outils.
      // Bandeau : Wiki, Référentiel et À propos se rangent sous « Plus », côte à côte dans une même liste.
      // Dans le menu de gauche et sur téléphone, l'enveloppe s'efface (commun.css) : rien n'y change.
      '<h2 class="titre-plus"><button type="button" class="rubrique" data-cle="plus" aria-expanded="false" aria-controls="rubrique-plus"><span>Plus</span>' + CHEVRON + '</button></h2>' +
      '<div class="groupe groupe-plus" id="rubrique-plus" hidden>' +
      rubrique("wiki", "Wiki", entreesOutils(WIKI, "entree")) +
      rubrique("referentiel", "Référentiel", entreesOutils(REFERENTIEL, "entree")) +
      rubrique("a-propos", "À propos", [
        ["a-propos.html", "Qui sommes-nous", ICONE_APROPOS],
        ["mode-emploi.html", "Mode d’emploi", ICONE_MODE_EMPLOI],
        ["logiciels-compatibles.html", "Logiciels compatibles", ICONE_LOGICIELS],
        ["securite.html", "Sécurité et confidentialité", ICONE_SECURITE],
        ["aide.html", "Aide", ICONE_AIDE],
        ["versions.html", "Nouveautés", ICONE_VERSIONS]
      ].map(function (e) {
        return '<a class="entree" href="' + e[0] + '"' + (page === e[0] ? ' aria-current="page"' : '') +
               ' title="' + e[1] + '"><span class="num">' + e[2] + '</span><span class="lib">' + e[1] + '</span></a>';
      }).join("") +
      '<a class="entree" href="ressources.html"' + (page === "ressources.html" ? ' aria-current="page"' : '') +
      ' title="Kit de communication"><span class="num">' + ICONE_GOODIES + '</span>' +
      '<span class="lib">Kit de communication</span></a>' +
      // Liens légaux : le pied de page ne s'affiche plus sur les outils d'un compte connecté (1.270.0).
      [["mentions-legales.html", "Mentions légales"], ["cgu.html", "Conditions d'utilisation"], ["mentions-legales.html#donnees", "Données personnelles"]].map(function (e) {
        return '<a class="entree" href="' + e[0] + '"' + (page === e[0] ? ' aria-current="page"' : '') + ' data-ordinateur title="' + e[1] + '"><span class="num">' + ICONE_LEGAL + '</span><span class="lib">' + e[1] + '</span></a>';
      }).join("") +
      '<button type="button" class="entree" data-ordinateur data-gerer-cookies title="Gérer les cookies"><span class="num">' + ICONE_REGLAGES + '</span><span class="lib">Gérer les cookies</span></button>') + '</div>' +
      // Réglages (depuis 1.151.20) : dans le bandeau, un bouton à part, après « À propos », qui ouvre
      // l'apparence et l'écran de veille ; dans le menu de gauche, un menu replié en fin de liste.
      '<h2 class="titre-site titre-reglages"><button type="button" class="rubrique" data-cle="reglages" aria-expanded="false" aria-controls="rubrique-reglages" ' +
      'aria-label="Réglages : apparence et écran de veille" title="Réglages : apparence et écran de veille">' + ICONE_REGLAGES + '</button></h2>' +
      '<div class="groupe libres" id="rubrique-reglages" hidden>' +
      // Réglages : toujours affiché, même sans le bouton d'installation (masqué dans l'application), pour l'apparence.
      '<div class="sous-menu pliable sous-menu-reglages" role="group" aria-label="Réglages">' + pli("Réglages") +
      // Installer l'application : même fonctionnement que le bouton du pied du menu (voir installation).
      '<button type="button" class="entree" id="entree-installer" title="Installer le Fil d’Ariane comme une application sur ce poste"><span class="num">' + icone("installer", 14) +
      '</span><span class="lib">Installer l’application</span></button>' +
      '<span class="entree-info" id="entree-installer-info" role="status" hidden></span>' +
      '<div class="choix-apparence" role="group" aria-label="Apparence"><span>Apparence</span><span class="apparence-boutons">' +
      '<button type="button" data-apparence="clair" aria-label="Clair" title="Clair">' + icone("soleil", 16) + '</button>' +
      '<button type="button" data-apparence="sombre" aria-label="Sombre" title="Sombre">' + icone("lune", 16) + '</button>' +
      '<button type="button" data-apparence="" aria-label="Auto : comme l\u2019ordinateur" title="Auto : comme l\u2019ordinateur"><span class="mot-auto">AUTO</span></button></span></div>' +
      // Écran de veille (1.194.0) : l'animation de l'ouverture, en plein écran, sans barre et sans fin.
      '<button type="button" class="entree" id="entree-veille" title="Ariane et les tâches comptables, en plein écran, jusqu’à un clic ou une touche"><span class="num">' + icone("lune", 14) +
      '</span><span class="lib">Écran de veille</span></button>' +
      '<button type="button" class="entree reserve-compte" data-ordinateur id="entree-recents" title="Noms de clients dans le menu de gauche : à masquer avant de montrer son écran"><span class="num">' + icone("dossier", 14) +
      '</span><span class="lib"></span></button></div>' +
      '</div>' +
      '<span class="entree-vide" id="menu-aucun" hidden>' + MOT_ERREUR + 'Aucun outil pour cette recherche. Essayez «&nbsp;TVA&nbsp;», «&nbsp;loyer&nbsp;» ou un numéro de compte.</span>' +
      // Sous les résultats d'une recherche : ce que la touche Entrée ouvre.
      '<p class="astuce-entree" id="menu-entree" role="status" hidden></p>' +
      '</div>' +
      // Écritures empilées depuis les outils : bloc au-dessus du bouton d'installation (voir majPile).
      // Dans le bandeau, ce bloc s'ouvre sous un bouton qui porte le nombre de lignes empilées.
      '<button type="button" class="pile-bandeau" id="pile-bandeau" aria-expanded="false" aria-controls="pile-zone" hidden></button>' +
      '<div class="pile-zone" id="pile-zone" hidden></div>' +
      // Comptabilité ouverte : un FEC ou une sauvegarde, qui suit d'un outil à l'autre (voir peintCompta). En bas du menu, au-dessus du pied.
      '<div class="compta-zone" id="compta-zone"><button type="button" class="compta-bandeau" id="compta-bandeau" aria-expanded="false" aria-controls="compta"></button>' +
      '<div class="compta" id="compta" role="region" aria-label="Comptabilité ouverte"></div>' +
      '<input type="file" id="compta-fichier" hidden multiple accept=".cds,.txt,.csv,.tsv,text/plain" aria-label="FEC ou sauvegarde ACDCompta"></div>' +
      '<div class="pied">' +
      '<button id="maj-menu" type="button" hidden></button>' +
      '<button id="installer" type="button">Installer l’application</button>' +
      '<span id="installer-info" role="status" hidden></span>' +
      // Deux lignes pour gagner de la place.
      // Compte connecté sur ce poste (voir majCompte) : la première ligne dit tout en plus court et
      // la seconde commence par « Connecté », qui mène à la page du compte et donne l'adresse au survol.
      '<span id="pied-calcul"></span>' +
      '<span><a class="compte-email" id="compte-email" href="connexion.html" hidden>Connecté</a>' +
      '<span id="pied-envoi">Saisies jamais envoyées</span> — <a class="version" href="versions.html" title="Version ' + VERSION + ' : nouveautés">v' + VERSION + '</a></span>' +
      '<span class="protege"><a class="version" href="cgu.html#propriete" title="Le site ne peut être recopié sans l’autorisation du propriétaire">© Œuvre protégée</a></span></div>';
    // Pastille PRO au bout de l'entrée de chaque outil PRO, et libellé de l'entrée du compte.
    OUTILS.concat(ANALYSE, FEC_OUTIL, REFERENTIEL, WIKI).forEach(function (o) {
      var a = (o.pro || o.beta) && nav.querySelector('a.entree[href="' + o.fichier + '"]');
      var n = estNouveau(o) && nav.querySelector('a.entree[href="' + o.fichier + '"]');
      if (n) n.insertAdjacentHTML("beforeend", PASTILLE_NOUVEAU);
      if (a) a.insertAdjacentHTML("beforeend", o.pro ? PASTILLE_PRO : PASTILLE_BETA);   // PRO toujours en dernier
    });
    LIT_COMPTA.forEach(function (p) {
      var a = nav.querySelector('a.entree[href="' + p + '"] .lib');
      if (a) a.insertAdjacentHTML("afterend", '<span class="repere-compta" title="Lit la comptabilité ouverte">' + icone("dossier", 13) + '</span>');
    });
    marqueHorsCabinet(nav);
    marqueReserves(nav);
    if (nav.querySelector("#rubrique-plus .rubrique.ici")) nav.querySelector('.rubrique[data-cle="plus"]').classList.add("ici");
    // Un seul rangement des outils, par catégorie (depuis 1.254.0) : l'ancien choix « Cycle » gardé sur le poste est effacé.
    try { localStorage.removeItem("mini-outils-tri-menu"); } catch (e) {}
    var majCompte = function () {
      var c = compteConnecte(), a = $("entree-compte");
      a.querySelector(".lib").textContent = c ? "Mon compte" : "Connexion";
      a.title = c ? "Mon compte : " + c.email : "Connexion";
      var encart = $("encart-compte"), complet = c ? [c.prenom, String(c.nom || "").toLocaleUpperCase("fr")].filter(Boolean).join(" ") : "";
      encart.hidden = !c;
      encart.innerHTML = (c ? figureCompte(c, c.palette) : "") + "<span></span>";
      encart.lastElementChild.textContent = c ? complet || c.email : "";
      encart.title = c ? "Mon compte : " + c.email : "";
      // Entrée « Administration » : présente dans le menu pour un administrateur seulement, et
      // absente (pas seulement masquée) sinon, pour que la recherche du menu ne la fasse jamais
      // apparaître. Barrière d'affichage : la base refuse de toute façon à un autre compte de lire
      // ou de modifier les comptes et les accès (scripts/supabase.sql, est_admin).
      var admin = $("entree-admin");
      if (c && c.admin === true && !admin) {
        a.insertAdjacentHTML("afterend", '<a class="entree" id="entree-admin" href="admin.html"' + (page === "admin.html" ? ' aria-current="page"' : '') +
          ' title="Administration : comptes, accès aux outils PRO, administrateurs et journal"><span class="num">' + ICONE_ADMIN +
          '</span><span class="lib">Administration</span></a>');
        var r = $("recherche-menu");   // recherche en cours : le résultat tient compte de la nouvelle entrée
        if (r && r.value.trim()) r.dispatchEvent(new Event("input"));
      } else if (!(c && c.admin === true) && admin) {
        admin.remove();
      }
      // Catégorie du domaine du compte connecté (relue par compte.js, voir « domaines » dans
      // scripts/supabase.sql). « cabinet » : logo ARIANE EXPERTS sur les PDF, Word et Excel (pdf.js) et
      // outils « horsCabinet » masqués ; les couleurs du site sont les mêmes pour tous depuis 1.195.0.
      document.documentElement.classList.toggle("categorie-cabinet", !!(c && c.categorie === "cabinet"));
      document.documentElement.classList.toggle("sans-compte", !c);
      document.dispatchEvent(new Event("fil-ariane-compte-affiche"));
      var enCours = $("recherche-menu");   // recherche en cours : résultats selon le nouveau compte
      if (enCours && enCours.value.trim()) enCours.dispatchEvent(new Event("input"));
      favicon();
      $("pied-calcul").textContent = c ? "Calcul local — saisies jamais envoyées" : "Calcul dans votre navigateur";
      $("pied-envoi").hidden = !!c;
      $("compte-email").hidden = !c;
      $("compte-email").title = c ? c.email : "";
    };
    majCompte();
    window.addEventListener("storage", function (e) { if (e.key === "mini-outils-compte") majCompte(); });
    window.addEventListener("mini-outils-compte", majCompte);
    majPile(false);
    installeCompta();
    // Décor des feuilles empilées retiré depuis 1.157.0 (lot 3 des réglages façon application Mac).
    // Menu réduit sur ordinateur (classe « menu-replie ») : le CSS en fait un bandeau en haut de la
    // page, où chaque catégorie ouvre sa liste au survol ou au clic. Sans choix gardé sur ce poste, le
    // menu est à gauche dès 1 440 px de large, comme dans une application Mac, et en bandeau en dessous.
    // Un clic sur le bouton garde le choix (« 0 » à gauche, « 1 » en bandeau) pour toutes les pages.
    // Même règle dans avant.js. Sur petit écran, le menu reste un volet dans les deux cas.
    var CLE_REPLIE = "mini-outils-menu-replie", boutonReplier = $("replier-menu"), boutonPile = $("pile-bandeau");
    var petit = window.matchMedia("(max-width: 820px)");
    var enBandeau = function () { return document.body.classList.contains("menu-replie") && !petit.matches; };
    // Titres qui portent des entrées : sans « Plus », dont les trois listes sont déjà comptées.
    var rubriques = function () { return Array.prototype.slice.call(nav.querySelectorAll(".rubrique")); };
    var rubriquesSeules = function () { return rubriques().filter(function (b) { return b.getAttribute("data-cle") !== "plus"; }); };
    // Titres placés dans « Plus » : de simples intertitres quand le menu est en bandeau.
    var dansPlus = function (b) { return !!b.closest("#rubrique-plus"); };
    // Site, Mon espace, Réglages : déplie celui de « choisi » (aucun sans lui) et replie les autres ;
    // dans le bandeau, tous restent dépliés et leurs titres ne sont plus des boutons.
    var deplieBloc = function (choisi) {
      var fixe = enBandeau();
      Array.prototype.forEach.call(nav.querySelectorAll(".pli"), function (b) {
        var oui = fixe || b === choisi;
        b.setAttribute("aria-expanded", String(oui));
        b.parentNode.classList.toggle("deplie", oui);
        if (fixe) b.setAttribute("aria-disabled", "true"); else b.removeAttribute("aria-disabled");
        b.tabIndex = fixe ? -1 : 0;
      });
    };
    // Déplie une seule catégorie (aucune sans « cle ») et replie les autres.
    var deplie = function (cle) {
      deplieBloc();
      rubriques().forEach(function (b) {
        var oui = b.getAttribute("data-cle") === cle;
        if (b.getAttribute("aria-disabled") !== "true") b.setAttribute("aria-expanded", String(oui));
        $("rubrique-" + b.getAttribute("data-cle")).hidden = !oui;
      });
    };
    // Pile ouverte : ancrée sous son bouton. Elle reste ouverte quand on clique dans la page, ouvre
    // une catégorie ou change d'outil (mémorisé dans l'onglet), et ne se referme que par son bouton.
    var CLE_PILE_ANCREE = "mini-outils-pile-ancree";
    var montrePile = function (etat) {
      nav.classList.toggle("pile-ouverte", etat);
      boutonPile.setAttribute("aria-expanded", String(etat));
      boutonPile.title = etat ? "Refermer la pile" : boutonPile.title.replace(/^Refermer la pile$/, "Écritures empilées");
      try { if (etat) sessionStorage.setItem(CLE_PILE_ANCREE, "1"); else sessionStorage.removeItem(CLE_PILE_ANCREE); } catch (e) {}
    };
    // Bandeau : liste ouverte sous son titre, sans dépasser du bord droit de la fenêtre.
    var ouverteA = 0, minuteur = 0;
    var ouvreListe = function (b) {
      var cle = b.getAttribute("data-cle"), liste = $("rubrique-" + cle);
      $("resultats-bandeau").hidden = true;
      if (b.getAttribute("aria-expanded") === "true") return;
      deplie(cle);
      liste.style.setProperty("--x", Math.max(8, Math.min(b.getBoundingClientRect().left, nav.clientWidth - liste.offsetWidth - 8)) + "px");
      ouverteA = Date.now();
    };
    var fermeListes = function () {
      clearTimeout(minuteur);
      if (!enBandeau()) return;
      deplie();
      $("resultats-bandeau").hidden = true;
    };
    // Catégories dans leur état de départ : fermées dans le bandeau ; à gauche, celle de la page dépliée.
    // Site et Mon espace : le bloc de la page affichée est déplié, comme une catégorie. L'accueil compris :
    // Site est donc déplié à l'ouverture du site.
    var remetRubriques = function () {
      var ici = nav.querySelector(".rubrique.ici:not([data-cle='site']):not([data-cle='plus'])");
      deplie(!enBandeau() && ici ? ici.getAttribute("data-cle") : undefined);
      var courante = nav.querySelector('.pliable a[aria-current="page"]');
      if (courante && !enBandeau()) deplieBloc(courante.closest(".pliable").querySelector(".pli"));
      $("resultats-bandeau").hidden = true;
      // Téléphone : Référentiel et À propos restent dépliés (commun.css) ; leurs titres le disent.
      Array.prototype.forEach.call(nav.querySelectorAll("h2:not(.outil) .rubrique"), function (b) {
        var fixe = petit.matches || (enBandeau() && dansPlus(b));
        if (fixe) { b.setAttribute("aria-expanded", "true"); b.setAttribute("aria-disabled", "true"); }
        else b.removeAttribute("aria-disabled");
        b.tabIndex = enBandeau() && dansPlus(b) ? -1 : 0;
      });
    };
    replieMenu = function (etat, memorise) {
      document.body.classList.toggle("menu-replie", etat);
      remetRubriques();
      if (memorise) try { localStorage.setItem(CLE_REPLIE, etat ? "1" : "0"); } catch (e) {}
    };
    var large = window.matchMedia("(min-width: 1440px)");
    var placeChoisie = function () { try { return localStorage.getItem(CLE_REPLIE); } catch (e) { return null; } };
    // Le menu en haut est retiré (1.186.0) : toujours à gauche, et l'ancien choix gardé sur le poste est effacé.
    var enBandeauVoulu = function () { return false; };
    try { localStorage.removeItem(CLE_REPLIE); } catch (e) {}
    menuVoulu = enBandeauVoulu;
    poseMenu = function (etat) {
      if (document.body.classList.contains("menu-replie") === etat) return;
      vide(); replieMenu(etat, false); majRecherche();
    };
    replieMenu(enBandeauVoulu(), false);
    // Fenêtre élargie ou rétrécie : le menu suit, tant qu'aucune place n'a été choisie.
    if (large.addEventListener) large.addEventListener("change", function () {
      if (placeChoisie()) return;
      vide(); replieMenu(enBandeauVoulu(), false); majRecherche();
    });
    // Menu replié (1.187.0, façon Claude) : la barre de gauche disparaît, la page prend toute la largeur ;
    // un bouton en haut à gauche de la page la rouvre. Le choix est gardé sur le poste (avant.js le pose avant l'affichage).
    var CLE_FERME = "mini-outils-menu-ferme";
    var deplier = document.createElement("button");
    deplier.type = "button"; deplier.id = "deplier-menu"; deplier.setAttribute("aria-controls", "menu");
    deplier.title = "Ouvrir le menu"; deplier.setAttribute("aria-label", "Ouvrir le menu"); deplier.innerHTML = ICONE_REPLIER;
    document.body.appendChild(deplier);
    var fermeMenu = function (oui, memorise) {
      document.body.classList.toggle("menu-ferme", oui);
      boutonReplier.setAttribute("aria-expanded", String(!oui));
      if (memorise) try { if (oui) localStorage.setItem(CLE_FERME, "1"); else localStorage.removeItem(CLE_FERME); } catch (e) {}
      window.dispatchEvent(new Event("resize"));   // la page change de largeur : ce qui s'y mesure se recale
    };
    try { fermeMenu(localStorage.getItem(CLE_FERME) === "1", false); } catch (e) {}
    boutonReplier.addEventListener("click", function () { fermeMenu(true, true); deplier.focus(); });
    deplier.addEventListener("click", function () { fermeMenu(false, true); boutonReplier.focus(); });
    // Menu replié : la recherche passe dans la barre du haut (commun.css) ; sa liste se referme dès que le curseur la
    // quitte, ou d'un clic ailleurs, et revient avec lui.
    var ferme = function () { return document.body.classList.contains("menu-ferme") && !petit.matches; };
    nav.addEventListener("focusout", function (e) {
      if (ferme() && e.relatedTarget && !nav.contains(e.relatedTarget)) $("resultats-bandeau").hidden = true;
    });
    document.addEventListener("pointerdown", function (e) { if (ferme() && !nav.contains(e.target)) $("resultats-bandeau").hidden = true; });
    // Clic dans un cadre de la page (wiki, plan de comptes) : seul le départ du curseur s'y remarque.
    window.addEventListener("blur", function () { if (ferme() && document.activeElement && document.activeElement.tagName === "IFRAME") $("resultats-bandeau").hidden = true; });
    $("recherche-menu").addEventListener("focus", function () { if (ferme() && this.value.trim()) this.dispatchEvent(new Event("input")); });
    // Ctrl + Maj + S (Cmd + Maj + S sur Mac), comme dans Claude : ouvre ou replie le menu.
    document.addEventListener("keydown", function (e) {
      if (!(e.ctrlKey || e.metaKey) || !e.shiftKey || e.altKey || (e.key || "").toLowerCase() !== "s" || petit.matches) return;
      e.preventDefault(); fermeMenu(!document.body.classList.contains("menu-ferme"), true);
    });
    // Les accordéons ne mémorisent plus rien non plus.
    try { localStorage.removeItem("mini-outils-rubriques-repliees"); } catch (e) {}

    nav.addEventListener("click", function (e) {
      var t = e.target.closest(".pli");
      if (t && !enBandeau()) {
        var ouvre = t.getAttribute("aria-expanded") !== "true";
        deplie();
        if (ouvre) { deplieBloc(t); t.parentNode.scrollIntoView({ block: "nearest" }); }   // Réglages, en fin de liste : son contenu reste visible
        return;
      }
      var b = e.target.closest(".rubrique");
      if (!b || b.getAttribute("aria-disabled") === "true") return;
      var ouvrir = b.getAttribute("aria-expanded") !== "true";
      if (enBandeau()) {
        // Le survol vient d'ouvrir la liste : le clic qui suit ne la referme pas.
        if (ouvrir) ouvreListe(b); else if (Date.now() - ouverteA > 500) fermeListes();
        return;
      }
      if (ouvrir && !$("recherche-menu").value.trim()) { deplie(b.getAttribute("data-cle")); return; }
      b.setAttribute("aria-expanded", String(ouvrir));
      $("rubrique-" + b.getAttribute("data-cle")).hidden = !ouvrir;
    });
    // Bandeau : la souris ouvre les listes au survol et les referme peu après en être sortie. Une
    // recherche en cours garde ses résultats affichés : seul un clic ouvre alors une autre liste.
    var survole = function (e) { return e.pointerType === "mouse" && enBandeau(); };
    nav.addEventListener("pointerover", function (e) {
      if (!survole(e)) return;
      clearTimeout(minuteur);
      var b = e.target.closest(".rubrique");
      if (b && b.getAttribute("aria-disabled") !== "true" && $("resultats-bandeau").hidden) ouvreListe(b);
    });
    nav.addEventListener("pointerleave", function (e) {
      if (!survole(e)) return;
      clearTimeout(minuteur);
      minuteur = setTimeout(function () {
        if ($("resultats-bandeau").hidden) fermeListes();
      }, 280);
    });
    boutonPile.addEventListener("click", function () {
      var etat = !nav.classList.contains("pile-ouverte");
      fermeListes();
      montrePile(etat);
    });
    // Pile ancrée sur la page précédente : elle reste ouverte sur celle-ci.
    try { if (sessionStorage.getItem(CLE_PILE_ANCREE) && !boutonPile.hidden) montrePile(true); } catch (e) {}
    // Un clic ailleurs, le focus parti dans la page ou Échap referment la liste ouverte.
    document.addEventListener("pointerdown", function (e) { if (!nav.contains(e.target) && !e.target.closest("dialog")) fermeListes(); });
    nav.addEventListener("focusout", function (e) { if (e.relatedTarget && !nav.contains(e.relatedTarget) && !e.relatedTarget.closest("dialog")) fermeListes(); });
    nav.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("pile-ouverte") && !nav.querySelector(".rubrique[aria-expanded='true']:not([aria-disabled='true'])")) {
        var bp = $("pile-bandeau"); if (bp) bp.click(); if (bp) bp.focus(); return;
      }
      if (e.key !== "Escape" || !enBandeau() || e.target === champ) return;
      var b = nav.querySelector(".rubrique[aria-expanded='true']:not([aria-disabled='true'])");
      fermeListes();
      if (b) b.focus();
    });

    // Recherche du menu : elle liste les entrées à la frappe, toutes catégories confondues, la plus
    // probable en tête (rangRecherche : nom qui commence par le mot, nom, mots-clés, catégorie).
    // Chaque mot saisi doit se retrouver dans le nom de la page, dans celui de sa catégorie
    // ou dans ses mots-clés (sigles, comptes : « IK », « 408 »), sans tenir compte des accents ni des majuscules. Vider le champ
    // remet le menu comme il était. Entrée ouvre le premier résultat, Échap vide le champ.
    var champ = $("recherche-menu"), noteEntree = $("menu-entree");
    var simple = function (t) { return t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); };
    var correspond = function (mots, texte) { return mots.every(function (m) { return contientMot(texte, m); }); };
    // Outil masqué en mode cabinet ou sans compte : jamais dans les résultats.
    var cachee = function (a) { return estCabinet() && a.classList.contains("hors-cabinet") || sansCompte() && a.classList.contains("reserve-compte"); };
    // Bandeau : les catégories ne bougent pas, les entrées trouvées sont recopiées sous le champ.
    // Annonce discrète pour les lecteurs d'écran (nombre de résultats).
    var zoneAnnonce = document.createElement("span");
    zoneAnnonce.className = "sr-only";
    zoneAnnonce.setAttribute("role", "status");
    nav.appendChild(zoneAnnonce);
    var annonce = function (t) { zoneAnnonce.textContent = t; };
    // Deux groupes suivent les outils trouvés : les enregistrements de « Mes dossiers », puis les commandes de
    // l'outil ouvert (les lignes de sa barre d'actions, « Vider » ou « Exporter »).
    var ligneResultat = function (e, trace, titre, sous) {
      e.className = "entree entree-trouvee";
      e.innerHTML = '<span class="num">' + icone(trace, 14) + '</span><span class="lib"><span class="nom-trouve"></span><small></small></span>';
      e.querySelector(".nom-trouve").textContent = titre;
      e.querySelector("small").textContent = sous || "";
      e.title = titre + (sous ? " — " + sous : "");
      return e;
    };
    var groupeResultats = function (zone, titre, lignes) {
      if (!lignes.length) return;
      var g = document.createElement("div"), t = document.createElement("span");
      g.className = "sous-menu";
      g.setAttribute("role", "group");
      g.setAttribute("aria-label", titre);
      t.className = "sous-menu-titre";
      t.textContent = titre;
      t.setAttribute("aria-hidden", "true");
      g.appendChild(t);
      lignes.forEach(function (l) { g.appendChild(l); });
      zone.appendChild(g);
    };
    var commandes = function (mots, toutes) {
      var l = [];
      if (!toutes && mots.join("").length < 2) return l;
      Array.prototype.forEach.call(document.querySelectorAll("#barreActions .ba-barre button[aria-controls]"), function (onglet) {
        if (onglet.disabled) return;
        if (onglet.actualise) onglet.actualise();
        Array.prototype.forEach.call(document.querySelectorAll("#" + onglet.getAttribute("aria-controls") + " .ba-ligne"), function (ligne) {
          var titre = ligne.querySelector("strong").textContent;
          if (ligne.disabled || ligne.hidden || cachee(ligne) || !correspond(mots, simple(titre + " " + onglet.textContent))) return;
          l.push({ titre: titre, sous: ligne.querySelector("small").textContent, onglet: onglet.textContent.trim(), faire: function () { parCommande = true; ligne.click(); parCommande = false; } });
        });
      });
      return l;
    };
    // Outils et pages trouvés, le plus probable en tête.
    var entreesTrouvees = function (mots) {
      var trouves = [];
      rubriquesSeules().forEach(function (b) {
        var titre = simple(b.textContent);
        Array.prototype.forEach.call($("rubrique-" + b.getAttribute("data-cle")).querySelectorAll(".entree"), function (a) {
          var nom = simple(a.querySelector(".lib").textContent), cles = simple(a.getAttribute("data-mots") || "");
          var fiche = /^wiki\.html#(.+)$/.exec(a.getAttribute("href") || "");
          if (fiche && fichesWiki.some(function (f) { return f.page === fiche[1]; })) return;   // déjà dans le groupe « Wiki »
          if (cachee(a) || a.id === "entree-installer" || !correspond(mots, titre + " " + nom + " " + cles)) return;
          trouves.push({ entree: a, rang: rangRecherche(mots, nom, cles), ordre: trouves.length });
        });
      });
      return trouves.sort(function (x, y) { return x.rang - y.rang || x.ordre - y.ordre; });
    };
    var resultats = function (mots) {
      var zone = $("resultats-bandeau");
      fermeListes();
      zone.hidden = true;
      zone.textContent = "";
      nav.classList.toggle("en-recherche", !!mots.length);
      if (!mots.length) return;
      entreesTrouvees(mots).forEach(function (t) {
        var copie = t.entree.cloneNode(true);
        copie.removeAttribute("id");
        marqueWiki(copie, copie.getAttribute("href"));
        zone.appendChild(copie);
      });
      groupeResultats(zone, "Wiki", chercheWiki(mots, 6).map(function (f) {
        var a = document.createElement("a");
        a.href = f.adresse;
        return ligneResultat(a, "livre", f.titre, f.sous);
      }));
      groupeResultats(zone, "Mes dossiers", chercheFiches(mots, 8).map(function (f) {
        var a = document.createElement("a");
        a.href = f.adresse;
        return ligneResultat(a, "dossier", f.titre, f.sous);
      }));
      groupeResultats(zone, "Dans cet outil", commandes(mots).map(function (c) {
        var b = document.createElement("button");
        b.type = "button";
        b.addEventListener("click", function () { vide(); champ.blur(); bascule(false); c.faire(); });
        return ligneResultat(b, "commande", c.titre, c.sous);
      }));
      if (!zone.firstChild) {
        var rien = $("menu-aucun").cloneNode(true);
        rien.removeAttribute("id");
        rien.hidden = false;
        zone.appendChild(rien);
      }
      zone.hidden = false;
      astuce(zone);
      var n = zone.querySelectorAll(".entree").length;
      annonce(n ? n + (n > 1 ? " résultats" : " résultat") : "Aucun résultat");
      // Sous le champ, comme les listes des catégories sous leur titre : bord gauche aligné sur le
      // champ, au moins aussi large que lui, sans sortir du bandeau à droite.
      if (!enBandeau()) return;
      var r = champ.getBoundingClientRect(), n = nav.getBoundingClientRect();
      zone.style.setProperty("--l", Math.max(290, r.width) + "px");
      zone.style.setProperty("--x", Math.max(8, Math.min(r.left - n.left, nav.clientWidth - zone.offsetWidth - 8)) + "px");
    };
    var premierResultat = function () { return nav.querySelector("#resultats-bandeau .entree"); };
    var filtre = function () { resultats(simple(champ.value).split(/\s+/).filter(Boolean)); };
    // Note sous les résultats (menu de gauche) : la touche Entrée ouvre le premier, dont le nom est rappelé.
    var astuce = function (zone) {
      var note = noteEntree, premier = premierResultat();
      note.hidden = !premier || enBandeau();
      note.textContent = "";
      if (note.hidden) return;
      var touche = document.createElement("kbd"), nom = document.createElement("strong");
      touche.textContent = "Entrée ↵";
      nom.textContent = (premier.querySelector(".nom-trouve") || premier.querySelector(".lib")).textContent.trim();
      note.append("Appuyez sur ", touche, premier.tagName === "BUTTON" ? " pour lancer « " : " pour ouvrir « ", nom, " », le premier résultat.");
      zone.appendChild(note);
    };
    // La croix crème au bout du champ n'apparaît que s'il y a du texte ; elle vide le champ
    // comme Échap et y laisse le curseur.
    var effacer = $("effacer-recherche");
    var croix = function () { effacer.hidden = !champ.value; };
    var vide = function () { champ.value = ""; filtre(); croix(); };
    champ.addEventListener("input", function () { filtre(); croix(); });
    // Liste refermée entre-temps (menu replié, clic ailleurs) : l'arrivée des dossiers ne la rouvre pas.
    champ.addEventListener("focus", function () {
      var relit = function () { if (champ.value && !$("resultats-bandeau").hidden) filtre(); };
      chargeFiches(relit);
      if (petit.matches) chargeWiki(relit);
    });
    champ.addEventListener("focus", function () { if (enBandeau()) filtre(); });   // bandeau : retrouve les résultats refermés
    effacer.addEventListener("click", function () { vide(); champ.focus(); });
    champ.addEventListener("keydown", function (e) {
      // Échap vide d'abord le champ ; champ déjà vide, il le quitte (le curseur en sort).
      if (e.key === "Escape") {
        if (champ.value) { vide(); e.stopPropagation(); }
        else champ.blur();
      }
      if (e.key === "Enter") {
        var premier = premierResultat();
        if (premier && champ.value.trim()) premier.click();
      }
      // Bandeau : Tab ou flèche bas mène droit aux résultats, sans traverser les catégories et la pile.
      if (!$("resultats-bandeau").hidden && ((e.key === "Tab" && !e.shiftKey && enBandeau()) || e.key === "ArrowDown")) {
        var p1 = premierResultat();
        if (p1) { e.preventDefault(); p1.focus(); }
      }
    });
    // Dans les résultats du bandeau : flèches haut et bas ; au-dessus du premier, retour au champ.
    $("resultats-bandeau").addEventListener("keydown", function (e) {
      var liens = Array.prototype.slice.call(this.querySelectorAll(".entree")), i = liens.indexOf(document.activeElement);
      if (i < 0) return;
      if (e.key === "ArrowDown" && liens[i + 1]) { e.preventDefault(); liens[i + 1].focus(); }
      else if (e.key === "ArrowUp" || (e.key === "Tab" && e.shiftKey && i === 0)) {
        e.preventDefault();
        (liens[i - 1] && e.key === "ArrowUp" ? liens[i - 1] : champ).focus();
      } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); champ.focus(); vide(); }
    });

    // Flèches dans le menu, hors du champ de recherche. Bandeau : gauche et droite d'une catégorie à
    // l'autre, bas pour entrer dans sa liste. À gauche : haut et bas d'une ligne visible à l'autre,
    // droite pour déplier une catégorie, gauche pour la replier.
    var visibles = function (selecteur, dans) {
      return Array.prototype.filter.call((dans || nav).querySelectorAll(selecteur), function (x) { return x.offsetParent && x.getAttribute("tabindex") !== "-1"; });
    };
    nav.addEventListener("keydown", function (e) {
      if (petit.matches || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !/^Arrow/.test(e.key)) return;
      var ici = e.target.closest(".rubrique, .pli, .entree");
      if (!ici || ici.closest("#resultats-bandeau")) return;
      var va = function (x) { if (x) { e.preventDefault(); x.focus(); } };
      var titre = ici.matches(".rubrique, .pli"), pas = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1, l;
      if (enBandeau()) {
        l = visibles(".rubrique").filter(function (b) { return !dansPlus(b); });
        if (/Left|Right/.test(e.key)) {
          var b = titre ? ici : nav.querySelector(".rubrique[aria-expanded='true']:not([aria-disabled='true'])"), suivant = l[(l.indexOf(b) + pas + l.length) % l.length];
          va(suivant);
          if (!titre && suivant) { ouvreListe(suivant); va(visibles(".entree", $("rubrique-" + suivant.getAttribute("data-cle")))[0]); }
        } else if (titre) {
          if (pas > 0) { ouvreListe(ici); va(visibles(".entree", $("rubrique-" + ici.getAttribute("data-cle")))[0]); }
        } else {
          var liste = ici.closest("#rubrique-plus") || ici.closest(".groupe"), e2 = visibles(".entree", liste), i = e2.indexOf(ici) + pas;
          va(i < 0 ? nav.querySelector('.rubrique[aria-controls="' + liste.id + '"]') : e2[Math.min(i, e2.length - 1)]);
        }
        return;
      }
      if (/Left|Right/.test(e.key)) {
        var bloc = ici.closest(".pliable");
        var cible = titre ? ici : bloc ? bloc.querySelector(".pli") : ici.closest(".groupe") && nav.querySelector('.rubrique[aria-controls="' + ici.closest(".groupe").id + '"]');
        if (!cible || !cible.offsetParent) return;
        if (titre && (ici.getAttribute("aria-expanded") === "true") !== (pas > 0)) { e.preventDefault(); ici.click(); }
        else if (!titre && pas < 0) va(cible);
        return;
      }
      l = visibles(".defile .rubrique, .defile .pli, .defile .entree");
      va(l[l.indexOf(ici) + pas]);
    });

    var ouvrir = $("ouvrir"), fond = $("fond"), fermer = $("fermer-menu");
    if (ouvrir) ouvrir.innerHTML = ICONE_MENU;
    // Le volet ouvert, la croix prend le focus ; refermé, le focus revient au bouton de la barre.
    // Petit écran : le volet fermé sort de la tabulation ; ouvert, c'est la page dessous qui en sort.
    var inertes = function () {
      var ouvert = document.body.classList.contains("menu-ouvert");
      nav.inert = petit.matches && !ouvert;
      if ($("contenu")) $("contenu").inert = petit.matches && ouvert;
    };
    var bascule = function (etat) {
      var etait = document.body.classList.contains("menu-ouvert");
      document.body.classList.toggle("menu-ouvert", etat);
      inertes();
      if (ouvrir) ouvrir.setAttribute("aria-expanded", String(etat));
      if (etat === etait || !ouvrir || !ouvrir.offsetParent) return;
      if (etat) fermer.focus(); else ouvrir.focus();
    };
    fermer.addEventListener("click", function () { bascule(false); });
    // Sur ordinateur, l'invite dessinée (.invite-recherche) couvre ce texte tant que le curseur n'est pas dans le champ.
    var majRecherche = function () {
      champ.placeholder = !petit.matches && enBandeau() ? "Chercher" : "Chercher un outil";
    };
    majRecherche();
    inertes();
    if (petit.addEventListener) petit.addEventListener("change", function () { vide(); remetRubriques(); majRecherche(); inertes(); });
    if (ouvrir) ouvrir.addEventListener("click", function () { bascule(!document.body.classList.contains("menu-ouvert")); });
    if (fond) fond.addEventListener("click", function () { bascule(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") bascule(false); });
    // ---------- Recherche au centre de l'écran (1.271.0, ordinateur) ----------
    // « / » ou Ctrl+K (⌘K) l'ouvre ; un clic ou une lettre dans le champ du menu aussi. Le curseur reste dans le champ, les flèches
    // déplacent la ligne choisie. À vide : quatre enregistrements récents et les commandes de l'outil. Ensuite : les clients, les outils,
    // les enregistrements, les commandes ; une commande nommée par ce qui est tapé (« pdf », « vider ») passe avant les outils.
    var palette = null, lignesPalette = [], choisie = 0;
    var reglages = function () {
      var l = [["Apparence sombre", "sombre", "theme nuit"], ["Apparence claire", "clair", "theme jour"], ["Apparence automatique", "", "theme systeme"]].map(function (x) {
        return { titre: x[0], sous: "Réglages", mots: x[2], faire: function () { var b = document.querySelector('.choix-apparence button[data-apparence="' + x[1] + '"]'); if (b) b.click(); } };
      });
      var ferme = document.body.classList.contains("menu-ferme"), bouton = ferme ? $("deplier-menu") : boutonReplier;
      if (bouton && !document.body.classList.contains("menu-replie")) l.push({ titre: ferme ? "Ouvrir le menu" : "Replier le menu", sous: "Menu de gauche", mots: "replier deplier", faire: function () { bouton.click(); } });
      return l;
    };
    var ouvreClientTrouve = function (nom) {
      if (outilPage()) { demandeDossiers(function () { window.MiniDossiers.ouvreClient(nom); }); return; }
      demandeDossiers(function () { window.MiniDossiers.choisitClient(nom); try { sessionStorage.setItem("fil-ariane-dossier-vu", nom); } catch (e) {} location.href = "dossiers.html"; });
    };
    var cherchePalette = function (texte) {
      var mots = simple(texte).split(/\s+/).filter(Boolean), tape = mots.join(" "), l = [];
      var ajouteLignes = function (groupe, trace, liste) { liste.forEach(function (x) { l.push(Object.assign({ groupe: groupe, trace: trace }, x)); }); };
      var fiche = function (f) { return { titre: f.dossier + (f.libelle ? " — " + f.libelle : ""), sous: f.outil, lien: f.adresse }; };
      if (!mots.length) {
        if (localStorage.getItem("fil-ariane-recents-masques") !== "1") ajouteLignes("Récents", "dossier", (compteConnecte() ? fichesPoste : []).slice(0, 4).map(fiche));
        ajouteLignes("Dans cet outil", "commande", commandes([], true).filter(function (c) { return c.onglet !== "PDF" || /^Justificatif/.test(c.titre); }));
        return l;
      }
      var clients = [], deja = {};
      fichesPoste.forEach(function (f) { if (f.client && compteConnecte()) { if (deja[f.client]) deja[f.client].n++; else clients.push(deja[f.client] = { titre: f.client, n: 1 }); } });
      clients = clients.map(function (c, k) { return { c: c, k: k, rang: rangRecherche(mots, simple(c.titre), "") }; }).filter(function (x) { return x.rang < (tape.length > 2 ? 4 : 3); })
        .sort(function (x, y) { return x.rang - y.rang || x.k - y.k; }).slice(0, 4);
      ajouteLignes("Clients", "dossier", clients.map(function (x) { return { titre: x.c.titre, sous: x.c.n + (x.c.n > 1 ? " enregistrements" : " enregistrement"), faire: function () { ouvreClientTrouve(x.c.titre); } }; }));
      var cmd = commandes(mots).concat(tape.length < 2 ? [] : reglages().filter(function (c) { return correspond(mots, simple(c.titre + " " + c.mots)); }));
      var nommee = function (c) { return simple(c.titre).indexOf(tape) === 0 || simple(c.onglet || "") === tape; };
      ajouteLignes("Commandes", "commande", cmd.filter(nommee));
      // Le wiki passe devant les outils quand une fiche répond mieux qu'eux (« soci » : Sociétés civiles immobilières).
      var outilsTrouves = entreesTrouvees(mots), wiki = chercheWiki(mots, 6), ajouteWiki = function () {
        ajouteLignes("Wiki", "livre", wiki.map(function (f) { return { titre: f.titre, sous: f.sous, lien: f.adresse }; }));
      }, wikiDevant = wiki.length && (!outilsTrouves.length || wiki[0].rang < outilsTrouves[0].rang);
      if (wikiDevant) ajouteWiki();
      ajouteLignes("Outils et pages", "tableau", outilsTrouves.slice(0, 7).map(function (t) {
        var g = t.entree.closest(".groupe"), r = g && nav.querySelector('.rubrique[aria-controls="' + g.id + '"]');
        return { titre: t.entree.querySelector(".lib").textContent.trim(), sous: r ? r.textContent.trim() : "", lien: t.entree.getAttribute("href") || "", cible: t.entree.getAttribute("target"), faire: function () { t.entree.click(); } };
      }));
      if (!wikiDevant) ajouteWiki();
      ajouteLignes("Enregistrements", "dossier", chercheFiches(mots, 6).map(fiche));
      ajouteLignes("Autres commandes", "commande", cmd.filter(function (c) { return !nommee(c); }));
      return l;
    };
    var peintPalette = function (garde) {
      var c = palette.querySelector("input"), z = $("palette-liste"), groupe = "";
      lignesPalette = cherchePalette(c.value);
      choisie = garde ? Math.max(0, Math.min(choisie, lignesPalette.length - 1)) : 0;
      z.textContent = "";
      lignesPalette.forEach(function (x, i) {
        if (x.groupe !== groupe) { groupe = x.groupe; var h = document.createElement("div"); h.className = "palette-titre"; h.setAttribute("role", "presentation"); h.textContent = groupe; z.appendChild(h); }
        // Un vrai lien : clic du milieu et Ctrl+clic ouvrent un nouvel onglet.
        var o = document.createElement(x.lien ? "a" : "div");
        o.id = "palette-" + i; o.className = "palette-ligne"; o.tabIndex = -1; o.setAttribute("role", "option");
        if (x.lien) { o.href = x.lien; if (x.cible) { o.target = x.cible; o.rel = "noopener"; } }
        o.innerHTML = icone(x.trace, 16) + "<span></span><small></small>";
        o.querySelector("span").textContent = touches(x.titre); o.querySelector("small").textContent = x.sous || ""; o.title = x.titre + (x.sous ? " — " + x.sous : "");
        o.addEventListener("click", function (e) { if (x.lien && (e.ctrlKey || e.metaKey || e.shiftKey)) return; if (!x.lien || !x.cible) e.preventDefault(); lancePalette(i, !!x.cible); });
        o.addEventListener("pointermove", function () { if (choisie !== i) { choisie = i; marquePalette(); } });
        z.appendChild(o);
      });
      if (!lignesPalette.length) { var p = document.createElement("p"); p.className = "palette-rien"; p.textContent = c.value.trim() ? "Aucun résultat. Essayez un nom de client, un outil ou un compte." : "Tapez un nom d'outil, un compte ou un thème."; z.appendChild(p); }
      palette.querySelector("[role=status]").textContent = c.value.trim() ? lignesPalette.length + (lignesPalette.length > 1 ? " résultats" : " résultat") : "";
      marquePalette(true);
    };
    var marquePalette = function (montre) {
      var c = palette.querySelector("input");
      c.removeAttribute("aria-activedescendant");
      Array.prototype.forEach.call(palette.querySelectorAll("[role=option]"), function (o, i) {
        o.setAttribute("aria-selected", String(i === choisie));
        if (i === choisie) { c.setAttribute("aria-activedescendant", o.id); if (montre) o.scrollIntoView({ block: "nearest" }); }
      });
      if (montre && !choisie) $("palette-liste").scrollTop = 0;
    };
    var lancePalette = function (i, dejaSuivi) {
      var x = lignesPalette[i];
      if (!x) return;
      palette.close();
      if (dejaSuivi) return;
      if (x.lien && !x.faire) location.href = x.lien; else x.faire();
    };
    var versPalette = function (texte) {
      if (!palette) {
        palette = document.createElement("dialog");
        palette.id = "palette"; palette.setAttribute("aria-label", "Chercher");
        palette.innerHTML = '<input type="text" role="combobox" aria-expanded="true" aria-controls="palette-liste" aria-autocomplete="list" aria-label="Chercher un client, un outil ou une commande" autocomplete="off" spellcheck="false">' +
          '<div role="listbox" id="palette-liste" aria-label="Résultats"></div><p><kbd>↑</kbd><kbd>↓</kbd> choisir <kbd>↵</kbd> ouvrir <kbd>Échap</kbd> fermer</p><span class="sr-only" role="status"></span>';
        document.body.appendChild(palette);
        palette.querySelector("input").addEventListener("input", function () { peintPalette(); });
        palette.addEventListener("keydown", function (e) {
          var n = lignesPalette.length;
          if (e.isComposing) return;
          if (/^Arrow(Up|Down)$/.test(e.key) && n) { e.preventDefault(); choisie = (choisie + (e.key === "ArrowDown" ? 1 : n - 1)) % n; marquePalette(true); }
          else if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); var o = $("palette-" + choisie); if (o && (e.ctrlKey || e.metaKey) && o.href) { palette.close(); window.open(o.href, "_blank", "noopener"); } else lancePalette(choisie); }
          else if (e.key === "Tab") e.preventDefault();
          else if (e.key === "Escape") e.stopPropagation();
        });
        palette.addEventListener("click", function (e) { if (e.target === palette) palette.close(); });
      }
      var c = palette.querySelector("input");
      c.placeholder = compteConnecte() ? accesWiki() ? "Client, outil, commande ou fiche du wiki" : "Client, outil ou commande" : "Outil ou commande";
      c.value = texte || "";
      if (!palette.open) palette.showModal();
      c.focus(); c.setSelectionRange(c.value.length, c.value.length);
      peintPalette();
      var relit = function () { if (palette.open) peintPalette(true); };
      chargeFiches(relit); chargeWiki(relit);
    };
    // Ordinateur : le champ du menu ouvre cette fenêtre. Sur téléphone, il garde ses résultats sous lui.
    champ.addEventListener("click", function () { if (!petit.matches) versPalette(champ.value); });
    champ.addEventListener("input", function () { if (!petit.matches && champ.value) { var t = champ.value; vide(); versPalette(t); } });

    // « / », ou Ctrl+K (Cmd+K sur Mac), place le curseur dans la recherche du menu, en ouvrant le
    // menu sur petit écran ; le texte déjà tapé est sélectionné pour être remplacé. Ctrl+F
    // reste la recherche dans la page du navigateur, utile sur les pages longues.
    var versRecherche = function (e) {
      e.preventDefault();
      if (!petit.matches) {
        if (palette && palette.open) palette.close(); else if (!document.querySelector("dialog[open]")) versPalette("");
        return;
      }
      bascule(true);
      champ.focus({ preventScroll: true });
      champ.select();
    };
    document.addEventListener("keydown", function (e) {
      var touche = (e.key || "").toLowerCase();
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (touche === "k" || e.code === "KeyK")) versRecherche(e);
    }, true);
    // « / » ne vaut raccourci que hors saisie et hors fenêtre ouverte. Majuscule admise : sur un clavier français, « / »
    // se tape Maj + « : ». Écouté sur window, après la page : une touche qu'elle a déjà traitée n'est pas reprise.
    window.addEventListener("keydown", function (e) {
      if (e.key !== "/" || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || barreObliquePrise()) return;
      var c = e.target;
      if (c && (c.isContentEditable || /^(TEXTAREA|SELECT)$/.test(c.tagName) || (c.tagName === "INPUT" && !/^(checkbox|radio|button|submit|reset|file|range)$/.test(c.type)))) return;
      if (document.querySelector("dialog[open]")) return;
      versRecherche(e);
    });
  }

  // Écriture d'un montant ramenée à « -1234,56 » : point des milliers (« 12.000 », « 1.250,00 »),
  // négatif entre parenthèses, avec le signe à la fin ou le signe typographique, € ou EUR. Deux
  // cellules collées ensemble (tabulation ou retour de ligne entre deux montants) ne sont jamais réunies :
  // la valeur est rendue telle quelle, donc refusée.
  function ecritureMontant(txt) {
    var brut = String(txt).trim();
    if (/[\t\r\n]/.test(brut)) return "illisible";
    var s = brut.replace(/[\s\u00a0\u202f€]/g, "").replace(/^EUR|EUR$/i, "").replace(/[\u2212\u2013]/g, "-");
    var p = /^\(([\d.,]+)\)$/.exec(s), m = /^([\d.,]+)-$/.exec(s);
    if (p) s = "-" + p[1]; else if (m) s = "-" + m[1];
    // Trois chiffres après chaque point : des milliers. « 0.125 » reste un nombre décimal.
    if (/^-?[1-9]\d{0,2}(\.\d{3})+(,\d*)?$/.test(s)) s = s.replace(/\./g, "");
    return s;
  }
  // Montant saisi « 1 234,56 » -> centimes (entier). Vide -> 0. Invalide -> NaN.
  function centimes(txt) { return centiemes(ecritureMontant(txt)); }
  // Taux, quote-part, coefficient ou surface -> centièmes (« 4,125 % » -> 413). Le point y est toujours
  // la virgule décimale : « 4.125 » vaut 4,125 et non 4 125. À employer pour tout ce qui n'est pas en euros.
  // Arrondi sur les chiffres saisis, le demi-centime à l'écart de zéro : 1,005 × 100 vaudrait
  // 100,4999… en virgule flottante.
  function centiemes(txt) {
    var s = String(txt).replace(/[\s  €%]/g, "").replace(",", ".");
    if (s === "") return 0;
    if (!/^-?\d*\.?\d*$/.test(s) || s === "." || s === "-" || s === "-.") return NaN;
    var p = s.replace("-", "").split("."), dec = (p[1] || "") + "000";
    var n = +(p[0] || 0) * 100 + +dec.slice(0, 2) + (dec.charAt(2) >= "5" ? 1 : 0);
    return s.charAt(0) === "-" && n ? -n : n;
  }
  function deux(n) { return (n < 10 ? "0" : "") + n; }
  // Motifs précis d'une ligne collée refusée : on cite la valeur fautive et, si on la devine,
  // la correction (« Ligne 12 ignorée : le crédit « 1.250,00 » n'est pas un nombre … »).
  function cite(v) { v = String(v == null ? "" : v).trim(); return "« " + (v.length > 24 ? v.slice(0, 23) + "…" : v) + " »"; }
  function refusMontant(nom, v) {
    v = String(v == null ? "" : v).trim();
    var motif = nom + " " + cite(v) + " n'est pas un nombre";
    if (/^-?\d{1,3}(,\d{3})+\.\d+$/.test(v.replace(/\s/g, ""))) return motif + " (écrivez la décimale avec une virgule)";
    if (/[a-z]/i.test(v) && /\d/.test(v)) return motif + " (lettre mêlée aux chiffres)";
    return motif;
  }
  function refusMontants(debit, credit) {
    var d = isNaN(centimes(debit == null ? "" : debit)), c = isNaN(centimes(credit == null ? "" : credit));
    if (d && c) return "le débit " + cite(debit) + " et le crédit " + cite(credit) + " ne sont pas des nombres";
    return d ? refusMontant("le débit", debit) : c ? refusMontant("le crédit", credit) : "";
  }
  function refusDate(v) {
    v = String(v == null ? "" : v).trim();
    if (!v) return "date vide";
    var m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/.exec(v) || /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    if (m) {
      var j = +(m[1].length === 4 ? m[3] : m[1]), mo = +m[2];
      if (mo < 1 || mo > 12) return "la date " + cite(v) + " n'existe pas (mois " + mo + ")";
      if (m[1].length !== 4 && m[3].length !== 4) return "la date " + cite(v) + " doit avoir une année sur quatre chiffres (JJ/MM/AAAA)";
      if (+(m[1].length === 4 ? m[1] : m[3]) < 1900) return "l'année de la date " + cite(v) + " est antérieure à 1900";
      return "la date " + cite(v) + " n'existe pas";
    }
    return "date illisible " + cite(v) + " (attendue sous la forme JJ/MM/AAAA)";
  }
  function refusColonnes(n, attendu) {
    return n + " colonne" + (n > 1 ? "s" : "") + " au lieu de " + attendu +
      (n <= 1 ? " : les colonnes doivent être séparées par des tabulations, comme dans une copie depuis un tableur" : "");
  }
  // ---------- Collage d'un compte : ligne de titres, ou question sur les colonnes ----------
  // Ligne de titres d'un compte collé : une case « Date », et une case « Débit » ou « Crédit » (ou « Date » en tête).
  function nomColonne(t) { return String(t == null ? "" : t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z ]/g, "").trim(); }
  function estTitres(c) {
    var noms = c.map(nomColonne);
    if (c.some(function (x) { return lireDate(String(x || "").trim()); })) return false;
    return /^date\b/.test(noms[0] || "") || (noms.some(function (n) { return /^date\b/.test(n); }) && noms.some(function (n) { return /^(montant )?(au )?(debit|credit)s?\b/.test(n); }));
  }
  var COLONNES = { date: "Date", journal: "Journal", compte: "Compte", piece: "Pièce", facture: "Facture", libelle: "Libellé", debit: "Débit", credit: "Crédit", montant: "Montant", lettrage: "Lettrage" };
  // Collage sans ligne de titres : la place du débit et du crédit n'est jamais devinée. La page ne calcule rien, et un
  // cadre sous la zone de collage demande le rôle de chaque colonne ; la réponse s'écrit en ligne de titres au-dessus
  // du collage, que l'outil lit alors comme n'importe quelle copie avec titres.
  // colonnes : celles que l'outil sait lire. requises : celles sans lesquelles il ne peut rien faire, en plus de la date.
  // reglages, facultatif : { sep: séparateur, force: la page a déjà constaté que les titres manquent ou ne sont pas compris }.
  // Une colonne « montant » (signé : − sortie, + entrée) peut remplacer le débit et le crédit si l'outil sait la lire.
  // Renvoie "" si le collage est lisible (ou vide), sinon le motif de blocage à afficher.
  function titresCollage(champ, colonnes, requises, reglages) {
    var sep = reglages && reglages.sep || "\t", signe = colonnes.indexOf("montant") !== -1;
    var rangees = champ.value.split(/\r?\n/).map(function (l) { return l.split(sep).map(function (x) { return x.trim(); }); });
    var pleines = rangees.filter(function (c) { return c.join(""); });
    var estDate = function (x) { return !!lireDate(x || "") || /^\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2}$/.test(x || ""); };
    var datee = function (c) { return c.some(estDate); };
    var iTitres = reglages && reglages.force ? -1 : pleines.findIndex(estTitres), iDate = pleines.findIndex(datee);
    var cadre = document.getElementById("colonnes-" + champ.id);
    var ferme = function () { if (cadre) cadre.remove(); };
    if (!pleines.length || (iTitres !== -1 && (iDate === -1 || iTitres < iDate))) { ferme(); return ""; }
    var lignes = pleines.filter(datee), large = lignes.reduce(function (n, c) { return Math.max(n, c.length); }, 0);
    if (large < 3) { ferme(); return "Aucune ligne lue : il faut une date par ligne (JJ/MM/AAAA) et des colonnes séparées par des tabulations, comme dans une copie depuis ACDCompta, Sage Génération Experts ou Excel."; }
    var signature = champ.value;
    if (!cadre || cadre.collage !== signature) {
      var garde = cadre && cadre.large === large ? cadre.roles : null;
      ferme();
      cadre = document.createElement("div");
      cadre.id = "colonnes-" + champ.id;
      cadre.className = "colonnes-collage";
      cadre.setAttribute("role", "group");
      cadre.setAttribute("aria-labelledby", cadre.id + "-titre");
      cadre.collage = signature; cadre.large = large;
      // Seule la date est reconnue d'office : une colonne remplie de dates ne se confond avec aucune autre.
      var roles = cadre.roles = garde || [];
      if (!garde) for (var k = 0; k < large; k++) roles.push(roles.indexOf("date") === -1 && lignes.every(function (c) { return estDate(c[k]); }) ? "date" : "");
      cadre.innerHTML = '<p class="colonnes-titre" id="' + cadre.id + '-titre">' + (signe ? "Quelle colonne porte les montants ?" : "Quelle colonne est le débit, laquelle est le crédit ?") + "</p>" +
        "<p>" + (signe ? "L'outil ne reconnaît pas les titres de votre collage. Indiquez le débit et le crédit, ou « Montant » pour une seule colonne signée (− sortie, + entrée)." : "Votre collage n'a pas de ligne de titres.") + " Rien n'est calculé tant que ces colonnes ne sont pas indiquées. Laissez « Ne pas lire » sur les autres, par exemple un solde.</p>" +
        '<ul class="colonnes-liste"></ul>' +
        '<p class="colonnes-erreur" role="alert"></p><button type="button" class="btn">Utiliser ces colonnes</button>';
      var liste = cadre.querySelector("ul"), erreur = cadre.querySelector(".colonnes-erreur"), choix = [], averti = "";
      for (var n = 0; n < large; n++) (function (n) {
        var li = document.createElement("li"), s = document.createElement("select"), vu = document.createElement("span"), vues = [];
        // Aperçu : les trois premiers contenus différents de la colonne.
        lignes.forEach(function (c) { if (c[n] && vues.length < 3 && vues.indexOf(c[n]) === -1) vues.push(c[n]); });
        vu.textContent = vues.length ? vues.join(" · ") : "(vide)";
        vu.title = vu.textContent;
        s.setAttribute("aria-label", "Rôle de la colonne " + (n + 1) + " (" + vues.join(", ").slice(0, 60) + ")");
        s.setAttribute("data-colonne", n + 1);
        s.setAttribute("data-natif", "");   // liste courte, sans recherche
        [""].concat(colonnes).forEach(function (r) { var o = document.createElement("option"); o.value = r; o.textContent = r ? COLONNES[r] : "Ne pas lire"; s.appendChild(o); });
        s.value = roles[n];
        // Le choix ne touche pas au calcul : il n'est pas transmis à la page. Un rôle ne sert qu'une fois.
        ["input", "change"].forEach(function (t) { s.addEventListener(t, function (e) {
          e.stopPropagation(); averti = ""; erreur.textContent = "";
          choix.forEach(function (x, j) { if (j !== n && s.value && x.value === s.value) { x.value = ""; roles[j] = ""; } });
          roles[n] = s.value;
        }); });
        choix.push(s); li.appendChild(vu); li.appendChild(s); liste.appendChild(li);
      })(n);
      cadre.querySelector("button").addEventListener("click", function () {
        var manque = ["date"].concat(requises || []).filter(function (r) { return roles.indexOf(r) === -1; });
        var sansD = roles.indexOf("debit") === -1, sansC = roles.indexOf("credit") === -1;
        var unique = roles.indexOf("montant") !== -1;
        if (unique && (!sansD || !sansC)) { erreur.textContent = "Choisissez soit « Montant », soit « Débit » et « Crédit », pas les deux."; return; }
        if (manque.length) { erreur.textContent = "Indiquez aussi la colonne " + manque.map(function (r) { return "« " + COLONNES[r] + " »"; }).join(" et ") + "."; return; }
        if (sansD && sansC && !unique) { erreur.textContent = "Indiquez la colonne du débit et celle du crédit" + (signe ? ", ou celle du montant." : "."); return; }
        var seul = unique ? "" : sansD ? "débit" : sansC ? "crédit" : "";
        if (seul && averti !== seul) { averti = seul; erreur.textContent = "Aucune colonne n'est indiquée pour le " + seul + ". S'il n'y en a pas dans votre collage, cliquez à nouveau : il comptera pour zéro."; return; }
        var titres = roles.map(function (r, j) { return r ? COLONNES[r] : "Colonne " + (j + 1); });
        if (seul) titres.push(sansD ? COLONNES.debit : COLONNES.credit);
        champ.value = titres.join(sep) + "\n" + champ.value;
        champ.dispatchEvent(new Event("input", { bubbles: true }));
        champ.dispatchEvent(new Event("change", { bubbles: true }));
        champ.dispatchEvent(new Event("mini-outils-titres"));   // page qui ne calcule pas à chaque frappe
        champ.focus();
      });
      champ.parentNode.insertBefore(cadre, champ.nextSibling);
    }
    if (signe) return "Les colonnes ne sont pas reconnues : indiquez celle des montants, sous la zone de collage.";
    return "Le collage n'a pas de ligne de titres : indiquez la colonne du débit et celle du crédit, sous la zone de collage.";
  }

  // Code de pièce de six caractères, lettres majuscules et chiffres (« 7K2QF9 »), calculé
  // à partir d'un texte : le même texte redonne toujours le même code.
  function code6(texte) {
    var h = 7;
    for (var i = 0; i < texte.length; i++) h = (h * 131 + texte.charCodeAt(i)) % 2176782336;   // 36 puissance 6
    return ("00000" + h.toString(36).toUpperCase()).slice(-6);
  }
  // Format de collage : "1234,56" sans séparateur de milliers.
  function brut(c) {
    var signe = c < 0 ? "-" : "", a = Math.abs(c);
    return signe + Math.floor(a / 100) + "," + deux(a % 100);
  }
  // Format d'affichage : "1 234,56".
  function affiche(c) {
    var p = brut(c).split(",");
    return p[0].replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0") + "," + p[1];   // espace insécable normale : l'espace fine serrait trop les milliers
  }
  // Date ISO "AAAA-MM-JJ" -> {a, m, j} ou null.
  function lireDate(txt) {
    // Accepte aussi la saisie française : JJ/MM/AAAA, JJ.MM.AAAA, JJ-MM-AAAA ou JJMMAAAA.
    txt = String(txt).trim();
    var d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(txt), r = null;
    if (d) r = { a: +d[1], m: +d[2], j: +d[3] };
    else {
      d = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/.exec(txt) || /^(\d{2})(\d{2})(\d{4})$/.exec(txt);
      if (d) r = { a: +d[3], m: +d[2], j: +d[1] };
    }
    if (!r || r.a < 1900 || r.m < 1 || r.m > 12 || r.j < 1 || r.j > new Date(r.a, r.m, 0).getDate()) return null;
    return r;
  }
  // Date tapée avec une année sur deux chiffres (JJ/MM/AA ou JJMMAA) -> {a, m, j}, ou null. Le siècle est toujours
  // 20. Réservé à la saisie au clavier : dans un collage de tableau, une telle date reste refusée (lireDate).
  function dateCourte(txt) {
    var d = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2})$/.exec(String(txt).trim()) || /^(\d{2})(\d{2})(\d{2})$/.exec(String(txt).trim());
    return d ? lireDate(deux(+d[1]) + "/" + deux(+d[2]) + "/20" + d[3]) : null;
  }
  // Décale de k mois : même jour, ramené à la fin du mois si besoin.
  function decale(d, k) {
    var t = (d.m - 1) + k, an = d.a + Math.floor(t / 12), mo = ((t % 12) + 12) % 12;
    var fin = new Date(an, mo + 1, 0).getDate();
    return { a: an, m: mo + 1, j: Math.min(d.j, fin) };
  }
  function dateFr(d) { return deux(d.j) + "/" + deux(d.m) + "/" + d.a; }

  // Affiche les écritures {date, piece, compte, libelle, debit, credit, debut}
  // (montants en centimes ou null), les totaux, l'équilibre et les alertes.
  // Tous les outils copient au même format à 6 colonnes : leurs écritures s'empilent ensemble.
  // max, facultatif : nombre de lignes dessinées ; les suivantes sont comptées et copiées, mais pas affichées.
  function rendre(liste, blocage, alertes, max) {
    ecritures = liste;
    alertes = alertes || [];
    var corps = $("lignes");
    corps.textContent = "";
    var totD = 0, totC = 0;
    ecritures.forEach(function (e, i) {
      totD += e.debit || 0; totC += e.credit || 0;
      if (max && i >= max) return;
      var tr = document.createElement("tr");
      if (e.debut) tr.className = "debut";
      [[deux(i + 1), "num"], [e.date], [e.piece, "code"], [e.compte, "compte"], [e.libelle, "lib"],
       [e.debit === null ? "" : affiche(e.debit), "droite"],
       [e.credit === null ? "" : affiche(e.credit), "droite"]].forEach(function (c) {
        var td = document.createElement("td");
        td.textContent = c[0];
        if (c[1]) td.className = c[1];
        tr.appendChild(td);
      });
      corps.appendChild(tr);
    });
    if (max && ecritures.length > max) {
      var suite = document.createElement("tr"), dit = document.createElement("td");
      dit.colSpan = 7; dit.className = "lib";
      dit.textContent = "Les " + max + " premières lignes sont affichées. Les " + (ecritures.length - max) + " suivantes sont copiées avec elles.";
      suite.appendChild(dit);
      corps.appendChild(suite);
    }

    var equilibre = totD === totC, desequilibre = ecritures.length && !equilibre;

    $("vide").hidden = !blocage;
    $("vide").textContent = blocage || "";
    // Bloc de contrôle (totaux, équilibre, nombre de lignes) : facultatif, une page peut s'en passer.
    if ($("totDebit")) $("totDebit").textContent = affiche(totD);
    if ($("totCredit")) $("totCredit").textContent = affiche(totC);
    var eq = $("equilibre");
    if (eq) {
      eq.className = ecritures.length ? (equilibre ? "ok" : "ecart") : "";
      if (ecritures.length && equilibre) eq.innerHTML = icone("valide", 14) + "OK";
      else eq.textContent = ecritures.length ? "Écart de " + affiche(Math.abs(totD - totC)) : "—";
    }
    if ($("nbLignes")) $("nbLignes").textContent = ecritures.length;
    // Écritures déséquilibrées : rien ne part dans la comptabilité. Copier et Empiler sont
    // bloqués, et le message rouge se place juste sous la barre du bouton de copie.
    $("copier").disabled = !ecritures.length || desequilibre;
    if ($("empiler")) $("empiler").disabled = !ecritures.length || desequilibre;
    $("copier").title = desequilibre ? "Copie impossible : les écritures ne sont pas équilibrées" : "";
    $("etat").textContent = "";
    var barre = $("copier").closest(".barre") || $("copier").parentNode, avis = $("alerte-copie");
    if (!avis) {
      avis = document.createElement("p");
      avis.id = "alerte-copie";
      avis.className = "message erreur";
      avis.setAttribute("role", "alert");
      barre.parentNode.insertBefore(avis, barre.nextSibling);
    }
    avis.hidden = !desequilibre;
    avis.innerHTML = desequilibre ? icone("erreur", 16) + "<span>Écritures non équilibrées : écart de " + affiche(Math.abs(totD - totC)) + " €" +
      " entre le débit et le crédit. La copie est bloquée tant que l'écart n'est pas corrigé.</span>" : "";

    // Alertes de l'outil : messages ambre, annoncés aux lecteurs d'écran.
    var ul = $("alertes");
    ul.setAttribute("role", "status");
    ul.textContent = "";
    // « Ligne 12 ignorée : … » : le numéro devient un lien qui sélectionne la ligne dans la zone
    // collée, pour la corriger sur place.
    var zoneCollee = document.querySelector("#contenu textarea.saisie"), ignorees = 0;
    alertes.forEach(function (a) {
      a = String(a).replace(/ ([€%])/g, "\u00a0$1");   // l'unité ne passe pas seule à la ligne
      var li = document.createElement("li");
      li.innerHTML = icone("alerte", 16);
      var t = document.createElement("span"), m = zoneCollee && /^Ligne (\d+) (ignorée.*)$/.exec(a);
      if (m) {
        ignorees++;
        var b = document.createElement("button");
        b.type = "button";
        b.className = "aller-ligne";
        b.textContent = "Ligne " + m[1];
        b.title = "Sélectionner cette ligne dans la zone collée";
        b.addEventListener("click", function () { selectionneLigne(zoneCollee, +m[1]); });
        t.appendChild(b);
        t.appendChild(document.createTextNode(" " + m[2]));
      } else t.textContent = a;
      li.appendChild(t);
      ul.appendChild(li);
    });
    if (ignorees) {
      var aide = document.createElement("li");
      aide.className = "alerte-aide";
      aide.innerHTML = icone("info", 16) + "<span>Cliquez sur un numéro de ligne pour la retrouver dans la zone collée et la corriger : le calcul se relance aussitôt. Les autres lignes sont déjà prises en compte.</span>";
      ul.appendChild(aide);
    }
  }
  // Sélectionne la ligne n (comptée à partir de 1) d'une zone de texte et l'amène à l'écran.
  function selectionneLigne(zone, n) {
    var lignes = zone.value.split("\n"), debut = 0;
    for (var i = 0; i < n - 1 && i < lignes.length; i++) debut += lignes[i].length + 1;
    var fin = debut + (lignes[n - 1] || "").length;
    zone.focus();
    zone.setSelectionRange(debut, fin);
    var hauteur = parseFloat(getComputedStyle(zone).lineHeight) || 20;
    zone.scrollTop = Math.max(0, (n - 3) * hauteur);
    zone.scrollIntoView({ block: "center" });
  }

  // ---------- Logiciel de destination ----------
  // Colonnes séparées par des tabulations, comme une copie depuis un tableur.
  // ACDCompta : 6 colonnes (date, pièce, compte, libellé, débit, crédit) ; le journal est choisi au collage.
  // Sage Génération Experts (anciennement Sage Coala), Utilitaires > « Coller les lignes du presse-papier » :
  // 8 colonnes (date, journal, compte, pièce, libellé, débit, crédit, devise « E ») ; le journal est
  // donc porté par chaque ligne, et le numéro de pièce ne doit pas contenir de caractère spécial.
  // Le choix est gardé sur le poste (localStorage) et vaut pour tous les outils et pour la pile.
  var LOGICIELS = {
    acd: { nom: "ACDCompta", court: "ACDCompta" },
    sage: { nom: "Sage Génération Experts", court: "Sage GE" }
  };
  var CLE_LOGICIEL = "mini-outils-logiciel", CLE_JOURNAL = "mini-outils-journaux";
  function logiciel() {
    try { var l = localStorage.getItem(CLE_LOGICIEL); return LOGICIELS[l] ? l : "acd"; } catch (e) { return "acd"; }
  }
  function pageCourante() { return location.pathname.split("/").pop() || "index.html"; }
  // Code journal Sage, retenu par outil : « OD » par défaut, ou celui que la page propose
  // (attribut data-journal du bouton de copie, « BQ » pour l'import de relevé).
  function codeJournal(txt) { return String(txt || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3); }
  function journauxRetenus() { try { return JSON.parse(localStorage.getItem(CLE_JOURNAL)) || {}; } catch (e) { return {}; } }
  function journal() {
    var b = $("copier"), retenu = journauxRetenus()[pageCourante()];
    return codeJournal(retenu) || codeJournal(b && b.getAttribute("data-journal")) || "OD";
  }
  // Libellé des boutons de copie des écritures, précédé de l'icône Copy.
  function libelleCopie() { return icone("copier", 16) + "Copier pour " + LOGICIELS[logiciel()].court; }
  // Met à jour tout ce qui dépend du logiciel choisi : boutons de copie, sélecteurs, champ du journal.
  function majLogiciel() {
    var l = logiciel();
    Array.prototype.forEach.call(document.querySelectorAll("[data-copie-ecritures]"), function (b) { b.innerHTML = libelleCopie(); });
    Array.prototype.forEach.call(document.querySelectorAll(".choix-logiciel"), function (z) {
      Array.prototype.forEach.call(z.querySelectorAll("[data-logiciel]"), function (b) {
        b.setAttribute("aria-pressed", String(b.getAttribute("data-logiciel") === l));
      });
      z.querySelector(".journal-sage").hidden = l !== "sage";
      var f = z.querySelector(".resume-logiciel .format");
      if (f) f.textContent = "Format " + LOGICIELS[l].court + (l === "sage" ? ", journal " + journal() : "");
    });
  }
  // Choix placé à gauche du bouton de copie d'un outil d'écritures : deux boutons accolés
  // (style « segments ») et, pour Sage, le code journal.
  // Le choix vaut pour tout le site : une fois fait, il est replié en « Format ACDCompta · Modifier ».
  // Au premier passage (rien de retenu sur le poste), le réglage est ouvert pour être fait.
  function choixLogiciel() {
    var zone = document.createElement("span");
    var dejaChoisi = false;
    try { dejaChoisi = !!localStorage.getItem(CLE_LOGICIEL); } catch (e) {}
    zone.className = "choix-logiciel" + (dejaChoisi ? " replie" : "");
    zone.innerHTML =
      '<span class="resume-logiciel"><span class="format"></span> · <button type="button" class="lien-modifier" aria-expanded="' + !dejaChoisi + '">Modifier</button></span>' +
      '<span class="reglage-logiciel">' +
      '<div class="segments" role="group" aria-label="Logiciel comptable de destination">' +
      Object.keys(LOGICIELS).map(function (k) {
        return '<button type="button" data-logiciel="' + k + '" title="Copier au format ' + LOGICIELS[k].nom + '">' + LOGICIELS[k].court + '</button>';
      }).join("") +
      '</div>' +
      '<label class="journal-sage" title="Code du journal Sage dans lequel les écritures seront importées">Journal ' +
      '<input type="text" maxlength="3" autocomplete="off" spellcheck="false"></label>' +
      '<button type="button" class="lien-modifier fermer-reglage" title="Enregistrer ce choix" aria-label="Enregistrer ce choix">' + icone("disquette", 16) + '</button></span>';
    var champ = zone.querySelector("input");
    var ouvre = function (oui) {
      zone.classList.toggle("replie", !oui);
      zone.querySelector(".resume-logiciel .lien-modifier").setAttribute("aria-expanded", String(oui));
      if (oui) zone.querySelector("[aria-pressed='true'], [data-logiciel]").focus();
      else zone.querySelector(".resume-logiciel .lien-modifier").focus();
    };
    zone.querySelector(".resume-logiciel .lien-modifier").addEventListener("click", function () { ouvre(true); });
    zone.querySelector(".fermer-reglage").addEventListener("click", function () {
      try { if (!localStorage.getItem(CLE_LOGICIEL)) localStorage.setItem(CLE_LOGICIEL, logiciel()); } catch (e) {}
      ouvre(false);
    });
    champ.value = journal();
    Array.prototype.forEach.call(zone.querySelectorAll("[data-logiciel]"), function (b) {
      b.addEventListener("click", function () {
        try { localStorage.setItem(CLE_LOGICIEL, b.getAttribute("data-logiciel")); } catch (e) {}
        $("etat").textContent = "";
        majLogiciel();
      });
    });
    champ.addEventListener("input", function () {
      var propre = codeJournal(champ.value);
      if (champ.value !== propre) champ.value = propre;
      var j = journauxRetenus();
      if (propre) j[pageCourante()] = propre; else delete j[pageCourante()];
      try { localStorage.setItem(CLE_JOURNAL, JSON.stringify(j)); } catch (e) {}
      majLogiciel();
    });
    champ.addEventListener("blur", function () { if (!champ.value) champ.value = journal(); });
    return zone;
  }
  // Un changement fait dans un autre onglet est repris ici.
  window.addEventListener("storage", function (e) { if (e.key === CLE_LOGICIEL) majLogiciel(); });

  function texteACopier() { return texteLignes(ecritures); }
  function texteLignes(liste) {
    var sage = logiciel() === "sage", j = journal();
    return liste.map(function (e) {
      var debit = e.debit === null ? "" : brut(e.debit), credit = e.credit === null ? "" : brut(e.credit);
      var cols = sage
        ? [e.date, e.journal || j, e.compte, String(e.piece || "").replace(/[^0-9A-Za-z]/g, ""), e.libelle, debit, credit, "E"]
        : [e.date, e.piece, e.compte, e.libelle, debit, credit];
      return cols.map(function (c) { return String(c).replace(/[\t\r\n]+/g, " "); }).join("\t");
    }).join("\r\n");
  }

  function copie() {
    copierTexte(texteACopier(), ecritures.length + " lignes copiées", tempsGagne(ecritures.length));
  }

  // Temps gagné à la copie : on part du principe qu'une ligne d'écriture saisie à la
  // main prend 25 secondes en moyenne. Renvoie le titre affiché dans le message.
  var SECONDES_PAR_LIGNE = 25;
  // La durée est arrondie à la minute inférieure, avec un minimum d'une minute.
  function duree(secondes) {
    var minutes = Math.max(1, Math.floor(secondes / 60));
    var h = Math.floor(minutes / 60), m = minutes % 60;
    if (h) return h + " h" + (m ? " " + deux(m) + " min" : "");
    return m + (m > 1 ? " minutes" : " minute");
  }
  function tempsGagne(lignes) {
    if (!lignes) return null;
    // Seule la durée est affichée, sans le détail du calcul.
    return { titre: "Bravo ! Vous venez de gagner approximativement " + duree(lignes * SECONDES_PAR_LIGNE) + "." };
  }

  // Copie réussie : le texte d'état voisin (« 36 lignes copiées ») suffit ; le bouton prend
  // un instant la teinte foncée pour confirmer le clic. Le second argument (temps gagné,
  // tempsGagne()) est accepté pour compatibilité mais n'est plus affiché.
  // Le libellé du bouton devient « Copié » (coche) pendant 1,5 s, puis revient.
  function fete(bouton) {
    if (!bouton) return;
    noteUsage();
    setTimeout(demandeAvis, 1600);
    if (!bouton.classList.contains("copie-faite")) bouton.libelleAvant = bouton.innerHTML;
    bouton.classList.remove("copie-faite");
    void bouton.offsetWidth;
    bouton.classList.add("copie-faite");
    bouton.innerHTML = icone("valide", 16) + "Copié";
    clearTimeout(bouton.finCopie);
    bouton.finCopie = setTimeout(function () {
      bouton.classList.remove("copie-faite");
      bouton.innerHTML = bouton.hasAttribute("data-copie-ecritures") ? libelleCopie() : bouton.libelleAvant;
    }, 1500);
  }

  // Usage sur ce poste (localStorage, jamais envoyé) : nombre de copies réussies par outil. Il
  // classe « Les plus utilisés » de l'accueil.
  var CLE_USAGE = "mini-outils-usage", CLE_AVIS = "mini-outils-avis";
  function litJson(cle) { try { return JSON.parse(localStorage.getItem(cle) || "{}") || {}; } catch (e) { return {}; } }
  function noteUsage() {
    var o = outilPage();
    if (!o) return;
    var u = litJson(CLE_USAGE);
    u[o.fichier] = (u[o.fichier] || 0) + 1;
    try { localStorage.setItem(CLE_USAGE, JSON.stringify(u)); } catch (e) {}
  }
  // Après une copie, une fois par outil et à partir de la deuxième : « Cet outil vous a fait gagner
  // du temps ? Oui · Non ». La réponse reste sur ce poste, rien n'est envoyé.
  function demandeAvis() {
    var o = outilPage(), u = litJson(CLE_USAGE), avis = litJson(CLE_AVIS);
    if (!o || (u[o.fichier] || 0) < 2 || avis[o.fichier] || $("avis-outil")) return;
    var b = document.createElement("div");
    b.id = "avis-outil";
    b.setAttribute("role", "status");
    b.innerHTML = '<p>Cet outil vous a fait gagner du temps ?</p><button type="button" class="btn">Oui</button><button type="button" class="btn ghost">Non</button>' +
      '<button type="button" class="btn-icone-seule" aria-label="Fermer sans répondre">' + icone("fermer", 16) + '</button>';
    var repond = function (r) {
      var a = litJson(CLE_AVIS);
      a[o.fichier] = { reponse: r, le: new Date().toISOString().slice(0, 10) };
      try { localStorage.setItem(CLE_AVIS, JSON.stringify(a)); } catch (e) {}
      b.innerHTML = "<p>" + (r === "oui" ? "Merci. Pensez à « Recommander l'outil » à un confrère."
                                         : r === "non" ? "Merci. Un mot sur ce qui manque ? « Signaler une erreur » en bas de page ou sous le bouton « i »." : "") + "</p>";
      setTimeout(function () { b.remove(); }, r ? 4000 : 0);
    };
    var bs = b.querySelectorAll("button");
    bs[0].addEventListener("click", function () { repond("oui"); });
    bs[1].addEventListener("click", function () { repond("non"); });
    bs[2].addEventListener("click", function () { repond(""); });
    document.body.appendChild(b);
  }
  // ---------- Montants réglables aux flèches du clavier ----------
  // Tout champ de saisie décimal (inputmode="decimal") : ↑ et ↓ changent la valeur de 1, de 10 avec Maj ;
  // Page préc. et Page suiv. de 100, de 1 000 avec Maj (montants seulement). Les décimales et les espaces de
  // milliers sont gardés. La valeur s'arrête à 0, sauf si elle est déjà négative ou si le champ porte
  // data-negatif ; un taux s'arrête à 100. data-pas="0.1" donne un pas plus fin.
  // Écouté sur le document, après la page : une touche qu'elle a déjà traitée n'est pas reprise.
  var CHAMP_TAUX = /^(taux|pct|qp\d|quotePart|coef|hausse$|remise$|decote|emol\d|seuilPct$|seuilTotal$|part$|pro$)/;
  function estTaux(c) { return CHAMP_TAUX.test(c.id) || /^(Taux|Pourcentage)\b/.test(((c.labels && c.labels[0] && c.labels[0].textContent) || "").trim()) && !/€/.test(c.labels[0].textContent); }
  // Coefficients, multiples, parts et surfaces : ni euros ni pourcentages, donc sans saut de 100.
  var CHAMP_SANS_SAUT = /^(m(Ebe|Rex|Ca)|coef|decote|detention|taux|parts$|multiple$|surface$|m2Force$|ex\.\d+\.poids$)/;
  // Valeur suivante, ou null si rien ne change (texte illisible, borne atteinte).
  function montantAuPas(texte, pas, taux, negatif) {
    var brut = String(texte).trim(), s = taux ? brut.replace(/[\s\u00a0\u202f%]/g, "").replace(/[\u2212\u2013]/g, "-") : ecritureMontant(brut);
    s = s.replace(",", ".");
    if (s !== "" && !/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
    var dec = Math.max((s.split(".")[1] || "").length, (String(pas).split(".")[1] || "").length), k = Math.pow(10, dec);
    var v = Math.round((parseFloat(s) || 0) * k), n = v + Math.round(pas * k);
    if (!negatif && v >= 0 && n < 0) n = 0;
    if (taux && pas > 0 && n > 100 * k) n = Math.max(v, 100 * k);
    if (n === v) return null;
    var p = Math.abs(n / k).toFixed(dec).split(".");
    // Espaces de milliers : seulement si le champ en a déjà.
    var espace = /\d([\s\u00a0\u202f])\d/.exec(brut);
    if (espace) p[0] = p[0].replace(/\B(?=(\d{3})+$)/g, espace[1]);
    return (n < 0 ? "-" : "") + p.join(",");
  }
  function flechesMontants() {
    var change = null;
    document.addEventListener("keydown", function (e) {
      var c = e.target, sens = { ArrowUp: 1, ArrowDown: -1, PageUp: 100, PageDown: -100 }[e.key];
      if (!sens || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
      if (!c || c.tagName !== "INPUT" || c.type !== "text" || c.inputMode !== "decimal" || c.readOnly || c.disabled || c.getAttribute("aria-expanded") === "true") return;
      var taux = estTaux(c);
      if (Math.abs(sens) === 100 && (taux || CHAMP_SANS_SAUT.test(c.getAttribute("data-cle") || c.id))) return;
      e.preventDefault();
      var n = montantAuPas(c.value, sens * (parseFloat(c.getAttribute("data-pas")) || 1) * (e.shiftKey ? 10 : 1), taux, c.hasAttribute("data-negatif"));
      if (n === null) return;
      // Écrit comme une frappe : les outils la reconnaissent (isTrusted) et Ctrl+Z la défait.
      var fait = false;
      if (document.activeElement === c) {
        c.select();
        try { fait = document.execCommand("insertText", false, n) && c.value !== ""; } catch (x) {}
      }
      if (!fait) { c.value = n; c.dispatchEvent(new Event("input", { bubbles: true })); }
      change = c;
    });
    // « change » à la sortie du champ, si le navigateur ne l'a pas déjà émis.
    document.addEventListener("change", function (e) { if (change === e.target) change = null; }, true);
    document.addEventListener("focusout", function (e) {
      if (change !== e.target) return;
      change = null;
      e.target.dispatchEvent(new Event("change", { bubbles: true }));
    }, true);
  }

  // Raccourcis clavier des outils : Ctrl+Entrée (⌘+Entrée) copie les écritures ; « ? » (hors d'un
  // champ) ouvre la liste des raccourcis.
  var fenetreRaccourcis = null;
  function raccourcisClavier() {
    var mod = SUR_MAC ? "⌘" : "Ctrl";
    document.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key === "Enter") {
        var b = $("copier");
        if (b && !b.disabled && b.offsetParent) { e.preventDefault(); b.click(); }
        return;
      }
      if (e.key !== "?" || e.ctrlKey || e.metaKey || e.altKey) return;
      var c = e.target;
      if (c && (c.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(c.tagName))) return;
      e.preventDefault();
      if (!fenetreRaccourcis) {
        fenetreRaccourcis = document.createElement("dialog");
        fenetreRaccourcis.className = "confirmation raccourcis";
        fenetreRaccourcis.setAttribute("aria-labelledby", "raccourcis-titre");
        var lignes = [["/", barreObliquePrise() ? "Chercher dans la page" : "Chercher un client, un outil ou une commande"],
                      [mod + " K", barreObliquePrise() ? "Chercher un client, un outil ou une commande" : "La même recherche, même depuis un champ de saisie"], [mod + " S", "Sauvegarder dans vos dossiers"], [mod + " Entrée", "Copier les écritures de l'outil"],
                      [mod + " Z", window.MiniDossiers && window.MiniDossiers.historique && window.MiniDossiers.historique() ? "Annuler la dernière modification, jusqu'à cinquante" : "Rétablir les saisies, juste après « Vider », « Remettre l'exemple », un import ou une suppression"]]
                      .concat(window.MiniDossiers && window.MiniDossiers.historique && window.MiniDossiers.historique() ? [[RACCOURCI_RETABLIR, "Rétablir la modification annulée"]] : []).concat([
                      ["← ↑ ↓ →", "Se déplacer dans le menu, ses listes et les panneaux de la barre"],
                      ["↑ ↓", "Dans un montant ou un taux : 1 de plus ou de moins, 10 avec Maj"],
                      ["PgPréc PgSuiv", "Dans un montant : 100 de plus ou de moins, 1 000 avec Maj"],
                      ["Échap", "Fermer une fenêtre, une liste ou la pile"], ["Tab", "Passer au champ suivant ; le premier Tab propose « Aller au contenu »"],
                      ["?", "Afficher cette liste"]]);
        fenetreRaccourcis.innerHTML = '<p class="confirmation-titre" id="raccourcis-titre">Raccourcis clavier</p><dl></dl>' +
          '<div class="confirmation-actions"><button class="btn" type="button">Fermer</button></div>';
        var dl = fenetreRaccourcis.querySelector("dl");
        lignes.forEach(function (l) {
          var dt = document.createElement("dt"), dd = document.createElement("dd");
          l[0].split(" ").forEach(function (k) { var kbd = document.createElement("kbd"); kbd.textContent = k; dt.appendChild(kbd); });
          dd.textContent = l[1];
          dl.appendChild(dt); dl.appendChild(dd);
        });
        fenetreRaccourcis.querySelector("button").addEventListener("click", function () { fenetreRaccourcis.close(); });
        fenetreRaccourcis.addEventListener("click", function (ev) { if (ev.target === fenetreRaccourcis) fenetreRaccourcis.close(); });
        document.body.appendChild(fenetreRaccourcis);
      }
      if (!fenetreRaccourcis.open) fenetreRaccourcis.showModal();
    });
  }
  // Met un texte dans le presse-papiers et affiche le message dans #etat.
  function copierTexte(txt, message, gain) {
    // Le bouton cliqué (« Copier la note », « Copier le tableau »…) affiche « Copié », pas forcément #copier.
    var clic = document.activeElement && document.activeElement.tagName === "BUTTON" ? document.activeElement : $("copier");
    pressePapiers(txt, function () { $("etat").textContent = message; fete(clic, gain); },
      function () { $("etat").textContent = "Copie impossible dans ce navigateur"; });
  }
  // Écrit un texte dans le presse-papiers, puis appelle ok() ou echec().
  function pressePapiers(txt, ok, echec) {
    var secours = function () {
      var ta = document.createElement("textarea");
      ta.value = txt;
      ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var reussi = false;
      try { reussi = document.execCommand("copy"); } catch (e) { reussi = false; }
      document.body.removeChild(ta);
      if (reussi) ok(); else echec();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(ok, secours);
    } else {
      secours();
    }
  }

  // Relance le calcul à chaque saisie et branche le bouton de copie.
  function brancher(ids, calcule) {
    ids.forEach(function (id) {
      $(id).addEventListener("input", calcule);
      $(id).addEventListener("change", calcule);
    });
    $("copier").addEventListener("click", copie);
    $("copier").setAttribute("data-copie-ecritures", "");
    // Choix du logiciel de destination (et du journal pour Sage), juste avant le bouton de copie.
    var choix = choixLogiciel();
    $("copier").parentNode.insertBefore(choix, $("copier"));
    // « Empiler les écritures », à gauche du bouton de copie : met les écritures de côté
    // pour les copier plus tard avec celles d'autres outils, en un seul collage.
    var empiler = document.createElement("button");
    empiler.className = "btn ghost bouton-empiler";
    empiler.id = "empiler";
    empiler.type = "button";
    empiler.title = "Garder ces écritures de côté pour les copier avec celles d'autres outils";
    empiler.innerHTML = ICONE_PILE + "Empiler les écritures";
    // Les deux boutons restent côte à côte ; le format passe devant, à la hauteur du titre (commun.css).
    var paire = document.createElement("span");
    paire.className = "paire-ecritures";
    $("copier").parentNode.insertBefore(paire, $("copier"));
    paire.appendChild(empiler);
    paire.appendChild($("copier"));
    empiler.addEventListener("click", empile);
    // Rappel court sous la barre de copie ; le texte complet est dans les conditions d'utilisation.
    var barre = $("copier").closest(".barre");
    if (barre && !$("a-controler")) {
      var rappel = document.createElement("p");
      rappel.id = "a-controler";
      rappel.className = "a-controler";
      rappel.innerHTML = 'À contrôler avant import : le professionnel reste responsable de ses écritures (<a href="cgu.html">conditions</a>).';
      barre.parentNode.insertBefore(rappel, barre.nextSibling);
    }
    majLogiciel();
    calcule();
  }

  // ---------- Pile d'écritures ----------
  // Les écritures empilées depuis les outils sont gardées le temps de la navigation, dans
  // l'onglet (sessionStorage) : { lots: [{ nom: outil d'origine, lignes: [écritures] }] }.
  // Le bloc du menu les regroupe,
  // les copie en un seul collage pour le logiciel choisi, ou les vide. Chaque ligne garde le
  // journal Sage de l'outil d'où elle vient.
  var CLE_PILE = "mini-outils-pile";
  function litPile() {
    try {
      var p = JSON.parse(sessionStorage.getItem(CLE_PILE));
      if (p && p.lots && p.lots.length) return p;
    } catch (e) {}
    return { lots: [] };
  }
  function ecritPile(p) {
    try {
      if (p.lots.length) sessionStorage.setItem(CLE_PILE, JSON.stringify(p));
      else sessionStorage.removeItem(CLE_PILE);
      return true;
    } catch (e) { return false; }
  }
  function lignesPile(p) { return p.lots.reduce(function (t, l) { return t.concat(l.lignes); }, []); }
  function empile() {
    if (!ecritures.length) return;
    var p = litPile();
    var page = pageCourante(), j = journal();
    var outil = ONBOARDING.concat(PRODUCTION, CLOTURE, FISCALITE, CONSEIL, ANALYSE, FEC_OUTIL).filter(function (o) { return o.fichier === page; })[0];
    p.lots.push({
      nom: outil ? outil.nom : document.title.split(" — ")[0],
      lignes: ecritures.map(function (e) {
        return { date: e.date, journal: j, piece: e.piece, compte: e.compte, libelle: e.libelle, debit: e.debit, credit: e.credit };
      })
    });
    if (!ecritPile(p)) { $("etat").textContent = "Empilage impossible dans ce navigateur"; return; }
    $("etat").textContent = ecritures.length + " lignes empilées";
    // Désactivé jusqu'au prochain calcul, pour ne pas empiler deux fois les mêmes lignes.
    $("empiler").disabled = true;
    majPile(true);
    explicationPile();
  }
  // Premier empilage : une explication courte sous la barre de copie, une seule fois.
  function explicationPile() {
    var CLE = "mini-outils-pile-explique";
    try { if (localStorage.getItem(CLE)) return; localStorage.setItem(CLE, "1"); } catch (e) { return; }
    var barre = $("copier") && $("copier").closest(".barre");
    if (!barre || $("explication-pile")) return;
    var m = document.createElement("div");
    m.id = "explication-pile";
    m.className = "message succes explication-pile";
    m.setAttribute("role", "status");
    m.innerHTML = icone("info", 16) + '<p><strong>Écritures mises de côté.</strong> Ouvrez un autre outil et empilez ses écritures de la même façon : ' +
      'la pile, en haut de l\'écran, les réunit pour les copier en une seule fois dans le logiciel. Elle reste là tant que l\'onglet est ouvert.</p>' +
      '<button type="button" class="btn-icone-seule" aria-label="Fermer l\'explication">' + icone("fermer", 16) + '</button>';
    m.querySelector("button").addEventListener("click", function () { m.remove(); });
    barre.parentNode.insertBefore(m, barre.nextSibling);
  }
  function majPile(anime) {
    var zone = $("pile-zone");
    if (!zone) return;
    var p = litPile(), lignes = lignesPile(p), bouton = $("pile-bandeau");
    zone.hidden = bouton.hidden = !lignes.length;
    zone.textContent = "";
    if (!lignes.length) {
      $("menu").classList.remove("pile-ouverte");
      try { sessionStorage.removeItem("mini-outils-pile-ancree"); } catch (e) {}
      bouton.setAttribute("aria-expanded", "false");
      return;
    }
    bouton.title = lignes.length + " lignes empilées";
    bouton.setAttribute("aria-label", "Pile · " + p.lots.length + (p.lots.length > 1 ? " outils, " : " outil, ") + lignes.length + " lignes empilées");
    bouton.innerHTML = '<span class="pile-icone' + (anime ? ' anime' : '') + '">' + ICONE_PILE + '<span class="pile-nombre">' + lignes.length + '</span></span>' +
      '<span class="pile-libelle">Pile · ' + p.lots.length + (p.lots.length > 1 ? ' outils' : ' outil') + '</span>';
    var totD = 0, totC = 0;
    lignes.forEach(function (e) { totD += e.debit || 0; totC += e.credit || 0; });
    var bloc = document.createElement("div");
    bloc.className = "pile" + (anime ? " anime" : "");
    bloc.innerHTML =
      // Le nombre de lignes empilées est une pastille sur l'icône de la pile.
      '<div class="pile-tete"><span class="pile-icone">' + ICONE_PILE +
      '<span class="pile-nombre" title="' + lignes.length + ' lignes empilées">' + lignes.length + '</span></span><strong>Écritures empilées</strong>' +
      '<button type="button" class="pile-vider" title="Vider les écritures empilées" aria-label="Vider les écritures empilées">' + ICONE_BALAI + '</button></div>' +
      '<ul class="pile-lots"></ul><p class="pile-total"></p>' +
      '<button type="button" class="pile-voir">Voir les écritures</button>' +
      '<button type="button" class="pile-copier" data-copie-ecritures>' + libelleCopie() + '</button>' +
      '<span class="pile-etat" role="status"></span>';
    var ul = bloc.querySelector(".pile-lots");
    p.lots.forEach(function (l) {
      var li = document.createElement("li"), nom = document.createElement("span"), nb = document.createElement("span");
      nom.textContent = l.nom;
      nb.textContent = l.lignes.length + " l.";
      li.append(nom, nb);
      ul.appendChild(li);
    });
    // Pas de ligne de bilan sous les lots : seul un déséquilibre est signalé.
    bloc.querySelector(".pile-total").textContent = totD === totC ? "" : "Écart de " + affiche(Math.abs(totD - totC));
    bloc.querySelector(".pile-copier").addEventListener("click", function () {
      copiePile(this, bloc.querySelector(".pile-etat"));
    });
    bloc.querySelector(".pile-voir").addEventListener("click", listePile);
    bloc.querySelector(".pile-vider").addEventListener("click", function () {
      confirmer("Vider les écritures empilées ?",
        "Les " + lignes.length + " lignes empilées seront retirées de la pile. Celles déjà collées dans votre logiciel comptable ne sont pas touchées.",
        "Vider la pile", function () {
          var avant = litPile();
          ecritPile({ lots: [] });
          majPile(false);
          majListePile();
          annulable("Pile vidée.", function () { ecritPile(avant); majPile(false); majListePile(); }, "Écritures remises dans la pile.");
          // Le bouton « Vider » a disparu avec la pile : le focus va à la recherche du menu.
          setTimeout(function () { if ($("recherche-menu")) $("recherche-menu").focus(); }, 0);
        });
    });
    zone.appendChild(bloc);
  }

  // Message bref en bas de l'écran, avec un bouton facultatif (« Annuler ») : un seul à la fois, le
  // dernier remplace le précédent. Texte vide : il se referme. options : { bouton, action, erreur, duree }.
  var bref = null, finBref = 0;
  function notifie(texte, options) {
    var o = options || {};
    clearTimeout(finBref);
    if (!bref) {
      if (!texte) return;
      bref = document.createElement("div");
      bref.id = "message-bref";
      bref.innerHTML = '<span role="status"></span><button type="button" hidden></button>';
      document.body.appendChild(bref);
      bref.addEventListener("mouseenter", function () { clearTimeout(finBref); });
      bref.addEventListener("mouseleave", function () { clearTimeout(finBref); finBref = setTimeout(function () { notifie(""); }, 4000); });
    }
    var b = bref.querySelector("button");
    if (!texte) { bref.classList.remove("visible"); b.hidden = true; return; }
    bref.querySelector("span").textContent = texte;
    bref.classList.toggle("erreur", !!o.erreur);
    b.hidden = !o.bouton;
    b.textContent = o.bouton || "";
    b.onclick = function () { notifie(""); if (o.action) o.action(); };
    bref.classList.add("visible");
    finBref = setTimeout(function () { notifie(""); }, o.duree || (o.erreur ? 12000 : 6000));
  }
  // Action qui se rattrape : le message porte « Annuler », et Ctrl+Z (⌘Z) fait de même tant que rien n'a
  // été retapé ; ensuite, Ctrl+Z redevient celui du navigateur, dans le champ. « defaire » remet l'état d'avant.
  var retour = null, finRetour = 0;
  // Une ligne retirée par erreur se récupère, dans tous les outils : si le bouton « Retirer… » ou « Supprimer… » a changé la saisie et
  // que l'outil ne propose pas déjà « Annuler », le message bref le propose (même instantané que « Vider »).
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("main button, #contenu button"), A = window.MiniDossiers;
    if (!b || !A || !A.instantane || !A.outilPresent() || b.closest("dialog, .menu-dossiers, #message-bref")) return;
    var nom = (b.getAttribute("aria-label") || b.title || b.textContent || "").trim();
    if (!/^(retirer|supprimer|enlever)\b/i.test(nom)) return;
    var avant = A.instantane(), bref = $("message-bref"), dit = bref && bref.textContent;
    setTimeout(function () {
      var m = $("message-bref"), actif = m && m.classList.contains("visible") && m.textContent !== dit && /Annuler/.test(m.textContent);
      if (actif || !A.differeDe(avant)) return;
      var suite = nom.replace(/^(retirer|supprimer|enlever)\s*/i, "");
      annulable(suite ? "Retiré : " + suite + "." : "Ligne retirée.", function () { A.rappelle(avant); }, "Ligne remise.");
    }, 60);
  }, true);
  // « dossier » : l'action ouvre ou ferme un dossier. Ctrl+Z ne la défait que tant que le message est affiché, et plus après une sauvegarde.
  function oublieAnnulation() { if (retour && retour.dossier) retour = null; }
  function annulable(texte, defaire, fait, dossier) {
    var annule = function () { retour = null; defaire(); document.dispatchEvent(new Event("fil-ariane-annule")); notifie(fait || "Saisies rétablies."); };
    retour = annule; annule.dossier = !!dossier;
    clearTimeout(finRetour);
    finRetour = setTimeout(function () { if (retour === annule) retour = null; }, dossier ? 12000 : 300000);
    notifie(texte, { bouton: "Annuler", action: annule, duree: 12000 });
  }
  document.addEventListener("input", function (e) { if (e.isTrusted) retour = null; }, true);
  document.addEventListener("change", function (e) { if (e.isTrusted) retour = null; }, true);
  // Une bascule, une liste ou un bouton qui change la saisie compte aussi comme une retouche : Ctrl+Z ne revient plus au message d'avant.
  ["click", "keydown"].forEach(function (t) {
    document.addEventListener(t, function (e) {
      var D = window.MiniDossiers, r = retour;
      if (!r || !e.isTrusted || e.ctrlKey || e.metaKey || !D || !D.outilPresent || !D.outilPresent()) return;
      var s = D.instantane();
      setTimeout(function () { if (retour === r && D.differeDe(s)) retour = null; }, 120);
    }, true);
  });
  document.addEventListener("keydown", function (e) {
    if (!retour || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || (e.key || "").toLowerCase() !== "z") return;
    if (document.querySelector("dialog[open]")) return;
    e.preventDefault();
    retour();
  });
  // Outil sans dossier (Mini-scanner, Récapitulatif des CA3, taux, espace client) : même filet, sans dossiers.js. Les champs
  // de la page, et ce qu'elle garde hors de ses champs (fichiers déjà lus), déclaré par M.etatDossier : « lit » rend un
  // tableau d'objets de la page, comparés un à un, et « ecrit » le remet.
  function pareil(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b)) return a === b;
    return a.length === b.length && a.every(function (x, i) { return pareil(x, b[i]); });
  }
  var SANS_DOSSIER = {
    champs: function () { return Array.prototype.filter.call(document.querySelectorAll("#contenu input[id], #contenu select[id], #contenu textarea[id]"), function (c) { return c.type !== "file"; }); },
    valeur: function (c) { return c.type === "checkbox" || c.type === "radio" ? c.checked : c.value; },
    pose: function (c, v) { if (typeof v === "boolean") c.checked = v; else c.value = v; },
    instantane: function () {
      return { champs: SANS_DOSSIER.champs().map(function (c) { return [c, SANS_DOSSIER.valeur(c)]; }), etat: etatDeLaPage && etatDeLaPage.lit ? etatDeLaPage.lit() : null };
    },
    differeDe: function (s) {
      return s.champs.some(function (x) { return SANS_DOSSIER.valeur(x[0]) !== x[1]; }) || !pareil(etatDeLaPage && etatDeLaPage.lit ? etatDeLaPage.lit() : null, s.etat);
    },
    rappelle: function (s) {
      s.champs.forEach(function (x) { SANS_DOSSIER.pose(x[0], x[1]); });
      document.dispatchEvent(new Event("mini-outils-reinitialise"));
      s.champs.forEach(function (x) {
        x[0].dispatchEvent(new Event("input", { bubbles: true }));
        if (x[0].tagName === "SELECT" || typeof x[1] === "boolean") x[0].dispatchEvent(new Event("change", { bubbles: true }));
      });
      // Champs qu'un automatisme de la page a réécrits au passage.
      s.champs.forEach(function (x) {
        if (SANS_DOSSIER.valeur(x[0]) === x[1]) return;
        SANS_DOSSIER.pose(x[0], x[1]);
        x[0].dispatchEvent(new Event("input", { bubbles: true }));
      });
      if (etatDeLaPage && etatDeLaPage.ecrit) etatDeLaPage.ecrit(s.etat);
    }
  };
  // « Vider » et « Remettre l'exemple » : l'état de l'outil est relevé avant (en capture sur la fenêtre,
  // donc avant les écouteurs des pages), et proposé à l'annulation s'il a changé.
  window.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("#vider, #reinit"), D = window.MiniDossiers;
    if (!b || videMuet) return;
    var A = D && D.instantane && D.outilPresent() ? D : SANS_DOSSIER;
    var s = A.instantane(), texte = b.id === "reinit" && /exemple/.test(b.textContent) ? "Exemple remis." : "Saisies effacées.";
    setTimeout(function () { if (A.differeDe(s)) annulable(texte, function () { A.rappelle(s); }); }, 0);
  }, true);

  // Fenêtre de confirmation au style du site, à la place de celle du navigateur.
  // « faire » n'est appelé que si l'on confirme ; Échap, « Annuler » ou un clic sur le fond annulent.
  var fenetreConfirmation = null, confirme = null;
  // ---------- Barre d'actions flottante (depuis 1.151.12) ----------
  // En bas à droite des pages de travail (Revue des tiers, Note de synthèse, Points en suspens) :
  // une pilule d'onglets ; l'onglet survolé (après 120 ms), cliqué ou touché déplie vers le haut un
  // panneau de lignes d'action, à la largeur de la barre (elle ne s'élargit pas), qui apparaissent en fondu ; quitter la barre, Échap ou un clic
  // ailleurs la replie. Elle porte aussi l'état « Non sauvegardé » (#nonSauve), « Sauvegardé à … »
  // (#sauve) et la bulle d'invitation à se connecter. Usage :
  //   var b = M.barreActions();
  //   b.onglet("telechargerPdf", "PDF", "telecharger", [{ titre, texte, etiquette, icone, action, plein }]);
  //   b.bouton("sauvegarder", "Sauvegarder", "Sauvegarder (Ctrl+S)", "", action, true);
  //   b.invite(texte) affiche la bulle « Connectez-vous … » ; b.pose(element, trace) pose une icône.
  // Un onglet désactivé (bouton.disabled) ne s'ouvre pas ; une ligne se désactive de même.
  var barreCourante = null;
  function barreActions() {
    var svg = function (trace, t) { if (/^<svg/.test(trace || "")) return trace; return trace ? '<svg class="icone" width="' + t + '" height="' + t + '" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" focusable="false"><path d="' + (TRACES[trace] || trace) + '"/></svg>' : ""; };
    var dock = document.createElement("div"); dock.className = "barre-actions"; dock.id = "barreActions";
    dock.innerHTML = '<div class="bulle-sauvegarde" role="status" hidden></div><div class="ba-panneau"><div class="ba-vues"></div><div class="ba-filet"></div></div>' +
      '<div class="ba-barre"><span class="ba-etat" id="nonSauve" hidden>Non sauvegardé</span><span class="ba-etat fait" id="sauve" hidden></span></div>';
    // Sur ordinateur, dans la barre d'outils de la page (dépliée vers le bas) ; sur téléphone, flottante en bas à droite.
    var hote = $("barre-page");
    if (hote && window.matchMedia && matchMedia("(min-width: 821px)").matches) { hote.appendChild(dock); dock.classList.add("dans-barre"); }
    else document.body.appendChild(dock);
    var panneau = dock.querySelector(".ba-panneau"), vues = dock.querySelector(".ba-vues"), barre = dock.querySelector(".ba-barre"), bulle = dock.querySelector(".bulle-sauvegarde");
    var onglets = [], actif = null, survol = window.matchMedia && matchMedia("(hover: hover) and (pointer: fine)").matches;
    var DUREE = 340;
    function vueDe(o) { return document.getElementById(o.getAttribute("aria-controls")); }
    function ouvre(o, auClavier) {
      if (o.disabled || actif === o) { if (auClavier && actif === o) { var p = vueDe(o).querySelector(ligneActive()); if (p) p.focus(); } return; }
      bulle.hidden = true;
      if (o.actualise) o.actualise();
      onglets.forEach(function (x) { x.setAttribute("aria-expanded", String(x === o)); vueDe(x).hidden = x !== o; });
      actif = o;
      dock.classList.add("ouvert");
      // Hauteur du contenu affiché, mesurée hauteur libre : en passant d'un onglet long (Dossier) à un court
      // (PDF), le panneau se resserre au lieu de garder la hauteur précédente.
      requestAnimationFrame(function () {
        var avant = panneau.offsetHeight; panneau.style.height = "auto";
        var h = panneau.scrollHeight; panneau.style.height = avant + "px"; void panneau.offsetHeight;
        panneau.style.height = h + "px";
      });
      if (auClavier) { var premier = vueDe(o).querySelector(ligneActive()); if (premier) setTimeout(function () { premier.focus(); }, 30); }
    }
    function ferme(rendre) {
      if (!actif) return;
      var o = actif; actif = null;
      onglets.forEach(function (x) { x.setAttribute("aria-expanded", "false"); });
      panneau.style.height = "0px";
      dock.classList.remove("ouvert");
      setTimeout(function () { if (!actif) onglets.forEach(function (x) { vueDe(x).hidden = true; }); }, DUREE);
      if (rendre) o.focus();
    }
    document.addEventListener("click", function (e) { if (actif && !dock.contains(e.target)) ferme(false); });
    document.addEventListener("focusin", function (e) { if (actif && !dock.contains(e.target)) ferme(false); });
    dock.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && actif) { e.preventDefault(); e.stopPropagation(); ferme(true); return; }
      var ligne = e.target.closest && e.target.closest(".ba-ligne");
      if (ligne && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        e.preventDefault();
        var l = [].slice.call(ligne.parentNode.querySelectorAll(ligneActive())), i = l.indexOf(ligne);
        l[(i + (e.key === "ArrowDown" ? 1 : l.length - 1)) % l.length].focus();
      }
    });
    dock.ferme = ferme;
    var api = {
      element: dock, bulle: bulle, ferme: ferme,
      pose: function (el, trace) { var t = el.classList.contains("ba-pastille") ? 20 : 18; var cible = el.querySelector(".ba-icone"); if (cible) cible.innerHTML = svg(trace, t); },
      bouton: function (id, libelle, titre, trace, action, principal) {
        var b = document.createElement("button");
        b.type = "button"; b.id = id; b.className = "ba-onglet" + (principal ? " principal" : ""); b.title = touches(titre);
        b.innerHTML = '<span class="ba-icone">' + svg(trace, 18) + '</span><span class="ba-libelle"></span>';
        b.querySelector(".ba-libelle").textContent = libelle;
        b.addEventListener("click", function () { ferme(false); action(); });
        barre.appendChild(b);
        return b;
      },
      onglet: function (id, libelle, trace, lignes) {
        var b = api.bouton(id, libelle, libelle, trace, function () {}, false);
        var clone = b.cloneNode(true); b.parentNode.replaceChild(clone, b); b = clone;   // sans l'action de bouton
        b.title = ""; b.setAttribute("aria-haspopup", "menu"); b.setAttribute("aria-expanded", "false");
        var vue = document.createElement("div"); vue.className = "ba-vue"; vue.id = id + "Menu"; vue.hidden = true;
        vue.setAttribute("role", "menu"); vue.setAttribute("aria-label", libelle);
        b.setAttribute("aria-controls", vue.id);
        var faits = lignes.map(function (c) {
          var l = document.createElement("button");
          l.type = "button"; l.className = "ba-ligne" + (c.separe ? " separe" : "") + (c.danger ? " danger" : "") + (c.etiquette === "Mes dossiers" ? " reserve-compte" : ""); l.setAttribute("role", "menuitem"); if (c.id) l.id = c.id;
          l.innerHTML = '<span class="ba-pastille' + (c.plein ? "" : " claire") + '"><span class="ba-icone">' + svg(c.icone, 20) + '</span></span><span class="ba-texte"><strong></strong><small></small></span>' + (c.etiquette ? '<span class="ba-etiquette"></span>' : "");
          l.querySelector("strong").textContent = c.titre;
          l.querySelector("small").textContent = l.title = c.texte || "";
          if (c.etiquette) l.querySelector(".ba-etiquette").textContent = touches(c.etiquette);
          l.addEventListener("click", function () { if (l.disabled) return; ferme(false); c.action(); });
          vue.appendChild(l);
          return l;
        });
        b.actualise = function () {
          lignes.forEach(function (c, i) {
            var s = c.source && document.getElementById(c.source);
            if (!c.source) return;
            faits[i].hidden = !s || getComputedStyle(s).display === "none";
            if (s) { faits[i].querySelector("strong").textContent = s.textContent.trim(); faits[i].querySelector("small").textContent = s.title; }
          });
        };
        vues.appendChild(vue);
        // Un clic ouvre ou referme ; un menu déjà ouvert, la souris passe de l'un à l'autre, comme dans une application.
        b.addEventListener("click", function (e) { if (actif !== b) ouvre(b, e.detail === 0); else ferme(false); });
        b.addEventListener("keydown", function (e) { if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); ouvre(b, true); } });
        if (survol) b.addEventListener("mouseenter", function () { if (actif && actif !== b) ouvre(b, false); });
        onglets.push(b);
        b.lignes = faits;
        return b;
      },
      // Bulle « Connectez-vous … » au-dessus de la barre, avec un bouton pour la fermer ; sans adresse, un simple message.
      message: function (texte) { api.invite("", texte); },
      invite: function (adresse, suite) {
        ferme(false);
        bulle.textContent = "";
        var lien = document.createElement("a"); lien.href = adresse; lien.textContent = "Connectez-vous";
        if (adresse) bulle.append(lien, " " + suite); else bulle.append(suite);
        var x = document.createElement("button");
        x.type = "button"; x.className = "fermer-bulle"; x.setAttribute("aria-label", "Fermer"); x.innerHTML = icone("fermer", 18);
        x.addEventListener("click", function () { bulle.hidden = true; });
        bulle.appendChild(x);
        bulle.hidden = false;
      }
    };
    barreCourante = api;
    return api;
  }

  // Actions du menu-up. Barre d'actions posée d'office sur tous les outils qui s'enregistrent dans un dossier (depuis 1.159.0) :
  // « Dossier » (Ouvrir, Sauvegarder), « PDF » (les boutons PDF de la page, avec leur disponibilité)
  // et « Sauvegarder » ; Ctrl+S (Cmd+S) sauvegarde. Revue des tiers, Note de synthèse et Points en
  // suspens posent la leur eux-mêmes. Une ligne PDF : [id du bouton, titre, texte, étiquette].
  var BARRE_OUTILS = {
    "remuneration-dirigeant.html": [["pdf", "Justificatif PDF", "Le calcul détaillé, pour le dossier", "Interne"]],
    "presentation-comptes.html": [["pdf", "PDF client", "La présentation imprimable, sans numéro de compte", "Client"]],
    "tableau-flux-tresorerie.html": [["pdfClient", "PDF client", "Une page, sans numéro de compte", "Client"], ["pdfPlaquette", "PDF pour la plaquette", "Tableau de flux des comptes annuels, une page", "Client"], ["pdf", "Justificatif PDF", "Le calcul, compte par compte", "Interne"]],
    "transmission.html": [["pdf", "Dossier PDF", "La valorisation complète", "PDF"]],
    "juridique-annuel.html": [["pdfComplet", "PDF complet", "Tous les documents, de la convocation à la confidentialité", "Client"], ["pdf", "PDF justificatif", "Capitaux propres, affectation, comptes courants", "Interne"]],
    "resiliation-mission.html": [["pdf", "Courrier PDF", "La lettre de résiliation", "Client"]],
    "reunion-synthese.html": [["pdf", "PDF client", "Compte rendu à envoyer au client", "Client"], ["pdfInterne", "PDF interne", "Document interne au cabinet", "Interne"]],
    "minotaure.html": [["exportPdf", "PDF de contrôle", "Les points relevés et les pièces à vérifier", "Interne"], ["justifPdf", "PDF de justification", "Le tableau des contrôles, puis chaque point : l'écriture, la règle, le droit", "PDF"], ["exportRapport", "Rapport de passage", "Chaque contrôle : données lues, vérification faite, résultat", "Interne"]],
    "supervision-tenue.html": [["exportPdf", "PDF de supervision", "Les constats de la supervision", "Interne"]],
    "analyse-achats.html": [["pdf", "Justificatif PDF", "L'analyse, pour le dossier", "Interne"]],
    "controle-coherence.html": [["pdf", "Justificatif PDF", "Le contrôle, pour le dossier", "Interne"]],
    "tvs.html": [["pdf", "Justificatif PDF", "Le calcul des taxes, pour le dossier", "Interne"]],
    "taxes-marque.html": [["pdf", "Justificatif PDF", "Le calcul des taxes, pour le dossier", "Interne"]],
    "lmnp.html": [["pdf", "Justificatif PDF", "Le calcul et le suivi, pour le dossier", "Interne"]],
    "tableau-2072.html": [["pdf", "Justificatif PDF", "Le calcul, étape par étape", "Interne"], ["pdfPassage", "PDF Tableau de passage", "Le tableau du cabinet et les répartitions", "Interne"], ["pdfI100", "PDF I100", "Détermination du résultat foncier", "Interne"]],
    "regularisation-tva.html": [["pdf", "Justificatif PDF", "Le calcul et ses références", "Interne"]],
    "resultat-exceptionnel.html": [["pdf", "Justificatif PDF", "Les comptes, les décisions et l'écriture", "Interne"]],
    "conventions-reglementees.html": [["pdfRapport", "Rapport spécial", "Ou mention au registre, ou liste, selon la société", "Client"], ["pdf", "Fiche interne", "Réponses, motifs et écritures", "Interne"]],
    "plus-values-is.html": [["pdf", "Justificatif PDF", "Le calcul et ses références", "Interne"]],
    "revue-tiers.html": null, "note-synthese.html": null, "points-suspens.html": null
  };
  // Tout autre outil dont le contenu s'enregistre dans un dossier : son justificatif PDF, s'il en a un (depuis 1.159.0).
  var BARRE_DEFAUT = [["pdf", "Justificatif PDF", "Le calcul, pour le dossier", "Interne"]];
  // Onglet « Dossier » : la suite des commandes, après Ouvrir et Sauvegarder. Elles cliquent sur les
  // boutons posés par dossiers.js, masqués depuis que la barre les porte tous (l'encadré bleu « Menu »
  // a disparu). « source » : bouton dont la ligne reprend le texte et la présence à chaque ouverture
  // (« Remettre l'exemple » s'appelle « Nouvelle note » ou « Nouvelle liste » sur certains outils).
  function lignesFichier() {
    var clic = function (id) { return function () { var b = document.getElementById(id); if (b && !b.disabled) b.click(); }; };
    return [
      { titre: "Enregistrer sous", texte: "Dans un nouveau dossier", icone: "enregistrerSous", action: function () {
          var D = window.MiniDossiers;
          if (D && D.sauvegarderSous() === "connexion" && barreCourante) barreCourante.invite(D.adresseConnexion(), "pour enregistrer dans vos dossiers. « Exporter » garde le contenu dans un fichier, sans compte.");
        } },
      { titre: "Importer", texte: "Un fichier .ariane ou un PDF du Fil d’Ariane", icone: "importer", action: clic("importer-dossier") },
      { titre: "Exporter", texte: "Le contenu dans un fichier .ariane", icone: "telecharger", action: clic("exporter-dossier") },
      { titre: "Fermer le dossier", texte: "L'outil revient à son départ, rien n'est supprimé", icone: "dossier", source: "fermer-dossier", action: clic("fermer-dossier") },
      { titre: "Remettre l'exemple", texte: "Les données de départ", icone: ICONE_REINIT, source: "reinit", separe: true, action: clic("reinit") },
      { titre: "Vider", texte: "Effacer toutes les saisies", icone: "supprimer", source: "vider", danger: true, action: clic("vider") }
    ];
  }
  function barreOutil() {
    var nom = (location.pathname.split("/").pop() || "index.html"), pdfs = nom in BARRE_OUTILS ? BARRE_OUTILS[nom] : BARRE_DEFAUT;
    if (!pdfs || !document.getElementById("contenu") || document.getElementById("barreActions")) return;
    var sansDossier = 0;
    (function quandDossiers(essais) {
      var D = window.MiniDossiers;
      // dossiers.js, puis son installation sur la page (encadré « Dossier » de l'outil) : attendus 10 s au plus.
      if (!D || !D.outilPresent || !D.outilPresent()) {
        // Outil sans dossier (Récapitulatif des CA3) : dossiers.js, chargé depuis 1,5 s, ne s'y installe pas. L'onglet
        // « Excel » seul, sauf dans un espace client.
        if (D && ++sansDossier === 15 && window.donneesExcel && !document.body.classList.contains("espace-client") && !document.getElementById("barreActions")) ongletExcel(barreActions());
        if (essais < 100) setTimeout(function () { quandDossiers(essais + 1); }, 100);
        return;
      }
      if (document.getElementById("barreActions")) return;
      var barre = barreActions();
      var sauvegarder = function () {
        if (D.sauvegarder() === "connexion") barre.invite(D.adresseConnexion(), "pour sauvegarder dans vos dossiers. La page n'enregistre rien d'elle-même ; l'export en fichier .ariane reste possible dans l'onglet « Dossier ».");
      };
      barre.onglet("ongletDossier", "Dossier", D.TRACE_OUVRIR, [
        { titre: "Ouvrir un dossier", texte: "Reprendre un enregistrement", etiquette: "Mes dossiers", icone: D.TRACE_OUVRIR,
          action: function () { if (D.ouvrirDossier() === "connexion") barre.invite(D.adresseConnexion(), "pour ouvrir vos dossiers enregistrés."); } },
        { titre: "Sauvegarder", texte: "Dans vos dossiers", etiquette: "Ctrl S", icone: D.TRACE_ENREGISTRER, action: sauvegarder }].concat(lignesFichier()));
      var boutons = pdfs.map(function (l) { return document.getElementById(l[0]); });
      var lignes = [];
      pdfs.forEach(function (l, i) {
        if (boutons[i]) lignes.push({ titre: l[1], texte: l[2], etiquette: l[3], icone: "pdf", plein: lignes.length === 0,
          action: function () { if (!boutons[i].disabled) boutons[i].click(); } });
      });
      if (lignes.length) {
        var onglet = barre.onglet("ongletPdf", "PDF", "pdf", lignes), presents = boutons.filter(Boolean);
        // Disponibilité suivie sur les boutons de la page : onglet grisé si aucun PDF n'est possible.
        var suit = function () {
          presents.forEach(function (b, i) { onglet.lignes[i].disabled = b.disabled; });
          onglet.disabled = presents.every(function (b) { return b.disabled; });
          onglet.title = onglet.disabled ? "Pas encore de résultat : complétez les saisies" : "";
          if (onglet.disabled) barre.ferme(false);
        };
        suit();
        var obs = new MutationObserver(suit);
        presents.forEach(function (b) { obs.observe(b, { attributes: true, attributeFilter: ["disabled"] }); });
      }
      ongletExcel(barre);
      var principal = barre.bouton("sauvegarderBarre", "Sauvegarder", "Sauvegarder (Ctrl+S)", D.TRACE_ENREGISTRER, sauvegarder, true);
      var titre = function () {
        principal.title = touches(D.connecte() ? "Sauvegarder dans vos dossiers (Ctrl+S)" : "Sauvegarder (Ctrl+S) : connectez-vous pour enregistrer dans vos dossiers");
        if (D.connecte()) barre.bulle.hidden = true;
      };
      titre();
      D.surCompte(titre);
      // Dossier ouvert dont le contenu a changé : « Non sauvegardé », jusqu'à la sauvegarde.
      var attenteEtat = null, etatSauve = function () {
        clearTimeout(attenteEtat);
        attenteEtat = setTimeout(function () { var n = !!D.dossierOuvert() && D.saisieModifiee(); $("nonSauve").hidden = !n; if (n) $("sauve").hidden = true; }, 300);
      };
      ["input", "change", "click", "paste", "mini-outils-dossier-ouvert", "mini-outils-enregistre", "mini-outils-reinitialise"].forEach(function (t) { document.addEventListener(t, etatSauve); });
      // Après un enregistrement : « Sauvegardé à HH:MM » dans la barre, un moment.
      var minuteur = null;
      document.addEventListener("mini-outils-enregistre", function (e) {
        if (!e.detail || e.detail.type !== "enregistre") return;
        var d = new Date(), h = (d.getHours() < 10 ? "0" : "") + d.getHours() + ":" + (d.getMinutes() < 10 ? "0" : "") + d.getMinutes(), s = $("sauve");
        barre.bulle.hidden = true;
        s.textContent = "Sauvegardé à " + h + (e.detail.dossier ? " dans « " + e.detail.dossier + " »" : "");
        s.title = s.textContent; s.hidden = false;
        clearTimeout(minuteur);
        minuteur = setTimeout(function () { s.hidden = true; }, 6000);
      });
      document.addEventListener("keydown", function (e) {
        if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === "s" || e.key === "S") && !e.defaultPrevented && !document.querySelector("dialog[open]")) { e.preventDefault(); sauvegarder(); }
      });
    })(0);
  }

  // ---------- Export Excel : le calcul et sa méthode, sur un seul onglet (depuis 1.214.0) ----------
  // L'outil donne son résultat (window.donneesExcel, null tant qu'il n'y en a pas) ; sa méthode est dans
  // excel-methodes.js et le classeur est fait par excel.js, chargés à la première demande. Le logo du cabinet
  // y figure pour ses comptes connectés, comme sur les PDF (MiniPdf.logoCabinet).
  function ongletExcel(barre) {
    var propre = document.getElementById("excel");   // LMNP : son bouton, son classeur
    var modeles = document.getElementById("excelModeles");   // Tableau 2072 : le classeur aux modèles du cabinet, en plus
    if (!window.donneesExcel && !propre) return;
    var onglet = barre.onglet("ongletExcel", "Excel", "tableau", [{ titre: "Classeur Excel", texte: "Le calcul et sa méthode, étape par étape", icone: "tableau", plein: true,
      action: function () { if (propre) propre.click(); else exporteExcel(barre); } }].concat(modeles ? [{ titre: "Modèles du cabinet", texte: "Tableau de passage, I100 et détail", etiquette: "3 onglets", icone: "tableau", action: function () { modeles.click(); } }] : []));
    var suit = function () {
      var non = propre ? propre.disabled : !donneesExcel();
      if (onglet.disabled !== non) { onglet.disabled = non; onglet.title = non ? "Pas encore de résultat : complétez les saisies" : ""; onglet.lignes.forEach(function (l) { l.disabled = non; }); if (non) barre.ferme(false); }
    }, minuteur = null, bientot = function () { clearTimeout(minuteur); minuteur = setTimeout(suit, 250); };
    suit();
    // Le résultat change avec la saisie, un dépôt de fichier ou un dossier ouvert : l'onglet suit les écritures et les montants affichés.
    ["input", "change", "click", "mini-outils-enregistre", "mini-outils-reinitialise"].forEach(function (e) { document.addEventListener(e, bientot); });
    var page = document.getElementById("contenu");
    if (page) new MutationObserver(bientot).observe(page, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
  }
  function donneesExcel() { try { return window.donneesExcel ? window.donneesExcel() : null; } catch (e) { return null; } }
  function chargeExcel() {
    return (window.MiniPdf ? Promise.resolve() : chargeScript("pdf.js"))
      .then(function () { return window.MiniZip ? null : chargeScript("docx.js"); })
      .then(function () { return window.MiniExcel ? null : chargeScript("excel.js"); })
      .then(function () { return Object.keys(window.MiniExcel.methodes).length ? null : chargeScript("excel-methodes.js"); });
  }
  // Raisonnement de l'outil ouvert (excel-methodes.js), ou null sans résultat.
  function methodeExcel(d) {
    var page = (location.pathname.split("/").pop() || "").replace(/\.html$/, ""), methode = window.MiniExcel.methodes[page], j = new Date();
    if (!d || !methode) return null;
    var alertes = Array.prototype.map.call(document.querySelectorAll("#alertes li"), function (l) { return l.textContent.trim(); }).filter(Boolean);
    return methode(d, { ecritures: ecritures, alertes: alertes, etabli: deux(j.getDate()) + "/" + deux(j.getMonth() + 1) + "/" + j.getFullYear() });
  }
  // Le même raisonnement pour le justificatif PDF (pdf.js, MiniPdf.fiche). window.donneesRaisonnement : outil dont le
  // classeur est à part (LMNP). null si les méthodes ne sont pas chargées : le justificatif garde alors sa forme simple.
  function raisonnement() {
    if (!window.MiniExcel) return null;
    try {
      var x = methodeExcel(window.donneesRaisonnement ? window.donneesRaisonnement() : donneesExcel());
      return x && x.pdf();
    } catch (e) { if (window.console) console.error("Raisonnement du PDF non établi : " + (e && e.message)); return null; }
  }
  // Les méthodes sont chargées au premier clic sur « Justificatif PDF », puis le clic reprend.
  var pdfPret = false;
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest ? e.target.closest("#pdf") : null;
    if (!b || pdfPret || !(window.donneesExcel || window.donneesRaisonnement)) return;
    e.stopImmediatePropagation(); e.preventDefault();
    var reprend = function () { pdfPret = true; b.click(); };
    chargeExcel().then(reprend, reprend);
  }, true);
  // Classeur de l'outil ouvert : { nom, octets }, ou null sans résultat.
  function classeurExcel() {
    return chargeExcel().then(function () { return estCabinet() ? window.MiniPdf.prepareLogo() : null; }).then(function () {
      var x = methodeExcel(donneesExcel());
      return x && { nom: window.MiniPdf.nomFichier(x.fichier) + ".xlsx", octets: x.classeur(window.MiniPdf.logoCabinet()) };
    });
  }
  function exporteExcel(barre) {
    return classeurExcel().then(function (c) {
      if (!c) return;
      var url = URL.createObjectURL(new Blob([c.octets], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })), a = document.createElement("a");
      a.href = url; a.download = c.nom;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      notifie("Classeur « " + c.nom + " » téléchargé.");
    }).catch(function (e) { if (barre) barre.message("Classeur Excel non créé : " + (e && e.message || "erreur inattendue")); });
  }

  // sansIcone : question qui n'efface rien (ouvrir, importer), sans le balai.
  function confirmer(titre, texte, action, faire, sansIcone) {
    if (!fenetreConfirmation) {
      fenetreConfirmation = document.createElement("dialog");
      fenetreConfirmation.className = "confirmation";
      fenetreConfirmation.setAttribute("aria-labelledby", "confirmation-titre");
      fenetreConfirmation.setAttribute("aria-describedby", "confirmation-texte");
      fenetreConfirmation.innerHTML =
        '<span class="confirmation-icone" aria-hidden="true">' + ICONE_BALAI + '</span>' +
        '<p class="confirmation-titre" id="confirmation-titre"></p>' +
        '<p class="confirmation-texte" id="confirmation-texte"></p>' +
        '<div class="confirmation-actions"><button class="btn ghost" type="button" data-choix="non">Annuler</button>' +
        '<button class="btn" type="button" data-choix="oui"></button></div>';
      document.body.appendChild(fenetreConfirmation);
      fenetreConfirmation.addEventListener("click", function (e) {
        var b = e.target.closest("[data-choix]");
        if (b || e.target === fenetreConfirmation) {
          var ok = b && b.getAttribute("data-choix") === "oui";
          fenetreConfirmation.close();
          if (ok && confirme) confirme();
        }
      });
    }
    fenetreConfirmation.querySelector(".confirmation-titre").textContent = titre;
    fenetreConfirmation.querySelector(".confirmation-texte").textContent = texte;
    fenetreConfirmation.querySelector('[data-choix="oui"]').textContent = action;
    fenetreConfirmation.querySelector(".confirmation-icone").hidden = !!sansIcone;
    confirme = faire;
    fenetreConfirmation.showModal();
    // Le choix prudent a le focus : Entrée par réflexe ne vide pas la pile.
    fenetreConfirmation.querySelector('[data-choix="non"]').focus();
  }
  function copiePile(bouton, etat) {
    var p = litPile(), lignes = lignesPile(p);
    if (!lignes.length) return;
    pressePapiers(texteLignes(lignes), function () {
      etat.textContent = lignes.length + " lignes copiées";
      fete(bouton, tempsGagne(lignes.length));
    }, function () { etat.textContent = "Copie impossible dans ce navigateur"; });
  }

  // Listing des écritures empilées, dans une fenêtre : un groupe par outil d'origine,
  // numérotation continue, totaux et équilibre de toute la pile ; chaque lot peut être retiré.
  var dialogue = null;
  function listePile() {
    if (!dialogue) {
      dialogue = document.createElement("dialog");
      dialogue.className = "pile-dialogue";
      dialogue.setAttribute("aria-labelledby", "pile-titre");
      dialogue.innerHTML =
        '<div class="barre"><p class="eyebrow" id="pile-titre">' + ICONE_PILE + 'Écritures empilées</p>' +
        '<div class="actions"><span class="etat" id="pile-etat-liste" role="status"></span>' +
        '<button class="btn" type="button" id="pile-copier-liste" data-copie-ecritures>' + libelleCopie() + '</button>' +
        '<button class="pile-fermer" type="button" aria-label="Fermer" title="Fermer">' + ICONE_EFFACER + '</button></div></div>' +
        '<div class="cadre-table"><table><thead><tr><th>N°</th><th>Date</th><th>Pièce</th><th>Compte</th><th>Libellé</th>' +
        '<th class="droite">Débit</th><th class="droite">Crédit</th></tr></thead><tbody id="pile-lignes"></tbody>' +
        '<tfoot><tr><td colspan="5" id="pile-bilan"></td><td class="droite" id="pile-debit"></td><td class="droite" id="pile-credit"></td></tr></tfoot>' +
        '</table></div>';
      document.body.appendChild(dialogue);
      dialogue.querySelector(".pile-fermer").addEventListener("click", function () { dialogue.close(); });
      // Un clic hors du cadre (sur le fond) ferme la fenêtre.
      dialogue.addEventListener("click", function (e) { if (e.target === dialogue) dialogue.close(); });
      $("pile-copier-liste").addEventListener("click", function () { copiePile(this, $("pile-etat-liste")); });
    }
    $("pile-etat-liste").textContent = "";
    majListePile();
    if (!dialogue.open) dialogue.showModal();
  }
  function majListePile() {
    if (!dialogue) return;
    var p = litPile(), corps = $("pile-lignes"), n = 0, totD = 0, totC = 0;
    if (!p.lots.length) { if (dialogue.open) dialogue.close(); return; }
    corps.textContent = "";
    p.lots.forEach(function (lot, k) {
      var tete = document.createElement("tr"), td = document.createElement("td");
      tete.className = "pile-lot";
      td.colSpan = 7;
      var nom = document.createElement("span");
      nom.textContent = lot.nom + " — " + lot.lignes.length + " lignes";
      var retirer = document.createElement("button");
      retirer.type = "button";
      retirer.className = "btn ghost";
      retirer.textContent = "Retirer";
      retirer.title = "Retirer ces écritures de la pile";
      retirer.addEventListener("click", function () {
        var q = litPile(), avant = litPile();
        q.lots.splice(k, 1);
        ecritPile(q);
        majPile(false);
        majListePile();
        annulable("Écritures retirées de la pile.", function () { ecritPile(avant); majPile(false); majListePile(); }, "Écritures remises dans la pile.");
      });
      td.append(nom, retirer);
      tete.appendChild(td);
      corps.appendChild(tete);
      lot.lignes.forEach(function (e, i) {
        totD += e.debit || 0; totC += e.credit || 0;
        var tr = document.createElement("tr");
        if (i === 0) tr.className = "debut";
        [[deux(++n), "num"], [e.date], [e.piece, "code"], [e.compte, "compte"], [e.libelle, "lib"],
         [e.debit === null ? "" : affiche(e.debit), "droite"],
         [e.credit === null ? "" : affiche(e.credit), "droite"]].forEach(function (c) {
          var cel = document.createElement("td");
          cel.textContent = c[0];
          if (c[1]) cel.className = c[1];
          tr.appendChild(cel);
        });
        corps.appendChild(tr);
      });
    });
    $("pile-bilan").textContent = n + " lignes — " + (totD === totC ? "équilibre OK" : "écart de " + affiche(Math.abs(totD - totC)));
    $("pile-debit").textContent = affiche(totD);
    $("pile-credit").textContent = affiche(totC);
  }

  // Démos : outils qui ont un GIF de démonstration, rangé dans demos/<page>.gif (réalisé avec le
  // skill gif-outil). Pour en ajouter un : déposer le GIF et ajouter la page ici.
  var DEMOS = ["abo-mensuel.html", "analyse-achats.html", "avantage-nature.html", "combinaisons.html", "controle-coherence.html", "cotisations-urssaf.html", "cutoff.html", "dates-week-end.html", "decomposition-immeuble.html", "extournes.html", "fnp.html", "import-banque.html", "indemnites-km.html", "interets-courus.html", "juridique-annuel.html", "lettrage-encaissements.html", "lmnp.html", "loyer-bureau.html", "marchand-de-biens.html", "medecins-secteur1.html", "mini-scanner.html", "navigateur-fec.html", "note-synthese.html", "penalites-retard.html", "plafond-vehicule.html", "plus-values-is.html", "points-suspens.html", "questions-clients.html", "recap-ca3.html", "recommandations.html", "regularisation-tva.html", "releve-carte.html", "releve-factor.html", "rem-gerance.html", "remuneration-dirigeant.html", "reprise-dossier.html", "resiliation-mission.html", "resultat-exceptionnel.html", "reunion-synthese.html", "revalorisation-loyer.html", "revue-tiers.html", "subventions.html", "supervision-tenue.html", "tableau-2072.html", "tableau-flux-tresorerie.html", "taxes-marque.html", "transmission.html", "tva-annee.html", "tva-avantages-nature.html", "tvs.html", "minotaure.html", "pcg.html", "reglement-pcg.html", "taux-interets.html", "taux-interet-legal.html", "veille.html", "ventes-immobilieres.html", "mail-to-action.html", "guide-bnc.html", "wiki.html"];
  // « Menu-up » (nom donné par Simon) : barre d'outils de la page (lot 3 des réglages façon application Mac, depuis 1.157.0) : collée en haut
  // au défilement, avec le titre court de la page à gauche, qui apparaît quand le grand titre sort de
  // l'écran, et les actions à droite (« Démo », « Copier le lien », puis Dossier, PDF et Sauvegarder,
  // voir barreOutil). Sur téléphone, elle s'efface (display: contents) : boutons et barre flottante
  // restent à leur place habituelle.
  // Barre unique (1.263.0 sur quatre pages, tous les outils depuis 1.270.0) : l'outil s'ouvre sur le travail. La barre porte le nom de
  // l'outil, le dossier dessous ; le grand titre s'efface, l'introduction aussi après la première visite ; « Comment ça marche », la démo,
  // le lien et les notes du pied de page passent sous le bouton d'aide. Sur téléphone, rien ne change. Styles : .barre-unique (commun.css).
  // L'accueil, le wiki, le référentiel et les pages de texte gardent leur titre.
  var BARRE_ENTIERE = ["mail-to-action.html"];
  function barreUnique() {
    var page = location.pathname.split("/").pop();
    return !document.body.classList.contains("espace-client") && BARRE_ENTIERE.indexOf(page) === -1 && (!!outilPage() || page === "mini-scanner.html");
  }
  function aidePage(actions) {
    var hote = document.createElement("div"), b = document.createElement("button"), liste = document.createElement("div");
    hote.className = "aide-page";
    b.type = "button"; b.id = "ouvre-aide"; b.title = "Aide : mode d'emploi, démo, lien de la page";
    b.setAttribute("aria-label", "Aide de la page"); b.setAttribute("aria-expanded", "false"); b.setAttribute("aria-controls", "liste-aide");
    b.innerHTML = icone("info", 18);
    liste.id = "liste-aide"; liste.className = "liste-aide";
    var ferme = function (focus) { hote.classList.remove("ouvert"); b.setAttribute("aria-expanded", "false"); if (focus) b.focus(); };
    var mode = document.createElement("button");
    mode.type = "button"; mode.id = "aide-mode"; mode.innerHTML = icone("info", 16) + '<span class="texte">Comment ça marche</span>';
    mode.addEventListener("click", function () { var s = document.querySelector("details.mode-emploi > summary"); if (s) s.click(); });
    liste.appendChild(mode);
    while (actions.firstChild) liste.appendChild(actions.firstChild);
    // Compte connecté : le pied de page et la ligne de confiance s'effacent sur ordinateur (commun.css) ; leurs liens et leurs notes sont ici.
    var notes = document.createElement("div");
    notes.className = "aide-notes reserve-compte";
    liste.appendChild(notes);
    b.addEventListener("click", function () {
      var o = hote.classList.toggle("ouvert");
      if (o && !notes.firstChild) {
        Array.prototype.forEach.call(document.querySelectorAll("#ligne-confiance a"), function (a) { notes.appendChild(a.cloneNode(true)); });
        var dit = Array.prototype.map.call(document.querySelectorAll("#ligne-confiance > span:not(.version), .site-footer .conteneur > span"), function (s) { return s.textContent.replace(/\s*·\s*$/, "").trim(); });
        dit.filter(Boolean).forEach(function (t) { var p = document.createElement("p"); p.textContent = t; notes.appendChild(p); });
      }
      mode.hidden = !document.querySelector("details.mode-emploi");
      b.setAttribute("aria-expanded", String(o));
    });
    liste.addEventListener("click", function () { ferme(false); });
    document.addEventListener("pointerdown", function (e) { if (!hote.contains(e.target)) ferme(false); });
    hote.addEventListener("keydown", function (e) { if (e.key === "Escape" && hote.classList.contains("ouvert")) { e.stopPropagation(); ferme(true); } });
    hote.appendChild(b); hote.appendChild(liste);
    actions.appendChild(hote);
    document.documentElement.classList.add("barre-unique");
    // Première visite de l'outil sur ce poste : son introduction reste affichée.
    var page = location.pathname.split("/").pop(), vus = {}, CLE_VU = "mini-outils-outils-vus";
    try { vus = JSON.parse(localStorage.getItem(CLE_VU) || "{}") || {}; } catch (e) {}
    if (vus[page]) return;
    document.documentElement.classList.add("premiere-visite");
    window.addEventListener("load", function () {
      try { var v = JSON.parse(localStorage.getItem(CLE_VU) || "{}") || {}; v[page] = 1; localStorage.setItem(CLE_VU, JSON.stringify(v)); } catch (e) {}
    });
  }
  // Nom du dossier, dans la barre : un bouton. « Autre dossier… », « Fermer le dossier » et, le menu de gauche replié, les
  // enregistrements du client ouvert.
  function menuDossier(b, pile) {
    var m = document.createElement("div");
    b.type = "button"; b.innerHTML = "<span></span>" + icone("caret", 12);
    b.setAttribute("aria-haspopup", "menu"); b.setAttribute("aria-expanded", "false"); b.setAttribute("aria-controls", "menu-dossier");
    m.id = "menu-dossier"; m.setAttribute("role", "menu"); m.setAttribute("aria-label", "Dossier ouvert"); m.hidden = true;
    pile.appendChild(m);
    var ferme = function (rendre) { if (m.hidden) return; m.hidden = true; b.setAttribute("aria-expanded", "false"); if (rendre) b.focus(); };
    var ligne = function (texte, sous, faire) {
      var l = document.createElement("button");
      l.type = "button"; l.tabIndex = -1; l.setAttribute("role", "menuitem"); l.innerHTML = "<span></span><small></small>";
      l.firstChild.textContent = texte; l.lastChild.textContent = sous || "";
      l.addEventListener("click", function () { ferme(true); faire(); });
      m.appendChild(l);
      return l;
    };
    b.addEventListener("click", function (e) {
      if (!m.hidden) { ferme(false); return; }
      var D = window.MiniDossiers, nom = D.client(), clavier = e.detail === 0;
      var montre = function (l) {
        m.textContent = "";
        l.slice(0, 8).forEach(function (f) { var x = ligne(f.nomOutil || f.outil, f.libelle, function () { location.href = f.outil + "?fiche=" + encodeURIComponent(f.id); }); if (D.ficheOuverte() === f.id) x.setAttribute("aria-current", "page"); });
        if (l.length) { var h = document.createElement("hr"); h.setAttribute("role", "separator"); m.appendChild(h); }
        ligne(nom || D.dossierOuvert() ? "Autre dossier…" : "Ouvrir un dossier…", "", function () { D.ouvrirDossier(); });
        if (nom || D.dossierOuvert()) ligne("Fermer le dossier", "", function () { D.fermeClient(); });
        m.hidden = false; b.setAttribute("aria-expanded", "true");
        if (clavier) m.querySelector("button").focus();
      };
      if (nom && document.body.classList.contains("menu-ferme")) D.liste({ dossier: nom }).then(montre, function () { montre([]); }); else montre([]);
    });
    b.addEventListener("keydown", function (e) { if (e.key === "ArrowDown" && m.hidden) { e.preventDefault(); e.stopPropagation(); b.click(); } });
    pile.addEventListener("keydown", function (e) {
      if (m.hidden) return;
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); ferme(true); return; }
      var l = [].slice.call(m.querySelectorAll("button")), i = l.indexOf(document.activeElement), pas = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      if (pas) { e.preventDefault(); l[(i + pas + l.length) % l.length].focus(); }
    });
    document.addEventListener("pointerdown", function (e) { if (!pile.contains(e.target)) ferme(false); });
    document.addEventListener("focusin", function (e) { if (!pile.contains(e.target)) ferme(false); });
  }
  function barrePage(contenu) {
    var barre = document.createElement("div"), titre = document.createElement("span");
    barre.className = "barre-page"; barre.id = "barre-page";
    titre.className = "barre-page-titre"; titre.setAttribute("aria-hidden", "true");
    var h1 = contenu.querySelector("h1");
    titre.textContent = (document.title || "").split(" — ")[0] || (h1 ? h1.textContent.replace(/\.\s*$/, "") : "");
    // Enregistrement ouvert (dossier — libellé), rempli par dossiers.js : toujours lisible à gauche de la barre, sous le nom de l'outil.
    var unique = barreUnique(), dossier = document.createElement(unique ? "button" : "span"), pile = barre;
    dossier.id = "barre-page-dossier"; dossier.hidden = true;
    if (unique) { pile = document.createElement("div"); pile.className = "titre-fenetre"; barre.appendChild(pile); }
    pile.appendChild(titre);
    pile.appendChild(dossier);
    if (unique) menuDossier(dossier, pile);
    var main = contenu.querySelector("main"), hote = main || contenu;
    hote.insertBefore(barre, hote.firstChild);
    // La barre remonte dans la marge haute de la page, quelle qu'elle soit (32 px en général, 0 sur le wiki).
    barre.style.marginTop = -(parseFloat(getComputedStyle(hote).paddingTop) || 0) + "px";
    if (barreUnique()) barre.classList.add("titre-visible");   // le titre est dans la barre, celui de la page est retiré
    else if (h1 && window.IntersectionObserver) {
      new IntersectionObserver(function (e) {
        barre.classList.toggle("titre-visible", !e[0].isIntersecting && e[0].boundingClientRect.top < 0);
      }, { rootMargin: "-120px 0px 0px 0px" }).observe(h1);
    }
    return barre;
  }
  // Bouton « Copier le lien pour le partager », dans la barre d'outils de chaque page : copie
  // l'adresse de la page, sans ses paramètres. Sur téléphone, seule l'icône est affichée.
  function lienPage() {
    var contenu = $("contenu");
    if (!contenu) return;
    var bouton = document.createElement("button");
    bouton.type = "button";
    bouton.id = "copier-lien";
    bouton.title = "Copier le lien de cette page pour le partager";
    // Le nom du bouton reste annoncé sur téléphone, où son texte est masqué.
    bouton.setAttribute("aria-label", "Copier le lien pour le partager");
    bouton.innerHTML = ICONE_LIEN + '<span class="texte">Copier le lien</span>';
    // Les deux boutons du haut de la page, côte à côte : « Voir la démo » (s'il y a un GIF), puis le lien.
    var actions = document.createElement("div");
    actions.id = "actions-page";
    var page = location.pathname.split("/").pop() || "index.html";
    if (DEMOS.indexOf(page) !== -1) actions.appendChild(boutonDemo(page));
    actions.appendChild(bouton);
    var barre = barrePage(contenu);
    if (barreUnique()) aidePage(actions);
    barre.appendChild(actions);
    // Page qui masque ses boutons (wiki) : sans barre d'actions d'outil, la barre ne s'affiche pas.
    if (getComputedStyle(actions).display === "none") barre.classList.add("sans-actions");
    var message = $("message-copie");
    if (!message) {
      message = document.createElement("div");
      message.id = "message-copie";
      message.setAttribute("role", "status");
      message.setAttribute("aria-live", "polite");
      document.body.appendChild(message);
    }
    var fin = null;
    var annonce = function (texte, reussi) {
      message.textContent = texte;
      message.classList.add("visible");
      bouton.classList.toggle("fait", reussi);
      clearTimeout(fin);
      fin = setTimeout(function () { message.classList.remove("visible"); bouton.classList.remove("fait"); }, 1600);
    };
    bouton.addEventListener("click", function () {
      var adresse = location.origin + location.pathname.replace(/index\.html$/, "");
      var ok = function () { annonce("Lien copié : " + adresse.replace(/^https?:\/\//, ""), true); };
      var secours = function () {
        var ta = document.createElement("textarea");
        ta.value = adresse;
        ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        var reussi = false;
        try { reussi = document.execCommand("copy"); } catch (e) { reussi = false; }
        document.body.removeChild(ta);
        if (reussi) ok(); else annonce("Copie impossible dans ce navigateur", false);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(adresse).then(ok, secours);
      else secours();
    });
  }

  // Bouton « Voir la démo » : ouvre une fenêtre avec le GIF de l'outil, chargé seulement à
  // l'ouverture (environ 1 Mo). Échap, « Fermer » ou un clic sur le fond la referment.
  function boutonDemo(page) {
    var b = document.createElement("button"), fenetre = null;
    b.type = "button";
    b.id = "voir-demo";
    b.title = "Voir la démo : l'outil en animation";
    b.setAttribute("aria-label", "Voir la démo de l'outil");
    b.setAttribute("aria-haspopup", "dialog");
    b.innerHTML = icone("youtube", 20) + '<span class="texte">Démo</span>';
    b.addEventListener("click", function () {
      if (!fenetre) {
        var nom = (document.title || "").split(" — ")[0];
        fenetre = document.createElement("dialog");
        fenetre.className = "fenetre fenetre-demo";
        fenetre.setAttribute("aria-labelledby", "demo-titre");
        fenetre.innerHTML = '<div class="fenetre-corps"><div class="demo-tete"><p class="eyebrow" id="demo-titre"></p>' +
          '<button class="fermer" type="button" aria-label="Fermer">' + icone("fermer", 18) + '</button></div>' +
          '<img class="demo-image" alt="">' +
          '<div class="demo-pied"><p class="demo-note">Animation de moins d\u2019une minute, qui repart au début. Les données montrées sont des exemples.</p>' +
          '<a class="demo-lien" href="" title="Cliquer pour copier le lien de la démo (Ctrl ou ⌘ + clic pour l\u2019ouvrir)">' + ICONE_LIEN + '<span class="texte"></span></a></div></div>';
        fenetre.querySelector("#demo-titre").textContent = "Démo — " + nom;
        fenetre.querySelector(".demo-image").alt = "Démonstration animée de l'outil " + nom + ", étape par étape";
        fenetre.querySelector(".fermer").addEventListener("click", function () { fenetre.close(); });
        fenetre.addEventListener("click", function (e) { if (e.target === fenetre) fenetre.close(); });
        // Fermée, l'image est retirée : à la réouverture, l'animation repart du début.
        fenetre.addEventListener("close", function () {
          fenetre.querySelector(".demo-image").removeAttribute("src");
          if (location.hash === "#demo") history.replaceState(history.state, "", location.pathname + location.search);
        });
        // Lien de la démo (page de l'outil, fenêtre ouverte : adresse en #demo) : un clic le copie pour le partager ; Ctrl, ⌘ ou clic du milieu l'ouvrent.
        var lien = fenetre.querySelector(".demo-lien"), fin = null;
        lien.addEventListener("click", function (e) {
          if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
          e.preventDefault();
          var adresse = lien.href, texte = lien.querySelector(".texte");
          var annonce = function (t, ok) {
            texte.textContent = t; lien.classList.toggle("fait", ok);
            clearTimeout(fin);
            fin = setTimeout(function () { texte.textContent = adresse.replace(/^https?:\/\//, ""); lien.classList.remove("fait"); }, 1600);
          };
          var secours = function () {
            var ta = document.createElement("textarea");
            ta.value = adresse; ta.style.position = "fixed"; ta.style.opacity = "0";
            fenetre.appendChild(ta); ta.select();
            var reussi = false;
            try { reussi = document.execCommand("copy"); } catch (x) { reussi = false; }
            fenetre.removeChild(ta);
            annonce(reussi ? "Lien de la démo copié" : "Copie impossible dans ce navigateur", reussi);
          };
          if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(adresse).then(function () { annonce("Lien de la démo copié", true); }, secours);
          else secours();
        });
        document.body.appendChild(fenetre);
      }
      var gif = "demos/" + page.replace(/\.html$/, "") + ".gif", lienGif = fenetre.querySelector(".demo-lien");
      lienGif.href = location.origin + location.pathname + "#demo";
      lienGif.querySelector(".texte").textContent = lienGif.href.replace(/^https?:\/\//, "");
      lienGif.classList.remove("fait");
      fenetre.querySelector(".demo-image").src = gif;
      if (!fenetre.open) fenetre.showModal();
    });
    // Adresse partagée, en « #demo » : la démo s'ouvre d'elle-même sur la page de l'outil.
    var surAdresse = function () { if (location.hash === "#demo") b.click(); };
    window.addEventListener("hashchange", surAdresse);
    setTimeout(surAdresse, 0);
    return b;
  }

  // Icône d'onglet : la silhouette d'Ariane, aussi en mode cabinet. Rappelée par majCompte quand la catégorie du compte change.
  function favicon() {
    // Espace client : l'icône de l'application « Espace client » (pages), pas le M bleu du site.
    if (document.body && document.body.classList.contains("espace-client")) return;
    var lien = document.getElementById("icone-onglet");
    if (!lien) {
      lien = document.createElement("link");
      lien.id = "icone-onglet";
      lien.rel = "icon";
      document.head.appendChild(lien);
    }
    lien.href = "images/fil-ariane-buste.svg";
  }

  // Recherche des pages du référentiel (colonne de filtres) : la même croix ronde que la
  // recherche du menu, au bout du champ. Elle n'apparaît que s'il y a du texte
  // (règle CSS sur le texte d'invite) ; elle vide le champ, comme Échap, et y laisse le curseur.
  function croixRecherche() {
    Array.prototype.forEach.call(document.querySelectorAll("#filtres input[type=search]"), function (champ) {
      var cadre = document.createElement("div");
      cadre.className = "recherche-ref";
      champ.parentNode.insertBefore(cadre, champ);
      cadre.appendChild(champ);
      var croix = document.createElement("button");
      croix.type = "button";
      croix.className = "effacer-recherche";
      croix.setAttribute("aria-label", "Annuler la recherche");
      croix.title = "Annuler la recherche";
      croix.innerHTML = ICONE_EFFACER;
      cadre.appendChild(croix);
      var vide = function () { champ.value = ""; champ.dispatchEvent(new Event("input", { bubbles: true })); };
      croix.addEventListener("click", function () { vide(); champ.focus(); });
      champ.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && champ.value) { vide(); e.stopPropagation(); }
      });
    });
  }

  // Note de calcul lisible : une phrase par ligne. Une phrase qui énumère au moins trois
  // éléments séparés par « ; » devient une liste : son introduction (jusqu'au « : » qui précède
  // la liste) sur une ligne, puis un élément par ligne précédé de « - ». Une coupure ne se fait
  // qu'après un point suivi d'une majuscule : « art. 39 » ou « 6,8 / 9,7 » ne sont pas coupés.
  // La note copiée garde ces retours à la ligne. Dans une note, les milliers sont séparés par un
  // point (« 7.200,00 ») : l'espace fine insécable que mettent affiche() et les formats des pages
  // devient « . » ; une espace ordinaire entre deux nombres (« T2 2025 136,81 ») reste.
  function aLaLigne(texte) {
    if (!texte) return texte;
    return String(texte).replace(/(\d)[\u202f\u00a0](?=\d{3}(?!\d))/g, "$1.").split("\n").map(function (bloc) {
      // Découpe après « . » suivi d'une majuscule, ou après un chiffre suivi de « . » puis d'un
      // chiffre (« au 26/09/2026. 3 écritures »), sans « lookbehind », que d'anciens Safari ignorent.
      var phrases = bloc.replace(/\. (?=[A-ZÀ-ÖØ-ÞŒ«(])/g, ".\u0001").replace(/(\d)\. (?=\d)/g, "$1.\u0001").split("\u0001");
      return phrases.map(function (phrase) {
        var elements = phrase.split(" ; ");
        if (elements.length < 2) return phrase;
        if (elements.length < 3) return elements.join(" ;\n");
        var deux = elements[0].lastIndexOf(" : "), intro = "";
        if (deux !== -1) { intro = elements[0].slice(0, deux) + " :\n"; elements[0] = elements[0].slice(deux + 3); }
        return intro + elements.map(function (e, k) { return "- " + e + (k < elements.length - 1 ? " ;" : ""); }).join("\n");
      }).join("\n");
    }).join("\n");
  }

  // Calculs d'une note (« 7 200,00 Euros x 50 % = 3 600,00 Euros », « (8 000 km x 0,357) + 1 395 »),
  // affichés en bleu gras. Un calcul : des opérandes (montant avec son unité, code de case suivi
  // d'un montant comme « BK 15 000,00 », mots suivis d'un montant comme « somme des crédits
  // 20,00 Euros », ou mot seul comme « solde ») reliés par x, /, +, - ou =, avec au moins un =,
  // un x ou un / : « compte 445660 - Restaurant » ou « 13/06/2026 » ne sont pas des calculs.
  var CALCUL = (function () {
    var nb = "\\(*\\d+(?:[. \\u202f\\u00a0]\\d{3})*(?:,\\d+)?(?:[ \\u00a0]?(?:Euros|€\\/m2|€|m2|%|km|jours?|lavages?|ans))?\\)*";
    var mots = "[a-zà-ÿœ']+(?: [a-zà-ÿœ']+){0,3}";
    // Le premier opérande n'est jamais précédé de mots (« coefficients 6,8 / 9,7 » -> « 6,8 / 9,7 ») ;
    // les suivants peuvent l'être (« - somme des crédits 20,00 Euros », « - abattement de 26 % … »).
    var premier = "(?:\\(*[A-Z]{2} " + nb + "|" + nb + "|\\(*[a-zà-ÿœ]+\\)*)";
    var operande = "(?:\\(*[A-Z]{2} " + nb + "|\\(*" + mots + " " + nb + "(?: " + nb + ")?|" + nb + "|\\(*[a-zà-ÿœ]+\\)*)";
    return new RegExp(premier + "(?: (?:x|×|/|\\+|-|=) " + operande + ")+", "g");
  })();
  // Petits mots qu'un calcul ne garde pas en tête (« soit 48 lavages x 4,00 » -> « 48 lavages… »).
  var MOTS_VIDES = /^(?:(?:de|du|des|d'|le|la|les|l'|à|au|aux|pour|par|sur|en|et|soit|porté|portée|portés|portées) )+/;
  function calculs(texte) {
    var morceaux = [], debut = 0, m;
    CALCUL.lastIndex = 0;
    while ((m = CALCUL.exec(texte))) {
      var i = m.index, t = m[0];
      // Pas de départ au milieu d'un mot (« omme des… » dans « Somme des… »).
      if (i > 0 && /[A-Za-zÀ-ÿœ']/.test(texte.charAt(i - 1))) { CALCUL.lastIndex = i + 1; continue; }
      if (!/ (?:=|x|×|\/) /.test(t) || !/\d/.test(t)) continue;
      var vide = t.match(MOTS_VIDES);
      if (vide) { i += vide[0].length; t = t.slice(vide[0].length); }
      // Un mot suivi de « = » en tête est le nom du résultat (« mensuel = 14,50… »), pas un opérande.
      var nomResultat = t.match(/^[a-zà-ÿœ']+ = (?=\S)/);
      if (nomResultat && /\d/.test(t.charAt(nomResultat[0].length)) ) { i += nomResultat[0].length; t = t.slice(nomResultat[0].length); }
      morceaux.push({ texte: texte.slice(debut, i) }, { texte: t, calcul: true });
      debut = i + t.length;
    }
    morceaux.push({ texte: texte.slice(debut) });
    return morceaux;
  }
  // Affiche une note dans son cadre : texte brut (retours à la ligne compris), calculs en
  // <strong class="calcul">. Rien n'est interprété comme du HTML.
  function afficheNote(cadre, texte) {
    cadre.textContent = "";
    calculs(String(texte || "").replace(/ ([%€])/g, "\u00a0$1")).forEach(function (m) {
      if (!m.texte) return;
      if (m.calcul) { var s = document.createElement("strong"); s.className = "calcul"; s.textContent = m.texte; cadre.appendChild(s); }
      else cadre.appendChild(document.createTextNode(m.texte));
    });
  }

  // Étiquette du type d'outil (Calcul, Balance, Détail d'un compte) : sur la page de l'outil, à la
  // suite du surtitre au-dessus du titre ; sur l'accueil, sur la carte de chaque outil.
  function etiquettesType() {
    var tous = OUTILS.concat(ANALYSE, FEC_OUTIL);
    var pro = OUTILS.concat(ANALYSE, FEC_OUTIL, REFERENTIEL, WIKI_OUTIL).filter(function (o) { return o.pro; });
    var etiquette = function (outil) {
      var t = TYPES[outil.type];
      if (!t) return null;
      var e = document.createElement("span");
      e.className = "type-outil type-" + outil.type;
      e.innerHTML = (outil.type === "calcul" ? icone("exposant", 12) : "") + "<span></span>";
      e.lastChild.textContent = t.nom;
      e.title = t.aide;
      return e;
    };
    var page = location.pathname.split("/").pop() || "index.html";
    var outil = tous.filter(function (o) { return o.fichier === page; })[0];
    var surtitre = document.querySelector("main .conteneur > .eyebrow");
    if (outil && surtitre) { var e = etiquette(outil); if (e) surtitre.appendChild(e); }
    // Repère « Local » : même icône et même mot sur chaque outil ; il mène à la page Sécurité.
    if (outil && surtitre) {
      var l = document.createElement("a");
      l.className = "repere-local";
      l.href = "securite.html#verifier";
      l.title = "Calcul sur votre poste : vos saisies et vos fichiers ne sont jamais envoyés. Règles fixes, sans intelligence artificielle.";
      l.innerHTML = icone("securite", 12) + "<span>Local</span>";
      surtitre.appendChild(l);
      brancheLocal(l, true);   // le lien reste pour une ouverture dans un nouvel onglet
    }
    Array.prototype.forEach.call(document.querySelectorAll("a.carte[href]"), function (carte) {
      var o = tous.filter(function (x) { return x.fichier === carte.getAttribute("href"); })[0];
      var e = o && etiquette(o), suite = carte.querySelector(".suite");
      if (e) carte.insertBefore(e, suite);
    });
    tous.filter(estNouveau).forEach(function (o) {
      if (o.fichier === page && surtitre) surtitre.insertAdjacentHTML("beforeend", PASTILLE_NOUVEAU);
      Array.prototype.forEach.call(document.querySelectorAll('a.carte[href="' + o.fichier + '"] strong'), function (nom) {
        nom.insertAdjacentHTML("beforeend", " " + PASTILLE_NOUVEAU);
      });
    });
    // Pastille PRO : sur la page de l'outil, en dernier à la suite du surtitre, après « Nouveau » ; sur l'accueil, à côté du nom.
    pro.forEach(function (o) {
      if (o.fichier === page && surtitre) surtitre.insertAdjacentHTML("beforeend", PASTILLE_PRO);
      Array.prototype.forEach.call(document.querySelectorAll('a.carte[href="' + o.fichier + '"] strong'), function (nom) {
        nom.insertAdjacentHTML("beforeend", " " + PASTILLE_PRO);
      });
    });
    tous.filter(function (o) { return o.beta && !o.pro; }).forEach(function (o) {
      if (o.fichier === page && surtitre) surtitre.insertAdjacentHTML("beforeend", PASTILLE_BETA);
      Array.prototype.forEach.call(document.querySelectorAll('a.carte[href="' + o.fichier + '"] strong'), function (nom) {
        nom.insertAdjacentHTML("beforeend", " " + PASTILLE_BETA);
      });
    });
  }

  // Après une mise à jour du site, une fois : « Nouveau dans la 1.95 », avec les premières lignes
  // de la version dans versions.html et un lien vers le journal. Pas à la toute première visite.
  function nouveautes() {
    var CLE = "mini-outils-version-vue", vue = null;
    try { vue = localStorage.getItem(CLE); localStorage.setItem(CLE, VERSION); } catch (e) { return; }
    if (!vue || vue === VERSION || pageCourante() === "versions.html") return;
    // Espace client (outils des clients) : les nouveautés du site ne les concernent pas.
    if (document.body.classList.contains("espace-client")) return;
    var numero = VERSION.split(".").slice(0, 2).join(".");
    fetch("versions.html").then(function (r) { return r.ok ? r.text() : ""; }).then(function (html) {
      var d = new DOMParser().parseFromString(html, "text/html");
      var bloc = d.querySelector(".version-bloc");
      var lignes = bloc ? Array.prototype.slice.call(bloc.querySelectorAll("li"), 0, 3) : [];
      if (!lignes.length) return;
      var m = document.createElement("div");
      m.id = "nouveautes";
      m.setAttribute("role", "status");
      m.innerHTML = '<div class="nouveautes-tete"><strong></strong><button type="button" class="btn-icone-seule" aria-label="Fermer">' + icone("fermer", 16) + '</button></div>' +
        '<ul></ul><a href="versions.html">Tout le journal des versions</a>';
      m.querySelector("strong").textContent = "Nouveau dans la " + numero;
      var ul = m.querySelector("ul");
      lignes.forEach(function (li) { var x = document.createElement("li"); x.textContent = li.textContent.trim(); ul.appendChild(x); });
      m.querySelector("button").addEventListener("click", function () { m.remove(); });
      document.body.appendChild(m);
    }).catch(function () {});
  }

  // Ajoute « Réinitialiser » en tête du premier panneau de saisie : tous les champs
  // reprennent les données de départ de l'outil (exemple compris), puis le calcul est relancé.
  // Ces valeurs sont relevées une fois la page chargée, après que son propre script a rempli
  // ses champs. Une page qui garde un choix en mémoire hors des champs (ligne ou journal
  // cochés dans un tableau) écoute l'évènement « mini-outils-reinitialise », envoyé quand les
  // champs ont repris leurs valeurs et avant que le calcul soit relancé. « Vider » envoie de même
  // « mini-outils-vide », une fois les champs effacés.
  var valeursDepart = null;
  // Champs remplis d'avance qui ne sont pas un exemple : comptes, seuils, taux légaux, réglages. Les autres textes, montants et
  // dates de départ sont l'exemple : effacés quand une comptabilité donne la société, signalés quand ils se mêlent à une saisie.
  var REGLAGES = /^(cpt|compte|pref|piece|seuil|delai|tauxTva|tauxTravaux|tauxDed|tauxTerrain|tauxDutreil|tauxAT|banque$|defaut$|maxLignes|maxPieces|recurrence|ecart|hausse|pct|dur\d|nom\d|coefAdmission|multiple|factures|emol|plafondCaisse|annee|qp1|lot1|cv$|part$)/;
  var REGLAGES_NON = { "interets-courus.html": ["taux"], "fnp.html": ["cptCharge"], "abo-mensuel.html": ["cptPrincipal", "piece"], "analyse-achats.html": ["compte"], "dates-week-end.html": ["compte"],
    "medecins-secteur1.html": ["cpt1", "nom1", "cpt2", "nom2"], "loyer-bureau.html": ["piece"], "tvs.html": ["cv"], "releve-carte.html": ["piece"] };
  var REGLAGES_PLUS = { "revalorisation-loyer.html": ["taux"], "resiliation-mission.html": ["date", "lieu"], "abo-mensuel.html": ["mois"], "loyer-bureau.html": ["charges", "mois"], "rem-gerance.html": ["mois", "taux"], "extournes.html": ["prefixe"] };
  function estReglage(id) {
    var page = pageCourante();
    return (REGLAGES_NON[page] || []).indexOf(id) === -1 && ((REGLAGES_PLUS[page] || []).indexOf(id) !== -1 || REGLAGES.test(id));
  }
  function champTape(c) { return !!c.id && c.matches("textarea, input:not([type=checkbox], [type=radio], [type=file], [type=hidden], [type=search], [type=range])"); }
  function enExemple(c) { return champTape(c) && !!valeursDepart && !!String(valeursDepart[c.id] || "").trim() && c.value === valeursDepart[c.id] && !estReglage(c.id); }
  var videMuet = false;   // l'outil se vide de lui-même : ni message, ni déplacement du curseur
  // Efface l'exemple et garde les réglages.
  function videExemple() {
    var v = $("vider"), gardes = [];
    if (!v) return;
    Array.prototype.forEach.call(document.querySelectorAll("#contenu input[id], #contenu textarea[id]"), function (c) { if (champTape(c) && c.value && estReglage(c.id)) gardes.push([c, c.value]); });
    videMuet = true;
    try { v.click(); } finally { videMuet = false; }
    gardes.forEach(function (x) { if (x[0].value !== x[1]) ecritChamp(x[0], x[1]); });
  }
  function ecritChamp(c, v) { c.value = v; ["input", "change"].forEach(function (t) { c.dispatchEvent(new Event(t, { bubbles: true })); }); }
  function reinitialisation() {
    var champs = document.querySelectorAll("#contenu input, #contenu select, #contenu textarea");
    if (!champs.length) return;
    var panneau = champs[0].closest(".panel");
    if (!panneau) return;   // page sans cadre de saisie (référentiel) : pas de bouton
    var titre = panneau.querySelector(".eyebrow");
    if (!titre) return;     // cadre sans surtitre (connexion) : pas de bouton
    var barre = document.createElement("div");
    barre.className = "barre";
    titre.parentNode.insertBefore(barre, titre);
    barre.appendChild(titre);
    var bouton = document.createElement("button");
    bouton.type = "button";
    bouton.id = "reinit";
    bouton.className = "btn ghost btn-icone";
    bouton.innerHTML = ICONE_REINIT + "Remettre l'exemple";
    bouton.title = "Remettre les données d'exemple de l'outil";
    barre.appendChild(bouton);
    // « Vider » : efface tout ce qui se tape (textes, nombres, dates, listes collées) ; les choix
    // (listes, cases, segments) gardent leur valeur. Pour partir d'une page blanche sans risquer
    // de garder un montant de l'exemple.
    var vider = document.createElement("button");
    vider.type = "button";
    vider.id = "vider";
    vider.className = "btn ghost btn-icone";
    vider.innerHTML = icone("fermer", 16) + "Vider";
    vider.title = "Effacer toutes les saisies de l'outil";
    barre.appendChild(vider);
    // Étiquette « Exemple » sur le premier cadre, tant que les champs portent les données de départ.
    var etiquette = document.createElement("span");
    etiquette.className = "pastille-exemple";
    etiquette.textContent = "Exemple";
    etiquette.title = "Les champs contiennent des données d'exemple : remplacez-les, ou choisissez « Vider » dans l'onglet « Dossier ».";
    titre.appendChild(etiquette);
    // Première visite de cet outil sur ce poste : une ligne dit comment s'en servir, une seule fois.
    var CLE_VU = "mini-outils-outils-vus", vus = {};
    try { vus = JSON.parse(localStorage.getItem(CLE_VU) || "{}") || {}; } catch (e) {}
    var ici = outilPage(), pp = null;
    if (ici && !vus[ici.fichier]) {
      vus[ici.fichier] = 1;
      try { localStorage.setItem(CLE_VU, JSON.stringify(vus)); } catch (e) {}
      pp = document.createElement("p");
      pp.className = "message premiers-pas";
      pp.innerHTML = icone("info", 16) + "<span>Les champs contiennent un exemple. Regardez le résultat, puis remplacez par votre cas : le calcul suit chaque saisie.</span>";
      var cadre1 = titre.closest(".panel") || titre.parentNode;
      cadre1.insertBefore(pp, (titre.closest(".barre") || titre).nextSibling);
    }
    // Données de départ : relevées au chargement complet de la page. Un champ de fichier ne
    // peut pas être rempli par le script : il est seulement vidé.
    // La liste des champs est relue ici et à chaque clic : une page peut créer des champs dans son
    // script (postes de la CFE, comptes, capitaux propres), après l'appel de cette fonction. Un champ
    // créé par le script sans identifiant est une ligne d'un tableau : c'est la page qui la redessine.
    var estCase = function (c) { return c.type === "checkbox" || c.type === "radio"; };
    var valeur = function (c) { return estCase(c) ? c.checked : c.value; };
    var champsSuivis = function () {
      return Array.prototype.filter.call(document.querySelectorAll("#contenu input, #contenu select, #contenu textarea"), function (c) {
        return c.id || Array.prototype.indexOf.call(champs, c) !== -1;
      });
    };
    var sansExemple = false, retireExemple = function () { etiquette.hidden = true; if (pp) pp.hidden = true; };
    var depart = null;   // [{ c: champ, v: valeur de départ }]
    var releve = function () {
      valeursDepart = {};   // par identifiant, pour la réouverture d'un dossier (dossiers.js)
      depart = champsSuivis().map(function (c) {
        if (c.id && c.type !== "file") valeursDepart[c.id] = valeur(c);
        return { c: c, v: valeur(c) };
      });
      // Outil sans exemple (champs à taper, tous vides) : ni étiquette, ni message.
      var aTaper = depart.filter(function (d) { return d.c.matches("textarea, input:not([type=checkbox], [type=radio], [type=file], [type=hidden], [type=search], [type=range])"); });
      sansExemple = aTaper.length > 0 && !aTaper.some(function (d) { return d.v.trim(); });
      if (sansExemple) retireExemple();
    };
    // Un fichier déposé remplace l'exemple, même si aucun champ n'a changé.
    var depot = false;
    var majEtiquette = function () {
      if (!depart) return;
      etiquette.hidden = sansExemple || depot || depart.some(function (d) { return d.c.type !== "file" && valeur(d.c) !== d.v; });
      // Le message part à la première modification et ne revient qu'avec « Remettre l'exemple » : pas de va-et-vient pendant la frappe.
      if (pp && etiquette.hidden) pp.hidden = true;
      melange();
    };
    // L'exemple ne se mélange plus au dossier : dès qu'un champ change, ceux qui portent encore l'exemple se colorent et se comptent.
    // Un champ retapé par l'utilisateur est le sien, même si sa valeur est celle de l'exemple.
    var retapes = [], colores = [], reste = document.createElement("button"), sansMelange = false;
    reste.type = "button"; reste.className = "reste-exemple"; reste.hidden = true;
    barre.insertBefore(reste, bouton);
    var melange = function () {
      var touche = depart && !sansMelange && !depot && !sansExemple && etiquette.hidden;
      var l = touche ? champsSuivis().filter(function (c) { return enExemple(c) && !c.readOnly && !c.disabled && retapes.indexOf(c) === -1 && c.getClientRects().length; }) : [];
      // Rien de gardé de la saisie (tout est encore à l'exemple, ou tout a été vidé) : pas de mélange.
      colores.forEach(function (c) { if (l.indexOf(c) === -1) c.classList.remove("champ-exemple"); });
      l.forEach(function (c) { c.classList.add("champ-exemple"); });
      colores = l;
      reste.hidden = !l.length;
      reste.innerHTML = icone("fermer", 14) + "<span></span>";
      reste.lastChild.textContent = "Vider " + (l.length > 1 ? "les " + l.length + " champs d'exemple" : "le champ d'exemple");
      reste.title = l.map(nomChamp).join(", ");
    };
    var nomChamp = function (c) { var e = document.querySelector('label[for="' + c.id + '"]'), t = e && Array.prototype.filter.call(e.childNodes, function (n) { return n.nodeType === 3; })[0]; return (t ? t.textContent : e ? e.textContent : c.getAttribute("aria-label") || c.id).replace(/\s+/g, " ").trim(); };
    reste.addEventListener("click", function () {
      var l = colores.map(function (c) { return [c, c.value]; });
      l.forEach(function (x) { ecritChamp(x[0], ""); });
      annulable("Champs d'exemple vidés.", function () { l.forEach(function (x) { ecritChamp(x[0], x[1]); }); });
    });
    document.addEventListener("input", function (e) { if (e.isTrusted && e.target.id && retapes.indexOf(e.target) === -1) { retapes.push(e.target); melange(); } });
    document.addEventListener("mini-outils-dossier-ouvert", function () { sansMelange = true; melange(); });
    document.addEventListener("mini-outils-vide", function () { retapes = []; });
    // Ce qui vient encore de l'exemple, lu et remis avec les saisies (instantane et rappelle, dossiers.js) : après « Annuler », l'avertissement revient.
    litExemple = function (e) {
      if (!e) return { sansMelange: sansMelange, depot: depot, retapes: retapes.slice() };
      sansMelange = e.sansMelange; depot = e.depot; retapes = e.retapes.slice();
      majEtiquette(); melange();
      if (pp) pp.hidden = etiquette.hidden;
    };
    // Copie, mise de côté, PDF, classeur : l'outil le dit avant de laisser partir un montant qui tient encore de l'exemple.
    window.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("#copier, #copierNote, #empiler, [id^=pdf], #excel, .ba-vue:is(#ongletPdfMenu, #ongletExcelMenu) .ba-ligne");
      if (!b || b.disabled || !e.isTrusted && !parCommande || !colores.length) return;
      e.stopImmediatePropagation(); e.preventDefault();
      var l = colores.slice(), noms = l.map(nomChamp), copie = /^(copier|empiler)/.test(b.id);
      confirmer(l.length > 1 ? l.length + " champs portent encore l'exemple" : "Un champ porte encore l'exemple", noms.slice(0, 6).join(", ") + (noms.length > 6 ? " et " + (noms.length - 6) + " autres" : "") + ". Le résultat peut en dépendre : videz-" + (l.length > 1 ? "les" : "le") + " ou remplacez-" + (l.length > 1 ? "les" : "le") + " avant " + (copie ? "de copier" : "de faire le document") + ".", copie ? "Copier quand même" : "Continuer", function () { retapes = retapes.concat(l); melange(); b.click(); }, true);
    }, true);
    document.addEventListener("mini-outils-dossier-ouvert", majEtiquette);
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", releve);
    else setTimeout(releve, 0);
    document.addEventListener("input", majEtiquette);
    document.addEventListener("change", majEtiquette);
    document.addEventListener("mini-outils-depot", function () {
      depot = true;
      retireExemple();
    });
    vider.addEventListener("click", function () {
      champsSuivis().forEach(function (c) {
        if (c.tagName === "SELECT" || c.type === "checkbox" || c.type === "radio" || c.type === "hidden" || c.readOnly || c.disabled) return;
        if (c.closest("#menu, .recherche-liste")) return;
        c.value = "";
        c.dispatchEvent(new Event("input", { bubbles: true }));
        c.dispatchEvent(new Event("change", { bubbles: true }));
      });
      document.dispatchEvent(new Event("mini-outils-vide"));
      majEtiquette();
      var premier = Array.prototype.filter.call(champs, function (c) { return c.offsetParent && !c.readOnly && c.tagName !== "SELECT"; })[0];
      if (premier && !videMuet) premier.focus();
    });
    bouton.addEventListener("click", function () {
      if (!depart) releve();
      var pose = function (d) {
        if (estCase(d.c)) d.c.checked = d.v;
        else d.c.value = d.c.type === "file" ? "" : d.v;
      };
      depart.forEach(pose);
      document.dispatchEvent(new Event("mini-outils-reinitialise"));
      depot = false;
      depart.forEach(function (d) {
        d.c.dispatchEvent(new Event("input", { bubbles: true }));
        if (d.c.tagName === "SELECT" || estCase(d.c)) d.c.dispatchEvent(new Event("change", { bubbles: true }));
      });
      // Un champ réécrit au passage par la page (curseur et montant de « Votre répartition »,
      // Rémunération du dirigeant) est reposé puis validé, comme à la réouverture d'un dossier.
      depart.forEach(function (d) {
        if (d.c.type === "file" || valeur(d.c) === d.v) return;
        pose(d);
        d.c.dispatchEvent(new Event("input", { bubbles: true }));
        if (d.c.tagName !== "SELECT" && !estCase(d.c)) d.c.dispatchEvent(new Event("change", { bubbles: true }));
      });
      etiquette.hidden = sansExemple; sansMelange = false; retapes = []; melange();
      if (pp) pp.hidden = sansExemple;
      champs[0].focus();
    });
  }

  // Calendrier maison : remplace celui du navigateur, qui ne peut pas être mis aux
  // couleurs de la page. Chaque <input type="date"> devient un champ JJ/MM/AAAA
  // avec un bouton qui ouvre le calendrier ; la saisie au clavier reste possible.
  function calendrier() {
    var MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
                "septembre", "octobre", "novembre", "décembre"];
    var JOURS = ["lu", "ma", "me", "je", "ve", "sa", "di"];
    var ouvert = null;

    function fermer() {
      if (!ouvert) return;
      ouvert.pop.remove();
      ouvert.bouton.setAttribute("aria-expanded", "false");
      ouvert = null;
    }
    function el(balise, classe, texte) {
      var e = document.createElement(balise);
      if (classe) e.className = classe;
      if (texte !== undefined) e.textContent = texte;
      if (balise === "button") e.type = "button";
      return e;
    }
    function choisir(champ, valeur) {
      champ.value = valeur;
      champ.dispatchEvent(new Event("input", { bubbles: true }));
      fermer();
      champ.focus();
    }

    function ouvrir(champ, bouton, cadre) {
      fermer();
      var auj = new Date();
      auj = { a: auj.getFullYear(), m: auj.getMonth() + 1, j: auj.getDate() };
      var choisi = lireDate(champ.value);
      var vue = choisi ? { a: choisi.a, m: choisi.m } : { a: auj.a, m: auj.m };
      var pop = el("div", "cal");
      pop.setAttribute("role", "dialog");
      pop.setAttribute("aria-label", "Choisir une date");

      // focusNav : libellé du bouton de navigation à refocaliser après le redessin.
      function dessine(focusNav) {
        pop.textContent = "";
        var tete = el("div", "cal-tete");
        var titre = el("span", "cal-titre");
        titre.appendChild(document.createTextNode(MOIS[vue.m - 1] + " "));
        titre.appendChild(el("em", "", String(vue.a)));
        var nav = el("span", "cal-nav");
        [["caretDoubleGauche", -12, "Année précédente"], ["caretGauche", -1, "Mois précédent"],
         ["caretDroite", 1, "Mois suivant"], ["caretDoubleDroite", 12, "Année suivante"]].forEach(function (n) {
          var b = el("button", "");
          b.innerHTML = icone(n[0], 12);
          b.setAttribute("aria-label", n[2]);
          b.title = n[2];
          b.addEventListener("click", function () {
            var d = decale({ a: vue.a, m: vue.m, j: 1 }, n[1]);
            vue = { a: d.a, m: d.m };
            dessine(n[2]);
          });
          nav.appendChild(b);
        });
        tete.appendChild(titre);
        tete.appendChild(nav);
        pop.appendChild(tete);

        var grille = el("div", "cal-grille");
        JOURS.forEach(function (j) { grille.appendChild(el("span", "cal-jour-nom", j)); });
        // La grille commence au lundi de la semaine du 1er et montre 6 semaines.
        var premier = new Date(vue.a, vue.m - 1, 1);
        var depart = 1 - (premier.getDay() + 6) % 7;
        for (var i = 0; i < 42; i++) {
          var d = new Date(vue.a, vue.m - 1, depart + i);
          var j = { a: d.getFullYear(), m: d.getMonth() + 1, j: d.getDate() };
          var b = el("button", "cal-jour", String(j.j));
          if (j.m !== vue.m) b.classList.add("hors");
          if (j.a === auj.a && j.m === auj.m && j.j === auj.j) { b.classList.add("auj"); b.setAttribute("aria-current", "date"); }
          if (choisi && j.a === choisi.a && j.m === choisi.m && j.j === choisi.j) {
            b.classList.add("choisi");
            b.setAttribute("aria-pressed", "true");
          }
          b.setAttribute("aria-label", j.j + " " + MOIS[j.m - 1] + " " + j.a);
          b.addEventListener("click", (function (date) {
            return function () { choisir(champ, dateFr(date)); };
          })(j));
          grille.appendChild(b);
        }
        pop.appendChild(grille);

        var pied = el("div", "cal-pied");
        var effacer = el("button", "", "Effacer");
        effacer.addEventListener("click", function () { choisir(champ, ""); });
        var aujourdhui = el("button", "", "Aujourd'hui");
        aujourdhui.addEventListener("click", function () { choisir(champ, dateFr(auj)); });
        pied.appendChild(effacer);
        pied.appendChild(aujourdhui);
        pop.appendChild(pied);
        // Le bouton cliqué a été recréé : le focus y revient, au lieu de tomber sur la page.
        if (focusNav) { var f = pop.querySelector('.cal-nav [aria-label="' + focusNav + '"]'); if (f) f.focus(); }
      }

      dessine();
      cadre.appendChild(pop);
      bouton.setAttribute("aria-expanded", "true");
      ouvert = { pop: pop, bouton: bouton, cadre: cadre };
    }

    Array.prototype.forEach.call(document.querySelectorAll('input[type="date"]'), function (champ) {
      var depart = lireDate(champ.value);
      champ.type = "text";
      champ.value = depart ? dateFr(depart) : "";
      champ.placeholder = "jj/mm/aaaa";
      champ.inputMode = "numeric";
      champ.autocomplete = "off";
      champ.maxLength = 10;
      var cadre = el("span", "date-champ");
      champ.parentNode.insertBefore(cadre, champ);
      cadre.appendChild(champ);
      var bouton = el("button", "cal-bouton");
      // Nom propre à chaque champ : « Ouvrir le calendrier : Date de clôture ».
      var etiquette = champ.id && document.querySelector('label[for="' + champ.id + '"]');
      var nomChamp = etiquette ? etiquette.textContent.replace(/\s+/g, " ").trim() : "";
      bouton.setAttribute("aria-label", "Ouvrir le calendrier" + (nomChamp ? " : " + nomChamp : ""));
      bouton.setAttribute("aria-expanded", "false");
      bouton.title = "Ouvrir le calendrier";
      bouton.innerHTML = icone("calendrier", 16);
      cadre.appendChild(bouton);
      bouton.addEventListener("click", function () {
        if (ouvert && ouvert.cadre === cadre) fermer(); else ouvrir(champ, bouton, cadre);
      });
      // Sortie du calendrier à la tabulation : il se referme.
      cadre.addEventListener("focusout", function (e) {
        if (ouvert && ouvert.cadre === cadre && e.relatedTarget && !cadre.contains(e.relatedTarget)) fermer();
      });
      // Une date tapée au clavier est remise au format JJ/MM/AAAA en quittant la case.
      champ.addEventListener("blur", function () {
        var d = lireDate(champ.value);
        if (d) champ.value = dateFr(d);
      });
    });
    document.addEventListener("mousedown", function (e) {
      if (ouvert && !ouvert.cadre.contains(e.target)) fermer();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && ouvert) { var b = ouvert.bouton; fermer(); b.focus(); }
    });
  }

  // Application installable (PWA) : le service worker met les pages en cache pour un
  // usage hors ligne. Il ne fonctionne que servi en https ou sur localhost, pas en
  // ouvrant le fichier par double-clic.
  var enLigne = /^https?:$/.test(location.protocol);
  if ("serviceWorker" in navigator && enLigne) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(function (reg) {
        document.addEventListener("visibilitychange", function () {
          if (document.visibilityState === "visible") reg.update().catch(function () {});
        });
      }).catch(function () {});
    });
  }

  // Mise à jour automatique : à l'ouverture et à chaque retour sur la page, on compare
  // la version chargée à celle du serveur. Si elle a changé, la page se recharge seule,
  // sauf si une saisie est en cours : dans ce cas un bandeau propose la mise à jour.
  // Un fichier déposé ou choisi compte aussi : il ne survit pas à un rechargement.
  var saisieEnCours = false, fichierDepose = false;
  document.addEventListener("input", function () { saisieEnCours = true; }, true);
  function noteDepot(fichiers) {
    // Un fichier « .ariane » est un enregistrement : il remplit les champs, rien ne sera à redéposer.
    if (!Array.prototype.some.call(fichiers || [], function (f) { return !/\.ariane$/i.test(f.name); })) return;
    saisieEnCours = fichierDepose = true;
    document.dispatchEvent(new Event("mini-outils-depot"));
    var b = document.querySelector(".maj");
    if (b) b.firstChild.textContent = texteMaj(b.getAttribute("data-version"));
  }
  document.addEventListener("drop", function (e) {
    if (!e.dataTransfer || !e.target.closest || !e.target.closest("#contenu, dialog")) return;
    var l = Array.prototype.slice.call(e.dataTransfer.files);
    // Compté seulement si une zone de l'outil l'a pris : ailleurs dans la page, rien n'est lu.
    setTimeout(function () { if (e.defaultPrevented && !e.horsZone) noteDepot(l); }, 0);
  }, true);

  // ---------- Fichier déposé hors d'une zone de dépôt ----------
  // Un FEC propose le Lecteur de FEC, un PDF une courte liste d'outils ; rien ne s'ouvre sans accord. Sans cela, le
  // navigateur quitterait la page pour afficher le fichier. Les « .ariane » passent avant (dossiers.js).
  // Le fichier rejoint l'autre page par une base du navigateur, effacée dès la lecture : il ne quitte pas le poste.
  var DEPOTS_PDF = [["recap-ca3.html", "Déclarations de TVA"], ["cotisations-urssaf.html", "Courrier de cotisations"], ["releve-carte.html", "Relevé de carte bancaire"]];
  var LIT_FEC = ["tableau-2072.html", "tableau-flux-tresorerie.html", "resultat-exceptionnel.html", "conventions-reglementees.html", "navigateur-fec.html", "controle-coherence.html", "supervision-tenue.html", "minotaure.html", "cutoff.html"];
  var CLE_DEPOT = "mini-outils-depot-attente", BASE_DEPOT = "mini-outils-depot";
  function pageCourante() { return location.pathname.split("/").pop() || "index.html"; }
  function entreeFichier() {
    var c = document.querySelector("input.lecteur-fichier");
    return c && !c.closest("[inert]") ? c : null;
  }
  function accepte(entree, f) {
    var ext = (/\.[a-z0-9]+$/i.exec(f.name) || [""])[0].toLowerCase();
    return !!ext && (entree.accept || "").toLowerCase().split(/\s*,\s*/).some(function (a) { return a === ext || (a === "image/*" && /^image\//.test(f.type)) || (a && a === f.type); });
  }
  // PDF qui porte les saisies d'un outil en pièce jointe (justificatif exporté par le site, pdf.js).
  function porteSaisies(f) {
    return f.arrayBuffer().then(function (t) { return /\/application#2[Ff]x-mini-outils/.test(new TextDecoder("latin1").decode(t)); }).catch(function () { return false; });
  }
  function natureFichier(f) {
    if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") return porteSaisies(f).then(function (oui) { return oui ? "saisies" : "pdf"; });
    if (/\.cds$/i.test(f.name)) return Promise.resolve("acd");
    if (!/\.(txt|csv|tsv)$/i.test(f.name)) return Promise.resolve("");
    if (/^\d{9}FEC\d{8}/i.test(f.name)) return Promise.resolve("fec");
    return f.slice(0, 2000).text().then(function (t) { return /JournalCode/i.test(t) && /CompteNum/i.test(t) ? "fec" : ""; }, function () { return ""; });
  }
  function donneFichiers(entree, l) {
    var t = new DataTransfer();
    (entree.multiple ? l : l.slice(0, 1)).forEach(function (f) { t.items.add(f); });
    entree.files = t.files;
    entree.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function baseDepot(faire) {
    return new Promise(function (ok, ko) {
      var d = indexedDB.open(BASE_DEPOT, 1);
      d.onupgradeneeded = function () { d.result.createObjectStore("fichiers"); };
      d.onerror = function () { ko(d.error); };
      d.onsuccess = function () {
        var b = d.result, t = b.transaction("fichiers", "readwrite"), r = faire(t.objectStore("fichiers"));
        t.oncomplete = function () { b.close(); ok(r && r.result); };
        t.onerror = t.onabort = function () { b.close(); ko(t.error); };
      };
    });
  }
  function effaceDepot() { try { localStorage.removeItem(CLE_DEPOT); indexedDB.deleteDatabase(BASE_DEPOT); } catch (e) {} }
  function envoieFichiers(l, page) {
    try { localStorage.setItem(CLE_DEPOT, String(Date.now())); } catch (e) {}
    baseDepot(function (m) { return m.put(l, "attente"); }).then(function () {
      sessionStorage.setItem(CLE_DEPOT, page);
      location.href = page;
    }).catch(function () { effaceDepot(); notifie("Le fichier n'a pas pu être transmis. Recommencez, ou ouvrez-le dans le menu.", { erreur: true, duree: 9000 }); });
  }
  // À l'arrivée dans l'outil : le fichier est remis à sa zone de dépôt, comme s'il y avait été déposé.
  function recoitFichiers() {
    var page = null, depuis = 0;
    try { page = sessionStorage.getItem(CLE_DEPOT); sessionStorage.removeItem(CLE_DEPOT); depuis = +localStorage.getItem(CLE_DEPOT) || 0; } catch (e) { return; }
    if (page !== pageCourante()) { if (depuis && Date.now() - depuis > 60000) effaceDepot(); return; }
    baseDepot(function (m) { return m.get("attente"); }).then(function (l) {
      effaceDepot();
      if (!l || !l.length) return;
      var c = entreeFichier();
      if (c) donneFichiers(c, l);
    }).catch(effaceDepot);
  }
  // ---------- « Naviguer dans ce FEC » ----------
  // Sur un outil qui lit un FEC, les fichiers déposés dans ses zones sont relevés au passage (sélection ou
  // glisser-déposer), sans toucher au code de l'outil. Le bouton, posé sous les zones de dépôt, ouvre le
  // Navigateur de comptabilité dans une nouvelle fenêtre avec ces fichiers : ils passent par une base du navigateur,
  // lue puis effacée par le Navigateur. Rien ne quitte le poste.
  var BASE_NAV = "fil-ariane-navigation", fecDeposes = {};
  function baseNav(faire) {
    return new Promise(function (ok, ko) {
      var d = indexedDB.open(BASE_NAV, 1);
      d.onupgradeneeded = function () { d.result.createObjectStore("fichiers"); };
      d.onerror = function () { ko(d.error); };
      d.onsuccess = function () {
        var b = d.result, t = b.transaction("fichiers", "readwrite"), r = faire(t.objectStore("fichiers"));
        t.oncomplete = function () { b.close(); ok(r && r.result); };
        t.onerror = t.onabort = function () { b.close(); ko(t.error); };
      };
    });
  }
  // Ouvre le Navigateur sur ces fichiers (File ou Blob nommés), dans une nouvelle fenêtre.
  // cible (facultative, 1.191.0) : la ligne à ouvrir dans le Navigateur, { ligne, compte, piece, date } ;
  // il ouvre alors le grand livre du compte et l'écriture de cette ligne.
  function naviguerFec(fichiers, cible) {
    var cle = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    var suite = cible ? "&ecriture=" + encodeURIComponent(JSON.stringify(cible)) : "";
    // Comptabilité ouverte : la nouvelle fenêtre la reprend d'elle-même, avec tous ses exercices.
    if (comptaPosee) { if (!window.open("navigateur-fec.html" + suite.replace("&", "#"), "_blank")) notifie("La nouvelle fenêtre a été bloquée par le navigateur. Autorisez les fenêtres pour ce site, puis recommencez.", { erreur: true, duree: 9000 }); return; }
    baseNav(function (m) { return m.put(fichiers, cle); }).then(function () {
      var w = window.open("navigateur-fec.html#fec=" + cle + suite, "_blank");
      if (!w) notifie("La nouvelle fenêtre a été bloquée par le navigateur. Autorisez les fenêtres pour ce site, puis recommencez.", { erreur: true, duree: 9000 });
    }).catch(function () { notifie("Le FEC n'a pas pu être transmis au Navigateur.", { erreur: true, duree: 9000 }); });
  }
  // Le Navigateur dans une fenêtre à part (pop-up), sans menu ni en-tête, à garder à côté d'un outil. Une seule fenêtre :
  // déjà ouverte, elle revient devant, là où l'on en était, ou passe à la comptabilité ouverte ici si c'en est une autre
  // (chaque fenêtre garde la sienne). fichiers
  // (facultatifs) : ceux que le Navigateur a reçus sans qu'une comptabilité soit ouverte.
  function navigateurAPart(fichiers) {
    var l = Math.min(1280, screen.availWidth - 40), h = Math.min(860, screen.availHeight - 60), deja = false, x = Math.max(0, screen.availWidth - l - 20);
    var f = window.open("", "navigateur-comptabilite", "popup=yes,width=" + l + ",height=" + h + ",left=" + x + ",top=30");
    if (!f) { notifie("La nouvelle fenêtre a été bloquée par le navigateur. Autorisez les fenêtres pour ce site, puis recommencez.", { erreur: true, duree: 9000 }); return; }
    var va = function (suite) { f.location.href = new URL("navigateur-fec.html?fenetre" + suite, location.href).href; f.focus(); };
    if (!fichiers || !fichiers.length) {
      var c = comptaOuverte();
      try {
        var la = JSON.parse(f.sessionStorage.getItem(CLE_COMPTA) || "null");
        deja = !!f.navigateurFec && f.location.search === "?fenetre" && (!c || !!la && la.id === c.id);
        if (c && !deja) f.sessionStorage.setItem(CLE_COMPTA, JSON.stringify(c));
      } catch (e) {}
      if (deja) f.focus(); else va("");
      return;
    }
    var cle = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    baseNav(function (m) { return m.put(fichiers, cle); }).then(function () { va("&depot=" + cle + "#fec=" + cle); })
      .catch(function () { f.close(); notifie("Le FEC n'a pas pu être transmis au Navigateur.", { erreur: true, duree: 9000 }); });
  }
  // Côté Navigateur : les fichiers transmis, puis effacés. La fenêtre peut s'ouvrir avant la fin de
  // l'écriture : quelques essais, une demi-seconde d'écart.
  function fichiersTransmis(cle, essai) {
    essai = essai || 0;
    return baseNav(function (m) { return m.get(cle); }).then(function (l) {
      if (l && l.length) return baseNav(function (m) { return m.delete(cle); }).then(function () { return l; }, function () { return l; });
      if (essai < 6) return new Promise(function (ok) { setTimeout(ok, 500); }).then(function () { return fichiersTransmis(cle, essai + 1); });
      return [];
    });
  }
  // Une ligne du FEC citée par un outil (Minotaure) : ouverte dans le Navigateur, avec le FEC déposé.
  function naviguerEcriture(cible) {
    var l = Object.keys(fecDeposes).map(function (k) { return fecDeposes[k]; });
    if (!l.length) { notifie("Déposez à nouveau le FEC pour ouvrir cette écriture dans le Navigateur.", { erreur: true, duree: 7000 }); return; }
    naviguerFec(l, cible);
  }
  // ---------- « Ouvrir ce FEC dans » (Navigateur de comptabilité, 1.195.0) ----------
  // Outils du menu qui lisent un FEC entier. Pour en ajouter un : sa page ici ; sa zone de dépôt principale porte la
  // classe « lecteur-fichier », celle du FEC N-1 (facultative) l'identifiant « fichierN1 ».
  // OUVRE_AVANT : bouton à presser d'abord, quand la zone de dépôt est dans une fenêtre d'import.
  var RECOIT_FEC = ["minotaure.html", "cutoff.html", "tableau-2072.html", "tableau-flux-tresorerie.html", "resultat-exceptionnel.html", "conventions-reglementees.html", "juridique-annuel.html", "lmnp.html"], OUVRE_AVANT = { "juridique-annuel.html": "#ouvrirImport" };
  function outilsFec() {
    var tous = OUTILS.concat(ANALYSE, FEC_OUTIL);
    return RECOIT_FEC.map(function (p) { return tous.filter(function (o) { return o.fichier === p; })[0]; }).filter(Boolean);
  }
  // Ouvre l'outil dans une nouvelle fenêtre avec ces fichiers, du plus récent (N) au plus ancien, par la même base
  // du navigateur que « Naviguer dans ce FEC » : lue puis effacée à l'arrivée, rien ne quitte le poste.
  function ouvreAvecFec(page, fichiers) {
    if (comptaPosee && LIT_COMPTA.indexOf(page) !== -1) { if (!window.open(page, "_blank")) notifie("La nouvelle fenêtre a été bloquée par le navigateur. Autorisez les fenêtres pour ce site, puis recommencez.", { erreur: true, duree: 9000 }); return; }
    var cle = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    baseNav(function (m) { return m.put(fichiers, cle); }).then(function () {
      var w = window.open(page + "#fec=" + cle, "_blank");
      if (!w) {
        baseNav(function (m) { return m.delete(cle); }).catch(function () {});
        notifie("La nouvelle fenêtre a été bloquée par le navigateur. Autorisez les fenêtres pour ce site, puis recommencez.", { erreur: true, duree: 9000 });
      }
    }).catch(function () { notifie("Le FEC n'a pas pu être transmis à l'outil.", { erreur: true, duree: 9000 }); });
  }
  // Côté outil : le FEC de l'exercice va à sa zone, puis celui de N-1 à la sienne une fois le premier lu.
  function recoitFec() {
    var t = /^#fec=([a-z0-9]+)$/.exec(location.hash);
    if (!t || RECOIT_FEC.indexOf(pageCourante()) === -1) return;
    history.replaceState(history.state, "", location.pathname + location.search);
    var echec = function () { notifie("Le FEC n'a pas pu être transmis. Ouvrez-le dans le menu.", { erreur: true, duree: 9000 }); };
    fichiersTransmis(t[1]).then(function (l) {
      var avant = OUVRE_AVANT[pageCourante()];
      if (l.length && avant) document.querySelector(avant).click();
      var c = entreeFichier(), n1 = $("fichierN1");
      if (!l.length || !c) { echec(); return; }
      donneExercices(c, n1, l);
    }).catch(echec);
  }
  // Le FEC de l'exercice, puis celui de N-1 (s'il y en a un et que l'outil a une zone pour lui) une fois le premier lu.
  function donneExercices(c, n1, l) {
    donneFichiers(c, l.slice(0, 1));
    if (!n1 || !l[1]) return;
    var zone = c.closest(".lecteur-depot"), essais = 0;
    (function attend() {
      if (zone && zone.classList.contains("occupe") && essais++ < 600) setTimeout(attend, 100);
      else donneFichiers(n1, [l[1]]);
    })();
  }
  // ---------- Sauvegarde ACDCompta dans un outil qui lit un FEC (1.207.0) ----------
  // Un « .cds » déposé ou choisi dans un de ces outils est pris au passage, avant l'outil : la sauvegarde est lue,
  // l'exercice demandé s'il y en a plusieurs, puis remis à la zone de dépôt sous la forme d'un FEC (MoteurAcd.versFec),
  // avec celui de N-1 si l'outil le prend. L'outil n'a rien à prévoir, sauf « .cds » dans l'attribut accept de sa zone.
  // Tout nouvel outil qui lit un FEC : sa page dans LIT_CDS. Le Navigateur lit les sauvegardes lui-même.
  var LIT_CDS = ["tableau-2072.html", "tableau-flux-tresorerie.html", "resultat-exceptionnel.html", "conventions-reglementees.html", "controle-coherence.html", "supervision-tenue.html", "minotaure.html", "cutoff.html", "juridique-annuel.html", "lmnp.html"];
  function chargeScript(src) {
    return new Promise(function (ok, ko) {
      var s = document.createElement("script");
      s.src = src; s.onload = ok; s.onerror = function () { s.remove(); ko(new Error("lecture impossible, vérifiez la connexion puis recommencez.")); };
      document.head.appendChild(s);
    });
  }
  function moteurAcd() {
    return (window.MoteurFec ? Promise.resolve() : chargeScript("fec-moteur.js")).then(function () { return window.MoteurAcd ? null : chargeScript("acd-moteur.js"); }).then(function () { return window.MoteurAcd; });
  }
  // Exercice à ouvrir : rend son rang, ou -1 si l'utilisateur annule. Un seul exercice : aucune question.
  function choisitExercice(s, defaut, n1) {
    if (s.exercices.length === 1) return Promise.resolve(0);
    return new Promise(function (ok) {
      var F = window.MoteurFec, d = document.createElement("dialog"), choix = -1;
      d.className = "confirmation choix-outil";
      d.setAttribute("aria-labelledby", "choix-exercice-titre");
      d.setAttribute("aria-describedby", "choix-exercice-texte");
      d.innerHTML = '<p class="confirmation-titre" id="choix-exercice-titre">Quel exercice ouvrir' + (n1 ? " pour N-1" : "") + '&nbsp;?</p><p class="confirmation-texte" id="choix-exercice-texte"></p><div class="choix-outil-liste"></div>' +
        '<div class="confirmation-actions"><button class="btn ghost" type="button" data-choix="non">Annuler</button></div>';
      d.querySelector(".confirmation-texte").textContent = (s.nom ? s.nom + " : l" : "L") + "a sauvegarde contient " + s.exercices.length + " exercices. Lue sur votre poste, jamais envoyée.";
      s.exercices.forEach(function (e, k) {
        var b = document.createElement("button"), t = document.createElement("strong"), a = document.createElement("small");
        b.type = "button";
        t.textContent = "Du " + F.dateFr(e.debut) + " au " + F.dateFr(e.fin);
        a.textContent = (e.horsBornes ? "Hors des exercices du dossier" : e.clos ? "Exercice clos" : "Exercice en cours") + ", " + e.lignes.length.toLocaleString("fr-FR") + (e.lignes.length > 1 ? " lignes" : " ligne");
        b.appendChild(t); b.appendChild(a);
        b.addEventListener("click", function () { choix = k; d.close(); });
        d.querySelector(".choix-outil-liste").appendChild(b);
      });
      d.addEventListener("click", function (e) { if (e.target === d || e.target.closest('[data-choix="non"]')) d.close(); });
      d.addEventListener("close", function () { d.remove(); ok(choix); });
      document.body.appendChild(d);
      d.showModal();
      d.querySelectorAll(".choix-outil-liste button")[Math.min(defaut, s.exercices.length - 1)].focus();
    });
  }
  // Le FEC écrit depuis une sauvegarde en garde la date et l'heure (s.quand, à défaut celles du fichier déposé).
  function fichierExercice(s, k) { var f = window.MoteurAcd.versFec(s, k); return new File([f.texte], f.nom, s.quand ? { type: "text/plain", lastModified: s.quand } : { type: "text/plain" }); }
  function dateSauvegarde(f) { return function (s) { s.quand = s.quand || f.lastModified; return s; }; }
  // Pastille « horloge, 31/12/2026 à 14:32 ». dit : ce que la date désigne, lu par un lecteur d'écran et affiché au survol. avant : repère court (« N-1 »).
  function pastilleHeure(quand, dit, avant) {
    return '<span class="pastille-heure" role="img" title="' + dit + '" aria-label="' + dit + " : " + quand + '">' + icone("horloge", 13) + (avant ? "<b>" + avant + "</b>" : "") + quand + "</span>";
  }
  var DIT_CDS = "Date et heure de la sauvegarde ACDCompta", DIT_FEC = "Date et heure du dernier enregistrement du fichier";
  // « 31/12/2026 à 14:32 », à l'heure du poste.
  function horodatage(ms) {
    var d = new Date(ms), n = function (x) { return ("0" + x).slice(-2); };
    return ms > 0 ? n(d.getDate()) + "/" + n(d.getMonth() + 1) + "/" + d.getFullYear() + " à " + n(d.getHours()) + ":" + n(d.getMinutes()) : "";
  }
  function ouvreSauvegarde(entree, f) {
    var zone = entree.closest(".lecteur-depot"), n1 = $("fichierN1"), pourN1 = entree === n1;
    var fini = function () { if (zone) zone.classList.remove("occupe", "survol"); };
    if (zone) { zone.classList.remove("survol"); zone.classList.add("occupe"); }
    moteurAcd().then(function (A) { return f.arrayBuffer().then(A.lire).then(dateSauvegarde(f)); }).then(function (s) {
      if (!s.exercices.length) throw new Error("aucune écriture dans cette sauvegarde.");
      var dedans = s.exercices.findIndex(function (e) { return !e.horsBornes; });
      return choisitExercice(s, Math.max(0, dedans) + (pourN1 ? 1 : 0), pourN1).then(function (k) {
        fini();
        if (k < 0) return;
        var suivant = pourN1 || !n1 && !entree.multiple || !s.exercices[k + 1] || s.exercices[k + 1].horsBornes ? null : fichierExercice(s, k + 1);
        var l = [fichierExercice(s, k)].concat(suivant || []);
        if (entree.multiple) donneFichiers(entree, l); else donneExercices(entree, pourN1 ? null : n1, l);
        notifie("Sauvegarde ACDCompta lue" + (suivant ? ", avec l'exercice précédent" : "") + ". Supprimez le fichier .cds du poste une fois le travail terminé.", { duree: 8000 });
      });
    }).catch(function (e) {
      fini();
      notifie("« " + f.name + " » : " + (e && e.message || "lecture impossible."), { erreur: true, duree: 9000 });
    });
  }
  function prendSauvegarde(e, entree, liste) {
    var f = Array.prototype.filter.call(liste || [], function (x) { return /\.cds$/i.test(x.name); })[0];
    if (!f || !entree) return;
    e.preventDefault(); e.stopImmediatePropagation();
    ouvreSauvegarde(entree, f);
    if (e.type === "change") entree.value = "";
  }
  if (LIT_CDS.indexOf(pageCourante()) !== -1) {
    window.addEventListener("change", function (e) {
      if (e.target.matches && e.target.matches("input[type=file]") && e.target.closest(".lecteur-depot")) prendSauvegarde(e, e.target, e.target.files);
    }, true);
  }
  // ---------- Comptabilité ouverte (1.232.0) ----------
  // Un FEC (jusqu'à cinq exercices) ou une sauvegarde « .cds », déposé dans le menu, suit d'un outil à l'autre.
  // - L'onglet (sessionStorage) garde sa description et l'exercice choisi : chaque fenêtre a sa comptabilité, et le menu
  //   se dessine sans attendre. Les fichiers sont dans une base du navigateur : « <id>/info », « <id>/source/<n> » et
  //   « <id>/<rang de l'exercice> » (un FEC par exercice, écrit une seule fois pour une sauvegarde).
  // - Chaque page qui s'en sert tient un verrou du navigateur (Web Locks). Une comptabilité que plus aucune fenêtre ne
  //   tient est effacée à l'ouverture suivante du site ; « Fermer » l'efface aussitôt.
  // - Les outils reliés n'ont plus d'encart de dépôt : leur zone est dans la page, masquée (.lecteur-depot[hidden]), et la
  //   comptabilité lui est remise comme un fichier déposé. Un fichier glissé sur leur page va aussi au dépôt commun. Tout
  //   nouvel outil qui lit un FEC : une zone masquée, et sa page dans LIT_CDS.
  var CLE_COMPTA = "fil-ariane-compta", CLE_COMPTA_VU = "fil-ariane-compta-vu", CLE_COMPTA_PASSAGE = "fil-ariane-compta-passage", VERROU_COMPTA = "fil-ariane-compta:";
  // - Outils à balance (1.234.0) : sans comptabilité ouverte, on y colle une balance ; dès qu'une comptabilité est ouverte,
  //   ce qui porte « data-sans-compta » disparaît et ce qui porte « data-avec-compta » apparaît (commun.css).
  var LIT_COMPTA = LIT_CDS.concat("navigateur-fec.html", "transmission.html", "presentation-comptes.html");
  var COMPTA_A_LA_DEMANDE = ["transmission.html", "presentation-comptes.html"];   // plusieurs sociétés : page intacte, remplie d'office ; sinon l'utilisateur dit où la reprendre (suitComptabilite)
  // Outils où l'exercice change sans recharger : chaque exercice y garde sa place, et l'outil demande lui-même avant de changer de
  // société. M.comptaSurPlace(f) : f(c) dit si l'exercice choisi dans le menu est bien celui que l'outil affiche.
  var COMPTA_SUR_PLACE = ["lmnp.html"], afficheSurPlace = null;
  var comptaCharge = false;      // la comptabilité ouverte est en train d'être remise à l'outil
  var comptaPosee = null;        // celle que l'outil affiche : { id, exo }
  var comptaTouche = false;      // un geste de l'utilisateur dans l'outil depuis son ouverture
  var comptaFermee = false;      // fermée pendant que l'outil l'affichait
  var comptaLache = null, comptaTenue = "", comptaOccupe = false;
  var comptaVide = document.createElement("template");
  function comptaOuverte() { try { return JSON.parse(sessionStorage.getItem(CLE_COMPTA) || "null"); } catch (e) { return null; } }
  function noteCompta(c) { if (c) sessionStorage.setItem(CLE_COMPTA, JSON.stringify(c)); else sessionStorage.removeItem(CLE_COMPTA); }
  function baseCompta(mode, faire) {
    return new Promise(function (ok, ko) {
      var d = indexedDB.open(CLE_COMPTA, 1);
      d.onupgradeneeded = function () { d.result.createObjectStore("fichiers"); };
      d.onerror = function () { ko(d.error); };
      d.onsuccess = function () {
        var b = d.result, t = b.transaction("fichiers", mode), r = faire(t.objectStore("fichiers"));
        t.oncomplete = function () { b.close(); ok(r && r.result); };
        t.onerror = t.onabort = function () { b.close(); ko(t.error); };
      };
    });
  }
  function toutDe(id, suite) { return IDBKeyRange.bound(id + "/" + (suite || ""), id + "/" + (suite || "") + "\uffff"); }
  function litVus() { try { return JSON.parse(localStorage.getItem(CLE_COMPTA_VU) || "null") || {}; } catch (e) { return {}; } }
  function noteVu(id, quand) {
    try {
      var v = litVus();
      if (quand) v[id] = quand; else delete v[id];
      if (Object.keys(v).length) localStorage.setItem(CLE_COMPTA_VU, JSON.stringify(v)); else localStorage.removeItem(CLE_COMPTA_VU);
    } catch (e) {}
  }
  function tientCompta(id) {
    if (comptaTenue === id) return;
    if (comptaLache) { comptaLache(); comptaLache = null; }
    comptaTenue = id || "";
    if (!id || !navigator.locks) return;
    navigator.locks.request(VERROU_COMPTA + id, { mode: "shared" }, function () {
      return new Promise(function (fin) { if (comptaTenue === id) comptaLache = fin; else fin(); });
    }).catch(function () {});
  }
  function comptasTenues() {
    return navigator.locks ? navigator.locks.query().then(function (q) { return q.held.map(function (l) { return l.name; }); }) : Promise.resolve(null);
  }
  function effaceCompta(id) { noteVu(id, 0); return baseCompta("readwrite", function (m) { m.delete(toutDe(id)); }).catch(function () {}); }
  // Comptabilités que plus aucune fenêtre ne tient. Deux minutes de marge : une autre fenêtre peut être entre deux pages.
  function purgeCompta() {
    var ici = comptaOuverte();
    if (!window.indexedDB) return;
    Promise.all([baseCompta("readonly", function (m) { return m.getAllKeys(); }), comptasTenues()]).then(function (r) {
      var ids = {}, vus = litVus(), marge = r[1] ? 120000 : 86400000;
      r[0].forEach(function (k) { ids[String(k).split("/")[0]] = true; });
      Object.keys(ids).forEach(function (id) {
        if (ici && ici.id === id || r[1] && r[1].indexOf(VERROU_COMPTA + id) !== -1 || Date.now() - (vus[id] || 0) < marge) return;
        effaceCompta(id);
      });
    }).catch(function () {});
  }

  // Lecture du dépôt : rend { type, nom, siren, exercices: [{ debut, fin, n, hors }], source: [File], fecs: [File] }, du plus récent au plus ancien.
  function rangJour(r) { return Date.UTC(Math.floor(r / 10000), Math.floor(r / 100) % 100 - 1, r % 100) / 86400000; }
  function jourRang(r) { return ("0" + r % 100).slice(-2) + "/" + ("0" + Math.floor(r / 100) % 100).slice(-2) + "/" + Math.floor(r / 10000); }
  function litDepotCompta(l) {
    var cds = l.filter(function (f) { return /\.cds$/i.test(f.name); });
    if (l.some(function (f) { return !/\.(cds|txt|csv|tsv)$/i.test(f.name); })) return Promise.reject(new Error("Déposez un FEC (.txt) ou une sauvegarde ACDCompta (.cds)."));
    if (cds.length && l.length > 1) return Promise.reject(new Error("Déposez la sauvegarde seule : elle contient déjà tous les exercices."));
    if (l.length > 5) return Promise.reject(new Error("Cinq FEC au plus, un par exercice."));
    return moteurAcd().then(function (A) {
      var F = window.MoteurFec;
      if (cds.length) return l[0].arrayBuffer().then(A.lire).then(dateSauvegarde(l[0])).then(function (s) {
        var rangs = s.exercices.map(function (e, k) { return k; }).filter(function (k) { return s.exercices[k].lignes.length; });
        if (!rangs.length) throw new Error("Aucune écriture dans « " + l[0].name + " ».");
        return { type: "cds", nom: s.nom || l[0].name, siren: s.siren.slice(0, 9), source: l, fecs: rangs.map(function (k) { return fichierExercice(s, k); }),
                 exercices: rangs.map(function (k) { var e = s.exercices[k]; return { debut: F.rang(e.debut), fin: F.rang(e.fin), n: e.lignes.length, hors: !!e.horsBornes, quand: s.quand }; }) };
      }, function (e) { throw new Error("« " + l[0].name + " » : " + (e && e.message || "lecture impossible.")); });
      return Promise.all(l.map(function (f) {
        return f.arrayBuffer().then(function (t) {
          var texte;
          try { texte = new TextDecoder("utf-8", { fatal: true }).decode(t); } catch (e) { texte = new TextDecoder("windows-1252").decode(t); }
          var r = F.lire(texte, f.name), debut = Infinity, fin = 0;
          if (r.manquantes.length || !r.lignes.length) throw new Error("« " + f.name + " » n'est pas un FEC lisible" + (r.manquantes.length && r.manquantes[0] !== "toutes" ? " : colonne absente, " + r.manquantes.join(", ") : "") + ".");
          r.lignes.forEach(function (x) { var j = F.rang(x.date); if (j < debut) debut = j; if (j > fin) fin = j; });
          return { fichier: f, siren: r.siren, exercice: { debut: debut, fin: Math.max(fin, F.rang(r.cloture)), n: r.lignes.length, hors: false, quand: f.lastModified } };
        });
      })).then(function (x) {
        var sirens = x.map(function (y) { return y.siren; }).filter(function (s, i, t) { return s && t.indexOf(s) === i; });
        if (sirens.length > 1) throw new Error("Ces FEC viennent de sociétés différentes : SIREN " + sirens.join(" et ") + ". Déposez ceux d'un seul dossier.");
        x.sort(function (a, b) { return b.exercice.fin - a.exercice.fin; });
        x.forEach(function (y, i) { if (i && x[i - 1].exercice.fin === y.exercice.fin) throw new Error("Deux fichiers portent sur l'exercice clos le " + jourRang(y.exercice.fin) + ". Déposez-en un seul."); });
        var fecs = x.map(function (y) { return y.fichier; });
        return { type: "fec", nom: sirens[0] ? "SIREN " + sirens[0].replace(/(\d{3})(?=\d)/g, "$1 ") : fecs[0].name, siren: sirens[0] || "", source: fecs, fecs: fecs, exercices: x.map(function (y) { return y.exercice; }) };
      });
    });
  }
  // FEC du même SIREN qu'une comptabilité déjà ouverte : ses autres exercices sont gardés, le fichier déposé s'y ajoute.
  function joinsExercices(avant, x) {
    if (!avant || avant.type !== "fec" || x.type !== "fec" || !x.siren || avant.siren !== x.siren) return Promise.resolve(x);
    var garde = [];
    avant.exercices.forEach(function (e, k) { if (!x.exercices.some(function (y) { return y.fin === e.fin; })) garde.push(k); });
    if (!garde.length) return Promise.resolve(x);
    return Promise.all(garde.map(function (k) { return baseCompta("readonly", function (m) { return m.get(avant.id + "/" + k); }); })).then(function (f) {
      var l = x.exercices.map(function (e, i) { return [e, x.fecs[i]]; });
      garde.forEach(function (k, i) { if (f[i]) l.push([avant.exercices[k], f[i]]); });
      l = l.sort(function (p, q) { return q[0].fin - p[0].fin; }).slice(0, 5);
      x.exercices = l.map(function (y) { return y[0]; }); x.fecs = l.map(function (y) { return y[1]; }); x.ajout = true;
      return x;
    }).catch(function () { return x; });
  }
  // « page » (facultative) : l'outil à ouvrir une fois la comptabilité gardée.
  function ouvreCompta(liste, page) {
    var l = Array.prototype.slice.call(liste || []);
    if (!l.length || comptaOccupe) return;
    comptaOccupe = true;
    peintCompta();
    var id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8), avant = comptaOuverte();
    litDepotCompta(l).then(function (x) { return joinsExercices(avant, x); }).then(function (x) {
      var dedans = x.exercices.findIndex(function (e) { return !e.hors; });
      if (x.ajout) dedans = Math.max(0, x.exercices.findIndex(function (e) { return e.fin === avant.exercices[avant.exo].fin; }));
      var c = { id: id, exo: Math.max(0, dedans), type: x.type, nom: x.nom, siren: x.siren, exercices: x.exercices };
      noteVu(id, Date.now());
      return baseCompta("readwrite", function (m) {
        m.put({ quand: Date.now() }, id + "/info");
        x.fecs.forEach(function (f, k) { m.put(f, id + "/" + k); });
        if (x.type === "cds") m.put(x.source[0], id + "/source/0");
      }).then(function () { noteCompta(c); return c; }).catch(function () {
        effaceCompta(id);
        throw new Error("Ce navigateur refuse de garder le fichier (navigation privée ou espace plein). Libérez de la place ou quittez la navigation privée, puis recommencez.");
      });
    }).then(function (c) {
      comptaOccupe = comptaFermee = false;
      tientCompta(c.id);
      return avant ? quitteCompta(avant.id).then(function () { return c; }, function () { return c; }) : c;   // effacée avant de changer de page
    }).then(function (c) {
      if (page && page !== pageCourante()) { location.href = page; return; }
      peintCompta(true);
      notifie("Comptabilité ouverte : " + c.nom + (c.exercices.length > 1 ? ", " + c.exercices.length + " exercices" : "") + ". Elle suit d'un outil à l'autre." +
        (c.type === "cds" ? " Supprimez le fichier .cds du poste une fois le travail terminé." : ""), { duree: 8000 });
      suitCompta();
    }).catch(function (e) {
      comptaOccupe = false;
      peintCompta();
      notifie(e && e.message || "Lecture impossible.", { erreur: true, duree: 10000 });
    });
  }
  // Cette fenêtre n'en a plus besoin : effacée, sauf si une autre fenêtre s'en sert encore. Rend vrai si elle est effacée.
  function quitteCompta(id) {
    if (comptaTenue === id) tientCompta("");
    return new Promise(function (ok) { setTimeout(ok, 50); }).then(comptasTenues).then(function (t) {
      if (t && t.indexOf(VERROU_COMPTA + id) !== -1) return false;
      return effaceCompta(id).then(function () { return true; });
    });
  }
  function fermeCompta() {
    var c = comptaOuverte();
    if (!c) return;
    noteCompta(null);
    comptaFermee = !!comptaPosee;
    comptaPosee = null;
    peintCompta();
    quitteCompta(c.id).then(function (efface) { notifie(efface ? "Comptabilité fermée et effacée de ce navigateur." : "Comptabilité fermée ici. Elle reste ouverte dans une autre fenêtre."); });
    var b = $("compta-ouvrir"); if (b && b.offsetParent) b.focus();
  }
  function choisitExerciceCompta(k) {
    var c = comptaOuverte();
    if (!c || !c.exercices[k] || k === c.exo) return;
    c.exo = k;
    noteCompta(c);
    peintCompta();
    suitCompta();
  }
  function nomExercice(c, k) {
    var e = c.exercices[k], an = Math.floor(e.fin / 10000);
    var seul = c.exercices.filter(function (x) { return Math.floor(x.fin / 10000) === an; }).length === 1;
    return "Exercice " + (seul ? an : "clos le " + jourRang(e.fin));
  }

  // --- Dans l'outil ---
  function outilIntact() {
    var D = window.MiniDossiers;
    return !(D && D.dossierOuvert && D.dossierOuvert()) && !(comptaTouche && (!D || !D.saisieModifiee || D.saisieModifiee() !== false));
  }
  // Nom sans accent, ponctuation ni forme juridique : « SAS MARCHAL » et « Marchal » sont la même société.
  function nomNu(n) {
    return String(n || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, " ")
      .replace(/\b(SAS|SASU|SARL|EURL|SA|SNC|SCI|SC|SELARL|SELAS|EI)\b/g, " ").replace(/\s+/g, " ").trim();
  }
  // Deux noms qui désignent deux sociétés. Un nom vide, ou tiré du seul SIREN, ne dit rien ; un nom contenu dans l'autre est le même.
  function autreNom(a, b) {
    if (/^SIREN /i.test(a || "") || /^SIREN /i.test(b || "")) return false;
    var x = " " + nomNu(a) + " ", y = " " + nomNu(b) + " ";
    return !!x.trim() && !!y.trim() && x.indexOf(y) === -1 && y.indexOf(x) === -1;
  }
  // La comptabilité ouverte porte-t-elle sur une autre société que le dossier ouvert ? « inconnu » : un FEC
  // ne porte qu'un SIREN, qui ne dit pas de quel client il vient. Dans les deux cas, rien n'est chargé d'office ; l'utilisateur choisit.
  function autreClient(c) {
    var D = window.MiniDossiers, n = c && D && D.client ? D.client() : "";
    if (!n) return "";
    var s = D.sirenClient();
    if (s && c.siren) return s === c.siren ? "" : "autre";
    return !c.nom || /^SIREN /i.test(c.nom) || c.nom === (c.siren || "") ? "inconnu" : autreNom(n, c.nom) ? "autre" : nomNu(n) === nomNu(c.nom) ? "" : "inconnu";   // « MARCHAL » et « HOLDING MARCHAL » : à l'utilisateur de dire
  }
  function autreSociete(a, b) { return a.siren && b.siren ? a.siren !== b.siren : autreNom(a.nom, b.nom); }
  // La comptabilité ou l'exercice vient de changer dans le menu : l'outil affiché suit, avec l'accord de l'utilisateur s'il y a une saisie.
  function suitCompta() {
    var c = comptaOuverte(), page = pageCourante(), D = window.MiniDossiers;
    if (c && LIT_COMPTA.indexOf(page) === -1) identiteCompta();
    if (!c || LIT_COMPTA.indexOf(page) === -1 || comptaPosee && comptaPosee.id === c.id && comptaPosee.exo === c.exo) return;
    if (COMPTA_A_LA_DEMANDE.indexOf(page) !== -1) { peintComptaIci(); return; }
    if (page === "navigateur-fec.html" && comptaPosee && comptaPosee.id === c.id) { exerciceNavigateur(c); return; }
    if (comptaCharge) { setTimeout(suitCompta, 300); return; }
    var surPlace = COMPTA_SUR_PLACE.indexOf(page) !== -1;
    if (surPlace && comptaPosee && c.siren && comptaPosee.siren === c.siren) { poseCompta(); return; }
    if (D && D.dossierOuvert && D.dossierOuvert() || autreClient(c)) { peintComptaIci(); return; }
    // Même société, même exercice (FEC corrigé, N-1 ajouté) : remis dans l'outil sans recharger, le classement et les corrections restent.
    var meme = comptaPosee && c.siren && comptaPosee.siren === c.siren && comptaPosee.fin === c.exercices[c.exo].fin;
    if (meme && (outilIntact() || page !== "juridique-annuel.html")) { poseCompta(); return; }
    // Autre société sans saisie en cours : rien de l'ancienne ne reste (nom, reports), l'outil repart à neuf.
    if (outilIntact()) { if (comptaPosee && (!surPlace || autreSociete(comptaPosee, c))) repartNeuf(); else poseCompta(); return; }
    if (!comptaPosee) { peintComptaIci(); return; }
    if (surPlace) { poseCompta(); return; }
    confirmer("Recharger cet outil ?", "Il affichera " + c.nom + ", " + nomExercice(c, c.exo).toLowerCase() + ". La saisie en cours ici sera remplacée.", "Recharger", function () { if (meme) poseCompta(); else repartNeuf(); }, true);
  }
  // Autre comptabilité : la page se recharge sans la saisie de la précédente, qui reste seulement proposée (dossiers.js, oublieEntree).
  function repartNeuf() { var D = window.MiniDossiers; if (D && D.oublieEntree) D.oublieEntree(); location.reload(); }
  // --- La société ne se tape qu'une fois (41) ---
  // Nom, SIREN, forme et clôture de la comptabilité ouverte entrent d'eux-mêmes dans un outil vide ou d'exemple, dont l'exemple s'efface ;
  // jamais dans un champ de tiers ou de personne. Un outil qui porte une autre société reste tel quel : une ligne propose d'y passer.
  var SANS_IDENTITE = ["transmission.html", "navigateur-fec.html", "presentation-comptes.html", "mail-to-action.html"];
  var SANS_CLOTURE = ["reprise-dossier.html", "resiliation-mission.html", "plafond-vehicule.html"];
  var identitePosee = {};   // valeurs écrites ici, par champ : elles suivent un changement d'exercice
  function identiteDe(c) {
    var nom = /^SIREN /i.test(c.nom) ? "" : c.nom, f = /(?:^|\s)(SASU|SAS|SARL|EURL|SCI|SELARL|SA|SNC)(?=\s|$)/.exec(nom.toUpperCase()), fin = c.exercices[c.exo].fin;
    return { nom: nom, siren: String(c.siren || "").replace(/\D/g, ""), forme: f ? f[1].toLowerCase() : "", cloture: fin };
  }
  function champsIdentite() {
    var page = pageCourante(), un = function (l) { return l.map(function (id) { return document.querySelector("#contenu #" + id); }).filter(function (e) { return e && champTape(e); })[0] || null; };
    return { nom: un(["dossier", "client", "denomination", "societe"]), siren: un(["siren"]), cloture: SANS_CLOTURE.indexOf(page) === -1 ? un(["cloture", "exoFin"]) : null, forme: document.querySelector("#contenu select#forme") };
  }
  function poseIdentite(c) {
    var i = identiteDe(c), e = champsIdentite();
    var pose = function (champ, v) {
      if (!champ || !v || champ.value === v) return;
      if (champ.value.trim() && !enExemple(champ) && identitePosee[champ.id] !== champ.value) return;
      ecritChamp(champ, v); identitePosee[champ.id] = champ.value;
    };
    pose(e.nom, i.nom); pose(e.siren, i.siren);
    pose(e.cloture, e.cloture && e.cloture.type === "date" ? jourRang(i.cloture).split("/").reverse().join("-") : jourRang(i.cloture));
    if (e.forme && i.forme && (!valeursDepart || e.forme.value === valeursDepart.forme)) {
      var o = Array.prototype.filter.call(e.forme.options, function (x) { return x.value === i.forme; })[0];
      if (o && e.forme.value !== i.forme) ecritChamp(e.forme, i.forme);
    }
  }
  // Nouveau calcul du client ouvert (dossiers.js) : son nom remplace celui de l'exemple. Un nom tapé reste.
  function poseClient(nom) {
    if (SANS_IDENTITE.indexOf(pageCourante()) !== -1) return;
    var c = champsIdentite().nom;
    if (!c || c.value === nom || c.value.trim() && !enExemple(c) && identitePosee[c.id] !== c.value) return;
    ecritChamp(c, nom); identitePosee[c.id] = c.value;
  }
  function ligneIdentite(c) {
    var z = $("identite-ici"), e = champsIdentite(), porte = e.nom ? e.nom.value.trim() : "", i = identiteDe(c), s = e.siren ? e.siren.value.replace(/\D/g, "") : "";
    if (z) z.remove();
    var autre = autreClient(c) === "autre";
    if (autre && !window.MiniDossiers.dossierOuvert()) porte = window.MiniDossiers.client();
    if (!autre && !(s && i.siren ? s !== i.siren : autreNom(porte, i.nom))) return;
    var repere = Array.prototype.filter.call(document.querySelectorAll("#contenu .grille, #contenu .panel"), function (x) { return !x.closest("dialog") && !x.classList.contains("reserve"); })[0];
    if (!repere) return;
    z = document.createElement("div"); z.id = "identite-ici"; z.className = "compta-ici"; z.setAttribute("role", "status");
    z.innerHTML = icone("dossier", 16) + "<p></p>";
    z.querySelector("p").textContent = "Cet outil porte sur « " + (porte || "une autre société") + " ». La comptabilité ouverte est « " + c.nom + " » : rien n'a été changé.";
    var b = document.createElement("button");
    b.type = "button"; b.className = "btn ghost"; b.textContent = "Passer à " + c.nom;
    b.addEventListener("click", function () {
      var D = window.MiniDossiers, avant = D.instantane();
      D.fermerDossier(); videExemple(); identitePosee = {}; poseIdentite(c); D.nouveauDepart(); z.remove();
      annulable("L'outil est prêt pour " + c.nom + ". La saisie d'avant est retirée.", function () { D.rappelle(avant); ligneIdentite(c); });
    });
    z.appendChild(b); repere.parentNode.insertBefore(z, repere);
  }
  function identiteCompta() {
    var c = comptaOuverte(), page = pageCourante(), D = window.MiniDossiers;
    if (!c || SANS_IDENTITE.indexOf(page) !== -1 || !D || !D.outilPresent || !D.outilPresent() || !valeursDepart || document.body.classList.contains("espace-client")) return;
    var e = champsIdentite(), ex = document.querySelector(".pastille-exemple");
    if (!e.nom && !e.cloture) return;
    if (D.dossierOuvert() || D.saisieModifiee() || autreClient(c)) { ligneIdentite(c); return; }
    if ($("identite-ici")) $("identite-ici").remove();
    if (LIT_COMPTA.indexOf(page) === -1 && ex && !ex.hidden) videExemple();
    poseIdentite(c);
    D.nouveauDepart();
  }
  document.addEventListener("compta-chargee", function () { identiteCompta(); });
  document.addEventListener("DOMContentLoaded", function () {
    if (LIT_COMPTA.indexOf(pageCourante()) !== -1) return;   // outil qui la lit : après son chargement
    var essais = 0;
    (function attend() {
      var D = window.MiniDossiers;
      if (!comptaOuverte() || essais++ > 100) return;
      if (!D || !D.pret || !D.pret() || !valeursDepart) { setTimeout(attend, 100); return; }
      identiteCompta();
    })();
  });
  function attendLibre(zone, fini) {
    var essais = 0;
    (function attend() { if (zone && zone.classList.contains("occupe") && essais++ < 1800) setTimeout(attend, 100); else fini(); })();
  }
  function exerciceNavigateur(c) {
    var s = $("choixExercice");
    if (s && s.options.length === c.exercices.length && Number(s.value) !== c.exo) { s.value = String(c.exo); s.dispatchEvent(new Event("change", { bubbles: true })); }
    comptaPosee = { id: c.id, exo: c.exo, siren: c.siren, fin: c.exercices[c.exo].fin };
    peintComptaIci();
  }
  // Remet la comptabilité à la zone de dépôt de l'outil : l'exercice choisi, et celui d'avant s'il le précède et que l'outil le prend.
  function poseCompta() {
    var c = comptaOuverte(), page = pageCourante(), entree = entreeFichier();
    if (!c || comptaCharge || LIT_COMPTA.indexOf(page) === -1 || !entree) return;
    var navig = page === "navigateur-fec.html", e = c.exercices[c.exo], p = c.exercices[c.exo + 1], n1 = $("fichierN1");
    var ecart = p && !p.hors && rangJour(e.debut) - rangJour(p.fin), rangs = [c.exo];
    if (navig) rangs = c.exercices.map(function (x, k) { return k; });
    else if (p && !p.hors && ecart > 0 && ecart <= 62 && (n1 || entree.multiple)) rangs.push(c.exo + 1);
    // Corrections déjà faites dans l'outil : elles restent une saisie après le chargement, jamais remplacée sans accord.
    var neuf = outilIntact();
    comptaCharge = true;
    peintComptaIci();
    baseCompta("readonly", function (m) { return navig && c.type === "cds" ? m.getAll(toutDe(c.id, "source/")) : m.getAll(toutDe(c.id)); }).then(function (tous) {
      return navig && c.type === "cds" ? tous : baseCompta("readonly", function (m) { return m.getAllKeys(toutDe(c.id)); }).then(function (cles) {
        return rangs.map(function (k) { return tous[cles.indexOf(c.id + "/" + k)]; }).filter(Boolean);
      });
    }).then(function (l) {
      if (!l.length) { perdCompta(); return; }
      var zone = entree.closest(".lecteur-depot");
      var fini = function () {
        // Le temps que l'outil dessine : la saisie se compte à partir de là.
        setTimeout(function () {
          comptaPosee = { id: c.id, exo: c.exo, nom: c.nom, siren: c.siren, fin: e.fin };
          if (neuf) comptaTouche = false;
          document.dispatchEvent(new Event("mini-outils-depot"));   // l'exemple est remplacé
          comptaCharge = false;
          if (neuf && window.MiniDossiers && window.MiniDossiers.client && window.MiniDossiers.client()) poseClient(window.MiniDossiers.client());   // un FEC n'a pas de nom : celui du dossier ouvert
          if (neuf && window.MiniDossiers && window.MiniDossiers.nouveauDepart) window.MiniDossiers.nouveauDepart();
          document.dispatchEvent(new CustomEvent("compta-chargee"));
          if (navig) exerciceNavigateur(comptaOuverte() || c); else peintComptaIci();
        }, 400);
      };
      if (page === "juridique-annuel.html") {
        // Import du Juridique annuel : la fenêtre reste fermée, son bouton « Reprendre » est pressé une fois le FEC lu.
        ["cloture", "siren"].forEach(function (id) { if ($(id)) $(id).value = ""; });
        var essais = 0, valider = $("importValider");
        valider.disabled = true;
        donneFichiers(entree, l.slice(0, 1));
        (function attend() { if (valider.disabled && essais++ < 300) setTimeout(attend, 100); else { if (!valider.disabled) valider.click(); fini(); } })();
      } else if (entree.multiple) { donneFichiers(entree, l); attendLibre(zone, fini); }
      else {
        donneFichiers(entree, l.slice(0, 1));
        attendLibre(zone, function () {
          if (!n1 || !l[1]) { fini(); return; }
          donneFichiers(n1, [l[1]]);
          attendLibre(n1.closest(".lecteur-depot"), fini);
        });
      }
    }).catch(function () { comptaCharge = false; peintComptaIci(); notifie("La comptabilité ouverte n'a pas pu être chargée ici. Rechargez la page, ou ouvrez à nouveau le fichier dans le menu.", { erreur: true, duree: 9000 }); });
  }
  // Pour un outil qui la reprend à la demande : l'exercice choisi, puis ceux qui le précèdent sans trou, du plus récent au
  // plus ancien. Rend { nom, exercices: [{ fichier, fin (jj/mm/aaaa) }] }, ou null si rien n'est ouvert.
  function fichiersCompta(combien) {
    var c = comptaOuverte();
    if (!c) return Promise.resolve(null);
    var rangs = [c.exo];
    for (var k = c.exo + 1; k < c.exercices.length && rangs.length < combien; k++) {
      var trou = rangJour(c.exercices[k - 1].debut) - rangJour(c.exercices[k].fin);
      if (c.exercices[k].hors || !(trou > 0 && trou <= 62)) break;
      rangs.push(k);
    }
    return Promise.all(rangs.map(function (k) { return baseCompta("readonly", function (m) { return m.get(c.id + "/" + k); }); })).then(function (l) {
      if (!l[0]) { perdCompta(); return null; }
      return { nom: c.nom, exercices: l.filter(Boolean).map(function (f, i) { return { fichier: f, fin: jourRang(c.exercices[rangs[i]].fin) }; }) };
    });
  }
  // Outil à plusieurs sociétés (COMPTA_A_LA_DEMANDE). M.suitComptabilite(f) : f(encart, prêt, autre contenu attendu) est appelée quand la
  // comptabilité ouverte ou son exercice change ; l'outil la lit (fichiersCompta) et écrit l'encart. M.comptaReprise(neuf) : l'outil l'affiche ;
  // neuf : remplie d'office, sans saisie de l'utilisateur, l'état de départ est à relever de nouveau.
  var suiteCompta = null, suitePrete = false, suiteAutre = false;
  function suitComptabilite(f) { suiteCompta = f; }
  function comptaReprise(neuf) {
    var c = comptaOuverte();
    if (!c) return;
    comptaCharge = true;
    document.dispatchEvent(new Event("mini-outils-depot"));   // l'exemple est remplacé
    comptaCharge = false;
    comptaPosee = { id: c.id, exo: c.exo, siren: c.siren, fin: c.exercices[c.exo].fin };
    if (!neuf) return;
    comptaTouche = false;
    if (window.MiniDossiers && window.MiniDossiers.nouveauDepart) window.MiniDossiers.nouveauDepart();
  }
  function perdCompta() {
    comptaCharge = false;
    noteCompta(null); tientCompta("");
    peintCompta();
    notifie("La comptabilité ouverte n'est plus sur ce poste : elle a été effacée quand le site n'était plus ouvert. Déposez-la à nouveau dans le menu.", { duree: 10000 });
  }
  // Ligne posée au-dessus des cadres de l'outil : ce qui est affiché vient de la comptabilité ouverte, ou peut la recevoir.
  function peintComptaIci() {
    var c = comptaOuverte(), z = $("compta-ici");
    if (LIT_COMPTA.indexOf(pageCourante()) === -1) return;
    if (!z) {
      var repere = Array.prototype.filter.call(document.querySelectorAll("#contenu .grille, #contenu .panel"), function (e) { return !e.closest("dialog") && !e.classList.contains("reserve"); })[0];
      if (!repere) return;
      z = document.createElement("div");
      z.id = "compta-ici"; z.className = "compta-ici"; z.setAttribute("role", "status");
      repere.parentNode.insertBefore(z, repere);
    }
    // Outil à plusieurs sociétés : c'est lui qui la reprend, et qui écrit cet encart.
    if (c && !comptaOccupe && suiteCompta) { suiteCompta(z, suitePrete, suiteAutre || !!autreClient(c)); return; }
    var posee = !!c && (afficheSurPlace ? afficheSurPlace(c) : !!comptaPosee && comptaPosee.id === c.id && comptaPosee.exo === c.exo), exo = c ? c.nom + ", " + nomExercice(c, c.exo).toLowerCase() : "";
    var autre = c && !posee && !comptaCharge ? autreClient(c) : "";
    z.className = "compta-ici" + (posee || comptaCharge ? " posee" : "");
    z.innerHTML = icone("dossier", 16) + "<p></p>";
    z.querySelector("p").textContent = comptaOccupe ? "Lecture de la comptabilité en cours…" :
      !c ? (comptaFermee ? "Comptabilité fermée : ce résultat reste affiché jusqu'à ce que vous quittiez la page." : "Aucune comptabilité ouverte. Un FEC ou une sauvegarde .cds ouvert ici suit d'un outil à l'autre.") :
      (comptaCharge ? "Chargement de la comptabilité ouverte : " : posee ? "Depuis la comptabilité ouverte : " : "Comptabilité ouverte, non chargée ici : ") + exo + "." + (autre ? " Le dossier ouvert est « " + window.MiniDossiers.client() + " »." : "");
    // Navigateur : pas d'encart « FEC lu », et pas de menu dans la fenêtre à part ; la date et l'heure du fichier sont dites ici.
    if (posee && !comptaOccupe && pageCourante() === "navigateur-fec.html" && c.exercices[c.exo].quand) {
      z.querySelector("p").insertAdjacentHTML("beforeend", " " + pastilleHeure(horodatage(c.exercices[c.exo].quand), c.type === "cds" ? DIT_CDS : DIT_FEC));
    }
    if (posee && !comptaOccupe && !comptaCharge && pageCourante() === "navigateur-fec.html" && $("changeFichier")) {
      var det = document.createElement("button");
      det.type = "button"; det.className = "btn ghost petit"; det.textContent = "Détail des fichiers";
      det.addEventListener("click", function () { $("changeFichier").click(); });
      z.appendChild(det);
    }
    if (comptaOccupe || comptaCharge || posee) return;
    var b = document.createElement("button");
    b.type = "button"; b.className = "btn ghost"; b.textContent = autre === "autre" ? "Passer à " + c.nom : autre ? "Charger dans " + window.MiniDossiers.client() : c ? "Charger la comptabilité ouverte" : "Ouvrir une comptabilité";
    b.addEventListener("click", function () {
      if (!c) { $("compta-fichier").click(); return; }
      if (autre === "autre") { passeACompta(c); return; }
      if (autre) window.MiniDossiers.sirenClient(c.siren);   // c'est bien la sienne : les outils suivants la chargent
      // Dossier rouvert : le fichier s'y ajoute comme avant. Le Juridique annuel, lui, remplace des montants saisis.
      var rouvert = window.MiniDossiers && window.MiniDossiers.dossierOuvert && window.MiniDossiers.dossierOuvert() && pageCourante() !== "juridique-annuel.html";
      if (outilIntact() || rouvert || COMPTA_SUR_PLACE.indexOf(pageCourante()) !== -1) poseCompta();
      else confirmer("Charger la comptabilité ouverte ?", "Les données affichées dans cet outil seront remplacées par " + exo + ".", "Charger", poseCompta, true);
    });
    z.appendChild(b);
    if (autre !== "inconnu") return;
    var b2 = document.createElement("button");
    b2.type = "button"; b2.className = "btn ghost"; b2.textContent = "Passer à " + c.nom;
    b2.addEventListener("click", function () { passeACompta(c); });
    z.appendChild(b2);
  }
  // Autre société que le dossier ouvert : il se ferme, l'outil repart à neuf et la reçoit. La saisie est gardée sous son client avant de le fermer.
  function passeACompta(c) {
    var D = window.MiniDossiers, passe = function () { D.oublieEntree(); D.fermerDossier(); location.reload(); };
    if (D.saisieModifiee()) confirmer("Passer à " + c.nom + " ?", "Le dossier « " + (D.client() || D.dossierOuvert()) + " » se ferme. La saisie non sauvegardée restera proposée.", "Passer", passe);
    else passe();
  }

  // --- Dans le menu ---
  function peintCompta(anime) {
    var zone = $("compta-zone"), c = comptaOuverte();
    if (!zone) return;
    var bloc = $("compta"), bouton = $("compta-bandeau");
    $("menu").classList.toggle("compta-pleine", !!c);
    document.documentElement.classList.toggle("compta-ouverte", !!c);
    bloc.className = "compta" + (c ? "" : " vierge") + (comptaOccupe ? " occupe" : "") + (anime ? " anime" : "");
    bouton.innerHTML = icone("dossier", 16) + "<span></span>";
    bouton.querySelector("span").textContent = c ? c.nom : "Ouvrir une comptabilité";
    bouton.title = c ? c.nom + ", " + nomExercice(c, c.exo).toLowerCase() : "Ouvrir une comptabilité : FEC ou sauvegarde .cds";
    if (comptaOccupe) bloc.innerHTML = '<p class="compta-lecture" role="status">Lecture en cours…</p>';
    else if (!c) bloc.innerHTML = '<button type="button" id="compta-ouvrir" class="compta-ouvrir" title="Le fichier reste sur votre poste et suit d\'un outil à l\'autre">' + icone("importer", 16) +
      "<span><strong>Ouvrir une comptabilité</strong><small>FEC ou sauvegarde .cds</small></span></button>";
    else {
      bloc.innerHTML = '<div class="compta-tete"><strong class="compta-nom"></strong><button type="button" id="compta-fermer" class="compta-fermer" aria-label="Fermer cette comptabilité" title="Fermer cette comptabilité et l\'effacer de ce navigateur">' + icone("croix", 13) + '</button></div><select id="compta-exercice" data-natif aria-label="Exercice de la comptabilité ouverte"></select><p class="compta-detail"></p><p class="compta-partout"></p>' +
        // Accès direct au Navigateur (1.233.0) : un vrai lien, comme les autres entrées du menu.
        '<a id="compta-naviguer" class="compta-naviguer" href="navigateur-fec.html" title="Parcourir cette comptabilité : balance, grand livre, écritures">' + icone("dossier", 15) + '<span>Ouvrir le Navigateur</span></a><button type="button" id="compta-a-part" class="compta-a-part">Dans une fenêtre à part</button>' +
        '<div class="compta-actions"><button type="button" id="compta-changer">Changer</button></div>';
      bloc.querySelector("strong").textContent = c.nom; bloc.querySelector("strong").title = c.nom;
      var s = bloc.querySelector("select"), e = c.exercices[c.exo];
      c.exercices.forEach(function (x, k) { var o = document.createElement("option"); o.value = String(k); o.textContent = nomExercice(c, k) + (x.hors ? " (hors dossier)" : ""); s.appendChild(o); });
      s.value = String(c.exo);
      s.disabled = c.exercices.length < 2;
      s.addEventListener("change", function () { choisitExerciceCompta(Number(s.value)); var n = $("compta-exercice"); if (n) n.focus(); });
      // Date et heure du fichier : celles de la sauvegarde pour un .cds, celles du dernier enregistrement pour un FEC.
      var quand = horodatage(e.quand), dit = bloc.querySelector("p");
      dit.innerHTML = quand ? pastilleHeure(quand, c.type === "cds" ? DIT_CDS : DIT_FEC) : "Sauvegarde .cds";
      dit.hidden = !quand && c.type !== "cds";
      bloc.querySelector(".compta-partout").innerHTML = (c.type === "cds" ? "Sauvegarde lue" : "FEC lu") + " dans tous les outils marqués&nbsp;" + icone("dossier", 13);
      $("compta-fermer").addEventListener("click", fermeCompta);
      if ($("compta-a-part")) $("compta-a-part").addEventListener("click", function () { navigateurAPart(); });
    }
    var choix = $("compta-ouvrir") || $("compta-changer");
    if (choix) choix.addEventListener("click", function () { $("compta-fichier").click(); });
    peintComptaIci();
  }
  // Appelé par le menu une fois posé dans la page.
  function installeCompta() {
    var zone = $("compta-zone"), nav = $("menu"), bouton = $("compta-bandeau"), entree = $("compta-fichier");
    if (!zone) return;
    if (!window.indexedDB) { zone.hidden = true; return; }
    reprendCompta();
    entree.addEventListener("change", function (e) { e.stopPropagation(); var l = Array.prototype.slice.call(entree.files); entree.value = ""; ouvreCompta(l); });
    // Liste des exercices dépliée : Échap la referme, elle seule. (Un navigateur qui ne connaît pas « :open » gère la sienne à part.)
    var listeOuverte = function () { try { return !!zone.querySelector("select:open"); } catch (x) { return false; } };
    // Menu replié ou en bandeau : le bloc s'ouvre sous son bouton.
    var montre = function (oui) { zone.classList.toggle("ouverte", oui); bouton.setAttribute("aria-expanded", String(oui)); };
    bouton.addEventListener("click", function () { montre(!zone.classList.contains("ouverte")); });
    document.addEventListener("pointerdown", function (e) { if (!zone.contains(e.target)) montre(false); });
    zone.addEventListener("keydown", function (e) { if (e.key === "Escape" && zone.classList.contains("ouverte") && !listeOuverte()) { e.stopPropagation(); montre(false); bouton.focus(); } });
    // Le fichier peut être glissé n'importe où sur le menu.
    var surMenu = function (e) { return avecFichiers(e) && e.target.closest && e.target.closest("#menu"); }, relie = LIT_COMPTA.indexOf(pageCourante()) !== -1;
    window.addEventListener("dragover", function (e) { var oui = !!surMenu(e); nav.classList.toggle("compta-survol", oui); if (oui) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } }, true);
    window.addEventListener("dragleave", function (e) { if (!e.relatedTarget) nav.classList.remove("compta-survol"); }, true);
    window.addEventListener("drop", function (e) {
      nav.classList.remove("compta-survol");
      if (!avecFichiers(e)) return;
      var l = Array.prototype.slice.call(e.dataTransfer.files);
      if (!surMenu(e) && !(relie && l.length && l.every(function (f) { return /\.(cds|txt|csv|tsv)$/i.test(f.name); }))) return;
      e.preventDefault(); e.stopImmediatePropagation();
      ouvreCompta(l);
    }, true);
    peintCompta();
    var c = comptaOuverte();
    if (c) tientCompta(c.id);
    setTimeout(purgeCompta, 1500);
    setInterval(purgeCompta, 180000);
    window.addEventListener("pagehide", function () { if (comptaTenue) { noteVu(comptaTenue, Date.now()); tientCompta(""); } });
    window.addEventListener("pageshow", function (e) { if (!e.persisted) return; var c = comptaOuverte(); tientCompta(c ? c.id : ""); peintCompta(); });
  }
  // Fenêtre ouverte depuis une page qui a une comptabilité (Ctrl + clic, clic du milieu, « Ouvrir dans un nouvel onglet ») : elle la
  // reprend. window.open la transmet déjà avec l'onglet ; pour un lien, la page d'origine laisse un mot, lu une fois.
  function reprendCompta() {
    var note = function (e) {
      var a = e.target.closest && e.target.closest("a[href]"), c = comptaOuverte();
      if (!a || !c || a.origin !== location.origin || e.type === "click" && !(e.ctrlKey || e.metaKey || e.shiftKey || a.target === "_blank")) return;
      try { localStorage.setItem(CLE_COMPTA_PASSAGE, JSON.stringify({ page: a.pathname, quand: Date.now(), compta: c })); } catch (x) {}
    };
    ["click", "auxclick", "contextmenu"].forEach(function (t) { document.addEventListener(t, note, true); });
    try {
      var p = JSON.parse(localStorage.getItem(CLE_COMPTA_PASSAGE) || "null");
      if (!p) return;
      if (Date.now() - p.quand > 60000) { localStorage.removeItem(CLE_COMPTA_PASSAGE); return; }
      if (history.length === 1 && p.page === location.pathname) { localStorage.removeItem(CLE_COMPTA_PASSAGE); if (!comptaOuverte()) noteCompta(p.compta); }
    } catch (x) {}
  }
  // À l'ouverture d'un outil : chargée d'elle-même, sauf si la page reçoit déjà autre chose (dossier enregistré, fichier transmis).
  function arriveeCompta() {
    if (LIT_COMPTA.indexOf(pageCourante()) === -1) return;
    var autre = /[?&]fiche=/.test(location.search) || /#fec=/.test(location.hash) || comptaAutre;
    ["pointerdown", "keydown", "paste", "drop"].forEach(function (t) {
      document.addEventListener(t, function (e) { if (e.isTrusted && e.target.closest && e.target.closest("#contenu, dialog") && !e.target.closest("#compta-ici")) comptaTouche = true; }, true);
    });
    var oublie = function () { if (!comptaCharge && comptaPosee) { comptaPosee = null; peintComptaIci(); } };
    ["mini-outils-depot", "mini-outils-reinitialise", "mini-outils-vide"].forEach(function (t) { document.addEventListener(t, oublie); });
    document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("#vider")) oublie(); });
    var demande = COMPTA_A_LA_DEMANDE.indexOf(pageCourante()) !== -1, essais = 0;
    suiteAutre = !!autre;
    if (!demande && (autre || !comptaOuverte())) { peintComptaIci(); return; }
    // Une fois l'outil et ses dossiers installés : son état de départ est alors connu.
    (function attend() {
      var D = window.MiniDossiers;
      if ((!D || D.pret && !D.pret()) && $("reinit") && essais++ < 30) { setTimeout(attend, 100); return; }
      if (demande) { suitePrete = true; peintComptaIci(); return; }
      if (D && D.dossierOuvert && D.dossierOuvert() || comptaTouche && !outilIntact() || autreClient(comptaOuverte() || {})) peintComptaIci(); else poseCompta();
    })();
  }
  // Relevé avant que les autres scripts ne consomment ces marques.
  var comptaAutre = (function () {
    try {
      if (sessionStorage.getItem(CLE_DEPOT) === pageCourante()) return true;
      var r = JSON.parse(sessionStorage.getItem("mini-outils-rechargement") || "null");
      return !!(r && r.outil === pageCourante() && r.fiche);
    } catch (e) { return false; }
  })();
  document.addEventListener("DOMContentLoaded", arriveeCompta);
  // Le Navigateur demande avant de quitter la page, sauf si son contenu vient de la comptabilité ouverte, qui reste là.
  function comptaAffichee() { return !!comptaPosee || comptaCharge; }
  // Exercice changé dans le Navigateur : le menu et les outils ouverts ensuite le suivent.
  function exerciceCompta(k) {
    var c = comptaOuverte();
    if (!c || !c.exercices[k] || c.exo === k || !afficheSurPlace && (!comptaPosee || comptaPosee.id !== c.id)) return;
    c.exo = k;
    comptaPosee = { id: c.id, exo: k, nom: c.nom, siren: c.siren, fin: c.exercices[k].fin };
    noteCompta(c);
    peintCompta();
  }
  // Outil « sur place » : l'exercice k est choisi dans le menu et remis à l'outil, même s'il y était déjà.
  function chargeExerciceCompta(k) {
    if (comptaCharge) { setTimeout(function () { chargeExerciceCompta(k); }, 300); return; }   // un chargement à la fois
    var c = comptaOuverte();
    if (!c || !c.exercices[k]) return;
    if (c.exo !== k) { c.exo = k; noteCompta(c); peintCompta(); }
    poseCompta();
  }
  function comptaSurPlace(f) { afficheSurPlace = f; }

  document.addEventListener("DOMContentLoaded", recoitFec);
  function boutonNaviguer() {
    var page = pageCourante();
    // Outils où le bloc ne se pose pas sous la zone de dépôt : fenêtre d'import (Juridique annuel), réglages repliés
    // une fois le fichier lu (Minotaure). Il se pose alors après l'élément nommé.
    var AILLEURS = { "juridique-annuel.html": "#cadreChiffres > .barre", "minotaure.html": "#resumeDepot" };
    if ((LIT_FEC.indexOf(page) === -1 && !AILLEURS[page]) || page === "navigateur-fec.html") return;
    var zones = document.querySelectorAll("#contenu .lecteur-depot");
    if (!zones.length) zones = document.querySelectorAll(".lecteur-depot");
    if (!zones.length) return;
    // Bloc « FEC lu » (modèle choisi par Simon, 29/12/2026) : coche bleue, fichier lu, puis le bouton sur toute la largeur.
    // Il reprend le message de lecture de l'outil (.lecteur-etat sous la première zone), qui reste lu par les lecteurs d'écran.
    var bloc = document.createElement("div"), b = document.createElement("button");
    bloc.className = "fec-lu" + (AILLEURS[page] ? " large" : ""); bloc.hidden = true;
    bloc.innerHTML = '<div class="fec-lu-fichier" aria-hidden="true">' + icone("valide", 18) + "<p><strong></strong><span></span><small></small></p></div>";
    b.type = "button"; b.className = "naviguer-fec";
    b.innerHTML = icone("dossier", 18) + '<span>Naviguer dans ce FEC</span><span class="fec-lu-fleche" aria-hidden="true">→</span>';
    b.title = "Ouvrir le Navigateur de comptabilité dans une nouvelle fenêtre, avec le FEC déposé";
    b.addEventListener("click", function () {
      var l = Object.keys(fecDeposes).map(function (k) { return fecDeposes[k]; });
      if (l.length) naviguerFec(l);
    });
    bloc.appendChild(b);
    var suivant = zones[0], etat = null;
    while (!etat && (suivant = suivant.nextElementSibling) && !suivant.matches(".lecteur-depot")) etat = suivant.matches(".lecteur-etat") ? suivant : suivant.querySelector(".lecteur-etat");
    var apres = AILLEURS[page] ? document.querySelector(AILLEURS[page]) : !etat ? zones[0] : etat.closest(".lecteur-suivi") || etat;
    apres.parentNode.insertBefore(bloc, apres.nextSibling);
    // « Fichier lu : X.txt, 532 lignes. » devient « FEC lu » et « X.txt » ; une lecture en cours ou refusée garde son message.
    var montre = function () {
      var noms = Object.keys(fecDeposes).map(function (k) { return fecDeposes[k].name; });
      var m = etat ? /^(Fichier lu|FEC lu|Deux FEC lus)\s:\s([\s\S]+)$/.exec(etat.textContent) : noms.length ? ["", "Fichier importé", noms.join(", ")] : null;
      bloc.hidden = !m || !noms.length;
      if (etat) etat.classList.toggle("sr-only", !bloc.hidden);
      if (bloc.hidden) return;
      var n = /, ([\d\s]+ lignes?)\.$/.exec(m[2]);
      bloc.querySelector("strong").textContent = m[1].replace("Fichier lu", "FEC lu");
      bloc.querySelector("p span").textContent = n ? m[2].slice(0, n.index) : m[2].replace(/^(\S.*\.(?:txt|csv|tsv))\.$/i, "$1");
      // Date et heure du fichier, pour savoir sur lequel on travaille ; celles du N-1 à la suite, si elles diffèrent. Le nom d'un FEC finit par la date de clôture.
      var cloture = function (f) { return +(/(\d{8})\.\w+$/.exec(f.name) || [0, 0])[1]; };
      var l = Object.keys(fecDeposes).map(function (k) { return fecDeposes[k]; }).sort(function (a, b) { return cloture(b) - cloture(a); });
      var dates = l.map(function (f) { return horodatage(f.lastModified); });
      bloc.querySelector("small").innerHTML = dates[0] ? pastilleHeure(dates[0], "Date et heure du fichier") + (dates[1] && dates[1] !== dates[0] ? pastilleHeure(dates[1], "Date et heure du fichier N-1", "N-1") : "") : "";
    };
    if (etat) new MutationObserver(montre).observe(etat, { childList: true, characterData: true, subtree: true });
    var releve = function (zone, liste) {
      var f = Array.prototype.filter.call(liste || [], function (x) { return /\.(txt|csv|tsv)$/i.test(x.name); });
      if (!f.length) return;
      var cle = zone.id || "zone" + Array.prototype.indexOf.call(zones, zone);
      Object.keys(fecDeposes).forEach(function (k) { if (k === cle || k.indexOf(cle + "\u0001") === 0) delete fecDeposes[k]; });
      f.slice(0, 5).forEach(function (x, i) { fecDeposes[i ? cle + "\u0001" + i : cle] = x; });
      montre();
    };
    document.addEventListener("change", function (e) {
      var z = e.target.closest && e.target.matches("input[type=file]") && e.target.closest(".lecteur-depot");
      if (z) releve(z, e.target.files);
    }, true);
    document.addEventListener("drop", function (e) {
      var z = e.target.closest && e.target.closest(".lecteur-depot");
      if (z && e.dataTransfer) releve(z, e.dataTransfer.files);
    }, true);
    document.addEventListener("mini-outils-reinitialise", function () { fecDeposes = {}; montre(); });
    document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("#vider")) { fecDeposes = {}; montre(); } });
  }
  document.addEventListener("DOMContentLoaded", boutonNaviguer);
  function nomOutil(page) { return OUTILS.filter(function (x) { return x.fichier === page; })[0].nom; }
  function texteDepot(l) {
    return "« " + l[0].name + " »" + (l.length > 1 ? " et " + (l.length - 1) + " autre" + (l.length > 2 ? "s" : "") : "") + ". Lu sur votre poste, jamais envoyé." +
      (!saisieEnCours ? "" : document.querySelector("#ongletDossier") ? " La saisie en cours ici reste proposée à la reprise." : " La saisie en cours ici ne sera pas gardée.");
  }
  function choisitOutil(l) {
    var d = document.createElement("dialog");
    d.className = "confirmation choix-outil";
    d.setAttribute("aria-labelledby", "choix-outil-titre");
    d.setAttribute("aria-describedby", "choix-outil-texte");
    d.innerHTML = '<p class="confirmation-titre" id="choix-outil-titre">Ouvrir ce PDF dans quel outil ?</p><p class="confirmation-texte" id="choix-outil-texte"></p><div class="choix-outil-liste"></div>' +
      '<div class="confirmation-actions"><button class="btn ghost" type="button" data-choix="non">Annuler</button></div>';
    d.querySelector(".confirmation-texte").textContent = texteDepot(l);
    DEPOTS_PDF.forEach(function (x) {
      var b = document.createElement("button"), s = document.createElement("strong"), a = document.createElement("small");
      b.type = "button";
      s.textContent = nomOutil(x[0]); a.textContent = x[1];
      b.appendChild(s); b.appendChild(a);
      b.addEventListener("click", function () { d.close(); envoieFichiers(l, x[0]); });
      d.querySelector(".choix-outil-liste").appendChild(b);
    });
    d.addEventListener("click", function (e) { if (e.target === d || e.target.closest('[data-choix="non"]')) d.close(); });
    d.addEventListener("close", function () { d.remove(); });
    document.body.appendChild(d);
    d.showModal();
    d.querySelector('[data-choix="non"]').focus();
  }
  function avecFichiers(e) { return !!e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], "Files") !== -1; }
  // Voile « Déposer pour ouvrir », pendant qu'un fichier survole la page. Partagé avec dossiers.js (.ariane et PDF).
  var voile = null, finVoile = 0;
  function cacheVoile() { clearTimeout(finVoile); if (voile) voile.hidden = true; }
  // Fichiers qui s'ouvrent, tous détaillés dans le voile ; ceux qui correspondent au fichier survolé sont en couleur.
  var OUVRABLES = [
    ["fec", "listeNumeros", "FEC (.txt)", "Jusqu'à cinq exercices à la fois. Le FEC N-1 de la même société complète le N déjà ouvert."],
    ["cds", "listeNumeros", "Sauvegarde ACDCompta (.cds)", "Tous les exercices du dossier en un seul fichier."],
    ["ariane", "dossier", "Fichier du Fil d’Ariane (.ariane)", "Le dossier exporté, avec toutes ses saisies."],
    ["pdf", "pdf", "Justificatif PDF du Fil d’Ariane", "Rouvre le dossier avec ses saisies. Un PDF destiné au client ne les contient pas."]
  ];
  // « genres » : ce que peut être le fichier survolé, parmi les clés d'OUVRABLES.
  function montreVoile(genres) {
    if (!voile) {
      voile = document.createElement("div");
      voile.className = "voile-depot";
      voile.innerHTML = '<div class="voile-cadre"><p>' + icone("importer", 24) + "<strong>Déposer pour ouvrir</strong></p><ul>" + OUVRABLES.map(function (o) {
        return '<li data-genre="' + o[0] + '">' + icone(o[1], 20) + "<span><b>" + o[2] + "</b><small>" + o[3] + "</small></span></li>";
      }).join("") + "</ul></div>";
      document.body.appendChild(voile);
    }
    var zone = $("compta-zone"), compta = !!zone && !zone.hidden, dossiers = !!document.querySelector("script[src^='dossiers.js']");
    Array.prototype.forEach.call(voile.querySelectorAll("li"), function (li) {
      var g = li.dataset.genre;
      li.hidden = !(g === "fec" || g === "cds" ? compta : dossiers);   // seulement ce que la page ouvre
      li.classList.toggle("possible", genres.indexOf(g) !== -1);
    });
    voile.hidden = false;
    clearTimeout(finVoile);
    finVoile = setTimeout(cacheVoile, 400);   // dragover se répète tant que le fichier est au-dessus de la page
  }
  // Comptabilité glissée n'importe où dans la page : FEC (texte, plusieurs à la fois) ou « .cds ». Le navigateur ne donne pas le nom
  // pendant le survol, seulement le type : un « .cds » n'en a pas, comme un « .ariane » ; le voile cite alors les deux.
  // Une zone de dépôt garde son fichier (« defaultPrevented »), sauf dans un outil relié à la comptabilité ouverte : tout le FEC y va.
  function voileCompta(e) {
    if (!avecFichiers(e) || !$("compta-zone") || $("compta-zone").hidden || document.querySelector("dialog[open]")) return;
    var types = Array.prototype.filter.call(e.dataTransfer.items || [], function (i) { return i.kind === "file"; }).map(function (i) { return i.type; });
    if (!types.length) return;
    if (e.target.closest && e.target.closest("#menu")) { cacheVoile(); return; }   // le menu s'éclaire lui-même
    var inconnu = types.length === 1 && /^$|mini-outils/.test(types[0]);
    var texte = types.every(function (t) { return !t || /^text\/(plain|csv|tab-separated-values)$/.test(t); });
    if (!inconnu && !texte) return;
    if (!inconnu && e.defaultPrevented && LIT_COMPTA.indexOf(pageCourante()) === -1) { cacheVoile(); return; }
    e.preventDefault();
    montreVoile(inconnu ? ["cds", "ariane"] : ["fec"]);
  }
  window.addEventListener("dragover", voileCompta);
  window.addEventListener("drop", cacheVoile, true);
  // Écoutés sur la fenêtre, après les zones de l'outil et avant le script de la page : un dépôt déjà pris est « defaultPrevented ».
  window.addEventListener("dragover", function (e) { if (!e.defaultPrevented && avecFichiers(e)) e.preventDefault(); });
  window.addEventListener("drop", function (e) {
    if (e.defaultPrevented || !avecFichiers(e)) return;
    e.preventDefault();
    e.horsZone = true;
    var l = Array.prototype.slice.call(e.dataTransfer.files);
    if (!l.length || document.querySelector("dialog[open]")) return;
    natureFichier(l[0]).then(function (nature) {
      // L'outil ouvert attend ce fichier : c'est sa zone qui le reçoit, comme avant.
      var ici = nature === "fec" ? LIT_FEC.indexOf(pageCourante()) !== -1 :
        Array.prototype.some.call(document.querySelectorAll("#fichier, input.lecteur-fichier, #fichiersAnnexes"), function (c) { return !c.closest("[inert]") && accepte(c, l[0]); });
      if (nature === "saisies") notifie("Ce PDF contient un dossier du Fil d’Ariane. Déposez-le sur son outil, ou dans « Mes dossiers ».", { duree: 9000 });
      else if (ici) notifie("Cette page lit ce fichier : " + (document.querySelector("#fichier[hidden]") ? "passez par son bouton d'import." : "déposez-le dans la zone prévue."), { duree: 6000 });
      else if (nature === "fec") confirmer("Ouvrir ce FEC ?", texteDepot(l), "Ouvrir le Navigateur de comptabilité", function () { ouvreCompta(l, "navigateur-fec.html"); }, true);
      else if (nature === "acd") confirmer("Ouvrir cette sauvegarde ACDCompta ?", texteDepot(l), "Ouvrir le Navigateur de comptabilité", function () { ouvreCompta(l, "navigateur-fec.html"); }, true);
      else if (nature === "pdf") choisitOutil(l);
      else notifie(/\.ariane$/i.test(l[0].name) ? "Pour ouvrir un fichier .ariane, passez par « Mes dossiers »." : "Aucun outil ne lit « " + (l[0].name.length > 40 ? l[0].name.slice(0, 39) + "…" : l[0].name) + " » déposé ici. Rien n'a changé.", { duree: 7000 });
    });
  });
  document.addEventListener("change", function (e) { if (e.target.type === "file" && e.target.id !== "compta-fichier" && !comptaCharge) noteDepot(e.target.files); }, true);
  function texteMaj(version) { return "Version " + version + " disponible" + (fichierDepose ? ". Le fichier déposé pourra être à redéposer." : ""); }
  function proposeMaj(version) {
    if (document.querySelector(".maj")) return;
    var b = document.createElement("div");
    b.className = "maj";
    b.setAttribute("role", "status");
    b.setAttribute("data-version", version);
    b.appendChild(document.createTextNode(texteMaj(version)));
    var bouton = document.createElement("button");
    bouton.type = "button";
    bouton.textContent = "Mettre à jour";
    bouton.addEventListener("click", rechargeFrais);
    // Sur la page d'un outil : « Sauvegarder et mettre à jour ». Connecté, le contenu est
    // enregistré dans Mes dossiers (le nom est demandé s'il n'est pas encore enregistré), puis
    // la page se recharge ; sans compte, il est exporté dans un fichier « .ariane » avant le rechargement.
    var D = window.MiniDossiers;
    if (D && D.outilPresent && D.outilPresent()) {
      var sauve = document.createElement("button");
      sauve.type = "button";
      sauve.textContent = "Sauvegarder et mettre à jour";
      sauve.title = D.connecte() ? "Enregistrer dans vos dossiers, puis mettre à jour" : "Exporter le contenu dans un fichier .ariane, puis mettre à jour";
      sauve.addEventListener("click", function () {
        var apres = function (e) {
          if (!e.detail || (e.detail.type !== "enregistre" && e.detail.type !== "exporte")) return;
          document.removeEventListener("mini-outils-enregistre", apres);
          b.firstChild.textContent = "Sauvegardé, mise à jour…";
          sauve.disabled = bouton.disabled = true;
          // Laisse au téléchargement de l'export le temps de partir avant de recharger.
          setTimeout(rechargeFrais, 800);
        };
        document.addEventListener("mini-outils-enregistre", apres);
        if (D.connecte()) D.sauvegarder(); else D.exporteOutil();
      });
      b.appendChild(sauve);
      bouton.className = "secondaire";
    }
    b.appendChild(bouton);
    document.body.appendChild(b);
  }
  // Avant de recharger, on redemande au serveur la page, les styles et le script
  // (cache: "reload"), pour que le navigateur n'assemble pas un nouveau script avec
  // d'anciens styles gardés en mémoire : c'est ce qui donnait un bouton sans style.
  // « encore » : rechargement automatique, vérifié une dernière fois après l'attente du réseau (fenêtre revenue, saisie commencée).
  function rechargeFrais(encore) {
    // La page, le manifeste, puis tous les scripts et feuilles de style que la page charge
    // depuis le site : une page comme le plan de comptes a aussi son fichier de données.
    var fichiers = [location.href.split("#")[0], "manifest.webmanifest"];
    var ajoute = function (adresse) {
      if (adresse.indexOf(location.origin + "/") === 0 && fichiers.indexOf(adresse) === -1) fichiers.push(adresse);
    };
    Array.prototype.forEach.call(document.querySelectorAll('script[src], link[rel="stylesheet"][href]'), function (e) {
      ajoute(e.src || e.href);
    });
    // Le service worker sert styles et scripts depuis son cache d'abord : on y redemande aussi
    // ceux des autres pages, pour qu'aucune ne s'ouvre ensuite avec un ancien fichier. Restent
    // à l'écart les gros fichiers (bibliothèques de vendor/, loyers des communes), qui se
    // mettent à jour seuls en arrière-plan à leur prochain usage.
    var enCache = window.caches ? caches.keys().then(function (noms) {
      return Promise.all(noms.map(function (n) { return caches.open(n).then(function (c) { return c.keys(); }); }));
    }).then(function (listes) {
      listes.forEach(function (l) {
        l.forEach(function (r) {
          if (/\.(css|js)(\?|$)/.test(r.url) && !/\/vendor\/|loyers-communes\.js/.test(r.url)) ajoute(r.url);
        });
      });
    }).catch(function () {}) : Promise.resolve();
    // Délai maximal : un réseau qui traîne ne doit pas bloquer la mise à jour.
    var plafond = new Promise(function (ok) { setTimeout(ok, 8000); });
    enCache.then(function () {
      return Promise.race([plafond, Promise.all(fichiers.map(function (f) {
        return fetch(f, { cache: "reload" }).catch(function () {});
      }))]);
    }).then(function () {
      if (encore && !encore()) return;
      // Le dossier ouvert est noté juste avant de recharger : la page le rouvre (installe, dossiers.js).
      if (window.MiniDossiers && window.MiniDossiers.noteRechargement) window.MiniDossiers.noteRechargement();
      location.reload();
    });
  }
  var DELAI_MAJ = 60000, majPrevue = null;   // une minute entre la détection et le rechargement
  // La page ne se recharge jamais sous les yeux (1.268.0) : seule, elle attend que la fenêtre soit masquée et qu'aucune
  // saisie ne soit en cours. À l'écran, une ligne en bas du menu l'annonce ; avec une saisie, ou « "urgent": true »
  // dans version.json (correction d'un calcul), le bandeau.
  var majPrete = "";
  function annonceMaj(version) {
    var b = $("maj-menu");
    if (!b || document.querySelector(".maj")) return;
    b.hidden = false;
    b.innerHTML = "<span></span> · <strong>Mettre à jour</strong>";
    b.firstChild.textContent = "Version " + version + " prête";
    b.onclick = function () {
      if (saisieEnCours) { proposeMaj(version); return; }
      b.disabled = true; b.textContent = "Mise à jour…"; rechargeFrais();
    };
  }
  function verifieVersion() {
    if (!enLigne) return;
    // Le numéro publié est lu dans version.json (quelques octets) plutôt qu'en retéléchargeant
    // commun.js en entier à chaque page vue.
    fetch("version.json", { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (publie) {
        var m = publie && publie.version ? [null, String(publie.version)] : null;
        if (!m || m[1] === VERSION) return;
        majPrete = m[1];
        if (saisieEnCours || publie.urgent === true) { proposeMaj(m[1]); return; }
        if (document.visibilityState !== "hidden") { annonceMaj(m[1]); return; }
        var deja = null;
        try { deja = sessionStorage.getItem("mini-outils-maj"); } catch (e) {}
        // Un seul rechargement automatique par version, pour ne jamais boucler.
        if (deja !== m[1]) {
          // On laisse au déploiement le temps d'atteindre tous les fichiers : pendant
          // quelques secondes, commun.js peut déjà être le nouveau alors qu'un fichier
          // de données ou de styles est encore l'ancien. Recharger tout de suite
          // assemblait alors une page à moitié à jour, qui le restait.
          if (majPrevue) return;
          majPrevue = setTimeout(function () {
            majPrevue = null;
            if (saisieEnCours) { proposeMaj(m[1]); return; }
            if (document.visibilityState !== "hidden") { annonceMaj(m[1]); return; }
            rechargeFrais(function () {
              if (saisieEnCours || document.visibilityState !== "hidden") { if (saisieEnCours) proposeMaj(m[1]); else annonceMaj(m[1]); return false; }
              try { sessionStorage.setItem("mini-outils-maj", m[1]); } catch (e) {}
              return true;
            });
          }, DELAI_MAJ);
        } else annonceMaj(m[1]);
      })
      .catch(function () {});
  }
  verifieVersion();
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" || majPrete) verifieVersion();
  });

  // Bouton « Installer l'application » en bas du menu, masqué quand l'application est installée.
  // Le navigateur (Chrome, Edge) signale par l'événement beforeinstallprompt que
  // l'installation est possible : le clic ouvre alors sa fenêtre d'installation.
  // Sans ce signal (application déjà installée, ou navigateur qui ne le propose pas),
  // le clic affiche une explication sous le bouton au lieu de ne rien faire.
  var invite = null;
  // Application installée : vrai dans la fenêtre de l'application ; dans un onglet, le poste
  // garde la trace de l'installation (événement appinstalled, ou getInstalledRelatedApps,
  // grâce à related_applications du manifeste). Une invite d'installation du navigateur
  // prouve au contraire qu'elle ne l'est pas (ou plus) : la trace est alors effacée.
  var CLE_INSTALLEE = "mini-outils-installee";
  function enApplication() {
    return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  }
  function notePoste(installee) {
    try { if (installee) localStorage.setItem(CLE_INSTALLEE, "1"); else localStorage.removeItem(CLE_INSTALLEE); } catch (e) {}
    majInstaller();
  }
  function estInstallee() {
    if (enApplication()) return true;
    try { return localStorage.getItem(CLE_INSTALLEE) === "1"; } catch (e) { return false; }
  }
  function majInstaller() {
    var masque = estInstallee();
    var boutons = Array.prototype.slice.call(document.querySelectorAll("[data-installer]"));
    if ($("installer")) boutons.push($("installer"));
    if ($("entree-installer")) boutons.push($("entree-installer"));
    boutons.forEach(function (b) {
      b.hidden = masque;
      var info = $(b.id === "installer" ? "installer-info" : (b.id === "entree-installer" ? "entree-installer-info" : b.getAttribute("data-installer")));
      if (info && masque) info.hidden = true;
    });
  }
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault(); // on garde l'invite pour la déclencher au clic
    invite = e;
    notePoste(false);
  });
  window.addEventListener("appinstalled", function () { invite = null; notePoste(true); });
  function brancheInstaller(b, info) {
    if (!b || !info) return;
    b.addEventListener("click", function () {
      if (invite) {
        info.hidden = true;
        invite.prompt();
        Promise.resolve(invite.userChoice).then(function () { invite = null; });
        return;
      }
      var safari = /Safari\//.test(navigator.userAgent) && !/Chrom(e|ium)\/|Edg\/|OPR\//.test(navigator.userAgent) && /Mac/.test(navigator.platform || "") && !(navigator.maxTouchPoints > 1);
      var enApplication = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
                          navigator.standalone === true;
      info.textContent = enApplication
        ? "L’application est déjà installée : vous l’utilisez en ce moment."
        : safari ? "Dans Safari : menu Fichier, puis « Ajouter au Dock ». L’application a son propre stockage : exportez d’abord vos dossiers depuis « Mes dossiers », puis importez-les dans l’application."
        : "Déjà installée sur ce poste, ou installation non proposée par ce navigateur. " +
          "Sinon, ouvrez le menu du navigateur puis « Installer le Fil d’Ariane ».";
      info.hidden = false;
    });
  }
  // Pages d'outils de l'espace client : « Installer l'application » (Espace client, client.webmanifest)
  // dans la barre du haut, à gauche du retour. Masqué dans l'application installée ; sans invite du
  // navigateur, le clic explique la marche à suivre dans une bulle sous le bouton.
  function installationClient() {
    var barre = document.querySelector("body.espace-client .entete-client .barre-client");
    var retour = barre && barre.querySelector("a.retour");
    if (!retour || document.querySelector(".actions-client")) return;
    var actions = document.createElement("div");
    actions.className = "actions-client";
    barre.insertBefore(actions, retour);
    actions.appendChild(retour);
    var version = document.querySelector(".version-entete");
    if (version) actions.appendChild(version);   // numéro de version à droite, après le retour
    if (enApplication()) return;
    var b = document.createElement("button");
    b.type = "button"; b.className = "installer-client"; b.title = "Installer l'application Espace client sur ce poste";
    // Même icône que sur l'accueil de l'espace client : flèche vers un plateau.
    b.innerHTML = '<svg viewBox="0 0 256 256" aria-hidden="true"><path d="M224,144v64a8,8,0,0,1-8,8H40a8,8,0,0,1-8-8V144a8,8,0,0,1,16,0v56H208V144a8,8,0,0,1,16,0Zm-101.66,5.66a8,8,0,0,0,11.32,0l40-40a8,8,0,0,0-11.32-11.32L136,124.69V32a8,8,0,0,0-16,0v92.69L93.66,98.34a8,8,0,0,0-11.32,11.32Z"/></svg><span>Installer l\u2019application</span>';
    var info = document.createElement("span");
    info.className = "installer-client-info"; info.setAttribute("role", "status"); info.hidden = true;
    actions.insertBefore(info, retour); actions.insertBefore(b, info);
    b.addEventListener("click", function () {
      if (invite) { info.hidden = true; invite.prompt(); Promise.resolve(invite.userChoice).then(function () { invite = null; }); return; }
      var ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      info.textContent = ios ? "Sur iPhone ou iPad : bouton Partager de Safari, puis « Sur l\u2019écran d\u2019accueil »."
        : "Déjà installée, ou installation non proposée par ce navigateur : menu du navigateur, puis « Installer » ou « Ajouter à l\u2019écran d\u2019accueil ».";
      info.hidden = !info.hidden;
    });
    window.addEventListener("appinstalled", function () { actions.removeChild(b); info.hidden = true; });
  }
  // Le bouton du menu, et tout bouton de page portant data-installer="id de sa zone de message".
  // Plan de comptes : panneau à droite de l'outil, qui pousse la page. S'il reste moins de 720 px à l'outil, fenêtre à part.
  // Ouvert ou fermé : gardé dans l'onglet, d'un outil à l'autre. Sous 1 800 px, le menu de gauche passe en bandeau
  // tant que le panneau est ouvert, sans toucher au choix gardé sur le poste. avant.js pose les mêmes classes avant l'affichage.
  // Détaché : le choix de la fenêtre à part est gardé sur le poste, jusqu'à « Remettre dans la page » (pcg.html).
  function panneauPcg() {
    var CLE = "mini-outils-pcg", CLE_FENETRE = "mini-outils-pcg-fenetre", LARGEUR = 380, MINI = 720, LARGE = 1800, corps = document.body, icone1 = $("ouvrir-pcg"), lien = $("lien-pcg");
    if (!icone1 || DANS_PANNEAU) { corps.classList.remove("pcg-ouvert"); return; }
    var etat = {}, panneau = null, champ = null, idChamp = "", geste = false, enCours = false;
    try { etat = JSON.parse(sessionStorage.getItem(CLE) || "null") || {}; } catch (e) {}
    var garde = function () { try { sessionStorage.setItem(CLE, JSON.stringify(etat)); } catch (e) {} };
    var aPart = function () { try { return localStorage.getItem(CLE_FENETRE) === "1"; } catch (e) { return false; } };
    var noteAPart = function (oui) { try { if (oui) localStorage.setItem(CLE_FENETRE, "1"); else localStorage.removeItem(CLE_FENETRE); } catch (e) {} };
    var surPcg = /(^|\/)pcg(\.html)?$/.test(location.pathname);
    var visible = function () { return corps.classList.contains("pcg-ouvert"); };
    // Place du menu panneau ouvert, et largeur qui reste alors à l'outil.
    var enHaut = function () { return false; };   // menu toujours à gauche depuis 1.186.0
    var tient = function (gauche) {
      var f = $("filtres"), reste = window.innerWidth - LARGEUR - (enHaut(gauche) || corps.classList.contains("menu-ferme") ? 0 : 260) - (corps.classList.contains("avec-filtres") && f ? f.offsetWidth : 0);
      return !surPcg && window.innerWidth > 820 && reste >= MINI;
    };
    var cadre = function () { return panneau && panneau.firstChild.contentWindow; };
    var place = function () {
      if (enCours) return;
      enCours = true;
      var avant = visible(), oui = !!etat.ouvert && tient(etat.gauche);
      if (oui && !panneau) {
        panneau = document.createElement("aside");
        panneau.id = "panneau-pcg";
        panneau.setAttribute("aria-label", "Plan de comptes");
        panneau.innerHTML = '<iframe title="Plan de comptes" src="pcg.html?fenetre" allow="clipboard-write"></iframe>';
        corps.appendChild(panneau);
      }
      corps.classList.toggle("pcg-ouvert", oui);
      if (window.innerWidth > 820 && (oui || avant)) poseMenu(oui ? enHaut(etat.gauche) : menuVoulu());
      var ici = oui || (tient(false) && !aPart()), titre = "Plan de comptes : " + (oui ? "fermer" : ici ? "ouvrir à droite de l'outil" : "ouvrir dans une fenêtre à part");
      [icone1, lien].forEach(function (b) {
        if (!b) return;
        b.title = titre;
        if (ici) b.setAttribute("aria-expanded", String(oui)); else b.removeAttribute("aria-expanded");
      });
      if (lien) lien.classList.toggle("dans-la-page", ici);
      if (oui !== avant) window.dispatchEvent(new Event("resize"));   // la page change de largeur : ce qui s'y mesure se recale
      enCours = false;
    };
    // Fenêtre à part, réutilisée si elle est déjà ouverte : elle revient devant avec sa recherche et ses filtres.
    // Rend false si le navigateur la bloque.
    var fenetre = function (recherche) {
      var l = 560, h = Math.min(900, screen.availHeight - 60), x = Math.max(0, screen.availWidth - l - 20);
      var f = window.open("", "plan-de-comptes", "popup=yes,width=" + l + ",height=" + h + ",left=" + x + ",top=30"), deja = false;
      if (!f) return false;
      try { deja = /\/pcg(\.html)?$/.test(f.location.pathname) && !!f.document.getElementById("recherche"); } catch (err) {}
      if (!deja) f.location.href = new URL("pcg.html?fenetre" + (recherche ? "&q=" + encodeURIComponent(recherche.q) + "&categorie=" + recherche.categorie : ""), location.href).href;
      else if (recherche && f.reprendRecherche) f.reprendRecherche(recherche);
      f.focus();
      return true;
    };
    var ferme = function () { etat.ouvert = 0; etat.gauche = 0; garde(); place(); };
    var visibleA = function (e) { return !!(e && e.isConnected && e.offsetParent && !e.disabled); };
    var versIcone = function () { (visibleA(icone1) ? icone1 : lien).focus(); };   // celle du bandeau, ou le lien du menu de gauche
    var champPret = function () {
      if (champ && !champ.isConnected && idChamp) champ = $(idChamp);
      return visibleA(champ);
    };
    // Appelé par le plan de comptes, dans le panneau ou dans la fenêtre à part.
    window.MiniPanneauPcg = {
      prendCurseur: function () { return geste; },   // ouvert d'un clic, et non rouvert avec la page
      ferme: function () { ferme(); versIcone(); },
      // Différé : la fenêtre a ainsi pour origine la page, et non le cadre du panneau, qui disparaît au changement d'outil.
      detache: function (recherche, bloquee) {
        setTimeout(function () { if (!fenetre(recherche)) { bloquee(); return; } noteAPart(true); ferme(); }, 0);
      },
      // Depuis la fenêtre à part : le panneau revient avec la recherche. Rend false s'il n'a pas la place.
      remet: function (recherche) {
        if (!tient(false)) return false;
        noteAPart(false);
        try { sessionStorage.setItem("mini-outils-pcg-recherche", JSON.stringify(recherche)); } catch (e) {}
        geste = true; etat.ouvert = 1; etat.gauche = 0; garde();
        place();
        var f = cadre();
        if (f.reprendRecherche) { f.reprendRecherche(recherche); f.focus(); f.document.getElementById("recherche").focus({ preventScroll: true }); }
        return true;
      },
      champPret: champPret,   // Échap a un champ où revenir
      // Échap : le curseur revient au dernier champ de l'outil, contenu sélectionné pour que coller le remplace.
      // Une zone de plusieurs lignes garde son texte : le curseur seul y revient.
      retour: function () {
        window.focus();
        if (!champPret()) { versIcone(); return; }
        champ.focus();
        if (champ.tagName === "INPUT") champ.select();
      },
      chercheOutil: function () { window.focus(); var r = $("recherche-menu"); r.focus({ preventScroll: true }); r.select(); }
    };
    document.addEventListener("focusin", function (e) {
      var c = e.target;
      if (!c.closest || !c.closest("#contenu") || !(c.tagName === "TEXTAREA" || (c.tagName === "INPUT" && !/^(checkbox|radio|button|submit|reset|file|range|color)$/.test(c.type)))) return;
      champ = c; idChamp = c.id;
    });
    document.addEventListener("click", function (e) {
      if (!e.target.closest || !e.target.closest("#ouvrir-pcg, #lien-pcg")) return;
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;   // le navigateur ouvre le lien comme demandé
      e.preventDefault();
      if (visible()) { ferme(); versIcone(); return; }
      if (!tient(false)) { if (!fenetre()) window.open("pcg.html?fenetre", "_blank"); return; }
      if (aPart() && fenetre()) return;   // bloquée par le navigateur : le panneau s'ouvre
      geste = true; etat.ouvert = 1; etat.gauche = 0; garde();
      var deja = !!panneau;
      place();
      var f = cadre(), r = deja && f.document.getElementById("recherche");
      if (r) { f.focus(); r.focus({ preventScroll: true }); r.select(); }
    });
    // Menu remis à gauche pendant que le panneau est ouvert : c'est un choix, le panneau ne le déplace plus.
    // Écouté avant le bouton lui-même (capture), qui recale la page aussitôt.
    document.addEventListener("click", function (e) {
      if (!etat.ouvert || !e.target.closest || !e.target.closest("#replier-menu")) return;
      etat.gauche = corps.classList.contains("menu-replie") ? 1 : 0; garde();
    }, true);
    window.addEventListener("resize", place);
    window.addEventListener("storage", function (e) { if (e.key === CLE_FENETRE) place(); });   // choix fait dans un autre onglet
    var large = window.matchMedia("(min-width: 1440px)");   // le menu vient de suivre la largeur : le panneau reprend la main
    if (large.addEventListener) large.addEventListener("change", place);
    place();
  }
  function installation() {
    installationClient();
    brancheInstaller($("installer"), $("installer-info"));
    if ($("installer")) $("installer").insertAdjacentHTML("afterbegin", ICONE_INSTALLER);
    brancheInstaller($("entree-installer"), $("entree-installer-info"));
    if ($("entree-veille")) { if (window.FilArianeAnimation) $("entree-veille").addEventListener("click", ecranVeille); else $("entree-veille").hidden = true; }
    panneauPcg();
    Array.prototype.forEach.call(document.querySelectorAll("[data-installer]"), function (b) {
      b.insertAdjacentHTML("afterbegin", ICONE_INSTALLER);
      brancheInstaller(b, $(b.getAttribute("data-installer")));
    });
    majInstaller();
    if (!enApplication() && navigator.getInstalledRelatedApps) {
      navigator.getInstalledRelatedApps().then(function (apps) { if (apps && apps.length) notePoste(true); }).catch(function () {});
    }
  }

  // Copie d'un long passage des textes du site : un message bref rappelle qu'ils sont protégés, sans empêcher la copie.
  // Compte le texte des pages d'information et, sur un outil, celui de l'aide et des règles. Jamais les écritures, montants,
  // tableaux, courriers et notes produits pour un dossier (ils sont à l'utilisateur), ni une saisie ou un bouton « Copier ».
  function rappelCopie() {
    var SEUIL = 400, INFOS = ["index.html", "aide.html", "mode-emploi.html", "a-propos.html", "manifeste.html", "securite.html", "logiciels-compatibles.html",
      "supervision-tenue-aide.html", "versions.html", "cgu.html", "mentions-legales.html"];
    var zones = INFOS.indexOf(pageCourante()) >= 0 ? "main" : "#panneau-aide:not([hidden]), details.mode-emploi[open], #panneau-regles:not([hidden])";
    document.addEventListener("copy", function () {
      var s = window.getSelection(), a = document.activeElement, n = 0;
      if (!s || !s.rangeCount || s.isCollapsed || (a && /^(INPUT|TEXTAREA)$/.test(a.tagName))) return;
      var r = s.getRangeAt(0), dans = r.commonAncestorContainer;
      if (dans.nodeType !== 1) dans = dans.parentElement;
      if (dans && dans.closest(zones)) n = s.toString().trim().length;
      else Array.prototype.forEach.call(r.cloneContents().querySelectorAll(zones), function (z) { n += z.textContent.replace(/\s+/g, " ").trim().length; });
      if (n < SEUIL) return;
      notifie("Ce contenu est protégé : il ne peut être recopié sans l'autorisation du propriétaire.", { bouton: "En savoir plus", action: function () { location.href = "cgu.html#propriete"; } });
    });
  }

  // Pied de page commun : liens légaux et mention « Un projet STRUCTURRE », ajoutés
  // après les indications propres à chaque page.
  function pied() {
    var c = document.querySelector(".site-footer .conteneur");
    if (!c) return;
    var bloc = document.createElement("div");
    bloc.className = "pied-commun";
    bloc.innerHTML =
      '<nav class="legal" aria-label="Liens légaux">' +
      '<a href="mentions-legales.html">Mentions légales</a>' +
      '<a href="cgu.html">Conditions d\'utilisation</a>' +
      '<a href="mentions-legales.html#donnees">Données personnelles</a>' +
      '<button type="button" class="lien-cookies" data-gerer-cookies>Gérer les cookies</button>' +
      '<a href="securite.html">Sécurité</a>' +
      '<a href="aide.html">Aide</a>' +
      '<a href="logiciels-compatibles.html">Logiciels compatibles</a>' +
      '<a href="versions.html">Nouveautés</a></nav>' +
      // Pages de l'espace client : pas de mention « Un projet STRUCTURRE » ; l'outil porte la
      // signature de son fournisseur (outils-client.js), depuis 1.126.1.
      // Elles n'ont pas de menu : le numéro de version, affiché en bas du menu sur le site, vient ici.
      (document.body.classList.contains("espace-client") ? '<a class="version-pied" href="versions.html" title="Version ' + VERSION + ' : nouveautés">v' + VERSION + '</a>' :
      '<span class="projet">Un projet <a href="https://structurre.fr" target="_blank" rel="noopener">' +
      '<img src="icones/structurre.svg" alt="" width="20" height="20">STRUCTURRE</a></span>');
    c.appendChild(bloc);
    // Mention de protection, en toutes lettres.
    var protege = document.createElement("p");
    protege.className = "protection";
    protege.textContent = "© Le Fil d’Ariane (fildariane.fr) : l’ensemble du site est une œuvre protégée, qui ne peut être recopiée sans l’autorisation du propriétaire.";
    bloc.insertAdjacentElement("afterend", protege);
    // Espace client : le numéro de version aussi dans l'en-tête, à droite (après le retour).
    var nomSite = document.body.classList.contains("espace-client") && document.querySelector(".entete-client .marques strong");
    if (nomSite && !document.querySelector(".version-entete")) {
      var v = document.createElement("a");
      v.className = "version-entete"; v.href = "versions.html"; v.title = "Version " + VERSION + " : nouveautés"; v.textContent = "v" + VERSION;
      var droite = document.querySelector(".entete-client .actions-client");
      if (droite) droite.appendChild(v); else nomSite.insertAdjacentElement("afterend", v);
    }
  }

  // Bandeau de consentement à la mesure d'audience : consentement.css et consentement.js,
  // chargés ici pour toutes les pages. Rien n'est envoyé à Google sans l'accord du visiteur.
  function consentement() {
    var css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "consentement.css";
    // Le script attend la feuille de style : le bandeau est placé d'après sa taille réelle.
    css.onload = css.onerror = function () {
      var js = document.createElement("script");
      js.src = "consentement.js";
      document.body.appendChild(js);
    };
    document.head.appendChild(css);
  }

  // Sur téléphone, à l'arrivée sur le site : une page bleue en plein écran prévient que le site
  // s'utilise surtout sur ordinateur ; le bouton blanc la referme et laisse sur la page demandée. Affichée une seule fois
  // par appareil (localStorage : elle ne revient ni d'une page à l'autre ni aux visites suivantes).
  // C'est le CSS (écran de 820 px de large au plus) qui l'affiche : rien sur ordinateur.
  // Téléphone : sur un outil où l'on colle (textarea.saisie) ou dépose des données, un bandeau discret en haut de
  // l'outil signale qu'il est plus confortable sur ordinateur. On le ferme d'un geste, une fois
  // pour toutes. Les autres pages s'utilisent sans avertissement.
  function avisMobile() {
    var CLE = "mini-outils-avis-mobile";
    try { if (localStorage.getItem(CLE)) return; } catch (e) { /* stockage indisponible : on affiche */ }
    var contenu = $("contenu"), h1 = document.querySelector("main > .conteneur > h1");
    if (!outilPage() || !contenu || !h1 || !document.querySelector("#contenu textarea.saisie, #contenu input[type=file]:not([accept*=json]), dialog textarea.saisie, .import textarea.saisie")) return;
    var avis = document.createElement("div");
    avis.id = "avis-mobile";
    avis.setAttribute("role", "note");
    avis.innerHTML = '<p>Cet outil demande de coller ou de déposer des données : il est plus confortable sur ordinateur.</p>' +
      '<button type="button" class="btn-icone-seule" aria-label="Fermer ce message">' + icone("fermer", 16) + '</button>';
    avis.querySelector("button").addEventListener("click", function () {
      try { localStorage.setItem(CLE, "1"); } catch (e) { /* rien */ }
      avis.remove();
    });
    h1.parentNode.insertBefore(avis, h1);
  }

  // Accueil : au-dessus des cartes d'outils, les plus utilisés en raccourcis, puis un filtre par
  // rubrique (Tous, Production, Clôture…) qui n'affiche que le groupe choisi.
  var PLUS_UTILISES = ["fnp.html", "import-banque.html", "abo-mensuel.html", "indemnites-km.html", "extournes.html"];
  function filtresAccueil() {
    var section = $("outils"), titres = section ? section.querySelectorAll("h3.cartes-titre") : [];
    if (!titres.length) return;
    var premier = titres[0];
    var tous = OUTILS.concat(ANALYSE, FEC_OUTIL, REFERENTIEL, WIKI_OUTIL);
    var raccourcis = document.createElement("div");
    raccourcis.className = "plus-utilises";
    // Sur ce poste : les outils les plus copiés d'abord (au moins deux copies), complétés par la liste fixe.
    var usage = litJson(CLE_USAGE), perso = Object.keys(usage).filter(function (f) { return usage[f] >= 2; })
      .sort(function (a, b) { return usage[b] - usage[a]; });
    var liste = perso.concat(PLUS_UTILISES.filter(function (f) { return perso.indexOf(f) < 0; })).slice(0, 5);
    raccourcis.innerHTML = '<span class="plus-utilises-titre">' + (perso.length ? "Vos plus utilisés" : "Les plus utilisés") + '</span>';
    liste.forEach(function (f) {
      var o = tous.filter(function (x) { return x.fichier === f; })[0];
      if (!o) return;
      var a = document.createElement("a");
      a.href = o.fichier;
      a.textContent = o.nom;
      if (o.horsCabinet) a.className = "hors-cabinet";
      raccourcis.appendChild(a);
    });
    var groupes = Array.prototype.map.call(titres, function (h) {
      return { titre: h, cartes: h.nextElementSibling, nom: h.textContent.replace(/^Outils de /, "").replace(/ au dirigeant$/, "") };
    });
    var filtre = document.createElement("div");
    filtre.className = "filtres-outils";
    filtre.setAttribute("role", "group");
    filtre.setAttribute("aria-label", "Afficher une rubrique");
    var bouton = function (nom, n, groupe) {
      var b = document.createElement("button");
      b.type = "button";
      b.innerHTML = "<span></span> <span class=\"compte\"></span>";
      b.firstChild.textContent = nom.charAt(0).toUpperCase() + nom.slice(1);
      b.lastChild.textContent = n === null ? "" : n;
      b.setAttribute("aria-pressed", groupe ? "false" : "true");
      b.addEventListener("click", function () {
        filtre.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        groupes.forEach(function (g) { var vu = !groupe || g === groupe; g.titre.hidden = !vu; g.cartes.hidden = !vu; });
        annonceAccueil(groupe ? b.firstChild.textContent + " : " + n + (n > 1 ? " outils affichés" : " outil affiché") : "Tous les outils affichés");
      });
      filtre.appendChild(b);
    };
    // « Tous » sans nombre : le titre annonce les outils, Référentiel compris ici, les deux différeraient.
    // Nombres refaits à la connexion et à la déconnexion ; une rubrique sans outil à montrer perd son bouton.
    var remplit = function () {
      filtre.textContent = "";
      bouton("Tous", null, null);
      groupes.forEach(function (g) {
        var n = Array.prototype.filter.call(g.cartes.querySelectorAll("a.carte"), function (a) {
          return !(estCabinet() && a.classList.contains("hors-cabinet")) && !(sansCompte() && a.classList.contains("reserve-compte"));
        }).length;
        g.titre.hidden = g.cartes.hidden = false;
        if (n) bouton(g.nom, n, g);
      });
    };
    remplit();
    document.addEventListener("fil-ariane-compte-affiche", remplit);
    marqueReserves(raccourcis);
    premier.parentNode.insertBefore(raccourcis, premier);
    premier.parentNode.insertBefore(filtre, premier);
  }

  // Calcul local, dit au moment où l'on s'inquiète : sous chaque zone où l'on dépose un fichier
  // ou colle des données (relevé, grand livre, balance), une ligne rappelle qu'ils restent sur le
  // poste. Pas pour l'import d'un dossier « .ariane », qui est déjà le sien.
  function rappelLocal() {
    var contenu = $("contenu");
    if (!outilPage() || !contenu) return;
    var ligne = function (texte) {
      var p = document.createElement("p");
      p.className = "fichier-local";
      p.innerHTML = icone("securite", 16) + "<span>" + texte + "</span>";
      return p;
    };
    contenu.querySelectorAll('input[type="file"]').forEach(function (f) {
      if (/\.ariane\b/.test(f.accept || "")) return;
      var zone = f.closest(".lecteur-depot, .depot, .depot-referentiel, .depot-liasse") || f.parentNode;
      if (zone.hidden) return;   // reçoit la comptabilité ouverte, sans encart
      if (zone.nextElementSibling && zone.nextElementSibling.classList.contains("fichier-local")) return;
      zone.parentNode.insertBefore(ligne(f.multiple ? "Ces fichiers sont lus sur votre poste. Ils ne sont envoyés nulle part."
        : "Ce fichier est lu sur votre poste. Il n'est envoyé nulle part."), zone.nextSibling);
    });
    contenu.querySelectorAll("textarea.saisie").forEach(function (t) {
      if (t.hidden || t.readOnly) return;
      var avant = t.previousElementSibling;
      if (avant && avant.classList.contains("fichier-local")) return;
      t.parentNode.insertBefore(ligne("Ce que vous collez reste sur votre poste. Rien n'en est envoyé."), t.nextSibling);
    });
  }

  // Téléphone : barre fixée en bas de l'écran qui garde le résultat sous les yeux pendant la
  // saisie (sur une colonne, le résultat est loin sous les champs). Elle reprend le titre et le
  // montant du résultat principal (.resultat) et, s'il y en a un, le bouton de copie. Elle
  // s'efface quand le résultat lui-même est à l'écran. Visible sous 820 px seulement (CSS).
  // Sans montant ni résultat à garder sous les yeux (écritures, note, courrier à copier), pas de barre :
  // elle n'afficherait que « Copier », déjà au bas de la page.
  // Résultat collé (ordinateur, depuis 1.263.0) : quand le cadre du résultat sort de l'écran, son montant reste sous la barre de
  // la page, au-dessus de la colonne de droite. La page le donne par window.resultatAColler() :
  // { cadre: élément, titre, valeurs: [{ nom, valeur, ici }] }, ou null sans résultat.
  function resultatColle() {
    if (!window.resultatAColler || !outilPage()) return;
    var z = document.createElement("button"), prevu = false;
    z.type = "button"; z.id = "resultat-colle"; z.title = "Revenir au résultat"; z.hidden = true;
    document.body.appendChild(z);
    var maj = function () {
      prevu = false;
      var r = window.innerWidth >= 1100 ? window.resultatAColler() : null, b = $("barre-page");
      if (!r || !r.cadre || !b || r.cadre.closest("[inert]")) { z.hidden = true; return; }   // outil réservé, flouté : rien
      var haut = b.getBoundingClientRect().bottom, c = r.cadre.getBoundingClientRect(), col = r.cadre.closest(".colonne") || r.cadre, g = col.getBoundingClientRect();
      // Visible : 60 px du cadre, ou l'essentiel de sa hauteur, dans l'écran sous la barre.
      var vu = Math.min(c.bottom, window.innerHeight) - Math.max(c.top, haut) > Math.min(60, c.height * 0.7);
      z.hidden = vu || !c.width;
      if (z.hidden) return;
      z.style.left = g.left + "px"; z.style.width = g.width + "px"; z.style.top = haut + "px";
      var texte = [r.titre].concat(r.valeurs.map(function (v) { return v.nom + v.valeur + !!v.ici; })).join("|");
      if (z.dataset.texte === texte) return;
      z.dataset.texte = texte; z.textContent = "";
      var t = document.createElement("span"); t.className = "rc-titre"; t.textContent = r.titre; z.appendChild(t);
      r.valeurs.forEach(function (v) {
        var s = document.createElement("span"), m = document.createElement("b");
        s.className = "rc-valeur" + (v.ici ? " ici" : ""); s.textContent = v.nom; m.textContent = v.valeur; s.appendChild(m); z.appendChild(s);
      });
    };
    var suit = function () { if (!prevu) { prevu = true; requestAnimationFrame(maj); } };
    z.addEventListener("click", function () { var r = window.resultatAColler(); if (r) r.cadre.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" }); });
    document.addEventListener("scroll", suit, { passive: true, capture: true });
    ["resize", "load"].forEach(function (t) { window.addEventListener(t, suit); });
    ["input", "change", "click"].forEach(function (t) { document.addEventListener(t, function () { setTimeout(suit, 30); }); });
    suit();
  }
  // Barème échu : l'outil le dit, avec la source à consulter (echeances.js).
  function echeancesPage() {
    if (!outilPage() && pageCourante() !== "recommandations.html") return;
    var page = pageCourante().replace(/\.html$/, "");
    chargeScript("echeances.js").then(function () {
      var d = new Date(), l = window.EcheancesBaremes.echus(d.getFullYear() + "-" + deux(d.getMonth() + 1) + "-" + deux(d.getDate()), page);
      var repere = Array.prototype.filter.call(document.querySelectorAll("#contenu main .grille, #contenu main .panel"), function (x) { return !x.closest("dialog") && !x.classList.contains("reserve"); })[0];
      if (!l.length || !repere) return;
      var z = document.createElement("div");
      z.id = "echeances-ici"; z.className = "compta-ici echeance"; z.innerHTML = icone("alerte", 16) + "<p></p>";
      z.querySelector("p").textContent = l.map(function (e) { return e.nom + " : valeurs connues jusqu'au " + dateFr(lireDate(e.fin)) + ". " + (e.motif ? e.motif + " " : "") + "À vérifier : " + e.source + "."; }).join(" ");
      repere.parentNode.insertBefore(z, repere);
    }).catch(function () {});
  }
  function barreResultat() {
    if (!outilPage()) return;
    var liste = Array.prototype.slice.call(document.querySelectorAll("#contenu .resultat, #contenu [data-barre-resultat]")), copier = $("copier");
    if (!liste.length) return;
    // Un outil à plusieurs vues (« Une facture », « Plusieurs factures ») a un résultat par vue : celui qui est affiché compte.
    function resultat() { return liste.filter(function (r) { return r.offsetParent !== null; })[0] || liste[0]; }
    function cadreDe(r) { return r.closest(".panel") || r; }
    // De même pour la copie : si « Copier » est masqué, le bouton principal qui le remplace à côté.
    function boutonCopie() {
      if (!copier.hidden) return copier;
      return Array.prototype.filter.call(copier.parentNode.children, function (b) { return b.matches("button.btn:not(.ghost)") && !b.hidden; })[0] || copier;
    }
    var barre = document.createElement("div");
    barre.id = "barre-resultat";
    barre.innerHTML = '<a class="br-voir" href="#"><span class="br-lib"></span><strong class="br-val"></strong></a>' +
      (copier ? '<button type="button" class="btn br-copier">Copier</button>' : "");
    document.body.appendChild(barre);
    var lib = barre.querySelector(".br-lib"), val = barre.querySelector(".br-val"), btn = barre.querySelector(".br-copier");
    barre.querySelector(".br-voir").addEventListener("click", function (e) {
      e.preventDefault();
      cadreDe(resultat()).scrollIntoView({ behavior: "smooth", block: "start" });
    });
    if (btn) btn.addEventListener("click", function () { boutonCopie().click(); });
    function nommeBouton() {
      // Le libellé du bouton de la page s'il est court (« Copier le tableau »), sinon « Copier ».
      var b = boutonCopie(), nom = b.textContent.trim();
      btn.disabled = b.disabled;
      if (b.classList.contains("copie-faite")) return;   // « Copié », le temps de la confirmation
      nom = nom && nom.length <= 18 ? nom : "Copier";
      if (btn.textContent !== nom) btn.textContent = nom;
    }
    var aLEcran = new Set();
    var maj = function () {
      var res = resultat(), cadre = cadreDe(res), visibleCadre = aLEcran.has(cadre);
      // Libellé : celui posé juste au-dessus du montant s'il y en a un, sinon le titre du cadre.
      var avant = res.previousElementSibling, titre = cadre.querySelector(".eyebrow");
      lib.textContent = avant && avant.classList.contains("sous-titre") && avant.textContent.trim() ? avant.textContent.trim()
        : titre ? titre.textContent.replace(/^\s*\d+\s*—\s*/, "") : "Résultat";
      if (res.hasAttribute("data-a-confirmer")) lib.textContent += ", à confirmer";   // LMNP : le cadre porte une réserve
      val.textContent = res.textContent.trim();
      if (btn) nommeBouton();
      var vide = !val.textContent || res.offsetParent === null;
      barre.classList.toggle("visible", !vide && !visibleCadre);
      document.body.classList.toggle("avec-barre-resultat", !vide && !visibleCadre);
      mesure();
    };
    // Hauteur réelle de la barre : la barre d'actions et les messages du bas se posent au-dessus (commun.css, --bas-resultat).
    function mesure() { document.body.style.setProperty("--bas-resultat", (barre.classList.contains("visible") ? barre.offsetHeight : 0) + "px"); }
    window.addEventListener("resize", mesure);
    if ("IntersectionObserver" in window) {
      var vue = new IntersectionObserver(function (l) {
        l.forEach(function (x) { if (x.isIntersecting) aLEcran.add(x.target); else aLEcran.delete(x.target); });
        maj();
      }, { threshold: 0.15 });
      liste.map(cadreDe).forEach(function (c) { vue.observe(c); });
    }
    var suivi = new MutationObserver(maj);
    liste.map(cadreDe).concat(copier ? copier.parentNode : []).forEach(function (c) {
      suivi.observe(c, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["disabled", "hidden"] });
    });
    maj();
  }

  // Sélecteur à segments : une liste déroulante de classe « segments » est remplacée à
  // l'écran par des boutons accolés, un par choix. La liste reste dans la page, masquée :
  // les calculs lisent toujours sa valeur et « Réinitialiser » agit sur elle comme avant.
  // Listes déroulantes : chaque <select> (sauf « segments », déjà en boutons) devient un menu à
  // recherche, comme l'énergie (P.3) des taxes véhicules : un champ où l'on tape pour filtrer, la
  // liste des choix en dessous. Le <select> reste dans la page, caché : il garde la valeur, que les
  // outils lisent et posent comme avant (value, selectedIndex, évènements input et change).
  // Exceptions : un <select> déjà caché par la page (aria-hidden="true"), multiple, ou marqué
  // data-natif. Les listes ajoutées plus tard par un outil sont transformées à leur arrivée.
  // Facultatif : data-placeholder sur le <select> (texte gris du champ vide) ; sur une <option>,
  // data-recherche (mots trouvés par la recherche sans être affichés) et data-detail (seconde
  // ligne, plus petite, sous le nom du choix) et data-icone (icône du dictionnaire, devant le nom
  // dans la liste et dans le champ).
  var DESC_VALEUR = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
  var DESC_INDEX = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "selectedIndex");
  var nMenus = 0;
  function simplifie(t) { return String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  function menuRecherche(sel) {
    if (sel.menuRecherche || sel.multiple || sel.classList.contains("segments") || sel.hasAttribute("data-natif") ||
        sel.getAttribute("aria-hidden") === "true") return;
    sel.menuRecherche = true;
    var n = ++nMenus;
    var cadre = document.createElement("div"), champ = document.createElement("input"), ul = document.createElement("ul");
    cadre.className = "recherche-liste menu-liste";
    champ.type = "text";
    champ.autocomplete = "off";
    champ.spellcheck = false;
    champ.setAttribute("role", "combobox");
    champ.setAttribute("aria-autocomplete", "list");
    champ.setAttribute("aria-expanded", "false");
    ul.className = "choix-liste";
    ul.id = "menu-liste-" + n;
    ul.setAttribute("role", "listbox");
    ul.hidden = true;
    champ.setAttribute("aria-controls", ul.id);
    // Libellé : celui du <select> (aria-label ou <label for>), dont le clic place le curseur dans le champ.
    if (sel.getAttribute("aria-label")) champ.setAttribute("aria-label", sel.getAttribute("aria-label"));
    if (sel.getAttribute("data-placeholder")) champ.placeholder = sel.getAttribute("data-placeholder");
    var libelle = sel.id && document.querySelector('label[for="' + sel.id + '"]');
    if (libelle) {
      if (!libelle.id) libelle.id = "menu-libelle-" + n;
      champ.setAttribute("aria-labelledby", libelle.id);
      libelle.addEventListener("click", function (e) { e.preventDefault(); champ.focus(); });
    }
    sel.parentNode.insertBefore(cadre, sel);
    cadre.appendChild(champ);
    cadre.appendChild(ul);
    cadre.appendChild(sel);
    sel.classList.add("menu-remplace");
    sel.tabIndex = -1;

    var proposees = [], active = -1, choix = false;   // choix : une frappe ou une flèche a désigné un choix
    var texte = function () { var o = sel.options[DESC_INDEX.get.call(sel)]; return o ? o.textContent.trim() : ""; };
    var tous = function () {
      return Array.prototype.filter.call(sel.options, function (o) { return !o.disabled && !o.hidden; })
        .map(function (o) { return { valeur: o.value, nom: o.textContent.trim(), groupe: o.parentNode.tagName === "OPTGROUP" ? o.parentNode.label : "",
                                     recherche: o.getAttribute("data-recherche") || "", detail: o.getAttribute("data-detail") || "", icone: o.getAttribute("data-icone") || "" }; });
    };
    var maj = function () {
      if (document.activeElement !== champ) champ.value = texte();
      // Classe d'état posée par l'outil sur la liste (champ manquant…), reprise par le champ.
      champ.className = Array.prototype.filter.call(sel.classList, function (c) { return c !== "menu-remplace"; }).join(" ");
      champ.disabled = sel.disabled;
      cadre.hidden = sel.hidden;
      var o = sel.options[DESC_INDEX.get.call(sel)], ic = (o && o.getAttribute("data-icone")) || "";
      if (ic === (cadre.getAttribute("data-icone") || "")) return;
      var deja = cadre.querySelector(".icone-champ");
      if (deja) cadre.removeChild(deja);
      if (TRACES[ic]) { cadre.setAttribute("data-icone", ic); cadre.insertAdjacentHTML("afterbegin", '<span class="icone-champ">' + icone(ic, 16) + '</span>'); }
      else cadre.removeAttribute("data-icone");
    };
    var montre = function () {
      ul.textContent = "";
      var groupe = "";
      proposees.forEach(function (c, k) {
        if (c.groupe && c.groupe !== groupe) {
          groupe = c.groupe;
          var g = document.createElement("li");
          g.className = "groupe";
          g.textContent = groupe;
          ul.appendChild(g);
        }
        var li = document.createElement("li");
        li.setAttribute("role", "option");
        li.id = ul.id + "-" + k;
        li.setAttribute("aria-selected", String(k === active));
        li.textContent = c.nom;
        if (TRACES[c.icone]) { li.setAttribute("data-icone", c.icone); li.insertAdjacentHTML("afterbegin", icone(c.icone, 16)); }
        if (c.detail) { var d = document.createElement("small"); d.className = "detail"; d.textContent = c.detail; li.appendChild(d); }
        li.addEventListener("mousedown", function (e) { e.preventDefault(); choisit(c); });
        ul.appendChild(li);
      });
      if (!proposees.length && !ul.hidden) {
        var vide = document.createElement("li");
        vide.className = "aucun";
        vide.textContent = "Aucun choix ne correspond.";
        ul.appendChild(vide);
      }
      champ.setAttribute("aria-expanded", String(!ul.hidden));
      var a = ul.querySelector('[aria-selected="true"]');
      // Lecteur d'écran : l'option mise en avant par les flèches est annoncée comme active.
      if (a && !ul.hidden) champ.setAttribute("aria-activedescendant", a.id); else champ.removeAttribute("aria-activedescendant");
      if (a) a.scrollIntoView({ block: "nearest" });
    };
    var ouvre = function () {
      proposees = tous();
      active = Math.max(0, proposees.map(function (c) { return c.valeur; }).indexOf(DESC_VALEUR.get.call(sel)));
      ul.hidden = false;
      choix = false;
      montre();
    };
    var filtre = function () {
      choix = !!champ.value.trim();
      // Tous les mots tapés doivent se retrouver, dans n'importe quel ordre.
      var mots = simplifie(champ.value.trim()).split(/\s+/).filter(Boolean);
      proposees = tous().filter(function (c) { var t = simplifie(c.nom + " " + c.valeur + " " + c.groupe + " " + c.recherche); return mots.every(function (m) { return t.indexOf(m) !== -1; }); });
      active = proposees.length ? 0 : -1;
      ul.hidden = false;
      montre();
    };
    var ferme = function () { ul.hidden = true; proposees = []; montre(); };
    var choisit = function (c) {
      var change = DESC_VALEUR.get.call(sel) !== c.valeur;
      DESC_VALEUR.set.call(sel, c.valeur);
      champ.value = texte();
      ferme();
      if (change) {
        sel.dispatchEvent(new Event("input", { bubbles: true }));
        sel.dispatchEvent(new Event("change", { bubbles: true }));
      }
    };
    champ.addEventListener("focus", function () { champ.select(); ouvre(); });
    champ.addEventListener("click", function () { if (ul.hidden) ouvre(); });
    champ.addEventListener("input", filtre);
    champ.addEventListener("keydown", function (e) {
      if (ul.hidden) { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); ouvre(); } return; }
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && proposees.length) {
        e.preventDefault();
        active = (active + (e.key === "ArrowDown" ? 1 : -1) + proposees.length) % proposees.length;
        choix = true;
        montre();
      // Tab garde le choix désigné, puis passe au champ suivant ; sans frappe ni flèche, rien ne change.
      } else if (e.key === "Tab") { if (choix && proposees[active]) choisit(proposees[active]); }
      else if (e.key === "Enter") { e.preventDefault(); if (active >= 0 && proposees[active]) choisit(proposees[active]); }
      else if (e.key === "Escape") { e.stopPropagation(); champ.value = texte(); ferme(); }
    });
    champ.addEventListener("blur", function () { champ.value = texte(); ferme(); });
    // Valeur posée par l'outil (calcul, dossier rouvert, « Réinitialiser ») : le champ suit.
    Object.defineProperty(sel, "value", { configurable: true, get: function () { return DESC_VALEUR.get.call(this); },
      set: function (v) { DESC_VALEUR.set.call(this, v); maj(); } });
    Object.defineProperty(sel, "selectedIndex", { configurable: true, get: function () { return DESC_INDEX.get.call(this); },
      set: function (v) { DESC_INDEX.set.call(this, v); maj(); } });
    sel.addEventListener("change", maj);
    new MutationObserver(maj).observe(sel, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "disabled", "hidden", "selected"] });
    maj();
  }
  function menusRecherche() {
    Array.prototype.forEach.call(document.querySelectorAll("select"), menuRecherche);
    new MutationObserver(function (l) {
      l.forEach(function (m) {
        Array.prototype.forEach.call(m.addedNodes, function (nd) {
          if (nd.nodeType !== 1) return;
          if (nd.tagName === "SELECT") menuRecherche(nd);
          else Array.prototype.forEach.call(nd.querySelectorAll("select"), menuRecherche);
        });
      });
    }).observe(document.body, { childList: true, subtree: true });
  }

  function segments() {
    Array.prototype.forEach.call(document.querySelectorAll("select.segments"), function (liste) {
      var groupe = document.createElement("div");
      groupe.className = "segments";
      groupe.setAttribute("role", "group");
      var libelle = liste.id && document.querySelector('label[for="' + liste.id + '"]');
      if (libelle) groupe.setAttribute("aria-label", libelle.textContent.trim());
      var boutons = Array.prototype.map.call(liste.options, function (option) {
        var b = document.createElement("button");
        b.type = "button";
        // Icône facultative : « data-icone » sur le choix donne le nom d'une icône du dictionnaire
        // (TRACES) ; elle se place devant le libellé et prend la couleur du texte.
        var nomIcone = option.getAttribute("data-icone");
        if (nomIcone && TRACES[nomIcone]) {
          b.className = "avec-icone";
          b.innerHTML = icone(nomIcone, 18);
          var texte = document.createElement("span");
          texte.textContent = option.textContent;
          b.appendChild(texte);
        } else {
          b.textContent = option.textContent;
        }
        b.addEventListener("click", function () {
          if (liste.value === option.value) return;
          liste.value = option.value;
          liste.dispatchEvent(new Event("input", { bubbles: true }));
          liste.dispatchEvent(new Event("change", { bubbles: true }));
        });
        groupe.appendChild(b);
        return b;
      });
      var accorde = function () {
        boutons.forEach(function (b, i) { b.setAttribute("aria-pressed", String(i === liste.selectedIndex)); });
      };
      liste.addEventListener("input", accorde);
      liste.addEventListener("change", accorde);
      accorde();
      liste.hidden = true;
      liste.parentNode.insertBefore(groupe, liste.nextSibling);
    });
  }

  // Colonne, ligne ou bloc copié d'un tableur : une cellule par case de montant, vers le bas et vers la droite. Les lignes
  // et colonnes calculées, sans case, sont sautées. Tout ou rien : si le bloc dépasse ou si une valeur est illisible, rien
  // n'est écrit. Rend faux quand la case n'est pas dans un tableau de saisie.
  function colleBloc(c, texte) {
    var td = c.closest("td, th"), tr = td && td.parentNode;
    if (!tr || !tr.closest("table") || tr.closest("dialog")) return false;
    var caseDe = function (ligne, col) {
      var l = ligne.cells[col] ? ligne.cells[col].querySelectorAll("input[inputmode=decimal]") : [];
      return l.length === 1 && l[0].offsetParent && !l[0].disabled && !l[0].readOnly ? l[0] : null;
    };
    if (caseDe(tr, td.cellIndex) !== c) return false;
    var bloc = texte.replace(/\r\n?/g, "\n").replace(/\n+$/, "").split("\n").map(function (l) { return l.split("\t").map(function (v) { return v.trim(); }); });
    var large = Math.max.apply(null, bloc.map(function (l) { return l.length; })), haut = bloc.length;
    var cols = [], lignes = [], i;
    for (i = td.cellIndex; i < tr.cells.length; i++) if (caseDe(tr, i)) cols.push(i);
    for (var x = tr; x; x = x.nextElementSibling) if (x.cells && caseDe(x, td.cellIndex)) lignes.push(x);
    var refuse = function (motif) { notifie("Rien n'a été collé : " + motif, { erreur: true, duree: 9000 }); return true; };
    if (large > cols.length) return refuse(large + " colonnes copiées, " + cols.length + " à remplir à partir de cette case.");
    if (haut > lignes.length) return refuse(haut + " lignes copiées, " + lignes.length + " à remplir à partir de cette case.");
    var poses = [], fautive = "", sansCase = false;
    bloc.forEach(function (l, a) {
      l.forEach(function (v, b) {
        var k = caseDe(lignes[a], cols[b]);
        if (/^-\s*€?$/.test(v)) v = "0";   // zéro du format comptable d'Excel
        if (!k) { if (v) sansCase = true; return; }
        if (isNaN(centimes(v)) && isNaN(centiemes(v)) && !fautive) fautive = v;
        poses.push([k, v, k.value]);
      });
    });
    if (fautive) return refuse(cite(fautive) + " n'est pas un nombre.");
    if (sansCase) return refuse("le bloc ne suit pas les cases du tableau.");
    var ecris = function (n) { poses.forEach(function (p) { p[0].value = p[n]; p[0].dispatchEvent(new Event("input", { bubbles: true })); p[0].dispatchEvent(new Event("change", { bubbles: true })); }); };
    ecris(1);
    annulable(poses.length + " montants collés" + (large === 1 ? ", un par ligne." : haut === 1 ? ", un par colonne." : "."), function () { ecris(2); }, "Montants d'avant remis.");
    return true;
  }

  // Champs de montant et de date : saisie à la souris et au clavier, sur tous les outils.
  var CHAMP_DATE = ".date-champ input, input[placeholder='jj/mm/aaaa' i]";
  function saisieChamps() {
    var insere = function (champ, texte) {
      // insertText garde l'annulation du navigateur (Ctrl+Z) et prévient l'outil comme une frappe.
      if (document.execCommand && document.execCommand("insertText", false, texte)) return;
      champ.setRangeText(texte, champ.selectionStart, champ.selectionEnd, "end");
      champ.dispatchEvent(new Event("input", { bubbles: true }));
    };
    // Premier clic dans un montant ou une date : tout est sélectionné, la frappe remplace. Un second clic place
    // le curseur ; un glissé garde la sélection faite.
    var entree = null;
    document.addEventListener("pointerdown", function (e) {
      var c = e.target.closest && e.target.closest("input[inputmode=decimal], " + CHAMP_DATE);
      entree = c && e.pointerType === "mouse" && e.button === 0 && c !== document.activeElement && !c.readOnly && !c.disabled ? c : null;
      // Sélection laissée par la visite précédente : retirée, sinon un glissé déplacerait le texte au lieu de le sélectionner.
      if (entree && entree.selectionStart !== entree.selectionEnd) { entree.focus({ preventScroll: true }); entree.setSelectionRange(entree.value.length, entree.value.length); }
    }, true);
    document.addEventListener("click", function (e) {
      var c = entree;
      entree = null;
      if (c && e.target === c && document.activeElement === c && c.value && c.selectionStart === c.selectionEnd) c.select();
    });
    // Date collée avec des espaces autour ou dedans : nettoyée avant la limite de dix caractères du champ.
    // Plusieurs montants collés : répartis dans le tableau à partir de la case choisie (colleBloc). Hors d'un tableau,
    // la valeur est refusée, jamais réunie en un seul nombre.
    document.addEventListener("paste", function (e) {
      var c = e.target, colle = e.clipboardData && e.clipboardData.getData("text/plain");
      if (!colle || !c.matches || c.readOnly || c.disabled) return;
      if (c.matches(CHAMP_DATE)) {
        var t = colle.replace(/[\s\u00a0\u202f]/g, ""), d = lireDate(t) || dateCourte(t);
        if (!d) return;
        e.preventDefault();
        c.select();
        insere(c, dateFr(d));
      } else if (c.matches("input[inputmode=decimal]") && /[\t\r\n]/.test(colle.trim())) {
        e.preventDefault();
        if (colleBloc(c, colle)) return;
        insere(c, colle.trim().split(/\s*[\t\r\n]+\s*/).join(" / "));
      }
    });
    // JJ/MM/AA ou JJMMAA : l'année est complétée en quittant la case.
    document.addEventListener("focusout", function (e) {
      var c = e.target, d = c.matches && c.matches(CHAMP_DATE) && !lireDate(c.value) ? dateCourte(c.value) : null;
      if (!d) return;
      c.value = dateFr(d);
      c.dispatchEvent(new Event("input", { bubbles: true }));
      c.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  // Zones de collage (balance, grand livre, relevé) : à l'entrée dans la zone, tout son
  // contenu est sélectionné, pour qu'un nouveau collage remplace l'ancien. Un second clic
  // place le curseur comme d'habitude. data-sans-selection : zone que l'on consulte et fait
  // défiler (compte collé du Lettrage des encaissements), laissée au comportement du navigateur.
  function selectionCollage() {
    Array.prototype.forEach.call(document.querySelectorAll("textarea.saisie:not([data-sans-selection])"), function (zone) {
      var entree = false;
      zone.addEventListener("focus", function () {
        if (!zone.value) return;
        zone.select();
        entree = true;
      });
      // Le relâchement du clic qui a donné le focus annulerait la sélection.
      zone.addEventListener("mouseup", function (e) {
        if (entree) e.preventDefault();
        entree = false;
      });
      zone.addEventListener("blur", function () { entree = false; });
    });
  }

  // ---------- Champs envoyés par le Mini-scanner ----------
  // mini-scanner.html lit une carte grise et range dans
  // l'onglet (sessionStorage) les champs à remplir d'un outil :
  // { page, source, champs: [{ id, valeur, libelle }], origine } ; une date est un objet {a, m, j}.
  // origine : nom de la page d'envoi, « Mini-scanner » si absent (le Lecteur de FEC s'en sert aussi).
  // La page visée les reprend une fois son propre script branché, les surligne jusqu'à ce
  // que l'utilisateur les modifie, puis les efface de la mémoire.
  var CLE_SCANNER = "mini-outils-scanner";
  function envoieScanner(page, source, champs, origine) {
    try { sessionStorage.setItem(CLE_SCANNER, JSON.stringify({ page: page, source: source, champs: champs, origine: origine || "" })); return true; }
    catch (e) { return false; }
  }
  // Champs que le Mini-scanner peut remplir (CIBLES de mini-scanner.html), page par page : [nom affiché,
  // true si le champ garde sa valeur]. Un champ non reçu n'a pas été lu sur la carte grise : il est vidé,
  // sinon la valeur de l'exemple (date B, CO₂…) passerait pour celle du véhicule. Un choix sans position
  // vide garde sa valeur et l'avis demande de le vérifier.
  var CHAMPS_CARTE = {
    "tvs.html": { immat: ["immatriculation (A)"], marque: ["marque (D.1)"], modele: ["modèle (D.3)"], b: ["première immatriculation (B)"],
                  categorie: ["catégorie (J)", true], genre: ["genre (J.1)", true], carrosserie: ["carrosserie (J.3)"], places: ["places assises (S.1)"],
                  energie: ["énergie (P.3)"], co2: ["CO₂ (V.7)"], cv: ["puissance fiscale (P.6)"], euro: ["norme Euro (V.9)"],
                  reception: ["réception européenne (K)", true] },
    "plafond-vehicule.html": { vehicule: ["véhicule (A)"], co2: ["CO₂ (V.7)"], norme: ["mesure du CO₂, WLTP ou NEDC (d'après la date B)", true],
                               ancien: ["mise en circulation avant le 2 juin 2004 (d'après la date B)", true] },
    "avantage-nature.html": { immat: ["immatriculation (A)"], vehicule: ["marque et modèle (D.1, D.3)"],
                              electrique: ["véhicule 100 % électrique (d'après l'énergie P.3)", true], age: ["âge du véhicule (d'après la date B)", true] }
  };
  // Vide les champs non lus et rend la phrase qui les nomme (« » si tout a été lu).
  function champsNonLus(page, champs) {
    var table = CHAMPS_CARTE[page] || {}, vides = [], gardes = [];
    Object.keys(table).forEach(function (id) {
      var champ = $(id);
      if (!champ || champs.some(function (c) { return c.id === id; })) return;
      if (table[id][1]) { gardes.push(table[id][0]); return; }
      vides.push(table[id][0]);
      champ.value = "";
      champ.dispatchEvent(new Event("input", { bubbles: true }));
      champ.dispatchEvent(new Event("change", { bubbles: true }));
    });
    return (vides.length ? " Non lu sur la carte grise, à renseigner : " + vides.join(", ") + "." : "") +
           (gardes.length ? " Non lu sur la carte grise, choix à vérifier avant de retenir le résultat : " + gardes.join(", ") + "." : "");
  }
  function remplitChamp(c) {
    var champ = $(c.id);
    if (!champ) return false;
    var v = c.valeur;
    if (champ.type === "checkbox") champ.checked = !!v;
    else if (v && typeof v === "object" && v.a) champ.value = champ.type === "date" || /^\d{4}-\d{2}-\d{2}$/.test(champ.value) ?
      v.a + "-" + deux(v.m) + "-" + deux(v.j) : dateFr(v);
    else champ.value = String(v);
    champ.dispatchEvent(new Event("input", { bubbles: true }));
    champ.dispatchEvent(new Event("change", { bubbles: true }));
    (champ.closest(".champ") || champ).classList.add("prerempli");
    return true;
  }
  function recoitScanner() {
    var d = null;
    try { d = JSON.parse(sessionStorage.getItem(CLE_SCANNER)); } catch (e) { return; }
    var page = location.pathname.split("/").pop() || "index.html";
    if (!d || d.page !== page || !d.champs) return;
    try { sessionStorage.removeItem(CLE_SCANNER); } catch (e) {}
    var nonLus = d.origine ? "" : champsNonLus(page, d.champs);
    var faits = d.champs.filter(remplitChamp).length;
    var panneau = document.querySelector("main .panel");
    if (!faits || !panneau) return;
    var avis = document.createElement("p");
    avis.className = "scanner-recu";
    avis.textContent = faits + " champ" + (faits > 1 ? "s repris" : " repris") + " du " + (d.origine || "Mini-scanner") + (d.source ? " (« " + d.source + " »)" : "") +
                       " : " + (faits > 1 ? "ils sont surlignés" : "il est surligné") + " ci-dessous." + (d.origine ? "" : " Vérifiez-les avant de copier les écritures.") + nonLus;
    var titre = panneau.querySelector(".barre") || panneau.querySelector(".eyebrow");
    panneau.insertBefore(avis, titre ? titre.nextSibling : panneau.firstChild);
  }
  // Le surlignage disparaît dès que l'utilisateur touche au champ, ou à la réinitialisation.
  document.addEventListener("input", function (e) {
    var cadre = e.isTrusted && e.target.closest && e.target.closest(".prerempli");
    if (cadre) cadre.classList.remove("prerempli");
  }, true);
  document.addEventListener("click", function (e) {
    var cadre = e.isTrusted && e.target.closest && e.target.closest(".prerempli");
    if (cadre && (e.target.closest(".segments") || e.target.type === "checkbox")) cadre.classList.remove("prerempli");
  }, true);
  document.addEventListener("mini-outils-reinitialise", function () {
    Array.prototype.forEach.call(document.querySelectorAll(".prerempli, .scanner-recu"), function (c) {
      if (c.classList.contains("scanner-recu")) c.remove(); else c.classList.remove("prerempli");
    });
  });

  // Champ en erreur (classe « erreur » posée par chaque outil) : un court message rouge sous
  // le champ dit ce qui est attendu, relié au champ (aria-describedby). Pendant la frappe, rien
  // ne s'affiche : le message vient à la sortie du champ, et s'efface dès que la valeur est bonne.
  function messagesErreur() {
    var texte = function (c) {
      if (c.getAttribute("data-erreur")) return c.getAttribute("data-erreur");   // l'outil sait mieux ce qui ne va pas
      if (c.value.trim() === "") return "Champ à renseigner.";
      if (c.type === "date" || c.placeholder === "jj/mm/aaaa") return "Date non reconnue : écrivez-la au format jj/mm/aaaa.";
      if (c.type === "number" && c.min !== "" && c.max !== "") return "Valeur attendue entre " + c.min + " et " + c.max + ".";
      if (c.inputMode === "decimal") return "Nombre non reconnu : écrivez-le comme 1234,56.";
      return "Valeur à corriger.";
    };
    var n = 0;
    var maj = function (c, sortie) {
      var champ = c.closest ? c.closest(".champ") : null;
      if (!champ || c.type === "checkbox") return;
      var msg = champ.querySelector(".msg-erreur"), enErreur = c.classList.contains("erreur");
      if (!enErreur) {
        if (msg) msg.remove();
        c.removeAttribute("aria-invalid");
        c.removeAttribute("aria-describedby");
        champ.classList.remove("champ-en-erreur");
        return;
      }
      if (document.activeElement === c && !sortie && !msg) return;   // en cours de frappe : pas encore
      champ.classList.add("champ-en-erreur");
      if (!msg) {
        msg = document.createElement("span");
        msg.className = "msg-erreur";
        msg.id = "msg-erreur-" + (++n);
        champ.appendChild(msg);
      }
      c.setAttribute("aria-describedby", msg.id);
      var t = texte(c);
      if (msg.textContent !== t) msg.textContent = t;
      c.setAttribute("aria-invalid", "true");
    };
    var tous = function () { Array.prototype.forEach.call(document.querySelectorAll(".champ input"), maj); };
    if (!window.MutationObserver) return;
    new MutationObserver(function (liste) {
      liste.forEach(function (m) { if (m.target.tagName === "INPUT") maj(m.target); });
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["class"], subtree: true });
    document.addEventListener("input", function (e) { if (e.target.tagName === "INPUT") maj(e.target); });
    document.addEventListener("focusout", function (e) { if (e.target.tagName === "INPUT") maj(e.target, true); });
    document.addEventListener("DOMContentLoaded", tous);
    tous();
  }

  // Dossiers enregistrés sur le poste (dossiers.js) : sur les outils, les boutons « Ouvrir » et
  // « Enregistrer ». Le fichier est demandé ici, pour ne pas l'ajouter à chaque page d'outil.
  // outilPage : l'outil de la page affichée ({ fichier, nom }), ou null hors des outils.
  function outilPage() {
    var page = location.pathname.split("/").pop() || "index.html";
    if (page === "mini-scanner.html") return null;   // un document déposé, aucun champ à garder
    return OUTILS.concat(ANALYSE, FEC_OUTIL, HORS_MENU).filter(function (o) { return o.fichier === page; })[0] || null;
  }
  // Une page qui garde un choix hors de ses champs le déclare ici : { lit: function () → état,
  // ecrit: function (état) }. L'état est enregistré avec les champs et remis à l'ouverture.
  var etatDeLaPage = null;
  function etatDossier(o) { etatDeLaPage = o; }
  // ---------- Impression d'un document, mis en page comme son PDF ----------
  // M.ficheImpression(titre, options) a les mêmes méthodes que MiniPdf.fiche (section, ligne, paragraphe, texte, tableau,
  // total, garde, filet) et bâtit une page à imprimer : l'outil remplit l'une ou l'autre avec le même code.
  // M.feuilleImpression(construit) : au moment d'imprimer (bouton ou Ctrl+P), seule la fiche rendue par « construit » sort.
  function ficheImpression(titre, o) {
    o = o || {};
    var noeud = document.createElement("article"), tab = null;
    function ajoute(balise, classe, texte, dans) {
      var e = document.createElement(balise); if (classe) e.className = classe; if (texte != null) e.textContent = texte;
      (dans || noeud).appendChild(e); return e;
    }
    ajoute("p", "fi-etiquette", o.etiquette || "Justificatif de calcul");
    ajoute("h1", "", titre);
    var f = {
      papier: true, noeud: noeud,
      section: function (t) { tab = null; ajoute("h2", "", t); return f; },
      ligne: function (nom, valeur) {
        if (valeur === "" || valeur == null) return f;
        if (!tab) tab = ajoute("div", "fi-lignes");
        var l = ajoute("p", "", null, tab); ajoute("span", "", nom, l); ajoute("span", "", valeur, l);
        return f;
      },
      paragraphe: function (t, s) {
        s = s || {}; tab = null;
        var p = ajoute("p", "fi-texte" + (s.gras ? " gras" : "") + (s.couleur === "gris" ? " gris" : ""), t);
        if (s.retrait) p.style.paddingLeft = s.retrait + "pt";
        if (s.avant != null) p.style.marginTop = Math.max(0, s.avant - 9) + "pt";
        return f;
      },
      texte: function (t) { return f.paragraphe(t, { couleur: "gris" }); },
      tableau: function (colonnes, lignes) {
        tab = null;
        var t = ajoute("table", ""), tr = ajoute("tr", "", null, ajoute("thead", "", null, t)), corps = ajoute("tbody", "", null, t);
        colonnes.forEach(function (c) { ajoute("th", c.droite ? "droite" : "", c.nom, tr); });
        lignes.forEach(function (l) { var x = ajoute("tr", l.gras ? "gras" : "", null, corps); l.forEach(function (v, k) { ajoute("td", colonnes[k].droite ? "droite" : "", v == null ? "" : v, x); }); });
        return f;
      },
      total: function (nom, valeur) { tab = null; var p = ajoute("p", "fi-total"); ajoute("span", "", nom, p); ajoute("strong", "", valeur, p); return f; },
      filet: function () { tab = null; ajoute("hr"); return f; },
      garde: function () { return f; },
      fin: function () { if (o.pied) ajoute("p", "fi-pied", o.pied); return noeud; }
    };
    return f;
  }
  function feuilleImpression(construit) {
    var feuille = document.createElement("div"); feuille.id = "feuille-impression";
    document.body.appendChild(feuille); document.body.classList.add("imprime-feuille");
    window.addEventListener("beforeprint", function () { feuille.textContent = ""; feuille.appendChild(construit().fin()); });
  }
  // Dernière activité d'un compte connecté (colonne de admin.html) : signalée à la base au plus
  // une fois par jour et par poste, une fois la page chargée. compte.js est demandé s'il n'est
  // pas déjà dans la page. Le compte est relu dans la foulée : le nom de l'encart du menu reste à jour.
  var CLE_ACTIVITE = "mini-outils-activite";
  function noteActivite() {
    var s = compteConnecte();
    if (!s) return;
    var jour = new Date().toISOString().slice(0, 10), marque = s.id + "|" + jour;
    try { if (localStorage.getItem(CLE_ACTIVITE) === marque && s.avatar !== undefined) return; localStorage.setItem(CLE_ACTIVITE, marque); } catch (e) { return; }
    var signale = function () { if (window.MiniCompte && window.MiniCompte.noteActivite) window.MiniCompte.noteActivite().catch(function () {}).then(function () { return window.MiniCompte.profil(); }).catch(function () {}); };
    if (window.MiniCompte) { signale(); return; }
    var script = document.createElement("script");
    script.src = "compte.js";
    script.onload = signale;
    document.head.appendChild(script);
  }
  window.addEventListener("load", function () { setTimeout(noteActivite, 0); setTimeout(surveilleComptes, 0); });

  // Nouveaux comptes à traiter : carte en haut à droite pour un administrateur, et nombre à côté
  // d'« Administration » dans le menu. Lue à l'ouverture de la page, au retour sur l'onglet et toutes les
  // deux minutes. « Plus tard » la masque jusqu'au lendemain, ou jusqu'à l'inscription suivante.
  // La base ne rend cette liste qu'aux administrateurs. Noms et adresses : posés en texte, jamais en HTML.
  var CLE_PLUS_TARD = "mini-outils-comptes-plus-tard", lectureComptes = 0;
  function surveilleComptes() {
    var s = compteConnecte();
    if (!s || s.admin !== true) return;
    if (!window.MiniCompte) {
      if (document.querySelector('script[src="compte.js"]')) { setTimeout(surveilleComptes, 300); return; }
      var script = document.createElement("script");
      script.src = "compte.js"; script.onload = surveilleComptes;
      document.head.appendChild(script);
      return;
    }
    litNouveauxComptes();
    setInterval(function () { if (!document.hidden) litNouveauxComptes(); }, 120000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden && Date.now() - lectureComptes > 15000) litNouveauxComptes(); });
  }
  function litNouveauxComptes() {
    var s = compteConnecte();
    if (!s || s.admin !== true || !window.MiniCompte) { montreNouveauxComptes([]); return Promise.resolve(); }
    lectureComptes = Date.now();
    return window.MiniCompte.comptesATraiter().then(function (l) { montreNouveauxComptes(l || []); }, function () {});
  }
  function montreNouveauxComptes(l) {
    var entree = $("entree-admin"), nombre = entree && entree.querySelector(".nombre-comptes"), carte = $("nouveaux-comptes");
    if (entree && !nombre && l.length) { nombre = document.createElement("span"); nombre.className = "nombre-comptes"; entree.appendChild(nombre); }
    if (nombre) { nombre.hidden = !l.length; nombre.textContent = l.length; nombre.setAttribute("aria-label", l.length + (l.length > 1 ? " nouveaux comptes" : " nouveau compte")); }
    document.dispatchEvent(new CustomEvent("fil-ariane-nouveaux-comptes", { detail: l }));
    var marque = new Date().toISOString().slice(0, 10) + "|" + l.map(function (c) { return c.id; }).sort().join(","), vue = "";
    try { vue = localStorage.getItem(CLE_PLUS_TARD) || ""; } catch (e) {}
    // Reportés aujourd'hui : la carte ne revient que si un compte s'est ajouté depuis.
    var reportes = vue.slice(0, 10) === marque.slice(0, 10) ? vue.slice(11).split(",") : [];
    if (!l.length || /\/admin\.html$/.test(location.pathname) || l.every(function (c) { return reportes.indexOf(c.id) !== -1; })) { if (carte) carte.remove(); return; }
    if (carte && carte.getAttribute("data-marque") === marque) return;
    if (!carte) { carte = document.createElement("aside"); carte.id = "nouveaux-comptes"; carte.setAttribute("role", "status"); document.body.appendChild(carte); }
    carte.setAttribute("data-marque", marque);
    carte.innerHTML = '<p class="nc-titre"></p><ul></ul><p class="nc-suite" hidden></p><div class="nc-actions"><a class="btn">Affecter des accès</a><button type="button" class="btn ghost">Plus tard</button></div>';
    carte.querySelector(".nc-titre").textContent = l.length > 1 ? l.length + " nouveaux comptes" : "Nouveau compte";
    l.slice(0, 3).forEach(function (c) { carte.querySelector("ul").appendChild(ligneNouveauCompte(c)); });
    if (l.length > 3) { carte.querySelector(".nc-suite").hidden = false; carte.querySelector(".nc-suite").textContent = "et " + (l.length - 3) + (l.length > 4 ? " autres" : " autre"); }
    carte.querySelector("a").href = "admin.html#a-traiter";
    carte.querySelector("button").addEventListener("click", function () {
      try { localStorage.setItem(CLE_PLUS_TARD, marque); } catch (e) {}
      carte.remove();
    });
  }
  // Avatar, nom et adresse d'un nouveau compte : même ligne dans la carte et dans admin.html.
  function ligneNouveauCompte(c) {
    var li = document.createElement("li"), textes = document.createElement("span"), nom = [c.prenom, String(c.nom || "").toLocaleUpperCase("fr")].filter(Boolean).join(" ");
    li.className = "ligne-compte";
    li.innerHTML = figureCompte(c);
    var b = document.createElement("strong"); b.textContent = nom || c.email; textes.appendChild(b);
    if (nom) { var m = document.createElement("small"); m.textContent = c.email; textes.appendChild(m); }
    li.appendChild(textes);
    return li;
  }

  // Tableaux marqués « data-suivie » : quand ils tiennent dans leur cadre, le cadre cesse de défiler et
  // leurs en-têtes suivent la page (classe « table-suivie », commun.css).
  function tablesSuivies() {
    if (!window.ResizeObserver) return;
    Array.prototype.forEach.call(document.querySelectorAll(".cadre-table[data-suivie]"), suisTable);
  }
  // Un cadre créé après le chargement (Transmission) : à appeler une fois son tableau en place.
  function suisTable(cadre) {
    var table = cadre.querySelector("table");
    if (!window.ResizeObserver || !table) return;
    var mesure = function () { cadre.classList.toggle("table-suivie", table.offsetWidth <= cadre.clientWidth + 1); };
    var obs = new ResizeObserver(mesure);
    obs.observe(cadre); obs.observe(table);
    mesure();
  }

  function chargeDossiers() {
    if (!outilPage()) return;   // dossiers.html demande ce fichier elle-même
    demandeDossiers();
  }
  // Charge dossiers.js s'il ne l'est pas déjà, puis « fait » (facultatif).
  var scriptDossiers = null;
  function demandeDossiers(fait) {
    if (window.MiniDossiers) { if (fait) fait(); return; }
    if (!scriptDossiers) {
      scriptDossiers = document.createElement("script");
      scriptDossiers.src = "dossiers.js";
      document.head.appendChild(scriptDossiers);
    }
    if (fait) scriptDossiers.addEventListener("load", fait);
  }

  // Enregistrements du poste, pour les recherches du menu et de l'accueil : relus à chaque entrée dans le
  // champ, seulement avec un compte connecté. Rien n'est envoyé.
  var fichesPoste = [];
  function chargeFiches(fait) {
    if (!compteConnecte()) { fichesPoste = []; fait(); return; }
    demandeDossiers(function () {
      window.MiniDossiers.toutes().then(function (l) {
        fichesPoste = l.map(function (f) {
          return { client: f.dossier || "", dossier: f.dossier || "Sans dossier", libelle: f.libelle || "", titre: f.libelle || f.nomOutil || f.outil, sous: (f.dossier || "Sans dossier") + (f.libelle ? ", " + (f.nomOutil || f.outil) : ""), outil: f.nomOutil || f.outil, adresse: f.outil + "?fiche=" + encodeURIComponent(f.id), nom: f.dossier + " " + (f.libelle || "") };
        });
        fait();
      }, function () {});
    });
  }
  // Un mot au moins doit être dans le nom ou le libellé : « tva » ne ramène pas tous les dossiers de l'outil TVA.
  function chercheFiches(mots, max) {
    if (!compteConnecte() || mots.join("").length < 2) return [];
    var simple = function (t) { return t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); };
    return fichesPoste.filter(function (f) {
      var nom = simple(f.nom), tout = nom + " " + simple(f.outil);
      return mots.some(function (m) { return nom.indexOf(m) !== -1; }) && mots.every(function (m) { return tout.indexOf(m) !== -1; });
    }).slice(0, max);
  }

  // Fiches du wiki, pour les mêmes recherches : l'index « donnees-recherche » (titres et textes des sections) est lu dans la table
  // protégée, seulement avec l'accès « wiki », une fois par page et à l'ouverture de la recherche. Il reste en mémoire : jamais écrit
  // sur le poste. La base refait le contrôle : sans accès, elle ne rend rien.
  var fichesWiki = [], wikiDe = "";
  function accesWiki() {
    var s = compteConnecte();
    return s && !s.bloque && (s.admin === true || (s.outils || []).indexOf("wiki") !== -1) ? s.id || s.email : "";
  }
  function texteCherche(t) { return String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'"); }
  function chargeWiki(fait) {
    var qui = accesWiki();
    if (!qui) { fichesWiki = []; wikiDe = ""; return; }
    if (wikiDe === qui) return;   // déjà lu, ou en cours
    wikiDe = qui; fichesWiki = [];
    var lit = function () {
      window.MiniCompte.pageWiki("donnees-recherche").then(function (t) {
        if (accesWiki() !== qui) return;
        var z = document.createElement("textarea"), clair = function (x) { z.innerHTML = x || ""; return z.value; };   // « &amp; » des titres
        fichesWiki = JSON.parse(t).map(function (f) {
          return { page: f.p, titre: clair(f.t), rubrique: clair(f.r), nom: texteCherche(clair(f.t)), cles: texteCherche(clair(f.r)),
                   sections: (f.s || []).map(function (s) { var titre = clair(s[1]); return { ancre: s[0], titre: titre, nom: texteCherche(titre), texte: texteCherche(s[2] || "") }; }) };
        });
        fait();
      }).catch(function () { if (wikiDe === qui) wikiDe = ""; });   // hors connexion : nouvel essai à la prochaine ouverture
    };
    if (window.MiniCompte) { lit(); return; }
    var script = document.querySelector('script[src="compte.js"]');
    if (!script) { script = document.createElement("script"); script.src = "compte.js"; document.head.appendChild(script); }
    script.addEventListener("load", lit);
  }
  // Un résultat par fiche : trouvée par son titre ou sa rubrique, elle s'ouvre en tête ; sinon à sa première section qui a tous
  // les mots, dans son titre (rang 7) ou dans son texte (rang 8).
  function chercheWiki(mots, max) {
    if (!accesWiki() || mots.join("").length < 2) return [];
    mots = mots.map(texteCherche);
    var a = function (t) { return mots.every(function (m) { return contientMot(t, m); }); };
    return fichesWiki.map(function (f, k) {
      var r = { titre: f.titre, sous: f.rubrique, adresse: "wiki.html#" + f.page, ordre: k };
      if (a(f.nom + " " + f.cles)) { r.rang = rangRecherche(mots, f.nom, f.cles); return r; }
      var s = f.sections.filter(function (x) { return a(f.nom + " " + x.nom); })[0], dansTexte = !s;
      if (!s) s = f.sections.filter(function (x) { return a(f.nom + " " + x.nom + " " + x.texte); })[0];
      if (!s) return null;
      r.rang = dansTexte ? 8 : 7;
      if (s.titre) r.sous = s.titre;
      if (s.ancre) r.adresse += "~" + s.ancre;
      return r;
    }).filter(Boolean).sort(function (x, y) { return x.rang - y.rang || x.ordre - y.ordre; }).slice(0, max);
  }

  // ---------- Dossiers récents (1.270.0) ----------
  // En haut du menu de gauche, avec un compte connecté : les quatre derniers dossiers et, déplié, le dossier ouvert dans cette
  // fenêtre (MiniDossiers.client). Le contenu vient du poste ; sa dernière version est gardée pour la fenêtre, pour s'afficher d'un coup.
  // Un clic déplie ; « Ouvrir ce dossier » le choisit. Réglages : « Masquer les dossiers récents ».
  var CLE_RECENTS = "fil-ariane-recents", CLE_SANS_RECENTS = "fil-ariane-recents-masques", recents = [], deplie = null, MAX_RECENTS = 6;
  function clientOuvert() { try { return compteConnecte() && (JSON.parse(sessionStorage.getItem("fil-ariane-client") || "null") || {}).nom || ""; } catch (e) { return ""; } }
  function peintRecents() {
    var z = $("dossiers-recents"), r = $("entree-recents"), masque = localStorage.getItem(CLE_SANS_RECENTS) === "1", ouvert = clientOuvert();
    if (!z) return;
    r.querySelector(".lib").textContent = masque ? "Afficher les dossiers récents" : "Masquer les dossiers récents";
    z.hidden = masque || !compteConnecte() || !recents.length;
    var focus = z.contains(document.activeElement) ? document.activeElement.getAttribute("data-recent") : "";
    z.textContent = "";
    if (z.hidden) return;
    var D = window.MiniDossiers, fiche = D && D.ficheOuverte ? D.ficheOuverte() : "", page = location.pathname.split("/").pop();
    z.innerHTML = '<div class="recents-titre"><span>Dossiers récents</span><a href="dossiers.html">Tous</a></div>';
    var voir = deplie === null ? ouvert : deplie;
    var ligne = function (tag, classe, cle, texte, sous) {
      var l = document.createElement(tag);
      l.className = "recent " + classe; l.setAttribute("data-recent", cle); l.title = texte + (sous ? " — " + sous : "");
      l.innerHTML = "<span></span><small></small>"; l.firstChild.textContent = texte; l.lastChild.textContent = sous || "";
      if (tag === "button") l.type = "button";
      z.appendChild(l);
      return l;
    };
    recents.forEach(function (c) {
      var b = ligne("button", "recent-client" + (c.nom === ouvert ? " ouvert" : ""), "c:" + c.nom, c.nom, String(c.n)), la = c.nom === voir;
      b.insertAdjacentHTML("afterbegin", icone("dossier", 15));
      b.title = c.nom; b.setAttribute("aria-expanded", String(la));
      b.setAttribute("aria-label", c.nom + ", " + c.n + (c.n > 1 ? " enregistrements" : " enregistrement") + (c.nom === ouvert ? ", dossier ouvert" : ""));
      b.addEventListener("click", function () { deplie = la ? "" : c.nom; peintRecents(); });
      if (!la) return;
      if (c.nom !== ouvert) ligne("button", "recent-fiche recent-ouvrir", "o:" + c.nom, "Ouvrir ce dossier", "").addEventListener("click", function () { deplie = null; demandeDossiers(function () { window.MiniDossiers.ouvreClient(c.nom); }); });
      c.fiches.slice(0, MAX_RECENTS).forEach(function (f) {
        var double = c.fiches.filter(function (x) { return x.outil === f.outil; }).length > 1;
        var a = ligne("a", "recent-fiche", "f:" + f.id, f.nomOutil || f.outil, double ? f.libelle : "");
        a.href = f.outil + "?fiche=" + encodeURIComponent(f.id); a.title = (f.nomOutil || f.outil) + (f.libelle ? " — " + f.libelle : "");
        if (fiche === f.id && f.outil === page) a.setAttribute("aria-current", "page");
      });
      if (c.n > MAX_RECENTS) {
        var t = ligne("a", "recent-fiche recent-tout", "t:" + c.nom, "Voir tout", "");
        t.href = "dossiers.html"; t.addEventListener("click", function () { try { sessionStorage.setItem("fil-ariane-dossier-vu", c.nom); } catch (e) {} });
      }
    });
    if (focus) Array.prototype.forEach.call(z.querySelectorAll("[data-recent]"), function (e) { if (e.getAttribute("data-recent") === focus) e.focus(); });
  }
  function litRecents() {
    var D = window.MiniDossiers;
    if (!D || !compteConnecte()) { recents = []; try { sessionStorage.removeItem(CLE_RECENTS); } catch (e) {} peintRecents(); return; }
    D.toutes().then(function (l) {
      var par = {}, noms = [], ouvert = clientOuvert();
      l.forEach(function (f) {
        if (!f.dossier) return;
        if (!par[f.dossier]) { par[f.dossier] = { nom: f.dossier, n: 0, fiches: [] }; noms.push(f.dossier); }
        var c = par[f.dossier]; c.n++;
        if (c.fiches.length < MAX_RECENTS + 1) c.fiches.push({ id: f.id, outil: f.outil, nomOutil: f.nomOutil, libelle: f.libelle || "" });
      });
      var garde = noms.slice(0, 4);
      if (ouvert && par[ouvert] && garde.indexOf(ouvert) === -1) garde[3] = ouvert;
      recents = garde.map(function (n) { return par[n]; });
      try { sessionStorage.setItem(CLE_RECENTS, JSON.stringify(recents)); } catch (e) {}
      peintRecents();
    }, function () {});
  }
  function dossiersRecents() {
    if (DANS_PANNEAU || !$("dossiers-recents")) return;
    try { recents = compteConnecte() && JSON.parse(sessionStorage.getItem(CLE_RECENTS) || "null") || []; } catch (e) {}
    peintRecents();
    $("entree-recents").addEventListener("click", function () {
      if (localStorage.getItem(CLE_SANS_RECENTS) === "1") localStorage.removeItem(CLE_SANS_RECENTS); else localStorage.setItem(CLE_SANS_RECENTS, "1");
      peintRecents();
    });
    // Flèches haut et bas d'une ligne à l'autre ; droite déplie, gauche replie, comme dans le reste du menu.
    $("dossiers-recents").addEventListener("keydown", function (e) {
      var l = [].slice.call(this.querySelectorAll(".recent")), i = l.indexOf(e.target), pas = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      if (i < 0 || e.ctrlKey || e.metaKey || e.altKey) return;
      if (pas && l[i + pas]) { e.preventDefault(); e.stopPropagation(); l[i + pas].focus(); }
      else if (/Left|Right/.test(e.key) && e.target.hasAttribute("aria-expanded") && (e.target.getAttribute("aria-expanded") === "true") !== (e.key === "ArrowRight")) { e.preventDefault(); e.stopPropagation(); e.target.click(); }
    });
    ["fil-ariane-client", "mini-outils-fiches", "fil-ariane-compte-affiche"].forEach(function (t) { document.addEventListener(t, litRecents); });
    window.addEventListener("focus", function () { if (window.MiniDossiers) litRecents(); });
    if (compteConnecte()) window.addEventListener("load", function () { setTimeout(function () { demandeDossiers(litRecents); }, 300); });
  }

  // Dernier outil utilisé dans l'application installée, son dossier ouvert et la hauteur de la page : gardés sur ce poste, rouverts au
  // lancement (avant.js, « index.html?reprendre »). Le navigateur, lui, garde ses onglets.
  var CLE_DERNIER = "mini-outils-dernier-outil", repris = false, ficheNotee = "";
  function noteDernierOutil(fiche) {
    if (fiche !== undefined) ficheNotee = fiche || "";
    if (!document.hasFocus()) return;   // plusieurs fenêtres : celle où l'on travaille
    var page = location.pathname.split("/").pop();
    if (!enApplication() || !OUTILS.concat(ANALYSE, FEC_OUTIL, REFERENTIEL).some(function (o) { return o.fichier === page; })) return;
    try { localStorage.setItem(CLE_DERNIER, JSON.stringify({ page: page, fiche: ficheNotee, y: Math.round(window.scrollY) })); } catch (e) {}
  }
  function repriseOutil() {
    try { repris = sessionStorage.getItem("mini-outils-repris") === "1" && !/(^|\/)(index\.html)?$/.test(location.pathname); if (repris) sessionStorage.removeItem("mini-outils-repris"); } catch (e) {}
    var fiche = new URLSearchParams(location.search).get("fiche");
    if (!fiche && !DANS_PANNEAU) noteDernierOutil("");
    // Avec un dossier, dossiers.js l'annonce une fois rouvert, ou revient à l'accueil s'il n'existe plus.
    if (repris && !(fiche && compteConnecte())) setTimeout(annonceReprise, 900);
  }
  function suitPosition() {
    if (DANS_PANNEAU || !enApplication()) return;
    var minuteur = 0, note = function () { clearTimeout(minuteur); minuteur = setTimeout(function () { noteDernierOutil(); }, 300); };
    window.addEventListener("focus", note);
    window.addEventListener("scroll", note, { passive: true });
  }
  // Remet la hauteur une fois le dossier rouvert ; abandon au premier geste, ou après 5 s si la page reste trop courte.
  function remetPosition() {
    var y = 0, touche = false, essais = 0;
    try { y = Number(sessionStorage.getItem("mini-outils-repris-y")) || 0; sessionStorage.removeItem("mini-outils-repris-y"); } catch (e) {}
    if (!repris || !y) return;
    ["wheel", "pointerdown", "keydown", "touchstart"].forEach(function (t) { window.addEventListener(t, function () { touche = true; }, { once: true, passive: true }); });
    (function attend() {
      var D = window.MiniDossiers, pret = D ? !D.outilPresent() || D.pret() : essais > 20;
      if (touche || essais++ > 50) return;
      if (!pret || document.documentElement.scrollHeight - window.innerHeight < y) { setTimeout(attend, 100); return; }
      window.scrollTo(0, y);
    })();
  }
  function annonceReprise() { if (!document.querySelector(".reprise-saisie")) notifie("Repris là où vous étiez."); }

  segments();
  selectionCollage();
  saisieChamps();
  calendrier();
  menu();
  dossiersRecents();
  menuIci();
  avisMobile();
  if (!DANS_PANNEAU) nouveautes();
  rappelLocal();
  barreResultat();
  if (document.readyState === "complete") { resultatColle(); echeancesPage(); }
  else window.addEventListener("load", function () { resultatColle(); echeancesPage(); });
  // Menu de gauche : l'outil ouvert est toujours visible dans la liste, même tout en bas.
  // À l'ouverture, puis quand la zone « Comptabilité ouverte » prend de la place ; jamais après un défilement de l'utilisateur.
  window.addEventListener("load", function () {
    var a = document.querySelector('#menu .defile [aria-current="page"]'), s = a && a.closest(".defile"), touche = false;
    if (!s) return;
    var montre = function () {
      if (touche || !a.offsetHeight) return;
      var A = a.getBoundingClientRect(), S = s.getBoundingClientRect();
      if (A.top < S.top + 8 || A.bottom > S.bottom - 24) s.scrollTop += A.top - S.top - s.clientHeight / 2;
    };
    ["wheel", "pointerdown", "keydown", "touchstart"].forEach(function (t) { s.addEventListener(t, function () { touche = true; }, { passive: true }); });
    montre();
    if (window.ResizeObserver) new ResizeObserver(montre).observe(s);
  });
  pied();
  if (!DANS_PANNEAU) consentement();
  installation();
  favicon();
  iconesDuTexte();
  titresDesCadres();
  apparence();
  lienEvitement();
  raccourcisClavier();
  flechesMontants();
  rappelCopie();
  barreOutil();
  rechercheAccueil();
  filtresAccueil();
  enteteCourt();
  panneauAide();
  ligneConfiance();
  etapeSuivante();
  reinitialisation();
  menusRecherche();
  tablesSuivies();
  repriseOutil();
  suitPosition(); remetPosition();
  // Fenêtre « Calcul en local », ouverte par le repère « Local » d'un outil. Même style que les
  // fenêtres de confirmation (et que « pensez aux indésirables » de la connexion) : elle explique
  // que le calcul se fait sur le poste et invite à le vérifier en coupant internet. Elle reste
  // ouverte jusqu'au bouton, à Échap ou à un clic sur le fond. avecLien : renvoi vers la page
  // Sécurité (false dans le portail client, qui reste à part du site public).
  var fenetreLocalEl = null;
  function fenetreLocal(avecLien) {
    if (!fenetreLocalEl) {
      fenetreLocalEl = document.createElement("dialog");
      fenetreLocalEl.className = "confirmation fenetre-local";
      fenetreLocalEl.setAttribute("aria-labelledby", "local-titre");
      fenetreLocalEl.setAttribute("aria-describedby", "local-texte");
      fenetreLocalEl.innerHTML =
        '<span class="confirmation-icone" aria-hidden="true">' + icone("securite", 24) + '</span>' +
        '<p class="confirmation-titre" id="local-titre">Calcul en local, sur votre poste</p>' +
        '<div class="confirmation-texte" id="local-texte">' +
          '<p>Le calcul se fait dans votre navigateur. Vos saisies et vos fichiers ne sont envoyés à aucun serveur. ' +
          'Les règles sont fixes, sans intelligence artificielle : la même saisie donne toujours le même résultat.</p>' +
          '<p class="local-test"><strong>Faites le test :</strong> coupez internet (wifi ou câble), puis continuez à saisir. ' +
          'Le calcul continue, car il ne dépend d\'aucun serveur.</p>' +
        '</div>' +
        '<div class="confirmation-actions"><button class="btn" type="button">J\'ai compris</button>' +
          '<a class="btn ghost" href="securite.html#verifier">En savoir plus</a></div>';
      document.body.appendChild(fenetreLocalEl);
      fenetreLocalEl.addEventListener("click", function (e) {
        if (e.target === fenetreLocalEl || e.target.closest("button")) fenetreLocalEl.close();
      });
    }
    fenetreLocalEl.querySelector("a.btn").hidden = avecLien === false;
    if (!fenetreLocalEl.open) fenetreLocalEl.showModal();
    fenetreLocalEl.querySelector("button").focus();
  }
  // Repère « Local » : clic, Entrée ou Espace ouvrent la fenêtre (avecLien : voir fenetreLocal).
  function brancheLocal(el, avecLien) {
    el.setAttribute("role", "button");
    el.setAttribute("aria-haspopup", "dialog");
    el.addEventListener("click", function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) return;   // ouverture du lien dans un nouvel onglet
      e.preventDefault(); fenetreLocal(avecLien);
    });
    el.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fenetreLocal(avecLien); }
    });
  }

  croixRecherche();
  etiquettesType();
  messagesErreur();
  // ---------- Annuaire des entreprises (depuis 1.140.0, mis en commun en 1.140.1) ----------
  // Loupe « Remplir depuis le SIREN » dans un champ SIREN : au clic, ou d'elle-même dès que les neuf chiffres
  // saisis forment un SIREN valide (depuis 1.151.10), le SIREN est envoyé à l'API Recherche d'entreprises de
  // l'État (données publiques Insee et INPI) ; rien d'autre ne part.
  // Recherche automatique : seulement sur une saisie ou un collage de l'utilisateur (pas à la réouverture d'un
  // dossier, qui pose les valeurs sans saisie), et une seule fois par numéro ; la loupe la relance au besoin.
  // options : { siren: champ SIREN, apres: élément après lequel placer le bloc (le champ par défaut),
  //   remplit: function (entreprise) { remplit les champs de l'outil ; renvoie la liste de ce qui reste à vérifier } }
  // entreprise : { siren, nom, nomComplet, natureJuridique, naf, creation, adresse, voie, codePostal, commune,
  //   employeur, cessee, dirigeants: [{ prenom, nom, qualite }] (personnes physiques), brut }.
  function sirenLuhn(s) {
    if (!/^\d{9}$/.test(s)) return false;
    var t = 0;
    for (var i = 0; i < 9; i++) { var c = +s[8 - i]; if (i % 2) { c *= 2; if (c > 9) c -= 9; } t += c; }
    return t % 10 === 0;
  }
  // Sigle de la forme juridique d'après la catégorie juridique Insee (4 chiffres), pour l'écrire devant
  // la dénomination (« SAS MIRABELLE ») ; chaîne vide si la forme n'est pas reconnue (depuis 1.151.22).
  function sigleForme(nj) {
    nj = String(nj || "");
    var exact = { "1000": "EI", "5202": "SNC", "5306": "SCS", "5385": "SELCA", "5485": "SELARL", "5498": "EURL", "5499": "SARL",
                  "5585": "SELAFA", "5685": "SELAFA", "5710": "SAS", "5720": "SASU", "5785": "SELAS", "6540": "SCI", "6542": "SCI",
                  "6521": "SCPI", "6585": "SCP", "6588": "SCM" };
    if (exact[nj]) return exact[nj];
    if (/^54/.test(nj)) return "SARL";
    if (/^56/.test(nj)) return "SCA";
    if (/^55/.test(nj)) return "SA";
    if (/^57/.test(nj)) return "SAS";
    if (/^65/.test(nj)) return "SC";
    if (/^92/.test(nj)) return "Association";
    return "";
  }
  // Dénomination précédée de sa forme, sans la répéter quand la dénomination la porte déjà.
  function avecForme(forme, nom) {
    nom = String(nom || "").trim();
    if (!forme || !nom) return nom;
    var f = forme.toUpperCase(), n = nom.toUpperCase();
    if (n.indexOf(f + " ") === 0 || n.slice(-(f.length + 1)) === " " + f || n === f) return nom;
    return forme + " " + nom;
  }
  function entrepriseDe(e) {
    var si = e.siege || {}, cp = si.code_postal || "", commune = si.libelle_commune || "";
    var adresse = si.adresse || "", fin = (cp + " " + commune).trim();
    var voie = fin && adresse.slice(-fin.length) === fin ? adresse.slice(0, -fin.length).trim() : adresse;
    var employeur = e.caractere_employeur === "O" || si.caractere_employeur === "O" || (!!e.tranche_effectif_salarie && !/^(NN|00)$/.test(e.tranche_effectif_salarie));
    return {
      siren: e.siren, nom: e.nom_raison_sociale || e.nom_complet || "", nomComplet: e.nom_complet || e.nom_raison_sociale || "",
      natureJuridique: String(e.nature_juridique || ""), naf: e.activite_principale || "",
      forme: sigleForme(e.nature_juridique),
      creation: e.date_creation ? e.date_creation.split("-").reverse().join("/") : "",
      adresse: adresse, voie: voie, codePostal: cp, commune: commune, employeur: employeur, cessee: e.etat_administratif === "C",
      dirigeants: (e.dirigeants || []).filter(function (x) { return x.type_dirigeant === "personne physique"; }).map(function (x) {
        return { prenom: (x.prenoms || "").split(" ")[0], nom: x.nom || "", qualite: x.qualite || "" };
      }),
      brut: e
    };
  }
  // Entreprise d'un SIREN dans l'annuaire public (seul le SIREN est envoyé) : promesse de entrepriseDe(),
  // null si l'annuaire ne la connaît pas, false s'il est injoignable.
  function entrepriseParSiren(s) {
    s = String(s || "").replace(/\s/g, "");
    if (!sirenLuhn(s)) return Promise.resolve(null);
    return fetch("https://recherche-entreprises.api.gouv.fr/search?q=" + s + "&page=1&per_page=1", { headers: { Accept: "application/json" } })
      .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
      .then(function (d) { var e = (d.results || []).filter(function (x) { return x.siren === s; })[0]; return e ? entrepriseDe(e) : null; })
      .catch(function () { return false; });
  }
  function annuaire(options) {
    var champ = options.siren, apres = options.apres || champ.closest(".champ") || champ;
    var bloc = document.createElement("div");
    bloc.className = "annuaire-siren";
    bloc.innerHTML = '<p class="annuaire-mention">Dès les neuf chiffres saisis (ou par la loupe), le dossier se remplit depuis l’annuaire : seul le SIREN est envoyé à l’annuaire public des entreprises (État, données Insee et INPI) ; le reste de vos saisies reste sur votre poste.</p>' +
      '<p class="annuaire-fiche" role="status" hidden></p>';
    apres.insertAdjacentElement("afterend", bloc);
    // Loupe à droite, dans le champ SIREN ; Entrée dans le champ fait de même.
    var cadre = document.createElement("span");
    cadre.className = "siren-cadre";
    champ.parentNode.insertBefore(cadre, champ);
    cadre.appendChild(champ);
    var bouton = document.createElement("button");
    bouton.type = "button"; bouton.className = "siren-loupe"; bouton.setAttribute("aria-label", "Remplir depuis le SIREN (annuaire des entreprises)");
    bouton.innerHTML = '<svg viewBox="0 0 256 256" aria-hidden="true"><path d="M229.66,218.34l-50.07-50.06a88.11,88.11,0,1,0-11.31,11.31l50.06,50.07a8,8,0,0,0,11.32-11.32ZM40,112a72,72,0,1,1,72,72A72.08,72.08,0,0,1,40,112Z"/></svg>';
    cadre.appendChild(bouton);
    champ.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); bouton.click(); } });
    var fiche = bloc.querySelector(".annuaire-fiche"), enCours = false, dejaCherche = "";
    var chiffres = function () { return champ.value.replace(/\s/g, ""); };
    var etat = function () {
      bouton.disabled = enCours || !sirenLuhn(chiffres());
      bouton.title = enCours ? "Recherche…" : sirenLuhn(chiffres()) ? "Remplir depuis le SIREN (annuaire des entreprises)" : "Saisissez un SIREN valide (9 chiffres) pour remplir depuis l’annuaire";
      bouton.classList.toggle("en-cours", enCours);
    };
    var montre = function (html, erreur) { fiche.innerHTML = html; fiche.classList.toggle("erreur", !!erreur); fiche.hidden = false; };
    var esc = function (t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); };
    champ.addEventListener("input", function (ev) {
      etat();
      var s = chiffres();
      if (ev.isTrusted && s !== dejaCherche && sirenLuhn(s) && !enCours) bouton.click();
    });
    champ.addEventListener("change", etat);
    document.addEventListener("mini-outils-reinitialise", function () { fiche.hidden = true; dejaCherche = ""; setTimeout(etat, 0); });
    bouton.addEventListener("click", function () {
      var s = chiffres();
      if (!sirenLuhn(s) || enCours) return;
      enCours = true; dejaCherche = s; etat();
      fetch("https://recherche-entreprises.api.gouv.fr/search?q=" + s + "&page=1&per_page=1", { headers: { Accept: "application/json" } })
        .then(function (r) {
          if (r.status === 429) throw new Error("L’annuaire limite le nombre de demandes : réessayez dans quelques secondes.");
          if (!r.ok) throw new Error("L’annuaire ne répond pas pour l’instant (erreur " + r.status + ").");
          return r.json();
        })
        .then(function (d) {
          var e = (d.results || []).filter(function (x) { return x.siren === s; })[0];
          if (!e) throw new Error("SIREN introuvable dans l’annuaire des entreprises (entreprise non diffusible ou numéro erroné).");
          var ent = entrepriseDe(e), verifier = (options.remplit && options.remplit(ent)) || [];
          var l = ["<strong>" + esc(ent.nomComplet) + "</strong>" + (ent.cessee ? " — <strong>entreprise cessée</strong>" : "")];
          if (ent.adresse) l.push(esc(ent.adresse));
          var infos = [];
          if (ent.naf) infos.push("NAF " + esc(ent.naf));
          if (ent.creation) infos.push("créée le " + esc(ent.creation));
          infos.push(ent.employeur ? "employeur" : "sans salarié déclaré");
          l.push(infos.join(" · "));
          if (ent.dirigeants.length) l.push("Dirigeant" + (ent.dirigeants.length > 1 ? "s" : "") + " : " + ent.dirigeants.slice(0, 3).map(function (x) {
            return esc((x.prenom + " " + x.nom).trim()) + (x.qualite ? " (" + esc(x.qualite) + ")" : "");
          }).join(", ") + (ent.dirigeants.length > 3 ? "…" : ""));
          montre(l.join("<br>") + (verifier.length ? '<span class="annuaire-verifier">À vérifier : ' + esc(verifier.join(" ; ")) + ".</span>" : ""));
          champ.dispatchEvent(new Event("change", { bubbles: true }));   // l'outil recalcule
        })
        .catch(function (err) {
          var m = err && err.message && !/fetch|network|Load failed/i.test(err.message) ? err.message
            : "Annuaire injoignable : vérifiez la connexion internet. La saisie manuelle reste possible.";
          montre(esc(m), true);
        })
        .then(function () { enCours = false; etat(); });
    });
    etat();
    return bloc;
  }

  // ---------- Navigateur de référence (1.230.0), un « open popup » ----------
  // « Open popup » : la petite fenêtre bleue affichée à l'ouverture (styles dialog.presentation, commun.css).
  // Le site est conçu et contrôlé sur Chrome. Avec un autre navigateur, une fenêtre bleue le dit à l'ouverture du site :
  // même dessin que la présentation de Minotaure, 30 secondes, une fois par session (onglet), et plus du tout après
  // « Ne plus afficher ». Rend le nom du navigateur, ou "" pour Chrome (ordinateur, Android, iPhone) et Chromium.
  function autreNavigateur() {
    var ua = navigator.userAgent, marques = ((navigator.userAgentData || {}).brands || []).map(function (b) { return b.brand; });
    var noms = [[/Edg(e|A|iOS)?\//, "Edge"], [/OPR\/|OPiOS|Opera/, "Opera"], [/SamsungBrowser/, "Samsung Internet"], [/YaBrowser/, "Yandex"], [/Vivaldi/, "Vivaldi"],
      [/DuckDuckGo|Ddg\//, "DuckDuckGo"], [/Firefox|FxiOS/, "Firefox"], [/CriOS|Chrome\/|Chromium/, ""], [/Version\/.*Safari\//, "Safari"]];
    if (marques.indexOf("Brave") !== -1 || navigator.brave) return "Brave";
    for (var i = 0; i < noms.length; i++) if (noms[i][0].test(ua)) {
      if (noms[i][1]) return noms[i][1];
      return marques.some(function (b) { return !/Chrom|Not.*Brand/i.test(b); }) ? "un autre navigateur" : "";
    }
    return "un autre navigateur";
  }
  function conseilChrome() {
    var VU = "fil-ariane-chrome-vu", JAMAIS = "fil-ariane-chrome-jamais", nom = autreNavigateur(), DUREE = 30;
    try {
      if (!nom || window.top !== window || /[?&]fenetre(=|&|$)/.test(location.search) || sessionStorage.getItem(VU) || localStorage.getItem(JAMAIS)) return;
    } catch (e) { return; }   // stockage indisponible : le conseil reviendrait à chaque page
    if (!window.HTMLDialogElement) return;
    var d = document.createElement("dialog"), reste = DUREE, horloge = null, connu = nom !== "un autre navigateur";
    d.className = "presentation conseil-chrome"; d.setAttribute("aria-labelledby", "chromeTitre");
    d.innerHTML = '<button type="button" class="mino-croix" aria-label="Fermer"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
      '<span class="mino-temps" aria-hidden="true"></span><div class="mino-defile" tabindex="0" role="group" aria-label="Navigateur de référence">' +
      '<div class="mino-scene"><img src="images/ariane-kauffmann.webp" width="960" height="830" alt="Tableau en bleu : Ariane, étendue sur un lit de repos, une main tendue vers la mer, l\'autre au front."></div>' +
      '<div class="mino-texte"><h2 id="chromeTitre">N\'abandonnez pas <em>Ariane</em></h2>' +
      "<p><strong>Le navigateur de référence du site est Chrome.</strong> Les outils sont conçus et contrôlés avec lui.</p>" +
      "<p>Avec " + nom + ", l'affichage et certaines fonctions peuvent être différents. Avant de changer, exportez vos dossiers : ils restent dans ce navigateur.</p>" +
      '<div class="conseil-actions"><a href="https://www.google.com/intl/fr/chrome/" target="_blank" rel="noopener noreferrer">Télécharger Chrome</a><button type="button">Continuer' + (connu ? " avec " + nom : "") + "</button></div>" +
      '<button type="button" class="conseil-jamais">Ne plus afficher</button>' +
      '<p class="mino-credit">Tableau d\'Angelica Kauffmann, «\u00a0Ariane abandonnée par Thésée\u00a0», 1774, teinté en bleu.</p></div></div>';
    var f = d.querySelector(".mino-defile"), dit = function () { d.querySelector(".mino-temps").textContent = Math.ceil(reste) + " s"; }, ferme = function () { d.close(); };
    f.addEventListener("scroll", function () { f.style.setProperty("--y", (f.scrollTop * 440 / f.clientWidth).toFixed(1)); });
    d.addEventListener("click", function (e) { if (e.target === d) ferme(); });
    d.querySelector(".mino-croix").addEventListener("click", ferme);
    d.querySelector(".conseil-actions button").addEventListener("click", ferme);
    d.querySelector(".conseil-jamais").addEventListener("click", function () { try { localStorage.setItem(JAMAIS, "1"); } catch (e) { /* il reviendra */ } ferme(); });
    d.addEventListener("close", function () { clearInterval(horloge); d.remove(); });
    // Après l'écran de chargement, et jamais par-dessus une autre fenêtre.
    (function attend() {
      if (document.getElementById("chargement") || document.hidden || document.querySelector("dialog[open]")) { setTimeout(attend, 300); return; }
      try { sessionStorage.setItem(VU, "1"); } catch (e) { return; }
      document.body.appendChild(d); dit(); d.showModal(); f.focus({ preventScroll: true, focusVisible: false });
      horloge = setInterval(function () { if (document.hidden) return; reste -= .25; dit(); if (reste <= 0) ferme(); }, 250);
    })();
  }

  // ---------- Fenêtres de formation ----------
  // Petite fenêtre bleue en bas à droite, à l'ouverture d'un outil : une information à la fois, 10 secondes (temps affiché,
  // arrêté seulement quand l'onglet est caché). Elle ne bloque pas la page et ne prend pas le curseur.
  // À chaque ouverture d'outil, une fenêtre tirée au hasard parmi celles pas encore montrées dans cet onglet ; « J'ai
  // compris » la retire pour de bon sur ce poste. Pour en ajouter une : une entrée ici (cle unique ; image, alt et credit
  // facultatifs ; si : function (page) → vrai sur les outils concernés, tous par défaut).
  // PDF_CLIENT : outils dont le PDF principal part chez le client, donc sans les saisies en pièce jointe.
  var PDF_CLIENT = ["resiliation-mission.html", "points-suspens.html", "presentation-comptes.html", "reunion-synthese.html", "revue-tiers.html"];
  var FORMATION = [
    { cle: "ariane", titre: "Gardez votre travail en <em>.ariane</em>",
      image: "images/formation-ariane.webp", alt: "Tableau en bleu : une chute d'eau au pied d'une montagne, entre des rochers et des sapins.",
      texte: "<p>Un fichier .ariane contient vos saisies dans l'outil. Il se crée sans compte.</p>" +
        "<ul><li><strong>Créer :</strong> onglet « Dossier », puis « Exporter ».</li>" +
        "<li><strong>Reprendre :</strong> déposez le fichier sur la page de l'outil.</li>" +
        "<li><strong>À garder à côté :</strong> le FEC ou le document déposé n'y est pas.</li></ul>",
      lien: ["mode-emploi.html#sauvegardes", "En savoir plus"] },
    { cle: "pdf", titre: "Un PDF qui se <em>rouvre</em>",
      image: "images/formation-pdf.webp", alt: "Tableau en bleu : Circé, debout, verse le contenu d'une large coupe dans la mer.",
      credit: "Tableau de John William Waterhouse, «\u00a0Circe Invidiosa\u00a0», 1892, teinté en bleu.",
      si: function (page) { return !!$("pdf") && PDF_CLIENT.indexOf(page) === -1; },
      texte: "<p>Le justificatif PDF contient aussi vos saisies. Classé au dossier, il permet de reprendre le travail.</p>" +
        "<ul><li><strong>Créer :</strong> onglet « PDF », puis téléchargez le justificatif.</li>" +
        "<li><strong>Reprendre :</strong> glissez le PDF sur la page de l'outil, ou « Dossier », puis « Importer ».</li>" +
        "<li><strong>Avant un envoi :</strong> pensez que vos saisies y sont jointes.</li></ul>",
      lien: ["mode-emploi.html#pdf", "En savoir plus"] },
    // Inutile quand une comptabilité est déjà ouverte.
    { cle: "comptabilite", titre: "Un fichier, <em>plusieurs outils</em>",
      image: "images/formation-comptabilite.webp", alt: "Tableau en bleu : Bacchus saute de son char vers Ariane, suivi de tout son cortège.",
      credit: "Tableau de Titien, «\u00a0Bacchus et Ariane\u00a0», 1520-1523, teinté en bleu.",
      si: function (page) { return !comptaOuverte() && LIT_CDS.concat(LIT_FEC, RECOIT_FEC, COMPTA_A_LA_DEMANDE).indexOf(page) !== -1; },
      texte: "<p>Ouvrez le fichier une fois : les outils qui lisent une comptabilité s'en servent ensuite, sans le redemander.</p>" +
        "<ul><li><strong>Ouvrir :</strong> en bas du menu, « Ouvrir une comptabilité ».</li>" +
        "<li><strong>Fichiers lus :</strong> FEC ou sauvegarde ACDCompta (.cds).</li>" +
        "<li><strong>Votre saisie :</strong> jamais remplacée sans votre accord.</li></ul>",
      lien: ["mode-emploi.html#donnees", "En savoir plus"] },
    // Seulement si la page affiche au moins un montant à piste de calcul.
    { cle: "piste", titre: "D'où vient <em>ce montant</em> ?",
      image: "images/formation-piste.webp", alt: "Tableau en bleu : Psyché, assise, entrouvre une boîte pour regarder dedans.",
      credit: "Tableau de John William Waterhouse, «\u00a0Psyché ouvrant la boîte dorée\u00a0», 1903, teinté en bleu.",
      si: function () { return Array.prototype.some.call(document.querySelectorAll(".a-piste"), function (e) { return e.offsetParent !== null; }); },
      texte: "<p>La piste de calcul montre comment un montant est obtenu, ligne par ligne, avec les vrais chiffres.</p>" +
        "<ul><li><strong>Voir :</strong> laissez la souris sur un montant calculé.</li>" +
        "<li><strong>Garder ouvert :</strong> cliquez, ou touchez-le sur téléphone.</li>" +
        "<li><strong>Reprendre :</strong> « Copier le calcul ».</li></ul>",
      lien: ["aide.html#piste-de-calcul", "En savoir plus"] },
    { cle: "annuler", titre: "Une erreur ? <em>Annulez</em>",
      image: "images/formation-annuler.webp", alt: "Tableau en bleu : Pénélope à son métier à tisser, coupant un fil entre ses dents, pendant que les prétendants l'appellent.",
      credit: "Tableau de John William Waterhouse, «\u00a0Pénélope et les prétendants\u00a0», 1912, teinté en bleu.",
      texte: "<p>Outil vidé, ligne retirée, import fait trop vite : vos saisies se retrouvent.</p>" +
        "<ul><li><strong>Comment :</strong> « Annuler » dans le message en bas de l'écran, ou Ctrl+Z (⌘Z sur Mac).</li>" +
        "<li><strong>Quand :</strong> tout de suite, avant de retaper quelque chose.</li></ul>",
      lien: ["mode-emploi.html#annuler", "En savoir plus"] },
    // Panneau de droite, touche « / » et installation : sur ordinateur seulement.
    { cle: "plan-de-comptes", titre: "Le bon compte, <em>sans quitter l'outil</em>",
      image: "images/formation-plan-de-comptes.webp", alt: "Tableau en bleu : Circé, accoudée à sa table, un livre ouvert devant elle.",
      credit: "Tableau de John William Waterhouse, «\u00a0Circé (La Magicienne)\u00a0», 1911, teinté en bleu.",
      si: function () { return window.innerWidth > 820; },
      texte: "<p>Le Plan de comptes s'ouvre à droite de l'outil, sans rien recouvrir.</p>" +
        "<ul><li><strong>Ouvrir :</strong> « Plan de comptes », sous la recherche du menu.</li>" +
        "<li><strong>Chercher :</strong> tapez un mot de la facture.</li>" +
        "<li><strong>Copier :</strong> cliquez sur le numéro du compte.</li></ul>",
      lien: ["mode-emploi.html#saisie", "En savoir plus"] },
    { cle: "recherche", titre: "Tout retrouver avec <em>une touche</em>",
      image: "images/formation-recherche.webp", alt: "Tableau en bleu : Psyché pousse la porte d'un jardin.",
      credit: "Tableau de John William Waterhouse, «\u00a0Psyché ouvrant la porte du jardin de Cupidon\u00a0», 1904, teinté en bleu.",
      si: function () { return window.innerWidth > 820; },
      texte: "<p>La recherche du menu trouve un outil, un compte ou une commande.</p>" +
        "<ul><li><strong>Ouvrir :</strong> touche « / », ou Ctrl+K (⌘K sur Mac).</li>" +
        "<li><strong>Commandes :</strong> tapez « vider » ou « exporter » dans un outil.</li>" +
        "<li><strong>Connecté :</strong> elle trouve aussi vos clients et leurs dossiers.</li></ul>",
      lien: ["mode-emploi.html#retrouver", "En savoir plus"] },
    { cle: "installer", titre: "Le Fil d'Ariane <em>sur votre poste</em>",
      image: "images/formation-installer.webp", alt: "Tableau en bleu : Ariane endormie sur une terrasse, des navires au port derrière elle.",
      credit: "Tableau de John William Waterhouse, «\u00a0Ariane\u00a0», 1898, teinté en bleu.",
      si: function () { return window.innerWidth > 820 && !estInstallee(); },
      texte: "<p>Installé, il s'ouvre dans sa propre fenêtre et fonctionne sans connexion.</p>" +
        "<ul><li><strong>Chrome ou Edge :</strong> « Installer l'application », dans les Réglages du menu.</li>" +
        "<li><strong>Safari, sur Mac :</strong> menu Fichier, puis « Ajouter au Dock ».</li></ul>",
      lien: ["mode-emploi.html#application", "En savoir plus"] },
    { cle: "excel", titre: "Un Excel qui <em>explique</em>",
      image: "images/formation-excel.webp", alt: "Tableau en bleu : dans un temple, une famille consulte un prêtre debout près d'un trépied.",
      credit: "Tableau de John William Waterhouse, «\u00a0Un enfant malade au temple d'Esculape\u00a0», 1877, teinté en bleu.",
      si: function (page) { return !!window.donneesExcel && page !== "lmnp.html"; },   // LMNP : son classeur a un autre plan
      texte: "<p>Le classeur ne donne pas que le résultat : il montre le raisonnement, sur une seule feuille.</p>" +
        "<ul><li><strong>Créer :</strong> onglet « Excel », puis « Classeur Excel ».</li>" +
        "<li><strong>Dedans :</strong> la question, les données, le calcul pas à pas, l'écriture et les références.</li></ul>",
      lien: ["aide.html#exports", "En savoir plus"] }
  ];
  function fenetreFormation() {
    var VUES = "fil-ariane-formation-vues", COMPRIS = "fil-ariane-formation-compris", DUREE = 10, o = outilPage(), vues, compris;
    if (!o || document.body.classList.contains("espace-client")) return;
    try {
      if (window.top !== window || /[?&]fenetre(=|&|$)/.test(location.search)) return;
      vues = JSON.parse(sessionStorage.getItem(VUES) || "[]"); compris = JSON.parse(localStorage.getItem(COMPRIS) || "[]");
    } catch (e) { return; }   // stockage indisponible : elle reviendrait à chaque page
    var choix = FORMATION.filter(function (x) { return vues.indexOf(x.cle) === -1 && compris.indexOf(x.cle) === -1 && (!x.si || x.si(o.fichier)); });
    if (!choix.length) return;
    var f = choix[Math.floor(Math.random() * choix.length)];
    var d = document.createElement("aside"), reste = DUREE, horloge = null;
    d.id = "formation"; d.className = "presentation"; d.setAttribute("aria-labelledby", "formationTitre");
    d.innerHTML = '<button type="button" class="mino-croix" aria-label="Fermer"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
      '<span class="mino-temps" aria-hidden="true"></span>' +
      (f.image ? '<div class="mino-scene"><img src="' + f.image + '" alt="' + f.alt + '"></div>' : "") +
      '<div class="mino-texte"><h2 id="formationTitre">' + f.titre + "</h2>" + f.texte +
      '<div class="formation-actions"><button type="button">J\'ai compris</button>' + (f.lien ? '<a href="' + f.lien[0] + '">' + f.lien[1] + "</a>" : "") + "</div>" +
      (f.credit ? '<p class="mino-credit">' + f.credit + "</p>" : "") + "</div>";
    var dit = function () { d.querySelector(".mino-temps").textContent = Math.ceil(reste) + " s"; };
    var ferme = function () { clearInterval(horloge); d.remove(); };
    var img = d.querySelector(".mino-scene img");
    if (img) img.addEventListener("error", function () { img.parentNode.remove(); });   // image absente : le texte seul
    d.querySelector(".mino-croix").addEventListener("click", ferme);
    d.querySelector(".formation-actions button").addEventListener("click", function () {
      try { localStorage.setItem(COMPRIS, JSON.stringify(compris.concat(f.cle))); } catch (e) { /* elle reviendra */ }
      ferme();
    });
    d.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.stopPropagation(); ferme(); } });
    // Après l'écran de chargement, les fenêtres d'ouverture (Minotaure, Chrome) et le message « Nouveau dans la … », à la même place.
    (function attend() {
      if (document.getElementById("chargement") || document.hidden || document.querySelector("dialog[open]") || $("nouveautes") || $("avis-outil")) { setTimeout(attend, 500); return; }
      try { sessionStorage.setItem(VUES, JSON.stringify(vues.concat(f.cle))); } catch (e) { return; }
      dit(); document.body.appendChild(d);
      horloge = setInterval(function () { if (document.hidden) return; reste -= .25; dit(); if (reste <= 0) ferme(); }, 250);
    })();
  }

  lienPage();
  document.addEventListener("DOMContentLoaded", conseilChrome);
  document.addEventListener("DOMContentLoaded", function () { setTimeout(fenetreFormation, 1200); });
  // Après la réinitialisation (qui relève les données de départ au même moment).
  document.addEventListener("DOMContentLoaded", recoitScanner);
  document.addEventListener("DOMContentLoaded", recoitFichiers);
  chargeDossiers();

  return { VERSION: VERSION, $: $, classeurExcel: classeurExcel, raisonnement: raisonnement, chargeExcel: chargeExcel, montantAuPas: montantAuPas, centimes: centimes, taux: centiemes, ecritureMontant: ecritureMontant, estTitres: estTitres, titresCollage: titresCollage, refusMontants: refusMontants, refusDate: refusDate, refusColonnes: refusColonnes, deux: deux, code6: code6, affiche: affiche, lireDate: lireDate,
           decale: decale, dateFr: dateFr, copierTexte: copierTexte, pressePapiers: pressePapiers, fete: fete, tempsGagne: tempsGagne, verifieVersion: verifieVersion, rendre: rendre, texteACopier: texteACopier, texteLignes: texteLignes, brancher: brancher,
           annuaire: annuaire, entrepriseParSiren: entrepriseParSiren, sirenValide: sirenLuhn, sigleForme: sigleForme, avecForme: avecForme,
           envoieScanner: envoieScanner, outilsFec: outilsFec, ouvreAvecFec: ouvreAvecFec, fichierExercice: fichierExercice, fenetreLocal: fenetreLocal, brancheLocal: brancheLocal, aLaLigne: aLaLigne, afficheNote: afficheNote, calculs: calculs,
           ligneNouveauCompte: ligneNouveauCompte, litNouveauxComptes: litNouveauxComptes, comptaAffichee: comptaAffichee, montreVoile: montreVoile, cacheVoile: cacheVoile, navigateurAPart: navigateurAPart, comptaOuverte: comptaOuverte, fichiersCompta: fichiersCompta, suitComptabilite: suitComptabilite, comptaReprise: comptaReprise, exerciceCompta: exerciceCompta, chargeExerciceCompta: chargeExerciceCompta, comptaSurPlace: comptaSurPlace, ligneCompta: peintComptaIci, TRACE_COMPTE: TRACE_COMPTE, pastilleCompte: pastilleCompte, figureCompte: figureCompte, avatar: avatar, AVATARS: AVATARS, pastille: pastille, couleurCompte: couleurCompte, PALETTE: PALETTE, touches: touches, notifie: notifie, annulable: annulable, oublieAnnulation: oublieAnnulation, exemple: function (e) { return litExemple ? litExemple(e) : null; }, annulationPrete: function () { return !!retour; }, porteSaisies: porteSaisies, suisTable: suisTable, noteDernierOutil: noteDernierOutil, poseClient: poseClient, autreNom: autreNom, autreClient: autreClient, annonceReprise: annonceReprise, repris: function () { return repris; }, icone: icone, lignesFichier: lignesFichier, TRACES: TRACES, boutonInfo: boutonInfo, pisteCalcul: pisteCalcul, navigationFleches: navigationFleches, menuIci: menuIci, detailPistes: detailPistes, annexePistes: annexePistes, bulleSur: bulleSur, cacheBulleInfo: cacheBulleInfo, confirmer: confirmer, barreActions: barreActions, outilPage: outilPage, compteConnecte: compteConnecte, etatDossier: etatDossier, naviguerFec: naviguerFec, naviguerEcriture: naviguerEcriture, fichiersTransmis: fichiersTransmis, ficheImpression: ficheImpression, feuilleImpression: feuilleImpression, etatPage: function () { return etatDeLaPage; }, valeursDepart: function () { return valeursDepart; },
           // Outils PRO : { cle (nom de la page sans « .html », utilisé dans la table « acces »), nom, fichier }.
           // Le wiki et ses fiches comptent pour un seul accès ; ses autres pages PRO (Bibliothèque de mails) ont le leur.
           outilsPro: OUTILS.concat(ANALYSE, FEC_OUTIL, REFERENTIEL, WIKI_OUTIL, WIKI.filter(function (o) { return o.fichier !== "wiki.html"; })).filter(function (o) { return o.pro; }).map(function (o) {
             return { cle: o.fichier.replace(/\.html$/, ""), nom: o.nom, fichier: o.fichier };
           }) };
})();
