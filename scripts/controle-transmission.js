// Contrôles du moteur de « Valorisation et transmission ».
// À lancer depuis la racine du dépôt : node scripts/controle-transmission.js
// 1. Reprise d'un dossier de référence (classeur Excel d'origine, montants transformés) : les montants
//    du classeur doivent être retrouvés là où le calcul est inchangé, et les écarts expliqués là où
//    l'outil corrige le classeur (moyennes avec un exercice vide, émoluments au barème réel).
// 2. Quelques montants recalculés à la main (barème, rappel fiscal, article 790, nue-propriété).
// 3. Lecture d'une balance collée.
"use strict";
var T = require("../transmission-moteur.js");
var echecs = 0;
function verifie(nom, obtenu, attendu, tolerance) {
  var bon = typeof attendu === "number" ? Math.abs(obtenu - attendu) <= (tolerance || 0.5) : obtenu === attendu;
  if (!bon) echecs++;
  console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : obtenu " + obtenu + ", attendu " + attendu));
}

// --- 1. Dossier de référence ---
// Montants d'un dossier réel multipliés par un même coefficient K, pour ne rien publier du client.
// Les montants du classeur (calcul inchangé) sont attendus multipliés par K ; le ratio Dutreil et le
// taux de nue-propriété ne changent pas. Les droits, non proportionnels, sont recalculés au barème.
// Montants déjà multipliés par K = 0,83 et arrondis à l'euro : les attendus tolèrent l'écart d'arrondi.
var annees = [
  { poids: 1, ca: 699331, ebe: 284447, rex: 281861, cp: 465521, remReel: 90719, remNorm: 83000 },
  { poids: 2, ca: 646133, ebe: 279797, rex: 269132, cp: 216515, remReel: 55909, remNorm: 83000 },
  { poids: 3, ca: 631850, ebe: 181526, rex: 171191, cp: 164207, remReel: 132800, remNorm: 83000 },
  { poids: 4, ca: 636500, ebe: 99412, rex: 93089, cp: 152330, remReel: 132800, remNorm: 83000 }
];
var sarl = T.valoriseExploitation({ exercices: annees, coefReel: 1.3, coefNorm: 1.35, mEbe: 3, mRex: 3, mCa: 2, methode: "ca", decote: 0 });
verifie("Exploitation : 2 × CA moyen pondéré (classeur × K)", sarl.valeur, 1286629, 5);
verifie("Exploitation : moyenne EBE / REX (classeur × K)", sarl.methodes.moyenne, 781561, 5);
verifie("Exploitation : taux de charges différents signalés", sarl.coefsDifferents, true);

// Retraitements cumulés sur un exercice : loyer, crédit-bail, non récurrents, participation, autres.
var ret = T.valoriseExploitation({ exercices: [{ poids: 1, ca: 500000, ebe: 100000, rex: 80000, cp: 200000,
  loyerReel: 30000, loyerMarche: 24000, cbRedev: 12000, cbAmort: 9000, nrCharges: 5000, nrProduits: 2000, participation: 4000, autres: -1000 }],
  coefReel: 1.35, coefNorm: 1.35, mEbe: 3, mRex: 3, mCa: 1, methode: "ebe", decote: 0 });
verifie("Retraitements : EBE normatif = 100 000 + 6 000 + 12 000 + 3 000 − 4 000 − 1 000", ret.ebeNormatifs[0], 116000);
verifie("Retraitements : REX normatif = 80 000 + 6 000 + 3 000 + 3 000 − 4 000 − 1 000", ret.rexNormatifs[0], 87000);
verifie("Retraitements : sans rémunération saisie, pas d'alerte sur les coefficients", T.valoriseExploitation({ exercices: [{ poids: 1, ebe: 1 }], coefReel: 1.3, coefNorm: 1.35, mEbe: 3, mRex: 3, mCa: 1, methode: "ebe" }).coefsDifferents, false);

// Passif d'une holding lu dans la balance : le détail redonne le total des dettes.
var balH = T.lireBalance([["164000", "Emprunt", "-30000,00"], ["455000", "CCA associé", "-15000,00"], ["455100", "CCA débiteur", "2000,00"],
  ["401000", "Fournisseurs", "-2000,00"], ["431000", "URSSAF", "-800,00"], ["445510", "TVA", "-400,00"], ["512000", "Banque", "85000,00"],
  ["512100", "Découvert", "-300,00"], ["467000", "Divers", "-100,00"]].map(function (l) { return l.join("\t"); }).join("\n"), "solde");
var agH = T.agregats(balH.comptes, "n"), pa = agH.passif;
verifie("Passif holding : total des dettes", agH.dettes, 48600);
verifie("Passif holding : détail = total", pa.emprunts + pa.comptesCourants.reduce(function (t, c) { return t + c.montant; }, 0) + pa.fournisseurs + pa.fiscalesSociales + pa.banques + pa.autres, 48600);
verifie("Passif holding : un compte courant créditeur", pa.comptesCourants.length, 1);

// Société immobilière : le classeur faisait la moyenne du CA sur trois ans avec un exercice vide.
var vide = { poids: [1, 1, 1], ca: [null, 30000, 32000] };
verifie("Immobilière : CA moyen sur les seuls exercices renseignés (et non sur trois)", T.moyennePonderee(vide.ca, vide.poids).valeur, 31000);
verifie("Immobilière : deux exercices comptés", T.moyennePonderee(vide.ca, vide.poids).exercices, 2);
var sci = T.valoriseImmobiliere({ exercices: [{ ac: 5000, dettes: 900000, ca: 36000 }], loyer: 36000, taux: 0.06, expertise: 700000, methode: "moyenne", plancher: true });
verifie("Immobilière : moyenne des seules valeurs de marché", sci.bien, 650000);
verifie("Immobilière : actif net réévalué négatif", sci.anr, -245000);
verifie("Immobilière : valeur plancher à zéro", sci.valeur, 0);

// Holding : mêmes actifs que le classeur pour retrouver la chaîne holding → Dutreil → droits.
var holding = T.valoriseHolding({
  actifs: [
    { libelle: "Participation exploitation (99 %)", montant: 1286629 * 0.99, eligible: true },
    { libelle: "Participation immobilière (99,91 %)", montant: 176607 * 0.9991, eligible: false },
    { libelle: "Participation immobilière (15 %)", montant: 0, eligible: false },
    { libelle: "Actif circulant", montant: 710863, eligible: false }
  ], dettes: 50618, decote: 0.20, pctTransmis: 0.55
});
verifie("Holding : valeur après décote (classeur × K)", holding.valeur, 1688365, 5);
verifie("Holding : quote-part transmise (classeur × K)", holding.quotePart, 928601, 5);
verifie("Holding : ratio Dutreil inchangé (58,94 %)", Math.round(holding.ratioDutreil * 10000) / 100, 58.94, 0.005);
var np = T.donation({ quotePart: holding.quotePart, dutreil: true, ratio: holding.ratioDutreil, tauxDutreil: 0.75, age: 51, enfants: 3, mode: "np" });
verifie("Donation NP : valeur imposable en PP après Dutreil (classeur × K)", np.apresDutreil, 518104, 5);
verifie("Donation NP : nue-propriété à 51 ans = 50 %", np.tauxNP, 0.5);
verifie("Donation NP : part par enfant (classeur × K)", np.parEnfant, 86351, 5);
verifie("Donation NP : droits = 3 × barème(part − 100 000)", np.droits, 3 * T.parTranches(Math.max(0, np.parEnfant - 100000), T.BAREME_LIGNE_DIRECTE).montant, 0.01);
verifie("Donation NP : pas de réduction de l'article 790 en démembrement", np.reduction790ParEnfant, 0);
// Émoluments au barème : 6 500 × 4,837 % + 10 500 × 1,995 % + 43 000 × 1,330 % + reste × 0,998 % (et non 1,2 % forfaitaire).
var attendu = 6500 * 0.04837 + 10500 * 0.01995 + 43000 * 0.0133 + (holding.quotePart - 60000) * 0.00998;
verifie("Émoluments HT au barème de l'article A444-67", np.emoluments.ht, attendu, 0.01);
verifie("Émoluments TTC = HT × 1,2", np.emoluments.ttc, attendu * 1.2, 0.01);

// --- 2. Calculs à la main ---
verifie("Barème : 100 000 € taxables", T.parTranches(100000, T.BAREME_LIGNE_DIRECTE).montant, 8072 * 0.05 + 4037 * 0.10 + 3823 * 0.15 + 84068 * 0.20, 0.01);
// Rappel fiscal : 80 000 € donnés il y a 10 ans, 150 000 € aujourd'hui (en PP, sans Dutreil).
var rappel = T.donation({ quotePart: 150000, dutreil: false, age: 60, enfants: 1, mode: "pp", anterieur: 80000 });
verifie("Rappel : abattement restant 20 000", rappel.abattementDispo, 20000);
verifie("Rappel : 130 000 taxables", rappel.taxableParEnfant, 130000);
verifie("Rappel : droits = barème(130 000)", rappel.droits, T.parTranches(130000, T.BAREME_LIGNE_DIRECTE).montant, 0.01);
var rappel2 = T.donation({ quotePart: 50000, dutreil: false, age: 60, enfants: 1, mode: "pp", anterieur: 120000 });
verifie("Rappel : tranches déjà entamées (20 000 taxés avant)", rappel2.droits,
  T.parTranches(70000, T.BAREME_LIGNE_DIRECTE).montant - T.parTranches(20000, T.BAREME_LIGNE_DIRECTE).montant, 0.01);
var pp = T.donation({ quotePart: 1000000, dutreil: true, ratio: 1, tauxDutreil: 0.75, age: 65, enfants: 2, mode: "pp" });
verifie("Article 790 : réduction de moitié en PP, donateur de 65 ans", pp.reduction790ParEnfant, pp.droitsBrutsParEnfant / 2, 0.01);
var pp70 = T.donation({ quotePart: 1000000, dutreil: true, ratio: 1, tauxDutreil: 0.75, age: 70, enfants: 2, mode: "pp" });
verifie("Article 790 : pas de réduction à 70 ans", pp70.reduction790ParEnfant, 0);
var ppSans = T.donation({ quotePart: 1000000, dutreil: false, age: 65, enfants: 2, mode: "pp" });
verifie("Article 790 : pas de réduction sans Dutreil", ppSans.reduction790ParEnfant, 0);
verifie("Art. 669 : 20 ans → NP 10 %", T.tauxNuePropriete(20), 0.1);
verifie("Art. 669 : 21 ans → NP 20 %", T.tauxNuePropriete(21), 0.2);
verifie("Art. 669 : 91 ans → NP 90 %", T.tauxNuePropriete(91), 0.9);
var remise = T.emoluments(300000, T.BAREME_EMOLUMENTS_DONATION, 0.2, 0.2);
verifie("Remise de 20 % sur la part au-delà de 100 000 €", remise.remise, 200000 * 0.00998 * 0.2, 0.01);

// --- 3. Balance collée (comparative, débit positif) ---
var balance = [
  "Compte\tIntitulé\tSld. 31/12/2025\tSld. 31/12/2024",
  "101000\tCapital\t-10000\t-10000",
  "106100\tRéserve légale\t-1000\t-1000",
  "110000\tReport à nouveau\t-50000\t-30000",
  "211000\tTerrains\t100000\t100000",
  "281000\tAmortissements\t-20000\t-15000",
  "164000\tEmprunt\t-60000\t-70000",
  "401000\tFournisseurs\t-5000\t-4000",
  "411000\tClients\t12000\t9000",
  "451100\tCompte courant filiale\t30000\t0",
  "512000\tBanque\t40000\t35000",
  "641000\tRémunérations\t50000\t45000",
  "606000\tAchats non stockés\t20000\t18000",
  "661100\tIntérêts\t2000\t2500",
  "695000\tIS\t3000\t2000",
  "706000\tPrestations\t-110000\t-100000",
  "764000\tProduits financiers\t-1000\t0"
].join("\n");
var lu = T.lireBalance(balance, "comparative");
verifie("Balance : 16 comptes lus", lu.comptes.length, 16);
verifie("Balance : comparative", lu.comparative, true);
verifie("Balance : date du solde N lue", lu.dates[0], "31/12/2025");
var n = T.agregats(lu.comptes, "n");
verifie("Balance N : chiffre d'affaires", n.ca, 110000);
verifie("Balance N : EBE", n.ebe, 40000);
verifie("Balance N : résultat financier", n.rf, -1000);
verifie("Balance N : résultat", n.resultat, 36000);
verifie("Balance N : capitaux propres (avec résultat)", n.cp, 97000);
verifie("Balance N : actif circulant (créances + banque)", n.ac, 82000);
verifie("Balance N : dettes (emprunt + fournisseurs)", n.dettes, 65000);
verifie("Balance N : trésorerie", n.treso, 40000);
verifie("Balance N : actif = passif", n.ain + n.ac, n.cp + n.dettes);
verifie("Balance N : compte courant repéré", n.comptesCourants.length, 1);
var retourne = T.lireBalance(balance.replace(/\t(-?)(\d+)/g, function (m, s, d) { return "\t" + (s ? "" : "-") + d; }), "comparative");
verifie("Balance au sens inverse : retournée", retourne.retourne, true);
verifie("Balance au sens inverse : même CA", T.agregats(retourne.comptes, "n").ca, 110000);

// --- 4. Liasse fiscale (lignes telles que les rend la lecture d'un PDF : deux espaces entre les cases) ---
var normal = [
  "BILAN – ACTIF  DGFiP N° 2050-SD 2026", "Exercice N clos le  31/12/2025",
  "BJ 500 000  BK 120 000  380 000  400 000",
  "Participations  CS 300 000  CT  300 000  300 000",
  "TOTAL (III) CJ 400 000  CK 10 000  390 000  360 000",
  "Disponibilités  CF 150 000  CG  150 000  120 000",
  "TOTAL GÉNÉRAL (I à VI)  CO 900 000  1A 130 000  770 000  760 000",
  "TOTAL (I)  DL 470 000  430 000", "TOTAL (IV)  EC 300 000  330 000", "(5) Dont concours bancaires courants  EH 5 000  0",
  "TOTAL GENERAL (I à V)  EE 770 000  760 000",
  "Chiffres d'affaires nets *  FJ  FK  FL 700 000  650 000", "Reprises sur amortissements  FP 3 000  2 000", "Autres produits (1) (11)  FQ 1 000  500",
  "Salaires et traitements *  FY 200 000  190 000", "Cotisations sociales (10)  FZ 80 000  76 000", "- dotations aux amortissements * (14)  GA 30 000  28 000",
  "Autres charges (12)  GE 2 000  1 500", "1 – RÉSULTAT D'EXPLOITATION (I – II)  GG 150 000  140 000", "2 – RÉSULTAT FINANCIER (V – VI)  GV -5 000  -6 000",
  "3 – RÉSULTAT COURANT AVANT IMPÔTS  GW 145 000  134 000", "4 – RÉSULTAT EXCEPTIONNEL (VII – VIII)  HI 1 000  0", "Impôts sur les bénéfices * (X)  HK 36 000  33 000",
  "5 – BÉNÉFICE OU PERTE  HN 110 000  101 000"
];
var ln = T.lireLiasse(normal);
verifie("Liasse 2050 : régime reconnu", ln.formulaire, "normal");
verifie("Liasse 2050 : cases attendues toutes trouvées", ln.manquants.length, 0);
verifie("Liasse 2050 : chiffre d'affaires N (FL)", ln.n.ca, 700000);
verifie("Liasse 2050 : chiffre d'affaires N-1", ln.p.ca, 650000);
verifie("Liasse 2050 : frais de personnel (FY + FZ)", ln.n.personnel, 280000);
verifie("Liasse 2050 : EBE = GG + GA − FP − FQ + GE", ln.n.ebe, 178000);
verifie("Liasse 2050 : résultat financier négatif", ln.n.rf, -5000);
verifie("Liasse 2050 : capitaux propres (DL)", ln.n.cp, 470000);
verifie("Liasse 2050 : actif circulant net (CJ − CK)", ln.n.ac, 390000);
verifie("Liasse 2050 : actif circulant net N-1", ln.p.ac, 360000);
verifie("Liasse 2050 : disponibilités sans dépréciation, net = brut", ln.n.tresoActif, 150000);
verifie("Liasse 2050 : trésorerie nette (CF − EH)", ln.n.treso, 145000);
verifie("Liasse 2050 : participations sans dépréciation", ln.n.participations, 300000);
verifie("Liasse 2050 : actif = passif", ln.desequilibre, false);
verifie("Liasse 2050 : date de clôture", ln.dates[0], "31/12/2025");
var simplifie = [
  "BILAN SIMPLIFIÉ  DGFiP N° 2033-A-SD 2026",
  "ACTIF IMMOBILISÉ  Total I (5) 044 480 000  048 60 000  420 000  430 000",
  "Total II  096 30 000  098  30 000  26 000", "Disponibilités  084 25 000  086  25 000  20 000",
  "Total général (I + II)  110 510 000  112 60 000  450 000  456 000",
  "Total I 142 150 000  140 000", "Total III 176 300 000  316 000", "Total général ( I + II + III )  180 450 000  456 000",
  "Ventes de marchandises *  209  210 12 000  10 000", "Services *  217  218 40 000  38 000",
  "Rémunérations du personnel *  250 9 000  8 000", "Cotisations sociales  252 3 000  2 500",
  "1 – RÉSULTAT D'EXPLOITATION (I – II)  270 28 000  26 000",
  "Produits financiers (III)  280 0  Charges financières (V) 294 8 000",
  "2 – BÉNÉFICES OU PERTES  310 20 000  17 000"
];
var ls = T.lireLiasse(simplifie);
verifie("Liasse 2033 : régime reconnu", ls.formulaire, "simplifie");
verifie("Liasse 2033 : CA = 210 + 218 (209 « dont export » vide)", ls.n.ca, 52000);
verifie("Liasse 2033 : immobilisations brutes (044) après un renvoi « (5) »", ls.n.aib, 480000);
verifie("Liasse 2033 : actif circulant net sans dépréciation", ls.n.ac, 30000);
verifie("Liasse 2033 : dettes (176), « 300 000 » n'est pas la case 300", ls.n.dettes, 300000);
verifie("Liasse 2033 : capitaux propres (142)", ls.n.cp, 150000);
verifie("Liasse 2033 : personnel (250 + 252)", ls.n.personnel, 12000);
verifie("Liasse 2033 : résultat financier (280 − 294)", ls.n.rf, -8000);
verifie("Liasse 2033 : résultat N-1", ls.p.resultat, 17000);
verifie("Liasse 2033 : total actif 112 lu malgré le montant qui précède", ls.n.bilan, 450000);

console.log(echecs ? "\n" + echecs + " contrôle(s) en échec." : "\nTous les contrôles passent.");
process.exit(echecs ? 1 : 0);
