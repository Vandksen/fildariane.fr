/* Recommandations — paquets de cartes de recommandation (recommandations.html).

   Un paquet = un thème (Rémunération, puis d'autres). Pour en ajouter un : un objet de plus
   dans RECO_PAQUETS, de la même forme. Pour ajouter une carte : un objet de plus dans « cartes ».

   Une carte :
     cle       identifiant court, unique dans le site ;
     titre     titre du recto ; sous : ligne sous le titre ;
     icone     nom d'une icône de commun.js (TRACES), ou « trace » : tracé SVG Phosphor (grille 256) ;
     accroche  phrase du recto ;
     mots      mots-clés de la recherche, sans accents (en plus des textes de la carte) ;
     pour      facultatif : seule situation où la carte peut servir, « ei » (entreprise individuelle à l'impôt sur le revenu)
               ou « is » (société à l'impôt sur les sociétés). Au moindre doute, ne rien mettre : la carte reste visible pour tous ;
     mail      { titre : titre du bloc dans le mail,
                 accroche : première phrase du bloc,
                 conclusion : phrase de fin du bloc (facultative) } ;
     sources   textes et pages officiels qui fondent la carte (non affichés, pour la mise à jour annuelle) ;
     rubriques liste de { titre, court, detail?, liste?, apres? } :
                 court  : texte du verso et du mail « Court » ;
                 detail : texte du mail « Détaillé » (à défaut : court) ;
                 liste  : puces sous le texte détaillé ; apres : phrase après ces puces.

   Sources : Notion de Simon, Le Fil d'Ariane / Rémunération (pages Chèques-vacances 2026, Cesu,
   Prévoyance) pour les trois premières cartes ; les autres ont été rédigées puis vérifiées sur les
   textes officiels cités dans leur champ « sources ». Montants liés au plafond de la sécurité sociale : 2027
   (48 900 €, arrêté du 18 novembre 2026). Cesu et franchise de TVA : 2026. À revoir chaque année. */
window.RECO_PAQUETS = [
  {
    cle: "remuneration",
    nom: "Rémunération",
    maj: "Plafonds 2027",
    cartes: [
      {
        cle: "cheques-vacances",
        titre: "Chèques-vacances",
        sous: "Dirigeant / TNS",
        // Phosphor Suitcase Simple, graisse Fill.
        trace: "M216,56H176V48a24,24,0,0,0-24-24H104A24,24,0,0,0,80,48v8H40A16,16,0,0,0,24,72V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V72A16,16,0,0,0,216,56ZM96,48a8,8,0,0,1,8-8h48a8,8,0,0,1,8,8v8H96ZM176,200H80V72h96Z",
        mots: "cheques vacances ancv loisirs voyage tourisme tns exoneration csg crds",
        accroche: "Environ 569 € par an au plus pour les loisirs et les vacances, presque sans prélèvements.",
        mail: {
          titre: "Chèques-vacances (dirigeant / TNS)",
          accroche: "Vous n'avez pas encore profité des chèques-vacances, une opportunité fiscalement avantageuse pour les dirigeants."
        },
        sources: [
          "Code du tourisme, art. L. 411-1 et L. 411-9 (exonération dans la limite de 30 % du Smic mensuel par an)",
          "ANCV, Mettre en place le Chèque-Vacances (dirigeant non salarié : 560 € au 1er juin 2026 ; 569 € avec le Smic du 1er décembre 2026, en vigueur au 1er janvier 2027)",
          "Urssaf, Guide de la déclaration de revenus 2025 des travailleurs indépendants (541 € en 2025)"
        ],
        rubriques: [
          { titre: "Intérêt", court: "Optimiser votre rémunération avec un avantage fiscal et social, en finançant vos loisirs et vos vacances." },
          { titre: "Plafond indicatif", court: "Environ 569 €, soit 30 % du Smic mensuel brut depuis le 1er décembre 2026 (560 € au 1er juin 2026, 541 € en 2025)." },
          { titre: "Fiscalité", court: "Minimale : pour 569 € de chèques-vacances, environ 55 € de CSG-CRDS.",
            detail: "Minimale : les chèques-vacances sont exonérés d'impôt sur le revenu et de la plupart des cotisations sociales. Pour 569 € de chèques-vacances, vous ne payez qu'environ 55 € de CSG-CRDS." },
          { titre: "Flexibilité", court: "Valables pour de nombreuses activités de loisirs et de tourisme." },
          { titre: "Mise en œuvre", court: "Commande sur cheque-vacances.com, dans la limite du plafond.",
            detail: "La commande se fait en ligne :",
            liste: [
              "se rendre sur le site cheque-vacances.com ;",
              "créer ou ouvrir l'espace de commande ;",
              "choisir le montant à commander, dans la limite du plafond ;",
              "commander et conserver le récapitulatif de commande (preuve de paiement, facture ou attestation)."
            ] }
        ]
      },
      {
        cle: "cesu",
        titre: "Cesu préfinancé",
        sous: "Services à la personne",
        icone: "maison",
        mots: "cesu prefinance services a la personne menage jardinage bricolage garde enfants soutien scolaire credit impot 50 7db 7dr",
        accroche: "Jusqu'à 2 591 € par an sans charges ni impôt, et 50 % de crédit d'impôt sur le reste.",
        mail: {
          titre: "Cesu préfinancé",
          accroche: "Vous n'avez pas encore profité du Cesu préfinancé, une opportunité fiscalement avantageuse pour les dirigeants."
        },
        rubriques: [
          { titre: "Aide exonérée", court: "Versée par l'entreprise, déductible de son résultat ; pour vous, ni cotisations ni impôt jusqu'à 2 591 € par an.",
            detail: "L'aide versée par l'entreprise sous forme de Cesu préfinancé est déductible de son résultat. Pour vous, elle n'est soumise ni aux cotisations sociales ni à l'impôt sur le revenu, dans la limite de 2 591 € par an et par bénéficiaire depuis le 1er janvier 2026 (2 540 € en 2025). Son montant ne peut pas dépasser le coût réel des services rendus." },
          { titre: "Crédit d'impôt", court: "50 % de ce qui reste à votre charge, dans la limite de 12 000 € par an et par foyer, majorée selon le foyer.",
            detail: "Les sommes versées pour des services à la personne ouvrent droit à un crédit d'impôt de 50 % des dépenses réellement supportées, dans la limite de 12 000 € par an et par foyer fiscal. Ce plafond est majoré de 1 500 € par enfant à charge (750 € en résidence alternée) et par membre du foyer de plus de 65 ans, sans dépasser 15 000 €. Il est porté à 20 000 € si un membre du foyer détient une carte d'invalidité à 80 % ou plus. Le crédit d'impôt se déduit de votre impôt et vous est restitué s'il lui est supérieur." },
          { titre: "Pas de cumul", court: "Le Cesu reçu se déclare en case 7DR et se déduit des dépenses de la case 7DB.",
            detail: "Le crédit d'impôt ne porte que sur ce qui reste à votre charge : le Cesu préfinancé reçu se déclare en case 7DR et se déduit des dépenses déclarées en case 7DB." },
          { titre: "Services éligibles", court: "Ménage, jardinage, bricolage, garde d'enfants de plus de 3 ans, soutien scolaire, repas, courses…",
            detail: "Les Cesu sont utilisables pour les services suivants :",
            liste: [
              "entretien de la maison et travaux ménagers ;",
              "petits travaux de jardinage ;",
              "travaux de petit bricolage ;",
              "garde d'enfants de plus de 3 ans à domicile ;",
              "soutien scolaire ou cours à domicile ;",
              "soins d'esthétique à domicile pour les personnes dépendantes ;",
              "préparation de repas à domicile ;",
              "livraison de repas à domicile ;",
              "livraison de courses à domicile ;",
              "collecte et livraison à domicile de linge repassé ;",
              "assistance administrative à domicile ;",
              "accompagnement des enfants de plus de 3 ans dans leurs déplacements."
            ] },
          { titre: "Attention", court: "En présence de salariés, les Cesu bénéficient à l'ensemble des salariés, selon les mêmes règles d'attribution." },
          { titre: "En savoir plus", court: "cesu.urssaf.fr",
            detail: "https://www.cesu.urssaf.fr/info/accueil/cesu-prefinance.html" }
        ]
      },
      {
        cle: "prevoyance",
        titre: "Prévoyance du dirigeant",
        sous: "Arrêt, invalidité, décès",
        icone: "securite",
        mots: "prevoyance arret de travail maladie accident invalidite deces capital rente assurance madelin protection foyer",
        accroche: "Maintenir votre revenu et protéger votre foyer en cas de coup dur.",
        mail: {
          titre: "Prévoyance individuelle du dirigeant : sécuriser votre revenu en cas de coup dur",
          accroche: "Votre niveau de protection personnelle en cas d'arrêt de travail, d'invalidité ou de décès mérite une attention particulière. En tant qu'indépendant ou dirigeant, les régimes obligatoires offrent souvent une couverture limitée, avec des délais de carence et des prestations plafonnées.",
          conclusion: "Revenez vers nous avant toute mise en place : nous pourrons cartographier votre protection actuelle et définir un niveau de garanties cohérent avec vos revenus, vos charges et votre situation familiale."
        },
        rubriques: [
          { titre: "Objectif", court: "Maintenir un revenu et protéger votre foyer si un accident ou une maladie vous empêche de travailler." },
          { titre: "Les trois risques", court: "Arrêt de travail, invalidité, décès.",
            liste: [
              "arrêt de travail : les indemnités du régime obligatoire sont souvent insuffisantes face aux charges personnelles et aux dépenses courantes ;",
              "invalidité : le risque principal est la durée, avec une perte durable de capacité de gains ;",
              "décès : éviter la fragilisation financière du foyer, voire de l'entreprise, par le versement d'un capital ou d'une rente."
            ] },
          { titre: "Fiscalité", court: "Selon le statut, certaines cotisations sont déductibles, sous conditions ; la sécurisation passe avant.",
            detail: "Selon votre statut, certaines cotisations peuvent être déductibles, dans des limites et sous conditions. L'intérêt principal reste la sécurisation : l'optimisation fiscale ne vient qu'en second." },
          { titre: "Pourquoi pour un dirigeant", court: "Votre revenu dépend de votre capacité à travailler ; les charges, elles, continuent.",
            liste: [
              "vos revenus dépendent de votre capacité à travailler : un accident peut interrompre brutalement l'activité ;",
              "les charges, elles, continuent : loyer, crédits, dépenses familiales, scolarité ;",
              "la trésorerie de l'entreprise n'a pas vocation à remplacer durablement un revenu personnel, et elle peut être déjà mobilisée pour l'exploitation."
            ] },
          { titre: "Le diagnostic avant la solution", court: "Revenu à protéger, prestations existantes, charges fixes, scénarios, personnes à charge.",
            detail: "Avant de choisir un contrat, le bon réflexe est d'établir une vue d'ensemble :",
            liste: [
              "quel revenu net faut-il protéger ?",
              "quelles prestations sont déjà prévues par vos régimes obligatoires ?",
              "quelles charges fixes sont incontournables, personnelles et, si besoin, liées à l'entreprise ?",
              "quels scénarios couvrir : 30 jours d'arrêt, 6 mois, 2 ans, invalidité, décès ?",
              "qui dépend financièrement de vous ?"
            ],
            apres: "Cette approche évite d'être sous-couvert, ou au contraire de payer une couverture mal calibrée." }
        ]
      },
      {
        cle: "indemnites-kilometriques",
        titre: "Indemnités kilométriques",
        sous: "Véhicule personnel",
        // Phosphor Car, graisse Fill.
        trace: "M240,112H229.2L201.42,49.5A16,16,0,0,0,186.8,40H69.2a16,16,0,0,0-14.62,9.5L26.8,112H16a8,8,0,0,0,0,16h8v80a16,16,0,0,0,16,16H64a16,16,0,0,0,16-16V192h96v16a16,16,0,0,0,16,16h24a16,16,0,0,0,16-16V128h8a8,8,0,0,0,0-16ZM80,160H64a8,8,0,0,1,0-16H80a8,8,0,0,1,0,16Zm112,0H176a8,8,0,0,1,0-16h16a8,8,0,0,1,0,16ZM44.31,112,69.2,56H186.8l24.89,56Z",
        accroche: "0,636 € par km pour une 5 CV : vos trajets professionnels remboursés sans charges.",
        mots: "indemnites kilometriques ik bareme kilometrique vehicule personnel voiture deplacements frais professionnels releve trajets electrique majoration 20 boss cgi 83",
        mail: {
          titre: "Indemnités kilométriques du dirigeant",
          accroche: "Vous utilisez votre véhicule personnel pour des déplacements professionnels sans vous les faire rembourser par la société.",
          conclusion: "Transmettez-nous la carte grise de votre véhicule et le relevé de vos trajets : nous calculerons le montant à vous rembourser."
        },
        rubriques: [
          {
            titre: "Intérêt",
            court: "La société vous rembourse vos trajets professionnels. Ce remboursement n'est ni imposable ni soumis à cotisations.",
            detail: "La société vous rembourse les trajets professionnels faits avec votre véhicule personnel. Ce remboursement est déductible de son résultat. Pour vous, il n'est ni imposable ni soumis aux cotisations sociales, s'il suit le barème fiscal et s'il est justifié."
          },
          {
            titre: "Barème",
            court: "De 0,529 € (3 CV) à 0,697 € (7 CV et plus) par km jusqu'à 5 000 km. Barème inchangé depuis 2023.",
            detail: "Le montant suit le barème kilométrique fiscal, inchangé depuis 2023 et repris pour la déclaration de 2026. Jusqu'à 5 000 km par an, il va de 0,529 € par km (3 CV) à 0,697 € par km (7 CV et plus), soit 0,636 € pour une 5 CV. Au-delà, une formule dégressive s'applique. Le barème est majoré de 20 % pour un véhicule 100 % électrique."
          },
          {
            titre: "Conditions",
            court: "Véhicule à votre nom ou à celui de votre foyer, dont la société ne paie aucun frais ; trajets professionnels justifiés.",
            detail: "Les conditions sont les suivantes :",
            liste: [
              "véhicule à votre nom ou à celui d'un membre de votre foyer ;",
              "aucune prise en charge des frais de ce véhicule par la société (carburant, entretien, assurance) ;",
              "trajets professionnels réels : clients, fournisseurs, banque, chantiers ;",
              "trajet entre le domicile et le lieu de travail exclu, sauf cas particuliers."
            ]
          },
          {
            titre: "Mise en œuvre",
            court: "Un relevé des trajets (date, motif, lieu, km) et un état de remboursement mensuel ou trimestriel.",
            detail: "Pour chaque trajet, notez la date, le motif, le lieu et le nombre de kilomètres. Un état de remboursement, mensuel ou trimestriel, est établi à partir de ce relevé, avec la copie de la carte grise."
          },
          {
            titre: "Attention",
            court: "Sans relevé précis, les indemnités peuvent être requalifiées en rémunération, soumise aux cotisations et à l'impôt.",
            detail: "Faute de relevé précis, l'Urssaf ou l'administration fiscale peut requalifier les indemnités en rémunération, soumise aux cotisations sociales et à l'impôt. En entreprise individuelle, le barème remplace la déduction des frais réels du véhicule."
          }
        ],
        sources: [
          "Bercy infos, barème kilométrique : https://www.economie.gouv.fr/particuliers/bareme-kilometrique",
          "Service-public, Impôts 2026 (barème non revalorisé) : https://www.service-public.gouv.fr/particuliers/actualites/A14686",
          "BOSS, Frais professionnels, indemnités kilométriques : https://boss.gouv.fr",
          "CGI, art. 83, 3° (barème forfaitaire)"
        ]
      },
      {
        cle: "epargne-salariale",
        titre: "PEE et PER collectif",
        sous: "Abondement de l'entreprise",
        icone: "calendrier",
        accroche: "Jusqu'à 11 736 € par an versés par l'entreprise sur votre épargne, sans impôt.",
        mots: "pee plan epargne entreprise percol pereco per collectif perco abondement epargne salariale dirigeant 8 pass 16 pass 3844 7689 forfait social csg crds blocage 5 ans deblocage anticipe l3332-11",
        mail: {
          titre: "Plan d'épargne entreprise et PER collectif",
          accroche: "Vous n'avez pas encore profité de l'épargne salariale, qui permet à la société de compléter votre épargne et votre retraite dans un cadre fiscal favorable.",
          conclusion: "Si vous souhaitez la mettre en place, nous vous accompagnerons dans le choix du gestionnaire et la rédaction des règlements."
        },
        rubriques: [
          {
            titre: "Intérêt",
            court: "Pour chaque euro que vous versez, l'entreprise peut ajouter jusqu'à 3 €. Cet abondement est déductible pour elle.",
            detail: "Vous versez une partie de vos revenus sur le plan d'épargne entreprise (PEE) ou le plan d'épargne retraite collectif (PER collectif), et l'entreprise complète ce versement par un abondement, jusqu'à trois fois votre versement. L'abondement est déductible du résultat de l'entreprise."
          },
          {
            titre: "Plafonds 2027",
            court: "PEE : 8 % du PASS, soit 3 912 €. PER collectif : 16 % du PASS, soit 7 824 €. Les deux se cumulent.",
            detail: "L'abondement est limité, par an et par bénéficiaire, à :",
            liste: [
              "3 912 € sur le PEE (8 % du plafond de la sécurité sociale ; 3 844,80 € en 2026) ;",
              "7 824 € sur le PER collectif (16 % du plafond ; 7 689,60 € en 2026)."
            ],
            apres: "Les deux plafonds se cumulent. Vos propres versements sur le PEE sont limités à 25 % de votre rémunération annuelle."
          },
          {
            titre: "Fiscalité",
            court: "Abondement exonéré d'impôt et de cotisations, hors CSG-CRDS de 9,7 %. Pas de forfait social sous 50 salariés.",
            detail: "L'abondement est exonéré d'impôt sur le revenu et de cotisations sociales. Seule la CSG-CRDS de 9,7 % est due. L'entreprise de moins de 50 salariés ne paie pas de forfait social. À la sortie, seuls les gains supportent les prélèvements sociaux. Depuis le 1er janvier 2026, les versements sur le PER collectif faits à partir de 70 ans ne bénéficient plus de l'exonération d'impôt."
          },
          {
            titre: "Conditions",
            court: "Entreprise de 1 à 249 salariés ; plans ouverts à tous les salariés ; un PEE doit exister pour ouvrir un PER collectif.",
            detail: "Le dirigeant peut adhérer dans les entreprises qui emploient au moins un salarié et moins de 250. Les plans sont ouverts à tous les salariés ayant au plus trois mois d'ancienneté, et l'abondement suit des règles identiques pour tous. Le PER collectif ne peut être ouvert que si un PEE existe déjà."
          },
          {
            titre: "Disponibilité",
            court: "PEE bloqué 5 ans, PER collectif jusqu'à la retraite, sauf déblocages anticipés (résidence principale, mariage…).",
            detail: "Les sommes du PEE sont bloquées cinq ans, celles du PER collectif jusqu'à la retraite, sauf cas de déblocage anticipé prévus par la loi :",
            liste: [
              "achat de la résidence principale (PEE et PER collectif) ;",
              "mariage, Pacs, naissance d'un troisième enfant, divorce (PEE) ;",
              "création ou reprise d'une entreprise (PEE) ;",
              "invalidité, décès du conjoint, surendettement (PEE et PER collectif)."
            ]
          }
        ],
        sources: [
          "Code du travail, art. L. 3332-2 (dirigeants bénéficiaires) et L. 3332-11 (abondement) : https://www.legifrance.gouv.fr",
          "Code du travail, art. R. 3332-8 et R. 3334-1-2 (plafonds de 8 % et 16 % du PASS)",
          "Code monétaire et financier, art. L. 224-13 et suivants (PER collectif)",
          "Bercy infos, épargne salariale : https://www.economie.gouv.fr/particuliers/salaries-tout-ce-que-vous-devez-savoir-sur-lepargne-salariale",
          "PASS 2027 : 48 900 € (arrêté du 18 novembre 2026) ; PASS 2026 : 48 060 €",
          "BOFiP, ACTU-2026-00106 (loi de finances pour 2026, art. 9, versements après 70 ans) : https://bofip.impots.gouv.fr/bofip/15111-PGP.html/ACTU-2026-00106"
        ]
      },
      {
        cle: "interessement",
        titre: "Intéressement",
        sous: "Partage des résultats",
        icone: "activite",
        accroche: "Une prime liée aux résultats, sans cotisations ni forfait social sous 250 salariés.",
        mots: "interessement accord interessement prime resultats performance epargne salariale dirigeant 75 pass 36045 forfait social exoneration pee teleaccords l3312-3",
        mail: {
          titre: "Accord d'intéressement",
          accroche: "Vous n'avez pas encore mis en place d'accord d'intéressement, qui permet de vous verser, ainsi qu'à vos salariés, une prime liée aux résultats de l'entreprise.",
          conclusion: "Pour un exercice civil, l'accord doit être signé avant le 30 juin : prévenez-nous dès que possible."
        },
        rubriques: [
          {
            titre: "Intérêt",
            court: "Une prime calculée sur les résultats, déductible pour l'entreprise, sans cotisations sociales hors CSG-CRDS.",
            detail: "L'intéressement verse une prime calculée sur les résultats ou les performances de l'entreprise. Elle est déductible du résultat. Elle n'est pas soumise aux cotisations sociales, seulement à la CSG-CRDS de 9,7 %, et l'entreprise de moins de 250 salariés ne paie pas de forfait social."
          },
          {
            titre: "Fiscalité",
            court: "Prime imposable si vous la percevez ; exonérée d'impôt si vous la placez sur un PEE ou un PER collectif.",
            detail: "Si vous percevez la prime, elle est soumise à l'impôt sur le revenu. Si vous la placez sur un PEE ou un PER collectif dans les 15 jours qui suivent l'information sur son montant, elle en est exonérée, dans la limite de 75 % du plafond de la sécurité sociale."
          },
          {
            titre: "Plafonds 2027",
            court: "75 % du PASS par bénéficiaire, soit 36 675 € ; au total, 20 % des salaires et rémunérations versés.",
            detail: "La prime est limitée à 75 % du plafond annuel de la sécurité sociale par bénéficiaire, soit 36 675 € en 2027 (36 045 € en 2026). Le total distribué ne peut dépasser 20 % des salaires bruts et des rémunérations des dirigeants bénéficiaires."
          },
          {
            titre: "Conditions",
            court: "Entreprise de 1 à 249 salariés ; accord écrit et déposé, signé avant la moitié de la période de calcul.",
            detail: "Les conditions sont les suivantes :",
            liste: [
              "entreprise employant au moins un salarié et moins de 250 ;",
              "exclu si le seul salarié est aussi le dirigeant ;",
              "accord écrit, conclu pour 1 à 5 ans et déposé sur la plateforme TéléAccords ;",
              "signature avant la moitié de la période de calcul, soit avant le 30 juin pour un exercice civil."
            ]
          },
          {
            titre: "Attention",
            court: "La prime ne doit être ni garantie à l'avance ni substituée à un salaire existant, sous peine de perdre les exonérations.",
            detail: "Une prime garantie, ou qui remplace un salaire existant, peut être requalifiée en rémunération et perdre ses exonérations. La formule doit rester aléatoire et s'appliquer à tous les bénéficiaires."
          }
        ],
        sources: [
          "Code du travail, art. L. 3312-3 (dirigeants bénéficiaires ; exclusion du salarié unique dirigeant) : https://code.travail.gouv.fr/code-du-travail/l3312-3",
          "Code du travail, art. L. 3314-8 (plafonds collectif et individuel) et L. 3315-2 (exonération en cas de placement)",
          "Ministère du Travail, fiche intéressement : https://travail-emploi.gouv.fr",
          "PASS 2027 : 48 900 € (arrêté du 18 novembre 2026) ; PASS 2026 : 48 060 €"
        ]
      },
      {
        cle: "telephone-informatique",
        titre: "Téléphone et informatique",
        sous: "Équipements professionnels",
        icone: "bureaux",
        accroche: "Téléphone, ordinateur, abonnements : payés par l'entreprise, sans avantage en nature.",
        mots: "telephone portable smartphone ordinateur tablette informatique abonnement internet forfait ntic avantage en nature usage prive raisonnable petit materiel 500 euros ht amortissement",
        mail: {
          titre: "Téléphone, ordinateur et abonnements",
          accroche: "Vous payez encore à titre personnel votre téléphone, votre ordinateur ou vos abonnements, alors que vous les utilisez pour l'entreprise.",
          conclusion: "Transmettez-nous la liste de vos équipements et abonnements : nous vous dirons ce qui peut être transféré à l'entreprise."
        },
        rubriques: [
          {
            titre: "Intérêt",
            court: "L'entreprise paie et déduit le matériel et les abonnements que vous utilisez pour votre activité ; la TVA est récupérable.",
            detail: "L'entreprise achète ou loue le téléphone, l'ordinateur ou la tablette, et prend en charge les abonnements (téléphone, internet, logiciels). Ces dépenses sont déductibles de son résultat et la TVA est récupérable."
          },
          {
            titre: "Usage privé",
            court: "Un usage privé raisonnable pour la vie courante n'est pas un avantage en nature.",
            detail: "L'usage privé raisonnable de ces outils, pour la vie courante et familiale, n'est pas considéré comme un avantage en nature. Au-delà, l'avantage est évalué sur les dépenses réelles ou, au choix, à 10 % du coût d'achat ou de l'abonnement."
          },
          {
            titre: "Petit matériel",
            court: "Matériel de moins de 500 € HT : déductible l'année de l'achat, sans amortissement.",
            detail: "Le matériel et le mobilier de bureau d'une valeur unitaire inférieure à 500 € HT peuvent être passés en charges l'année de l'achat. Au-delà, l'ordinateur s'amortit en général sur trois ans."
          },
          {
            titre: "En entreprise individuelle",
            court: "Seule la part professionnelle est déductible si l'abonnement ou le matériel sert aussi au foyer.",
            detail: "En entreprise individuelle, la dépense est déductible pour sa part professionnelle. Si le téléphone ou la connexion internet sert aussi au foyer, seule la quote-part professionnelle est déduite."
          },
          {
            titre: "Attention",
            court: "Facture et contrat au nom de l'entreprise ; le matériel reste sa propriété et se cède à sa valeur réelle.",
            detail: "La facture et le contrat d'abonnement doivent être au nom de l'entreprise. Le matériel reste sa propriété : s'il vous est cédé plus tard, la cession doit se faire à sa valeur réelle."
          }
        ],
        sources: [
          "BOSS, Avantages en nature, outils issus des nouvelles technologies : https://boss.gouv.fr",
          "BOFiP, BOI-BIC-CHG-20-30-10 (petit matériel de moins de 500 € HT)",
          "CGI, art. 39, 1 (charges déductibles)"
        ]
      }
    ]
  },
  {
    cle: "fiscalite",
    nom: "Fiscalité",
    maj: "Règles 2026",
    cartes: [
      {
        cle: "frais-de-repas",
        pour: "ei",
        titre: "Frais de repas",
        sous: "Entrepreneur individuel",
        icone: "commerce",
        accroche: "Jusqu'à 15,90 € déductibles par repas pris sur votre lieu de travail en 2026, 16,20 € en 2027.",
        mots: "frais de repas repas sur le lieu de travail valeur repas foyer 5 50 21 40 5 60 21 80 bic bnc reel entrepreneur individuel ei deduction frais supplementaires repas affaires bofip",
        mail: {
          titre: "Frais de repas sur le lieu de travail",
          accroche: "Vous ne déduisez pas encore vos frais de repas pris sur votre lieu de travail, alors que votre activité vous empêche de rentrer déjeuner chez vous.",
          conclusion: "Conservez vos notes de restaurant et indiquez-nous les jours concernés : nous intégrerons la déduction dans vos comptes."
        },
        rubriques: [
          {
            titre: "Intérêt",
            court: "La part du repas qui dépasse le coût d'un repas pris chez vous est déductible de votre bénéfice imposable.",
            detail: "Lorsque la distance ou vos horaires vous empêchent de déjeuner chez vous, la dépense supplémentaire liée au repas pris sur votre lieu de travail est déductible de votre bénéfice. Elle réduit l'impôt et les cotisations sociales."
          },
          {
            titre: "Montants 2026 et 2027",
            court: "2026 : repas au foyer 5,50 €, plafond 21,40 €, déduction maximale 15,90 €. 2027 : 5,60 €, 21,80 € et 16,20 €, sous réserve du BOFiP.",
            detail: "Pour 2026, la valeur d'un repas pris au foyer est fixée à 5,50 € TTC. La dépense au-delà de 21,40 € TTC est jugée excessive. Vous déduisez donc la dépense réelle diminuée de 5,50 €, dans la limite de 15,90 € par repas. Pour 2027, ces montants passent à 5,60 € et 21,80 €, soit 16,20 € par repas au plus, sous réserve de leur reprise par l'administration fiscale."
          },
          {
            titre: "Conditions",
            court: "Activité au réel (BIC ou BNC), distance ou horaires qui empêchent le retour, justificatif pour chaque repas.",
            detail: "Les conditions sont les suivantes :",
            liste: [
              "imposition au régime réel, en BIC ou en BNC (le micro-entrepreneur est exclu) ;",
              "distance ou horaires qui empêchent de rentrer déjeuner ;",
              "note ou facture pour chaque repas."
            ]
          },
          {
            titre: "Repas d'affaires",
            court: "Le repas avec un client ou un fournisseur est déductible en totalité, s'il est justifié (invités, objet).",
            detail: "Le repas pris avec un client, un fournisseur ou un partenaire n'entre pas dans ce calcul. Il est déductible en totalité s'il est engagé dans l'intérêt de l'activité et justifié : facture, nom des invités, objet."
          },
          {
            titre: "En société",
            court: "Le dirigeant de société ne déduit pas ses repas quotidiens : seuls les déplacements et repas d'affaires sont pris en charge."
          }
        ],
        sources: [
          "BOFiP, BOI-BNC-BASE-40-60-60 (montants 2026, mise à jour du 18 février 2026) : https://bofip.impots.gouv.fr/doctrine/pgp/4628-PGP",
          "Urssaf, avantage en nature nourriture (5,60 €) et indemnité de repas au restaurant (21,80 €) au 1er janvier 2027 : montants que le BOFiP reprend chaque année, mise à jour 2027 à paraître",
          "BOFiP, ACTU-2026-00008 (mise à jour 2026, applicable aussi aux BIC) : https://bofip.impots.gouv.fr/bofip/14932-PGP.html/ACTU-2026-00008",
          "Service-public, un professionnel peut-il déduire ses frais de repas ? : https://entreprendre.service-public.gouv.fr/vosdroits/F31212"
        ]
      },
      {
        cle: "bureau-a-domicile",
        titre: "Bureau à domicile",
        sous: "Loyer ou quote-part",
        icone: "maison",
        accroche: "Une pièce de votre logement sert de bureau : une part des charges devient déductible.",
        mots: "bureau a domicile local professionnel domicile loyer bail societe dirigeant quote part surface charges electricite chauffage revenus fonciers micro foncier 15000 convention reglementee",
        mail: {
          titre: "Bureau à domicile",
          accroche: "Vous travaillez depuis une pièce de votre logement sans que cette occupation soit prise en compte dans vos comptes.",
          conclusion: "Indiquez-nous la surface du bureau, celle du logement et si vous êtes propriétaire ou locataire : nous vous proposerons la formule adaptée."
        },
        rubriques: [
          {
            titre: "Intérêt",
            court: "La part professionnelle du logement (loyer, énergie, assurance, taxe) devient une charge de l'entreprise.",
            detail: "La part de votre logement utilisée pour l'activité est une charge de l'entreprise : loyer ou intérêts d'emprunt, électricité, chauffage, assurance, taxe foncière. Elle réduit le résultat imposable."
          },
          {
            titre: "Calcul",
            court: "Au prorata de la surface : un bureau de 12 m² dans un logement de 100 m² représente 12 % des charges.",
            detail: "La part déductible se calcule au prorata de la surface réservée au bureau : un bureau de 12 m² dans un logement de 100 m² représente 12 % des charges. La pièce doit servir à l'activité de façon réelle et régulière."
          },
          {
            titre: "En entreprise individuelle",
            court: "Vous déduisez directement la quote-part des charges du logement, sur justificatifs.",
            detail: "Vous déduisez directement de votre bénéfice la quote-part des charges du logement, sur justificatifs : quittances, factures d'énergie, avis de taxe foncière."
          },
          {
            titre: "En société",
            court: "Propriétaire : bail écrit avec la société, loyer déductible pour elle, revenu foncier pour vous. Locataire : remboursement des frais.",
            detail: "Si vous êtes propriétaire, la société peut vous louer le bureau par un bail écrit, à un loyer conforme au marché. Le loyer est déductible pour la société. Pour vous, c'est un revenu foncier, soumis à l'impôt et aux prélèvements sociaux, sans cotisations sociales. Sous 15 000 € de loyers par an, le micro-foncier applique un abattement de 30 %. Si vous êtes locataire, la société peut vous rembourser la quote-part des charges sur justificatifs."
          },
          {
            titre: "Attention",
            court: "Loyer au prix du marché, bail approuvé par les associés, effet possible sur la plus-value de la résidence principale.",
            detail: "Plusieurs points sont à vérifier :",
            liste: [
              "un loyer supérieur au marché peut être requalifié en rémunération ;",
              "le bail entre la société et son dirigeant relève des conventions réglementées, soumises aux associés ;",
              "la partie louée peut perdre l'exonération de plus-value de la résidence principale lors de la vente ;",
              "un bail d'habitation peut interdire l'usage professionnel, si vous êtes locataire."
            ]
          }
        ],
        sources: [
          "CGI, art. 32 (micro-foncier, seuil de 15 000 €, abattement de 30 %) : https://www.legifrance.gouv.fr",
          "CGI, art. 39 (charges déductibles) et art. 150 U, II, 1° (résidence principale)",
          "Code de commerce, art. L. 223-19 (SARL) et L. 227-10 (SAS), conventions réglementées",
          "Service-public, revenus du dirigeant d'une société : https://entreprendre.service-public.gouv.fr/vosdroits/F36065"
        ]
      },
      {
        cle: "holding-mere-fille",
        pour: "is",
        titre: "Holding",
        sous: "Régime mère-fille",
        icone: "lien",
        accroche: "Faire remonter vos dividendes dans une holding, imposés sur 5 % de leur montant.",
        mots: "holding societe mere fille regime mere fille dividendes quote part frais et charges 5 145 216 cgi integration fiscale 223 a remontee dividendes reinvestissement taxe holdings patrimoniales 235 ter c",
        mail: {
          titre: "Holding et régime mère-fille",
          accroche: "Vous percevez les dividendes de votre société en direct : une société holding permettrait de les faire remonter avec une imposition réduite, pour les réinvestir.",
          conclusion: "Indiquez-nous vos projets de réinvestissement : nous chiffrerons l'intérêt d'une holding avant tout apport ou achat de titres."
        },
        rubriques: [
          {
            titre: "Intérêt",
            court: "Les dividendes reçus par la holding sont exonérés d'impôt sur les sociétés, sauf une quote-part de 5 %.",
            detail: "Les dividendes versés par votre société à une holding qui en détient au moins 5 % sont exonérés d'impôt sur les sociétés, sauf une quote-part de frais et charges égale à 5 % de leur montant. Au taux de 25 %, l'impôt ressort à environ 1,25 % du dividende, contre 31,4 % de prélèvement forfaitaire unique en 2026 pour un dividende perçu en direct."
          },
          {
            titre: "Conditions",
            court: "Holding à l'IS, au moins 5 % du capital de la filiale, titres conservés au moins 2 ans.",
            detail: "Le régime mère-fille suppose :",
            liste: [
              "une holding soumise à l'impôt sur les sociétés ;",
              "une participation d'au moins 5 % du capital de la filiale ;",
              "des titres conservés au moins deux ans : à défaut, l'impôt économisé est dû avec l'intérêt de retard ;",
              "des titres détenus en pleine propriété ou en nue-propriété."
            ]
          },
          {
            titre: "Usages",
            court: "Réinvestir : achat d'une autre société, rachat de parts d'un associé, locaux, placements.",
            detail: "Les sommes remontées restent dans la holding. Elles servent à réinvestir : achat d'une autre société, rachat des parts d'un associé, acquisition de locaux, placements. Elles ne sont imposées entre vos mains que si la holding vous les distribue."
          },
          {
            titre: "Aller plus loin",
            court: "À 95 % de détention, l'intégration fiscale ramène la quote-part à 1 % et compense bénéfices et déficits.",
            detail: "Si la holding détient au moins 95 % de la filiale, l'intégration fiscale permet de compenser les bénéfices et les déficits du groupe ; la quote-part sur les dividendes est alors ramenée à 1 %."
          },
          {
            titre: "Attention",
            court: "La holding a un coût (création, comptes, juridique) et doit répondre à un vrai projet, pas au seul gain fiscal.",
            detail: "La holding a un coût : création, comptabilité, comptes annuels, secrétariat juridique. Une structure sans autre motif que fiscal peut être remise en cause pour abus de droit. Elle se justifie par un projet de réinvestissement ou de transmission. Depuis la loi de finances pour 2026, une holding patrimoniale détenant au moins 5 millions d'euros d'actifs peut aussi être taxée à 20 % sur ses actifs non professionnels (yacht, bijoux, objets de collection…)."
          }
        ],
        sources: [
          "CGI, art. 145 et 216 : https://www.legifrance.gouv.fr",
          "BOFiP, BOI-IS-BASE-10-10-10 (conditions du régime mère-fille) : https://bofip.impots.gouv.fr/bofip/1924-PGP.html",
          "BOFiP, BOI-IS-BASE-10-10-20 (quote-part de frais et charges) : https://bofip.impots.gouv.fr/bofip/1926-PGP.html",
          "CGI, art. 223 A et 223 B (intégration fiscale)",
          "Loi n° 2026-103 du 19 février 2026 de finances pour 2026, art. 7 ; CGI, art. 235 ter C (taxe sur les actifs non professionnels des holdings patrimoniales)"
        ]
      },
      {
        cle: "mecenat",
        titre: "Mécénat",
        sous: "Dons de l'entreprise",
        icone: "valide",
        accroche: "60 % des dons de l'entreprise déduits de son impôt, jusqu'à 20 000 € ou 5 ‰ du CA.",
        mots: "mecenat don dons association fondation interet general reduction impot 60 238 bis 2069 rci recu fiscal sponsoring parrainage club local",
        mail: {
          titre: "Mécénat d'entreprise",
          accroche: "Vous soutenez une association ou une cause locale : faits par l'entreprise, ces dons ouvrent droit à une réduction d'impôt de 60 %.",
          conclusion: "Transmettez-nous chaque année les reçus fiscaux des organismes aidés, pour que la réduction soit portée sur la déclaration de résultat."
        },
        rubriques: [
          {
            titre: "Intérêt",
            court: "Réduction d'impôt de 60 % du don, imputée sur l'impôt sur les sociétés ou sur le revenu.",
            detail: "Les dons faits par l'entreprise à des organismes d'intérêt général ouvrent droit à une réduction d'impôt de 60 % de leur montant (40 % pour la part qui dépasse 2 millions d'euros). Elle s'impute sur l'impôt sur les sociétés ou sur l'impôt sur le revenu, selon le régime de l'entreprise."
          },
          {
            titre: "Plafond",
            court: "Dons retenus jusqu'à 20 000 € ou 5 ‰ du chiffre d'affaires HT, si ce montant est plus élevé ; excédent reportable 5 ans.",
            detail: "Les dons sont retenus dans la limite de 20 000 € ou de 5 ‰ du chiffre d'affaires hors taxes, la plus élevée des deux limites étant retenue. L'excédent est reportable sur les cinq exercices suivants."
          },
          {
            titre: "Organismes éligibles",
            court: "Associations et fondations d'intérêt général : culture, sport amateur, social, humanitaire, environnement…",
            detail: "Les principaux bénéficiaires éligibles sont :",
            liste: [
              "les associations et fondations d'intérêt général (philanthropique, éducatif, social, humanitaire, sportif, culturel, environnemental) ;",
              "les fondations et associations reconnues d'utilité publique ;",
              "les établissements d'enseignement supérieur ou artistique d'intérêt général ;",
              "les organismes dont l'activité principale est la diffusion du spectacle vivant."
            ]
          },
          {
            titre: "Mise en œuvre",
            court: "Reçu fiscal de l'organisme, puis réduction calculée sur l'imprimé n° 2069-RCI, déposé avec le résultat.",
            detail: "La réduction se calcule sur l'imprimé n° 2069-RCI, déposé avec la déclaration de résultat. Il faut conserver le reçu fiscal délivré par l'organisme. À partir du 1er janvier 2027, la déclaration spécifique exigée au-delà de 10 000 € de dons est supprimée : l'information passe dans le rapport de gestion."
          },
          {
            titre: "Attention",
            court: "Contreparties faibles uniquement : au-delà, c'est du parrainage, déductible comme une charge, sans réduction d'impôt.",
            detail: "Les contreparties accordées à l'entreprise (mention du nom, invitations) doivent rester nettement disproportionnées par rapport au don. Sinon, l'opération relève du parrainage : la dépense est une charge déductible, sans réduction d'impôt."
          }
        ],
        sources: [
          "CGI, art. 238 bis : https://www.legifrance.gouv.fr",
          "Bercy infos, mécénat d'entreprise : https://www.economie.gouv.fr/entreprises/gerer-sa-fiscalite-et-ses-impots/limpot-sur-les-benefices-ir-et/mecenat-donnez-des-oeuvres-dinteret-general-et-obtenez-une-reduction",
          "BOFiP, BOI-BIC-RICI-20-30-20 (détermination de la réduction d'impôt) : https://bofip.impots.gouv.fr/bofip/6495-PGP.html",
          "impots.gouv.fr, brochure pratique IR 2026, n° 297 (mécénat des entreprises) : https://www.impots.gouv.fr/www2/fichiers/documentation/brochure/ir_2026/pdf_som/15-RICI_2042CPRO_297a304.pdf"
        ]
      },
      {
        cle: "oeuvres-art",
        titre: "Œuvres d'art",
        sous: "Artistes vivants",
        // Phosphor Images, graisse Fill (même icône que « Kit de communication » dans le menu).
        trace: "M216,40H72A16,16,0,0,0,56,56V72H40A16,16,0,0,0,24,88V200a16,16,0,0,0,16,16H184a16,16,0,0,0,16-16V184h16a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40ZM172,72a12,12,0,1,1-12,12A12,12,0,0,1,172,72Zm12,128H40V88H56v80a16,16,0,0,0,16,16H184Zm32-32H72V120.69l30.34-30.35a8,8,0,0,1,11.32,0L163.31,140,189,114.34a8,8,0,0,1,11.31,0L216,130.07V168Z",
        accroche: "Le prix d'une œuvre d'artiste vivant déduit du résultat en 5 ans, si elle est exposée.",
        mots: "oeuvres d art artiste vivant tableau sculpture photographie achat oeuvre originale instruments de musique 238 bis ab deduction reserve speciale exposition public salaries 2028",
        mail: {
          titre: "Achat d'œuvres d'artistes vivants",
          accroche: "Vous envisagez de décorer vos locaux, ou d'y exposer une œuvre : achetée par l'entreprise à un artiste vivant, elle peut être déduite de son résultat.",
          conclusion: "Avant tout achat, transmettez-nous le devis et le lieu d'exposition prévu : nous vérifierons les conditions et le montant déductible chaque année."
        },
        rubriques: [
          {
            titre: "Intérêt",
            court: "Le prix d'achat est déduit du résultat imposable par cinquièmes, sur l'exercice d'achat et les quatre suivants.",
            detail: "L'entreprise qui achète une œuvre originale d'un artiste vivant déduit son prix de son résultat imposable, par fractions égales, sur l'exercice d'achat et les quatre exercices suivants. L'œuvre reste dans son patrimoine. Il s'agit d'une déduction du résultat, et non d'une réduction d'impôt comme pour le mécénat."
          },
          {
            titre: "Plafond",
            court: "Chaque année : 20 000 € ou 5 ‰ du chiffre d'affaires si c'est plus, moins les dons déjà déduits au titre du mécénat.",
            detail: "La déduction de chaque année est limitée à 20 000 €, ou à 5 ‰ du chiffre d'affaires si ce montant est plus élevé, diminué des dons faits au titre du mécénat. La part qui dépasse cette limite est définitivement perdue : elle ne se reporte pas."
          },
          {
            titre: "Conditions",
            court: "Œuvre originale, artiste vivant à l'achat, inscrite à l'actif, exposée gratuitement au public ou aux salariés pendant 5 ans.",
            detail: "Les conditions sont les suivantes :",
            liste: [
              "œuvre originale d'un artiste vivant au moment de l'achat (tableau, sculpture, photographie d'art…), ou instrument de musique prêté gratuitement aux artistes-interprètes qui le demandent ;",
              "inscription à un compte d'immobilisation ;",
              "exposition gratuite dans un lieu accessible au public ou aux salariés, pendant l'exercice d'achat et les quatre suivants, avec une information du public sur ce lieu ;",
              "pour une société, somme égale à la déduction inscrite dans une réserve spéciale au passif du bilan ;",
              "achat réalisé avant le 31 décembre 2028."
            ]
          },
          {
            titre: "Qui peut en profiter",
            court: "Les sociétés à l'impôt sur les sociétés et les sociétés de personnes. Les entreprises imposées en BNC en sont exclues.",
            detail: "Le dispositif vise les sociétés soumises à l'impôt sur les sociétés et les sociétés de personnes. Les entreprises imposées à l'impôt sur le revenu dans la catégorie des bénéfices non commerciaux (professions libérales en nom propre) en sont exclues."
          },
          {
            titre: "Attention",
            court: "Exposée dans votre bureau ou chez vous, l'œuvre n'y ouvre pas droit. Vente ou retrait de l'exposition : déductions reprises.",
            detail: "Un bureau personnel, le domicile ou un lieu réservé aux seuls clients ne remplissent pas la condition d'exposition. Si l'œuvre est vendue, n'est plus exposée ou si la réserve spéciale est utilisée, les sommes déduites sont réintégrées au résultat imposable."
          }
        ],
        sources: [
          "BOFiP, BOI-BIC-CHG-70-10-20260415 (déduction des œuvres d'artistes vivants) : https://bofip.impots.gouv.fr/bofip/1801-PGP.html/identifiant=BOI-BIC-CHG-70-10-20260415",
          "CGI, art. 238 bis AB",
          "Loi n° 2026-103 du 19 février 2026 de finances pour 2026, art. 89 (prorogation jusqu'au 31 décembre 2028)"
        ]
      }
    ]
  },
  {
    cle: "patrimoine",
    nom: "Patrimoine",
    maj: "Règles 2026",
    cartes: [
      {
        cle: "per-individuel",
        titre: "PER individuel",
        sous: "Épargne retraite déductible",
        icone: "calendrier",
        accroche: "Jusqu'à 90 465 € déductibles en 2027 pour un TNS, 38 448 € pour un assimilé salarié.",
        mots: "per plan epargne retraite individuel perin madelin deduction revenu imposable 163 quatervicies 154 bis plafond epargne retraite 6nr 6rs 6os 6ns 6nt pass report 5 ans 70 ans",
        mail: {
          titre: "Plan d'épargne retraite (PER) individuel",
          accroche: "Vous n'avez pas encore utilisé votre plafond d'épargne retraite, qui permet de réduire dès cette année votre revenu imposable.",
          conclusion: "Nous pouvons calculer le versement utile avant le 31 décembre, au vu de votre taux marginal d'imposition et de vos plafonds disponibles."
        },
        rubriques: [
          {
            titre: "Intérêt",
            court: "Les versements se déduisent de votre revenu imposable : 300 € d'impôt en moins pour 1 000 € versés à 30 %.",
            detail: "Les versements volontaires sur un PER individuel se déduisent de votre revenu imposable, dans la limite d'un plafond. L'économie d'impôt est égale au montant versé multiplié par votre taux marginal d'imposition : 300 € pour 1 000 € versés dans la tranche à 30 %."
          },
          {
            titre: "Plafonds 2027",
            court: "Assimilé salarié : de 4 806 € à 38 448 €. TNS : de 4 890 € à 90 465 €, selon le bénéfice.",
            detail: "Le plafond dépend de votre statut :",
            liste: [
              "assimilé salarié (président de SAS, gérant minoritaire) : 10 % de vos revenus professionnels de 2026, au minimum 4 806 € et au maximum 38 448 € ;",
              "travailleur non salarié (gérant majoritaire, entrepreneur individuel) : 10 % du bénéfice dans la limite de 8 plafonds de la sécurité sociale, plus 15 % de la part comprise entre 1 et 8 plafonds, soit 90 465 € au plus et 4 890 € au moins."
            ]
          },
          {
            titre: "Report",
            court: "À partir des revenus de 2026, le plafond non utilisé se reporte sur cinq ans (trois auparavant) ; il figure sur votre avis d'impôt.",
            detail: "La loi de finances pour 2026 porte de trois à cinq ans la durée de report de la part non utilisée du plafond, à compter de l'imposition des revenus de 2026. Votre plafond disponible figure sur votre avis d'impôt, rubrique « plafond épargne retraite »."
          },
          {
            titre: "Sortie",
            court: "Épargne bloquée jusqu'à la retraite, sauf résidence principale ou accident de la vie ; sortie imposée.",
            detail: "L'épargne est bloquée jusqu'à la retraite. Un déblocage anticipé est possible pour l'achat de la résidence principale, ou en cas d'invalidité, de décès du conjoint, de surendettement, de fin des droits au chômage ou de liquidation judiciaire. À la sortie, le capital issu des versements déduits est soumis à l'impôt sur le revenu."
          },
          {
            titre: "Attention",
            court: "Depuis le 1er janvier 2026, les versements faits à partir de 70 ans ne sont plus déductibles."
          }
        ],
        sources: [
          "CGI, art. 163 quatervicies (assimilés salariés) et 154 bis-0 A (TNS) : https://www.legifrance.gouv.fr",
          "Loi n° 2026-103 du 19 février 2026 de finances pour 2026, art. 9 (versements après 70 ans) et art. 10 (report sur cinq ans) ; BOFiP ACTU-2026-00106 : https://bofip.impots.gouv.fr/bofip/15111-PGP.html/ACTU-2026-00106",
          "Service-public, PER : ce qui change en 2026 : https://www.service-public.gouv.fr/particuliers/actualites/A18841",
          "PASS 2027 : 48 900 € (arrêté du 18 novembre 2026) ; PASS 2026 : 48 060 €"
        ]
      },
      {
        cle: "depart-retraite-plus-value",
        titre: "Départ à la retraite",
        sous: "Abattement de 500 000 €",
        icone: "soleil",
        accroche: "500 000 € d'abattement sur la plus-value si vous vendez en partant à la retraite.",
        mots: "depart retraite dirigeant cession titres pme plus value abattement fixe 500000 150 0 d ter 2074 dir transmission vente societe is",
        mail: {
          titre: "Vente de votre société au départ à la retraite",
          accroche: "Votre départ à la retraite approche : la vente de vos titres peut bénéficier d'un abattement de 500 000 € sur la plus-value.",
          conclusion: "Le calendrier est décisif : parlons-en au moins deux ans avant la date prévue de votre retraite."
        },
        rubriques: [
          {
            titre: "Intérêt",
            court: "La plus-value est diminuée de 500 000 € pour l'impôt sur le revenu ; les prélèvements sociaux restent dus sur le tout.",
            detail: "La plus-value réalisée lors de la vente des titres d'une PME soumise à l'IS est diminuée d'un abattement fixe de 500 000 € pour le calcul de l'impôt sur le revenu. Les prélèvements sociaux restent dus sur la plus-value avant abattement. Le dispositif s'applique aux cessions réalisées jusqu'au 31 décembre 2031."
          },
          {
            titre: "Conditions du dirigeant",
            court: "Dirigeant depuis 5 ans, 25 % du capital, vente de tous les titres, départ à la retraite dans les 2 ans.",
            detail: "Le dirigeant qui vend doit :",
            liste: [
              "avoir exercé une fonction de direction pendant les cinq années précédant la vente, avec une rémunération normale représentant plus de la moitié de ses revenus professionnels ;",
              "avoir détenu au moins 25 % du capital ou des droits de vote pendant ces cinq années, seul ou avec sa famille ;",
              "vendre la totalité de ses titres, ou plus de 50 % des droits de vote ;",
              "cesser toute fonction dans la société et partir à la retraite dans les deux ans qui précèdent ou qui suivent la vente."
            ]
          },
          {
            titre: "Conditions de la société",
            court: "PME au sens européen, à l'IS, avec une activité opérationnelle ; titres détenus depuis au moins 1 an.",
            detail: "La société doit être une PME au sens européen, soumise à l'impôt sur les sociétés, et exercer une activité commerciale, industrielle, artisanale, libérale ou agricole. Les titres doivent être détenus depuis au moins un an."
          },
          {
            titre: "Attention",
            court: "Pas de cumul avec l'abattement pour durée de détention ; l'acheteur ne doit pas être une société que vous contrôlez.",
            detail: "Cet abattement ne se cumule pas avec l'abattement pour durée de détention. L'acheteur ne doit pas être une société que vous contrôlez, et vous ne devez pas détenir de droits dans la société qui achète pendant trois ans. Si une condition n'est plus remplie, l'abattement est remis en cause."
          },
          {
            titre: "Déclaration",
            court: "La plus-value et l'abattement se déclarent sur l'imprimé n° 2074-DIR, avec la déclaration de revenus."
          }
        ],
        sources: [
          "CGI, art. 150-0 D ter (version en vigueur depuis le 21 février 2026) : https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000051216284",
          "Loi n° 2025-127 du 14 février 2025 de finances pour 2025, art. 70 (prorogation jusqu'au 31 décembre 2031)",
          "impots.gouv.fr, dirigeant de société à l'IS qui cède ses parts pour partir à la retraite : https://www.impots.gouv.fr/professionnel/questions/dirigeant-de-societe-je-cede-mes-parts-pour-partir-en-retraite-puis-je",
          "BOFiP, BOI-RPPM-PVBMI-20-40 : https://bofip.impots.gouv.fr/bofip/11406-PGP.html"
        ]
      },
      {
        cle: "sci-murs",
        titre: "SCI pour les murs",
        sous: "Locaux de l'entreprise",
        icone: "appartement",
        accroche: "Vos locaux dans une SCI, loués à la société : un loyer pour vous, des murs à l'abri.",
        mots: "sci societe civile immobiliere murs locaux professionnels immobilier entreprise bail commercial 9 ans loyer marche ilc ilat triennale patrimoine transmission ir is l145",
        mail: {
          titre: "Société civile immobilière pour les locaux de l'entreprise",
          accroche: "Vous envisagez d'acheter les locaux de votre entreprise, ou votre société occupe déjà un local qui vous appartient : la structure de détention et le bail méritent d'être vérifiés.",
          conclusion: "Avant toute promesse d'achat, ou si aucun bail n'est signé, transmettez-nous les éléments : il est plus simple de décider avant l'acquisition qu'après."
        },
        rubriques: [
          {
            titre: "Intérêt",
            court: "Les murs restent hors de la société d'exploitation : ils échappent à ses difficultés et se transmettent à part.",
            detail: "Faire acheter les locaux par une société civile immobilière (SCI) dont vous êtes associé sépare l'immobilier de l'activité. En cas de difficultés de la société d'exploitation, les murs ne font pas partie de son patrimoine. La SCI permet aussi de transmettre l'immobilier à vos enfants par donation de parts, indépendamment de l'entreprise."
          },
          {
            titre: "Revenu complémentaire",
            court: "Le loyer, déductible pour la société, rembourse l'emprunt de la SCI puis vous procure un revenu, utile à la retraite."
          },
          {
            titre: "Fiscalité",
            court: "SCI à l'impôt sur le revenu (revenus fonciers) ou à l'IS (amortissement) : choix à faire à la création.",
            detail: "La SCI relève par défaut de l'impôt sur le revenu : chaque associé déclare sa part de revenus fonciers. Elle peut opter pour l'impôt sur les sociétés, avec amortissement de l'immeuble, mais la plus-value de cession est alors calculée sur la valeur nette comptable. L'option est en principe définitive et dépend de votre horizon de détention."
          },
          {
            titre: "Bail commercial",
            court: "Bail écrit d'au moins 9 ans, loyer au prix du marché, révisé selon l'ILC ou l'ILAT ; inventaire des charges obligatoire.",
            detail: "Le bail entre la SCI et la société justifie la déduction du loyer et protège la valeur de l'entreprise en cas de cession. Il doit comporter :",
            liste: [
              "une durée d'au moins neuf ans, avec faculté de congé du locataire tous les trois ans ;",
              "un loyer au prix du marché, révisé selon l'indice des loyers commerciaux (ILC) ou des activités tertiaires (ILAT) ;",
              "un inventaire des charges, impôts et taxes, avec leur répartition ;",
              "un état des lieux d'entrée et un état des travaux passés et prévus sur trois ans."
            ]
          },
          {
            titre: "Attention",
            court: "Loyer nul, minoré ou excessif : risque d'acte anormal de gestion. La SCI tient une comptabilité et des assemblées."
          }
        ],
        sources: [
          "Code civil, art. 1832 et 1845 à 1870-1 (sociétés civiles) : https://www.legifrance.gouv.fr",
          "CGI, art. 8 et 206, 3 (régime fiscal des sociétés civiles)",
          "Code de commerce, art. L. 145-4 (durée), L. 145-40-2 (inventaire des charges), R. 145-35 (charges non imputables)",
          "Service-public, bail commercial : https://entreprendre.service-public.gouv.fr/vosdroits/F23704"
        ]
      },
      {
        cle: "pacte-dutreil",
        titre: "Pacte Dutreil",
        sous: "Transmission de l'entreprise",
        // Phosphor File Text, graisse Fill.
        trace: "M213.66,82.34l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V88A8,8,0,0,0,213.66,82.34ZM160,176H96a8,8,0,0,1,0-16h64a8,8,0,0,1,0,16Zm0-32H96a8,8,0,0,1,0-16h64a8,8,0,0,1,0,16Zm-8-56V44l44,44Z",
        accroche: "Transmettre vos titres avec 75 % d'exonération de droits de donation ou de succession.",
        mots: "pacte dutreil transmission entreprise donation titres parts actions exoneration 75 787 b 787 c engagement collectif individuel 6 ans conservation fonction direction reduction 50 790 biens somptuaires",
        mail: {
          titre: "Pacte Dutreil : préparer la transmission de votre entreprise",
          accroche: "Vous envisagez de transmettre votre entreprise à vos enfants : le pacte Dutreil réduit fortement les droits de donation ou de succession, à condition de s'y prendre tôt.",
          conclusion: "Si une transmission est envisagée dans les années à venir, parlons-en dès maintenant : l'engagement collectif peut être signé bien avant la donation."
        },
        rubriques: [
          {
            titre: "Intérêt",
            court: "75 % de la valeur des titres est exonérée de droits ; les abattements familiaux s'appliquent sur les 25 % restants.",
            detail: "Les titres d'une société ayant une activité industrielle, commerciale, artisanale, agricole ou libérale, transmis par donation ou succession, sont exonérés de droits à hauteur de 75 % de leur valeur. Les droits sont calculés sur les 25 % restants, après les abattements habituels (100 000 € par parent et par enfant)."
          },
          {
            titre: "Réduction en plus",
            court: "Donation en pleine propriété par un donateur de moins de 70 ans : droits encore réduits de 50 %."
          },
          {
            titre: "Engagements",
            court: "Engagement collectif de 2 ans, puis engagement individuel de 6 ans depuis le 21 février 2026 (4 ans avant).",
            detail: "Le dispositif repose sur des engagements de conservation des titres :",
            liste: [
              "un engagement collectif d'au moins deux ans, signé avec d'autres associés, ou réputé acquis si le dirigeant détient seul les seuils ;",
              "un engagement individuel de chaque héritier ou donataire, porté à six ans pour les transmissions depuis le 21 février 2026 (quatre ans auparavant) ;",
              "une fonction de direction exercée par l'un des signataires ou des bénéficiaires, pendant l'engagement collectif et trois ans après la transmission."
            ]
          },
          {
            titre: "Nouveauté 2026",
            court: "Les biens somptuaires de la société (yacht, véhicule de tourisme, bijoux, objets d'art…) sont exclus depuis le 21 février 2026.",
            detail: "La loi de finances pour 2026 exclut de l'exonération les biens dits somptuaires détenus par la société et non affectés exclusivement à l'activité (yacht, véhicule de tourisme, bijoux, objets d'art…), pour les transmissions intervenues depuis le 21 février 2026."
          },
          {
            titre: "Attention",
            court: "Un engagement rompu fait perdre l'exonération, avec intérêts de retard. Une attestation de la société est à joindre lors de la transmission, puis à adresser au service des impôts dans les trois mois de la fin de l'engagement individuel, ou de sa demande."
          }
        ],
        sources: [
          "CGI, art. 787 B, 787 C et 790 : https://www.legifrance.gouv.fr",
          "Loi n° 2026-103 du 19 février 2026 de finances pour 2026, art. 8",
          "BOFiP, ACTU-2026-00114 : https://bofip.impots.gouv.fr/bofip/15125-PGP.html/ACTU-2026-00114",
          "BOFiP, BOI-ENR-DMTG-10-20-40 (régime Dutreil) : https://bofip.impots.gouv.fr/bofip/2326-PGP.html",
          "BOFiP, BOI-ENR-DMTG-10-20-40-30, § 42 et 75 (attestations) : https://bofip.impots.gouv.fr/bofip/6513-PGP.html"
        ]
      }
    ]
  },
  {
    cle: "protection",
    nom: "Protection",
    maj: "Règles 2026",
    cartes: [
      {
        cle: "separation-patrimoine",
        titre: "Séparer pro et perso",
        sous: "Patrimoine du dirigeant",
        icone: "securite",
        accroche: "Entrepreneur individuel : votre résidence principale est protégée de vos créanciers pro.",
        mots: "separation patrimoine professionnel personnel entrepreneur individuel ei insaisissabilite residence principale declaration notaire renonciation caution personnelle compte bancaire dedie micro entrepreneur l526-1 l526-22",
        mail: {
          titre: "Séparer patrimoine professionnel et personnel",
          accroche: "La frontière entre vos biens personnels et votre activité mérite d'être vérifiée, en particulier vos comptes bancaires et vos engagements de caution.",
          conclusion: "Transmettez-nous la liste de vos cautions et garanties personnelles en cours, et tout projet de renonciation avant de le signer."
        },
        rubriques: [
          {
            titre: "Entrepreneur individuel",
            court: "Depuis le 15 mai 2022, seuls les biens utiles à l'activité répondent des dettes professionnelles.",
            detail: "Depuis le 15 mai 2022, l'entrepreneur individuel a de plein droit deux patrimoines : seuls les biens utiles à l'activité répondent des dettes professionnelles. La résidence principale est en outre insaisissable par les créanciers professionnels, sans formalité."
          },
          {
            titre: "Autres biens immobiliers",
            court: "Un bien immobilier non affecté à l'activité peut être protégé par une déclaration d'insaisissabilité notariée.",
            detail: "Les autres biens fonciers, bâtis ou non, qui ne servent pas à l'activité peuvent être protégés par une déclaration d'insaisissabilité reçue par notaire et publiée. Elle ne vaut qu'à l'égard des créanciers professionnels dont les droits naissent après sa publication."
          },
          {
            titre: "Ce qui fait perdre la protection",
            court: "Renonciation signée au profit d'une banque, caution personnelle, fraude ou manquement grave aux obligations fiscales.",
            detail: "La protection se perd souvent par vos propres engagements :",
            liste: [
              "renonciation écrite à la séparation des patrimoines, demandée par un créancier pour un engagement précis ;",
              "renonciation à l'insaisissabilité de la résidence principale, par acte notarié, au profit d'une banque ;",
              "caution personnelle d'un emprunt ou d'un bail, en entreprise individuelle comme en société ;",
              "fraude ou manquements graves aux obligations fiscales et sociales."
            ]
          },
          {
            titre: "Compte bancaire dédié",
            court: "Obligatoire pour un micro-entrepreneur au-delà de 10 000 € de CA deux années de suite ; utile pour tous.",
            detail: "Un compte bancaire dédié est obligatoire pour le micro-entrepreneur dont le chiffre d'affaires dépasse 10 000 € pendant deux années civiles consécutives. Pour tous, il simplifie la comptabilité et évite de mêler dépenses personnelles et professionnelles."
          },
          {
            titre: "En société",
            court: "Avances et prélèvements non justifiés peuvent être requalifiés : passer par une rémunération ou un compte courant suivi."
          }
        ],
        sources: [
          "Code de commerce, art. L. 526-1 à L. 526-5-1 (insaisissabilité) et L. 526-22 à L. 526-26 (patrimoine de l'entrepreneur individuel) : https://www.legifrance.gouv.fr",
          "Loi n° 2022-172 du 14 février 2022 en faveur de l'activité professionnelle indépendante",
          "Code de la sécurité sociale, art. L. 613-10 (compte bancaire dédié du micro-entrepreneur)",
          "Service-public : https://entreprendre.service-public.gouv.fr/vosdroits/F31204",
          "Notaires de France, insaisissabilité : https://www.notaires.fr/fr/entreprise/gestion/linsaisissabilite-du-bien-immobilier"
        ]
      },
      {
        cle: "rc-dirigeant",
        pour: "is",
        titre: "RC du dirigeant",
        sous: "Mandataires sociaux",
        // Balance, dessinée sur la grille de 256 des icônes Phosphor.
        trace: "M136,40V64h68a8,8,0,0,1,7.2,4.5l36,72A8,8,0,0,1,248,144c0,22.1-19.7,40-44,40s-44-17.9-44-40a8,8,0,0,1,.8-3.5L190.6,80H136V200h32a8,8,0,0,1,0,16H88a8,8,0,0,1,0-16h32V80H65.4l29.8,60.5A8,8,0,0,1,96,144c0,22.1-19.7,40-44,40S8,166.1,8,144a8,8,0,0,1,.8-3.5l36-72A8,8,0,0,1,52,64h68V40a8,8,0,0,1,16,0ZM52,90.3,29.6,136H74.4Zm152,0L181.6,136h44.8Z",
        accroche: "Votre patrimoine personnel répond des fautes de gestion commises comme dirigeant.",
        mots: "rcms responsabilite civile mandataires sociaux dirigeant faute de gestion insuffisance actif comblement passif defense juridique l223-22 l225-251 l651-2",
        mail: {
          titre: "Responsabilité civile du dirigeant (RCMS)",
          accroche: "Comme dirigeant, vous pouvez être mis en cause personnellement, sur vos biens propres, pour une faute de gestion. La responsabilité civile de l'entreprise ne vous couvre pas à ce titre.",
          conclusion: "Transmettez-nous vos contrats d'assurance actuels : nous vérifierons si cette garantie existe déjà et à quel montant."
        },
        rubriques: [
          {
            titre: "Le risque",
            court: "Associé, créancier, salarié ou liquidateur peut demander réparation sur vos biens personnels.",
            detail: "Le dirigeant répond personnellement des infractions aux lois et règlements, des violations des statuts et des fautes de gestion. Un associé, un créancier, un salarié, l'administration ou, en cas de liquidation, le liquidateur peut agir contre vous et demander réparation sur vos biens personnels."
          },
          {
            titre: "Ce que couvre le contrat",
            court: "Frais de défense (avocat, expert) et dommages et intérêts mis à votre charge, dans la limite du plafond choisi.",
            detail: "Le contrat prend en charge :",
            liste: [
              "les frais de défense : avocat, expertise, frais de procédure ;",
              "les dommages et intérêts mis à votre charge ;",
              "selon les contrats, l'assistance en cas d'enquête ou de procédure collective."
            ]
          },
          {
            titre: "Pour qui",
            court: "Gérants et présidents, de droit ou de fait, surtout avec des associés minoritaires, des salariés ou des emprunts."
          },
          {
            titre: "Mise en œuvre",
            court: "Contrat souscrit et payé par la société, au profit de ses dirigeants passés, présents et futurs."
          },
          {
            titre: "Attention",
            court: "Amendes pénales et fiscales et faute intentionnelle exclues ; vérifier la durée de garantie après la fin du mandat.",
            detail: "Les amendes pénales et fiscales et les conséquences d'une faute intentionnelle ne sont pas assurables. Vérifiez la durée de la garantie après la fin de votre mandat : les actions peuvent être engagées plusieurs années après les faits."
          }
        ],
        sources: [
          "Code de commerce, art. L. 223-22 (SARL) et L. 225-251 (SA, applicable aux SAS par l'art. L. 227-8) : https://www.legifrance.gouv.fr",
          "Code de commerce, art. L. 651-2 (insuffisance d'actif)",
          "Code des assurances, art. L. 113-1 (faute intentionnelle)"
        ]
      },
      {
        cle: "perte-emploi-dirigeant",
        titre: "Chômage du dirigeant",
        sous: "Assurance perte d'emploi",
        icone: "alerte",
        accroche: "Sans contrat privé, un dirigeant n'a droit qu'à environ 800 € par mois pendant 6 mois.",
        mots: "assurance chomage dirigeant perte emploi subie gsc appi ati allocation travailleurs independants mandataire social liquidation judiciaire madelin 154 bis 1 875",
        mail: {
          titre: "Assurance perte d'emploi du dirigeant",
          accroche: "Comme dirigeant, vous ne cotisez pas à l'assurance chômage des salariés. En cas de cessation forcée de votre activité, la protection publique reste très limitée.",
          conclusion: "Indiquez-nous le revenu que vous souhaitez garantir : nous comparerons le coût annuel des contrats."
        },
        rubriques: [
          {
            titre: "Le constat",
            court: "L'allocation des travailleurs indépendants (ATI) : 26,30 € par jour au plus, soit environ 800 € par mois, 6 mois.",
            detail: "Le seul filet public est l'allocation des travailleurs indépendants (ATI). Elle est réservée à certaines situations (liquidation judiciaire, redressement judiciaire avec cession ou remplacement du dirigeant, cessation involontaire et définitive d'une activité non viable), soumise à conditions de revenus et de ressources, et limitée à 26,30 € par jour, soit environ 800 € par mois, pendant six mois. Elle est réduite si vos revenus antérieurs étaient faibles."
          },
          {
            titre: "Intérêt",
            court: "Un contrat privé (GSC, APPI ou autre) verse un revenu de remplacement, souvent 12 à 24 mois, après la perte subie de l'activité."
          },
          {
            titre: "Fiscalité (TNS)",
            court: "Cotisations déductibles jusqu'à 1,875 % du bénéfice (au plus 7 335 €), et au moins 1 222,50 € en 2027.",
            detail: "Si vous êtes travailleur non salarié (gérant majoritaire, entrepreneur individuel), les cotisations d'un contrat de groupe « perte d'emploi subie » sont déductibles dans la limite de 1,875 % du bénéfice, retenu dans la limite de 8 plafonds de la sécurité sociale, soit au plus 7 335 € en 2027 (7 209 € en 2026). La déduction est d'au moins 2,5 % du plafond, soit 1 222,50 €."
          },
          {
            titre: "Assimilé salarié",
            court: "Payée par la société pour un président de SAS, la cotisation s'ajoute en principe à votre rémunération imposable et soumise à cotisations."
          },
          {
            titre: "Attention",
            court: "Délai d'attente d'environ 12 mois ; seule la perte subie est couverte, pas la démission ni la révocation pour faute.",
            detail: "Les contrats prévoient un délai d'attente, souvent de 12 mois, avant toute indemnisation : il faut souscrire quand l'entreprise va bien. Seule la perte subie de l'activité ou du mandat est couverte, pas une démission, une cession volontaire ou une révocation pour faute grave."
          }
        ],
        sources: [
          "Unédic, allocation des travailleurs indépendants (26,30 € par jour, 6 mois) : https://www.unedic.org/la-reglementation/fiches-thematiques/allocation-des-travailleurs-independants-ati",
          "France Travail, l'allocation pour les travailleurs indépendants : https://www.francetravail.fr/candidat/mes-droits-aux-aides-et-allocati/aides-financieres-et-autres-allo/autres-allocations/lallocation-pour-les-travailleur.html",
          "BOFiP, BOI-BIC-CHG-40-50-40-20, n° 110 et 120 (perte d'emploi subie) : https://bofip.impots.gouv.fr/doctrine/BOI-BIC-CHG-40-50-40-20",
          "CGI, art. 154 bis",
          "PASS 2027 : 48 900 € (arrêté du 18 novembre 2026) ; PASS 2026 : 48 060 €"
        ]
      },
      {
        cle: "homme-cle",
        titre: "Assurance homme-clé",
        sous: "Perte d'une personne essentielle",
        icone: "tous",
        accroche: "Couvrir la perte de chiffre d'affaires si vous ou un collaborateur clé disparaissez.",
        mots: "assurance homme cle personne cle deces incapacite perte exploitation societe beneficiaire prime deductible charge exploitation boi bic chg 40 20 20",
        mail: {
          titre: "Assurance homme-clé",
          accroche: "Votre entreprise repose en grande partie sur vous, ou sur un collaborateur dont le départ brutal ferait chuter l'activité. Ce risque peut être assuré au profit de l'entreprise elle-même.",
          conclusion: "Nous pouvons estimer ensemble la perte que subirait l'entreprise : c'est elle qui fixe le bon montant de garantie."
        },
        rubriques: [
          {
            titre: "Intérêt",
            court: "L'entreprise reçoit une indemnité si la personne clé décède ou ne peut plus travailler : trésorerie, remplacement, crédit.",
            detail: "L'entreprise, et non votre famille, reçoit une indemnité si la personne clé décède ou devient incapable de travailler. Cette somme permet de faire face à la baisse d'activité, de financer un remplacement et de rassurer banques, clients et fournisseurs."
          },
          {
            titre: "Conditions",
            court: "Entreprise souscriptrice et seule bénéficiaire ; contrat temporaire, sans épargne ; capital lié au préjudice.",
            detail: "Le contrat doit respecter plusieurs conditions cumulatives :",
            liste: [
              "l'entreprise souscrit le contrat et en est la seule bénéficiaire, de façon irrévocable ;",
              "la personne assurée joue un rôle déterminant dans l'activité ;",
              "le contrat couvre un risque temporaire, sans épargne ni capital décès fixé à l'avance ;",
              "le montant garanti correspond à la perte que l'entreprise subirait."
            ]
          },
          {
            titre: "Fiscalité",
            court: "Primes déductibles du résultat ; en contrepartie, l'indemnité perçue est un produit imposable de l'entreprise."
          },
          {
            titre: "Pour qui",
            court: "Sociétés dont le chiffre d'affaires dépend d'un dirigeant, d'un associé, d'un commercial ou d'un technicien clé."
          },
          {
            titre: "Attention",
            court: "Bénéficiaire révocable, capital décès fixe ou part d'épargne : la déduction des primes est perdue. Relire avant signature."
          }
        ],
        sources: [
          "BOFiP, BOI-BIC-CHG-40-20-20 (contrats d'assurance homme-clé) : https://bofip.impots.gouv.fr/doctrine/BOI-BIC-CHG-40-20-20",
          "CGI, art. 39, 1 (charges déductibles)"
        ]
      }
    ]
  },
  {
    cle: "pilotage",
    nom: "Pilotage",
    maj: "Règles 2026",
    cartes: [
      {
        cle: "remuneration-dividendes",
        pour: "is",
        titre: "Rémunération ou dividendes",
        sous: "Arbitrage annuel",
        // Balance, dessinée sur la grille de 256 des icônes Phosphor.
        trace: "M136,40V64h68a8,8,0,0,1,7.2,4.5l36,72A8,8,0,0,1,248,144c0,22.1-19.7,40-44,40s-44-17.9-44-40a8,8,0,0,1,.8-3.5L190.6,80H136V200h32a8,8,0,0,1,0,16H88a8,8,0,0,1,0-16h32V80H65.4l29.8,60.5A8,8,0,0,1,96,144c0,22.1-19.7,40-44,40S8,166.1,8,144a8,8,0,0,1,.8-3.5l36-72A8,8,0,0,1,52,64h68V40a8,8,0,0,1,16,0ZM52,90.3,29.6,136H74.4Zm152,0L181.6,136h44.8Z",
        accroche: "Dividendes taxés à 31,4 % en 2026 : votre partage salaire-dividendes est à revoir.",
        mots: "dividendes remuneration arbitrage flat tax pfu 31 4 prelevements sociaux 18 6 csg 10 6 gerant majoritaire sarl eurl 10 capital cotisations tns sas president abattement 40 bareme 200 a",
        mail: {
          titre: "Arbitrage entre rémunération et dividendes",
          accroche: "Le partage de vos revenus entre rémunération et dividendes n'a pas été revu récemment, alors que la fiscalité des dividendes a changé en 2026.",
          conclusion: "Avant la clôture de l'exercice, nous pouvons simuler plusieurs scénarios pour fixer votre rémunération et la distribution à proposer en assemblée."
        },
        rubriques: [
          {
            titre: "Intérêt",
            court: "Trouver le bon partage selon votre statut, vos besoins et la protection sociale recherchée.",
            detail: "La rémunération est déductible du résultat de la société et ouvre des droits sociaux (retraite, indemnités journalières). Les dividendes sont versés après impôt sur les sociétés et ouvrent peu ou pas de droits. Le bon partage dépend de votre statut, de vos besoins et de la protection sociale recherchée."
          },
          {
            titre: "Dividendes en 2026",
            court: "Prélèvement forfaitaire de 31,4 % (30 % avant) : 12,8 % d'impôt et 18,6 % de prélèvements sociaux, ou option pour le barème.",
            detail: "Pour les dividendes perçus depuis le 1er janvier 2026, le prélèvement forfaitaire unique passe de 30 % à 31,4 % : 12,8 % d'impôt sur le revenu et 18,6 % de prélèvements sociaux (17,2 % avant), après la hausse de la CSG de 9,2 % à 10,6 % prévue par la loi de financement de la sécurité sociale pour 2026. Vous pouvez opter pour le barème progressif, avec un abattement de 40 % : l'option vaut pour tous vos revenus de capitaux de l'année."
          },
          {
            titre: "Gérant majoritaire",
            court: "En SARL ou EURL à l'IS, les dividendes au-delà de 10 % du capital supportent les cotisations d'indépendant.",
            detail: "Si vous êtes gérant majoritaire de SARL ou associé unique d'EURL à l'IS, la part de vos dividendes qui dépasse 10 % du capital social, des primes d'émission et des comptes courants est soumise aux cotisations sociales des indépendants, et non aux prélèvements sociaux."
          },
          {
            titre: "Président de SAS",
            court: "Dividendes sans cotisations, mais sans droits à la retraite : une rémunération minimale reste utile pour valider vos trimestres."
          },
          {
            titre: "Mise en œuvre",
            court: "Simulation avant la clôture, puis fixation de la rémunération et vote de la distribution en assemblée.",
            detail: "Le calcul se fait avant la clôture de l'exercice :",
            liste: [
              "simulation de plusieurs partages et de leur coût total (impôt sur les sociétés, cotisations, impôt sur le revenu) ;",
              "fixation de la rémunération par l'organe compétent ;",
              "vote de la distribution par l'assemblée qui approuve les comptes ;",
              "déclaration et paiement des prélèvements dans les délais."
            ]
          }
        ],
        sources: [
          "CGI, art. 200 A (prélèvement forfaitaire unique) et 158, 3-2° (abattement de 40 %) : https://www.legifrance.gouv.fr",
          "Code de la sécurité sociale, art. L. 131-6 (dividendes du gérant majoritaire, seuil de 10 %)",
          "Service-public, hausse de la CSG sur les revenus du capital : https://entreprendre.service-public.gouv.fr/actualites/A18796",
          "Assemblée nationale, réponse à la question écrite n° 17685 (CSG de 9,2 % à 10,6 %) : https://questions.assemblee-nationale.fr/dyn/17/questions/QANR5L17QE17685.pdf"
        ]
      },
      {
        cle: "point-mi-annee",
        titre: "Point de mi-année",
        sous: "Avec votre expert-comptable",
        icone: "calendrier",
        accroche: "Un rendez-vous en cours d'exercice pour ajuster impôt, rémunération et trésorerie.",
        mots: "situation intermediaire rendez vous mi annee point d etape previsionnel resultat estimation acomptes is modulation 2571 prelevement a la source modulation remuneration optimisation avant cloture 1731 a",
        mail: {
          titre: "Point de mi-année : décider avant la clôture",
          accroche: "Nous nous voyons aujourd'hui surtout à la clôture, quand les décisions de l'exercice ne peuvent plus être prises.",
          conclusion: "Nous vous proposons de fixer dès maintenant une date de rendez-vous, environ six mois après le début de l'exercice."
        },
        rubriques: [
          {
            titre: "Intérêt",
            court: "Estimer le résultat de l'année quand il est encore temps d'agir : rémunération, investissements, impôt.",
            detail: "Une situation intermédiaire, arrêtée en cours d'exercice, permet d'estimer le résultat de l'année quand il est encore temps d'agir : rémunération, dividendes, investissements, épargne salariale, provisions."
          },
          {
            titre: "Acomptes d'IS",
            court: "Si le résultat baisse, les acomptes d'IS restants peuvent être réduits ou supprimés sur le relevé n° 2571.",
            detail: "Les acomptes d'impôt sur les sociétés sont calculés sur le dernier exercice clos et versés les 15 mars, 15 juin, 15 septembre et 15 décembre pour un exercice civil. Si le résultat attendu est inférieur, l'entreprise peut réduire ou supprimer les acomptes restants sur le relevé n° 2571. Une estimation trop basse expose à l'intérêt de retard et à une majoration de 5 %."
          },
          {
            titre: "Prélèvement à la source",
            court: "L'acompte d'impôt d'un indépendant peut être réduit si l'écart estimé dépasse 5 %.",
            detail: "Pour un entrepreneur individuel ou un dirigeant, l'acompte ou le taux de prélèvement à la source peut être modulé à la baisse dans votre espace particulier, si l'écart entre le prélèvement estimé et le prélèvement en cours est supérieur à 5 %. Une modulation excessive est sanctionnée : l'estimation doit rester prudente."
          },
          {
            titre: "Préparation",
            court: "Comptabilité à jour à fin de semestre : ventes, achats, banque, stock estimé, et vos projets d'ici la clôture.",
            detail: "Pour un rendez-vous utile, il faut une comptabilité à jour à la fin du semestre :",
            liste: [
              "factures de ventes et d'achats ;",
              "relevés bancaires rapprochés ;",
              "estimation du stock et des travaux en cours ;",
              "vos projets d'ici la clôture : embauche, investissement, emprunt, rémunération."
            ]
          }
        ],
        sources: [
          "impots.gouv.fr, modifier ses acomptes d'IS : https://www.impots.gouv.fr/professionnel/questions/puis-je-modifier-mes-acomptes-dimpot-sur-les-societes",
          "BOFiP, BOI-IS-DECLA-20-10 (CGI, art. 1668) : https://bofip.impots.gouv.fr/bofip/2428-PGP.html",
          "BOFiP, BOI-IR-PAS-20-30-20-10 (modulation à la baisse, écart de plus de 5 %) : https://bofip.impots.gouv.fr/bofip/11263-PGP.html",
          "CGI, art. 204 J, III (modulation) et art. 1731 A : https://www.legifrance.gouv.fr"
        ]
      },
      {
        cle: "previsionnel-tresorerie",
        titre: "Prévisionnel de trésorerie",
        sous: "Tableau sur 12 mois",
        icone: "info",
        accroche: "Voir venir les tensions de trésorerie 3 à 6 mois à l'avance, au lieu de les subir.",
        mots: "previsionnel tresorerie plan de tresorerie tableau de bord pilotage budget encaissements decaissements bfr banque decouvert anticipation ccsf delais de paiement banque de france 3414",
        mail: {
          titre: "Prévisionnel de trésorerie : piloter avec un temps d'avance",
          accroche: "Vous suivez aujourd'hui votre trésorerie au solde bancaire du jour : un prévisionnel sur 12 mois vous donnerait plusieurs mois d'avance sur les besoins.",
          conclusion: "Nous pouvons construire avec vous un premier modèle à partir de vos chiffres de l'année, puis le mettre à jour chaque mois."
        },
        rubriques: [
          {
            titre: "Intérêt",
            court: "Anticiper un creux, un besoin de financement ou une échéance lourde, et décider à temps.",
            detail: "Un prévisionnel permet d'anticiper un creux de trésorerie, un besoin de financement ou une échéance lourde (TVA, cotisations, impôt, emprunt). Une banque accorde plus facilement un financement demandé à l'avance, chiffres à l'appui, qu'un découvert demandé dans l'urgence."
          },
          {
            titre: "Contenu",
            court: "Encaissements et décaissements prévus mois par mois, sur 12 mois glissants, comparés chaque mois au réel.",
            detail: "Le tableau se construit mois par mois, sur 12 mois glissants :",
            liste: [
              "les encaissements attendus, selon les délais réels de paiement des clients ;",
              "les décaissements courants : achats, loyers, salaires, rémunération du dirigeant ;",
              "les échéances fiscales et sociales : TVA, acomptes d'impôt, cotisations ;",
              "les remboursements d'emprunt et les investissements prévus ;",
              "le solde de fin de mois, comparé chaque mois au réel."
            ]
          },
          {
            titre: "Mise en œuvre",
            court: "Un tableur suffit : mise à jour à date fixe chaque mois, à partir des relevés et des factures."
          },
          {
            titre: "En cas de tension",
            court: "La CCSF peut étaler les dettes fiscales et sociales ; le correspondant TPE de la Banque de France aide gratuitement (3414).",
            detail: "Si un creux se confirme, la commission des chefs des services financiers (CCSF) peut accorder, en toute confidentialité, un échéancier pour les dettes fiscales et sociales, à condition d'être à jour de ses déclarations et de la part salariale des cotisations. Le prévisionnel fait partie des pièces demandées. Le correspondant TPE-PME de la Banque de France et la médiation du crédit sont joignables gratuitement au 3414."
          },
          {
            titre: "Attention",
            court: "L'échéancier n'est pas automatique et se demande tôt ; il prend fin au premier manquement."
          }
        ],
        sources: [
          "Banque de France, accompagnement des entreprises : https://www.banque-france.fr/fr/a-votre-service/entreprises/etre-accompagne-vie-entreprise",
          "Service-public, CCSF : https://entreprendre.service-public.gouv.fr/vosdroits/F38326",
          "impots.gouv.fr, délais de paiement : https://www.impots.gouv.fr/professionnel/delais-de-paiement",
          "BOFiP, BOI-REC-PREA-20-10-20 : https://bofip.impots.gouv.fr/bofip/239-PGP.html"
        ]
      },
      {
        cle: "relance-impayes",
        titre: "Relance des impayés",
        sous: "Délais, pénalités, recouvrement",
        icone: "message",
        accroche: "40 € d'indemnité par facture payée en retard, en plus des pénalités : à réclamer.",
        mots: "impayes relance factures retard de paiement penalites de retard indemnite forfaitaire 40 euros recouvrement mise en demeure injonction de payer delais de paiement l441-10 d441-5 creances clients",
        mail: {
          titre: "Relance des impayés : réduire vos délais d'encaissement",
          accroche: "Vos créances clients pèsent sur votre trésorerie : une relance écrite et régulière permettrait d'en accélérer l'encaissement.",
          conclusion: "Nous pouvons vérifier avec vous les mentions de vos factures et de vos conditions générales de vente, et dresser la liste des créances à relancer."
        },
        rubriques: [
          {
            titre: "Intérêt",
            court: "Chaque jour de retard client est financé par votre trésorerie, ou par votre banque.",
            detail: "Chaque jour de retard de paiement d'un client est financé par votre trésorerie ou par votre découvert. Réduire de quelques jours le délai moyen d'encaissement libère de la trésorerie sans aucun coût."
          },
          {
            titre: "Délais légaux",
            court: "Entre professionnels : 30 jours par défaut ; au plus 60 jours après la facture, ou 45 jours fin de mois si prévu.",
            detail: "Entre professionnels, le délai de paiement est de 30 jours après la livraison ou la prestation, sauf accord contraire. Le délai convenu ne peut dépasser 60 jours à compter de la facture, ou 45 jours fin de mois s'il est expressément prévu. Des délais particuliers existent dans certains secteurs."
          },
          {
            titre: "Pénalités et indemnité",
            court: "Pénalités dues dès le lendemain de l'échéance, au moins 3 fois le taux légal, plus 40 € par facture.",
            detail: "Les pénalités sont dues de plein droit dès le lendemain de l'échéance, sans rappel. Leur taux, fixé par vos conditions générales, ne peut être inférieur à trois fois le taux d'intérêt légal ; à défaut, c'est le taux de la BCE majoré de 10 points. S'y ajoute une indemnité forfaitaire de 40 € pour frais de recouvrement, par facture."
          },
          {
            titre: "Mise en œuvre",
            court: "Relance le lendemain de l'échéance, appel à 15 jours, puis mise en demeure ; un suivi hebdomadaire.",
            detail: "Un processus simple et écrit :",
            liste: [
              "vérifier que les factures portent l'échéance, le taux des pénalités et l'indemnité de 40 € ;",
              "relancer par courriel le lendemain de l'échéance, puis par téléphone à 15 jours ;",
              "adresser une mise en demeure par lettre recommandée ;",
              "désigner une personne et un jour fixe chaque semaine pour le suivi des encours."
            ]
          },
          {
            titre: "Recours",
            court: "Jusqu'à 5 000 € : procédure simplifiée par commissaire de justice ; au-delà ou à défaut, injonction de payer.",
            detail: "Après échec de la relance amiable, une créance de 5 000 € au plus peut être recouvrée par la procédure simplifiée menée par un commissaire de justice, si le débiteur l'accepte. Sinon, l'injonction de payer permet d'obtenir un titre exécutoire à moindre coût."
          }
        ],
        sources: [
          "Service-public, délais de paiement entre entreprises : https://entreprendre.service-public.gouv.fr/vosdroits/F23211",
          "Code de commerce, art. L. 441-10 : https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000038414143",
          "Code de commerce, art. D. 441-5 (indemnité de 40 €) : https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000026032095",
          "Code des procédures civiles d'exécution, art. L. 125-1 et R. 125-1 (procédure simplifiée, 5 000 €)",
          "Service-public, injonction de payer : https://www.service-public.gouv.fr/particuliers/vosdroits/F1746"
        ]
      }
    ]
  },
  {
    cle: "tva",
    nom: "TVA",
    maj: "Règles 2026",
    cartes: [
      {
        cle: "tva-fin-regime-simplifie",
        titre: "Fin du régime simplifié",
        sous: "TVA au 1er janvier 2027",
        icone: "calendrier",
        accroche: "Dès janvier 2027, la CA12 annuelle laisse place à une déclaration CA3 chaque trimestre.",
        mots: "regime simplifie rsi suppression fin ca12 3517 s ca3 3310 reel normal trimestriel mensuel acomptes juillet decembre 1000000 1100000 loi de finances 2025 article 38 302 septies a 4 mai 2027 e-reporting plateforme agreee",
        mail: {
          titre: "Fin du régime simplifié de TVA au 1er janvier 2027",
          accroche: "Votre entreprise relève du régime simplifié de TVA, qui est supprimé au 1er janvier 2027 : vos déclarations et vos paiements changent de rythme.",
          conclusion: "Transmettez-nous vos factures du premier trimestre 2027 dès la fin mars : nous préparerons votre première déclaration trimestrielle et le calendrier de vos échéances."
        },
        rubriques: [
          {
            titre: "Ce qui change",
            court: "Plus de CA12 ni d'acomptes : une déclaration CA3 chaque trimestre, avec la TVA réellement due sur la période.",
            detail: "La loi de finances pour 2025 supprime le régime simplifié de TVA à compter du 1er janvier 2027. Les entreprises concernées passent au régime réel normal : la déclaration annuelle CA12 et les acomptes de juillet et de décembre disparaissent. Chaque déclaration CA3 (n° 3310-CA3) porte sur la TVA réellement collectée et déductible de la période. Le régime simplifié des bénéfices, lui, ne change pas."
          },
          {
            titre: "Trimestre ou mois",
            court: "Chaque trimestre si le chiffre d'affaires ne dépasse pas 1 000 000 € l'année précédente et 1 100 000 € l'année en cours.",
            detail: "La déclaration est trimestrielle si le chiffre d'affaires, majoré des acquisitions taxables, ne dépasse pas 1 000 000 € l'année précédente et 1 100 000 € l'année en cours. Au-delà, elle est mensuelle. Le passage se fait d'office, sans démarche : l'administration retient le chiffre d'affaires de la dernière déclaration annuelle. Le dépôt mensuel peut être demandé par la messagerie sécurisée de l'espace professionnel ; il s'applique au premier jour du trimestre civil suivant."
          },
          {
            titre: "Transition",
            court: "Dernière CA12, pour l'exercice 2026, au plus tard le 4 mai 2027 ; pas d'acompte en juillet ni en décembre 2027 pour un exercice civil.",
            detail: "Le calendrier de transition dépend de la date de clôture :",
            liste: [
              "exercice clos le 31 décembre 2026 : dernière déclaration annuelle n° 3517-S (CA12) au plus tard le 4 mai 2027, première CA3 sur le premier trimestre 2027 ;",
              "exercice clos entre janvier et novembre 2027 : dernière déclaration annuelle dans les 3 mois de la clôture, puis CA3 à partir du mois ou du trimestre suivant ;",
              "acompte de juillet 2027 dû seulement pour un exercice clos de juillet à novembre 2027, si la TVA de l'exercice précédent dépasse 1 000 € ;",
              "aucun acompte en décembre 2027."
            ]
          },
          {
            titre: "Trésorerie",
            court: "Au printemps 2027, le solde 2026 et la TVA du premier trimestre peuvent se suivre de peu : prévoyez les deux montants.",
            detail: "La TVA se paie désormais quatre fois par an, d'après l'activité réelle du trimestre. Au printemps 2027, le solde de la CA12 de 2026 et la TVA du premier trimestre 2027 peuvent être dus à quelques semaines d'écart : prévoyez les deux montants. La TVA collectée est à mettre de côté chaque trimestre. En contrepartie, un crédit de TVA pourra être remboursé chaque trimestre, à partir de 760 €."
          },
          {
            titre: "Facture électronique",
            court: "Indiquez votre nouveau régime à votre plateforme agréée : il fixe le rythme de transmission de vos données à l'administration.",
            detail: "À partir du 1er septembre 2027, les données de vos opérations seront transmises chaque mois au régime trimestriel, tous les dix jours au régime mensuel, et les données de paiement chaque mois. Votre plateforme agréée doit donc connaître votre régime de TVA et tout changement."
          }
        ],
        sources: [
          "impots.gouv.fr, le régime simplifié d'imposition à la TVA est supprimé à compter du 1er janvier 2027 : https://www.impots.gouv.fr/actualite/le-regime-simplifie-dimposition-la-tva-est-supprime-compter-du-1er-janvier-2027",
          "Loi n° 2025-127 du 14 février 2025 de finances pour 2025, art. 38 : https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000051173121",
          "CGI, art. 302 septies A (abrogé au 1er janvier 2027) : https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044873380",
          "BOFiP, BOI-RES-TVA-000253-20261007, § 2.4 (abrogation de l'art. 302 septies A avec la suppression du régime simplifié) : https://bofip.impots.gouv.fr/bofip/14901-PGP.html/identifiant=BOI-RES-TVA-000253-20261007",
          "impots.gouv.fr, les régimes d'imposition à la TVA (acomptes de 55 % et 40 %, mise à jour du 21 mai 2026) : https://www.impots.gouv.fr/professionnel/les-regimes-dimposition-la-tva"
        ]
      },
      {
        cle: "tva-facture-electronique",
        titre: "Facture électronique",
        sous: "Réception 2026, émission 2027",
        icone: "message",
        accroche: "Recevoir vos factures par une plateforme agréée : obligatoire depuis septembre 2026.",
        mots: "facture electronique facturation electronique dematerialisation plateforme agreee pa pdp annuaire e-reporting e reporting reception emission 1er septembre 2026 2027 factur-x ubl cii siren 289 bis 290 290 a 1737 1788 d",
        mail: {
          titre: "Facture électronique : réception depuis 2026, émission en 2027",
          accroche: "Vous n'avez pas encore confirmé la plateforme agréée par laquelle votre entreprise reçoit ses factures, obligatoire depuis le 1er septembre 2026.",
          conclusion: "Indiquez-nous la solution retenue pour recevoir vos factures, ou demandez-nous de vous aider à la choisir avant l'échéance d'émission de septembre 2027."
        },
        rubriques: [
          {
            titre: "Réception",
            court: "Depuis le 1er septembre 2026, toute entreprise assujettie doit pouvoir recevoir ses factures par une plateforme agréée.",
            detail: "Depuis le 1er septembre 2026, toutes les entreprises concernées par la réforme doivent pouvoir recevoir des factures électroniques, par l'intermédiaire d'une plateforme agréée. Une facture reçue par courriel, en PDF ou sur papier pour une opération réelle reste payable, et sa TVA reste déductible."
          },
          {
            titre: "Émission",
            court: "PME, TPE et micro-entreprises émettront leurs factures par une plateforme agréée à partir du 1er septembre 2027.",
            detail: "Les grandes entreprises et les entreprises de taille intermédiaire émettent leurs factures électroniques depuis le 1er septembre 2026. Les PME, TPE et micro-entreprises y seront tenues à partir du 1er septembre 2027. Un PDF envoyé par courriel ne répond pas à l'obligation : la facture doit être structurée et transmise par une plateforme agréée. Une entreprise peut commencer plus tôt."
          },
          {
            titre: "E-reporting",
            court: "Ventes aux particuliers, opérations avec l'étranger et encaissements de services : données transmises par la plateforme.",
            detail: "Le e-reporting suit le même calendrier que l'émission. Il concerne les opérations qui ne donnent pas lieu à une facture électronique entre entreprises établies en France, comme les ventes aux particuliers ou les opérations avec l'étranger, ainsi que les données de paiement des prestations de services. La plateforme agréée transmet ces données à l'administration."
          },
          {
            titre: "Choix de la plateforme",
            court: "Une plateforme immatriculée par l'administration, en direct ou par votre logiciel, votre banque ou votre expert-comptable.",
            detail: "Le choix se prépare en quelques étapes :",
            liste: [
              "vérifier que la plateforme figure sur la liste des plateformes agréées publiée sur impots.gouv.fr ;",
              "vérifier son raccordement à votre logiciel de facturation et à votre comptabilité ;",
              "comparer le coût selon le nombre de factures émises et reçues ;",
              "compléter le numéro SIREN de chacun de vos clients professionnels ;",
              "conserver les échanges qui prouvent que la démarche est engagée."
            ]
          },
          {
            titre: "Sanctions",
            court: "Pas de sanction automatique au démarrage si la mise en conformité est engagée et documentée ; sinon, amende par facture.",
            detail: "L'administration n'applique pas de sanction aux entreprises qui rencontrent des difficultés réelles, documentées et suivies d'actions de correction. Ce n'est ni un report ni une suspension. Le défaut d'émission électronique est puni d'une amende par facture ; le défaut de plateforme de réception est sanctionné après une mise en demeure de trois mois."
          }
        ],
        sources: [
          "impots.gouv.fr, Facturation électronique : guide pratique de démarrage au 1er septembre 2026 (DGFiP, juillet 2026) : https://www.impots.gouv.fr/sites/default/files/media/1_metier/2_professionnel/EV/2_gestion/290_facturation_electronique/guide_pratique_facturation_electronique.pdf",
          "economie.gouv.fr, tout savoir sur la facturation électronique pour les entreprises : https://www.economie.gouv.fr/tout-savoir-sur-la-facturation-electronique-pour-les-entreprises",
          "impots.gouv.fr, fiche 3 « À partir de quelle date mon entreprise doit-elle être prête ? » : https://www.impots.gouv.fr/sites/default/files/media/1_metier/2_professionnel/EV/2_gestion/290_facturation_electronique/fiche-3_tpe_a-partir-de-quand-mon-entreprise-doit-etre-prete.pdf",
          "CGI, art. 289 bis, 290, 290 A, 1737 (IV bis) et 1788 D : https://www.legifrance.gouv.fr"
        ]
      },
      {
        cle: "tva-carburant",
        titre: "TVA sur carburant",
        sous: "Voitures et utilitaires",
        // Pompe à carburant, dessinée sur la grille de 256 des icônes Phosphor.
        trace: "M56,40H144a16,16,0,0,1,16,16V208h8a8,8,0,0,1,0,16H32a8,8,0,0,1,0-16h8V56A16,16,0,0,1,56,40ZM64,64v48h72V64ZM160,96h16a16,16,0,0,1,16,16v64a8,8,0,0,0,16,0V88L186.34,66.34a8,8,0,0,1,11.32-11.32l24,24A8,8,0,0,1,224,84v92a24,24,0,0,1-48,0V112H160Z",
        accroche: "80 % de la TVA sur le carburant d'une voiture, 100 % pour un utilitaire : à récupérer.",
        mots: "tva carburant gazole essence superethanol e85 gpl electricite recharge borne vehicule de tourisme utilitaire pick up gaz 80 100 298 cgi 206 annexe ii carte carburant note de frais deduction",
        mail: {
          titre: "Récupération de la TVA sur le carburant",
          accroche: "La TVA sur le carburant de vos véhicules n'est pas récupérée en totalité, alors qu'une part importante est déductible.",
          conclusion: "Transmettez-nous la carte grise de chaque véhicule de l'entreprise : nous vérifierons le taux de récupération appliqué à chacun."
        },
        rubriques: [
          {
            titre: "Taux",
            court: "Voiture de tourisme : 80 % de la TVA sur gazole, essence et superéthanol. Utilitaire : 100 %.",
            detail: "Le taux dépend du véhicule et du carburant :",
            liste: [
              "voiture de tourisme : 80 % de la TVA sur le gazole, l'essence et le superéthanol E85 ;",
              "voiture de tourisme au GPL (gaz liquéfié) : 100 % ;",
              "véhicule utilitaire : 100 % de la TVA sur le gazole et l'essence."
            ],
            apres: "Ces taux valent aussi pour un véhicule loué sans droit à déduction."
          },
          {
            titre: "Électricité",
            court: "La TVA sur l'électricité de recharge suit les règles générales : facture au nom de l'entreprise, usage professionnel.",
            detail: "La limite de 80 % vise le gazole, l'essence et le superéthanol E85, pas l'électricité. La TVA sur l'électricité de recharge se récupère dans les conditions habituelles, même pour une voiture de tourisme dont l'achat reste exclu : facture au nom de l'entreprise et usage pour l'activité. Une recharge payée sur l'abonnement personnel du dirigeant ne permet pas de récupérer la TVA."
          },
          {
            titre: "Conditions",
            court: "Facture au nom de l'entreprise, carburant utilisé pour l'activité, part privée exclue.",
            detail: "La déduction suppose :",
            liste: [
              "une facture au nom de l'entreprise, par exemple le relevé mensuel d'une carte carburant ;",
              "un carburant utilisé pour les besoins de l'activité ;",
              "l'exclusion de la part utilisée à des fins privées par le dirigeant ou les salariés."
            ]
          },
          {
            titre: "Véhicule",
            court: "La TVA sur l'achat ou la location d'une voiture de tourisme ne se récupère pas, pick-up à deux rangs de sièges compris.",
            detail: "La TVA sur l'achat, la location et l'entretien d'un véhicule conçu pour transporter des personnes n'est pas déductible, quel que soit son usage. Un pick-up à deux rangs de places assises ou une camionnette à trois rangs est traité comme une voiture de tourisme. La carte grise (catégorie et carrosserie) permet de trancher."
          }
        ],
        sources: [
          "BOFiP, BOI-TVA-DED-30-30-40 (produits pétroliers, version du 24 février 2021) : https://bofip.impots.gouv.fr/bofip/1194-PGP.html",
          "BOFiP, BOI-TVA-DED-30-30-20 (véhicules, pick-up, version du 23 juillet 2025) : https://bofip.impots.gouv.fr/bofip/1192-PGP.html",
          "CGI, art. 298, 4-1° et 1° bis ; annexe II, art. 206, IV-2 : https://www.legifrance.gouv.fr",
          "Réponse ministérielle n° 5886, JO AN du 27 juin 2023, p. 5818 (électricité des véhicules exclus : aucune exclusion, déduction de droit commun) : https://questions.assemblee-nationale.fr/dyn/16/questions/QANR5L16QE5886.pdf",
          "impots.gouv.fr, comment déduire la TVA sur mes achats ? : https://www.impots.gouv.fr/professionnel/questions/comment-deduire-la-tva-sur-mes-achats"
        ]
      },
      {
        cle: "tva-credit-remboursement",
        titre: "Crédit de TVA",
        sous: "Demander le remboursement",
        icone: "valide",
        accroche: "Un crédit de TVA de 760 € ou plus peut être remboursé sans attendre la fin de l'année.",
        mots: "credit de tva remboursement 3519 3517 s ca12 ca3 760 euros 150 euros report imputation immobilisations investissement 271 cgi 242-0 a annexe ii tresorerie",
        mail: {
          titre: "Remboursement de votre crédit de TVA",
          accroche: "Votre entreprise reporte un crédit de TVA d'une déclaration à l'autre, alors qu'il peut vous être remboursé.",
          conclusion: "Nous préparerons la demande de remboursement avec votre prochaine déclaration de TVA, avec les factures qui la justifient."
        },
        rubriques: [
          {
            titre: "Principe",
            court: "Quand la TVA déductible dépasse la TVA collectée, le crédit se reporte sur la déclaration suivante ou se rembourse, sur demande.",
            detail: "Quand la TVA déductible dépasse la TVA collectée, l'entreprise dispose d'un crédit de TVA. Il se reporte sur les déclarations suivantes, sauf demande de remboursement. Le remboursement n'est pas automatique : un crédit qui se reporte pendant des mois immobilise de la trésorerie."
          },
          {
            titre: "Seuils",
            court: "760 € au moins pour une demande mensuelle ou trimestrielle ; 150 € au moins pour la demande annuelle.",
            detail: "Les seuils et dates de dépôt dépendent du régime :",
            liste: [
              "réel normal mensuel : chaque mois, à partir de 760 € ;",
              "réel normal trimestriel : en avril, juillet et octobre, à partir de 760 € ;",
              "demande annuelle : en janvier, avec la déclaration de décembre ou du quatrième trimestre, à partir de 150 € ;",
              "régime simplifié, jusqu'à l'exercice 2026 : avec la CA12, à partir de 150 €, et en cours d'année pour la seule TVA sur immobilisations, à partir de 760 €."
            ]
          },
          {
            titre: "Démarche",
            court: "Formulaire n° 3519, télétransmis avec la déclaration qui fait apparaître le crédit ; une demande non télétransmise est rejetée.",
            detail: "La demande se fait sur le formulaire n° 3519, déposé avec la déclaration CA3 qui fait apparaître le crédit (au régime simplifié, directement sur la CA12 n° 3517-S). Elle doit être télétransmise : une demande déposée autrement est rejetée. Pour une demande en cours d'année au régime simplifié, les factures d'immobilisations sont jointes."
          },
          {
            titre: "Contrôle",
            court: "Le service peut demander les factures ou contrôler la demande : comptabilité à jour et pièces prêtes avant de déposer.",
            detail: "Avant de rembourser, le service des impôts peut demander les factures d'achat ou contrôler la demande. Une comptabilité à jour et des pièces prêtes évitent un délai supplémentaire. Le crédit doit correspondre à de la TVA réellement déductible : une erreur relevée à ce stade est corrigée avant tout remboursement."
          },
          {
            titre: "À partir de 2027",
            court: "Avec la fin du régime simplifié, un crédit pourra être remboursé chaque trimestre, à partir de 760 €.",
            detail: "Avec la suppression du régime simplifié au 1er janvier 2027, les entreprises concernées déposent une CA3 chaque trimestre. Elles peuvent demander le remboursement de leur crédit chaque trimestre, à partir de 760 €, et non plus seulement en fin d'exercice ou pour leurs immobilisations."
          }
        ],
        sources: [
          "impots.gouv.fr, remboursement de crédit de TVA (seuils et périodes de dépôt) : https://www.impots.gouv.fr/professionnel/remboursement-de-credit-de-tva-0",
          "impots.gouv.fr, comment faire ma demande de remboursement de crédit de TVA ? : https://www.impots.gouv.fr/professionnel/questions/comment-faire-ma-demande-de-remboursement-de-credit-de-tva",
          "BOFiP, BOI-TVA-DED-50-20-10 (remboursement, régime général) : https://bofip.impots.gouv.fr/bofip/1435-PGP.html",
          "CGI, art. 271, IV ; annexe II, art. 242-0 A et suivants : https://www.legifrance.gouv.fr"
        ]
      },
      {
        cle: "tva-depenses-exclues",
        titre: "TVA non récupérable",
        sous: "Cadeaux, hôtel, voitures",
        icone: "alerte",
        accroche: "Cadeau de plus de 73 € TTC, nuit d'hôtel, voiture : la TVA ne se récupère pas.",
        mots: "tva non recuperable non deductible exclusion droit a deduction cadeaux d'affaires 73 euros ttc 28-00 a annexe iv 206 annexe ii hebergement hotel logement dirigeant salaries transport de personnes train avion taxi vehicule de tourisme repas d'affaires note de frais",
        mail: {
          titre: "Dépenses dont la TVA ne se récupère pas",
          accroche: "Certaines dépenses courantes de l'entreprise ne permettent pas de récupérer la TVA : les identifier évite une correction lors d'un contrôle.",
          conclusion: "Transmettez-nous la liste de vos cadeaux de fin d'année, avec leur valeur et leurs bénéficiaires : nous appliquerons le bon traitement de TVA."
        },
        rubriques: [
          {
            titre: "Cadeaux",
            court: "TVA récupérable si les cadeaux ne dépassent pas 73 € TTC par bénéficiaire et par an ; au-delà, aucune récupération.",
            detail: "La TVA sur un cadeau se récupère si sa valeur ne dépasse pas 73 € TTC par bénéficiaire et par an. Au-delà, rien n'est récupérable, pas même la part sous le seuil. Le montant s'apprécie toutes taxes comprises, frais d'emballage et d'envoi compris. Ce seuil, fixé à 73 € depuis juin 2021, est revu tous les cinq ans. Les échantillons sans valeur commerciale ne sont pas concernés. Le cadeau reste une charge déductible du résultat s'il est fait dans l'intérêt de l'entreprise."
          },
          {
            titre: "Hébergement",
            court: "La TVA sur l'hôtel et le logement du dirigeant et des salariés ne se récupère pas ; celle des clients invités, si.",
            detail: "La TVA sur le logement et l'hébergement du dirigeant et des salariés n'est pas déductible, y compris les nuits d'hôtel en déplacement. La TVA sur l'hébergement de clients ou de partenaires est déductible. Si une même facture couvre les deux, la part des tiers est récupérable à condition d'indiquer sur la facture l'identité et la qualité des personnes hébergées."
          },
          {
            titre: "Repas",
            court: "La TVA sur les repas d'affaires et les repas en déplacement se récupère, sur facture au nom de l'entreprise.",
            detail: "La TVA sur les repas d'affaires et les repas pris en déplacement professionnel est déductible, sur facture au nom de l'entreprise. Notez au dos ou dans la note de frais les noms des invités et l'objet du repas."
          },
          {
            titre: "Transport et voitures",
            court: "Billets de train ou d'avion, taxi, achat, location et entretien d'une voiture de tourisme : TVA non récupérable.",
            detail: "La TVA sur le transport de personnes (train, avion, taxi) n'est pas déductible. Celle sur l'achat, la location et l'entretien d'une voiture de tourisme ne l'est pas non plus. Le carburant fait exception : sa TVA se récupère en partie."
          }
        ],
        sources: [
          "BOFiP, BOI-TVA-DED-30-30-50 (biens cédés sans rémunération, seuil fixé par l'art. 28-00 A de l'annexe IV, apprécié TTC) : https://bofip.impots.gouv.fr/bofip/1196-PGP.html",
          "BOFiP, BOI-BIC-CHG-40-60-10-20250416 (cadeaux de 73 € TTC au plus par bénéficiaire) : https://bofip.impots.gouv.fr/bofip/992-PGP.html/identifiant=BOI-BIC-CHG-40-60-10-20250416",
          "BOFiP, BOI-TVA-DED-30-30-10 (dépenses de logement des dirigeants et du personnel) : https://bofip.impots.gouv.fr/bofip/1190-PGP.html",
          "BOFiP, BOI-TVA-DED-30-30 (version du 17 juin 2026) : https://bofip.impots.gouv.fr/bofip/1186-PGP.html",
          "CGI, annexe II, art. 206, IV-2 ; annexe IV, art. 28-00 A (73 € depuis l'arrêté du 9 juin 2021) : https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000043644622",
          "Service-public, déduction de la TVA sur les achats professionnels : https://entreprendre.service-public.gouv.fr/vosdroits/F23569"
        ]
      },
      {
        cle: "tva-franchise-en-base",
        titre: "Franchise en base",
        sous: "Seuils 2026 et option",
        icone: "info",
        accroche: "Sous 85 000 € de ventes ou 37 500 € de services, vous facturez sans TVA.",
        mots: "franchise en base tva non applicable 293 b 293 f micro entreprise auto entrepreneur seuils 85000 37500 93500 41250 option paiement de la tva renonciation cibs 2027",
        mail: {
          titre: "Franchise en base de TVA : seuils 2026 et intérêt d'y renoncer",
          accroche: "Votre entreprise facture sans TVA, au titre de la franchise en base : ce choix mérite d'être revu selon vos clients et vos achats.",
          conclusion: "Communiquez-nous votre chiffre d'affaires 2026 et vos projets d'achats pour 2027 : nous vérifierons si la franchise reste adaptée."
        },
        rubriques: [
          {
            titre: "Seuils 2026 et 2027",
            court: "85 000 € pour les ventes et l'hébergement, 37 500 € pour les services ; franchise perdue au-delà de 93 500 € ou 41 250 €.",
            detail: "Le seuil unique de 25 000 € voté en 2025 a été abandonné : les seuils restent inchangés en 2026 et en 2027. La franchise s'applique si le chiffre d'affaires de l'année précédente ne dépasse pas 85 000 € pour les ventes et l'hébergement, ou 37 500 € pour les services.",
            liste: [
              "entre 37 500 € et 41 250 € de services dans l'année : franchise maintenue pour l'année, perdue au 1er janvier suivant ;",
              "au-delà de 41 250 € de services ou de 93 500 € de ventes : TVA due dès la date du dépassement ;",
              "activité mixte, par exemple artisan du bâtiment qui fournit les matériaux : les deux seuils s'appliquent."
            ]
          },
          {
            titre: "Intérêt",
            court: "Prix plus bas pour les particuliers et formalités réduites ; en contrepartie, aucune TVA récupérable sur vos achats.",
            detail: "La franchise convient à une clientèle de particuliers : vos prix ne supportent pas de TVA et vous n'avez pas de déclaration à déposer. En contrepartie, vous ne récupérez pas la TVA payée sur vos achats, vos frais et vos investissements."
          },
          {
            titre: "Quand y renoncer",
            court: "Clients surtout professionnels, achats ou investissements importants : l'option permet de récupérer la TVA sans coût pour eux.",
            detail: "L'option pour le paiement de la TVA est à étudier dans les cas suivants :",
            liste: [
              "vos clients sont surtout des entreprises, qui récupèrent la TVA facturée ;",
              "vous prévoyez un investissement ou des achats importants ;",
              "vous démarrez une activité avec de fortes dépenses de lancement ;",
              "votre chiffre d'affaires approche des seuils."
            ]
          },
          {
            titre: "Option",
            court: "Par écrit au service des impôts, pour deux ans au moins, à partir du premier jour du mois de la demande.",
            detail: "L'option se fait par écrit auprès du service des impôts des entreprises. Elle prend effet le premier jour du mois où elle est déclarée et couvre au moins deux années, celle de l'option comprise. Elle se renouvelle tacitement pour deux ans, sauf dénonciation. Après un remboursement de crédit de TVA, elle est reconduite de plein droit."
          },
          {
            titre: "Factures",
            court: "Mention « TVA non applicable, art. 293 B du CGI » ; nouvelle référence du code des impositions en 2027, l'ancienne restant admise.",
            detail: "Vos factures portent la mention « TVA non applicable, art. 293 B du CGI ». Les règles de TVA passent dans le code des impositions sur les biens et services au 1er janvier 2027 : la nouvelle référence remplacera l'ancienne, qui reste admise jusqu'au 30 juin 2028."
          }
        ],
        sources: [
          "BOFiP, BOI-TVA-DECLA-40-10-10-20260701 (seuils, sortie en cours d'année, activités mixtes) : https://bofip.impots.gouv.fr/bofip/849-PGP.html/identifiant=BOI-TVA-DECLA-40-10-10-20260701",
          "BOFiP, BOI-TVA-DECLA-40-10-20-20260701 (option, durée, reconduction) : https://bofip.impots.gouv.fr/bofip/1079-PGP.html/identifiant=BOI-TVA-DECLA-40-10-20-20260701",
          "impots.gouv.fr, les régimes d'imposition à la TVA (mise à jour du 21 mai 2026) : https://www.impots.gouv.fr/professionnel/les-regimes-dimposition-la-tva",
          "Loi n° 2025-1044 du 3 novembre 2025, art. 1 (maintien des seuils) ; CGI, art. 293 B et 293 F : https://www.legifrance.gouv.fr",
          "BOFiP, BOI-RES-TVA-000253 du 7 octobre 2026 (renvois au CGI admis sur les factures jusqu'au 30 juin 2028) : https://bofip.impots.gouv.fr/bofip/14901-PGP.html/identifiant=BOI-RES-TVA-000253-20261007",
          "BOFiP, ACTU-2026-00126 du 7 octobre 2026 (transfert de la TVA dans le CIBS au 1er janvier 2027, anciennes références admises jusqu'au 30 juin 2028) : https://bofip.impots.gouv.fr/bofip/15140-PGP.html/ACTU-2026-00126"
        ]
      }
    ]
  }
];
