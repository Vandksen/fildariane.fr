// Une sauvegarde ACDCompta écrite comme un FEC (MoteurAcd.versFec) : le FEC obtenu, relu par fec-moteur.js,
// doit donner les mêmes soldes, les mêmes écritures et la même clôture que la sauvegarde.
// À lancer depuis la racine du dépôt : node scripts/controle-cds-fec.js   (ou suivi du chemin d'un vrai .cds)
"use strict";
var A = require("../acd-moteur.js"), F = require("../fec-moteur.js"), fs = require("fs");
var echecs = 0;
function verifie(nom, obtenu, attendu) {
  var bon = obtenu === attendu;
  if (!bon) echecs++;
  console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : obtenu " + String(obtenu).slice(0, 200) + ", attendu " + String(attendu).slice(0, 200)));
}
// Collectif des tiers complété par des zéros dans le FEC : comparé sans les zéros de fin.
function soldes(l) {
  var p = {};
  l.forEach(function (x) { var c = x.aux ? x.compte.replace(/0+$/, "") + " tiers" : x.compte; p[c] = (p[c] || 0) + x.debit - x.credit; });
  return Object.keys(p).sort().map(function (c) { return c + ":" + p[c]; }).join(" ");
}
function groupes(l, cle) { var p = {}; l.forEach(function (x) { var k = cle(x); p[k] = (p[k] || 0) + x.debit - x.credit; }); return p; }
A.lire(process.argv[2] ? fs.readFileSync(process.argv[2]) : require("./exemple-cds.js")(true)).then(function (s) {
  s.exercices.forEach(function (e, k) {
    var f = A.versFec(s, k), r = F.lire(f.texte, f.nom), n = "exercice " + (k + 1) + " : ";
    verifie(n + "aucune colonne absente ni ligne rejetée", r.manquantes.length + r.rejets.length, 0);
    verifie(n + "colonnes", r.colonnesLues, 18);
    verifie(n + "lignes", r.lignes.length, e.lignes.length);
    verifie(n + "soldes", soldes(r.lignes), soldes(e.lignes));
    verifie(n + "comptes généraux de même longueur", new Set(r.lignes.map(function (l) { return l.compte.length; })).size, 1);
    verifie(n + "clôture dans le nom", F.dateFr(r.cloture), F.dateFr(e.fin));
    verifie(n + "SIREN", r.siren, s.siren.slice(0, 9));
    verifie(n + "écritures", Object.keys(groupes(r.lignes, function (l) { return l.num; })).length, new Set(e.lignes.map(function (l) { return l.repere; })).size);
    var sans = new Set(e.lignes.filter(function (l) { return !l.num; }).map(function (l) { return l.repere; }));
    verifie(n + "numéros provisoires", f.provisoires, sans.size);
    verifie(n + "date de validation jamais inventée", r.lignes.filter(function (l) { return l.validDate; }).length, e.lignes.filter(function (l) { return l.num && l.validDate; }).length);
    verifie(n + "tiers et lettrage gardés", r.lignes.map(function (l) { return l.aux + l.lettrage; }).sort().join(), e.lignes.map(function (l) { return l.aux + l.lettrage; }).sort().join());
  });
  console.log(echecs ? echecs + " échec(s)." : "Sauvegarde écrite comme un FEC : tout est juste.");
  process.exit(echecs ? 1 : 0);
});
