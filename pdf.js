/* Le Fil d’Ariane — petit générateur de PDF, sans dépendance : le fichier est fabriqué dans le
   navigateur, rien n'est envoyé.

   Il sait faire ce qu'il faut pour un justificatif d'une page A4 : du texte en Helvetica
   (normal ou gras), des traits, des rectangles pleins, l'icône « M » du site, des zones
   cliquables qui ouvrent une adresse et des images PNG indexées (une page jointe en annexe). Il
   sait aussi poser des champs de formulaire (AcroForm, sans script) : zones de texte et cases à
   cocher, que l'on remplit dans Chrome, Edge, Acrobat ou un autre lecteur, et dont le cadre est
   dessiné sur la page pour rester visible à l'impression. Les positions sont données en
   points (1/72 de pouce) depuis le coin haut gauche de la page, qui mesure 595 × 842.

   Usage :
     var doc = MiniPdf.creer();
     doc.texte(40, 60, "Titre", { taille: 20, gras: true });
     var y = doc.paragraphe(40, 90, 515, "Un texte long, coupé à la largeur donnée.");
     doc.telecharger("justificatif.pdf");
*/
(function () {
  "use strict";

  var LARGEUR = 595, HAUTEUR = 842;
  var COULEURS = {
    bleu: [0.067, 0.212, 0.859], encre: [0.106, 0.141, 0.314], gris: [0.337, 0.365, 0.471],
    trait: [0.82, 0.80, 0.74], fond: [0.957, 0.937, 0.890], blanc: [1, 1, 1],
    ombre: [0.490, 0.576, 0.941], rouge: [0.773, 0.118, 0.141], cadre: [0.45, 0.48, 0.58],
    vert: [0.118, 0.420, 0.227], vertFond: [0.918, 0.965, 0.925], rougeFond: [0.984, 0.898, 0.890],
    // Charte ARIANE EXPERTS 2026 (export en mode cabinet) : noir du corps, orange des filets,
    // orange clair de la pagination, gris des mentions.
    noir: [0, 0, 0], orange: [0.953, 0.6, 0.063], orangeClair: [0.969, 0.706, 0.275], grisCharte: [0.42, 0.424, 0.431],
    fondCharte: [0.953, 0.953, 0.953], traitCharte: [0.82, 0.82, 0.82],
    // Couleur des liens vers Dext (dépôt des justificatifs).
    dext: [0.949, 0.396, 0.133],
    // Tableau de flux de trésorerie : a généré, a consommé. Bleu et orange foncé, distincts pour un daltonien et en clarté ;
    // les mêmes en mode cabinet, où l'orange de la charte serait trop clair pour écrire un montant.
    genere: [0.067, 0.212, 0.859], consomme: [0.706, 0.325, 0.035],
    // Titres et totaux du Tableau de passage 2072, repris du modèle du cabinet (#FFC000 et #FFF2CC).
    or: [1, 0.753, 0], orClair: [1, 0.949, 0.8]
  };
  var SITE = "https://fildariane.fr/";

  // Ancienne icône du site, gardée en secours si le dessin d'Ariane ne peut pas être lu :
  // le « M » en pixels avec son ombre dure (cadré sur les 20 cases utiles). "1" = bleu, "3" = ombre.
  var ICONE_M = [
    "....................",
    "....................",
    ".1111........1111...",
    ".1111........1111...",
    ".111111....11111133.",
    ".111111....11111133.",
    ".111111111111111133.",
    ".111111111111111133.",
    ".111133111133111133.",
    ".111133111133111133.",
    ".111133..3333111133.",
    ".111133..3333111133.",
    ".111133......111133.",
    ".111133......111133.",
    ".111133......111133.",
    ".111133......111133.",
    "...3333........3333.",
    "...3333........3333.",
    "....................",
    "...................."
  ];

  // Icône du site dans les PDF (1.151.3) : la silhouette d'Ariane, lue dans le dessin vectoriel
  // images/fil-ariane-icone.svg (le dessin seul, sans son carré de fond) et traduite en tracés PDF, sans
  // recopie du dessin ici. Lu dès le chargement ; à défaut, lu au premier PDF. Sans lui, le « M ».
  var ICONE_SVG = "images/fil-ariane-icone.svg";
  var traceAriane = null;
  function lisAriane(source) {
    if (traceAriane || !source) return traceAriane;
    var g = /<g transform="translate\(([-\d.]+) ([-\d.]+)\) scale\(([\d.]+)\) translate\(([-\d.]+) ([-\d.]+)\)"/.exec(source);
    var chemins = source.match(/ d="[^"]+"/g);
    if (!g || !chemins) return null;
    var ax = +g[1], ay = +g[2], ech = +g[3], bx = +g[4], by = +g[5];
    // Repère du PDF : 0 à 256, y vers le haut.
    var xs = [], ys = [];
    var pt = function (x, y) {
      var X = ax + ech * (x + bx), Y = 256 - (ay + ech * (y + by));
      xs.push(X); ys.push(Y);
      return nombre(X) + " " + nombre(Y);
    };
    var ops = [];
    chemins.forEach(function (d) {
      var j = d.slice(4, -1).match(/[MLCHVZ]|-?\d*\.?\d+(?:e-?\d+)?/gi), i = 0, cmd = "", x = 0, y = 0, x0 = 0, y0 = 0;
      while (i < j.length) {
        if (/[a-z]/i.test(j[i])) cmd = j[i++];
        if (cmd === "Z" || cmd === "z") { ops.push("h"); x = x0; y = y0; continue; }
        if (cmd === "M" || cmd === "L") {
          x = +j[i]; y = +j[i + 1]; i += 2;
          ops.push(pt(x, y) + (cmd === "M" ? " m" : " l"));
          if (cmd === "M") { x0 = x; y0 = y; cmd = "L"; }
        } else if (cmd === "H") { x = +j[i++]; ops.push(pt(x, y) + " l"); }
        else if (cmd === "V") { y = +j[i++]; ops.push(pt(x, y) + " l"); }
        else if (cmd === "C") {
          ops.push(pt(+j[i], +j[i + 1]) + " " + pt(+j[i + 2], +j[i + 3]) + " " + pt(+j[i + 4], +j[i + 5]) + " c");
          x = +j[i + 4]; y = +j[i + 5]; i += 6;
        } else return;   // commande inattendue : on laisse le « M »
      }
    });
    // Le dessin seul, en bleu, sans fond (pair-impair, comme dans le SVG), agrandi pour occuper
    // tout le carré de l'icône : on le recadre sur ses bords réels, centré.
    var x1 = Math.min.apply(null, xs), x2 = Math.max.apply(null, xs), y1 = Math.min.apply(null, ys), y2 = Math.max.apply(null, ys);
    var f = 256 / Math.max(x2 - x1, y2 - y1), dx = (256 - f * (x2 - x1)) / 2 - f * x1, dy = (256 - f * (y2 - y1)) / 2 - f * y1;
    traceAriane = "0.067 0.212 0.859 rg q " + nombre(f) + " 0 0 " + nombre(f) + " " + nombre(dx) + " " + nombre(dy) + " cm " + ops.join(" ") + " f* Q";
    return traceAriane;
  }
  function chargeAriane(synchrone) {
    if (traceAriane) return;
    try {
      if (synchrone) {
        var x = new XMLHttpRequest(); x.open("GET", ICONE_SVG, false); x.send();
        if (x.status === 200 || x.status === 0) lisAriane(x.responseText);
      } else if (window.fetch) {
        fetch(ICONE_SVG).then(function (r) { return r.ok ? r.text() : ""; }).then(lisAriane).catch(function () {});
      }
    } catch (e) { /* hors ligne sans copie : le « M » reste */ }
  }
  chargeAriane(false);

  // Largeurs des caractères d'Helvetica et d'Helvetica gras, en millièmes du corps, pour les
  // codes 32 à 126. Elles servent à aligner à droite et à couper les lignes.
  var NORMAL = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
    1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
    667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
    333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
    556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
  var GRAS = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
    975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
    667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
    333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
    611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
  // Caractères hors de la plage 32-126 : code dans le jeu WinAnsi et largeur [normal, gras].
  var SPECIAUX = {
    "€": [128, 556, 556], "’": [146, 222, 278], "‘": [145, 222, 278], "“": [147, 333, 500], "”": [148, 333, 500],
    "–": [150, 556, 556], "—": [151, 1000, 1000], "…": [133, 1000, 1000], "œ": [156, 944, 944], "Œ": [140, 1000, 1000],
    "«": [171, 556, 556], "»": [187, 556, 556], "°": [176, 400, 400], "×": [215, 584, 584], "·": [183, 278, 278], "§": [167, 556, 556],
    "•": [149, 350, 350], "±": [177, 584, 584], "¼": [188, 834, 834], "½": [189, 834, 834], "¾": [190, 834, 834],
    // Signe moins (U+2212) des montants : écrit comme le trait d'union, absent du jeu WinAnsi.
    "−": [45, 333, 333], "©": [169, 737, 737]
  };

  // Un caractère -> [code WinAnsi, largeur]. Les espaces insécables deviennent des espaces ;
  // une lettre accentuée a la largeur de sa lettre de base ; un caractère inconnu devient « ? ».
  function car(c, gras) {
    var table = gras ? GRAS : NORMAL, n = c.charCodeAt(0);
    if (n === 160 || n === 8239 || n === 8201 || n === 9) { c = " "; n = 32; }
    // Exposants et indices (« m² », « CO₂ ») : un chiffre ordinaire, que les polices du PDF connaissent.
    var chiffre = "⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉".indexOf(c);
    if (chiffre !== -1) { c = String(chiffre % 10); n = 48 + chiffre % 10; }
    if (n >= 32 && n <= 126) return [n, table[n - 32]];
    if (SPECIAUX[c]) return [SPECIAUX[c][0], SPECIAUX[c][gras ? 2 : 1]];
    if (n >= 192 && n <= 255) {
      var base = c.normalize("NFD").charCodeAt(0);
      return [n, base >= 32 && base <= 126 ? table[base - 32] : 556];
    }
    return [63, table[63 - 32]];
  }

  // Signes que les polices du PDF n'ont pas, écrits autrement plutôt qu'en « ? » : « ≥ 5 000 € » devient « >= 5 000 € ».
  var ECRITS = { "≥": ">=", "≤": "<=", "→": "->", "⇒": "=>", "←": "<-", "≠": "<>", "≈": "~", "✓": "v", "‑": "-", "\u200b": "", "\ufe0f": "" };
  function lisible(texte) { return String(texte).replace(/[≥≤→⇒←≠≈✓‑\u200b\ufe0f]/g, function (c) { return ECRITS[c]; }); }

  function largeur(texte, taille, gras) {
    texte = lisible(texte);
    var total = 0;
    for (var i = 0; i < texte.length; i++) total += car(texte.charAt(i), gras)[1];
    return total * taille / 1000;
  }

  // Texte -> chaîne PDF entre parenthèses, en octets WinAnsi.
  function chaine(texte, gras) {
    texte = lisible(texte);
    var s = "(";
    for (var i = 0; i < texte.length; i++) {
      var code = car(texte.charAt(i), gras)[0];
      if (code === 40 || code === 41 || code === 92) s += "\\";
      s += String.fromCharCode(code);
    }
    return s + ")";
  }

  function nombre(n) { return String(Math.round(n * 100) / 100); }
  // Mode cabinet (html.categorie-cabinet) : les couleurs du site sont remplacées par celles de la
  // charte ARIANE EXPERTS 2026 (noir, gris, filets orange), pour tous les justificatifs.
  var CHARTE = { bleu: "noir", encre: "noir", gris: "grisCharte", ombre: "grisCharte", fond: "fondCharte", cadre: "grisCharte", trait: "traitCharte" };
  var paletteCabinet = false;
  function couleur(c) {
    if (paletteCabinet && CHARTE[c || "encre"]) c = CHARTE[c || "encre"];
    var v = COULEURS[c] || COULEURS.encre;
    return nombre(v[0]) + " " + nombre(v[1]) + " " + nombre(v[2]);
  }

  // Texte -> chaîne PDF en UTF-16 (valeur et nom d'un champ de formulaire).
  function unicode(texte) {
    var s = "<FEFF";
    for (var i = 0; i < texte.length; i++) s += ("000" + texte.charCodeAt(i).toString(16).toUpperCase()).slice(-4);
    return s + ">";
  }

  // Coupe un texte en lignes qui tiennent dans la largeur donnée.
  function couper(texte, max, taille, gras) {
    var lignes = [];
    String(texte).split("\n").forEach(function (bloc) {
      var ligne = "";
      bloc.split(" ").forEach(function (mot) {
        var essai = ligne ? ligne + " " + mot : mot;
        if (ligne && largeur(essai, taille, gras) > max) { lignes.push(ligne); ligne = mot; }
        else ligne = essai;
      });
      lignes.push(ligne);
    });
    return lignes;
  }
  // Comme couper(), sans jamais séparer les chiffres d'un montant ni son signe € ou %, et en
  // coupant un mot plus large que la place.
  function couperNet(texte, max, taille, gras) {
    var lignes = [];
    couper(String(texte).replace(/(\d) (?=\d{3}(?!\d))/g, "$1\u00a0").replace(/ (?=[€%])/g, "\u00a0"), max, taille, gras).forEach(function (l) {
      while (l.length > 1 && largeur(l, taille, gras) > max) {
        var n = l.length - 1;
        while (n > 1 && largeur(l.slice(0, n), taille, gras) > max) n--;
        lignes.push(l.slice(0, n));
        l = l.slice(n);
      }
      lignes.push(l);
    });
    return lignes;
  }
  // Plus grand corps, de « taille » à « mini », qui fait tenir le texte dans la largeur.
  function corpsPour(texte, max, taille, mini, gras) {
    var l = largeur(String(texte), taille, gras);
    return l <= max ? taille : Math.max(mini, Math.floor(taille * max / l * 20) / 20);
  }
  // Titre d'un justificatif : corps réduit s'il est long, puis sur plusieurs lignes. Renvoie la
  // hauteur ajoutée par les lignes en plus.
  function ecritTitre(doc, y, titre, taille, mini, couleur) {
    var max = LARGEUR - 96, t = corpsPour(titre, max, taille, mini, true), pas = t * 1.25;
    var lignes = couperNet(titre, max, t, true);
    lignes.forEach(function (l, k) { doc.texte(48, y + k * pas, l, { taille: t, gras: true, couleur: couleur }); });
    return (lignes.length - 1) * pas;
  }

  // Icône du dictionnaire de commun.js (tracé Phosphor, grille de 256) traduite en tracés PDF, dans un carré de 1 × 1,
  // y vers le haut. Tous les ordres d'un tracé SVG sauf Q et T ; les arcs deviennent des courbes de Bézier.
  var traces = {};
  function traceIcone(d) {
    if (traces[d]) return traces[d];
    var j = d.match(/[a-z]|-?(?:\d+\.?\d*|\.\d+)/gi), i = 0, cmd = "", x = 0, y = 0, x0 = 0, y0 = 0, cx = 0, cy = 0, o = [];
    var pt = function (a, b) { return (a / 256).toFixed(4) + " " + (1 - b / 256).toFixed(4); };
    var courbe = function (a, b, c, e, f, g) { o.push(pt(a, b) + " " + pt(c, e) + " " + pt(f, g) + " c"); cx = c; cy = e; x = f; y = g; };
    var arc = function (rx, ry, phi, grand, sens, X, Y) {   // annexe F.6 de la norme SVG
      if (x === X && y === Y) return;
      phi *= Math.PI / 180; var co = Math.cos(phi), si = Math.sin(phi), ux = (x - X) / 2, uy = (y - Y) / 2, a = co * ux + si * uy, b = co * uy - si * ux;
      var l = a * a / (rx * rx) + b * b / (ry * ry); if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
      var k = Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * b * b - ry * ry * a * a) / (rx * rx * b * b + ry * ry * a * a))) * (grand === sens ? -1 : 1);
      var p = k * rx * b / ry, q = -k * ry * a / rx, mx = co * p - si * q + (x + X) / 2, my = si * p + co * q + (y + Y) / 2;
      var t = Math.atan2((b - q) / ry, (a - p) / rx), dt = Math.atan2((-b - q) / ry, (-a - p) / rx) - t;
      if (sens && dt < 0) dt += 2 * Math.PI; else if (!sens && dt > 0) dt -= 2 * Math.PI;
      var n = Math.ceil(Math.abs(dt) / (Math.PI / 2) - 1e-9), u = dt / n, h = 4 / 3 * Math.tan(u / 4);
      var P = function (r, v) { return [mx + co * rx * r - si * ry * v, my + si * rx * r + co * ry * v]; };
      for (var m = 0; m < n; m++) {
        var t1 = t + m * u, t2 = t1 + u, A = P(Math.cos(t1) - h * Math.sin(t1), Math.sin(t1) + h * Math.cos(t1)), B = P(Math.cos(t2) + h * Math.sin(t2), Math.sin(t2) - h * Math.cos(t2)), C = m === n - 1 ? [X, Y] : P(Math.cos(t2), Math.sin(t2));
        courbe(A[0], A[1], B[0], B[1], C[0], C[1]);
      }
    };
    while (i < j.length) {
      if (/[a-z]/i.test(j[i])) cmd = j[i++];
      var C = cmd.toUpperCase(), r = cmd !== C, n = function () { return +j[i++]; }, X = function () { return n() + (r ? ox : 0); }, Y = function () { return n() + (r ? oy : 0); }, ox = x, oy = y;
      if (C === "Z") { o.push("h"); x = x0; y = y0; }
      else if (C === "M") { x = X(); y = Y(); x0 = x; y0 = y; o.push(pt(x, y) + " m"); cmd = r ? "l" : "L"; }
      else if (C === "L" || C === "H" || C === "V") { if (C !== "V") x = X(); if (C !== "H") y = Y(); o.push(pt(x, y) + " l"); }
      else if (C === "C") courbe(X(), Y(), X(), Y(), X(), Y());
      else if (C === "S") courbe(2 * x - cx, 2 * y - cy, X(), Y(), X(), Y());
      else if (C === "A") arc(n(), n(), n(), drapeau(), drapeau(), X(), Y());
      else throw new Error("tracé d'icône : ordre « " + cmd + " » inconnu");
      if (!/[CSA]/.test(C)) { cx = x; cy = y; }
    }
    // Les deux drapeaux d'un arc sont parfois collés à la valeur qui les suit (« 0,01.66,8 »).
    function drapeau() { var v = j[i]; if (v.length > 1) { j[i] = v.slice(1); return +v.charAt(0); } i++; return +v; }
    return traces[d] = o.join(" ") + " f";
  }

  // ---------- Mention de protection (règle : section 70 de .claude/CLAUDE.md) ----------
  // Une ligne en petits caractères en bas de chaque page, posée d'office à la sortie (octets). Pas de filigrane en travers :
  // jugé trop voyant par Simon. doc.paysage = true : page basculée en 842 x 595 après coup. Une page marquée par
  // doc.pageTierce() (extrait officiel, pièce jointe) n'en porte pas.
  var PROTECTION = "Le Fil d’Ariane (fildariane.fr) : l’ensemble du site est une œuvre protégée, qui ne peut être recopiée sans l’autorisation du propriétaire.";
  // doc.acte = true : lettre ou acte remis au client, qui ne porte pas la marque du site ; la mention ne le nomme donc pas.
  var PROTECTION_ACTE = "Modèle de document protégé, qui ne peut être recopié sans l’autorisation de son propriétaire.";
  function protection(doc) {
    var mention = doc.acte ? PROTECTION_ACTE : PROTECTION;
    return "BT /F1 6 Tf 0.45 0.47 0.56 rg " + nombre(((doc.paysage ? HAUTEUR : LARGEUR) - largeur(mention, 6)) / 2) + " 9 Td " + chaine(mention) + " Tj ET";
  }

  function creer() {
    // Mode cabinet : tout le document prend les couleurs de la charte (voir CHARTE).
    paletteCabinet = cabinet();
    // Une liste d'instructions par page ; les dessins vont toujours sur la dernière page.
    // Les zones cliquables de chaque page vont dans « liens », en parallèle de « pages ».
    // Les images posées sont gardées dans « images », dans l'ordre de pose.
    // Les champs de formulaire de chaque page vont dans « champs », en parallèle de « pages ».
    var pages = [[]], contenu = pages[0], liens = [[]], images = [], champs = [[]], noms = {}, courante = 0, tierces = {};
    // Icône d'Ariane : un seul dessin par document, rangé avec les images (numéro dans « images »).
    var formeAriane = 0;
    // Vrai quand le PDF produit porte les saisies de l'outil (doc.joindre).
    var porteSaisies = false;
    // Deux champs ne peuvent pas porter le même nom : le second reçoit un numéro.
    var unique = function (nom) {
      nom = String(nom || "champ").replace(/[.()\\]/g, "_");
      if (!noms[nom]) { noms[nom] = 1; return nom; }
      noms[nom]++;
      return nom + "_" + noms[nom];
    };
    var doc = {
      largeur: LARGEUR, hauteur: HAUTEUR,
      mesure: largeur,
      // Ouvre une nouvelle page A4 : les dessins suivants s'y placent.
      nouvellePage: function () {
        contenu = [];
        pages.push(contenu);
        liens.push([]);
        champs.push([]);
        courante = pages.length - 1;
        return doc;
      },
      // Revient dessiner sur une page déjà ouverte (numérotée à partir de 0), pour y écrire
      // après coup ce qui dépend de la suite (« Page 1 / 4 »).
      allerPage: function (i) {
        courante = i;
        contenu = pages[i];
        return doc;
      },
      nbPages: function () { return pages.length; },
      // Page qui reproduit le document d'un tiers : pas de mention de protection, le site n'en est pas l'auteur.
      pageTierce: function () { tierces[courante] = true; return doc; },
      // options : taille (10), gras, couleur (nom dans COULEURS), align ("droite" : x est le bord droit),
      // espaceMots (points ajoutés à chaque espace, pour justifier ; remis à zéro après la ligne),
      // debout (texte tourné d'un quart de tour, écrit de bas en haut ; (x, y) est le bas de la ligne).
      texte: function (x, y, texte, o) {
        o = o || {};
        texte = String(texte);
        var taille = o.taille || 10;
        if (o.align === "droite") x -= largeur(texte, taille, o.gras);
        contenu.push("BT /" + (o.gras ? "F2" : "F1") + " " + nombre(taille) + " Tf " + couleur(o.couleur) + " rg " +
                     (o.espaceMots ? nombre(o.espaceMots) + " Tw " : "") +
                     (o.debout ? "0 1 -1 0 " : "") + nombre(x) + " " + nombre(HAUTEUR - y) + (o.debout ? " Tm " : " Td ") + chaine(texte, o.gras) + " Tj" + (o.espaceMots ? " 0 Tw" : "") + " ET");
        return doc;
      },
      // Texte coupé à la largeur donnée. Renvoie la position verticale de la ligne suivante.
      // o.justifie : chaque ligne, sauf la dernière de son paragraphe, va jusqu'au bord droit.
      paragraphe: function (x, y, max, texte, o) {
        o = o || {};
        var taille = o.taille || 10, pas = o.interligne || taille * 1.45;
        (o.justifie ? String(texte).split("\n") : [texte]).forEach(function (bloc) {
          var lignes = couper(bloc, max, taille, o.gras);
          lignes.forEach(function (ligne, k) {
            var oo = o, n = (ligne.match(/ /g) || []).length;
            if (o.justifie && n && k < lignes.length - 1) {
              oo = {}; for (var c in o) oo[c] = o[c];
              oo.espaceMots = (max - largeur(ligne, taille, o.gras)) / n;
            }
            doc.texte(x, y, ligne, oo);
            y += pas;
          });
        });
        return y;
      },
      trait: function (x1, y1, x2, y2, nom, epaisseur) {
        contenu.push(couleur(nom || "trait") + " RG " + nombre(epaisseur || 0.6) + " w " + nombre(x1) + " " + nombre(HAUTEUR - y1) +
                     " m " + nombre(x2) + " " + nombre(HAUTEUR - y2) + " l S");
        return doc;
      },
      rectangle: function (x, y, l, h, nom) {
        contenu.push(couleur(nom || "fond") + " rg " + nombre(x) + " " + nombre(HAUTEUR - y - h) + " " + nombre(l) + " " + nombre(h) + " re f");
        return doc;
      },
      // Icône du site (Ariane, à défaut le « M ») dans un carré de « cote » points, coin haut gauche en (x, y).
      // Secours du « M » :
      // toute la forme dans la couleur d'ombre, puis les cases bleues par-dessus, chaque
      // suite de cases d'une ligne en un seul rectangle.
      iconeM: function (x, y, cote) {
        chargeAriane(true);
        if (traceAriane) {
          if (!formeAriane) { images.push({ forme: traceAriane, cote: 256 }); formeAriane = images.length; }
          var e = cote / 256;
          contenu.push("q " + nombre(e) + " 0 0 " + nombre(e) + " " + nombre(x) + " " + nombre(HAUTEUR - y - cote) + " cm /Im" + formeAriane + " Do Q");
          return doc;
        }
        var c = cote / ICONE_M.length;
        [["13", "ombre"], ["1", "bleu"]].forEach(function (passe) {
          ICONE_M.forEach(function (ligne, j) {
            var debut = -1;
            for (var i = 0; i <= ligne.length; i++) {
              var plein = i < ligne.length && passe[0].indexOf(ligne[i]) !== -1 && ligne[i] !== ".";
              if (plein && debut < 0) debut = i;
              if (!plein && debut >= 0) { doc.rectangle(x + debut * c, y + j * c, (i - debut) * c, c, passe[1]); debut = -1; }
            }
          });
        });
        return doc;
      },
      // Icône du site, d'un seul ton, coin haut gauche en (x, y) : doc.icone(48, 90, 12, MiniOutils.TRACES.banque, "encre").
      icone: function (x, y, cote, trace, nom) {
        contenu.push("q " + couleur(nom || "encre") + " rg " + nombre(cote) + " 0 0 " + nombre(cote) + " " + nombre(x) + " " + nombre(HAUTEUR - y - cote) + " cm " + traceIcone(trace) + " Q");
        return doc;
      },
      // Image PNG indexée, coin haut gauche en (x, y), étirée sur l × h points. img : { largeur,
      // hauteur (en pixels), bits, couleurs, palette (hexadécimal RVB), donnees (base64 des
      // données PNG compressées, morceaux IDAT mis bout à bout) }, voir scripts/pdf-annexe-bofip.py ;
      // ou image JPEG : { largeur, hauteur, jpeg (base64 du fichier JPEG) }, voir MiniLecteur.apercu.
      image: function (x, y, l, h, img) {
        images.push(img);
        contenu.push("q " + nombre(l) + " 0 0 " + nombre(h) + " " + nombre(x) + " " + nombre(HAUTEUR - y - h) + " cm /Im" + images.length + " Do Q");
        return doc;
      },
      // Cadre (rectangle au trait), coin haut gauche en (x, y).
      cadre: function (x, y, l, h, nom, epaisseur) {
        contenu.push(couleur(nom || "cadre") + " RG " + nombre(epaisseur || 0.6) + " w " + nombre(x) + " " + nombre(HAUTEUR - y - h) + " " +
                     nombre(l) + " " + nombre(h) + " re S");
        return doc;
      },
      // Champ de texte du formulaire, coin haut gauche en (x, y), avec son cadre dessiné sur la
      // page. nom : unique dans le document ; valeur : texte pré-rempli, modifiable.
      // o : multiligne (vrai par défaut), taille (corps du texte affiché, 9 par défaut : réduit
      // jusqu'à 6 si le texte ne tient pas ; à la saisie, le lecteur ajuste le corps lui-même),
      // info (bulle d'aide), cadre (faux : pas de cadre dessiné).
      champTexte: function (x, y, l, h, nom, valeur, o) {
        o = o || {};
        if (o.cadre !== false) doc.cadre(x, y, l, h);
        champs[courante].push({ sorte: "texte", rect: [x, HAUTEUR - y - h, x + l, HAUTEUR - y], l: l, h: h, nom: unique(nom),
                                         valeur: String(valeur || ""), multiligne: o.multiligne !== false, taille: o.taille || 9, info: o.info || "" });
        return doc;
      },
      // Case à cocher du formulaire, carré de « cote » points, coin haut gauche en (x, y), avec
      // son cadre dessiné sur la page. o : coche (vrai : cochée au départ), info (bulle d'aide).
      caseACocher: function (x, y, cote, nom, o) {
        o = o || {};
        doc.cadre(x, y, cote, cote, "cadre", 0.8);
        champs[courante].push({ sorte: "case", rect: [x, HAUTEUR - y - cote, x + cote, HAUTEUR - y], l: cote, h: cote, nom: unique(nom),
                                         coche: !!o.coche, info: o.info || "" });
        return doc;
      },
      // Zone cliquable de la page en cours, qui ouvre l'adresse donnée.
      lien: function (x, y, l, h, adresse) {
        liens[courante].push({ rect: [x, HAUTEUR - y - h, x + l, HAUTEUR - y], adresse: adresse });
        return doc;
      },
      // Le fichier, sous forme de tableau d'octets.
      octets: function () {
        // Objets : 1 catalogue, 2 arbre des pages, puis pour chaque page son objet et son
        // contenu (3 et 4 pour la première page), les deux polices, les liens, enfin les images.
        var n = pages.length, f1 = 3 + 2 * n, f2 = f1 + 1, kids = [], annotations = [];
        var nbLiens = liens.reduce(function (t, l) { return t + l.length; }, 0), premiereImage = f2 + nbLiens + 1;
        // Formulaire : après les images, la police des coches (ZapfDingbats), puis pour chaque
        // champ son annotation et son ou ses apparences (une pour un texte, deux pour une case).
        var tousChamps = [], suivant = premiereImage + images.length, zapf = suivant++;
        champs.forEach(function (liste, i) {
          liste.forEach(function (c) {
            c.page = 3 + 2 * i;
            c.objet = suivant++;
            c.apparences = c.sorte === "case" ? [suivant++, suivant++] : [suivant++];
            tousChamps.push(c);
          });
        });
        // Chaque page déclare toutes les images : la lecture n'en charge que celles qu'elle dessine.
        var ressourcesImages = images.length ? " /XObject << " + images.map(function (im, k) { return "/Im" + (k + 1) + " " + (premiereImage + k) + " 0 R"; }).join(" ") + " >>" : "";
        var formulaire = tousChamps.length ? " /AcroForm << /Fields [" + tousChamps.map(function (c) { return c.objet + " 0 R"; }).join(" ") + "]" +
          " /DA (/Helv 0 Tf 0 g) /DR << /Font << /Helv " + f1 + " 0 R /ZaDb " + zapf + " 0 R >> >> >>" : "";
        var objets = ["<< /Type /Catalog /Pages 2 0 R" + formulaire + " >>", ""];
        pages.forEach(function (p, i) {
          var flux = p.concat(tierces[i] ? [] : protection(doc)).join("\n"), refs = liens[i].map(function (l) {
            annotations.push("<< /Type /Annot /Subtype /Link /Rect [" + l.rect.map(nombre).join(" ") + "] /Border [0 0 0] " +
                             "/A << /S /URI /URI " + chaine(l.adresse) + " >> >>");
            return (f2 + annotations.length) + " 0 R";
          }).concat(champs[i].map(function (c) { return c.objet + " 0 R"; }));
          kids.push((3 + 2 * i) + " 0 R");
          objets.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + LARGEUR + " " + HAUTEUR + "] /Contents " + (4 + 2 * i) + " 0 R " +
                      "/Resources << /Font << /F1 " + f1 + " 0 R /F2 " + f2 + " 0 R >>" + ressourcesImages + " >>" +
                      (refs.length ? " /Annots [" + refs.join(" ") + "]" : "") + " >>",
                      "<< /Length " + flux.length + " >>\nstream\n" + flux + "\nendstream");
        });
        objets[1] = "<< /Type /Pages /Kids [" + kids.join(" ") + "] /Count " + n + " >>";
        objets.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
                    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
        objets = objets.concat(annotations);
        images.forEach(function (im) {
          if (im.forme) {
            objets.push("<< /Type /XObject /Subtype /Form /BBox [0 0 " + im.cote + " " + im.cote + "] /Length " + im.forme.length + " >>\nstream\n" + im.forme + "\nendstream");
            return;
          }
          if (im.jpeg) {
            // Photo ou page rendue en JPEG : le PDF lit directement le fichier JPEG (DCTDecode).
            var jpeg = atob(im.jpeg);
            objets.push("<< /Type /XObject /Subtype /Image /Width " + im.largeur + " /Height " + im.hauteur +
                        " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + jpeg.length + " >>\nstream\n" + jpeg + "\nendstream");
            return;
          }
          var flux = atob(im.donnees);   // octets compressés, un caractère par octet
          objets.push("<< /Type /XObject /Subtype /Image /Width " + im.largeur + " /Height " + im.hauteur +
                      " /ColorSpace [/Indexed /DeviceRGB " + (im.couleurs - 1) + " <" + im.palette + ">] /BitsPerComponent " + im.bits +
                      " /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 1 /BitsPerComponent " + im.bits + " /Columns " + im.largeur + " >>" +
                      " /Length " + flux.length + " >>\nstream\n" + flux + "\nendstream");
        });
        if (tousChamps.length) objets.push("<< /Type /Font /Subtype /Type1 /BaseFont /ZapfDingbats >>");
        tousChamps.forEach(function (c) {
          var commun = "/Type /Annot /Subtype /Widget /T " + unicode(c.nom) + (c.info ? " /TU " + unicode(c.info) : "") +
                       " /Rect [" + c.rect.map(nombre).join(" ") + "] /F 4 /P " + c.page + " 0 R";
          if (c.sorte === "case") {
            var etat = c.coche ? "/Oui" : "/Off", cote = c.l;
            objets.push("<< " + commun + " /FT /Btn /V " + etat + " /AS " + etat + " /DA (/ZaDb 0 Tf 0 g) /MK << /CA (4) >>" +
                        " /AP << /N << /Oui " + c.apparences[0] + " 0 R /Off " + c.apparences[1] + " 0 R >> >> >>");
            // Coche dessinée au trait : elle ne dépend d'aucune police du lecteur.
            var coche = "q 0.067 0.212 0.859 RG " + nombre(Math.max(1, cote * 0.13)) + " w 1 J 1 j " + nombre(cote * 0.2) + " " + nombre(cote * 0.52) + " m " +
                        nombre(cote * 0.42) + " " + nombre(cote * 0.26) + " l " + nombre(cote * 0.82) + " " + nombre(cote * 0.78) + " l S Q";
            objets.push("<< /Type /XObject /Subtype /Form /BBox [0 0 " + nombre(cote) + " " + nombre(cote) + "] /Resources << /Font << /ZaDb " + zapf +
                        " 0 R >> >> /Length " + coche.length + " >>\nstream\n" + coche + "\nendstream");
            objets.push("<< /Type /XObject /Subtype /Form /BBox [0 0 " + nombre(cote) + " " + nombre(cote) + "] /Length 0 >>\nstream\n\nendstream");
            return;
          }
          // Apparence : le texte pré-rempli, au plus grand corps (de c.taille à 6) qui tient dans le champ.
          var taille = c.taille, lignes, marge = 2.5;
          for (; ; taille -= 0.5) {
            lignes = c.multiligne ? couper(c.valeur, c.l - 2 * marge, taille) : [c.valeur];
            if (taille <= 6 || lignes.length * taille * 1.15 <= c.h - 2 * marge) break;
          }
          // Corps fixe (et non automatique, « 0 Tf ») : les lecteurs PDF écrivent alors à ce corps,
          // au lieu de grossir le texte à la hauteur du cadre.
          objets.push("<< " + commun + " /FT /Tx" + (c.multiligne ? " /Ff 4096" : "") + " /DA (/Helv " + nombre(taille) + " Tf 0 g)" +
                      (c.valeur ? " /V " + unicode(c.valeur) + " /DV " + unicode(c.valeur) : "") + " /AP << /N " + c.apparences[0] + " 0 R >> >>");
          var flux = "/Tx BMC q 1 1 " + nombre(c.l - 2) + " " + nombre(c.h - 2) + " re W n";
          if (c.valeur) {
            var haut = c.multiligne ? c.h - marge - taille : (c.h - taille) / 2 + taille * 0.22;
            flux += " BT /Helv " + nombre(taille) + " Tf 0 g " + nombre(taille * 1.15) + " TL " + nombre(marge) + " " + nombre(haut) + " Td";
            lignes.forEach(function (t, k) { flux += (k ? " T* " : " ") + chaine(t) + " Tj"; });
            flux += " ET";
          }
          flux += " Q EMC";
          objets.push("<< /Type /XObject /Subtype /Form /BBox [0 0 " + nombre(c.l) + " " + nombre(c.h) + "] /Resources << /Font << /Helv " + f1 +
                      " 0 R >> >> /Length " + flux.length + " >>\nstream\n" + flux + "\nendstream");
        });
        // Contenu de l'outil joint au PDF (doc.joindre), pour le réimporter avec « Importer » :
        // fichier « fil-ariane.ariane » (même contenu qu'un export .ariane), en pièce jointe du PDF.
        var donnees = doc.joindre && window.MiniDossiers && window.MiniDossiers.contenuOutil ? window.MiniDossiers.contenuOutil() : null;
        porteSaisies = !!donnees;
        if (donnees) {
          // JSON en ASCII : chaque caractère accentué est écrit \uXXXX, un caractère par octet.
          var json = JSON.stringify(donnees).replace(/[\u007f-\uffff]/g, function (c) { return "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4); });
          objets.push("<< /Type /EmbeddedFile /Subtype /application#2Fx-mini-outils /Length " + json.length + " >>\nstream\n" + json + "\nendstream");
          var fichierJoint = objets.length;
          objets.push("<< /Type /Filespec /F (fil-ariane.ariane) /UF (fil-ariane.ariane) /Desc (Contenu de l'outil, Le Fil d'Ariane, a reimporter avec Importer)" +
                      " /AFRelationship /Data /EF << /F " + fichierJoint + " 0 R >> >>");
          objets[0] = objets[0].replace(/ >>$/, " /Names << /EmbeddedFiles << /Names [(fil-ariane.ariane) " + objets.length + " 0 R] >> >> >>");
        }
        // Chaque caractère de « pdf » vaut un octet : les textes sont déjà en WinAnsi.
        var pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n", positions = [];
        objets.forEach(function (o, i) {
          positions.push(pdf.length);
          pdf += (i + 1) + " 0 obj\n" + o + "\nendobj\n";
        });
        var table = pdf.length;
        pdf += "xref\n0 " + (objets.length + 1) + "\n0000000000 65535 f \n";
        positions.forEach(function (p) { pdf += ("0000000000" + p).slice(-10) + " 00000 n \n"; });
        pdf += "trailer\n<< /Size " + (objets.length + 1) + " /Root 1 0 R >>\nstartxref\n" + table + "\n%%EOF\n";
        var octets = new Uint8Array(pdf.length);
        for (var i = 0; i < pdf.length; i++) octets[i] = pdf.charCodeAt(i) & 255;
        return octets;
      },
      telecharger: function (nom) {
        var url = URL.createObjectURL(new Blob([doc.octets()], { type: "application/pdf" }));
        var lien = document.createElement("a");
        lien.href = url;
        lien.download = nom;
        document.body.appendChild(lien);
        lien.click();
        document.body.removeChild(lien);
        setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
        if (porteSaisies) setTimeout(annonceReouverture, 0);
      }
    };
    return doc;
  }

  // Aux trois premiers justificatifs téléchargés sur ce poste : le PDF rouvre son dossier. Seulement s'il porte
  // les saisies, donc jamais pour un document destiné au client. Un message déjà affiché passe avant.
  var CLE_ANNONCE = "mini-outils-annonce-pdf";
  function annonceReouverture() {
    var M = window.MiniOutils, n = 3;
    try { n = +localStorage.getItem(CLE_ANNONCE) || 0; } catch (e) {}
    if (!M || !M.notifie || n >= 3 || document.querySelector("#message-bref.visible")) return;
    try { localStorage.setItem(CLE_ANNONCE, String(n + 1)); } catch (e) { return; }
    // Au doigt, un fichier ne se glisse pas : le message nomme la commande.
    var doigt = window.matchMedia("(pointer: coarse)").matches;
    M.notifie(doigt ? "PDF téléchargé. Pour rouvrir ce dossier : « Dossier », puis « Importer »." : "PDF téléchargé. Glissez-le sur cet outil pour rouvrir ce dossier.", { duree: 9000 });
  }

  // En-tête et pied communs à tous les justificatifs, y compris ceux qu'une page dessine
  // elle-même avec creer() : bande bleue, icône « M » cliquable vers le site en haut à gauche,
  // mention à droite ; filet, date et heure de production en bas à gauche.
  // ---------- Mode cabinet : modèle ARIANE EXPERTS (comme l'export de Points en suspens) ----------
  // Première page : logo, « Strasbourg, le » et la date en gras, « Réf_/ » et le nom du champ
  // « Dossier » de l'outil, titre 16 pt noir ; pages suivantes : petit logo et numéro n/N en
  // orange clair ; pied : une ligne grise, date d'établissement et « Calcul à contrôler ».
  function cabinet() { return document.documentElement.classList.contains("categorie-cabinet"); }
  // Le logo ARIANE EXPERTS (images/ariane-experts-logo.svg), rendu en JPEG sur fond blanc. Préparé dès que
  // la page passe en mode cabinet : la mise en page d'un justificatif ne peut pas attendre.
  var logoJpeg = null;
  function prepareLogo() {
    if (logoJpeg) return Promise.resolve(logoJpeg);
    if (typeof Image === "undefined") return Promise.resolve(null);   // contrôles lancés hors du navigateur
    return new Promise(function (ok) {
      var img = new Image();
      img.onload = function () {
        var c = document.createElement("canvas"); c.width = 1576; c.height = 234;
        var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        logoJpeg = { largeur: c.width, hauteur: c.height, jpeg: c.toDataURL("image/jpeg", 0.92).split(",")[1] };
        ok(logoJpeg);
      };
      img.onerror = function () { ok(null); };
      img.src = "images/ariane-experts-logo.svg";
    });
  }
  function refDossier() { var c = document.getElementById("dossier"); return c && c.value ? c.value.trim().toUpperCase() : ""; }
  function enteteCabinet(doc, mention, titre) {
    var G = 48, D = LARGEUR - 48, deux = function (n) { return (n < 10 ? "0" : "") + n; }, j = new Date();
    if (logoJpeg) doc.image(G, 34, 150, 150 * logoJpeg.hauteur / logoJpeg.largeur, logoJpeg);
    // Date et heure où le document est produit.
    var date = deux(j.getDate()) + "/" + deux(j.getMonth() + 1) + "/" + j.getFullYear() + " à " + deux(j.getHours()) + "h" + deux(j.getMinutes()), lw = largeur(date, 10, true);
    doc.texte(D - lw, 52, date, { taille: 10, gras: true, couleur: "noir" });
    doc.texte(D - lw, 52, "Strasbourg, le ", { taille: 10, couleur: "noir", align: "droite" });
    var ref = refDossier();
    if (ref) {
      // Entre le logo et la marge droite : corps réduit jusqu'à 7 si le nom est long, puis passage à la ligne
      // (quatre lignes au plus, pour rester au-dessus du titre).
      var sw = largeur("/", 10), uw = largeur("_", 10, true), max = D - (G + 150 + 12) - sw - uw - largeur("Réf", 10);
      var t = corpsPour(ref, max, 10, 7), lignes = couperNet(ref, max, t), rw = largeur(lignes[0], t);
      if (lignes.length > 4) { lignes.length = 4; lignes[3] = lignes[3].slice(0, -2) + "…"; }
      lignes.forEach(function (l, k) { doc.texte(D, 66 + k * t * 1.25, l, { taille: t, couleur: "noir", align: "droite" }); });
      doc.texte(D - rw - sw, 66, "/", { taille: 10, couleur: "noir" });
      doc.texte(D - rw - sw - uw, 66, "_", { taille: 10, gras: true, couleur: "orange" });
      doc.texte(D - rw - sw - uw, 66, "Réf", { taille: 10, couleur: "noir", align: "droite" });
    }
    var plus = titre ? ecritTitre(doc, 112, titre, 16, 12, "noir") : 0;
    doc.texte(G, 128 + plus, mention, { taille: 10, couleur: "grisCharte" });
    doc.debutCorps = 132 + plus;
    return doc;
  }
  function entete(doc, mention, titre) {
    if (cabinet()) return enteteCabinet(doc, mention, titre);
    doc.debutCorps = 86;
    var G = 48, D = LARGEUR - 48;
    doc.rectangle(0, 0, LARGEUR, 5, "bleu");
    doc.iconeM(G - 2, 26, 22).lien(G - 2, 26, 22, 22, SITE);
    doc.texte(D, 44, mention, { taille: 8, couleur: "gris", align: "droite" });
    if (titre) doc.debutCorps += ecritTitre(doc, 78, titre, 22, 15);
    return doc;
  }
  function numeroteCabinet(doc) {
    var n = doc.nbPages();
    if (n < 2 || doc.numerote) return;
    doc.numerote = true;
    for (var i = 0; i < n; i++) { doc.allerPage(i); doc.texte(LARGEUR - 48, i ? 50 : 812, (i + 1) + "/" + n, { taille: 8, couleur: "orangeClair", align: "droite" }); }
    doc.allerPage(n - 1);
  }
  function pied(doc, jour, droite) {
    // Mention de droite : « Calcul à contrôler » par défaut ; une chaîne vide n'en met aucune.
    if (droite == null) droite = "Calcul à contrôler";
    if (cabinet()) {
      var deux = function (n) { return (n < 10 ? "0" : "") + n; };
      doc.texte(48, 812, "Document établi le " + deux(jour.getDate()) + "/" + deux(jour.getMonth() + 1) + "/" + jour.getFullYear() +
                " à " + deux(jour.getHours()) + "h" + deux(jour.getMinutes()) + (String(droite).replace(/^Page \d+( — )?/, "") ? " — " + String(droite).replace(/^Page \d+ — /, "") : ""), { taille: 7, couleur: "grisCharte" });
      return doc;
    }
    var G = 48, D = LARGEUR - 48, deux = function (n) { return (n < 10 ? "0" : "") + n; };
    doc.trait(G, 792, D, 792);
    // Date et heure du poste, au moment où le justificatif est produit.
    doc.texte(G, 806, "Document établi le " + deux(jour.getDate()) + "/" + deux(jour.getMonth() + 1) + "/" + jour.getFullYear() +
              " à " + deux(jour.getHours()) + "h" + deux(jour.getMinutes()), { taille: 8, couleur: "gris" });
    if (droite) doc.texte(D, 806, droite, { taille: 8, couleur: "gris", align: "droite" });
    return doc;
  }

  // Nom de fichier sans accents ni caractères gênants : « IK 2025 – Été » -> « IK-2025-Ete ».
  function nomFichier(texte) {
    return String(texte).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }

  // Justificatif type d'une page : en-tête, sections de lignes « nom … valeur », tableaux,
  // montant mis en avant, texte, écriture comptable et pied de page. Chaque appel se place
  // sous le précédent.
  //   var f = MiniPdf.fiche("Forfait blanchisserie 2025");
  //   f.section("Calcul"); f.ligne("Semaines travaillées", "48"); f.total("Forfait", "240,00 €");
  //   f.telecharger("forfait.pdf");
  // Un justificatif trop long continue sur une page suivante, avec un en-tête réduit ; les
  // en-têtes de colonnes d'un tableau coupé sont répétés. Chaque page porte le pied de page.
  // Options (o, facultatif) : etiquette (en haut à droite, « Justificatif de calcul »), pied (mention
  // du pied de page, « Calcul à contrôler ») et joindre (false : pas de contenu de l'outil en pièce
  // jointe, pour un document destiné au client).
  function fiche(titre, o) {
    o = o || {};
    var mentionPied = o.pied == null ? "Calcul à contrôler" : o.pied;
    var doc = creer(), G = 48, D = LARGEUR - 48, y = 86, fini = false, BAS = 774;
    var jour = new Date();
    // En haut à gauche, l'icône « M » du site, qui ouvre sa page d'accueil.
    entete(doc, o.etiquette || "Justificatif de calcul", titre);
    y = doc.debutCorps;
    // Le contenu de l'outil est joint au justificatif : « Importer » le relit.
    doc.joindre = o.joindre !== false;

    // Pied de la page en cours ; le numéro n'est écrit que pour un document de plusieurs pages.
    var piedPage = function (numero) {
      pied(doc, jour, (numero ? "Page " + doc.nbPages() + (mentionPied ? " — " : "") : "") + mentionPied);
    };
    var saut = function () {
      piedPage(true);
      doc.nouvellePage();
      if (cabinet()) {
        if (logoJpeg) doc.image(G, 26, 90, 90 * logoJpeg.hauteur / logoJpeg.largeur, logoJpeg);
        doc.texte(D, 38, ajuste(titre, D - G - 140, 8) + " (suite)", { taille: 8, couleur: "grisCharte", align: "droite" });
        y = 66;
      } else {
        doc.rectangle(0, 0, LARGEUR, 5, "bleu");
        doc.iconeM(G - 2, 22, 16).lien(G - 2, 22, 16, 16, SITE);
        doc.texte(D, 36, ajuste(titre, D - G - 70, 8) + " (suite)", { taille: 8, couleur: "gris", align: "droite" });
        y = 48;
      }
    };
    // Passe à la page suivante si la hauteur demandée ne tient plus sur celle-ci.
    var place = function (hauteur) { if (y + hauteur > BAS) saut(); };

    // Raccourcit un texte trop large pour sa colonne.
    var ajuste = function (texte, max, taille, gras) {
      texte = String(texte);
      if (largeur(texte, taille, gras) <= max) return texte;
      while (texte.length > 1 && largeur(texte + "…", taille, gras) > max) texte = texte.slice(0, -1);
      return texte + "…";
    };
    // Corps d'une cellule chiffrée : réduit jusqu'à ce que le montant tienne, car un montant
    // tronqué serait faux (10 000 000,00 et plus dans une écriture).
    var corpsMontant = function (texte, max, taille, gras) { return corpsPour(texte, max, taille, 5, gras); };
    // Texte qui contient un montant ou un taux (« Total sur une assiette de 2 437 522,00 € ») : il ne
    // peut pas être raccourci sans fausser le chiffre.
    var porteMontant = function (texte) { return /\d\s?[€%]|\d,\d/.test(String(texte)); };
    var f = {
      doc: doc,
      section: function (texte) {
        place(60);   // le titre de section ne reste pas seul en bas de page
        y += o.sans && y <= 66 ? 14 : 30;   // en haut d'une page de suite, pas de blanc inutile
        var titreSection = texte.toUpperCase(), tSection = corpsPour(titreSection, D - G, 8, 6.5, true);
        couperNet(titreSection, D - G, tSection, true).forEach(function (t, k) {
          if (k) y += 10;
          doc.texte(G, y, t, { taille: tSection, gras: true, couleur: "bleu" });
        });
        y += 7;
        doc.trait(G, y, D, y, cabinet() ? "orange" : "bleu", 0.8);
        y += 6;
        return f;
      },
      // Une ligne dont la valeur est vide n'est pas écrite.
      ligne: function (nom, valeur, o) {
        if (valeur === "" || valeur === null || valeur === undefined) return f;
        nom = String(nom); valeur = String(valeur);
        var gras = o && o.gras, W = D - G - 16, lNom = largeur(nom, 10), lVal = largeur(valeur, 10, gras), noms = [nom], valeurs = [valeur];
        // Trop long pour une ligne : le libellé passe à la ligne et laisse sa place à la valeur ;
        // une valeur plus large que la moitié de la page passe aussi à la ligne. Rien n'est coupé.
        if (lNom + lVal > W) {
          var maxVal = Math.max(W / 2, W - lNom);
          valeurs = couperNet(valeur, maxVal, 10, gras);
          if (lNom > W - Math.min(lVal, maxVal) + 0.01) noms = couperNet(nom, W - Math.min(lVal, maxVal), 10);
        }
        var n = Math.max(noms.length, valeurs.length);
        place(17 + (n - 1) * 13);
        y += 17;
        noms.forEach(function (t, k) { doc.texte(G, y + k * 13, t, { couleur: "gris" }); });
        valeurs.forEach(function (t, k) { doc.texte(D, y + k * 13, t, { align: "droite", gras: gras, couleur: o && o.couleur }); });
        y += (n - 1) * 13;
        doc.trait(G, y + 6, D, y + 6);
        return f;
      },
      total: function (nom, valeur) {
        // Libellé long : corps réduit, puis à la ligne dans un cadre plus haut, jamais sous le montant.
        var tVal = corpsPour(valeur, 300, 15, 9, true), max = D - G - 24 - 12 - largeur(String(valeur), tVal, true);
        var tNom = corpsPour(nom, max, 11, 9, true), noms = couperNet(nom, max, tNom, true), plus = (noms.length - 1) * 13;
        place(46 + plus);
        y += 12;
        doc.rectangle(G, y, D - G, 34 + plus, "fond");
        noms.forEach(function (t, k) { doc.texte(G + 12, y + 21 + k * 13, t, { taille: tNom, gras: true }); });
        doc.texte(D - 12, y + 22 + plus / 2, valeur, { taille: tVal, gras: true, couleur: "bleu", align: "droite" });
        y += 34 + plus;
        return f;
      },
      // colonnes : [{ nom, largeur (en points, 499 au total), droite }]. lignes : tableaux de
      // textes ; une ligne peut porter la propriété gras (ligne de total). Une colonne peut
      // préciser sa taille de caractères (9 par défaut), ou code : true (numéro à écrire en entier).
      tableau: function (colonnes, lignes) {
        var x = G, bords = colonnes.map(function (c) { var debut = x; x += c.largeur; return c.droite ? x : debut; });
        // Lignes et corps de chaque cellule : un texte seul est raccourci ; un montant réduit son
        // corps ; un texte qui porte un montant réduit son corps, puis passe à la ligne.
        var prepare = function (cellules, o) {
          return cellules.map(function (t, k) {
            if (t === "" || t === null || t === undefined) return null;
            var c = colonnes[k], max = c.largeur - 6, taille = o.entete ? o.taille : (c.taille || o.taille);
            // Code (pièce, compte) : jamais raccourci ; corps réduit, puis suite à la ligne.
            if (c.code && !o.entete) {
              taille = corpsPour(t, max, taille, 6, o.gras);
              return { taille: taille, lignes: couperNet(t, max, taille, o.gras) };
            }
            if (c.droite && !o.entete && /^[\s\d.,+\-−€%()]+$/.test(String(t))) taille = corpsMontant(t, max, taille, o.gras);
            else if (!o.entete && porteMontant(t)) {
              taille = corpsPour(t, max, taille, Math.min(taille, 7), o.gras);
              if (largeur(String(t), taille, o.gras) > max) return { taille: taille, lignes: couperNet(t, max, taille, o.gras) };
            }
            return { taille: taille, lignes: [ajuste(t, max, taille, o.gras)] };
          });
        };
        var enPlus = function (p) { return (Math.max.apply(null, p.map(function (c) { return c ? c.lignes.length : 1; }).concat(1)) - 1) * 10; };
        var ecrit = function (cellules, o) {
          var p = prepare(cellules, o);
          y += 15;
          p.forEach(function (c, k) {
            if (c) c.lignes.forEach(function (t, i) {
              doc.texte(bords[k], y + i * 10, t, { taille: c.taille, gras: o.gras, couleur: o.couleur, align: colonnes[k].droite ? "droite" : "" });
            });
          });
          y += enPlus(p);
          doc.trait(G, y + 5, D, y + 5);
        };
        var entete = function () { ecrit(colonnes.map(function (c) { return c.nom; }), { taille: 8, gras: true, couleur: "gris", entete: true }); };
        place(30);
        entete();
        lignes.forEach(function (l) {
          var style = { taille: 9, gras: !!l.gras };
          if (y + 15 + enPlus(prepare(l, style)) > BAS) { saut(); entete(); }
          ecrit(l, style);
        });
        return f;
      },
      // Garde ensemble un bloc de la hauteur donnée (en points) : page suivante s'il ne tient plus.
      garde: function (hauteur) { place(hauteur); return f; },
      // Filet fin sur toute la largeur, pour séparer deux sujets (avant : espace au-dessus, 10).
      filet: function (avant) {
        place(30);
        y += avant == null ? 10 : avant;
        doc.trait(G, y, D, y, cabinet() ? "traitCharte" : "trait", 0.5);
        return f;
      },
      // Paragraphe sur toute la largeur, coupé en lignes : o = { taille (9), gras, couleur (encre),
      // retrait (points), avant (espace au-dessus, 14) }. Il ne se coupe pas d'une page à l'autre, sauf
      // s'il est plus long qu'une page entière : il continue alors sur la suivante.
      paragraphe: function (texte, o) {
        o = o || {};
        var t = o.taille || 9, x = G + (o.retrait || 0), avant = o.avant == null ? 14 : o.avant;
        var coupees = couper(texte, D - x, t, o.gras), pas = t * 1.45;
        if (avant + coupees.length * pas > BAS - 66) {
          coupees.forEach(function (l, k) {
            place(k ? pas : avant + pas);
            y += k ? pas : avant;
            doc.texte(x, y, l, { taille: t, gras: o.gras, couleur: o.couleur });
          });
          return f;
        }
        place(avant + coupees.length * pas);
        y += avant;
        y = doc.paragraphe(x, y, D - x, texte, { taille: t, gras: o.gras, couleur: o.couleur }) - t * 1.45;
        return f;
      },
      texte: function (texte) {
        place(20 + couper(texte, D - G, 8.5).length * 8.5 * 1.45);
        y += 20;
        y = doc.paragraphe(G, y, D - G, texte, { taille: 8.5, couleur: "gris" }) - 12;
        return f;
      },
      // Écritures au format de MiniOutils.rendre ; affiche : fonction centimes -> « 1 234,56 ».
      ecritures: function (liste, affiche) {
        if (!liste || !liste.length) return f;
        f.section("Écriture comptable");
        var l = liste.map(function (e) {
          return [e.date, e.piece, e.compte, e.libelle, e.debit === null ? "" : affiche(e.debit), e.credit === null ? "" : affiche(e.credit)];
        });
        return f.tableau([{ nom: "Date", largeur: 58 }, { nom: "Pièce", largeur: 46, code: true }, { nom: "Compte", largeur: 50, code: true },
                          { nom: "Libellé", largeur: 221 }, { nom: "Débit", largeur: 62, droite: true }, { nom: "Crédit", largeur: 62, droite: true }], l);
      },
      // Annexe sur une page à part, à la fin : une image de page (img, voir doc.image), réduite
      // pour tenir entre l'en-tête de suite et le pied de page, avec son titre en haut.
      annexe: function (titreAnnexe, img) {
        saut();
        doc.pageTierce();
        // Titre entier, sur ses propres lignes sous l'en-tête de suite : corps réduit, puis à la ligne.
        var t = "Annexe — " + titreAnnexe, tTitre = corpsPour(t, D - G, 8, 6.5, true);
        y = cabinet() ? 62 : 54;
        couperNet(t, D - G, tTitre, true).forEach(function (l, k) {
          if (k) y += 10;
          doc.texte(G, y, l, { taille: tTitre, gras: true, couleur: cabinet() ? "noir" : "bleu" });
        });
        y += 12;
        var hMax = BAS - y, l = D - G, h = l * img.hauteur / img.largeur;
        if (h > hMax) { h = hMax; l = h * img.largeur / img.hauteur; }
        var x = G + (D - G - l) / 2;
        doc.image(x, y, l, h, img);
        // Filet autour de la page jointe.
        doc.trait(x, y, x + l, y).trait(x + l, y, x + l, y + h).trait(x + l, y + h, x, y + h).trait(x, y + h, x, y);
        y += h;
        return f;
      },
      // Pied de page, écrit une seule fois avant la sortie.
      fin: function () {
        if (fini) return doc;
        fini = true;
        piedPage(doc.nbPages() > 1);
        if (cabinet()) numeroteCabinet(doc);
        return doc;
      },
      octets: function () { return f.fin().octets(); },
      telecharger: function (nom) { f.fin().telecharger(f.fichier ? nomFichier(f.fichier) + ".pdf" : nom); }   // même nom que le classeur Excel
    };
    // Lignes du raisonnement (excel.js, x.pdf()), à la largeur de la page : les mêmes que dans le classeur Excel.
    var raisonnement = function (lignes, largeurs) {
      var pas = (D - G) / largeurs.reduce(function (a, b) { return a + b; }, 0), bords = [G], ouvert = null, dansTableau = false;
      largeurs.forEach(function (w) { bords.push(bords[bords.length - 1] + w * pas); });
      var prepare = function (l) {
        var haut = 0, cases = l.cellules.map(function (c) {
          var s = c.style, x1 = bords[c.c], x2 = bords[c.c + c.l], texte = c.texte;
          var gras = !!(s.entete || s.etape || s.question || s.sousTitre || s.fort || s.fort2), T = s.question ? 11 : s.etape ? 10 : s.sousTitre ? 9 : s.entete ? 7.5 : s.note || s.pourquoi ? 8 : s.gris || s.repere ? 7.5 : 8.5;
          var max = x2 - x1 - 6;
          if (s.droite && !s.entete && /^[\s\d.,\-€%/]+$/.test(texte)) T = corpsPour(texte, max, T, 5.5, gras);
          if (s.sens) T = corpsPour(texte, max, T, 7);   // « a consommé » sur une ligne
          if (s.entete) texte.split(" ").forEach(function (m) { T = Math.min(T, corpsPour(m, max, 7.5, 5.5, true)); });   // aucun mot coupé en tête de colonne
          var coupees = texte ? couperNet(texte, max, T, gras) : [];
          haut = Math.max(haut, coupees.length * T * 1.3);
          return { x: s.droite ? x2 - 3 : s.repere ? (x1 + x2) / 2 : x1 + 3, T: T, gras: gras, lignes: coupees, align: s.droite ? "droite" : s.repere ? "centre" : "",
                   couleur: s.sens && COULEURS[s.sens] ? s.sens : s.entete || s.note || s.pourquoi || s.repere || s.gris && !s.fort ? "gris" : s.etape || s.saisi ? "bleu" : undefined };
        });
        return { cases: cases, haut: haut + 7 };
      };
      var ecrit = function (l) {
        var p = prepare(l), s = l.cellules[0].style, bande = s.etape || s.question || s.fort;
        if (bande) doc.rectangle(G, y, D - G, p.haut, "fond");
        p.cases.forEach(function (c) {
          c.lignes.forEach(function (t, k) {
            var x = c.align === "centre" ? c.x - largeur(t, c.T, c.gras) / 2 : c.x;
            doc.texte(x, y + 3 + c.T + k * c.T * 1.3, t, { taille: c.T, gras: c.gras, couleur: c.couleur, align: c.align === "droite" ? "droite" : "" });
          });
        });
        y += p.haut;
        if (s.entete || s.bord) doc.trait(G, y, D, y);
      };
      // Hauteur à garder d'un seul tenant à partir de la ligne i : un titre avec ses deux premières lignes de contenu, et
      // jamais une ou deux lignes seules à la fin d'un tableau.
      var tenant = function (i) {
        var st = function (k) { return lignes[k] && lignes[k].cellules[0] && lignes[k].cellules[0].style; }, s = st(i), k = i, fin, h = 0;
        var tete = function (y) { return !y || y.titre || y.etape || y.pourquoi || y.entete || y.sousTitre || s.titre && y.note; };
        while (k < lignes.length - 1 && tete(st(k))) k++;
        for (fin = k; st(fin + 1); fin++);
        for (k = fin - k < 3 ? fin : k > i ? k + 1 : i; k >= i; k--) h += !st(k) ? 8 : lignes[k].coupe === true ? 0 : prepare(lignes[k]).haut;
        return h;
      };
      lignes.forEach(function (l, i) {
        var c = l.cellules[0], s = c && c.style;
        if (!c) { y += dansTableau ? 8 : 0; dansTableau = false; return; }
        if (s.titre) { dansTableau = false; ouvert = null; place(Math.max(110, 30 + tenant(i))); f.section0(c.texte); return; }
        if (l.coupe) { if (l.coupe === true) return; l = { cellules: [{ c: 0, l: largeurs.length, texte: l.coupe, style: { note: 1 } }] }; s = l.cellules[0].style; }
        if (l.pdf) l = { cellules: [Object.assign({}, c, { texte: l.pdf })] };
        if (s.reponse) { f.total(c.texte, l.cellules[1].texte); y += 4; return; }
        dansTableau = true;
        if (y + tenant(i) > BAS) { saut(); if (ouvert && s.bord) ecrit(ouvert); }
        ouvert = s.entete ? l : s.bord ? ouvert : null;
        ecrit(l);
      });
    };
    if (o.sans) {
      var modele = window.MiniOutils && window.MiniOutils.raisonnement ? window.MiniOutils.raisonnement() : null;
      if (modele) f.fichier = modele.fichier;
      if (modele) didactique(f, modele, o.sans, raisonnement);
    }
    return f;
  }

  // Justificatif en forme de raisonnement (depuis 1.214.0) : après l'identification viennent la question posée, les
  // étapes, les données et le calcul pas à pas, les mêmes que dans le classeur Excel (excel-methodes.js). Les cadres de
  // la page que le raisonnement remplace (o.sans : titres, ou true pour tous sauf le premier) ne sont plus écrits ; leurs
  // phrases d'explication sont gardées dans « Précisions ». Les autres cadres suivent le calcul.
  function didactique(f, modele, sans, ecrit) {
    var L = modele.lignes, coupes = [], premiere = true, muet = false, ecritLe = false, acheveLe = false, no = 40, phrases = [], deja = {};
    var section = f.section, serre = function (t) { return String(t || "").replace(/\s+/g, " ").trim(); };
    L.forEach(function (l, i) { if (l.cellules[0] && l.cellules[0].style.titre) coupes.push(i); });
    var debut = L.slice(coupes[0], coupes[4]), suite = coupes[4] === undefined ? [] : L.slice(modele.ecritures.length ? coupes[5] === undefined ? L.length : coupes[5] : coupes[4]);
    L.forEach(function (l) { l.cellules.forEach(function (c) { if (c.texte) deja[serre(c.texte)] = 1; }); });
    var garde = f.garde, numerotee = function (t) { no += 10; garde(100); return section(no + ". " + t.replace(/^\d+(\.| —) /, "")); };
    // Parties 10 à 40 : elles gardent le numéro du classeur, les textes y renvoient. Les suivantes prennent la suite.
    var corps = function () {
      if (ecritLe) return;
      ecritLe = true; muet = false; f.section0 = section; ecrit(debut, modele.largeurs); f.section0 = numerotee;
    };
    f.section = function (t) {
      var remplacee = sans === true ? !premiere : sans.some(function (x) { return x === t || x instanceof RegExp && x.test(t); });
      if (remplacee) { muet = true; return f; }
      muet = false;
      if (premiere) { premiere = false; return section(t.replace(/^\d+ — /, "")); }   // l'identification, en tête
      corps();
      return numerotee(t);
    };
    ["ligne", "total", "tableau", "filet", "garde"].forEach(function (k) { var g = f[k]; f[k] = function () { return muet ? f : g.apply(f, arguments); }; });
    ["texte", "paragraphe"].forEach(function (k) { var g = f[k]; f[k] = function (t) { if (!muet) return g.apply(f, arguments); if (!deja[serre(t)]) { deja[serre(t)] = 1; phrases.push(t); } return f; }; });
    // Déjà écrits par le raisonnement : la réponse, dans l'identification, et la même écriture comptable.
    var rep = L.map(function (l) { return l.cellules; }).filter(function (c) { return c[0] && c[0].style.reponse; })[0], total = f.total, ecritures = f.ecritures;
    var cle = function (l) { return JSON.stringify((l || []).map(function (e) { return [e.date, e.compte, e.debit, e.credit]; })); };
    f.total = function (nom, valeur) { return !ecritLe && rep && serre(valeur) === serre(rep[1].texte) ? f : total(nom, valeur); };
    f.ecritures = function (liste, affiche) { return modele.ecritures.length && cle(liste) === cle(modele.ecritures) ? f : ecritures(liste, affiche); };
    var acheve = function () {
      if (acheveLe) return;
      acheveLe = true; corps(); muet = false;
      if (phrases.length) { numerotee("Précisions"); phrases.forEach(function (t) { f.texte(t); }); }
      // L'écriture garde sa présentation habituelle : une ligne par compte.
      if (modele.ecritures.length) {
        var fr = function (c) { return c === null || c === undefined ? "" : (c / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\u202f/g, "\u00a0"); };
        var cumul = function (k) { return fr(modele.ecritures.reduce(function (t, e) { return t + (e[k] || 0); }, 0)); };
        numerotee("L'écriture comptable");
        f.tableau([{ nom: "Date", largeur: 58 }, { nom: "Pièce", largeur: 46, code: true }, { nom: "Compte", largeur: 50, code: true }, { nom: "Libellé", largeur: 221 }, { nom: "Débit", largeur: 62, droite: true }, { nom: "Crédit", largeur: 62, droite: true }],
          modele.ecritures.map(function (e) { return [e.date, e.piece, e.compte, e.libelle, fr(e.debit), fr(e.credit)]; }).concat([Object.assign(["", "", "", "Total", cumul("debit"), cumul("credit")], { gras: true })]));
      }
      ecrit(suite, modele.largeurs);
    };
    var annexe = f.annexe, fin = f.fin;
    f.annexe = function () { acheve(); return annexe.apply(f, arguments); };
    f.fin = function () { acheve(); return fin(); };
  }

  if (cabinet()) prepareLogo();
  new MutationObserver(function () { if (cabinet()) prepareLogo(); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

  window.MiniPdf = { PROTECTION: PROTECTION, prepareLogo: prepareLogo, logoCabinet: function () { return cabinet() ? logoJpeg : null; }, numeroteCabinet: numeroteCabinet, creer: creer, fiche: fiche, nomFichier: nomFichier, entete: entete, pied: pied, couper: couper, largeur: largeur };
})();
