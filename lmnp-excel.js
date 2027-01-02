// Export Excel de l'outil LMNP (page lmnp.html) : données, calcul de l'amortissement déductible et réintégration.
//
// Un seul onglet : question et raisonnement, données, calcul puis réintégration, l'un sous l'autre ; tous les montants sont en colonne C.
// Le classeur se recalcule : les montants sont des formules, et le classement d'un compte se change dans la partie
// « 20. Données ». Un montant de l'outil qui ne suit pas le classement est écrit tel quel, en bleu, avec son origine.
//
//   LmnpExcel.feuilles(d) -> [{ nom, largeurs, lignes, … }] ; LmnpExcel.classeur(d, logo) -> octets (MiniZip, docx.js)
//   d : { dossier, cloture, etabli, reserve, soldes: [{ compte, libelle, n, poste, doute }], postes: [[clé, libellé]], e, r, repris, refs }
//   statut : { etat, titre, bref, texte } du loueur (cadre 05), facultatif ; écrit dans l'en-tête et sous la réponse.
//   reserve : réserve du cadre 05 au moment de l'export, ou "" ; écrite sous la réponse.
//   cession : { prix, valeur } retirée du résultat, ou null ; sa ligne n'est écrite que dans ce cas.
//   e, r, repris (L.reprend) et n en centimes. Lisible par node, pour scripts/controle-lmnp.js.
(function (racine) {
  "use strict";
  var S = { normal: 0, titre: 1, entete: 2, texte: 3, montant: 4, saisi: 5, section: 6, totalTexte: 7, total: 8, groupe: 9, groupeMontant: 10, note: 11, saisiTexte: 12, reserve: 13 };
  function t(texte, style) { return { t: texte, s: style === undefined ? S.texte : style }; }
  function n(centimes, style) { return { n: centimes / 100, s: style === undefined ? S.saisi : style }; }
  function f(formule, centimes, style) { return { f: formule, n: centimes / 100, s: style === undefined ? S.montant : style }; }
  function euros(c) { return (c / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €"; }

  function feuilles(d) {
    var e = d.e, r = d.r, nom = {}, D = {};
    d.postes.forEach(function (p) { nom[p[0]] = p[1]; });

    // Ligne sur les cinq colonnes : libellé en A et B, montant en C, origine en D et E.
    function large(l) { return [l[0], t("", l[0].s), l[1], l[2], t("", l[2].s)]; }

    // ---------- Données ----------
    var donnees = [[t("LMNP, du résultat comptable au résultat fiscal", S.titre)], []].concat([["Dossier", d.dossier || "Non renseigné"], ["Clôture de l'exercice", d.cloture || "Non renseignée"],
      ["Règles appliquées", "Avant la loi de finances pour 2027"], ["Classeur établi le", d.etabli]].concat(d.statut ? [["Statut du loueur", d.statut.bref]] : []).map(function (x) { return [t(x[0]), t(""), t(x[1]), t(""), t("")]; }), [[],
      [t("10. La question posée", S.titre)], [], [t("Quel résultat déclarer, une fois l'amortissement ramené à ce que la loi permet de déduire ?", S.section)],
      large([{ f: "IF(i7<0,\"Réponse : déficit fiscal\",\"Réponse : résultat fiscal\")", t: "Réponse : " + (r.fiscal < 0 ? "déficit" : "résultat") + " fiscal", s: S.totalTexte }, f("i7", r.fiscal, S.total), t("Le calcul est détaillé dans les parties 30 et 40", S.totalTexte)])], d.reserve ? [[t(d.reserve, S.reserve)]] : [], d.statut ? [[t("Statut du loueur : " + d.statut.bref.toLowerCase().replace("lmp", "LMP") + ". " + d.statut.texte, d.statut.etat === "pro" ? S.reserve : S.note)]] : [], [[],
      large([t("La question à se poser", S.entete), t("Réponse", S.entete), t("Pourquoi cette étape", S.entete)])],
      [["1. Combien d'amortissement peut-on déduire ?", "k9", r.limite, "L'amortissement ne peut pas créer de déficit : il se limite aux loyers, moins les autres charges du bien."],
       ["2. L'amortissement de l'exercice dépasse-t-il cette limite ?", "k14", r.nonDeduit, "Ce qui dépasse n'est pas perdu : on le réintègre cette année, et on le reporte sur les exercices suivants, jusqu'au 31 décembre 2036 pour un loueur non professionnel, dans des conditions à confirmer."],
       ["3. Peut-on utiliser les amortissements des années passées ?", "i14", r.impute, "S'il reste de la place sous la limite, les amortissements reportés se déduisent à leur tour."],
       ["4. Quel est le résultat fiscal ?", "i7", r.fiscal, "On ajoute au résultat comptable ce qui n'est pas déductible, on retire ce que l'on récupère" + (d.cession ? ", et la cession, traitée à part." : ".")],
       ["5. Que reste-t-il pour les années suivantes ?", "i20", r.stockFin, "Ce report est à suivre d'année en année."]].map(function (x) { return large([t(x[0]), f(x[1], x[2]), t(x[3])]); }), [[],
      [t("20. Données de l'exercice", S.titre)], [],
      [t("Compte", S.entete), t("Intitulé", S.entete), t("Montant", S.entete), t("Classement", S.entete), t("À vérifier", S.entete)]]);
    var PREMIERE = donnees.length + 1;   // première ligne du tableau des comptes
    var listes = [];
    [["7", "Produits", -1, "produits"], ["6", "Charges", 1, "charges"]].forEach(function (g) {
      var du = d.soldes.filter(function (l) { return l.compte[0] === g[0]; }), tete = donnees.length + 1, total = 0;
      du.forEach(function (l) { total += g[2] * l.n; });
      if (!d.soldes.length) return;
      D[g[3]] = "C" + tete;
      donnees.push([t(g[1], S.groupe), t("", S.groupe), du.length ? f("SUM(C" + (tete + 1) + ":C" + (tete + du.length) + ")", total, S.groupeMontant) : n(0, S.groupeMontant), t("", S.groupe), t("", S.groupe)]);
      du.forEach(function (l) { donnees.push([t(l.compte), t(l.libelle), n(g[2] * l.n), t(nom[l.poste], S.saisiTexte), t(l.doute ? "À vérifier" : "")]); });
      if (du.length) listes.push({ plage: "D" + (tete + 1) + ":D" + (tete + du.length), classe: g[0] });
    });
    var fin = donnees.length;
    if (!d.soldes.length) donnees.push([t("Aucune balance collée : montants saisis à la main dans l'outil.", S.note)]);
    else donnees.push([], [t("En bleu : montants et classements repris de l'outil. Changez un classement dans la liste : les parties 30 et 40 se recalculent.", S.note)]);

    // Montant d'un poste : formule sur les comptes si l'outil suit le classement, sinon montant saisi.
    function poste(k, libelle) {
      if (d.soldes.length && d.repris[k] === e[k])
        return [t(libelle), f("SUMIF($D$" + PREMIERE + ":$D$" + fin + ",\"" + nom[k] + "\",$C$" + PREMIERE + ":$C$" + fin + ")", e[k]), t("Comptes classés « " + nom[k] + " »")];
      return [t(libelle), n(e[k]), t(d.soldes.length ? "Saisi dans l'outil. Selon le classement des comptes : " + euros(d.repris[k]) : "Saisi dans l'outil")];
    }

    // ---------- Calcul ----------
    var calcul = [[t("30. Amortissement déductible (CGI, art. 39 C)", S.titre)], [],
      [t("Limite de déduction", S.entete), t("Montant", S.entete), t("Origine du montant", S.entete)],
      poste("loyers", "Loyers"), poste("externes", "− Charges externes liées au bien"), poste("taxes", "− Impôts et taxes"), poste("interets", "− Intérêts d'emprunt"),
      [t("= Loyers moins charges"), f("k4-k5-k6-k7", r.solde), t("Peut être négatif")],
      [t("Amortissement déductible (limite)", S.totalTexte), f("MAX(0,k8)", r.limite, S.total), t("Jamais inférieur à zéro", S.totalTexte)], [],
      [t("Comparaison avec la comptabilité", S.entete), t("Montant", S.entete), t("Origine du montant", S.entete)],
      poste("dotation", "Amortissement comptable de l'exercice"),
      [t("− Amortissement de l'exercice déduit"), f("MIN(k12,k9)", r.deduit), t("Le plus petit : amortissement comptable ou limite")],
      [t("Amortissement non déductible, à réintégrer", S.totalTexte), f("k12-k13", r.nonDeduit, S.total), t("Reporté sur les exercices suivants", S.totalTexte)],
      [t("Marge pour les amortissements antérieurs"), f("k9-k13", r.place), t("Limite moins amortissement déduit")]];

    // ---------- Réintégration ----------
    var suit = d.soldes.length && d.repris.comptable === e.comptable;
    var choisie = e.imputation === null || e.imputation === undefined;
    var fiscal = r.fiscal < 0 ? "Déficit fiscal" : "Résultat fiscal";
    var reint = [[t("40. Réintégration et résultat fiscal", S.titre)], [],
      [t("Résultat fiscal", S.entete), t("Montant", S.entete), t("Origine du montant", S.entete)],
      suit ? [t("Résultat comptable de l'exercice"), f(D.produits + "-" + D.charges, e.comptable), t("Produits moins charges, partie 20")]
        : [t("Résultat comptable de l'exercice"), n(e.comptable), t(d.soldes.length ? "Saisi dans l'outil. Selon la balance : " + euros(d.repris.comptable) : "Saisi dans l'outil")],
      [t("+ Amortissements non déductibles, article 39 C (ligne 318)"), f("k14", r.nonDeduit), t("Partie 30")],
      [t("− Amortissements antérieurs imputés"), f("i14", r.impute), t("Calculés ci-dessous")],
      [{ f: "IF(i7<0,\"Déficit fiscal\",\"Résultat fiscal\")", t: fiscal, s: S.totalTexte }, f("i4+i5-i6" + (d.cession ? "-x7" : ""), r.fiscal, S.total), t("", S.totalTexte)], [],
      [t("Amortissements antérieurs", S.entete), t("Montant", S.entete), t("Origine du montant", S.entete)],
      [t("Amortissements antérieurs non déduits, début d'exercice"), n(e.stock), t("Saisi dans l'outil, d'après le dossier de l'exercice précédent")],
      [t("Marge pour les amortissements antérieurs"), f("k15", r.place), t("Partie 30")],
      [t("Imputation maximale"), f("MIN(i10,i11)", r.maximum), t("Le plus petit des deux montants")],
      [t("Imputation choisie"), choisie ? { t: "", s: S.saisi } : n(e.imputation), t("Facultatif. Vide : le maximum")],
      [t("Amortissements antérieurs imputés", S.totalTexte), f("IF(i13=\"\",i12,MIN(i13,i12))", r.impute, S.total), t("", S.totalTexte)], [],
      [t("Report sur l'exercice suivant", S.entete), t("Montant", S.entete), t("Origine du montant", S.entete)],
      [t("Amortissements antérieurs non déduits, début d'exercice"), f("i10", e.stock), t("")],
      [t("+ Amortissements non déductibles de l'exercice"), f("i5", r.nonDeduit), t("")],
      [t("− Amortissements antérieurs imputés"), f("i14", r.impute), t("")],
      [t("Amortissements à reporter", S.totalTexte), f("i17+i18-i19", r.stockFin, S.total), t("", S.totalTexte)]];

    // Cession : une ligne de plus avant le résultat fiscal, prix moins valeur comptable des comptes classés ainsi.
    if (d.cession) {
      var somme = function (classe) { var l = listes.filter(function (x) { return x.classe === classe; })[0]; return l ? "SUMIF(" + l.plage + ",\"" + nom.cession + "\"," + l.plage.replace(/D/g, "C") + ")" : "0"; };
      reint.splice(6, 0, [t("− Plus-value de cession, à traiter à part (ou moins-value, en négatif)"), listes.length ? f(somme("7") + "-" + somme("6"), e.cession) : n(e.cession), t(!listes.length ? "Dernière balance lue dans l'outil" : "Prix moins valeur comptable des comptes classés « " + nom.cession + " »")]);
    }
    // Les formules des deux parties désignent leurs lignes par k (calcul) et i (réintégration), comptées depuis leur titre ;
    // i ne compte pas la ligne de cession, que x désigne.
    var K = donnees.length + 2, I = K + calcul.length + 2;
    var resout = function (l) { l.forEach(function (c) { if (c.f) c.f = c.f.replace(/\b([kix])(\d+)\b/g, function (x, p, no) { return "C" + ((p === "k" ? K : I) + +no + (p === "i" && d.cession && +no >= 7 ? 1 : 0)); }); }); };
    donnees.forEach(resout);
    [calcul, reint].forEach(function (bloc) {
      donnees.push([], []);
      bloc.forEach(function (l) {
        resout(l);
        donnees.push(l.length === 3 ? large(l) : l);
      });
    });
    donnees.push([], [], [t("Références", S.section)]);
    d.refs.forEach(function (x) { donnees.push([t(x, S.note)]); });
    // « Cession » n'est proposée dans la liste que si le classeur a sa ligne : sinon, la choisir ne changerait rien.
    var proposes = Object.assign({}, nom);
    if (!d.cession && !d.soldes.some(function (l) { return l.poste === "cession"; })) delete proposes.cession;
    return [{ nom: "LMNP", largeurs: [14, 46, 17, 46, 15], lignes: donnees, listes: listes, comptes: d.soldes.length ? [PREMIERE, fin] : null, postes: proposes }];
  }

  // ---------- Fichier .xlsx ----------
  var XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', NS = "http://schemas.openxmlformats.org/";
  function xml(v) { return String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function styles() {
    var fond = function (c) { return '<fill><patternFill patternType="solid"><fgColor rgb="FF' + c + '"/></patternFill></fill>'; };
    var xf = function (police, fondNo, bord, format, align) {
      return '<xf numFmtId="' + (format ? 164 : 0) + '" fontId="' + police + '" fillId="' + fondNo + '" borderId="' + bord + '" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center"' + (align || "") + '/></xf>';
    };
    var plie = ' horizontal="left" indent="1" wrapText="1"';
    return XML + '<styleSheet xmlns="' + NS + 'spreadsheetml/2006/main">' +
      '<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;€&quot;;\\-#,##0.00\\ &quot;€&quot;"/></numFmts>' +
      '<fonts count="7"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="14"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>' +
      '<font><b/><sz val="10"/><name val="Arial"/></font><font><sz val="10"/><color rgb="FF1136DB"/><name val="Arial"/></font><font><sz val="9"/><color rgb="FF565D78"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FF7A4100"/><name val="Arial"/></font></fonts>' +
      '<fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' + fond("1B2350") + fond("E7E6E6") + fond("E8ECFC") + fond("F6E7D8") + '</fills>' +
      '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFD0D0D0"/></bottom><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="14">' +
      [xf(0, 0, 0), xf(1, 0, 0).replace("center", "bottom"), xf(2, 2, 0, 0, plie), xf(0, 0, 1, 0, plie), xf(0, 0, 1, 1), xf(4, 0, 1, 1), xf(3, 0, 0, 0, ' horizontal="left" indent="1"'), xf(3, 4, 1, 0, plie), xf(3, 4, 1, 1), xf(3, 3, 1, 0, plie), xf(3, 3, 1, 1), xf(5, 0, 0, 0, plie), xf(4, 0, 1, 0, plie), xf(6, 5, 0, 0, plie)].join("") +
      '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '<dxfs count="1"><dxf><font><color rgb="FFA31B1B"/></font><fill><patternFill patternType="solid"><fgColor rgb="FFF9E7E2"/><bgColor rgb="FFF9E7E2"/></patternFill></fill></dxf></dxfs></styleSheet>';
  }
  function feuille(fe, permis) {
    var fusions = [], rangs = fe.lignes.map(function (l, i) {
      var no = i + 1, seule = l.length === 1 && (l[0].s === S.note || l[0].s === S.reserve);
      if (seule) fusions.push("A" + no + ":E" + no);
      // Cellules vides à droite d'un texte : le texte s'y étend (libellé en A et B, origine en D et E, en-tête du dossier de C à E).
      if (l.length === 5 && !(fe.comptes && no >= fe.comptes[0] - 1 && no <= fe.comptes[1])) {
        if (l[1].t === "") fusions.push("A" + no + ":B" + no);
        if (l[3].t === "" && l[2].t) fusions.push("C" + no + ":E" + no); else if (l[4].t === "") fusions.push("D" + no + ":E" + no);
      }
      var large = fe.largeurs.reduce(function (a, b) { return a + b; }, 0);
      return '<row r="' + no + '"' + (seule ? ' ht="' + (l[0].s === S.reserve ? 8 + 13 * Math.ceil(l[0].t.length / (large * 0.8)) : 13 * Math.ceil(l[0].t.length / (large * 0.9))) + '" customHeight="1"' : '') + '>' + l.map(function (c, k) {
        var tete = '<c r="' + "ABCDE"[k] + no + '" s="' + c.s + '"', formule = c.f ? '<f>' + xml(c.f) + '</f>' : "";
        if (c.n !== undefined) return tete + '>' + formule + '<v>' + c.n + '</v></c>';
        if (c.f) return tete + ' t="str">' + formule + '<v>' + xml(c.t) + '</v></c>';
        return c.t === "" ? tete + '/>' : tete + ' t="inlineStr"><is><t xml:space="preserve">' + xml(c.t) + '</t></is></c>';
      }).join("") + '</row>';
    });
    var C = fe.comptes, listes = (fe.listes || []).map(function (x) {
      var choix = Object.keys(fe.postes).filter(function (k) { return permis(x.classe, k); }).map(function (k) { return fe.postes[k]; });
      return '<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Classement" error="Choisissez un classement de la liste." sqref="' + x.plage + '"><formula1>"' + xml(choix.join(",")) + '"</formula1></dataValidation>';
    });
    return XML + '<worksheet xmlns="' + NS + 'spreadsheetml/2006/main" xmlns:r="' + NS + 'officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
      '<sheetViews><sheetView showGridLines="0" workbookViewId="0">' + '</sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="15"/><cols>' + fe.largeurs.map(function (w, k) { return '<col min="' + (k + 1) + '" max="' + (k + 1) + '" width="' + w + '" customWidth="1"/>'; }).join("") + '</cols>' +
      '<sheetData>' + rangs.join("") + '</sheetData>' +
      (fusions.length ? '<mergeCells count="' + fusions.length + '">' + fusions.map(function (x) { return '<mergeCell ref="' + x + '"/>'; }).join("") + '</mergeCells>' : '') +
      (C ? '<conditionalFormatting sqref="A' + C[0] + ':E' + C[1] + '"><cfRule type="expression" dxfId="0" priority="1"><formula>$D' + C[0] + '="' + xml(fe.postes.hors) + '"</formula></cfRule></conditionalFormatting>' : '') +
      (listes.length ? '<dataValidations count="' + listes.length + '">' + listes.join("") + '</dataValidations>' : '') +
      '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>' +
      (C ? '<ignoredErrors><ignoredError sqref="A' + C[0] + ':A' + C[1] + '" numberStoredAsText="1"/></ignoredErrors>' : '') + '</worksheet>';
  }
  function classeur(d, permis, logo) {
    var F = feuilles(d), REL = NS + "officeDocument/2006/relationships", MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
    var liens = function (l) { return XML + '<Relationships xmlns="' + NS + 'package/2006/relationships">' + l.map(function (x, k) { return '<Relationship Id="rId' + (k + 1) + '" Type="' + REL + "/" + x[0] + '" Target="' + x[1] + '"/>'; }).join("") + '</Relationships>'; };
    var zip = racine.MiniZip.creer()
      .ajoute("[Content_Types].xml", XML + '<Types xmlns="' + NS + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="' + MIME + 'sheet.main+xml"/>' + F.map(function (x, k) { return '<Override PartName="/xl/worksheets/sheet' + (k + 1) + '.xml" ContentType="' + MIME + 'worksheet+xml"/>'; }).join("") +
        '<Override PartName="/xl/styles.xml" ContentType="' + MIME + 'styles+xml"/></Types>')
      .ajoute("_rels/.rels", liens([["officeDocument", "xl/workbook.xml"]]))
      .ajoute("xl/workbook.xml", XML + '<workbook xmlns="' + NS + 'spreadsheetml/2006/main" xmlns:r="' + REL + '"><sheets>' + F.map(function (x, k) { return '<sheet name="' + xml(x.nom) + '" sheetId="' + (k + 1) + '" r:id="rId' + (k + 1) + '"/>'; }).join("") + '</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>')
      .ajoute("xl/_rels/workbook.xml.rels", liens(F.map(function (x, k) { return ["worksheet", "worksheets/sheet" + (k + 1) + ".xml"]; }).concat([["styles", "styles.xml"]])))
      .ajoute("xl/styles.xml", styles());
    F.forEach(function (x, k) { zip.ajoute("xl/worksheets/sheet" + (k + 1) + ".xml", feuille(x, permis)); });
    return zip.logoClasseur(logo).octets();
  }

  var api = { feuilles: feuilles, classeur: classeur };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.LmnpExcel = api;
})(typeof window !== "undefined" ? window : this);
