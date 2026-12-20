/* Le Fil d’Ariane — bibliothèque de l'outil « Points en suspens » (points-suspens.html).

   Base : la page Notion « Liste des Points en Suspens » et son modèle Word (onglet Générale et
   bloc « Pour les BNC »), repris le 13/12/2026. Relecture du 13/12/2026 par un expert-comptable,
   une cliente libérale et un restaurateur, arbitrée par l'agent simon : à relire par le cabinet.

   Chaque point : { id, cycle, profils, texte, sous, liste, pourquoi }.
     id       : identifiant stable, gardé dans les dossiers enregistrés : ne jamais le réutiliser
                pour un autre point (un point retiré garde son id hors de la liste).
                Ids retirés : chg-pieces (13/12/2026, la demande de pièces passe par les autres points).
     cycle    : clé d'un cycle de « cycles ».
     profils  : profils où le point apparaît ; absent = tous (base commune).
     texte    : la phrase envoyée au client. Deux sortes de trous :
                  {cloture}, {exercice}, {exercice_precedent} : remplis depuis la date de clôture ;
                  {periode} : « l'année 2026 », ou « l'exercice clos le 30/06/2026 » (exercice décalé) ;
                  {pendant} : « en 2026 », ou « au cours de l'exercice clos le 30/06/2026 » ;
                  [[Nom]] : un blanc que le collaborateur remplit dans la liste (montant, adresse…).
     sous     : sous-points facultatifs [[id, texte]] ; le point parent se termine alors par « : ».
     liste    : nom d'une liste libre, une ligne par élément (fournisseurs, pièces…).
     pourquoi : en une phrase, pourquoi on le demande (bulle d'aide dans la bibliothèque, jamais envoyée
                au client) ; source : référence (article, BOFiP, PCG) ; relu : date de relecture par le
                cabinet. Sans « relu », la bulle porte la mention « à relire ». */
window.POINTS_SUSPENS = {
  maj: "13/12/2026",
  profils: [["generale", "Générale"], ["bic", "BIC"], ["bnc", "BNC"], ["sci", "SCI"], ["toutes", "Toutes"]],
  cycles: [
    ["tresorerie", "Trésorerie"],
    ["achats", "Achats & fournisseurs"],
    ["charges", "Charges externes"],
    ["ventes", "Ventes & clients"],
    ["stocks", "Stocks & travaux en cours"],
    ["immobilisations", "Immobilisations"],
    ["personnel", "Personnel"],
    ["direction", "Direction"],
    ["etat", "État"],
    ["capitaux", "Capitaux & provisions"],
    ["autres", "Autres comptes"],
    ["annexes", "Annexes"]
  ],
  points: [
    // ---------- Trésorerie ----------
    { id: "tre-transmettre", cycle: "tresorerie", texte: "Je vous remercie de me transmettre :",
      sous: [["tre-emprunt", "le tableau de remboursement de votre prêt de [[Montant]] € (la liste des échéances, à demander à votre banque), et le contrat de prêt s'il a été signé {pendant}"],
             ["tre-capital-du", "l'attestation de votre banque indiquant, pour chacun de vos prêts, la somme qui restait à rembourser au {cloture} (capital restant dû)"],
             ["tre-extrait", "le relevé de chacun de vos comptes bancaires professionnels, livrets compris, qui montre le solde au {cloture} (en PDF, depuis votre espace bancaire)"],
             ["tre-terme", "l'attestation de votre banque indiquant, au {cloture}, le montant de vos placements (compte à terme, valeurs mobilières) et les intérêts acquis à cette date"]],
      pourquoi: "Le tableau de remboursement sépare capital et intérêts ; les relevés et attestations au jour de la clôture justifient les soldes de banque, d'emprunt et de placement." },
    { id: "tre-compte-courant", cycle: "tresorerie", profils: ["bic", "sci"], texte: "Je vous remercie de vérifier, de signer et de me renvoyer la liste ci-jointe des sommes que vous avez prêtées à votre société ou reprises {pendant} (votre « compte courant d'associé »), avec le solde au {cloture}",
      pourquoi: "Le compte courant d'associé est une dette de la société envers l'associé : son solde doit être confirmé par lui. Un compte débiteur est interdit à l'associé personne physique d'une SARL et aux dirigeants d'une SA ou d'une SAS.",
      source: "C. com. art. L223-21, L225-43 et L227-12" },
    { id: "tre-caisses", cycle: "tresorerie", texte: "Je vous remercie de m'indiquer ce que contenait votre caisse le {cloture} au soir : espèces (fond de caisse compris), chèques pas encore déposés à la banque, tickets restaurant et chèques vacances pas encore remis au remboursement (nombre et montant). Une photo de votre feuille de comptage signée convient",
      pourquoi: "La caisse ne se rapproche d'aucun relevé : seul votre comptage justifie son solde." },
    { id: "tre-plateformes", cycle: "tresorerie", profils: ["bic"], texte: "Je vous remercie de me transmettre les relevés de {periode} (encaissements, commissions et solde au {cloture}) :",
      sous: [["tre-plat-carte", "de votre terminal de paiement par carte ou de votre solution de paiement en ligne (par exemple SumUp, Zettle, Stripe, PayPal, ou le terminal de votre banque)"],
             ["tre-plat-ventes", "des plateformes de vente, de livraison ou de réservation que vous utilisez (par exemple Amazon, Etsy ou Vinted Pro pour la vente ; Uber Eats ou Deliveroo pour la livraison ; TheFork ou Booking.com pour la réservation)"],
             ["tre-plat-titres", "des organismes qui vous remboursent les titres-restaurant et les chèques vacances (par exemple Edenred pour Ticket Restaurant, Pluxee, anciennement Sodexo, Swile, Up Déjeuner, et l'ANCV pour les chèques vacances)"]],
      pourquoi: "Ces intermédiaires encaissent pour vous et retiennent une commission : leurs relevés justifient le chiffre d'affaires brut, la commission (une charge) et l'argent qu'ils détiennent encore à la clôture." },

    // ---------- Achats & fournisseurs ----------
    { id: "ach-questions", cycle: "achats", texte: "Je vous remercie de répondre, ligne par ligne, sur la liste ci-jointe de vos factures de fournisseurs qui me semblent encore impayées et de vos paiements dont je n'ai pas la facture (déjà payée et à quelle date, facture à retrouver, litige…), puis de me la renvoyer",
      pourquoi: "Une facture ou un paiement resté ouvert peut cacher une pièce manquante ou un doublon." },
    { id: "ach-extraits", cycle: "achats", texte: "Je vous remercie de demander aux fournisseurs ci-dessous un relevé de votre compte chez eux arrêté au {cloture} (la liste de leurs factures et de vos paiements), puis de me le transmettre :", liste: "Fournisseurs",
      pourquoi: "Le relevé du fournisseur permet de retrouver les factures qui ne nous sont pas parvenues." },
    { id: "ach-apres-cloture", cycle: "achats", profils: ["bic", "sci"], texte: "Je vous remercie de me transmettre les factures reçues après le {cloture} pour des achats livrés ou des prestations faites avant cette date",
      pourquoi: "Une charge de l'exercice facturée après la clôture se rattache à l'exercice (facture non parvenue)." },
    { id: "ach-remises", cycle: "achats", profils: ["bic"], texte: "Je vous remercie de m'indiquer les sommes que vos fournisseurs vous doivent encore au titre de {periode} : remises de fin d'année selon vos volumes d'achat (par exemple celle de votre grossiste ou de votre brasseur), avoirs promis pour une marchandise retournée ou abîmée. Joignez le courrier ou le mail du fournisseur s'il existe",
      pourquoi: "Une remise acquise sur les achats de l'exercice diminue les charges de l'exercice, même si l'avoir arrive après la clôture (avoir à recevoir)." },

    // ---------- Charges externes ----------
    { id: "chg-copie", cycle: "charges", texte: "Je vous remercie de me transmettre une copie :",
      sous: [["chg-bail", "de votre bail pour le local situé [[Adresse]]"],
             ["chg-revalorisation", "du courrier de votre propriétaire qui fixe le nouveau montant de votre loyer (révision annuelle)"],
             ["chg-regularisation", "du décompte annuel des charges envoyé par votre propriétaire ou par le syndic (reste à payer ou trop-payé)"],
             ["chg-credit-bail", "de votre contrat de crédit-bail (location avec option d'achat) pour [[Désignation]]"],
             ["chg-attestation-loyers", "de l'attestation annuelle de votre loueur (location longue durée ou avec option d'achat) qui indique, pour chaque voiture, la part du loyer non déductible"],
             ["chg-lld", "de votre contrat de location longue durée (LLD) pour [[Désignation]]"],
             ["chg-cg", "de la carte grise du véhicule immatriculé [[Immatriculation]]"],
             ["chg-ik", "de votre relevé des kilomètres professionnels faits {pendant} avec votre voiture personnelle (date, trajet, kilomètres) et de sa carte grise, pour le calcul des indemnités kilométriques"]],
      pourquoi: "Ces contrats justifient des charges récurrentes et leur part non déductible (loyer d'une voiture au-delà du plafond d'amortissement) ; la carte grise donne la puissance fiscale qui fixe le barème kilométrique.",
      source: "CGI art. 39-4" },
    { id: "chg-jours-bnc", cycle: "charges", profils: ["bnc"], texte: "Je vous remercie de m'indiquer le nombre de jours travaillés {pendant} (une demi-journée compte pour un demi-jour) et la distance aller-retour entre votre domicile et votre lieu de travail. Ces chiffres permettent de déduire vos trajets et, si vous lavez chez vous une blouse ou une tenue de travail, son entretien : votre bénéfice imposable baisse d'autant",
      pourquoi: "Les frais de trajet et de blanchissage à domicile se calculent au forfait, à partir du nombre de jours travaillés et de la distance." },
    { id: "chg-frais-perso", cycle: "charges", texte: "Je vous remercie de m'indiquer les dépenses professionnelles que vous avez réglées {pendant} avec votre carte ou votre compte personnel, avec leurs justificatifs",
      pourquoi: "Une dépense de l'activité payée sur un compte personnel n'apparaît sur aucun relevé professionnel : sans votre liste, elle est oubliée (en société, elle s'inscrit au compte courant de l'associé)." },
    { id: "chg-bureau-domicile", cycle: "charges", profils: ["bnc", "bic"], texte: "Je vous remercie de m'indiquer, si vous travaillez chez vous, la surface de votre bureau et la surface totale du logement, ainsi que le loyer (ou les intérêts d'emprunt) et les charges du logement {pendant}",
      pourquoi: "La part des frais du logement qui correspond au bureau se déduit, au prorata des surfaces." },
    { id: "chg-vehicule-usage", cycle: "charges", profils: ["bnc", "bic"], texte: "Je vous remercie de m'indiquer la part d'utilisation professionnelle de chacun de vos véhicules {pendant} (en pourcentage, d'après vos kilomètres)",
      pourquoi: "Pour un véhicule utilisé aussi à titre privé, seule la part professionnelle des frais se déduit." },
    { id: "chg-scm", cycle: "charges", profils: ["bnc"], texte: "Je vous remercie de me transmettre le relevé de votre part des frais {pendant} dans la société civile de moyens (SCM) ou le cabinet de groupe auquel vous appartenez",
      pourquoi: "Votre part des frais communs est une charge de votre activité : le relevé de la SCM la justifie et la répartit par nature." },
    { id: "chg-sci-foncier", cycle: "charges", profils: ["sci"], texte: "Je vous remercie de me transmettre l'avis de taxe foncière {exercice} de chaque bien",
      pourquoi: "La taxe foncière est une charge de la société ; la part refacturée au locataire, si le bail le prévoit, est un produit." },
    { id: "chg-sci-syndic", cycle: "charges", profils: ["sci"], texte: "Je vous remercie de me transmettre les appels de fonds et le décompte annuel des charges de copropriété envoyé par le syndic pour {periode}",
      pourquoi: "Le décompte du syndic sépare les charges de l'exercice et les avances, et signale les travaux votés." },
    { id: "chg-sci-travaux", cycle: "charges", profils: ["sci"], texte: "Je vous remercie de me transmettre les factures des travaux réalisés {pendant}, en précisant pour chacune le bien concerné et la nature des travaux (réparation, amélioration, agrandissement)",
      pourquoi: "SCI à l'IS : l'entretien est une charge, l'agrandissement ou la rénovation lourde s'immobilise. SCI à l'IR : entretien et réparation se déduisent ; l'amélioration se déduit pour un logement, mais pour un local professionnel ou commercial seulement contre l'amiante ou pour l'accueil des personnes handicapées ; construction, reconstruction et agrandissement ne se déduisent pas.",
      source: "CGI art. 31" },
    { id: "chg-sci-assurance", cycle: "charges", profils: ["sci"], texte: "Je vous remercie de me transmettre l'avis d'échéance {exercice} de l'assurance propriétaire non occupant (PNO) de chaque bien",
      pourquoi: "Il justifie la prime de l'exercice et la période couverte." },

    // ---------- Ventes & clients ----------
    { id: "ven-questions", cycle: "ventes", profils: ["bic", "sci"], texte: "Je vous remercie de répondre, ligne par ligne, sur la liste ci-jointe des sommes qui me semblent encore dues par vos clients ou locataires et des encaissements que je ne sais pas rattacher (payé et à quelle date, en litige…), puis de me la renvoyer",
      pourquoi: "Une facture non réglée ou un paiement sans facture fausse le chiffre d'affaires et les créances." },
    { id: "ven-en-cours", cycle: "ventes", profils: ["bic"], texte: "Je vous remercie de m'indiquer les prestations faites, en tout ou en partie, avant le {cloture} et pas encore facturées à cette date, avec leur montant",
      pourquoi: "Une prestation faite avant la clôture se rattache à l'exercice, même facturée après (facture à établir)." },
    { id: "ven-avances", cycle: "ventes", profils: ["bic"], texte: "Je vous remercie de m'indiquer, au {cloture}, les acomptes reçus pour des ventes ou des prestations prévues après cette date (par exemple un repas de groupe), et les bons cadeaux vendus et pas encore utilisés (nombre et montant)",
      pourquoi: "Un acompte ou un bon cadeau encaissé avant la clôture pour une vente de l'exercice suivant n'est pas encore une vente : il reste une dette envers le client." },
    { id: "ven-recapitulatif", cycle: "ventes", profils: ["bic"], texte: "Je vous remercie de me transmettre le total de vos ventes de {periode}, mois par mois, détaillé par taux de TVA et, si vous avez une caisse, par moyen de paiement (espèces, carte, chèque, tickets restaurant) : un export PDF ou Excel de votre logiciel de caisse convient",
      pourquoi: "Il permet de rapprocher le chiffre d'affaires déclaré des encaissements et de la TVA collectée." },
    { id: "ven-bnc-copie", cycle: "ventes", profils: ["bnc"], texte: "Je vous remercie de me transmettre une copie :",
      sous: [["ven-snir", "de votre relevé SNIR {exercice} (relevé annuel des honoraires de l'Assurance maladie, à télécharger sur votre espace Ameli Pro)"],
             ["ven-collaboration", "de votre contrat de collaboration ou de remplacement, s'il a été signé ou modifié {pendant}"],
             ["ven-retrocessions", "des attestations de rétrocessions d'honoraires versées ou reçues {pendant} (remplaçants, collaborateurs)"]],
      pourquoi: "Le relevé SNIR recense les honoraires remboursés par l'Assurance maladie sur l'année : il sert à contrôler que toutes les recettes sont comptabilisées (ses dates ne coïncident pas toujours avec celles des encaissements). Les rétrocessions sont une recette pour l'un, une charge pour l'autre." },
    { id: "ven-tickets-z", cycle: "ventes", profils: ["bic"], texte: "Je vous remercie de me transmettre les tickets Z (le ticket de clôture de caisse de chaque jour) du mois de [[Mois]] : une photo de chaque ticket, ou l'export du mois depuis votre logiciel de caisse",
      pourquoi: "Le ticket Z est la pièce de recette d'un commerce : il justifie les ventes du jour." },
    { id: "ven-clients-difficulte", cycle: "ventes", profils: ["bic"], texte: "Je vous remercie de m'indiquer les clients qui vous devaient de l'argent au {cloture} et qui ne paient pas ou contestent leur dette (retard important, redressement ou liquidation judiciaire, désaccord)",
      pourquoi: "Une créance dont le paiement est incertain peut justifier une dépréciation à la clôture." },
    { id: "ven-sci-gerance", cycle: "ventes", profils: ["sci"], texte: "Je vous remercie de me transmettre, si une agence gère vos biens, ses comptes rendus de gérance pour {periode}",
      pourquoi: "Ils détaillent les loyers encaissés, les charges réglées et les honoraires prélevés par l'agence." },
    { id: "ven-sci-etat-locatif", cycle: "ventes", profils: ["sci"], texte: "Je vous remercie de me transmettre la liste de vos locataires au {cloture}, avec pour chacun le loyer annuel et les charges refacturées",
      pourquoi: "Elle permet de contrôler que tous les loyers de l'exercice ont été comptabilisés." },
    { id: "ven-sci-baux", cycle: "ventes", profils: ["sci"], texte: "Je vous remercie de me transmettre une copie des baux signés ou renouvelés {pendant}",
      pourquoi: "Le bail fixe le loyer, sa révision et les charges refacturables au locataire." },
    { id: "ven-sci-regularisation", cycle: "ventes", profils: ["sci"], texte: "Je vous remercie de me transmettre le décompte de régularisation des charges de {periode} adressé à chaque locataire (charges réelles comparées aux provisions versées)",
      pourquoi: "Il fixe le complément à réclamer ou le trop-perçu à rendre à chaque locataire." },
    { id: "ven-sci-impayes", cycle: "ventes", profils: ["sci"], texte: "Je vous remercie de m'indiquer les loyers impayés au {cloture} et les démarches engagées pour les recouvrer",
      pourquoi: "SCI à l'IS : une créance douteuse se déprécie à la clôture. SCI à l'IR : un loyer non encaissé n'est pas imposable, il faut seulement le suivre." },

    // ---------- Stocks & travaux en cours ----------
    { id: "sto-etat", cycle: "stocks", profils: ["bic"], texte: "Je vous remercie de me transmettre l'inventaire de vos stocks au {cloture} (marchandises, matières premières, emballages ; pour un restaurant, boissons et denrées en réserve), avec pour chaque article la quantité et le prix d'achat hors taxes (et non le prix de vente), le total, la date et votre signature",
      pourquoi: "Le stock final entre dans le résultat ; il s'évalue au prix de revient (coût d'achat hors taxes), et seul votre inventaire daté et signé le justifie.",
      source: "CGI art. 38-3" },
    { id: "sto-methode", cycle: "stocks", profils: ["bic"], texte: "Je vous remercie de m'indiquer, parmi vos stocks au {cloture}, les articles abîmés, périmés ou difficiles à vendre, avec le prix auquel vous pensez encore les vendre (0 € s'ils sont à jeter)",
      pourquoi: "Un article qui ne se vendra pas à son prix d'achat doit être déprécié.",
      source: "CGI art. 38-3" },
    { id: "sto-en-cours", cycle: "stocks", profils: ["bic"], texte: "Je vous remercie de me transmettre la liste des commandes et chantiers commencés et pas terminés au {cloture}, avec pour chacun l'avancement (en pourcentage) et le montant déjà facturé",
      pourquoi: "Un travail commencé et non terminé à la clôture entre dans les en-cours, évalués au coût engagé ; un montant facturé d'avance est un produit constaté d'avance." },
    { id: "sto-tiers", cycle: "stocks", profils: ["bic"], texte: "Je vous remercie de m'indiquer, au {cloture}, les marchandises vous appartenant qui se trouvaient ailleurs (chez un fournisseur ou un client, dans un entrepôt ou un box loué), et celles appartenant à d'autres qui se trouvaient chez vous (dépôt-vente, emballages consignés…)",
      pourquoi: "Un stock détenu ailleurs reste à vous et entre dans l'inventaire ; un bien d'autrui présent chez vous n'y entre pas." },

    // ---------- Immobilisations ----------
    { id: "imm-inventaire", cycle: "immobilisations", texte: "Je vous remercie de vérifier la liste ci-jointe de vos biens professionnels (matériel, mobilier, véhicules, travaux…), d'y barrer ceux qui ont été vendus, jetés, donnés ou perdus {pendant}, avec la date et, en cas de vente, le prix, puis de me la renvoyer datée et signée",
      pourquoi: "Un bien vendu ou jeté doit sortir de l'actif ; sinon il continue d'être amorti à tort, et une vente dégage une plus-value ou une moins-value." },
    { id: "imm-titres", cycle: "immobilisations", profils: ["bic", "sci"], texte: "Je vous remercie de me transmettre les derniers comptes annuels (bilan et compte de résultat) de la société [[Nom de la société]] dont votre entreprise détient des parts ou des actions",
      pourquoi: "Ils permettent de vérifier que la valeur des titres détenus n'a pas baissé." },
    { id: "imm-factures", cycle: "immobilisations", texte: "Je vous remercie de me transmettre les factures des investissements réalisés {pendant} (matériel, mobilier, travaux, véhicules, logiciels), en précisant pour chacun la date de mise en service (le jour où il a commencé à servir)",
      pourquoi: "Chaque investissement s'amortit sur sa durée d'utilisation, à partir de sa date de mise en service." },
    { id: "imm-sci-acquisition", cycle: "immobilisations", profils: ["sci"], texte: "Je vous remercie de me transmettre l'acte d'achat et le décompte du notaire de tout bien acheté {pendant}",
      pourquoi: "Le décompte sépare le prix, les frais d'acquisition et les sommes réparties entre l'acheteur et le vendeur (taxe foncière, charges) ; pour une SCI à l'IS, il permet aussi de séparer terrain et construction (seule la construction s'amortit)." },

    // ---------- Personnel ----------
    { id: "per-journal", cycle: "personnel", texte: "Je vous remercie de me transmettre le récapitulatif annuel de paie de {periode} (le « journal de paie »), à éditer depuis votre logiciel de paie ou à demander à votre prestataire de paie",
      pourquoi: "Il permet de rapprocher salaires et charges sociales de la comptabilité et des déclarations." },
    { id: "per-conges", cycle: "personnel", texte: "Je vous remercie de m'indiquer, pour chaque salarié, le nombre de jours de congés gagnés et pas encore pris au {cloture} (votre logiciel de paie l'indique ; sinon, le compteur figure sur le dernier bulletin de paie)",
      pourquoi: "Les congés acquis et non pris sont une dette envers les salariés à la clôture, charges sociales comprises ; depuis la loi du 22/04/2024, les arrêts maladie en ouvrent aussi.",
      source: "C. trav. art. L3141-5 et L3141-5-1" },
    { id: "per-primes", cycle: "personnel", texte: "Je vous remercie de m'indiquer les primes et salaires dus pour {periode} mais payés après le {cloture} (prime de fin d'année, heures supplémentaires du dernier mois…)",
      pourquoi: "Une rémunération due pour l'exercice se rattache à l'exercice, même payée plus tard." },
    { id: "per-mouvements", cycle: "personnel", texte: "Je vous remercie de me transmettre les contrats de travail des salariés entrés et les soldes de tout compte des salariés sortis {pendant} (contrats courts et extras compris)",
      pourquoi: "Ils justifient les indemnités versées et les éventuelles aides à l'embauche." },
    { id: "per-aides", cycle: "personnel", texte: "Je vous remercie de me transmettre les courriers d'attribution des aides perçues {pendant} pour vos salariés (apprentissage, embauche)",
      pourquoi: "Une aide se comptabilise sur l'exercice auquel elle se rapporte." },
    { id: "per-arrets", cycle: "personnel", texte: "Je vous remercie de m'indiquer les arrêts maladie de vos salariés {pendant}, avec leurs dates",
      pourquoi: "Ils jouent sur les congés payés acquis et sur les indemnités journalières à rapprocher des salaires." },
    { id: "per-effectif", cycle: "personnel", texte: "Je vous remercie de m'indiquer le nombre de vos salariés au {cloture}, en distinguant contrats à durée indéterminée (CDI), contrats à durée déterminée (CDD) et apprentis",
      pourquoi: "L'effectif figure dans la déclaration de résultats et conditionne plusieurs obligations et taux de cotisation (effectif moyen de l'année)." },

    // ---------- Direction ----------
    { id: "dir-copie", cycle: "direction", profils: ["bnc", "bic"], texte: "Je vous remercie de me transmettre une copie :",
      sous: [["dir-retraite", "de vos appels et décomptes de cotisations sociales personnelles {exercice} (Urssaf et caisse de retraite, par exemple la CARMF pour un médecin), à télécharger sur l'espace en ligne de chaque organisme"],
             ["dir-madelin", "des attestations annuelles de vos contrats personnels de retraite (PER individuel, contrat « Madelin »), de prévoyance ou de mutuelle souscrits pour votre activité, dès que vous les recevez"]],
      pourquoi: "Les cotisations obligatoires et facultatives ne se déduisent pas dans les mêmes limites : l'attestation fait le partage ; une partie de la CSG et la CRDS ne se déduisent pas.",
      source: "CGI art. 154 bis" },
    { id: "dir-remuneration", cycle: "direction", profils: ["bic"], texte: "Je vous remercie de me transmettre la décision qui fixe la rémunération du gérant (ou du président) pour {periode}, et le détail des avantages en nature (ce que la société lui fournit pour son usage privé : voiture, logement, repas…)",
      pourquoi: "La rémunération du dirigeant est fixée par les statuts ou par une décision des associés : la décision justifie la charge ; un avantage en nature s'ajoute à la rémunération imposable et soumise à cotisations." },
    { id: "dir-depenses-perso", cycle: "direction", profils: ["bnc", "bic"], texte: "Je vous remercie de m'indiquer les dépenses personnelles réglées {pendant} avec le compte professionnel (courses, vacances, impôts personnels…), pour que je les retire de vos charges",
      pourquoi: "Une dépense privée n'est pas une charge de l'activité : en entreprise individuelle, c'est un prélèvement de l'exploitant ; en société, elle s'inscrit au compte courant de l'associé." },

    // ---------- État ----------
    { id: "eta-avis", cycle: "etat", texte: "Je vous remercie de me transmettre votre avis de CFE {exercice} (la taxe annuelle des entreprises, cotisation foncière des entreprises), à télécharger dans votre espace professionnel sur impots.gouv.fr",
      pourquoi: "L'avis de CFE n'est plus envoyé par courrier : il justifie l'impôt de l'exercice et le solde restant à payer." },
    { id: "eta-courriers", cycle: "etat", texte: "Je vous remercie de me transmettre les courriers reçus {pendant} de l'administration fiscale ou de l'Urssaf (relances, contrôles, plans de paiement, remises de pénalités)",
      pourquoi: "Un contrôle ou une relance en cours peut appeler une provision ou une mention dans les comptes." },
    { id: "eta-credits", cycle: "etat", texte: "Je vous remercie de me transmettre les justificatifs des crédits d'impôt obtenus {pendant} et les courriers d'attribution (ou conventions) des subventions reçues",
      pourquoi: "Un crédit d'impôt ou une subvention se comptabilise selon l'exercice qu'il concerne." },
    { id: "eta-tva", cycle: "etat", texte: "Je vous remercie de me transmettre les déclarations de TVA que vous avez déposées vous-même {pendant}",
      pourquoi: "Elles permettent de rapprocher la TVA déclarée de la TVA comptabilisée." },
    { id: "eta-acomptes-is", cycle: "etat", profils: ["bic", "sci"], texte: "Je vous remercie de m'indiquer les acomptes d'impôt sur les sociétés que vous avez payés vous-même {pendant}, avec leur date et leur montant (visibles dans votre espace professionnel sur impots.gouv.fr)",
      pourquoi: "Les acomptes payés s'imputent sur l'impôt de l'exercice : ils doivent tous être comptabilisés." },
    { id: "eta-das2", cycle: "etat", profils: ["bnc", "bic"], texte: "Je vous remercie de m'indiquer les honoraires, commissions et vacations versés {pendant} à des professionnels extérieurs (avocat, architecte, agent commercial, remplaçant…), avec pour chacun le nom, l'adresse et le montant",
      pourquoi: "Les sommes de plus de 2 400 € par an et par bénéficiaire (1 200 € jusqu'en 2023) se déclarent sur la déclaration DAS2.",
      source: "CGI art. 240 ; BOI-BIC-DECLA-30-70-20 § 140" },
    { id: "eta-vehicules", cycle: "etat", profils: ["bic"], texte: "Je vous remercie de me transmettre la carte grise de chaque voiture détenue ou louée par votre société {pendant}, avec ses dates d'arrivée et de départ",
      pourquoi: "Une société déclare et paie chaque année les taxes sur l'affectation des véhicules de tourisme (ancienne TVS) ; une entreprise individuelle en est en principe exonérée." },

    // ---------- Capitaux & provisions ----------
    { id: "cap-approbation", cycle: "capitaux", profils: ["bic", "sci"], texte: "Je vous remercie de me renvoyer signé le procès-verbal de l'assemblée (ou la décision de l'associé unique) qui a approuvé les comptes {exercice_precedent} et décidé de l'affectation du résultat",
      pourquoi: "L'affectation du résultat de l'an dernier, votée en assemblée, doit être reprise dans les comptes." },
    { id: "cap-sci-cessions", cycle: "capitaux", profils: ["sci"], texte: "Je vous remercie de me transmettre les actes de cession de parts sociales signés {pendant}",
      pourquoi: "La répartition du résultat entre associés dépend des parts détenues à la clôture et des options prises lors de la cession." },
    { id: "cap-litiges", cycle: "capitaux", texte: "Je vous remercie de m'indiquer les litiges en cours au {cloture} (avec un salarié, un client, un fournisseur ou l'administration) et la somme en jeu",
      pourquoi: "Un litige qui entraînera probablement une sortie d'argent dont le montant peut être estimé doit être provisionné à la clôture. En BNC (recettes et dépenses), pas de provision : le litige est suivi pour l'exercice où il sera réglé.",
      source: "PCG art. 322-1" },
    { id: "cap-garanties", cycle: "capitaux", profils: ["bic", "sci"], texte: "Je vous remercie de m'indiquer les garanties données ou reçues au {cloture} (caution pour un prêt, nantissement du fonds de commerce, hypothèque…)",
      pourquoi: "Ces engagements ne figurent pas au bilan : ils se mentionnent dans l'annexe des comptes, quand elle est établie." },

    // ---------- Autres comptes ----------
    { id: "aut-attente", cycle: "autres", texte: "Je vous remercie de me transmettre, pour chaque ligne de la liste ci-jointe (mouvements de votre banque dont je n'ai pas le justificatif), la facture ou la pièce correspondante, ou de me dire à quoi correspond la somme",
      pourquoi: "Un mouvement sans pièce ne peut pas être classé : il reste en compte d'attente jusqu'à votre réponse." },

    // ---------- Annexes ----------
    { id: "ann-adresses", cycle: "annexes", profils: ["bic", "sci"], texte: "Je vous remercie de m'indiquer l'adresse actuelle de chaque associé et le nombre de parts ou d'actions qu'il détenait au {cloture}",
      pourquoi: "L'identité, l'adresse et la part de capital des associés figurent sur les déclarations annuelles de la société." },
    { id: "ann-sci-associes", cycle: "annexes", profils: ["sci"], texte: "Je vous remercie de m'indiquer, pour chaque associé, s'il est une personne physique ou une société soumise à l'impôt sur les sociétés",
      pourquoi: "La quote-part de résultat de chaque associé ne se déclare pas de la même façon selon sa nature." },
    { id: "ann-sci-interets", cycle: "annexes", profils: ["sci"], texte: "Je vous remercie de m'indiquer, pour chaque associé, les intérêts payés {pendant} sur les emprunts personnels contractés pour acheter ses parts (attestation ou tableau de remboursement de la banque)",
      pourquoi: "Pour une SCI à l'impôt sur le revenu, ces intérêts viennent en déduction de la quote-part de chaque associé." },
    { id: "ann-evenements", cycle: "annexes", texte: "Je vous remercie de m'indiquer les événements importants survenus depuis le {cloture} (perte d'un client important, sinistre, litige, vente d'un bien, nouvel emprunt)",
      pourquoi: "Un événement postérieur à la clôture peut changer une estimation (créance, litige) ou devoir être signalé dans l'annexe ; en BNC, il prépare l'exercice suivant." },
    { id: "ann-decisions", cycle: "annexes", profils: ["bic", "sci"], texte: "Je vous remercie de m'indiquer les décisions prises {pendant} sur le capital ou les statuts (augmentation ou réduction de capital, transfert du siège, changement de dirigeant), avec le procès-verbal",
      pourquoi: "Elles modifient les capitaux propres ou les mentions des déclarations annuelles." }
  ]
};
