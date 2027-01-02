/* Le Fil d’Ariane — données publiées chaque mois, reprises par plusieurs pages.
   Fichier tenu à jour par la tâche planifiée mensuelle « maj-donnees-mini-outils » :
   chaque bloc indique sa source et la date de sa dernière vérification.
   Pour ajouter une donnée suivie : un bloc ici, et sa consigne dans la tâche planifiée. */
window.DONNEES_MENSUELLES = {

  // Taux maximal des intérêts déductibles sur comptes courants d'associés (CGI, art. 39-1-3°),
  // pour un exercice de 12 mois, selon la date de clôture.
  // Chaque ligne : [première date de clôture, dernière date de clôture, taux en %], dates AAAA-MM-JJ,
  // de la plus ancienne à la plus récente. Ajouter les nouvelles lignes à la fin.
  // Quatrième valeur, facultative : la source d'un taux annoncé mais pas encore lu sur service-public.fr ni au BOFiP.
  // Les pages l'affichent « à confirmer » ; après lecture de la source officielle, la retirer et dater verifieLe.
  tauxMaxDeductible: {
    source: "https://entreprendre.service-public.gouv.fr/vosdroits/F32966",
    verifieLe: "2027-01-02",
    lignes: [
      ["2025-10-31", "2025-11-29", 4.73],
      ["2025-11-30", "2025-12-30", 4.64],
      ["2025-12-31", "2026-01-30", 4.55],
      ["2026-01-31", "2026-02-27", 4.49],
      ["2026-02-28", "2026-03-30", 4.44],
      ["2026-03-31", "2026-04-29", 4.39],
      ["2026-04-30", "2026-05-30", 4.37],
      ["2026-05-31", "2026-06-29", 4.34],
      ["2026-06-30", "2026-07-30", 4.33],
      ["2026-07-31", "2026-08-30", 4.33],
      ["2026-08-31", "2026-09-29", 4.33],
      ["2026-09-30", "2026-10-30", 4.40],
      ["2026-10-31", "2026-11-29", 4.43],
      ["2026-11-30", "2026-12-30", 4.45],
      ["2026-12-31", "2027-01-30", 4.54, "LégiFiscal, brève du 1er janvier 2027"]
    ]
  },

  // Indices trimestriels des loyers publiés par l'Insee, repris par revalorisation-loyer.html.
  // Chaque série : son nom, son identifiant dans la banque de données macroéconomiques de l'Insee
  // (idBdm : page https://www.insee.fr/fr/statistiques/serie/<idBdm>) et ses valeurs par année,
  // trimestres T1 à T4 dans l'ordre. Un trimestre qui paraît s'ajoute à la fin de son année ;
  // le premier trimestre d'une année ouvre une nouvelle ligne.
  indicesLoyers: {
    source: "https://www.insee.fr/fr/statistiques/serie/",
    verifieLe: "2026-11-21",
    // releveLe : 3e trimestre 2026 (Insee, 16 décembre 2026) repris de plusieurs sites concordants, pages de l'Insee non ouvertes.
    // Après lecture des séries de l'Insee : porter la date dans verifieLe et vider releveLe.
    releveLe: "2027-01-01",
    series: {
      ILC: { nom: "Indice des loyers commerciaux (ILC)", idBdm: "001532540", valeurs: {
        2018: [111.87, 112.59, 113.45, 114.06], 2019: [114.64, 115.21, 115.60, 116.16], 2020: [116.23, 115.42, 115.70, 115.79],
        2021: [116.73, 118.41, 119.70, 118.59], 2022: [120.61, 123.65, 126.13, 126.05], 2023: [128.68, 131.81, 133.66, 132.63],
        2024: [134.58, 136.72, 137.71, 135.30], 2025: [135.87, 136.81, 137.09, 134.62], 2026: [135.26, 137.16, 138.50] } },
      ILAT: { nom: "Indice des loyers des activités tertiaires (ILAT)", idBdm: "001617112", valeurs: {
        2018: [111.45, 112.01, 112.74, 113.30], 2019: [113.88, 114.47, 114.85, 115.43], 2020: [115.53, 114.33, 114.23, 114.06],
        2021: [114.87, 116.46, 117.61, 118.97], 2022: [120.73, 122.65, 124.53, 126.66], 2023: [128.59, 130.64, 132.15, 133.69],
        2024: [135.13, 136.45, 137.12, 137.29], 2025: [137.29, 137.15, 137.07, 137.21], 2026: [137.42, 138.01, 138.82] } },
      ICC: { nom: "Indice du coût de la construction (ICC)", idBdm: "000008630", valeurs: {
        2018: [1671, 1699, 1733, 1703], 2019: [1728, 1746, 1746, 1769], 2020: [1770, 1753, 1765, 1795],
        2021: [1822, 1821, 1886, 1886], 2022: [1948, 1966, 2037, 2052], 2023: [2077, 2123, 2106, 2162],
        2024: [2227, 2205, 2143, 2108], 2025: [2146, 2086, 2056, 2058], 2026: [2084, 2103, 2113] } }
    }
  },

  // Taux de l'intérêt légal, fixé pour chaque semestre civil par arrêté (fin juin et fin décembre),
  // repris par penalites-retard.html et taux-interet-legal.html.
  // Chaque ligne : [année, semestre (1 ou 2), taux en % quand le créancier est un particulier
  // (personne physique n'agissant pas pour des besoins professionnels), taux en % pour les autres
  // créanciers (professionnels)], du semestre le plus ancien au plus récent.
  // Ajouter les nouvelles lignes à la fin.
  tauxInteretLegal: {
    source: "https://www.service-public.gouv.fr/particuliers/vosdroits/F783",
    verifieLe: "2026-11-28",
    lignes: [
      [2015, 1, 4.06, 0.93],
      [2015, 2, 4.29, 0.99],
      [2016, 1, 4.54, 1.01],
      [2016, 2, 4.35, 0.93],
      [2017, 1, 4.16, 0.90],
      [2017, 2, 3.94, 0.90],
      [2018, 1, 3.73, 0.89],
      [2018, 2, 3.60, 0.88],
      [2019, 1, 3.40, 0.86],
      [2019, 2, 3.26, 0.87],
      [2020, 1, 3.15, 0.87],
      [2020, 2, 3.11, 0.84],
      [2021, 1, 3.14, 0.79],
      [2021, 2, 3.12, 0.76],
      [2022, 1, 3.13, 0.76],
      [2022, 2, 3.15, 0.77],
      [2023, 1, 4.47, 2.06],
      [2023, 2, 6.82, 4.22],
      [2024, 1, 8.01, 5.07],
      [2024, 2, 8.16, 4.92],
      [2025, 1, 7.21, 3.71],
      [2025, 2, 6.65, 2.76],
      [2026, 1, 6.67, 2.62],
      [2026, 2, 6.84, 2.75],
      [2027, 1, 7.57, 3.33]
    ]
  },

  // Taux des opérations principales de refinancement de la Banque centrale européenne en vigueur le
  // 1er janvier (premier semestre) et le 1er juillet (second semestre), repris par penalites-retard.html :
  // majoré de 10 points, il fait le taux des pénalités entre professionnels quand rien n'est prévu
  // (code de commerce, art. L. 441-10).
  // Chaque ligne : [année, semestre (1 ou 2), taux en %, date d'effet de ce taux], du plus ancien au
  // plus récent. Ajouter une ligne début janvier et début juillet, d'après le tableau de la BCE. Un
  // semestre absent bloque le calcul : ne jamais l'ajouter avant que le taux de cette date soit connu.
  tauxRefinancementBCE: {
    source: "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/key_ecb_interest_rates/html/index.fr.html",
    // releveLe : taux lus dans des extraits de recherche des sites de la BCE et de la Banque de France, pages non ouvertes.
    // Après lecture du tableau de la BCE, porter la date du jour dans verifieLe (AAAA-MM-JJ) : la page dira « vérifié ».
    verifieLe: "",
    releveLe: "2026-12-30",
    lignes: [
      [2015, 1, 0.05, "2014-09-10"],
      [2015, 2, 0.05, "2014-09-10"],
      [2016, 1, 0.05, "2014-09-10"],
      [2016, 2, 0.00, "2016-03-16"],
      [2017, 1, 0.00, "2016-03-16"],
      [2017, 2, 0.00, "2016-03-16"],
      [2018, 1, 0.00, "2016-03-16"],
      [2018, 2, 0.00, "2016-03-16"],
      [2019, 1, 0.00, "2016-03-16"],
      [2019, 2, 0.00, "2016-03-16"],
      [2020, 1, 0.00, "2016-03-16"],
      [2020, 2, 0.00, "2016-03-16"],
      [2021, 1, 0.00, "2016-03-16"],
      [2021, 2, 0.00, "2016-03-16"],
      [2022, 1, 0.00, "2016-03-16"],
      [2022, 2, 0.00, "2016-03-16"],
      [2023, 1, 2.50, "2022-12-21"],
      [2023, 2, 4.00, "2023-06-21"],
      [2024, 1, 4.50, "2023-09-20"],
      [2024, 2, 4.25, "2024-06-12"],
      [2025, 1, 3.15, "2024-12-18"],
      [2025, 2, 2.15, "2025-06-11"],
      [2026, 1, 2.15, "2025-06-11"],
      [2026, 2, 2.40, "2026-06-17"],
      [2027, 1, 2.90, "2026-12-23"]
    ]
  },

  // Droits de mutation à titre onéreux : taux du droit départemental voté par chaque département
  // (CGI, art. 1594 D ; loi de finances pour 2025, art. 116, jusqu'à 5 % du 1er avril 2025 au
  // 31 mars 2028). Taux global = taux départemental × 1,0237 (frais d'assiette) + 1,20 % (taxe
  // communale). Bloc écrit par scripts/maj-dmto.py : ne pas le modifier à la main.
  // Chaque ligne : [code, département, taux départemental en %].
  dmto: {
    source: "https://www.impots.gouv.fr/sites/default/files/media/1_metier/3_partenaire/notaires/dmto/dmto_2026-06.pdf",
    bareme: "2026-06-01",
    verifieLe: "2026-12-12",
    lignes: [
      ["01", "Ain", 5.00],
      ["02", "Aisne", 5.00],
      ["03", "Allier", 5.00],
      ["04", "Alpes-de-Haute-Provence", 5.00],
      ["05", "Hautes-Alpes", 4.50],
      ["06", "Alpes-Maritimes", 4.50],
      ["07", "Ardèche", 4.50],
      ["08", "Ardennes", 5.00],
      ["09", "Ariège", 5.00],
      ["10", "Aube", 5.00],
      ["11", "Aude", 5.00],
      ["12", "Aveyron", 5.00],
      ["13", "Bouches-du-Rhône", 5.00],
      ["14", "Calvados", 5.00],
      ["15", "Cantal", 5.00],
      ["16", "Charente", 4.50],
      ["17", "Charente-Maritime", 5.00],
      ["18", "Cher", 5.00],
      ["19", "Corrèze", 5.00],
      ["20", "Collectivité territoriale unique de Corse", 5.00],
      ["21", "Côte-d'Or", 5.00],
      ["22", "Côtes-d'Armor", 5.00],
      ["23", "Creuse", 5.00],
      ["24", "Dordogne", 5.00],
      ["25", "Doubs", 5.00],
      ["26", "Drôme", 4.50],
      ["27", "Eure", 5.00],
      ["28", "Eure-et-Loir", 5.00],
      ["29", "Finistère", 5.00],
      ["30", "Gard", 5.00],
      ["31", "Haute-Garonne", 5.00],
      ["32", "Gers", 5.00],
      ["33", "Gironde", 5.00],
      ["34", "Hérault", 5.00],
      ["35", "Ille-et-Vilaine", 5.00],
      ["36", "Indre", 3.80],
      ["37", "Indre-et-Loire", 5.00],
      ["38", "Isère", 5.00],
      ["39", "Jura", 5.00],
      ["40", "Landes", 5.00],
      ["41", "Loir-et-Cher", 5.00],
      ["42", "Loire", 5.00],
      ["43", "Haute-Loire", 5.00],
      ["44", "Loire-Atlantique", 5.00],
      ["45", "Loiret", 5.00],
      ["46", "Lot", 5.00],
      ["47", "Lot-et-Garonne", 5.00],
      ["48", "Lozère", 4.50],
      ["49", "Maine-et-Loire", 5.00],
      ["50", "Manche", 5.00],
      ["51", "Marne", 5.00],
      ["52", "Haute-Marne", 5.00],
      ["53", "Mayenne", 5.00],
      ["54", "Meurthe-et-Moselle", 5.00],
      ["55", "Meuse", 5.00],
      ["56", "Morbihan", 5.00],
      ["57", "Moselle", 5.00],
      ["58", "Nièvre", 5.00],
      ["59", "Nord", 5.00],
      ["60", "Oise", 4.50],
      ["61", "Orne", 5.00],
      ["62", "Pas-de-Calais", 5.00],
      ["63", "Puy-de-Dôme", 5.00],
      ["64", "Pyrénées-Atlantiques", 5.00],
      ["65", "Hautes-Pyrénées", 4.50],
      ["66", "Pyrénées-Orientales", 5.00],
      ["67/68", "Collectivité européenne d’Alsace", 5.00],
      ["69", "Métropole de Lyon", 5.00],
      ["69", "Rhône (hors métropole de Lyon)", 5.00],
      ["70", "Haute-Saône", 5.00],
      ["71", "Saône-et-Loire", 4.50],
      ["72", "Sarthe", 5.00],
      ["73", "Savoie", 5.00],
      ["74", "Haute-Savoie", 5.00],
      ["75", "Paris", 5.00],
      ["76", "Seine-Maritime", 5.00],
      ["77", "Seine-et-Marne", 5.00],
      ["78", "Yvelines", 5.00],
      ["79", "Deux-Sèvres", 5.00],
      ["80", "Somme", 5.00],
      ["81", "Tarn", 5.00],
      ["82", "Tarn-et-Garonne", 5.00],
      ["83", "Var", 5.00],
      ["84", "Vaucluse", 5.00],
      ["85", "Vendée", 5.00],
      ["86", "Vienne", 5.00],
      ["87", "Haute-Vienne", 5.00],
      ["88", "Vosges", 5.00],
      ["89", "Yonne", 5.00],
      ["90", "Territoire-de-Belfort", 5.00],
      ["91", "Essonne", 5.00],
      ["92", "Hauts-de-Seine", 5.00],
      ["93", "Seine-Saint-Denis", 5.00],
      ["94", "Val-de-Marne", 5.00],
      ["95", "Val-d'Oise", 5.00],
      ["971", "Guadeloupe", 4.50],
      ["972", "Martinique", 5.00],
      ["973", "Collectivité territoriale de Guyane", 5.00],
      ["974", "La Réunion", 5.00],
      ["976", "Mayotte", 4.50]
    ]
  }

};
