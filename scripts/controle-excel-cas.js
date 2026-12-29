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
  "analyse-achats": [{ nom: "ventes", fait: function () { var n = document.getElementById("nature"); n.value = "ventes"; n.dispatchEvent(new Event("change", { bubbles: true })); } }]
};
