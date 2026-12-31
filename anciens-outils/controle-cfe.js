// Contrôles du moteur du plafonnement de la CET en fonction de la valeur ajoutée.
// À lancer depuis la racine du dépôt : node scripts/controle-cfe.js
// Exemples recalculés à la main d'après les formulaires 1327-CET-SD et 1327-S-CET-SD et le
// BOFiP (BOI-IF-CFE-40-30-20-30).
"use strict";
var C = require("./cfe-moteur.js");
var echecs = 0;
function verifie(nom, obtenu, attendu) {
  var bon = obtenu === attendu;
  if (!bon) echecs++;
  console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : obtenu " + JSON.stringify(obtenu) + ", attendu " + JSON.stringify(attendu)));
}
function etab(montant, b, a) { return [{ libelle: "Établissement", montant: montant, degrevBase: b || 0, degrevAutres: a || 0 }]; }

// --- Taux (BOFiP, § 190) ---
verifie("Taux 2025 : 1,438 %", C.TAUX[2025], 1.438);
verifie("Taux 2026 : 1,531 %", C.TAUX[2026], 1.531);
verifie("Taux 2027 : 1,531 %", C.TAUX[2027], 1.531);

// --- Exemple de la page : MIRABELLE ENTREPRISE, CET 2025, régime réel ---
var resto = C.calcule({ annee: 2025, etablissements: etab(4820), assujettiMinimum: false, cotisationMinimum: 1050, cvae: 0,
  regime: "reel", mois: 12, postes: { ventes: 380000, achats: 140000, services: 45000, taxes: 6000, autresCharges: 2000 } });
verifie("Restaurant : valeur ajoutée 187 000 €", resto.va.retenue, 187000);
verifie("Restaurant : chiffre d'affaires 380 000 €", resto.va.ca, 380000);
verifie("Restaurant : pas de limitation à 80 %", resto.va.corrigee, null);
verifie("Restaurant : plafond 2 689 €", resto.plafond, 2689);
verifie("Restaurant : ligne 61, 2 131 €", resto.degrevement, 2131);
verifie("Restaurant : ligne 63, 3 770 €", resto.l63, 3770);
verifie("Restaurant : dégrèvement demandé 2 131 €", resto.demande, 2131);
verifie("Restaurant : délai au 31/12/2026", [resto.delai.j, resto.delai.m, resto.delai.a].join("/"), "31/12/2026");
verifie("Restaurant : acompte 2026 réductible de 1 065 €", resto.reductionAcompte, 1065);
verifie("Restaurant : formulaire 1327-CET-SD", resto.formulaire, "1327-CET-SD");

// --- Exemple du BOFiP, § 230 : CFE 600 €, cotisation minimum 500 €, plafond 229,65 € ---
var bofip = C.calcule({ annee: 2025, etablissements: etab(600), assujettiMinimum: false, cotisationMinimum: 500, cvae: 0,
  regime: "directe", vaDirecte: 15970 });
verifie("BOFiP § 230 : plafond 230 €", bofip.plafond, 230);
verifie("BOFiP § 230 : ligne 61, 370 €", bofip.degrevement, 370);
verifie("BOFiP § 230 : dégrèvement limité à 100 €", bofip.demande, 100);
verifie("BOFiP § 230 : limitation signalée", bofip.limiteMinimum, true);

// --- Établissement principal imposé sur la base minimum : la cotisation minimum sort de la ligne 3 ---
var mini = C.calcule({ annee: 2025, etablissements: etab(341), assujettiMinimum: true, cotisationMinimum: 341, cvae: 0,
  regime: "directe", vaDirecte: 10000 });
verifie("Base minimum seule : ligne 2, 341 €", mini.l2, 341);
verifie("Base minimum seule : ligne 3, 0 €", mini.l3, 0);
verifie("Base minimum seule : aucun dégrèvement", mini.demande, 0);
var deux = C.calcule({ annee: 2025, assujettiMinimum: true, cotisationMinimum: 341, cvae: 0, regime: "directe", vaDirecte: 50000,
  etablissements: [{ montant: 341 }, { montant: 2500, degrevBase: 100 }] });
verifie("Deux établissements : ligne 3, 2 400 €", deux.l3, 2400);
verifie("Deux établissements : plafond 719 €", deux.plafond, 719);
verifie("Deux établissements : dégrèvement 1 681 € (ligne 65, sans limitation)", deux.demande, 1681);
verifie("Deux établissements : ligne 63 sans objet", deux.l63, null);

// --- Renvoi 15 : le dégrèvement ne dépasse pas la CFE laissée à charge, même avec la CVAE ---
var cvae = C.calcule({ annee: 2025, etablissements: etab(1000), assujettiMinimum: false, cotisationMinimum: 500, cvae: 5000,
  regime: "directe", vaDirecte: 139082 });
verifie("CVAE : plafond 2 000 €", cvae.plafond, 2000);
verifie("CVAE : ligne 61, 4 000 €", cvae.degrevement, 4000);
verifie("CVAE : limité à la CFE de la ligne 3, 1 000 €", cvae.demande, 1000);
verifie("CVAE : limitation signalée", cvae.limiteCfe, true);

// --- Dégrèvements obtenus déduits (colonnes 6 et 7) ---
var deg = C.calcule({ annee: 2026, etablissements: etab(3000, 200, 300), assujettiMinimum: false, cotisationMinimum: 600, cvae: 0,
  regime: "directe", vaDirecte: 100000 });
verifie("Dégrèvements obtenus : ligne 3, 2 500 €", deg.l3, 2500);
verifie("Dégrèvements obtenus : plafond 2026 1 531 €", deg.plafond, 1531);
verifie("Dégrèvements obtenus : dégrèvement 969 €", deg.demande, 969);

// --- Valeur ajoutée : limitation au chiffre d'affaires ---
var va80 = C.valeurAjoutee({ annee: 2025, regime: "reel", mois: 12, postes: { ventes: 1000000, achats: 100000 } });
verifie("80 % du CA : 900 000 € ramenés à 800 000 €", va80.retenue, 800000);
var va85 = C.valeurAjoutee({ annee: 2025, regime: "reel", mois: 12, postes: { ventes: 10000000, achats: 500000 } });
verifie("85 % du CA au-delà de 7,6 M€ : 8 500 000 €", va85.retenue, 8500000);
verifie("85 % du CA : pourcentage retenu", va85.pctCa, 85);

// --- Année pleine (BOFiP, § 160 : 500 000 × 12 / 14 = 428 571 €) ---
var quatorze = C.valeurAjoutee({ annee: 2025, regime: "reel", mois: 14, postes: { ventes: 900000, achats: 400000 } });
verifie("Exercice de 14 mois : 428 571 €", quatorze.retenue, 428571);
var cede = C.valeurAjoutee({ annee: 2025, regime: "reel", mois: 8, cession: true, postes: { ventes: 900000, achats: 400000 } });
verifie("Cession : pas de correction pour une année pleine", cede.retenue, 500000);
var commence = C.valeurAjoutee({ annee: 2025, regime: "reel", mois: 6.2, postes: { ventes: 100000, achats: 40000 } });
verifie("Mois commencé compté entier : 7 mois", commence.mois, 7);
verifie("7 mois : 60 000 × 12 / 7 = 102 857 €", commence.retenue, 102857);

// --- Postes propres à chaque année ---
verifie("CET 2025 : 19 postes au cadre D-I", C.postesReel(2025).length, 19);
verifie("CET 2026 : 17 postes au cadre D-I", C.postesReel(2026).length, 17);
var refact25 = C.valeurAjoutee({ annee: 2025, regime: "reel", mois: 12, postes: { ventes: 200000, refact: 10000, achats: 80000 } });
var refact26 = C.valeurAjoutee({ annee: 2026, regime: "reel", mois: 12, postes: { ventes: 200000, refact: 10000, achats: 80000 } });
verifie("Refacturations comptées en 2025 (ligne 8)", refact25.retenue, 130000);
verifie("Refacturations dans le CA 2025", refact25.ca, 210000);
verifie("Refacturations absentes du formulaire 2026", refact26.retenue, 120000);
verifie("Ventes : ligne 5 en 2026", refact26.details[0].ligne, 5);
verifie("Achats : ligne 13 en 2026", refact26.details.filter(function (x) { return x.libelle === "Achats"; })[0].ligne, 13);

// --- BNC (cadre D-II) : CA = lignes 29 + 30 + 32 – 39 ---
var bnc = C.valeurAjoutee({ annee: 2025, regime: "bnc", mois: 12, postes: { recettes: 120000, gains: 1000, tvaRecettes: 20000, servicesBnc: 25000, gestion: 3000 } });
verifie("BNC : chiffre d'affaires 101 000 €", bnc.ca, 101000);
verifie("BNC : valeur ajoutée 73 000 €", bnc.retenue, 73000);
verifie("BNC : limitation à 80 % sans objet", bnc.corrigee, null);

// --- Micro-entreprise (1327-S-CET-SD) : (recettes – achats – rétrocessions) × 80 % ---
var micro = C.calcule({ annee: 2026, etablissements: etab(900), assujettiMinimum: false, cotisationMinimum: 300, cvae: 4000,
  regime: "micro", recettesMicro: 60000, achatsMicro: 10000, retroMicro: 0 });
verifie("Micro : valeur ajoutée retenue 40 000 €", micro.va.retenue, 40000);
verifie("Micro : plafond 612 €", micro.plafond, 612);
verifie("Micro : pas de CVAE", micro.l4, 0);
verifie("Micro : dégrèvement 288 €", micro.demande, 288);
verifie("Micro : formulaire 1327-S-CET-SD", micro.formulaire, "1327-S-CET-SD");

// --- Erreurs ---
verifie("Sans CFE : erreur", !!C.calcule({ annee: 2025, etablissements: [], regime: "directe", vaDirecte: 1 }).erreur, true);
verifie("Année non prise en charge : erreur", !!C.calcule({ annee: 2019, etablissements: etab(100), regime: "directe" }).erreur, true);

// --- Lecture d'un avis (mise en page de l'avis 2025, données de démonstration) ---
var avis = [
  "AVIS D'IMPÔT 2025",
  "COTISATION FONCIÈRE DES ENTREPRISES votée et perçue par la commune, l'EPCI et divers organismes -",
  "Numéro fiscal :  XXXXXXXXXXXX  MONTANT DE VOTRE IMPÔT  1 254,00 €",
  "Date de mise en recouvrement :  31/10/2025",
  "3 - Présence d’au moins un bien industriel parmi ces biens (3)  NON 9 - Imposition sur la base minimum (9)  NON",
  "4 - Le cas échéant, nombre de semaines d’activité saisonnière (4)  10 - Chiffre d’affaires retenu pour la base minimum (10)  > 250 000 et <= 500 000",
  "6 - Réduction artisans et autres (6)  12 - Base minimum applicable (9)  2 150",
  "23 - Total des cotisations 2025 lissées de la ligne 19  1 217 24 - Frais de gestion (18)  37",
  "25 - Total de cotisation foncière des entreprises  1 254",
  "189 - INFORMATION : COTISATION MINIMUM CFE (28)  612",
  "196 - MONTANT DE VOTRE IMPÔT  1 254"
];
var lu = C.lisAvis(avis);
verifie("Avis : reconnu", lu.reconnu, true);
verifie("Avis : année 2025", lu.annee, 2025);
verifie("Avis : pas de base minimum", lu.baseMinimum, false);
verifie("Avis : total de la CFE 1 254 €", lu.totalCfe, 1254);
verifie("Avis : cotisation minimum 612 €", lu.cotisationMinimum, 612);
verifie("Avis : frais de gestion 37 €", lu.frais, 37);
verifie("Avis : base minimum applicable 2 150 €", lu.baseMinimumMontant, 2150);
verifie("Avis : montant de l'impôt 1 254 €", lu.montantImpot, 1254);
verifie("Avis : tranche de chiffre d'affaires", lu.trancheCa, "> 250 000 et <= 500 000");
verifie("Avis : total cohérent", lu.ecartTotal, 0);
verifie("Avis : mis en recouvrement en 2025", lu.recouvrement.a, 2025);
// Avis 2026 : numéros de lignes décalés, libellés identiques ; base minimum.
var lu26 = C.lisAvis(["AVIS D'IMPOT 2026", "COTISATION FONCIERE DES ENTREPRISES", "9 - Imposition sur la base minimum (9) OUI",
  "23 - Total de cotisation foncière des entreprises 341", "183 - INFORMATION : COTISATION MINIMUM CFE (28) 341"]);
verifie("Avis 2026 : année", lu26.annee, 2026);
verifie("Avis 2026 : base minimum", lu26.baseMinimum, true);
verifie("Avis 2026 : total 341 €", lu26.totalCfe, 341);
verifie("Avis 2026 : cotisation minimum 341 €", lu26.cotisationMinimum, 341);
verifie("Autre document : non reconnu", C.lisAvis(["CERTIFICAT D'IMMATRICULATION", "Total 341"]).reconnu, false);

// --- Montants qui ne peuvent pas être négatifs (cadres B et C) : calcul refusé ---
function refuse(champs) {
  return !!C.calcule(Object.assign({ annee: 2026, etablissements: etab(9000), assujettiMinimum: false, cotisationMinimum: 500, cvae: 300,
    regime: "directe", vaDirecte: 100000 }, champs)).erreur;
}
verifie("Montants positifs : calcul fait", refuse({}), false);
verifie("CFE négative d'un second établissement : refusée", refuse({ etablissements: [{ montant: 9000 }, { montant: -500 }] }), true);
verifie("Dégrèvement négatif : refusé", refuse({ etablissements: etab(9000, -100) }), true);
verifie("Cotisation minimum négative : refusée", refuse({ cotisationMinimum: -50 }), true);
verifie("CVAE négative : refusée", refuse({ cvae: -300 }), true);
verifie("CVAE négative au régime micro, sans objet : calcul fait", refuse({ cvae: -300, regime: "micro", recettesMicro: 100000 }), false);

// --- Micro (1327-S, cadre C) : recettes, achats et rétrocessions en positif ---
function refuseMicro(champs) { return refuse(Object.assign({ regime: "micro", recettesMicro: 60000, achatsMicro: 20000 }, champs)); }
verifie("Micro : montants positifs, calcul fait", refuseMicro({}), false);
verifie("Micro : recettes négatives refusées", refuseMicro({ recettesMicro: -40000 }), true);
verifie("Micro : achats négatifs refusés", refuseMicro({ achatsMicro: -20000 }), true);
verifie("Micro : rétrocessions négatives refusées", refuseMicro({ retroMicro: -10000 }), true);
verifie("Autre régime : achats micro négatifs sans objet", refuse({ achatsMicro: -20000 }), false);
verifie("Variation de stock BNC négative : acceptée", refuse({ regime: "bnc", postes: { recettes: 100000, stockBnc: -5000 } }), false);
verifie("Valeur ajoutée connue négative : acceptée", refuse({ vaDirecte: -20000 }), false);
var micro20 = C.calcule({ annee: 2026, etablissements: etab(1500), assujettiMinimum: false, cotisationMinimum: 300, regime: "micro",
  recettesMicro: 60000, achatsMicro: 20000 });
verifie("Micro : 40 000 × 80 % × 1,531 % = 490 €", micro20.plafond, 490);
verifie("Micro : dégrèvement 1 010 €", micro20.demande, 1010);

// --- Base minimum : cotisation minimum obligatoire (ligne 2) ---
verifie("Base minimum sans cotisation minimum : refusée", refuse({ assujettiMinimum: true, cotisationMinimum: 0 }), true);
verifie("Base minimum avec cotisation minimum : calcul fait", refuse({ assujettiMinimum: true, cotisationMinimum: 500 }), false);
verifie("Hors base minimum, cotisation minimum vide : calcul fait", refuse({ cotisationMinimum: 0 }), false);

// --- Valeur ajoutée non saisie : signalée, jamais comptée à zéro ; un 0 saisi compte ---
function manque(regime, annee, saisis) {
  var m = C.vaManquante(regime, annee, function (id) { return saisis.indexOf(id) >= 0; });
  return m ? m.champ : null;
}
[["reel", [], "ventes"], ["reel", ["achats"], "ventes"], ["reel", ["ventes"], null], ["reel", ["redevances", "achats"], null],
 ["bnc", [], "recettes"], ["bnc", ["achatsBnc", "tvaDed", "tvaRecettes"], "recettes"], ["bnc", ["recettes"], null], ["bnc", ["gains"], null],
 ["micro", [], "recettesMicro"], ["micro", ["achatsMicro"], "recettesMicro"], ["micro", ["recettesMicro"], null],
 ["directe", [], "vaDirecte"], ["directe", ["ventes"], "vaDirecte"], ["directe", ["vaDirecte"], null]].forEach(function (x) {
  verifie("Valeur ajoutée, régime " + x[0] + ", saisis [" + x[1].join(", ") + "]", manque(x[0], 2026, x[1]), x[2]);
});
verifie("Refacturations seules, CET 2025 : chiffre d'affaires renseigné", manque("reel", 2025, ["refact"]), null);
verifie("Refacturations seules, CET 2026 (poste absent) : ventes demandées", manque("reel", 2026, ["refact"]), "ventes");

// --- Tranches de chiffre d'affaires ---
var t1 = C.tranche("<= 32 600"), t2 = C.tranche("> 32 600 et <= 100 000");
verifie("Tranche « <= 32 600 » : maximum", t1.max, 32600);
verifie("Tranche « <= 32 600 » : pas de minimum", t1.min, null);
verifie("Tranche « > 32 600 et <= 100 000 » : minimum", t2.min, 32600);
verifie("Tranche « > 32 600 et <= 100 000 » : maximum", t2.max, 100000);
// Chiffre d'affaires égal à la borne : le signe décide (« > » et « <= » des avis, « >= » et « < »).
[["> 500 000 et <= 1 000 000", 500000, -1], ["> 500 000 et <= 1 000 000", 1000000, 0], ["> 500 000 et <= 1 000 000", 1000000.5, 1],
 [">= 500 000,00 et < 1 000 000,00", 499999, -1], [">= 500 000,00 et < 1 000 000,00", 500000, 0], [">= 500 000,00 et < 1 000 000,00", 1000000, 1],
 ["<= 10 000", 10000, 0], ["< 10 000", 10000, 1], ["> 500 000", 500000, -1], [">= 500 000", 500000, 0]].forEach(function (x) {
  verifie("Tranche « " + x[0] + " », chiffre d'affaires " + x[1], C.placeTranche(C.tranche(trancheAvis(x[0])), x[1]), x[2]);
});
// Tranche lue sur l'avis : nombre sans espace de milliers lu en entier, jamais tronqué.
function trancheAvis(texte) {
  return C.lisAvis(["AVIS D'IMPOT 2026", "COTISATION FONCIERE DES ENTREPRISES",
    "10 - Chiffre d'affaires retenu pour la base minimum (2) " + texte]).trancheCa;
}
var t3 = C.tranche(trancheAvis("> 100000 et <= 250000")), t4 = C.tranche(trancheAvis("> 100.000 et <= 250.000"));
verifie("Avis, tranche sans espace : minimum 100 000", t3 && t3.min, 100000);
verifie("Avis, tranche sans espace : maximum 250 000", t3 && t3.max, 250000);
verifie("Avis, tranche avec points : minimum 100 000", t4 && t4.min, 100000);
verifie("Avis, tranche avec points : maximum 250 000", t4 && t4.max, 250000);
verifie("Avis, tranche avec espaces insécables", trancheAvis("> 32\u00a0600 et <= 100\u202f000"), "> 32 600 et <= 100 000");
verifie("Avis, première tranche", trancheAvis("<= 10 000 11 - Autre rubrique"), "<= 10 000");
verifie("Avis, dernière tranche", trancheAvis("> 500000"), "> 500000");
verifie("Avis, nombre mal formé : tranche non lue", trancheAvis("> 100 0000 et <= 250 000"), undefined);
verifie("Avis, seconde borne mal formée : tranche non lue", trancheAvis("> 100 000 et <= 250 0000"), undefined);

// --- Montants de l'avis : espace des milliers perdue, nombre mal formé ---
function montantsAvis(total, suite) {
  return C.lisAvis(["AVIS D'IMPOT 2026", "COTISATION FONCIERE DES ENTREPRISES",
    "23 - Total de cotisation foncière des entreprises " + total].concat(suite || []));
}
verifie("Avis, total « 13540 »", montantsAvis("13540").totalCfe, 13540);
verifie("Avis, total « 1254,00 € »", montantsAvis("1254,00 €").totalCfe, 1254);
verifie("Avis, total « 13 540 »", montantsAvis("13 540").totalCfe, 13540);
verifie("Avis, total « 1.254 »", montantsAvis("1.254").totalCfe, 1254);
verifie("Avis, total suivi d'une autre rubrique", montantsAvis("1 217 24 - Autre rubrique 37").totalCfe, 1217);
["12 5400", "1254 0000", "1 254,5", "1254,5"].forEach(function (t) {
  verifie("Avis, total mal formé « " + t + " » : non lu", montantsAvis(t).totalCfe, undefined);
});
verifie("Avis, cotisation minimum « 6121 » sans séparateur : à vérifier",
  montantsAvis("5 000", ["183 - INFORMATION : COTISATION MINIMUM CFE (28) 6121"]).aVerifier.map(function (r) { return r.cle; }).join(), "cotisationMinimum");
verifie("Avis, total « 13 540 » : rien à vérifier", montantsAvis("13 540").aVerifier.length, 0);
verifie("Avis, total « 13540 » confirmé par l'addition : rien à vérifier",
  montantsAvis("13540", ["21 - Total des cotisations 2026 lissées de la ligne 19 13146 22 - Frais de gestion (18) 394"]).aVerifier.length, 0);
// Colonne suivante serrée contre le montant : son numéro de ligne à trois chiffres n'est pas un groupe de milliers.
[["612", 612], ["1 254", 1254], ["612,00", 612], ["13540", 13540], ["1 183", 1183]].forEach(function (x) {
  var serre = montantsAvis(x[0] + " 183 - INFORMATION : COTISATION MINIMUM CFE (28) " + x[0] + " 186 - MONTANT DE VOTRE IMPÔT " + x[0]);
  verifie("Avis, total « " + x[0] + " 183 - … »", serre.totalCfe, x[1]);
  verifie("Avis, cotisation minimum « " + x[0] + " 186 - … »", serre.cotisationMinimum, x[1]);
  verifie("Avis, montant de l'impôt « " + x[0] + " » en fin de ligne", serre.montantImpot, x[1]);
});
verifie("Avis, total « 612 183 » sans libellé : milliers", montantsAvis("612 183").totalCfe, 612183);
verifie("Avis, total « 612 183 24 - … » : milliers", montantsAvis("612 183 24 - Autre rubrique 37").totalCfe, 612183);
verifie("Avis sans la rubrique : base minimum non lue, et non « Non »", montantsAvis("612").baseMinimum, undefined);

// --- Reprise de la comptabilité : BOI-CVAE-BASE-20-20, soldes en centimes, positifs au débit ---
var balanceVA = [["607000", 13200000], ["606100", 800000], ["609000", -100000], ["603700", 500000], ["713500", -300000], ["612200", 600000], ["613200", 2400000], ["615000", 900000], ["622600", 1400000],
  ["635110", 482000], ["637000", 30000], ["641000", 9200000], ["655000", 10000], ["658000", 200000], ["681100", 700000], ["707000", -38000000], ["709000", 50000], ["740000", -150000], ["747000", -90000], ["758000", -40000], ["775000", -20000], ["512000", 1]]
  .map(function (x) { return { compte: x[0], libelle: "", solde: x[1] }; });
var rep = C.repriseComptes(balanceVA, {});
verifie("Reprise : ventes nettes des remises (70 et 709)", rep.postes.ventes.montant, 379500);
verifie("Reprise : achats nets des remises, sans les stocks", rep.postes.achats.montant, 139000);
verifie("Reprise : variations de stock selon le sens du solde", rep.postes.stockMoins.montant + "/" + rep.postes.stockPlus.montant, "5000/3000");
verifie("Reprise : services sans crédit-bail ni location", rep.postes.services.montant, 23000);
verifie("Reprise : subvention d'exploitation sans le compte 747", rep.postes.subExpl.montant, 1500);
verifie("Reprise : comptes à vérifier", rep.aVerifier.map(function (x) { return x.compte; }).join(), "612200,613200,635110,637000,655000,747000,775000");
verifie("Reprise : loyer et taxe non repris sans accord", !rep.postes.loyers && !rep.postes.taxes, true);
verifie("Reprise : personnel et dotations hors valeur ajoutée", rep.hors, 2);
rep = C.repriseComptes(balanceVA, { 613200: true, 612200: true });
verifie("Reprise : loyer repris après accord, crédit-bail jamais", rep.postes.loyers.montant + "/" + rep.aVerifier[0].retenu, "24000/false");
verifie("Reprise d'une balance vide", Object.keys(C.repriseComptes([], {}).postes).length, 0);

console.log(echecs ? "\n" + echecs + " contrôle(s) en échec." : "\nTous les contrôles sont bons.");
process.exit(echecs ? 1 : 0);
