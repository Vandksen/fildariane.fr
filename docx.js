/* Le Fil d’Ariane — petit générateur de document Word (.docx), sans dépendance : le fichier est
   fabriqué dans le navigateur, rien n'est envoyé.

   Un .docx est une archive zip de fichiers XML. Ce fichier apporte :
     - MiniZip.creer() : une archive zip sans compression (méthode « stored »), assez pour Word ;
     - MiniDocx.creer(o) : un document A4 avec titres, paragraphes, points numérotés, puces,
       filets, sauts de page et images JPEG (une page jointe en annexe, par exemple).

   Usage :
     var d = MiniDocx.creer({ marges: 2 });
     d.titre("Points en suspens au 31/12/2026");
     d.paragraphe("Bonjour Madame,");
     d.section("Trésorerie");
     d.point("1.", "Merci de me transmettre…");
     d.puce("le contrat de votre emprunt");
     d.telecharger("liste.docx");

   Polices : Arial partout (présente sur tous les postes) ; couleurs reprises du PDF du site. */
(function () {
  "use strict";

  // ---------- Zip (stored) ----------
  var TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(octets) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < octets.length; i++) c = TABLE[(c ^ octets[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  // Filigrane de protection des classeurs Excel (règle : section 70 de .claude/CLAUDE.md), posé par logoClasseur :
  // image de fond répétée derrière les cellules, à l'écran (Excel ne l'imprime pas), et mention en haut de chaque page imprimée.
  var PROTECTION = "Le Fil d’Ariane (fildariane.fr) : l’ensemble du site est une œuvre protégée, qui ne peut être recopiée sans l’autorisation du propriétaire.";
  var TRAME = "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";   // PNG de 460 x 300 pixels
  // Feuille avec sa mention imprimée et son fond, chacun à la place que fixe le format (ordre des éléments de CT_Worksheet).
  function feuilleProtegee(xml, rel) {
    var haut = "<oddHeader>&amp;C&amp;7&amp;K73788F" + PROTECTION + "</oddHeader>";
    if (/<headerFooter[^>]*>/.test(xml)) xml = xml.replace(/<headerFooter[^>]*>/, function (m) { return m + haut; });
    else xml = avant(xml, ["rowBreaks", "colBreaks", "customProperties", "cellWatches", "ignoredErrors", "smartTags", "drawing", "legacyDrawing", "legacyDrawingHF", "picture", "oleObjects", "controls", "webPublishItems", "tableParts", "extLst"], "<headerFooter>" + haut + "</headerFooter>");
    return avant(xml, ["oleObjects", "controls", "webPublishItems", "tableParts", "extLst"], '<picture xmlns:r="' + rel + '" r:id="rId2"/>');
  }
  // Pose « ajout » avant le premier des éléments « suivants » présents, sinon à la fin de la feuille.
  function avant(xml, suivants, ajout) {
    var k = xml.search(new RegExp("<(" + suivants.join("|") + ")[ />]"));
    if (k < 0) k = xml.lastIndexOf("</worksheet>");
    return xml.slice(0, k) + ajout + xml.slice(k);
  }
  function octetsDe(base64) {
    var b = atob(base64), o = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) o[i] = b.charCodeAt(i);
    return o;
  }
  function creerZip() {
    var fichiers = [], enc = new TextEncoder();
    var d = new Date(), heure = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
        jour = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    return {
      // contenu : texte (encodé en UTF-8) ou Uint8Array.
      ajoute: function (nom, contenu) {
        fichiers.push({ nom: enc.encode(nom), octets: typeof contenu === "string" ? enc.encode(contenu) : contenu });
        return this;
      },
      // Classeur Excel : l'image { largeur, hauteur, jpeg (base64) } en haut de chaque feuille, au-dessus du titre de
      // la ligne 1 (agrandie : le titre reste en bas de sa ligne). À appeler une fois toutes les feuilles ajoutées.
      // Pose aussi, avec ou sans image (null), le filigrane de protection : tout classeur passe par ici.
      logoClasseur: function (img) {
        var zip = this, dec = new TextDecoder(), n = 0, NS = "http://schemas.openxmlformats.org/";
        var XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', REL = NS + "officeDocument/2006/relationships", types = null;
        var lien = function (id, type, cible) { return '<Relationship Id="' + id + '" Type="' + REL + "/" + type + '" Target="' + cible + '"/>'; };
        var liens = function (l) { return XML + '<Relationships xmlns="' + NS + 'package/2006/relationships">' + l + "</Relationships>"; };
        var l = 170 * 9525, h = img ? Math.round(l * img.hauteur / img.largeur) : 0;   // 170 pixels de large
        fichiers.slice().forEach(function (f) {
          var nom = dec.decode(f.nom), m = /^xl\/worksheets\/(sheet\d+)\.xml$/.exec(nom);
          if (nom === "[Content_Types].xml") types = f;
          if (!m) return;
          n++;
          f.octets = enc.encode(feuilleProtegee(dec.decode(f.octets), REL));
          zip.ajoute("xl/worksheets/_rels/" + m[1] + ".xml.rels", liens((img ? lien("rId1", "drawing", "../drawings/drawing" + n + ".xml") : "") + lien("rId2", "image", "../media/filigrane.png")));
          if (!img) return;
          f.octets = enc.encode(dec.decode(f.octets).replace('<row r="1">', '<row r="1" ht="50" customHeight="1">')
            .replace("<picture ", '<drawing xmlns:r="' + REL + '" r:id="rId1"/><picture '));
          zip.ajoute("xl/drawings/_rels/drawing" + n + ".xml.rels", liens(lien("rId1", "image", "../media/logo.jpeg")))
            .ajoute("xl/drawings/drawing" + n + ".xml", XML + '<xdr:wsDr xmlns:xdr="' + NS + 'drawingml/2006/spreadsheetDrawing" xmlns:a="' + NS + 'drawingml/2006/main">' +
              '<xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>38100</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>57150</xdr:rowOff></xdr:from><xdr:ext cx="' + l + '" cy="' + h + '"/>' +
              '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="Logo" descr="ARIANE EXPERTS"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>' +
              '<xdr:blipFill><a:blip xmlns:r="' + REL + '" r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>' +
              '<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + l + '" cy="' + h + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>');
        });
        var ajouts = '<Default Extension="png" ContentType="image/png"/>' + (img ? '<Default Extension="jpeg" ContentType="image/jpeg"/>' : "");
        for (var k = 1; img && k <= n; k++) ajouts += '<Override PartName="/xl/drawings/drawing' + k + '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>';
        types.octets = enc.encode(dec.decode(types.octets).replace("</Types>", ajouts + "</Types>"));
        zip.ajoute("xl/media/filigrane.png", octetsDe(TRAME));
        return img ? zip.ajoute("xl/media/logo.jpeg", octetsDe(img.jpeg)) : zip;
      },
      octets: function () {
        var parties = [], central = [], pos = 0;
        var mot = function (v) { return [v & 0xFF, (v >>> 8) & 0xFF]; }, long = function (v) { return [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF]; };
        fichiers.forEach(function (f) {
          var crc = crc32(f.octets), taille = f.octets.length;
          // Drapeau 0x0800 : noms en UTF-8.
          var commun = [].concat(mot(20), mot(0x0800), mot(0), mot(heure), mot(jour), long(crc), long(taille), long(taille), mot(f.nom.length), mot(0));
          var local = new Uint8Array([0x50, 0x4B, 0x03, 0x04].concat(commun));
          parties.push(local, f.nom, f.octets);
          central.push(new Uint8Array([0x50, 0x4B, 0x01, 0x02].concat(mot(20), commun, mot(0), mot(0), mot(0), long(0), long(pos))), f.nom);
          pos += local.length + f.nom.length + taille;
        });
        var tailleCentral = central.reduce(function (t, p) { return t + p.length; }, 0);
        var fin = new Uint8Array([0x50, 0x4B, 0x05, 0x06].concat(mot(0), mot(0), mot(fichiers.length), mot(fichiers.length), long(tailleCentral), long(pos), mot(0)));
        var tout = parties.concat(central, [fin]), n = tout.reduce(function (t, p) { return t + p.length; }, 0), sortie = new Uint8Array(n), o = 0;
        tout.forEach(function (p) { sortie.set(p, o); o += p.length; });
        return sortie;
      }
    };
  }
  window.MiniZip = { PROTECTION: PROTECTION, creer: creerZip, crc32: crc32 };

  // ---------- Document Word ----------
  var BLEU = "1136DB", ENCRE = "1B2450", GRIS = "565D78", TRAIT = "D1CCBD";
  // Les caractères de contrôle interdits en XML 1.0 sont retirés : un seul rend le document illisible.
  function x(t) { return String(t).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  // Un morceau de texte : o = { gras, italique, couleur, taille (en points) }.
  function run(texte, o) {
    o = o || {};
    var p = "<w:rPr>" + (o.gras ? "<w:b/>" : "") + (o.italique ? "<w:i/>" : "") + (o.couleur ? '<w:color w:val="' + o.couleur + '"/>' : "") +
            (o.taille ? '<w:sz w:val="' + Math.round(o.taille * 2) + '"/>' : "") + (o.majuscules ? "<w:caps/>" : "") + "</w:rPr>";
    // U+000B : saut de ligne manuel (Maj+Entrée) d'un texte collé depuis Word ou Outlook.
    return String(texte).split(/[\n\u000B]/).map(function (l, k) { return (k ? "<w:r>" + p + "<w:br/></w:r>" : "") + '<w:r>' + p + '<w:t xml:space="preserve">' + x(l) + "</w:t></w:r>"; }).join("");
  }

  // options.charte : couleurs et mise en forme d'une charte de cabinet, par exemple celle d'ARIANE
  // EXPERTS { accent: "F39910", encre: "000000", gris: "6B6C6E", numero: "000000", section: "000000",
  // justifie: true } : accent = filets, section = titres de partie, numero = numéros des points.
  function creer(options) {
    options = options || {};
    var c = options.charte || {}, ACCENT = c.accent || BLEU, ENC = c.encre || ENCRE, GR = c.gris || GRIS,
        NUM = c.numero || BLEU, SEC = c.section || BLEU, JC = c.justifie ? '<w:jc w:val="both"/>' : "";
    var corps = [], images = [], liens = [], marge = Math.round((options.marges || 2) * 567);   // cm -> vingtièmes de point
    var largeurUtile = 11906 - 2 * marge;   // A4 : 11 906 vingtièmes de point de large
    var para = function (contenu, pPr) { corps.push("<w:p>" + (pPr ? "<w:pPr>" + pPr + "</w:pPr>" : "") + contenu + "</w:p>"); };
    var espace = function (avant, apres) { return '<w:spacing w:before="' + (avant || 0) + '" w:after="' + (apres || 0) + '"/>'; };
    var d = {
      titre: function (texte, o) { o = o || {}; para(run(texte, { gras: true, taille: o.taille || 20, couleur: ENC }), '<w:pStyle w:val="Title"/>' + espace(0, o.apres === undefined ? 160 : o.apres)); return d; },
      // Mention discrète en haut (nom du cabinet, nom de l'outil).
      mention: function (texte) { para(run(texte, { gras: true, taille: 9, couleur: BLEU }), espace(0, 120)); return d; },
      // Couples libellé / valeur sur une ligne : [["Client", "MIRABELLE"], …].
      infos: function (couples) {
        para(couples.map(function (c, k) { return (k ? run("     ") : "") + run(c[0].toUpperCase() + "  ", { taille: 7.5, gras: true, couleur: GRIS }) + run(c[1], { gras: true, taille: 10 }); }).join(""), espace(0, 200));
        return d;
      },
      // o.align : "gauche", "droite", "centre" ou "justifie" (justifié par défaut avec une charte) ;
      // o.retrait : retrait à gauche en cm ; o.avant / o.apres : espace en vingtièmes de point ; o.garde : avec le suivant.
      paragraphe: function (texte, o) { d.morceaux([[texte, o]], o); return d; },
      // Paragraphe fait de morceaux de mises en forme différentes : [["Strasbourg, le "], ["13/12/2026", { gras: true }]].
      morceaux: function (liste, o) {
        o = o || {};
        var jc = { gauche: '<w:jc w:val="left"/>', droite: '<w:jc w:val="right"/>', centre: '<w:jc w:val="center"/>', justifie: '<w:jc w:val="both"/>' }[o.align] || JC;
        var ind = o.retrait ? '<w:ind w:left="' + Math.round(o.retrait * 567) + '"/>' : "";   // retrait à gauche, en cm
        para(liste.map(function (m) { return run(m[0], m[1]); }).join(""), (o.garde ? "<w:keepNext/>" : "") + ind + jc + espace(o.avant || 0, o.apres === undefined ? 120 : o.apres));
        return d;
      },
      // Bandeau de couples libellé / valeur côte à côte, entre deux filets : libellés en petites
      // capitales grises, valeurs dessous.
      bandeau: function (couples) {
        var pas = Math.floor(largeurUtile / couples.length), tabs = couples.slice(1).map(function (x, k) { return '<w:tab w:val="left" w:pos="' + pas * (k + 1) + '"/>'; }).join("");
        var ligne = function (i, o) { return couples.map(function (cpl, k) { return (k ? "<w:r><w:tab/></w:r>" : "") + run(cpl[i], o); }).join(""); };
        var filet = '<w:pBdr><w:top w:val="single" w:sz="6" w:space="4" w:color="' + ENC + '"/><w:bottom w:val="single" w:sz="6" w:space="4" w:color="' + ENC + '"/></w:pBdr>';
        para(ligne(0, { taille: 7, couleur: GR, majuscules: true }) + '<w:r><w:br/></w:r>' + ligne(1, { gras: true }),
             '<w:tabs>' + tabs + '</w:tabs>' + filet + espace(120, 240));
        return d;
      },
      // Titre de partie, en capitales bleues, souligné d'un trait bleu.
      section: function (texte) {
        para(run(texte, { gras: true, taille: 8.5, couleur: SEC, majuscules: true }),
             '<w:pStyle w:val="Heading2"/><w:keepNext/>' + espace(280, 100) + '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="2" w:color="' + ACCENT + '"/></w:pBdr>');
        return d;
      },
      // Point numéroté (numéro écrit en texte : il ne se décale pas quand on retouche le document).
      point: function (numero, texte) {
        para(run(numero, { gras: true, couleur: NUM }) + "<w:r><w:tab/></w:r>" + run(texte),
             '<w:tabs><w:tab w:val="left" w:pos="425"/></w:tabs><w:ind w:left="425" w:hanging="425"/>' + JC + espace(120, 40));
        return d;
      },
      // o (facultatif) : { taille, apres }.
      puce: function (texte, o) {
        o = o || {};
        para(run("–", { couleur: GR, taille: o.taille }) + "<w:r><w:tab/></w:r>" + run(texte, { taille: o.taille }),
             '<w:tabs><w:tab w:val="left" w:pos="709"/></w:tabs><w:ind w:left="709" w:hanging="284"/>' + JC + espace(0, o.apres === undefined ? 30 : o.apres));
        return d;
      },
      // Paragraphe terminé par un lien cliquable, souligné, dans la couleur donnée.
      lien: function (avant, texte, adresse, couleur) {
        liens.push(adresse);
        var p = '<w:rPr><w:color w:val="' + (couleur || ACCENT) + '"/><w:u w:val="single"/></w:rPr>';
        para(run(avant) + '<w:hyperlink r:id="rIdLien' + liens.length + '"><w:r>' + p + '<w:t xml:space="preserve">' + x(texte) + '</w:t></w:r></w:hyperlink>', espace(0, 120));
        return d;
      },
      // Tableau : largeurs en parts de la largeur utile, première ligne répétée en tête de page. o.droite : rangs des colonnes calées à droite.
      tableau: function (entetes, lignes, largeurs, o) {
        o = o || {};
        var l = largeurs.map(function (p) { return Math.round(p * largeurUtile); }), t = o.taille || 8.5, droite = o.droite || [];
        var filet = ["top", "left", "bottom", "right", "insideH", "insideV"].map(function (b) { return "<w:" + b + ' w:val="single" w:sz="4" w:space="0" w:color="' + TRAIT + '"/>'; }).join("");
        var rang = function (cases, tete) {
          return "<w:tr><w:trPr><w:cantSplit/>" + (tete ? "" : '<w:trHeight w:val="520" w:hRule="atLeast"/>') + (tete ? "<w:tblHeader/>" : "") + "</w:trPr>" + cases.map(function (v, k) {
            return '<w:tc><w:tcPr><w:tcW w:w="' + l[k] + '" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:spacing w:before="40" w:after="40" w:line="240" w:lineRule="auto"/><w:jc w:val="' + (droite.indexOf(k) !== -1 ? "right" : "left") + '"/></w:pPr>' + run(v, { taille: t, gras: tete, couleur: tete ? SEC : undefined }) + "</w:p></w:tc>";
          }).join("") + "</w:tr>";
        };
        corps.push('<w:tbl><w:tblPr><w:tblW w:w="' + largeurUtile + '" w:type="dxa"/><w:tblBorders>' + filet + '</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' +
          l.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join("") + "</w:tblGrid>" + rang(entetes, true) + lignes.map(function (c) { return rang(c, false); }).join("") + "</w:tbl>");
        para("", espace(0, 0));
        return d;
      },
      saut: function () { para('<w:r><w:br w:type="page"/></w:r>'); return d; },
      // Libellé à gauche, montant calé à droite (tabulation droite en fin de ligne).
      montant: function (libelle, valeur, o) {
        o = o || {};
        para(run(libelle, o) + '<w:r><w:tab/></w:r>' + run(valeur, o), '<w:tabs><w:tab w:val="right" w:pos="' + largeurUtile + '"/></w:tabs>' + espace(0, 60));
        return d;
      },
      // Deux textes côte à côte (signatures) : le second commence au milieu de la ligne. \n : ligne suivante.
      colonnes: function (gauche, droite, o) {
        o = o || {};
        var a = String(gauche).split("\n"), b = String(droite).split("\n"), n = Math.max(a.length, b.length), r = [];
        for (var i = 0; i < n; i++) r.push((i ? '<w:r><w:br/></w:r>' : "") + run(a[i] || "", o) + '<w:r><w:tab/></w:r>' + run(b[i] || "", o));
        para(r.join(""), '<w:keepLines/><w:tabs><w:tab w:val="left" w:pos="' + Math.round(largeurUtile / 2) + '"/></w:tabs>' + espace(o.avant || 0, 120));
        return d;
      },
      // Image JPEG { largeur, hauteur (pixels), jpeg (base64) }, à la largeur utile au plus, et à
      // la hauteur donnée (en cm) au plus. o : largeurCm (largeur imposée), gauche (sans cadre,
      // alignée à gauche : un logo), apres (espace après, en vingtièmes de point).
      image: function (img, hauteurMaxCm, o) {
        o = o || {};
        var n = images.length + 1, emuLargeur = o.largeurCm ? Math.round(o.largeurCm * 360000) : largeurUtile * 635, emuHauteur = Math.round(emuLargeur * img.hauteur / img.largeur);
        var max = Math.round((hauteurMaxCm || 23) * 360000);
        if (emuHauteur > max) { emuLargeur = Math.round(emuLargeur * max / emuHauteur); emuHauteur = max; }
        images.push(img);
        para('<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + emuLargeur + '" cy="' + emuHauteur + '"/>' +
             '<wp:docPr id="' + n + '" name="Annexe ' + n + '"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
             '<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
             '<pic:nvPicPr><pic:cNvPr id="' + n + '" name="image' + n + '.jpeg"/><pic:cNvPicPr/></pic:nvPicPr>' +
             '<pic:blipFill><a:blip r:embed="rIdImage' + n + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
             '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + emuLargeur + '" cy="' + emuHauteur + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' +
             (o.gauche ? "" : '<a:ln w="6350"><a:solidFill><a:srgbClr val="' + TRAIT + '"/></a:solidFill></a:ln>') + '</pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>',
             (o.gauche ? '<w:jc w:val="left"/>' + espace(0, o.apres || 0) : '<w:jc w:val="center"/>'));
        return d;
      },
      octets: function (piedTexte) {
        var ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
                 'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';
        var pied = piedTexte ? '<w:footerReference w:type="default" r:id="rIdPied"/>' : "";
        var document = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ' + ns + '><w:body>' + corps.join("") +
          '<w:sectPr>' + pied + '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="' + marge + '" w:right="' + marge + '" w:bottom="' + marge + '" w:left="' + marge +
          '" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>';
        var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
          '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:eastAsia="Arial"/><w:sz w:val="20"/><w:color w:val="' + ENC + '"/><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault>' +
          '<w:pPrDefault><w:pPr><w:spacing w:after="80" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
          '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
          '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:qFormat/></w:style>' +
          '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:outlineLvl w:val="1"/></w:pPr></w:style>' +
          '<w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/></w:style></w:styles>';
        var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
          (piedTexte ? '<Relationship Id="rIdPied" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' : "") +
          liens.map(function (l, k) { return '<Relationship Id="rIdLien' + (k + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="' + x(l) + '" TargetMode="External"/>'; }).join("") +
          images.map(function (im, k) { return '<Relationship Id="rIdImage' + (k + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image' + (k + 1) + '.jpeg"/>'; }).join("") +
          "</Relationships>";
        var zip = creerZip()
          .ajoute("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
            '<Default Extension="jpeg" ContentType="image/jpeg"/>' +
            '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
            '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
            (piedTexte ? '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' : "") + "</Types>")
          .ajoute("_rels/.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
          .ajoute("word/document.xml", document)
          .ajoute("word/styles.xml", styles)
          .ajoute("word/_rels/document.xml.rels", rels);
        if (piedTexte) {
          // Pied de page : le texte donné, puis « Page n / total ».
          zip.ajoute("word/footer1.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ' + ns + '><w:p><w:pPr><w:pStyle w:val="Footer"/>' +
            '<w:pBdr><w:top w:val="single" w:sz="4" w:space="4" w:color="' + TRAIT + '"/></w:pBdr><w:tabs><w:tab w:val="right" w:pos="' + largeurUtile + '"/></w:tabs></w:pPr>' +
            run(piedTexte, { taille: 8, couleur: GRIS }) + '<w:r><w:rPr><w:sz w:val="16"/><w:color w:val="' + GRIS + '"/></w:rPr><w:tab/><w:t xml:space="preserve">Page </w:t></w:r>' +
            '<w:fldSimple w:instr="PAGE"><w:r><w:rPr><w:sz w:val="16"/><w:color w:val="' + GRIS + '"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple>' +
            '<w:r><w:rPr><w:sz w:val="16"/><w:color w:val="' + GRIS + '"/></w:rPr><w:t xml:space="preserve"> / </w:t></w:r>' +
            '<w:fldSimple w:instr="NUMPAGES"><w:r><w:rPr><w:sz w:val="16"/><w:color w:val="' + GRIS + '"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>');
        }
        images.forEach(function (im, k) {
          var b = atob(im.jpeg), o = new Uint8Array(b.length);
          for (var i = 0; i < b.length; i++) o[i] = b.charCodeAt(i);
          zip.ajoute("word/media/image" + (k + 1) + ".jpeg", o);
        });
        return zip.octets();
      },
      telecharger: function (nom, piedTexte) {
        var blob = new Blob([d.octets(piedTexte)], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = nom;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
      }
    };
    return d;
  }
  window.MiniDocx = { creer: creer };
})();
