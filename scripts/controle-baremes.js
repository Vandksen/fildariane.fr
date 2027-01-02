// Échéances des barèmes (echeances.js) : refuse un barème échu sans report motivé, ou dont le report est passé.
// node scripts/controle-baremes.js [AAAA-MM-JJ] : date d'essai, aujourd'hui par défaut.
"use strict";
const fs = require("fs"), path = require("path"), R = path.join(__dirname, ".."), E = require("../echeances.js");
const jour = process.argv[2] || new Date().toISOString().slice(0, 10), ISO = /^\d{4}-\d{2}-\d{2}$/, bientot = new Date(Date.parse(jour) + 30 * 864e5).toISOString().slice(0, 10);
let echecs = 0;
const non = t => { echecs++; console.log("ÉCHEC  " + t); };
E.LISTE.forEach(e => {
  if (!ISO.test(e.fin)) non(e.nom + " : date de fin illisible");
  if (!fs.existsSync(path.join(R, e.fichier))) non(e.nom + " : fichier absent, " + e.fichier);
  e.pages.forEach(p => { if (!fs.existsSync(path.join(R, p + ".html"))) non(e.nom + " : page absente, " + p); });
  if (!e.source) non(e.nom + " : source absente");
  if (e.report && (!ISO.test(e.report) || !e.motif)) non(e.nom + " : report sans date ou sans motif");
  if (e.report && e.fin >= jour) non(e.nom + " : report à retirer, le barème est à jour jusqu'au " + e.fin);
  if (e.fin < jour && !(e.report >= jour)) non(e.nom + " : échu depuis le " + e.fin + (e.report ? ", report passé le " + e.report : "") + ". Source : " + e.source);
  else if (e.fin < jour) console.log("report " + e.nom + " : échu le " + e.fin + ", à reprendre avant le " + e.report);
  else if (e.fin < bientot) console.log("bientôt " + e.nom + " : jusqu'au " + e.fin);
});
// Les données mensuelles et leur échéance disent la même chose.
global.window = {}; require("../donnees-mensuelles.js");
const D = window.DONNEES_MENSUELLES, der = l => l[l.length - 1], fin = n => E.LISTE.find(e => e.nom.indexOf(n) === 0).fin, sem = l => l[0] + (l[1] === 1 ? "-06-30" : "-12-31");
if (der(D.tauxMaxDeductible.lignes)[1] !== fin("Taux maximal")) non("taux maximal : dernière clôture " + der(D.tauxMaxDeductible.lignes)[1] + ", échéance " + fin("Taux maximal"));
if (sem(der(D.tauxInteretLegal.lignes)) !== fin("Taux de l'intérêt légal")) non("intérêt légal : dernier semestre et échéance différents");
if (sem(der(D.tauxRefinancementBCE.lignes)) !== fin("Taux de refinancement")) non("BCE : dernier semestre et échéance différents");
console.log(echecs ? echecs + " échec(s)" : "Échéances des barèmes : contrôle réussi, " + E.LISTE.length + " barèmes au " + jour + ".");
process.exit(echecs ? 1 : 0);
