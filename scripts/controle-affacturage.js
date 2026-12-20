// Contrôle du moteur de l'outil « Relevé du factor » (affacturage-moteur.js) sur un relevé fictif.
// Usage : node scripts/controle-affacturage.js
"use strict";
var A = require("../affacturage-moteur.js");
var ok = 0, ko = 0;
function verifie(nom, cond, detail) {
  if (cond) ok++; else { ko++; console.log("ÉCHEC " + nom + (detail !== undefined ? " : " + JSON.stringify(detail) : "")); }
}

// Relevé fictif, construit ligne à ligne (soldes exacts), puis brouillé comme le rend la
// reconnaissance de caractères : annotations à la main, montant mal lu (« 82,00 » pour 92,00),
// point de milliers lu comme virgule, numéros parasites collés au solde.
function fmt(c) {
  var a = Math.abs(c), e = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, "."), ct = ("0" + (a % 100)).slice(-2);
  return e + "," + ct + (c < 0 ? "DB" : "");
}
var MOUV = [
  // [jour, pièce, libellé, sens, montant en euros, bruit]
  [3, "260303000001", "Accès Internet transactionnel", "D", 40, { apres: "627820" }],
  [3, "260303000001", "TVA sur Comm. Prestation de Service", "D", 8],
  [10, "260310000002", "Achat factures", "C", 50000, { avant: "1 D5" }],
  [10, "260310000002", "Avoirs", "D", 100],
  [10, "260310000002", "Virement Fonds De Garantie S/Achat |", "D", 4990, { apres: "ybHO" }],
  [10, "260310000002", "Virement Réserve URSSAF sur Achat", "D", 3992],
  [10, "260310000002", "Commission d'affacturage", "D", 92.5],
  [10, "260310000002", "TVA sur Achat", "D", 18.5],
  [10, "260310000002", "Virement en votre faveur", "D", 40000, { avant: "1 99", prefixe: "; " }],
  [10, "260310000002", "Virement Réserve sur Achat", "D", 10],
  [10, "260310000002", "Ajustement Positif de Balance)? C7", "C", 20000, { apres: "L1L" }],
  [10, "260310000002", "Ajustement Positif de Lettrage", "C", 30000, { solde: "?" }],
  [10, "260310000002", "Ajustement Négatif de Dilution", "D", 171.86, { lu: "17186116 1 066" }],
  [10, "260310000002", "Ajustement Négatif de Dilution", "D", 500, { virgule: true }],
  [10, "260310000002", "Regularisation de Balance", "D", 20000],
  [10, "260310000002", "Regularisation de Lettrage", "D", 29328.14],
  [10, "260310000002", "Achat factures", "C", 10000],
  [10, "260310000002", "Virement Réserve URSSAF sur Achat", "D", 800],
  [10, "260310000002", "Commission d'aff - Export", "D", 18],
  [10, "260310000002", "TVA sur Achat", "D", 3.6],
  [10, "260310000002", "Ajustement Positif de Balance", "C", 500],
  [10, "260310000002", "Regularisation de Balance", "D", 500],
  [10, "260310000002", "Regularisation de Lettrage", "D", 9827.4],
  [31, "260331000003", "Forfait comptes acheteurs", "D", 15],
  [31, "260331000003", "Opération diverse", "D", 30],
  [31, "260331000003", "TVA sur Comm. Prestation de Service", "D", 9],
  [31, "260401000004", "C.D.F. Débitrice France HT", "D", 92, { lu: "82,00" }],
  [31, "260401000004", "TVA sur C.D.F. Débitrice", "D", 18.4]
];
var solde = -10000, texte = [
  "RELEVES COMPTE COURANT Pays : FRANCE Devise: EUR ccv",
  "Relevé numéro 12 du 31/03/26 Domestique",
  "Date Référence Libellé Opérations Valeur Débit Crédit Solde",
  "28/02/26 SOLDE DU PRECEDENT RELEVE " + fmt(solde)
];
MOUV.forEach(function (m) {
  var c = Math.round(m[4] * 100), b = m[5] || {}, j = ("0" + m[0]).slice(-2);
  solde += m[3] === "C" ? c : -c;
  var s = fmt(solde);
  if (b.virgule) s = s.replace(".", ",");
  texte.push((b.prefixe || "") + j + "/03/26 " + m[1] + " " + m[2] + " " + (b.avant ? b.avant + " " : "") + j + "/03/26 " +
             (b.lu || fmt(c)) + " " + (b.apres ? b.apres + " " : "") + (b.solde || "") + s);
});
texte.push("31/03/26 SOLDE DU RELEVE " + fmt(solde));
texte.push("COMPTE COMPENSATION/AJUSTEMENT");
texte.push("01/03/26 260301000009 Compte dédié viré 02/03/26 1.000,00 1.000,00");
var FINAL = solde;

var lu = A.lire(texte);
verifie("relevé reconnu", lu.reconnu);
verifie("numéro et date du relevé", lu.numero === 12 && lu.dateReleve && lu.dateReleve.m === 3 && lu.dateReleve.a === 2026, [lu.numero, lu.dateReleve]);
verifie("solde précédent débiteur", lu.precedent === -10000, lu.precedent);
verifie("solde final débiteur", lu.final === FINAL && FINAL === -16440, [lu.final, FINAL]);
verifie("28 lignes du CCV, pas celles du CCA", lu.lignes.length === 28, lu.lignes.length);

function ligne(n) { return lu.lignes[n - 1]; }
verifie("achat au crédit", ligne(3).credit === 5000000 && ligne(3).code === "caf");
verifie("annotation collée au montant : montant des soldes (171,86)", ligne(13).debit === 17186 && ligne(13).code === "cca", ligne(13));
verifie("virgule de milliers lue (500,00)", ligne(14).debit === 50000, ligne(14));
verifie("virement en votre faveur au débit, compte 517100", ligne(9).debit === 4000000 && ligne(9).code === "fin");
verifie("C.D.F. : montant des soldes (92,00), montant lu 82,00 signalé", ligne(27).debit === 9200 && ligne(27).corrige === 8200 && ligne(27).code === "cdf", ligne(27));
verifie("TVA sur C.D.F. au 445666", ligne(28).code === "tva");
verifie("ligne inconnue au compte d'attente", ligne(25).code === "attente" && lu.alertes.length === 1, [ligne(25), lu.alertes]);
verifie("bloc export repéré", ligne(17)["export"] && ligne(23)["export"] && !ligne(16)["export"], [ligne(16)["export"], ligne(17)["export"]]);
verifie("réserve sur achat au 511500", ligne(10).code === "res");
verifie("lettrage au 467066, régularisation de lettrage au 467063", ligne(12).code === "cca" && ligne(16).code === "caf");

// Contrôles.
var ctl = A.controles(lu, lu.lignes), parCle = {};
ctl.forEach(function (c) { parCle[c.cle] = c; });
verifie("solde du relevé conforme", parCle.solde && parCle.solde.ok === true, parCle.solde);
verifie("ajustements de balance annulés", parCle.balance && parCle.balance.ok === true, parCle.balance);
// TVA : 20 % de (40 + 92,50 + 18 + 15 + 92) = 51,50 ; le relevé porte 8 + 18,50 + 3,60 + 9 + 18,40 = 57,50
// (la TVA de l'opération diverse, passée en attente, n'a pas de base) : écart signalé.
verifie("TVA des frais en écart (frais en attente)", parCle.tva && parCle.tva.ok === false, parCle.tva);
var l25 = ligne(25); l25.code = "frais";
verifie("TVA conforme une fois la ligne classée en frais", A.controles(lu, lu.lignes).filter(function (c) { return c.cle === "tva"; })[0].ok === true);
verifie("467062 : dette en fin de mois", /créditeur de 164,40/.test(parCle.ccv.texte), parCle.ccv.texte);

// Écritures : une par remise, équilibrées, 467062 au solde net.
var ecr = A.ecritures(lu.lignes, {}), d = 0, c = 0;
ecr.forEach(function (e) { d += e.debit || 0; c += e.credit || 0; });
verifie("écritures équilibrées", d === c && d > 0, [d, c]);
var ccv = ecr.filter(function (e) { return e.compte === "467062"; });
verifie("trois lignes 467062 (03/03, 10/03, 31/03)", ccv.length === 3, ccv);
verifie("remise du 10/03 : 467062 débité de 148,00", ccv[1].debit === 14800 && /^Remise 260310000002 du 10\/03\/26$/.test(ccv[1].libelle), ccv[1]);
verifie("frais du 31/03 : 467062 crédité de 164,40", ccv[2].credit === 16440, ccv[2]);
verifie("libellé export", ecr.some(function (e) { return e.libelle === "Achat factures (export)"; }));
verifie("pièce : référence de la remise", ecr.filter(function (e) { return e.date === "10/03/2026"; }).every(function (e) { return e.piece === "260310000002"; }));
var mois = A.ecritures(lu.lignes, { regroupement: "mois", piece: "FACTOR0326" });
var ccvMois = mois.filter(function (e) { return e.compte === "467062"; });
verifie("écriture du mois : une seule ligne 467062, crédit 64,40", ccvMois.length === 1 && ccvMois[0].credit === 6440 && mois[0].piece === "FACTOR0326", ccvMois);
verifie("justificatif : chaque ligne d'écriture renvoie à sa ligne du relevé", ecr.every(function (e) { return e.compte === "467062" ? e.origine === undefined : lu.lignes[e.origine] && lu.lignes[e.origine].libelle === e.libelle.replace(/ \(export\)$/, ""); }));
verifie("justificatif : rang de la ligne dans le document lu", texte[lu.lignes[0].rang].indexOf("Accès Internet") !== -1 && texte[lu.lignes[27].rang].indexOf("TVA sur C.D.F.") !== -1);
verifie("comptes modifiables", A.ecritures(lu.lignes, { comptes: { ccv: "467000" } }).some(function (e) { return e.compte === "467000"; }));

// Mouvements par compte.
var mv = {}; A.mouvements(lu.lignes).forEach(function (m) { mv[m.code] = m; });
verifie("517100 : financement de 40 000", mv.fin.debit === 4000000);
verifie("467062 : contrepartie de toutes les lignes", mv.ccv.debit - mv.ccv.credit === lu.final - lu.precedent, mv.ccv);

// Export Sage X3 (modèle GAS) : une ligne G par pièce, une ligne D par ligne d'écriture.
var x3 = A.exportX3(ecr, { site: "SITE1", tiers: "FACTOR" }), lx = x3.texte.split("\r\n").filter(Boolean);
verifie("X3 : trois pièces", x3.pieces === 3 && lx.filter(function (l) { return l.charAt(0) === "G"; }).length === 3, x3.pieces);
verifie("X3 : une ligne D par ligne d'écriture", lx.filter(function (l) { return l.charAt(0) === "D"; }).length === ecr.length);
verifie("X3 : en-tête G (TYP;NUM;FCY;JOU;ACCDAT;REF;CUR;DACDIA)", lx[0] === "G;ODG;;SITE1;OD;030326;260303000001;EUR;", lx[0]);
verifie("X3 : ligne D (LIN;LEDTYP;IDTLIN;FCYLIN;SAC;ACC;BPR;DES;SNS;AMTCUR;CUR;CSLBPR;CSLFLO)", lx[1] === "D;1;1;1;SITE1;;627820;;Accès Internet transactionnel;1;40.00;EUR;;", lx[1]);
verifie("X3 : pas de ligne A sans analytique", !lx.some(function (l) { return l.charAt(0) === "A"; }) && x3.lignesA === 0);
var sx = 0; lx.forEach(function (l) { var f = l.split(";"); if (f[0] === "D") sx += Math.round(parseFloat(f[10]) * 100) * +f[9]; });
verifie("X3 : sens et montants équilibrés", sx === 0 && !x3.erreurs.length, [sx, x3.erreurs]);
verifie("X3 : code tiers sur les 467 seulement", lx.every(function (l) { var f = l.split(";"); return f[0] !== "D" || (f[7] === "FACTOR") === /^467/.test(f[6]); }));
var x3b = A.exportX3(ecr, { site: "SITE1", decimal: ",", date: "AAAAMMJJ", champsD: "LIN;ACC;SNS;AMTCUR" });
verifie("X3 : virgule décimale, date AAAAMMJJ, champs réglables", /^G;ODG;;SITE1;OD;20260303;/.test(x3b.texte) && /\r\nD;1;627820;1;40,00\r\n/.test(x3b.texte), x3b.texte.slice(0, 120));
var x3d = A.exportX3(ecr, {});
verifie("X3 : site TO par défaut", !x3d.erreurs.length && x3d.texte.split("\r\n")[0].split(";")[3] === "TO", x3d.texte.split("\r\n")[0]);
// Analytique : une ligne A par ventilation, juste après sa ligne D, axes et sections dans l'ordre DIE(0)/CCE(0)…
var ecrA = ecr.map(function (e) { var c = {}; for (var k in e) c[k] = e[k]; return c; });
ecrA[0].analytique = [{ axes: [["CC", "ADM"], ["PRJ", "P01"]], montant: 3000 }, { axes: [["CC", "COM"]], montant: 1000, qte: 2 }];
var x3a = A.exportX3(ecrA, { site: "SITE1" }), la = x3a.texte.split("\r\n").filter(Boolean);
verifie("X3 : lignes A après leur ligne D", x3a.lignesA === 2 && la[2] === "A;1;CC;ADM;PRJ;P01;;;;;;;;;;;;;;;;30.00" && la[3] === "A;2;CC;COM;;;;;;;;;;;;;;;;;2;10.00" && la[4].charAt(0) === "D", la.slice(1, 5));
verifie("X3 : ligne A de 21 champs après l'indicateur", la[2].split(";").length === 22);

// Relevé absent.
verifie("texte sans relevé CCV : non reconnu", !A.lire(["COMPTE COMPENSATION/AJUSTEMENT", "01/03/26 260301000009 Compte dédié viré 02/03/26 1.000,00 1.000,00"]).reconnu);
verifie("libellés reconnus", A.compteDe("Ajustement Réserve BIS(Complément)") === "reb" && A.compteDe("Réajustement FDG (Retrait)") === "fdg" && A.compteDe("Minimum de commission") === "frais");

// ---------- Relevé d'un autre compte (réserve URSSAF), fictif, au dessin du factor ----------
var REU = [
  "RESERVE U.  Pays : FRANCE  Devise : EUR  REU",
  "Relevé numéro  7  du  31/03/26  Domestique",
  "Date Référence  Libellé Opérations  Valeur  Débit  Crédit  Solde",
  "28/02/26  SOLDE DU PRECEDENT RELEVE  50.000,00",
  "05/03/26 260305000001 Ajustement de Réserve URSSAF  05/03/26  20.000,00  30.000,00",
  "10/03/26 260310000002 Virement Réserve URSSAF sur Achat  10/03/26  3.992,00  33.992,00",
  "10/03/26 260310000002 Virement Réserve URSSAF sur Achat  10/03/26  800,00  34.792,00",
  "31/03/26  SOLDE DU RELEVE  34.792,00",
  "Page 1"
];
var rc = A.relevesComptes(REU);
verifie("relevé de réserve reconnu (REU → 467065)", rc.length === 1 && rc[0].code === "reu" && rc[0].codeReleve === "REU" && rc[0].numero === 7, rc.map(function (b) { return [b.code, b.numero]; }));
var reu = rc[0];
verifie("réserve : soldes et date du précédent relevé", reu.precedent === 5000000 && reu.final === 3479200 && reu.datePrecedent.m === 2 && reu.dateReleve.m === 3, [reu.precedent, reu.final]);
verifie("réserve : ajustement au débit, virements au crédit", reu.lignes[0].debit === 2000000 && reu.lignes[1].credit === 399200 && reu.lignes[2].credit === 80000, reu.lignes);
verifie("réserve : libellé gardé tel qu'écrit", reu.lignes[0].libelle === "Ajustement de Réserve URSSAF");
verifie("relevé CCV absent du document de réserve", !A.lire(REU).reconnu);
verifie("le relevé du compte courant n'est pas lu comme un autre compte", !A.relevesComptes(texte).length);
var ctlR = A.controlesCompte(reu, { numero: 6, final: 5000000 });
verifie("réserve : solde et suite conformes", ctlR.length === 2 && ctlR.every(function (c) { return c.ok; }), ctlR);
verifie("réserve : relevé manquant signalé", A.controlesCompte(reu, { numero: 5, final: 5000000 }).filter(function (c) { return c.cle === "suite"; })[0].ok === false);
verifie("libellé « Ajustement de Réserve URSSAF » au 467065", A.compteDe("Ajustement de Réserve URSSAF") === "reu" && A.reconnait("Ajustement de Réserve URSSAF").libelle === "Ajustement de Réserve URSSAF");
// Rapprochement avec le compte courant fictif lu plus haut : les deux virements y sont, l'ajustement non.
var rap = A.rapproche(lu.lignes, reu);
verifie("rapprochement : deux virements retrouvés au compte courant", rap.paires.length === 2, rap.paires.length);
verifie("rapprochement : ajustement absent du compte courant", rap.releveSeuls.length === 1 && rap.releveSeuls[0].debit === 2000000 && !rap.ccvSeuls.length, rap);
verifie("rapprochement : écart = ajustement", rap.ecart === -2000000 && rap.totalCcv === 479200, [rap.ecart, rap.totalCcv]);

// Relevé détaillé facture par facture (compte d'affacturage) : rapproché par total de la remise.
var CAF = [
  "COMPTE AFFACTURAGE  Pays : FRANCE  Devise : EUR  CAF",
  "Relevé numéro  7  du  31/03/26  Domestique",
  "28/02/26  SOLDE DU PRECEDENT RELEVE  0,00",
  "10/03/26 260310000002 Facture F001  10/03/26  20.000,00  20.000,00DB",
  "10/03/26 260310000002 Facture F002  10/03/26  30.000,00  50.000,00DB",
  "31/03/26  SOLDE DU RELEVE  50.000,00DB",
  "COMPTE AFFACTURAGE  Pays : ALLEMAGNE  Devise : EUR  CAF",
  "Relevé numéro  7  du  31/03/26  Export",
  "28/02/26  SOLDE DU PRECEDENT RELEVE  0,00",
  "10/03/26 260310000002 Facture F003  10/03/26  10.000,00  10.000,00DB",
  "31/03/26  SOLDE DU RELEVE  10.000,00DB"
];
var cafs = A.relevesComptes(CAF);
verifie("deux relevés CAF n° 7 distingués par pays et zone", cafs.length === 2 && cafs[0].pays === "France" && cafs[0].zone === "Domestique" && cafs[1].pays === "Allemagne" && cafs[1].zone === "Export", cafs.map(function (b) { return [b.pays, b.zone]; }));
var cafFr = { code: "caf", datePrecedent: cafs[0].datePrecedent, dateReleve: cafs[0].dateReleve, lignes: cafs[0].lignes };
var rapCaf = A.rapproche([{ date: { a: 2026, m: 3, j: 10 }, piece: "260310000002", libelle: "Achat factures", code: "caf", debit: 0, credit: 5000000 }], cafFr);
verifie("CAF : factures rapprochées par total de la remise", rapCaf.paires.length === 2 && rapCaf.paires[0].parPiece && !rapCaf.releveSeuls.length && !rapCaf.ccvSeuls.length && rapCaf.ecart === 0, rapCaf);

// En-tête répété en haut de chaque page, page récapitulative « Equivalent EUR » : un seul relevé.
var CAF2 = [
  "COMPTE AFFACTURAGE  Pays : FRANCE  Devise : EUR  CAF",
  "Relevé numéro  8  du  30/04/26  Domestique",
  "31/03/26  SOLDE DU PRECEDENT RELEVE  50.000,00DB",
  "02/04/26 260402100001 Virement Encaissé  03/04/26  1.000,00  49.000,00DB",
  "COMPTES CONVENTIONNELS /99999",
  "Page 1",
  "COMPTE AFFACTURAGE  Pays : FRANCE  Devise : EUR  CAF",
  "Relevé numéro  8  du  30/04/26  Domestique",
  "02/04/26 260402800001 Compte dédié viré  03/04/26  1.000,00  50.000,00DB",
  "COMPTES CONVENTIONNELS /99999",
  "10/04/26 260410000003 Achat factures  10/04/26  5.000,00  55.000,00DB",
  "30/04/26  SOLDE DU RELEVE  55.000,00DB",
  "Page 2",
  "COMPTE AFFACTURAGE  Pays : FRANCE  Devise : EUR  CAF",
  "Relevé numéro  8  du  30/04/26  Domestique  Equivalent EUR de tous les comptes",
  "31/03/26  SOLDE DU PRECEDENT RELEVE  50.000,00DB",
  "02/04/26 260402100001 Virement Encaissé  03/04/26  1.000,00  49.000,00DB",
  "02/04/26 260402800001 Compte dédié viré  03/04/26  1.000,00  50.000,00DB",
  "10/04/26 260410000003 Achat factures  10/04/26  5.000,00  55.000,00DB",
  "30/04/26  SOLDE DU RELEVE  55.000,00DB"
];
var caf2 = A.relevesComptes(CAF2);
verifie("en-tête répété à chaque page : un seul relevé, trois lignes", caf2.length === 1 && caf2[0].lignes.length === 3 && caf2[0].zone === "Domestique", caf2.map(function (b) { return [b.zone, b.lignes.length]; }));
var rap2 = A.rapproche([{ date: { a: 2026, m: 4, j: 10 }, piece: "260410000003", libelle: "Achat factures", code: "caf", debit: 0, credit: 500000 }],
  { code: "caf", datePrecedent: caf2[0].datePrecedent, dateReleve: caf2[0].dateReleve, lignes: caf2[0].lignes });
verifie("encaissement et virement au compte dédié : compensés dans le relevé", rap2.paires.length === 1 && rap2.compensees.length === 1 && rap2.compensees[0].montant === 100000 && !rap2.releveSeuls.length && rap2.ecart === 0, rap2);

// ---------- Documents d'information : facture, positions, opérations diverses ----------
var foa = A.documentInformatif(["FACTURE OPERATIONS AFFACTURAGE  Produit : Domestique  Devise :  EUR  FOA",
  "Facture N.  FC260400000001  Date Facture  30/04/2026  Date d'échéance  30/04/2026", "Montant total HT :  100,00", "Montant total TTC :  120,00"]);
verifie("facture des opérations reconnue et résumée", foa && foa.code === "foa" && /FC260400000001/.test(foa.resume) && /120,00 € TTC/.test(foa.resume) && foa.date.a === 2026, foa);
var pso = A.documentInformatif(["POSITIONS ET SYNTHESE OPERATIONS  PSO", "au 30/04/26  Devise :  EUR", "A) POSITIONS"]);
verifie("positions et synthèse reconnues", pso && pso.code === "pso" && /30\/04\/2026/.test(pso.resume), pso);
var od = A.documentInformatif(["Le 30/04/26", "OPERATIONS DIVERSES  Pays :  FRANCE  Devise : EUR  OD",
  "02/04/26  *0000001A  2026040100000100  Compte dédié viré  1.000,00  C.A.F.  C.C.A.",
  "R  03/04/26  *0000001A  2026040200000100  Compte dédié viré  2.000,00  C.A.F.  C.C.A."]);
verifie("opérations diverses reconnues, lignes comptées malgré la marge", od && od.code === "od" && /2 lignes/.test(od.resume), od);
// Facture des opérations (FOA) : lecture et contrôle avec le compte courant du même mois.
var FOA = ["FACTURE OPERATIONS AFFACTURAGE  Produit : Domestique  Devise :  EUR  FOA",
  "Facture N.  FC260400000001  Date Facture  30/04/2026  Date d'échéance  30/04/2026",
  "02/04/26  2026040280000001  FUN  Accès Internet transactionnel  40,00",
  "R  10/04/26  2026041000000001  FQC  Commission d'affacturage  1.200,00",
  "30/04/26  2026050280000001  IQ2  C.D.F. Débitrice France HT  60,00",
  "Montant total HT :  1.300,00", "Montant total TVA :  260,00", "Montant total TTC :  1.560,00",
  "Opérations pour la période de Avril 2026"];
var fa = A.lireFacture(FOA);
verifie("facture : trois lignes, totaux, période d'avril", fa && fa.lignes.length === 3 && fa.lignes[1].ht === 120000 && fa.totalHt === 130000 && fa.totalTva === 26000 && fa.periode.m === 4 && !fa.alertes.length, fa);
function lf(j, libelle, code, debit) { return { date: { a: 2026, m: 4, j: j }, piece: "26040" + j, libelle: libelle, code: code, debit: debit, credit: 0 }; }
var ccvAvril = [lf(2, "Accès Internet transactionnel", "frais", 4000), lf(2, "TVA sur Comm. Prestation de Service", "tva", 800),
  lf(10, "Commission d'affacturage", "frais", 120000), lf(10, "TVA sur Achat", "tva", 24000), lf(30, "C.D.F. Débitrice France HT", "cdf", 6000), lf(30, "TVA sur C.D.F. Débitrice", "tva", 1200)];
var cf = A.controleFactures([fa], ccvAvril, { m: 4, a: 2026 });
verifie("facture conforme au compte courant : HT et TVA", cf.controles.length === 2 && cf.controles[0].ok === true && cf.controles[1].ok === true && cf.lignes.every(function (x) { return x.ccv; }), cf.controles);
var cf2 = A.controleFactures([fa], ccvAvril.slice(0, 4).concat([lf(30, "Frais de dossier", "frais", 5000)]), { m: 4, a: 2026 });
verifie("facture : ligne absente et frais hors facture signalés", cf2.controles[0].ok === false && cf2.lignes.filter(function (x) { return !x.ccv; }).length === 1 && cf2.ccvSeules.length === 1 && cf2.controles[1].ok === false, cf2.controles);
verifie("facture d'un autre mois : pas de contrôle", !A.controleFactures([fa], ccvAvril, { m: 5, a: 2026 }).controles.length);
verifie("relevé de compte : pas une facture", A.lireFacture(CAF) === null);
verifie("relevé de compte : pas un document d'information", A.documentInformatif(CAF) === null);

// ---------- Situation des comptes acheteurs, fictive ----------
// Colonnes : Garantie, Date, Encours, Disponible, Retard>1M ; case vide = zéro.
var X = { garantie: 330, encours: 415, disponible: 451, retard: 514 };
function sca(nom, code, valeurs) {
  var pos = [{ x: 43, fin: 160, t: nom }, { x: 228, fin: 273, t: code }, { x: 283, fin: 308, t: "00012" }], txt = [nom, code, "00012"];
  Object.keys(valeurs).forEach(function (k) { pos.push({ x: X[k], fin: X[k] + 10, t: String(valeurs[k]) }); txt.push(String(valeurs[k])); });
  return { t: txt.join("  "), p: pos };
}
var SCA = [
  { t: "Le 30/11/26", p: [{ x: 475, fin: 520, t: "Le 30/11/26" }] },
  { t: "SITUATION COMPTES ACHETEURS  Pays: FRANCE  Devise : EUR  SCA", p: [{ x: 43, fin: 249, t: "SITUATION COMPTES ACHETEURS" }, { x: 292, fin: 349, t: "Pays: FRANCE" }, { x: 418, fin: 468, t: "Devise : EUR" }, { x: 499, fin: 525, t: "SCA" }] },
  { t: "RAISON SOCIALE DES ACHETEURS  Codes  Garantie  Date  Encours Disponible Retard>1M", p: [{ x: 43, fin: 183, t: "RAISON SOCIALE DES ACHETEURS" }, { x: 235, fin: 260, t: "Codes" }, { x: 307, fin: 340, t: "Garantie" }, { x: 360, fin: 377, t: "Date" }, { x: 391, fin: 510, t: "Encours Disponible Retard>1M" }] },
  sca("ALPHA PAPETERIE", "111111118", { garantie: 40, disponible: 40 }),            // encours nul
  { t: "67000  STRASBOURG  /0000001/", p: [{ x: 67, fin: 89, t: "67000" }, { x: 127, fin: 180, t: "STRASBOURG" }, { x: 278, fin: 314, t: "/0000001/" }] },
  sca("BETA BUREAU", "222222226", { garantie: 40, encours: 40 }),                   // garantie pleine
  { t: "75001  PARIS  /0000002/", p: [{ x: 67, fin: 89, t: "75001" }, { x: 127, fin: 160, t: "PARIS" }, { x: 278, fin: 314, t: "/0000002/" }] },
  sca("GAMMA DISTRIBUTION", "333333334", { garantie: 250, encours: 266, retard: 36 }), // dépassement et retard
  { t: "59000  LILLE  /0000003/", p: [{ x: 67, fin: 89, t: "59000" }, { x: 127, fin: 160, t: "LILLE" }, { x: 278, fin: 314, t: "/0000003/" }] },
  { t: "X", p: [{ x: 4, fin: 18, t: "X" }] },
  sca("DELTA SA", "444444442", { encours: 2, retard: 1 }),                            // sans ligne
  { t: "X  69000  LYON  /0000004/  SANS LIGNE", p: [{ x: 4, fin: 18, t: "X" }, { x: 67, fin: 89, t: "69000" }, { x: 127, fin: 160, t: "LYON" }, { x: 278, fin: 314, t: "/0000004/" }, { x: 331, fin: 380, t: "SANS LIGNE" }] },
  sca("EPSILON", "555555550", { garantie: 65, encours: -3, disponible: 65 }),         // encours négatif
  { t: "42000  ST ETIENNE  /0000005/", p: [{ x: 67, fin: 89, t: "42000" }, { x: 127, fin: 160, t: "ST ETIENNE" }, { x: 278, fin: 314, t: "/0000005/" }] },
  { t: "SITUATION COMPTES ACHETEURS  Pays: REPUBLIQUE TCHE  Devise : EUR  SCA", p: [{ x: 43, fin: 249, t: "SITUATION COMPTES ACHETEURS" }, { x: 292, fin: 380, t: "Pays: REPUBLIQUE TCHE" }, { x: 418, fin: 468, t: "Devise : EUR" }] },
  { t: "RAISON SOCIALE DES ACHETEURS  Codes  Garantie  Date  Encours Disponible Retard>1M", p: [{ x: 43, fin: 183, t: "RAISON SOCIALE DES ACHETEURS" }, { x: 235, fin: 260, t: "Codes" }, { x: 307, fin: 340, t: "Garantie" }, { x: 360, fin: 377, t: "Date" }, { x: 391, fin: 510, t: "Encours Disponible Retard>1M" }] },
  sca("ZETA S R O", "000000000", { garantie: 130, encours: 102, disponible: 28, retard: 22 }),
  { t: "19300  PRAHA  /0000006/", p: [{ x: 67, fin: 89, t: "19300" }, { x: 127, fin: 160, t: "PRAHA" }, { x: 278, fin: 314, t: "/0000006/" }] }
];
var st = A.lireSituation(SCA.map(function (l) { return l.t; }), SCA.map(function (l) { return l.p; }));
function ach(n) { return st.acheteurs.filter(function (x) { return x.nom === n; })[0] || {}; }
verifie("situation reconnue : six acheteurs, date", st.reconnu && st.acheteurs.length === 6 && st.date.m === 11 && st.date.a === 2026, [st.acheteurs.length, st.date]);
verifie("colonnes par position : encours nul (40 au disponible)", ach("ALPHA PAPETERIE").garantie === 40 && ach("ALPHA PAPETERIE").encours === 0 && ach("ALPHA PAPETERIE").disponible === 40, ach("ALPHA PAPETERIE"));
verifie("colonnes par position : garantie pleine (40 à l'encours)", ach("BETA BUREAU").encours === 40 && ach("BETA BUREAU").disponible === 0, ach("BETA BUREAU"));
verifie("dépassement et retard", ach("GAMMA DISTRIBUTION").retard === 36 && A.nonGaranti(ach("GAMMA DISTRIBUTION")) === 16, ach("GAMMA DISTRIBUTION"));
verifie("sans ligne, repères de marge ignorés", ach("DELTA SA").sansLigne && ach("DELTA SA").encours === 2 && ach("DELTA SA").retard === 1 && ach("DELTA SA").ville === "69000 LYON", ach("DELTA SA"));
verifie("encours négatif", ach("EPSILON").encours === -3 && ach("EPSILON").disponible === 65 && !ach("EPSILON").aVerifier, ach("EPSILON"));
verifie("pays étranger, code à zéros", ach("ZETA S R O").pays === "République tchèque" && ach("ZETA S R O").siren === "" && ach("ZETA S R O").retard === 22, ach("ZETA S R O"));
verifie("aucune alerte de lecture", !st.alertes.length, st.alertes);
var sy = A.syntheseSituation(st);
verifie("synthèse : encours, non garanti, retards", sy.encours === 407 && sy.nonGaranti === 18 && sy.retard === 59 && sy.enRetard === 3 && sy.depassements === 1, sy);
// Sans positions (scan) : colonnes déduites de la règle disponible = garantie − encours.
var st2 = A.lireSituation(SCA.map(function (l) { return l.t; }));
function ach2(n) { return st2.acheteurs.filter(function (x) { return x.nom === n; })[0] || {}; }
verifie("sans position : six acheteurs", st2.acheteurs.length === 6, st2.acheteurs.length);
verifie("sans position : lecture sûre quand elle est unique", ach2("GAMMA DISTRIBUTION").retard === 36 && !ach2("GAMMA DISTRIBUTION").aVerifier && ach2("ZETA S R O").disponible === 28 && ach2("DELTA SA").encours === 2, [ach2("GAMMA DISTRIBUTION"), ach2("DELTA SA")]);
verifie("sans position : « 40 40 » ambigu signalé, une seule alerte", !!ach2("ALPHA PAPETERIE").aVerifier && !!ach2("BETA BUREAU").aVerifier && st2.alertes.length === 1 && /2 lignes/.test(st2.alertes[0]), st2.alertes);
verifie("document sans situation : non reconnu", !A.lireSituation(texte).reconnu);

console.log(ok + " contrôles réussis, " + ko + " en échec.");
process.exit(ko ? 1 : 0);
