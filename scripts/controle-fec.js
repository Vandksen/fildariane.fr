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
var envoi = function (compte) { return F.lignesAEnvoyer(F.lignesDe(clo.lignes, compte), clo.lignes).map(function (l) { return l.num; }).join(","); };
verifie("Grand livre envoyé : 706 sans l'écriture de clôture", envoi("706000"), "2");
verifie("Grand livre envoyé : le 120 garde l'écriture de clôture", envoi("120000"), "3");
verifie("Grand livre envoyé : à-nouveaux gardés", envoi("512000"), "1");

// Demi-centime à l'écart de zéro, comme commun.js : balayage de 0,000 à 19,999.
verifie("Demi-centimes", ["1,005", "8,165", "-1,005", "0,145", "1.005"].map(F.centimes).join(";"), "101;817;-101;15;101");
var faux = 0;
for (var k = 0; k < 20000; k++) if (F.centimes(Math.floor(k / 1000) + "," + ("00" + k % 1000).slice(-3)) !== Math.floor((k + 5) / 10)) faux++;
verifie("Trois décimales : aucune valeur fausse", faux, 0);
verifie("Grand montant au centime", F.centimes("123456789012,34"), 12345678901234);

// « à nouveau » en mots entiers : un nom de tiers ne fait pas d'une clôture un à-nouveau.
["MARTIN", "LA NOUVEAUTE", "SA NOUVEAU MONDE", "S.A. NOUVEAU MONDE", "SCI VILLA NOUVEAU PORT"].forEach(function (nom) {
  var lib = "Détermination résultat " + nom;
  var r = F.lire([TITRES,
    ligne(["VE", "Ventes", "1", "20260310", "411000", "Clients", "", "", "V1", "", "Vente", "2460,60", "", "", "", "", "", ""]),
    ligne(["VE", "Ventes", "1", "20260310", "706000", "Prestations", "", "", "V1", "", "Vente", "", "2050,50", "", "", "", "", ""]),
    ligne(["VE", "Ventes", "1", "20260310", "445710", "TVA", "", "", "V1", "", "Vente", "", "410,10", "", "", "", "", ""]),
    ligne(["AC", "Achats", "2", "20260415", "607000", "Achats", "", "", "A1", "", "Achat", "700,25", "", "", "", "", "", ""]),
    ligne(["AC", "Achats", "2", "20260415", "401000", "Fournisseurs", "", "", "A1", "", "Achat", "", "700,25", "", "", "", "", ""]),
    ligne(["OD", "Opérations diverses", "3", "20261231", "706000", "Prestations", "", "", "CL", "", lib, "2050,50", "", "", "", "", "", ""]),
    ligne(["OD", "Opérations diverses", "3", "20261231", "607000", "Achats", "", "", "CL", "", lib, "", "700,25", "", "", "", "", ""]),
    ligne(["OD", "Opérations diverses", "3", "20261231", "120000", "Résultat", "", "", "CL", "", lib, "", "1350,25", "", "", "", "", ""])
  ].join("\n"), "123456789FEC20261231.txt");
  var c = F.controle(r), b = {};
  F.balance(F.lignesAEnvoyer(r.lignes, r.lignes)).forEach(function (x) { b[x.compte] = x.solde; });
  verifie("Clôture « " + nom + " » : résultat, écritures écartées, 607 et 706 envoyés", [c.resultat, c.cloture.ecritures, b["607000"], b["706000"]].join(";"), "135025;1;70025;-205050");
});
var an = function (journal, journalLib, libelle) { return F.estAN({ journal: journal, journalLib: journalLib, libelle: libelle }); };
verifie("À-nouveaux reconnus", [an("OD", "", "À nouveau 2026"), an("OD", "A-nouveaux", ""), an("X", "", "REPORT A NOUVEAU"), an("X", "", "Solde anouveau"), an("RAN", "", ""), an("A-NOUV", "", "")].join(";"), "true;true;true;true;true;true");

// Clôture dont le numéro a déjà servi dans le journal, ou sans numéros : résultat jamais nul sans alerte.
var clotureNum = function (nums, pieces) {
  var rangEcr = { "VE20260301": 0, "OD20260131": 1 };
  var l = function (jnl, num, date, compte, d, c, k) { return ligne([jnl, jnl, num, date, compte, "x", "", "", pieces ? pieces[k === undefined ? rangEcr[jnl + date] : k] : "P", "", "x", d, c, "", "", "20261231", "", ""]); };
  var r = F.lire([TITRES, l("VE", nums[0], "20260301", "411000", "1200", ""), l("VE", nums[0], "20260301", "706000", "", "1200"),
    l("OD", nums[1], "20260131", "641000", "500", ""), l("OD", nums[1], "20260131", "421000", "", "500"),
    l("OD", nums[2], "20261231", "681120", "100", "", 2), l("OD", nums[2], "20261231", "281840", "", "100", 2),
    l("OD", nums[3], "20261231", "706000", "1200", "", 3), l("OD", nums[3], "20261231", "641000", "", "500", 3),
    l("OD", nums[3], "20261231", "681120", "", "100", 3), l("OD", nums[3], "20261231", "120000", "", "600", 3)].join("\n"), "123456789FEC20261231.txt");
  var c = F.controle(r), v = F.balance(F.sansCloture(r.lignes)).filter(function (b) { return b.compte === "706000"; })[0].solde;
  return [c.resultat, c.cloture.ecritures, v, F.lignesAEnvoyer(F.lignesDe(r.lignes, "706000"), r.lignes).length, c.gestionSoldee].join(";");
};
verifie("Clôture au numéro propre", clotureNum(["1", "1", "2", "3"]), "60000;1;-120000;1;false");
verifie("Clôture au numéro repris chaque mois", clotureNum(["1", "1", "2", "1"]), "60000;1;-120000;1;false");
verifie("Clôture sans numéros : comptes 6 et 7 soldés signalés", clotureNum(["", "", "", ""]), "0;0;0;2;true");
verifie("Clôture sans numéros, pièces distinctes", clotureNum(["", "", "", ""], ["V1", "P1", "OD1", "CLO"]), "60000;1;-120000;1;false");
verifie("Clôture sans numéros ni pièces : signalée", clotureNum(["", "", "", ""], ["", "", "", ""]), "0;0;0;2;true");

// Clôture mêlée à l'impôt : elle ne peut pas être écartée, donc elle est signalée. L'impôt soldé ou non dans l'écriture.
var melee = function (reste) {
  var l = function (num, compte, d, c) { return ligne(["OD", "OD", num, "20261231", compte, "x", "", "", "P" + num, "", "x", d, c, "", "", "20261231", "", ""]); };
  return [TITRES, l("1", "411000", "1000", ""), l("1", "706000", "", "1000"), l("2", "607000", "600", ""), l("2", "401000", "", "600"), l("3", "706000", "1000", ""), l("3", "607000", "", "600"),
    l("3", "695000", "100", ""), l("3", "444000", "", "100")].concat(reste ? [l("3", "120000", "", "400")] : [l("3", "695000", "", "100"), l("3", "120000", "", "300")]).join("\n");
};
var annulee = [["1", "411000", "1000", ""], ["1", "706000", "", "1000"], ["2", "706000", "1000", ""], ["2", "411000", "", "1000"]].map(function (x) { return ligne(["VE", "VE", x[0], "20260501", x[1], "x", "", "", "P" + x[0], "", "x", x[2], x[3], "", "", "20261231", "", ""]); });
verifie("Facture annulée par son avoir : pas une clôture", F.controle(F.lire([TITRES].concat(annulee).join("\n"), "123456789FEC20261231.txt")).gestionSoldee, false);
verifie("Clôture passée par le 108 ou le 110 : signalée", ["108000", "110000"].map(function (c) { return F.controle(F.lire(melee(false).split("120000").join(c), "123456789FEC20261231.txt")).gestionSoldee; }).join(";"), "true;true");
verifie("Clôture mêlée à l'impôt : signalée", [false, true].map(function (x) { return F.controle(F.lire(melee(x), "123456789FEC20261231.txt")).gestionSoldee; }).join(";"), "true;true");
var attente = F.balanceFichier({ name: "123456789FEC20261231.txt", arrayBuffer: function () { return Promise.resolve(new TextEncoder().encode(melee(false)).buffer); } }).then(function (r) { verifie("Clôture mêlée : balance refusée, jamais un chiffre d'affaires nul", !!r.erreur && !r.comptes, true); });

// Numéro repris chaque mois : une écriture par mois ; une écriture étalée sur deux dates reste entière.
var repris = function (lignes) {
  var r = F.lire([TITRES].concat(lignes.map(function (x) { return ligne(["OD", "OD", "1", x[0], x[1], "x", "", "", "P", "", "x", x[2], x[3], "", "", "20261231", "", ""]); })).join("\n"), "123456789FEC20261231.txt");
  var c = F.controle(r);
  return c.nbEcritures + ";" + c.desequilibrees.map(function (e) { return F.dateFr(e.date) + ":" + (e.debit - e.credit); }).join(",");
};
verifie("Numéro repris : deux déséquilibres qui se compensent", repris([["20260131", "606100", "100", ""], ["20260131", "401000", "", "90"], ["20260228", "606100", "90", ""], ["20260228", "401000", "", "100"]]), "2;31/01/2026:1000,28/02/2026:-1000");
verifie("Numéro repris : seul février déséquilibré", repris([["20260131", "606100", "100", ""], ["20260131", "401000", "", "100"], ["20260228", "606100", "90", ""], ["20260228", "401000", "", "80"]]), "2;28/02/2026:1000");
verifie("Numéro repris : deux écritures équilibrées", repris([["20260131", "606100", "100", ""], ["20260131", "401000", "", "100"], ["20260228", "606100", "90", ""], ["20260228", "401000", "", "90"]]), "2;");
verifie("Écriture étalée sur deux dates : une seule", repris([["20260131", "606100", "100", ""], ["20260201", "401000", "", "100"]]), "1;");
verifie("Écriture étalée, une date à débit et crédit", repris([["20260131", "606100", "100", ""], ["20260131", "401000", "", "40"], ["20260201", "401000", "", "60"]]), "1;");
verifie("Ligne à zéro à une autre date : pas une écriture à part", repris([["20260131", "606100", "100", ""], ["20260131", "401000", "", "90"], ["20260201", "445660", "0", "0"]]), "1;31/01/2026:1000");
verifie("Banque étalée dans le mois, numéro repris chaque mois", repris([["20260105", "606100", "50", ""], ["20260110", "411000", "", "200"], ["20260131", "512000", "150", ""],
  ["20260203", "606100", "70", ""], ["20260228", "512000", "", "70"]]), "2;");

// Sans EcritureNum : une écriture par journal, date et pièce équilibrée, le reste du jour ensemble.
var sansNumero = function (lignes) {
  var c = F.controle(F.lire([TITRES].concat(lignes.map(function (x) { return ligne(["AC", "Achats", "", x[0], x[1], "x", "", "", x[4], "", "x", x[2], x[3], "", "", "20261231", "", ""]); })).join("\n"), "123456789FEC20261231.txt"));
  return c.nbEcritures + ";" + c.sansNum + ";" + c.desequilibrees.map(function (e) { return e.piece + ":" + F.dateFr(e.date) + ":" + (e.debit - e.credit); }).join(",");
};
verifie("Sans numéro : la pièce déséquilibrée est signalée", sansNumero([["20260105", "607000", "100", "", "A"], ["20260105", "401000", "", "100", "A"], ["20260110", "607000", "50", "", "B"], ["20260110", "401000", "", "50", "B"],
  ["20260210", "607000", "70", "", "C"], ["20260210", "401000", "", "60", "C"]]), "3;6;C:10/02/2026:1000");
verifie("Sans numéro : deux écarts qui se compensent", sansNumero([["20260105", "607000", "100", "", "A"], ["20260105", "401000", "", "90", "A"], ["20260210", "607000", "50", "", "C"], ["20260210", "401000", "", "60", "C"]]), "2;4;A:05/01/2026:1000,C:10/02/2026:-1000");
verifie("Sans numéro : pièce différente à chaque ligne d'un jour équilibré", sansNumero([["20260105", "607000", "100", "", "A"], ["20260105", "401000", "", "100", "B"]]), "1;2;");
verifie("Sans numéro ni pièce : par jour", sansNumero([["20260105", "607000", "100", "", ""], ["20260105", "401000", "", "100", ""], ["20260106", "607000", "5", "", ""]]), "2;3;:06/01/2026:500");
// Pièce sans numéro étalée sur plusieurs dates (décision 47) : une seule écriture si elle s'équilibre.
verifie("Pièce étalée du 31/01 au 01/02", sansNumero([["20260131", "607000", "100", "", "A"], ["20260201", "401000", "", "100", "A"]]), "1;2;");
verifie("Deux pièces étalées aux mêmes dates", sansNumero([["20260110", "607000", "100", "", "A"], ["20260110", "607000", "70", "", "B"], ["20260112", "401000", "", "100", "A"], ["20260112", "401000", "", "70", "B"]]), "2;4;");
verifie("Pièce étalée, déséquilibrée de 10,00 : signalée", sansNumero([["20260131", "607000", "100", "", "A"], ["20260201", "401000", "", "90", "A"]]), "2;2;A:31/01/2026:10000,A:01/02/2026:-9000");
verifie("Même pièce reprise deux mois, écarts de sens contraire : signalés", sansNumero([["20260105", "607000", "100", "", "1"], ["20260105", "401000", "", "90", "1"], ["20260205", "607000", "100", "", "1"], ["20260205", "401000", "", "110", "1"]]), "2;4;1:05/01/2026:1000,1:05/02/2026:-1000");
verifie("Pièce étalée, jours déjà équilibrés avec d'autres lignes : inchangé", sansNumero([["20260131", "607000", "100", "", "A"], ["20260131", "401000", "", "100", ""], ["20260201", "401000", "", "100", "A"], ["20260201", "607000", "100", "", ""]]), "2;4;");

// Soldes par tiers du Navigateur (calculeTiers, navigateur-fec.html).
var pageNav = require("fs").readFileSync(require("path").join(__dirname, "..", "navigateur-fec.html"), "utf8"), debutT = pageNav.indexOf("  function cleTiers("), finT = pageNav.indexOf("\n  }\n", pageNav.indexOf("  function calculeTiers(")) + 5;
var calculeTiers = new Function(pageNav.slice(debutT, finT) + "return calculeTiers;")();
var tiers = function (l, compte) { return calculeTiers(l.map(function (x) { return { aux: x[0], auxLib: x[1], debit: x[2], credit: x[3] }; }), compte || "401000").map(function (t) { return t.nom + ":" + t.nb + ":" + t.solde; }).join(","); };
verifie("Tiers : débiteur, créditeur, soldé, le plus gros d'abord", tiers([["F1", "ALPHA", 0, 500], ["F1", "ALPHA", 500, 0], ["F2", "BETA", 0, 16400], ["F3", "GAMMA", 108000, 0]]), "GAMMA:1:108000,BETA:1:-16400,ALPHA:2:0");
verifie("Tiers : même nom, deux codes, deux tiers", tiers([["F1", "ALPHA", 100, 0], ["F2", "ALPHA", 0, 200]]), "ALPHA:1:-200,ALPHA:1:100");
verifie("Tiers : ligne sans tiers gardée à part", tiers([["F1", "ALPHA", 100, 0], ["", "", 0, 200]]), "Sans tiers:1:-200,ALPHA:1:100");
verifie("Tiers : un seul, ou compte hors classe 4 : rien", tiers([["F1", "ALPHA", 100, 0]]) + "|" + tiers([["F1", "ALPHA", 1, 0], ["F2", "BETA", 1, 0]], "512000"), "|");

// Au-delà de la limite : débiteurs, lignes sans tiers et tiers choisi restent montrés. Filtre : le tiers existe-t-il dans l'exercice ?
var extraitNav = function (nom, retour) { var a = pageNav.indexOf("  function " + nom + "("), b = pageNav.indexOf("\n  }\n", a) + 5, l = pageNav.indexOf("\n", a); return new Function("cleTiers", pageNav.slice(a, /\}$/.test(pageNav.slice(a, l)) ? l : b) + "\nreturn " + nom + ";")(retour); };
var tiersMontres = extraitNav("tiersMontres"), aLeTiers = extraitNav("aLeTiers", function (l) { return l.aux || l.auxLib || ""; });
var nombreux = [["A", -900], ["B", -800], ["C", -700], ["D", 5], ["", -3], ["E", -2], ["F", 1]].map(function (x) { return { cle: x[0], solde: x[1] }; });
var montres = function (compte, choisi) { return tiersMontres(nombreux, compte, 2, choisi).map(function (t) { return t.cle || "-"; }).join(""); };
verifie("Tiers : fournisseurs au-delà de la limite", montres("401000", null), "ABD-F");
verifie("Tiers : clients au-delà de la limite, les créditeurs", montres("411000", null), "ABC-E");
verifie("Tiers : le tiers choisi reste montré", montres("401000", "E"), "ABD-EF");
verifie("Tiers : filtre gardé ou retiré selon l'exercice", [aLeTiers([{ aux: "F1" }], "F1"), aLeTiers([{ aux: "F1" }], "F2"), aLeTiers([{ aux: "", auxLib: "" }], "")].join(), "true,false,true");
verifie("Tiers : le filtre est contrôlé à chaque dessin du compte", /soldesTiers = calculeTiers\(toutesGl, ouvert\);\s*if \(filtreTiers\(\) && !aLeTiers\(toutesGl, filtre\.tiers\)\) filtre\.tiers = null;/.test(pageNav), true);

attente.then(function () {
  console.log(echecs ? echecs + " échec(s)" : "Tous les contrôles sont bons.");
  process.exit(echecs ? 1 : 0);
});
