// Contrôles du moteur de reprise des subventions d'investissement.
// À lancer depuis la racine du dépôt : node scripts/controle-subventions.js
// Exemples recalculés à la main (PCG, art. 312-1).
"use strict";
var S = require("../subventions-moteur.js");
var echecs = 0;
function verifie(nom, obtenu, attendu) {
  var bon = obtenu === attendu;
  if (!bon) echecs++;
  console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : obtenu " + obtenu + ", attendu " + attendu));
}
function d(a, m, j) { return { a: a, m: m, j: j }; }
function somme(r, champ) { return r.lignes.reduce(function (t, l) { return t + (l[champ] || 0); }, 0); }
function reprises(r) { return r.lignes.map(function (l) { return l.reprise; }).join(" "); }

// --- Jours sur 360 ---
verifie("1er avril au 31 décembre : 270 jours", S.jours360(d(2026, 4, 1), d(2026, 12, 31)), 270);
verifie("1er janvier au 31 décembre : 360 jours", S.jours360(d(2026, 1, 1), d(2026, 12, 31)), 360);
verifie("15 mars au 31 décembre : 286 jours", S.jours360(d(2026, 3, 15), d(2026, 12, 31)), 286);
verifie("1er mars au 28 février 2027 : 360 jours", S.jours360(d(2026, 3, 1), d(2027, 2, 28)), 360);

// --- Exemple de la fiche : four de 60 000 € sur 10 ans, mis en service le 1er avril 2026, subvention de 24 000 € ---
var four = S.calcule({ subvention: 2400000, type: "amortissable", cout: 6000000, duree: 10, debut: d(2026, 4, 1),
                       cloture: d(2026, 12, 31), attribution: d(2026, 3, 15) });
verifie("Four : 11 exercices", four.nbExercices, 11);
verifie("Four : dotation 2026 4 500 €", four.lignes[0].dotation, 450000);
verifie("Four : reprise 2026 1 800 €", four.lignes[0].reprise, 180000);
verifie("Four : reprise 2027 2 400 €", four.lignes[1].reprise, 240000);
verifie("Four : reprise 2036 600 €", four.lignes[10].reprise, 60000);
verifie("Four : nette fin 2026 22 200 €", four.lignes[0].nette, 2220000);
verifie("Four : somme des reprises = subvention", somme(four, "reprise"), 2400000);
verifie("Four : somme des dotations = coût", somme(four, "dotation"), 6000000);
verifie("Four : dernière ligne marquée", !!four.lignes[10].derniere, true);
verifie("Four : pas de rattrapage", four.rattrapage, null);

// --- Mise en service le 1er janvier : pas d'exercice partiel ---
var plein = S.calcule({ subvention: 1000000, type: "amortissable", cout: 5000000, duree: 5, debut: d(2026, 1, 1), cloture: d(2026, 12, 31) });
verifie("Exercice complet : 5 exercices", plein.nbExercices, 5);
verifie("Exercice complet : 2 000 € par an", reprises(plein), "200000 200000 200000 200000 200000");

// --- Arrondis : la somme tombe juste au centime ---
var arrondi = S.calcule({ subvention: 1000000, type: "amortissable", cout: 3333333, duree: 3, debut: d(2026, 2, 17), cloture: d(2026, 12, 31) });
verifie("Arrondis : somme des reprises = 10 000,00 €", somme(arrondi, "reprise"), 1000000);
verifie("Arrondis : somme des dotations = coût", somme(arrondi, "dotation"), 3333333);

// --- Exercice décalé, clos le 30 juin ---
var juin = S.calcule({ subvention: 1200000, type: "amortissable", cout: 3600000, duree: 3, debut: d(2026, 10, 1), cloture: d(2027, 6, 30) });
verifie("Clôture au 30 juin : première clôture 30/06/2027", S.compare(juin.lignes[0].cloture, d(2027, 6, 30)), 0);
verifie("Clôture au 30 juin : premier exercice 270 jours", juin.joursPremier, 270);
verifie("Clôture au 30 juin : reprises 3 000 / 4 000 / 4 000 / 1 000", reprises(juin), "300000 400000 400000 100000");

// --- Bien non amortissable ---
var terrain5 = S.calcule({ subvention: 1000000, type: "non", inalienabilite: 5, debut: d(2026, 6, 10), cloture: d(2026, 12, 31) });
verifie("Terrain, inaliénable 5 ans : 2 000 € par an", reprises(terrain5), "200000 200000 200000 200000 200000");
var terrain = S.calcule({ subvention: 1000000, type: "non", inalienabilite: 0, debut: d(2026, 6, 10), cloture: d(2026, 12, 31) });
verifie("Terrain sans clause : 10 exercices", terrain.nbExercices, 10);
verifie("Terrain sans clause : 1 000 € dès le premier exercice, sans prorata", terrain.lignes[0].reprise, 100000);
var tiers = S.calcule({ subvention: 1000000, type: "non", inalienabilite: 3, debut: d(2026, 1, 1), cloture: d(2026, 12, 31) });
verifie("Inaliénable 3 ans : 3 333,33 / 3 333,34 / 3 333,33", reprises(tiers), "333333 333334 333333");

// --- Subvention attribuée après la mise en service : rattrapage ---
var tard = S.calcule({ subvention: 2400000, type: "amortissable", cout: 6000000, duree: 10, debut: d(2026, 4, 1),
                       cloture: d(2026, 12, 31), attribution: d(2027, 5, 2) });
verifie("Attribution en 2027 : rien en 2026", tard.lignes[0].reprise, 0);
verifie("Attribution en 2027 : 1 800 + 2 400 rattrapés en 2027", tard.lignes[1].reprise, 420000);
verifie("Attribution en 2027 : rattrapage de 1 800 €", tard.rattrapage.montant, 180000);
verifie("Attribution en 2027 : nette 2026 sans objet", tard.lignes[0].nette, null);
verifie("Attribution en 2027 : somme = subvention", somme(tard, "reprise"), 2400000);
var trop = S.calcule({ subvention: 100000, type: "non", inalienabilite: 2, debut: d(2020, 1, 1), cloture: d(2020, 12, 31), attribution: d(2026, 1, 1) });
verifie("Attribution après la fin du plan : erreur", !!trop.erreur, true);

// --- Clôture fin février : la clôture précédente d'un exercice clos le 28/02/2029 est le 29/02/2028 ---
verifie("Clôture précédente du 28/02/2029 : 29/02/2028", S.compare(S.clotureAnnee(2028, d(2029, 2, 28)), d(2028, 2, 29)), 0);
verifie("Clôture précédente du 29/02/2028 : 28/02/2027", S.compare(S.clotureAnnee(2027, d(2028, 2, 29)), d(2027, 2, 28)), 0);

// --- Sortie du bien avant la fin du plan (BOI-BIC-PDSTK-10-30-10-20, § 130) ---
function fourSorti(plus) {
  return S.calcule(Object.assign({ subvention: 2400000, type: "amortissable", cout: 6000000, duree: 10, debut: d(2026, 4, 1),
                                   cloture: d(2029, 12, 31), attribution: d(2026, 3, 15) }, plus));
}
var vendu = fourSorti({ sortie: d(2029, 6, 30) }), fin = vendu.lignes[3];
verifie("Sortie 30/06/2029 : plan arrêté à 4 exercices", vendu.nbExercices, 4);
verifie("Sortie : dotation de 180 jours 3 000 €", fin.dotation, 300000);
verifie("Sortie : reprise jusqu'à la sortie 1 200 €", vendu.sortie.reprise, 120000);
verifie("Sortie : solde 16 200 €", vendu.sortie.solde, 1620000);
verifie("Sortie : reprise de l'exercice 17 400 €", fin.reprise, 1740000);
verifie("Sortie : nette à zéro et dernière ligne", fin.nette === 0 && fin.derniere, true);
verifie("Sortie : somme des reprises = subvention", somme(vendu, "reprise"), 2400000);
verifie("Sortie le jour de la clôture : même total de 17 400 €", fourSorti({ sortie: d(2029, 12, 31) }).lignes[3].reprise, 1740000);
verifie("Sortie le jour de la clôture : dotation entière", fourSorti({ sortie: d(2029, 12, 31) }).lignes[3].dotation, 600000);
var vite = fourSorti({ sortie: d(2026, 6, 30) });
verifie("Sortie le premier exercice : 90 jours, 600 € puis 23 400 €", vite.nbExercices + " " + vite.sortie.reprise + " " + vite.sortie.solde, "1 60000 2340000");
verifie("Sortie après la fin du plan : sans effet", fourSorti({ sortie: d(2040, 1, 1) }).sortieApres && reprises(fourSorti({ sortie: d(2040, 1, 1) })) === reprises(four), true);
verifie("Sortie avant la mise en service : erreur", !!fourSorti({ sortie: d(2026, 3, 20) }).erreur, true);
verifie("Sortie avant l'attribution : erreur", !!fourSorti({ sortie: d(2026, 6, 1), attribution: d(2026, 9, 1) }).erreur, true);
var tardSorti = fourSorti({ sortie: d(2027, 6, 30), attribution: d(2027, 5, 2) });
verifie("Sortie l'année de l'attribution : 24 000 € en une fois", reprises(tardSorti), "0 2400000");
verifie("Sortie l'année de l'attribution : 3 000 € avec rattrapage, puis 21 000 €", tardSorti.sortie.reprise + " " + tardSorti.sortie.solde, "300000 2100000");
var terrainVendu = S.calcule({ subvention: 1000000, type: "non", inalienabilite: 5, debut: d(2026, 6, 10), cloture: d(2026, 12, 31), sortie: d(2027, 3, 1) });
verifie("Terrain vendu la 2e année : 2 000 € puis 8 000 €", reprises(terrainVendu) + " " + terrainVendu.sortie.solde, "200000 800000 600000");
var fevrier = S.calcule({ subvention: 1000000, type: "amortissable", cout: 1000000, duree: 5, debut: d(2026, 3, 1), cloture: d(2027, 2, 28), sortie: d(2027, 8, 31) });
verifie("Clôture fin février : 180 jours de mars à août", fevrier.sortie.jours, 180);
verifie("Champ vide : plan inchangé", four.sortie === null && !four.sortieApres, true);

// --- Saisies incomplètes ---
verifie("Sans montant : erreur", !!S.calcule({ type: "non", debut: d(2026, 1, 1), cloture: d(2026, 12, 31) }).erreur, true);
verifie("Sans durée : erreur", !!S.calcule({ subvention: 1, type: "amortissable", cout: 1, debut: d(2026, 1, 1), cloture: d(2026, 12, 31) }).erreur, true);

console.log(echecs ? "\n" + echecs + " contrôle(s) en échec." : "\nTous les contrôles sont bons.");
process.exit(echecs ? 1 : 0);
