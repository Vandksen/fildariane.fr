// Dessin du « Tableau de flux de trésorerie » : le chemin en colonnes et la page A4 du client.
//
// Un seul tracé pour l'écran (SVG) et le PDF (pdf.js) : les mêmes appels, rectangle, cadre, trait, texte et icone. Les montants,
// les noms et les icônes viennent des étapes du moteur (r.etapes, tresorerie-moteur.js) ; rien n'est calculé ici.
// Deux couleurs, « genere » et « consomme » (moteur, T.sens), et jamais la couleur seule : le mot, une flèche, et la barre rayée de
// ce qui a consommé. Colonnes de solde, numéros et icônes en encre. Les niveaux entre le départ et l'arrivée ne sont pas des soldes de banque : la légende le dit.
//
//   GraphiqueTresorerie.pose(element, r)               dessine le graphique dans la page, à la largeur de l'élément
//   GraphiqueTresorerie.echelle(r)                     échelle commune des petites barres du détail
//   GraphiqueTresorerie.pageClient(doc, r, { nom, mot }) écrit la page du client ; rend { fin, haut, pas }
//   GraphiqueTresorerie.deuxLignes(texte)              le mot du cabinet, limité à deux lignes de la page
(function () {
  "use strict";
  var SOLDE = "portefeuille", GAUCHE = 48, LARGE = 499;
  function traces() { return window.MiniOutils.TRACES; }
  function nombre(c, d) { return (Math.abs(c) / 100).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/[\u202f ]/g, "\u00a0"); }
  function euros(c) { return (c < 0 ? "−" : "") + nombre(c, 2) + "\u00a0€"; }
  function signe(c) { return (c > 0 ? "+" : "") + euros(c); }
  function court(c, avecSigne) { var n = nombre(c, 0); return (n === "0" ? "" : c < 0 ? "−" : avecSigne ? "+" : "") + n; }   // euros entiers, sous les colonnes

  // ---------- Toiles : écran, PDF, et une toile muette pour mesurer ----------
  function toileSvg(police) {
    var o = [], c = document.createElement("canvas").getContext("2d"), t = function (x) { return String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }, n = function (x) { return Math.round(x * 100) / 100; };
    return {
      // Chiffres mesurés à la largeur du zéro : la page les affiche tous de même largeur (tabular-nums).
      largeur: function (x, taille, gras) { c.font = (gras ? "700 " : "400 ") + taille + "px " + police; return c.measureText(String(x).replace(/\d/g, "0")).width; },
      rectangle: function (x, y, l, h, nom) { o.push('<rect x="' + n(x) + '" y="' + n(y) + '" width="' + n(l) + '" height="' + n(h) + '" class="f-' + nom + '"/>'); },
      cadre: function (x, y, l, h, nom, ep) { o.push('<rect x="' + n(x) + '" y="' + n(y) + '" width="' + n(l) + '" height="' + n(h) + '" fill="none" stroke-width="' + ep + '" class="t-' + nom + '"/>'); },
      trait: function (x1, y1, x2, y2, nom, ep) { o.push('<line x1="' + n(x1) + '" y1="' + n(y1) + '" x2="' + n(x2) + '" y2="' + n(y2) + '" stroke-width="' + (ep || 0.6) + '" class="t-' + (nom || "trait") + '"/>'); },
      texte: function (x, y, x2, k) { k = k || {}; o.push('<text x="' + n(x) + '" y="' + n(y) + '" font-size="' + (k.taille || 10) + '"' + (k.gras ? ' font-weight="700"' : "") + (k.align === "droite" ? ' text-anchor="end"' : "") + ' class="f-' + (k.couleur || "encre") + '">' + t(x2) + "</text>"); },
      icone: function (x, y, cote, nom, couleur) { o.push('<path transform="translate(' + n(x) + " " + n(y) + ") scale(" + cote / 256 + ')" d="' + traces()[nom] + '" class="f-' + (couleur || "encre") + '"/>'); },
      svg: function (l, h) { return '<svg viewBox="0 0 ' + n(l) + " " + n(h) + '" aria-hidden="true" focusable="false">' + o.join("") + "</svg>"; }
    };
  }
  function toilePdf(doc) {
    var P = window.MiniPdf, m = function (c) { return c === "papier" ? "blanc" : c || "encre"; };
    return {
      largeur: function (t, taille, gras) { return P.largeur(String(t), taille, !!gras); },
      rectangle: function (x, y, l, h, nom) { doc.rectangle(x, y, l, h, m(nom)); },
      cadre: function (x, y, l, h, nom, ep) { doc.cadre(x, y, l, h, m(nom), ep); },
      trait: function (x1, y1, x2, y2, nom, ep) { doc.trait(x1, y1, x2, y2, nom ? m(nom) : "trait", ep || 0.6); },
      texte: function (x, y, t, k) { doc.texte(x, y, t, Object.assign({}, k, { couleur: m((k || {}).couleur) })); },
      icone: function (x, y, cote, nom, couleur) { doc.icone(x, y, cote, traces()[nom], m(couleur)); }
    };
  }
  function toileMuette(d) { var f = function () {}; return { largeur: d.largeur, rectangle: f, cadre: f, trait: f, texte: f, icone: f }; }

  // ---------- Tracés communs ----------
  function centre(d, x, y, t, k) { d.texte(x - d.largeur(t, k.taille, k.gras) / 2, y, t, k); }
  function coupe(d, t, max, taille, gras) {
    var l = [], c = "";
    t.split(" ").forEach(function (m) { var n = c ? c + " " + m : m; if (c && d.largeur(n, taille, gras) > max) { l.push(c); c = m; } else c = n; });
    l.push(c); return l;
  }
  function paragraphe(d, x, y, max, t, k) { coupe(d, t, max, k.taille, k.gras).forEach(function (l) { d.texte(x, y, l, k); y += k.taille * 1.4; }); return y; }
  // A généré : barre pleine. A consommé : cadre rayé, en travers de la barre.
  function barre(d, x, y, l, h, moins, debout) {
    if (!moins) return d.rectangle(x, y, l, h, "genere");
    if (l < 3 || h < 3) return d.cadre(x, y, l, h, "consomme", 0.8);
    d.cadre(x, y, l, h, "consomme", 1);
    for (var k = 4; k < (debout ? h : l) - 1; k += 4) if (debout) d.trait(x, y + k, x + l, y + k, "consomme", 0.5); else d.trait(x + k, y, x + k, y + h, "consomme", 0.5);
  }
  function couleur(v) { return v ? window.MoteurTresorerie.sens(v) : "encre"; }
  function mot(v) { return window.MoteurTresorerie.SENS[window.MoteurTresorerie.sens(v)]; }
  // Flèche centrée en x, haute de t, posée sur la ligne y : vers le haut, a généré ; vers le bas, a consommé.
  function fleche(d, x, y, t, v) { if (v) for (var n = 15, i = 0; i < n; i++) d.rectangle(x - t * (i + 1) / n / 1.6, v > 0 ? y - t + i * t / n : y - (i + 1) * t / n, 2 * t * (i + 1) / n / 1.6, t / n + 0.03, couleur(v)); }
  // Flèche et mot, calés à droite sur x.
  function sensADroite(d, x, y, v, taille) { d.texte(x, y, mot(v), { taille: taille, align: "droite", couleur: v ? couleur(v) : "gris" }); fleche(d, x - d.largeur(mot(v), taille) - taille * 0.6, y, taille * 0.68, v); }
  function numero(d, x, y, n, t) { d.rectangle(x, y, t, t, "encre"); centre(d, x + t / 2, y + t * 0.75, String(n), { taille: t * 0.68, gras: true, couleur: "papier" }); }
  // Barre coupée : deux traits, et le fond entre les deux.
  function entaille(d, x, y, l, h, debout) {
    if (debout) { d.rectangle(x - 2, y - 3, l + 4, 6, "papier"); d.trait(x - 3, y - 1, x + l + 3, y - 5, "encre", 1); d.trait(x - 3, y + 5, x + l + 3, y + 1, "encre", 1); }
    else { d.rectangle(x - 3, y - 2, 6, h + 4, "papier"); d.trait(x - 5, y + h + 2, x - 1, y - 2, "encre", 1); d.trait(x + 1, y + h + 2, x + 5, y - 2, "encre", 1); }
  }

  // ---------- Le chemin ----------
  // Un solde très élevé écrase les étapes : l'échelle part alors plus haut, et les colonnes de solde sont coupées.
  function niveaux(r) {
    var n = r.etapes.map(function (e) { return e.a; }).concat(r.sansAN ? 0 : r.tresorerie.ouverture), bas = Math.min.apply(0, n), haut = Math.max.apply(0, n), coupee = !r.sansAN && bas > 0 && haut - bas < 0.25 * haut;
    var min = coupee ? bas - 0.4 * (haut - bas || 100) : Math.min(0, bas), max = coupee ? haut : Math.max(0, haut);
    return { min: min, max: max === min ? min + 100 : max, coupee: coupee, sousZero: min < 0 && !r.sansAN };
  }
  // Petites barres du détail, toutes à la même échelle, de part et d'autre d'un même axe ; un montant écrasant est coupé.
  function echelle(r) {
    var l = [];
    r.etapes.forEach(function (e) { if (e.seul) l.push(e.montant); else e.postes.forEach(function (p) { l.push(p.montant); }); });
    var a = l.map(Math.abs).sort(function (x, y) { return y - x; }), plafond = a[0] || 1, coupee = false;
    for (var i = 0; i < Math.min(3, a.length - 1); i++) if (a[i] > 6 * a[i + 1] && a[i + 1] > 0) { plafond = a[i + 1] * 1.5; coupee = true; break; }
    return { plafond: plafond, coupee: coupee };
  }
  function legende(r, sansPetites) {   // sansPetites : téléphone, où le détail n'a pas de barres
    var n = niveaux(r);
    return [r.sansAN ? "Étapes rangées par nature, pas par date. Le solde de départ n'est pas connu : le graphique part d'une ligne de repère." : "Étapes rangées par nature, pas par date : les niveaux intermédiaires ne sont pas des soldes de banque.",
      n.sousZero ? "Fond teinté : sous zéro." : "", n.coupee || !sansPetites && echelle(r).coupee ? "Barre coupée (//) : sa longueur réelle dépasse l'échelle." : ""].filter(Boolean).join(" ");
  }
  function chemin(d, X, y, L, r, pdf, H) {
    var n = niveaux(r), T0 = r.tresorerie, fin = X + L, ecart = function (v) { return (v - n.min) / (n.max - n.min); };
    var cols = (r.sansAN ? [] : [{ solde: true, nom: "Départ", v: T0.ouverture, a: T0.ouverture }]).concat(r.etapes, [{ solde: true, nom: r.sansAN ? "Variation" : "Arrivée", v: r.sansAN ? T0.variation : T0.cloture }]).map(function (c) {
      return Object.assign({}, c, { icone: c.solde ? SOLDE : c.icone, texte: c.solde ? court(c.v, r.sansAN) : court(c.montant, true) });
    });
    // Largeur de chaque colonne : son mot le plus long, ou son montant. Si le tout ne tient pas à l'écran, le chemin se couche.
    var T, larges, somme, debout = pdf || L >= 480, M = function (t) { return pdf ? 8 : t - 1.5; };
    if (debout) for (T = pdf ? 9.5 : 13; ; T -= 0.5) {
      larges = cols.map(function (c) { return 6 + Math.max(d.largeur(c.texte, T, true), c.solde ? 0 : d.largeur(mot(c.montant).replace(/^a /, ""), M(T)), c.solde ? 0 : 2 * T + 11, c.court ? d.largeur(c.court, T - 1) : 0, Math.max.apply(0, c.nom.split(" ").map(function (m) { return d.largeur(m, T - 1, c.solde); }))); });
      somme = larges.reduce(function (a, b) { return a + b; }, 0);
      if (somme <= L || T <= (pdf ? 9 : 10.5)) break;
    }
    if (debout && somme > L && !pdf) debout = false;
    return debout ? enColonnes(d, X, y, L, r, pdf, H, n, cols, T, M(T), larges, somme, ecart) : enLignes(d, X, y, L, r, n, cols, ecart, fin);
  }
  function enColonnes(d, X, y, L, r, pdf, H, n, cols, T, tm, larges, somme, ecart) {
    var bas = y + T * 2 + tm + 4 + H, Y = function (v) { return bas - H * ecart(v); }, zero = n.coupee ? bas : Y(0), plus = (L - somme) / cols.length, B = Math.min(44, Math.min.apply(0, larges) + plus - 10);
    var pied = cols.some(function (c) { return c.solde && c.v < 0; }) ? T + 9 : pdf ? 4 : 8, x = X, lignes = 0;
    if (n.sousZero) d.rectangle(X, zero, L, bas - zero + pied, "fond");
    d.trait(X, zero, X + L, zero, "encre", 1);
    cols.forEach(function (c, i) {
      var l = larges[i] + plus, m = x + l / 2, g = m - B / 2, base;
      if (i < cols.length - 1) d.trait(g + B, Y(c.a), x + l + (larges[i + 1] + plus - B) / 2, Y(c.a), "gris", 0.8);
      if (c.solde) {
        d.rectangle(g, Math.min(Y(c.v), zero), B, Math.max(1.5, Math.abs(Y(c.v) - zero)), "encre");
        if (n.coupee) entaille(d, g, bas - H * 0.13, B, 0, true);
        base = c.v < 0 ? Y(c.v) + T + 3 : Y(c.v) - 5;
      } else {
        var a = Y(c.de), b = Y(c.a), moins = c.montant < 0;
        barre(d, g, Math.min(a, b), B, Math.max(1.5, Math.abs(a - b)), moins, true);
        fleche(d, m, (moins ? a : b) - 3, 5, c.montant);   // toujours au-dessus de la colonne
        base = (moins ? a : b) - 11;
      }
      // Le montant traverse la ligne de zéro : le fond passe devant elle.
      var lt = d.largeur(c.texte, T, true);
      if (zero > base - T && zero < base + 3) {
        d.rectangle(m - lt / 2 - 1, base - T + 1, lt + 2, Math.min(T + 1, zero - base + T - 1), "papier");
        if (base + 2 > zero) d.rectangle(m - lt / 2 - 1, zero, lt + 2, base + 2 - zero, n.sousZero ? "fond" : "papier");
      }
      if (n.sousZero && !c.solde && base - T > zero) d.rectangle(m - lt / 2 - 1, base - T + 1, lt + 2, T + 1, "papier");   // le texte de couleur garde son contraste
      centre(d, m, base, c.texte, { taille: T, gras: true, couleur: c.solde ? "encre" : couleur(c.montant) });
      if (!c.solde) {
        var tx = mot(c.montant).replace(/^a /, ""), lx = d.largeur(tx, tm), bx = base - T;
        if (bx - tm < zero + 2 && bx + 2 > zero - 1 || n.sousZero && bx > zero) d.rectangle(m - lx / 2 - 1, bx - tm + 1, lx + 2, tm + 1, "papier");
        centre(d, m, bx, tx, { taille: tm, couleur: c.montant ? couleur(c.montant) : "gris" });
      }
      var yy = bas + pied + 5, q = T + 3;
      if (c.solde) d.icone(m - q / 2, yy, q, c.icone); else { numero(d, m - q - 2, yy, c.numero, q); d.icone(m + 2, yy, q, c.icone); }
      var nom = coupe(d, c.nom, l - 3, T - 1, c.solde);
      nom.forEach(function (t, k) { centre(d, m, yy + q + T + k * T * 1.1, t, { taille: T - 1, gras: c.solde }); });
      lignes = Math.max(lignes, nom.length); x += l;
    });
    return bas + pied + 8 + T + T * 1.1 * lignes + (pdf ? 8 : 6);
  }
  // Téléphone : une ligne par marche, montant en entier.
  function enLignes(d, X, y, L, r, n, cols, ecart, fin) {
    var A = function (v) { return X + L * ecart(v); }, R = 62, D = 46, zero = n.coupee ? X : A(0);
    cols.forEach(function (c, i) {
      var yb = y + 36, montant = c.solde ? (r.sansAN ? signe : euros)(c.v) : signe(c.montant), t = 14, nom = c.solde ? r.sansAN ? "Variation" : "Trésorerie " + (i ? "à l'arrivée" : "au départ") : c.nom;
      while (t > 9 && d.largeur(nom, t, c.solde) + d.largeur(montant, 14, true) + D > L - 6) t -= 0.5;
      if (!c.solde) numero(d, X, y + 2, c.numero, 17);
      d.icone(X + 22, y + 1, 19, c.icone);
      d.texte(X + D, y + 15, nom, { taille: t, gras: c.solde }); d.texte(fin, y + 15, montant, { taille: 14, gras: true, align: "droite", couleur: c.solde ? "encre" : couleur(c.montant) });
      if (!c.solde) sensADroite(d, fin, y + 30, c.montant, 12.5);
      if (n.sousZero) d.rectangle(X, yb - 2, zero - X, 18, "fond");
      if (!n.coupee) d.trait(zero, yb - 2, zero, yb + 16, "encre", 1);
      if (c.solde) { d.rectangle(Math.min(zero, A(c.v)), yb, Math.max(1.5, Math.abs(A(c.v) - zero)), 14, "encre"); if (n.coupee) entaille(d, X + L * 0.1, yb, 0, 14); }
      else barre(d, Math.min(A(c.de), A(c.a), fin - 1.5), yb, Math.max(1.5, Math.abs(A(c.a) - A(c.de))), 14, c.montant < 0);
      if (i < cols.length - 1) { var v = Math.min(fin - 0.5, A(c.a)); d.trait(v, yb + 14, v, yb + 19, "gris", 0.8); d.trait(v, y + R + 32, v, y + R + 36, "gris", 0.8); }
      y += R;
    });
    return y;
  }
  function pose(z, r) {
    var l = z.clientWidth; if (!l) return;
    var d = toileSvg(getComputedStyle(z).fontFamily), h = chemin(d, 0, 0, l, r, false, 210);
    z.innerHTML = d.svg(l, h);
  }

  // ---------- Page A4 du client ----------
  // Légende et bilan sur une ligne : ce qui a été généré, ce qui a été consommé, la variation nette.
  function bilan(d, X, y, L, r) {
    var l = [["A généré", r.bilan.genere, 1], ["A consommé", r.bilan.consomme, -1], ["Variation nette", r.tresorerie.variation, 0]], T = 9.5;
    var large = function () { return l.reduce(function (t, c) { return t + (c[2] ? 26 : 9) + d.largeur(c[0], T) + 4 + d.largeur(signe(c[1]), T, true); }, 0); };
    while (large() > L - 16 && T > 8) T -= 0.5;
    var jeu = Math.min(26, (L - large()) / 2), x = X;
    l.forEach(function (c) {
      if (c[2]) { barre(d, x, y - 7, 14, 7, c[2] < 0); fleche(d, x + 20, y, 6, c[2]); x += 26; } else { d.texte(x, y, "=", { taille: T }); x += 9; }
      d.texte(x, y, c[0], { taille: T, couleur: c[2] ? couleur(c[2]) : "encre" }); x += d.largeur(c[0], T) + 4;
      d.texte(x, y, signe(c[1]), { taille: T, gras: true, couleur: couleur(c[1]) }); x += d.largeur(signe(c[1]), T, true) + jeu;
    });
    return y + 11;
  }
  // Le détail : une ligne par étape, ses postes dessous, une petite barre par montant.
  function detail(d, X, y, L, r, m) {
    var pas = m.pas, fin = X + L, t1 = 9.5, t2 = 8.5, ret = 33, lm = 0, e = echelle(r);
    r.etapes.forEach(function (f) { lm = Math.max(lm, d.largeur(signe(f.montant), t1, true)); f.postes.forEach(function (p) { lm = Math.max(lm, d.largeur(signe(p.montant), t2)); }); });
    var ls = d.largeur(mot(-1), 8) + 18, demi = 45, axe = fin - lm - ls - 6 - demi, u = demi / e.plafond, lt = axe - demi - X - ret - 8;   // a consommé à gauche de l'axe, a généré à droite
    var petite = function (v, yy) {
      var l = Math.max(1.5, Math.min(e.plafond, Math.abs(v)) * u), g = v < 0 ? axe - l : axe; if (!v) return;
      barre(d, g, yy - 6, l, 6, v < 0); if (Math.abs(v) > e.plafond) entaille(d, v < 0 ? g + l * 0.25 : g + l * 0.75, yy - 6, 0, 6);
    };
    d.texte(axe - 4, y + 5, "Consommé", { taille: 8, align: "droite", couleur: "consomme" }); d.texte(axe + 4, y + 5, "Généré", { taille: 8, couleur: "genere" }); y += 9;
    var montant = function (v, yy, taille, gras) { d.texte(fin, yy, signe(v), { taille: taille, gras: gras, align: "droite", couleur: couleur(v) }); sensADroite(d, fin - lm - 5, yy, v, 8); };
    // Une dotation ne se lit pas comme un encaissement : la phrase reste, même quand la page se resserre.
    var aide = function (p) { if (p.aide) coupe(d, p.aide, lt, 8).forEach(function (t) { y += 9.5; d.texte(X + ret, y, t, { taille: 8, couleur: "gris" }); }); };
    r.etapes.forEach(function (f) {
      d.trait(X, y, fin, y); y += t1 * 1.35;
      numero(d, X, y - 9.1, f.numero, 12); d.icone(X + 16, y - 9.6, 13, f.icone);
      d.texte(X + ret, y, f.nom, { taille: t1, gras: true }); montant(f.montant, y, t1, true);
      if (f.seul) {
        petite(f.montant, y); d.trait(axe, y - 8, axe, y + 2, "gris", 0.6);
        var ln = d.largeur(f.nom, t1, true) + 8;
        if (d.largeur(f.explication, 8) + ln <= lt) d.texte(X + ret + ln, y, f.explication, { taille: 8, couleur: "gris" });
        else if (!m.sansAide) coupe(d, f.explication.charAt(0).toUpperCase() + f.explication.slice(1), lt, 8).forEach(function (t) { y += 9.5; d.texte(X + ret, y, t, { taille: 8, couleur: "gris" }); });
        if (f.postes.length) aide(f.postes[0]);
        y += pas * 0.42; return;
      }
      y += pas * 0.42; var y1 = y;
      f.postes.forEach(function (p) {
        y += pas - 2.5; var yy = y;
        var tp = d.largeur(p.libelle, t2) > lt && d.largeur(p.libelle, 8) <= lt ? 8 : t2;   // un libellé à peine trop long ne laisse pas un mot seul
        coupe(d, p.libelle, lt, tp).forEach(function (t, j) { if (j) y += t2 * 1.2; d.texte(X + ret, y, t, { taille: tp }); });
        petite(p.montant, yy); montant(p.montant, yy, t2); aide(p); y += 2.5;
      });
      d.trait(axe, y1 + 1, axe, y, "gris", 0.6); y += 1;
    });
    d.trait(X, y, fin, y);
    return y + 11;
  }
  // Nom du dossier : à la ligne s'il est long, un mot plus large que la page est coupé. Rend la hauteur de sa dernière ligne.
  function nomDossier(d, x, y, nom, petit) {
    var c = petit ? 9.5 : 11;
    coupe(d, nom, LARGE, c, true).forEach(function (l, i) {
      do { var n = l.length; while (n > 1 && d.largeur(l.slice(0, n), c, true) > LARGE) n--; if (i++) y += c * 1.23; d.texte(x, y, l.slice(0, n), { taille: c, gras: true }); l = l.slice(n); } while (l);
    });
    return y;
  }
  function ecrit(d, r, o, haut, H, m) {
    var y = haut, G = GAUCHE, D = G + LARGE, ensemble = m.serre && o.nom && d.largeur(o.nom, 11, true) < 230;   // nom du dossier et titre sur une ligne
    if (o.nom) y = nomDossier(d, G, y, o.nom, m.deux);
    if (o.nom && !ensemble) y += 17;
    d.texte(ensemble ? D : G, y, "Le résultat n'est pas l'argent en banque.", { taille: 11.5, gras: true, couleur: "bleu", align: ensemble ? "droite" : "" }); y += 14;
    y = paragraphe(d, G, y, LARGE, window.MoteurTresorerie.ouverture(r), { taille: 9.5 });
    y = bilan(d, G, y + 3, LARGE, r);
    y = paragraphe(d, G, y, LARGE, legende(r), { taille: 8, couleur: "gris" }) - 4;
    y = chemin(d, G, y, LARGE, r, true, H);
    y = detail(d, G, y, LARGE, r, m) + 7;
    if (r.phrases.length) {
      d.texte(G, y, r.phrases.length > 1 ? "Les postes les plus lourds" : "Le poste le plus lourd", { taille: 10, gras: true }); y += 12.5;
      r.phrases.slice(0, m.deux ? 2 : 3).forEach(function (p, i) { d.texte(G, y, String(i + 1), { taille: m.taille, gras: true, couleur: "bleu" }); y = paragraphe(d, G + 12, y, LARGE - 12, p.texte + (p.suite ? " " + p.suite : ""), { taille: m.taille }) + 1; });
    }
    if (o.mot.length) {
      var h = 21 + o.mot.length * 12; y -= 2;
      d.rectangle(G, y, LARGE, h, "fond"); d.texte(G + 10, y + 12, "Le mot de votre cabinet", { taille: 9, gras: true });
      o.mot.forEach(function (t, i) { d.texte(G + 10, y + 24 + i * 12, t, { taille: 9 }); }); y += h + 11;
    }
    d.trait(G, y - 4, D, y - 4); y += 6;
    return paragraphe(d, G, y, LARGE, window.MoteurTresorerie.definitionClient(r.vmp) + " Ce n'est pas le tableau de financement du plan comptable général.", { taille: 8, couleur: "gris" }) - 8 * 1.4;   // dernière ligne écrite
  }
  // Le graphique prend la place que laisse le texte ; les lignes se resserrent d'abord. Une seule page dans tous les cas.
  function pageClient(doc, r, o) {
    var d = toilePdf(doc), cabinet = document.documentElement.classList.contains("categorie-cabinet"), haut = doc.debutCorps + 18, FIN = cabinet ? 798 : 784, m, H;
    var reglages = [{ pas: 12.4, taille: 9 }, { pas: 11.4, taille: 8.5 }, { pas: 10.4, taille: 8.5 }, { pas: 10, taille: 8 }, { pas: 9.4, taille: 8, serre: true }, { pas: 9.4, taille: 8, serre: true, sansAide: true, mini: 45 }, { pas: 9, taille: 8, serre: true, sansAide: true, deux: true }];   // deux : deux phrases au lieu de trois, si le nom du dossier prend trois lignes
    o = { nom: o.nom || "", mot: deuxLignes(o.mot).lignes };
    for (var i = 0; i < reglages.length; i++) { m = reglages[i]; H = FIN - ecrit(toileMuette(d), r, o, haut, 0, m); if (H >= (m.mini || (i > 2 ? 70 : 105))) break; }
    H = Math.max(40, Math.min(165, H));
    return { fin: ecrit(d, r, o, haut, H, m), haut: H, pas: m.pas };
  }
  // ---------- Page A4 de la plaquette ----------
  // Le tableau en trois flux (T.plaquette), une page dans tous les cas. o : { nom, n, avant, masque }.
  function pagePlaquette(doc, o) {
    var T = window.MoteurTresorerie, d = toilePdf(doc), G = GAUCHE, D = G + LARGE, L = T.lignesPlaquette(o.n, o.avant, o.masque), notes = T.notesPlaquette(o.n, o.avant), BANDE = 27, COL = 80;
    var y = doc.debutCorps + 18, FIN = document.documentElement.classList.contains("categorie-cabinet") ? 798 : 784, xs = G + BANDE + 9, xl = xs + 21, dn = o.avant ? D - COL : D, max = dn - COL - xl + 14, t = 9;
    var titre = function (l) { return l.nom + (l.renvoi ? " (" + l.renvoi + ")" : ""); };
    if (o.nom) y = nomDossier(d, G, y, o.nom) + 16;
    d.texte(G, y, "État exprimé en euros", { taille: 9, couleur: "gris" });
    d.texte(dn, y, T.dateColonne(o.n), { taille: 9, gras: true, align: "droite" }); if (o.avant) d.texte(D, y, T.dateColonne(o.avant), { taille: 9, gras: true, align: "droite" });
    y += 7; d.trait(G, y, D, y, "encre", 1);
    // Hauteur d'une ligne : la place restante, une fois les notes posées ; plus serrée si le tableau est long.
    L.forEach(function (x) { x.mots = coupe(d, titre(x.n), x.n.lettre ? max - 18 : max, t); });
    var haut = notes.reduce(function (h, n) { return h + coupe(d, n, LARGE, 8).length * 11; }, 14), plus = L.reduce(function (h, x) { return h + (x.mots.length - 1) * 11; }, 0), pas = Math.min(19.5, (FIN - y - haut - plus - 30) / L.length);
    for (var i = 0; i < L.length; i++) {
      var g = L[i].n.groupe, debut = y;
      do {
        var l = L[i].n, h = pas + (L[i].mots.length - 1) * 11, b = y + pas / 2 + 3.2, s = { taille: t, gras: l.total }, m = function (z, x) { if (z) d.texte(z.arrondi < 0 ? x : x - 3, b, T.entier(z), { taille: t, gras: l.total, align: "droite" }); };
        if (l.total) d.rectangle(g ? G + BANDE : G, y, g ? LARGE - BANDE : LARGE, h, "fond");
        if (l.signe) d.texte(xs, b, l.signe, { taille: t, couleur: "gris" });
        L[i].mots.forEach(function (u, k) { d.texte(l.signe || g && !l.total ? xl : g ? xs : G + 8, b + k * 11, u, s); });
        if (l.lettre) d.texte(dn - COL + 8, b, "(" + l.lettre + ")", { taille: t, couleur: "gris", align: "droite" });
        m(l, dn - 4); m(L[i].avant, D - 4); y += h;
        d.trait(g ? G + BANDE : G, y, D, y, l.total ? "encre" : "trait", 0.6);
      } while (g && L[i + 1] && L[i + 1].n.groupe === g && ++i);
      if (g) {   // titre du groupe, debout dans la bande de gauche
        d.rectangle(G, debut, BANDE, y - debut, "fond"); d.trait(G, y, G + BANDE, y, "encre", 0.6);
        T.GROUPES[g].split(/ (?=d)/).forEach(function (u, k) { doc.texte(G + 11 + k * 10.5, (debut + y + d.largeur(u, 8, true)) / 2, u, { taille: 8, gras: true, debout: true, couleur: "encre" }); });
      }
      if (i < L.length - 1) y += 5;
    }
    y += 14;
    notes.forEach(function (n) { y = paragraphe(d, G, y, LARGE, n, { taille: 8, couleur: "gris" }); });
    return { fin: y - 11, pas: pas };
  }
  // Le mot du cabinet, coupé comme il sera imprimé. « texte » : ce qui tient en deux lignes.
  function deuxLignes(t) {
    var d = { largeur: function (x, taille, gras) { return window.MiniPdf.largeur(x, taille, !!gras); } }, net = String(t || "").slice(0, 600).replace(/\s+/g, " ").trim(), garde = net, l;
    var lignes = function (x) { return [].concat.apply([], coupe(d, x, LARGE - 20, 9).map(function (y) { var o = []; while (d.largeur(y, 9) > LARGE - 20) { var n = y.length; while (d.largeur(y.slice(0, n), 9) > LARGE - 20) n--; o.push(y.slice(0, n)); y = y.slice(n); } return o.concat(y); })); };
    while ((l = lignes(garde)).length > 2) garde = garde.slice(0, -1).trim();
    return { lignes: garde ? l : [], texte: garde, coupe: garde !== net };
  }

  window.GraphiqueTresorerie = { pose: pose, echelle: echelle, legende: legende, pageClient: pageClient, pagePlaquette: pagePlaquette, deuxLignes: deuxLignes };
})();
