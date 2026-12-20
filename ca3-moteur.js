// Moteur du « Récapitulatif des CA3 » : lecture du texte des déclarations de TVA n° 3310-CA3-SD
// (régime réel normal, mensuelle ou trimestrielle) et n° 3517-S-SD, dite CA12 (régime simplifié,
// annuelle), contrôles de cohérence et tableau récapitulatif de l'année.
//
// Deux présentations sont lues :
//   - le récapitulatif imprimé depuis l'espace professionnel d'impots.gouv.fr (dépôt EFI) :
//     numéro de la ligne, libellé, puis le ou les montants (base hors taxe et taxe due) ;
//   - le formulaire imprimé par le logiciel comptable (dépôt EDI) : numéro de la ligne,
//     libellé, code à 4 chiffres de la case (0979, 0207…), puis le ou les montants.
// Une ligne de texte est découpée en cellules aux grands écarts (deux espaces ou plus, comme les
// rend lecteur.js) et chaque montant est rangé sous la dernière ligne de déclaration reconnue à
// sa gauche. Un montant imprimé un peu au-dessus ou au-dessous de son libellé (formulaire d'ACD)
// forme une ligne de texte à lui seul : il est rattaché à la ligne de déclaration voisine restée
// sans montant.
//
// Montants en centimes. Le fichier ne touche pas à la page : il sert au navigateur
// (window.MoteurCA3) comme aux contrôles lancés avec node (scripts/controle-ca3.js).
// Formulaires de référence : CA3 n° 10963*31 (notice n° 50449*29,
// sources/3310-CA3-NOT-SD-2026.pdf) ; CA12 n° 11417 (sources/3517-S-SD-2026.pdf).
(function (racine) {
  "use strict";

  // ---------- Lignes des formulaires ----------
  // [ligne, code de la case, nature, libellé, taux]. Nature : "bt" = base hors taxe et taxe due ;
  // "m" = un montant ; "pct" = un pourcentage. Ordre du formulaire.
  var DEF_CA3 = [
    // Cadre A — opérations taxées (HT)
    ["A1", "0979", "m", "Ventes, prestations de services"],
    ["A2", "0981", "m", "Autres opérations imposables"],
    ["A3", "0044", "m", "Achats de prestations auprès d'un assujetti non établi (art. 283-2)"],
    ["A4", "0056", "m", "Importations (hors produits pétroliers)"],
    ["A5", "0051", "m", "Sorties de régime fiscal suspensif"],
    ["B1", "0048", "m", "Mises à la consommation de produits pétroliers"],
    ["B2", "0031", "m", "Acquisitions intracommunautaires"],
    ["B3", "0030", "m", "Achats d'électricité, de gaz, de chaleur ou de froid imposables en France"],
    ["B4", "0040", "m", "Achats auprès d'un assujetti non établi (art. 283-1)"],
    ["B5", "0036", "m", "Régularisations (opérations taxées)"],
    // Cadre A — opérations non taxées
    ["E1", "0032", "m", "Exportations hors UE"],
    ["E2", "0033", "m", "Autres opérations non imposables"],
    ["E3", "0047", "m", "Ventes à distance taxables dans un autre État membre (B to C)"],
    ["E4", "0052", "m", "Importations (hors produits pétroliers)"],
    ["E5", "0053", "m", "Sorties de régime fiscal suspensif"],
    ["E6", "0054", "m", "Importations placées sous régime fiscal suspensif"],
    ["F1", "0055", "m", "Acquisitions intracommunautaires (non taxées)"],
    ["F2", "0034", "m", "Livraisons intracommunautaires (B to B)"],
    ["F3", "0029", "m", "Livraisons d'électricité, de gaz, de chaleur ou de froid non imposables en France"],
    ["F4", "0049", "m", "Mises à la consommation de produits pétroliers"],
    ["F5", "0050", "m", "Importations de produits pétroliers sous régime fiscal suspensif"],
    ["F6", "0037", "m", "Achats en franchise"],
    ["F7", "0043", "m", "Ventes par un assujetti non établi en France (art. 283-1)"],
    ["F8", "0039", "m", "Régularisations (opérations non taxées)"],
    ["F9", "0061", "m", "Opérations internes entre membres d'un assujetti unique"],
    // Cadre B — TVA brute
    ["08", "0207", "bt", "Taux normal 20 %", 0.20],
    ["09", "0105", "bt", "Taux réduit 5,5 %", 0.055],
    ["9B", "0151", "bt", "Taux réduit 10 %", 0.10],
    ["10", "0201", "bt", "DOM — taux normal 8,5 %", 0.085],
    ["11", "0100", "bt", "DOM — taux réduit 2,1 %", 0.021],
    ["T1", "1120", "bt", "DOM — taux de 1,75 %", 0.0175],
    ["T2", "1110", "bt", "DOM — taux de 1,05 %", 0.0105],
    ["TC", "1090", "bt", "Corse — taux de 13 %", 0.13],
    ["T3", "1081", "bt", "Corse — taux de 10 %", 0.10],
    ["T4", "1050", "bt", "Corse — taux de 2,1 %", 0.021],
    ["T5", "1040", "bt", "Corse — taux de 0,9 %", 0.009],
    ["T6", "1010", "bt", "France continentale — taux de 2,1 %", 0.021],
    ["T7", "0990", "bt", "Retenue de TVA sur droits d'auteur"],
    ["13", "0900", "bt", "Anciens taux"],
    ["P1", "0208", "bt", "Produits pétroliers — taux normal 20 %", 0.20],
    ["P2", "0152", "bt", "Produits pétroliers — taux réduit 13 %", 0.13],
    ["I1", "0210", "bt", "Importations — taux normal 20 %", 0.20],
    ["I2", "0211", "bt", "Importations — taux réduit 10 %", 0.10],
    ["I3", "0212", "bt", "Importations — taux réduit 8,5 %", 0.085],
    ["I4", "0213", "bt", "Importations — taux réduit 5,5 %", 0.055],
    ["I5", "0214", "bt", "Importations — taux réduit 2,1 %", 0.021],
    ["I6", "0215", "bt", "Importations — taux réduit 1,05 %", 0.0105],
    ["15", "0600", "m", "TVA antérieurement déduite à reverser"],
    ["5B", "0602", "m", "Sommes à ajouter, y compris acompte congés"],
    ["16", "", "m", "Total de la TVA brute due"],
    ["17", "0035", "m", "Dont TVA sur acquisitions intracommunautaires"],
    ["18", "0038", "m", "Dont TVA sur opérations à destination de Monaco"],
    // TVA déductible
    ["19", "0703", "m", "Biens constituant des immobilisations"],
    ["20", "0702", "m", "Autres biens et services"],
    ["21", "0059", "m", "Autre TVA à déduire"],
    ["22", "8001", "m", "Report du crédit de la précédente déclaration (ligne 27)"],
    ["2C", "0603", "m", "Sommes à imputer, y compris acompte congés"],
    ["23", "", "m", "Total TVA déductible"],
    ["22A", "", "pct", "Coefficient de taxation unique (s'il est différent de 100 %)"],
    ["24", "0710", "m", "Dont TVA déductible sur importations hors produits pétroliers"],
    ["2E", "0711", "m", "Dont TVA déductible sur les produits pétroliers"],
    // TVA due ou crédit
    ["25", "0705", "m", "Crédit de TVA (ligne 23 − ligne 16)"],
    ["TD", "8900", "m", "TVA due (ligne 16 − ligne 23)"]
  ].concat(accise(), [
    // Montant à payer ou crédit à reporter
    ["26", "8002", "m", "Remboursement demandé (formulaire 3519)"],
    ["AA", "8005", "m", "Crédit transféré à la société tête de groupe"],
    ["27", "8003", "m", "Crédit à reporter (ligne 25 − ligne 26)"],
    ["X5", "8103", "m", "Crédit d'accise imputé sur la TVA (report de X4)"],
    ["28", "8901", "m", "TVA nette due (ligne TD − ligne X5)"],
    ["29", "9979", "m", "Taxes assimilées (annexe 3310-A)"],
    ["Y5", "8113", "m", "Remboursement du reliquat d'accise"],
    ["Y6", "8114", "m", "Reliquat d'accise transféré à la tête de groupe"],
    ["Z5", "8123", "m", "Total de l'accise due (report de Z4)"],
    ["AB", "9991", "m", "Total à payer acquitté par la société tête de groupe"],
    ["32", "9992", "m", "Total à payer"]
  ]);

  // Déclaration annuelle CA12 (3517-S-SD), cadres I à VI. Les taxes assimilées (lignes 36 à 94)
  // ne sont pas reprises une à une : leur total est la ligne 55.
  var DEF_CA12 = [
    // I — Opérations non taxées
    ["01", "0037", "m", "Achats en franchise"],
    ["02", "0032", "m", "Exportations hors UE"],
    ["03", "0033", "m", "Autres opérations non imposables"],
    ["3A", "0047", "m", "Ventes à distance taxables dans un autre État membre (B to C)"],
    ["3B", "0049", "m", "Mises à la consommation de produits pétroliers"],
    ["04", "0034", "m", "Livraisons intracommunautaires (B to B)"],
    ["4B", "0043", "m", "Ventes par un assujetti non établi en France (art. 283-1)"],
    ["4D", "0029", "m", "Livraisons d'électricité, de gaz, de chaleur ou de froid non imposables en France"],
    // I — Opérations taxées
    ["5A", "0207", "bt", "Taux normal 20 %", 0.20],
    ["5B", "0208", "bt", "Taux normal 20 % sur les produits pétroliers", 0.20],
    ["06", "0105", "bt", "Taux réduit 5,5 %", 0.055],
    ["6C", "0151", "bt", "Taux réduit 10 %", 0.10],
    ["07", "0201", "bt", "DOM — taux normal 8,5 %", 0.085],
    ["08", "0100", "bt", "DOM — taux réduit 2,1 %", 0.021],
    ["8B", "", "bt", "Autre taux"],
    ["09", "0950", "bt", "Opérations imposables à un taux particulier"],
    ["9A", "0152", "bt", "Taux réduit 13 % sur les produits pétroliers", 0.13],
    ["10", "0900", "bt", "Anciens taux"],
    ["AA", "0030", "bt", "Achats d'électricité, de gaz, de chaleur ou de froid imposables en France"],
    ["AB", "0040", "bt", "Achats auprès d'un assujetti non établi (art. 283-1)"],
    ["AC", "0044", "bt", "Achats de prestations auprès d'un assujetti non établi (art. 283-2)"],
    ["11", "0970", "bt", "Cessions d'immobilisations"],
    ["12", "0980", "bt", "Livraisons à soi-même"],
    ["13", "0981", "bt", "Autres opérations imposables"],
    ["16", "", "m", "Total de la taxe due (lignes 5A à 13)"],
    ["17", "0983", "m", "Remboursements provisionnels obtenus en cours d'année"],
    ["18", "0600", "m", "TVA antérieurement déduite à reverser"],
    ["AD", "0602", "m", "Sommes à ajouter"],
    ["19", "", "m", "Total de la TVA brute due (lignes 16 + 17 + 18 + AD)"],
    // II — TVA déductible
    ["20", "0702", "m", "Déductions sur factures (autres biens et services)"],
    ["21", "0704", "m", "Déductions forfaitaires"],
    ["22", "", "m", "Total des autres biens et services (lignes 20 + 21)"],
    ["23", "0703", "m", "TVA déductible sur immobilisations"],
    ["24", "0058", "m", "Crédit antérieur non imputé et non remboursé"],
    ["25", "0059", "m", "Omissions ou compléments de déductions"],
    ["25A", "", "pct", "Coefficient de déduction"],
    ["AE", "0603", "m", "Sommes à imputer"],
    ["26", "", "m", "Total de la TVA déductible (lignes 22 + 23 + 24 + 25 + AE)"],
    ["2E", "0711", "m", "Dont TVA déductible sur les produits pétroliers"],
    // III — TVA nette
    ["28", "8900", "m", "TVA due (ligne 19 − ligne 26)"],
    ["29", "0705", "m", "Crédit (ligne 26 − ligne 19)"],
    ["30", "0018", "m", "Acomptes payés et/ou restant dus"],
    ["33", "", "m", "Solde dû (ligne 28 − lignes 29 + 30)"],
    ["34", "", "m", "Excédent de versement (ligne 30 − ligne 28)"],
    ["35", "0020", "m", "Solde excédentaire (lignes 29 + 34)"]
  ].concat(accise(), [
    // VI — Récapitulation
    ["49", "", "m", "Solde excédentaire (report de la ligne 35)"],
    ["50", "8002", "m", "Remboursement de crédit de TVA demandé"],
    ["51", "8003", "m", "Crédit à reporter"],
    ["52", "8004", "m", "Crédit imputé sur les prochains acomptes"],
    ["X5", "8103", "m", "Crédit d'accise imputé sur la TVA (report de X4)"],
    ["54", "8901", "m", "TVA nette due (ligne 33 − ligne X5)"],
    ["55", "", "m", "Taxes assimilées (total des lignes 36 à 94)"],
    ["Y5", "8113", "m", "Remboursement du reliquat d'accise"],
    ["Z5", "8123", "m", "Total de l'accise due (report de Z4)"],
    ["56", "9992", "m", "Total à payer (lignes 54 + 55 + Z5)"],
    ["57", "", "m", "Base de calcul des acomptes de l'exercice suivant"]
  ]);

  // Accise sur les énergies : mêmes lignes et mêmes cases dans les deux formulaires.
  function accise() {
    return [
      ["X1", "8100", "m", "Accise électricité — crédit imputé sur la TVA"],
      ["X2", "8101", "m", "Accise gaz naturels — crédit imputé sur la TVA"],
      ["X3", "8102", "m", "Accise charbons — crédit imputé sur la TVA"],
      ["XA", "8105", "m", "Accise autres produits énergétiques — crédit imputé"],
      ["X4", "", "m", "Total du crédit d'accise imputé"],
      ["Y1", "8110", "m", "Accise électricité — reliquat à rembourser"],
      ["Y2", "8111", "m", "Accise gaz naturels — reliquat à rembourser"],
      ["Y3", "8112", "m", "Accise charbons — reliquat à rembourser"],
      ["YA", "8115", "m", "Accise autres produits énergétiques — reliquat"],
      ["Y4", "", "m", "Total du reliquat d'accise"],
      ["Z1", "8120", "m", "Accise électricité — taxe due"],
      ["Z2", "8121", "m", "Accise gaz naturels — taxe due"],
      ["Z3", "8122", "m", "Accise charbons — taxe due"],
      ["ZB", "8125", "m", "Gazole non routier agricole — taxe due"],
      ["M1", "8200", "m", "Majoration d'accise électricité — crédit imputé"],
      ["M2", "8201", "m", "Majoration d'accise gaz naturels — crédit imputé"],
      ["M3", "8202", "m", "Majoration d'accise charbons — crédit imputé"],
      ["M4", "8210", "m", "Majoration d'accise électricité — reliquat"],
      ["M5", "8211", "m", "Majoration d'accise gaz naturels — reliquat"],
      ["M6", "8212", "m", "Majoration d'accise charbons — reliquat"],
      ["M7", "8220", "m", "Majoration d'accise électricité — taxe due"],
      ["M8", "8221", "m", "Majoration d'accise gaz naturels — taxe due"],
      ["M9", "8222", "m", "Majoration d'accise charbons — taxe due"],
      ["Z4", "", "m", "Total de l'accise due"]
    ];
  }

  function forme(def, nom) {
    var f = { nom: nom, lignes: [], parLigne: {}, parCode: {} };
    def.forEach(function (d, i) {
      var l = { ligne: d[0], code: d[1], nature: d[2], libelle: d[3], taux: d[4] || null, ordre: i };
      f.lignes.push(l); f.parLigne[l.ligne] = l; if (l.code) f.parCode[l.code] = l;
    });
    // Numéros de ligne, les plus longs d'abord (22A avant 22).
    var numeros = f.lignes.map(function (l) { return l.ligne; }).sort(function (a, b) { return b.length - a.length; });
    f.reDebut = new RegExp("^(" + numeros.join("|") + ")(?:[\\s.:)–—-]+(.*))?$");
    f.bt = f.lignes.filter(function (l) { return l.nature === "bt"; }).map(function (l) { return l.ligne; });
    return f;
  }
  var FORMULAIRES = { ca3: forme(DEF_CA3, "CA3"), ca12: forme(DEF_CA12, "CA12") };

  // Cases de l'en-tête (assujetti unique, groupe, néant, pénalités) : des codes, pas des montants.
  var CASES_ENTETE = { "0001": true, "0005": true, "0010": true, "9005": true, "9006": true, "9007": true };
  // Numéro de ligne d'un formulaire de TVA suivi d'un libellé (« 70B Taxe annuelle… ») : sert à
  // fermer la ligne en cours quand le numéro n'est pas repris (taxes assimilées de la CA12).
  var RE_AUTRE_LIGNE = /^(\d{2}[A-Z]?|\d[A-Z]|[A-Z]{1,2}\d?)\s+[A-Za-zÀ-ÿ(«]/;

  var MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  var MOIS_SIMPLES = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];

  function simple(s) { return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function deux(n) { return (n < 10 ? "0" : "") + n; }
  function finDeMois(a, m) { return new Date(Date.UTC(a, m, 0)).getUTCDate(); }

  // ---------- Montants ----------
  // Montant écrit à la française : 125 000 ; 125 000,00 ; 125.000 ; 125000 ; -1 234 ; 1 234 €.
  var RE_MONTANT = /^\(?-?\d{1,3}(?:[   .]\d{3})+(?:,\d{1,2})?\)?$|^\(?-?\d+(?:,\d{1,2})?\)?$/;
  function centimes(txt) {
    var t = String(txt).replace(/[   €]/g, "");
    var neg = /^\(.*\)$/.test(t) || /^-/.test(t);
    t = t.replace(/[()\-]/g, "");
    if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(t)) t = t.replace(/\./g, "");
    var p = t.split(",");
    var c = parseInt(p[0], 10) * 100 + (p[1] ? Math.round(parseInt((p[1] + "0").slice(0, 2), 10)) : 0);
    return neg ? -c : c;
  }
  // Les montants d'une cellule : une cellule peut en porter deux quand les colonnes sont
  // proches (« 125 000 25 000 »). Rend null si la cellule n'est pas faite que de montants.
  function montantsCellule(cel) {
    var t = cel.replace(/€/g, " ").trim();
    if (!t || /[a-zA-Z%]/.test(t)) return null;
    if (/^\d{14}$|^\d{9}$/.test(t)) return null;   // SIRET ou SIREN imprimé en en-tête de page
    if (/^0\d{5,}$/.test(t)) return null;           // code de l'en-tête (« 01032611 » : période et régime), pas un montant
    if (RE_MONTANT.test(t)) return [centimes(t)];
    var res = [], r = /\(?-?\d{1,3}(?:[   .]\d{3})+(?:,\d{1,2})?\)?|\(?-?\d+(?:,\d{1,2})?\)?/g, m, reste = t;
    while ((m = r.exec(t))) res.push(m[0]);
    res.forEach(function (x) { reste = reste.replace(x, ""); });
    if (reste.trim() || !res.length) return null;
    return res.map(centimes);
  }

  // ---------- Découpage d'une ligne de texte ----------
  function cellules(ligne) {
    var t = String(ligne)
      .replace(/[…]+|\.{3,}/g, "  ")             // points de conduite du formulaire
      .replace(/\|_*\|?|_{2,}/g, "  ")            // cases |__|__| du formulaire
      .replace(/\t/g, "  ");
    return t.split(/\s{2,}/).map(function (c) { return c.trim(); }).filter(Boolean);
  }

  // Quel formulaire ? La CA12 porte son numéro (3517-S) ou sa mention « CA 12 ».
  function quelFormulaire(lignes) {
    var t = lignes.join("\n");
    if (/3517\s*-?\s*S|\bCA\s?12\b/i.test(t)) return FORMULAIRES.ca12;
    return FORMULAIRES.ca3;
  }
  // Le texte vient-il du formulaire (codes des cases imprimés à côté des montants) ?
  // Le formulaire imprime tous ses codes, même sur les lignes vides : quelques-uns suffisent.
  function presentationFormulaire(lignes, F) {
    var vus = {};
    lignes.forEach(function (l) {
      cellules(l).forEach(function (c) {
        c.split(/\s+/).forEach(function (m) { if (F.parCode[m]) vus[m] = true; });
      });
    });
    return ["0207", "0105", "0703", "0702", "8900", "0705"].filter(function (c) { return vus[c]; }).length >= 4;
  }

  // ---------- En-tête : période, SIRET, nom ----------
  function lirePeriode(texte) {
    var s = simple(texte).replace(/\s+/g, " ");
    var d = "(\\d{1,2}) ?[\\/.-] ?(\\d{1,2}) ?[\\/.-] ?(\\d{4})";
    // « Du 01/01/2026 au 31/01/2026 », « période du 01/01/2025 au 31/12/2025 »
    // « Période déclarée : 01/01/2024 au 31/01/2024 » (déclaration consultée sur impots.gouv.fr)
    var m = new RegExp("periode declaree ?:? ?" + d + " ?(?:au|-|a) ?:? ?" + d).exec(s) ||
            new RegExp("\\bdu ?:? ?" + d + " ?(?:au|-|a) ?:? ?" + d).exec(s);
    if (m) return { du: { a: +m[3], m: +m[2], j: +m[1] }, au: { a: +m[6], m: +m[5], j: +m[4] } };
    // « Période d'imposition : Juin 2026 », « Période : janvier 2026 »,
    // « Période déclarée : Juillet 2025 » (synthèse imprimée depuis impots.gouv.fr)
    m = new RegExp("periode[^0-9a-z]{0,3}(?:d.imposition|de declaration|declaree)?[ :]*(" + MOIS_SIMPLES.join("|") + ") (\\d{4})").exec(s);
    if (m) return mois(+m[2], MOIS_SIMPLES.indexOf(m[1]) + 1, 1);
    // « 1er trimestre 2026 », « 2e trimestre 2026 », « T3 2026 »
    m = /\b([1-4]) ?(?:er|e|eme|ème)? trimestre (\d{4})/.exec(s) || /\bt([1-4]) (\d{4})\b/.exec(s);
    if (m) return mois(+m[2], (+m[1] - 1) * 3 + 1, 3);
    // « Période : 01/2026 »
    m = /periode[^0-9]{0,30}\b(\d{2}) ?\/ ?(\d{4})\b/.exec(s);
    if (m && +m[1] >= 1 && +m[1] <= 12) return mois(+m[2], +m[1], 1);
    return null;
  }
  function mois(a, m, n) {
    var fin = m + n - 1;
    return { du: { a: a, m: m, j: 1 }, au: { a: a, m: fin, j: finDeMois(a, fin) } };
  }
  function lireIdentite(lignes) {
    var r = { siret: "", nom: "" };
    for (var i = 0; i < lignes.length; i++) {
      var s = simple(lignes[i]);
      if (!r.siret && /siret|siren|identification de l.etablissement|n° tva|tva intracommunautaire/.test(s)) {
        // Sur la synthèse d'impots.gouv.fr, le n° d'adhérent précède le SIREN sur la même
        // ligne : on lit ce qui suit le mot « SIRET » ou « SIREN ».
        var source = lignes[i].replace(/^.*?\b(?=SIRE[TN]\b)/i, "");
        var chiffres = source.replace(/FR\s?\d{2}/i, function (x) { return x.replace(/\d/g, ""); }).replace(/\D/g, "");
        if (chiffres.length >= 14) r.siret = chiffres.slice(0, 14);
        else if (chiffres.length >= 9) r.siret = chiffres.slice(-9);
      }
      if (!r.nom && /(nom ou denomination|denomination|raison sociale)/.test(s)) {
        var apres = lignes[i].replace(/^.*?(nom ou d[ée]nomination|d[ée]nomination|raison sociale)\s*:?\s*/i, "").trim();
        if (apres && !/adresse/i.test(apres)) r.nom = apres.replace(/\s{2,}.*$/, "");
        else if (lignes[i + 1] && !/adresse|identification/i.test(lignes[i + 1])) r.nom = lignes[i + 1].trim().replace(/\s{2,}.*$/, "");
      }
    }
    if (!r.siret) {
      var m = /\b(\d{3}) ?(\d{3}) ?(\d{3}) ?(\d{5})\b/.exec(lignes.join("\n"));
      if (m) r.siret = m.slice(1).join("");
    }
    return r;
  }

  // ---------- Lecture des lignes de la déclaration ----------
  // Rend { v: { "08": { base, taxe }, "20": { m }, … }, sources: { ligne: texte lu },
  //        ignorees: [lignes de texte portant des montants non rangés], alertes: [] }.
  function lireMontants(lignes, F, formulaire) {
    var v = {}, sources = {}, ignorees = [], alertes = [];
    // Montants d'une ligne de texte sans numéro de ligne : en attente d'être rattachés.
    var attente = null;          // { montants, texte, libelle: la ligne de texte porte aussi un libellé }
    var orpheline = null;        // dernière ligne de déclaration de la ligne de texte précédente, restée sans montant

    // Montants non rangés : seuls ceux d'au moins 100 € sont signalés (le numéro de dossier
    // « 3 99 25 », un numéro de page ou un nombre de véhicules n'en sont pas).
    function signale(texte, montants) {
      if (montants.some(function (x) { return Math.abs(x) >= 10000; })) ignorees.push(texte);
    }
    function pose(ligne, montants, texte) {
      var l = F.parLigne[ligne], val;
      if (l.nature === "bt") {
        val = montants.length >= 2 ? { base: montants[montants.length - 2], taxe: montants[montants.length - 1] } : { base: montants[0], taxe: null, seul: true };
      } else {
        // « Solde dû si ligne 28 − (lignes 29 + 30) ≥ 0 » : le 0 du libellé est lu comme un montant.
        var utiles = montants.filter(function (c, k) { return c !== 0 || k === montants.length - 1; });
        val = { m: utiles[utiles.length - 1] };
        if (utiles.length > 1) alertes.push("Ligne " + ligne + " : plusieurs montants lus (" + utiles.map(function (c) { return (c / 100).toLocaleString("fr-FR"); }).join(", ") + "), le dernier est retenu.");
      }
      if (v[ligne] && JSON.stringify(v[ligne]) !== JSON.stringify(val)) alertes.push("Ligne " + ligne + " lue deux fois avec des montants différents : la première lecture est gardée.");
      if (!v[ligne]) { v[ligne] = val; sources[ligne] = texte.replace(/\s+/g, " ").trim(); }
    }

    // Le code d'une case est-il imprimé sur l'une des trois lignes de texte suivantes ?
    function codePlusBas(code, i) {
      for (var j = i + 1; j <= i + 3 && j < lignes.length; j++) if (cellules(lignes[j]).join(" ").split(/\s+/).indexOf(code) !== -1) return true;
      return false;
    }
    lignes.forEach(function (texte, iTexte) {
      var cs = cellules(texte), courante = null, montants = [], codeVu = false, perdus = [], debuts = [], libelle = false;
      var avecMontant = {};
      // Numéro d'une ligne du formulaire non reprise, suivi de ses points de conduite (« 12 ....... »,
      // ligne libre des DOM de la 3310-CA3) : c'est un numéro de ligne, pas un montant. Il ferme la
      // ligne précédente, qui ne reçoit pas ce nombre.
      var numeroSeul = /^\s*(\d{1,2}[A-Z]?|[A-Z]\d?)\s*(?:\.{3,}|…)/.exec(texte);
      if (numeroSeul && !F.parLigne[numeroSeul[1]] && cs.length && cs[0] === numeroSeul[1]) { cs.shift(); libelle = true; }
      // Montant collé au numéro et au libellé de la ligne suivante (« 0705  76 TD TVA due… ») :
      // la cellule est coupée en deux, le montant d'un côté, la ligne suivante de l'autre.
      cs = cs.reduce(function (l, c) {
        var x = /^(\(?-?\d{1,3}(?:[   .]\d{3})*(?:,\d{1,2})?\)?)\s+(\S+\s+[A-Za-zÀ-ÿ(«].*)$/.exec(c), suite = x && F.reDebut.exec(x[2]);
        if (x && suite && suite[2]) { l.push(x[1], x[2]); } else l.push(c);
        return l;
      }, []);
      // Codes de case imprimés sur cette ligne de texte.
      var codesIci = {};
      cs.forEach(function (c) { c.split(/\s+/).forEach(function (w) { if (/^\d{4}$/.test(w)) codesIci[w] = true; }); });
      var enAvance = [];
      function range() {
        if (courante && montants.length) { pose(courante, montants, texte); avecMontant[courante] = true; }
        else if (!courante && montants.length) perdus = perdus.concat(montants);
        montants = []; codeVu = false;
      }
      cs.forEach(function (c, k) {
        // Numéro de ligne en début de cellule (« 08 Taux normal 20 % », « A1 », « TD »).
        var m = F.reDebut.exec(c);
        var debut = m && (m[2] ? /^[A-Za-zÀ-ÿ(«]/.test(m[2]) : (k === 0 || !montantsCellule(c) || formulaire));
        // Un nombre seul (« 20 ») peut être un montant : en début de ligne de texte, ou suivi d'un
        // libellé, c'est un numéro de ligne ; sinon c'est un montant.
        if (m && !m[2] && montantsCellule(c) && k > 0) {
          var suivante = cs[k + 1], codeSuivant = suivante && F.parCode[suivante.split(/\s+/)[0]];
          debut = !!suivante && !montantsCellule(suivante) && !codeSuivant;
          // Numéro seul en fin de ligne de texte, sans ligne en cours : son libellé est imprimé
          // à la ligne suivante (« 04 » de la CA12).
          if (!suivante && !courante && !montants.length) debut = true;
          if (formulaire && codeSuivant && codeSuivant.ligne === m[1]) debut = true;
          // Juste après le code de la case, c'est le montant de la ligne en cours.
          else if (codeVu && !montants.length) debut = false;
        }
        if (debut) { range(); courante = m[1]; debuts.push(courante); return; }
        // Autre ligne du formulaire, non reprise (taxes assimilées de la CA12) : elle ferme la
        // ligne en cours, ses montants ne sont pas rangés.
        if (!m && RE_AUTRE_LIGNE.test(c) && !/^(TOTAL|Total|Dont|dont)\b/.test(c) && /^\S{2,3}\s/.test(c) && /\d/.test(c.slice(0, 3))) { range(); courante = null; libelle = true; return; }
        if (formulaire && CASES_ENTETE[c]) return;
        // Code de la case (« 0207 »), éventuellement suivi des montants dans la même cellule.
        if (formulaire) {
          var mots = c.split(/\s+/);
          // Cases des taxes assimilées de la CA12 (42xx, 43xx) : codes de lignes non reprises.
          if (/^\d{4}$/.test(mots[0]) && (F.parCode[mots[0]] || (F === FORMULAIRES.ca12 && /^4[23]\d{2}$/.test(mots[0]) && k > 0))) {
            if (F.parCode[mots[0]]) {
              var lc = F.parCode[mots[0]].ligne;
              if (lc !== courante) { range(); courante = lc; if (debuts.indexOf(lc) < 0) debuts.push(lc); }
              codeVu = true;
            } else { range(); courante = null; }   // case d'une taxe non reprise (4323…)
            c = mots.slice(1).join(" ");
            if (!c) return;
          }
        }
        var mt = montantsCellule(c);
        // Formulaire imprimé : un montant lu avant le code de la ligne en cours, alors que ce code
        // n'est imprimé que sur une des lignes de texte suivantes, appartient à une autre ligne du
        // formulaire, imprimée à côté (« AA Crédit transféré…  28 » : montant de la ligne 28).
        if (mt && formulaire && courante && !codeVu && !montants.length && F.parLigne[courante].code &&
            !codesIci[F.parLigne[courante].code] && codePlusBas(F.parLigne[courante].code, iTexte)) { enAvance = enAvance.concat(mt); return; }
        if (mt) { montants = montants.concat(mt); return; }
        // Texte : libellé qui continue, ou fin d'une ligne de déclaration et début d'une autre
        // colonne du formulaire (cadre A sur deux colonnes).
        // Un mot court (« ou ») ne ferme pas la ligne : « … ≥ 0 ou … 4 700 ».
        if (/[A-Za-zÀ-ÿ]{3}/.test(c)) { libelle = true; if (montants.length) range(); }
      });
      range();
      var sansMontant = debuts.filter(function (d) { return !avecMontant[d]; });

      // Montants imprimés à part de leur libellé (formulaire d'ACD) :
      //   - la ligne de texte précédente portait des montants sans numéro : ils reviennent à la
      //     première ligne de déclaration restée sans montant ici ;
      if (attente && sansMontant.length && !perdus.length) {
        pose(sansMontant[0], attente.montants, attente.texte + " / " + texte);
        sansMontant.shift();
        attente = null;
      }
      if (attente) { signale(attente.texte, attente.montants); attente = null; }
      if (perdus.length) {
        //   - montants seuls sous une ligne de déclaration restée sans montant : ils lui reviennent ;
        //   - sinon ils attendent la ligne de texte suivante (libellé imprimé au-dessus du numéro).
        if (!debuts.length && !libelle && orpheline) { pose(orpheline.ligne, perdus, orpheline.texte + " / " + texte); orpheline = null; }
        else if (!debuts.length && !/\d{1,2}\s?\/\s?\d{1,2}\s?\/\s?\d{2,4}|siret|siren|n°|page|\b(19|20)\d{2}\b/i.test(texte)) attente = { montants: perdus, texte: texte.replace(/\s+/g, " ").trim() };
        else if (!/\d{1,2}\s?\/\s?\d{1,2}\s?\/\s?\d{2,4}|siret|siren|n°|page|\b(19|20)\d{2}\b/i.test(texte)) signale(texte.replace(/\s+/g, " ").trim(), perdus);
      }
      if (debuts.length || libelle) orpheline = sansMontant.length ? { ligne: sansMontant[sansMontant.length - 1], texte: texte } : null;
      // Montants en avance : ils reviennent à la première ligne restée sans montant de la ligne de texte suivante.
      if (enAvance.length && !attente) attente = { montants: enAvance, texte: texte.replace(/\s+/g, " ").trim() };
    });
    if (attente) signale(attente.texte, attente.montants);
    Object.keys(v).forEach(function (k) {
      if (F.parLigne[k].nature === "bt" && v[k].seul) {
        alertes.push("Ligne " + k + " : un seul montant lu, porté en base hors taxe. Vérifiez la base et la taxe.");
        delete v[k].seul;
      }
    });
    return { v: v, sources: sources, ignorees: ignorees, alertes: alertes };
  }

  // Découpe le texte d'un document en déclarations : un nouvel en-tête (« 3310-CA3 »,
  // « Période de déclaration ») après des montants ouvre une nouvelle déclaration.
  function decouper(lignes, F) {
    // En-tête d'une déclaration : titre du formulaire (tiret simple ou typographique, « 3310-CA3 »,
    // « 3310–CA3 », « 3310−CA3 »), ou sa période (« Période déclarée : … », « Déclaration pour la
    // période : Octobre 2024 »). « 3310-CA3G » (déclaration de groupe citée en bas du formulaire) n'en est pas un.
    var TITRE = /3310\s*[-–−]?\s*CA3(?!\s*G)|3517\s*[-–−]?\s*S/i;
    var PERIODE = /p[ée]riode de d[ée]claration|p[ée]riode d.imposition|p[ée]riode d[ée]clar[ée]e|d[ée]claration pour la p[ée]riode|relative a l.exercice/i;
    // Fin de page : « page 5 sur 5 », ou numéro de page au bout de l'adresse imprimée (« … 3/3 »).
    // Pied de page d'une impression depuis le navigateur : « 2 sur 2  21/02/2025, 10:54 ».
    var FIN_PAGE = /\bpage \d+ sur \d+\b|\s\d+\s?\/\s?\d+\s*$|^\s*\d+ sur \d+\s+\d{1,2}\/\d{1,2}\/\d{4},? \d{1,2}:\d{2}\s*$/i;
    var blocs = [], cour = [], aDesMontants = false, dernierMontant = -1, derniereFin = -1, periodeCour = null;
    lignes.forEach(function (l) {
      var entete = TITRE.test(l) || TITRE.test(simple(l)) || PERIODE.test(l) || PERIODE.test(simple(l));
      // Une autre période annoncée sans montant lu depuis la précédente (accusé de réception suivi
      // de la synthèse du mois suivant) : nouvelle déclaration, coupée à cette ligne au plus tard.
      var p = (PERIODE.test(l) || PERIODE.test(simple(l))) && lirePeriode(l);
      if (p && periodeCour && cle(p) !== cle(periodeCour) && !aDesMontants) {
        var c2 = Math.max(dernierMontant, derniereFin) + 1 || cour.length;
        if (c2 <= 0) c2 = cour.length;
        blocs.push(cour.slice(0, c2));
        cour = cour.slice(c2);
        dernierMontant = -1; derniereFin = -1;
      }
      if (entete && aDesMontants) {
        // Plusieurs déclarations dans un même document : la nouvelle commence après la dernière
        // ligne de montants ou la dernière fin de page de la précédente. Les lignes d'en-tête
        // imprimées avant le titre (dénomination, SIREN, période) passent avec elle.
        var coupe = Math.max(dernierMontant, derniereFin) + 1;
        blocs.push(cour.slice(0, coupe));
        cour = cour.slice(coupe);
        aDesMontants = false; dernierMontant = -1; derniereFin = -1; periodeCour = null;
      }
      if (p) periodeCour = p;
      cour.push(l);
      // Ligne de montants : une cellule de montants, ou (texte reconnu par OCR, sans grands
      // espaces) un numéro de ligne de la déclaration et un nombre en bout de ligne.
      if (cellules(l).some(function (c) { return montantsCellule(c); }) ||
          (F.reDebut.test(l.trim()) && /\d[\])]?\s*$/.test(l) && !FIN_PAGE.test(l))) { aDesMontants = true; dernierMontant = cour.length - 1; }
      if (FIN_PAGE.test(l)) derniereFin = cour.length - 1;
    });
    if (cour.length) blocs.push(cour);
    return blocs;
  }

  // Ligne lue par reconnaissance de caractères (OCR) : un seul espace entre le libellé et les
  // montants, et entre les tranches de milliers (« 08 Taux normal 20% 1211729) 242 346 »). Les
  // montants de fin de ligne sont détachés en cellules. Pour une ligne à deux montants (base et
  // taxe), la coupure retenue est celle où la taxe vaut la base fois le taux de la ligne (à 1 %
  // près) ; sans coupure sûre, la ligne est laissée telle quelle.
  // Pied de page d'une impression depuis le navigateur : « 2 sur 2  21/02/2025, 10:54 ».
  var FIN_PAGE_NAVIGATEUR = /^\s*\d+ sur \d+\s+\d{1,2}\/\d{1,2}\/\d{4},? \d{1,2}:\d{2}\s*$/;

  // ---------- Texte reconnu par OCR ----------
  // Le numéro d'une ligne est souvent mal lu (« El » pour E1, « 11 » ou « M » pour I1) ou
  // illisible ; son libellé, lui, est en général lisible. Le numéro est donc retrouvé par le
  // libellé imprimé sur le formulaire 3310-CA3, et, pour un libellé commun à plusieurs lignes,
  // par la rubrique où il est imprimé (opérations taxées ou non, France, produits pétroliers,
  // importations) et par le taux.
  // [libellé (minuscules sans accents ; une espace peut manquer), numéro, ou { rubrique: numéro }].
  var LIBELLES_CA3 = [
    ["ventes, prestations de services", "A1"],
    ["autres operations imposables", "A2"],
    ["achats de biens ou prestations de services realises aupres d.un assujetti non etabli", "B4"],
    ["prestations de services realises aupres d.un assujetti non etabli", "A3"],
    ["importations placees sous regime fiscal suspensif", "E6"],
    ["importations de produits petroliers", "F5"],
    ["importations \\(autres que les produits petroliers\\)", { taxees: "A4", nonTaxees: "E4" }],
    ["sorties de regime fiscal suspensif", { taxees: "A5", nonTaxees: "E5" }],
    ["mises a la consommation de produits petroliers", { taxees: "B1", nonTaxees: "F4" }],
    ["acquisitions intracommunautaires", { taxees: "B2", nonTaxees: "F1" }],
    ["achats d.electricite", "B3"],
    ["regularisations", { taxees: "B5", nonTaxees: "F8" }],
    ["exportations hors ue", "E1"],
    ["autres operations non imposables", "E2"],
    ["ventes a distance", "E3"],
    ["livraisons intracommunautaires", "F2"],
    ["livraisons d.electricite", "F3"],
    ["achats en franchise", "F6"],
    ["ventes de biens ou prestations de services realisees par un assujetti non etabli", "F7"],
    ["operations internes", "F9"],
    ["retenue de tva sur droits d.auteur", "T7"],
    ["anciens taux", "13"],
    ["tva anterieurement deduite a reverser", "15"],
    ["sommes a ajouter", "5B"],
    ["total de la tva brute due", "16"],
    ["dont tva sur acquisitions intracommunautaires", "17"],
    ["dont tva sur operations a destination de monaco", "18"],
    ["biens constituant des immobilisations", "19"],
    ["autres biens et services", "20"],
    ["autre tva a deduire", "21"],
    ["report du credit", "22"],
    ["sommes a imputer", "2C"],
    ["total tva deductible", "23"],
    ["dont tva deductible sur importations", "24"],
    ["dont tva deductible sur les produits petroliers", "2E"],
    ["credit de tva \\(ligne 23", "25"],
    ["tva due \\(ligne 16", "TD"],
    ["remboursement de credit de tva", "26"],
    ["credit de tva transfere", "AA"],
    ["credit a reporter", "27"],
    ["credit d.accise", "X5"],
    ["tva nette due", "28"],
    ["taxes assimilees", "29"],
    ["total a payer acquitte", "AB"],
    ["total a payer", "32"]
  ].map(function (l) { return [new RegExp(l[0].replace(/ /g, " ?")), l[1]]; });
  // Lignes de TVA brute par taux (en %), selon la rubrique.
  var TAUX_CA3 = {
    france: { "20": "08", "10": "9B", "5,5": "09", "8,5": "10", "2,1": "11" },
    petroliers: { "20": "P1", "13": "P2" },
    importations: { "20": "I1", "10": "I2", "8,5": "I3", "5,5": "I4", "2,1": "I5", "1,05": "I6" },
    dom: { "1,75": "T1", "1,05": "T2" },
    corse: { "13": "TC", "10": "T3", "2,1": "T4", "0,9": "T5" },
    continentale: { "2,1": "T6" }
  };
  // Rubrique annoncée par un titre du formulaire (ligne sans numéro).
  function rubriqueOcr(texte, rubrique) {
    var t = simple(texte).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
    if (/^operations? non taxees/.test(t)) return { cadre: "nonTaxees", taux: rubrique.taux };
    if (/^operations? taxees/.test(t)) return { cadre: "taxees", taux: rubrique.taux };
    if (/^operations? realisees en france/.test(t)) return { cadre: rubrique.cadre, taux: "france" };
    if (/^produits petroliers\b/.test(t)) return { cadre: rubrique.cadre, taux: "petroliers" };
    if (/^importations\b/.test(t) && t.split(" ").length <= 3) return { cadre: rubrique.cadre, taux: "importations" };
    if (/^tva deductible\b/.test(t)) return { cadre: rubrique.cadre, taux: null };
    return rubrique;
  }
  // Numéro de ligne d'après le libellé, ou null. Le libellé peut commencer par un mot mal lu
  // (« Pda de prestations… ») : il est cherché dans ses premiers caractères.
  function numeroParLibelle(texte, rubrique) {
    var t = simple(texte).replace(/[’`]/g, "'").replace(/\s+/g, " ").trim();
    for (var i = 0; i < LIBELLES_CA3.length; i++) {
      var m = LIBELLES_CA3[i][0].exec(t);
      if (!m || m.index > 12) continue;
      var n = LIBELLES_CA3[i][1];
      return typeof n === "string" ? n : (n[rubrique.cadre] || null);
    }
    var tx = /^(?:operations realisees (?:dans les |en )?(dom|corse|france continentale)\D*?)?taux\D{0,25}?(\d{1,2}(?:[,.]\d{1,2})?) ?%/.exec(t);
    if (!tx) return null;
    var taux = tx[2].replace(".", ",").replace(/,(\d)0$/, ",$1").replace(/,0+$/, "");
    var zone = tx[1] ? (tx[1] === "france continentale" ? "continentale" : tx[1]) : rubrique.taux;
    return (zone && TAUX_CA3[zone] && TAUX_CA3[zone][taux]) || null;
  }
  // Tous les numéros qu'un libellé peut désigner, quelle que soit la rubrique.
  function numerosPossibles(texte) {
    var r = [];
    [{ cadre: "taxees" }, { cadre: "nonTaxees" }].forEach(function (c) {
      Object.keys(TAUX_CA3).forEach(function (z) {
        var n = numeroParLibelle(texte, { cadre: c.cadre, taux: z });
        if (n && r.indexOf(n) === -1) r.push(n);
      });
    });
    return r;
  }
  // Mots d'une ligne OCR, numéro de ligne corrigé en tête (inchangés si rien n'est sûr).
  function codeOcr(mots, rubrique, F) {
    var code = F.parLigne[mots[0]] ? mots[0] : null;
    if (!code) {
      var c = mots[0].toUpperCase().replace(/[LI|!]/g, "1").replace(/O/g, "0");
      if (/\d/.test(c) && /^[A-Z0-9]{2,3}$/.test(c) && F.parLigne[c]) code = c;
    }
    if (F !== FORMULAIRES.ca3) return code ? [code].concat(mots.slice(1)) : mots;
    // Premier mot : numéro (même mal lu) ou mot parasite court, sinon début du libellé.
    var sans = (code || mots[0].length <= 3) ? mots.slice(1) : mots;
    var parLibelle = numeroParLibelle(sans.join(" "), rubrique);
    // Numéro lu possible pour ce libellé dans une autre rubrique (rubrique mal suivie) : gardé.
    if (parLibelle && code && code !== parLibelle && numerosPossibles(sans.join(" ")).indexOf(code) !== -1) parLibelle = code;
    if (parLibelle) return [parLibelle].concat(sans);
    return code ? [code].concat(mots.slice(1)) : mots;
  }
  function separeOcr(ligne, F, rubrique) {
    if (/\S\s{2,}\S/.test(ligne)) return ligne;
    var mots = codeOcr(ligne.trim().split(/\s+/), rubrique, F), def = F.parLigne[mots[0]];
    if (!def || mots.length < 3 || def.nature === "pct") return ligne;
    var nombres = [];
    for (var i = mots.length - 1; i > 1; i--) {
      // Signe isolé laissé par un cadre (« [- », « — », « _ ») : ignoré, avant ou entre les montants.
      if (/^[^0-9A-Za-zÀ-ÿ]+$/.test(mots[i])) { mots.splice(i, 1); continue; }
      var n = /^[^0-9A-Za-zÀ-ÿ]*(\d+)[^0-9A-Za-zÀ-ÿ]*$/.exec(mots[i]);
      // Numéro de ligne cité dans le libellé (« Total TVA déductible (lignes 19 à 20 165 044 », « formulaire N° 3519 ») : il reste au libellé.
      if (!n || /^(?:à|a|et|\(?lignes?|n°|no)$/i.test(mots[i - 1])) break;
      nombres.unshift(n[1]);
    }
    if (!nombres.length) return ligne;
    var libelle = mots.slice(0, mots.length - nombres.length).join(" ");
    function valide(t) {
      return t.length > 0 && t[0].length <= (t.length === 1 ? 9 : 4) && t.slice(1).every(function (x) { return x.length === 3; });
    }
    var debut, coupe;
    if (def.nature === "bt" && def.taux) {
      var meilleur = null;
      for (debut = 0; debut < nombres.length - 1; debut++) {
        for (coupe = debut + 1; coupe < nombres.length; coupe++) {
          var b = nombres.slice(debut, coupe), t = nombres.slice(coupe);
          if (!valide(b) || !valide(t)) continue;
          var base = +b.join(""), taxe = +t.join("");
          var ecart = Math.abs(taxe - base * def.taux) / Math.max(taxe, 1);
          if (ecart <= 0.01 && (!meilleur || ecart < meilleur.ecart)) meilleur = { ecart: ecart, debut: debut, base: b.join(""), taxe: t.join("") };
        }
      }
      if (!meilleur) return ligne;
      return [libelle].concat(nombres.slice(0, meilleur.debut)).join(" ") + "  " + meilleur.base + "  " + meilleur.taxe;
    }
    for (debut = 0; debut < nombres.length; debut++) {
      if (valide(nombres.slice(debut))) {
        return [libelle].concat(nombres.slice(0, debut)).join(" ") + "  " + nombres.slice(debut).join("");
      }
    }
    return ligne;
  }

  // Lit les déclarations d'un texte (tableau de lignes ou texte entier).
  function lire(lignes, nomFichier) {
    if (typeof lignes === "string") lignes = lignes.split(/\r?\n/);
    var F = quelFormulaire(lignes);
    // Cadre « Pour information, montants de TVA connus de la DGFIP » (synthèse d'impots.gouv.fr) :
    // il répète des montants déjà déclarés (« Ligne A4 : 2 126 ») ; ignoré jusqu'à la fin de la page.
    var info = false;
    lignes = lignes.filter(function (l) {
      if (/pour information,? montants de tva connus/i.test(simple(l))) { info = true; return false; }
      if (info && (FIN_PAGE_NAVIGATEUR.test(l) || /\bpage \d+ sur \d+\b|3310\s*[-–−]?\s*CA3|p[ée]riode d[ée]clar[ée]e/i.test(l))) info = false;
      return !info;
    });
    // OCR : montant d'une ligne dont le libellé tient sur deux lignes, coupé par le retour à la
    // ligne du libellé (« … du code général des 71 » puis « impôts) 40 » pour 7 140) : la suite du
    // libellé (sans numéro, en minuscule ou parenthèse fermante) ne porte qu'un nombre, rejoint
    // aux chiffres de la ligne précédente.
    lignes = lignes.reduce(function (l, ligne) {
      var suite = /^\s*([a-zà-ÿ(][^0-9]*?)\s+(\d{1,3})\s*$/.exec(ligne), avant = l[l.length - 1];
      if (suite && avant && !/\S\s{2,}\S/.test(avant) && !/\S\s{2,}\S/.test(ligne) &&
          /^\S{1,3}\s+[A-Za-zÀ-ÿ].*\s\d{1,3}\s*$/.test(avant) && !F.reDebut.test(ligne.trim())) {
        l[l.length - 1] = avant.replace(/\s*$/, "") + suite[2];
        l.push(suite[1]);
      } else l.push(ligne);
      return l;
    }, []);
    var rubrique = { cadre: "taxees", taux: "france" };
    lignes = lignes.map(function (l) {
      rubrique = rubriqueOcr(l, rubrique);
      return separeOcr(l, F, rubrique);
    });
    var formulaire = presentationFormulaire(lignes, F);
    var decls = decouper(lignes, F).map(function (bloc) {
      var lu = lireMontants(bloc, F, formulaire);
      var id = lireIdentite(bloc);
      return {
        fichier: nomFichier || "",
        formulaire: F === FORMULAIRES.ca12 ? "ca12" : "ca3",
        presentation: formulaire ? "formulaire" : "recapitulatif",
        periode: lirePeriode(bloc.join("\n")),
        siret: id.siret, nom: id.nom,
        neant: /d[ée]claration\s*«?\s*n[ée]ant\s*»?\s*(?:[:x☒✓]|oui)/i.test(bloc.join("\n")),
        v: lu.v, sources: lu.sources, ignorees: lu.ignorees, alertesLecture: lu.alertes
      };
    }).reduce(function (liste, d) {
      // Les pages suivantes du formulaire répètent son en-tête : un bloc sans période, ou de même
      // période et même SIRET que le précédent, est la suite de la même déclaration.
      var p = liste[liste.length - 1];
      if (p && (!d.periode || (p.periode && cle(p.periode) === cle(d.periode) && nbMois(p.periode) === nbMois(d.periode) && (!d.siret || !p.siret || d.siret === p.siret)))) {
        Object.keys(d.v).forEach(function (k) { if (!p.v[k]) { p.v[k] = d.v[k]; p.sources[k] = d.sources[k]; } });
        p.ignorees = p.ignorees.concat(d.ignorees);
        p.alertesLecture = p.alertesLecture.concat(d.alertesLecture);
        p.siret = p.siret || d.siret; p.nom = p.nom || d.nom; p.neant = p.neant || d.neant;
        return liste;
      }
      liste.push(d);
      return liste;
    }, []).filter(function (d) { return Object.keys(d.v).length || d.periode; });
    // Un document qui réunit plusieurs déclarations peut n'imprimer la société que sur certaines
    // (consultation sur impots.gouv.fr : les dernières n'ont ni dénomination ni SIREN). Si toutes
    // celles qui la portent désignent la même société, les autres la reprennent.
    var sirets = {}, ref = null;
    decls.forEach(function (d) { if (d.siret) { sirets[d.siret] = true; ref = ref || d; } });
    if (ref && Object.keys(sirets).length === 1) decls.forEach(function (d) {
      if (!d.siret && !d.nom) { d.siret = ref.siret; d.nom = ref.nom; d.identiteReprise = true; }
    });
    return decls;
  }

  // ---------- Valeurs, totaux et contrôles ----------
  function taxe(d, k) { var x = d.v[k]; return x ? (x.taxe !== undefined ? (x.taxe || 0) : (x.m || 0)) : 0; }
  function base(d, k) { var x = d.v[k]; return x ? (x.base !== undefined ? (x.base || 0) : (x.m || 0)) : 0; }
  function lu(d, k) { return !!d.v[k]; }
  function somme(d, liste) { return liste.reduce(function (t, k) { return t + taxe(d, k); }, 0); }
  function formulaireDe(d) { return FORMULAIRES[d.formulaire || "ca3"]; }

  // Totaux de la déclaration : valeur lue, à défaut valeur recalculée (marquée « calculée »).
  // Rend { valeurs: { ligne: centimes }, calculees: { ligne: true }, controles: [ { ok, texte } ] }.
  function analyser(d) {
    var F = formulaireDe(d), c = [], val = {}, calc = {};
    function ecart(a, b) { return Math.abs(a - b) > 100; }   // 1 € d'écart toléré (arrondis)
    function eu(x) { return (x / 100).toLocaleString("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + " €"; }
    function retient(k, calcule, libelleCalcul) {
      if (lu(d, k)) {
        val[k] = taxe(d, k);
        if (calcule !== null && ecart(val[k], calcule)) c.push({ ok: false, texte: "Ligne " + k + " lue " + eu(val[k]) + ", alors que " + libelleCalcul + " donne " + eu(calcule) + "." });
      } else if (calcule !== null) { val[k] = calcule; calc[k] = true; }
    }
    function v(k) { return val[k] !== undefined ? val[k] : taxe(d, k); }
    // Taxe = base × taux, à l'euro près (la taxe se déclare à l'euro).
    F.bt.forEach(function (k) {
      var l = F.parLigne[k], x = d.v[k];
      if (!x || !l.taux || x.taxe === null || x.taxe === undefined) return;
      var attendu = Math.round(x.base * l.taux);
      if (Math.abs(attendu - x.taxe) > Math.max(100, Math.abs(attendu) * 0.002))
        c.push({ ok: false, texte: "Ligne " + k + " : la taxe lue (" + eu(x.taxe) + ") ne correspond pas à la base × " + (l.taux * 100).toLocaleString("fr-FR") + " % (" + eu(attendu) + ")." });
    });
    if (d.formulaire === "ca12") {
      retient("16", somme(d, F.bt), "la somme des lignes 5A à 13");
      retient("19", v("16") + somme(d, ["17", "18", "AD"]), "les lignes 16 + 17 + 18 + AD");
      retient("22", somme(d, ["20", "21"]), "les lignes 20 + 21");
      retient("26", v("22") + somme(d, ["23", "24", "25", "AE"]), "les lignes 22 + 23 + 24 + 25 + AE");
      var s12 = v("19") - v("26");
      retient("28", s12 > 0 ? s12 : 0, "la ligne 19 − la ligne 26");
      retient("29", s12 < 0 ? -s12 : 0, "la ligne 26 − la ligne 19");
      var net = v("28") - v("29") - taxe(d, "30");
      retient("33", net > 0 ? net : 0, "la ligne 28 − les lignes 29 et 30");
      retient("54", Math.max(0, v("33") - taxe(d, "X5")), "la ligne 33 − la ligne X5");
      retient("56", v("54") + taxe(d, "55") + taxe(d, "Z5"), "les lignes 54 + 55 + Z5");
      if (!c.length) c.push({ ok: true, texte: "Totaux cohérents (lignes 16, 19, 22, 26, 28 ou 29, 33, 54 et 56)." });
    } else {
      retient("16", somme(d, F.bt.concat(["15", "5B"])), "la somme des lignes 08 à 5B");
      retient("23", somme(d, ["19", "20", "21", "22", "2C"]), "la somme des lignes 19 à 2C");
      var solde = val["16"] - val["23"];
      retient("TD", solde > 0 ? solde : 0, "la ligne 16 − la ligne 23");
      retient("25", solde < 0 ? -solde : 0, "la ligne 23 − la ligne 16");
      retient("27", val["25"] > 0 ? val["25"] - taxe(d, "26") - taxe(d, "AA") : 0, "la ligne 25 − la ligne 26");
      retient("28", Math.max(0, val.TD - taxe(d, "X5")), "la ligne TD − la ligne X5");
      retient("32", val["28"] + taxe(d, "29") + taxe(d, "Z5") - taxe(d, "AB"), "les lignes 28 + 29 + Z5 − AB");
      if (lu(d, "B2") && !lu(d, "17")) c.push({ ok: false, texte: "Acquisitions intracommunautaires (B2) déclarées sans TVA en ligne 17 : vérifiez l'autoliquidation." });
      if (!c.length) c.push({ ok: true, texte: "Totaux cohérents (lignes 16, 23, TD ou 25, 27, 28 et 32)." });
    }
    return { valeurs: val, calculees: calc, controles: c };
  }

  // ---------- Périodes ----------
  function cle(p) { return p ? p.du.a * 10000 + p.du.m * 100 + p.du.j : 0; }
  function nbMois(p) { return p ? (p.au.a - p.du.a) * 12 + p.au.m - p.du.m + 1 : 0; }
  // court : année sur deux chiffres (« janvier 26 »), pour la colonne Mois du récapitulatif.
  function libellePeriode(p, court) {
    if (!p) return "Période non lue";
    var n = nbMois(p), an = court ? deux(p.du.a % 100) : p.du.a;
    if (n === 1 && p.du.j === 1) return MOIS[p.du.m - 1] + " " + an;
    if (n === 3 && p.du.j === 1 && (p.du.m - 1) % 3 === 0) { var t = (p.du.m - 1) / 3 + 1; return (t === 1 ? "1er" : t + "e") + " trimestre " + an; }
    if (n === 12 && p.du.j === 1 && p.du.m === 1) return "année " + an;
    return "du " + deux(p.du.j) + "/" + deux(p.du.m) + "/" + p.du.a + " au " + deux(p.au.j) + "/" + deux(p.au.m) + "/" + p.au.a;
  }
  function dateFin(p) { return p ? deux(p.au.j) + "/" + deux(p.au.m) + "/" + p.au.a : ""; }

  // ---------- Récapitulatif, colonnes du modèle « Tableau de contrôle de TVA » ----------
  // Colonnes B à R de l'onglet CTRL, dans l'ordre. ca3 / ca12 : lignes de chaque déclaration
  // additionnées dans la colonne ; f : base hors taxe, montant, ou total recalculé s'il manque.
  var COLONNES = [
    // Acquisitions intracommunautaires (B2) : comptées dans la base du taux auquel elles sont
    // autoliquidées (ligne 08 en général), elles en sont retirées pour former la colonne Intraco.
    // affiche : lignes affichées en tête de colonne quand elles diffèrent de la liste additionnée.
    { col: "B", groupe: "Assiette H.T.", titre: "20 %", ca3: ["08"], ca12: ["5A"], f: "base", affiche: { ca3: "08 − B2" } },
    { col: "C", groupe: "Assiette H.T.", titre: "10 %", ca3: ["9B"], ca12: ["6C"], f: "base" },
    { col: "D", groupe: "Assiette H.T.", titre: "5,5 %", ca3: ["09"], ca12: ["06"], f: "base" },
    { col: "E", groupe: "Assiette H.T.", titre: "2,1 %", ca3: ["11", "T4", "T6"], ca12: ["08"], f: "base" },
    { col: "F", groupe: "Assiette H.T.", titre: "8,5 %", ca3: ["10"], ca12: ["07"], f: "base" },
    { col: "G", groupe: "Assiette H.T.", titre: "Autres taux", ca3: ["T1", "T2", "TC", "T3", "T5", "T7", "13", "P1", "P2", "I1", "I2", "I3", "I4", "I5", "I6"],
      ca12: ["5B", "8B", "09", "9A", "10", "AA", "AB", "AC", "11", "12", "13"], f: "base" },
    { col: "H", groupe: "Assiette H.T.", titre: "Non impo.", ca3: ["E1", "E2", "E3", "F2", "F3", "F7"], ca12: ["02", "03", "3A", "04", "4B", "4D"], f: "m" },
    { col: "I", groupe: "Assiette H.T.", titre: "Intraco.", ca3: ["B2"], ca12: [], f: "m" },
    { col: "J", groupe: "Assiette H.T.", titre: "TOTAL", total: true },
    { col: "K", groupe: "TVA Brute", titre: "due", ca3: ["16"], ca12: ["19"], f: "calc" },
    { col: "L", groupe: "TVA à récupérer", titre: "S/ Abs", ca3: ["20"], ca12: ["20", "21"], f: "m" },
    { col: "M", groupe: "TVA à récupérer", titre: "S/ immo", ca3: ["19"], ca12: ["23"], f: "m" },
    { col: "N", groupe: "TVA à", titre: "régulariser", ca3: ["21", "2C"], ca12: ["25", "AE"], f: "m" },
    { col: "O", groupe: "TVA nette", titre: "à payer", ca3: ["28"], ca12: ["28"], f: "calc" },
    { col: "P", groupe: "Crédit de", titre: "TVA", ca3: ["25"], ca12: ["29"], f: "calc" },
    { col: "Q", groupe: "Report", titre: "Crédit", ca3: ["22"], ca12: ["24"], f: "m" },
    { col: "R", groupe: "Rembt", titre: "demandé", ca3: ["26"], ca12: ["50"], f: "m" }
  ];

  function ligneRecap(d) {
    var a = analyser(d), cols = {}, nom = d.formulaire || "ca3";
    COLONNES.forEach(function (c) {
      if (c.total) return;
      cols[c.col] = c[nom].reduce(function (t, k) {
        if (c.f === "base") return t + base(d, k);
        if (c.f === "calc") return t + (a.valeurs[k] !== undefined ? a.valeurs[k] : taxe(d, k));
        return t + taxe(d, k);
      }, 0);
    });
    // Acquisitions intracommunautaires : retirées de la colonne du taux auquel elles sont
    // taxées, lu sur la ligne 17 (TVA due sur ces acquisitions) ; 20 % si la ligne 17 manque ou
    // ne correspond à aucun taux d'une seule colonne.
    var intracom = { base: 0, taxe: 0, colonne: null };
    if (nom === "ca3" && cols.I) {
      var b2 = cols.I, t17 = taxe(d, "17"), taux = { B: 0.20, C: 0.10, D: 0.055, E: 0.021, F: 0.085 }, choisie = "B";
      if (t17) Object.keys(taux).forEach(function (k) { if (Math.abs(b2 * taux[k] - t17) <= 100) choisie = k; });
      if (cols[choisie] >= b2) {
        cols[choisie] -= b2;
        intracom = { base: b2, taxe: t17 || Math.round(b2 * taux[choisie]), colonne: choisie };
      } else a.controles.push({ ok: false, texte: "Acquisitions intracommunautaires (B2) supérieures à la base du taux auquel elles sont taxées : elles n'en sont pas retirées, vérifiez la colonne Intraco." });
    }
    cols.J = ["B", "C", "D", "E", "F", "G", "H", "I"].reduce(function (t, k) { return t + cols[k]; }, 0);
    return { cols: cols, analyse: a, intracom: intracom };
  }

  // Tableau de l'année. Déclarations toutes mensuelles (ou toutes trimestrielles) d'une même
  // année : les 12 mois (ou 4 trimestres) sont affichés comme dans le modèle, vides s'il manque
  // une déclaration. Sinon (CA12, régimes mêlés), une ligne par déclaration, dans l'ordre.
  function recapitulatif(decls) {
    var tri = decls.slice().sort(function (x, y) { return cle(x.periode) - cle(y.periode); });
    var annees = {}, durees = {};
    tri.forEach(function (d) { if (d.periode) { annees[d.periode.du.a] = true; durees[nbMois(d.periode)] = true; } });
    var an = Object.keys(annees), du = Object.keys(durees), cadre = null;
    if (an.length === 1 && du.length === 1 && (du[0] === "1" || du[0] === "3") && tri.every(function (d) { return d.periode && d.periode.du.j === 1; })) cadre = { annee: +an[0], pas: +du[0] };
    var lignes = [], alertes = [];
    if (cadre) {
      for (var m = 1; m <= 12; m += cadre.pas) {
        var p = mois(cadre.annee, m, cadre.pas);
        var ds = tri.filter(function (d) { return d.periode.du.m === m; });
        if (!ds.length) lignes.push({ libelle: libellePeriode(p, true), periode: p, vide: true, cols: {}, obs: "" });
        if (ds.length > 1) alertes.push(libellePeriode(p) + " : " + ds.length + " déclarations déposées pour la même période (déclaration rectificative ?). Toutes sont additionnées : retirez celle qui est remplacée.");
        ds.forEach(function (d) { lignes.push(construit(d)); });
      }
      var manquent = lignes.filter(function (l) { return l.vide; }).map(function (l) { return libellePeriode(l.periode); });
      if (manquent.length && manquent.length < lignes.length) alertes.push("Déclarations manquantes : " + manquent.join(", ") + ".");
    } else {
      tri.forEach(function (d) { lignes.push(construit(d)); });
      if (an.length > 1) alertes.push("Les déclarations portent sur plusieurs années (" + an.join(", ") + ").");
      var formes = {};
      tri.forEach(function (d) { formes[d.formulaire] = true; });
      if (Object.keys(formes).length > 1) alertes.push("Déclarations CA3 et CA12 mêlées (changement de régime en cours d'année ?).");
      else if (du.length > 1 && !formes.ca12) alertes.push("Déclarations mensuelles et trimestrielles mêlées.");
    }
    function construit(d) {
      var r = ligneRecap(d);
      var obs = r.analyse.controles.filter(function (c) { return !c.ok; }).length ? "À vérifier" : (d.formulaire === "ca12" ? "CA12" : "");
      if (d.neant) obs = "Néant";
      return { libelle: libellePeriode(d.periode, true), periode: d.periode, decl: d, cols: r.cols, analyse: r.analyse, obs: obs, intracom: r.intracom };
    }
    var total = {};
    COLONNES.forEach(function (c) { total[c.col] = lignes.reduce(function (t, l) { return t + (l.cols[c.col] || 0); }, 0); });
    // Ligne « TVA » du modèle : TVA théorique sur les assiettes, à comparer à la TVA déclarée.
    function euro(c) { return Math.round(c / 100) * 100; }   // la TVA se déclare à l'euro
    var tva = { B: euro(total.B * 0.2), C: euro(total.C * 0.1), D: euro(total.D * 0.055), E: euro(total.E * 0.021), F: euro(total.F * 0.085) };
    // TVA déclarée sur les mêmes lignes (taxe due des colonnes B à F).
    // La TVA autoliquidée sur les acquisitions intracommunautaires est retirée, comme leur base.
    var declaree = 0;
    tri.forEach(function (d) {
      COLONNES.slice(0, 5).forEach(function (c) { c[d.formulaire || "ca3"].forEach(function (k) { if (d.v[k] && d.v[k].taxe) declaree += d.v[k].taxe; }); });
    });
    lignes.forEach(function (l) { if (l.intracom && l.intracom.colonne) declaree -= l.intracom.taxe; });
    return { lignes: lignes, total: total, tva: tva, tvaDeclaree: declaree, alertes: alertes, cadre: cadre };
  }

  // ---------- Détail : une colonne par ligne de déclaration ----------
  // Rend { colonnes: [{ cle, ligne, formulaire, f: "base"|"taxe"|"m", titre }],
  //        lignes: [{ date, libelle, valeurs: { cle: centimes }, calculees }] }.
  function detail(decls) {
    var tri = decls.slice().sort(function (x, y) { return cle(x.periode) - cle(y.periode); });
    var presentes = { ca3: {}, ca12: {} }, formes = {};
    tri.forEach(function (d) {
      var p = presentes[d.formulaire || "ca3"];
      formes[d.formulaire || "ca3"] = true;
      Object.keys(d.v).forEach(function (k) { p[k] = true; });
      Object.keys(analyser(d).calculees).forEach(function (k) { p[k] = true; });
    });
    var deuxFormes = Object.keys(formes).length > 1, colonnes = [];
    ["ca3", "ca12"].forEach(function (nom) {
      var F = FORMULAIRES[nom], pre = deuxFormes ? F.nom + " " : "";
      F.lignes.forEach(function (l) {
        if (!presentes[nom][l.ligne] || l.nature === "pct") return;
        if (l.nature === "bt") {
          colonnes.push({ cle: nom + l.ligne + "b", ligne: l.ligne, formulaire: nom, f: "base", titre: pre + l.ligne + " base", libelle: l.libelle + " — base hors taxe" });
          colonnes.push({ cle: nom + l.ligne + "t", ligne: l.ligne, formulaire: nom, f: "taxe", titre: pre + l.ligne + " taxe", libelle: l.libelle + " — taxe due" });
        } else colonnes.push({ cle: nom + l.ligne, ligne: l.ligne, formulaire: nom, f: "m", titre: pre + l.ligne, libelle: l.libelle });
      });
    });
    var lignes = tri.map(function (d) {
      var a = analyser(d), v = {}, calc = {}, nom = d.formulaire || "ca3";
      colonnes.forEach(function (c) {
        if (c.formulaire !== nom) return;
        var x = d.v[c.ligne];
        if (x) v[c.cle] = c.f === "base" ? x.base : c.f === "taxe" ? x.taxe : x.m;
        else if (a.valeurs[c.ligne] !== undefined && a.calculees[c.ligne]) { v[c.cle] = a.valeurs[c.ligne]; calc[c.cle] = true; }
      });
      return { date: dateFin(d.periode), libelle: libellePeriode(d.periode), valeurs: v, calculees: calc, decl: d };
    });
    // Ligne de totaux : somme de chaque colonne sur les déclarations qui la portent.
    var totaux = {};
    colonnes.forEach(function (c) {
      lignes.forEach(function (l) { if (l.valeurs[c.cle] !== undefined && l.valeurs[c.cle] !== null) totaux[c.cle] = (totaux[c.cle] || 0) + l.valeurs[c.cle]; });
    });
    return { colonnes: colonnes, lignes: lignes, totaux: totaux };
  }

  var api = { FORMULAIRES: FORMULAIRES, COLONNES: COLONNES, MOIS: MOIS,
              cellules: cellules, montantsCellule: montantsCellule, centimes: centimes, lire: lire, lirePeriode: lirePeriode,
              analyser: analyser, recapitulatif: recapitulatif, detail: detail, libellePeriode: libellePeriode,
              dateFin: dateFin, nbMois: nbMois, mois: mois };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MoteurCA3 = api;
})(typeof window !== "undefined" ? window : this);
