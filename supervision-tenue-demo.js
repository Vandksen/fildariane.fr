// FEC de démonstration de la Supervision de la tenue : société fictive, exercice 2026 arrêté au 30/09/2026.
// Les anomalies y sont posées volontairement, une par contrôle ; aucune donnée réelle.
(function (racine) {
  "use strict";
  var TITRES = ["JournalCode", "JournalLib", "EcritureNum", "EcritureDate", "CompteNum", "CompteLib", "CompAuxNum", "CompAuxLib",
    "PieceRef", "PieceDate", "EcritureLib", "Debit", "Credit", "EcritureLet", "DateLet", "ValidDate", "Montantdevise", "Idevise"];
  var JOURNAUX = { AN: "A nouveaux", VE: "Ventes", AC: "Achats", BQ: "Banque", CA: "Caisse", OD: "Opérations diverses" };
  var COMPTES = {
    "10100000": "Capital", "40100000": "Fournisseurs", "41100000": "Clients", "42100000": "Personnel rémunérations dues",
    "43100000": "Sécurité sociale", "44551000": "TVA à décaisser", "44566000": "TVA sur autres biens et services",
    "44567000": "Crédit de TVA à reporter", "44571000": "TVA collectée", "47100000": "Compte d'attente",
    "51200000": "Banque", "53000000": "Caisse", "60610000": "Électricité", "60640000": "Fournitures administratives",
    "60680000": "Carburant", "61320000": "Locations immobilières", "62340000": "Cadeaux à la clientèle",
    "62510000": "Voyages et déplacements", "62570000": "Réceptions", "62600000": "Télécommunications",
    "64110000": "Salaires", "64510000": "Cotisations Urssaf", "70600000": "Prestations de services"
  };
  var CLIENTS = { C001: "ATELIER DES QUAIS", C002: "BOULANGERIE DU PARC", C003: "CABINET VERT", C004: "DOMAINE DES TILLEULS" };
  var FOURN = { F001: "ÉNERGIE PLUS", F002: "SCI DU MARCHÉ", F003: "BUREAU PLUS", F004: "GARAGE CENTRAL", F005: "VOYAGES ET CIE", F006: "MAISON DU CADEAU", F007: "STATION DU PONT" };

  function texte() {
    var lignes = [TITRES.join("\t")], num = { };
    var tvaCollectee = {}, tvaDeductible = {};
    function d2(n) { return (n < 10 ? "0" : "") + n; }
    function dt(m, j) { return "2026" + d2(m) + d2(j); }
    function mt(c) { return c ? (Math.floor(c / 100) + "," + d2(c % 100)) : "0,00"; }
    function ecr(journal, date, piece, libelle, mouvements, pieceDate) {
      num[journal] = (num[journal] || 0) + 1;
      var n = journal + d2(Math.floor(num[journal] / 100)) + d2(num[journal] % 100);
      var mois = +date.substr(4, 2);
      mouvements.forEach(function (x) {
        var compte = x[0], aux = x[1] || "";
        lignes.push([journal, JOURNAUX[journal], n, date, compte, COMPTES[compte], aux, aux ? (CLIENTS[aux] || FOURN[aux]) : "",
          piece, pieceDate || date, x[4] || libelle, mt(x[2]), mt(x[3]), x[5] || "", x[5] ? x[6] : "", date, "", ""].join("\t"));
        if (journal !== "OD" || compte.indexOf("4457") !== 0) {
          if (compte.indexOf("4457") === 0) tvaCollectee[mois] = (tvaCollectee[mois] || 0) + x[3] - x[2];
        }
        if (journal !== "OD" && compte.indexOf("4456") === 0) tvaDeductible[mois] = (tvaDeductible[mois] || 0) + x[2] - x[3];
      });
    }
    var lettre = 0;
    function code() { lettre++; var s = ""; var n = lettre; do { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } while (n > 0); return s; }

    // À nouveaux
    ecr("AN", dt(1, 1), "AN", "Reprise des soldes", [["51200000", "", 1000000, 0], ["53000000", "", 30000, 0], ["10100000", "", 0, 1030000]]);

    // Ventes : FA0001 à FA0027 (trois par mois), règlement le mois suivant
    for (var n = 1; n <= 27; n++) {
      if (n === 12) continue;                                  // 21 : trou dans la numérotation
      var m = Math.ceil(n / 3), jour = [5, 15, 25][(n - 1) % 3];
      var cli = "C00" + ((n - 1) % 4 + 1), piece = "FA" + ("000" + n).slice(-4);
      var ht = 100000 + 25000 * (n % 4), tva = Math.round(ht * 0.2), ttc = ht + tva;
      var pieceDate = n === 16 ? "20251228" : null;            // 24 : pièce datée hors exercice
      var mv;
      if (n === 10) { tva = 0; ttc = ht; }                     // 23 : vente sans TVA
      if (n === 14) { tva = 28500; ttc = ht + tva; }           // 71 : taux de 19 %
      var ttcSaisi = n === 8 ? ttc + 10000 : ttc;              // 22 : TTC mal saisi
      var paye = m <= 7 && n !== 4 && n !== 8;                 // 41 : FA0004 et FA0008 restent ouvertes
      var lt = paye && n !== 18 ? code() : "";                // 42 : FA0018 payée mais non lettrée
      mv = [["41100000", cli, ttcSaisi, 0, null, lt, lt ? dt(m + 1, 10) : ""], ["70600000", "", 0, ht]];
      if (tva) mv.push(["44571000", "", 0, tva]);
      ecr("VE", dt(m, jour), piece, "Facture " + piece, mv, pieceDate);
      if (n === 20) ecr("VE", dt(m, jour), piece, "Facture " + piece, mv.map(function (x) { return x.slice(0, 5); })); // 21 et 32 : double saisie
      if (paye) ecr("BQ", dt(m + 1, 10), "REM" + n, "Règlement " + piece, [["51200000", "", ttc, 0], ["41100000", cli, 0, ttc, null, lt, lt ? dt(m + 1, 10) : ""]]);
    }

    // Achats récurrents, réglés et lettrés
    for (m = 1; m <= 9; m++) {
      [["F001", "60610000", 20000, 5], ["F002", "61320000", 150000, 1]].forEach(function (a) {
        // Le loyer garde chaque mois la même référence générique « Bail » : ce n'est pas un doublon (31).
        var l = code(), t = Math.round(a[2] * 0.2), p = a[0] === "F002" ? "Bail" : a[0] + "-" + d2(m);
        ecr("AC", dt(m, a[3]), p, "Facture " + FOURN[a[0]], [[a[1], "", a[2], 0], ["44566000", "", t, 0], ["40100000", a[0], 0, a[2] + t, null, l, dt(m, a[3] + 5)]]);
        ecr("BQ", dt(m, a[3] + 5), "PRLV" + p, "Prélèvement " + FOURN[a[0]], [["40100000", a[0], a[2] + t, 0, null, l, dt(m, a[3] + 5)], ["51200000", "", 0, a[2] + t]]);
      });
    }
    // 71 : achat à taux mêlés (5,5 % et 20 % sur une seule ligne de charge) : pas d'alerte ;
    // achat dont la TVA dépasse 20 % de la charge : alerte
    ecr("AC", dt(5, 6), "EP-4410", "Fournitures épicerie", [["60610000", "", 20000, 0], ["44566000", "", 1500, 0], ["40100000", "F001", 0, 21500]]);
    ecr("AC", dt(8, 22), "EP-5120", "Petit matériel", [["60610000", "", 1000, 0], ["44566000", "", 900, 0], ["40100000", "F001", 0, 1900]]);
    // 31 : facture d'achat saisie deux fois à deux jours d'intervalle
    ecr("AC", dt(3, 10), "BP-778", "Fournitures bureau", [["60640000", "", 15000, 0], ["44566000", "", 3000, 0], ["40100000", "F003", 0, 18000]]);
    ecr("AC", dt(3, 12), "BP778", "Fournitures bureau", [["60640000", "", 15000, 0], ["44566000", "", 3000, 0], ["40100000", "F003", 0, 18000]]);
    // 43 : fournisseur payé deux fois
    var lg = code();
    ecr("AC", dt(4, 8), "GC-112", "Entretien véhicule", [["60680000", "", 50000, 0], ["44566000", "", 10000, 0], ["40100000", "F004", 0, 60000, null, lg, dt(4, 20)]]);
    ecr("BQ", dt(4, 20), "VIR GC-112", "Virement GARAGE CENTRAL", [["40100000", "F004", 60000, 0, null, lg, dt(4, 20)], ["51200000", "", 0, 60000]]);
    ecr("BQ", dt(5, 3), "VIR GC-112", "Virement GARAGE CENTRAL", [["40100000", "F004", 60000, 0], ["51200000", "", 0, 60000]]);
    // 72 : TVA déduite sur cadeaux, hôtel et essence
    var lc = code();
    ecr("AC", dt(6, 10), "MC-55", "Coffrets cadeaux clients", [["62340000", "", 50000, 0], ["44566000", "", 10000, 0], ["40100000", "F006", 0, 60000, null, lc, dt(6, 30)]]);
    ecr("BQ", dt(6, 30), "VIR MC-55", "Virement MAISON DU CADEAU", [["40100000", "F006", 60000, 0, null, lc, dt(6, 30)], ["51200000", "", 0, 60000]]);
    var lh = code();
    ecr("AC", dt(7, 2), "VC-301", "Hôtel Lyon salon", [["62510000", "", 10000, 0, "Hôtel Lyon salon 2 nuitées"], ["44566000", "", 1000, 0], ["40100000", "F005", 0, 11000, null, lh, dt(7, 5)]]);
    ecr("BQ", dt(7, 5), "CB VC-301", "Carte VOYAGES ET CIE", [["40100000", "F005", 11000, 0, null, lh, dt(7, 5)], ["51200000", "", 0, 11000]]);
    var le = code();
    ecr("AC", dt(8, 4), "SP-9021", "Essence SP95 véhicule", [["60680000", "", 8000, 0, "Essence SP95 véhicule"], ["44566000", "", 1600, 0], ["40100000", "F007", 0, 9600, null, le, dt(8, 4)]]);
    ecr("BQ", dt(8, 4), "CB SP-9021", "Carte STATION DU PONT", [["40100000", "F007", 9600, 0, null, le, dt(8, 4)], ["51200000", "", 0, 9600]]);

    // 33 : prélèvement importé deux fois
    ecr("BQ", dt(5, 15), "PRLV", "PRLV FREE MOBILE", [["62600000", "", 3599, 0], ["51200000", "", 0, 3599]]);
    ecr("BQ", dt(5, 15), "PRLV", "PRLV FREE MOBILE", [["62600000", "", 3599, 0], ["51200000", "", 0, 3599]]);
    // 61 et 62 : virement reçu non identifié, qui correspond à FA0004 (1 200 €)
    ecr("BQ", dt(8, 12), "VIR", "VIR RECU REF 88812", [["51200000", "", 120000, 0], ["47100000", "", 0, 120000]]);

    // Caisse : 51 solde créditeur le 10/02, 52 solde au-delà de 5 000 € en juin
    ecr("CA", dt(2, 10), "TK-1", "Repas d'affaires", [["62570000", "", 40000, 0], ["53000000", "", 0, 40000]]);
    ecr("CA", dt(2, 20), "Z-0220", "Ventes comptant février", [["53000000", "", 120000, 0], ["70600000", "", 0, 100000], ["44571000", "", 0, 20000]]);
    ecr("CA", dt(6, 12), "Z-0612", "Ventes comptant juin", [["53000000", "", 600000, 0], ["70600000", "", 0, 500000], ["44571000", "", 0, 100000]]);

    // 81 : paie mensuelle, avril manquant
    for (m = 1; m <= 8; m++) {
      if (m === 4) continue;
      var fin = new Date(Date.UTC(2026, m, 0)).getUTCDate();
      ecr("OD", dt(m, fin), "PAIE" + d2(m), "Paie " + ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août"][m - 1],
        [["64110000", "", 300000, 0], ["64510000", "", 130000, 0], ["43100000", "", 0, 200000], ["42100000", "", 0, 230000]]);
    }
    // 82 et 73 : OD de TVA mensuelles, juin manquante, mars déclarée avec 100 € de moins
    var noms = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août"];
    for (m = 1; m <= 8; m++) {
      if (m === 6) continue;
      var col = tvaCollectee[m] || 0, ded = tvaDeductible[m] || 0;
      if (m === 3) col -= 10000;
      var solde = col - ded, fin2 = new Date(Date.UTC(2026, m, 0)).getUTCDate();
      var mv2 = [["44571000", "", col, 0], ["44566000", "", 0, ded]];
      if (solde >= 0) mv2.push(["44551000", "", 0, solde]); else mv2.push(["44567000", "", -solde, 0]);
      ecr("OD", dt(m, fin2), "CA3-" + d2(m), "TVA " + noms[m - 1] + " 2026", mv2);
    }
    // Fin de la période : une écriture au 30/09 fixe la date d'arrêté
    ecr("BQ", dt(9, 30), "FRAIS", "Frais bancaires septembre", [["62600000", "", 1500, 0], ["51200000", "", 0, 1500]]);
    return lignes.join("\r\n") + "\r\n";
  }

  var api = { nom: "999999999FEC20261231.txt", texte: texte };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.DemoSupervisionTenue = api;
})(typeof window !== "undefined" ? window : this);
