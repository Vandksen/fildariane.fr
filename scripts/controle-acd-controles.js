// Contrôles d'une sauvegarde ACDCompta (acd-controles.js), sur le dossier fictif de scripts/exemple-cds.js.
// Pour chaque contrôle : rien sur le dossier sain, et l'anomalie posée seule est trouvée, au bon montant.
// À lancer depuis la racine du dépôt : node scripts/controle-acd-controles.js
"use strict";
var A = require("../acd-moteur.js"), C = require("../acd-controles.js"), fabrique = require("./exemple-cds.js");
var echecs = 0;
function verifie(nom, obtenu, attendu) {
  var bon = obtenu === attendu;
  if (!bon) echecs++;
  console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : obtenu " + JSON.stringify(obtenu) + ", attendu " + JSON.stringify(attendu)));
}
function lit(anomalies) { return A.lire(fabrique(anomalies)); }
function un(s, k, cle) { return C.analyser(s, k).filter(function (c) { return c.cle === cle; })[0]; }
function dit(c) { return c.statut + " " + c.points.map(function (p) { return p.montant || 0; }).join(","); }
// Une piste se vérifie : la dernière ligne « = » égale les lignes qui précèdent, et le montant affiché.
function pisteJuste(p) {
  if (!p.piste || !p.piste.lignes) return !!(p.piste || !p.montant);
  var t = 0, bon = true;
  p.piste.lignes.forEach(function (l) { if (l[0] === "=") { bon = bon && t === l[2]; t = l[2]; } else t += (l[0] === "−" ? -1 : 1) * l[2]; });
  return bon && Math.abs(t) === Math.abs(p.montant);
}
// clé, exercice (0 : 2026), résultat attendu une fois l'anomalie posée
var CAS = [["regime", 0, "verifier 0"], ["paiement", 0, "ecart 50000"], ["encaissements", 1, "verifier 600000"], ["factures", 0, "verifier 3280"], ["releve", 0, "ecart -36000"],
  ["clos", 1, "ecart -25000,25000"], ["supprimees", 0, "verifier 96000"], ["emprunts", 0, "verifier -50000"], ["immobilisations", 1, "ecart 180000"], ["avances", 0, "ecart -30000"]];
lit(false).then(function (s) {
  verifie("Dossier sain : aucun point, aucune erreur", [0, 1].map(function (k) { return C.analyser(s, k).filter(function (c) { return c.points.length || c.erreur; }).length; }).join(), "0,0");
  CAS.forEach(function (c) { verifie("Dossier sain, " + c[0], dit(un(s, c[1], c[0])), "ok "); });
  verifie("Exercice clos reconnu, exercice en cours non", s.exercices.map(function (e) { return e.clos; }).join(), "false,true");
  // Modules absents ou vides : non contrôlé, jamais concordant.
  Object.keys(s.tables).forEach(function (t) { s.tables[t] = []; });
  s.regimeTva = "";
  var neuf = Object.assign({}, s);
  verifie("Modules vides : tout est « non contrôlé », sauf les pièces jointes", C.analyser(neuf, 1).filter(function (c) { return c.statut !== "sans"; }).map(function (c) { return c.cle; }).join(), "factures");
  Object.keys(neuf.tables).forEach(function (t) { neuf.tables[t] = null; });
  verifie("Tables absentes : aucune erreur", C.analyser(Object.assign({}, neuf), 0).filter(function (c) { return c.erreur; }).length, 0);
  return CAS.reduce(function (suite, c) {
    return suite.then(function () { var a = {}; a[c[0]] = true; return lit(a); }).then(function (s) {
      var r = un(s, c[1], c[0]);
      verifie("Anomalie trouvée, " + c[0], dit(r), c[2]);
      verifie("Piste de calcul juste, " + c[0], r.points.every(pisteJuste), true);
    });
  }, Promise.resolve());
}).then(function () { return lit(false); }).then(function (s) {
  s.tables.cerfa_tva.forEach(function (d) { d.CT_DOS_REG = "RM"; });
  verifie("Régime CA3 : paiement et base non contrôlés", un(s, 1, "paiement").statut + " " + un(s, 1, "encaissements").statut, "sans sans");
}).then(function () { console.log(echecs ? "\n" + echecs + " échec(s)" : "\nTout est bon."); process.exit(echecs ? 1 : 0); }, function (e) { console.error(e); process.exit(1); });
