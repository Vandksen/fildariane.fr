// Contrôles du moteur du récapitulatif des déclarations CA3.
// À lancer depuis la racine du dépôt : node scripts/controle-ca3.js
// Textes construits sur les deux présentations lues : récapitulatif imprimé depuis
// impots.gouv.fr (EFI) et formulaire 3310-CA3 imprimé par le logiciel (EDI), avec les écarts
// que rend lecteur.js (deux espaces ou plus entre deux colonnes).
"use strict";
var C = require("../ca3-moteur.js");
var echecs = 0;
function verifie(nom, obtenu, attendu) {
  var bon = JSON.stringify(obtenu) === JSON.stringify(attendu);
  if (!bon) echecs++;
  console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : obtenu " + JSON.stringify(obtenu) + ", attendu " + JSON.stringify(attendu)));
}

// --- Montants ---
verifie("montant 125 000", C.centimes("125 000"), 12500000);
verifie("montant 1 234,56", C.centimes("1 234,56"), 123456);
verifie("montant 1.234", C.centimes("1.234"), 123400);
verifie("montant négatif (1 200)", C.centimes("(1 200)"), -120000);
verifie("cellule à deux montants", C.montantsCellule("125 000 25 000"), [12500000, 2500000]);
verifie("cellule de texte", C.montantsCellule("Taux normal 20 %"), null);

// --- Récapitulatif EFI (impots.gouv.fr) ---
var efi = [
  "N° 3310-CA3",
  "Taxe sur la valeur ajoutée et taxes assimilées  Régime du réel normal – mini réel",
  "Dénomination : SARL EXEMPLE",
  "N° SIRET : 123 456 789 00012",
  "Période d'imposition : Janvier 2026",
  "A  MONTANT DES OPÉRATIONS RÉALISÉES",
  "A1  Ventes, prestations de services  125 000",
  "F2  Livraisons intracommunautaires à destination d'une personne assujettie  8 000",
  "B  DÉCOMPTE DE LA TVA À PAYER",
  "Base hors taxe  Taxe due",
  "08  Taux normal 20 %  100 000  20 000",
  "9B  Taux réduit 10 %  25 000  2 500",
  "16  Total de la TVA brute due (lignes 08 à 5B)  22 500",
  "19  Biens constituant des immobilisations  1 200",
  "20  Autres biens et services  4 300",
  "23  Total TVA déductible (lignes 19 à 2C)  5 500",
  "TD  TVA due (ligne 16 - ligne 23)  17 000",
  "28  TVA nette due (ligne TD - ligne X5)  17 000",
  "32  Total à payer  17 000"
];
var d = C.lire(efi, "efi.pdf");
verifie("EFI : une déclaration", d.length, 1);
d = d[0];
verifie("EFI : présentation", d.presentation, "recapitulatif");
verifie("EFI : période janvier 2026", C.libellePeriode(d.periode), "janvier 2026");
verifie("EFI : SIRET", d.siret, "12345678900012");
verifie("EFI : nom", d.nom, "SARL EXEMPLE");
verifie("EFI : A1", d.v.A1, { m: 12500000 });
verifie("EFI : 08", d.v["08"], { base: 10000000, taxe: 2000000 });
verifie("EFI : 9B", d.v["9B"], { base: 2500000, taxe: 250000 });
verifie("EFI : 20", d.v["20"], { m: 430000 });
verifie("EFI : 32", d.v["32"], { m: 1700000 });
var a = C.analyser(d);
verifie("EFI : contrôles sans écart", a.controles.map(function (c) { return c.ok; }), [true]);
var r = C.recapitulatif([d]);
verifie("EFI : 12 mois affichés", r.lignes.length, 12);
verifie("EFI : janvier B 20 %", r.lignes[0].cols.B, 10000000);
verifie("EFI : janvier C 10 %", r.lignes[0].cols.C, 2500000);
verifie("EFI : janvier H non imposable, livraisons intracom. F2 comprises", r.lignes[0].cols.H, 800000);
verifie("EFI : janvier I intraco (acquisitions B2, aucune ici)", r.lignes[0].cols.I, 0);
verifie("EFI : janvier J total", r.lignes[0].cols.J, 13300000);
verifie("EFI : janvier K TVA brute", r.lignes[0].cols.K, 2250000);
verifie("EFI : janvier L ABS", r.lignes[0].cols.L, 430000);
verifie("EFI : janvier M immo", r.lignes[0].cols.M, 120000);
verifie("EFI : janvier O net à payer", r.lignes[0].cols.O, 1700000);
verifie("EFI : 11 mois manquants signalés", /Déclarations manquantes : février/.test(r.alertes[0] || ""), true);

// --- Formulaire imprimé par le logiciel (EDI), trimestriel, crédit ---
var edi = [
  "N°3310-CA3-SD",
  "TAXE SUR LA VALEUR AJOUTÉE ET TAXES ASSIMILÉES",
  "PÉRIODE DE DÉCLARATION Du  01 / 04 / 2026  au  30 / 06 / 2026",
  "Nom ou dénomination  MIRABELLE ENTREPRISE",
  "N° d'identification de l'établissement (SIRET) |9|8|7|6|5|4|3|2|1| |0|0|0|1|8|",
  "A1   Ventes, prestations de services     0979   30 000      E1   Exportations hors UE     0032   …………………",
  "A2   Autres opérations imposables        0981   …………………     E2   Autres opérations non imposables   0033   1 500",
  "B2   Acquisitions intracommunautaires    0031   10          F1   Acquisitions intracommunautaires   0055   …………………",
  "08   Taux normal 20 %      0207    10 010     2 002",
  "09   Taux réduit 5,5 %     0105    …………………   …………………",
  "9B   Taux réduit 10 %      0151    20 000     2 000",
  "16    Total de la TVA brute due (lignes 08 à 5B)      4 002",
  "17    Dont TVA sur acquisitions intracommunautaires      0035     2",
  "19    Biens constituant des immobilisations      0703     6 000",
  "20    Autres biens et services       0702     2 500",
  "22    Report du crédit apparaissant ligne 27 de la précédente déclaration     8001     498",
  "23    Total TVA déductible (ligne 19 à 2C)     8 998",
  "25    Crédit de TVA (ligne 23 – ligne 16)     0705     4 996      TD    TVA due (ligne 16 – ligne 23)    8900   …………………",
  "26    Remboursement demandé    8002    …………………",
  "27    Crédit à reporter (ligne 25 – ligne 26)    8003    4 996",
  "28    TVA nette due    8901    0",
  "32    Total à payer    9992    0",
  "0010  0207  0979  0703  0702  8900  0705"
];
d = C.lire(edi, "edi.pdf");
verifie("EDI : une déclaration", d.length, 1);
d = d[0];
verifie("EDI : présentation formulaire", d.presentation, "formulaire");
verifie("EDI : période 2e trimestre", C.libellePeriode(d.periode), "2e trimestre 2026");
verifie("EDI : nom", d.nom, "MIRABELLE ENTREPRISE");
verifie("EDI : SIRET dans les cases", d.siret, "98765432100018");
verifie("EDI : A1 (cadre A sur deux colonnes)", d.v.A1, { m: 3000000 });
verifie("EDI : E2 (colonne de droite)", d.v.E2, { m: 150000 });
verifie("EDI : B2 = 10 € (petit montant après le code)", d.v.B2, { m: 1000 });
verifie("EDI : E1 vide non lu", d.v.E1, undefined);
verifie("EDI : 08", d.v["08"], { base: 1001000, taxe: 200200 });
verifie("EDI : 09 vide non lu", d.v["09"], undefined);
verifie("EDI : 22", d.v["22"], { m: 49800 });
verifie("EDI : 25", d.v["25"], { m: 499600 });
verifie("EDI : TD vide", d.v.TD, undefined);
a = C.analyser(d);
verifie("EDI : contrôles sans écart", a.controles.map(function (c) { return c.texte; }), ["Totaux cohérents (lignes 16, 23, TD ou 25, 27, 28 et 32)."]);
r = C.recapitulatif([d]);
verifie("EDI : 4 trimestres affichés", r.lignes.length, 4);
verifie("EDI : T2 crédit P", r.lignes[1].cols.P, 499600);
verifie("EDI : T2 report Q", r.lignes[1].cols.Q, 49800);
verifie("EDI : T2 non impo H", r.lignes[1].cols.H, 150000);
verifie("EDI : T2 net à payer O", r.lignes[1].cols.O, 0);

// --- Écart détecté ---
var faux = efi.slice();
faux[faux.indexOf("16  Total de la TVA brute due (lignes 08 à 5B)  22 500")] = "16  Total de la TVA brute due (lignes 08 à 5B)  23 500";
a = C.analyser(C.lire(faux)[0]);
verifie("Écart sur la ligne 16 signalé", a.controles.some(function (c) { return !c.ok && /Ligne 16/.test(c.texte); }), true);
var tauxFaux = efi.slice();
tauxFaux[tauxFaux.indexOf("08  Taux normal 20 %  100 000  20 000")] = "08  Taux normal 20 %  100 000  19 000";
a = C.analyser(C.lire(tauxFaux)[0]);
verifie("Taxe ≠ base × taux signalée", a.controles.some(function (c) { return /Ligne 08 : la taxe lue/.test(c.texte); }), true);

// --- Plusieurs déclarations dans un même document ---
var deux = efi.concat(efi.map(function (l) { return l.replace("Janvier 2026", "Février 2026"); }));
d = C.lire(deux);
verifie("Deux déclarations dans un document", d.map(function (x) { return C.libellePeriode(x.periode); }), ["janvier 2026", "février 2026"]);
var det = C.detail(d);
verifie("Détail : première colonne date", det.lignes.map(function (l) { return l.date; }), ["31/01/2026", "28/02/2026"]);
verifie("Détail : totaux de janvier et février (08 base, 20, 32)", [det.totaux.ca308b, det.totaux.ca320, det.totaux.ca332], [20000000, 860000, 3400000]);
verifie("Détail : colonnes", det.colonnes.map(function (c) { return c.titre; }).join(" "), "A1 F2 08 base 08 taxe 9B base 9B taxe 16 19 20 23 25 TD 27 28 32");

// --- CA12 (3517-S) imprimée par ACD ---
// Lignes de texte telles que lecteur.js les rend sur une CA12 réelle (montants fictifs) : les
// montants des lignes 16, 19 et 56 sont imprimés un peu plus haut que leur numéro, celui de la
// ligne 54 un peu plus bas ; le numéro « 04 » termine la ligne de texte de la ligne 01.
var ca12 = [
  "N°3517-S-SD",
  "CA 12 (1)",
  "DÉCLARATION RELATIVE À L'EXERCICE OU À LA PÉRIODE DU 01/01/2025  AU 31/12/2025",
  "Nom ou dénomination  MARCHAL GLOBAL",
  "Si vous n'avez à remplir aucune ligne de ce formulaire (déclaration \"néant\"), veuillez cocher la case à droite  0010",
  "Taux  5%  9005",
  "01 Achats en franchise ......................................  0037  ....................................  04",
  "personne assujettie ......................................  0034  1 200",
  "02 Exportations hors UE .....................................  0032  ....................................",
  "5A  0207  40 000  8 000",
  "Taux nor mal 20 % ..................................",
  "6C Taux r éduit 10 % ........................  0151  5 000  500",
  "13 Autr es opér ations imposables ..........  0981  ......................",
  "TOTAL DE LA TAXE DUE ( lign es 5A à 13 ) ..........................  8 500",
  "16",
  "18 TVA antér ieur ement déduite à r ever ser ...........  0600  ............",
  "TOTAL DE LA TVA BRUTE DUE ( lign es 16 + 17 + 18 + AD ) ................  8 500",
  "19",
  "20  1 500",
  "Déductions sur factur es (1) ................................  0702  ..........",
  "22  1 500",
  "23 TVA déductible sur immobilisations (1) ..................  0703  300",
  "26  1 800",
  "3 99 25  ST  12345678900012",
  "28 TVA due : ( Ligne 19 - ligne 26 ) ou......................  8900  6 700",
  "29 CRÉDIT : ( Ligne 26 - ligne 19 ) ........................  0705  ..........",
  "30 Acomptes payés et/ou r estant dus (Tot.1 + Tot. 2) ......  0018  2 000",
  "33 SOLDE DÛ  si ligne 28 - (lignes 29+30)  0  ou .............  4 700",
  "70B Taxe annuelle sur les émissions de dioxyde de carbone ......  4323  ..........",
  "51 Crédit à reporter (cette somme est à reporter ligne 24  54 TVA nette due (ligne 33-ligne X5) ...  8901  .....",
  "5 700",
  "de la prochaine déclaration CA 12/CA 12 E) ...  8003  ......",
  "Acomptes (cochez les cases correspondant aux acomptes déduits l. 30). Précisez l'année.",
  "4 700",
  "56 TOTAL À PAY ER (lignes 54+55+Z5) 9992 ....................................."
];
d = C.lire(ca12, "ca12.pdf");
verifie("CA12 : une déclaration", d.length, 1);
d = d[0];
verifie("CA12 : formulaire reconnu", d.formulaire, "ca12");
verifie("CA12 : période année 2025", C.libellePeriode(d.periode), "année 2025");
verifie("CA12 : 04 (numéro en fin de ligne)", d.v["04"], { m: 120000 });
verifie("CA12 : 5A (libellé sous les montants)", d.v["5A"], { base: 4000000, taxe: 800000 });
verifie("CA12 : 6C", d.v["6C"], { base: 500000, taxe: 50000 });
verifie("CA12 : 16 (montant au-dessus du numéro)", d.v["16"], { m: 850000 });
verifie("CA12 : 19", d.v["19"], { m: 850000 });
verifie("CA12 : 20", d.v["20"], { m: 150000 });
verifie("CA12 : 23", d.v["23"], { m: 30000 });
verifie("CA12 : 28", d.v["28"], { m: 670000 });
verifie("CA12 : 30", d.v["30"], { m: 200000 });
verifie("CA12 : 33 (le 0 du libellé écarté)", d.v["33"], { m: 470000 });
verifie("CA12 : 54 (montant sous la ligne)", d.v["54"], { m: 570000 });
verifie("CA12 : 56 (montant au-dessus de la ligne)", d.v["56"], { m: 470000 });
verifie("CA12 : en-tête et SIRET non lus comme montants", d.ignorees, []);
verifie("CA12 : aucune alerte de lecture", d.alertesLecture, []);
a = C.analyser(d);
verifie("CA12 : écart ligne 54 signalé (5 700 au lieu de 4 700)", a.controles.map(function (c) { return c.texte.replace(/[\u00a0\u202f]/g, " "); }), ["Ligne 54 lue 5 700 €, alors que la ligne 33 − la ligne X5 donne 4 700 €.", "Ligne 56 lue 4 700 €, alors que les lignes 54 + 55 + Z5 donne 5 700 €."]);
r = C.recapitulatif([d]);
verifie("CA12 : une ligne dans le récapitulatif", r.lignes.length, 1);
verifie("CA12 : colonne Mois avec l'année sur deux chiffres", r.lignes[0].libelle, "année 25");
verifie("CA3 : colonne Mois « janvier 26 »", C.recapitulatif(C.lire(efi)).lignes.map(function (l) { return l.libelle; }).slice(0, 2), ["janvier 26", "février 26"]);
verifie("CA12 : colonnes du modèle (livraisons intracom. 04 en non imposable)", [r.lignes[0].cols.B, r.lignes[0].cols.C, r.lignes[0].cols.H - r.lignes[0].cols.I, r.lignes[0].cols.J, r.lignes[0].cols.K, r.lignes[0].cols.L, r.lignes[0].cols.M, r.lignes[0].cols.O],
        [4000000, 500000, 120000, 4620000, 850000, 150000, 30000, 670000]);

// --- Formulaire 3310-CA3 imprimé par le logiciel : cadre B et bas du formulaire, lignes rendues par lecteur.js ---
// Pièges de cette présentation :
//   - la ligne 12 (ligne libre des DOM) est vide : son numéro « 12 » n'est pas un montant de la ligne 11 ;
//   - « 3310-CA3G » (déclaration de groupe, citée en bas du formulaire) n'ouvre pas une nouvelle déclaration ;
//   - le montant de la ligne 28 est imprimé sur la ligne de texte de AA, dont le code (8005) vient plus bas ;
//   - le crédit de la ligne 25 est collé au libellé de TD (« 0705  76 TD TVA due… »).
function avecEnTete(periode, lignes) { return ["N° 3310-CA3-SD", "TAXE SUR LA VALEUR AJOUTÉE ET TAXES ASSIMILÉES", "PÉRIODE DE DÉCLARATION  " + periode].concat(lignes); }
var juin = avecEnTete("Juin 2026", [
  "B DÉCOMPTE DE LA TV A À PAY ER",
  "TV A BRUTE  Base hors taxe  Taxe due",
  "Opérations réalisées en Franc e métropolitaine",
  "08 Taux nor mal 20 % …0207 …607 …121",
  "09 Taux r éduit 5,5 % … 0105 …",
  "9B Taux r éduit 10 % …0151 …",
  "Opérations réalisées dans les DOM",
  "10 Taux nor mal 8,5 % … 0201 … …",
  "11 Taux r éduit 2,1 % … 0100 … …",
  "12 …  … …",
  "Opérations imposables à un taux partic ulier",
  "T1 Opér ations r éalisées dans les DOM et imposables au taux de 1,75 % …1120 …",
  "T2 Opér ations r éalisées dans les DOM et imposables au taux de 1,05 % …1110 …",
  "TC Opér ations r éalisées en Cor se et imposables au taux de 13 % …1090 …",
  "T3 Opér ations r éalisées en Cor se et imposables au taux de 10 % …1081 …",
  "T4 Opér ations r éalisées en Cor se et imposables au taux de 2,10 % …1050 …",
  "T5 Opér ations r éalisées en Cor se et imposables au taux de 0,90 % …1040 …",
  "T6 Opér ations r éalisées en Fr ance continentale au taux de 2,10 % …1010 …",
  "T7 Retenue de TVA sur dr oits d'auteur …0990 … …",
  "13 Ancien taux … 0900 … …",
  "Produits pétroliers",
  "P1 Taux nor mal 20 % …0208 …",
  "P2 Taux r éduit 13 % …0152 …",
  "Importations",
  "I1 Taux nor mal 20 % …0210 …",
  "I2 Taux r éduit 10 % …0211 …",
  "I3 Taux r éduit 8,5 % …0212 …",
  "I4 Taux r éduit 5,5 % …0213 …",
  "I5 Taux r éduit 2,1 % …0214 …",
  "I6 Taux r éduit 1,05 % … 0215 …",
  "15 TVA antér ieur ement déduite à r ever ser …0600 …",
  "(dont TVA sur les pr oduits pétr olier s …)",
  "(dont TVA sur les pr oduits impor tés hor s pr oduits pétr olier s …)",
  "5B Sommes à ajouter , y compr is acompte congés …0602 …",
  "16 Total de la TVA br ute due (lig nes 08 à 5B)  …121",
  "17 Dont TVA sur acquisitions intracommunautaires  0035 …",
  "18 Dont TVA sur opérations à destination de Monaco  0038 …",
  "TVA DÉDUCTIBLE",
  "19 Biens constituant des immobilisations … 0703 …",
  "20 Autr es biens et ser vices … 0702 …93",
  "21 Autr e TVA à déduir e … 0059 …",
  "dont r égular isation de :",
  "(TVA sur les pr oduits pétr olier s :…)",
  "(TVA sur les pr oduits impor tés hor s pr oduits pétr olier s : …)",
  "(TVA collectée sur autr es pr oduits ou PS [cf. notice] ou déductible : …)",
  "22 Repor t du cr édit appar aissant ligne 27 de la pr écédente déclar ation … 8001 …",
  "2C Sommes à imputer , y compr is acompte congés … 0603 …",
  "23 Total TVA déductible (lig nes 19 à 2C)  93",
  "22A In diquez ici le coefficien t de taxation un ique",
  "applicable pour la période s 'il es t différen t  %  Dont TVA déductible sur importations hors",
  "de 100  24  0710 …",
  "produits pétroliers",
  "2E Dont TVA déductible sur les produits pétroliers  0711 …",
  "TV A due ou c rédit de TV A",
  "25 Cr édit de TVA (ligne 23 - ligne 16) … 0705  TD TVA due (ligne 16 - ligne 23) … 8900  28",
  "…  …",
  "Consommateurs d'énergie : régularisation d'ac c ise sur les énergies",
  "Cr édit d'accise sur les éner g ies  Ver sem ent d'accise sur les",
  "éner g ies",
  "Cr édit imputé sur la TVA",
  "Cr édit constaté  Reliquat de cr édit à r embour ser",
  "(dans la limite de la ligne TD)  Tax e due",
  "(a)  (a - b)",
  "(b)",
  "Montant  Montant  Montant  Montant",
  "Accise sur l’électr icité  X1  8100  Y1  8110  Z1  8120",
  "Accise sur les gaz natur els  X2  8101  Y2  8111  Z2  8121",
  "Accise sur les char bons  X3  8102  Y3  8112  Z3  8122",
  "Accise sur les autr es",
  "pr oduits éner gétiques  XA  8105  YA  8115",
  "Accise sur le gazole non",
  "r outier agr icole  ZB  8125",
  "Major ation de",
  "l'accise sur l’électr icité  M1  8200  M4  8210  M7 8220",
  "Major ation de l'accise",
  "sur les gaz natur els  M2  8201  M5  8211  M8 8221",
  "Major ation de l'accise",
  "sur les char bons  M3  8202  M6  8212  M9 8222",
  "TOTAL  X4  Y4  Z4",
  "(X1 + X2 + X3 +  (Y1 + Y2 + Y3 +  (Z1 + Z2 + Z3 +",
  "XA + M1 + M2 + M3)  YA + M4 + M5 + M6)  ZB + M7 + M8 + M9)",
  "à r epor ter ligne X5  à r epor ter ligne Y5  à r epor ter ligne Z5",
  "ou Y6",
  "Détermination du montant à pay er et/ou des c rédits de TV A et/ou des c rédits d'ac c ise sur les énergies",
  "Cr édit d'accise sur les éner gies",
  "26 Rembour sement de cr édit de TVA  des consommateur s",
  "demandé sur for mulair e n° 3519 … 8002 … X5 imputé sur la TVA (r epor t de la ligne X4) 8103 …",
  "AA Cr édit de TVA tr ansfér é à la société tête  28",
  "de gr oupe sur la déclar ation  28 TVA nette due (ligne TD - ligne X5)… 8901 …",
  "r écapitulative 3310-CA3G… 8005 …",
  "29 Tax es assimilées calculées sur",
  "27 Cr édit de TVA à r epor ter (lg 25 - lg 26)…8003 …  l'annex e n° 3310 A … 9979 …",
  "(Cette somme est à reporter ligne 22",
  "Total de l'accise sur les éner gies dû",
  "de la prochaine déclaration)",
  "Z5 par les consommateur s",
  "Rembour sement de r eliquat",
  "Y5 d'accise sur les éner gies demandé par les  (r epor t de la ligne Z4)… 8123 …",
  "consommateur s (r epor t de la ligne Y4) * 8113 …",
  "Rembour sement de r eliquat d'accise sur  AB Total à payer acquitté par la société",
  "Y6 les éner gies demandé par les consom-",
  "tête de gr oupe sur la déclar ation",
  "mateur s, tr ansfér é à la société tête de",
  "gr oupe sur la déclar ation r écapitulative  r écapitulative 3310-CA3G",
  "3310-CA3G (r epor t de la ligne Y4)* … 8114 …  (lig nes 28+29+Z5) … 9991 …",
  "32 Total à payer (lig nes 28+29+Z5-A B)  9992  28",
  "(N'oubliez pas de joindre le règlement"
]);
var mars = avecEnTete("Mars 2026", [
  "B DÉCOMPTE DE LA TV A À PAY ER",
  "TV A BRUTE  Base hors taxe  Taxe due",
  "Opérations réalisées en Franc e métropolitaine",
  "08 Taux nor mal 20 % …0207 …",
  "09 Taux r éduit 5,5 % … 0105 …",
  "9B Taux r éduit 10 % …0151 …",
  "Opérations réalisées dans les DOM",
  "10 Taux nor mal 8,5 % … 0201 … …",
  "11 Taux r éduit 2,1 % … 0100 … …",
  "12 …  … …",
  "Opérations imposables à un taux partic ulier",
  "T1 Opér ations r éalisées dans les DOM et imposables au taux de 1,75 % …1120 …",
  "T2 Opér ations r éalisées dans les DOM et imposables au taux de 1,05 % …1110 …",
  "TC Opér ations r éalisées en Cor se et imposables au taux de 13 % …1090 …",
  "T3 Opér ations r éalisées en Cor se et imposables au taux de 10 % …1081 …",
  "T4 Opér ations r éalisées en Cor se et imposables au taux de 2,10 % …1050 …",
  "T5 Opér ations r éalisées en Cor se et imposables au taux de 0,90 % …1040 …",
  "T6 Opér ations r éalisées en Fr ance continentale au taux de 2,10 % …1010 …",
  "T7 Retenue de TVA sur dr oits d'auteur …0990 … …",
  "13 Ancien taux … 0900 … …",
  "Produits pétroliers",
  "P1 Taux nor mal 20 % …0208 …",
  "P2 Taux r éduit 13 % …0152 …",
  "Importations",
  "I1 Taux nor mal 20 % …0210 …",
  "I2 Taux r éduit 10 % …0211 …",
  "I3 Taux r éduit 8,5 % …0212 …",
  "I4 Taux r éduit 5,5 % …0213 …",
  "I5 Taux r éduit 2,1 % …0214 …",
  "I6 Taux r éduit 1,05 % … 0215 …",
  "15 TVA antér ieur ement déduite à r ever ser …0600 …",
  "(dont TVA sur les pr oduits pétr olier s …)",
  "(dont TVA sur les pr oduits impor tés hor s pr oduits pétr olier s …)",
  "5B Sommes à ajouter , y compr is acompte congés …0602 …",
  "16 Total de la TVA br ute due (lig nes 08 à 5B)  …",
  "17 Dont TVA sur acquisitions intracommunautaires  0035 …",
  "18 Dont TVA sur opérations à destination de Monaco  0038 …",
  "TVA DÉDUCTIBLE",
  "19 Biens constituant des immobilisations … 0703 …",
  "20 Autr es biens et ser vices … 0702 …76",
  "21 Autr e TVA à déduir e … 0059 …",
  "dont r égular isation de :",
  "(TVA sur les pr oduits pétr olier s :…)",
  "(TVA sur les pr oduits impor tés hor s pr oduits pétr olier s : …)",
  "(TVA collectée sur autr es pr oduits ou PS [cf. notice] ou déductible : …)",
  "22 Repor t du cr édit appar aissant ligne 27 de la pr écédente déclar ation … 8001 …",
  "2C Sommes à imputer , y compr is acompte congés … 0603 …",
  "23 Total TVA déductible (lig nes 19 à 2C)  76",
  "22A In diquez ici le coefficien t de taxation un ique",
  "applicable pour la période s 'il es t différen t  %  Dont TVA déductible sur importations hors",
  "de 100  24  0710 …",
  "produits pétroliers",
  "2E Dont TVA déductible sur les produits pétroliers  0711 …",
  "TV A due ou c rédit de TV A",
  "25 Cr édit de TVA (ligne 23 - ligne 16) … 0705  76 TD TVA due (ligne 16 - ligne 23) … 8900",
  "…  …",
  "Consommateurs d'énergie : régularisation d'ac c ise sur les énergies",
  "Cr édit d'accise sur les éner g ies  Ver sem ent d'accise sur les",
  "éner g ies",
  "Cr édit imputé sur la TVA",
  "Cr édit constaté  Reliquat de cr édit à r embour ser",
  "(dans la limite de la ligne TD)  Tax e due",
  "(a)  (a - b)",
  "(b)",
  "Montant  Montant  Montant  Montant",
  "Accise sur l’électr icité  X1  8100  Y1  8110  Z1  8120",
  "Accise sur les gaz natur els  X2  8101  Y2  8111  Z2  8121",
  "Accise sur les char bons  X3  8102  Y3  8112  Z3  8122",
  "Accise sur les autr es",
  "pr oduits éner gétiques  XA  8105  YA  8115",
  "Accise sur le gazole non",
  "r outier agr icole  ZB  8125",
  "Major ation de",
  "l'accise sur l’électr icité  M1  8200  M4  8210  M7 8220",
  "Major ation de l'accise",
  "sur les gaz natur els  M2  8201  M5  8211  M8 8221",
  "Major ation de l'accise",
  "sur les char bons  M3  8202  M6  8212  M9 8222",
  "TOTAL  X4  Y4  Z4",
  "(X1 + X2 + X3 +  (Y1 + Y2 + Y3 +  (Z1 + Z2 + Z3 +",
  "XA + M1 + M2 + M3)  YA + M4 + M5 + M6)  ZB + M7 + M8 + M9)",
  "à r epor ter ligne X5  à r epor ter ligne Y5  à r epor ter ligne Z5",
  "ou Y6",
  "Détermination du montant à pay er et/ou des c rédits de TV A et/ou des c rédits d'ac c ise sur les énergies",
  "Cr édit d'accise sur les éner gies",
  "26 Rembour sement de cr édit de TVA  des consommateur s",
  "demandé sur for mulair e n° 3519 … 8002 … X5 imputé sur la TVA (r epor t de la ligne X4) 8103 …",
  "AA Cr édit de TVA tr ansfér é à la société tête",
  "de gr oupe sur la déclar ation  28 TVA nette due (ligne TD - ligne X5)… 8901 …",
  "r écapitulative 3310-CA3G… 8005 …",
  "76 29 Tax es assimilées calculées sur",
  "27 Cr édit de TVA à r epor ter (lg 25 - lg 26)…8003 …  l'annex e n° 3310 A … 9979 …",
  "(Cette somme est à reporter ligne 22",
  "Total de l'accise sur les éner gies dû",
  "de la prochaine déclaration)",
  "Z5 par les consommateur s",
  "Rembour sement de r eliquat",
  "Y5 d'accise sur les éner gies demandé par les  (r epor t de la ligne Z4)… 8123 …",
  "consommateur s (r epor t de la ligne Y4) * 8113 …",
  "Rembour sement de r eliquat d'accise sur  AB Total à payer acquitté par la société",
  "Y6 les éner gies demandé par les consom-",
  "tête de gr oupe sur la déclar ation",
  "mateur s, tr ansfér é à la société tête de",
  "gr oupe sur la déclar ation r écapitulative  r écapitulative 3310-CA3G",
  "3310-CA3G (r epor t de la ligne Y4)* … 8114 …  (lig nes 28+29+Z5) … 9991 …",
  "32 Total à payer (lig nes 28+29+Z5-A B)  9992",
  "(N'oubliez pas de joindre le règlement",
  "correspondant)"
]);
var dj = C.lire(juin, "juin.pdf"), dm = C.lire(mars, "mars.pdf");
verifie("Formulaire : une seule déclaration malgré « 3310-CA3G »", [dj.length, dm.length], [1, 1]);
verifie("Formulaire : ligne 11 (2,1 %) non lue, le « 12 » de la ligne libre n'est pas un montant", [!!dj[0].v["11"], !!dm[0].v["11"]], [false, false]);
verifie("Formulaire : ligne 08 (base et taxe)", dj[0].v["08"], { base: 60700, taxe: 12100 });
verifie("Formulaire : TVA due TD", dj[0].v.TD, { m: 2800 });
verifie("Formulaire : montant de la ligne 28 imprimé sur la ligne de AA", [dj[0].v["28"], !!dj[0].v.AA], [{ m: 2800 }, false]);
verifie("Formulaire : total à payer", dj[0].v["32"], { m: 2800 });
verifie("Formulaire : crédit de la ligne 25 collé au libellé de TD", dm[0].v["25"], { m: 7600 });
verifie("Formulaire : pas de TD sur une déclaration en crédit", !!dm[0].v.TD, false);

// --- Plusieurs déclarations EFI dans un même PDF ---
// Export du site (bloc « Identification », « Période déclarée », « page x sur 5 ») puis PDF
// enregistré depuis le navigateur (« Déclaration pour la période : Octobre 2024 », « 3310−CA3 »
// avec un tiret typographique, adresse de la page et « 1/3 » en bas de page), sans dénomination.
function exportSite(periode, base, taxe, deductible) {
  return ["Identification", "Dénomination : SAS EXEMPLE", "SIREN : 123456789", "TVA",
    "Période déclarée : " + periode, "Date limite de dépôt : 26/02/2024", "Date de dépôt : 21/02/2024", "Déclaration", "page 1 sur 3",
    "DIRECTION GÉNÉRALE DES FINANCES PUBLIQUES  N° 3310-CA3", "(Applicable à compter", "du 01/01/2024)",
    "A1 Ventes, prestations de services  " + base, "08 Taux normal 20 %  " + base + "  " + taxe,
    "16 Total de la TVA brute due (lignes 08 à 5B)  " + taxe, "20 Autres biens et services  " + deductible,
    "23 Total TVA déductible (lignes 19 à 2C)  " + deductible, "page 2 sur 3",
    "AB Total à payer acquitté par la société tête de groupe sur la déclaration récapitulative N° 3310-CA3G (lignes 28 + 29 + Z5)",
    "Taux réduit 1,05 %  Ligne I6 :", "page 3 sur 3"];
}
function pdfNavigateur(mois, base, taxe, deductible) {
  return ["04/02/2025 16:39  Visualisation de la déclaration", "DIRECTION GÉNÉRALE", "DES FINANCES PUBLIQUES",
    "Déclaration pour la période : " + mois, "Formulaire N° 3310–CA3 (applicable à compter du 01/01/2024)",
    "https://cfspro.impots.gouv.fr/efitvamapi/visualiser.html?_s=abc  1/2", "04/02/2025 16:39  Visualisation de la déclaration",
    "DIRECTION GÉNÉRALE DES FINANCES PUBLIQUES  N° 3310−CA3", "(Applicable à compter du", "01/01/2024)",
    "A1 Ventes, prestations de services  " + base, "08 Taux normal 20 %  " + base + "  " + taxe,
    "16 Total de la TVA brute due (lignes 08 à 5B)  " + taxe, "20 Autres biens et services  " + deductible,
    "23 Total TVA déductible (lignes 19 à 2C)  " + deductible,
    "https://cfspro.impots.gouv.fr/efitvamapi/visualiser.html?_s=abc  2/2"];
}
var plusieurs = C.lire([].concat(
  exportSite("01/01/2024 au 31/01/2024", "100 000", "20 000", "5 000"),
  exportSite("01/02/2024 au 29/02/2024", "110 000", "22 000", "6 000"),
  pdfNavigateur("Octobre 2024", "120 000", "24 000", "7 000"),
  pdfNavigateur("Novembre 2024", "130 000", "26 000", "8 000")), "annee.pdf");
verifie("Plusieurs déclarations : quatre lues", plusieurs.length, 4);
verifie("Plusieurs déclarations : périodes", plusieurs.map(function (d) { return d.periode ? d.periode.du.m + "/" + d.periode.au.j : null; }), ["1/31", "2/29", "10/31", "11/30"]);
verifie("Plusieurs déclarations : base de la ligne 08 de chacune", plusieurs.map(function (d) { return d.v["08"] && d.v["08"].base; }), [10000000, 11000000, 12000000, 13000000]);
verifie("Plusieurs déclarations : la période de février ne reste pas dans janvier", plusieurs[0].v["23"], { m: 500000 });
verifie("Plusieurs déclarations : SIREN repris pour les déclarations qui ne l'impriment pas", plusieurs.map(function (d) { return d.siret + (d.identiteReprise ? "*" : ""); }), ["123456789", "123456789", "123456789*", "123456789*"]);
verifie("Période déclarée : 01/01/2024 au 31/01/2024", C.lirePeriode("Période déclarée : 01/01/2024 au 31/01/2024"), { du: { a: 2024, m: 1, j: 1 }, au: { a: 2024, m: 1, j: 31 } });

// --- Acquisitions intracommunautaires (B2) : colonne Intraco., retirées de la base du taux ---
// Comme le tableau de contrôle manuel : 20 % = ligne 08 − B2, Intraco. = B2, Non impo. avec F2.
var ri = C.recapitulatif(C.lire(["N° 3310-CA3", "Période d'imposition : Mai 2024",
  "A1  Ventes, prestations de services  608 594", "E1  Exportations hors UE  1 558",
  "B2  Acquisitions intracommunautaires  96 127",
  "F2  Livraisons intracommunautaires à destination d'une personne assujettie  147",
  "08  Taux normal 20 %  704 721  140 944", "16  Total de la TVA brute due (lignes 08 à 5B)  140 944",
  "17  Dont TVA sur acquisitions intracommunautaires  19 225"])).lignes.filter(function (l) { return l.decl; })[0];
verifie("Intracom. : 20 % = ligne 08 − B2", ri.cols.B, 60859400);
verifie("Intracom. : colonne Intraco. = B2", ri.cols.I, 9612700);
verifie("Intracom. : non imposable = E1 + F2", ri.cols.H, 170500);
verifie("Intracom. : total HT inchangé (08 + E1 + F2)", ri.cols.J, 70642600);

// --- Synthèses imprimées depuis impots.gouv.fr (« Période déclarée : Juillet 2025 ») ---
// Pages dessinées lues par OCR : un seul espace entre libellé et montants ; accusé de réception
// d'une déclaration suivi de la synthèse du mois suivant, sans montant entre les deux.
verifie("Période déclarée : Juillet 2025", C.lirePeriode("Période déclarée : Juillet 2025"), { du: { a: 2025, m: 7, j: 1 }, au: { a: 2025, m: 7, j: 31 } });
function synthese(mois, ocr, l08, l23) {
  var e = ocr ? " " : "  ";
  return ["Synthèse de la déclaration https://cfspro.impots.gouv.fr/efitvamapi/synthese.html", "IDENTIFICATION",
    "N° d'adhérent : 20101103220505  N° SIREN : 123 456 789", "Période déclarée : " + mois,
    "Formulaire N° 3310-CA3 (applicable à compter du 01/06/2025)", "1 sur 2 20/08/2025, 13:36",
    "Synthèse de la déclaration https://cfspro.impots.gouv.fr/efitvamapi/synthese.html", "N° 3310−CA3",
    "A1 Ventes, prestations de services" + e + "794 520", "08 Taux normal 20%" + e + l08,
    "16 Total de la TVA brute due (lignes 08 à 5B)" + e + "217 210",
    "23 Total TVA déductible (lignes 19 à" + e + l23,
    "26 Remboursement de crédit de TVA demandé sur formulaire N° 3519",
    "28 TVA nette due (ligne TD - ligne X5)" + e + "151 094", "2 sur 2 20/08/2025, 13:36"];
}
var accuse = ["ACCUSÉ DE RÉCEPTION SIGNÉ", "Formulaire principal : 3310-CA3", "Période déclarée : 01/06/2025 au 30/06/2025",
  "Numéro de dépôt : TVA-2025174-00000001 81126966"];
var syn = C.lire([].concat(synthese("Juin 2025", true, "1086 049 217 210", "20 66 116"), accuse,
  synthese("Juillet 2025", false, "1 086 049  217 210", "2C)  66 116")), "synthese.pdf");
verifie("Synthèses : deux déclarations, accusé de réception rattaché à juin", syn.map(function (d) { return C.libellePeriode(d.periode); }), ["juin 2025", "juillet 2025"]);
verifie("Synthèses : SIREN lu après le n° d'adhérent", syn.map(function (d) { return d.siret; }), ["123456789", "123456789"]);
verifie("OCR : base et taxe séparées par le taux (1086 049 217 210)", syn[0].v["08"], { base: 108604900, taxe: 21721000 });
verifie("OCR : numéro de ligne du libellé laissé au libellé (lignes 19 à 20 66 116)", syn[0].v["23"], { m: 6611600 });
verifie("OCR : n° de formulaire 3519 non lu comme un montant", syn[0].v["26"], undefined);
verifie("OCR : montant seul en fin de ligne", syn[0].v["28"], { m: 15109400 });

// --- OCR d'une déclaration scannée (cadres autour des montants, codes mal lus) ---
var scan = C.lire(["N° 3310-CA3", "Période déclarée : Mai 2025",
  "a Achats de prestations de services réalisés auprès d'un assujetti non établi en France (art 283-2 du code général des 71",
  "impôts) 40",
  "El Exportations hors UE _ 5383", "E2 Autres opérations non imposables Le —_19479]",
  "Importations n", "11 Taux normal 20 % 406 [- 81", "08 Taux normal 20% 1211729 242346"], "scan.pdf")[0];
verifie("OCR : A3 retrouvé par son libellé, montant coupé par le retour à la ligne rejoint", scan.v.A3, { m: 714000 });
verifie("OCR : « El » lu E1", scan.v.E1, { m: 538300 });
verifie("OCR : signes du cadre collés au montant ignorés (—_19479])", scan.v.E2, { m: 1947900 });
verifie("OCR : « 11 Taux normal 20 % » sous « Importations » lu I1", scan.v.I1, { base: 40600, taxe: 8100 });
verifie("OCR : base et taxe collées (1211729 242346)", scan.v["08"], { base: 121172900, taxe: 24234600 });

// --- OCR : numéro retrouvé par le libellé et la rubrique, cas généraux ---
var gen = C.lire(["N° 3310-CA3", "Période déclarée : 2e trimestre 2025",
  "OPÉRATIONS TAXÉES (HT)",
  "x Acquisitions intracommunautaires 12 500",
  "As Sorties de régime fiscal suspensif (autres que les produits pétroliers) et sorties de régime particulier douanier uniquement 3",
  "lorsque des livraisons ont eu lieu en cours de régime 250",
  "OPÉRATIONS NON TAXÉES",
  "Fl Acquisitions intracommunautaires 4 000",
  "E4 Importations (autres que les produits pétroliers) 900",
  "B - DÉCOMPTE DE LA TVA À PAYER", "Opérations réalisées en France Métropolitaine",
  "O8 Taux normal 20 % 100 000 20 000", "9B Taux réduit 10% 5 000 500",
  "Produits pétroliers", "Pl Taux normal 20 % 1 000 200",
  "T6 Opérations réalisées en France continentale au taux de 2,10 % 2 000 42",
  "POUR INFORMATION, MONTANTS DE TVA CONNUS DE LA DGFIP",
  "Opérations taxées Importations (autres que les produits pétroliers) Ligne A4 : 2 126",
  "Taux normal 20 % Ligne I1 : 2 126", "page 2 sur 2"], "general.pdf")[0];
verifie("OCR : période « 2e trimestre 2025 »", C.libellePeriode(gen.periode), "2e trimestre 2025");
verifie("OCR : B2 (acquisitions, opérations taxées) sans numéro lisible", gen.v.B2, { m: 1250000 });
verifie("OCR : A5 coupé par le retour à la ligne du libellé (3 / 250 = 3 250)", gen.v.A5, { m: 325000 });
verifie("OCR : F1 (acquisitions, opérations non taxées)", gen.v.F1, { m: 400000 });
verifie("OCR : E4 gardé (même libellé que A4, autre rubrique)", gen.v.E4, { m: 90000 });
verifie("OCR : « O8 » lu 08", gen.v["08"], { base: 10000000, taxe: 2000000 });
verifie("OCR : « Pl » sous « Produits pétroliers » lu P1", gen.v.P1, { base: 100000, taxe: 20000 });
verifie("OCR : T6 par son libellé et son taux", gen.v.T6, { base: 200000, taxe: 4200 });
verifie("Cadre « Pour information » de la DGFIP ignoré", [gen.v.A4, gen.v.I1, gen.ignorees.length], [undefined, undefined, 0]);

console.log(echecs ? "\n" + echecs + " échec(s)" : "\nTous les contrôles passent.");
process.exit(echecs ? 1 : 0);
