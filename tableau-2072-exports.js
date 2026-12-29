// Exports du Tableau de passage 2072 (tableau-2072.html) : classeur Excel et PDF, selon les deux modèles du cabinet.
//   « passage » : Tableau de passage à la déclaration 2072 (titres dorés) ;
//   « i100 »    : I100, Détermination du résultat foncier (trame sobre).
// Les deux se terminent par la répartition du résultat foncier et celle du résultat BIC.
//
//   Exports2072.classeur(d, logo) -> octets (MiniZip, docx.js) : une feuille par modèle, puis le détail
//   Exports2072.pdf(d, modele)    -> document MiniPdf (pdf.js)
//   d : { nom, cloture, annee, t (Moteur2072.tableau), observations: { compte: texte }, detail: [[…]], associes: [{ nom, type, parts, part }],
//         totalParts, comptable, retraitements, bic, alertes }
// Montants en centimes. feuilles() se lit par node, pour scripts/controle-tableau-2072.js.
(function (racine) {
  "use strict";
  var NODE = typeof module !== "undefined" && module.exports;
  var PASSAGE = "passage", I100 = "i100", TITRES = { passage: "Tableau de passage", i100: "I100" };
  var CHAMPS = ["solde", "a", "b", "c", "d", "total"];

  // Sections à montrer : celles du modèle, et les autres dès qu'elles ont un compte.
  function sections(d, modele) { return d.t.sections.filter(function (s) { return s.lignes.length || (modele === PASSAGE && s.base); }); }
  function du(d, type) { return d.associes.filter(function (x) { return x.type === type; }); }
  function nomColonne(s, k) { return (k === "a" || k === "b" ? s.avance : s.attente) + (k === "a" || k === "c" ? ", année N" : ", année N-1"); }

  // ---------- Classeur Excel ----------
  var XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', NS = "http://schemas.openxmlformats.org/";
  function xml(v) { return String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  var L = "ABCDEFGHI";

  // Feuille en construction : cellules posées par référence, avec leur style écrit en clair.
  // style : { t taille, g gras, f fond, b bord ("tout", "cotes"…), h alignement, n format, p pli, i }
  function feuille(nom, largeurs) {
    var f = { nom: nom, largeurs: largeurs, cellules: {}, hauteurs: {}, fusions: [], sauts: [], max: 0 };
    f.pose = function (col, no, v, style) {
      f.max = Math.max(f.max, no);
      (f.cellules[no] = f.cellules[no] || {})[col] = Object.assign({ style: style || {} }, v === null || v === undefined || v === "" ? {} : typeof v === "object" ? v : typeof v === "number" ? { n: v } : { t: v });
      return f;
    };
    // Plage fusionnée : le style est posé sur toutes ses cellules, pour que le cadre soit entier.
    f.fusionne = function (de, a, no, v, style, fin) {
      for (var r = no; r <= (fin || no); r++) for (var c = L.indexOf(de); c <= L.indexOf(a); c++) f.pose(L[c], r, r === no && L[c] === de ? v : "", style);
      f.fusions.push(de + no + ":" + a + (fin || no));
      return f;
    };
    return f;
  }
  var euro = function (c) { return c / 100; };
  function formule(f, centimes) { return { f: f, n: euro(centimes) }; }
  var MONTANT = "#,##0.00", TAUX = "0.00%", OR = "FFC000", CLAIR = "FFF2CC";

  function feuilleModele(d, modele) {
    var or = modele === PASSAGE, f = feuille(TITRES[modele], or ? [9.5, 34, 14, 14, 14, 14, 14, 15, 48] : [11.4, 30, 13.3, 13, 13, 13, 13, 15, 48]);
    var T = or ? 10 : 9, bord = "tout", titre = { t: T, g: 1, f: or ? OR : "", b: bord, h: "center", p: 1 }, tot = { t: T, g: 1, f: or ? CLAIR : "", b: bord, h: "center" };
    var texte = { t: T, b: bord, h: "left", p: 1 }, mt = { t: T, b: bord, h: "right", n: MONTANT }, saisi = Object.assign({ c: "1136DB" }, mt), totMt = Object.assign({}, tot, { h: "right", n: MONTANT }), obs = { t: 9, b: bord, h: "left", p: 1 };
    var no;
    if (or) {
      f.fusionne("A", "H", 1, d.nom, { t: 20, g: 1, h: "center" }); f.hauteurs[1] = 28;
      f.fusionne("A", "H", 2, "Calcul des revenus fonciers " + d.annee, { t: 14, g: 1, h: "center" }); f.hauteurs[2] = 20;
      f.fusionne("A", "H", 3, "État de contrôle de la 2072", { t: 10, g: 1, h: "center" });
      no = 5;
    } else {
      f.fusionne("F", "H", 1, d.nom + "\n" + d.cloture, { t: 11, g: 1, h: "right", p: 1 }); f.hauteurs[1] = 50;
      f.fusionne("A", "H", 2, "CALCUL DES REVENUS FONCIERS", { t: 12, g: 1, h: "center" }); f.hauteurs[2] = 30;
      f.fusionne("A", "H", 3, "ÉTAT DE CONTRÔLE DE LA 2072", { t: 10, h: "center" });
      no = 6;
    }
    var totaux = [];
    sections(d, modele).forEach(function (s) {
      if (or) { f.fusionne("A", "A", no, "Comptes", titre, no + 1); f.fusionne("B", "B", no, s.nom, titre, no + 1); } else f.fusionne("A", "B", no, s.nom, titre, no + 1);
      f.fusionne("C", "C", no, "Solde comptable", titre, no + 1);
      f.fusionne("D", "E", no, s.avance, titre).fusionne("F", "G", no, s.attente, titre);
      ["Année N\n+", "Année N-1\n−", "Année N\n−", "Année N-1\n+"].forEach(function (x, k) { f.pose("DEFG"[k], no + 1, x, titre); });
      f.fusionne("H", "H", no, "Solde déclaration", titre, no + 1).fusionne("I", "I", no, "Observations", titre, no + 1);
      f.hauteurs[no + 1] = 27;
      var debut = no + 2, lignes = s.lignes.length ? s.lignes : [null];
      lignes.forEach(function (l, k) {
        var r = debut + k;
        f.pose("A", r, l ? { t: l.compte } : "", texte).pose("B", r, l ? l.libelle : "", texte);
        CHAMPS.slice(0, 5).forEach(function (c, i) { f.pose("CDEFG"[i], r, l && (l[c] || c === "solde") ? euro(l[c]) : "", saisi); });
        f.pose("H", r, formule("SUM(C" + r + ":G" + r + ")", l ? l.total : 0), mt).pose("I", r, l ? d.observations[l.compte] || "" : "", obs);
        var long = l ? Math.max(Math.ceil((d.observations[l.compte] || "").length / 50), Math.ceil(l.libelle.length / (f.largeurs[1] - 2))) : 1;
        if (long > 1) f.hauteurs[r] = 13 * long;
      });
      var fin = debut + lignes.length - 1, r = fin + 1;
      if (or) f.pose("A", r, "", tot).pose("B", r, "Totaux", tot); else f.fusionne("A", "B", r, "TOTAUX", tot);
      CHAMPS.forEach(function (c, i) { f.pose("CDEFGH"[i], r, formule("SUM(" + "CDEFGH"[i] + debut + ":" + "CDEFGH"[i] + fin + ")", s.totaux[c]), totMt); });
      totaux.push("H" + r);
      no = r + 2;
    });
    f.fusionne("F", "G", no, "Forfait de 20 € par lot", titre).pose("H", no, formule("-20*" + d.t.lots, d.t.forfait), mt);
    var forfait = "H" + no, foncier = "H" + (no + 2);
    f.fusionne("F", "G", no + 2, "Revenus fonciers", titre).pose("H", no + 2, formule(totaux.concat(forfait).join("+"), d.t.foncier), Object.assign({}, mt, { g: 1 }));
    no += 4;
    f.sauts.push(no);

    // ----- Répartitions -----
    var grand = { t: or ? 14 : 12, g: 1, h: "center" }, nomA = Object.assign({}, texte, { h: "center" }), taux = { t: T, b: bord, h: "center", n: TAUX }, parts = { t: T, b: bord, h: "right", n: "#,##0.##", c: "1136DB" };
    var lignesTotal = null;
    [["physique", "Répartition du résultat foncier", "Associés personnes physiques", foncier], ["morale", "Répartition du résultat BIC", "Associés personnes morales", ""]].forEach(function (g) {
      f.fusionne("B", "E", no + 1, g[1], grand); f.hauteurs[no + 1] = 20;
      no += 3;
      var base = "$" + foncier[0] + "$" + foncier.slice(1);
      if (g[0] === "morale") {
        f.pose("B", no, "Résultat BIC", { t: T, g: 1, h: "center" }).pose("C", no, formule(euro(d.comptable) + (d.retraitements < 0 ? "" : "+") + euro(d.retraitements), d.bic), { t: T, g: 1, h: "right", n: MONTANT });
        base = "$C$" + no; no++;
      }
      [g[2], "Parts", "Détention", "Résultat"].forEach(function (x, k) { f.pose("BCDE"[k], no, x, titre); });
      var liste = du(d, g[0]), debut = no + 1;
      while (liste.length < 2) liste = liste.concat({ nom: "", parts: 0, part: 0 });
      var total = debut + liste.length, cible = lignesTotal || "$C$" + total;
      liste.forEach(function (x, k) {
        var r = debut + k;
        f.pose("B", r, x.nom, nomA).pose("C", r, x.parts || "", parts);
        f.pose("D", r, { f: "IF(" + cible + "=0,0,C" + r + "/" + cible + ")", n: d.totalParts ? (x.parts || 0) / d.totalParts : 0 }, taux);
        f.pose("E", r, formule(base + "*D" + r, x.part || 0), mt);
      });
      f.pose("B", total, "TOTAL PARTS DE LA SCI", tot);
      if (lignesTotal) f.pose("C", total, { f: lignesTotal, n: d.totalParts }, Object.assign({}, totMt, { n: "#,##0.##" }));
      else f.pose("C", total, d.totalParts || "", Object.assign({}, totMt, { n: "#,##0.##", c: "1136DB" }));
      f.pose("D", total, { f: "SUM(D" + debut + ":D" + (total - 1) + ")", n: liste.reduce(function (s, x) { return s + (d.totalParts ? (x.parts || 0) / d.totalParts : 0); }, 0) }, Object.assign({}, tot, { n: TAUX }));
      f.pose("E", total, formule("SUM(E" + debut + ":E" + (total - 1) + ")", liste.reduce(function (s, x) { return s + (x.part || 0); }, 0)), totMt);
      if (!lignesTotal) lignesTotal = "$C$" + total;
      no = total + 1;
    });
    return f;
  }

  function feuilleDetail(d) {
    var f = feuille("Détail", [10, 34, 32, 30, 20, 12, 15, 15, 40]), titre = { t: 10, g: 1, f: OR, b: "tout", h: "center", p: 1 }, texte = { t: 9, b: "tout", h: "left", p: 1 }, mt = { t: 9, b: "tout", h: "right", n: MONTANT }, no = 3;
    f.fusionne("A", "I", 1, d.nom + " : détail des régularisations " + d.annee, { t: 14, g: 1, h: "center" }); f.hauteurs[1] = 24;
    ["Compte", "Libellé", "Colonne", "Tiers", "Pièce", "Date", "Solde ouvert", "Effet sur le résultat", "Origine"].forEach(function (x, k) { f.pose(L[k], no, x, titre); });
    f.hauteurs[no] = 27;
    d.detail.forEach(function (x) { no++; x.forEach(function (v, k) { f.pose(L[k], no, typeof v === "number" ? euro(v) : v, k === 6 || k === 7 ? mt : texte); }); });
    if (!d.detail.length) { no++; f.fusionne("A", "I", no, "Aucune régularisation.", texte); }
    no += 2;
    f.fusionne("A", "I", no, "Comptes non repris dans la 2072", { t: 12, g: 1, h: "left" });
    no++;
    f.pose("A", no, "Compte", titre).pose("B", no, "Libellé", titre).pose("C", no, "Solde comptable", titre).fusionne("D", "I", no, "Motif", titre);
    d.t.hors.forEach(function (l) { no++; f.pose("A", no, { t: l.compte }, texte).pose("B", no, l.libelle, texte).pose("C", no, euro(l.solde), mt).fusionne("D", "I", no, l.motif, texte); });
    if (!d.t.hors.length) { no++; f.fusionne("A", "I", no, "Aucun.", texte); }
    if (d.alertes.length) {
      no += 2; f.fusionne("A", "I", no, "Points à vérifier", { t: 12, g: 1, h: "left" });
      d.alertes.forEach(function (x) { no++; f.fusionne("A", "I", no, x, { t: 9, h: "left", p: 1 }); f.hauteurs[no] = 13 * Math.ceil(x.length / 190); });
    }
    return f;
  }
  function feuilles(d) { return [feuilleModele(d, PASSAGE), feuilleModele(d, I100), feuilleDetail(d)]; }

  // Feuille de styles : un style par combinaison rencontrée.
  function registre() {
    var polices = ['<font><sz val="10"/><name val="Arial"/></font>'], fonds = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'], formats = [], xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'], connus = {};
    function rang(l, x) { var i = l.indexOf(x); return i >= 0 ? i : l.push(x) - 1; }
    return {
      no: function (s) {
        var k = JSON.stringify(s);
        if (k === "{}") return 0;
        if (connus[k]) return connus[k];
        var p = rang(polices, '<font>' + (s.g ? '<b/>' : '') + '<sz val="' + (s.t || 10) + '"/>' + (s.c ? '<color rgb="FF' + s.c + '"/>' : '') + '<name val="Arial"/></font>');
        var o = s.f ? rang(fonds, '<fill><patternFill patternType="solid"><fgColor rgb="FF' + s.f + '"/></patternFill></fill>') : 0, n = s.n ? 164 + rang(formats, s.n) : 0;
        xfs.push('<xf numFmtId="' + n + '" fontId="' + p + '" fillId="' + o + '" borderId="' + (s.b ? 1 : 0) + '" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="' + (s.h || "left") + '" vertical="center"' + (s.p ? ' wrapText="1"' : '') + '/></xf>');
        return (connus[k] = xfs.length - 1);
      },
      xml: function () {
        var bord = ["left", "right", "top", "bottom"].map(function (x) { return '<' + x + ' style="thin"><color rgb="FF000000"/></' + x + '>'; }).join("");
        return XML + '<styleSheet xmlns="' + NS + 'spreadsheetml/2006/main">' + (formats.length ? '<numFmts count="' + formats.length + '">' + formats.map(function (x, i) { return '<numFmt numFmtId="' + (164 + i) + '" formatCode="' + xml(x) + '"/>'; }).join("") + '</numFmts>' : '') +
          '<fonts count="' + polices.length + '">' + polices.join("") + '</fonts><fills count="' + fonds.length + '">' + fonds.join("") + '</fills>' +
          '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>' + bord + '<diagonal/></border></borders>' +
          '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="' + xfs.length + '">' + xfs.join("") + '</cellXfs>' +
          '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
      }
    };
  }
  function xmlFeuille(f, R) {
    var rangs = Object.keys(f.cellules).map(Number).sort(function (a, b) { return a - b; }).map(function (no) {
      var l = f.cellules[no], h = f.hauteurs[no];
      return '<row r="' + no + '"' + (h ? ' ht="' + h + '" customHeight="1"' : '') + '>' + Object.keys(l).sort().map(function (c) {
        var x = l[c], tete = '<c r="' + c + no + '" s="' + R.no(x.style) + '"';
        if (x.n !== undefined) return tete + '>' + (x.f ? '<f>' + xml(x.f) + '</f>' : '') + '<v>' + x.n + '</v></c>';
        return x.t === undefined ? tete + '/>' : tete + ' t="inlineStr"><is><t xml:space="preserve">' + xml(x.t) + '</t></is></c>';
      }).join("") + '</row>';
    });
    var fusions = f.fusions.filter(function (x) { var p = x.split(":"); return p[0] !== p[1]; }), detail = f.nom === "Détail";
    return XML + '<worksheet xmlns="' + NS + 'spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/>' +
      '<cols>' + f.largeurs.map(function (w, k) { return '<col min="' + (k + 1) + '" max="' + (k + 1) + '" width="' + w + '" customWidth="1"/>'; }).join("") + '</cols><sheetData>' + rangs.join("") + '</sheetData>' +
      (fusions.length ? '<mergeCells count="' + fusions.length + '">' + fusions.map(function (x) { return '<mergeCell ref="' + x + '"/>'; }).join("") + '</mergeCells>' : '') +
      '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="' + (detail ? "landscape" : "portrait") + '" fitToWidth="1" fitToHeight="0"/>' +
      (f.sauts.length ? '<rowBreaks count="' + f.sauts.length + '" manualBreakCount="' + f.sauts.length + '">' + f.sauts.map(function (n) { return '<brk id="' + n + '" max="16383" man="1"/>'; }).join("") + '</rowBreaks>' : '') +
      '<ignoredErrors><ignoredError sqref="A1:A' + f.max + '" numberStoredAsText="1"/></ignoredErrors></worksheet>';
  }
  function classeur(d, logo) {
    var fs = feuilles(d), R = registre(), REL = NS + "officeDocument/2006/relationships", MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.", corps = fs.map(function (f) { return xmlFeuille(f, R); });
    var liens = function (l) { return XML + '<Relationships xmlns="' + NS + 'package/2006/relationships">' + l.map(function (x, k) { return '<Relationship Id="rId' + (k + 1) + '" Type="' + REL + "/" + x[0] + '" Target="' + x[1] + '"/>'; }).join("") + '</Relationships>'; };
    var zip = racine.MiniZip.creer()
      .ajoute("[Content_Types].xml", XML + '<Types xmlns="' + NS + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' + MIME + 'sheet.main+xml"/>' +
        fs.map(function (x, k) { return '<Override PartName="/xl/worksheets/sheet' + (k + 1) + '.xml" ContentType="' + MIME + 'worksheet+xml"/>'; }).join("") + '<Override PartName="/xl/styles.xml" ContentType="' + MIME + 'styles+xml"/></Types>')
      .ajoute("_rels/.rels", liens([["officeDocument", "xl/workbook.xml"]]))
      // Zone d'impression sans la colonne des observations, comme dans le modèle.
      .ajoute("xl/workbook.xml", XML + '<workbook xmlns="' + NS + 'spreadsheetml/2006/main" xmlns:r="' + REL + '"><sheets>' + fs.map(function (x, k) { return '<sheet name="' + xml(x.nom) + '" sheetId="' + (k + 1) + '" r:id="rId' + (k + 1) + '"/>'; }).join("") + '</sheets><definedNames>' +
        fs.slice(0, 2).map(function (x, k) { return '<definedName name="_xlnm.Print_Area" localSheetId="' + k + '">' + xml("'" + x.nom + "'!$A$1:$H$" + x.max) + '</definedName>'; }).join("") + '</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>')
      .ajoute("xl/_rels/workbook.xml.rels", liens(fs.map(function (x, k) { return ["worksheet", "worksheets/sheet" + (k + 1) + ".xml"]; }).concat([["styles", "styles.xml"]])))
      .ajoute("xl/styles.xml", R.xml());
    corps.forEach(function (x, k) { zip.ajoute("xl/worksheets/sheet" + (k + 1) + ".xml", x); });
    return zip.logoClasseur(logo).octets();
  }

  // ---------- PDF ----------
  function affiche(c) { var a = Math.abs(c), s = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, " "); return (c < 0 ? "-" : "") + s + "," + ("0" + a % 100).slice(-2); }
  function nombre(n) { return String(Math.round(n * 100) / 100).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, " "); }

  function pdf(d, modele) {
    var P = racine.MiniPdf, doc = P.creer(), or = modele === PASSAGE, X = 30, BAS = 778, jour = new Date(), y;
    var W = [42, 131, 62, 58, 58, 58, 58, 68], xs = [X];
    W.forEach(function (w, k) { xs.push(xs[k] + w); });
    var fond = or ? "or" : "blanc", clair = or ? "orClair" : "blanc", D = xs[8];
    doc.joindre = true;
    // Texte dans une cellule : corps réduit, puis coupé en lignes ; jamais un montant tronqué.
    function cellule(x, haut, l, h, t, o) {
      o = o || {};
      if (o.fond && o.fond !== "blanc") doc.rectangle(x, haut, l, h, o.fond);
      doc.cadre(x, haut, l, h, "noir", 0.5);
      if (t === "" || t === null || t === undefined) return;
      var taille = o.taille || 8, lignes = String(t).split("\n"), max = l - 6;
      if (o.montant) { while (taille > 4.5 && P.largeur(t, taille, o.gras) > max) taille -= 0.25; }
      else {
        lignes = P.couper(String(t), max, taille, o.gras);
        while (taille > 5 && (lignes.length * taille * 1.2 > h - 2 || lignes.some(function (z) { return P.largeur(z, taille, o.gras) > max; }))) { taille -= 0.25; lignes = P.couper(String(t), max, taille, o.gras); }
      }
      var pas = taille * 1.2, y0 = haut + (h - lignes.length * pas) / 2 + taille * 0.95;
      lignes.forEach(function (z, k) {
        var w = P.largeur(z, taille, o.gras), px = o.align === "centre" ? x + (l - w) / 2 : o.align === "droite" ? x + l - 3 - w : x + 3;
        doc.texte(px, y0 + k * pas, z, { taille: taille, gras: o.gras, couleur: "noir" });
      });
    }
    function centre(t, yy, taille, gras) {
      while (taille > 8 && P.largeur(t, taille, gras) > D - X) taille -= 0.5;
      doc.texte((X + D - P.largeur(t, taille, gras)) / 2, yy, t, { taille: taille, gras: gras, couleur: "noir" });
    }
    function suite() {
      P.pied(doc, jour, "");
      doc.nouvellePage();
      doc.texte(X, 34, d.nom, { taille: 8, gras: true, couleur: "noir" });
      doc.texte(D, 34, "Revenus fonciers " + d.annee + " (suite)", { taille: 8, couleur: "gris", align: "droite" });
      y = 48;
    }
    function place(h) { if (y + h > BAS) suite(); }

    var logo = P.logoCabinet();
    if (or) {
      if (logo) doc.image(X, 22, 110, 110 * logo.hauteur / logo.largeur, logo);
      centre(d.nom, 62, 18, true); centre("Calcul des revenus fonciers " + d.annee, 82, 12, true); centre("État de contrôle de la 2072", 96, 9, true);
      y = 112;
    } else {
      if (logo) doc.image(X, 30, 150, 150 * logo.hauteur / logo.largeur, logo);
      var tn = 11; while (tn > 7 && P.largeur(d.nom, tn, true) > D - X - 170) tn -= 0.5;
      doc.texte(D, 42, d.nom, { taille: tn, gras: true, align: "droite", couleur: "noir" }).texte(D, 56, d.cloture, { taille: 11, gras: true, align: "droite", couleur: "noir" });
      centre("CALCUL DES REVENUS FONCIERS", 90, 12, true); centre("ÉTAT DE CONTRÔLE DE LA 2072", 104, 9, false);
      y = 120;
    }

    function tete(s) {
      var o = { fond: fond, gras: true, align: "centre", taille: 7.5 };
      if (or) { cellule(xs[0], y, W[0], 36, "Comptes", o); cellule(xs[1], y, W[1], 36, s.nom, o); } else cellule(xs[0], y, W[0] + W[1], 36, s.nom, o);
      cellule(xs[2], y, W[2], 36, "Solde\ncomptable", o);
      cellule(xs[3], y, W[3] + W[4], 14, s.avance, o); cellule(xs[5], y, W[5] + W[6], 14, s.attente, o);
      ["Année N\n+", "Année N-1\n−", "Année N\n−", "Année N-1\n+"].forEach(function (t, k) { cellule(xs[3 + k], y + 14, W[3 + k], 22, t, o); });
      cellule(xs[7], y, W[7], 36, "Solde\ndéclaration", o);
      y += 36;
    }
    sections(d, modele).forEach(function (s) {
      place(36 + 14 * Math.min(4, s.lignes.length + 1));
      tete(s);
      (s.lignes.length ? s.lignes : [null]).forEach(function (l) {
        if (y + 28 > BAS) { suite(); tete(s); }
        cellule(xs[0], y, W[0], 14, l ? l.compte : ""); cellule(xs[1], y, W[1], 14, l ? l.libelle : "");
        CHAMPS.forEach(function (c, k) { cellule(xs[2 + k], y, W[2 + k], 14, l && (l[c] || c === "solde" || c === "total") ? affiche(l[c]) : "", { montant: true, align: "droite" }); });
        y += 14;
      });
      if (or) { cellule(xs[0], y, W[0], 14, "", { fond: clair }); cellule(xs[1], y, W[1], 14, "Totaux", { fond: clair, gras: true, align: "centre" }); }
      else cellule(xs[0], y, W[0] + W[1], 14, "TOTAUX", { gras: true, align: "centre" });
      CHAMPS.forEach(function (c, k) { cellule(xs[2 + k], y, W[2 + k], 14, affiche(s.totaux[c]), { montant: true, align: "droite", gras: true, fond: clair }); });
      y += 14 + 12;
    });
    place(48);
    [["Forfait de 20 € par lot (" + d.t.lots + ")", d.t.forfait], ["Revenus fonciers", d.t.foncier]].forEach(function (x) {
      cellule(xs[5], y, W[5] + W[6], 16, x[0], { fond: fond, gras: true, align: "centre" }); cellule(xs[7], y, W[7], 16, affiche(x[1]), { montant: true, align: "droite", gras: true });
      y += 24;
    });

    // ----- Répartitions : ensemble, sur la page qui les porte toutes les deux si possible -----
    var RW = [190, 80, 80, 90], RX = X + (D - X - 440) / 2, blocs = [["physique", "Répartition du résultat foncier", "Associés personnes physiques"], ["morale", "Répartition du résultat BIC", "Associés personnes morales"]];
    var hauteur = blocs.reduce(function (h, b) { return h + 34 + 15 + 14 * (Math.max(1, du(d, b[0]).length) + 1) + (b[0] === "morale" ? 18 : 0); }, 10);
    if (hauteur < BAS - 48) place(hauteur);
    function rang(cells, o) { var x = RX; cells.forEach(function (t, k) { cellule(x, y, RW[k], o.h || 14, t, { fond: o.fond, gras: o.gras, align: o.tete || k === 0 || k === 2 ? "centre" : "droite", montant: !o.tete && k > 0 }); x += RW[k]; }); y += o.h || 14; }
    blocs.forEach(function (b) {
      place(90);
      y += 22; centre(b[1], y, or ? 13 : 11, true); y += 12;
      if (b[0] === "morale") { doc.texte(RX + 60, y + 9, "Résultat BIC", { taille: 8, gras: true, couleur: "noir" }).texte(RX + RW[0] + RW[1], y + 9, affiche(d.bic), { taille: 8, gras: true, align: "droite", couleur: "noir" }); y += 18; }
      rang([b[2], "Parts", "Détention", "Résultat"], { fond: fond, gras: true, tete: true, h: 15 });
      var l = du(d, b[0]), tp = 0, tm = 0;
      (l.length ? l : [null]).forEach(function (x) {
        if (y + 14 > BAS) suite();
        if (x) { tp += x.parts || 0; tm += x.part || 0; }
        rang(x ? [x.nom, x.parts ? nombre(x.parts) : "", d.totalParts ? affiche(Math.round(1e4 * (x.parts || 0) / d.totalParts)) + " %" : "", x.part === null ? "" : affiche(x.part)] : ["Aucun", "", "", ""], {});
      });
      rang(["TOTAL PARTS DE LA SCI", d.totalParts ? nombre(d.totalParts) : "", d.totalParts ? affiche(Math.round(1e4 * tp / d.totalParts)) + " %" : "", affiche(tm)], { fond: clair, gras: true });
    });

    // ----- Détail : d'où vient chaque régularisation, ce qui n'est pas repris, les points à vérifier -----
    var DW = [42, 128, 190, 90, 85], DX = [X]; DW.forEach(function (w, k) { DX.push(DX[k] + w); });
    function table(titre, noms, lignes, droite, larg) {
      if (!lignes.length) return;
      var entete = function () { var x = X; noms.forEach(function (t, k) { cellule(x, y, larg[k], 15, t, { fond: fond, gras: true, align: "centre", taille: 7.5 }); x += larg[k]; }); y += 15; };
      place(80); y += 22; doc.texte(X, y, titre, { taille: 10, gras: true, couleur: "noir" }); y += 8; entete();
      lignes.forEach(function (l) {
        var h = Math.max.apply(null, l.map(function (t, k) { return droite.indexOf(k) >= 0 ? 14 : P.couper(String(t), larg[k] - 6, 7, false).length * 8.4 + 5; }));
        if (y + h > BAS) { suite(); entete(); }
        var x = X; l.forEach(function (t, k) { cellule(x, y, larg[k], h, t, { taille: 7, montant: droite.indexOf(k) >= 0, align: droite.indexOf(k) >= 0 ? "droite" : "" }); x += larg[k]; });
        y += h;
      });
    }
    table("Détail des régularisations", ["Compte", "Colonne", "Origine", "Solde ouvert", "Effet"], d.detail.map(function (x) { return [x[0], x[2], [x[3], x[4] && "pièce " + x[4], x[5] && "du " + x[5], x[8]].filter(Boolean).join(", "), x[6] === "" ? "" : affiche(x[6]), affiche(x[7])]; }), [3, 4], DW);
    table("Comptes non repris dans la 2072", ["Compte", "Libellé", "Motif", "Solde"], d.t.hors.map(function (l) { return [l.compte, l.libelle, l.motif, affiche(l.solde)]; }), [3], [42, 150, 263, 80]);
    var obs = Object.keys(d.notes || {}).filter(function (c) { return d.notes[c]; }).sort();
    table("Observations", ["Compte", "Observation"], obs.map(function (c) { return [c, d.notes[c]]; }), [], [42, 493]);
    table("Points à vérifier", ["N°", "Point"], d.alertes.map(function (t, k) { return [String(11 + k), t]; }), [], [42, 493]);
    P.pied(doc, jour, "");
    P.numeroteCabinet(doc);
    return doc;
  }

  var api = { feuilles: feuilles, classeur: classeur, pdf: pdf, nomColonne: nomColonne, PASSAGE: PASSAGE, I100: I100 };
  if (NODE) module.exports = api; else racine.Exports2072 = api;
})(typeof window !== "undefined" ? window : this);
