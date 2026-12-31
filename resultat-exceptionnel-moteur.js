// Moteur « Résultat exceptionnel et comptes supprimés » (page Résultat exceptionnel).
// Relève dans une comptabilité les comptes 67, 77 et 79, les 687 et 787, et tout autre compte que le plan comptable
// général ne prévoit plus. Il signale et propose ; il ne reclasse jamais de lui-même : seules les lignes tranchées par
// l'utilisateur passent en écriture.
//
// Source : règlement ANC n° 2014-03, version au 1er janvier 2026 (sources/ANC-PCG-2026-01-01.pdf), article et page
// cités dans chaque règle. Le règlement ne publie pas de table de passage entre l'ancien et le nouveau plan : les
// équivalences viennent des intitulés et des articles de fonctionnement, comme dans la page Plan de comptes (pcg.html).
//
//   releve(rN, rP, { debut, fin }) -> relevé (objet simple, enregistré avec le dossier)
//   conclut(releve, decisions, { option }) -> comptes, niveaux de résultat, écritures
//   decisions : { cle de la ligne: { d: "vers", c: compte } ou { d: "garder", m: motif, t: explication } }
// Montants en centimes. Montant d'une ligne = crédit − débit : son effet sur le résultat.
// Sert au navigateur (window.MoteurExceptionnel) comme à node (scripts/controle-resultat-exceptionnel.js).
(function (racine) {
  "use strict";
  var F = typeof module !== "undefined" && module.exports ? require("./fec-moteur.js") : racine.MoteurFec;
  var rang = F.rang, dateFr = F.dateFr;
  var OUVERTURE = 20250101;

  // Racines à deux et trois chiffres des classes 1 à 7 du plan de comptes (PCG, art. 1121-1, p. 133 à 149).
  // Le contrôle les compare au texte du règlement (reglement-pcg-donnees.js).
  var RACINES = ("10 101 102 104 105 106 107 108 109 11 110 119 12 120 129 13 131 139 14 143 145 148 15 151 152 16 161 162 163 164 165 166 167 168 169 17 171 174 178 " +
    "18 181 186 187 188 20 201 203 205 206 207 208 21 211 212 213 214 215 218 22 229 23 231 232 237 238 26 261 262 266 267 268 269 27 271 272 273 274 275 276 277 278 279 " +
    "28 280 281 282 29 290 291 292 293 296 297 31 32 321 322 326 33 331 335 34 341 345 35 351 355 358 36 37 38 39 391 392 393 394 395 397 40 401 403 404 405 408 409 " +
    "41 411 413 416 418 419 42 421 422 424 425 426 427 428 43 431 437 438 439 44 441 442 444 445 446 447 448 449 45 451 455 456 457 458 46 462 464 465 467 468 " +
    "47 471 472 473 474 475 476 477 478 48 481 486 487 488 49 491 495 496 50 502 503 504 505 506 507 508 509 51 511 512 517 518 519 52 521 522 523 524 53 58 59 590 " +
    "60 601 602 603 604 605 606 607 608 609 61 611 612 613 614 615 616 617 618 619 62 621 622 623 624 625 626 627 628 629 63 631 633 635 637 638 64 641 644 645 646 647 648 649 " +
    "65 651 653 654 655 656 657 658 66 661 664 665 666 667 668 67 672 678 68 681 686 687 69 691 695 696 698 699 70 701 702 703 704 705 706 707 708 709 71 713 72 721 722 " +
    "74 741 742 747 75 751 752 753 754 755 756 757 758 76 761 762 763 764 765 766 767 768 77 772 778 78 781 786 787").split(" ");
  var PREVU = {};
  RACINES.forEach(function (r) { PREVU[r] = true; });

  // Comptes proposés : intitulé du PCG, page, et mots du libellé qui y mènent. Une précision ajoutée est entre parenthèses.
  var C = {
    "425": ["Personnel - Avances et acomptes et autres comptes débiteurs", "p. 139 et 166"],
    "4257": ["Personnel - Autres comptes débiteurs (subdivision du 425)", "p. 139 et 166"],
    "439": ["Organismes sociaux - Produits à recevoir", "p. 139 et 167"],
    "44811": ["Charges fiscales sur congés à payer (État)", "p. 140"],
    "44812": ["Charges à payer (État)", "p. 140"],
    "448121": ["État - Taxe sur les salaires à payer (subdivision du 44812)", "p. 140"],
    "448123": ["État - Formation professionnelle à payer (subdivision du 44812)", "p. 140"],
    "4482": ["État - Produits à recevoir", "p. 140"],
    "4677": ["Produits à recevoir (subdivision du 467)", "p. 140 et 170"],
    "6238": ["Divers (pourboires, dons courants)", "p. 143", /\bdons? courants?\b|cagnotte|tombola|pourboire/],
    "638": ["Rappel d'impôts (autres qu'impôts sur les bénéfices)", "p. 144", /^(?!.*(\bis\b|societes?\b|benefices?\b)).*(rappels?\b.*(impot|taxe|fiscal|tva|cfe)|redressement fiscal|controle fiscal|rectification fiscale)/],
    "649": ["Remboursements de charges de personnel", "art. 1221-64, p. 177", /ijss|indemnites? journal|cpam|prevoyance|opco|salaire|activite partielle|chomage|apprenti|personnel/],
    "6541": ["Créances de l'exercice (pertes sur créances irrécouvrables)", "p. 145 et 177"],
    "6544": ["Créances des exercices antérieurs (pertes sur créances irrécouvrables)", "p. 145 et 177", /anterieur/],
    "654": ["Pertes sur créances irrécouvrables", "p. 145 et 177", /irrecouvrable|creance/],
    "657": ["Valeurs comptables des immobilisations incorporelles et corporelles cédées", "art. 1221-65, p. 177", /\bcessions?\b|\bcede(e|s|es)?\b|\bvnc\b|valeur nette|valeur comptable|\brebut|sortie d.?immo/],
    "6571": ["Valeurs comptables des immobilisations incorporelles cédées (subdivision du 657)", "art. 1221-65, p. 177"],
    "6572": ["Valeurs comptables des immobilisations corporelles cédées (subdivision du 657)", "art. 1221-65, p. 177"],
    "658": ["Pénalités et autres charges", "p. 145"],
    "658702": ["Charges sur exercices antérieurs (subdivision du 658, plan de comptes du site)", "p. 145"],
    "6581": ["Pénalités sur marchés (et dédits payés sur achats et ventes)", "p. 145", /dedit|penalites?.*(marche|livraison|chantier)/],
    "6582": ["Pénalités, amendes fiscales et pénales", "p. 145", /amende|penalite|majoration|contravention|infraction|antai/],
    "6583": ["Malis provenant de clauses d'indexation", "p. 145"],
    "6584": ["Lots (charges)", "p. 145"],
    "668": ["Autres charges financières", "p. 146"],
    "6671": ["Valeurs comptables des immobilisations financières cédées", "art. 1221-66, p. 178", /\btitres\b|\bparticipations\b|\bactions\b|\bparts? sociales?\b/],
    "6672": ["Charges nettes sur cessions de titres immobilisés de l'activité de portefeuille", "art. 1221-66, p. 178"],
    "6673": ["Charges nettes sur cessions de valeurs mobilières de placement", "art. 1221-66, p. 178", /vmp|placement|sicav|opcvm|fcp/],
    "6683": ["Mali provenant du rachat par l'entité d'actions et obligations émises par elle-même", "p. 146"],
    "678": ["Autres charges exceptionnelles", "art. 1221-67, p. 178"],
    "678800": ["Charges exceptionnelles diverses (subdivision du 678, plan de comptes du site)", "art. 1221-67, p. 178"],
    "6811": ["Dotations aux amortissements sur immobilisations incorporelles et corporelles", "p. 146"],
    "6815": ["Dotations aux provisions d'exploitation", "p. 146"],
    "6816": ["Dotations pour dépréciations des immobilisations incorporelles et corporelles", "p. 146"],
    "6817": ["Dotations pour dépréciations des actifs circulants", "p. 146"],
    "6861": ["Dotations aux amortissements des primes de remboursement des emprunts", "p. 146", /primes? de remboursement/],
    "6862": ["Dotations aux amortissements des frais d'émission des emprunts", "art. 1214-48, p. 171", /emission/],
    "6865": ["Dotations aux provisions financières", "p. 146", /provision/],
    "6866": ["Dotations pour dépréciation des éléments financiers", "p. 146", /depreciation/],
    "695": ["Impôts sur les bénéfices", "art. 1221-69, p. 179", /impots?( sur les?)? (societes?|benefices?)\b|\bis\b/],
    "7084": ["Mise à disposition de personnel facturée", "art. 1221-64, p. 177", /mise a disposition|refactur.*(personnel|salaire)/],
    "722": ["Immobilisations corporelles (production immobilisée)", "p. 147", /production immobilisee/],
    "741": ["Subventions d'exploitation", "art. 1222-74, p. 180", /subvention|\baides?\b/],
    "742": ["Subventions d'équilibre", "art. 1222-74, p. 180", /equilibre/],
    "747": ["Quote-part des subventions d'investissement virée au résultat de l'exercice", "art. 1222-74, p. 180", /subvention.*(investissement|equipement|quote|viree)|quote.?part.*subvention/],
    "757": ["Produits des cessions d'immobilisations incorporelles et corporelles", "art. 1222-75, p. 181", /\bcessions?\b|\bcede(e|s|es)?\b|prix de vente|destruction totale|\bvol\b/],
    "7571": ["Produits des cessions d'immobilisations incorporelles (subdivision du 757)", "art. 1222-75, p. 181"],
    "7572": ["Produits des cessions d'immobilisations corporelles (subdivision du 757)", "art. 1222-75, p. 181", /destruction totale|\bvol\b/],
    "758": ["Indemnités et autres produits", "p. 148"],
    "7581": ["Dédits et pénalités perçus sur achats et ventes", "p. 148", /dedit|penalite/],
    "7582": ["Libéralités reçues", "p. 148", /liberalite|\bdons?\b|\blegs\b/],
    "7583": ["Rentrées sur créances amorties", "p. 148", /creance|irrecouvrable/],
    "7584": ["Dégrèvements d'impôts autres qu'impôts sur les bénéfices", "p. 148", /^(?!.*(\bis\b|societes?\b|benefices?\b)).*degrevement/],
    "7585": ["Bonis provenant de clauses d'indexation", "p. 148"],
    "7586": ["Lots (produits)", "p. 148"],
    "7587": ["Indemnités d'assurance", "art. 1222-75, p. 181", /assurance|sinistre/],
    "768": ["Autres produits financiers", "p. 148"],
    "7671": ["Produits des cessions d'immobilisations financières", "art. 1222-76, p. 181", /\btitres\b|\bparticipations\b|\bactions\b|\bparts? sociales?\b/],
    "7672": ["Produits nets sur cessions de titres immobilisés de l'activité de portefeuille", "art. 1222-76, p. 181"],
    "7673": ["Produits nets sur cessions de valeurs mobilières de placement", "art. 1222-76, p. 181", /vmp|placement|sicav|opcvm|fcp/],
    "7683": ["Bonis provenant du rachat par l'entreprise d'actions et d'obligations émises par elle-même", "p. 148"],
    "778": ["Autres produits exceptionnels", "art. 1222-77, p. 181"],
    "7815": ["Reprises sur provisions d'exploitation", "p. 148"],
    "7816": ["Reprises sur dépréciations des immobilisations incorporelles et corporelles", "p. 148"],
    "7817": ["Reprises sur dépréciations des actifs circulants", "p. 148"]
  };

  var ETATS = {
    supprime: "N'existe plus", renumerote: "Renuméroté", condition: "Existe sous condition", cours: "En cours d'exercice seulement",
    fiscal: "Existe : écriture fiscale", inconnu: "Racine non prévue", preciser: "Subdivision à préciser", solde: "Soldé dans l'exercice"
  };
  var MAJEUR = "Le résultat exceptionnel est réservé aux charges et aux produits directement liés à un événement majeur et inhabituel, aux écritures purement fiscales, " +
    "à certains changements de méthode et aux corrections d'erreurs (PCG, art. 513-5, p. 42 et 43).";
  var P133 = "PCG, art. 1121-1, p. 146", P148 = "PCG, art. 1121-1, p. 147 et 148";
  // Règles, de la plus précise à la plus générale : la plus longue racine l'emporte.
  // [racine, état, explication, référence, comptes possibles]. Un seul compte possible : équivalence directe.
  // [5] : forme exacte du compte. [6] : « doute », compte proposé à vérifier ; « indice », proposé seulement si le libellé y
  // mène. [7] : condition sur le compte et son solde ; sans solde connu, la règle ne s'applique pas.
  function ancien4482(b) { return b.montant > 0 || !!b.montant && /conge/.test(simple(b.nom)); }
  var CHARGES = ["6582", "6581", "638", "654", "6238", "657", "658"], PRODUITS = ["7587", "7584", "7581", "7583", "7582", "757", "758"];
  var REGLES = [
    ["671", "supprime", "Le PCG n'a plus de compte « charges exceptionnelles de gestion ». Selon sa nature, la charge va en exploitation.", P133, CHARGES],
    ["6711", "supprime", "Les pénalités sur marchés sont une charge d'exploitation.", "PCG, p. 145", ["6581"]],
    ["6712", "supprime", "Les pénalités et amendes sont une charge d'exploitation. Leur traitement fiscal ne change pas.", "PCG, p. 145", ["6582"]],
    ["6713", "supprime", "Le PCG ne cite que les dons courants, au 6238. Pour un autre don (mécénat), le 658 est à vérifier avec le responsable du dossier.", "PCG, p. 143 et 145", ["6238", "658"]],
    ["6714", "supprime", "Les pertes sur créances irrécouvrables vont au 654, selon l'exercice de la créance.", "PCG, art. 1221-65, p. 177", ["6541", "6544"]],
    ["6715", "supprime", "Le PCG ne nomme pas de compte pour une subvention accordée : le 658 est à vérifier.", "PCG, p. 145", ["658"], null, "doute"],
    ["6717", "supprime", "Un rappel d'impôt va au 638 ; un rappel d'impôt sur les bénéfices, dans une subdivision du 695.", "PCG, p. 144 et 179", ["638", "695"]],
    ["672", "cours", "Le 672 sert en cours d'exercice. À la clôture, chaque charge est réimputée selon sa nature : exploitation, financier ou exceptionnel.", "PCG, art. 1221-67, p. 178", CHARGES.slice(0, -1).concat("658702", "668")],
    ["675", "supprime", "La valeur comptable d'une immobilisation cédée est au 657, ou au 6671 pour des titres : elle quitte le résultat exceptionnel.", "PCG, art. 1221-65 et 1221-66, p. 177 et 178", ["657", "6671"]],
    ["6751", "supprime", "La valeur comptable des immobilisations incorporelles cédées est au 657.", "PCG, art. 1221-65, p. 177", ["6571"]],
    ["6752", "supprime", "La valeur comptable des immobilisations corporelles cédées est au 657.", "PCG, art. 1221-65, p. 177", ["6572"]],
    ["6756", "supprime", "La valeur comptable des immobilisations financières cédées est au 6671, en résultat financier.", "PCG, art. 1221-66, p. 178", ["6671"]],
    ["67", "supprime", "Le compte 67 n'a plus que deux subdivisions : 672 et 678.", P133, CHARGES],
    ["678", "condition", MAJEUR, "PCG, art. 1221-67, p. 178", CHARGES],
    ["6781", "condition", "Les malis d'indexation ont leur compte d'exploitation, le 6583. " + MAJEUR, "PCG, p. 145", ["6583"].concat(CHARGES)],
    ["6782", "condition", "Les lots ont leur compte d'exploitation, le 6584. " + MAJEUR, "PCG, p. 145", ["6584"].concat(CHARGES)],
    ["6783", "condition", "Le mali de rachat de ses propres actions est au 6683, en résultat financier. " + MAJEUR, "PCG, p. 146", ["6683"].concat(CHARGES)],
    ["6812", "supprime", "Le PCG n'a plus de compte de charges d'exploitation à répartir. Seuls les frais d'émission des emprunts s'étalent encore : leur amortissement est au 6862, en résultat financier. Pour une autre charge étalée, pas de compte de remplacement : à revoir avec le responsable du dossier.", "PCG, art. 1214-48, p. 171, et p. 146", ["6862"], null, "indice"],
    ["6868", "supprime", "Le 686 a quatre subdivisions : 6861, 6862, 6865 et 6866. Le compte dépend de la nature de la dotation. Le niveau de résultat ne change pas.", "PCG, p. 146", ["6861", "6862", "6865", "6866"]],
    ["687", "condition", MAJEUR, "PCG, art. 1221-68, p. 178", ["6811", "6815", "6816", "6817"]],
    ["6871", "condition", "Amortissement exceptionnel. " + MAJEUR, "PCG, art. 1221-68, p. 178", ["6811"]],
    ["6872", "fiscal", "Amortissements dérogatoires et provisions réglementées : écritures d'origine purement fiscale, elles restent en exceptionnel.", "PCG, art. 513-5, p. 43, et 1221-68, p. 178", []],
    ["6873", "fiscal", "Provisions réglementées sur stocks : écritures d'origine purement fiscale, elles restent en exceptionnel.", "PCG, art. 513-5, p. 43, et p. 146", []],
    ["6874", "fiscal", "Autres provisions réglementées : écritures d'origine purement fiscale, elles restent en exceptionnel.", "PCG, art. 513-5, p. 43, et p. 146", []],
    ["6875", "condition", "Provision exceptionnelle. " + MAJEUR, "PCG, art. 1221-68, p. 178", ["6815"]],
    ["6876", "condition", "Dépréciation exceptionnelle. " + MAJEUR, "PCG, art. 1221-68, p. 178", ["6816", "6817"]],
    ["771", "supprime", "Le PCG n'a plus de compte « produits exceptionnels de gestion ». Selon sa nature, le produit va en exploitation.", P148, PRODUITS.concat("742", "695")],
    ["7711", "supprime", "Les dédits et pénalités perçus sont un produit d'exploitation.", "PCG, p. 148", ["7581"]],
    ["7713", "supprime", "Les libéralités reçues sont un produit d'exploitation.", "PCG, p. 148", ["7582"]],
    ["7714", "supprime", "Les rentrées sur créances amorties sont un produit d'exploitation.", "PCG, p. 148", ["7583"]],
    ["7715", "supprime", "La subvention d'équilibre a son compte d'exploitation, le 742.", "PCG, art. 1222-74, p. 180", ["742"]],
    ["7717", "supprime", "Le dégrèvement d'un impôt autre que l'impôt sur les bénéfices va au 7584 ; celui de l'impôt sur les bénéfices, dans une subdivision du 695.", "PCG, p. 148 et 179", ["7584", "695"]],
    ["772", "cours", "Le 772 sert en cours d'exercice. À la clôture, chaque produit est réimputé selon sa nature : exploitation, financier ou exceptionnel.", "PCG, art. 1222-77, p. 181", PRODUITS.concat("768", "695")],
    ["775", "supprime", "Le prix de cession d'une immobilisation est au 757, ou au 7671 pour des titres : il quitte le résultat exceptionnel.", "PCG, art. 1222-75 et 1222-76, p. 181", ["757", "7671"]],
    ["7751", "supprime", "Le prix de cession des immobilisations incorporelles est au 757.", "PCG, art. 1222-75, p. 181", ["7571"]],
    ["7752", "supprime", "Le prix de cession des immobilisations corporelles est au 757.", "PCG, art. 1222-75, p. 181", ["7572"]],
    ["7756", "supprime", "Le prix de cession des immobilisations financières est au 7671, en résultat financier.", "PCG, art. 1222-76, p. 181", ["7671"]],
    ["777", "supprime", "La quote-part des subventions d'investissement virée au résultat est au 747, en exploitation.", "PCG, art. 1222-74, p. 180", ["747"]],
    ["77", "supprime", "Le compte 77 n'a plus que deux subdivisions : 772 et 778.", P148, PRODUITS],
    ["778", "condition", MAJEUR + " Même alors, une aide ou une indemnité qui compense des charges d'exploitation reste en exploitation (p. 43).", "PCG, art. 1222-77, p. 181", PRODUITS],
    ["7781", "condition", "Les bonis d'indexation ont leur compte d'exploitation, le 7585. " + MAJEUR, "PCG, p. 148", ["7585"].concat(PRODUITS)],
    ["7782", "condition", "Les lots ont leur compte d'exploitation, le 7586. " + MAJEUR, "PCG, p. 148", ["7586"].concat(PRODUITS)],
    ["7783", "condition", "Le boni de rachat de ses propres actions est au 7683, en résultat financier. " + MAJEUR, "PCG, p. 148", ["7683"].concat(PRODUITS)],
    ["787", "condition", MAJEUR, "PCG, art. 1222-78, p. 181 et 182", ["7815", "7816", "7817"]],
    ["7872", "fiscal", "Reprise d'amortissements dérogatoires ou de provisions réglementées : écriture d'origine purement fiscale, elle reste en exceptionnel.", "PCG, art. 513-5, p. 43, et 1222-78, p. 182", []],
    ["7873", "fiscal", "Reprise de provisions réglementées sur stocks : écriture d'origine purement fiscale, elle reste en exceptionnel.", "PCG, art. 513-5, p. 43, et p. 149", []],
    ["7874", "fiscal", "Reprise d'autres provisions réglementées : écriture d'origine purement fiscale, elle reste en exceptionnel.", "PCG, art. 513-5, p. 43, et p. 149", []],
    ["7875", "condition", "Reprise d'une provision exceptionnelle : elle suit la dotation. Un événement déjà classé en exceptionnel le reste jusqu'à l'extinction de ses conséquences (PCG, art. 513-5, p. 42).", "PCG, art. 1222-78, p. 181 et 182", ["7815"]],
    ["7876", "condition", "Reprise d'une dépréciation exceptionnelle : elle suit la dotation. Un événement déjà classé en exceptionnel le reste jusqu'à l'extinction de ses conséquences (PCG, art. 513-5, p. 42).", "PCG, art. 1222-78, p. 181 et 182", ["7816", "7817"]],
    ["79", "supprime", "Les transferts de charges n'existent plus : le plan n'a plus de compte 79. Le compte dépend de ce que le produit rembourse. Pour l'aide qui ne rembourse pas une charge de personnel précise : 741. " +
      "Pour les frais d'émission d'un emprunt étalés : 481, à passer à part.", "PCG, art. 1121-1, p. 132, 148 et 149 ; art. 1221-64, p. 177 ; art. 1222-75, p. 181", ["649", "7587", "7572", "741", "7084", "722", "758"]],
    ["796", "supprime", "Les transferts de charges financières n'existent plus. Le PCG ne donne pas de compte de remplacement : le 768 est à vérifier.", "PCG, art. 1121-1, p. 148 et 149", ["768", "758"], null, "doute"],
    ["797", "supprime", "Les transferts de charges exceptionnelles n'existent plus. Le compte dépend de ce que le produit rembourse.", "PCG, art. 1121-1, p. 148 et 149", ["7587", "7572", "649", "758"]],
    ["667", "preciser", "Le 667 sert encore, mais il regroupe trois cas : immobilisations financières cédées (6671), titres de l'activité de portefeuille (6672), valeurs mobilières de placement (6673). Le niveau de résultat ne change pas.", "PCG, art. 1221-66, p. 178", [], /^667$/],
    ["767", "preciser", "Le 767 sert encore, mais il regroupe trois cas : immobilisations financières cédées (7671), titres de l'activité de portefeuille (7672), valeurs mobilières de placement (7673). Le niveau de résultat ne change pas.", "PCG, art. 1222-76, p. 181", [], /^767$/],
    ["740", "preciser", "Le compte 74 distingue les subventions d'exploitation (741), d'équilibre (742) et la quote-part des subventions d'investissement (747).", "PCG, art. 1222-74, p. 180", ["741", "742", "747"]],
    ["4287", "renumerote", "Les produits à recevoir du personnel ne sont plus au 428, réservé aux charges à payer. Le 425 reçoit les autres comptes débiteurs.", "PCG, p. 139 et 166", ["4257"]],
    ["4387", "renumerote", "Les produits à recevoir des organismes sociaux ont leur compte, le 439.", "PCG, p. 139 et 167", ["439"]],
    ["4486", "renumerote", "Les charges à payer à l'État sont au 4481.", "PCG, p. 140", ["44812"]],
    ["44861", "renumerote", "Les charges à payer à l'État sont au 4481.", "PCG, p. 140", ["448121"]],
    ["44863", "renumerote", "Les charges à payer à l'État sont au 4481.", "PCG, p. 140", ["448123"]],
    ["4482", "preciser", "Au plan actuel, le 4482 reçoit les produits à recevoir de l'État : son solde est débiteur. Dans l'ancien plan, il recevait les charges fiscales sur congés à payer, maintenant au 44811. L'intitulé ou le sens du solde laisse penser à l'ancien usage : à vérifier.", "PCG, p. 140", ["44811"], null, "doute", ancien4482],
    ["4487", "renumerote", "Les produits à recevoir de l'État sont au 4482.", "PCG, p. 140", ["4482"]],
    ["4687", "renumerote", "Les produits à recevoir divers sont avec les comptes débiteurs, au 467.", "PCG, p. 140 et 170", ["4677"]],
    ["4811", "supprime", "Le 481 ne reçoit plus que les frais d'émission des emprunts : pas de compte de remplacement. À revoir avec le responsable du dossier, hors de cette écriture.", "PCG, art. 1214-48, p. 171", []],
    ["4812", "supprime", "Le 481 ne reçoit plus que les frais d'émission des emprunts : pas de compte de remplacement. À revoir avec le responsable du dossier, hors de cette écriture.", "PCG, art. 1214-48, p. 171", []],
    ["4818", "supprime", "Le 481 ne reçoit plus que les frais d'émission des emprunts : pas de compte de remplacement. À revoir avec le responsable du dossier, hors de cette écriture.", "PCG, art. 1214-48, p. 171", []]
  ].map(function (r) { return { racine: r[0], etat: r[1], texte: r[2], ref: r[3], vers: r[4], exact: r[5], reserve: r[6] || "", si: r[7] }; })
    .sort(function (a, b) { return b.racine.length - a.racine.length; });

  // Motifs qui permettent de garder une ligne en exceptionnel (PCG, art. 513-5 et 832-21).
  var MOTIFS = [
    { cle: "evenement", nom: "Événement majeur et inhabituel", ref: "PCG, art. 513-5, p. 42", demande: "Décrivez l'événement : l'annexe doit le décrire (art. 832-21, p. 116)" },
    { cle: "fiscal", nom: "Écriture purement fiscale", ref: "PCG, art. 513-5, p. 43", demande: "" },
    { cle: "methode", nom: "Changement de méthode inscrit en résultat pour une règle fiscale", ref: "PCG, art. 122-3, p. 12, et 513-5, p. 43", demande: "Précisez la méthode changée et la règle fiscale" },
    { cle: "erreur", nom: "Correction d'erreur", ref: "PCG, art. 122-6, p. 12, et 513-5, p. 43", demande: "Précisez l'erreur corrigée et son exercice" }
  ];
  var NIVEAUX = [["exploitation", "Résultat d'exploitation"], ["commun", "Opérations faites en commun"], ["financier", "Résultat financier"],
    ["exceptionnel", "Résultat exceptionnel"], ["impots", "Participation et impôts sur les bénéfices"]];

  // ---- Outils -------------------------------------------------------------------------------
  function simple(t) { return String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function court(c) { while (c.length > 3 && c.charAt(c.length - 1) === "0") c = c.slice(0, -1); return c; }
  function chiffres(c) { return (/^\d+/.exec(c) || [""])[0]; }
  function gestion(c) { return /^[67]/.test(c); }
  // Niveau de résultat d'un compte, d'après sa racine (PCG, art. 1221 et 1222, p. 174 et 179).
  function niveau(c) {
    if (!gestion(c)) return "";
    if (/^(66|76|686|786|796)/.test(c)) return "financier";
    if (/^(67|77|687|787|797)/.test(c)) return "exceptionnel";
    if (/^69/.test(c)) return "impots";
    return /^(655|755)/.test(c) ? "commun" : "exploitation";
  }
  // Règle d'un compte : la racine la plus longue ; à défaut, une racine à trois chiffres que le plan ne prévoit pas.
  // Un 670 ou un 740 est le compte global de sa racine à deux chiffres (art. 1131-2, p. 149).
  function regle(compte, solde) {
    var c = chiffres(compte), k = court(c);
    for (var i = 0; i < REGLES.length; i++) if (c.indexOf(REGLES[i].racine) === 0 && (!REGLES[i].exact || REGLES[i].exact.test(k)) && (!REGLES[i].si || solde && REGLES[i].si(solde))) return REGLES[i];
    if (c.length < 3 || !/^[1-7]/.test(c)) return null;
    var r = c.slice(0, 3);
    if (PREVU[r] || (r.charAt(2) === "0" && PREVU[r.slice(0, 2)])) return null;
    return { racine: r, etat: "inconnu", vers: [], ref: "PCG, art. 1121-1, p. 133 à 149",
      texte: "Le plan comptable général ne prévoit pas cette racine. Elle vient de l'ancien plan ou d'un règlement propre au secteur (association, copropriété…) : à vérifier." };
  }
  // Numéro proposé, à la longueur des comptes du dossier : 6582 -> 658200. Les racines sont celles du plan de comptes du
  // site (pcg-donnees.js), avec sa subdivision quand elle est certaine, sinon la racine seule ; le contrôle le vérifie.
  function complete(code, modele) {
    var n = chiffres(modele).length;
    if (n < 3 || n !== modele.length) n = 6;
    while (code.length < n) code += "0";
    return code;
  }
  function nomDe(code) { var k = court(chiffres(code)); for (var n = k.length; n >= 2; n--) if (C[k.slice(0, n)]) return C[k.slice(0, n)][0]; return ""; }
  function somme(l) { return l.reduce(function (t, x) { return t + x.montant; }, 0); }

  // ---- Relevé -------------------------------------------------------------------------------
  // Lignes concernées et résultat par niveau. Écritures de clôture, à-nouveaux de gestion et lignes hors exercice écartés.
  function releve(rN, rP, ex) {
    var toutes = F.sansCloture(rN.lignes), rd = rang(ex.debut), rf = rang(ex.fin), arrete = 0, hors = 0, vus = {};
    var niv = {}, lignes = [], bilan = {}, ordre = [];
    NIVEAUX.forEach(function (n) { niv[n[0]] = { produits: 0, charges: 0 }; });
    toutes.forEach(function (l) {
      var an = F.estAN(l), r = rang(l.date), g = gestion(l.compte), dedans = an ? r <= rf : r >= rd && r <= rf;
      if (dedans && !an && r > arrete) arrete = r;
      var x = regle(l.compte) || !g && REGLES.some(function (y) { return y.si && l.compte.indexOf(y.racine) === 0; });
      if (!dedans) { if (x && x !== true && !an) hors++; return; }
      if (an && g) return;
      if (g) niv[niveau(l.compte)][l.compte.charAt(0) === "7" ? "produits" : "charges"] += l.compte.charAt(0) === "7" ? l.credit - l.debit : l.debit - l.credit;
      if (!x) return;
      if (!g) {   // compte de bilan : une seule ligne, son solde à la clôture
        var b = bilan[l.compte];
        if (!b) { b = bilan[l.compte] = { compte: l.compte, nom: l.compteLib, date: ex.fin, journal: "", piece: "", libelle: "Solde à la clôture", montant: 0 }; ordre.push(b); }
        if (!b.nom) b.nom = l.compteLib;
        b.montant += l.credit - l.debit;
        return;
      }
      if (l.credit === l.debit) return;
      lignes.push({ compte: l.compte, nom: l.compteLib, date: l.date, journal: l.journal, piece: l.piece, num: l.num, libelle: l.libelle, montant: l.credit - l.debit });
    });
    lignes = lignes.concat(ordre.filter(function (b) { return regle(b.compte, b); }));
    lignes.forEach(function (l) {
      var k = gestion(l.compte) ? [l.compte, rang(l.date), l.journal, l.num || "", l.piece, l.libelle, l.montant].join("|") : [l.compte, rang(ex.fin), "solde", l.montant].join("|");
      vus[k] = (vus[k] || 0) + 1;
      l.cle = vus[k] > 1 ? k + "#" + vus[k] : k;
      delete l.num;
    });
    var avant = null;
    if (rP) {
      avant = {};
      F.sansCloture(rP.lignes).forEach(function (l) { if (gestion(l.compte) && !F.estAN(l) && regle(l.compte)) { var k = court(l.compte); avant[k] = (avant[k] || 0) + l.credit - l.debit; } });
    }
    var fin = ex.fin;
    return { v: 1, siren: rN.siren || "", debut: ex.debut, fin: fin, arrete: arrete, complet: arrete >= fin.a * 10000 + fin.m * 100 + 1, niveaux: niv, lignes: lignes, avant: avant, hors: hors };
  }

  // Compte de remplacement refusé : motif, ou "".
  function refus(ligne, compte) {
    var c = String(compte || "").trim();
    if (!/^\d{3,}[0-9A-Z]*$/i.test(c)) return "Saisissez un numéro de compte d'au moins trois chiffres.";
    if (c === ligne.compte) return "C'est déjà le compte de la ligne.";
    if (gestion(ligne.compte) && !gestion(c)) return "Ce compte n'est pas un compte de charge ou de produit : l'écriture changerait le résultat net. À passer à part.";
    if (!gestion(ligne.compte) && c.charAt(0) !== ligne.compte.charAt(0)) return "Choisissez un compte de la même classe : cette écriture ne corrige qu'un numéro.";
    var r = regle(c);
    if (r && (r.etat === "supprime" || r.etat === "renumerote" || r.etat === "inconnu" || r.etat === "cours" || r.etat === "preciser" && r.vers.length)) return "Le compte " + c + " n'est pas prévu au plan à la clôture : choisissez-en un autre.";
    return r && niveau(c) === "exceptionnel" ? "Pour rester en exceptionnel, choisissez « Garder en exceptionnel » et donnez le motif." : "";
  }
  // Compte où une ligne gardée en exceptionnel doit se trouver : le sien s'il existe encore, sinon le 678800 ou le 778000
  // du plan de comptes du site.
  function compteGarde(ligne) {
    var r = regle(ligne.compte);
    if (r.etat === "condition" || r.etat === "fiscal") return ligne.compte;
    return complete(ligne.compte.charAt(0) === "7" ? "778" : "678800", ligne.compte);
  }
  // Comptes possibles d'une ligne, et celui que désigne le compte ou le libellé (un seul, sinon aucun). L'intitulé du compte
  // n'est pas un indice : « autres qu'impôts sur les bénéfices » y dit le contraire de ses mots.
  function propositions(ligne) {
    var r = regle(ligne.compte, ligne), t = simple(ligne.libelle).replace(/\b(autres? qu|sauf |hors ).*?(benefices?|societes?|\bis\b)/g, " ");
    var l = r.vers.map(function (k) { return { code: k, compte: complete(k, ligne.compte), nom: C[k][0], ref: C[k][1], mot: !!(C[k][2] && C[k][2].test(t)) }; });
    var mots = l.filter(function (x) { return x.mot; });
    var choix = l.length === 1 && (r.reserve !== "indice" || l[0].mot) ? l[0] : mots.length === 1 ? mots[0] : null;
    return { liste: l, choix: choix, pourquoi: !choix ? "" : r.reserve === "doute" ? "à vérifier" : l.length > 1 || r.reserve ? "d'après le libellé, à confirmer" : "équivalent de ce compte" };
  }

  // Compte soldé : vrai si ses débits et ses crédits n'ont rien en commun. Une extourne se reconnaît à son mot ou à un mot
  // partagé avec l'écriture d'origine.
  function melange(lignes) {
    var mots = function (sens) { var o = {}; lignes.forEach(function (l) { if (l.montant * sens > 0) (simple(l.libelle).match(/[a-z]{4,}/g) || []).forEach(function (m) { o[m.replace(/s$/, "")] = true; }); }); return o; };
    if (lignes.some(function (l) { return /extourne|annul|contre.?pass|reimput|reclass|solde/.test(simple(l.libelle)); })) return false;
    var a = mots(-1), b = mots(1);
    return !Object.keys(a).some(function (m) { return b[m]; });
  }

  // ---- Conclusion ---------------------------------------------------------------------------
  function conclut(rel, decisions, o) {
    decisions = decisions || {}; o = o || {};
    var ouvert = rang(rel.debut) >= OUVERTURE, r = { ouvert: ouvert, anticipe: !ouvert && !!o.option, applicable: ouvert || !!o.option, comptes: [], niveaux: [], ecritures: [], nb: { trancher: 0, garde: 0, reclasse: 0, regarder: 0 } };
    if (!r.applicable) return r;
    var par = {};
    rel.lignes.forEach(function (l) {
      var c = par[l.compte];
      if (!c) { c = par[l.compte] = { compte: l.compte, nom: l.nom, regle: regle(l.compte, l), avis: "", lignes: [] }; r.comptes.push(c); }
      if (!c.nom) c.nom = l.nom;
      c.lignes.push(l);
    });
    r.comptes.sort(function (a, b) { return a.compte < b.compte ? -1 : 1; });
    var mouv = {}, ordre = [], effets = {};
    NIVEAUX.forEach(function (n) { effets[n[0]] = []; });
    r.comptes.forEach(function (c) {
      var g = gestion(c.compte);
      c.solde = somme(c.lignes);
      c.debit = 0; c.credit = 0;
      c.lignes.forEach(function (l) { if (l.montant < 0) c.debit -= l.montant; else c.credit += l.montant; });
      c.etat = !c.solde && !(g && melange(c.lignes)) ? "solde" : c.regle.etat;
      if (!c.solde && c.etat !== "solde") c.avis = "Solde nul, mais les débits et les crédits ne semblent pas de même nature : à regarder ligne par ligne.";
      c.garde = g && c.regle.etat !== "renumerote" && niveau(c.compte) === "exceptionnel";
      // Demande une décision : tout compte non soldé, sauf écriture fiscale, racine d'un autre règlement, compte sans
      // remplaçant, et 672 ou 772 d'un exercice encore en cours.
      c.decision = c.etat === "supprime" || c.etat === "preciser" ? c.regle.vers.length > 0 : c.etat === "renumerote" || c.etat === "condition" || c.etat === "cours" && rel.complet;
      c.regarder = !c.decision && (c.etat === "inconnu" || c.etat === "preciser" || c.etat === "supprime" || c.etat === "cours");
      c.avant = rel.avant && g ? rel.avant[court(c.compte)] || 0 : null;
      c.resume = { trancher: 0, garde: 0, reclasse: 0 };
      c.lignes = c.lignes.map(function (l) {
        var d = c.decision && decisions[l.cle] || null, x = Object.assign({}, l, { statut: c.decision ? "trancher" : "", vers: "", manque: "", motif: null });
        if (d && d.d === "vers") {
          x.manque = d.c ? refus(l, d.c) : "Saisissez le compte.";
          if (!x.manque) { x.statut = "reclasse"; x.vers = String(d.c).trim(); }
        } else if (d && d.d === "garder" && c.garde) {
          var m = MOTIFS.filter(function (y) { return y.cle === d.m; })[0];
          x.manque = !m ? "Choisissez le motif." : m.demande && !String(d.t || "").trim() ? m.demande + "." : "";
          if (!x.manque) { x.statut = "garde"; x.motif = m; x.explication = String(d.t || "").trim(); x.vers = compteGarde(l) === l.compte ? "" : compteGarde(l); }
        }
        if (x.statut) { c.resume[x.statut]++; r.nb[x.statut]++; }
        if (x.vers) {
          var k = l.compte + ">" + x.vers, y = mouv[k];
          if (!y) { y = mouv[k] = { de: l.compte, vers: x.vers, montant: 0, nb: 0 }; ordre.push(y); }
          y.montant += l.montant; y.nb++;
        }
        return x;
      });
      if (c.regarder) r.nb.regarder++;
    });
    // Le 4482 d'aujourd'hui ne doit pas recevoir le 4487 par-dessus les congés à payer de l'ancien plan.
    if (r.comptes.some(function (c) { return c.regle.racine === "4482"; })) r.comptes.forEach(function (c) {
      if (c.regle.racine === "4487") c.avis = "Le 4482 de ce dossier porte sans doute encore des charges fiscales sur congés à payer : reclassez-les d'abord au 44811, pour ne pas mélanger les deux.";
    });
    // Écriture : l'ancien compte est soldé des lignes tranchées, le nouveau les reçoit dans le même sens.
    r.mouvements = ordre.filter(function (m) { return m.montant; });
    r.mouvements.forEach(function (m, i) {
      var v = Math.abs(m.montant), lib = "Reclassement du " + m.de + " au " + m.vers, date = dateFr(rel.fin), piece = "RECL" + (i + 1);
      r.ecritures.push({ date: date, piece: piece, compte: m.montant < 0 ? m.vers : m.de, libelle: lib, debit: v, credit: null, debut: true },
        { date: date, piece: piece, compte: m.montant < 0 ? m.de : m.vers, libelle: lib, debit: null, credit: v });
      var a = niveau(m.de), b = niveau(m.vers);
      if (a !== b) { effets[a].push(["−", "Sort du " + m.de + ", vers le " + m.vers, m.montant]); effets[b].push(["+", "Vient du " + m.de + ", au " + m.vers, m.montant]); }
    });
    // Résultats par niveau : avant, effet, après.
    NIVEAUX.forEach(function (n) {
      var x = rel.niveaux[n[0]], avant = x.produits - x.charges, effet = 0;
      effets[n[0]].forEach(function (e) { effet += e[0] === "−" ? -e[2] : e[2]; });
      if (n[0] === "commun" && !x.produits && !x.charges && !effet) return;
      r.niveaux.push({ cle: n[0], nom: n[1], produits: x.produits, charges: x.charges, avant: avant, effet: effet, apres: avant + effet, detail: effets[n[0]] });
    });
    r.net = { avant: 0, effet: 0, apres: 0 };
    r.niveaux.forEach(function (n) { r.net.avant += n.avant; r.net.effet += n.effet; r.net.apres += n.apres; });
    return r;
  }

  // Exemple fictif, montré tant qu'aucune comptabilité n'est ouverte. Une ligne est tranchée, pour montrer l'effet.
  function exemple() {
    var n = 0, lignes = [], d = function (j, m) { return { a: 2025, m: m, j: j }; };
    var e = function (date, journal, piece, libelle, comptes) {
      n++;
      comptes.forEach(function (c) { lignes.push({ journal: journal, journalLib: "", num: String(n), date: date, compte: c[0], compteLib: c[1], aux: "", auxLib: "", piece: piece, libelle: libelle, debit: c[2], credit: c[3], lettrage: "" }); });
    };
    e(d(31, 12), "VE", "VE12", "Prestations de l'année", [["411000", "Clients", 14400000, 0], ["706000", "Prestations de services", 0, 12000000], ["445710", "TVA collectée", 0, 2400000]]);
    e(d(31, 12), "OD", "SA12", "Salaires et cotisations", [["641000", "Salaires", 6800000, 0], ["421000", "Personnel", 0, 6800000]]);
    e(d(30, 6), "BQ", "BQ06", "Intérêts de l'emprunt", [["661160", "Intérêts des emprunts", 124000, 0], ["512000", "Banque", 0, 124000]]);
    e(d(15, 9), "OD", "OD09", "Cession utilitaire - valeur nette comptable", [["675200", "Valeurs des actifs corporels cédés", 420000, 0], ["218200", "Matériel de transport", 0, 420000]]);
    e(d(15, 9), "OD", "OD09", "Cession utilitaire - prix de vente", [["462000", "Créances sur cessions", 650000, 0], ["775200", "Cession d'immobilisation corporelle", 0, 650000]]);
    e(d(12, 3), "BQ", "BQ03", "Amende stationnement", [["671800", "Charges exceptionnelles diverses", 13500, 0], ["512000", "Banque", 0, 13500]]);
    e(d(4, 11), "BQ", "BQ11", "Régularisation dossier 2024", [["671800", "Charges exceptionnelles diverses", 98000, 0], ["512000", "Banque", 0, 98000]]);
    e(d(20, 5), "BQ", "BQ05", "IJSS mai", [["512000", "Banque", 86000, 0], ["791000", "Transferts de charges d'exploitation", 0, 86000]]);
    e(d(31, 12), "OD", "OD12", "Subvention d'investissement virée au résultat", [["139000", "Subventions inscrites au résultat", 150000, 0], ["777000", "Quote-part des subventions", 0, 150000]]);
    e(d(31, 12), "OD", "OD12", "Amortissement dérogatoire de l'exercice", [["687250", "Dot. amortissements dérogatoires", 60000, 0], ["145000", "Amortissements dérogatoires", 0, 60000]]);
    var rel = releve({ lignes: lignes, siren: "" }, null, { debut: d(1, 1), fin: d(31, 12) }), dec = {};
    rel.exemple = true;
    rel.lignes.forEach(function (l) { if (l.compte === "675200") dec[l.cle] = { d: "vers", c: "657200" }; if (l.compte === "775200") dec[l.cle] = { d: "vers", c: "757200" }; });
    return { releve: rel, decisions: dec };
  }

  var api = { releve: releve, conclut: conclut, propositions: propositions, regle: regle, refus: refus, niveau: niveau, compteGarde: compteGarde, nomDe: nomDe, exemple: exemple,
              REGLES: REGLES, COMPTES: C, RACINES: RACINES, MOTIFS: MOTIFS, ETATS: ETATS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MoteurExceptionnel = api;
})(typeof window !== "undefined" ? window : this);
