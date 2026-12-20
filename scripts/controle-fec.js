// Contrôles du moteur du Lecteur de FEC.
// À lancer depuis la racine du dépôt : node scripts/controle-fec.js
"use strict";
var F = require("../fec-moteur.js");
var echecs = 0;
function verifie(nom, obtenu, attendu) {
  var bon = obtenu === attendu;
  if (!bon) echecs++;
  console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : obtenu " + JSON.stringify(obtenu) + ", attendu " + JSON.stringify(attendu)));
}

var TITRES = "JournalCode|JournalLib|EcritureNum|EcritureDate|CompteNum|CompteLib|CompAuxNum|CompAuxLib|PieceRef|PieceDate|EcritureLib|Debit|Credit|EcritureLet|DateLet|ValidDate|Montantdevise|Idevise";
function ligne(t) { return t.join("|"); }
var fec = [TITRES,
  ligne(["AC", "Achats", "1", "20260115", "60610000", "Énergie", "", "", "F12", "20260115", "Électricité janvier", "100,00", "0,00", "", "", "20260131", "", ""]),
  ligne(["AC", "Achats", "1", "20260115", "44566000", "TVA déductible", "", "", "F12", "20260115", "Électricité janvier", "20,00", "0,00", "", "", "20260131", "", ""]),
  ligne(["AC", "Achats", "1", "20260115", "40100000", "Fournisseurs", "F0001", "ÉNERGIE DU SUD", "F12", "20260115", "Électricité janvier", "0,00", "120,00", "AA", "20260210", "20260131", "", ""]),
  ligne(["BQ", "Banque", "2", "20260210", "40100000", "Fournisseurs", "F0001", "ÉNERGIE DU SUD", "VIR", "20260210", "Règlement F12", "120,00", "0,00", "AA", "20260210", "20260228", "", ""]),
  ligne(["BQ", "Banque", "2", "20260210", "51200000", "Banque", "", "", "VIR", "20260210", "Règlement F12", "0,00", "120,00", "", "", "20260228", "", ""]),
  ligne(["VE", "Ventes", "3", "20260320", "41100000", "Clients", "C0001", "MARCHAL GLOBAL", "V7", "20260320", "Prestation mars", "600,00", "0,00", "", "", "", "", ""]),
  ligne(["VE", "Ventes", "3", "20260320", "70600000", "Prestations", "", "", "V7", "20260320", "Prestation mars", "0,00", "500,00", "", "", "", "", ""]),
  ligne(["VE", "Ventes", "3", "20260320", "44571000", "TVA collectée", "", "", "V7", "20260320", "Prestation mars", "0,00", "90,00", "", "", "", "", ""]),
  ligne(["OD", "Divers", "4", "pas une date", "47100000", "Attente", "", "", "X", "", "Ligne cassée", "1,00", "", "", "", "", "", ""])
].join("\r\n");

var r = F.lire(fec, "123456789FEC20261231.txt");
verifie("Séparateur barre verticale", r.separateur, "|");
verifie("Format débit et crédit", r.format, "debitcredit");
verifie("Aucune colonne manquante", r.manquantes.length, 0);
verifie("SIREN tiré du nom", r.siren, "123456789");
verifie("Clôture tirée du nom", F.dateFr(r.cloture), "31/12/2026");
verifie("8 lignes lues", r.lignes.length, 8);
verifie("1 ligne rejetée (date)", r.rejets.length, 1);
verifie("Rejet à la ligne 10 du fichier", r.rejets[0].ligne, 10);

var c = F.controle(r);
verifie("Total débit 840,00", c.totalDebit, 84000);
verifie("Total crédit 830,00", c.totalCredit, 83000);
verifie("3 écritures", c.nbEcritures, 3);
verifie("Écriture VE 3 déséquilibrée", c.desequilibrees.length === 1 && c.desequilibrees[0].num, "3");
verifie("3 lignes sans date de validation", c.sansValidation, 3);
verifie("Résultat 400,00", c.resultat, 40000);
verifie("3 journaux", c.journaux.map(function (j) { return j.code; }).join(","), "AC,BQ,VE");

var b = F.balance(r.lignes);
verifie("7 comptes en balance", b.length, 7);
verifie("401 soldé", b.filter(function (x) { return x.compte === "40100000"; })[0].solde, 0);
verifie("706 créditeur", b.filter(function (x) { return x.compte === "70600000"; })[0].solde, -50000);

var gl = F.lignesDe(r.lignes, "401", { racine: true });
verifie("Racine 401 : 2 lignes", gl.length, 2);
verifie("Racine 401 sans lettrées : 0 ligne", F.lignesDe(r.lignes, "401", { racine: true, sansLettrees: true }).length, 0);
var texte = F.texteGrandLivre(gl).split("\n");
verifie("Titres du grand livre", texte[0], "Date\tJournal\tCompte\tPièce\tLibellé\tDébit\tCrédit\tLettrage");
verifie("Ligne de grand livre", texte[1], "15/01/2026\tAC\t40100000\tF12\tÉlectricité janvier - ÉNERGIE DU SUD\t\t120,00\tAA");

var bc = F.texteBalanceComparative(b, [{ compte: "70600000", libelle: "Prestations", solde: -30000 }, { compte: "62260000", libelle: "Honoraires", solde: 12000 }], r.cloture).split("\n");
verifie("Titre de la balance comparative", bc[0], "Compte\tIntitulé\tSld. 31/12/2026\tSolde N-1");
verifie("Compte présent en N-1 seulement", bc.indexOf("62260000\tHonoraires\t0,00\t120,00") !== -1, true);
verifie("706 en N et N-1", bc.indexOf("70600000\tPrestations\t-500,00\t-300,00") !== -1, true);

// Variante Montant et Sens, tabulation, montants négatifs et point décimal.
var bnc = ["JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tMontant\tSens\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise",
  "BQ\tBanque\t1\t05/02/2026\t6226\tHonoraires\t\t\tP1\t\tAvocat\t250.00\tD\t\t\t20260205\t\t",
  "BQ\tBanque\t1\t05/02/2026\t512\tBanque\t\t\tP1\t\tAvocat\t250.00\tC\t\t\t20260205\t\t"].join("\n");
var r2 = F.lire(bnc, "fec.txt");
verifie("Variante Montant et Sens", r2.format, "montantsens");
verifie("Montant au débit lu avec un point", r2.lignes[0].debit, 25000);
verifie("Sens C au crédit", r2.lignes[1].credit, 25000);
verifie("Pas de clôture sans nom normalisé", r2.cloture, null);
verifie("Débit négatif passé au crédit", F.lire(TITRES + "\nOD|D|1|20260101|658|Charges||||||-5,00|0,00||||||", "").lignes[0].credit, 500);
verifie("Colonnes manquantes signalées", F.lire("Date;Compte;Montant\n01/01/2026;601;10", "").manquantes.length > 0, true);
var exp = F.lireNom("981923956ExportStructureFEC20261231.txt");
verifie("Nom avec un mot entre SIREN et FEC : SIREN", exp.siren, "981923956");
verifie("Nom avec un mot entre SIREN et FEC : clôture", F.dateFr(exp.cloture), "31/12/2026");
verifie("Centimes avec milliers", F.centimes("1.234,56"), 123456);
verifie("Centimes au format anglais", F.centimes("1,234.56"), 123456);
verifie("Centimes avec points de milliers seuls", F.centimes("1.234.567"), 123456700);
verifie("Date suivie d'une heure", F.dateFr(F.lireDate("20261231 00:00:00")), "31/12/2026");
verifie("Date française suivie d'une heure", F.dateFr(F.lireDate("31/12/2026 00:00")), "31/12/2026");

// Écritures de clôture : la détermination du résultat est écartée du résultat et de l'analyse.
var clo = F.lire([TITRES,
  ligne(["AN", "A nouveaux", "1", "20260101", "512000", "Banque", "", "", "AN", "", "A nouveau", "100,00", "", "", "", "", "", ""]),
  ligne(["AN", "A nouveaux", "1", "20260101", "890000", "Bilan d'ouverture", "", "", "AN", "", "A nouveau", "", "100,00", "", "", "", "", ""]),
  ligne(["VE", "Ventes", "2", "20260315", "411000", "Clients", "", "", "V1", "", "Vente", "1200,00", "", "", "", "", "", ""]),
  ligne(["VE", "Ventes", "2", "20260315", "706000", "Prestations", "", "", "V1", "", "Vente", "", "1200,00", "", "", "", "", ""]),
  ligne(["CLO", "Clôture", "3", "20261231", "706000", "Prestations", "", "", "CL", "", "Détermination du résultat", "1200,00", "", "", "", "", "", ""]),
  ligne(["CLO", "Clôture", "3", "20261231", "120000", "Résultat", "", "", "CL", "", "Détermination du résultat", "", "1200,00", "", "", "", "", ""])
].join("\n"), "123456789FEC20261231.txt");
var ec = F.ecrituresCloture(clo.lignes);
verifie("Une écriture de clôture reconnue", ec.ecritures, 1);
verifie("À-nouveaux sur 890 non écartés", F.sansCloture(clo.lignes).length, 4);
verifie("Résultat lu hors clôture", F.controle(clo).resultat, 120000);

console.log(echecs ? echecs + " échec(s)" : "Tous les contrôles sont bons.");
process.exit(echecs ? 1 : 0);
