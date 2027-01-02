/* Le Fil d’Ariane — « Présentation des comptes » : le PDF remis au client.
   A4 en paysage, une idée par page, dans l'ordre des écrans, puis le tableau complet en annexe. Tout est dessiné
   en vectoriel avec pdf.js. Rien n'est recalculé : les montants viennent de « donnees » (MoteurPresentation.calcule) ;
   ce fichier ne fait que des proportions. Document destiné au client : jamais de pièce jointe .ariane, jamais de
   numéro de compte, et les clients et fournisseurs ne sont nommés que si on le demande.

   Usage :
     var r = PdfPresentation.faire(donnees, { cabinet: { nom, logo }, annexeSig: true });
     r.telecharger();        // ou r.blob et r.nom
   options : cabinet { nom, logo (celui de MiniPdf.prepareLogo(), ou une image JPEG en « data: ») } ;
     mentions (liste de textes ; par défaut la mention du dossier, sinon « Projet de comptes, non approuvés » ; [] si les comptes sont approuvés.
     « Mission de présentation » et la date d'édition restent toujours) ;
     recommandations [{ titre, texte, montant, echeance, pourquoi }] : remplacent les cartes des décisions, trois au plus ;
     annexeSig (vrai par défaut) ; nommerTiers (faux par défaut) ; date (jour d'édition, aujourd'hui par défaut). */
(function () {
  "use strict";

  /* 10. Page et couleurs. pdf.js écrit dans une page debout de 842 points de haut : on dessine « DECAL » plus bas,
     puis le format de chaque page est basculé dans le fichier fini (même nombre d'octets). */
  var L = 842, H = 595, DECAL = 842 - H, G = 42, D = L - G, BAS = 552, NB = "\u00a0";
  var SITE = { bleu: [0.067, 0.212, 0.859], fonce: [0.055, 0.165, 0.667], encre: [0.106, 0.141, 0.314], gris: [0.867, 0.847, 0.8], gris2: [0.729, 0.72, 0.712],
    creme: [0.973, 0.953, 0.902], voile: [0.412, 0.494, 0.875], blanc: [1, 1, 1], ambre: [0.706, 0.325, 0.035], ambreFond: [0.988, 0.94, 0.89], ambreTrait: [0.87, 0.64, 0.47],
    trait: [0.337, 0.365, 0.471], ligne: [0.86, 0.84, 0.79], total: [0.93, 0.918, 0.885] };
  // Compte du cabinet : noir et gris de la charte ; l'orange reste réservé à ce qui manque.
  var CABINET = Object.assign({}, SITE, { bleu: [0.16, 0.16, 0.17], fonce: [0.36, 0.36, 0.38], encre: [0, 0, 0], gris: [0.87, 0.87, 0.87], gris2: [0.72, 0.72, 0.72],
    creme: [0.96, 0.96, 0.96], voile: [0.48, 0.48, 0.49], trait: [0.42, 0.424, 0.431], ligne: [0.82, 0.82, 0.82], total: [0.93, 0.93, 0.93] });
  var C = SITE, P = null, doc = null, pg = null, S = null, dos = null, ANS = [], tiers = [], nommer = false;
  var CLAIR = { bleu: 1, fonce: 1, encre: 1, voile: 1 };   // blocs où l'on écrit en blanc
  var ICONES = { bouclier: "M208,40H48A16,16,0,0,0,32,56v58.77c0,89.61,75.82,119.34,91,124.39a15.53,15.53,0,0,0,10,0c15.2-5.05,91-34.78,91-124.39V56A16,16,0,0,0,208,40Z",
    personne: "M230.93,220a8,8,0,0,1-6.93,4H32a8,8,0,0,1-6.92-12c15.23-26.33,38.7-45.21,66.09-54.16a72,72,0,1,1,73.66,0c27.39,8.95,50.86,27.83,66.09,54.16A8,8,0,0,1,230.93,220Z",
    calendrier: "M208,32H184V24a8,8,0,0,0-16,0v8H88V24a8,8,0,0,0-16,0v8H48A16,16,0,0,0,32,48V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32Zm0,48H48V48H72v8a8,8,0,0,0,16,0V48h80v8a8,8,0,0,0,16,0V48h24Z" };
  var MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

  /* 20. Écriture : espaces insécables, montants, tiers masqués */
  function ok(v) { return typeof v === "number" && isFinite(v); }
  function echappe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function masque(s) {
    if (nommer) return s;
    tiers.forEach(function (t) {
      if (s.indexOf(t.nom) < 0) return;
      // « NOM, votre premier client, fait 38 % » devient « Votre premier client fait 38 % ».
      s = s.replace(new RegExp(echappe(t.nom) + ", (votre premier (?:client|fournisseur)),? ?", "g"), "$1 ");
      s = s.replace(new RegExp("(^|[^A-Za-zÀ-ÿ0-9])" + echappe(t.nom) + "(?![A-Za-zÀ-ÿ0-9])", "g"), "$1" + t.mot);
      s = s.charAt(0).toUpperCase() + s.slice(1);
    });
    return s;
  }
  function T(s) {
    return masque(String(s == null ? "" : s)).replace(/\u202f/g, NB).replace(/ ([€%:;?!»])/g, NB + "$1").replace(/« /g, "«" + NB).replace(/(\d) (?=\d{3}(\D|$))/g, "$1" + NB)
      .replace(/([+−]) (?=\d)/g, "$1" + NB).replace(/(\d) (ans?|mois)\b/g, "$1" + NB + "$2").replace(/(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre) (20\d\d)/g, "$1" + NB + "$2")
      .replace(/(\d|1er) (janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)/g, "$1" + NB + "$2")
      .replace(/−/g, "–");   // le signe moins n'existe pas dans les polices du PDF : tiret moyen, de la largeur d'un plus
  }
  function ent(c) { return Math.round(Math.abs(c) / 100).toString().replace(/\B(?=(\d{3})+$)/g, NB); }
  function f(c) { return ent(c) + NB + "€"; }
  function neg(c) { return (c < 0 ? "–" + NB : "") + f(c); }
  function sg(c) { return (c < 0 ? "–" : "+") + NB + f(c); }
  function maj(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function point(s) { return /[.!?…]\s*$/.test(s) ? s : s + "."; }
  function an(k) { return (dos.libelles && dos.libelles[k]) || String(k); }
  function deux(n) { return (n < 10 ? "0" : "") + n; }
  function jour(s) { s = String(s || ""); return /^\d{8}$/.test(s) ? s.slice(6) + "/" + s.slice(4, 6) + "/" + s.slice(0, 4) : ""; }

  /* 30. Dessin. Les formes d'une page sont réunies dans un seul dessin, posé sous les textes. */
  function n2(v) { return String(Math.round(v * 100) / 100); }
  function rvb(c) { var v = C[c] || C.encre; return v.map(function (x) { return String(Math.round(x * 1000) / 1000); }).join(" "); }
  function X(x) { return n2(x); }
  function Y(y) { return n2(H - y); }
  function forme(s) { pg.formes.push(s); }
  function rect(x, y, l, h, c) { if (l > 0 && h > 0) forme(rvb(c) + " rg " + X(x) + " " + Y(y + h) + " " + n2(l) + " " + n2(h) + " re f"); }
  // Chemin d'un rectangle aux coins arrondis : rayons [haut gauche, haut droit, bas droit, bas gauche].
  function arrondi(x, y, l, h, r) {
    var k = 0.5523, q = r.map(function (v) { return Math.min(v, l / 2, h / 2); }), a = q[0], b = q[1], c = q[2], d = q[3], m = function (u, v) { return X(u) + " " + Y(v); };
    return [m(x + a, y) + " m", m(x + l - b, y) + " l", m(x + l - b + k * b, y) + " " + m(x + l, y + b - k * b) + " " + m(x + l, y + b) + " c", m(x + l, y + h - c) + " l",
      m(x + l, y + h - c + k * c) + " " + m(x + l - c + k * c, y + h) + " " + m(x + l - c, y + h) + " c", m(x + d, y + h) + " l", m(x + d - k * d, y + h) + " " + m(x, y + h - d + k * d) + " " + m(x, y + h - d) + " c",
      m(x, y + a) + " l", m(x, y + a - k * a) + " " + m(x + a - k * a, y) + " " + m(x + a, y) + " c h"].join(" ");
  }
  function chemin(points, o) {   // points [[x, y], …] ; o : fond, trait, ep, tirets, ferme
    o = o || {};
    var d = points.map(function (p, i) { return X(p[0]) + " " + Y(p[1]) + (i ? " l" : " m"); }).join(" ") + (o.ferme ? " h" : "");
    forme("q " + (o.tirets ? "[3 2.4] 0 d " : "") + (o.fond ? rvb(o.fond) + " rg " : "") + (o.trait || !o.fond ? rvb(o.trait || "trait") + " RG " + n2(o.ep || 0.9) + " w " : "") + d + (o.fond ? o.trait ? " B" : " f" : " S") + " Q");
  }
  function trait(x1, y1, x2, y2, o) { chemin([[x1, y1], [x2, y2]], o || { trait: "encre", ep: 1.1 }); }
  function tiret(x1, y1, x2, y2) { chemin([[x1, y1], [x2, y2]], { tirets: 1 }); }
  // Ce qui manque : fond orangé rayé et cadre, pour ne pas dépendre de la seule couleur.
  function rayures(x, y, l, h, r) {
    var p = arrondi(x + 0.8, y + 0.8, l - 1.6, h - 1.6, r), s = "", i;
    for (i = -h; i < l; i += 6) s += X(x + i) + " " + Y(y + h) + " m " + X(x + i + h) + " " + Y(y) + " l ";
    forme(rvb("ambreFond") + " rg " + p + " f q " + p + " W n " + rvb("ambreTrait") + " RG 1.3 w " + s + "S Q " + rvb("ambre") + " RG 1.4 w " + p + " S");
  }
  function pave(b) {
    var r = b.r || [1.2, 1.2, 1.2, 1.2], x = b.x, y = b.y, l = b.w, h = b.h;
    if (!(l > 0 && h > 0)) return;
    if (b.c === "ambre" && l > 4 && h > 4) return rayures(x, y, l, h, r);
    if (b.c === "creux") { if (l > 2 && h > 2) chemin([[x + .5, y + .5], [x + l - .5, y + .5], [x + l - .5, y + h - .5], [x + .5, y + h - .5]], { ferme: 1, tirets: 1 }); return; }
    forme(rvb(b.c) + " rg " + arrondi(x, y, l, h, r) + " f");
    if (b.cadre && l > 5 && h > 5) chemin([[x + 1, y + 1], [x + l - 1, y + 1], [x + l - 1, y + h - 1], [x + 1, y + h - 1]], { ferme: 1, trait: "encre", ep: 1.2 });
  }
  function mes(t, s, g) { return P.largeur(t, s, g); }
  // Texte dont (x, y) est le haut de la ligne. o : t (corps), g (gras), c (couleur), a (« c » centré, « d » à droite).
  function ecrit(x, y, t, o) {
    o = o || {};
    var s = o.t || 10; t = String(t);
    if (o.a === "c") x -= mes(t, s, o.g) / 2; else if (o.a === "d") x -= mes(t, s, o.g);
    pg.textes.push(["texte", x, y + s * 0.95, t, { taille: s, gras: o.g, couleur: o.c || (S && S.clair ? "blanc" : "encre") }]);
    return y + s * 1.25;
  }
  function icone(nom, x, y, cote, c) { pg.textes.push(["icone", x, y, cote, ICONES[nom], c]); }
  // Lignes qui tiennent dans la largeur ; un mot trop long est coupé, jamais laissé déborder.
  function lignes(t, s, g, w) {
    var l = [], c = "";
    String(t).split(" ").forEach(function (m) {
      var e = c ? c + " " + m : m;
      if (mes(e, s, g) <= w) { c = e; return; }
      if (c) l.push(c);
      while (mes(m, s, g) > w && m.length > 1) { var n = m.length - 1; while (n > 1 && mes(m.slice(0, n), s, g) > w) n--; l.push(m.slice(0, n)); m = m.slice(n); }
      c = m;
    });
    l.push(c);
    return l;
  }
  function coupe(t, s, g, w, max) { var l = lignes(t, s, g, w); return l.length <= max && !String(t).split(" ").some(function (m) { return mes(m, s, g) > w; }) ? l : null; }
  function bloc(x, y, w, t, o) { o = o || {}; lignes(t, o.t || 10, o.g, w).forEach(function (l) { y = ecrit(o.a === "c" ? x + w / 2 : o.a === "d" ? x + w : x, y, l, o) + (o.pas || 0); }); return y; }
  // « Mot : sa définition », le mot en gras.
  function definition(x, y, w, t, o) {
    var m = /^([^:.]{3,60}?)\u00a0: /.exec(t), s = o.t, gl = m ? mes(m[1], s, true) : 0;
    if (!m) return bloc(x, y, w, t, o);
    var l = lignes(t.slice(m[1].length), s, false, w - gl), un = l[0], reste = t.slice(m[1].length + un.length).trim();
    ecrit(x, y, m[1], Object.assign({}, o, { g: true, c: S.clair ? "blanc" : "encre" })); ecrit(x + gl, y, un, o); y += s * 1.25;
    return reste ? bloc(x, y, w, reste, o) : y;
  }
  function page() { if (pg) { vide(); doc.nouvellePage(); } pg = { formes: [], textes: [] }; }
  function vide() {
    if (pg.formes.length) doc.image(0, 841, 1, 1, { forme: pg.formes.join("\n"), cote: 842 });
    pg.textes.forEach(function (t) {
      if (t[0] === "image") return doc.image(t[1], t[2] + DECAL, t[3], t[4], t[5]);
      if (t[0] === "icone") return doc.icone(t[1], t[2] + DECAL, t[3], t[4], t[5]);
      doc.texte(t[1], t[2] + DECAL, t[3], t[4]);
    });
    pg.vide = true;
  }

  /* 40. Blocs et étiquettes : dans le bloc si elle tient, dehors avec un trait sinon, en légende à défaut. */
  function B(x, y, w, h, c, t, v, o) { var b = Object.assign({ x: x, y: y, w: Math.max(0, w), h: Math.max(0, h), c: c, t: t ? T(t) : "", v: v == null ? "" : typeof v === "string" ? v : f(Math.abs(v)) }, o || {}); S.b.push(b); return b; }
  function etiquette(b) {
    var m = b.r && b.r[0] > 10 ? 22 : Math.min(9, b.w * .08), w = b.w - 2 * m - (b.c === "ambre" ? 8 : 0), h = (b.het || b.h) - 5, i, s, n, l, k = (b.gros ? [[13, 32], [13, 26]] : []).concat([[11.5, 19], [11, 16], [10, 14], [9, 11.5], [8.5, 10]]);
    for (i = 0; i < k.length; i++) {
      s = k[i][0]; n = k[i][1]; l = b.t ? coupe(b.t, s, false, w, 3) : [];
      if (!l || b.v && mes(b.v, n, true) > w) continue;
      var ht = l.length * s * 1.25 + (b.v ? n * 1.2 : 0);
      if (ht <= h) return { m: m, y: Math.min(b.r ? 99 : 8, (h + 5 - ht) / 2), l: l, s: s, n: n, ht: ht };
    }
    for (i = 10; i >= 8.5; i -= .5) { var wt = b.t ? mes(b.t + NB + NB, i) : 0; if (wt + mes(b.v, i, true) <= w && h + 5 >= i * 1.35) return { un: 1, m: m, y: (h + 5 - i * 1.2) / 2, s: i, wt: wt, ht: i * 1.25 }; }
    return null;
  }
  function poseEtiquette(b, e) {
    var x = b.x + e.m, y = b.y + e.y, c = CLAIR[b.c] ? "blanc" : "encre";
    if (b.c === "ambre") {   // fond clair sous le texte, pour le lire sur les rayures
      var large = e.un ? e.wt + mes(b.v, e.s, true) : Math.max.apply(null, e.l.map(function (l) { return mes(l, e.s); }).concat(b.v ? mes(b.v, e.n, true) : 0)); x += 3;
      forme(rvb("blanc") + " rg " + arrondi(x - 4, y - 2, large + 8, e.ht + 3, [2, 2, 2, 2]) + " f");
    }
    if (e.un) { if (b.t) ecrit(x, y, b.t, { t: e.s, c: c }); ecrit(x + e.wt, y, b.v, { t: e.s, g: true, c: c }); return; }
    e.l.forEach(function (l) { y = ecrit(x, y, l, { t: e.s, c: c }); });
    if (b.v) ecrit(x, y, b.v, { t: e.n, g: true, c: c });
  }
  function poseBlocs(z) {
    var hors = [], leg = [], s = 9.5;
    S.b.forEach(function (b) { pave(b); });
    S.b.forEach(function (b) { if (!b.t && !b.v) return; var e = etiquette(b); if (e) poseEtiquette(b, e); else hors.push(b); });
    ["bas", "haut"].forEach(function (cote) {
      var fin = {};
      hors.filter(function (b) { return b.dehors === cote; }).forEach(function (b, ib, tous) {
        var w = mes(b.t + NB + NB, s) + mes(b.v, s, true), c = b.x + b.w / 2, y = cote === "bas" ? b.y + b.h : b.y, r, sv = tous.slice(ib + 1).filter(function (a) { return Math.abs(a.y - b.y) < 1; })[0], cs = sv && sv.x + sv.w / 2;
        for (r = 0; r < 3; r++) {
          // Le libellé reste à gauche du trait suivant, pour qu'un trait ne traverse jamais un texte.
          var g = Math.max(z.x, Math.min(c - w / 2, z.x + z.w - w)), cle = Math.round(y) + "/" + r;
          if (sv && cs - 6 < g + w) g = Math.max(z.x, cs - 6 - w);
          g = Math.max(g, (fin[cle] || -1e4) + 12);
          var gene = tous.some(function (a, ia) { var ca = a.x + a.w / 2; return ia > ib && Math.abs(a.y - b.y) < 1 && ca > g - 2 && ca < g + w + 2; });
          if (g + w <= z.x + z.w + 1 && c >= g - 40 && c <= g + w + 40 && (!gene || r === 2)) {
            fin[cle] = g + w;
            var yt = cote === "bas" ? y + 7 + r * 14 : y - 7 - 12 - r * 14;
            trait(c, y, Math.max(g + 4, Math.min(c, g + w - 4)), cote === "bas" ? yt : yt + 12, {});
            ecrit(g, yt, b.t, { t: s }); ecrit(g + mes(b.t + NB + NB, s), yt, b.v, { t: s, g: true });
            return;
          }
        }
        leg.push(b);
      });
    });
    ["gauche", "droite"].forEach(function (cote) {
      var g = cote === "gauche", bas = -1e4, pile = hors.filter(function (b) { return b.dehors === cote; }).sort(function (a, b) { return a.y - b.y; }).map(function (b) {
        var m = b.marge || 86, l = lignes(b.t, 9, false, m), ht = (l.length + 1) * 9 * 1.25, y = Math.max(b.y + b.h / 2 - ht / 2, bas + 4); bas = y + ht; return { b: b, l: l, y: y, ht: ht, m: m };
      }), i, lim = S.lim || z.y + z.h;
      if (bas > lim) for (i = pile.length - 1; i >= 0; i--) { pile[i].y = Math.min(pile[i].y, lim - pile[i].ht); lim = pile[i].y - 4; }
      pile.forEach(function (q) {
        var b = q.b, bx = g ? b.x : b.x + b.w, xt = g ? bx - 12 : bx + 12, y = q.y;
        trait(bx, b.y + b.h / 2, g ? bx - 9 : bx + 9, q.y + q.ht / 2, {});
        q.l.forEach(function (l) { y = ecrit(xt, y, l, { t: 9, a: g ? "d" : "" }); }); ecrit(xt, y, b.v, { t: 9, g: true, a: g ? "d" : "" });
      });
    });
    hors.forEach(function (b) { if (!b.dehors) leg.push(b); });
    return leg;
  }
  // Légende sous le dessin : pour les seuls blocs trop petits. Avec « y » nul, ne rend que la hauteur.
  function legende(z, leg, y) {
    var x = 0, l = 1, s = 9.5;
    leg.forEach(function (b) {
      var t = b.t + NB + ":" + NB, w = 14 + mes(t, s) + mes(b.v, s, true);
      if (x && x + w > z.w) { l++; x = 0; }
      if (y != null) { pave({ x: z.x + x, y: y + (l - 1) * 15 + 1.5, w: 9, h: 9, c: b.c }); ecrit(z.x + x + 14, y + (l - 1) * 15, t, { t: s }); ecrit(z.x + x + 14 + mes(t, s), y + (l - 1) * 15, b.v, { t: s, g: true }); }
      x += w + 18;
    });
    return leg.length ? l * 15 + 8 : 0;
  }

  /* 50. Lecture des données */
  function ec(id) { return dos.ecrans.filter(function (x) { return x.id === id; })[0]; }
  function cal(x, i) { var q = x && x.calcul && x.calcul[i]; return q && ok(q[2]) ? q[2] : null; }
  function annee(k) { return (dos.annees && dos.annees[k]) || {}; }
  function serie(s) { return ANS.slice().reverse().filter(function (k) { return s && ok(s[k]); }); }   // du plus ancien au plus récent
  function teinte(k) { return k === ANS[0] ? "bleu" : k === ANS[1] ? "gris2" : "gris"; }
  function amortissement() { var A = annee(ANS[0]), v = A.dotations && A.dotations.amortissements; return ok(v) ? v : ok(A.amortissements) ? A.amortissements : null; }
  function avantUsure() { var x = ec("equipe") || ec("cotisations"), A = annee(ANS[0]); return x && ok(x.total) ? x.total : ok(A.ebe) ? A.ebe : A.equipe && ok(A.equipe.ebe) ? A.equipe.ebe : null; }
  function resteApresFrais() {
    var x = ec("equipe") || ec("avant-cotisations"), q = x && (x.depuis || x.calcul), t = ec("tableau"), g;
    if (q && q[0] && /^Reste après/.test(q[0][1])) return q[0][2];
    g = t && t.grandes && t.grandes.filter(function (l) { return /^Après (les|vos) frais (généraux|professionnels)$/.test(l[0]); })[0];
    return g && ok(g[2][ANS[0]]) ? g[2][ANS[0]] : null;
  }
  // Les grandes lignes de la page « De … à … ». La SCI n'en a pas : ses totaux, pris tels quels dans son tableau.
  function grandes(x) {
    if (x.grandes) return x.grandes;
    var l = x.sig || x.tableau || [];
    return l.filter(function (q, i) { return i === 0 || q.signe === "=" || q.solde; }).map(function (q) { return [q.libelle, "", q]; });
  }
  // Le mot expliqué : celui des données, sauf s'il s'agit d'une note de travail.
  var MOTS = { frais: "Frais généraux : ce que coûte l’activité, hors achats et salaires", equipe: "Équipe : salaires et cotisations, dirigeant compris", effets: "Marge : ce qui reste après les achats",
    "avant-cotisations": "Équipe : les salaires et les cotisations de vos salariés", loyers: "Attendus : les loyers de l’année si tous les logements sont toujours loués" };
  function mot(x) {
    var m = x.mot || "", r = ec("resultat"), perte = r && r.total < 0;
    if (x.id === "tableau" || x.id === "couverture" || x.id === "decisions") return "";
    if (x.id === "paliers") return dos.format === "SCI" ? "Échéance : ce que vous payez à la banque, dette remboursée et intérêts" : perte ? "Perte : ce qui manque quand tout est compté" : m;
    return /^–?$|[Rr]emplace|jamais|Libellés/.test(m) ? MOTS[x.id] || "" : m;
  }

  /* 60. Formes communes */
  function pos(l) { return l.filter(function (q) { return q[1] > 0; }); }
  function somme(l) { return l.reduce(function (a, q) { return a + q[1]; }, 0); }
  // Deux barres l'une sous l'autre, à la même échelle. R : [libellé, montant, couleur, cadre].
  function face(z, R1, R2, t1, t2, o) {
    R1 = pos(R1); R2 = pos(R2); o = o || {};
    var e = o.ech || z.w / (Math.max(somme(R1), somme(R2)) || 1), ht = Math.min(o.th || 84, (z.h - 2 * 20 - 2 * 46) / 2), g = Math.min(Math.max(0, z.h - 2 * (ht + 66)) * .4, 30), y1 = z.y + Math.max(0, (z.h - 2 * (ht + 66) - g) * .3);
    [[R1, t1, y1], [R2, t2, y1 + ht + 66 + g]].forEach(function (r) {
      var x = z.x; ecrit(z.x, r[2], T(r[1]), { t: 11, g: true });
      r[0].forEach(function (q) { B(x, r[2] + 19, q[1] * e - 1.6, ht, q[2], q[0], q[1], { dehors: "bas", cadre: q[3] }); x += q[1] * e; });
    });
    return { ech: e, ht: ht };
  }
  // Colonnes sur un sol commun : { a, b (de, à), c (couleur), nom, v (texte du montant), t (texte dans le bloc) }.
  function sol(z, cols, o) {
    o = o || {};
    var n = cols.length, s = o.s || 11, nv = o.n || 17, g = o.g == null ? 14 : o.g, w = o.w || Math.min(o.max || 1e4, (z.w - (n - 1) * g) / n), pas = o.w ? w + g : n > 1 ? (z.w - w) / (n - 1) : 0, x0 = z.x + (n === 1 ? (z.w - w) / 2 : 0), mx = 0, mn = 0;
    cols.forEach(function (c) { mx = Math.max(mx, c.a, c.b); mn = Math.min(mn, c.a, c.b); });
    var lw = Math.min(n > 1 ? pas - 6 : z.w, w + 40), noms = cols.map(function (c) { return lignes(T(c.nom), s, c.g, lw); }), hn = Math.max.apply(null, noms.map(function (l) { return l.length; })) * s * 1.25 + 6, hh = nv * 1.3, bas = mn < 0 ? hh : 0;
    var e = o.ech || (z.h - hh - hn - bas) / (mx - mn || 1), y0 = o.ech ? z.y + z.h - hn - bas + mn * e : z.y + hh + mx * e, tg = cols.map(function (c, i) {
      var x = x0 + i * pas, h = Math.max(c.a, c.b), b = Math.min(c.a, c.b), descend = c.b < c.a;
      B(x, y0 - h * e, w, Math.max((h - b) * e, 1.2), c.c);
      var v = nv; while (mes(c.v, v, true) > (n > 1 ? pas - 3 : z.w) && v > 8) v -= .5;
      var yv = descend ? y0 - b * e + 3 : y0 - h * e - v * 1.25; if (c.v) { if (descend && b > 0 && b * e < v * 1.3 + 4) yv = y0 - h * e - v * 1.25; ecrit(x + w / 2, yv, c.v, { t: v, g: true, a: "c" }); }
      noms[i].forEach(function (l, k) { ecrit(x + w / 2, y0 - mn * e + bas + 5 + k * s * 1.25, l, { t: s, g: c.g, a: "c" }); });
      return { x: x, h: y0 - h * e, b: y0 - b * e };
    });
    S.apres.push(function () { trait(x0 - 5, y0, x0 + (n - 1) * pas + w + 5, y0, { trait: S.clair ? "blanc" : "encre", ep: 1.1 }); });
    return { y0: y0, ech: e, w: w, pas: pas, c: tg };
  }
  function parAn(z, s, o) { return sol(z, serie(s).map(function (k) { return { a: 0, b: s[k], c: s[k] < 0 ? "ambre" : teinte(k), nom: an(k), v: neg(s[k]) }; }), o); }
  function anneesEnTexte(x, y, nom, s) {
    var l = serie(s), t; if (l.length < 2) return;
    ecrit(x, y, T(nom), { t: 10, g: true }); t = l.map(function (k) { return an(k) + NB + ": " + neg(s[k]); }).join("   ·   ");
    ecrit(x + mes(T(nom), 10, true) + 14, y, t, { t: 10 });
  }
  function fleche(x1, y, x2) { trait(x1, y, x2, y); chemin([[x2 - 6, y - 4], [x2, y], [x2 - 6, y + 4]], { trait: "encre", ep: 1.1 }); }
  function feuille(x, y, w, h) { var c = 20; chemin([[x, y], [x + w - c, y], [x + w, y + c], [x + w, y + h], [x, y + h]], { ferme: 1, fond: "blanc", trait: "encre", ep: 1.1 }); chemin([[x + w - c, y], [x + w - c, y + c], [x + w, y + c]], { trait: "encre", ep: 1.1 }); }
  function listeMois() {   // les mois de l'exercice, depuis sa date de début
    var k = ANS[0], d = dos.debut && dos.debut[k], n = (dos.moisCivils && dos.moisCivils[k]) || (dos.durees && dos.durees[k]) || 12, m = d ? +String(d).slice(4, 6) - 1 : n === 12 && !dos.fin ? 0 : dos.fin ? (+String(dos.fin[k]).slice(4, 6) - n + 48) % 12 : 0, l = [], i;
    for (i = 0; i < n; i++) l.push(MOIS[(m + i) % 12]);
    return l;
  }

  // Chaque mois à côté du même mois de l'année d'avant ; les trois montants sous les barres.
  function moisCompares(x, z, s, m, q) {
    var noms = listeMois(), n = m.length, tous = m.concat(q), mx = Math.max.apply(null, tous.concat(1)), mn = Math.min.apply(null, tous.concat(0)), nu = function (v) { return (v < 0 ? "–" + NB : "") + ent(v); }, gt = 62, pm = (z.w - gt) / n, g = 11, w = (pm - g) / 2, li = 14, hh = z.h - li * 4 - 30, e = hh / (mx - mn), yb = z.y + mx * e, y1 = z.y + hh + 7, xg = z.x + gt, i;
    [["bleu", an(ANS[0]), true], ["gris2", an(ANS[1]), false], ["", "Écart", true]].forEach(function (t, j) { var y = y1 + li * (j + 1); if (t[0]) rect(z.x, y + 1.5, 8, 8, t[0]); ecrit(z.x + (t[0] ? 13 : 0), y, T(t[1]), { t: 10, g: t[2] }); });
    for (i = 0; i < n; i++) {
      var xx = xg + i * pm + g / 2, c = xg + i * pm + pm / 2, d = Math.round(m[i] / 100) - Math.round(q[i] / 100), l = [nu(m[i]), nu(q[i]), d ? (d > 0 ? "+" : "–") + NB + ent(Math.abs(d) * 100) : "0"], t = 9.5; while (t > 6.5 && Math.max(mes(l[0], t, true), mes(l[1], t), mes(l[2], t, true)) > pm - 3) t -= .25;
      B(xx, yb - Math.max(q[i], 0) * e, w, Math.abs(q[i]) * e, "gris2"); B(xx + w, yb - Math.max(m[i], 0) * e, w, Math.abs(m[i]) * e, m[i] < 0 ? "ambre" : "bleu");
      ecrit(c, y1, noms[i] || "", { t: 9.5, a: "c" }); ecrit(c, y1 + li, l[0], { t: t, g: true, a: "c" }); ecrit(c, y1 + li * 2, l[1], { t: t, a: "c", c: "gris" }); ecrit(c, y1 + li * 3, l[2], { t: t, g: true, a: "c" });
    }
    S.apres.push(function () { trait(xg - 5, yb, z.x + z.w, yb); });
    if (serie(s).length > 1) anneesEnTexte(z.x, z.y + z.h - 12, /encaiss/.test(x.titre) ? "Encaissé dans l’année" : "Facturé dans l’année", s);
  }

  /* 70. Les pages, une fonction par écran */
  var E = {
    paliers: function (x, z) {
      var k = ANS[0], t = ec("tableau"), G0 = t && t.grandes, v, r, i, emp = ec("emprunt"), nb = x.marches.length, val = function (q) { return q && ok(q) ? q : q === 0 ? 0 : null; };
      if (x.valeurs) v = x.valeurs.map(function (q) { return q && q.length ? q[q.length - 1] : q; });
      else if (dos.format === "SCI") v = [(ec("loyers") || {}).total, emp ? cal(emp, 0) : (grandes(t || {})[1] || [0, 0, {}])[2][k]].concat(emp ? [emp.total] : []);
      else v = (G0 || []).map(function (g) { return g[2][k]; });
      var usure = ec("amortissement") ? "l’usure, " : "";
      r = { GENERAL: ["", "les achats", "les frais généraux", "l’équipe et les taxes", ec("impot") ? usure + "les intérêts, l’impôt" : usure ? "l’usure et le reste" : "le reste"], BIC: ["", "les achats", "les frais, l’équipe, les taxes", "vos cotisations", "l’usure et les intérêts"],
        BNC: ["", "les frais, l’équipe, les taxes", "vos cotisations", "l’usure et les intérêts"], SCI: ["", "les frais", "la dette et les intérêts"] }[dos.format] || [];
      if (x.retire) r = x.retire;
      if (v.length !== nb || v.some(function (q) { return val(q) === null; })) { S.sans = true; return marchesSansMontant(x, z); }
      var noms = x.marches.map(function (m, j) { return /^Bénéfice ou perte$/.test(m) ? v[j] < 0 ? "Perte" : "Bénéfice" : m + (v[j] < 0 ? " : il manque" : ""); });
      var mx = Math.max.apply(null, v.concat(0)), mn = Math.min.apply(null, v.concat(0)), g = 10, w = (z.w - g * (nb - 1)) / nb, e = (z.h - 34 - 30) / (mx - mn || 1), y0 = z.y + 30 + mx * e;
      for (i = 0; i < nb; i++) {
        var xx = z.x + i * (w + g), a = i ? v[i - 1] : 0;
        B(xx, v[i] < 0 ? y0 : y0 - v[i] * e, w, Math.abs(v[i]) * e, v[i] < 0 ? "ambre" : i === nb - 1 ? "fonce" : "bleu");
        if (i && a > 0) B(xx, y0 - a * e, w, (a - Math.max(v[i], 0)) * e - 1.5, "creux");
        if (i && r[i]) { var l = lignes(T("− " + r[i]), 10, false, w); l.forEach(function (q, j) { ecrit(xx, y0 - Math.max(a, v[i], 0) * e - 4 - (l.length - j) * 12.5, q, { t: 10 }); }); }
        lignes(T(noms[i]), 11, true, w).forEach(function (q, j) { ecrit(xx, y0 - mn * e + 7 + j * 13.5, q, { t: 11, g: true }); });
      }
      S.apres.push(function () { trait(z.x - 6, y0, z.x + z.w + 6, y0); });
    },
    tableau: function (x, z) {
      var g = grandes(x), n = g.length, an2 = ANS.filter(function (k) { return g.some(function (l) { return ok(l[2][k]); }); }), ecart = an2.length > 1 ? 1 : 0, cw = 100, x0 = z.x + z.w - 8, hl = Math.min((z.h - 22) / n, 84), y0 = z.y + 22, nc = an2.length + ecart;
      var xc = function (j) { return x0 - (nc - 1 - j) * cw; };
      an2.forEach(function (k, j) { ecrit(xc(j), z.y + 2, an(k), { t: 11, a: "d", c: "gris" }); }); if (ecart) ecrit(xc(nc - 1), z.y + 2, (an(an2[0]) + an(an2[1])).length > 8 ? "Écart" : "Écart " + an(an2[0]) + "-" + an(an2[1]), { t: 11, a: "d", c: "gris" });
      rect(z.x, y0, z.w, hl - 4, "bleu");
      g.forEach(function (l, i) {
        var y = y0 + i * hl, c = i ? "encre" : "blanc", wl = xc(0) - 92 - z.x, deux = l[1] && mes(T(l[0]), 13, true) + mes(T(l[1]), 9.5) + 20 > wl, ln = lignes(T(l[0]), 13, true, wl), yy = y + (hl - 4 - (ln.length * 16 + (deux ? 12 : 0))) / 2;
        if (i) trait(z.x, y + hl - 4, z.x + z.w, y + hl - 4, { trait: "ligne", ep: .8 });
        ln.forEach(function (q) { ecrit(z.x + 10, yy, q, { t: 13, g: true, c: c }); yy += 16; });
        if (l[1]) { if (deux) ecrit(z.x + 10, yy, T(l[1]), { t: 9.5, c: i ? "gris" : "blanc" }); else ecrit(z.x + 18 + mes(ln[0], 13, true), yy - 12.5, T(l[1]), { t: 9.5, c: i ? "gris" : "blanc" }); }
        an2.forEach(function (k, j) { var v = l[2][k], s = j ? 15 : 20; if (ok(v)) ecrit(xc(j), y + (hl - 4 - s * 1.2) / 2, (v < 0 ? "–" + NB : "") + ent(v), { t: s, g: !j, a: "d", c: i && v < 0 ? "consomme" : c }); });
        if (ecart && ok(l[2][an2[0]]) && ok(l[2][an2[1]])) { var d = l[2][an2[0]] - l[2][an2[1]]; ecrit(xc(nc - 1), y + (hl - 4 - 18) / 2, (d < 0 ? "–" + NB : d > 0 ? "+" + NB : "") + ent(d), { t: 15, a: "d", c: c }); }
      });
    },
    ventes: function (x, z) {
      var s = x.serie || {}, l = serie(s), A = annee(ANS[0]), c = A.ventes && A.ventes.premierClient, m = x.parMois, i;
      if (c && ok(c.montant) && dos.format === "GENERAL" || !m || !m.length || m.some(function (v) { return !ok(v); })) {
        var mx = Math.max.apply(null, l.map(function (k) { return s[k]; }).concat(1)), g = 9, w = (z.w - (l.length - 1) * g) / l.length, e = z.h / mx;
        l.forEach(function (k, j) {
          var xx = z.x + j * (w + g), h = s[k] * e, q = k === ANS[0] && c && ok(c.montant) ? c.montant * e : 0;
          B(xx, z.y + z.h - h, w, h - q - (q ? 1.6 : 0), teinte(k), an(k), s[k], { gros: k === ANS[0] });
          if (q) B(xx, z.y + z.h - q, w, q, "fonce", nommer && !/^votre premier/i.test(c.nom) ? "dont " + c.nom + ", votre premier client" : "dont votre premier client", c.montant);
        });
        return;
      }
      if (x.parMoisAvant && ANS[1]) return moisCompares(x, z, s, m, x.parMoisAvant);
      // Un mois négatif (avoirs) ne se dessine pas vers le bas : il est écrit, sans barre.
      var noms = listeMois(), n = m.length, fort = Math.max.apply(null, m), pm = z.w / n, hh = z.h - 24, e2 = (hh - 34) / fort, yb = z.y + hh - 17, t = n > 12 ? 7.5 : 9;
      for (i = 0; i < n; i++) {
        var g2 = m[i] === fort; B(z.x + i * pm, yb - m[i] * e2, pm - 5, m[i] * e2, g2 ? "fonce" : "bleu");
        ecrit(z.x + i * pm + (pm - 5) / 2, yb - Math.max(m[i], 0) * e2 - t * 1.4, neg(m[i]), { t: t, g: g2, a: "c" }); ecrit(z.x + i * pm + (pm - 5) / 2, yb + 4, noms[i] || "", { t: 9.5, a: "c" });
      }
      S.apres.push(function () { trait(z.x - 5, yb, z.x + z.w, yb); });
      anneesEnTexte(z.x, z.y + z.h - 12, /encaiss/.test(x.titre) ? "Encaissé dans l’année" : "Facturé dans l’année", s);
    },
    marge: function (x, z) {
      var r = x.surCent && x.surCent[0], a = x.surCent && x.surCent[1], fr = function (n) { return String(Math.round(n * 10) / 10).replace(".", ","); }, i, j;
      if (!ok(r) || r < 0 || r > 100) return generique(x, z);
      var y = z.y + 44, h = Math.min(z.h - 44 - 24, z.w / 20 * 5 * 1.7), cw = z.w / 20, ch = h / 5;
      // Un carreau = 1 €, colonne par colonne. Le carreau entamé est partagé.
      for (i = 0; i < 20; i++) for (j = 0; j < 5; j++) { var p = Math.max(0, Math.min(1, r - i * 5 - j)), cx = z.x + i * cw + .7, cy = y + j * ch + .7, w = cw - 1.4, hc = ch - 1.4; if (p > 0) rect(cx, cy, w, hc * p, "bleu"); if (p < 1) rect(cx, cy + hc * p, w, hc * (1 - p), "gris2"); }
      ecrit(z.x, z.y, "Il reste", { t: 11 }); ecrit(z.x, z.y + 14, fr(r) + NB + "€", { t: 20, g: true }); ecrit(D, z.y, "Partis aux achats", { t: 11, a: "d" }); ecrit(D, z.y + 14, fr(100 - r) + NB + "€", { t: 20, g: true, a: "d" });
      var ecr = function (xt, n, v, d) { var t = n + NB + ": ", b = f(v); if (d) xt -= mes(t, 11) + mes(b, 11, true); ecrit(xt, y + h + 7, t, { t: 11 }); ecrit(xt + mes(t, 11), y + h + 7, b, { t: 11, g: true }); };
      if (ok(x.total)) ecr(z.x, "Marge de l’année", x.total); var ac = (x.calcul || []).filter(function (q) { return /^Achats/.test(q[1]); })[0]; if (ac) ecr(D, "Achats de l’année", ac[2], 1);
      ecrit(z.x + z.w / 2, y + h + 8, T("Un carreau = 1 € sur 100 € vendus"), { t: 9.5, a: "c", c: "gris" });
      if (ANS[1] && ok(a) && a > 0 && a < 100 && Math.abs(a - r) >= 1) {
        var pa = Math.floor(a / 5), ra = a % 5, xa = z.x + pa * cw, pts = ra ? [[xa, y + h + 3], [xa, y + ra * ch], [xa + cw, y + ra * ch], [xa + cw, y - 3]] : [[xa, y + h + 3], [xa, y - 3]];
        chemin(pts, { trait: "blanc", ep: 3.4 }); chemin(pts, { trait: "encre", ep: 1.8, tirets: 1 });
        ecrit(Math.min(Math.max(xa + (ra ? cw : 0), z.x + 120), D - 140), y - 16, "En " + an(ANS[1]), { t: 10, a: "c" });
      }
    },
    effets: function (x, z) {
      var c = x.calcul, a = c[0][2], t = x.total, fin = a, e, pts = [a, t], g = 11, h = Math.min((z.h - (c.length) * g) / (c.length + 1), 66), y = z.y + Math.max(0, (z.h - (c.length + 1) * h - c.length * g) / 2.4);
      c.slice(1).forEach(function (q) { fin += q[2]; pts.push(fin); }); var mx = Math.max.apply(null, pts), mn = Math.min.apply(null, pts.concat(0)); e = z.w / (mx - mn); var x0 = z.x - mn * e, run = a;
      B(x0 + Math.min(a, 0) * e, y, Math.abs(a) * e, h, a < 0 ? "ambre" : "gris2", c[0][1], a);
      c.slice(1).forEach(function (q, i) {
        var yy = y + (i + 1) * (h + g), d = run, b = run + q[2], xg = x0 + Math.min(d, b) * e, w = Math.max(Math.abs(q[2]) * e, 1.4), place = xg - z.x - 10, ld;
        B(xg, yy, w, h, q[2] < 0 ? "ambre" : "fonce"); tiret(x0 + d * e, yy - g, x0 + d * e, yy); run = b;
        // La phrase se place à gauche du morceau, sinon à droite.
        ld = place > 200 ? { x: xg - 10, w: Math.min(place, 330), a: "d" } : { x: xg + w + 10, w: z.x + z.w - xg - w - 10 };
        var l = lignes(T(q[1]), 11, false, ld.w), yt = yy + (h - l.length * 13.75 - 21) / 2; l.forEach(function (s) { yt = ecrit(ld.x, yt, s, { t: 11, a: ld.a }); }); ecrit(ld.x, yt, sg(q[2]), { t: 17, g: true, a: ld.a });
      });
      var yf = y + c.length * (h + g); tiret(x0 + run * e, yf - g, x0 + run * e, yf); B(x0 + Math.min(t, 0) * e, yf, Math.abs(t) * e, h, t < 0 ? "ambre" : "bleu", "Marge " + an(ANS[0]), t);
    },
    frais: function (x, z) {
      var r = resteApresFrais(), c = x.calcul, y = z.y, w = z.w;
      if (ok(r) && r < 0) return face(z, [["Ce qui restait", x.total + r, "bleu"], ["Il manque déjà", -r, "ambre"]], c.map(function (q, i) { return [q[1], q[2], i % 2 ? "gris" : "gris2"]; }), "Avant les frais", "Les frais");
      if (ok(r)) { w = Math.max(z.w * x.total / (r + x.total), 0); B(z.x, z.y, z.w - w - 14, z.h, "bleu", "Il reste", r, { gros: 1 }); }
      // Trop étroite, la pile perdrait ses libellés : ils passent alors à gauche, dans l'espace du bloc voisin.
      c = c.filter(function (q) { return q[2] > 0; }); var tot = c.reduce(function (a, q) { return a + q[2]; }, 0);
      c.forEach(function (q, i) { var h = q[2] / tot * z.h; B(D - w, y, w, h - 2, i % 2 ? "gris" : "gris2", q[1], q[2]); y += h; });
    },
    equipe: barreEquipe, "avant-cotisations": barreEquipe,
    cotisations: function (x, z) {
      var a = cal(x, 0), r = x.total, c = -x.calcul[1][2], reg = annee(ANS[0]).dontRegularisationSaisie || 0, k = sol({ x: z.x + 20, y: z.y, w: z.w - 40, h: z.h - 26 }, [{ a: 0, b: a, c: a < 0 ? "ambre" : "bleu", nom: "Avant vos cotisations", v: neg(a) }, { a: a, b: r, c: "gris2", nom: "Vos cotisations", v: "" }, { a: 0, b: r, c: r < 0 ? "ambre" : "bleu", nom: r < 0 ? "Il manque" : "Il reste", v: neg(r) }], { g: 92, s: 12, n: 18 });
      var q = k.c[1], yh = k.y0 - a * k.ech, h = c * k.ech; ecrit(q.x + k.w / 2, yh - 22, "–" + NB + f(c), { t: 18, g: true, a: "c" });
      tiret(k.c[0].x + k.w, yh, q.x, yh); tiret(q.x + k.w, k.y0 - r * k.ech, k.c[2].x, k.y0 - r * k.ech);
      var hr = reg > 0 && reg < c ? reg * k.ech : 0; if (hr) B(q.x, yh, k.w, hr, "creux", "Dont rattrapage", reg, { dehors: "droite", marge: 80 });
      var t = Math.min(k.w * .3, (h - hr) * .5, 46); if (t > 12) icone("bouclier", q.x + k.w / 2 - t / 2, yh + (h + hr) / 2 - t / 2, t, "encre");
      anneesEnTexte(z.x, z.y + z.h - 13, "Vos cotisations", x.serie);
    },
    amortissement: function (x, z) {
      var am = amortissement(), av = avantUsure(), nt = x.nouveauTotal, n = T(x.phrase).match(/(\d[\d\u00a0]*)\u00a0€ sur (\d+)\u00a0ans\u00a0: (\d[\d\u00a0]*)\u00a0€/), prix = n ? n[1] : "1" + NB + "800", u = n ? n[3] : "600", nom = dos.format === "SCI" ? "Usure de l’immeuble" : "Usure", i;
      var w = Math.min(z.w * .46, 350), h = Math.min(z.h - 50, w / 1.55), x0 = z.x + 18, y0 = z.y + 26, xr = z.x + z.w * .58, wr = z.w * .42, yr = y0, hr = z.h - 30;
      ecrit(z.x, z.y, "L’exemple" + NB + ":", { t: 11.5, g: true }); ecrit(z.x + mes("L’exemple" + NB + ": ", 11.5, true), z.y, "un ordinateur de " + prix + NB + "€", { t: 11.5 });
      forme(rvb("encre") + " RG 1.6 w " + arrondi(x0 - 7, y0 - 7, w + 14, h + 14, [7, 7, 7, 7]) + " S"); chemin([[x0 - 20, y0 + h + 8], [x0 + w + 20, y0 + h + 8], [x0 + w + 12, y0 + h + 17], [x0 - 12, y0 + h + 17]], { ferme: 1, fond: "blanc", trait: "encre", ep: 1.6 });
      for (i = 0; i < 3; i++) B(x0 + i * w / 3, y0, w / 3 - 2, h, ["fonce", "gris2", "gris"][i], ["1re année", "2e année", "3e année"][i], u + NB + "€");
      if (!ok(am) || !ok(av) || !ok(nt)) return;
      ecrit(xr, z.y, T("Chez vous : " + (nt < 0 ? "il manque " : "il reste de l’année ") + f(nt)), { t: 11.5, g: true });
      if (av > 0 && nt < 0) { sol({ x: xr, y: yr - 4, w: wr, h: hr }, [{ a: 0, b: av, c: "bleu", nom: "Il restait", v: f(av) }, { a: av, b: nt, c: "gris2", nom: nom, v: "– " + f(am) }, { a: 0, b: nt, c: "ambre", nom: "Il manque", v: neg(nt) }], { g: 10, s: 10, n: 12 }); return; }
      var e = hr / (av > 0 ? av : am - av);
      if (av > 0) { B(xr, yr, wr, am * e - 2, "gris2", nom, am, { dehors: "gauche", marge: 62 }); B(xr, yr + am * e, wr, nt * e, "bleu", "Il reste de l’année", nt); }
      else { B(xr, yr, wr, -av * e - 2, "ambre", "Il manquait déjà", -av, { dehors: "gauche", marge: 62 }); B(xr, yr - av * e, wr, am * e, "gris2", nom, am, { dehors: "gauche", marge: 62 }); }
    },
    impot: function (x, z) {
      var av = x.avantImpot && x.avantImpot.total, im = x.total, e, h = Math.min(z.h * .36, 118), y1 = z.y + 20, l = (x.calcul || []).filter(function (q) { return ok(q[2]) && q[2] !== 0 && x.paiementConnu !== false; });   // paiement non prouvé : seul l'impôt est montré
      if (!ok(av) || av < im) return generique(x, z);
      e = z.w / av; ecrit(z.x, z.y, "Avant impôt" + NB + ":", { t: 11.5 }); ecrit(z.x + mes("Avant impôt" + NB + ": ", 11.5), z.y, f(av), { t: 11.5, g: true });
      B(z.x, y1, (av - im) * e - 2.5, h, "bleu", "Il reste à la société", av - im, { gros: 1 }); B(z.x + (av - im) * e, y1, im * e, h, "creux", "L’impôt", im, { dehors: "bas" });
      var q = T(x.phrase).match(/en ([a-zéû]+\u00a020\d\d)/), y2 = z.y + z.h - 24, hb = Math.min(h, y2 - y1 - h - 44), xi = z.x + (av - im) * e;
      // Même échelle que la barre du haut : plus bas, donc plus large d'autant.
      l.forEach(function (c, i) {
        var xx = z.x + z.w * (.12 + i * .46), w = Math.abs(c[2]) * e * h / hb, y = y2 - hb, neg1 = c[2] < 0, quand = /payé$/i.test(c[1]) ? "En " + an(ANS[0]) : q ? maj(q[1]) : "", vers = xi + im * e * (i + 1) / (l.length + 1);
        w = Math.min(w, z.w * .26); B(xx, y, w, hb, neg1 ? "creux" : i ? "encre" : "gris2"); ecrit(xx + w + 9, y + hb / 2 - 18, T(c[1]), { t: 11.5 }); ecrit(xx + w + 9, y + hb / 2 - 3, f(c[2]), { t: 20, g: true });
        trait(xx, y2, xx, y2 + 6); if (quand) ecrit(xx, y2 + 8, quand, { t: 11.5, g: true });
        var ym = y1 + h + 22 + (l.length - 1 - i) * 7; chemin([[vers, y1 + h], [vers, ym], [xx + w / 2, ym], [xx + w / 2, y]], { tirets: 1 });
      });
      if (l.length) fleche(z.x, y2, z.x + z.w);
    },
    resultat: function (x, z) {
      var r = x.total, gagne = r >= 0, l = serie(x.serie);
      if (x.serie && l.length) {
        sol(z, l.map(function (k) { var v = x.serie[k], n = k === ANS[0]; return { a: 0, b: v, c: v < 0 ? "ambre" : gagne ? n ? "creme" : "voile" : n ? "bleu" : teinte(k), nom: an(k) + (v < 0 ? " : perdu" : ""), v: neg(v) }; }), { g: 18, s: 13, n: 20, max: 300 });
        return;
      }
      var av = cal(x, 0), im = -(cal(x, 1) || 0), e = av > 0 && im >= 0 ? z.w / av : 0, h = Math.min(z.h * .5, 150), y = z.y + (z.h - h) / 3;
      if (!e || !gagne) return sol(z, [{ a: 0, b: r, c: gagne ? "creme" : "ambre", nom: an(ANS[0]), v: neg(r) }], { max: 300, s: 13, n: 20 });
      B(z.x, y, r * e - (im ? 6 : 0), h, "creme", "Il reste à la SCI", r, { gros: 1 }); if (im) B(z.x + r * e, y + 14, im * e, h, "fonce", "Impôt de la SCI", im, { dehors: "bas" });
    },
    banque: cascade, "retraits-banque": cascade,
    patrimoine: function (x, z) {
      if (dos.format === "SCI") return maison(x, z);
      var t = x.total, Q = x.calcul.filter(function (q) { return q[2] > 0; }), M = x.calcul.filter(function (q) { return q[2] < 0; }), r = (ec("resultat") || {}).total, perdu = r < 0 && t > 0 ? -r : 0, som = function (l) { return l.reduce(function (a, q) { return a + Math.abs(q[2]); }, 0); };
      var tot = Math.max(som(Q), som(M)), trois = perdu || t < 0, y0 = z.y + 32, ht = z.h - 34, e = ht / Math.max(tot, perdu), petit = function (l) { return l.some(function (q) { return Math.abs(q[2]) * e < 24; }); }, eg = petit(Q) ? 76 : 0, ed = petit(M) || t > 0 && t * e < 24 ? 80 : 0, g = 9;
      var w = (z.w - eg - ed - g - (trois ? g : 0)) / (trois ? 3 : 2), xg = z.x + eg, xd = xg + w + g, xp = xd + w + ed + g, yb = y0 + ht, y = yb - tot * e, qui = dos.format === "GENERAL" ? "Il reste à la société" : "Il reste à vous", tete = function (xx, s, yy) { var l = lignes(T(s), 11, true, w); l.forEach(function (q, i) { ecrit(xx, yy - (l.length - i) * 13.75 - 3, q, { t: 11, g: true }); }); };
      tete(xg, "Ce qu’on possède", yb - som(Q) * e); tete(xd, t > 0 ? "Ce qu’on doit, et ce qui reste" : "Ce qu’on doit", yb - tot * e);
      y = yb - som(Q) * e; Q.forEach(function (q, i) { var h = q[2] * e; B(xg, y, w, h - 1.8, /Banque/.test(q[1]) ? "fonce" : i % 2 ? "gris" : "gris2", q[1], q[2], { dehors: "gauche", marge: 62 }); y += h; });
      y = yb - tot * e; M.forEach(function (q, i) { var h = -q[2] * e; B(xd, y, w, h - 1.8, i % 2 ? "gris2" : "gris", q[1], q[2], { dehors: "droite", marge: 66 }); y += h; });
      if (t > 0) B(xd, y, w, t * e, "bleu", qui, t, { dehors: "droite", marge: 66 });
      // Ce qui manque a sa propre colonne : ce n'est pas quelque chose que l'on possède.
      if (t < 0) { tete(xp, "Ce qui manque pour tout payer", yb + t * e); B(xp, yb + t * e, w, -t * e, "ambre", "Il manque", -t, {}); }
      if (perdu) { tete(xp, "À comparer :", yb - perdu * e); B(xp, yb - perdu * e, w, perdu * e, "ambre", "Perdu cette année", perdu); }
      S.apres.push(function () { trait(xg - 5, yb, (trois ? xp : xd) + w + 5, yb); });
      var l = serie(x.serie); if (l.length > 1) { var yl = BAS - 30 - l.length * 24; ecrit(G, yl, (dos.format === "GENERAL" ? "Ce qui reste à la société" : "Votre part") + ", année par année", { t: 11, g: true }); l.forEach(function (k, i) { var n = k === ANS[0]; ecrit(G, yl + 26 + i * 24, an(k), { t: 11, c: n ? "encre" : "gris" }); ecrit(G + 52, yl + 21 + i * 24, neg(x.serie[k]), { t: 17, g: n, c: n ? "encre" : "gris" }); }); }
    },
    loyers: function (x, z) {
      var lg = x.logements; if (!lg || !lg.length) return parAn(z, x.serie, { max: 220 });
      var n = lg.length, hz = z.h - 22, toit = Math.min(hz * .2, 48), y0 = z.y + toit, he = (hz - toit) / n, mg = 128, s = Math.min(11.5, he / 3.6), lf = (z.w - mg - 10) / 12, i, j;
      chemin([[z.x - 9, y0], [z.x + z.w / 2, z.y + 2], [z.x + z.w + 9, y0]], { ferme: 1, fond: "blanc", trait: "encre", ep: 1.4 }); chemin([[z.x, y0], [z.x + z.w, y0], [z.x + z.w, z.y + hz], [z.x, z.y + hz]], { ferme: 1, fond: "blanc", trait: "encre", ep: 1.4 });
      for (i = 0; i < n; i++) {
        var l = lg[i], yy = y0 + i * he, vd = l.moisVides, loue = vd ? 12 - vd.length : l.loue, v = 12 - loue, t = v ? [loue + NB + "mois loués", v + NB + "mois vides"] : ["loué toute l’année"], nom = lignes(T(l.nom), s, true, mg - 18).slice(0, 2), yt = yy + (he - (nom.length + t.length) * s * 1.25) / 2;
        if (i) trait(z.x, yy, z.x + z.w, yy); nom.forEach(function (q) { yt = ecrit(z.x + 12, yt, q, { t: s, g: true }); }); t.forEach(function (q) { yt = ecrit(z.x + 12, yt, q, { t: s }); });
        for (j = 0; j < 12; j++) {
          var vide = vd ? vd.indexOf(j + 1) >= 0 : j >= loue, fx = z.x + mg + j * lf, hf = he * .74, fy = yy + he * .13, wf = lf - 6;
          B(fx, fy, wf, hf, vide ? "creux" : "bleu", vide && hf > 22 ? "vide" : "");
          if (!vide) S.apres.push((function (a, b, c, d) { return function () { trait(a + c / 2, b, a + c / 2, b + d, { trait: "voile", ep: 1 }); trait(a, b + d / 2, a + c, b + d / 2, { trait: "voile", ep: 1 }); }; })(fx, fy, wf, hf));
        }
      }
      anneesEnTexte(z.x, z.y + z.h - 12, "Loyers encaissés", x.serie);
    },
    immeuble: function (x, z) {
      var lo = ec("loyers"), e = ec("emprunt"), r = e ? cal(e, 0) : null, cl = ["encre", "gris2", "gris"], R = x.calcul.map(function (q, i) { return [q[1], q[2], i ? cl[1 + (i - 1) % 2] : cl[0]]; }); lo = lo && ok(lo.total) ? lo.total : null;
      if (lo === null) return generique(x, z); if (r === null) r = lo - x.total;
      if (r >= 0) face(z, [["Loyers encaissés", lo, "bleu"]], [["Il reste", r, "bleu"]].concat(R), "Les loyers", "Les frais de l’immeuble, et ce qui reste");
      else face(z, [["Loyers encaissés", lo, "bleu"], ["Il manque déjà", -r, "ambre"]], R, "Les loyers", "Les frais de l’immeuble");
    },
    emprunt: function (x, z) {
      var av = cal(x, 0), ca = -cal(x, 1), it = -cal(x, 2), ech = ok(x.echeance) ? x.echeance : ca + it, t = x.total, k = z.w / Math.max(av, ech + Math.max(0, -av)), hh = Math.min(78, (z.h - 110) / 2), y1 = z.y + 24, y2 = y1 + hh + 70, g = [39, 1.2, 1.2, 39], d = [1.2, 39, 39, 1.2], x0 = z.x, titre = function (xx, y, a, b) { ecrit(xx, y, a, { t: 11.5 }); ecrit(xx + mes(a + " ", 11.5), y, b, { t: 11.5, g: true }); };
      if (av > 0) {
        titre(z.x, y1 - 18, "Ce qui reste des loyers, après les frais" + NB + ":", f(av));
        if (t >= 0) { B(z.x, y1, ech * k - 1.6, hh, "bleu", "Assez pour payer la banque", null, { r: g, rg: 1 }); B(z.x + ech * k, y1, t * k, hh, "fonce", "Il reste", t, { r: d, dehors: "bas" }); tiret(z.x + ech * k, y1 - 6, z.x + ech * k, y2 + hh + 6); }
        else { B(z.x, y1, av * k - 1.6, hh, "bleu", "Payé avec les loyers", null, { r: g }); B(z.x + av * k, y1, -t * k, hh, "ambre", "Il manque", -t, { r: d, dehors: "bas" }); }
      } else { ecrit(z.x, y1 - 18, "Ce qui manque, car les frais ont déjà dépassé les loyers", { t: 11.5, g: true }); B(z.x, y1, -t * k, hh, "ambre", "Il manque", -t, { r: [39, 39, 39, 39], gros: 1, pad: 1 }); }
      if (av < 0) { B(x0, y2, -av * k - 1.6, hh, "gris", "Il manquait déjà", -av, { r: g, dehors: "bas" }); x0 += -av * k; }
      titre(x0, y2 - 18, "Payé à la banque" + NB + ":", f(ech)); B(x0, y2, ca * k - 1.6, hh, "encre", "Dette remboursée", ca, { r: av < 0 ? [1.2, 1.2, 1.2, 1.2] : g, dehors: "bas" }); B(x0 + ca * k, y2, it * k, hh, "gris2", "Intérêts", it, { r: d, dehors: "bas" });
    },
    "deux-resultats": function (x, z) {
      var r = cal(x, 0), am = cal(x, 1) || 0, fo = -(cal(x, 2) || 0), t = x.total, u = "Usure de l’immeuble", w = 250, nv = 74, x1 = z.x + (z.w - 2 * w - nv) / 2, x2 = x1 + w + nv, hz = z.h - 20 - 22, y0, k, tit = function () { ecrit(x1 + w / 2, z.y, "Dans vos comptes" + NB + ": " + neg(r), { t: 11.5, g: true, a: "c" }); ecrit(x2 + w / 2, z.y, "Pour l’impôt" + NB + ": " + neg(t), { t: 11.5, g: true, a: "c" }); };
      ecrit(z.x + z.w / 2, z.y + z.h - 13, T(x.calcul[2] ? maj(x.calcul[2][1]) + " : " + f(fo) + "." : ""), { t: 9.5, a: "c", c: "gris" });
      if (r >= 0 && t >= 0) { tit(); k = hz / Math.max(t, r + am); y0 = z.y + 20 + hz; if (am) B(x1, y0 - (r + am) * k, w, am * k - 1.8, "gris2", u + ", retirée", am); B(x1, y0 - r * k, w, r * k, "bleu", "Bénéfice des comptes", r, { dehors: "gauche" }); B(x2, y0 - t * k, w, t * k, "bleu", "Résultat imposable", t); if (am) fleche(x1 + w + 10, y0 - (r + am / 2) * k, x2 - 10); }
      else if (r < 0 && -r - am >= 0 && t <= 0) { tit(); k = hz / Math.max(-r, -t); y0 = z.y + 20; var re = -r - am; B(x1, y0, w, re * k - 1.8, "ambre", "Perte avant usure", re, { dehors: "gauche" }); if (am) B(x1, y0 + re * k, w, am * k, "gris2", u, am); B(x2, y0, w, -t * k, "ambre", "Déficit pour l’impôt", -t, { dehors: "droite" }); if (am) { B(x2, y0 - t * k + 1, w, (am - fo) * k, "creux", "Usure : ne compte pas"); fleche(x1 + w + 10, y0 + (re + am / 2) * k, x2 - 10); } }
      else { sol({ x: z.x + 60, y: z.y, w: z.w - 120, h: z.h - 24 }, [{ a: 0, b: r, c: r < 0 ? "ambre" : "bleu", nom: "Dans vos comptes", v: neg(r), g: true }, { a: r, b: r + am, c: "gris2", nom: u + ", qui ne compte pas", v: sg(am) }, { a: 0, b: t, c: t < 0 ? "ambre" : "bleu", nom: "Pour l’impôt", v: neg(t), g: true }], { g: 60, s: 11.5 }); return; }
      S.apres.push(function () { trait(x1 - 6, y0, x2 + w + 6, y0); });
    },
    parts: function (x, z) {
      var c = x.calcul, n = c.length, co = n > 4 ? 3 : n > 1 ? Math.min(n, 4) : 1, li = Math.ceil(n / co), g = co > 2 ? 16 : 28, w = Math.min((z.w - g * (co - 1)) / co, 365), h = (z.h - 14 * (li - 1)) / li, mx = Math.max.apply(null, c.map(function (q) { return Math.abs(q[2]); })), pa = annee(ANS[0]).parts || dos.associes || [], pd = h < 160 ? 10 : 18;
      c.forEach(function (q, i) {
        var xx = z.x + (i % co) * (w + g), y = z.y + Math.floor(i / co) * (h + 14), p = pa.filter(function (a) { return a.nom === q[1]; })[0] || pa[i], ic = 22, yb = y + pd + 40, v = p && ok(p.part) ? p.part <= 1 ? p.part * 100 : p.part : null;
        feuille(xx, y, w, h); icone("personne", xx + pd, y + pd, ic, "encre"); ecrit(xx + pd + ic + 8, y + pd - 2, lignes(T(q[1]), 11.5, true, w - 2 * pd - ic - 26)[0], { t: 11.5, g: true }); if (v !== null) ecrit(xx + pd + ic + 8, y + pd + 12, "sa part" + NB + ": " + String(Math.round(v * 100) / 100).replace(".", ",") + NB + "%", { t: 11.5 });
        B(xx + pd, yb, Math.abs(q[2]) / mx * (w - 2 * pd), Math.min(y + h - yb - pd, 170), q[2] < 0 ? "ambre" : i % 2 ? "fonce" : "bleu", q[2] < 0 ? "Déficit à déclarer" : "À déclarer", q[2], { gros: 1 });
      });
    },
    declare: function (x, z) {
      var t = x.total, c = x.calcul || [], b = ok(cal(x, 0)) ? cal(x, 0) : t, aj = c.slice(1).filter(function (q) { return ok(q[2]) && q[2] !== 0; }), w = z.w * .46, xf = D - w, ba = w * .74, k = ba / Math.max(Math.abs(t), Math.abs(b)), hb = aj.length ? 66 : 110, y1 = z.y + (aj.length ? 34 : (z.h - hb) / 2), yb = Math.max(z.y + 84, aj.length ? 0 : y1), y;
      ecrit(z.x, y1 - 18, "Dans vos comptes", { t: 11.5, g: true }); B(z.x, y1, Math.abs(b) * k, hb, aj.length ? b < 0 ? "ambre" : "gris2" : "creux", b < 0 ? "Perte" : "Bénéfice", b); y = y1 + hb + 12;
      aj.forEach(function (q) { var hh = Math.min(34, (z.y + z.h - y1 - hb - 12) / aj.length - 5); B(z.x, y, Math.max(Math.abs(q[2]) * k, 2), hh, q[2] < 0 ? "creux" : "gris"); var wl = Math.abs(q[2]) * k + 8; ecrit(z.x + wl, y + hh / 2 - 7, lignes(T(q[1]) + "   " + sg(q[2]), 10, false, xf - z.x - wl - 14)[0], { t: 10 }); y += hh + 5; });
      feuille(xf, z.y, w, z.h); var yt = z.y + 18; yt = ecrit(xf + 18, yt, "Déclaration professionnelle", { t: 11.5 }); yt = ecrit(xf + 18, yt, "(formulaire n°" + NB + "2035)", { t: 11.5 }); ecrit(xf + 18, yt, lignes(dos.nom.replace(/^(Madame|Monsieur) /, "$1" + NB), 11.5, true, w - 36)[0], { t: 11.5, g: true });
      B(xf + 18, yb, Math.abs(t) * k, 110, t < 0 ? "ambre" : "bleu", t < 0 ? "Perte déclarée" : "Bénéfice déclaré", t, { gros: 1 }); if (!aj.length) { ecrit(xf + 18, yb + 120, "Aucune différence entre les deux montants.", { t: 10.5 }); fleche(z.x + Math.abs(b) * k + 10, y1 + hb / 2, xf - 10); }
    }
  };
  // Écran inconnu de ce fichier, ou montants incomplets : les lignes du calcul, en barres à la même échelle.
  function generique(x, z) {
    var l = (x.calcul || []).filter(function (q) { return ok(q[2]) && q[2] !== 0; }); if (ok(x.total) && l.length) l = l.concat([["=", "Total", x.total]]); if (!l.length) return x.serie ? parAn(z, x.serie, { max: 220 }) : null;
    var mx = Math.max.apply(null, l.map(function (q) { return Math.abs(q[2]); })), hl = Math.min(z.h / l.length, 52), wb = z.w - 340;
    l.forEach(function (q, i) { var y = z.y + i * hl, t = q[0] === "="; bloc(z.x, y + hl / 2 - 8, 220, T(q[1]), { t: 11, g: t }); B(z.x + 230, y + 4, Math.abs(q[2]) / mx * wb, hl - 8, q[2] < 0 ? "gris2" : t ? "bleu" : "fonce"); ecrit(z.x + 238 + Math.abs(q[2]) / mx * wb, y + hl / 2 - 8, neg(q[2]), { t: 13, g: true }); });
  }
  function marchesSansMontant(x, z) { var n = x.marches.length, w = (z.w - 10 * (n - 1)) / n; x.marches.forEach(function (m, i) { var h = (z.h - 40) * (1 - i / (n + .6)); B(z.x + i * (w + 10), z.y + z.h - 36 - h, w, h, i === n - 1 ? "fonce" : "bleu"); lignes(T(m), 11, true, w).forEach(function (q, j) { ecrit(z.x + i * (w + 10), z.y + z.h - 30 + j * 13.5, q, { t: 11, g: true }); }); }); }
  function barreEquipe(x, z) {
    var t = x.total, k = ANS[0], dir = x.dontDirigeantSaisi && ok(x.dontDirigeantSaisi[k]) ? x.dontDirigeantSaisi[k] : 0, R1 = [], R2 = [], cl = ["gris2", "gris"], n = 0;
    (x.depuis || x.calcul).forEach(function (q, i) {
      if (q[2] > 0) R1.push([i ? q[1] : "Reste après les frais", q[2], i ? "fonce" : "bleu"]);
      else if (q[1] === "Équipe" && dir > 0 && dir <= -q[2]) R2.push(["Salariés", -q[2] - dir, "gris2"], ["Dirigeant", dir, "gris", 1]);
      else R2.push([i ? q[1] : "Il manquait déjà", -q[2], cl[n++ % 2]]);
    });
    if (t < 0) R1.push(["Il manque", -t, "ambre"]); else R2.push(["Il reste", t, "bleu"]);
    var t2 = t < 0 ? "Ce qui a été payé" : "Ce qui a été payé, et ce qui reste", s = serie(x.serie);
    if (x.id !== "equipe" || s.length < 2) { face({ x: z.x, y: z.y, w: z.w, h: z.h - 18 }, R1, R2, "Ce qui restait", t2); anneesEnTexte(z.x, z.y + z.h - 12, x.id === "equipe" ? "Reste après l’équipe" : "Avant vos cotisations", x.serie); return; }
    // À droite, les années : même épaisseur, donc même échelle que les barres.
    var v = s.map(function (a) { return x.serie[a]; }), mx = Math.max.apply(null, v.concat(0)), mn = Math.min.apply(null, v.concat(0)), wl = z.w * .66, th = 62, e = Math.min(wl / somme(pos(R1)), (z.h - 100) / (mx - mn)), q = face({ x: z.x, y: z.y, w: wl, h: z.h }, R1, R2, "Ce qui restait", t2, { ech: e, th: th }), g = (z.w * .29 - s.length * q.ht) / Math.max(1, s.length - 1); g = Math.min(g, 24);
    var wd = s.length * q.ht + (s.length - 1) * g, xd = D - wd - 5; ecrit(xd - 5, z.y + Math.max(0, z.h - 22 - (mx - mn) * q.ech - (mn < 0 ? 46 : 24) - 26), "Reste après l’équipe", { t: 11, g: true });
    sol({ x: xd, y: z.y, w: wd, h: z.h }, s.map(function (a) { return { a: 0, b: x.serie[a], c: x.serie[a] < 0 ? "ambre" : teinte(a), nom: an(a), v: neg(x.serie[a]) }; }), { w: q.ht, g: g, ech: q.ech, n: 13 });
  }
  // La banque : chaque marche part où la précédente s'arrête.
  function cascade(x, z) {
    var c = x.cascade; if (!c || !ok(c.debut) || !ok(c.fin)) { if (x.serie && serie(x.serie).length) return parAn(z, x.serie, { max: 200 }); return generique(x, z); }
    var run = c.debut, l = [{ a: 0, b: c.debut, c: c.debut < 0 ? "ambre" : "gris2", nom: "En banque au début", v: neg(c.debut), g: true }], k;
    c.marches.forEach(function (m) { l.push({ a: run, b: run + m[1], c: /^(Perte|Manque|Ce que l’année a coûté)/.test(m[0]) ? "ambre" : m[1] > 0 ? "fonce" : /retraits|Versé/.test(m[0]) ? "encre" : "gris2", nom: m[0], v: sg(m[1]), m: 1 }); run += m[1]; });
    l.push({ a: 0, b: c.fin, c: c.fin < 0 ? "ambre" : "bleu", nom: "En banque à la fin", v: neg(c.fin), g: true });
    k = sol(z, l, { g: 9, s: 9.5, n: 13, max: 108 });
    l.forEach(function (q, i) {
      var b = k.c[i], y = k.y0 - q.b * k.ech, m = (b.h + b.b) / 2, s = q.b > q.a ? -1 : 1, co = CLAIR[q.c] ? "blanc" : "encre"; if (i < l.length - 1) tiret(b.x + k.w, y, k.c[i + 1].x, y);
      if (q.m && b.b - b.h > 22) S.apres.push(function () { var xm = b.x + k.w / 2; trait(xm, m - 6 * s, xm, m + 6 * s, { trait: co, ep: 1.3 }); chemin([[xm - 4, m + 2 * s], [xm, m + 6 * s], [xm + 4, m + 2 * s]], { trait: co, ep: 1.3 }); });
    });
  }
  // La maison : sa surface vaut l'immeuble ; en face, ce qui est dû et ce qui revient aux associés.
  function maison(x, z) {
    var c = x.calcul, val = function (re) { return c.reduce(function (a, q) { return re.test(q[1]) ? a + q[2] : a; }, 0); }, im = val(/^Immeuble/), t = x.total, l = serie(x.serie), y0 = z.y + z.h - 30, Q = c.filter(function (q) { return q[2] > 0 && !/^Immeuble/.test(q[1]); }), M = c.filter(function (q) { return q[2] < 0; }), auto = Q.reduce(function (a, q) { return a + q[2]; }, 0), du = M.reduce(function (a, q) { return a - q[2]; }, 0), tot = Math.max(im + auto, du);
    var w = 138, g = 84, haut = z.h - 30 - 20, k = haut / (tot + im * .16), tr = Math.min(im * .32 * k, im * k * .5), y = y0, xd = z.x + w + g, av = x.avances || 0; S.lim = y0 - 4;
    ecrit(z.x, z.y, "Ce que la SCI possède", { t: 11, g: true }); ecrit(xd, z.y, t >= 0 ? "Ce qu’elle doit, et ce qui revient" : "Ce qu’elle doit", { t: 11, g: true });
    Q.slice().reverse().forEach(function (q) { y -= q[2] * k; B(z.x, y, w, q[2] * k - 1.5, /Banque/.test(q[1]) ? "fonce" : "gris", q[1], q[2], { dehors: "droite", marge: 60 }); });
    if (im > 0) { chemin([[z.x, y - im * k + tr / 2 + .3], [z.x + w / 2, y - im * k - tr / 2], [z.x + w, y - im * k + tr / 2 + .3]], { ferme: 1, fond: "gris2" }); B(z.x, y - im * k + tr / 2, w, im * k - tr / 2 - 1.5, "gris2", "Immeuble", im); }
    y = y0; if (t > 0) { B(xd, y0 - t * k, w, t * k, "bleu", "Associés", t, { het: av > 0 && av < t ? (t - av) * k : 0, dehors: "droite", marge: 74 }); if (av > 0 && av < t) B(xd, y0 - av * k, w, av * k, "fonce", "Dont avancé en " + an(ANS[0]), av, { dehors: "droite", marge: 74 }); y -= t * k; }
    M.slice().reverse().forEach(function (q, i) { y += q[2] * k; B(xd, y, w, -q[2] * k - 1.5, /Emprunt/.test(q[1]) ? "gris" : i % 2 ? "gris2" : "encre", q[1], q[2], { dehors: "droite", marge: 74 }); });
    if (t < 0) B(xd + w + 90, y0 + t * k, 60, -t * k, "ambre", "Il manque", -t, { dehors: "droite", marge: 60 });
    S.apres.push(function () { trait(z.x - 5, y0, xd + w + 5, y0); });
    if (l.length < 2) return;
    var xs = xd + w + 110, ws = D - xs, wc = (ws - 8 * (l.length - 1)) / l.length, e = Math.min(k * w / wc, (z.h - 90) / Math.max.apply(null, l.map(function (a) { return Math.abs(x.serie[a]); }))), mx = Math.max.apply(null, l.map(function (a) { return x.serie[a]; }).concat(0)), mn = Math.min.apply(null, l.map(function (a) { return x.serie[a]; }).concat(0));
    if (mn < 0) e = Math.min(e, (z.h - 110) / (mx - mn)); ecrit(xs, y0 - (mx - mn) * e - (mn < 0 ? 62 : 40), "Ce qui revient aux associés", { t: 11, g: true });
    sol({ x: xs, y: z.y, w: ws, h: z.h - 30 + 5 + 14.75 }, l.map(function (a) { return { a: 0, b: x.serie[a], c: x.serie[a] < 0 ? "ambre" : teinte(a), nom: an(a), v: neg(x.serie[a]) }; }), { w: wc, g: 8, ech: e, n: 13 });
  }

  /* 80. Mise en page */
  function couverture(x) {
    page(); S = { b: [], apres: [], clair: true }; rect(0, 0, L, H, "bleu");
    var sci = dos.format === "SCI", w = sci ? 420 : D - G, nom = T(dos.nom).replace(/^(Madame|Monsieur) /, "$1" + NB), s = 46, l, y = 150, t = String(x.titre || ""), sous = t.indexOf(dos.nom) === 0 ? t.slice(dos.nom.length).replace(/^, */, "") : t;
    l = lignes(nom, s, true, w); while (s > 22 && (l.length > 2 || nom.split(" ").some(function (m) { return mes(m, s, true) > w; }))) { s -= 2; l = lignes(nom, s, true, w); }
    l.forEach(function (q) { ecrit(G, y, q, { t: s, g: true }); y += s * 1.15; }); y += 12;
    if (sous) y = bloc(G, y, w, maj(T(sous)), { t: 23 }) + 8; y = bloc(G, y, w, T(x.phrase || ""), { t: 14, pas: 2 }); if (x.pourquoi) bloc(G, y + 6, w, T("Pourquoi : " + x.pourquoi), { t: 12 });
    if (sci) {
      var mx = 520, mw = 260, my = 200, mh = 210, i, j, f1 = 26, gp = (mw - 6 * f1) / 7; chemin([[mx - 10, my], [mx + mw / 2, my - 62], [mx + mw + 10, my]], { ferme: 1, fond: "fonce" }); rect(mx, my - .5, mw, mh, "fonce");
      for (i = 0; i < 2; i++) for (j = 0; j < 6; j++) rect(mx + gp + j * (f1 + gp), my + 26 + i * 94, f1, 60, "creme");
    } else { var m = listeMois(), pm = (D - G) / m.length; m.forEach(function (q, i) { rect(G + i * pm, 424, pm - 5, 8, "creme"); ecrit(G + i * pm, 437, q, { t: m.length > 14 ? 7.5 : 10 }); }); }
    // Le logo est une image à fond blanc : une plaque blanche l'entoure.
    if (P.logo) { var lh = Math.min(30, 170 * P.logo.hauteur / P.logo.largeur), lw = lh * P.logo.largeur / P.logo.hauteur; forme(rvb("blanc") + " rg " + arrondi(G, 36, lw + 20, lh + 16, [5, 5, 5, 5]) + " f"); pg.textes.push(["image", G + 10, 44, lw, lh, P.logo]); }
    else if (P.nomCabinet) ecrit(G, 42, T(P.nomCabinet), { t: 13, g: true });
    ecrit(G, 522, T(P.mentions[0] || P.pied), { t: 12, g: true }); var y2 = 540; if (P.mentions[0]) y2 = bloc(G, y2, D - G - 60, T(P.mentions.slice(1).concat("Mission de présentation", "Édité le " + P.jour).join(" · ")), { t: 10 });
  }
  function pied(i, n, clair) {
    var t = T(dos.nom + " · " + P.pied), c = clair ? "blanc" : "gris", s = 8.5; while (mes(t, s) > D - G - 50 && s > 6) s -= .25;
    if (i) doc.texte(G, 578 + DECAL, t, { taille: s, couleur: c }); doc.texte(D, 578 + DECAL, (i + 1) + " / " + n, { taille: 8.5, couleur: c, align: "droite" });
  }
  function ecran(x) {
    var geant = x.id === "resultat", cote = x.id === "patrimoine" && dos.format !== "SCI", clair = geant && x.total >= 0, w = cote ? 244 : D - G, note = mot(x), tour, hl = 0, leg;
    page(); P.clairs[doc.nbPages() - 1] = clair;
    for (tour = 0; tour < 6; tour++) {
      pg.formes = []; pg.textes = []; S = { b: [], apres: [], clair: clair }; if (clair) rect(0, 0, L, H, "bleu");
      var s = geant ? 42 : 25, t = T(x.titre), l = lignes(t, s, true, w), y = 30;
      while (l.length > (cote ? 4 : geant ? 1 : 2) && s > 17) { s -= 1; l = lignes(t, s, true, w); }
      l.forEach(function (q) { ecrit(G, y, q, { t: s, g: true }); y += s * 1.17; }); y += 6;
      if (x.id === "tableau") y = bloc(G, y, w, T(x.phraseGrandes || "Le tableau complet est en annexe."), { t: 12.5, pas: 1 }); else if (x.phrase) y = bloc(G, y, w, T(x.phrase), { t: 12.5, pas: 1.5 });
      if (x.pourquoi) y = bloc(G, y + 3, w, T("Pourquoi : " + x.pourquoi), { t: 11, c: clair ? "blanc" : "gris", pas: 1 });
      var bas = BAS; if (note) { var tn = point(T(note)), hn = lignes(tn, 10, true, w).length * 12.5; if (cote) definition(G, y + 10, w, tn, { t: 10, c: "gris" }); else { definition(G, BAS - hn, w, tn, { t: 10, c: clair ? "blanc" : "gris" }); bas = BAS - hn - 14; } }
      var z = cote ? { x: G + 270, y: 30, w: D - G - 270, h: BAS - 30 } : { x: G, y: y + 14, w: D - G, h: bas - y - 14 }, zz = { x: z.x, y: z.y, w: z.w, h: z.h - hl };
      (E[x.id] || generique)(x, zz); leg = poseBlocs(zz); S.apres.forEach(function (a) { a(); });
      var besoin = legende(z, leg); if (besoin <= hl) { if (leg.length) legende(z, leg, z.y + z.h - besoin + 8); break; } hl = besoin;
    }
  }
  /* 85. Les décisions : trois cartes au plus. Un texte trop long est repris en entier sur une page de détail. */
  function cartes() {
    var x = ec("decisions"), r = P.reco && P.reco.length ? P.reco.map(function (q) { return { action: q.titre || q.action, quoi: q.texte || q.quoi || "", chiffre: q.montant == null ? q.chiffre : q.montant, date: q.echeance || q.date || "", sens: q.sens || "", pourquoi: q.pourquoi || "" }; }) : ((x && x.cartes) || []).slice().sort(function (a, b) { return (a.rang || 0) - (b.rang || 0); });
    return r.slice(0, 3);
  }
  function decisions(x, l) {
    page(); S = { b: [], apres: [], clair: false }; var y = 30, n = l.length, g = 16, w = (D - G - 2 * g) / 3, h, hb = 82, pd = 14, longs = [];
    ecrit(G, y, T(x.titre || "Vos prochaines décisions"), { t: 25, g: true }); if (x.phrase) ecrit(G, y + 36, T(x.phrase), { t: 12.5 }); y = 108;
    var corps = function (c) { return T(c.quoi || ""); }, plus = function (c) { return c.pourquoi ? T("Pourquoi : " + String(c.pourquoi).replace(/^Pourquoi\s*:\s*/, "")) : ""; }, haut = function (c, s) { return lignes(T(c.action), 14, true, w - 2 * pd).length * 17.5 + 6 + lignes(corps(c), s, false, w - 2 * pd).length * s * 1.3 + (c.pourquoi ? 6 + lignes(plus(c), s, false, w - 2 * pd).length * s * 1.3 : 0); };
    var s = 12.5, mx = function () { return Math.max.apply(null, l.map(function (c) { return haut(c, s); })); }; while (s > 10 && mx() > BAS - y - hb - 62) s -= .5; if (mx() > BAS - y - hb - 62) s = 11;
    h = Math.min(BAS - y, Math.max(310, hb + mx() + 62));
    l.forEach(function (c, i) {
      var xx = G + i * (w + g), yt = y + hb + 14, fin = y + h - 40, co = ["bleu", "fonce", "encre"][i], ch = ok(c.chiffre);
      forme(rvb("blanc") + " rg " + rvb("ligne") + " RG 1 w " + arrondi(xx, y, w, h, [8, 8, 8, 8]) + " B"); forme(rvb(co) + " rg " + arrondi(xx, y, w, hb, [8, 8, 0, 0]) + " f");
      if (ch) { ecrit(xx + pd, y + 12, lignes(T(c.sens || ""), 11, false, w - 2 * pd)[0], { t: 11, c: "blanc" }); var v = 30; while (mes(neg(c.chiffre), v, true) > w - 2 * pd) v--; ecrit(xx + pd, y + 30, neg(c.chiffre), { t: v, g: true, c: "blanc" }); } else ecrit(xx + pd, y + 30, c.sens ? lignes(T(c.sens), 13, true, w - 2 * pd)[0] : "À décider ensemble", { t: c.sens ? 13 : 20, g: true, c: "blanc" });
      yt = bloc(xx + pd, yt, w - 2 * pd, T(c.action), { t: 14, g: true }) + 6; var t = lignes(corps(c), s, false, w - 2 * pd).concat(c.pourquoi ? [""].concat(lignes(plus(c), s, false, w - 2 * pd)) : []), place = Math.floor((fin - yt) / (s * 1.3));
      if (t.length > place) { longs.push(c); t = t.slice(0, place - 1).concat("La suite est page suivante."); } t.forEach(function (q) { if (q) ecrit(xx + pd, yt, q, { t: s, c: "gris" }); yt += q ? s * 1.3 : 6; });
      if (c.date) { icone("calendrier", xx + pd, y + h - 29, 13, "bleu"); var ld = lignes(T(c.date), 11, true, w - 2 * pd - 18), yd = y + h - 29 - (ld.length - 1) * 6; ld.slice(0, 2).forEach(function (q) { yd = ecrit(xx + pd + 18, yd, q, { t: 11, g: true }); }); }
    });
    if (!longs.length) return; var neuve = function () { page(); S = { b: [], apres: [], clair: false }; ecrit(G, 30, "Le détail de vos décisions", { t: 20, g: true }); y = 70; }; neuve();
    longs.forEach(function (c) { var t = lignes(corps(c), 11, false, D - G).concat(c.pourquoi ? lignes(plus(c), 11, false, D - G) : []); if (y > BAS - 60) neuve(); ecrit(G, y, T(c.action), { t: 14, g: true }); y += 20; t.forEach(function (q) { if (y > BAS - 14) neuve(); ecrit(G, y, q, { t: 11 }); y += 15; }); y += 14; });
  }
  /* 90. Annexe : le tableau complet, sur une page, libellés et ordre du modèle. */
  function annexe(x) {
    var R = x.sig || x.tableau, an2 = ANS.filter(function (k) { return R.some(function (l) { return ok(l[k]); }); }), ec2 = an2.length > 1, n = R.length, i; if (!R || !n || !an2.length) return;
    page(); S = { b: [], apres: [], clair: false }; var y = 26, titre = x.sig ? "Soldes intermédiaires de gestion" : dos.format === "SCI" ? "Le tableau complet de la SCI" : "Le tableau complet de vos comptes";
    if (P.logo) { var lh = Math.min(30, 150 * P.logo.hauteur / P.logo.largeur), lw = lh * P.logo.largeur / P.logo.hauteur; pg.textes.push(["image", D - lw, y, lw, lh, P.logo]); } else if (P.nomCabinet) ecrit(D, y + 2, T(P.nomCabinet), { t: 11, g: true, a: "d" });
    ecrit(G, y, titre, { t: 17, g: true }); ecrit(G, y + 22, T(dos.nom + " · En euros. Un montant entre parenthèses est négatif."), { t: 9.5, c: "gris" });
    var y0 = 72, he = 32, hl = Math.min((BAS + 8 - y0 - he) / n, 21), s = Math.min(10.5, hl * .76), cols = an2.length + (ec2 ? 2 : 0), cw = 86, xc = function (j) { return D - 8 - (cols - 1 - j) * cw; }, p = function (v) { return v < 0 ? "(" + ent(v) + ")" : ent(v); };
    an2.forEach(function (k, j) { var d = jour(dos.debut && dos.debut[k]), fi = jour(dos.fin && dos.fin[k]), m = dos.durees && dos.durees[k]; ecrit(xc(j), y0, d && fi ? d : "", { t: 8, a: "d", c: "gris" }); ecrit(xc(j), y0 + 9.5, fi || an(k), { t: 8.5, g: true, a: "d" }); if (m) ecrit(xc(j), y0 + 20, m + NB + "mois", { t: 8, a: "d", c: "gris" }); });
    if (ec2) { ecrit(xc(cols - 2), y0 + 9.5, "Écarts", { t: 8.5, g: true, a: "d" }); ecrit(xc(cols - 1), y0 + 9.5, "%", { t: 8.5, g: true, a: "d" }); }
    for (i = 0; i < n; i++) {
      var l = R[i], yy = y0 + he + i * hl, solde = x.sig ? l.solde : i === 0 || l.signe === "=", a = l[an2[0]], b = l[an2[1]], yt = yy + (hl - s * 1.2) / 2, sig = String(l.signe || "").replace(/[-−]/, "–").replace("=", "");
      if (solde) rect(G, yy + .4, D - G, hl - .8, "total"); if (!solde) ecrit(G + 8, yt, sig, { t: s }); ecrit(G + (solde ? 8 : 20), yt, T(l.libelle), { t: s, g: solde });
      an2.forEach(function (k, j) { if (ok(l[k])) ecrit(xc(j), yt, p(l[k]), { t: s, g: solde, a: "d" }); });
      // Écart et pourcentage du modèle : N moins N-1, puis l'écart divisé par N-1, vide si N-1 est nul.
      if (ec2 && ok(a) && ok(b)) { ecrit(xc(cols - 2), yt, p(a - b), { t: s, g: solde, a: "d" }); if (b) { var v = (a - b) / Math.abs(b) * 100; ecrit(xc(cols - 1), yt, (v < 0 ? "(" : "") + Math.abs(v).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+,)/g, NB) + (v < 0 ? ")" : ""), { t: s, a: "d" }); } }
    }
  }

  /* 95. Le document */
  // Logo : celui de pdf.js ({ largeur, hauteur, jpeg }) ou une image JPEG en « data: ». Tout autre format est ignoré.
  function logoJpeg(l) {
    if (!l) return null; if (l.jpeg && l.largeur) return l; var m = /^data:image\/jpe?g;base64,(.+)$/.exec(String(l)); if (!m) return null;
    var o = atob(m[1]), i = 2; while (i < o.length - 9) { var c = o.charCodeAt(i + 1); if (o.charCodeAt(i) !== 255) return null; if (c >= 192 && c <= 195) return { jpeg: m[1], hauteur: o.charCodeAt(i + 5) * 256 + o.charCodeAt(i + 6), largeur: o.charCodeAt(i + 7) * 256 + o.charCodeAt(i + 8) }; i += 2 + o.charCodeAt(i + 2) * 256 + o.charCodeAt(i + 3); }
    return null;
  }
  // Bascule les pages en paysage : même longueur, donc les positions du fichier ne bougent pas.
  function paysage(o) { var a = "/MediaBox [0 0 595 842]", b = "/MediaBox [0 0 842 595]", i, j; for (i = 0; i < o.length - a.length; i++) { if (o[i] !== 47 || o[i + 1] !== 77) continue; for (j = 0; j < a.length && o[i + j] === a.charCodeAt(j); j++); if (j === a.length) for (j = 0; j < b.length; j++) o[i + j] = b.charCodeAt(j); } return o; }
  function listeTiers(d) {
    var l = [], vu = {}, prend = function (q, m) { if (q && q.nom && q.nom.length > 2 && !vu[q.nom] && !/^(votre|vos) /i.test(q.nom)) { vu[q.nom] = 1; l.push({ nom: q.nom, mot: m }); } };
    Object.keys(d.annees || {}).forEach(function (k) { var v = d.annees[k] || {}, m = v.marge || {}; v = v.ventes || {}; prend(v.premierClient, "votre premier client"); (v.clients || []).forEach(function (q) { prend(q, "un client"); }); prend(m.premierFournisseur, "votre premier fournisseur"); (m.fournisseurs || []).forEach(function (q) { prend(q, "un fournisseur"); }); });
    return l.sort(function (a, b) { return b.nom.length - a.nom.length; });
  }
  function faire(donnees, options) {
    var o = options || {}, M = window.MiniPdf, j = o.date ? new Date(o.date) : new Date(), cab = o.cabinet || donnees.cabinet || {}, mode = typeof document !== "undefined" && document.documentElement && document.documentElement.classList.contains("categorie-cabinet");
    C = mode ? CABINET : SITE; dos = donnees; nommer = o.nommerTiers === true; tiers = listeTiers(donnees); ANS = (donnees.exercices || Object.keys(donnees.annees || {}).sort().reverse()).slice(0, 3);
    var mentions = o.mentions == null ? [donnees.mention || "Projet de comptes, non approuvés"] : [].concat(o.mentions).filter(function (m) { return m && !/^Mission de présentation$/i.test(m); });
    P = { largeur: M.largeur, logo: logoJpeg(cab.logo) || (M.logoCabinet ? M.logoCabinet() : null), nomCabinet: cab.nom || "", mentions: mentions, jour: deux(j.getDate()) + "/" + deux(j.getMonth() + 1) + "/" + j.getFullYear(), reco: o.recommandations, clairs: {} };
    P.pied = mentions.concat("Mission de présentation", "Édité le " + P.jour).join(" · "); doc = M.creer(); doc.paysage = true; pg = null;
    try {
      var l = cartes(), fait = false;
      donnees.ecrans.forEach(function (x) { if (x.id === "couverture") { couverture(x); P.clairs[doc.nbPages() - 1] = true; } else if (x.id === "decisions") { if (l.length) { decisions(x, l); fait = true; } } else ecran(x); });
      if (l.length && !fait) decisions({}, l);
      var t = ec("tableau"); if (o.annexeSig !== false && t && (t.sig || t.tableau)) annexe(t);
      if (pg) vide(); var n = doc.nbPages(), i; for (i = 0; i < n; i++) { doc.allerPage(i); pied(i, n, P.clairs[i]); }
      var d = doc, brut = d.octets, nom = M.nomFichier("Présentation des comptes " + donnees.nom + " " + an(ANS[0])) + ".pdf", fini = null;
      d.octets = function () { return fini || (fini = paysage(brut.call(d))); };
      return { nom: nom, doc: d, pages: n, octets: d.octets, blob: typeof Blob === "undefined" ? null : new Blob([d.octets()], { type: "application/pdf" }), telecharger: function (autre) { d.telecharger(autre || nom); } };
    } finally { doc = pg = S = dos = null; }
  }
  window.PdfPresentation = { faire: faire };
})();
