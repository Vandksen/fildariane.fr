// Contrôles de la lecture d'une sauvegarde ACDCompta (acd-moteur.js), sur un dossier fictif.
// À lancer depuis la racine du dépôt : node scripts/controle-acd.js
// Avec un vrai fichier, sur son poste : node scripts/controle-acd.js chemin/du/fichier.cds
"use strict";
var A = require("../acd-moteur.js"), F = require("../fec-moteur.js"), zlib = require("zlib"), fs = require("fs");
var echecs = 0;
function verifie(nom, obtenu, attendu) {
  var bon = obtenu === attendu;
  if (!bon) echecs++;
  console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : obtenu " + JSON.stringify(obtenu) + ", attendu " + JSON.stringify(attendu)));
}
function zip(fichiers, commentaire, drapeaux) {
  var corps = [], index = [], p = 0;
  fichiers.forEach(function (f) {
    var nom = Buffer.from(f[0], "latin1"), d = zlib.deflateRawSync(f[1]), l = Buffer.alloc(30), c = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(d.length, 18); l.writeUInt16LE(nom.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(drapeaux || 0, 8); c.writeUInt16LE(8, 10); c.writeUInt32LE(d.length, 20); c.writeUInt16LE(nom.length, 28); c.writeUInt32LE(p, 42);
    corps.push(l, nom, d); index.push(c, nom); p += 30 + nom.length + d.length;
  });
  var i = Buffer.concat(index), t = Buffer.from(commentaire || "", "latin1"), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(fichiers.length, 10); e.writeUInt32LE(i.length, 12); e.writeUInt32LE(p, 16); e.writeUInt16LE(t.length, 20);
  return Buffer.concat(corps.concat([i, e, t]));
}
function table(nom, colonnes, lignes) {
  return "CREATE TABLE `" + nom + "` (\r\n" + colonnes.map(function (c) { return "  `" + c + "` int(11) DEFAULT 0"; }).join(",\r\n") + ",\r\n  KEY `X` (`" + colonnes[0] + "`)\r\n) ENGINE=MyISAM;\r\n" +
    (lignes.length ? "INSERT INTO `" + nom + "` VALUES " + lignes.join(",") + ";\r\n" : "");
}
var E = ["CODE", "ANNEE", "MOIS", "NUM_FEC", "DATE_VAL"], L = ["CODE", "JOUR", "ORDRE", "DEB_ORG", "CRE_ORG", "PIECE", "LIB", "LET", "DATE_LET"];
function pre(p, l) { return l.map(function (c) { return p + c; }); }
var sql = [
  table("compte", ["CPT_CODE", "CPT_CATEG", "CPT_CPT_COL", "CPT_LIB"], ["('606100','G','','Énergie')", "('40','G','','Collectif fournisseur')", "('FSUD','F','','ÉNERGIE DU SUD')", "('512000','G','','Banque')", "('CDUPONT','C','4110','Dupont')"]),
  table("journal", ["JNL_CODE", "JNL_LIB"], ["('AC','Achats')", "('BQ','Banque')"]),
  table("parametre_compta", ["PAR_DEB_EX1", "PAR_FIN_EX1", "PAR_DEB_EX2", "PAR_FIN_EX2"], ["('2025-07-01 00:00:00','2026-06-30 00:00:00','2024-03-01 00:00:00','2025-06-30 00:00:00')"]),
  table("ecriture", pre("ECR_", E).concat("JNL_CODE"), ["(1,2026,7,0,'0000-00-00 00:00:00','AC')"]),
  table("ligne_ecriture", pre("LE_", L).concat("ECR_CODE", "CPT_CODE"), ["(1,5,0,100.1,0,'F1','L\\'été; (1), l''eau','','0000-00-00 00:00:00',1,'606100')", "(2,5,1,0,100.1,'F1','x','A','2026-08-01 00:00:00',1,'FSUD')", "(3,31,0,1,0,'','orpheline','',NULL,99,'606100')"]),
  table("histo_ecriture", pre("HE_", E).concat("JNL_CODE"), ["(1,2026,6,12,'2026-09-01 00:00:00','AC')", "(2,2024,12,3,'2025-09-01 00:00:00','BQ')"]),
  table("histo_ligne_ecriture", pre("HLE_", L).concat("HE_CODE", "CPT_CODE"), ["(1,30,0,-50,0,'A1','Avoir','',NULL,1,'606100')", "(2,30,1,0,-50,'A1','Avoir ConfrÃ©rie','',NULL,1,'FSUD')", "(3,31,0,20,0,'','v','',NULL,2,'512000')", "(4,31,1,0,20,'','v','',NULL,2,'CDUPONT')"])
].join("");
var svd = "DOS_CODE=0001\r\nDOS_RS=EXEMPLE FICTIF\r\nDOS_SIREN=900000001\r\nDOS_DEB_EX0=01/07/2026\r\nDOS_FIN_EX0=30/06/2027\r\n";
function cds(s, c, d) { return zip([["0001.SVD", Buffer.from(svd, "latin1")], ["CDWPrg\\Donnees\\10001\\compta.gz", zlib.gzipSync(Buffer.from(s, "latin1"))]], c, d); }
function refuse(nom, o, motif) { return A.lire(o).then(function () { verifie(nom, "lu", "refus"); }, function (e) { verifie(nom, motif.test(e.message), true); }); }

A.lire(cds(sql, "Sauvegarde\r\nRaison sociale : SAS Exemple fictif\r\nSiren : 900000001")).then(function (s) {
  verifie("Nom avec la forme, en majuscules", s.nom, "SAS EXEMPLE FICTIF");
  verifie("SIREN", s.siren, "900000001");
  verifie("Trois exercices", s.exercices.length, 3);
  verifie("Date de sauvegarde absente de l'archive", s.quand, 0);
  verifie("Exercice en cours lu dans la fiche", F.dateFr(s.exercices[0].fin), "30/06/2027");
  verifie("Exercice décalé : juin 2026 dans l'exercice clos au 30/06/2026", F.dateFr(s.exercices[1].fin) + " " + s.exercices[1].lignes.length, "30/06/2026 2");
  verifie("Exercice long, 16 mois", F.dateFr(s.exercices[2].debut), "01/03/2024");
  var l = s.exercices[0].lignes;
  verifie("Montant en centimes", l[0].debit, 10010);
  verifie("Libellé avec apostrophes, parenthèses et virgules", l[0].libelle, "L'été; (1), l'eau");
  verifie("Fournisseur rattaché au 401", l[1].compte + " " + l[1].aux + " " + l[1].auxLib, "401 FSUD ÉNERGIE DU SUD");
  verifie("Collectif nommé", l[1].compteLib, "Collectif fournisseur");
  verifie("Collectif propre au client", s.exercices[2].lignes[1].compte, "4110");
  verifie("Avoir négatif : débit négatif passé au crédit", s.exercices[1].lignes[0].credit + " " + s.exercices[1].lignes[0].debit, "5000 0");
  verifie("Accents enregistrés deux fois remis en clair", s.exercices[1].lignes[1].libelle, "Avoir Confrérie");
  verifie("Numéro et validation des exercices clos", s.exercices[1].lignes[0].num + " " + F.dateFr(s.exercices[1].lignes[0].validDate), "12 01/09/2026");
  verifie("Exercice en cours sans validation", l[0].num + "|" + l[0].validDate, "|null");
  verifie("Ligne sans écriture signalée", s.rejets.length === 1 && s.rejets[0].motif, "ligne sans écriture");
  verifie("Écritures équilibrées", s.exercices.every(function (e) { return !F.controle({ lignes: e.lignes }).desequilibrees.length; }), true);
  return refuse("Fichier quelconque refusé", Buffer.from("un texte quelconque, assez long"), /pas une sauvegarde/);
}).then(function () { return refuse("Mot de passe signalé", cds(sql, "", 1), /mot de passe/); })
  .then(function () { return refuse("Sauvegarde sans comptabilité", zip([["0001.SVD", Buffer.from(svd)]]), /ne contient pas la comptabilité/); })
  .then(function () { return refuse("Ancienne sauvegarde, base Access illisible", zip([["D_COMPTA.MDB", Buffer.alloc(8192)], ["0001.SVD", Buffer.from(svd)]]), /non reconnue/); })
  .then(function () { return refuse("Export coupé", cds(sql.slice(0, sql.lastIndexOf("'v'") + 1)), /incomplète/); })
  .then(function () { return refuse("Autre base", cds("CREATE TABLE `x` (\n  `a` int\n) ENGINE=X;"), /non reconnue/); })
  .then(function () { return A.lire(require("./exemple-cds.js")(false)); })
  .then(function (s) { verifie("Date et heure de la sauvegarde", new Date(s.quand).toString(), new Date(2026, 11, 31, 14, 32).toString()); })
  .then(function () {
    if (!process.argv[2]) return;
    return A.lire(fs.readFileSync(process.argv[2])).then(function (s) {
      console.log("\nFichier réel : " + s.exercices.length + " exercices, " + s.rejets.length + " rejet(s)");
      s.exercices.forEach(function (e) { var c = F.controle({ lignes: e.lignes }); console.log(F.dateFr(e.debut) + " - " + F.dateFr(e.fin) + " : " + e.lignes.length + " lignes, " + c.nbEcritures + " écritures, " + c.desequilibrees.length + " déséquilibrée(s), résultat " + F.brut(c.resultat)); });
    });
  }).then(function () { console.log(echecs ? "\n" + echecs + " échec(s)" : "\nTout est bon."); process.exit(echecs ? 1 : 0); }, function (e) { console.error(e); process.exit(1); });
