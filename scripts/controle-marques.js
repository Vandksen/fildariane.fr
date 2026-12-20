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
verifie("INPI fin du délai de grâce", e.grace, d(2028, 8, 3));
verifie("INPI relance à 6 mois", e.relance6, d(2027, 8, 3));
verifie("INPI relance à 3 mois", e.relance3, d(2027, 11, 3));
verifie("délai de priorité", e.priorite, d(2018, 8, 3));
verifie("INPI 14/05/2012 : échéance un samedi", M.echeances("inpi", d(2012, 5, 14)).expirationOuvrable, false);
verifie("INPI dépôt un 29 février", M.echeances("inpi", d(2024, 2, 29)).expiration, d(2034, 2, 28));

// Échéances EUIPO : fin du mois de l'anniversaire
var u = M.echeances("euipo", d(2026, 3, 12));
verifie("EUIPO expiration en fin de mois", u.expiration, d(2036, 3, 31));
verifie("EUIPO ouverture du renouvellement", u.ouverture, d(2035, 10, 1));
verifie("EUIPO fin du délai de grâce", u.grace, d(2036, 9, 30));
verifie("EUIPO relance à 6 mois, le jour de l'ouverture et non la veille", u.relance6, d(2035, 10, 1));
verifie("EUIPO relance à 3 mois", u.relance3, d(2035, 12, 31));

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
verifie("ics : fin de validité INPI", ics.indexOf("DTSTART;VALUE=DATE:20361202") > 0, true);
verifie("ics : fin de validité EUIPO", ics.indexOf("DTSTART;VALUE=DATE:20361231") > 0, true);
verifie("ics : identifiants stables", M.calendrier([depot]) .match(/UID:.*/g), M.calendrier([depot]).match(/UID:.*/g));

console.log(echecs ? "\n" + echecs + " échec(s)" : "\nTous les contrôles sont bons.");
process.exit(echecs ? 1 : 0);
