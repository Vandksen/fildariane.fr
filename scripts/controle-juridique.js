/* Contrôle de non-régression des modèles du Juridique annuel (juridique-modeles.js).
   Usage : node scripts/controle-juridique.js */
"use strict";
var assert = require("assert"), path = require("path");
global.window = {};
require(process.env.MOTEUR || path.join(__dirname, "../juridique-modeles.js"));
var J = global.window.JuridiqueModeles;

// 10. Même personne, quel que soit l'ordre du prénom et du nom (documents-8-2).
[["André MARTIN", "MARTIN André"], ["Jean-Pierre LE GALL", "LE GALL Jean Pierre"], ["Anne D'ARC", "DARC Anne", false], ["DU PONT Luc", "DUPONT Luc"],
 ["André MARTIN", "MARTIN Andrée", false], ["André MARTIN", "MARTIN", false], ["", "", false], ["HOLDING X", "André MARTIN", false]
].forEach(function (t) { assert.strictEqual(J.memeNom(t[0], t[1]), t[2] !== false, t[0] + " / " + t[1]); });

// 15. Titulaire d'un compte 455 d'après son intitulé (documents-9-1).
[["C/C M. MARTIN André", "MARTIN André", "Monsieur"], ["Compte courant associé MARTIN André", "MARTIN André", ""], ["CCA MARTIN André", "MARTIN André", ""],
 ["Mme DURAND Zoé", "DURAND Zoé", "Madame"], ["Compte courant d'associé - Madame DURAND Zoé", "DURAND Zoé", "Madame"], ["Associé Monsieur MARTIN", "MARTIN", "Monsieur"],
 ["C/C M.MARTIN André", "MARTIN André", "Monsieur"], ["Compte courant de Mlle DURAND", "DURAND", "Madame"], ["MARTIN André - C/C", "MARTIN André", ""],
 ["C/C DE LA TOUR Jean", "DE LA TOUR Jean", ""], ["MONTEIL Marc", "MONTEIL Marc", ""], ["C/C MARTIN M", "MARTIN M", ""], ["C/C M. et Mme MARTIN", "M. et Mme MARTIN", ""],
 ["C/C DURAND & ASSOCIES", "DURAND & ASSOCIES", ""], ["C/C associé 1", "associé 1", ""], ["C/CMARTIN André", "MARTIN André", ""], ["C/CA MARTIN André", "MARTIN André", ""], ["CCI IMMO", "CCI IMMO", ""],
 ["C/C SARL DURAND", "SARL DURAND", "Société"], ["CC SARL HOLDING DURAND", "SARL HOLDING DURAND", "Société"], ["C/C DURAND S.A.S.", "DURAND S.A.S.", "Société"], ["SA DURAND", "SA DURAND", "Société"],
 ["C/C DE SA Maria", "DE SA Maria", ""], ["C/C Maria DE SA", "Maria DE SA", ""], ["C/C M. SA José", "SA José", "Monsieur"], ["C/C SASSI Luc", "SASSI Luc", ""],
 ["Associés - comptes courants", "Associés - comptes courants", ""], ["", "", ""]
].forEach(function (t) { assert.deepStrictEqual(J.titulaire(t[0]), { nom: t[1], civ: t[2] }, t[0]); });
assert.ok(J.memeNom("André MARTIN", "C/C M. MARTIN André") && J.memeNom("Zoé DURAND", "Mme DURAND Zoé") && !J.memeNom("André MARTIN", "C/C Mme MARTIN Zoé"));

// 17. Compte 4558 « Intérêts courus » : jamais un associé (documents-10-1).
[["455800", "Associés - Intérêts courus", true], ["455860", "Intérêts à payer sur compte d'associé", true], ["455800", "C/C DUPONT Luc", false], ["455100", "Intérêts courus", false]]
  .forEach(function (t) { assert.strictEqual(J.estInteretsCourus(t[0], t[1]), t[2], t[1]); });
function compte(cle, nom, o) { return Object.assign({ cle: cle, compte: cle, nom: nom, courus: J.estInteretsCourus(cle, nom), ouverture: 0, apports: 0, retraits: 0, interets: 0 }, o); }
var martin = function (o) { return compte("455100", "C/C M. MARTIN Jean", o || { ouverture: 500000 }); }, durand = function () { return compte("455200", "C/C SARL DURAND", { ouverture: 200000 }); };
["Associés - Intérêts courus", "Associés - Comptes courants - Intérêts courus", "Intérêts à payer sur compte d'associé", "Int. courus C/C", "Intérêts courus MARTIN Jean"].forEach(function (nom) {
  var u = J.rattacheInterets([martin(), compte("455800", nom, { interets: 24550 })]);
  assert.ok(u.cc.length === 1 && u.cc[0].interets === 24550 && !u.reste.length, nom);
});
var deux = J.rattacheInterets([martin(), durand(), compte("455800", "Associés - Intérêts courus", { interets: 24550 })]);
assert.ok(deux.cc.length === 2 && deux.reste.length === 1 && !deux.cc[0].interets, "4558 commun à deux associés : à répartir");
var nomme = J.rattacheInterets([martin(), durand(), compte("455800", "Intérêts courus Jean MARTIN", { interets: 18550 })]);
assert.ok(nomme.cc[0].interets === 18550 && !nomme.reste.length, "4558 au nom d'un associé");
assert.strictEqual(J.rattacheInterets([martin(), compte("455800", "Intérêts courus DURAND", { interets: 100 })]).reste.length, 1, "4558 au nom d'un autre");
var vire = J.rattacheInterets([martin({ apports: 20000 }), compte("455800", "Intérêts courus", { ouverture: 20000, retraits: 20000, vires: { 455100: 20000 } })]).cc[0];
assert.deepStrictEqual([vire.ouverture, vire.apports, vire.retraits], [20000, 0, 0], "virement du 4558 au 4551 : ni apport ni remboursement");

// 20. L'acte est le même dans les deux ordres : convention du président, décisions de l'associé unique.
var SAS = { cle: "sas", long: "Société par actions simplifiée", org: "le Président", deOrg: "du Président", aOrg: "au Président", titres: "actions", conv: "L. 227-10" };
var SARLU = { cle: "sarlu", long: "Société à responsabilité limitée à associé unique", org: "la gérance", deOrg: "de la gérance", aOrg: "à la gérance", titres: "parts sociales", conv: "L. 223-19", seul: true };
function actes(F, nom, aRepartir) {
  var a = [{ a: { nom: nom, civ: "Monsieur", taux: "" }, parts: F.seul ? 1000 : 100, cloture: 785085, interets: 0, dividende: 0 }];
  if (!F.seul) a.push({ a: { nom: "HOLDING X", civ: "Société", taux: "" }, parts: 900, cloture: 0, interets: 0, dividende: 0 });
  var docs = J.documents({
    F: F, r: { interetsARepartir: aRepartir || 0, seul: !!F.seul, associes: a, parts: 1000, capital: 1000000, resultat: 500000, nouveauRan: 500000, prelev: 0, dot: 0, versAutres: 0, dividendes: 0 },
    affiche: function (c) { return (c / 100).toFixed(2).replace(".", ","); }, nb: String,
    soc: { nom: "ALPHA", capital: "10 000 euros", voie: "1, rue X", cpVille: "67000 STRASBOURG", ville: "STRASBOURG", rcs: "RCS" },
    dir: { civ: "Monsieur", nom: "André MARTIN", titre: F.seul ? "gérant" : "président", Titre: F.seul ? "Gérant" : "Président" },
    cloture: new Date(2026, 11, 31), dateAG: new Date(2027, 5, 30), dateRapport: new Date(2027, 5, 15), datePaiement: null,
    heure: "10 heures", lieu: "au siège social", quitus: true, vote: "unanimite", imposition: "is", protection: false,
    confidentialite: "", autresConventions: "", depenses: 0, anterieurs: [0, 0, 0]
  });
  return JSON.stringify(docs);
}
var sas = actes(SAS, "MARTIN André");
assert.strictEqual(sas.split("MARTIN André").join("André MARTIN"), actes(SAS, "André MARTIN"), "SAS : même acte dans les deux ordres");
assert.ok(/7850,85 euros/.test(sas) && !/aucune convention visée/.test(sas), "SAS : compte courant du président au rapport spécial");
var sarlu = actes(SARLU, "MARTIN André");
assert.strictEqual(sarlu.split("MARTIN André").join("André MARTIN"), actes(SARLU, "André MARTIN"), "SARLU : même acte dans les deux ordres");
assert.ok(/prend acte des conventions/.test(sarlu) && !/il donne à la gérance quitus/.test(sarlu), "SARLU : l'associé gérant prend acte, sans quitus");
// Intérêts à répartir : l'acte n'affirme pas que le compte n'a rien produit.
assert.ok(/n'a pas été productif d'intérêts/.test(sas) && /non productif d'intérêts/.test(sarlu));
[[SAS, /n'a pas été productif/], [SARLU, /non productif/]].forEach(function (t) {
  var a = actes(t[0], "MARTIN André", 24550);
  assert.ok(/intérêts courus à répartir/.test(a) && !t[1].test(a), t[0].cle + " : intérêts à répartir");
});
// Un associé de 10 % ou moins qui n'est pas le dirigeant reste hors du champ de L. 227-10.
assert.ok(/aucune convention visée/.test(actes(SAS, "DURAND Luc")));

// Absence de convention : pas affirmée tant que des intérêts restent à répartir (documents-11-2) ou, en SAS,
// tant que les titres d'un associé porteur d'un compte courant manquent (documents-11-6).
function sansCompte(F, plus, associes) {
  var docs = J.documents({
    F: F, r: Object.assign({ interetsARepartir: 0, ecart455: 0, seul: !!F.seul, associes: associes || [], parts: 0, capital: 1000000, resultat: 0, nouveauRan: 0, prelev: 0, dot: 0, versAutres: 0, dividendes: 0 }, plus),
    affiche: String, nb: String, soc: {}, dir: { civ: "Monsieur", nom: "Paul LEROY", titre: "gérant", Titre: "Gérant" },
    cloture: new Date(2025, 11, 31), dateAG: new Date(2026, 5, 30), dateRapport: new Date(2026, 5, 15), datePaiement: null, heure: "", lieu: "", quitus: true, vote: "unanimite", imposition: "is",
    protection: false, confidentialite: "", autresConventions: "", depenses: 0, anterieurs: [0, 0, 0]
  });
  return JSON.stringify(docs);
}
var SARL = { cle: "sarl", long: "Société à responsabilité limitée", org: "la gérance", deOrg: "de la gérance", aOrg: "à la gérance", titres: "parts sociales", conv: "L. 223-19" };
var AUCUNE = /aucune convention/, COMPLETER = /Conventions à compléter/;
[SARL, SARLU, SAS].forEach(function (F) {
  assert.ok(AUCUNE.test(sansCompte(F)) && !COMPLETER.test(sansCompte(F)), F.cle + " : aucun compte courant");
  [{ interetsARepartir: 24550 }, { ecart455: -700000 }].forEach(function (p) {
    var t = sansCompte(F, p);
    assert.ok(COMPLETER.test(t) && !AUCUNE.test(t), F.cle + " : comptes 455 non rattachés");
  });
});
function porteur(parts, autre) { return [{ a: { nom: "SARL DURAND", civ: "Société", taux: "" }, parts: parts, cloture: 500000, interets: 0, dividende: 0 }, { a: { nom: "Maria DE SA", civ: "Madame", taux: "" }, parts: autre, cloture: 200000, interets: 0, dividende: 0 }]; }
assert.ok(COMPLETER.test(sansCompte(SAS, {}, porteur(0, 0))) && !AUCUNE.test(sansCompte(SAS, {}, porteur(0, 0))), "SAS : titres à saisir");
var titres = sansCompte(SAS, { parts: 100 }, porteur(95, 5));
assert.ok(/Conventions concernant SARL DURAND/.test(titres) && !COMPLETER.test(titres) && !AUCUNE.test(titres), "SAS : titres saisis");

// Intérêts crédités et reste à répartir (retenue à la source) : l'acte signale que le montant est incomplet.
var partiel = [{ a: { nom: "Jean MARTIN", civ: "Monsieur", taux: "5" }, parts: 95, cloture: 521000, interets: 21000, dividende: 0 }];
assert.ok(/Intérêts à compléter : 9000 euros/.test(sansCompte(SARL, { interetsARepartir: 9000 }, partiel)));
assert.ok(!/Intérêts à compléter/.test(sansCompte(SARL, {}, partiel)), "intérêts répartis : rien à compléter");

// Intérêts constatés au 468 puis virés au 455 : ce crédit n'est pas un apport (documents-12-2).
function ligne(num, compte, debit, credit) { return { num: num, compte: compte, debit: debit, credit: credit }; }
function vires(l) { return J.interetsVires(l, "455100|", function (x) { return x.num; }, function (x) { return x.num === "AN"; }); }
var constat = [ligne("3", "661500", 30000, 0), ligne("3", "468600", 0, 30000)];
assert.strictEqual(vires(constat.concat([ligne("4", "468600", 30000, 0), ligne("4", "455100", 0, 30000)])), 30000, "468 viré en entier");
assert.strictEqual(vires(constat.concat([ligne("4", "468600", 30000, 0), ligne("4", "455100", 0, 21000), ligne("4", "442500", 0, 9000)])), 21000, "468 viré net de retenue");
assert.strictEqual(vires(constat), 0, "468 non viré");
assert.strictEqual(vires(constat.concat([ligne("4", "512000", 50000, 0), ligne("4", "455100", 0, 50000)])), 0, "apport de trésorerie");
assert.strictEqual(vires([ligne("AN", "468600", 0, 50000), ligne("2", "468600", 50000, 0), ligne("2", "455100", 0, 50000)].concat(constat)), 0, "intérêts de l'exercice précédent virés");

// Intérêts N-1 extournés du 468 puis crédités au 455 par le 6615 : pas des intérêts de l'exercice (documents-13-4).
function anterieurs(l, credites) { return J.interetsAnterieurs(l, credites, function (x) { return x.num; }); }
var credit = [ligne("5", "661500", 50000, 0), ligne("5", "455100", 0, 50000)], extourne = [ligne("4", "468600", 50000, 0), ligne("4", "661500", 0, 50000)];
var courusN = [ligne("6", "661500", 45000, 0), ligne("6", "468600", 0, 45000)];
assert.strictEqual(anterieurs(extourne.concat(credit, courusN), 50000), 5000, "crédité 500, charge 450");
assert.strictEqual(anterieurs(credit, 50000), 0, "intérêts de l'exercice crédités");
assert.strictEqual(anterieurs(credit.concat(courusN), 50000), 0, "charge supérieure aux intérêts crédités");
assert.strictEqual(anterieurs(credit, 80000), 0, "crédit supérieur à la charge, sans extourne");
assert.strictEqual(anterieurs([ligne("4", "455800", 20000, 0), ligne("4", "661500", 0, 20000)].concat(credit), 30000), 0, "extourne passée par le 4558");
assert.strictEqual(anterieurs(credit.concat([ligne("7", "451000", 30000, 0), ligne("7", "661500", 0, 30000)]), 50000), 0, "intérêts du groupe");
// FEC sans numéro : extourne et crédit du même jour réunis sous une même clé (documents-14-5).
var reunis = function (l) { return l.map(function (x) { return ligne("", x.compte, x.debit, x.credit); }); };
assert.strictEqual(anterieurs(reunis(extourne.concat(credit, courusN)), 50000), 5000, "sans numéro : crédité 500, charge 450");
assert.strictEqual(anterieurs(reunis(credit), 80000), 0, "sans numéro et sans extourne");
assert.strictEqual(anterieurs(reunis([ligne("", "455800", 20000, 0), ligne("", "661500", 0, 20000)].concat(credit)), 40000), 0, "sans numéro, extourne passée par le 4558");

// Associé et groupe (451) dans une même écriture, ou réunis sans numéro : seule la part de l'associé compte (documents-15-2 à 15-4).
function groupe(l) { return J.partGroupe(l, function (x) { return x.num; }); }
var n1 = [ligne("2", "468600", 30000, 0), ligne("2", "661500", 0, 30000), ligne("4", "661500", 30000, 0), ligne("4", "455100", 0, 30000)];
var credits6 = [ligne("6", "455100", 0, 27000), ligne("6", "451000", 0, 60000)];
assert.strictEqual(anterieurs(n1.concat([ligne("6", "661500", 87000, 0)], credits6), 57000), 30000, "associé et groupe, 6615 en une ligne");
assert.strictEqual(anterieurs(n1.concat([ligne("6", "661500", 27000, 0), ligne("6", "661500", 60000, 0)], credits6), 57000), 30000, "associé et groupe, 6615 en deux lignes");
assert.deepStrictEqual(groupe([ligne("3", "661500", 60000, 0), ligne("3", "451000", 0, 50000), ligne("3", "442400", 0, 10000)])["3"], { debit: 60000, credit: 0, doute: false }, "groupe seul, retenue à la source");
var memeJour = [ligne("", "661500", 27000, 0), ligne("", "455100", 0, 27000), ligne("", "661500", 60000, 0), ligne("", "451000", 0, 60000), ligne("", "421000", 200000, 0), ligne("", "455100", 0, 200000)];
assert.deepStrictEqual(groupe(memeJour)[""], { debit: 60000, credit: 0, doute: false }, "sans numéro, intérêts du groupe et rémunération le même jour");
assert.deepStrictEqual(groupe([ligne("", "661500", 27000, 0), ligne("", "512000", 0, 27000), ligne("", "622600", 60000, 0), ligne("", "451000", 0, 60000)])[""], { debit: 0, credit: 0, doute: true }, "sans numéro, 451 étranger aux intérêts");
assert.strictEqual(groupe([ligne("", "661500", 27000, 0), ligne("", "455100", 0, 15000), ligne("", "455200", 0, 12000), ligne("", "622600", 20000, 0), ligne("", "451000", 0, 20000)])[""].debit, 0, "sans numéro, intérêts de deux associés gardés");

// Intérêts du groupe virés du 468 au 451 (documents-16-1) : ils ne sont pas pris pour ceux de l'associé.
var constat87 = [ligne("3", "661500", 87000, 0), ligne("3", "468600", 0, 87000)];
assert.strictEqual(vires(constat87.concat([ligne("4", "468600", 87000, 0), ligne("4", "455100", 0, 27000), ligne("4", "451000", 0, 60000)])), 27000, "468 viré à l'associé et au groupe");
assert.strictEqual(vires(constat87.concat([ligne("4", "468600", 60000, 0), ligne("4", "451000", 0, 60000), ligne("4", "512000", 500000, 0), ligne("4", "455100", 0, 500000)])), 0, "468 viré au groupe, apport le même jour");
// Reste à répartir avec un groupe créditeur (documents-16-2) : l'acte le signale au lieu d'affirmer l'absence d'intérêts.
[[21000, /Intérêts à compléter : 60000 euros restent à répartir entre associés et groupe/], [0, /à répartir entre associés et groupe/]].forEach(function (t) {
  var a = sansCompte(SARL, { interetsARepartir: 60000, groupe: true }, [Object.assign({}, partiel[0], { interets: t[0] })]);
  assert.ok(t[1].test(a) && !/n'a pas été productif/.test(a), "groupe créditeur");
});
assert.ok(/intérêts à compléter : 60000 euros/.test(sansCompte(SARLU, { interetsARepartir: 60000, groupe: true }, [Object.assign({}, partiel[0], { interets: 21000 })])), "associé unique : reste à répartir");

// Compte courant remboursé pendant l'exercice (documents-11-5, décision 62) : 2 000 € à l'ouverture, 500 € apportés, 2 500 € remboursés.
var rembourse = [{ a: { nom: "Paul MARCHAL", civ: "Monsieur", taux: "" }, parts: 400, ouverture: 200000, apports: 50000, retraits: 250000, cloture: 0, interets: 0, dividende: 0 }];
[SARL, SARLU, SAS].forEach(function (F) {
  var t = sansCompte(F, { parts: 400 }, rembourse);
  assert.ok(!AUCUNE.test(t) && /soldé au 31 décembre 2025 \(solde à l'ouverture de 200000 euros, apports de 50000 euros, remboursements de 250000 euros\)/.test(t), F.cle + " : compte mouvementé puis soldé");
});
assert.ok(AUCUNE.test(sansCompte(SARL, { parts: 400 }, [Object.assign({}, rembourse[0], { ouverture: 0, apports: 0, retraits: 0 })])), "compte jamais mouvementé");

// 60. Écriture d'affectation : équilibrée au centime, une ligne par compte.
function affecte(m, comptes) {
  var r = Object.assign({ resultat: 0, ran: 0, prelev: 0, dot: 0, versAutres: 0, dividendes: 0 }, m);
  r.nouveauRan = r.resultat + r.ran + r.prelev - r.dot - r.versAutres - r.dividendes;
  var l = J.ecritureAffectation(r, Object.assign({}, J.COMPTES_AFFECTATION, comptes));
  assert.strictEqual(l.reduce(function (t, e) { return t + (e.debit || 0) - (e.credit || 0); }, 0), 0, "affectation équilibrée : " + JSON.stringify(m));
  l.forEach(function (e) { assert.strictEqual(e.parts.reduce(function (t, p) { return t + p[1]; }, 0), (e.debit || 0) - (e.credit || 0), "détail du compte " + e.compte); });
  return l.map(function (e) { return e.compte + (e.debit ? " D " + e.debit : " C " + e.credit); }).join(" ; ");
}
assert.strictEqual(affecte({ resultat: 3842055, ran: -150000, dot: 35000, versAutres: 500000, dividendes: 2000000 }),
  "120000 D 3842055 ; 119000 C 150000 ; 106110 C 35000 ; 106800 C 500000 ; 457000 C 2000000 ; 110000 C 1157055", "bénéfice, report débiteur soldé");
assert.strictEqual(affecte({ resultat: -800000, ran: -150000 }), "119000 D 800000 ; 129000 C 800000", "perte au report débiteur");
assert.strictEqual(affecte({ resultat: 50000, ran: -150000 }), "120000 D 50000 ; 119000 C 50000", "bénéfice inférieur au report débiteur");
assert.strictEqual(affecte({ resultat: -800000, ran: 300000 }), "110000 D 300000 ; 119000 D 500000 ; 129000 C 800000", "perte supérieure au report créditeur");
assert.strictEqual(affecte({ resultat: 100000, ran: 200000, dividendes: 250000 }), "120000 D 100000 ; 110000 D 150000 ; 457000 C 250000", "report créditeur entamé");
assert.strictEqual(affecte({ resultat: 100000, prelev: 300000, dividendes: 400000 }), "120000 D 100000 ; 106800 D 300000 ; 457000 C 400000", "prélèvement sur les réserves");
assert.strictEqual(affecte({ resultat: 100000, ran: -40000 }, { ranDebiteur: "110000" }), "120000 D 100000 ; 110000 C 100000", "un seul compte de report à nouveau");
assert.strictEqual(affecte({}), "", "rien à affecter");

console.log("Juridique annuel : contrôles réussis.");
