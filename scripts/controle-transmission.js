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
// Dette nette retirée du multiple (décision du 24/12/2026 ; le classeur ajoutait les capitaux propres, 152 330 €).
verifie("Exploitation : dettes financières ou trésorerie absentes, pas de valeur par l'EBE et le REX", sarl.methodes.moyenne, null);
var dn = function (plus) {
  return T.valoriseExploitation({ exercices: annees.slice(0, 3).concat(Object.assign({}, annees[3], plus)), coefReel: 1.3, coefNorm: 1.35, mEbe: 3, mRex: 3, mCa: 2, methode: "ca", decote: 0 }).methodes;
};
// Multiple seul : 781 561 − 152 330 = 629 231 ; dette nette 100 000 − 40 000 = 60 000.
verifie("Exploitation : moyenne EBE / REX = multiple − dette nette", dn({ dettesFin: 100000, treso: 40000 }).moyenne, 569231, 5);
verifie("Exploitation : trésorerie supérieure aux dettes, ajoutée", dn({ dettesFin: 0, treso: 40000 }).moyenne, 669231, 5);
verifie("Exploitation : provisions (15) non retirées du multiple", dn({ dettesFin: 100000, treso: 40000, provisions: 9231 }).moyenne, 569231, 5);
verifie("Exploitation : multiple du CA inchangé par la dette", dn({ dettesFin: 100000, treso: 40000, provisions: 9231 }).ca, 1286629, 5);
var simple = T.valoriseExploitation({ exercices: [{ poids: 1, ebe: 100000, rex: 80000, cp: 500000, dettesFin: 90000, treso: 20000, provisions: 10000 }], mEbe: 4, mRex: 5, mCa: 1, methode: "ebe", decote: 0 });
verifie("Exploitation : 4 × 100 000 − (90 000 − 20 000)", simple.methodes.ebe, 330000);
verifie("Exploitation : 5 × 80 000 − (90 000 − 20 000)", simple.methodes.rex, 330000);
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
verifie("Passif holding : détail = total", pa.emprunts + pa.comptesCourants.reduce(function (t, c) { return t + c.montant; }, 0) + pa.fournisseurs + pa.fiscalesSociales + pa.banques + pa.autres + pa.titresALiberer, 48600);
verifie("Passif holding : un compte courant créditeur", pa.comptesCourants.length, 1);

// Société immobilière : le classeur faisait la moyenne du CA sur trois ans avec un exercice vide.
var vide = { poids: [1, 1, 1], ca: [null, 30000, 32000] };
verifie("Immobilière : CA moyen sur les seuls exercices renseignés (et non sur trois)", T.moyennePonderee(vide.ca, vide.poids).valeur, 31000);
verifie("Immobilière : deux exercices comptés", T.moyennePonderee(vide.ca, vide.poids).exercices, 2);
var sci = T.valoriseImmobiliere({ exercices: [{ ac: 5000, dettes: 900000, ca: 36000 }], loyer: 36000, taux: 0.06, expertise: 700000, methode: "moyenne", plancher: true });
verifie("Immobilière : moyenne des seules valeurs de marché", sci.bien, 650000);
verifie("Immobilière : actif net réévalué négatif", sci.anr, -245000);
verifie("Immobilière : provisions (15) déduites, 500 000 + 5 000 − 200 000 − 30 000", T.valoriseImmobiliere({ exercices: [{ ac: 5000, dettes: 200000, provisions: 30000 }], expertise: 500000, methode: "expertise" }).valeur, 275000);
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

// --- 5. Non-régression : saisies, balances à cellules vides, liasses 2025 et 2026 ---
verifie("Saisie : +10000", T.lit("+10000"), 10000);
verifie("Saisie : −10 000 (signe moins typographique)", T.lit("\u221210 000"), -10000);
verifie("Saisie : 85.000,00", T.lit("85.000,00"), 85000);
verifie("Saisie : 1.250.000", T.lit("1.250.000"), 1250000);
verifie("Saisie : taux 4.837 inchangé", T.lit("4.837"), 4.837);
verifie("Saisie : montant 85.000", T.litMontant("85.000"), 85000);
verifie("Saisie : montant 85.50", T.litMontant("85.50"), 85.5);
verifie("Saisie : abc illisible", T.lit("abc"), null);
var soldes = function (texte, format) { return JSON.stringify(T.lireBalance(texte, format).comptes.map(function (l) { return [l.n, l.p]; })); };
var dc = ["261000\tTitres\t800000\t", "512000\tBanque\t60000\t", "101000\tCapital\t\t850000", "401000\tFournisseurs\t\t10000"];
var dcAttendu = "[[800000,null],[60000,null],[-850000,null],[-10000,null]]";
verifie("Débit puis crédit : colonnes vides", soldes(dc.join("\n"), "debitcredit"), dcAttendu);
verifie("Débit puis crédit : tabulations finales perdues", soldes(dc.map(function (l) { return l.trim(); }).join("\n"), "debitcredit"), dcAttendu);
verifie("Débit puis crédit : points-virgules", soldes(dc.join("\n").replace(/\t/g, ";"), "debitcredit"), dcAttendu);
verifie("Débit puis crédit : crédit seul", soldes("101000\tCapital\t\t850000", "debitcredit"), "[[-850000,null]]");
verifie("Débit puis crédit : aucune ligne ignorée", T.lireBalance(dc.join("\n"), "debitcredit").rejets, 0);
var cp = T.lireBalance(["101000\tCapital\t-10000\t-10000", "411000\tClients\t\t9000", "512000\tBanque\t40000\t31000", "455000\tCCA\t\t-30000",
  "601000\tAchats\t20000\t0", "707000\tVentes\t-50000\t"].join("\n"), "comparative");
var cN = T.agregats(cp.comptes, "n"), cP = T.agregats(cp.comptes, "p");
verifie("Comparative, solde N vide : actif circulant N", cN.ac, 40000);
verifie("Comparative, solde N vide : dettes N", cN.dettes, 0);
verifie("Comparative, solde N vide : actif circulant N-1", cP.ac, 40000);
verifie("Comparative, solde N vide : dettes N-1", cP.dettes, 30000);
verifie("Comparative : ligne décalée lue en fin de ligne", soldes("101000;Capital;-10;-20\n106000;Réserve;légale;-30;-40\n512000;Banque;40;60", "comparative"), "[[-10,-20],[-30,-40],[40,60]]");
var cession = T.lireLiasse("DGFiP N° 2052-SD 2026\nFL 700 000\nFP 3 000\nF1 50 000\nFQ 1 000\nGA 30 000\nG1 20 000\nGE 2 000\nGG 180 000\nHN 1\nDL 1");
verifie("Liasse 2052 de 2026 : EBE hors cessions (F1, G1)", cession.n.ebe, 178000);
var participations = function (entete, ligne) {
  return T.lireLiasse([entete, ligne, "BJ 800 000  BK  800 000", "CJ 60 000  CK  60 000", "CF 60 000  CG  60 000", "CO 860 000  1A  860 000", "DL 850 000", "EC 10 000", "EE 860 000", "FL 0", "GG -5 000", "HN 40 000"]);
};
verifie("Liasse 2050 de 2025 : CU en participations", participations("DGFiP N° 2050-SD 2025", "CU 800 000  CV  800 000").n.autresImmo, 0);
verifie("Liasse 2050 sans millésime : libellé de CU", participations("2050", "Autres participations  CU 800 000  CV  800 000").n.autresImmo, 0);
verifie("Liasse 2050 de 2026 : CS en participations", participations("DGFiP N° 2050-SD 2026", "Participations  CS 800 000  CT  800 000").n.autresImmo, 0);
verifie("Liasse 2050 de 2026 : CU, titres de portefeuille", participations("DGFiP N° 2050-SD 2026", "CU 800 000  CV  800 000").n.autresImmo, 800000);
verifie("Liasse 2050, ni millésime ni libellé : signalé", participations("2050", "CU 800 000  CV  800 000").participationsIncertaines, true);
var h33 = T.lireLiasse(["DGFiP N° 2033-A-SD 2026", "040 800 000  042  800 000", "044 805 000  048  805 000", "084 60 000  086  60 000", "096 60 000  098  60 000", "110 865 000  112  865 000", "142 855 000", "176 10 000", "180 865 000"]);
verifie("Liasse 2033 : immobilisations financières (040) lues", h33.n.immoFinancieres, 800000);
verifie("Liasse 2033 : 040 hors des autres immobilisations", h33.n.autresImmo, 5000);

// --- 6. Non-régression : créances rattachées, lignes de total, participation, dates, points de milliers ---
var h7 = "101000\tCapital\t\t300000\n106800\tRéserves\t\t250000\n120000\tRésultat\t\t50000\n261000\tTitres\t400000\t\n267100\tCréances rattachées\t150000\t\n296700\tDépréciation\t\t20000\n296100\tDépréciation titres\t\t30000\n401000\tFournisseurs\t\t10000\n512000\tBanque\t110000\t";
var a7 = T.agregats(T.lireBalance(h7, "debitcredit").comptes, "n");
verifie("Balance : 267 net de 2967 dans les autres immobilisations", a7.autresImmo, 130000);
verifie("Balance : participations sans les créances rattachées", a7.participations, 370000);
verifie("Total sans décimales écarté", T.lireBalance(h7 + "\nTOTAL\t660000\t660000", "debitcredit").comptes.length, 9);
verifie("Total sans décimales : non compté en rejet", T.lireBalance(h7 + "\nTOTAL\t660000\t660000", "debitcredit").rejets, 0);
var b7 = T.lireBalance("101000;Capital;-100000;-100000\n512000;Banque;160000;150000\n706000;Ventes;-200000;-180000\n601000;Achats;140000;130000\n691000;Participation;5000;4000\n695000;Impôt;20000;10000\n444000;Etat;-25000;-14000\nTotal charges;;165000;144000", "comparative");
verifie("Total de charges écarté : 7 comptes", b7.comptes.length, 7);
verifie("Total de charges écarté : dettes N", T.agregats(b7.comptes, "n").dettes, 25000);
verifie("Impôt sur les bénéfices sans la participation (691), N", T.agregats(b7.comptes, "n").is, 20000);
verifie("Impôt sur les bénéfices sans la participation (691), N-1", T.agregats(b7.comptes, "p").is, 10000);
verifie("Résultat après participation et impôt", T.agregats(b7.comptes, "n").resultat, 35000);
verifie("Intitulé commençant par Total : compte gardé", T.lireBalance("401000;Total Énergies;-10;-20", "comparative").comptes.length, 1);
var dates = function (entete) { return T.lireBalance(entete + "\n512000;Banque;1;2", "comparative").dates.join(" "); };
verifie("Dates : du … au …", dates("Balance du 01/01/2026 au 31/12/2026"), "31/12/2026 31/12/2025");
verifie("Dates : édition avant la période", dates("Édité le 15/02/2027\nPériode du 01/07/2025 au 30/06/2026"), "30/06/2026 30/06/2025");
verifie("Dates : période en deux colonnes", dates("Période;01/01/2026;31/12/2026"), "31/12/2026 31/12/2025");
verifie("Dates : deux clôtures", dates("Compte;Intitulé;31/12/2026;31/12/2025"), "31/12/2026 31/12/2025");
verifie("Dates : liasse ouverte et close", T.lireLiasse("2065-SD 2026\nExercice ouvert le 01/01/2026 et clos le 31/12/2026\nFL 1  2").dates.join(" "), "31/12/2026 31/12/2025");
verifie("Import : 85.000", T.montant("85.000"), 85000);
verifie("Import : (85.000)", T.montant("(85.000)"), -85000);
verifie("Import : 85.000,00-", T.montant("85.000,00-"), -85000);
verifie("Import : 1.250.000", T.montant("1.250.000"), 1250000);
verifie("Import : 1234.56 inchangé", T.montant("1234.56"), 1234.56);
verifie("Import : 85.50 inchangé", T.montant("85.50"), 85.5);

// --- 7. Non-régression : comptes rangés comme sur la 2050, la 2051 et la 2052 ---
var h8 = "101000\tCapital\t\t105000\n163000\tEmprunt obligataire\t\t105000\n169000\tPrimes\t5000\t\n261000\tTitres\t100000\t\n269000\tReste à verser\t\t30000\n271000\tTitres immobilisés\t20000\t\n279000\tReste à verser\t\t5000\n401000\tFournisseurs\t\t5000\n455100\tCompte courant\t40000\t\n476000\tConversion actif\t3000\t\n477000\tConversion passif\t\t2000\n481000\tFrais d'émission\t4000\t\n503000\tActions\t80000\t\n590300\tDépréciation\t\t15000\n512000\tBanque\t15000\t";
var a8 = T.agregats(T.lireBalance(h8, "debitcredit").comptes, "n");
verifie("Balance : dettes avec 269 et 279, sans 169 ni 477", a8.dettes, 145000);
verifie("Balance : emprunts sans déduire les primes (169)", a8.passif.emprunts, 105000);
verifie("Balance : versements restant à effectuer (269, 279)", a8.passif.titresALiberer, 35000);
verifie("Balance : 477 hors des autres dettes", a8.passif.autres, 0);
verifie("Balance : participations sans déduire 269", a8.participations, 100000);
verifie("Balance : autres immobilisations sans déduire 279", a8.autresImmo, 20000);
verifie("Balance : immobilisations brutes sans déduire 269 et 279", a8.aib, 120000);
verifie("Balance : actif circulant sans 476 ni 481", a8.ac, 120000);
verifie("Balance : trésorerie à l'actif nette de 590", a8.tresoActif, 80000);
verifie("Balance : trésorerie nette de 590", a8.treso, 80000);
verifie("Balance : total de l'actif = capitaux propres + dettes + 477", a8.bilan, a8.cp + a8.dettes + 2000);
// 509 créditeur : une dette sur titres, hors de la trésorerie nette (CF + CD - EH) et des concours bancaires.
var h10 = "101000\tCapital\t\t124200\n503000\tActions\t80000\t\n509000\tReste à verser\t\t30000\n590300\tDépréciation\t\t5000\n512000\tBanque\t91200\t\n519000\tConcours bancaires\t\t12000";
var a10 = T.agregats(T.lireBalance(h10, "debitcredit").comptes, "n");
verifie("Balance : trésorerie nette sans déduire 509", a10.treso, 154200);
verifie("Balance : 509 en versements restant à effectuer", a10.passif.titresALiberer, 30000);
verifie("Balance : concours bancaires sans 509", a10.passif.banques, 12000);
verifie("Balance : dettes avec 509 et 519", a10.dettes, 42000);
verifie("Balance : trésorerie à l'actif avec 509 créditeur", a10.tresoActif, 166200);
var a9 = T.agregats(T.lireBalance("706000\tVentes\t\t100000\n601000\tAchats\t40000\t\n755000\tQuote-part\t\t20000\n655000\tQuote-part\t3000\t\n512000\tBanque\t77000\t", "debitcredit").comptes, "n");
verifie("Balance : résultat d'exploitation sans 755 ni 655", a9.rex, 60000);
verifie("Balance : résultat courant avec 755 et 655", a9.rcai, 77000);
verifie("Balance : résultat net avec 755 et 655", a9.resultat, 77000);

// --- 8. Non-régression : article 790 sans titre éligible, cases vides et colonnes d'une liasse ---
var d790 = { quotePart: 800000, dutreil: true, ratio: 0, age: 62, enfants: 2, mode: "pp" };
// 400 000 € par enfant, 300 000 € taxables : 58 194,35 € de droits chacun.
// Nue-propriété : sans la clause des statuts sur le vote de l'usufruitier, pas de Dutreil (CGI, art. 787 B). 1 000 000 × 60 % (65 ans) = 600 000, soit 300 000 par enfant.
var clause = { quotePart: 1000000, dutreil: true, ratio: 1, tauxDutreil: 0.75, age: 65, enfants: 2, mode: "np" };
verifie("Clause des statuts : confirmée, 250 000 × 60 %", T.donation(clause).imposable, 150000);
verifie("Clause des statuts : non confirmée, 1 000 000 × 60 %", T.donation(Object.assign({}, clause, { clauseUsufruit: false })).imposable, 600000);
verifie("Clause des statuts : non confirmée, égale à une donation sans Dutreil", T.donation(Object.assign({}, clause, { clauseUsufruit: false })).total, T.donation(Object.assign({}, clause, { dutreil: false })).total);
verifie("Clause des statuts : sans effet en pleine propriété", T.donation(Object.assign({}, clause, { mode: "pp", clauseUsufruit: false })).total, T.donation(Object.assign({}, clause, { mode: "pp" })).total);
verifie("Article 790 : aucun titre éligible, pas de réduction", T.donation(d790).droits, 116388.70, 0.01);
verifie("Article 790 : taux d'exonération nul, pas de réduction", T.donation(Object.assign({}, d790, { ratio: 1, tauxDutreil: 0 })).reduction790ParEnfant, 0);
// Réduction limitée aux droits de la fraction éligible, liquidée en premier (BOI-ENR-DMTG-20-30-20-50, § 40 et 45).
verifie("Article 790 : fraction éligible (800 000 × 50 % × 25 % / 2 = 50 000) sous l'abattement, pas de réduction", T.donation(Object.assign({}, d790, { ratio: 0.5 })).reduction790ParEnfant, 0);
// 2 000 000 € à un enfant, ratio 60 % : éligible 300 000, taxable 200 000, droits 38 194,35 ; réduction 19 097,17.
// Total : 300 000 + 800 000 − 100 000 = 1 000 000 taxables, droits au barème ci-dessous.
var p790 = T.donation({ quotePart: 2000000, dutreil: true, ratio: 0.6, tauxDutreil: 0.75, age: 62, enfants: 1, mode: "pp" });
verifie("Article 790 : droits de la fraction éligible", p790.droitsEligiblesParEnfant, 38194.35, 0.01);
verifie("Article 790 : réduction de moitié de ces seuls droits", p790.reduction790ParEnfant, 19097.17, 0.01);
verifie("Article 790 : droits dus = droits avant réduction − réduction", p790.droits, 403.6 + 403.7 + 573.45 + 536392 * 0.2 + 350514 * 0.3 + 97162 * 0.4 - 19097.17, 0.01);
// Exemple de la page d'avant la dette nette (quote-part 586 505 €, ratio 65,25 %, deux enfants) : 16 286,98 € au lieu de 8 143,49 €.
var ratioPage = 779724 / 1195009.71;
verifie("Article 790 : exemple de la page, 16 286,98 €", T.donation({ quotePart: 586504.95, dutreil: true, ratio: ratioPage, tauxDutreil: 0.75, age: 62, enfants: 2, mode: "pp" }).droits, 16286.98, 0.01);
verifie("Article 790 : 2 000 000 € au ratio de 100 %, réduction de moitié inchangée", T.donation({ quotePart: 2000000, dutreil: true, ratio: 1, tauxDutreil: 0.75, age: 62, enfants: 1, mode: "pp" }).droits, T.parTranches(400000, T.BAREME_LIGNE_DIRECTE).montant / 2, 0.01);
// Exemple du § 45 : abattement et tranches basses déjà utilisés (200 000 € taxés avant), 1 500 000 € au ratio 2/3.
var e45 = T.donation({ quotePart: 1500000, dutreil: true, ratio: 2 / 3, tauxDutreil: 0.75, age: 69, enfants: 1, mode: "pp", anterieur: 300000 });
verifie("Article 790, exemple du § 45 : droits de la fraction éligible 50 000", e45.droitsEligiblesParEnfant, 50000, 0.01);
verifie("Article 790, exemple du § 45 : réduction 25 000", e45.reduction790ParEnfant, 25000, 0.01);
// Provisions et dettes financières lues dans une balance et une liasse.
var b15 = T.agregats(T.lireBalance("101000\tCapital\t-10000\n151000\tProvision litige\t-50000\n164000\tEmprunt\t-30000\n455000\tCCA\t-10000\n401000\tFournisseurs\t-25000\n512000\tBanque\t130000\n519000\tDécouvert\t-5000", "solde").comptes, "n");
verifie("Balance : provisions / dettes financières / dettes / trésorerie nette", [b15.provisions, b15.dettesFin, b15.dettes, b15.treso].join(" "), "50000 40000 70000 125000");
var l51 = T.lireLiasse(["DGFiP N° 2051-SD 2026", "Capital  DL 10 000", "Provisions pour risques  DP 40 000", "Provisions pour charges  DQ 10 000", "DS", "DT", "Emprunts établissements de crédit  DU 35 000", "Emprunts divers  DV 10 000", "EC 75 000", "EH 5 000"]).n;
verifie("Liasse 2051 : provisions / dettes financières hors concours bancaires", l51.provisions + " " + l51.dettesFin, "50000 40000");
var l33a = T.lireLiasse(["DGFiP N° 2033-A-SD 2026", "Total I  142  10 000", "Provisions pour risques et charges  154  50 000", "Emprunts et dettes assimilées  156  30 000", "Autres dettes (dont comptes courants d'associés  169  12 000 )  172  45 000", "Total III  176  75 000"]).n;
verifie("Liasse 2033-A : provisions / dettes financières / dettes", [l33a.provisions, l33a.dettesFin, l33a.dettes].join(" "), "50000 42000 75000");
var l33b = T.lireLiasse(["DGFiP N° 2033-A-SD 2026", "Total I  142  10 000", "Provisions  154", "Emprunts  156  30 000", "Autres dettes  169  172  45 000", "Total III  176  75 000"]).n;
verifie("Liasse 2033-A, provisions et comptes courants vides", [l33b.provisions, l33b.dettesFin].join(" "), "0 30000");
var tab = "2050-SD 2026\nCJ\t9 000\tCK\t\t9 000\t12 000\nDL\t459 000\t462 000\nEC\t\t20 000\nFL\t48 000\t47 000\nGG\t21 000\t20 000\nHI\t\t-3 000\nHN\t21 000\t17 000";
var lt = T.lireLiasse(tab);
verifie("Liasse tabulée, N vide : dettes N", lt.n.dettes, 0);
verifie("Liasse tabulée, N vide : dettes N-1", lt.p.dettes, 20000);
verifie("Liasse tabulée, N vide : résultat exceptionnel N", lt.n.rexc, 0);
verifie("Liasse tabulée, N vide : résultat exceptionnel N-1", lt.p.rexc, -3000);
verifie("Liasse tabulée, amortissements vides : actif circulant N", lt.n.ac, 9000);
verifie("Liasse tabulée, amortissements vides : actif circulant N-1", lt.p.ac, 12000);
verifie("Liasse tabulée, N-1 vide : dettes N-1", T.lireLiasse(tab.replace("EC\t\t20 000", "EC\t20 000\t")).p.dettes, 0);
verifie("Liasse tabulée, N-1 vide : dettes N", T.lireLiasse(tab.replace("EC\t\t20 000", "EC\t20 000\t")).n.dettes, 20000);
var fusion = T.lireLiasse("2050-SD 2026\nDL\t\t459 000\t\t462 000\nEC\t\t\t\t20 000\nFL\t\t48 000\t\t47 000");
verifie("Liasse tabulée, cellules fusionnées : N et N-1", [fusion.n.cp, fusion.p.cp, fusion.n.dettes, fusion.p.dettes].join(" "), "459000 462000 0 20000");
verifie("Liasse tabulée, actif N vide : N-1 gardé", T.lireLiasse(tab.replace("CJ\t9 000\tCK\t\t9 000\t12 000", "CJ\t\tCK\t\t\t12 000")).p.ac, 12000);
verifie("Liasse tabulée, une seule colonne : pas de N-1", T.lireLiasse("2050-SD 2026\nDL\t459 000\nEC\t20 000\nFL\t48 000\nHN\t").p, null);
var seule = T.lireLiasse("2050-SD 2026\nFL 48 000\nCJ 9 000\nDL 459 000\nTotal IV  EC");
verifie("Liasse, case vide : dettes à zéro", seule.n.dettes, 0);
verifie("Liasse, case vide : signalée", seule.vides.join(" "), "dettes");
verifie("Liasse, case vide : pas de N-1 inventé", seule.p, null);
var absente = T.lireLiasse("2050-SD 2026\nFL 48 000\nCJ 9 000\nDL 459 000");
verifie("Liasse, case absente : dettes inconnues et signalées", absente.n.dettes === null && absente.nonLues.indexOf("dettes") !== -1, true);
verifie("Liasse, feuille non collée : capitaux propres non signalés", T.lireLiasse("2052-SD 2026\nFL 48 000\nGG 21 000").nonLues.indexOf("cp"), -1);
var espaces = T.lireLiasse("2050-SD 2026\nFL 48 000  47 000\nDL 459 000  462 000\nEC  20 000");
verifie("Liasse sans tabulation, montant seul : signalé", espaces.colonneIncertaine.join(" "), "EC");

// --- 9. Non-régression : 2033, tête d'un montant prise pour un code de case, passif à une colonne ---
var t33 = ["N° 2033-A-SD 2026", "Exercice N clos le 31/12/2026", "Clients et comptes rattachés\t068\t142 500\t070\t\t142 500", "Disponibilités\t084\t100 000\t086\t\t100 000",
  "Total II\t096\t400 000\t098\t\t400 000", "Total I\t142\t400 000\t380 000", "Total III\t176\t350 000\t340 000", "N° 2033-B-SD 2026", "Services\t218\t900 000\t850 000",
  "Autres produits\t230\t0\t0", "Personnel\t250\t180 000\t170 000", "Cotisations\t252\t70 000\t65 000", "Dotations\t254\t20 000\t20 000", "Autres charges\t262\t0\t0",
  "Résultat d'exploitation\t270\t120 000\t110 000", "Impôt\t306\t25 000\t22 000", "Bénéfice\t310\t95 000\t88 000"];
var r33 = function (l) { var x = T.lireLiasse(l); return [x.n.cp, x.n.dettes, x.n.ca, x.n.personnel, x.n.rex, x.n.is, x.n.resultat, x.p.resultat].join(" "); };
var attendu33 = "400000 350000 900000 250000 120000 25000 95000 88000";
var pieges = ["Clients  068 142 500", "Clients\t068\t176 300\t070\t\t176 300", "Emprunts et dettes assimilées 156 270 000", "Emprunts\t156\t270 000", "Capital social 120 250 000",
  "Achats de marchandises 234 210 450", "Autres charges externes\t242\t310 000", "Constructions\t430\t306 200", "dont export\t217\t\t218\t900 000\t850 000"];
verifie("Liasse 2033 tabulée : clients de 142 500 €", r33(t33), attendu33);
verifie("Liasse 2033 en colonnes espacées : clients de 142 500 €", r33(t33.map(function (l) { return l.replace(/\t+/g, "  "); })), attendu33);
verifie("Liasse 2033, espaces insécables des milliers", r33(t33.map(function (l) { return l.replace(/(\d) (?=\d{3})/g, "$1\u202f"); })), attendu33);
pieges.forEach(function (p) { verifie("Liasse 2033, montant à tête de code : " + p.replace(/\t/g, " "), r33(t33.slice(0, 2).concat(p, t33.slice(2))), attendu33); });
verifie("Liasse 2033, brut 110 de 112 500 € : total net", T.lireLiasse(["2033-A-SD 2026", "Total général\t110\t112 500\t112\t12 500\t100 000"]).n.bilan, 100000);
verifie("Liasse 2033, amortissements 112 collés à leur code", T.lireLiasse(["2033-A-SD 2026", "Total général  110 222 500  112 110 000  112 500"]).n.bilan, 112500);
var passif1 = T.lireLiasse(["N° 2033-A-SD 2026", "Total I\t142\t400 000", "Total III\t176\t350 000", "N° 2033-B-SD 2026", "Services\t218\t900 000\t850 000", "Charges exceptionnelles\t300\t\t3 000", "Bénéfice\t310\t95 000\t88 000"]);
verifie("Liasse 2033 tabulée, passif à une colonne : N lu", passif1.n.cp + " " + passif1.n.dettes, "400000 350000");
verifie("Liasse 2033 tabulée, passif à une colonne : N-1 non lu", passif1.p.cp === null && passif1.p.dettes === null, true);
verifie("Liasse 2033 tabulée : charge exceptionnelle de N-1 à sa place", passif1.n.rexc + " " + passif1.p.rexc, "0 -3000");

// --- 10. Non-régression : têtes de montant hors des feuilles 2033-A et 2033-B, SIREN, postes entièrement amortis ---
var u65 = function (l) { return ["IMPÔT SUR LES SOCIÉTÉS  N° 2065-SD 2026", l]; };
["142 500", "176 500", "270 000"].forEach(function (m) {
  verifie("Liasse 2033 après une 2065 : bénéfice imposable de " + m, r33(u65("Bénéfice imposable au taux normal  " + m).concat(t33)), attendu33);
});
verifie("Liasse 2033 après une attestation : capital de 142 500 euros", r33(["SARL au capital de 142 500 euros"].concat(t33)), attendu33);
verifie("Liasse 2033, annexe à la suite : France 210 500", r33(t33.concat("ANNEXE", "Chiffre d'affaires France  210 500")), attendu33);
verifie("Liasse 2033, 2033-F à la suite : 210 000 parts", r33(t33.concat("COMPOSITION DU CAPITAL  N° 2033-F-SD 2026", "Nombre total de parts 210 000")), attendu33);
verifie("Liasse 2033, en-têtes en bas de feuille : cases gardées", r33(t33.slice(1, 7).concat("N° 2033-A-SD 2026", t33.slice(8), "N° 2033-B-SD 2026")), attendu33);
verifie("Liasse 2033, renvoi à la 2033-B dans la 2033-A : cases gardées", r33(t33.slice(0, 3).concat("à reporter ligne 322 du tableau n° 2033-B-SD 2026", t33.slice(3))), attendu33);
["Numéro SIRET de l'entreprise  310 456 789 00012", "310 456 789 00012", "SIREN 306 456 789", "SIREN 270 456 789", "RCS Metz 300 456 789"].forEach(function (x) {
  verifie("Liasse 2033, en-tête : " + x, r33([t33[0], x].concat(t33.slice(1, 7), t33[7], x, t33.slice(8))), attendu33);
});
var h40 = ["N° 2033-A-SD 2026", "Corporelles\t028\t10 000\t030\t2 000\t8 000\t9 000", "Financières\t040\t50 000\t042\t50 000\t\t", "Total I\t044\t60 000\t048\t52 000\t8 000\t9 000",
  "Disponibilités\t084\t60 000\t086\t\t60 000\t55 000", "Total II\t096\t60 000\t098\t\t60 000\t55 000", "Total\t110\t120 000\t112\t52 000\t68 000\t64 000", "Total I\t142\t58 000", "Total III\t176\t10 000", "Total\t180\t68 000"];
var net40 = function (l) { var x = T.lireLiasse(l); return [x.n.immoFinancieres, x.n.autresImmo, x.n.tresoActif, x.n.ac, x.netIncertain.join("+")].join(" "); };
verifie("Liasse 2033 tabulée, 040 entièrement déprécié", net40(h40), "0 8000 60000 60000 ");
verifie("Liasse 2033 tabulée, 040 déprécié, net à 0", net40(h40.map(function (l) { return l.replace("50 000\t\t", "50 000\t0\t"); })), "0 8000 60000 60000 ");
verifie("Liasse 2033 espacée, 040 supérieur au net du total : déprécié", net40(h40.map(function (l) { return l.replace(/\t+/g, "  "); })), "0 8000 60000 60000 ");
verifie("Liasse 2033 tabulée, sans N-1, 040 entièrement déprécié", net40(h40.map(function (l) { return l.replace(/\t(9 000|55 000|64 000)$/, ""); })), "0 8000 60000 60000 ");
verifie("Liasse 2033 tabulée, sans N-1 : pas de N-1 inventé", T.lireLiasse(h40.map(function (l) { return l.replace(/\t(9 000|55 000|64 000)$/, ""); })).p, null);
var vmp = ["N° 2050-SD 2026", "Valeurs mobilières\tCD\t20 000\tCE\t20 000\t\t", "Disponibilités\tCF\t60 000\tCG\t\t60 000\t55 000", "Total\tCJ\t80 000\tCK\t20 000\t60 000\t55 000"];
verifie("Liasse 2050 tabulée, valeurs mobilières dépréciées", T.lireLiasse(vmp).n.tresoActif, 60000);
verifie("Liasse 2050 espacée, valeurs mobilières dépréciées : signalé", T.lireLiasse(vmp.map(function (l) { return l.replace(/\t+/g, "  "); })).netIncertain.join(" "), "CD");
verifie("Liasse 2050 tabulée, poste sans amortissement : non signalé", T.lireLiasse(vmp.map(function (l) { return l.replace("CE\t20 000\t\t", "CE\t\t20 000\t"); })).netIncertain.join(" "), "");

// --- 11. Non-régression : « dont » suivi d'un montant sans espace, code répété en tête de N-1, SIREN sans libellé ---
var remplace = function (a, b) { return t33.map(function (l) { return l === a ? b : l; }); };
var serre33 = t33.map(function (l) { return l.replace(/(\d) (?=\d{3})/g, "$1"); });
var ebe33 = function (l) { var x = T.lireLiasse(l); return x.n.ebe + " " + x.p.ebe; };
["Dotations\t255\t800\t254\t20000\t20000", "Dotations 255 800 254 20000  20000", "Dotations  255  800  254  20000  20000"].forEach(function (d) {
  var l = serre33.map(function (x) { return x.indexOf("Dotations") ? x : d; }).concat("Résultat\t270\t120000\t110000", "Charges\t256\t0\t0");
  verifie("Liasse 2033, dont 255 à trois chiffres, montants sans espace : " + d.replace(/\t/g, "|"), ebe33(l), "140000 130000");
});
verifie("Liasse 2033, dont 217 à trois chiffres, montants sans espace", T.lireLiasse(["N° 2033-B-SD 2026", "Production\t214\t100000\t90000", "Services 217 600 218 90000 85000"]).n.ca, 190000);
["Services\t217\t218 940 000\t218 500", "Services  217  218 940 000  218 500"].forEach(function (d) {
  var x = T.lireLiasse(["N° 2033-B-SD 2026", d, "Bénéfice\t310\t95 000\t88 000"]);
  verifie("Liasse 2033, code répété en tête de N-1 : " + d.replace(/\t/g, "|"), x.n.ca + " " + x.p.ca, "940000 218500");
});
verifie("Liasse 2033, dont 217 de 218 500 € puis total", T.lireLiasse(["N° 2033-B-SD 2026", "Services\t217 218 500\t218 940 000\t850 000"]).n.ca, 940000);
[["SIREN", "310 456 789"], ["SARL X 310 456 789"], ["SAS Y 306 456 789"], ["SARL X 310 456 789 00012"]].forEach(function (x) {
  verifie("Liasse 2033, en-tête sans libellé : " + x.join(" / "), r33([t33[0]].concat(x, t33.slice(1, 8), x, t33.slice(8))), attendu33);
});
verifie("Liasse 2033, résultat de 456 789 € gardé, même suivi d'une annexe", T.lireLiasse(["N° 2033-B-SD 2026", "Services 218 900 000", "Bénéfice 310 456 789", "Titres 310 500"]).n.resultat, 456789);
[["BILAN SIMPLIFIÉ 2033-A", "COMPTE DE RÉSULTAT 2033-B"], ["BILAN SIMPLIFIÉ 2033A", "COMPTE DE RÉSULTAT 2033B"], ["BILAN SIMPLIFIÉ  DGFiP N° 2033-A-SD", "COMPTE DE RÉSULTAT SIMPLIFIÉ  DGFiP N° 2033-B-SD"]].forEach(function (x) {
  verifie("Liasse 2033 après une 2065, titre avant le numéro : " + x[0], r33(["IMPÔT SOCIÉTÉS 2065", "Bénéfice imposable 142 500", x[0]].concat(t33.slice(1, 7), x[1], t33.slice(8))), attendu33);
});
var vmp0 = ["N° 2050-SD 2026", "Matériel\tAT\t10 000\tAU\t2 000\t8 000", "Titres\tCU\t0\tCV", "TOTAL (II)\tBJ\t60 000\tBK\t2 000\t58 000", "Valeurs mobilières\tCD\t20 000\tCE\t20 000\t0",
  "Disponibilités\tCF\t60 000\tCG\t\t60 000", "TOTAL (III)\tCJ\t80 000\tCK\t20 000\t60 000", "N° 2051-SD 2026", "TOTAL (IV)\tEC\t10 000"];
var l0 = T.lireLiasse(vmp0);
verifie("Liasse 2050 tabulée, sans N-1, valeurs mobilières dépréciées, net « 0 »", [l0.n.tresoActif, l0.n.ac, l0.netIncertain.join("+"), l0.p].join(" "), "60000 60000  ");

// --- 12. Non-régression : code de case séparé par un seul espace du montant qui le précède (PDF de la 2033), SIREN suivi de « Néant * » ---
var sci33 = function (e) {
  var x = T.lireLiasse(["N° 2033-A-SD 2026", "Total I (5) 044  480 000" + e + "048  120 000  360 000", "Disponibilités  084  12 500" + e + "086  12 500", "Total II 096  15 000" + e + "098  15 000",
    "Total général (I + II) 110  495 000" + e + "112  120 000  375 000", "Total I 142  95 000", "Total III 176  280 000", "Total général 180  375 000"]);
  return [x.n.aib, x.n.ain, x.n.treso, x.n.ac, x.n.bilan, x.desequilibre].join(" ");
};
["  ", " "].forEach(function (e) { verifie("Liasse 2033, code des amortissements après le brut, " + e.length + " espace(s)", sci33(e), "480000 360000 12500 15000 375000 false"); });
[["110  495 000 112  112 000  383 000", 383000], ["110  495 000 112  112 500  382 500  370 000", 382500], ["110  112 500 112  112 500", 112500], ["110  112 500 112  100 000  12 500", 12500],
 ["110  495 000 112 112 500 382 500".replace(/ 382/, "  382"), 382500], ["110  495 112 112  95 112  400 000", 400000],
 ["110  495 000 112 112  112 500  494 887 612", 494887612], ["110  495 000 112  112  112 500  494 887 612", 494887612], ["110\t495 000 112\t112\t\t495 000 112", 495000112]].forEach(function (x) {
  verifie("Liasse 2033, total général : " + x[0].replace(/\t/g, "|"), T.lireLiasse(["N° 2033-A-SD 2026", "Total général  " + x[0]]).n.bilan, x[1]);
});
verifie("Liasse 2033, disponibilités de 12 500 086 € : gardées", T.lireLiasse(["N° 2033-A-SD 2026", "Disponibilités  084  12 500 086  086  12 500 086"]).n.tresoActif, 12500086);
[["Services *  217  6 000 218  900 000", 900000], ["Services *  217  6 000 218  900 000  850 000", 900000], ["Services *  217  6 000 218  218 900", 218900], ["Services *  217  6 000 218  218  9 000 000", 9000000],
 ["Services *  217  6 000 218  218 9 000 000", 9000000], ["Ventes *  209  244 902 210  581 198", 581198], ["Services *  217  1 218 651  218  1 300 000", 1300000], ["Services *\t217\t1 218 651\t218\t1 300 000", 1300000], ["Services *  217 218  36 000", 36000]].forEach(function (x) {
  verifie("Liasse 2033, dont et total : " + x[0], T.lireLiasse(["N° 2033-B-SD 2026", x[0]]).n.ca, x[1]);
});
verifie("Liasse 2033, dont 255 et total 254, un espace", T.lireLiasse(["N° 2033-B-SD 2026", "Dotations  255  4 000 254  20 000", "Résultat  270  120 000"]).n.ebe, 140000);
["Désignation de l'entreprise  SARL DUPONT 310 456 789  Néant  *", "Désignation de l'entreprise  SARL DUPONT 306 456 789  Néant  *", "Désignation de l'entreprise  SARL DUPONT 098 456 789  Néant  *",
 "Formulaire obligatoire (article 302 septies A bis du  Désignation de l'entreprise  SARL DUPONT 310 456 789  Néant  *"].forEach(function (x) {
  verifie("Liasse 2033, SIREN sans libellé : " + x, r33([t33[0], x].concat(t33.slice(1, 8), x, t33.slice(8))) + " " + T.lireLiasse([t33[0], x].concat(t33.slice(1))).n.ac, attendu33 + " 400000");
});

// --- 13. Non-régression : liasse scannée, tout séparé par un seul espace (code des amortissements, N et N-1), cases « dont », codes mal reconnus ---
[["Total I 044 480 000 048 120 000 360 000", "aib ain", "480000 360000"], ["Total I 044 480000 048 120 000 360 000 350 000", "aib ain", "480000 360000"], ["Total I 044 480 000 048 480 000 350 000", "aib ain", "480000 480000"],
 ["Total general 110 495 000 112 120 000 375 000", "bilan", "375000"], ["Total II 096 135 000 098 5 000 130 000", "ac", "130000"], ["VMP 080 10 000 082 1 000 9 000", "treso", "9000"],
 ["Immobilisations financieres 040 25 000 042 5 000 20 000", "immoFinancieres", "20000"]].forEach(function (x) {
  var l = T.lireLiasse(["N° 2033-A-SD 2026", x[0]]);
  verifie("Liasse 2033 scannée : " + x[0], x[1].split(" ").map(function (k) { return l.n[k]; }).join(" ") + " " + l.fusionnees.join(), x[2] + " ");
});
var faux044 = T.lireLiasse(["N° 2033-A-SD 2026", "Total I 044 480 000 048 121 000 360 000", "Total II 096 15 000 098 15 000"]);
verifie("Liasse 2033 scannée, coupure non prouvée : case vidée et signalée", [faux044.n.aib, faux044.n.ain, faux044.n.autresImmo, faux044.fusionnees.join(), faux044.nonLues.indexOf("ain") !== -1].join("|"), "|||044|true");
verifie("Liasse 2050 scannée, amortissements, net et N-1", (function (x) { return x.n.aib + " " + x.n.ain + " " + x.p.ain; })(T.lireLiasse(["N° 2050-SD 2026", "TOTAL (II) BJ 480 000 BK 120 000 360 000 350 000"])), "480000 360000 350000");
var scan52 = T.lireLiasse(["N° 2051-SD 2026", "TOTAL (I) DL 243400 148 400", "N° 2052-SD 2026", "CA FL 940 000 910 500", "Salaires FyY 180000 175 000", "Charges sociales FZ 72 000 70 000", "Dotations GA 31000 30 000", "Resultat GG 118000 110 000"]);
verifie("Liasse 2052 scannée, N et N-1 : coupure sûre", [scan52.n.cp, scan52.p.cp, scan52.n.rex, scan52.p.rex, scan52.n.ebe, scan52.p.ebe].join(" "), "243400 148400 118000 110000 149000 140000");
verifie("Liasse 2052 scannée, N et N-1 réunis : case vidée et signalée", scan52.n.ca + " " + scan52.fusionnees.join() + " " + (scan52.nonLues.indexOf("ca") !== -1), "null FL true");
verifie("Liasse 2052 scannée, FY mal reconnu : signalé", scan52.incompletes.filter(function (x) { return x.rubrique === "personnel"; }).map(function (x) { return x.cases.join(); }).join(), "FY");
verifie("Liasse, chiffre d'affaires de 120 000 000 € : gardé", T.lireLiasse(["N° 2052-SD 2026", "CA FL 120 000 000"]).n.ca, 120000000);
verifie("Liasse, chiffre d'affaires de 123 456 789 € dans sa colonne : gardé", T.lireLiasse(["N° 2052-SD 2026", "CA FL  123 456 789"]).n.ca, 123456789);
var expl33 = function (autres, dotations) {
  return T.lireLiasse(["N° 2033-B-SD 2026", "Ventes 209 210", "Biens 215 214", "Services 217 60 000 218 900 000", "Autres produits 230", dotations || "Dotations 255 254 20 000", "Depreciations 256", autres, "I - II 270 120 000", "Produits financiers 280", "Charges financieres 294", "Benefice 310 95 000"]);
};
["Autres charges 262 12 500", "Autres charges 259 2 000 260 1 500 262 12 500", "Autres charges 259 260 1 500 262 12 500", "Autres charges 259  2 000 260  1 500 262  12 500", "Autres charges 260 1 500 262 12 500",
 "Autres charges\t259\t2 000\t260\t1 500\t262\t12 500", "Autres charges 259 260 262 12 500"].forEach(function (d) {
  verifie("Liasse 2033, « dont » 259 et 260 puis 262 : " + d.replace(/\t/g, "|"), expl33(d).n.ebe + " " + expl33(d).incompletes.length, "152500 0");
});
verifie("Liasse 2033, code 254 mal reconnu : EBE signalé incomplet", expl33("Autres charges 262 12 500", "Dotations 255 2S4 20 000").incompletes.map(function (x) { return x.rubrique + " " + x.cases.join(); }).join(), "ebe 254");
["Services 217 60 000 218 940 000  218 500", "Services  217  60 000 218  940 000  218 500"].forEach(function (d) {
  var x = T.lireLiasse(["N° 2033-B-SD 2026", d]);
  verifie("Liasse 2033, N-1 qui commence par 218 : " + d, x.n.ca + " " + x.p.ca, "940000 218500");
});
verifie("Liasse 2033, « dont » à 0 imprimé, total qui commence par son code", T.lireLiasse(["N° 2033-B-SD 2026", "Services 217 0 218 218 722"]).n.ca, 218722);
var un218 = T.lireLiasse(["N° 2033-B-SD 2026", "Services 217 60 000 218 940 000 218 500"]);
verifie("Liasse 2033, N-1 qui commence par 218, un seul espace : case vidée et signalée", un218.n.ca + " " + un218.fusionnees.join(), "null 218");

// --- 14. Non-régression : net égal au brut puis N-1, postes entièrement dépréciés, grands montants en colonnes ---
var np = function (l, k) { var x = T.lireLiasse(l); return k.map(function (c) { return x.n[c] + "/" + (x.p ? x.p[c] : null); }).join(" ") + " " + x.netIncertain.join("+") + " " + x.fusionnees.join("+"); };
verifie("Liasse 2033 scannée, sans amortissement, N-1 de 1 850 €", np(["N° 2033-A-SD 2026", "VMP 080 082", "Disponibilités 084 60 000 086 60 000 1 850", "Total II 096 60 000 098 60 000 1 850"], ["treso", "ac"]), "60000/1850 60000/1850  ");
verifie("Liasse 2033 scannée, sans amortissement, N-1 de 1 480 000 €", np(["N° 2033-A-SD 2026", "Total I 044 480 000 048 480 000 1 480 000"], ["ain"]), "480000/1480000  ");
verifie("Liasse 2050 scannée, sans amortissement, N-1 de 1 250 000 €", np(["N° 2050-SD 2026", "VMP CD CE", "Disponibilités CF 350 000 CG 350 000 1 250 000"], ["treso"]), "350000/1250000  ");
verifie("Liasse 2033 scannée, écart d'arrondi d'un euro : coupure gardée", np(["N° 2033-A-SD 2026", "Total I 044 480 000 048 120 000 359 999 350 000"], ["ain"]), "359999/350000  ");
var part = function (bk, net) { return ["N° 2050-SD 2026", "Participations  CS  100 000  CT  100 000  60 000", "TOTAL (II)  BJ  500 000  BK  " + bk + net + "  320 000", "Disponibilités  CF  40 000  CG  40 000  30 000", "TOTAL (III)  CJ  40 000  CK  40 000  30 000", "TOTAL GENERAL  CO  540 000  1A  " + bk + (net ? "  390 000" : "540 000") + "  350 000"]; };
verifie("Liasse 2050 espacée, participations peut-être dépréciées, avec N-1 : signalé", T.lireLiasse(part("150 000", "  350 000")).netIncertain.join(), "CS");
verifie("Liasse 2050 espacée, amortissements du total inférieurs aux participations : non signalé", T.lireLiasse(part("50 000", "  450 000").map(function (l) { return l.replace("  390 000", "  490 000"); })).netIncertain.join(), "");
verifie("Liasse 2050 espacée, actif sans amortissement, avec N-1 : non signalé", T.lireLiasse(part("", "500 000").map(function (l) { return l.replace("  390 000", "540 000"); })).netIncertain.join(), "");
var ac33 = function (fin, l1, tot) { return np(["N° 2033-A-SD 2026", l1 || "Total I  044  480 000  048  120 000  360 000", "Total II  096  15 000  098  15 000" + fin, "Total general  110  495 000  112  " + (tot || "135 000  360 000")], ["ac"]); };
verifie("Liasse 2033, actif circulant entièrement déprécié, net vide", ac33(""), "0/null  ");
verifie("Liasse 2033, actif circulant entièrement déprécié, net « 0 »", ac33("  0").split("/")[0], "0");
verifie("Liasse 2033, actif circulant entièrement déprécié, N-1 de 8 000 €", ac33("  8 000"), "0/8000  ");
verifie("Liasse 2033, actif circulant non déprécié", ac33("  8 000", null, "120 000  375 000"), "15000/8000  ");
verifie("Liasse 2033, immobilisations sans amortissement, actif circulant déprécié", ac33("  8 000", "Total I  044  480 000  048  480 000  480 000", "15 000  480 000"), "0/8000  ");
verifie("Liasse 2052, chiffre d'affaires de 512 340 000 € et N-1 dans sa colonne", np(["N° 2052-SD 2026", "CA  FL 512 340 000  498 100 000"], ["ca"]), "512340000/498100000  ");
verifie("Liasse 2052, chiffre d'affaires de plus d'un milliard, deux colonnes", np(["N° 2052-SD 2026", "CA  FL  1 512 340 000  1 498 100 000"], ["ca"]), "1512340000/1498100000  ");
verifie("Liasse 2050, total général de plus d'un milliard", np(["N° 2050-SD 2026", "TOTAL GENERAL  CO  1 512 340 000  1A  12 340 000  1 500 000 000  1 400 000 000"], ["bilan"]), "1500000000/1400000000  ");
verifie("Liasse 2052, N et N-1 réunis puis une autre colonne : toujours vidé", T.lireLiasse(["N° 2052-SD 2026", "CA FL 940 000 910 500  29 500"]).fusionnees.join(), "FL");

// --- 15. Non-régression : comptes courts et sous-totaux, balance à six colonnes, N et N-1 réunis, « dont » égal à un code ---
var bal = function (lignes, format) {
  var b = T.lireBalance(lignes.map(function (l) { return l.replace(/\|/g, "\t"); }).join("\n"), format || "solde"), a = T.agregats(b.comptes, "n");
  return [b.comptes.length, a.ca, a.ebe, a.cp, a.treso, a.dettes].join(" ");
};
verifie("Balance, comptes de trois et six chiffres mêlés", bal(["101|Capital|-10000", "106|Réserves|-5000", "120|Résultat|-3000", "455100|CC|-7000", "512000|Banque|25000"]), "5 0 0 18000 25000 7000");
verifie("Balance, numéros sans zéros finaux", bal(["101|Capital|-10000", "164|Emprunt|-50000", "2154|Matériel|60000", "281540|Amort|-20000", "607|Achats|80000", "641100|Salaires|30000", "707|Ventes|-150000", "512|Banque|60000"]), "8 150000 40000 50000 60000 50000");
verifie("Balance, 101 et 101300 de même montant : compté une fois", bal(["101|Capital|-10000", "101300|Capital|-10000", "512000|Banque|10000"]), "2 0 0 10000 10000 0");
verifie("Balance, sous-totaux d'un plan à cinq chiffres", bal(["10100|Capital|-10000", "10|Capital et réserves|-10000", "51200|Banque|10000", "51|Banques|10000"]), "2 0 0 10000 10000 0");
verifie("Balance, sous-totaux de quatre chiffres", bal(["101000|Capital|-10000", "1010|Sous-total|-10000", "512000|Banque|10000", "5120|Banques|10000"]), "2 0 0 10000 10000 0");
verifie("Balance, sous-totaux d'un plan à quatre chiffres", bal(["101|Capital|-10000", "1011|Capital|-10000", "512|Banques|10000", "5121|A|4000", "5122|B|6000"]), "3 0 0 10000 10000 0");
verifie("Balance, sous-totaux emboîtés (10, 101, 5, 51, 512)", bal(["10|Capital|-10000", "101|Capital|-10000", "101000|Capital|-10000", "51|Banques|10000", "512|Banques|10000", "512100|A|4000", "512200|B|6000"]), "3 0 0 10000 10000 0");
verifie("Balance, sous-total arrondi d'un plan à six chiffres : écarté", bal(["101000|Capital|-10000.40", "512100|A|4000.20", "512200|B|6000.20", "512|Banques|10000"]).split(" ").slice(0, 1).join(), "3");
verifie("Balance, 641 et 641100 de montants différents, équilibrée : les deux comptes gardés", bal(["101000|Capital|-10000", "641|Salaires|7000", "641100|Primes|1000", "512000|Banque|2000"]), "4 0 -8000 2000 2000 0");
verifie("Balance, compte de même montant que son sous-compte, équilibrée : gardé", bal(["1010|Capital|-10000", "411|Clients|5000", "4111|Client A|5000"]).split(" ")[0], "3");
var six = ["Compte|Intitulé|Ouv. débit|Ouv. crédit|Mvt débit|Mvt crédit|Solde débiteur|Solde créditeur", "101000|Capital||10 000,00||||10 000,00", "512000|Banque|10 000,00||40 000,00|20 000,00|30 000,00|", "607000|Achats|||20 000,00||20 000,00|", "706000|Ventes||||40 000,00||40 000,00", "467000|Soldé|||500,00|500,00||"];
["debitcredit", "comparative", "solde"].forEach(function (f) { verifie("Balance à six colonnes, format " + f, bal(six, f), "5 40000 20000 30000 30000 0"); });
verifie("Balance à six colonnes, mouvements cumulés avec l'ouverture", bal(six.map(function (l) { return l.replace("|10 000,00||||10 000,00", "|10 000,00||10 000,00||10 000,00").replace("10 000,00||40 000,00|", "10 000,00||50 000,00|"); }), "debitcredit"), "5 40000 20000 30000 30000 0");
var enTrop = function (l, f) { return T.lireBalance(l.replace(/\|/g, "\t"), f).colonnesEnTrop; };
verifie("Balance, colonnes en trop signalées", enTrop("101000|Capital|-1|-2|-3|-4|-5\n512000|Banque|1|2|3|4|5", "comparative"), 5);
verifie("Balance, N, N-1 et écart : non signalé", enTrop("101000|Capital|-10|-20|10\n512000|Banque|30|25|5", "comparative"), 0);
verifie("Balance, débit, crédit et solde : non signalé", enTrop("101000|Capital||20|-20\n512000|Banque|30|10|20", "debitcredit"), 0);
var l230 = T.lireLiasse(["N° 2033-B-SD 2026", "Ventes de marchandises 210 700000 680500", "Autres produits 230 500 400", "Dotations 254 31000 30000", "Autres charges 262 700 650", "Resultat d'exploitation 270 118000 110 000"]);
verifie("Liasse 2033 scannée, « 500 400 » : réunion de N et N-1 signalée", l230.reunionPossible.join(), "230,262");
var l347 = function (sep, dont) { var x = T.lireLiasse(["N° 2033-B-SD 2026", ["Produits exceptionnels", "290", "100 309", "420"].join(sep), ["Charges exceptionnelles", "347"].concat(dont, ["300", "361", "118"]).join(sep)]); return x.n.rexc + " " + x.p.rexc; };
[["\t", "300"], ["\t", "299"], ["\t", ""], ["  ", "300"], ["  ", "299"]].forEach(function (x) { verifie("Liasse 2033, « dont » 347 de « " + x[1] + " » " + (x[0] === "\t" ? "en texte tabulé" : "séparé par des espaces"), l347(x[0], [x[1]]), "99948 302"); });
verifie("Liasse 2033, total de 300 € en case 300, « dont » vide", T.lireLiasse(["N° 2033-B-SD 2026", "Produits exceptionnels\t290\t1 000\t420", "Charges exceptionnelles\t347\t\t300\t300\t361"]).n.rexc, 700);

// --- 16. Non-régression : sous-totaux arrondis, lignes sans compte, balance déséquilibrée, tiret après un code, montants collés ---
var balC = function (l) { return bal(l, "comparative"); }, lisB = function (l, f) { return T.lireBalance(l.join("\n").replace(/\|/g, "\t"), f || "solde"); };
verifie("Balance, sous-totaux arrondis d'un plan à cinq chiffres", balC(["10|Cap|-10001|-9001", "10100|C|-6000|-6000", "10600|R|-4000|-3000", "40|F|-5000|-5000", "40100|F|-5000|-5000", "51|B|15001|14001", "51200|B|10000|9000", "51400|B2|5000|5000"]), "5 0 0 10000 15000 5000");
verifie("Balance, sous-total arrondi de quatre chiffres, plan à six chiffres", bal(["5121|S|10001", "512100|B|6000", "512110|B|4000", "101000|C|-10000"]), "3 0 0 10000 10000 0");
verifie("Balance, compte court voisin mais hors arrondi : gardé", bal(["1010|Capital|-10005", "411|Clients|5005", "4111|Client A|5000"]).split(" ")[0], "3");
verifie("Balance, ligne « Résultat » en euros entiers : pas un compte", balC(["101000|Capital|-10000|-10000", "512000|Banque|55000|40000", "706000|Ventes|-60000|-50000", "607000|Achats|15000|20000", "Résultat||45000|30000", "Bénéfice|45000|30000"]), "4 60000 45000 55000 55000 0");
verifie("Balance, ligne « Classe 2 » en tête : pas un compte", balC(["Classe 2|Immobilisations|120000|110000", "215000|Matériel|120000|110000", "101000|Capital|-120000|-110000"]), "2 0 0 120000 0 0");
verifie("Balance, intitulé avant le numéro : comptes lus", balC(["Capital|101000|-10000|-10000", "Banque|512000|10000|10000", "Résultat||45000|30000"]), "2 0 0 10000 10000 0");
var partielle = ["10|C|-10000", "101000|C|-10000", "40|F|-5000", "401000|F|-5000", "512000|B|25000"];
verifie("Balance partielle, sous-total égal à l'écart : écarté", bal(partielle), "3 0 0 10000 25000 5000");
verifie("Balance partielle : écart signalé", lisB(partielle).ecartN, 10000);
verifie("Balance, 455 et 455100 à un euro d'arrondi près : les deux gardés", bal(["101000|C|-10000", "455|CC A|-7000", "455100|CC B|-3000", "512000|B|20001"]), "4 0 0 10000 20001 10000");
verifie("Balance à un euro d'arrondi près : aucun écart signalé", lisB(["101000|C|-10000", "455|CC A|-7000", "455100|CC B|-3000", "512000|B|20001"]).ecartN, 0);
verifie("Balance avec centimes : écart d'un euro signalé", lisB(["101000|C|-10000,50", "512000|B|10001,50"]).ecartN, 1);
verifie("Balance, compte égal à son sous-compte : reprise signalée", lisB(["1010|Capital|-10000", "411|Clients|5000", "4111|Client A|5000"]).repris.join(), "411");
["—", "-", "–"].forEach(function (x) {
  var l = T.lireLiasse(["N° 2052-SD 2026", "CA  FL 940 000  910 500", "Salaires  FY 180 000  175 000", "Charges sociales  FZ " + x + " 72 000  70 000", "Dotations  GA " + x + " 31 000  30 000", "REX  GG 118 000  110 000"]);
  verifie("Liasse 2052, « " + x + " » après le code : cases signalées, rubriques non lues", [l.perdues.join(), l.n.personnel, l.n.ebe, l.p.personnel, l.fusionnees.length].join(" "), "FZ,GA   " + " 0");
});
["|", "_", ":"].forEach(function (x) {
  var l = T.lireLiasse(["N° 2052-SD 2026", "Salaires  FY 180 000  175 000", "Charges sociales  FZ " + x + " 72 000  70 000"]), s = T.lireLiasse(["N° 2033-B-SD 2026", "Salaires  250 180 000  175 000", "Charges sociales  252 " + x + " 72 000  70 000"]);
  verifie("Liasse, « " + x + " » après le code : montants lus", [l.n.personnel, l.p.personnel, s.n.personnel, s.p.personnel].join(" "), "252000 245000 252000 245000");
});
var tiret = function (l) { var x = T.lireLiasse(["N° 2052-SD 2026", "Salaires\tFY\t180 000\t175 000", l]); return [x.n.personnel, x.p.personnel, x.perdues.length].join(" "); };
verifie("Liasse tabulée, tiret seul en N : zéro, N-1 lu", tiret("Charges\tFZ\t-\t70 000"), "180000 245000 0");
verifie("Liasse tabulée, tirets en N et N-1 : case vide", tiret("Charges\tFZ\t-\t-"), "180000 175000 0");
verifie("Liasse, montant négatif collé à son signe : lu", T.lireLiasse(["N° 2053-SD 2026", "BENEFICE OU PERTE  HN -12 000  5 000"]).n.resultat, -12000);
["FL 940 000910 500", "FL 940 500910 500", "FL 1 240 000910 500", "FL 940 000(5 000)"].forEach(function (x) {
  var l = T.lireLiasse(["N° 2052-SD 2026", "CA " + x, "Salaires FY 180 000  175 000"]);
  verifie("Liasse, « " + x + " » : vidé et signalé", l.fusionnees.join() + " " + l.n.ca, "FL null");
});
["218 940 000910 500", "250 180 000175 000", "270 118 000110 000"].forEach(function (x) { verifie("Liasse 2033, « " + x + " » : signalé", T.lireLiasse(["N° 2033-B-SD 2026", "Libellé " + x, "Impôt 306 5 000  4 000"]).fusionnees.join(), x.slice(0, 3)); });
verifie("Liasse 2052, « 500 45000 » : deux montants", T.lireLiasse(["N° 2052-SD 2026", "CA FL 500 45000"]).p.ca, 45000);

// --- 17. Non-régression : tiret seul dans sa colonne, montant nul (liasse à deux espaces ou tabulée, balance de tableur) ---
var l2033 = ["N° 2033-A-SD 2026", "Autres immobilisations  014  176 309  016  -  176 309  176 309", "Total I  044  480 000  048  120 000  360 000  390 000", "Valeurs mobilières  080  -  082  -  -  -",
  "Disponibilités  084  60 000  086  -  60 000  45 000", "Charges constatées d'avance  092  -  094  -  142 607", "Total II  096  135 000  098  -  135 000  110 000", "Total général  110  615 000  112  120 000  495 000  500 000",
  "Total I  142  243 400  230 000", "Total III  176  251 600  270 000", "Total général  180  495 000  500 000", "N° 2033-B-SD 2026", "Production vendue de services  217  -  218  940 000  910 500",
  "Autres produits  230  -  400", "Salaires  250  180 000  175 000", "Charges sociales  252  72 000  70 000", "Dotations  255  -  254  31 000  30 000", "Provisions  256  -  5 000", "Autres charges  262  700  -",
  "Résultat d'exploitation  270  118 000  110 000", "Produits financiers  280  -  -", "Charges financières  294  2 000  2 500", "Produits exceptionnels  290  -  1 000", "Charges exceptionnelles  300  -  -",
  "Impôt  306  25 000  22 000", "Bénéfice  310  91 000  86 500"];
var resume = function (l) { return [l.n, l.p].map(function (x) { return [x.ca, x.ebe, x.treso, x.ac, x.rexc, x.cp, x.dettes, x.resultat].join(" "); }).join(" / ") + " / " + l.perdues.join() + l.fusionnees.join(); };
var attendu2033 = "940000 149700 60000 135000 0 243400 251600 91000 / 910500 144600 45000 110000 1000 230000 270000 86500 / ";
[["-", "  "], ["—", "  "], ["-", "\t"], ["0", "  "]].forEach(function (x) {
  verifie("Liasse 2033, cases vides « " + x[0] + " »" + (x[1] === "\t" ? ", tabulée" : ""), resume(T.lireLiasse(l2033.map(function (l) { return l.replace(/  -(?=  |$)/g, "  " + x[0]).replace(/ {2}/g, x[1]); }))), attendu2033);
});
["  ", "\t"].forEach(function (sep) {
  var l = T.lireLiasse(["N° 2033-A-SD 2026", "Valeurs mobilières  080  50 000  082  50 000  -  20 000", "Disponibilités  084  60 000  086  10  59 990  45 000", "Total I  044  480 000  048  120 000  360 000  390 000",
    "Total II  096  185 000  098  50 000  135 000  130 000", "Total général  110  665 000  112  170 000  495 000  520 000"].map(function (x) { return x.replace(/ {2}/g, sep); }));
  verifie("Liasse 2033, poste entièrement déprécié, net « - »" + (sep === "\t" ? ", tabulée" : ""), [l.n.treso, l.p.treso, l.netIncertain.length].join(" "), "59990 65000 0");
});
// Le zéro ne tient pas dans le tableau : le tiret reste signalé.
verifie("Liasse, tiret isolé et trois montants : signalé", T.lireLiasse(["N° 2052-SD 2026", "Salaires  FY  180 000  175 000", "Charges  FZ  -  72 000  70 000"]).perdues.join(), "FZ");
verifie("Liasse, tiret isolé, une seule colonne ailleurs : signalé", T.lireLiasse(["N° 2051-SD 2026", "Capitaux propres  DL  -  12 000", "Dettes  EC  30 000"]).perdues.join(), "DL");
verifie("Liasse, tiret isolé, amortissements + net différents du brut : signalé", T.lireLiasse(["N° 2033-A-SD 2026", "Disponibilités  084  60 000  086  -  10 000  50 000", "Dettes  176  30 000  20 000"]).perdues.join(), "084");
["-", "-   €", " -\u00a0€ ", "0,00"].forEach(function (z) {
  var b = T.lireBalance([["101000", "Capital", "-10 000,00", "-10 000,00"], ["164000", "Emprunt", "-30 000,00", z], ["215000", "Matériel", "40 000,00", z], ["401000", "Fournisseurs", z, "-5 000,00"], ["411000", "Clients", "12 000,00", "8 000,00"],
    ["512000", "Banque", "23 000,00", "42 000,00"], ["607000", "Achats", "20 000,00", "15 000,00"], ["658000", "Charges", z, "2 000,00"], ["706000", "Ventes", "-55 000,00", "-52 000,00"]].map(function (l) { return l.join("\t"); }).join("\n"), "comparative");
  verifie("Balance, solde nul « " + z + " »", [b.comptes.length, b.rejets, b.ecartN, b.ecartP, T.agregats(b.comptes, "n").dettes, T.agregats(b.comptes, "p").dettes].join(" "), "9 0 0 0 30000 5000");
});
verifie("Balance débit et crédit, « - » dans les cases vides", bal(["101000|C|-|10000", "512000|B|10000|-"], "debitcredit"), bal(["101000|C||10000", "512000|B|10000|"], "debitcredit"));
verifie("Balance à six colonnes, « - » dans les cases vides", bal(["101000|C|-|10000|-|-|-|10000", "512000|B|10000|-|5000|3000|12000|-", "706000|V|-|-|-|2000|-|2000"], "debitcredit"), bal(["101000|C||10000||||10000", "512000|B|10000||5000|3000|12000|", "706000|V||||2000||2000"], "debitcredit"));

// --- 18. Non-régression : premier exercice (N-1 en tirets), montant négatif au format Comptabilité ---
var premier = ["N° 2051-SD 2026", "Capitaux propres  DL  115 000  -", "Dettes  EC  200 000  -", "N° 2052-SD 2026", "CA  FL  700 000  -", "Salaires  FY  180 000  -", "Dotations  GA  20 000  -", "REX  GG  90 000  -", "N° 2053-SD 2026", "Résultat  HN  65 000  -"];
["  ", "\t"].forEach(function (sep) {
  ["-", "0"].forEach(function (z) {
    var l = T.lireLiasse(premier.map(function (x) { return x.replace(/  -$/, "  " + z).replace(/ {2}/g, sep); }));
    verifie("Liasse, colonne N-1 entière « " + z + " »" + (sep === "\t" ? ", tabulée" : "") + " : pas d'exercice N-1", [l.p, l.n.ebe, l.n.rex, l.n.cp].join(" "), " 110000 90000 115000");
  });
});
verifie("Liasse, un seul montant en N-1 : exercice N-1 gardé", (T.lireLiasse(premier.map(function (x) { return x.replace("115 000  -", "115 000  50 000"); })).p || {}).cp, 50000);
var rex270 = function (l) { var x = T.lireLiasse(["N° 2033-B-SD 2026", "Ventes\t218\t940 000\t910 500", "Dotations\t254\t31 000\t30 000", l]); return [x.n.rex, x.p.rex, x.n.ebe, x.p.ebe, x.perdues.join()].join("/"); };
[["-   30 000\t-   ", "-30000/0/1000/30000/"], ["118 000\t- 25 000", "118000/-25000/149000/5000/"], ["- 30 000\t-25 000", "-30000/-25000/1000/5000/"], ["-   30 000 €\t-   25 000 €", "-30000/-25000/1000/5000/"],
  ["-   1 230 000,50\t—   25 000", "-1230000.5/-25000/-1199000.5/5000/"], ["± 30 000\t-25 000", "////270"], ["-\t30 000", "0/30000/31000/60000/"]].forEach(function (x) {
  verifie("Liasse tabulée, 270 « " + x[0].replace("\t", " | ") + " »", rex270("Résultat d'exploitation\t270\t" + x[0]), x[1]);
});
verifie("Liasse à deux espaces, « 270  -  30 000  - » : signalé, non lu", rex270("Résultat d'exploitation  270  -  30 000  -"), "////270");
[["310  40 000 - 254 300", "50000 40000 "], ["310 40 000 - 254 300", "50000 40000 "]].forEach(function (x) {
  var l = T.lireLiasse(["N° 2033-B-SD 2026", "Dotations  254  -  -", "REX  270  50 000  40 000", "Résultat  " + x[0]]);
  verifie("Liasse 2033, « " + x[0] + " » : 254 n'est pas une case, N-1 non lu", [l.n.ebe, l.n.resultat, l.p.resultat].join(" "), x[1]);
  verifie("Liasse 2033, « " + x[0] + " » : signalé", l.nonLuesN1.indexOf("resultat") !== -1 && l.colonneIncertaine.join() === "310", true);
});
verifie("Liasse 2033, « 255 - 254 31 000  30 000 » : case 254 lue", (function () { var l = T.lireLiasse(["N° 2033-B-SD 2026", "Dotations 255 - 254 31 000  30 000", "REX 270 118 000  110 000"]); return [l.n.ebe, l.p.ebe].join(" "); })(), "149000 140000");

// --- 19. Non-régression : balance d'un premier exercice (N-1 à zéro), signe isolé devant un montant N-1 ---
["0,00", "0", "-", ""].forEach(function (z) {
  var b = T.lireBalance([["101000", "Capital", "-10 000,00"], ["164000", "Emprunt", "-30 000,00"], ["215000", "Matériel", "50 000,00"], ["411000", "Clients", "55 000,00"], ["512000", "Banque", "25 000,00"], ["607000", "Achats", "20 000,00"],
    ["641000", "Salaires", "30 000,00"], ["706000", "Ventes", "-140 000,00"]].map(function (l) { return l.concat(z).join("\t"); }).join("\n"), "comparative"), a = T.agregats(b.comptes, "n");
  verifie("Balance, colonne N-1 entière « " + z + " » : pas d'exercice N-1", [b.comptes.length, b.comparative, T.agregats(b.comptes, "p"), a.ebe, a.rex, a.cp].join(" "), "8 false  90000 90000 100000");
});
var signe270 = function (sep, fin) {
  var l = T.lireLiasse(["N° 2033-B-SD 2026", "Ventes  218  940 000  910 500", "Dotations  254  31 000  30 000", "Rex  270  " + fin, "Résultat  310  91 000  86 500"].map(function (x) { return x.replace(/ {2}/g, sep); }));
  return [l.n.rex, l.p.rex, l.n.ebe, l.p.ebe, l.perdues.join(), l.nonLuesN1.filter(function (k) { return k === "rex" || k === "ebe"; }).sort().join("+")].join("/");
};
["+ 25 000", "+25 000", "( 25 000)", "( 25 000 )", "± 25 000"].forEach(function (x) {
  ["\t", "  "].forEach(function (sep) { verifie("Liasse" + (sep === "\t" ? " tabulée" : "") + ", N-1 « " + x + " » : signalé, non lu", signe270(sep, "118 000  " + x), "118000//149000//270/ebe+rex"); });
});
verifie("Liasse à deux espaces, N-1 « - 25 000 » : signalé, non lu", signe270("  ", "118 000  - 25 000"), "118000//149000//270/ebe+rex");
verifie("Liasse à un espace, N-1 « - 25 000 » : signalé, non lu", signe270("  ", "118 000 - 25 000"), "118000//149000//270/ebe+rex");
verifie("Liasse à deux espaces, « -  - 45 000 » : signalé, non lu", signe270("  ", "-  - 45 000"), "////270/ebe+rex");
verifie("Liasse tabulée, « - | - 45 000 » : lu", signe270("\t", "-  - 45 000"), "0/-45000/31000/-15000//");
verifie("Liasse, N-1 « -25 000 » : lu", signe270("  ", "118 000  -25 000"), "118000/-25000/149000/5000//");
verifie("Liasse 2052 et 2053, « -  - 4 500 » : signalé", (function () { var l = T.lireLiasse(["N° 2052-SD 2026", "CA  FL  700 000  650 000", "RF  GV  -  - 4 500", "REXC  HI  -  - 9 000"]); return [l.n.rf, l.p.rf, l.n.rexc, l.p.rexc, l.perdues.join()].join("/"); })(), "////GV,HI");
["  ", "\t"].forEach(function (sep) {
  var l = T.lireLiasse(["N° 2033-A-SD 2026", "Disponibilités  084  60 000  086  10 000  50 000  + 45 000", "Total II  096  135 000  098  15 000  120 000  110 000"].map(function (x) { return x.replace(/ {2}/g, sep); }));
  verifie("Liasse, actif, signe devant le net N-1" + (sep === "\t" ? ", tabulée" : ""), [l.n.treso, l.p.treso, l.p.ac, l.perdues.join()].join("/"), "50000//110000/084");
});

// Comptabilité ouverte dans le menu : FEC fictifs de trois exercices, avec provisions, comptes 45, à-nouveaux et écritures de clôture.
var X = require("./exemple-fec-transmission.js"), F = require("../fec-moteur.js");
function balanceDe(f) { var r = F.lire(f.texte, f.nom); return F.balance(F.sansCloture(r.lignes)); }
function agregatsDe(f) { return T.agregats(balanceDe(f).filter(function (c) { return c.solde; }).map(function (c) { return { compte: c.compte, intitule: c.libelle, n: c.solde / 100, p: null }; }), "n"); }
[2024, 2025, 2026].forEach(function (a) {
  var ag = agregatsDe(X.fec(a)), sans = agregatsDe(X.fec(a, { sansCloture: true }));
  Object.keys(X.ATTENDUS[a]).forEach(function (k) { verifie("FEC " + a + ", " + k, ag[k], X.ATTENDUS[a][k], 0.005); });
  verifie("FEC " + a + ", mêmes rubriques sans l'écriture de clôture", JSON.stringify(sans), JSON.stringify(ag));
});
verifie("FEC déséquilibré de 100 €", balanceDe(X.fec(2025, { ecart: 100 })).reduce(function (t, c) { return t + c.solde; }, 0), 10000);
var agHolding = agregatsDe(X.holding());
verifie("Holding : compte courant débiteur, trésorerie, dettes, provisions, titres exclus", [agHolding.comptesCourants[0].montant, agHolding.tresoActif, agHolding.dettes, agHolding.provisions, agHolding.autresImmo].join("/"), "40000/15000/80000/5000/0");
// Quote-part de subvention d'investissement (747) : hors de l'EBE, dans le résultat d'exploitation et le résultat.
var ag747 = T.agregats([{ compte: "706000", n: -100000 }, { compte: "740000", n: -5000 }, { compte: "747000", n: -1200 }, { compte: "641000", n: 60000 }, { compte: "512000", n: 46200 }], "n");
verifie("747 hors de l'EBE : EBE, quote-part, résultat d'exploitation, résultat", [ag747.ebe, ag747.q747, ag747.rex, ag747.resultat].join("/"), "45000/1200/46200/46200");
// Changement d'exercice : fonctions de transmission.html exécutées telles quelles.
var html = require("fs").readFileSync(require("path").join(__dirname, "../transmission.html"), "utf8");
function bloc(debut, fin) { var i = html.indexOf(debut), j = html.indexOf(fin, i); if (i < 0 || j < 0) throw new Error("transmission.html : « " + debut + " » introuvable"); return html.slice(i, j); }
var P = new Function("T", "cloturesValides", bloc("  var NB_EX = 4;", "  // Retraitements repliables") + bloc("  function montantLu(", "  // ") + bloc("  function clotureDecalee(", "  // La dernière clôture") +
  bloc("  function derniereCloture(", "  // Clôture décalée") + bloc("  function exercicesVides(", "  function normalise(") + bloc("  var NATURES = {", "\n") + "\nvar etat = { societes: [], actifs: [], passifs: [] };" + bloc("  var CLES = [];", "  var encart = null") + bloc("  function memeSociete(", "  function contenuHolding(") + bloc("  function versDate(", "  function entier(") + bloc("  function datesImport(", "  // Raison de refuser") +
  bloc("  function liste(", "  function ciblesPossibles(") + bloc("  // « remplace « A »", "  function effet(") + bloc("  function placesReprises(", "  var peint = ") +
  "return { etat: etat, exemple: exemple, neuve: nouvelleSociete, autre: autreSociete, remplacement: remplacement, places: placesReprises, dates: datesImport, doublons: doublons, colonnes: colonnesImport, projette: projette, reprend: reprendSociete, modifie: modifie, meme: memeSociete, aJour: aJour };")(T, new WeakMap());
function lue(annees) { return { id: "x", siren: "900000001", nom: "MIRABELLE ENTREPRISE", total: annees.length, exercices: annees.map(function (a) { var v = {}; Object.keys(X.ATTENDUS[a]).forEach(function (k) { v[k] = String(X.ATTENDUS[a][k]); }); return { date: a + "-12-31", ecart: 0, v: v }; }) }; }
function societe() { return { type: "exploitation", nom: "Société d'exploitation", exercices: [2023, 2024, 2025, 2026].map(function (a, i) { return { date: a + "-12-31", poids: String(i + 1), v: {} }; }) }; }
function cas(s) { return s.exercices.map(function (x) { return x.date.slice(0, 4) + ":" + (x.v.ca || ""); }).join(" "); }
var s1 = societe(); P.reprend(s1, lue([2026, 2025, 2024]), true);
verifie("Reprise : trois exercices, nom de la société", cas(s1) + " " + s1.nom, "2023: 2024:300000 2025:360000 2026:330000 MIRABELLE ENTREPRISE");
s1.exercices[2].v.ca = "365 000";
verifie("Écriture différente du même montant : pas une modification", (s1.exercices[3].v.ca = "330 000", P.modifie(s1, s1.exercices[3], "ca")), false);
var p1 = P.projette(s1, lue([2025, 2024]), false);
verifie("Exercice 2025 choisi : montant modifié gardé, à sa date", cas(p1) + " " + p1.gardes + "/" + p1.pertes, "2022: 2023: 2024:300000 2025:365 000 1/0");
verifie("Avec accord : montant modifié remplacé", (function () { var p = P.projette(s1, lue([2025, 2024]), true); return cas(p) + " " + p.remplaces; })(), "2022: 2023: 2024:300000 2025:360000 1");
s1.exercices[3].v.remReel = "70000";
verifie("Retraitement de 2026 : signalé comme perte, l'exercice ne suit pas de lui-même", P.projette(s1, lue([2025, 2024]), false).pertes, 1);
verifie("Même exercice, fichier corrigé : retraitement gardé", P.projette(s1, lue([2026, 2025, 2024]), true).exercices[3].v.remReel, "70000");
verifie("Société reconnue par son SIREN, à jour par son fichier", [P.meme(s1.repris, { id: "y", siren: "900000001" }), P.meme(s1.repris, { id: "y", siren: "900000019" }), P.aJour(s1.repris, lue([2026]))].join(), "true,false,true");

// Une autre société est remplacée en entier : ni exercice, ni retraitement, ni réglage de l'ancienne sous le nouveau nom.
function autreLue(annees) { var r = lue(annees); r.id = "z"; r.siren = "900000027"; r.nom = "MARCHAL"; return r; }
var a4 = lue([2026, 2025, 2024]); a4.exercices.push({ date: "2023-12-31", ecart: 0, v: Object.assign({}, a4.exercices[2].v) });
var sA = societe(); P.reprend(sA, a4, true); sA.exercices[1].v.remReel = "70000"; sA.detention = "40";
verifie("Autre société : annoncée avant le clic", P.remplacement(sA, autreLue([2026, 2025, 2024])).split(". ")[0], "« MIRABELLE ENTREPRISE » en entier : 57 montants sur 4 exercices, dont 1 retraitement");
P.reprend(sA, autreLue([2026, 2025, 2024]), true);
verifie("Autre société : 2023 vide, retraitement et détention de l'ancienne partis, trois exercices de provenance", [cas(sA), sA.nom, sA.exercices[1].v.remReel, sA.detention, Object.keys(sA.repris.ex).length].join("|"), "2023: 2024:300000 2025:360000 2026:330000|MARCHAL||100|3");
var sP = P.exemple().societes[0]; sP.exercices[0].v.ca = "621000";
verifie("Exemple retouché : une autre société, même face à un FEC sans nom", P.autre(sP, Object.assign(autreLue([2026]), { nom: "SIREN 900 000 027" })), true);
P.reprend(sP, autreLue([2026, 2025, 2024]), true);
verifie("Exemple retouché repris : rien de l'exemple", [cas(sP), sP.nom, sP.exercices.some(function (x) { return x.v.remNorm; }), sP.mCa].join("|"), "2023: 2024:300000 2025:360000 2026:330000|MARCHAL|false|1");
var sM = societe(); sM.nom = "SAS Mirabelle Entreprise"; sM.exercices[3].v.remReel = "70000";
verifie("Société saisie à la main : même nom, autre nom, comptabilité sans nom", [P.autre(sM, lue([2026])), P.autre(sM, autreLue([2026])), P.autre(sM, Object.assign(lue([2026]), { nom: "SIREN 900 000 001" }))].join(), "false,true,false");
verifie("Société nommée par son SIREN, sans provenance : autre numéro, même numéro", [P.autre({ nom: "SIREN 900 000 035", exercices: [], retraitements: {} }, { nom: "SIREN 900 000 001", siren: "900000001", exercices: [] }), P.autre({ nom: "SIREN 900 000 001", exercices: [], retraitements: {} }, { nom: "MARCHAL", siren: "900000001", exercices: [] })].join(), "true,false");
verifie("Même société : le retraitement gardé est compté", P.projette(sM, lue([2026]), true).restent, 1);
// Restes de l'exemple : tout champ de la page rempli au départ est soit effacé, soit un réglage proposé à tout dossier.
var REGLAGES = ["decoteHolding", "tauxDutreil", "emol1", "emol2", "emol3", "emol4"], aVider = JSON.parse(/var A_VIDER = (\[[^\]]*\])/.exec(html)[1]);
var remplis = (html.slice(0, html.indexOf('id="importSource"')).match(/<input id="[^>]*>/g) || []).filter(function (c) { return /value="[^"]+"/.test(c); }).map(function (c) { return /id="([^"]+)"/.exec(c)[1]; })
  .concat((html.match(/<textarea id="[^>]*>[^<]+/g) || []).map(function (c) { return /id="([^"]+)"/.exec(c)[1]; }));
verifie("Champs de l'exemple : tous effacés, justification comprise", remplis.filter(function (id) { return aVider.indexOf(id) < 0 && REGLAGES.indexOf(id) < 0; }).join() + "|" + (remplis.indexOf("justification") >= 0), "|true");
// Annuler remet aussi le repère de la page remplie d'office : un second passage vers la holding vide encore la société.
verifie("Annuler rend le repère « remplie d'office »", (function () {
  var o = new Function("ids", "$", "poseChamp", "dessine", "var etat = { a: 1 }, signatureAuto = 'S';" + bloc("  function photo()", "  function signature()") + "var p = photo(); signatureAuto = ''; etat = {}; remet(p); return signatureAuto + JSON.stringify(etat);");
  return o([], null, null, function () {});
})(), 'S{"a":1}');
// Encart : seuls comptent les exercices qui viennent encore de la comptabilité.
var sB = societe(), R3 = lue([2026, 2025, 2024]); P.reprend(sB, R3, true); P.etat.societes = [sB];
var compte = function () { return P.places(R3).map(function (g) { return g.ex.length + " " + g.ou.join("+"); }).join(" ; "); };
verifie("Encart : trois exercices", compte(), "3 « MIRABELLE ENTREPRISE »");
delete sB.repris.ex["2026-12-31"]; delete sB.repris.ex["2025-12-31"];
verifie("Encart, balance collée sur 2025 et 2026 : un exercice", compte(), "1 « MIRABELLE ENTREPRISE »");
P.etat.repriseHolding = { id: "x", fin: "2026-12-31" };
verifie("Encart : la holding ne compte que le dernier exercice", compte(), "1 « MIRABELLE ENTREPRISE » ; 1 la holding");
// Import : la même clôture dans deux colonnes est refusée ; une colonne sans montant est redatée.
function doublon(s, lu, col) { var d = P.doublons(s.exercices, P.dates(lu, col), P.colonnes(lu, col)); return d.double + "|" + d.libres.join(); }
var lu26 = { n: {}, p: {}, anciens: [{}], dates: ["31/12/2026", "31/12/2025", "31/12/2024"], codes: null }, sC = societe(); P.reprend(sC, R3, true);
verifie("Import de 2026 en exercice 3, 2026 déjà en exercice 4 : refusé", doublon(sC, lu26, 2), "31/12/2026, exercices 3 et 4|");
verifie("Import de 2026 en exercice 4 : accepté", doublon(sC, lu26, 3), "|");
verifie("Import de 2026 en exercice 3 d'une société vide : exercice 4 à redater", doublon(societe(), lu26, 2), "|3");
verifie("Balance sans date : rien à refuser", doublon(sC, { n: {}, p: {}, dates: [], codes: null }, 2), "|");
verifie("Liasse 2025 en exercice 4, 2024 rempli en exercice 2 : refusé", doublon(sC, { n: {}, p: {}, dates: ["31/12/2025"], codes: {} }, 3), "31/12/2024, exercices 2 et 3|");

console.log(echecs ? "\n" + echecs + " contrôle(s) en échec." : "\nTous les contrôles passent.");
process.exit(echecs ? 1 : 0);
