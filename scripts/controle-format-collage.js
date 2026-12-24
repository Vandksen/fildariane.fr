/* Contrôle du collage d'un compte : avec sa ligne de titres, il est lu ; sans elle, rien n'est deviné et la page
   demande quelle colonne est le débit et laquelle est le crédit (titresCollage, commun.js).
   Usage : node scripts/controle-format-collage.js */
"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
const source = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8"), commun = source("commun.js");
function fonction(nom) {
  const a = commun.indexOf("\n  function " + nom + "(");
  assert.ok(a >= 0, "commun.js : fonction " + nom + " introuvable");
  const uneLigne = /^\n  function .*\}\n/.exec(commun.slice(a));
  return uneLigne ? uneLigne[0] : commun.slice(a, commun.indexOf("\n  }\n", a) + 5);
}
const M = {};
// Un appel à createElement prouve que la page pose la question.
const doc = { getElementById: () => null, createElement: () => { throw new Error("question"); } };
vm.runInNewContext(["lireDate", "nomColonne", "estTitres", "titresCollage"].map(fonction).join("") + "\nM.estTitres = estTitres; M.titresCollage = titresCollage;", { M, document: doc });
const colle = (l) => ({ id: "source", value: l.map((x) => x.replace(/\|/g, "\t")).join("\n") });
const demande = (l) => { try { return M.titresCollage(colle(l), ["date", "debit", "credit"]); } catch (e) { if (e.message !== "question") throw e; return "question"; } };

// 10. Ligne de titres.
[["Date|Jnl|Pièce|Libellé|Débit|Crédit", true], ["Date> |Jnl|Débit ", true], ["Jnl|Date|Montant débit|Montant crédit", true], ["Compte|Date pièce|Débit EUR", true],
 ["Compte 401000 ALPHA", false], ["02/02/2026|AC|P1|Date de livraison|100,00|", false], ["Jnl|Date|Libellé", false], ["", false]].forEach(([l, attendu]) =>
  assert.strictEqual(M.estTitres(l.split("|")), attendu, "titres : " + l));

// 20. Lu tel quel : cadre vide, titres en tête ou sous un en-tête.
const T = "Date|Jnl|Libellé|Débit|Crédit", A = "02/02/2026|AC|ALPHA|100,00|", B = "03/02/2026|BQ|BETA||100,00";
[[""], [T, A, B], ["Compte 401000", "", T, A, B], [T]].forEach((l) => assert.strictEqual(demande(l), "", l.join(" / ")));

// 30. Question : sans titres, quel que soit le nombre de colonnes, y compris si des titres viennent plus bas.
[[A, B], ["Compte 401000", A], [A, T, B], ["02/02/2026|AC|401000|P1|ALPHA|100,00||100,00"], ["AC|02/02/26|100,00"], ["Report|||100,00", A]].forEach((l) =>
  assert.strictEqual(demande(l), "question", l.join(" / ")));

// 40. Ni date ni tabulation : rien à demander, un motif clair.
[["bonjour"], ["02/02/2026;AC;100,00"], ["AC|ALPHA|100,00"]].forEach((l) => assert.ok(/^Aucune ligne lue/.test(demande(l)), l[0]));

// 50. Tous les outils qui lisent un compte collé posent la question, et aucun ne devine plus les colonnes.
["analyse-achats.html", "combinaisons.html", "dates-week-end.html", "interets-courus.html", "revalorisation-loyer.html", "tva-annee.html", "lettrage-encaissements.html"].forEach((f) => {
  const s = source(f);
  assert.ok(/M\.titresCollage\(/.test(s), f + " : question absente");
  assert.ok(!/SansTitres\(|devineColonnes|SEPT_COLONNES/.test(s), f + " : colonnes devinées");
});
console.log("Collage d'un compte : contrôles réussis.");
