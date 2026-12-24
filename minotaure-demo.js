// FEC fictif : aucune donnée réelle. fabrique(annee, change) rend le texte d'un FEC tabulé.
(function (racine) {
  var NOMS = { "101300": "Capital", "106100": "Réserve légale", "110000": "Report à nouveau", "120000": "Résultat de l'exercice", "164000": "Emprunt BANQUE FICTIVE", "205000": "Logiciels", "218300": "Matériel informatique", "280500": "Amortissement des logiciels", "281830": "Amortissement du matériel informatique", "370000": "Stock de marchandises", "401000": "Fournisseurs", "408000": "Fournisseurs, factures non parvenues", "411000": "Clients", "421000": "Personnel, rémunérations dues", "431000": "Urssaf", "437000": "Autres organismes sociaux", "442100": "Prélèvement à la source", "444000": "État, impôt sur les bénéfices", "445510": "TVA à décaisser", "445620": "TVA sur immobilisations", "445660": "TVA déductible", "445710": "TVA collectée", "445860": "TVA sur factures non parvenues", "455000": "Associé compte courant", "467000": "Débiteurs et créditeurs divers", "471000": "Compte d'attente", "512000": "BANQUE FICTIVE", "530000": "Caisse", "603700": "Variation du stock", "606100": "Électricité", "606400": "Fournitures administratives", "607000": "Achats de marchandises", "613200": "Loyers", "616000": "Assurances", "616600": "Assurance emprunt", "622600": "Honoraires", "626000": "Télécommunications", "627000": "Frais bancaires", "635110": "Cotisation foncière", "641100": "Salaires", "644000": "Rémunération du gérant", "645000": "Cotisations sociales", "646000": "Cotisations du gérant", "661100": "Intérêts d'emprunt", "681100": "Dotations aux amortissements", "695000": "Impôt sur les bénéfices", "706000": "Prestations de services", "707000": "Ventes de marchandises" };
  var JX = { AN: "À-nouveaux", AC: "Achats", VE: "Ventes", BQ: "Banque", OD: "Opérations diverses" };
  function c2(n) { return (n < 10 ? "0" : "") + n; }
  function m2(v) { return (v / 100).toFixed(2).replace(".", ","); }
  function fabrique(an, change, fort) {
    var E = [], let_ = 0, nf = 0, F = fort || 1;
    function dt(m, j) { return an + c2(m) + c2(j); }
    function code() { var n = let_++, s = ""; for (var k = 0; k < 3; k++) { s = String.fromCharCode(65 + n % 26) + s; n = Math.floor(n / 26); } return s; }
    // lignes : [compte, débit, crédit, aux, nom, lettrage]
    function ec(j, d, piece, lib, L, dl) { E.push({ j: j, d: d, p: piece, lib: lib, l: L.map(function (q) { return { c: q[0], d: q[1] || 0, k: q[2] || 0, a: q[3] || "", n: q[4] || "", x: q[5] || "", dl: q[5] ? (dl || d) : "" }; }) }); }
    ec("AN", dt(1, 1), "AN" + an, "À-nouveaux", [["101300", 0, 1000000], ["106100", 0, 100000], ["110000", 0, 2150000], ["164000", 0, 2400000], ["218300", 1200000], ["281830", 0, 300000], ["370000", 1500000], ["408000", 0, 60000], ["445860", 10000], ["431000", 0, 90000], ["445510", 0, 120000], ["512000", 3510000]]);
    ec("OD", dt(1, 1), "EXT" + an, "Extourne facture non parvenue Énergie", [["408000", 60000], ["445860", 0, 10000], ["606100", 0, 50000]]);
    var cr = 2400000, tvaPrec = 120000, urPrec = 90000;
    for (var m = 1; m <= 12; m++) {
      var fdm = new Date(Date.UTC(an, m, 0)).getUTCDate(), col = 0, ded = 0, i, ht, t, L;
      for (i = 0; i < 4; i++) {
        nf++; ht = Math.round((350000 + (m * 37 + i * 91) % 60 * 1713) * F); t = Math.round(ht * 0.2); col += t; L = code(); var cl = "C0" + (1 + (m + i) % 5), nc = "CLIENT FICTIF " + (1 + (m + i) % 5), dj = 3 + i * 6;
        ec("VE", dt(m, dj), "F" + an + "-" + ("000" + nf).slice(-4), "Facture " + nc, [["411000", ht + t, 0, cl, nc, L], [i % 2 ? "706000" : "707000", 0, ht], ["445710", 0, t]], dt(m, dj + 5));
        ec("BQ", dt(m, dj + 5), "R" + nf, "Règlement " + nc, [["512000", ht + t], ["411000", 0, ht + t, cl, nc, L]]);
      }
      [["607000", 520000 + m * 1234, "F01", "GROSSISTE FICTIF", 4], ["613200", 90000, "F02", "BAILLEUR FICTIF", 5], ["606400", 8000 + m * 311, "F03", "PAPETERIE FICTIVE", 9], ["626000", 6200, "F04", "TELECOM FICTIF", 11], ["622600", 25000, "F05", "CABINET FICTIF", 12]].forEach(function (a, k) {
        var tv = Math.round(a[1] * 0.2), q = code(); ded += tv;
        ec("AC", dt(m, a[4]), "A" + c2(m) + k, "Facture " + a[3], [[a[0], a[1]], ["445660", tv], ["401000", 0, a[1] + tv, a[2], a[3], q]], dt(m, a[4] + 14));
        ec("BQ", dt(m, a[4] + 14), "V" + c2(m) + k, "Virement " + a[3], [["401000", a[1] + tv, 0, a[2], a[3], q], ["512000", 0, a[1] + tv]]);
      });
      if (m === 6) { ec("AC", dt(6, 17), "A-ORDI", "Ordinateur portable", [["218300", 150000], ["445620", 30000], ["401000", 0, 180000, "F06", "INFORMATIQUE FICTIVE", "ZZA"]], dt(6, 27)); ec("BQ", dt(6, 27), "V-ORDI", "Virement INFORMATIQUE FICTIVE", [["401000", 180000, 0, "F06", "INFORMATIQUE FICTIVE", "ZZA"], ["512000", 0, 180000]]); }
      var im = m === 6 ? 30000 : 0;
      ec("BQ", dt(m, 5), "PRET" + c2(m), "Échéance emprunt", [["164000", 50000], ["661100", Math.round(cr * 0.03 / 12)], ["616600", 1500], ["512000", 0, 51500 + Math.round(cr * 0.03 / 12)]]); cr -= 50000;
      ec("BQ", dt(m, 28), "FB" + c2(m), "Frais de tenue de compte", [["627000", 2500], ["512000", 0, 2500]]);
      ec("BQ", dt(m, 8), "GER" + c2(m), "Rémunération du gérant", [["644000", 200000], ["512000", 0, 200000]]);
      ec("BQ", dt(m, 15), "URS" + c2(m), "Urssaf du mois précédent", [["431000", urPrec], ["512000", 0, urPrec]]);
      ec("BQ", dt(m, 10), "MUT" + c2(m), "Mutuelle santé du personnel", [["645200", 5000], ["512000", 0, 5000]]); ec("BQ", dt(m, 10), "PRV" + c2(m), "Prévoyance du personnel", [["645300", 3000], ["512000", 0, 3000]]);
      ec("BQ", dt(m, 20), "TVA" + c2(m), "Paiement TVA", [["445510", tvaPrec], ["512000", 0, tvaPrec]]);
      ec("OD", dt(m, fdm), "PAIE" + c2(m), "Salaires", [["641100", 210000], ["645000", 48000], ["431000", 0, 90000], ["442100", 0, 5000], ["421000", 0, 163000]]); urPrec = 90000;
      ec("BQ", dt(m, fdm), "SAL" + c2(m), "Virement des salaires", [["421000", 163000], ["442100", 5000], ["512000", 0, 168000]]);
      if (m === 12) { ec("OD", dt(12, 31), "FNP", "Facture non parvenue Énergie", [["606100", 55000], ["445860", 11000], ["408000", 0, 66000]]); }
      ec("OD", dt(m, fdm), "CA3-" + c2(m), "Liquidation TVA", [["445710", col], ["445660", 0, ded]].concat(im ? [["445620", 0, im]] : []).concat([["445510", 0, col - ded - im]])); tvaPrec = col - ded - im;
    }
    ec("BQ", dt(1, 20), "MRP", "Multirisque professionnelle, responsabilité civile comprise", [["616100", 96000], ["512000", 0, 96000]]);
    ec("BQ", dt(12, 15), "CFE", "Cotisation foncière des entreprises", [["635110", 45000], ["512000", 0, 45000]]);
    ec("OD", dt(12, 31), "DOT", "Dotations aux amortissements", [["681100", 415000], ["281830", 0, 415000]]);
    ec("OD", dt(12, 31), "STK", "Variation du stock", [["370000", 0, 1500000], ["370000", 1620000], ["603700", 0, 120000]]);
    var res = 0; E.forEach(function (e) { e.l.forEach(function (l) { if (/^[67]/.test(l.c)) res += l.k - l.d; }); });
    var is = Math.round(Math.min(res, 4250000) * 0.15 + Math.max(0, res - 4250000) * 0.25);
    ec("OD", dt(12, 31), "IS", "Impôt sur les bénéfices", [["695000", is], ["444000", 0, is]]);
    var o = { E: E, ec: ec, dt: dt, NOMS: NOMS, JX: JX, an: an, ecrit: null, texte: null };
    if (change) change(o);
    var ordre = E.map(function (e, k) { return [e, k]; }).sort(function (a, b) { return a[0].d < b[0].d ? -1 : a[0].d > b[0].d ? 1 : a[1] - b[1]; }), num = 0;
    var T = ["JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise"];
    ordre.forEach(function (q) {
      var e = q[0], n = e.num || ++num, v = new Date(Date.UTC(+e.d.slice(0, 4), +e.d.slice(4, 6), 10)), va = e.v || (v.getUTCFullYear() + c2(v.getUTCMonth() + 1) + c2(v.getUTCDate()));
      e.l.forEach(function (l) { T.push([e.j, JX[e.j] || e.j, n, e.d, l.c, l.n2 || NOMS[l.c] || "Compte " + l.c, l.a, l.n, e.p, e.pd || e.d, l.lib || e.lib, m2(l.d), m2(l.k), l.x, l.dl, va, l.dev || "", l.idev || ""].join("\t")); });
    });
    if (o.ecrit) T = o.ecrit(T) || T;
    return T.join("\r\n") + "\r\n";
  }
  if (typeof module !== "undefined" && module.exports) module.exports = fabrique; else racine.FecFictif = fabrique;
})(this);
