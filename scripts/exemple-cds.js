// Fabrique une sauvegarde ACDCompta fictive (« .cds »), avec une anomalie posée pour chaque contrôle.
// Sert à scripts/controle-acd-controles.js et au GIF de démonstration du Navigateur de comptabilité.
//   node scripts/exemple-cds.js chemin/de/sortie.cds      (option --sain : le même dossier sans anomalie)
"use strict";
var zlib = require("zlib"), fs = require("fs");

function zip(fichiers, commentaire) {
  var corps = [], index = [], p = 0;
  fichiers.forEach(function (f) {
    var nom = Buffer.from(f[0], "latin1"), d = zlib.deflateRawSync(f[1]), l = Buffer.alloc(30), c = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(d.length, 18); l.writeUInt16LE(nom.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(d.length, 20); c.writeUInt16LE(nom.length, 28); c.writeUInt32LE(p, 42);
    // Sauvegarde fictive du 31/12/2026 à 14:32 (date et heure au format DOS).
    var heure = 14 << 11 | 32 << 5, jour = 46 << 9 | 12 << 5 | 31;
    l.writeUInt16LE(heure, 10); l.writeUInt16LE(jour, 12); c.writeUInt16LE(heure, 12); c.writeUInt16LE(jour, 14);
    corps.push(l, nom, d); index.push(c, nom); p += 30 + nom.length + d.length;
  });
  var i = Buffer.concat(index), t = Buffer.from(commentaire, "latin1"), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(fichiers.length, 10); e.writeUInt32LE(i.length, 12); e.writeUInt32LE(p, 16); e.writeUInt16LE(t.length, 20);
  return Buffer.concat(corps.concat([i, e, t]));
}
function valeur(v) { return v == null ? "NULL" : typeof v === "number" ? String(v) : "'" + String(v).replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'"; }
function table(nom, colonnes, lignes) {
  return "CREATE TABLE `" + nom + "` (\r\n" + colonnes.map(function (c) { return "  `" + c + "` varchar(50) DEFAULT NULL"; }).join(",\r\n") + "\r\n) ENGINE=MyISAM;\r\n" +
    (lignes.length ? "INSERT INTO `" + nom + "` VALUES " + lignes.map(function (l) { return "(" + l.map(valeur).join(",") + ")"; }).join(",") + ";\r\n" : "");
}
function deux(n) { return (n < 10 ? "0" : "") + n; }
function jour(a, m, j) { return a + "-" + deux(m) + "-" + deux(j) + " 00:00:00"; }
function r2(x) { return Math.round(x * 100) / 100; }

// anomalies : false pour un dossier sain, sinon toutes, ou { cle: true } pour certaines.
function fabrique(anomalies) {
  var A = function (k) { return anomalies === false ? false : anomalies === true || anomalies == null || !!anomalies[k]; };
  var ecr = { 2025: [], 2026: [] }, bq = [];
  function ec(a, m, j, jnl, piece, lib, lignes, sansPiece) { ecr[a].push({ a: a, m: m, j: j, jnl: jnl, piece: piece, lib: lib, l: lignes, ged: sansPiece || jnl === "RAN" ? "" : "P" + a + deux(m) + deux(j) }); }
  // Banque : le relevé importé porte le même mouvement, sauf anomalie (montant « releve »).
  function banque(a, m, j, piece, lib, montant, contre, releve) {
    ec(a, m, j, "BQ", piece, lib, contre.concat([["512000", montant > 0 ? montant : 0, montant < 0 ? -montant : 0]]));
    bq.push([jour(a, m, j), Math.max(0, -(releve || montant)), Math.max(0, releve || montant), "O", lib, piece]);
  }
  var EMPRUNT = 30000, CAPITAL = 500, prets = [];
  [2025, 2026].forEach(function (a) {
    var fin = a === 2026 ? 10 : 12;
    if (a === 2025) ec(a, 1, 1, "RAN", "", "À-nouveau", [["512000", 21600, 0], ["218300", 9000, 0], ["281830", 0, 3000], ["164000", 0, EMPRUNT], ["119000", 2400, 0]]);
    for (var m = 1; m <= fin; m++) {
      var ht = 4000, cl = m % 3 === 0 ? "CMARCHAL" : m % 3 === 1 ? "CPRUNIER" : "CGLYCINE";
      ec(a, m, 5, "VE", "F" + a + deux(m), "Honoraires " + deux(m) + "/" + a, [[cl, r2(ht * 1.2), 0], ["706000", 0, ht], ["445710", 0, r2(ht * 0.2)]]);
      // Encaissement : le mois même.
      banque(a, m, 20, "V" + deux(m), "VIR " + cl.slice(1), r2(ht * 1.2), [[cl, 0, r2(ht * 1.2)]]);
      if (m === 12 && a === 2025 && A("encaissements")) { ec(a, m, 15, "VE", "F" + a + "12B", "Mission complémentaire", [["CMARCHAL", 6000, 0], ["706000", 0, 5000], ["445710", 0, 1000]]); banque(a, m, 22, "V12B", "VIR MARCHAL", 6000, [["CMARCHAL", 0, 6000]]); }
      // Abonnement logiciel : 164 € HT, une facture absente en septembre 2026.
      ec(a, m, 3, "AC", "L" + deux(m), "Abonnement logiciel", [["FLOGICIEL", 0, 196.8], ["613500", 164, 0], ["445660", 32.8, 0]], a === 2026 && m === 9 && A("factures"));
      banque(a, m, 8, "P" + deux(m), "PRLV LOGICIEL", -196.8, [["FLOGICIEL", 196.8, 0]]);
      var fourn = a === 2026 && m === 3 && A("releve");
      ec(a, m, 10, "AC", "E" + deux(m), "Fournitures", [["FPAPETERIE", 0, 480], ["606400", 400, 0], ["445660", 80, 0]]);
      banque(a, m, 12, "C" + deux(m), "CB PAPETERIE", fourn ? -840 : -480, [["FPAPETERIE", fourn ? 840 : 480, 0]], -480);
      var interet = r2((EMPRUNT - prets.length * CAPITAL) * 0.002);
      prets.push(["PRET1", jour(a, m, 25), r2(CAPITAL + interet), interet, 0, 0]);
      if (!(a === 2026 && m === 9 && A("emprunts"))) banque(a, m, 25, "ECH" + deux(m), "ECHEANCE PRET", -r2(CAPITAL + interet), [["164000", CAPITAL, 0], ["661100", interet, 0]]);
    }
    if (a === 2025) {
      banque(a, 7, 18, "TVA1", "DGFIP TVA", -2500, [["445510", 2500, 0]]);
      banque(a, 12, 18, "TVA2", "DGFIP TVA", -2500, [["445510", 2500, 0]]);
      ec(a, 11, 20, "AC", "M1", "Ordinateur", [["FBUREAU", 0, 2160], ["218300", 1800, 0], ["445620", 360, 0]]);
      banque(a, 11, 28, "M1", "VIR BUREAU", -2160, [["FBUREAU", 2160, 0]]);
      ec(a, 12, 31, "OD", "", "Dotation 2025", [["681120", 2000, 0], ["281830", 0, 2000]]);
      ec(a, 6, 2, "AC", "A1", "Assurance", [["FASSUREUR", 0, 3000], ["616000", 3000, 0]]);
      banque(a, 6, 16, "A1", "PRLV ASSUREUR", -3000, [["FASSUREUR", 3000, 0]]);
      ec(a, 12, 31, "OD", "", "Charges constatées d'avance", [["486000", 1500, 0], ["616000", 0, 1500]]);
      // Liquidation : 9 600 collectés, 1 353,60 déductibles et 360 sur immobilisation, 5 000 d'acomptes.
      ec(a, 12, 31, "OD", "", "TVA annuelle 2025", [["445710", 9600, 0], ["445660", 0, 1353.6], ["445620", 0, 360], ["445510", 0, 7886.4]]);
    } else {
      var solde = {}, res = 0;
      ecr[2025].forEach(function (e) { e.l.forEach(function (l) { if (/^[67]/.test(l[0])) res += l[1] - l[2]; else solde[l[0]] = r2((solde[l[0]] || 0) + l[1] - l[2]); }); });
      var an = Object.keys(solde).filter(function (c) { return Math.abs(solde[c]) > 0.004; }).map(function (c) { return [c, Math.max(0, solde[c]), Math.max(0, -solde[c])]; });
      an.push(["120000", Math.max(0, r2(res)), Math.max(0, r2(-res))]);
      ecr[2026].unshift({ a: 2026, m: 1, j: 1, jnl: "RAN", piece: "", lib: "À-nouveau", l: an, ged: "" });
      ec(a, 1, 2, "OD", "", "Reprise charges constatées d'avance", [["616000", A("avances") ? 1500 : 1200, 0], ["486000", 0, A("avances") ? 1500 : 1200]].concat(A("avances") ? [] : [["616000", 300, 0], ["486000", 0, 300]]));
      banque(a, 5, 4, "TVA0", "DGFIP TVA", -2886, [["445510", 2886, 0]]);
      banque(a, 7, 20, "TVA1", "DGFIP TVA", A("paiement") ? -1500 : -2000, [["445510", A("paiement") ? 1500 : 2000, 0]]);
    }
  });
  var comptes = [["101000", "Capital"], ["119000", "Report à nouveau débiteur"], ["120000", "Résultat de l'exercice"], ["164000", "Emprunt BANQUE FICTIVE"], ["218300", "Matériel informatique"], ["281830", "Amortissement du matériel informatique"],
    ["445510", "TVA à décaisser"], ["445620", "TVA sur immobilisations"], ["445660", "TVA déductible"], ["445710", "TVA collectée"], ["486000", "Charges constatées d'avance"], ["512000", "BANQUE FICTIVE"],
    ["606400", "Fournitures administratives"], ["613500", "Locations de logiciels"], ["616000", "Assurances"], ["661100", "Intérêts des emprunts"], ["681120", "Dotations aux amortissements"], ["706000", "Honoraires"]]
    .map(function (c) { return [c[0], "G", "", c[1]]; }).concat([["40", "G", "", "Fournisseurs"], ["41", "G", "", "Clients"],
      ["FLOGICIEL", "F", "40", "LOGICIEL EXEMPLE"], ["FPAPETERIE", "F", "40", "PAPETERIE EXEMPLE"], ["FBUREAU", "F", "40", "BUREAU EXEMPLE"], ["FASSUREUR", "F", "40", "ASSUREUR EXEMPLE"],
      ["CMARCHAL", "C", "41", "MARCHAL GLOBAL"], ["CPRUNIER", "C", "41", "PRUNIER CONSEIL"], ["CGLYCINE", "C", "41", "GLYCINE SERVICES"]]);
  var sql = table("compte", ["CPT_CODE", "CPT_CATEG", "CPT_CPT_COL", "CPT_LIB"], comptes) +
    table("journal", ["JNL_CODE", "JNL_LIB"], [["AC", "Achats"], ["VE", "Ventes"], ["BQ", "Banque"], ["OD", "Opérations diverses"], ["RAN", "À-nouveaux"]]) +
    table("parametre_compta", ["PAR_DEB_EX1", "PAR_FIN_EX1"], [[jour(2025, 1, 1), jour(2025, 12, 31)]]);
  [[2026, "ecriture", "ECR_", "ligne_ecriture", "LE_"], [2025, "histo_ecriture", "HE_", "histo_ligne_ecriture", "HLE_"]].forEach(function (t) {
    var E = [], L = [], n = 0;
    ecr[t[0]].forEach(function (e, k) {
      E.push([k + 1, e.a, e.m, t[0] === 2025 ? k + 1 : 0, t[0] === 2025 ? jour(2026, 4, 30) : "0000-00-00 00:00:00", e.ged, e.jnl]);
      e.l.forEach(function (l, i) { L.push([++n, e.j, i, l[1], l[2], e.piece, e.lib, "", null, "", k + 1, l[0]]); });
    });
    var p = function (x, l) { return l.map(function (c) { return x + c; }); };
    sql += table(t[1], p(t[2], ["CODE", "ANNEE", "MOIS", "NUM_FEC", "DATE_VAL", "GED"]).concat("JNL_CODE"), E) +
      table(t[3], p(t[4], ["CODE", "JOUR", "ORDRE", "DEB_ORG", "CRE_ORG", "PIECE", "LIB", "LET", "DATE_LET", "GED"]).concat(t[2] + "CODE", "CPT_CODE"), L);
  });
  // Déclarations : code, année, mois, transmise, acompte, régime ; puis leurs lignes.
  sql += table("cerfa_tva", ["CT_CODE", "CT_ANNEE", "CT_MOIS", "CT_TRANSMIS", "CT_ACOMPTE", "CT_DOS_REG"], [[1, 2025, 6, 1, 1, "ST"], [2, 2025, 11, 1, 1, "ST"], [3, 2025, 12, 1, 0, "ST"], [4, 2026, 6, 1, 1, "ST"]]) +
    table("ligne_cerfa_tva", ["CT_CODE", "LCT_REF", "LCT_HT", "LCT_TVA"], [[1, "TVA3", 0, 2500], [2, "TVA3", 0, 2500], [3, "5A", 48000, 9600], [3, "19", 0, 9600], [3, "20", 0, 1714], [3, "28", 0, 7886], [3, "33", 0, 2886], [4, "3514_MONTANT", 0, 2000], [4, "TVA3", 0, 2000]]) +
    table("acd_banque_ligne", ["ACD_LI_DAT", "ACD_LI_DEB", "ACD_LI_CRE", "ACD_LI_NAT", "ACD_LI_LIB", "ACD_LI_PIE"], bq);
  // Balance figée à la clôture de 2025 : un compte a bougé de 250 € depuis.
  var cumul = {};
  ecr[2025].forEach(function (e) { e.l.forEach(function (l) { var c = cumul[l[0]] = cumul[l[0]] || [0, 0]; c[0] += l[1]; c[1] += l[2]; }); });
  if (A("clos")) { cumul["606400"][0] -= 250; cumul["119000"][0] += 250; }
  sql += table("archivage", ["ARC_MOIS", "ARC_ANNEE", "ARC_DEB_CUM", "ARC_CRE_CUM", "CPT_CODE"], Object.keys(cumul).map(function (c) { return [12, 2025, r2(cumul[c][0]), r2(cumul[c][1]), c]; }));
  sql += table("emprunt", ["EMP_NUMERO", "EMP_NOM_PRET", "CPT_CODE", "EMP_MT_NOMINAL", "EMP_DATE_DEBLOC"], [["PRET1", "Prêt travaux", "164000", EMPRUNT, jour(2024, 12, 20)]]) +
    table("amortissement", ["EMP_NUMERO", "AM_DATE", "AM_MT_ECHEANCE", "AM_MT_INT", "AM_MT_ASSUR", "AM_MT_COM"], prets);
  var biens = [["000001", 9000, 3000, 1800], ["000002", 1800, 0, 200]];
  if (A("immobilisations")) { biens.pop(); biens[0][3] = 2000; }
  sql += table("immobilisations", ["IM_NUM", "IM_NPCI", "IM_NPCA", "IM_LIB"], biens.map(function (b) { return [b[0], "218300", "281830", "Matériel " + b[0]]; })) +
    table("archivage_immo", ["IM_NUM", "AI_DATE", "AI_BASE_ECO", "AI_AMPRA_ECO", "AI_DOT_ECO"], biens.map(function (b) { return [b[0], jour(2025, 12, 31), b[1], b[2], b[3]]; })) +
    table("charge_constate_avance", ["CPT_CODE", "CCA_LIB", "CCA_MT_SAISIE", "CCA_MT_SAISIE_NM1"], [["616000", "Assurance", 0, A("avances") ? 1200 : 1500]]) +
    table("ecriture_supprimee", ["ECR_CODE", "ECR_ANNEE", "ECR_MOIS", "LE_JOUR", "JNL_CODE", "CPT_CODE", "LE_DEB_PIV", "LE_CRE_PIV", "LE_LIB", "ES_DATE_SUPPR"],
      [[900, 2026, 2, 10, "AC", "606400", 400, 0, "Fournitures", jour(2026, 3, 2)], [900, 2026, 2, 10, "AC", "445660", 80, 0, "Fournitures", jour(2026, 3, 2)], [900, 2026, 2, 10, "AC", "FPAPETERIE", 0, 480, "Fournitures", jour(2026, 3, 2)]]
        .concat(A("supprimees") ? [[901, 2026, 9, 1, "AC", "606400", 800, 0, "Mobilier d'accueil", jour(2026, 9, 12)], [901, 2026, 9, 1, "AC", "445660", 160, 0, "Mobilier d'accueil", jour(2026, 9, 12)], [901, 2026, 9, 1, "AC", "FBUREAU", 0, 960, "Mobilier d'accueil", jour(2026, 9, 12)]] : []));
  var svd = "DOS_CODE=0001\r\nDOS_RS=MIRABELLE ENTREPRISE\r\nDOS_SIREN=900000001\r\nDOS_DEB_EX0=01/01/2026\r\nDOS_FIN_EX0=31/12/2026\r\nDOS_REG=" + (A("regime") ? "RM" : "ST") + "\r\n";
  return zip([["0001.SVD", Buffer.from(svd, "latin1")], ["CDWPrg\\Donnees\\10001\\compta.gz", zlib.gzipSync(Buffer.from(sql, "latin1"))]], "Sauvegarde\r\nRaison sociale : SAS Mirabelle Entreprise\r\nSiren : 900000001");
}
module.exports = fabrique;
if (require.main === module) {
  var sortie = process.argv.slice(2).filter(function (x) { return !/^--/.test(x); })[0];
  if (!sortie) { console.error("Indiquez le fichier à créer : node scripts/exemple-cds.js exemple.cds"); process.exit(1); }
  fs.writeFileSync(sortie, fabrique(process.argv.indexOf("--sain") === -1));
}
