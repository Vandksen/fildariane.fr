// Cas complémentaires de scripts/controle-excel.js : outils sans exemple affiché au départ, et variantes de saisie.
// Chaque « fait » est exécuté dans la page. « seul » : l'exemple de départ n'a pas de résultat, on ne contrôle que le cas.
module.exports = {
  "lettrage-encaissements": [{ nom: "exemple", seul: true, fait: function () { document.getElementById("exemple").click(); } }],
  "juridique-annuel": [{ nom: "exemple", seul: true, fait: function () { document.getElementById("exemple").click(); } }],
  "recap-ca3": [{ nom: "deux mois", seul: true, fait: function () {
    var efi = function (mois, base, taxe) { return ["N° 3310-CA3", "Taxe sur la valeur ajoutée et taxes assimilées  Régime du réel normal – mini réel", "Dénomination : SARL EXEMPLE", "Période d'imposition : " + mois,
      "A  MONTANT DES OPÉRATIONS RÉALISÉES", "A1  Ventes, prestations de services  " + base, "F2  Livraisons intracommunautaires à destination d'une personne assujettie  8 000", "B  DÉCOMPTE DE LA TVA À PAYER", "Base hors taxe  Taxe due",
      "08  Taux normal 20 %  " + base + "  " + taxe, "16  Total de la TVA brute due (lignes 08 à 5B)  " + taxe, "20  Autres biens et services  4 300", "23  Total TVA déductible (lignes 19 à 2C)  4 300"]; };
    var C = window.MoteurCA3, r = C.recapitulatif(C.lire(efi("Janvier 2026", "100 000", "20 000"), "a.pdf").concat(C.lire(efi("Février 2026", "50 000", "10 000"), "b.pdf")));
    window.donneesExcel = function () { return r; };
  } }],
  // Déficit, correction, observation et parts qui ne tombent pas juste au centime.
  "tableau-2072": [{ nom: "déficit", fait: function () {
    var pose = function (e, v) { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
    document.getElementById("ajoutCorrection").click();
    var l = document.getElementById("corrections").lastChild.querySelectorAll("input"); pose(l[0], "615200"); pose(l[l.length - 2], "-47 123,45"); pose(l[l.length - 1], "Travaux payés au notaire");
    ["17", "13", "7,5"].forEach(function (v, i) { pose(document.getElementById("associes").children[i].querySelector("input.droite"), v); });
    pose(document.getElementById("retraitements"), "-1 234,56");
  } }],
  // Perte, exercice précédent (sans raccord : l'écart passe dans les alertes) et lignes à zéro masquées.
  "tableau-flux-tresorerie": [{ nom: "perte et N-1", fait: function () {
    var T = window.MoteurTresorerie, lit = function (t) { return T.analyse(window.MoteurFec.lire(t, "").lignes, {}); }, t = T.exemple(), d = t.split("\n")[1].split("\t"), ligne = function (c, debit, credit) { var l = d.slice(); l[0] = "BQ"; l[1] = "Banque"; l[2] = "9999"; l[3] = l[9] = l[15] = "20261220"; l[4] = c; l[5] = "Compte " + c; l[10] = "Loyers"; l[11] = debit; l[12] = credit; return l.join("\t"); };
    var perte = lit([t, ligne("613200", "90000,37", "0,00"), ligne("512000", "0,00", "90000,37")].join("\n"));
    window.MiniOutils.etatPage().ecrit({ source: { nom: "cas", siren: "" }, base: perte, choix: {}, lecture: [], precedent: { nom: "cas N-1", base: lit(t.replace(/2026/g, "2025")) } });
    var m = document.getElementById("masquer"); m.checked = true; m.dispatchEvent(new Event("change", { bubbles: true }));
  } },
  // Compte 590 compté en trésorerie, frais d'emprunt, avance à une filiale, achat réglé par l'emprunt, clôture inconnue.
  { nom: "590 déplacé et avances", fait: function () {
    var T = window.MoteurTresorerie, t = T.exemple(), d = t.split("\n")[1].split("\t"), n = 9000, l = [t];
    [["BQ", [["481600", "20,00", "0,00"], ["451000", "800,00", "0,00"], ["512000", "0,00", "820,00"]]], ["OD", [["686650", "150,37", "0,00"], ["590000", "0,00", "150,37"]]], ["OD", [["404000", "3000,00", "0,00"], ["164000", "0,00", "3000,00"]]]].forEach(function (x) {
      n++; x[1].forEach(function (y) { var c = d.slice(); c[0] = c[1] = x[0]; c[2] = String(n); c[3] = c[9] = c[15] = "20261220"; c[4] = y[0]; c[5] = "Compte " + y[0]; c[10] = "Divers"; c[11] = y[1]; c[12] = y[2]; l.push(c.join("\t")); });
    });
    window.MiniOutils.etatPage().ecrit({ source: { nom: "cas", siren: "" }, base: T.analyse(window.MoteurFec.lire(l.join("\n"), "").lignes, {}), choix: { 590000: "tresorerie" }, lecture: [] });
  } }],
  "analyse-achats": [{ nom: "ventes", fait: function () { var n = document.getElementById("nature"); n.value = "ventes"; n.dispatchEvent(new Event("change", { bubbles: true })); } }]
};
