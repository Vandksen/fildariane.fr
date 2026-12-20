// Contrôles du moteur du plafonnement de la CET en fonction de la valeur ajoutée.
// À lancer depuis la racine du dépôt : node scripts/controle-cfe.js
// Exemples recalculés à la main d'après les formulaires 1327-CET-SD et 1327-S-CET-SD et le
// BOFiP (BOI-IF-CFE-40-30-20-30).
"use strict";
var C = require("../cfe-moteur.js");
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

// --- Tranches de chiffre d'affaires ---
var t1 = C.tranche("<= 32 600"), t2 = C.tranche("> 32 600 et <= 100 000");
verifie("Tranche « <= 32 600 » : maximum", t1.max, 32600);
verifie("Tranche « <= 32 600 » : pas de minimum", t1.min, null);
verifie("Tranche « > 32 600 et <= 100 000 » : minimum", t2.min, 32600);
verifie("Tranche « > 32 600 et <= 100 000 » : maximum", t2.max, 100000);

console.log(echecs ? "\n" + echecs + " contrôle(s) en échec." : "\nTous les contrôles sont bons.");
process.exit(echecs ? 1 : 0);
