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
// Un montant lu 82,00 pour 92,00 : déduit des soldes, il empêche le « conforme » (banque-14-2) ; confirmé à la main, il ne l'empêche plus.
verifie("solde du relevé retrouvé, un montant lu différent : pas annoncé conforme", parCle.solde && parCle.solde.ok === null && /diffère du montant lu/.test(parCle.solde.texte), parCle.solde);
verifie("solde du relevé conforme", A.controles(lu, lu.lignes.map(function (l) { var x = Object.assign({}, l); delete x.corrige; return x; }))[0].ok === true);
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

// ---------- Soldes illisibles (relevé fictif) ----------
function relSolde(precedent, avoirs, fin) {
  return A.lire(["RELEVES COMPTE COURANT", "Relevé numéro 9 du 30/09/26 Domestique", "SOLDE DU PRECEDENT RELEVE 31/08/26 " + precedent,
    "09/09/26 260909000200 Achat factures 09/09/26 1.000,00 1.500,00",
    "09/09/26 260909000200 Avoirs 09/09/26 " + avoirs].concat(fin || ["09/09/26 260909000200 Virement en votre faveur 09/09/26 1.500,00 200,00DB", "SOLDE DU RELEVE 200,00DB"]));
}
function mvts(l) { return l.lignes.map(function (x) { return x.credit - x.debit; }).join(" "); }
var ATTENDU = "100000 -20000 -150000";
verifie("soldes tous lisibles", mvts(relSolde("500,00", "200,00 1.300,00")) === ATTENDU);
var sp = relSolde("illisible", "200,00 1.300,00");
verifie("solde précédent illisible : la ligne suivante repart du solde lu", mvts(sp) === ATTENDU && !sp.lignes[1].corrige && /solde précédent illisible/.test(sp.lignes[0].aVerifier), sp.lignes);
var s1 = relSolde("500,00", "200,00");
verifie("solde illisible sur une ligne : montant lu, confirmé par la ligne suivante", mvts(s1) === ATTENDU && !s1.lignes.some(function (x) { return x.corrige; }), s1.lignes);
var s2 = relSolde("500,00", "1.300,00");
verifie("montant illisible sur une ligne : écart des soldes", mvts(s2) === ATTENDU && !s2.lignes[1].aVerifier, s2.lignes);
var s3 = relSolde("500,00", "200,00", ["SOLDE DU RELEVE 1.300,00"]);
verifie("solde illisible sur la dernière ligne : confirmé par le solde du relevé", mvts(s3) === "100000 -20000", s3.lignes);
var s4 = relSolde("500,00", "200,00", ["SOLDE DU RELEVE illisible"]);
verifie("un seul montant lu, rien pour trancher : à vérifier", !!s4.lignes[1].aVerifier, s4.lignes);

// Plusieurs soldes illisibles de suite, deux lectures possibles, départ incertain.
function relLibre(precedent, lignes, fin) {
  return A.lire(["RELEVES COMPTE COURANT", "Relevé numéro 9 du 30/09/26 Domestique", "SOLDE DU PRECEDENT RELEVE 31/08/26 " + precedent]
    .concat(lignes.map(function (x) { return "09/09/26 260909000200 " + x[0] + " 09/09/26 " + x[1]; }), ["SOLDE DU RELEVE " + fin]));
}
function ctlSolde(l) { return A.controles(l, l.lignes).filter(function (c) { return c.cle === "solde"; })[0].ok; }
var d1 = relLibre("812,30", [["Achat factures", "2.000,00 2.812,30"], ["Avoirs", "350,00"], ["Commission d'affacturage", "40,00"], ["Virement en votre faveur", "2.500,00 77,70DB"]], "77,70DB");
verifie("deux soldes illisibles de suite : montants lus retrouvés", mvts(d1) === "200000 -35000 -4000 -250000" && !d1.lignes.some(function (x) { return x.aVerifier || x.corrige; }) && ctlSolde(d1) === true, d1.lignes);
var d2 = relLibre("illisible", [["Achat factures", "2.000,00"], ["Avoirs", "350,00 2.462,30"]], "2.462,30");
verifie("solde précédent puis solde illisibles : montants lus, à vérifier", mvts(d2) === "200000 -35000" && d2.lignes.every(function (x) { return x.aVerifier; }), d2.lignes);
var d3 = relLibre("700,00", [["Achat factures", "2.000,00"], ["Avoirs", "350,00 2.350,00"], ["Commission d'affacturage", "40,00 2.310,00"], ["Virement en votre faveur", "2.500,00 190,00DB"]], "190,00DB");
// Décision 43 : la lecture du sens habituel est proposée, mais la ligne reste à vérifier et le solde n'est pas dit conforme.
verifie("deux lectures possibles : celle du sens habituel, à vérifier", mvts(d3) === "200000 -35000 -4000 -250000" && /plusieurs lectures/.test(d3.lignes[0].aVerifier) && ctlSolde(d3) === null, d3.lignes);
// Départ 1.000,00 ; « 50,00 » seul, puis 25,00 et solde 1.075,00 : avoir annulé au crédit (1.050,00 + 25,00) seulement, lecture unique.
var d5 = relLibre("1.000,00", [["Avoirs", "50,00"], ["Achat factures", "25,00 1.075,00"]], "1.075,00");
verifie("une seule lecture possible, sens inhabituel : retenue sans mention", mvts(d5) === "5000 2500" && !d5.lignes[0].aVerifier, d5.lignes);
// Plus de six montants seuls à la suite : tout n'est pas essayé, chaque ligne est à vérifier.
var d6 = relLibre("1.000,00", [1, 2, 3, 4, 5, 6, 7].map(function (n) { return ["Avoirs", n + ",00"]; }).concat([["Achat factures", "28,00 1.000,00"]]), "1.000,00");
verifie("suite trop longue pour prouver une lecture unique : à vérifier", mvts(d6) === "-100 -200 -300 -400 -500 -600 -700 2800" && d6.lignes.slice(0, 7).every(function (x) { return /trop de lignes/.test(x.aVerifier); }) && ctlSolde(d6) === null, d6.lignes);
// Situation sans positions (banque-5-5) : « 163 162 » se lit garantie et encours (disponible arrondi à zéro), ou encours et retard.
var am = A.lireSituation(["SITUATION COMPTES ACHETEURS  Pays: FRANCE  Devise : EUR  SCA", "GAMMA SA  123456789  10000  163  162"]).acheteurs[0];
verifie("garantie et encours presque égaux : à vérifier", am.encours === 163 && am.retard === 162 && /3 lectures possibles/.test(am.aVerifier), am);
var d4 = relLibre("812,30", [["Achat factures", "2.000,00 2.812,30"], ["Avoirs", "355,00"], ["Commission d'affacturage", "40,00"], ["Virement en votre faveur", "2.500,00 77,70DB"]], "77,70DB");
verifie("montant mal lu, aucune lecture possible : ligne suivante à vérifier, jamais conforme", d4.lignes[3].debit === 250000 && !!d4.lignes[3].aVerifier && ctlSolde(d4) !== true, d4.lignes);
verifie("solde retrouvé avec une ligne à vérifier : pas annoncé conforme", ctlSolde({ precedent: 0, final: 100, lignes: [{ libelle: "x", credit: 100, debit: 0, aVerifier: "y" }] }) === null);

// Ligne sans montant ni solde : l'écart des soldes de la ligne suivante la couvre aussi.
var t1 = relLibre("1.000,00", [["Achat factures", "5.000,00 6.000,00"], ["Commission d'affacturage", ""], ["TVA sur Achat", "5.952,00"], ["Virement en votre faveur", "4.000,00 1.952,00"]], "1.952,00");
verifie("ligne illisible : la suivante, déduite des soldes, est à vérifier aussi", !!t1.lignes[1].aVerifier && !!t1.lignes[2].aVerifier && !t1.lignes[3].aVerifier && t1.lignes[3].debit === 400000, t1.lignes);
var t2 = relLibre("1.000,00", [["Achat factures", "5.000,00 6.000,00"], ["Commission d'affacturage", ""], ["TVA sur Achat", "8,00 5.952,00"], ["Virement en votre faveur", "4.000,00 1.952,00"]], "1.952,00");
verifie("ligne illisible, puis montant et solde lus : montant lu, à vérifier", t2.lignes[2].debit === 800 && !!t2.lignes[2].aVerifier && !t2.lignes[3].aVerifier, t2.lignes);
var t3 = relLibre("100,00", [["Avoirs", "30,00"], ["Opération diverse", "20,00 50,00"]], "50,00");
verifie("plusieurs lectures : la ligne dont le sens en dépend est à vérifier aussi", !!t3.lignes[0].aVerifier && !!t3.lignes[1].aVerifier, t3.lignes);

// ---------- Relevé d'un autre compte : soldes non lus ----------
function relReserve(n, date, lignes) {
  return A.relevesComptes(["RESERVE U.  Pays : FRANCE  Devise : EUR  REU", "Relevé numéro " + n + " du " + date + " Domestique"].concat(lignes))[0];
}
var R9 = ["09/09/26 260909000200 Virement 09/09/26 700,00 2.200,00", "20/09/26 260920000200 Virement 20/09/26 300,00 2.500,00", "30/09/26 SOLDE DU RELEVE 2.500,00"];
var R8 = ["31/07/26 SOLDE DU PRECEDENT RELEVE 1.000,00", "09/08/26 260809000200 Virement 09/08/26 500,00 1.500,00"];
var r9 = relReserve(9, "30/09/26", ["31/08/26 SOLDE DU PRECEDENT RELEVE"].concat(R9)), r9lu = relReserve(9, "30/09/26", ["31/08/26 SOLDE DU PRECEDENT RELEVE 1.500,00"].concat(R9));
var r8 = relReserve(8, "31/08/26", R8.concat("31/08/26 SOLDE DU RELEVE")), r8lu = relReserve(8, "31/08/26", R8.concat("31/08/26 SOLDE DU RELEVE 1.500,00"));
function ctlDe(b, avant, cle) { return A.controlesCompte(b, avant).filter(function (c) { return c.cle === cle; })[0]; }
verifie("réserve sans solde précédent : ligne à vérifier, solde non contrôlé", /sens inconnu/.test(r9.lignes[0].aVerifier) && ctlDe(r9, null, "solde").ok === null && /solde précédent n'est pas lu.*Une ligne est à vérifier/.test(ctlDe(r9, null, "solde").texte), r9);
verifie("suite des relevés : deux soldes non lus, pas conforme", ctlDe(r9, r8, "suite").ok === null && /ne sont pas lus/.test(ctlDe(r9, r8, "suite").texte), ctlDe(r9, r8, "suite"));
verifie("suite des relevés : un solde non lu, ni conforme ni écart, aucun 0,00", [ctlDe(r9lu, r8, "suite"), ctlDe(r9, r8lu, "suite")].every(function (c) { return c.ok === null && !/0,00/.test(c.texte) && /n'est pas lu/.test(c.texte); }));
verifie("suite des relevés : soldes lus", ctlDe(r9lu, r8lu, "suite").ok === true && ctlDe(r9lu, r8lu, "solde").ok === true);
var r7 = relReserve(7, "31/08/26", R8.concat("31/08/26 SOLDE DU RELEVE"));
verifie("suite des relevés : numéros non consécutifs, écart même sans solde lu", ctlDe(r9, r7, "suite").ok === false);

// Compte courant : un seul des deux soldes lu, le contrôle reste affiché, en attente, avec son motif.
function ccvSoldes(avant, fin) {
  var l = A.lire(["RELEVES COMPTE COURANT Pays : FRANCE Devise: EUR ccv", "Relevé numéro 9 du 30/09/26 Domestique", "31/08/26 SOLDE DU PRECEDENT RELEVE" + avant,
    "10/09/26 260910000001 Achat factures 10/09/26 20.000,00 20.150,00", "10/09/26 260910000001 Commission d'affacturage 10/09/26 101,35 20.048,65",
    "10/09/26 260910000001 TVA sur Achat 10/09/26 20,27 20.028,38", "10/09/26 260910000001 Virement en votre faveur 10/09/26 20.100,00 71,62DB", "30/09/26 SOLDE DU RELEVE" + fin]);
  return { lu: l, c: A.controles(l, l.lignes).filter(function (c) { return c.cle === "solde"; })[0] };
}
var sansAvant = ccvSoldes("", " 71,62DB"), sansFin = ccvSoldes(" 150,00", ""), avecTout = ccvSoldes(" 150,00", " 71,62DB");
verifie("compte courant sans solde précédent : contrôle en attente", sansAvant.c && sansAvant.c.ok === null && sansAvant.c.attente && /le solde précédent n'est pas lu/.test(sansAvant.c.texte), sansAvant);
verifie("compte courant sans solde du relevé : contrôle en attente", sansFin.c && sansFin.c.ok === null && sansFin.c.attente && /le solde du relevé n'est pas lu/.test(sansFin.c.texte), sansFin);
verifie("compte courant, deux soldes lus : conforme", avecTout.c && avecTout.c.ok === true, avecTout);
verifie("sans ligne de compte courant, pas de contrôle du solde", A.controles({ precedent: null, final: null }, []).length === 0);

// ---------- Montant négatif, ou débit et crédit sur une même ligne ----------
function deuxLignes(debit, credit) {
  return A.ecritures([{ date: { j: 9, m: 9, a: 2026 }, piece: "P1", libelle: "Achat factures", code: "caf", debit: 0, credit: 100000 },
    { date: { j: 9, m: 9, a: 2026 }, piece: "P1", libelle: "Commission d'affacturage", code: "frais", debit: debit, credit: credit }]);
}
function d627(liste) { return A.exportX3(liste, {}).texte.split("\r\n").filter(function (l) { return /^D;.*;627820;/.test(l); }).map(function (l) { return l.split(";").slice(9, 11).join(" "); }).join(" | "); }
var en = deuxLignes(-1250, 0);
verifie("débit négatif passé au crédit", en[1].debit === null && en[1].credit === 1250 && en[2].debit === 101250, en);
verifie("X3 : débit négatif, montant positif de sens inverse", d627(en) === "-1 12.50" && d627([{ date: "09/09/2026", piece: "P1", compte: "627820", libelle: "x", debit: -1250, credit: null, debut: true }]) === "-1 12.50", d627(en));
var ed = deuxLignes(10000, 3000), sd = 0;
A.exportX3(ed, {}).texte.split("\r\n").forEach(function (l) { var f = l.split(";"); if (f[0] === "D") sd += Math.round(parseFloat(f[10]) * 100) * +f[9]; });
verifie("X3 : débit et crédit d'une même ligne, deux lignes et pièce équilibrée", d627(ed) === "1 100.00 | -1 30.00" && sd === 0, [d627(ed), sd]);

// ---------- Plusieurs documents dans un même fichier (banque-10-3 à 10-5) ----------
function ccvDe(n, avant, fin, zone, lignes) {
  return ["RELEVES COMPTE COURANT  Pays : FRANCE  Devise : EUR  CCV", "Relevé numéro " + n + " du " + fin[0] + " " + zone, "30/09/26 SOLDE DU PRECEDENT RELEVE " + avant].concat(lignes, fin[0] + " SOLDE DU RELEVE " + fin[1]);
}
var c6 = ccvDe(6, "0,00", ["31/10/26", "5.000,00"], "Domestique", ["10/10/26 261010000001 Achat factures 10/10/26 50.000,00 50.000,00", "10/10/26 261010000001 Virement en votre faveur 10/10/26 45.000,00 5.000,00"]);
var c7 = ccvDe(7, "5.000,00", ["30/11/26", "10.000,00"], "Domestique", ["10/11/26 261110000001 Achat factures 10/11/26 30.000,00 35.000,00", "10/11/26 261110000001 Virement en votre faveur 10/11/26 25.000,00 10.000,00"]);
var c6eur = c6.slice(); c6eur[1] += "  Equivalent EUR de tous les comptes";
var deuxCcv = A.lire(c6.concat(c7));
verifie("deux relevés du compte courant : le premier repris, le second annoncé", deuxCcv.numero === 6 && deuxCcv.lignes.length === 2 && deuxCcv.alertes.length === 1 && /2 relevés.*n° 6 du 31\/10\/2026.*Non repris : n° 7 du 30\/11\/2026.*2 lignes/.test(deuxCcv.alertes[0]), deuxCcv.alertes);
verifie("compte courant seul, ou suivi de sa copie en EUR : aucune annonce", !A.lire(c6).alertes.length && !A.lire(c6.concat(c6eur)).alertes.length && !A.lire(c6.concat(CAF)).alertes.length && !A.lire(CAF.concat(c6)).alertes.length);
verifie("compte courant coupé : fin non lue", A.lire(c6).finLue === true && A.lire(c6.slice(0, 4)).finLue === false);

function scaDu(date, l) { return ["Le " + date, "SITUATION COMPTES ACHETEURS  Pays: FRANCE  Devise : EUR  SCA", "RAISON SOCIALE DES ACHETEURS  Codes  Garantie  Date  Encours Disponible Retard>1M"].concat(l); }
var nov = scaDu("30/11/26", ["ALPHA SA  111111118  00012  100  60  40", "BETA SARL  222222226  00012  50  80  20"]), dec = scaDu("31/12/26", ["ALPHA SA  111111118  00012  100  30  70", "BETA SARL  222222226  00012  50  40  10"]);
var sits = A.lireSituations(nov.concat(dec));
verifie("situations de deux mois dans un fichier : une par date", sits.length === 2 && A.syntheseSituation(sits[0]).encours === 140 && A.syntheseSituation(sits[1]).encours === 70 && sits[1].date.m === 12, sits);
verifie("même date sur chaque page, pied de page daté : une seule situation", A.lireSituations(nov.concat("Edité le 02/12/26", scaDu("30/11/26", ["GAMMA  333333334  00012  10  4  6"]), "Edité le 02/12/26", nov.slice(1, 3), "DELTA  444444442  00012  10  4  6")).length === 1);
verifie("titre avant la date : une situation par date", A.lireSituations([nov[1], nov[0]].concat(nov.slice(2), dec[1], dec[0], dec.slice(2))).map(function (x) { return x.acheteurs.length; }).join() === "2,2");

function foaDe(n, ht, tva, ttc) { return ["FACTURE OPERATIONS AFFACTURAGE  Produit : Domestique  Devise :  EUR  FOA", "Facture N.  " + n + "  Date Facture  30/11/2026  Date d'échéance  30/11/2026",
  "10/11/26  2026111000000001  FQC  Commission d'affacturage  " + ht, "Montant total HT :  " + ht, "Montant total TVA :  " + tva, "Montant total TTC :  " + ttc]; }
var f1 = foaDe("FC261100000001", "100,00", "20,00", "120,00"), f2 = foaDe("FC261100000002", "50,00", "10,00", "60,00");
var fs = A.lireFactures(f1.concat(f2)), fc = A.lireFactures(c7.concat(f1, CAF));
verifie("deux factures dans un fichier", fs.length === 2 && fs[0].totalHt === 10000 && fs[1].totalHt === 5000 && fs[1].totalTva === 1000 && !fs[0].alertes.length && !fs[1].alertes.length, fs);
verifie("facture après le compte courant et avant un autre relevé", fc.length === 1 && fc[0].numero === "FC261100000001" && fc[0].lignes.length === 1 && !fc[0].alertes.length, fc);
verifie("facture sur deux pages : une seule", A.lireFactures(f1.slice(0, 2).concat(f1)).length === 1 && A.lireFactures(FOA).length === 1 && !A.lireFactures(c6.concat(CAF)).length);

// Relevé coupé par une page non lue (page 3 absente) : la ligne qui suit garde son montant lu.
var coupeL = ["RELEVES COMPTE COURANT  Pays : FRANCE  Devise :  EUR  CCV", "Relevé numéro 7 du 30/11/26 Domestique",
  "31/10/26  SOLDE DU PRECEDENT RELEVE  0,00",
  "10/11/26  261110000001  Achat factures  10/11/26  100.000,00  100.000,00",
  "10/11/26  261110000001  Virement Fonds De Garantie S/Achat  10/11/26  10.000,00  90.000,00",
  "10/11/26  261110000001  Virement Réserve URSSAF sur Achat  10/11/26  8.000,00  82.000,00",
  "30/11/26  261130000001  Forfait comptes acheteurs  30/11/26  15,00  1.763,00",
  "30/11/26  261130000001  TVA sur Comm. Prestation de Service  30/11/26  3,00  1.760,00",
  "30/11/26  SOLDE DU RELEVE  1.760,00"];
var pagesL = [2, 2, 2, 2, 2, 2, 4, 4, 4], ctlSolde = function (x, plus) { return A.controles(x, x.lignes.concat(plus || [])).filter(function (c) { return c.cle === "solde"; })[0]; };
var cp = A.lire(coupeL, pagesL), manque3 = [18500, 3700, 8000000].map(function (m) { return { date: { j: 10, m: 11, a: 2026 }, piece: "261110000001", libelle: "x", code: "frais", debit: m, credit: 0 }; });
verifie("page non lue : montant lu gardé, écart au solde", cp.lignes[3].debit === 1500 && !cp.lignes[3].aVerifier && cp.lignes[4].debit === 300 && /80.222,00/.test(ctlSolde(cp).texte) && ctlSolde(cp).ok === false, cp.lignes);
verifie("page non lue : solde retrouvé avec les lignes ajoutées", ctlSolde(cp, manque3).ok === true);
verifie("aucune page manquante : montant des soldes, comme avant", A.lire(coupeL, [2, 2, 2, 2, 2, 2, 3, 3, 3]).lignes[3].debit === 8023700 && A.lire(coupeL).lignes[3].debit === 8023700);
var coupeS = coupeL.slice(); coupeS[6] = coupeS[6].replace("15,00  1.763,00", "1.763,00");
verifie("page non lue : montant illisible, jamais l'écart des soldes", A.lire(coupeS, pagesL).lignes[3].debit !== 8023700 && !!A.lire(coupeS, pagesL).lignes[3].aVerifier, A.lire(coupeS, pagesL).lignes[3]);
verifie("page non lue avant la première ligne", A.lire(coupeL, [1, 1, 1, 3, 3, 3, 3, 3, 3]).lignes[0].credit === 10000000);
var autreL = ["RESERVE U.  Pays : FRANCE  Devise :  EUR  REU"].concat(coupeL.slice(1).map(function (t) { return t.replace("Forfait comptes acheteurs", "Virement recu"); }));
var au = A.relevesComptes(autreL, pagesL)[0];
verifie("page non lue dans un autre compte : montant lu, à vérifier", au.lignes[3].debit === 1500 && /page non lue/.test(au.lignes[3].aVerifier) && A.controlesCompte(au)[0].ok === false, au);
// Page absente du PDF (rien n'est dit « non lu ») : l'écart des soldes couvre la page, l'alerte le signale.
var absL = ["RESERVE U.  Pays : FRANCE  Devise :  EUR  REU", "Relevé numéro 7 du 30/11/26 Domestique", "31/10/26  SOLDE DU PRECEDENT RELEVE  10.000,00",
  "10/11/26  261110000001  Virement réserve  10/11/26  8.000,00  18.000,00", "15/11/26  261115000001  Virement réserve  15/11/26  3.000,00  21.000,00",
  "20/11/26  261120000001  Virement réserve  20/11/26  2.000,00  23.000,00", "25/11/26  261125000001  Virement réserve  25/11/26  1.000,00  24.000,00", "30/11/26  SOLDE DU RELEVE  24.000,00"];
var abE = A.relevesComptes(absL)[0], abA = A.relevesComptes(absL.filter(function (t) { return !/^15/.test(t); }))[0];
verifie("page absente dans un autre compte : montant lu gardé en « lu », alerte", abA.lignes[1].credit === 500000 && abA.lignes[1].corrige === 200000 && abA.alertes.length === 1 && /1 montant lu .*tableau 06.*une page ou des lignes manquent.*20\/11/.test(abA.alertes[0]), abA);
verifie("autre compte entier : aucune alerte", abE.lignes.length === 4 && !abE.alertes.length && A.alerteCorriges(abE.lignes, "06") === null, abE);
// Solde mal lu au milieu du relevé (banque-13-1) : les montants lus relient le solde d'avant au solde d'après.
function relScan(soldes, titre) {
  return ["RELEVES COMPTE COURANT  Pays : FRANCE  Devise :  EUR  CCV", "Relevé numéro 7 du 30/11/26 Domestique", "31/10/26  SOLDE DU PRECEDENT RELEVE  0,00"].concat(
    [["Achat factures", "100.000,00"], ["Virement Fonds De Garantie S/Achat", "10.000,00"], ["Virement Réserve URSSAF sur Achat", "8.000,00"], ["Commission d'affacturage", "185,00"], ["TVA sur Achat", "37,00"], ["Virement en votre faveur", "80.000,00"]]
      .map(function (x, i) { return "10/11/26  261110000001  " + x[0] + "  10/11/26  " + x[1] + "  " + soldes[i]; }), "30/11/26  SOLDE DU RELEVE  1.778,00");
}
var SOLDES = ["100.000,00", "90.000,00", "82.000,00", "81.815,00", "81.778,00", "1.778,00"], JUSTE = "10000000 -1000000 -800000 -18500 -3700 -8000000";
function scanAvec(o) { return A.lire(relScan(SOLDES.map(function (s, i) { return o[i] || s; }))); }
verifie("soldes bien lus : aucune alerte", mvts(scanAvec({})) === JUSTE && !scanAvec({}).alertes.length);
[["96.000,00 au lieu de 90.000,00", { 1: "96.000,00" }, 1], ["81.315,00 au lieu de 81.815,00 (sens de la TVA)", { 3: "81.315,00" }, 1], ["deux soldes de suite", { 1: "96.000,00", 2: "62.000,00" }, 2], ["dernière ligne, solde du relevé juste", { 5: "7.778,00" }, 1], ["première ligne", { 0: "160.000,00" }, 1]].forEach(function (c) {
  var x = scanAvec(c[1]);
  verifie("solde mal lu, " + c[0] + " : montants lus gardés et signalés", mvts(x) === JUSTE && !x.lignes.some(function (l) { return l.corrige || l.aVerifier; }) && x.alertes.length === 1 && (c[2] === 1 ? /^Un solde mal lu \(ligne du 10\/11\)/ : /^2 soldes mal lus/).test(x.alertes[0]) && ctlSolde(x).ok === true, [mvts(x), x.alertes]);
});
var malMontant = A.lire(relScan(SOLDES).map(function (t) { return t.replace("8.000,00  82", "3.000,00  82"); }));
verifie("montant mal lu, soldes justes : montant des soldes, comme avant", mvts(malMontant) === JUSTE && malMontant.lignes[2].corrige === 300000 && !malMontant.alertes.length, malMontant);
verifie("page absente du compte courant : jamais prise pour un solde mal lu", A.lire(coupeL).lignes[3].corrige === 1500 && !A.lire(coupeL).alertes.length);
var scanR = A.relevesComptes(absL.map(function (t) { return t.replace("21.000,00", "21.500,00"); }))[0];
verifie("solde mal lu dans un autre compte : montants lus gardés", mvts(scanR) === "800000 300000 200000 100000" && scanR.alertes.length === 1 && /^Un solde mal lu/.test(scanR.alertes[0]), scanR);
// Soldes justes, ajustement et régularisation lus au même mauvais montant (banque-14-1) : l'écart des soldes est gardé.
function relBalance(suite, o) {
  var l = [["Achat factures", "100.000,00", "100.000,00"], ["Ajustement Positif de Balance", "800,00", "100.800,00"]].concat(suite
    ? [["Regularisation de Balance", "800,00", "100.000,00"], ["Virement en votre faveur", "99.342,00", "658,00"]]
    : [["Virement Fonds De Garantie S/Achat", "10.000,00", "90.800,00"], ["Virement Réserve URSSAF sur Achat", "8.000,00", "82.800,00"], ["Commission d'affacturage", "185,00", "82.615,00"], ["TVA sur Achat", "37,00", "82.578,00"],
      ["Regularisation de Balance", "800,00", "81.778,00"], ["Regularisation de Lettrage", "120,00", "81.658,00"], ["Virement en votre faveur", "81.000,00", "658,00"]]);
  l.forEach(function (x, i) { if (o[i]) { x[1] = o[i][0] || x[1]; x[2] = o[i][1] || x[2]; } });
  return A.lire(["RELEVES COMPTE COURANT  Pays : FRANCE  Devise :  EUR  CCV", "Relevé numéro 7 du 30/11/26 Domestique", "31/10/26  SOLDE DU PRECEDENT RELEVE  " + (o.precedent || "0,00")]
    .concat(l.map(function (x) { return "10/11/26  261110000001  " + x[0] + "  10/11/26  " + x[1] + "  " + x[2]; }), "30/11/26  SOLDE DU RELEVE  658,00"));
}
[[false, { 1: ["300,00"], 6: ["300,00"] }], [true, { 1: ["300,00"], 2: ["300,00"] }]].forEach(function (c) {
  var x = relBalance(c[0], c[1]);
  verifie("ajustement et régularisation mal lus, soldes justes" + (c[0] ? ", lignes qui se suivent" : "") + " : montants des soldes, pas conforme", mvts(x) === mvts(relBalance(c[0], {})) && x.lignes.filter(function (l) { return l.corrige === 30000; }).length === 2 && !x.alertes.length && ctlSolde(x).ok === null, [mvts(x), x.alertes]);
});
var resB = A.relevesComptes(["RESERVE U.  Pays : FRANCE  Devise :  EUR  REU", "Relevé numéro 7 du 30/11/26 Domestique", "31/10/26  SOLDE DU PRECEDENT RELEVE  10.000,00"].concat(
  [["Virement réserve", "8.000,00  18.000,00"], ["Encaissement", "3.000,00  23.000,00"], ["Virement compte dédié", "3.000,00  18.000,00"], ["Virement réserve", "3.200,00  21.200,00"]].map(function (x) { return "10/11/26  261110000001  " + x[0] + "  10/11/26  " + x[1]; }), "30/11/26  SOLDE DU RELEVE  21.200,00"))[0];
verifie("réserve, deux montants mal lus qui s'annulent : montants des soldes, pas conforme", mvts(resB) === "800000 500000 -500000 320000" && A.controlesCompte(resB)[0].ok === null, resB);
// Montants déduits de soldes mal lus (banque-14-2) : l'accord du solde ne les confirme pas.
var b2a = relBalance(false, { 2: [null, "96.800,00"], 3: ["3.000,00"] }), b2b = relBalance(false, { precedent: "600,00" });
verifie("solde mal lu à côté d'un montant mal lu : pas conforme, alerte sur les soldes", ctlSolde(b2a).ok === null && /2 montants/.test(ctlSolde(b2a).texte) && /un solde est mal lu/.test(A.alerteCorriges(b2a.lignes, "03")), [ctlSolde(b2a), b2a.lignes]);
verifie("solde précédent mal lu : pas conforme", b2b.lignes[0].corrige === 10000000 && ctlSolde(b2b).ok === null, b2b.lignes);
// Montant remis à la main, solde précédent mal lu (banque-15-1) : le texte de l'écart cite aussi les soldes.
b2b.lignes[0].credit = 10000000; delete b2b.lignes[0].corrige; delete b2b.lignes[0].aVerifier;
verifie("lignes justes, solde précédent mal lu : l'écart cite les soldes", ctlSolde(b2b).ok === false && /Écart de 600,00 €.*une ligne manque.*solde précédent ou le solde du relevé est mal lu/.test(ctlSolde(b2b).texte), ctlSolde(b2b));
verifie("mêmes relevés bien lus : conforme", ctlSolde(relBalance(false, {})).ok === true && ctlSolde(relBalance(true, {})).ok === true);
verifie("compte d'attente : renvoi au tableau 03", /tableau 03/.test(A.lire(coupeL.map(function (t) { return t.replace("Forfait comptes acheteurs", "Prelevement divers"); })).alertes[0]));
var ean = A.ecritures(manque3.concat([{ date: { j: 10, m: 11, a: 2025 }, piece: "x", libelle: "y", code: "frais", debit: 100, credit: 0 }]), {});
verifie("même jour de deux années : deux écritures", ean.filter(function (e) { return e.debut; }).length === 2);

// Situations de même date dans plusieurs documents.
function sitDe(doc, liste) { return { doc: doc, date: { j: 30, m: 11, a: 2026 }, alertes: [], acheteurs: liste.map(function (x) { return { pays: x[0], nom: x[1], code: "1", garantie: x[2], encours: x[3], disponible: x[2] - x[3], retard: 0 }; }) }; }
var sF = function (d) { return sitDe(d, [["France", "ALPHA", 100, 30], ["France", "BETA", 50, 40]]); }, a1 = A.ajouteSituation([], sF("f")), a2 = A.ajouteSituation(a1.situations, sitDe("a", [["Allemagne", "GAMMA", 200, 90]]));
var pd = A.situationsParDate(a2.situations), sy = A.syntheseSituation(pd[0]);
verifie("un PDF par pays : situations réunies", pd.length === 1 && sy.acheteurs === 3 && sy.encours === 160 && sy.garantie === 350 && !a2.remplacees.length, sy);
verifie("réunir ne modifie pas les documents", a2.situations[0].acheteurs.length === 2 && A.situationsParDate(a2.situations)[0].acheteurs.length === 3);
var a3 = A.ajouteSituation(a2.situations, sF("f2"));
verifie("même situation redéposée : remplacée, sans doublon ni message", A.situationsParDate(a3.situations)[0].acheteurs.length === 3 && !a3.remplacees.length);
var a4 = A.ajouteSituation(a3.situations, sitDe("f3", [["France", "ALPHA", 100, 35]]));
verifie("même pays, acheteur absent : remplacement annoncé", A.situationsParDate(a4.situations)[0].acheteurs.length === 2 && a4.remplacees.length === 1 && a4.remplacees[0].doc === "f2" && a4.remplacees[0].noms.join() === "BETA", a4.remplacees);

console.log(ok + " contrôles réussis, " + ko + " en échec.");
process.exit(ko ? 1 : 0);
