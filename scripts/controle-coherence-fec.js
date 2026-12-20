// Contrôles du moteur des contrôles de cohérence sur FEC (Contrôle de cohérence, section 08).
// À lancer depuis la racine du dépôt : node scripts/controle-coherence-fec.js
// Deux FEC fictifs (MIRABELLE ENTREPRISE, 2025 et 2026), construits pour déclencher chaque contrôle.
"use strict";
var F = require("../fec-moteur.js");
var C = require("../coherence-fec-moteur.js");
var echecs = 0;
function verifie(nom, obtenu, attendu) {
  var bon = obtenu === attendu;
  if (!bon) echecs++;
  console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : obtenu " + JSON.stringify(obtenu) + ", attendu " + JSON.stringify(attendu)));
}
var TITRES = "JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise";
function fec() {
  var lignes = [TITRES], num = 0;
  return {
    ecr: function (j, date, lib, ls) {
      num++;
      ls.forEach(function (l) {
        lignes.push([j, j, num, date, l[0], l[1], l[2] || "", l[3] || "", "P" + num, date, lib, l[4] ? (l[4] / 100).toFixed(2).replace(".", ",") : "", l[5] ? (l[5] / 100).toFixed(2).replace(".", ",") : "", "", "", date, "", ""].join("\t"));
      });
    },
    texte: function () { return lignes.join("\n"); }
  };
}
function mois(a, m, j) { return "" + a + (m < 10 ? "0" : "") + m + (j < 10 ? "0" : "") + j; }

// ---- N-1 : 2025, complet et régulier ; écriture de détermination du résultat en fin d'année.
var P = fec();
P.ecr("AN", "20250101", "A nouveau", [["512000", "Banque", "", "", 1500000, 0], ["101300", "Capital", "", "", 0, 1000000], ["164000", "Emprunts", "", "", 0, 500000]]);
var produitsP = 0, chargesP = 0;
for (var m = 1; m <= 12; m++) {
  P.ecr("VE", mois(2025, m, 26), "Ventes", [["411000", "Clients", "", "", 1200000, 0], ["706000", "Prestations", "", "", 0, 1000000], ["445710", "TVA collectée", "", "", 0, 200000]]);
  P.ecr("BQ", mois(2025, m, 27), "Encaissement", [["512000", "Banque", "", "", 1200000, 0], ["411000", "Clients", "", "", 0, 1200000]]);
  P.ecr("AC", mois(2025, m, 5), "EDF", [["606100", "Énergie", "", "", 10000, 0], ["445660", "TVA déductible", "", "", 2000, 0], ["401000", "Fournisseurs", "F001", "EDF", 0, 12000]]);
  P.ecr("BQ", mois(2025, m, 20), "Règlement EDF", [["401000", "Fournisseurs", "F001", "EDF", 12000, 0], ["512000", "Banque", "", "", 0, 12000]]);
  produitsP += 1000000; chargesP += 10000;
}
var resultatP = produitsP - chargesP;   // 118 800,00
P.ecr("CLO", "20251231", "Détermination du résultat", [["706000", "Prestations", "", "", produitsP, 0], ["606100", "Énergie", "", "", 0, chargesP], ["120000", "Résultat", "", "", 0, resultatP]]);

// ---- N : 2026, avec les anomalies à trouver.
var N = fec();
// 41 : à-nouveau de banque faux de 90,00 € ; 12 juste.
var banqueP = 1500000 + 12 * (1200000 - 12000);
N.ecr("AN", "20260101", "A nouveau", [["512000", "Banque", "", "", banqueP + 9000, 0], ["101300", "Capital", "", "", 0, 1000000], ["164000", "Emprunts", "", "", 0, 500000],
  ["445710", "TVA collectée", "", "", 0, 2400000], ["445660", "TVA déductible", "", "", 24000, 0],
  ["120000", "Résultat", "", "", 0, resultatP], ["890000", "Bilan d'ouverture", "", "", 0, banqueP + 9000 + 24000 - 2400000 - 1000000 - 500000 - resultatP]]);
for (m = 1; m <= 12; m++) {
  if (m !== 3) {   // 56 et 122 : aucune vente en mars
    N.ecr("VE", mois(2026, m, 26), "Ventes", [["411000", "Clients", "", "", 1200000, 0], ["706000", "Prestations", "", "", 0, 1000000], ["445710", "TVA collectée", "", "", 0, 200000]]);
  }
  N.ecr("BQ", mois(2026, m, 27), "Frais bancaires", [["627000", "Frais bancaires", "", "", 1000, 0], ["512000", "Banque", "", "", 0, 1000]]);
  if (m <= 10) {   // 68 : EDF non facturé en novembre et décembre
    N.ecr("AC", mois(2026, m, 5), "EDF", [["606100", "Énergie", "", "", 10000, 0], ["445660", "TVA déductible", "", "", 2000, 0], ["401000", "Fournisseurs", "F001", "EDF", 0, 12000]]);
  }
}
// 42 : affectation partielle (100 000,00 € sur 118 800,00 €).
N.ecr("OD", "20260615", "Affectation du résultat 2025", [["120000", "Résultat", "", "", 10000000, 0], ["106100", "Réserve légale", "", "", 0, 500000], ["457000", "Dividendes à payer", "", "", 0, 9500000]]);
// 55 : régularisation de banque en OD.
N.ecr("OD", "20260930", "Régul banque", [["512000", "Banque", "", "", 0, 148000], ["471000", "Attente", "", "", 148000, 0]]);
// 69 : compte courant débiteur du 10/04 au 19/06, puis créditeur.
N.ecr("BQ", "20260110", "Apport en compte courant", [["512000", "Banque", "", "", 500000, 0], ["455100", "Compte courant", "A01", "DUPONT", 0, 500000]]);
N.ecr("BQ", "20260410", "Retrait associé", [["455100", "Compte courant", "A01", "DUPONT", 1280000, 0], ["512000", "Banque", "", "", 0, 1280000]]);
N.ecr("BQ", "20260620", "Remboursement associé", [["512000", "Banque", "", "", 1000000, 0], ["455100", "Compte courant", "A01", "DUPONT", 0, 1000000]]);
// 69 bis : intérêts très au-dessus du maximum.
N.ecr("OD", "20261231", "Intérêts de compte courant", [["661500", "Intérêts des comptes courants", "", "", 300000, 0], ["455100", "Compte courant", "A01", "DUPONT", 0, 300000]]);
// 31 : une écriture datée après la clôture.
N.ecr("VE", "20270115", "Vente de janvier 2027", [["411000", "Clients", "", "", 60000, 0], ["706000", "Prestations", "", "", 0, 60000]]);

var rN = F.lire(N.texte(), "123456789FEC20261231.txt"), rP = F.lire(P.texte(), "123456789FEC20251231.txt");
verifie("FEC N lu sans rejet", rN.rejets.length, 0);
verifie("FEC N-1 lu sans rejet", rP.rejets.length, 0);
var a = C.analyse(rN, rP, { seuil: 100000, taux: function () { return 4.45; } });
var par = {};
a.controles.forEach(function (c) { par[c.num] = c; });
verifie("Exercice déduit : début", F.dateFr(a.exercice.debut), "01/01/2026");
verifie("Exercice déduit : fin", F.dateFr(a.exercice.fin), "31/12/2026");
verifie("Clôture N-1 écartée", a.clotureP.ecritures, 1);
verifie("31 Écriture hors exercice : anomalie", par["31"].statut, "anomalie");
verifie("31 Montant au débit", par["31"].montant, 60000);
verifie("41 À-nouveau de banque faux : anomalie", par["41"].statut, "anomalie");
verifie("41 Écart de 90,00 €", par["41"].montant, 9000);
verifie("41 Seul le 512 est en écart", par["41"].tableau.lignes.length, 1);
verifie("42 Affectation partielle : anomalie", par["42"].statut, "anomalie");
verifie("42 Écart de 18 800,00 €", par["42"].montant, 1880000);
verifie("56 Mars sans vente : à justifier", par["56"].statut, "justifier");
verifie("56 Message sur le journal VE", /VE : aucune écriture en mars 2026/.test(par["56"].message), true);
verifie("122 Mars à zéro : à justifier", par["122"].statut, "justifier");
verifie("122 CA de l'exercice", par["122"].montant, 11 * 1000000);
verifie("68 EDF sans facture : à justifier", par["68"].statut, "justifier");
verifie("68 Estimation 2 × 120,00 €", par["68"].montant, 24000);
verifie("55 Banque en OD : à justifier", par["55"].statut, "justifier");
verifie("55 Montant en jeu", par["55"].montant, 148000);
verifie("69 Compte courant débiteur : anomalie", par["69"].statut, "anomalie");
verifie("69 Débiteur au plus de 7 800,00 €", par["69"].montant, 780000);
verifie("69 Période débitrice", par["69"].tableau.lignes[0][2], "du 10/04/2026 au 19/06/2026");
verifie("69 bis Intérêts excessifs : à justifier", par["69 bis"].statut, "justifier");
// Chaque piste se termine par une ligne « = » égale au montant affiché.
a.controles.forEach(function (c) {
  if (c.montant == null || !c.piste) return;
  var der = c.piste.lignes[c.piste.lignes.length - 1];
  verifie("Piste du " + c.num + " égale au montant", der[0] === "=" && der[2] === c.montant, true);
});

// Sans N-1 : les contrôles de continuité sont sans objet ou repris de l'à-nouveau.
var b = C.analyse(rN, null, { seuil: 100000 });
var parB = {};
b.controles.forEach(function (c) { parB[c.num] = c; });
verifie("Sans N-1 : 41 sans objet", parB["41"].statut, "sansobjet");
verifie("Sans N-1 : 42 repris de l'à-nouveau du 12", parB["42"].statut, "anomalie");
verifie("Sans N-1 : 69 bis sans taux, information", parB["69 bis"].statut, "info");

console.log(echecs ? echecs + " échec(s)" : "Tous les contrôles sont bons.");
process.exit(echecs ? 1 : 0);
