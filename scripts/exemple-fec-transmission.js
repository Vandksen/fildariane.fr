// FEC fictifs pour « Valorisation et transmission » : trois exercices de MIRABELLE ENTREPRISE (provisions, compte courant, à-nouveaux,
// écritures de clôture) et le bilan d'une holding. Sert à scripts/controle-transmission.js.
// fec(annee, { sansCloture, ecart }) : { nom, texte } ; ATTENDUS : rubriques recalculées à la main, en euros.
"use strict";
var TITRES = "JournalCode|JournalLib|EcritureNum|EcritureDate|CompteNum|CompteLib|CompAuxNum|CompAuxLib|PieceRef|PieceDate|EcritureLib|Debit|Credit|EcritureLet|DateLet|ValidDate|Montantdevise|Idevise";
var NOMS = { 101000: "Capital", 106800: "Réserves", 120000: "Résultat de l'exercice", 151500: "Provisions pour risques", 164000: "Emprunt", 215400: "Matériel", 261000: "Titres MIRABELLE ENTREPRISE", 281540: "Amortissements du matériel", 401000: "Fournisseurs", 411000: "Clients", 444000: "Impôt sur les bénéfices", 451000: "Compte courant GLYCINE SERVICES", 455000: "Compte courant MARCHAL", 512000: "Banque", 607000: "Achats", 635000: "Impôts et taxes", 641000: "Salaires", 645000: "Charges sociales", 661000: "Intérêts", 681100: "Dotations aux amortissements", 681500: "Dotations aux provisions", 695000: "Impôt sur les bénéfices", 706000: "Prestations", 771000: "Produit exceptionnel", 781500: "Reprises de provisions" };
// Montants signés : débit positif.
var EX = {
  2024: { an: { 101000: -50000, 106800: -20000, 164000: -60000, 215400: 100000, 281540: -30000, 151500: -10000, 512000: 70000 }, op: [
    { 411000: 300000, 706000: -300000 }, { 607000: 100000, 401000: -100000 }, { 641000: 80000, 645000: 30000, 512000: -110000 }, { 635000: 5000, 512000: -5000 }, { 681100: 10000, 281540: -10000 },
    { 681500: 4000, 151500: -4000 }, { 661000: 2000, 164000: 10000, 512000: -12000 }, { 695000: 15000, 444000: -15000 }, { 512000: 25000, 455000: -25000 }, { 512000: 280000, 411000: -280000 }, { 401000: 90000, 512000: -90000 }] },
  2025: { op: [
    { 120000: 54000, 106800: -54000 }, { 411000: 360000, 706000: -360000 }, { 607000: 120000, 401000: -120000 }, { 641000: 88000, 645000: 32000, 512000: -120000 }, { 635000: 6000, 512000: -6000 }, { 681100: 12000, 281540: -12000 },
    { 151500: 4000, 781500: -4000 }, { 661000: 1500, 164000: 10000, 512000: -11500 }, { 512000: 1000, 771000: -1000 }, { 695000: 25000, 444000: -25000 }, { 455000: 5000, 444000: 15000, 512000: -20000 }, { 512000: 360000, 411000: -360000 }, { 401000: 115000, 512000: -115000 }] },
  2026: { op: [
    { 120000: 80500, 106800: -80500 }, { 411000: 330000, 706000: -330000 }, { 607000: 110000, 401000: -110000 }, { 641000: 92000, 645000: 33000, 512000: -125000 }, { 635000: 6000, 512000: -6000 }, { 681100: 12000, 281540: -12000 },
    { 681500: 8000, 151500: -8000 }, { 661000: 1000, 164000: 10000, 512000: -11000 }, { 695000: 17000, 444000: -17000 }, { 444000: 25000, 512000: -25000 }, { 451000: 30000, 512000: -30000 }, { 512000: 325000, 411000: -325000 }, { 401000: 112000, 512000: -112000 }] }
};
// 2024 : EBE = 300 000 − 100 000 − 5 000 − 110 000 ; REX = EBE − 10 000 − 4 000 ; dettes = 50 000 + 10 000 + 15 000 + 25 000.
// 2025 : REX = 114 000 − 12 000 + 4 000 (reprise). 2026 : actif circulant = 262 500 + 25 000 + 30 000 (compte 451 débiteur).
var ATTENDUS = {
  2024: { ca: 300000, personnel: 110000, ebe: 85000, rex: 71000, rf: -2000, rexc: 0, is: 15000, resultat: 54000, cp: 124000, treso: 158000, ac: 178000, dettes: 100000, dettesFin: 75000, provisions: 14000, aib: 100000 },
  2025: { ca: 360000, personnel: 120000, ebe: 114000, rex: 106000, rf: -1500, rexc: 1000, is: 25000, resultat: 80500, cp: 204500, treso: 246500, ac: 266500, dettes: 100000, dettesFin: 60000, provisions: 10000, aib: 100000 },
  2026: { ca: 330000, personnel: 125000, ebe: 89000, rex: 69000, rf: -1000, rexc: 0, is: 17000, resultat: 51000, cp: 255500, treso: 262500, ac: 317500, dettes: 80000, dettesFin: 50000, provisions: 18000, aib: 100000 }
};
function soldes(l) { var s = {}; l.forEach(function (e) { Object.keys(e).forEach(function (c) { s[c] = (s[c] || 0) + e[c]; }); }); return s; }
function ouverture(a) {
  if (EX[a].an) return EX[a].an;
  var s = soldes([ouverture(a - 1)].concat(EX[a - 1].op)), r = 0, n = {};
  Object.keys(s).forEach(function (c) { if (/^[67]/.test(c)) r += s[c]; else if (s[c]) n[c] = s[c]; });
  n[120000] = r;
  return n;
}
function ecrit(siren, annee, ecritures) {
  var l = [TITRES.split("|").join("\t")];
  ecritures.forEach(function (e, k) {
    Object.keys(e.l).forEach(function (c) {
      var m = e.l[c], d = function (x) { return x.toFixed(2).replace(".", ","); };
      l.push([e.j, e.j === "AN" ? "À-nouveaux" : "Opérations", k + 1, e.date, c, NOMS[c], "", "", "P" + (k + 1), e.date, e.lib, d(Math.max(0, m)), d(Math.max(0, -m)), "", "", e.date, "", ""].join("\t"));
    });
  });
  return { nom: siren + "FEC" + annee + "1231.txt", texte: l.join("\r\n") };
}
function fec(a, o) {
  o = o || {};
  var an = ouverture(a), e = [{ j: "AN", date: a + "0101", lib: "À-nouveaux", l: an }], clo = {}, r = 0;
  EX[a].op.forEach(function (x, i) { e.push({ j: "OD", date: a + ("0" + (i % 11 + 1)).slice(-2) + "15", lib: "Opération " + (i + 1), l: x }); });
  if (o.ecart) e.push({ j: "OD", date: a + "1130", lib: "Écriture incomplète", l: { 607000: o.ecart } });
  // Écriture de clôture : elle solde les classes 6 et 7 par le compte 120.
  var s = soldes(EX[a].op);
  Object.keys(s).forEach(function (c) { if (/^[67]/.test(c)) { clo[c] = -s[c]; r += s[c]; } });
  clo[120000] = r;
  if (!o.sansCloture) e.push({ j: "OD", date: a + "1231", lib: "Détermination du résultat", l: clo });
  return ecrit("900000001", a, e);
}
// Holding : titres de 200 000 au cadre 02, compte courant débiteur de 40 000, banque de 15 000 ; emprunt, compte courant créditeur, provisions.
function holding() { return ecrit("900000019", 2026, [{ j: "AN", date: "20260101", lib: "À-nouveaux", l: { 101000: -170000, 261000: 200000, 451000: 40000, 512000: 15000, 164000: -50000, 455000: -30000, 151500: -5000 } }]); }
module.exports = { fec: fec, holding: holding, ATTENDUS: ATTENDUS };
