// Contrôles du moteur des taxes de dépôt de marque.
// À lancer depuis la racine du dépôt : node scripts/controle-marques.js
// Montants recalculés à la main sur la grille INPI du 2 juillet 2026 et le barème EUIPO ;
// échéances INPI d'après l'exemple des directives de renouvellement (dépôt du 3/02/2018).
"use strict";
var M = require("../marques-moteur.js");
var echecs = 0;
function verifie(nom, obtenu, attendu) {
  var bon = JSON.stringify(obtenu) === JSON.stringify(attendu);
  if (!bon) echecs++;
  console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : obtenu " + JSON.stringify(obtenu) + ", attendu " + JSON.stringify(attendu)));
}
function d(a, m, j) { return { a: a, m: m, j: j }; }

// Classes
verifie("classes lues", M.lireClasses("35, 9 et 42, 9").classes, [9, 35, 42]);
verifie("classe hors liste signalée", M.lireClasses("3 ; 46 ; 0").invalides, ["46", "0"]);

// INPI : 190 € + 40 € par classe au-delà de la première
verifie("INPI dépôt 1 classe", M.depot("inpi", 1).total, 19000);
verifie("INPI dépôt 3 classes", M.depot("inpi", 3).total, 27000);
verifie("INPI dépôt 3 classes, une ligne supplémentaire", M.depot("inpi", 3).lignes.length, 2);
verifie("INPI renouvellement 6 classes (exemple INPI : 490 €)", M.renouvellement("inpi", 6).total, 49000);
verifie("INPI supplément de retard 3 classes (50 %)", M.surtaxe("inpi", 3), 18500);

// EUIPO : 850 €, 50 € la 2e classe, 150 € chacune à partir de la 3e
verifie("EUIPO dépôt 1 classe", M.depot("euipo", 1).total, 85000);
verifie("EUIPO dépôt 2 classes", M.depot("euipo", 2).total, 90000);
verifie("EUIPO dépôt 3 classes", M.depot("euipo", 3).total, 105000);
verifie("EUIPO dépôt 5 classes", M.depot("euipo", 5).total, 135000);
verifie("EUIPO surtaxe 3 classes (25 %)", M.surtaxe("euipo", 3), 26250);
verifie("EUIPO surtaxe plafonnée à 1 500 €", M.surtaxe("euipo", 45), 150000);
verifie("aucune classe", M.depot("inpi", 0).total, 0);

// Échéances INPI : dépôt du 3/02/2018 -> expiration 3/02/2028, renouvellement dès le 3/02/2027
var e = M.echeances("inpi", d(2018, 2, 3));
verifie("INPI expiration", e.expiration, d(2028, 2, 3));
verifie("INPI ouverture du renouvellement", e.ouverture, d(2027, 2, 3));
// Six mois à compter du lendemain de l'expiration (R. 712-24 ; exemple des directives INPI, section A, 3.2).
verifie("INPI fin du délai de grâce", e.grace, d(2028, 8, 4));
verifie("INPI fin du délai de grâce, exemple INPI du 9/11/2011", M.echeances("inpi", d(2011, 11, 9)).grace, d(2022, 5, 10));
verifie("INPI fin du délai de grâce, expiration en fin de mois", M.echeances("inpi", d(2026, 6, 30)).grace, d(2037, 1, 1));
verifie("INPI relance à 6 mois", e.relance6, d(2027, 8, 3));
verifie("INPI relance à 3 mois", e.relance3, d(2027, 11, 3));
verifie("délai de priorité", e.priorite, d(2018, 8, 3));
verifie("INPI 14/05/2012 : échéance un samedi", M.echeances("inpi", d(2012, 5, 14)).expirationOuvrable, false);
verifie("INPI dépôt un 29 février", M.echeances("inpi", d(2024, 2, 29)).expiration, d(2034, 2, 28));

// Échéances EUIPO : jour anniversaire (directives EUIPO, partie E, section 4, 7.4.1 et 7.4.2,
// exemple du dépôt du 10/06/2021)
var x = M.echeances("euipo", d(2021, 6, 10));
verifie("EUIPO exemple : ouverture, expiration, grâce", [x.ouverture, x.expiration, x.grace], [d(2030, 12, 11), d(2031, 6, 10), d(2031, 12, 10)]);
var u = M.echeances("euipo", d(2026, 3, 12));
verifie("EUIPO expiration au jour anniversaire", u.expiration, d(2036, 3, 12));
verifie("EUIPO ouverture du renouvellement", u.ouverture, d(2035, 9, 13));
verifie("EUIPO fin du délai de grâce", u.grace, d(2036, 9, 12));
verifie("EUIPO relance à 6 mois, le jour de l'ouverture et non la veille", u.relance6, d(2035, 9, 13));
verifie("EUIPO relance à 3 mois", u.relance3, d(2035, 12, 12));

// Report au premier jour ouvrable (INPI : R. 718-2, jours fériés compris ; EUIPO : directives,
// partie E, section 4, 7.4.1 et 7.4.2). Les dates de validité ne changent pas.
function reports(office, a, m, j) { var y = M.echeances(office, d(a, m, j)); return [y.expirationReport, y.graceReport]; }
verifie("EUIPO 15/11/2026 : samedi 15/11/2036 reporté au lundi", reports("euipo", 2026, 11, 15)[0], d(2036, 11, 17));
verifie("EUIPO 02/05/2026 : grâce du dimanche 02/11/2036 reportée au lundi", reports("euipo", 2026, 5, 2), [null, d(2036, 11, 3)]);
verifie("INPI 14/07/2026 : lundi férié reporté au mardi", reports("inpi", 2026, 7, 14)[0], d(2036, 7, 15));
verifie("INPI 01/05/2026 : jeudi férié reporté au vendredi", reports("inpi", 2026, 5, 1)[0], d(2036, 5, 2));
verifie("INPI 14/04/2026 : lundi de Pâques 2036 reporté au mardi", reports("inpi", 2026, 4, 14)[0], d(2036, 4, 15));
verifie("INPI 22/05/2026 : jeudi de l'Ascension 2036 reporté au vendredi", reports("inpi", 2026, 5, 22)[0], d(2036, 5, 23));
verifie("INPI 25/12/2027 : samedi férié reporté au lundi", M.echeances("inpi", d(2027, 12, 25)).expirationReport, d(2037, 12, 28));
verifie("INPI 12/03/2026 : jour ouvré, pas de report", reports("inpi", 2026, 3, 12)[0], null);
function finValidite(office, date) {
  return M.evenements({ office: office, marque: "X", dateDepot: date, classes: [9] }).filter(function (v) { return v.cle === "expiration"; })[0];
}
var fe = finValidite("euipo", d(2026, 11, 15));
verifie("EUIPO : report écrit dans l'événement, date inchangée", [fe.date, fe.description.indexOf("le 17/11/2036, sous réserve") > 0], [d(2036, 11, 15), true]);
verifie("INPI : report écrit dans l'événement", finValidite("inpi", d(2026, 7, 14)).description.indexOf("le 15/07/2036.") > 0, true);

// Suggestion de classes, d'après la liste officielle des classes (nice-donnees.js)
var N = require("../nice-donnees.js");
function numeros(texte) { return M.suggere(texte, N).map(function (s) { return s.numero; }); }
verifie("Nice : 45 classes", N.classes.length, 45);
verifie("restaurant et traiteur -> 43 en tête", numeros("Restaurant avec service traiteur")[0], 43);
verifie("application mobile et SaaS -> 9 et 42", [9, 42].every(function (k) { return numeros("Application mobile et logiciel SaaS").indexOf(k) >= 0; }), true);
verifie("vêtements vendus en ligne -> 25 et 35", [25, 35].every(function (k) { return numeros("Vêtements vendus en ligne").indexOf(k) >= 0; }), true);
verifie("cave à vins -> 33", numeros("Cave à vins et spiritueux")[0], 33);
verifie("cosmétiques -> 3", numeros("Fabrication de cosmétiques et savons")[0], 3);
verifie("description vide -> rien", numeros("").length, 0);
verifie("menu : recherche par numéro", M.filtreClasses("35", N).map(function (c) { return c.numero; }), [35]);
verifie("menu : recherche par mot sans accent, intitulé en tête", M.filtreClasses("vetements", N)[0].numero, 25);

// Liste alphabétique (nice-liste.js)
var L = require("../nice-liste.js");
verifie("liste : plus de 10 000 indications", L.indications.length > 10000, true);
verifie("liste : numéros de base de 6 chiffres", L.indications.every(function (l) { return /^\d{6}\|.+/.test(l); }), true);
verifie("liste : indication retrouvée par son numéro", M.indication("430010", L).texte, "services de traiteurs");
verifie("liste : astérisque retiré", M.indication("010565", L).texte, "acétate d'alumine");
verifie("recherche : « traiteur » -> services de traiteurs (43)", M.chercheIndications("traiteur", L).map(function (x) { return x.base; }), ["430010"]);
verifie("recherche : plusieurs mots", M.chercheIndications("location voitures", L).every(function (x) { return /location/.test(x.texte) && /voitures/.test(x.texte); }), true);
var sl = M.suggere("Restaurant avec service traiteur", N, 6, L);
verifie("suggestion avec la liste : 43 en tête", sl[0].numero, 43);
verifie("suggestion avec la liste : services de traiteurs proposé", sl[0].indications.some(function (x) { return x.base === "430010"; }), true);
verifie("suggestion avec la liste : agence immobilière -> 36 seule", M.suggere("Agence immobilière", N, 6, L).map(function (s) { return s.numero; }), [36]);
verifie("suggestion avec la liste : boulangerie -> 30 en tête", M.suggere("Boulangerie", N, 6, L)[0].numero, 30);
verifie("suggestion avec la liste : vêtements vendus en ligne -> 25 et 35", [25, 35].every(function (k) { return M.suggere("Vêtements vendus en ligne", N, 6, L).some(function (s) { return s.numero === k; }); }), true);
verifie("suggestion avec la liste : « traiteurs » ne rejoint pas « traitement »", M.suggere("traiteur", N, 6, L).some(function (s) { return s.numero === 40; }), false);

// Calendrier
var depot = { office: "inpi", marque: "MIRABELLE, la vraie", client: "MIRABELLE ENTREPRISE", numero: "5012345",
              dateDepot: d(2026, 12, 2), classes: [29, 43], priorite: true };
var ics = M.calendrier([depot, Object.assign({}, depot, { office: "euipo", priorite: false })], new Date(Date.UTC(2026, 11, 2, 10, 0, 0)));
var lignes = ics.split("\r\n");
verifie("ics : fin de ligne CRLF", /\r\n$/.test(ics) && !/[^\r]\n/.test(ics), true);
verifie("ics : 7 événements (4 INPI, 3 EUIPO)", (ics.match(/BEGIN:VEVENT/g) || []).length, 7);
verifie("ics : lignes de 75 octets au plus", lignes.every(function (l) { return Buffer.byteLength(l, "utf8") <= 75; }), true);
verifie("ics : virgule échappée", ics.replace(/\r\n /g, "").indexOf("MIRABELLE\\, la vraie") > 0, true);
verifie("ics : fin de validité INPI et EUIPO au jour anniversaire", (ics.match(/DTSTART;VALUE=DATE:20361202/g) || []).length, 2);
verifie("ics : identifiants stables", M.calendrier([depot]) .match(/UID:.*/g), M.calendrier([depot]).match(/UID:.*/g));

// 81. Prix d'une classe de plus, affiché au cadre 03 et sur « Ajouter »
var enPlus = function (o, n) { return M.depot(o, n + 1).total - M.depot(o, n).total; };
verifie("classe de plus : INPI, 40 € dès la deuxième", [1, 2, 3].map(function (n) { return enPlus("inpi", n); }), [4000, 4000, 4000]);
verifie("classe de plus : EUIPO, 50 € puis 150 €", [1, 2, 3].map(function (n) { return enPlus("euipo", n); }), [5000, 15000, 15000]);

console.log(echecs ? "\n" + echecs + " échec(s)" : "\nTous les contrôles sont bons.");
process.exit(echecs ? 1 : 0);
