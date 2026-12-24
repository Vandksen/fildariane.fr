// Contrôles du moteur des taxes sur l'affectation des véhicules de tourisme (ex-TVS).
// À lancer depuis la racine du dépôt : node scripts/controle-tvs.js
// Montants recalculés à la main et exemples publiés du BOFiP (sources/BOI-AIS-MOB-10-30-20-20250528.pdf).
"use strict";
var T = require("../tvs-moteur.js");
var echecs = 0;
function verifie(nom, obtenu, attendu) {
  var bon = obtenu === attendu;
  if (!bon) echecs++;
  console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : obtenu " + obtenu + ", attendu " + attendu));
}
function tarif(annee, cle, g) { return T.detailCO2(T.BAREMES[annee][cle], g).reduce(function (t, x) { return t + x.montant; }, 0); }
function vp(o) {
  var v = { annee: 2026, b: { a: 2022, m: 6, j: 28 }, categorie: "M1", genre: "VP", energie: "ES", co2: 120, cv: 7, reception: true,
            detention: "propriete", periodes: [{}] };
  Object.keys(o || {}).forEach(function (k) { v[k] = o[k]; });
  return v;
}

// --- Barème WLTP ---
verifie("WLTP 2025, 100 g/km : 193 € (exemple du BOFiP)", tarif(2025, "wltp", 100), 193);
verifie("WLTP 2026, 100 g/km : 213 € (exemple du BOFiP)", tarif(2026, "wltp", 100), 213);
verifie("WLTP 2027, 100 g/km : 232 € (exemple du BOFiP)", tarif(2027, "wltp", 100), 232);
verifie("WLTP 2025, 120 g/km : 333 €", tarif(2025, "wltp", 120), 333);
verifie("WLTP 2026, 120 g/km : 383 €", tarif(2026, "wltp", 120), 383);
verifie("WLTP 2026, 130 g/km : 683 €", tarif(2026, "wltp", 130), 683);
verifie("WLTP 2027, 130 g/km : 932 €", tarif(2027, "wltp", 130), 932);
verifie("WLTP 2026, 4 g/km : 0 €", tarif(2026, "wltp", 4), 0);
verifie("WLTP 2026, 5 g/km : 1 €", tarif(2026, "wltp", 5), 1);
verifie("WLTP 2026, 0 g/km : 0 €", tarif(2026, "wltp", 0), 0);
// 166 g/km en 2026 : 41 + 16 + 96 + 80 + 200 + 1000 + 1200 + 65.
verifie("WLTP 2026, 166 g/km : 2 698 €", tarif(2026, "wltp", 166), 2698);
// --- Barème NEDC ---
// 2026, 100 g/km : 34 x 1 + 7 x 2 + 26 x 3 + 17 x 4 + 13 x 10.
verifie("NEDC 2026, 100 g/km : 324 €", tarif(2026, "nedc", 100), 324);
verifie("NEDC 2027, 33 g/km : 33 € (pas de tranche à 0 €)", tarif(2027, "nedc", 33), 33);
// --- Puissance administrative ---
// 2026, 7 CV : 3 x 2 000 + 3 x 3 000 + 1 x 4 500.
verifie("Puissance administrative 2026, 7 CV : 19 500 €", T.detailPA(T.BAREMES[2026].pa, 7).reduce(function (t, x) { return t + x.montant; }, 0), 19500);

// --- Véhicule complet ---
var r = T.calcule(vp()), r2;
verifie("Essence 2022, 120 g/km, année 2026 entière : barème WLTP", r.methode.cle, "wltp");
verifie("… taxe CO2 383,00 €", r.taxeCO2, 38300);
verifie("… catégorie polluants 1", r.categorie.cle, "1");
// 100 € x 59 / 365 + 130 € x 306 / 365 = 125,15 €.
verifie("… taxe polluants 2026 : 125,15 € (tarif relevé au 1er mars) (montant exact)", r.exactPolluants, 12515);
r = T.calcule(vp({ energie: "GO", periodes: [{ debut: { a: 2026, m: 7, j: 1 }, fin: { a: 2026, m: 12, j: 31 } }] }));
verifie("Gazole, 184 jours en 2026 : catégorie la plus polluante", r.categorie.cle, "autre");
verifie("… 184 jours", r.jours, 184);
verifie("… taxe CO2 = 383 x 184 / 365 (montant exact)", r.exactCO2, Math.round(38300 * 184 / 365));
verifie("… taxe polluants = 650 x 184 / 365 (montant exact)", r.exactPolluants, Math.round(65000 * 184 / 365));
r = T.calcule(vp({ b: { a: 2018, m: 3, j: 1 }, co2: 100 }));
verifie("Première immatriculation 2018 : barème NEDC", r.methode.cle, "nedc");
r = T.calcule(vp({ b: { a: 2003, m: 3, j: 1 }, energie: "ES" }));
verifie("Première immatriculation 2003 : puissance administrative", r.methode.cle, "pa");
verifie("… essence avant 2011 sans norme Euro : la plus polluante", r.categorie.cle, "autre");
r = T.calcule(vp({ energie: "EL", co2: 0 }));
verifie("Électrique : taxe CO2 nulle", r.taxeCO2, 0);
verifie("Électrique : catégorie E, taxe polluants nulle", r.taxePolluants, 0);
r = T.calcule(vp({ ei: true }));
verifie("Entreprise individuelle : rien à payer", r.total, 0);
r = T.calcule(vp({ e85: true, energie: "FE", co2: 140 }));
verifie("E85, 140 g/km : 84 g/km retenus", r.co2.retenu, 84);
r = T.calcule(vp({ categorie: "N1", genre: "CTTE", carrosserie: "BB", places: 3 }));
verifie("Camionnette 3 places : non soumise", r.soumis.oui, false);
r = T.calcule(vp({ categorie: "N1", genre: "CTTE", carrosserie: "PICK UP", places: 5, cv: 10 }));
verifie("Pick-up 5 places immatriculé en 2022 : soumis, barème WLTP (CIBS art. L. 421-119-1, sans distinction M1 / N1)", r.soumis.oui && r.methode.cle, "wltp");
r = T.calcule(vp({ categorie: "N1", genre: "CTTE", carrosserie: "PICK UP", places: 5, b: { a: 2003, m: 5, j: 1 }, cv: 10 }));
verifie("Pick-up 5 places immatriculé en 2003 : barème puissance administrative", r.methode.cle, "pa");
r = T.calcule(vp({ categorie: "N1G", genre: "CTTE", carrosserie: "BB", places: 5, b: { a: 2026, m: 2, j: 1 } }));
verifie("Camion hors route N1G de 5 places immatriculé en 2026 : véhicule de tourisme (BOI-AIS-MOB-10-10 § 120)", r.soumis.oui, true);
r = T.calcule(vp({ carrosserie: "DERIV VP" }));
verifie("M1 « DERIV VP » : pas un véhicule de tourisme (BOI-AIS-MOB-10-10 § 90)", r.soumis.oui, false);
r = T.calcule(vp({ periodes: [{ debut: { a: 2026, m: 1, j: 1 }, fin: { a: 2026, m: 6, j: 30 } }, { debut: { a: 2026, m: 6, j: 1 }, fin: { a: 2026, m: 7, j: 31 } }] }));
verifie("Périodes qui se chevauchent : 212 jours comptés une fois", r.jours, 212);

// --- Exemples chiffrés du BOFiP (BOI-AIS-MOB-10-30-20-20250528, § 230, exemples 1 et 2) ---
// Véhicule WLTP de 100 g/km acquis le 1er mars 2024 par l'entreprise A.
function wltp100(o) { return vp(Object.assign({ b: { a: 2024, m: 3, j: 1 }, co2: 100, energie: "ES" }, o)); }
r = T.calcule(wltp100({ annee: 2025, periodes: [{ debut: { a: 2025, m: 1, j: 1 }, fin: { a: 2025, m: 12, j: 6 } }] }));
verifie("BOFiP ex. 2 — 2025, 340 jours sur 365 (25 jours de fourrière)", r.jours, 340);
verifie("BOFiP ex. 2 — 2025 : 193 x 340 / 365 = 179,78 € (montant exact)", r.exactCO2, 17978);
r = T.calcule(wltp100({ periodes: [{ debut: { a: 2026, m: 1, j: 1 }, fin: { a: 2026, m: 3, j: 31 } }] }));
verifie("BOFiP ex. 2 — 2026, entreprise A, 90 jours : 213 x 90 / 365 = 52,52 € (montant exact)", r.exactCO2, 5252);
r = T.calcule(wltp100({ periodes: [{ debut: { a: 2026, m: 4, j: 1 }, fin: { a: 2026, m: 12, j: 31 } }] }));
verifie("BOFiP ex. 2 — 2026, entreprise B, 275 jours : 213 x 275 / 365 = 160,48 € (montant exact)", r.exactCO2, 16048);
r = T.calcule(wltp100({ annee: 2027 }));
verifie("BOFiP ex. 2 — 2027, année entière : 232 € (avant la moitié exonérée de l'exemple)", r.taxeCO2, 23200);
// § 290 : catégorie 1, véhicule d'un salarié, 30 000 km remboursés -> coefficient 50 % ; 100 € x 50 %
// (l'exemple réduit encore de 25 % pour l'usage agricole exonéré : 32,50 €).
r = T.calcule(vp({ annee: 2025, detention: "salarie", km: 30000 }));
verifie("BOFiP § 290 — salarié, 30 000 km : coefficient 50 %", r.coefficient, 50);
verifie("BOFiP § 290 — taxe polluants 2025 : 100 x 50 % = 50 €", r.taxePolluants, 5000);

// --- Barème choisi selon l'affectation avant 2006 (CIBS art. L. 421-119-1, 2° ; BOFiP § 210) ---
r = T.calcule(vp({ b: { a: 2005, m: 3, j: 1 }, co2: 150, cv: 8 }));
verifie("Réception européenne, immatriculé en 2005 : barème NEDC", r.methode.cle, "nedc");
r = T.calcule(vp({ b: { a: 2005, m: 3, j: 1 }, co2: 150, cv: 8, avant2006: true }));
verifie("… mais déjà affecté par l'entreprise avant 2006 : puissance administrative", r.methode.cle, "pa");

// --- Superéthanol E85 (CIBS art. L. 421-125 ; BOFiP § 240) ---
r = T.calcule(vp({ energie: "FL", co2: 140 }));
verifie("Code énergie FL (superéthanol-électricité) : abattement E85 sans cocher la case", r.co2.retenu, 84);
r = T.calcule(vp({ energie: "FE", co2: 260 }));
verifie("E85 au-delà de 250 g/km : pas d'abattement", r.co2.retenu, 260);
r = T.calcule(vp({ energie: "FE", b: { a: 2003, m: 1, j: 1 }, cv: 7 }));
verifie("E85, puissance administrative 7 CV : 5 CV retenus", r.co2.retenu, 5);
// 2026, 5 CV : 3 x 2 000 + 2 x 3 000.
verifie("… tarif 2026 : 12 000 €", r.co2.tarif, 12000);
r = T.calcule(vp({ energie: "FE", b: { a: 2003, m: 1, j: 1 }, cv: 13 }));
verifie("E85, 13 CV (plus de 12 CV) : pas d'abattement", r.co2.retenu, 13);

// --- Arrondi de chaque taxe de chaque véhicule à l'euro (CIBS art. L. 131-1 ; BOI-AIS-MOB-10-30-10 § 150) ---
r = T.calcule(wltp100({ annee: 2025, periodes: [{ debut: { a: 2025, m: 1, j: 1 }, fin: { a: 2025, m: 12, j: 6 } }] }));
verifie("BOFiP ex. 2 — 2025 : 179,78 € arrondi à 180 €", r.taxeCO2, 18000);
r = T.calcule(vp());
verifie("Taxe polluants 2026 : 125,15 € arrondi à 125 €", r.taxePolluants, 12500);
verifie("0,50 € compte pour 1 : 125,50 € donne 126 €", T.arrondiEuro(12550), 12600);
verifie("0,49 € est négligé : 125,49 € donne 125 €", T.arrondiEuro(12549), 12500);

// Un seul arrondi, du montant exact à l'euro : 66 x 47 / 365 = 8,4986 donne 8 €, pas 8,50 € puis 9 €.
r = T.calcule(vp({ b: { a: 2014, m: 6, j: 12 }, energie: "GO", co2: 50, periodes: [{ debut: { a: 2026, m: 1, j: 1 }, fin: { a: 2026, m: 2, j: 16 } }] }));
verifie("NEDC 50 g, 47 jours : 8,4986 € arrondi à 8 €", r.taxeCO2, 800);
var affiche = function (c) { return (c / 100).toFixed(2).replace(".", ","); };
verifie("… montant exact affiché avec 4 décimales", T.texteExact(r.fractionCO2[0], r.fractionCO2[1], affiche), "8,4986");
verifie("Montant exact courant : 2 décimales", T.texteExact(19300 * 340, 36500, affiche), "179,78");
var faux = 0;
for (var tf = 1; tf <= 3000; tf++) for (var jj = 1; jj <= 365; jj += 7) {
  // Reste entier de la division : 0,5 € et plus compte pour 1.
  var n = tf * jj, attendu = (n - n % 365) / 365 + (2 * (n % 365) >= 365 ? 1 : 0);
  if (T.texteExact(n, 365, affiche) !== affiche(Math.round(n * 100 / 365)) && Math.abs(n / 365 - Math.floor(n / 365) - 0.5) > 0.006) faux++;
  if (Math.floor((2 * n + 365) / 730) !== attendu) faux++;
}
verifie("Arrondi à l'euro sur 159 000 cas : sans écart", faux, 0);

// --- Hybride électricité-hydrogène : exonéré, sans l'alerte des hybrides taxés (BOI-AIS-MOB-10-10 § 410) ---
["HE", "HH"].forEach(function (c) {
  r = T.calcule(vp({ energie: c, co2: 0 }));
  verifie("Énergie " + c + " : 0 € et aucune alerte", r.total + "/" + r.alertes.length, "0/0");
});
verifie("Hybride essence (EE) : alerte de fin d'exonération conservée", T.calcule(vp({ energie: "EE" })).alertes.length, 1);

// --- Camion hors route N1G (BOI-AIS-MOB-10-10 § 120 et 150) ---
r = T.calcule(vp({ categorie: "N1G", genre: "CTTE", carrosserie: "CAMION", places: 5, b: { a: 2026, m: 2, j: 1 }, energie: "GO", co2: 200,
                   periodes: [{ debut: { a: 2026, m: 2, j: 1 }, fin: null }] }));
verifie("N1G « Camion » de 5 places de 2026 : soumis, rien à vérifier", r.soumis.oui + "/" + r.soumis.aVerifier, "true/false");
verifie("N1G de 5 places immatriculé en 2025 : non soumis", T.soumis({ categorie: "N1G", genre: "CTTE", carrosserie: "CAMION", places: 5, b: { a: 2025, m: 12, j: 31 } }).oui, false);

// --- Camion pick-up saisi par son code J.2 (BOI-AIS-MOB-10-10 § 110) ---
["N1", "N1G"].forEach(function (j) {
  verifie(j + ", J.2 = BE, 5 places : soumis", T.soumis(vp({ categorie: j, genre: "CTTE", carrosserie: "BE", places: 5 })).oui, true);
  verifie(j + ", J.2 = BE, 3 places : non soumis", T.soumis(vp({ categorie: j, genre: "CTTE", carrosserie: "BE", places: 3 })).oui, false);
});

// --- Véhicules M1 à usage spécial (BOI-AIS-MOB-10-10 § 40, 60 et 90) ---
["SA", "SB", "SC", "SD", "SG"].forEach(function (code) {
  r = T.calcule(vp({ genre: "VASP", carrosserie: code, energie: "GO", co2: 180 }));
  verifie("M1 à usage spécial, J.2 = " + code + " : non soumis, 0 €", r.soumis.oui + "/" + r.total, "false/0");
});
r = T.calcule(vp({ genre: "VASP", carrosserie: "SH", energie: "GO", co2: 180 }));
verifie("M1 accessible en fauteuil roulant (SH) : véhicule de tourisme exonéré", r.soumis.oui + "/" + r.total + "/" + !!r.exoneration, "true/0/true");
["AMBULANCE", "CARAVANE", "FG FUNER", ""].forEach(function (j3) {
  r = T.calcule(vp({ genre: "VASP", carrosserie: j3, energie: "GO", co2: 180 }));
  verifie("M1 VASP « " + j3 + " », J.2 inconnue : J.2 à vérifier", r.soumis.oui + "/" + r.soumis.aVerifier, "true/true");
});
verifie("M1 VASP « DERIV VP » : toujours non soumis", T.soumis(vp({ genre: "VASP", carrosserie: "DERIV VP" })).oui, false);
r = T.calcule(vp({ carrosserie: "CI" }));
verifie("M1 VP « CI » : soumis, rien à vérifier", r.soumis.oui + "/" + !!r.soumis.aVerifier, "true/false");

// --- Champs nécessaires au calcul non renseignés ---
r = T.calcule(vp({ co2: "" }));
verifie("CO2 vide (barème WLTP) : champ manquant co2", r.manquants.join(","), "co2");
r = T.calcule(vp({ b: { a: 2003, m: 1, j: 1 }, cv: "" }));
verifie("Puissance vide (barème puissance administrative) : champ manquant cv", r.manquants.join(","), "cv");
r = T.calcule(vp({ b: null, energie: "" }));
verifie("Date B et énergie vides : champs manquants b et energie", r.manquants.join(","), "b,energie");
r = T.calcule(vp({ energie: "EL", co2: "" }));
verifie("Électrique sans CO2 renseigné : rien ne manque, taxe nulle", r.manquants.length + "/" + r.total, "0/0");
// Exonéré ou non soumis : la taxe est nulle sans le CO2, l'énergie ou la puissance ; la date B reste demandée.
r = T.calcule(vp({ co2: "", energie: "GO", exoneration: "transport" }));
verifie("Taxi sans CO2 : exonéré, rien ne manque", [r.blocage, r.manquants.length, r.total, r.soumis.oui].join("/"), "/0/0/true");
r = T.calcule(vp({ co2: "", energie: "GO", categorie: "N1", genre: "CTTE", carrosserie: "FOURGON", places: "3" }));
verifie("Fourgon N1 sans CO2 : non soumis, rien ne manque", [r.blocage, r.manquants.length, r.total, r.soumis.oui].join("/"), "/0/0/false");
r = T.calcule(vp({ co2: "", b: null, categorie: "N1G", genre: "CTTE", carrosserie: "CAMION", places: "5" }));
verifie("N1G de 5 places sans date B : toujours incomplet", r.manquants.join(","), "b");
verifie("Taxi avec CO2 : montant exonéré toujours chiffré", T.calcule(vp({ exoneration: "transport" })).exonereCO2, 38300);

// --- Véhicules de salariés ---
r = T.calcule(vp({ detention: "salarie", km: 20000 }));
verifie("Salarié, 20 000 km remboursés : coefficient 25 %", r.coefficient, 25);
verifie("… taxe CO2 = 383 x 25 % (montant exact)", r.exactCO2, 9575);
r2 = T.calcule(vp({ detention: "salarie", km: 30000, periodes: [{ debut: { a: 2026, m: 7, j: 1 }, fin: { a: 2026, m: 12, j: 31 } }] }));
verifie("Salarié pris en charge 184 jours, 30 000 km : 383 x 184 / 365 x 50 % (BOI-AIS-MOB-10-30-10 § 260) (montant exact)", r2.exactCO2, Math.round(38300 * 184 / 365 * 0.5));
verifie("… taxe polluants 2026, catégorie 1 : 130 x 184 / 365 x 50 % (montant exact)", r2.exactPolluants, Math.round(13000 * 184 / 365 * 0.5));
var t = T.parc([r, T.calcule(vp())]);
verifie("Parc : abattement de 15 000 € absorbe la part du salarié", t.abattement, r.total);
verifie("Parc : taxe CO2 déclarée arrondie à l'euro", t.co2Declare, 38300);

// --- Dates d'affectation contradictoires : signalées, calcul inchangé ---
var d2026 = function (j, m, an) { return { a: an || 2026, m: m, j: j }; };
var go = { b: d2026(1, 7), energie: "GO", co2: 180 };
r = T.calcule(vp(Object.assign({}, go, { periodes: [{ debut: null, fin: null }] })));
verifie("B au 01/07/2026, période vide : alerte, 4 234 €", r.datesAVerifier.length + "/" + r.alertes.length + "/" + r.total, "1/1/423400");
r = T.calcule(vp(Object.assign({}, go, { periodes: [{ debut: d2026(1, 7), fin: null }] })));
verifie("… début au 01/07/2026 : aucune alerte, 2 147 €", r.alertes.length + "/" + r.total, "0/214700");
r = T.calcule(vp(Object.assign({}, go, { b: d2026(5, 1, 2027), periodes: [] })));
verifie("B postérieure à l'année : alerte", r.datesAVerifier.length, 1);
verifie("B au 1er janvier de l'année, période vide : aucune alerte", T.calcule(vp({ b: d2026(1, 1) })).alertes.length, 0);
verifie("Électrique immatriculé en cours d'année (0 €) : aucune alerte", T.calcule(vp({ b: d2026(1, 7), energie: "EL" })).alertes.length, 0);
r = T.calcule(vp({ b: d2026(1, 1, 2022), energie: "GO", co2: 180, periodes: [{ debut: d2026(1, 1), fin: d2026(31, 3) }, { debut: d2026(1, 9), fin: d2026(31, 12, 2025) }] }));
verifie("Période 2 inversée : alerte, 90 jours", r.datesAVerifier.length + "/" + r.jours, "1/90");
r = T.calcule(vp({ detention: "salarie", km: 50000, periodes: [{ debut: d2026(1, 9), fin: d2026(31, 3) }] }));
verifie("Salarié, seule période inversée : alerte de dates et aucun jour", r.datesAVerifier.length + "/" + r.alertes.length + "/" + r.total, "1/2/0");

console.log(echecs ? "\n" + echecs + " contrôle(s) en échec." : "\nTous les contrôles sont bons.");
process.exitCode = echecs ? 1 : 0;
