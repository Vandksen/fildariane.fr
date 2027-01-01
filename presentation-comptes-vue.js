/* Présentation des comptes : les écrans montrés au client, un par idée.
   VuePresentation.ouvrir(donnees, options) pose un calque plein écran et le retire à la fermeture.
   Tous les montants (en centimes) et tous les textes du dossier viennent de « donnees », fait par presentation-comptes-moteur.js.
   Une surface vaut un montant : dans un écran, tous les blocs partagent la même échelle.
   Contrôle : node scripts/controle-presentation-ecrans.js */
(function () {
"use strict";
var D, O, A, E, N, AN, C0, C1, C2, format, e, tel, W, H, u;   // dossier, options, année présentée, écrans, exercices du plus récent au plus ancien
var S, racine = null, scene, couche, blocs, courant, toutes, defil, vue, avance, lit, suspendu, verrou, horloge, origine, regle, memo, cle = 0;
var NB = "\u00a0", MOIS = "janv. févr. mars avr. mai juin juil. août sept. oct. nov. déc.".split(" ");

/* 10. Écriture : espaces insécables, montants */
function T(s) {
  return String(s == null ? "" : s).replace(/ ([€%:;?!»])/g, NB + "$1").replace(/« /g, "«" + NB).replace(/(\d) (?=\d{3}(\D|$))/g, "$1" + NB).replace(/([+−]) (?=\d)/g, "$1" + NB)
    .replace(/(\d) (ans?|mois)\b/g, "$1" + NB + "$2").replace(/(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre) (20\d\d)/gi, "$1" + NB + "$2").replace(/n° (?=\d)/g, "n°" + NB);
}
function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function X_(s) { return esc(T(s)); }
function ent(c) { return Math.round(Math.abs(c) / 100).toString().replace(/\B(?=(\d{3})+$)/g, NB); }
function f(c) { return ent(c) + NB + "€"; }
function sg(c) { return (c < 0 ? "−" : "+") + NB + f(c); }
function neg(c) { return (c < 0 ? "−" + NB : "") + f(c); }
function maj(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function nul(v) { return typeof v !== "number" || !isFinite(v); }
function pr() { for (var i = 0; i < arguments.length; i++) if (!nul(arguments[i])) return arguments[i]; return null; }   // premier montant connu
function som(l) { return l.reduce(function (a, v) { return a + v; }, 0); }
function plusGrand(l) { return Math.max.apply(null, l); }
function plusPetit(l) { return Math.min.apply(null, l); }

/* 20. Lecture du dossier */
function charge(donnees) {
  D = donnees; format = String(D.format || "GENERAL").toLowerCase();
  AN = (D.exercices || Object.keys(D.annees || {}).sort().reverse()).map(String).slice(0, 3); C0 = AN[0]; C1 = AN[1]; C2 = AN[2]; A = (D.annees || {})[C0] || {};
  // Une phrase ou une carte soumise à la validation du cabinet reste cachée tant que « valideCabinet » n'est pas posé.
  E = (D.ecrans || []).map(function (x) {
    var y = Object.assign({}, x);
    if (x.siValide && !x.valideCabinet) y.phrase = x.phraseSansAlerte || x.phrase;
    if (x.cartes) y.cartes = x.cartes.filter(function (c) { return !c.siValide || c.valideCabinet || E0("patrimoine").valideCabinet; }).map(carte).sort(function (a, b) { return a.rang - b.rang; }).slice(0, 3);
    return y;
  }).filter(function (x) { return !x.cartes || x.cartes.length; });
  N = E.length;
}
function E0(id) { return (D.ecrans || []).find(function (x) { return x.id === id; }) || {}; }
function carte(c) { return { action: c.action || c.titre || "", chiffre: pr(c.chiffre, c.montant), sens: c.sens || "", quoi: c.quoi || c.texte || "", date: c.date || c.echeance || "Date à fixer pendant ce rendez-vous", rang: pr(c.rang, 999999), pourquoi: c.pourquoi || "" }; }
function lib(k) { return String((D.libelles || {})[k] || k); }
function duree(k) { return pr((D.durees || {})[k], 12); }
function ec(id) { return E.find(function (x) { return x.id === id; }); }
function total(id) { var x = ec(id); return x ? x.total : null; }
function ligne(x, re) { var l = ((x && x.calcul) || []).find(function (q) { return re.test(q[1]); }); return l ? l[2] : null; }
// Années connues d'une série, de la plus ancienne à la plus récente.
function connus(serie) { return AN.slice().reverse().filter(function (k) { return serie && !nul(serie[k]); }); }
function surAns(n) { return n > 2 ? ", sur trois ans" : n === 2 ? ", sur deux ans" : ""; }
function ventes() { var x = ec("ventes") || ec("loyers"); return pr(x && x.serie && x.serie[C0], A.ventes, A.ventes && A.ventes.total); }
function marge() { return pr(total("marge"), A.marge, A.marge && A.marge.montant, ventes()); }
function externes() { return pr(total("frais"), A.externes, A.chargesExternes && A.chargesExternes.total); }
function apresFrais() { var m = marge(), x = externes(); return nul(m) || nul(x) ? null : m - x; }
function avantCotis() { return pr(total("avant-cotisations"), A.avantCotisations); }
function ebe() { var l = ec("emprunt"); return pr(total("equipe"), total("cotisations"), format === "sci" && l ? ligne(l, /avant l.emprunt/i) : null, A.ebe, A.equipe && A.equipe.ebe); }
function resultat() { return pr(A.resultat, A.resultat && A.resultat.montant, total("resultat")); }
function amort(x) { var a = pr(A.dotations && A.dotations.amortissements, A.amortissements); return nul(a) && x ? ebe() - x.nouveauTotal : a; }

var MOTS = {
  frais: "Frais généraux : ce que coûte l’activité, hors achats et salaires",
  equipe: "Équipe : salaires et cotisations, dirigeant compris",
  "avant-cotisations": "Équipe : les salaires et les cotisations de vos salariés",
  loyers: "Attendus : les loyers de l’année si tous les logements sont toujours loués"
};
function mot(x) {
  var m = x.mot || "";
  if (x.id === "tableau" || x.id === "couverture") return "";
  if (x.id === "paliers") return format === "sci" ? "Échéance : ce que vous payez à la banque, dette remboursée et intérêts" : resultat() < 0 ? "Perte : ce qui manque quand tout est compté" : m;
  return /^[–-]?$|[Rr]emplace |jamais|Libellés/.test(m) ? MOTS[x.id] || "" : m;
}

/* 30. Mesure du texte, puis choix de l'étiquette : dedans si elle tient, dehors sinon */
function larg(t, s, g) { var k = t + "|" + s + "|" + g; if (memo[k]) return memo[k]; regle.style.fontSize = s + "px"; regle.style.fontWeight = g || 400; regle.textContent = t; return memo[k] = regle.getBoundingClientRect().width + 1; }
function coupe(t, s, g, w, max) {
  var l = [], c = "";
  t.split(" ").forEach(function (m) { var x = c ? c + " " + m : m; if (c && larg(x, s, g) > w) { l.push(c); c = m; } else c = x; }); l.push(c);
  return l.length <= max && l.every(function (x) { return larg(x, s, g) <= w; }) ? l : null;
}
// Comme coupe, mais rend toujours quelque chose : la fin d'un libellé trop long devient « … » (le texte entier reste lu par le lecteur d'écran).
function ajuste(t, s, g, w, max) {
  var l = coupe(t, s, g, w, max), c = t; if (l) return l;
  while (c.length > 2) { c = c.slice(0, -1); l = coupe(c.replace(/[\s,;:\u00a0]+$/, "") + "…", s, g, w, max); if (l) return l; }
  return ["…"];
}
function px(v, min) { return Math.max(min || 15, Math.round(v * u)); }
// Plus grande taille, entre min et max, où tous les textes tiennent en largeur.
function taille(l, max, min, g, w) { var m = plusGrand(l.map(function (t) { return larg(t, max, g); })); return m <= w ? max : Math.max(min, Math.floor(max * w / m)); }
function classe(c) { return String(c || "").replace(/\S+/g, "pc-$&"); }
function etiquette(b) {
  if (b.het) b = Object.assign({}, b, { h: b.het });
  var m = Math.min(16 * u + 2, b.w * .08, 18), rg = / rg/.test(b.c) ? 26 : 0, w = b.w - 2 * m - (/ambre/.test(b.c) ? 14 : 0) - rg, h = b.h - 12, t = T(b.t), v = b.v == null ? "" : b.v, i;
  var tailles = (b.gros ? [[22, 72], [22, 56]] : []).concat([[19, 38], [18, 30], [17, 24]]).map(function (q) { return [px(q[0]), px(q[1], 19)]; }).concat([[15, 19], [15, 16]]);
  for (i = 0; i < tailles.length; i++) {
    var s = tailles[i][0], n = tailles[i][1], l = t ? coupe(t, s, 400, w, 3) : [];
    if (!l || v && larg(v, n, 500) * .99 > w) continue;
    var ht = l.length * s * 1.22 + (v ? n * 1.22 : 0);
    if (ht <= h - 4) return '<span style="left:' + m + "px;top:" + Math.min(14 * u, (b.h - ht) / 2) + "px;font-size:" + s + 'px">' + l.map(esc).join("<br>") + (v ? '<b class="pc-n" style="font-size:' + n + 'px">' + esc(v) + "</b>" : "") + "</span>";
  }
  var un = [px(17), 15];
  for (i = 0; i < 2; i++) if (larg(t + "  " + v, un[i], 700) <= w && b.h >= un[i] * 1.35 + (/ambre/.test(b.c) ? 9 : 0)) return '<span class="pc-une" style="left:' + m + "px;top:" + (b.h - un[i] * 1.22) / 2 + "px;font-size:" + un[i] + 'px">' + esc(t) + (t && v ? NB + NB : "") + '<b class="pc-n">' + esc(v) + "</b></span>";
  return null;
}

/* 40. Pièces de dessin. B : bloc ; tx : texte ; sv : trait. Chaque écran remplit « S ». */
function B(k, x, y, w, h, c, t, v, o) { var b = Object.assign({ k: k, x: x, y: y, w: Math.max(0, w || 0), h: Math.max(0, h || 0), c: c, t: t || "", val: typeof v === "number" ? Math.abs(v) : 0, v: v == null ? null : typeof v === "string" ? v : f(v) }, o || {}); S.b.push(b); return b; }
function tx(x, y, w, html, s, cl) { S.h += '<p class="pc-tx ' + classe(cl) + '" style="left:' + x + "px;top:" + y + "px;" + (w ? "width:" + w + "px;" : "white-space:nowrap;") + "font-size:" + s + 'px">' + html + "</p>"; }
function n_(t, s) { return '<span class="pc-n"' + (s ? ' style="font-size:' + s + 'px"' : "") + ">" + t + "</span>"; }
function sv(s) { S.s += s; }
function trait(x1, y1, x2, y2, c) { sv('<path class="' + classe(c) + '" d="M' + x1 + "," + y1 + "L" + x2 + "," + y2 + '"/>'); }
function icone(n, x, y, t, c) { sv('<svg x="' + x + '" y="' + y + '" width="' + t + '" height="' + t + '" viewBox="0 0 256 256" class="' + classe(c || "plein") + '"><path d="' + IC[n] + '"/></svg>'); }
function ic(n) { return '<svg viewBox="0 0 256 256" aria-hidden="true"><path d="' + IC[n] + '"/></svg>'; }
var IC = {
  bouclier: "M208,40H48A16,16,0,0,0,32,56v58.77c0,89.61,75.82,119.34,91,124.39a15.53,15.53,0,0,0,10,0c15.2-5.05,91-34.78,91-124.39V56A16,16,0,0,0,208,40Z",
  personne: "M230.93,220a8,8,0,0,1-6.93,4H32a8,8,0,0,1-6.92-12c15.23-26.33,38.7-45.21,66.09-54.16a72,72,0,1,1,73.66,0c27.39,8.95,50.86,27.83,66.09,54.16A8,8,0,0,1,230.93,220Z",
  calendrier: "M208,32H184V24a8,8,0,0,0-16,0v8H88V24a8,8,0,0,0-16,0v8H48A16,16,0,0,0,32,48V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32Zm0,48H48V48H72v8a8,8,0,0,0,16,0V48h80v8a8,8,0,0,0,16,0V48h24Z",
  lecture: "M240,128a15.74,15.74,0,0,1-7.6,13.51L88.32,229.65a16,16,0,0,1-16.2.3A15.86,15.86,0,0,1,64,216.13V39.87a15.86,15.86,0,0,1,8.12-13.82,16,16,0,0,1,16.2.3L232.4,114.49A15.74,15.74,0,0,1,240,128Z",
  pause: "M60 40h44v176H60zM152 40h44v176h-44z",
  suite: "M216.49,104.49l-80,80a12,12,0,0,1-17,0l-80-80a12,12,0,0,1,17-17L128,159l71.51-71.52a12,12,0,0,1,17,17Z",
  livre: "M232,48H168a32,32,0,0,0-32,32v87.73a8.17,8.17,0,0,1-7.47,8.25,8,8,0,0,1-8.53-8V80A32,32,0,0,0,88,48H24a8,8,0,0,0-8,8V200a8,8,0,0,0,8,8H96a24,24,0,0,1,24,23.94,7.9,7.9,0,0,0,5.12,7.55A8,8,0,0,0,136,232a24,24,0,0,1,24-24h72a8,8,0,0,0,8-8V56A8,8,0,0,0,232,48ZM208,168H168.27a8.17,8.17,0,0,1-8.25-7.47,8,8,0,0,1,8-8.53h39.73a8.17,8.17,0,0,1,8.25,7.47A8,8,0,0,1,208,168Zm0-32H168.27a8.17,8.17,0,0,1-8.25-7.47,8,8,0,0,1,8-8.53h39.73a8.17,8.17,0,0,1,8.25,7.47A8,8,0,0,1,208,136Zm0-32H168.27A8.17,8.17,0,0,1,160,96.53,8,8,0,0,1,168,88h39.73A8.17,8.17,0,0,1,216,95.47,8,8,0,0,1,208,104Z",
  croix: "M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm37.66,130.34a8,8,0,0,1-11.32,11.32L128,139.31l-26.34,26.35a8,8,0,0,1-11.32-11.32L116.69,128,90.34,101.66a8,8,0,0,1,11.32-11.32L128,116.69l26.34-26.35a8,8,0,0,1,11.32,11.32L139.31,128Z"
};

/* Étiquettes qui ne tiennent pas dans leur bloc : reliées par un trait (ordinateur), ou en légende. */
function dehors(z) {
  S.b.forEach(function (b) { b.et = b.t || b.v ? etiquette(b) : ""; });
  var hors = S.b.filter(function (b) { return b.et === null; }), s = px(17), leg = S.leg0.slice();
  ["bas", "haut"].forEach(function (cote) {
    var fin = {}, xd = S.droite || z.x + z.w;
    hors.filter(function (b) { return !tel && b.dehors === cote; }).sort(function (a, b) { return a.x + a.w / 2 - b.x - b.w / 2; }).forEach(function (b, ib, tous) {
      var w = larg(T(b.t) + "  " + (b.v || ""), s, 700) + 6, c = b.x + b.w / 2, r, y = cote === "bas" ? b.y + b.h : b.y;
      for (r = 0; r < 2; r++) {
        var g = Math.max(z.x, Math.min(c - w / 2, xd - w)), ou = Math.round(y) + "/" + r, sv1 = tous[ib + 1], cs = sv1 && sv1.x + sv1.w / 2;
        if (sv1 && cs - 8 < g + w && cs - 8 - w >= z.x) g = cs - 8 - w; g = Math.max(g, (fin[ou] || -1e4) + 18);
        if (g + w <= xd + 1 && c >= g - 60 && c <= g + w + 60) {
          fin[ou] = g + w; var yt = cote === "bas" ? y + 12 + r * (s * 1.3 + 4) : y - 12 - s * 1.3 - r * (s * 1.3 + 4), cx = Math.max(g + 6, Math.min(c, g + w - 6));
          sv('<path class="pc-fil" d="M' + c + "," + y + "L" + cx + "," + (cote === "bas" ? yt : yt + s * 1.25) + '"/>'); tx(g, yt, 0, X_(b.t) + NB + NB + "<b>" + (b.v || "") + "</b>", s); return;
        }
      }
      leg.push(b);
    });
  });
  ["gauche", "droite"].forEach(function (cote) {
    var s2 = px(16), bas = -1e4, haut = 0, pile = [], pos;
    hors.filter(function (b) { return !tel && b.dehors === cote; }).forEach(function (b) { var l = ajuste(T(b.t), s2, 400, b.marge || 170, 3), ht = (l.length + 1) * s2 * 1.25; if (haut + ht + 8 > z.h) { leg.push(b); return; } haut += ht + 8; pile.push({ l: l, ht: ht, b: b }); });
    pile.sort(function (a, b) { return a.b.y - b.b.y; });
    pos = pile.map(function (q) { q.y = Math.max(q.b.y + q.b.h / 2 - q.ht / 2, bas + 8); bas = q.y + q.ht; return q; });
    if (bas > z.y + z.h) for (var i = pos.length - 1, lim = z.y + z.h; i >= 0; i--) { pos[i].y = Math.min(pos[i].y, lim - pos[i].ht); lim = pos[i].y - 8; }
    pos.forEach(function (q) {
      var b = q.b, m = b.marge || 170, g = cote === "gauche", bx = g ? b.x : b.x + b.w, de = b.decal || 0;
      sv('<path class="pc-fil" d="M' + bx + "," + (b.y + b.h / 2) + "L" + (g ? bx - 16 : bx + 16 + de) + "," + (q.y + q.ht / 2) + '"/>'); tx(g ? b.x - 22 - m : b.x + b.w + 22 + de, q.y, m, q.l.map(esc).join("<br>") + "<br><b>" + (b.v || "") + "</b>", s2, g ? "d" : "");
    });
  });
  hors.forEach(function (b) { if (tel || !b.dehors) leg.push(b); });
  S.leg = leg;
}
function legende(z, y) { return S.leg.length ? '<p class="pc-legende" style="left:' + z.x + "px;width:" + z.w + "px;top:" + y + "px;font-size:" + px(17) + 'px">' + S.leg.map(function (b) { return "<span>" + (b.c ? '<i class="' + classe(b.c.replace(/\b(rg|rd|haut)\b/g, "")) + '"></i>' : "") + X_(b.t) + (b.v ? NB + ":" + NB + "<b>" + b.v + "</b>" : "") + "</span>"; }).join("") + "</p>" : ""; }
function hautLegende(z) { if (!S.leg.length) return 0; var d = document.createElement("div"); d.innerHTML = legende(z, 0); scene.appendChild(d); var h = d.firstChild.offsetHeight + 12; d.remove(); return h; }

/* 50. Formes communes */
// Deux barres face à face. R : [clé, libellé, montant, classe]. Même échelle, même longueur.
function face(z, R1, R2, t1, t2, o) {
  o = o || {}; var pos = function (l) { return l.filter(function (q) { return q[2] > 0; }); }; R1 = pos(R1); R2 = pos(R2);
  var tot = Math.max(som(R1.map(function (q) { return q[2]; })), som(R2.map(function (q) { return q[2]; }))) || 1, s = px(18), ech;
  if (tel) {
    var w = (z.w - 14) / 2, x2 = z.x + w + 14, l1 = ajuste(T(t1), s, 700, w, 4), l2 = ajuste(T(t2), s, 700, w, 4), tt = 6 + s * 1.25 * Math.max(l1.length, l2.length), y0 = z.y + tt; ech = (z.h - tt) / tot;
    tx(z.x, z.y, w, "<b>" + l1.map(esc).join("<br>") + "</b>", s); tx(x2, z.y, w, "<b>" + l2.map(esc).join("<br>") + "</b>", s);
    [[R1, z.x], [R2, x2]].forEach(function (r) { var y = y0; r[0].forEach(function (q) { B(q[0], r[1], y, w, q[2] * ech - 3, q[3], q[1], q[2]); y += q[2] * ech; }); });
    return { ech: ech };
  }
  ech = o.ech || z.w / tot; var ht = Math.min(o.th || 150 * u, (z.h - 2 * s * 1.6 - 2 * 58 * u) / 2), libre = z.h - 2 * (ht + s * 1.6 + 44 * u), g = Math.min(Math.max(libre, 0) * .4, 60 * u), y1 = z.y + Math.max(0, (libre - g) * .35);
  [[R1, t1, y1], [R2, t2, y1 + ht + s * 1.6 + 44 * u + g]].forEach(function (r) { tx(z.x, r[2], 0, "<b>" + X_(r[1]) + "</b>", s); var x = z.x; r[0].forEach(function (q) { B(q[0], x, r[2] + s * 1.6, q[2] * ech - 3, ht, q[3], q[1], q[2], { dehors: "bas" }); x += q[2] * ech; }); });
  return { ech: ech, ht: ht };
}
// Colonnes sur un sol commun : [clé, de, à, classe, nom, montant affiché, options]. Une colonne seule ne prend pas tout l'écran.
function sol(z, cols, o) {
  o = o || {}; var s = tel ? Math.min(o.s || 16, 16) : px(o.s || 18), g = o.g || 24 * u, w = o.w || Math.min((z.w - (cols.length - 1) * g) / cols.length, tel ? 1e4 : 460 * u), pas = o.pas || w + g, x0 = z.x + (o.x0 || 0);
  var nv = taille(cols.map(function (c) { return c[5] || ""; }), tel ? Math.min(o.n || 19, 19) : px(o.n || 30, 17), 15, 500, pas - 4), mx = plusGrand([0].concat(cols.map(function (c) { return Math.max(c[1], c[2]); }))), mn = plusPetit([0].concat(cols.map(function (c) { return Math.min(c[1], c[2]); })));
  var lignes = cols.map(function (c) { return ajuste(T(c[4]), s, 500, pas - 6, 4); }), hn = plusGrand(lignes.map(function (l) { return l.length; })) * s * 1.22 + 8, hh = nv * 1.35, bas = mn < 0 ? hh : 0;
  var ech = o.ech || (z.h - hh - hn - bas) / (mx - mn || 1), y0 = o.ech ? z.y + z.h - hn - bas + mn * ech : z.y + hh + mx * ech; if (!mx && !mn) y0 = z.y + z.h - hn;
  cols.forEach(function (c, i) {
    var x = x0 + i * pas, a = Math.max(c[1], c[2]), b = Math.min(c[1], c[2]); B(c[0], x, y0 - a * ech, w, (a - b) * ech, c[3], "", null, { val: a - b });
    if (c[5]) tx(x - 20, c[2] < 0 && c[1] <= 0 ? y0 - b * ech + 4 : y0 - a * ech - nv * 1.3, w + 40, n_(c[5]), nv, "c");
    if (c[4]) tx(x + w / 2 - pas / 2, y0 - mn * ech + bas + 7, pas, lignes[i].map(esc).join("<br>"), s, "c");
  });
  trait(x0 - 8, y0, x0 + (cols.length - 1) * pas + w + 8, y0, S.clair ? "surbleu" : "");
  return { y0: y0, ech: ech, w: w, pas: pas };
}
function anneesEnTexte(z, y, nom, serie) { var k = connus(serie); if (k.length < 2) return; tx(z.x, y, z.w, "<b>" + X_(nom) + "</b>" + k.map(function (a) { return (tel ? "<br>" : NB + NB + " ") + X_(lib(a)) + NB + ":" + NB + neg(serie[a]); }).join(tel ? "" : NB + " ·"), px(17), "m"); }
function feuille(x, y, w, h) { var c = Math.min(44 * u, 40); sv('<path class="pc-feuille" d="M' + x + "," + y + "h" + (w - c) + "l" + c + "," + c + "v" + (h - c) + "h" + -w + 'z"/><path class="pc-feuille" d="M' + (x + w - c) + "," + y + "v" + c + "h" + c + '"/>'); }
// D'un montant de départ à un montant d'arrivée. Une entrée monte, une sortie descend, et chaque marche part où la précédente s'arrête.
function cascade(c, z) {
  c = c || S.x.cascade; z = z || S.z; var M = c.marches.filter(function (m) { return !nul(m[1]); }), run = pr(c.debut, c.fin - som(M.map(function (m) { return m[1]; }))), n = M.length + 2, mal = /^(Perte|Manque|Ce que l’année a coûté|Il manque)/;
  var L = [["deb", 0, run, run < 0 ? "ambre" : "gris2", c.avant || "En banque au début", neg(run)]];
  M.forEach(function (m, i) { L.push([i ? "s" + i : "H1", run, run + m[1], mal.test(m[0]) ? "ambre" : m[1] > 0 ? "fonce" : /retraits|[Vv]ersé/.test(m[0]) ? "encre" : "gris2", m[0], sg(m[1])]); run += m[1]; });
  L.push(["H", 0, c.fin, c.fin < 0 ? "ambre" : "bleu", c.apres || "En banque à la fin", neg(c.fin)]);
  var mx = plusGrand([0].concat(L.map(function (l) { return Math.max(l[1], l[2]); }))), mn = plusPetit([0].concat(L.map(function (l) { return Math.min(l[1], l[2]); }))), et = mx - mn || 1, op = function (l, i) { return { val: Math.abs(l[2] - l[1]), d: i * .08 }; };
  if (tel) {   // Libellé et montant sur la première ligne, barre dessous ; chaque rang prend la hauteur de son texte.
    var wm = plusGrand(L.map(function (l) { return larg(l[5], 15, 700); })) + 4, tl = L.map(function (l) { return ajuste(T(l[4]), 15, 500, z.w - wm - 8, 3); }), hb = Math.max(4, Math.min(60, (z.h - som(tl.map(function (l) { return 19 * l.length + 2; })) - 7 * (n - 1)) / n)), y = z.y, kt = z.w / et, xz = z.x - mn * kt;
    L.forEach(function (l, i) { var ht = 19 * tl[i].length + 2; tx(z.x, y, z.w - wm - 4, tl[i].map(esc).join("<br>"), 15); tx(z.x + z.w - wm, y, wm, "<b>" + l[5] + "</b>", 15, "d"); B(l[0], xz + Math.min(l[1], l[2]) * kt, y + ht, Math.abs(l[2] - l[1]) * kt, hb, l[3], "", null, op(l, i)); if (mn < 0) trait(xz, y + ht - 2, xz, y + ht + hb + 2); y += ht + hb + 7; }); return;
  }
  var g = 14 * u, w = Math.min((z.w - g * (n - 1)) / n, 190 * u), g2 = (z.w - w * n) / (n - 1), s = px(17), nv = px(23, 17), i, serre = n > 9 || L.some(function (l) { return larg(l[5], nv, 500) > w + g2 - 4 || !coupe(T(l[4]), s, 500, w + Math.min(g2, 20) - 4, 5); });
  if (serre) {   // Beaucoup de marches, ou de longs libellés : une ligne par marche, barres couchées.
    var pas = Math.min(z.h / n, 62 * u), sl = Math.max(15, Math.min(px(20), pas * .62)), wl = Math.min(z.w * .42, plusGrand(L.map(function (l) { return larg(T(l[4]), sl, 700); })) + 6), wv = plusGrand(L.map(function (l) { return larg(l[5], sl, 700); })) + 6, xb = z.x + wl + wv + 34, kl = (z.x + z.w - xb) / et, xo = xb - mn * kl, hr = pas * .66;
    L.forEach(function (l, i) { var y = z.y + i * pas, bout = !i || i === n - 1, t = ajuste(T(l[4]), sl, bout ? 700 : 400, wl, 1).map(esc).join(""); tx(z.x, y + (hr - sl * 1.25) / 2, wl + 4, bout ? "<b>" + t + "</b>" : t, sl); tx(z.x + wl + 10, y + (hr - sl * 1.25) / 2, wv, "<b>" + l[5] + "</b>", sl, "d"); B(l[0], xo + Math.min(l[1], l[2]) * kl, y, Math.abs(l[2] - l[1]) * kl, hr, l[3], "", null, op(l, i)); if (i < n - 1) trait(xo + l[2] * kl, y + hr, xo + l[2] * kl, y + pas, "tiret"); });
    trait(xo, z.y - 4, xo, z.y + n * pas - pas + hr + 4); return;
  }
  var lg = L.map(function (l) { return coupe(T(l[4]), s, 500, w + Math.min(g2, 20) - 4, 5); }), bas = plusGrand(lg.map(function (l) { return l.length; })) * s * 1.25 + 10, bv = nv * 1.35, k = (z.h - bas - 2 * bv) / et, y0 = z.y + bv + mx * k, yl = y0 - mn * k + bv + 6;
  L.forEach(function (l, i) {
    var x = z.x + i * (w + g2), h = Math.max(l[1], l[2]), b = Math.min(l[1], l[2]), sort = l[2] < l[1], solde = !i || i === n - 1, gros = (h - b) * k, x3 = x + w / 2, sens = sort ? -1 : 1, ym = y0 - (h + b) / 2 * k;
    B(l[0], x, y0 - h * k, w, gros, l[3], "", null, op(l, i)); tx(x - 20, sort ? b >= 0 && b * k < nv * 1.3 + 4 ? y0 + 4 : y0 - b * k + 3 : y0 - h * k - nv * 1.3, w + 40, n_(l[5]), nv, "c");
    if (!solde && gros > 30) sv('<path class="' + classe(l[3] === "encre" ? "papier" : l[3] === "fonce" ? "surbleu" : "") + '" d="M' + x3 + "," + (ym + 7 * sens) + "v" + -14 * sens + "m-6," + 6 * sens + "l6," + -6 * sens + "l6," + 6 * sens + '"/>');
    tx(x3 - (w + g2) / 2, yl, w + g2, (solde ? "<b>" : "") + lg[i].map(esc).join("<br>") + (solde ? "</b>" : ""), s, "c");
    if (i < n - 1) trait(x + w, y0 - l[2] * k, x + w + g2, y0 - l[2] * k, "tiret");
  });
  trait(z.x - 8, y0, z.x + z.w + 8, y0);
}
// Un calcul posé dont la forme habituelle ne convient pas (signes inversés, lignes en plus) : la même cascade.
function enCascade(calcul, fin, avant, apres, z) { cascade({ debut: calcul[0][2], marches: calcul.slice(1).map(function (q) { return [q[1], q[2]]; }), fin: fin, avant: avant || maj(calcul[0][1]), apres: apres }, z); }

/* 60. Le tableau : cinq grandes lignes d'abord, toutes les lignes en un clic */
function pour100(l) { var b = l[C1], d = l[C0] - b, v; if (nul(b) || !b || nul(l[C0])) return ""; v = Math.abs(d / b * 100); return v > 200 ? "n. s." : (d < 0 ? "(" : "") + v.toFixed(2).replace(".", ",") + (d < 0 ? ")" : ""); }
function bouton(z) { var t = toutes ? "Revenir à l’essentiel" : S.x.sig ? "Voir le SIG complet" : "Voir toutes les lignes"; S.h += '<button type="button" class="pc-plus" style="' + (tel ? "left:" + z.x + "px;top:" + (z.y + z.h - 44) + "px;width:" + z.w + "px" : "right:" + W * .05 + "px;top:" + 9 * u + "px;height:40px;padding:0 16px") + '">' + t + "</button>"; }
function bascule(t) { t.querySelector(".pc-plus").onclick = function () { toutes = !toutes; defil = 0; vue = 0; va(e, true); var b = courant.querySelector(".pc-plus"); if (b) b.focus(); }; }
function titreEcart() { return tel || (lib(C0) + lib(C1)).length > 10 ? "Écart" : "Écart " + lib(C0) + (lib(C0) === lib(C1) ? "" : "-" + lib(C1)); }
function avecSigne(v, plus) { return nul(v) ? "" : (v < 0 ? "−" + NB : plus && v > 0 ? "+" + NB : "") + ent(v); }
function grandes() {
  var x = S.x, z = S.z, an = AN.filter(function (k) { return x.grandes.some(function (g) { return !nul(g[2][k]); }); }), ecart = an.length > 1 && an[0] === C0 && an[1] === C1, nc = an.length + (ecart ? 1 : 0), G = x.grandes, n = G.length, ha = tel ? 24 : 34 * u, bas = tel && (x.sig || x.tableau) ? 56 : 0, hl = Math.min((z.h - ha - bas) / n, 128 * u), y0 = z.y + ha;
  var V = G.map(function (g) { var v = an.map(function (a) { return avecSigne(g[2][a]); }); return ecart ? v.concat(nul(g[2][C0]) || nul(g[2][C1]) ? "" : avecSigne(g[2][C0] - g[2][C1], true)) : v; }), cw = tel ? (z.w - 16) / 4 : 186 * u, x0 = z.x + z.w - nc * cw - (tel ? 8 : 0), tous = [].concat.apply([], V);
  var nv = tel ? taille(tous, 19, 13.5, 700, cw - 5) : taille(V.map(function (v) { return v[0]; }), px(40), 18, 500, cw - 6), na = tel ? nv : taille(tous, px(31), 16, 500, cw - 10);
  if (x.sig || x.tableau) { bouton(z); S.apres = bascule; } B("H", z.x, y0, z.w, hl - 6, "bleu");
  an.map(lib).concat(ecart ? titreEcart() : []).forEach(function (t, j) { tx(x0 + j * cw - (tel ? 0 : 30), tel ? z.y : z.y + ha - 30 * u, cw + (tel ? 0 : 14), X_(t), tel ? 15 : px(20), "d m"); });
  G.forEach(function (g, i) {
    var y = y0 + i * hl, cl = (i ? "" : "surbleu ") + "gl3 ", perdu = i && g[2][C0] < 0 ? "perdu " : "", sn = tel ? 15 : px(16), wl = x0 - z.x - 30 * u, s = tel ? 17 : px(25), nom = function (t) { return "<b>" + t + "</b>"; }, compta = g[1] ? ' <span class="pc-nomc" style="font-size:' + sn + 'px">' + X_(g[1]) + "</span>" : "";
    if (i) trait(z.x, y + hl - 6, z.x + z.w, y + hl - 6, "fin");
    if (tel) {
      var deux = g[1] && larg(T(g[0]) + "  ", 17, 700) + larg(T(g[1]), 15, 400) + 12 > z.w - 16, hn = deux ? 43 : 24, h0 = y + Math.max(2, (hl - 6 - hn - 25) / 2);
      tx(z.x + 8, h0, z.w - 16, nom(X_(g[0])) + compta, s, cl); V[i].forEach(function (q, j) { tx(x0 + j * cw, h0 + hn, cw, '<b class="pc-n" style="font-size:' + nv + 'px;letter-spacing:-.03em">' + q + "</b>", 15, "d " + cl + (j ? "" : perdu)); }); return;
    }
    var l = larg(T(g[0]) + "  ", s, 700) + larg(T(g[1]), sn, 400) > wl - 20 ? 2 : 1;
    tx(z.x + 16 * u, y + (hl - 6 - l * s * 1.25) / 2, wl, nom(X_(g[0])) + compta, s, cl);
    V[i].forEach(function (q, j) { tx(x0 + j * cw - 30, y + (hl - 6 - nv * 1.2) / 2 + (j ? (nv - na) * .96 : 0), cw + 14, n_(q), j ? na : nv, "d " + cl + (j ? "" : perdu)); });
  });
}
function tableau() {
  S.legal = 1; var x = S.x, z = S.z, sig = !!x.sig, L = x.sig || x.tableau || []; if (x.grandes && (!toutes || !L.length)) return grandes();
  var plein = !!x.grandes, ecart = !!C1, p = function (v) { return nul(v) ? "" : v < 0 ? "(" + ent(v) + ")" : ent(v); }, dMois = AN.map(duree), memes = dMois.every(function (m) { return m === dMois[0]; });
  var rows = L.map(function (l, i) { return { s: sig ? l.solde : i === 0 || l.signe === "=", un: i === 0, n: l[C0] < 0 && i === L.length - 1, l: esc(l.libelle), g: String(l.signe || "").replace("-", "−").replace("=", ""), v: AN.map(function (k) { return p(l[k]); }).concat(ecart ? [nul(l[C0]) || nul(l[C1]) ? "" : p(l[C0] - l[C1]), pour100(l)] : []), def: !sig && /^Amortissement/.test(l.libelle) ? format === "sci" ? "son usure, chaque année" : "l’usure du matériel, chaque année" : "" }; });
  var tetes = AN.map(function (k, i) { return X_(lib(k)) + (memes ? "" : "<br>" + dMois[i] + NB + (tel ? "m." : "mois")); }).concat(ecart ? [X_(titreEcart()), "%"] : []), coin = "En euros" + (memes && !tel ? ", exercice" + (AN.length > 1 ? "s" : "") + " de " + dMois[0] + NB + "mois" : ""), nc = tetes.length;
  if (tel) {
    var hb = plein ? 52 : 0, fs = taille([].concat.apply([], rows.map(function (r) { return r.v; })), 15, 11.5, 700, (z.w - 12) / nc - 6);
    S.h += '<div class="pc-pdefile" tabindex="0" role="region" aria-label="Tableau des comptes" style="left:' + z.x + "px;top:" + z.y + "px;width:" + z.w + "px;height:" + (z.h - hb) + "px;--nc:" + nc + ";--fs:" + fs + 'px"><div class="pc-l pc-te"><span>' + coin + "</span>" + tetes.map(function (t) { return "<span>" + t + "</span>"; }).join("") + "</div>" + rows.map(function (r) { return '<div class="pc-l' + (r.s ? " pc-s" : "") + (r.un ? " pc-un" : "") + '"><span>' + (r.g ? r.g + " " : "") + r.l + (r.def ? "<small>" + r.def + "</small>" : "") + "</span>" + r.v.map(function (v) { return "<span>" + v + "</span>"; }).join("") + "</div>"; }).join("") + "</div>";
    if (plein) bouton(z);
    S.apres = function (t) {   // Le bandeau bleu de la première ligne suit le défilement du tableau.
      var d = t.querySelector(".pc-pdefile"), l = d.querySelector(".pc-un"), b = blocs.H; if (plein) bascule(t); if (!l || !b) return; d.scrollTop = defil;
      var place = function () { b.style.top = z.y + l.offsetTop - d.scrollTop + "px"; b.style.clipPath = "inset(" + Math.max(0, d.scrollTop - l.offsetTop + d.querySelector(".pc-te").offsetHeight) + "px 0 0 0)"; };
      b.style.left = z.x + "px"; b.style.width = l.offsetWidth + "px"; b.style.height = l.offsetHeight + "px"; place(); d.onscroll = function () { b.style.transition = "none"; defil = d.scrollTop; place(); };
    };
    B("H", z.x, z.y + 50, z.w, 48, "bleu"); return;
  }
  if (plein) { bouton(z); S.apres = bascule; }
  S.deux = (z.h - 40 * u) / rows.length < 16.5;   // trop de lignes pour la hauteur : deux vues, coupées à la valeur ajoutée
  if (S.deux) { var co = rows.findIndex(function (r) { return /^VALEUR/.test(r.l); }); if (co < 5) co = Math.ceil(rows.length / 2); rows = vue ? rows.slice(co) : rows.slice(0, co); rows[0].un = true; }
  var tete = memes ? 20 : 34, hl = Math.min((z.h - Math.max(tete, 40 * u)) / rows.length, S.deux ? 24 : 60 * u), fs2 = Math.max(13.5, Math.min(hl * .8, 23 * u)), th = Math.max(tete, memes ? 0 : fs2 * 2.4, Math.min(40 * u, z.h - hl * rows.length)), bord = .8;
  hl = Math.min(hl, (z.h - th) / rows.length);
  // De très grands montants : la marge des colonnes puis le texte diminuent, jusqu'à tenir en largeur.
  var large = function () { var m = plusGrand(rows.map(function (r) { return larg(T(r.l + (r.def ? " " + r.def : "")), fs2, 700) + fs2 * 1.6; })), i, l = Math.max(m + 2 * bord * fs2, W * .9 * .44); for (i = 0; i < nc; i++) l += Math.max(plusGrand(rows.map(function (r) { return larg(r.v[i], fs2, 700); })), plusGrand(tetes[i].split("<br>").map(function (t) { return larg(t, fs2, 500); }))) + 2 * bord * fs2; return l; };
  while (large() > W * .9 && (bord > .35 || fs2 > 13.5)) { if (bord > .35) bord -= .1; else fs2 = Math.max(13.5, fs2 - 1); }
  S.h += '<table class="pc-tab" style="left:' + W * .05 + "px;top:" + z.y + "px;width:" + W * .9 + "px;--bord:" + bord + "em;font-size:" + fs2 + 'px"><thead><tr style="height:' + th + 'px"><th scope="col">' + coin + "</th>" + tetes.map(function (t) { return '<th scope="col">' + t + "</th>"; }).join("") + "</tr></thead><tbody>" + rows.map(function (r) { return '<tr class="' + (r.s ? "pc-s" : "") + (r.un ? " pc-un" : "") + (r.n ? " pc-perte" : "") + '" style="height:' + hl + 'px"><th scope="row">' + (r.s ? "" : "<i>" + r.g + "</i>") + r.l + (r.def ? '<small>' + r.def + "</small>" : "") + "</th>" + r.v.map(function (v, j) { return "<td" + (j === nc - 1 && ecart ? ' class="pc-pc"' : "") + ">" + v + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table>";
  B("H", W * .05, z.y + th, W * .9, hl, "bleu");
}

/* 70. Les écrans. « x » : l'écran des données ; « z » : la place libre sous le titre */
// Chaque palier de l'escalier : son montant, et ce qu'on vient de retirer.
function palier(nom) {
  if (/^(Ventes|Recettes|Loyers|Chiffre)/.test(nom)) return [ventes(), ""];
  if (/^Marge/.test(nom)) return [marge(), "les achats"];
  if (/frais généraux/.test(nom)) return [apresFrais(), "les frais généraux"];
  if (/emprunt/.test(nom)) { var em = E0("emprunt"); return [pr(em.total, ebe() - A.capitalRembourse - A.interets), "la dette et les intérêts"]; }
  if (/frais de l.immeuble/.test(nom)) return [ebe(), "les frais"];
  if (/cotisations/.test(nom)) return [ebe(), "vos cotisations"];
  if (/équipe|salaires/.test(nom)) return format === "general" ? [ebe(), "l’équipe et les taxes"] : [avantCotis(), "les frais, l’équipe, les taxes"];
  return [resultat(), format !== "general" ? "l’usure et les intérêts" : ec("impot") ? "l’usure, les intérêts, l’impôt" : "l’usure et le reste"];
}
var X = {
  couverture: function () {
    var z = S.z, i, m = W * .9 / 12, y = tel ? H * .66 : H * .74, c = D.cabinet || {}, nm = (D.moisCivils || {})[C0] || duree(C0), noms = nomsMois(nm); B("H", 0, 0, W, H, "bleu"); S.clair = 1;
    if (c.nom || c.logo) S.h += '<p class="pc-cabinet" style="right:' + (tel ? 20 : W * .05) + "px;top:" + (tel ? 16 : H * .045) + "px;font-size:" + px(18) + 'px">' + (/^data:image\/(png|jpeg|svg\+xml|webp)/.test(c.logo || "") ? '<img alt="' + esc(c.nom || "Cabinet") + '" src="' + esc(c.logo) + '">' : X_(c.nom)) + "</p>";
    if (format === "sci") { immeuble(tel ? { x: W * .14, y: H * .5, w: W * .72, h: H * .36 } : { x: W * .6, y: H * .2, w: W * .33, h: H * .6 }); return; }
    m = W * .9 / nm; for (i = 0; i < nm; i++) { B("m" + i, W * .05 + i * m, y, m - Math.min(8 * u, m * .2), 12 * u, "creme"); tx(W * .05 + i * m - (tel ? 4 : 0), y + 18 * u, m, tel || nm > 14 ? maj(noms[i]).charAt(0) : noms[i], px(17), tel ? "c" : ""); }
  },
  paliers: function () {
    var x = S.x, z = S.z, L = x.marches.map(function (m) { var p = palier(m); return { nom: m, v: p[0], r: p[1] }; }).filter(function (p) { return !nul(p.v); }), v = L.map(function (p) { return p.v; }), n = v.length, mx = plusGrand(v.concat(0)), mn = plusPetit(v.concat(0)), et = mx - mn || 1, i, s = px(20), sr = px(17); if (!n) return;
    var noms = L.map(function (p) { return (/^Bénéfice ou perte$/.test(p.nom) ? p.v < 0 ? "Perte" : "Bénéfice" : p.nom) + (p.v < 0 && p.nom !== "Bénéfice ou perte" ? " : il manque" : ""); });
    var monte = function (i) { return v[i] > v[i - 1]; }, retire = function (i) { return v[i - 1] > 0 && !monte(i) ? [Math.max(v[i], 0), v[i - 1]] : null; }, teinte = function (i) { return v[i] < 0 ? "ambre" : i === n - 1 ? "fonce" : "bleu"; };
    if (tel) {
      var pas = z.h / n, hb = pas - 48, ech = z.w / et, x0 = z.x - mn * ech;
      for (i = 0; i < n; i++) {
        var y = z.y + i * pas + 42, q = i && retire(i); tx(z.x, y - 42, z.w, "<b>" + X_(noms[i]) + "</b>" + (i ? '<br><span style="font-weight:400">' + (monte(i) ? "avec les autres produits" : "sans " + L[i].r) + "</span>" : ""), 15);
        B(i ? "p" + i : "H", v[i] < 0 ? x0 + v[i] * ech : x0, y, Math.abs(v[i]) * ech, hb, teinte(i), "", null, { d: i * .16 }); if (q) B("r" + i, x0 + q[0] * ech + 2, y, (q[1] - q[0]) * ech - 2, hb, "creux", "", null, { d: i * .16 }); trait(x0, y - 3, x0, y + hb + 3);
      }
      return;
    }
    var g = 14 * u, w = (z.w - g * (n - 1)) / n, ht = s * 1.25 * 2 + 10, tete = sr * 1.25 * 2 + 8, k = (z.h - ht - tete) / et, y0 = z.y + tete + mx * k;
    for (i = 0; i < n; i++) {
      var xx = z.x + i * (w + g), p = i && retire(i), dl = { d: i * .22 }; B(i ? "p" + i : "H", xx, v[i] < 0 ? y0 : y0 - v[i] * k, w, Math.abs(v[i]) * k, teinte(i), "", null, dl);
      if (p) B("r" + i, xx, y0 - p[1] * k, w, (p[1] - p[0]) * k - 2, "creux", "", null, dl);
      if (i) { var c = ajuste(monte(i) ? "+ autres produits" : "− " + L[i].r, sr, 400, w + g - 4, 2); tx(xx, y0 - Math.max(v[i - 1], v[i], 0) * k - c.length * sr * 1.25 - 6, w + g, c.map(esc).join("<br>"), sr); }
      tx(xx, y0 - mn * k + 10, w + g / 2, "<b>" + ajuste(T(noms[i]), s, 700, w + g / 2, 2).map(esc).join("<br>") + "</b>", s);
    }
    trait(z.x - 10, y0, z.x + z.w + 10, y0);
  },
  tableau: tableau,
  ventes: function () {
    var x = S.x, z = S.z, s = x.serie, an = connus(s), m = x.parMois, client = A.ventes && A.ventes.premierClient;
    if (client && client.montant > 0 && client.montant <= s[C0] || !m || !m.some(function (v) { return v > 0; })) {
      var mx = plusGrand(an.map(function (a) { return s[a]; }).concat(1)), g = tel ? 6 : 14 * u, w = Math.min((z.w - (an.length - 1) * g) / an.length, tel ? 1e4 : z.w * .6), ech = z.h / mx, c = client || { montant: 0 }, votre = /^votre/i.test(c.nom || "votre");
      an.forEach(function (a, i) { var v = Math.max(s[a], 0), h = v * ech, xx = z.x + i * (w + g), fin = a === C0, q = fin ? c.montant * ech : 0; B(fin ? "H" : "a" + i, xx, z.y + z.h - h, w, h - q - (q ? 3 : 0), fin ? "bleu" : i ? "gris2" : "gris", lib(a), s[a] < 0 ? neg(s[a]) : s[a], { val: v - (fin ? c.montant : 0) }); if (q) B("cl", xx, z.y + z.h - q, w, q, "fonce", votre ? "dont " + (c.nom || "votre premier client") : tel ? "dont " + c.nom : "dont " + c.nom + ", votre premier client", c.montant); });
      trait(z.x - 8, z.y + z.h, z.x + an.length * (w + g) - g + 8, z.y + z.h); return;
    }
    (x.parMoisAvant && C1 ? moisCompares : mois)(z, m, format === "bnc" ? "Encaissé dans l’année" : "Facturé dans l’année", s);
  },
  marge: function () {
    var x = S.x, z = S.z, r = x.surCent[0], a = x.surCent[1], borne = function (v) { return Math.max(0, Math.min(100, v)); }, rb = borne(r), fr = function (n) { return (n < 0 ? "−" + NB : "") + (Math.round(Math.abs(n) * 10) / 10).toString().replace(".", ",") + NB + "€"; }, co = tel ? 10 : 20, li = 100 / co, s = px(20), n1 = px(34, 20), ht = s * 1.3 + n1 * 1.3 + 10, y = z.y + ht, h = z.h - ht - s * 1.5, cw = z.w / co, ch, i;
    if (r > 100) return enCascade(x.calcul, x.total, "", "Marge");   // achats négatifs : rien n'est parti aux achats
    if (tel) { h = Math.min(z.w, h - 46); } else h = Math.min(h, cw * 5 * 1.25); ch = h / li;
    // Un carreau = 1 €. Les carreaux pleins restent, les autres partent aux achats.
    var pl = Math.floor(rb / li), re = rb % li; B("H", z.x, y, pl * cw, h, "bleu"); if (re) { B("h2", z.x + pl * cw, y, cw, re * ch, "bleu"); B("g2", z.x + pl * cw, y + re * ch, cw, h - re * ch, "gris2"); } if (rb < 100) B("ac", z.x + (pl + (re ? 1 : 0)) * cw, y, (co - pl - (re ? 1 : 0)) * cw, h, "gris2");
    for (i = 1; i < co; i++) trait(z.x + i * cw, y, z.x + i * cw, y + h, "papier"); for (i = 1; i < li; i++) trait(z.x, y + i * ch, z.x + z.w, y + i * ch, "papier");
    tx(z.x, z.y, 0, (r < 0 ? "Il manque" : "Il reste") + n_(fr(Math.abs(r)), n1), s); tx(z.x + z.w - (tel ? 160 : 400), z.y, tel ? 160 : 400, "Partis aux achats" + n_(fr(Math.round((100 - r) * 10) / 10), n1), s, "d");
    tx(z.x, y + h + 8, 0, "Marge de l’année" + NB + ": <b>" + neg(x.total) + "</b>", tel ? 15 : s); tx(z.x + z.w - 400, y + h + 8 + (tel ? 24 : 0), 400, "Achats de l’année" + NB + ": <b>" + f(pr(ligne(x, /^Achats/), 0)) + "</b>", tel ? 15 : s, "d"); tx(tel ? z.x : z.x + z.w / 2 - 200, y + h + (tel ? 48 : 8), tel ? z.w : 400, "Un carreau = 1" + NB + "€ sur 100" + NB + "€ vendus", tel ? 15 : px(17), tel ? "m" : "c m");
    if (!nul(a) && C1 && Math.abs(a - r) >= 1 && a > 0 && a < 100) { var pa = Math.floor(a / li), ra = a % li, xa = z.x + pa * cw; sv('<path class="pc-repere" d="M' + xa + "," + (y + h + 4) + "V" + (y + ra * ch) + (ra ? "H" + (xa + cw) + "V" + (y - 4) : "V" + (y - 4)) + '"/>'); if (!tel && xa > z.x + 190 * u && xa < z.x + z.w - 260 * u) tx(xa - 60, y - s * 1.35, 0, "En " + X_(lib(C1)), px(17)); }
  },
  // Chaque effet est dit en clair : les ventes des deux années, puis ce qui reste sur 100 € vendus.
  effets: function () {
    var x = S.x, z = S.z, c = x.calcul, a = c[0][2], p = c[1][2], q = c[2][2], t = x.total, ma = ec("marge"), ve = ec("ventes"), g = tel ? 10 : 18 * u, h = Math.min((z.h - 3 * g) / 4, 116 * u), ech = z.w / Math.max(a, a + p, t), y = z.y + Math.max(0, (z.h - 4 * h - 3 * g) / 2), s = px(20), nv = px(32, 20), vg = function (n) { return String(Math.round(n * 10) / 10).replace(".", ","); };
    if (c.length !== 3 || a <= 0 || a + p <= 0 || t <= 0) return enCascade(c, t, c[0][1], "Marge " + lib(C0));
    var clair = [ve && ve.serie && !nul(ve.serie[C1]) ? f(ve.serie[C0]) + " de ventes, contre " + f(ve.serie[C1]) : "", ma && ma.surCent && !nul(ma.surCent[1]) ? T("Sur 100 € vendus, il reste " + vg(ma.surCent[0]) + " €, contre " + vg(ma.surCent[1]) + " €") : ""];
    B("a0", z.x, y, a * ech, h, "gris2", c[0][1], a); B("H", z.x, y + 3 * (h + g), t * ech, h, "bleu", "Marge " + lib(C0), t);
    [[p, "ev", a, a + p, c[1][1]], [q, "et", a + p, t, c[2][1]]].forEach(function (m, i) {
      var yy = y + (i + 1) * (h + g), g0 = Math.min(m[2], m[3]) * ech, w = Math.max(Math.abs(m[0]) * ech, 1), lw = Math.min(Math.max(g0, z.w - g0 - w) - 16, 720 * u), gauche = g0 >= z.w - g0 - w, dedans = lw < 220, xl = gauche ? g0 - 16 - lw : g0 + w + 16;
      B(m[1], z.x + g0, yy, w, h, m[0] < 0 ? "ambre" : "fonce", dedans ? m[4] : "", dedans ? sg(m[0]) : null, { val: Math.abs(m[0]) }); trait(z.x + m[2] * ech, yy - g, z.x + m[2] * ech, yy + (m[0] < 0 ? 0 : h), "tiret"); if (i) trait(z.x + m[3] * ech, yy + h, z.x + m[3] * ech, yy + h + g, "tiret"); if (dedans) return;
      var s2 = tel ? 15 : px(17), t1 = ajuste(T(m[4]), tel ? 15 : s, 700, lw, 3), t2 = clair[i] ? ajuste(clair[i], s2, 400, lw, 3) : [], tot = t1.length * s * 1.25 + t2.length * s2 * 1.25 + nv * 1.25; if (tot > h + g - 2) { nv = Math.max(tel ? 17 : 19, nv * .8); tot = t1.length * s * 1.25 + t2.length * s2 * 1.25 + nv * 1.25; } if (tot > h + g - 2) { t2 = []; tot = t1.length * s * 1.25 + nv * 1.25; }
      tx(z.x + xl, yy + h / 2 - tot / 2, lw, "<b>" + t1.map(esc).join("<br>") + "</b>" + (t2.length ? '<br><span style="font-size:' + s2 + 'px">' + t2.map(esc).join("<br>") + "</span>" : "") + n_(sg(m[0]), nv), tel ? 15 : s, gauche ? "d" : "");
    });
  },
  frais: function () {
    var x = S.x, z = S.z, c = x.calcul.filter(function (q) { return q[2] > 0; }), plus = som(c.map(function (q) { return q[2]; })), base = nul(apresFrais()) ? x.total : apresFrais() + x.total, r = base - x.total, y = z.y, k, teinte = function (i) { return i % 2 ? "gris" : "gris2"; };
    x.calcul.forEach(function (q) { if (q[2] < 0) S.leg0.push({ c: "", t: q[1] + ", en moins", v: f(q[2]) }); });
    if (r < 0) { face(z, [["src", "Ce qui restait avant ces frais", base, "bleu"], ["H", "Il manque", -r, "ambre"]], c.map(function (q, i) { return ["x" + i, q[1], q[2], teinte(i)]; }), "Ce qui restait", "Ces frais"); return; }
    if (tel) { k = z.h / (r + plus); B("H", z.x, y, z.w, r * k - 8, "bleu", "Il reste", r); y += r * k; c.forEach(function (q, i) { B("x" + i, z.x, y, z.w, q[2] * k - 2, teinte(i), q[1], q[2]); y += q[2] * k; }); return; }
    k = z.w / (r + plus); var w = plus * k; B("H", z.x, z.y, r * k - Math.min(26 * u, r * k * .2), z.h, "bleu", "Il reste", r, { gros: 1 });
    c.forEach(function (q, i) { var h = q[2] / plus * z.h; B("x" + i, z.x + z.w - w, y, w, h - 4, teinte(i), q[1], q[2]); y += h; });
  },
  equipe: function () { equipe(); },
  "avant-cotisations": function () { equipe(); },
  cotisations: function () {
    var x = S.x, z = S.z, a = x.calcul[0][2], r = x.total, c = a - r, reg = pr(x.dontRattrapage, A.dontRegularisationSaisie, 0), hl = connus(x.serie).length > 1 ? px(17) * 1.5 + (tel ? 70 : 14 * u) : 0, k = sol({ x: z.x, y: z.y, w: z.w, h: z.h - hl }, [["src", 0, a, a < 0 ? "ambre" : "bleu", (a < 0 ? "Il manquait déjà" : "Avant vos cotisations"), neg(a)], ["cot", a, r, "gris2", "Vos cotisations", sg(-c)], ["H", 0, r, r < 0 ? "ambre" : "bleu", r < 0 ? "Il manque" : "Il reste", neg(r)]], { g: tel ? 10 : 170 * u, s: 20 });
    var x1 = z.x + k.pas, yh = k.y0 - a * k.ech, h = c * k.ech, t = Math.min(k.w * .3, h * .5, 110 * u), hr = reg > 0 && reg <= c ? reg * k.ech : 0;
    trait(z.x + k.w, yh, x1, yh, "tiret"); trait(x1 + k.w, k.y0 - r * k.ech, x1 + k.pas, k.y0 - r * k.ech, "tiret");
    if (hr) B("reg", x1, yh, k.w, hr, "creux", "Dont rattrapage", reg, { dehors: "droite", marge: 125 * u, dessus: 1 }); if (h > 90 && h - hr > t + 20) icone("bouclier", x1 + k.w / 2 - t / 2, yh + (h + hr) / 2 - t / 2, t);
    if (hl) anneesEnTexte(z, z.y + z.h - hl + 12, "Vos cotisations", x.serie);
  },
  amortissement: function () {
    var x = S.x, z = S.z, am = amort(x), fin = x.nouveauTotal, av = fin + am, ex = exemple(x), s = px(20), nu = format === "sci" ? "Usure de l’immeuble" : "Usure", zl = tel ? { x: z.x, y: z.y, w: z.w, h: z.h * .47 } : { x: z.x, y: z.y, w: z.w * .52, h: z.h }, zr = tel ? { x: z.x, y: z.y + z.h * .52, w: z.w, h: z.h * .48 } : { x: z.x + z.w * .6, y: z.y, w: z.w * .4, h: z.h }, i;
    // L'exemple : un ordinateur, trois années d'usage.
    var hh = zl.h - s * 1.6 - 34 * u, w = Math.min(zl.w - 40, hh * 1.75), h = Math.min(hh, w / 1.6), x0 = zl.x + (tel ? (zl.w - w) / 2 : 20), y0 = zl.y + s * 1.7;
    tx(zl.x, zl.y, 0, "<b>L’exemple" + NB + ":</b> un ordinateur de " + f(ex[0]), s);
    sv('<rect class="pc-coque" x="' + (x0 - 12) + '" y="' + (y0 - 2) + '" width="' + (w + 24) + '" height="' + (h + 14) + '" rx="12"/><path class="pc-coque" d="M' + (x0 - 34) + "," + (y0 + h + 14) + "H" + (x0 + w + 34) + "l-14," + 16 * u + "H" + (x0 - 20) + 'z"/>');
    for (i = 0; i < ex[1]; i++) B("o" + i, x0 + i * w / ex[1], y0 + 8, w / ex[1] - 4, h - 6, ["fonce", "gris2", "gris"][i % 3], (i ? i + 1 + "e" : "1re") + " année", f(ex[2]), { dessus: 1 });
    // Chez vous : la part de l'année, retirée du bloc de l'écran précédent.
    tx(zr.x, zr.y, zr.w + (tel ? 10 : 0), "<b>Chez vous" + NB + ": " + (fin < 0 ? "il manque " : "il reste de l’année ") + f(fin) + "</b>", taille(["Chez vous : " + (fin < 0 ? "il manque " : "il reste de l’année ") + f(fin)], tel ? 18 : s, 15, 700, zr.w)); var y1 = zr.y + s * 1.7, hr = zr.h - s * 1.7 - 6, k;
    if (av > 0 && fin >= 0) {
      if (tel) { k = zr.w / av; B("H", zr.x, y1, fin * k - 6, hr * .6, "bleu", "Il reste de l’année", fin); B("amo", zr.x + fin * k, y1, am * k, hr * .6, "gris2", nu, am); }
      else { k = hr / av; B("amo", zr.x, y1, zr.w, am * k - 6, "gris2", nu, am); B("H", zr.x, y1 + am * k, zr.w, fin * k, "bleu", "Il reste de l’année", fin); trait(zr.x - 8, y1 + hr, zr.x + zr.w + 8, y1 + hr); }
    } else if (av > 0) {   // L'usure dépasse ce qui restait : ce qui dépasse passe sous le sol.
      k = hr / am; B("src", zr.x, y1, zr.w / 2 - 4, av * k, "bleu", "Il restait", av); B("amo", zr.x + zr.w / 2, y1, zr.w / 2, am * k, "gris2", nu, am); B("H", zr.x, y1 + av * k + 3, zr.w / 2 - 4, -fin * k - 3, "ambre", "Il manque", -fin); trait(zr.x - 8, y1 + av * k + 1, zr.x + zr.w / 2, y1 + av * k + 1);
    } else { k = hr / (am - av || 1); trait(zr.x - 8, y1 - 2, zr.x + zr.w + 8, y1 - 2); B("H", zr.x, y1, zr.w, -av * k - 3, "ambre", "Il manquait déjà", -av); B("amo", zr.x, y1 - av * k, zr.w, am * k, "gris2", nu, am); }
  },
  impot: function () {
    var x = S.x, z = S.z, av = x.avantImpot.total, im = x.total, pa = pr(ligne(x, /payé|versé/i), 0), re = im - pa, quand = x.quand || maj((String(x.phrase).match(/en ([a-zé]+ 20\d\d)/) || ["", ""])[1]), s = px(20), nv = px(38, 22), ech = z.w / av, h = Math.min(z.h * .36, 230 * u), y1 = z.y + s * 1.7, rendu = re < 0;
    var l = [["i1", pa, "Déjà payé", "En " + lib(C0), .2, "gris2"], ["i2", Math.abs(re), rendu ? "À récupérer" : "Reste à payer", quand, .62, rendu ? "fonce" : "encre"]].filter(function (q) { return q[1] > 0 && x.paiementConnu !== false; }), y2 = z.y + z.h - (tel ? 0 : s * 2.2), hb = tel ? Math.min(h, (z.h - h - s * 1.7 - 40) / 2 - 12) : Math.min(h, y2 - y1 - h - 40 * u);
    if (av <= 0 || im >= av || hb < 24 || l.some(function (q) { return q[1] * ech * h / hb > z.w * (tel ? .55 : .2); })) {   // L'impôt est trop grand devant le bénéfice pour être posé dessous à la même échelle.
      var ht = s * 1.6 * (tel ? 2 : 1); cascade({ debut: av, marches: [["Impôt de la société", -im]], fin: av - im, avant: "Avant impôt", apres: av - im < 0 ? "Il manque" : "Il reste à la société" }, { x: z.x, y: z.y, w: tel ? z.w : z.w * .7, h: z.h - ht - 10 });
      tx(z.x, z.y + z.h - ht, z.w, l.map(function (q) { return q[2] + NB + ": <b>" + f(q[1]) + "</b>" + (q[3] && q[0] === "i2" && !rendu ? ", " + X_(q[3].charAt(0).toLowerCase() + q[3].slice(1)) : ""); }).join(tel ? "<br>" : NB + " · "), s); return;
    }
    tx(z.x, z.y, 0, "Avant impôt" + NB + ": <b>" + f(av) + "</b>", s); B("H", z.x, y1, (av - im) * ech - 4, h, "bleu", "Il reste à la société", av - im, { gros: 1 }); B("i0", z.x + (av - im) * ech, y1, im * ech, h, "creux", "L’impôt", im);
    // Même échelle que la barre du haut : si la hauteur diminue, la largeur augmente d'autant.
    var xi = z.x + (av - im) * ech; l.forEach(function (q, i) {
      var w = q[1] * ech * h / hb, xq = tel ? z.x : z.x + z.w * q[4], y = tel ? y1 + h + 24 + i * (hb + 14) : y2 - hb; B(q[0], xq, y, w, hb, q[5], "", null, { val: q[1] }); tx(xq + w + 18, y + hb / 2 - (s * 2.5 + nv) * .55, 0, (tel && q[3] ? "<b>" + X_(q[3]) + "</b><br>" : "") + q[2] + n_(f(q[1]), nv), s);
      if (!tel) { trait(xq, y2, xq, y2 + 12); if (q[3]) tx(xq, y2 + 14, 0, "<b>" + X_(q[3]) + "</b>", s); sv('<path class="pc-tiret" d="M' + (xi + im * ech * (i ? .75 : .25)) + "," + (y1 + h) + "V" + (y - 20 * u) + "H" + (xq + w / 2) + "V" + y + '"/>'); }
    });
    if (!tel && l.length) sv('<path d="M' + z.x + "," + y2 + "H" + (z.x + z.w) + 'm-10,-7l10,7l-10,7"/>');
  },
  resultat: function () {
    var x = S.x, z = S.z, r = x.total, gagne = r >= 0, an = x.serie ? connus(x.serie) : [], im = -pr(ligne(x, /^Impôt/), 0); if (gagne) { S.clair = 1; B("H", 0, 0, W, H, "bleu"); }
    if (an.length || im <= 0 || !gagne) { var se = an.length ? x.serie : {}; if (!an.length) { se[C0] = r; an = [C0]; } sol(z, an.map(function (a) { var v = se[a], fin = a === C0; return [fin ? gagne ? "a2" : "H" : "a" + a, 0, v, v < 0 ? "ambre" : gagne ? fin ? "creme" : "voile" : a === C1 ? "gris2" : "gris", lib(a) + (v < 0 ? " : perdu" : ""), neg(v)]; }), { g: tel ? 12 : 30 * u, s: 22, n: 34 }); return; }
    var ech = z.w / (r + im), h = Math.min(z.h * .5, 260 * u), yy = z.y + (z.h - h) / 3; B("a2", z.x, yy, r * ech - Math.min(14 * u, r * ech * .1), h, "creme", "Il reste à la SCI", r, { gros: 1 }); B("i0", z.x + r * ech, yy + 28 * u, im * ech, h, "fonce", "Impôt de la SCI", im);
  },
  banque: function () {
    var x = S.x, k = connus(x.serie); if (x.cascade) return cascade();
    var pos = k.length > 1 && k.every(function (a) { return x.serie[a] > 0; }) && x.calcul.length < 4; if (pos) return reservoir(k);
    cascade({ debut: pr(x.serie[C1], x.serie[C0] - x.total), marches: x.calcul.map(function (q) { return [q[1], q[2]]; }), fin: x.serie[C0] });
  },
  "retraits-banque": function () { X.banque(); },
  patrimoine: function () {
    var c = S.x.calcul, im = ligne(S.x, /^Immeuble/); if (format === "sci" && im > 0 && S.x.total > 0 && c.every(function (q) { return /^(Immeuble|Banque|Emprunt|Dépôt|Impôt)/.test(q[1]); }) && c.every(function (q) { return /^(Immeuble|Banque)/.test(q[1]) === q[2] >= 0; }) && -ligne(S.x, /^Emprunt/) > im * .1) return maison();
    bilan();
  },
  decisions: cartes, recommandations: cartes,
  loyers: function () { var x = S.x, z = S.z, hl = connus(x.serie).length > 1 ? px(17) * 1.5 + (tel ? 66 : 22 * u) : 0; logements({ x: z.x, y: z.y, w: z.w, h: z.h - hl }, x.logements || []); if (hl) anneesEnTexte(z, z.y + z.h - hl + 12, "Loyers encaissés", x.serie); },
  immeuble: function () {
    var x = S.x, z = S.z, lo = ventes(), r = lo - x.total, cl = ["encre", "gris2", "gris", "gris2"], R2 = x.calcul.map(function (q, i) { return ["x" + i, q[1], q[2], cl[i] || (i % 2 ? "gris2" : "gris")]; });
    x.calcul.forEach(function (q) { if (q[2] < 0) S.leg0.push({ c: "", t: q[1] + ", en moins", v: f(q[2]) }); });
    if (r >= 0) { R2.unshift(["H", "Il reste", r, "bleu"]); face(z, [["src", "Loyers encaissés", lo, "bleu"]], R2, "Les loyers", "Les frais de l’immeuble, et ce qui reste"); }
    else face(z, [["src", "Loyers encaissés", lo, "bleu"], ["H", "Il manque déjà", -r, "ambre"]], R2, "Les loyers", "Les frais de l’immeuble");
  },
  // Deux barres de même épaisseur : ce qui est disponible, ce que la banque a pris.
  emprunt: function () {
    var x = S.x, z = S.z, av = pr(ligne(x, /avant l.emprunt/i), x.calcul[0][2]), ca = -pr(ligne(x, /^Dette/), 0), it = -pr(ligne(x, /^Intérêts/), 0), t = x.total, pris = ca + it, deja = Math.max(0, -av), reste = Math.max(0, t), manque = Math.max(0, -t), dispo = Math.max(0, av) - reste, tot = Math.max(av, pris + deja), s = px(20);
    if (pris <= 0 || Math.abs(av - pris - t) > 100) return enCascade(x.calcul, t, "", t < 0 ? "Il manque" : "Il reste");
    if (tel) {
      var w = Math.min(130, z.w * .38), xa = z.x + z.w * .25 - w / 2, xb = z.x + z.w * .75 - w / 2, yb = z.y + z.h - 46, k = (z.h - 64) / tot, y = yb;
      if (dispo) { B("src", xa, y -= dispo * k, w, dispo * k - 2, "bleu"); } if (reste) { B("H", xa, y -= reste * k, w, reste * k - 2, "fonce", "Il reste", t); } if (manque) { B("H", xa, y -= manque * k, w, manque * k - 2, "ambre", "Il manque", -t); }
      tx(z.x, yb + 8, z.w / 2 - 6, av > 0 ? "Reste des loyers<br><b>" + f(av) + "</b>" : "Il manque<br><b>" + f(t) + "</b>", 15, "c"); y = yb;
      if (ca) B("cap", xb, y -= ca * k, w, ca * k - 2, "encre", "Dette remboursée", ca); if (it) B("int", xb, y -= it * k, w, it * k - 2, "gris2", "Intérêts", it); if (deja) B("deja", xb, y -= deja * k, w, deja * k - 2, "gris", "Il manquait déjà", deja); tx(z.x + z.w / 2 + 6, yb + 8, z.w / 2 - 6, "Payé à la banque<br><b>" + f(pris) + "</b>", 15, "c"); return;
    }
    var kx = z.w / tot, hh = Math.min(130 * u, (z.h - s * 4) / 2 - 30 * u), g = z.h - 2 * hh - s * 3.4 - 40 * u, y1 = z.y + s * 1.7 + g * .15, y2 = y1 + hh + s * 1.7 + 40 * u + g * .3, pose_ = function (y, l) { l = l.filter(function (q) { return q[2] > 0; }); var x0 = z.x; l.forEach(function (q, i) { B(q[0], x0, y, q[2] * kx - 3, hh, q[3] + (i ? "" : " rg") + (i === l.length - 1 ? " rd" : ""), q[1], q[4] === undefined ? q[2] : q[4], { val: q[2], gros: q[0] === "H" && t < 0, dehors: "bas" }); x0 += q[2] * kx; }); };
    tx(z.x, y1 - s * 1.6, 0, av > 0 ? "Ce qui reste des loyers, après les frais" + NB + ": <b>" + f(av) + "</b>" : "<b>Ce qui manque</b>, car les frais ont déjà dépassé les loyers", s);
    pose_(y1, [["src", t >= 0 ? "Assez pour payer la banque" : "Payé par les loyers", dispo, "bleu", t >= 0 ? null : dispo], ["H", t < 0 ? "Il manque" : "Il reste", Math.abs(t), t < 0 ? "ambre" : "fonce"]]); tx(z.x + deja * kx, y2 - s * 1.6, 0, "Payé à la banque" + NB + ": <b>" + f(pris) + "</b>", s);
    pose_(y2, [["deja", "Il manquait déjà", deja, "gris"], ["cap", "Dette remboursée", ca, "encre"], ["int", "Intérêts", it, "gris2"]]); if (t > 0) trait(z.x + pris * kx, y1 - 14, z.x + pris * kx, y2 + hh + 12, "tiret");
  },
  "deux-resultats": function () {
    var x = S.x, z = S.z, c = x.calcul, r = c[0][2], am = pr(ligne(x, /^Usure/), 0), fo = -pr(ligne(x, /^Forfait/), 0), t = x.total, s = px(20), bas = fo ? s * 1.7 : 0, pied = function () { if (fo) tx(z.x, z.y + z.h - bas + 10, z.w, (tel ? "Le forfait" : "Pour l’impôt, le forfait") + " est de 20" + NB + "€ par local loué" + NB + ": " + f(fo) + ".", tel ? 15 : px(17), "c m"); };
    if (Math.abs(r + am - fo - t) > 100 || r < 0 && r + am > 0 || r >= 0 && t < 0 || am <= 0) { enCascade(c, t, "Dans vos comptes", "Pour l’impôt", { x: z.x, y: z.y, w: z.w, h: z.h - bas }); return pied(); }
    var hn = s * (tel ? 3 : 1.6), nvg = tel ? 10 : 120 * u, w = Math.min((z.w - nvg) / 2, 480 * u), x1 = z.x + (z.w - 2 * w - nvg) / 2, x2 = x1 + w + nvg, mx = Math.max(Math.abs(r), Math.abs(t), r + am), y0, k = (z.h - hn - bas) / mx, u2 = "Usure de l’immeuble", ya;
    tx(x1, z.y, w, "<b>" + (tel ? "Comptes" : "Dans vos comptes") + NB + ": " + neg(r) + "</b>", s, "c"); tx(x2, z.y, w, "<b>Pour l’impôt" + NB + ": " + neg(t) + "</b>", s, "c");
    if (r >= 0) { y0 = z.y + hn + mx * k; B("usu", x1, y0 - (r + am) * k, w, am * k - 3, "gris2", u2 + ", retirée", am); B("cpt", x1, y0 - r * k, w, r * k, "bleu", "Bénéfice des comptes", r); B("H", x2, y0 - t * k, w, t * k, "bleu", "Résultat imposable", t); ya = y0 - (r + am / 2) * k; }
    else { y0 = z.y + hn; var re = -r - am; B("cpt", x1, y0, w, re * k - 3, "ambre", "Perte avant usure", re); B("usu", x1, y0 + re * k, w, am * k, "gris2", u2, am); B("H", x2, y0, w, -t * k, "ambre", "Déficit pour l’impôt", -t); ya = y0 + (re + am / 2) * k; B("eff", x2, y0 - t * k, w, (am - fo) * k, "creux", "Usure : ne compte pas"); }
    trait(x1 - 10, y0, x2 + w + 10, y0); if (!tel) sv('<path d="M' + (x1 + w + 14) + "," + ya + "H" + (x2 - 14) + 'm-10,-7l10,7l-10,7"/>'); pied();
  },
  // Jusqu'à trois associés (deux sur téléphone), une feuille chacun ; au-delà, une ligne chacun.
  parts: function () {
    var x = S.x, z = S.z, c = x.calcul, n = c.length, s = px(20), mx = plusGrand(c.map(function (q) { return Math.abs(q[2]); })) || 1, P = A.parts || [], tt = Math.abs(x.total) || 1, pc = function (i) { var v = pr(P[i] && P[i].part, Math.abs(c[i][2]) / tt) * 100; return String(Math.round(v * 100) / 100).replace(".", ",") + NB + "%"; }, nomB = function (v) { return v < 0 ? "Déficit à déclarer" : "À déclarer"; };
    if (n > (tel ? 2 : 3)) {
      var h = Math.min(z.h / n, 110 * u + 20), sl = Math.max(15, Math.min(px(22), h * .34)), wv = plusGrand(c.map(function (q) { return larg(f(q[2]), sl, 700); })) + 8, wn = tel ? z.w - wv - 6 : z.w * .34;
      if (!tel) tx(z.x + wn, z.y - s * 1.5, 0, nomB(x.total), px(17), "m");
      c.forEach(function (q, i) { var y = z.y + i * h, hb = tel ? Math.max(8, h - sl * 1.3 - 14) : h * .7, yt = tel ? y : y + (hb - sl * 1.25) / 2, no = ajuste(T(q[1]), sl, 700, wn - larg("   " + pc(i), sl, 400) - 14, 1)[0]; tx(z.x, yt, wn, "<b>" + esc(no) + "</b>" + NB + NB + pc(i), sl); var w = Math.abs(q[2]) / mx * (tel ? z.w : z.w - wn - wv - 12), xb = tel ? z.x : z.x + wn; B(i ? "H" + i : "H", xb, tel ? y + sl * 1.3 : y, w, hb, q[2] < 0 ? "ambre" : i ? "fonce" : "bleu", "", null, { val: Math.abs(q[2]) }); tx(tel ? z.x + z.w - wv : xb + w + 10, yt, wv, "<b>" + f(q[2]) + "</b>", sl, tel ? "d" : ""); }); return;
    }
    var g = tel ? 14 : 40 * u, w1 = tel ? z.w : Math.min((z.w - g * (n - 1)) / n, z.w * .55), h1 = tel ? (z.h - g * (n - 1)) / n : z.h, pd = tel ? 16 : 30 * u, k = (w1 - 2 * pd) / mx, ic1 = px(46, 30);
    c.forEach(function (q, i) { var xx = tel ? z.x : z.x + i * (w1 + g), y = tel ? z.y + i * (h1 + g) : z.y, no = ajuste(T(q[1]), s, 700, w1 - 2 * pd - ic1 - 44, 2); feuille(xx, y, w1, h1); icone("personne", xx + pd, y + pd, ic1); tx(xx + pd + ic1 + 14, y + pd + ic1 / 2 - s * .625 * (no.length + 1), 0, "<b>" + no.map(esc).join("<br>") + "</b><br>sa part" + NB + ": " + pc(i), s); var yb = y + pd + ic1 + 22 * u + (tel ? 4 : 10) + (no.length - 1) * s * .7, hb = Math.min(y + h1 - yb - pd, 330 * u); B(i ? "H" + i : "H", xx + pd, yb, Math.abs(q[2]) * k, hb, q[2] < 0 ? "ambre" : i ? "fonce" : "bleu", nomB(q[2]), Math.abs(q[2]), { gros: !tel, dessus: 1 }); });
  },
  declare: function () {
    var x = S.x, z = S.z, t = x.total, co = pr(x.calcul && x.calcul[0][2], t), s = px(20), nom = T(D.nom).replace(/^(Madame|Monsieur) /, "$1" + NB), w = tel ? z.w : z.w * .46, h = tel ? z.h * .62 : z.h, xf = tel ? z.x : z.x + z.w - w, yf = tel ? z.y + z.h - h : z.y, pd = px(34, 16), mx = Math.max(Math.abs(t), Math.abs(co)) || 1, ba = tel ? z.w - 2 * pd : z.w * .34, hb = tel ? Math.min(z.h * .25, 110) : Math.min(200 * u, z.h - pd * 2 - s * 9), y1 = tel ? z.y + 26 : z.y + (z.h - hb) / 2, no = ajuste(nom, s, 700, w - 2 * pd - 30, 2), yb = tel ? yf + pd + s * (4 + 1.25 * no.length) : Math.max(yf + pd + s * (3.4 + 1.25 * no.length), y1);
    tx(z.x, y1 - s * 1.6, 0, "<b>Dans vos comptes</b>", s); B("cp", z.x, y1, ba * Math.abs(co) / mx, hb, "creux", co < 0 ? "Perte" : "Bénéfice", Math.abs(co)); feuille(xf, yf, w, h); tx(xf + pd, yf + pd, w - 2 * pd - 30, "Déclaration professionnelle<br>(formulaire n°" + NB + (format === "bnc" ? "2035" : "2031") + ")<br><b>" + no.map(esc).join("<br>") + "</b>", s);
    B("H", xf + pd, yb, ba * Math.abs(t) / mx, hb, t < 0 ? "ambre" : "bleu", t < 0 ? "Perte déclarée" : "Bénéfice déclaré", Math.abs(t), { dessus: 1 }); tx(xf + pd, yb + hb + (tel ? 8 : 14), w - 2 * pd, t === co ? "Aucune différence entre les deux montants." : "Différence entre les deux montants" + NB + ": <b>" + sg(t - co) + "</b>", s);
    if (!tel) sv('<path d="M' + (z.x + ba + 16) + "," + (y1 + hb / 2) + "H" + (xf - 16) + 'm-12,-8l12,8l-12,8"/>');
  },
  // Écran inconnu de la vue : son calcul, posé en marches.
  autre: function () { var x = S.x; if (x.cascade) cascade(); else if (x.calcul && x.calcul.length > 1) enCascade(x.calcul, x.total, "", "Total"); else if (!nul(x.total)) sol(S.z, [["H", 0, x.total, x.total < 0 ? "ambre" : "bleu", "", neg(x.total)]]); }
};
function exemple(x) { var n = String(x.phrase).replace(/\u00a0/g, " ").match(/(\d[\d ]*) € sur (\d+) ans : (\d[\d ]*) €/); return n && +n[2] > 1 && +n[2] < 7 ? [+n[1].replace(/ /g, "") * 100, +n[2], +n[3].replace(/ /g, "") * 100] : [180000, 3, 60000]; }
// Mois de l'exercice présenté, dans l'ordre : il ne commence pas toujours en janvier.
function nomsMois(n) { var d = String((D.debut || {})[C0] || ""), m0 = /^\d{8}$/.test(d) ? +d.slice(4, 6) - 1 : 0, l = [], i; for (i = 0; i < n; i++) l.push(MOIS[(m0 + i) % 12]); return l; }
function mois(z, m, nom, serie) {
  m = m.map(function (v) { return nul(v) ? 0 : v; }); var n = m.length, noms = S.x.mois || nomsMois(n), mx = plusGrand(m), mn = Math.min(0, plusPetit(m)), et = mx - mn, fort = m.indexOf(mx), ht = connus(serie).length > 1 ? px(17) * 1.5 : 0, i, zh = z.h - ht * (tel ? 4.2 : 1.6), teinte = function (v) { return v < 0 ? "ambre" : v === mx ? "fonce" : "bleu"; }, gras = function (v) { return v === mx ? "<b>" + f(v) + "</b>" : neg(v); };
  if (tel) {
    var wv = plusGrand(m.map(function (v) { return larg(neg(v), 15, 700); })), p = zh / n, k = (z.w - 58 - wv) / et, x0 = z.x + 52 - mn * k;
    m.forEach(function (v, i) { var y = z.y + i * p; B(i === fort ? "H" : "m" + i, x0 + Math.min(v, 0) * k, y, Math.abs(v) * k, p - 5, teinte(v)); tx(z.x, y + (p - 5) / 2 - 10, 50, noms[i], 15); tx(x0 + Math.max(v, 0) * k + 6, y + (p - 5) / 2 - 10, 0, gras(v), 15); });
  } else {
    var pm = z.w / n, g = Math.min(8 * u, pm * .15), sv1 = taille(m.map(neg), px(17), 11, 700, pm + g - 2), sm = taille(noms, px(17), 13, 400, pm), un = sv1 < 15, hh = zh - (mn < 0 ? 3 : 2) * px(17) * 1.5, ke = hh / et, yb = z.y + px(17) * 1.5 + mx * ke, pied = yb - mn * ke + (mn < 0 ? px(17) * 1.5 : 0) + 6;
    // Trop de mois pour écrire chaque montant : seul le plus fort est écrit, les autres restent dans « Voir le calcul ».
    m.forEach(function (v, i) { var x = z.x + i * pm; B(i === fort ? "H" : "m" + i, x, yb - Math.max(v, 0) * ke, pm - g, Math.abs(v) * ke, teinte(v)); if (!un) tx(x - 10, v < 0 ? yb - v * ke + 3 : yb - v * ke - sv1 * 1.4, pm - g + 20, gras(v), sv1, "c"); else if (i === m.indexOf(mx)) { var wx = larg(f(v), px(17), 700) + 8; tx(Math.max(z.x, Math.min(x + pm / 2 - wx / 2, z.x + z.w - wx)), yb - v * ke - px(17) * 1.4, wx, gras(v), px(17), "c"); } tx(x - 10, pied, pm - g + 20, noms[i], Math.max(15, sm), "c"); });
    trait(z.x - 8, yb, z.x + z.w, yb);
  }
  if (ht) anneesEnTexte(z, z.y + zh + ht * .4, nom, serie);
}
// Chaque mois à côté du même mois de l'année d'avant. Les montants sont sous les barres : au-dessus, on ne saurait pas de quelle année ils parlent.
function moisCompares(z, m, nom, serie) {
  var q = S.x.parMoisAvant, n = m.length, noms = S.x.mois || nomsMois(n), tous = m.concat(q), mx = plusGrand(tous.concat(1)), mn = Math.min(0, plusPetit(tous)), et = mx - mn, fort = m.indexOf(plusGrand(m)), dif = m.map(function (v, i) { return Math.round(v / 100) * 100 - Math.round(q[i] / 100) * 100; }), sans = function (t) { return t.replace(/[\s\u00a0\u202f]*€$/, ""); }, signe = function (v) { return v ? (v > 0 ? "+" + NB : "−" + NB) + sans(f(Math.abs(v))) : "0"; }, nu = function (v) { return sans(neg(v)); };
  var gris = '<i class="pc-cle pc-gris2"></i>', bleu = '<i class="pc-cle pc-bleu"></i>', i;
  if (tel) {
    var hl = 24, ha = connus(serie).length > 1 ? px(17) * 1.5 * 4.2 : 0, zh = z.h - hl - ha, p = zh / n, we = plusGrand(dif.map(function (v) { return larg(signe(v), 15, 700); }).concat(larg("Écart", 15, 400))), wv = plusGrand(m.map(function (v) { return larg(nu(v), 15, 700); })), k = (z.w - 50 - wv - we - 18) / et, x0 = z.x + 46 - mn * k, xe = z.x + z.w - we, hb = Math.max(4, (p - 7) / 2);
    tx(z.x, z.y - 4, 0, bleu + X_(lib(C0)) + NB + NB + " " + gris + X_(lib(C1)), 15); tx(xe, z.y - 4, we, "Écart", 15, "m d");
    for (i = 0; i < n; i++) { var y = z.y + hl + i * p, c = y + (p - 5) / 2 - 10; B("n" + i, x0 + Math.min(q[i], 0) * k, y, Math.abs(q[i]) * k, hb, "gris2"); B(i === fort ? "H" : "m" + i, x0 + Math.min(m[i], 0) * k, y + hb, Math.abs(m[i]) * k, hb, m[i] < 0 ? "ambre" : "bleu"); tx(z.x, c, 46, noms[i], 15); tx(xe - wv - 8, c, wv, "<b>" + nu(m[i]) + "</b>", 15, "d"); tx(xe, c, we, signe(dif[i]), 15, "m d"); }
    if (ha) anneesEnTexte(z, z.y + hl + zh + 8, nom, serie); return;
  }
  var s = px(17), gt = plusGrand([lib(C0), lib(C1), "Écart"].map(function (t) { return larg(t, s, 700); })) + s * 1.5 + 14, pm = (z.w - gt) / n, g = Math.min(18 * u, pm * .22), sv1 = taille(tous.map(nu).concat(dif.map(signe)), s, 11, 700, pm - 4), sm = taille(noms, s, 13, 500, pm), li = s * 1.42, an = connus(serie).length > 1 ? s * 1.7 : 0, hh = z.h - li * 4 - an - 10, ke = hh / et, yb = z.y + mx * ke, y1 = z.y + hh + 8, w = (pm - g) / 2, xg = z.x + gt;
  [[bleu + "<b>" + X_(lib(C0)) + "</b>", ""], [gris + X_(lib(C1)), "m"], ["<b>Écart</b>", ""]].forEach(function (t, j) { tx(z.x, y1 + li * (j + 1), gt, t[0], s, t[1]); });
  for (i = 0; i < n; i++) {
    var x = xg + i * pm + g / 2;
    B("n" + i, x, yb - Math.max(q[i], 0) * ke, w, Math.abs(q[i]) * ke, "gris2"); B(i === fort ? "H" : "m" + i, x + w, yb - Math.max(m[i], 0) * ke, w, Math.abs(m[i]) * ke, m[i] < 0 ? "ambre" : "bleu");
    tx(xg + i * pm, y1, pm, noms[i], Math.max(14, sm), "c"); tx(xg + i * pm, y1 + li, pm, "<b>" + nu(m[i]) + "</b>", sv1, "c"); tx(xg + i * pm, y1 + li * 2, pm, nu(q[i]), sv1, "m c"); tx(xg + i * pm, y1 + li * 3, pm, "<b>" + signe(dif[i]) + "</b>", sv1, "c");
  }
  trait(xg - 8, yb, z.x + z.w, yb);
  if (an) anneesEnTexte(z, z.y + z.h - s * 1.35, nom, serie);
}
function equipe() {
  var x = S.x, z = S.z, t = x.total, dir = x.dontDirigeantSaisi ? pr(x.dontDirigeantSaisi[C0], 0) : 0, R1 = [], R2 = [], n = 0, sr = x.serie || {}, an = connus(sr), s = px(18);
  (x.depuis || x.calcul).forEach(function (q, i) { var v = -q[2]; if (q[2] > 0) R1.push([i ? "su" + i : "src", i ? q[1] : "Reste après les frais", q[2], i ? "fonce" : "bleu"]); else if (!i) R2.push(["deja", "Il manquait déjà", v, "ambre"]); else if (q[1] === "Équipe" && dir > 0 && dir < v) R2.push(["sal", "Salariés", v - dir, "gris2"], ["dir", "Dirigeant", dir, "gris dot"]); else R2.push(["c" + i, q[1], v, n++ % 2 ? "gris2" : "gris"]); });
  if (t < 0) R1.push(["H", "Il manque", -t, "ambre"]); else R2.push(["H", "Il reste", t, "bleu"]);
  var t1 = "Ce qui restait", t2 = t < 0 ? "Ce qui a été payé" : "Ce qui a été payé, et ce qui reste", nom = (format === "general" ? "Reste après l’équipe" : "Avant vos cotisations");
  if (an.length < 2) return face(z, R1, R2, t1, t2);
  if (tel) { var hl = 92; face({ x: z.x, y: z.y, w: z.w, h: z.h - hl }, R1, R2, t1, t2); anneesEnTexte(z, z.y + z.h - hl + 14, nom, sr); return; }
  if (format !== "general") { var hq = s * 1.8; face({ x: z.x, y: z.y, w: z.w, h: z.h - hq }, R1, R2, t1, t2); anneesEnTexte(z, z.y + z.h - hq + 6, nom, sr); return; }
  // À droite, les années : même épaisseur, donc même échelle que les barres.
  var vals = an.map(function (a) { return sr[a]; }), tot = Math.max(som(R1.map(function (q) { return q[2]; })), som(R2.map(function (q) { return q[2]; }))) || 1, mx = plusGrand(vals.concat(0)), mn = plusPetit(vals.concat(0)), nv = px(24, 17), th = Math.min(108 * u, (z.h - 2 * s * 1.6 - 100 * u) / 2), hc = z.h - s * 3.4 - nv * 1.5 * (mn < 0 ? 2 : 1) - 10, wl = z.w * .64, ech = Math.min(wl / tot, hc / (mx - mn || 1)), k = (S.droite = z.x + wl, face)({ x: z.x, y: z.y, w: wl, h: z.h }, R1, R2, t1, t2, { ech: ech, th: th }), na = an.length, pas = k.ht + 34 * u, xd = z.x + z.w - na * pas + 34 * u - 20;
  tx(Math.min(xd - 4, z.x + z.w - larg(nom, s, 700) - 4), z.y + z.h - s * 1.3 - (mx - mn) * ech - nv * 1.6 * (mn < 0 ? 2 : 1) - s * 2.1, 0, "<b>" + nom + "</b>", s);
  sol({ x: xd, y: z.y + s * 1.7, w: na * pas, h: z.h - s * 1.7 }, an.map(function (a) { var v = sr[a]; return ["a" + a, 0, v, v < 0 ? "ambre" : a === C0 ? "bleu" : a === C1 ? "gris2" : "gris", lib(a), neg(v)]; }), { w: k.ht, pas: pas, ech: ech, n: 22 });
}
// Possédé à gauche, dû à droite, de même hauteur. Si la société doit plus qu'elle ne possède, ce qui manque a sa propre colonne, entre les deux.
function bilan() {
  var x = S.x, z = S.z, t = x.total, P = x.calcul.filter(function (q) { return q[2] > 0; }), M = x.calcul.filter(function (q) { return q[2] < 0; }), sp = som(P.map(function (q) { return q[2]; })), perte = resultat() < 0 && t > 0 && !tel ? -resultat() : 0, manque = Math.max(0, -t), tot = Math.max(sp + manque, perte) || 1, s = px(18), n = perte || manque ? 3 : 2, petit = function (l) { return !tel && l.some(function (q) { return Math.abs(q[2]) / tot * z.h < 44; }); };
  var mg = tel ? 0 : Math.min(150, z.w * .17), g = tel ? 8 : 16 * u, eg = petit(P) ? mg : 0, ed = petit(M) || t > 0 && t / tot * z.h < 44 ? mg : 0, mil = perte && ed ? mg : g, w = (z.w - eg - (perte ? mil : ed + (n > 2 ? g : 0)) - g) / n, t2 = manque ? "Ce qu’on doit" : "Ce qu’on doit, et ce qui reste", ht = s * 1.25 * plusGrand([t2, "Ce qu’on possède", manque ? "Ce qui manque" : ""].map(function (q) { return ajuste(q, s, 700, w, 4).length; })) + 6, y0 = z.y + ht, sb = z.y + z.h, ech = (z.h - ht) / tot, xg = z.x + eg, xm = xg + w + g, xd = manque ? xm + w + g : xm, y = sb - sp * ech, qui = format === "general" ? "à la société" : format === "sci" ? "aux associés" : "à vous";
  tx(xg, manque ? y - ht : z.y, w, "<b>Ce qu’on possède</b>", s); tx(xd, z.y, w, "<b>" + t2 + "</b>", s);
  P.forEach(function (q, i) { var h = q[2] * ech; B("q" + i, xg, y, w, h - 3, /^Banque/.test(q[1]) ? "fonce" : i % 2 ? "gris" : "gris2", q[1], q[2], { dehors: "gauche", marge: mg - 26 }); y += h; });
  if (manque) { tx(xm, z.y, w, "<b>Ce qui manque</b>", s); B("H", xm, y0, w, manque * ech - 3, "ambre", "Il manque", manque); trait(xg, sb - sp * ech - 1, xm + w, sb - sp * ech - 1, "tiret"); }
  y = y0 + (sp + manque < tot ? (tot - sp - manque) * ech : 0); M.forEach(function (q, i) { var h = -q[2] * ech; B("d" + i, xd, y, w, h - 3, i % 2 ? "gris2" : "gris", q[1], -q[2], { dehors: "droite", marge: mg - 26 }); y += h; });
  if (t > 0) B("H", xd, y, w, t * ech, "bleu", "Il reste " + qui, t, { dehors: "droite", marge: mg - 26 });
  if (perte) { var xp = xd + w + mil, hp = perte * ech; tx(xp, sb - hp - s * 2.5 - 4, w, "<b>À comparer" + NB + ":</b>", s); B("pe", xp, sb - hp, w, hp, "ambre", "Perdu cette année", perte); }
  trait(xg - 8, sb, (perte ? xd + 2 * w + mil : xd + w) + 8, sb);
  var an = connus(x.serie), ps = px(20), pn = px(34), yl = H - (ps * 1.9 + an.length * pn * 1.45 + 64 * u); if (tel || an.length < 2 || !S.cote || yl < S.basMots + 14) return;
  var lx = plusGrand(an.map(function (q) { return larg(T(lib(q)), ps, 400); })) + 20 * u;
  tx(W * .05, yl, 0, "<b>" + (format === "general" ? "Ce qui reste à la société" : format === "sci" ? "Ce qui revient aux associés" : "Votre part") + surAns(an.length) + "</b>", ps); an.forEach(function (a, i) { var c = a === C0 ? "" : "m"; tx(W * .05, yl + ps * 1.9 + i * pn * 1.45 + pn * .5, 0, X_(lib(a)), ps, c); tx(W * .05 + Math.max(90 * u, lx), yl + ps * 1.9 + i * pn * 1.45, 0, n_(neg(x.serie[a])), pn, c); });
}
function cartes() {
  var x = S.x, z = S.z, n = x.cartes.length, g = tel ? 12 : 28 * u, w = tel ? z.w : Math.min((z.w - g * (n - 1)) / n, z.w * .48), h = Math.min(z.h, 420 * u), y0 = z.y + (z.h - h) / 3, p = px(24, 14), sa = tel ? 19 : px(27), sq = tel ? 15 : px(20), hc = x.cartes.some(function (c) { return c.sens || !nul(c.chiffre); }), hb = hc ? tel ? 42 : h * .38 : 0;
  var nl = function (t, s, g) { var m = 1; for (; m < 30; m++) if (coupe(T(t), s, g, w - 2 * p - 4, m)) return m; return 30; }, lignes = x.cartes.map(function (c) { return [nl(c.action, sa, 500), c.quoi ? nl(c.quoi, sq, 400) : 0, nl(c.date, sq, 500)]; });
  if (!tel) { var besoin = hb + p * 1.7 + plusGrand(lignes.map(function (l) { return l[0] * sa * 1.16 + l[1] * sq * 1.36 + sq * .55 + l[2] * sq * 1.3 + 12; })); h = Math.min(z.h, Math.max(h, besoin)); y0 = z.y + (z.h - h) / 3; }
  // Téléphone : chaque carte prend la hauteur de son texte. Un texte trop long est coupé, et reste entier dans « Voir le calcul ».
  var hs = lignes.map(function (l) { return tel ? hb + 26 + l[0] * 22 + l[1] * 20.5 + l[2] * 20 + 6 : h; }), trop = som(hs) + g * (n - 1) - z.h, yc = z.y, max = lignes.map(function (l, i) { return tel ? trop > 0 ? Math.max(1, l[1] - Math.ceil(trop / n / 20.5)) : l[1] : Math.max(1, Math.min(l[1], Math.floor((h - hb - p * 1.7 - l[0] * sa * 1.16 - sq * .55 - l[2] * sq * 1.3 - 12) / (sq * 1.35)))); });
  if (tel) hs = hs.map(function (a, i) { return trop > 0 ? a - (lignes[i][1] - max[i]) * 20.5 : a + Math.min(30, -trop / n); });
  x.cartes.forEach(function (c, i) {
    var xx = tel ? z.x : z.x + i * (w + g), y = tel ? yc : y0, hi = hs[i]; yc += hi + g; if (hb) B(i ? "c" + i : "H", xx, y, w, hb, ["bleu", "fonce", "encre"][i % 3] + " haut", c.sens || (nul(c.chiffre) ? "À décider ensemble" : ""), nul(c.chiffre) ? null : neg(c.chiffre), { val: 0, gros: !tel, dessus: 1 });
    S.h += '<div class="pc-carte" style="left:' + xx + "px;top:" + y + "px;width:" + w + "px;height:" + hi + "px;padding:" + (hb + (tel ? 8 : p * .9)) + "px " + p + "px " + (tel ? 8 : p * .8) + 'px"><span class="pc-ac" style="font-size:' + sa + 'px">' + X_(c.action) + "</span>" + (c.quoi ? '<span class="pc-ap" style="font-size:' + sq + "px;-webkit-line-clamp:" + max[i] + '">' + X_(c.quoi) + "</span>" : "") + '<span class="pc-da" style="font-size:' + sq + 'px">' + ic("calendrier") + "<span>" + X_(c.date) + "</span></span></div>";
  });
}
// Couverture d'une SCI : un immeuble, sans montant.
function immeuble(z) { var toit = z.h * .24, y0 = z.y + toit, hE = (z.h - toit) / 2, fw = z.w * .1, gp = (z.w - 6 * fw) / 7, i, j; sv('<path class="pc-toit" d="M' + (z.x - 14) + "," + y0 + "L" + (z.x + z.w / 2) + "," + z.y + "L" + (z.x + z.w + 14) + "," + y0 + 'Z"/><rect class="pc-toit" x="' + z.x + '" y="' + y0 + '" width="' + z.w + '" height="' + (z.h - toit) + '"/>'); for (i = 0; i < 2; i++) for (j = 0; j < 6; j++) sv('<rect class="pc-pleinclair" x="' + (z.x + gp + j * (fw + gp)) + '" y="' + (y0 + hE * (i + .22)) + '" width="' + fw + '" height="' + hE * .56 + '" rx="3"/>'); }
// La façade : un étage par logement, une fenêtre par mois. Pleine si le mois est loué, en pointillés sinon.
function logements(z, lg) {
  var n = lg.length, nm = duree(C0); if (!n) return sol(z, [["H", 0, S.x.total, "bleu", "Loyers encaissés", neg(S.x.total)]]);
  var toit = Math.min(z.h * (n > 4 ? .1 : .2), 90 * u), y0 = z.y + toit, hE = (z.h - toit - 2) / n, serre = tel ? hE < 130 : hE < px(20) * 2.5 + 14, s = Math.max(15, Math.min(px(20), hE * (tel ? .36 : .55))), mg = tel ? 0 : serre ? Math.min(z.w * .42, 430 * u) : 200 * u, x0 = tel ? z.x + 14 : z.x + mg, co = tel && !serre ? Math.ceil(nm / 2) : nm, li = Math.ceil(nm / co), ht = tel ? serre ? s * 1.3 + 2 : 56 : 0, mh = Math.min(tel ? 4 : 22 * u, hE * .14), larF = (z.x + z.w - (tel ? 14 : 16 * u) - x0) / co, gf = Math.min(10 * u, larF * .2), hF = (hE - ht - 2 * mh - (li - 1) * 8) / li, i;
  sv('<path class="pc-mur" d="M' + (z.x - (tel ? 6 : 16)) + "," + y0 + "L" + (z.x + z.w / 2) + "," + (z.y + 3) + "L" + (z.x + z.w + (tel ? 6 : 16)) + "," + y0 + 'Z"/><rect class="pc-mur" x="' + z.x + '" y="' + y0 + '" width="' + z.w + '" height="' + (z.h - toit - 2) + '"/>'); for (i = 1; i < n; i++) trait(z.x, y0 + i * hE, z.x + z.w, y0 + i * hE);
  lg.forEach(function (l, i) {
    var yy = y0 + i * hE, vides = Array.isArray(l.moisVides) ? l.moisVides.map(Number) : null, loue = vides ? nm - vides.length : pr(l.loue, nm), v = nm - loue, etat = v ? serre ? loue + NB + "mois loués sur" + NB + nm : loue + NB + "mois loué" + (loue > 1 ? "s" : "") + (tel ? ", " : "<br>") + v + NB + "mois vide" + (v > 1 ? "s" : "") : "loué toute l’année", lw = tel ? z.w - 28 : mg - 30 * u, j;
    var nom = ajuste(T(l.nom), s, 700, serre ? lw - larg(etat, s, 400) - 14 : lw, serre ? 1 : tel ? 1 : 2); tx(z.x + (tel ? 14 : 24 * u), tel ? yy + (serre ? 3 : 8) : yy + hE / 2 - s * .625 * (serre ? 1 : nom.length + (v ? 2 : 1)), lw, "<b>" + nom.map(esc).join("<br>") + "</b>" + (serre ? NB + NB : "<br>") + etat, s);
    for (j = 0; j < nm; j++) { var fx = x0 + (j % co) * larF, fy = yy + ht + mh + Math.floor(j / co) * (hF + 8), ok = vides ? vides.indexOf(j + 1) < 0 : j < loue, lf = larF - gf; B("w" + i + "_" + j, fx, fy, lf, hF, ok ? "bleu" : "creux", !ok && lf > 52 && hF > 32 ? "vide" : "", null, { d: j * .03, val: 1 }); if (ok && hF > 24) sv('<path class="pc-papier" style="opacity:.5" d="M' + (fx + lf / 2) + "," + fy + "v" + hF + "M" + fx + "," + (fy + hF * .5) + "h" + lf + '"/>'); }
  });
}
// Une cuve par fin d'exercice ; avant la dernière, ce qui est entré et sorti.
function reservoir(k) {
  var x = S.x, z = S.z, sr = x.serie, cuve = function (a) { return ["a" + a, 0, sr[a], "bleu", "Fin " + lib(a), f(sr[a])]; }, cols = k.slice(0, -1).map(cuve);
  x.calcul.forEach(function (q, i) { if (q[2]) cols.push([i ? "v" + i : "H", 0, Math.abs(q[2]), q[2] < 0 ? "ambre" : i ? "encre" : "fonce", q[1], sg(q[2])]); }); cols.push(cuve(C0));
  var s = sol({ x: z.x, y: z.y + 14, w: z.w, h: z.h - 14 }, cols, { g: tel ? 8 : 40 * u, s: tel ? 15 : 20, n: tel ? 16 : 32 }), mx = plusGrand(k.map(function (a) { return sr[a]; })) * s.ech + px(32, 17) * 1.9;
  cols.forEach(function (q, i) { if (!/^a/.test(q[0])) return; var xx = z.x + i * s.pas, hc = Math.min(mx, s.y0 - z.y - 2), yo = s.y0 - q[2] * s.ech, l = s.w / 4, a = tel ? 2 : 7 * u, vague = function (d, y, x1) { return '<path class="pc-' + (d < 0 ? "eau" : "joint") + '" d="M' + x1 + "," + y + "q" + l / 2 + "," + 2 * d * a + " " + l + ",0m" + l + ",0q" + l / 2 + "," + 2 * d * a + " " + l + ',0"/>'; }; if (q[2] * s.ech > 3 * a) sv(vague(-1, yo, xx) + vague(1, yo - .5, xx + l)); sv('<path class="pc-cuve" d="M' + (xx - 4) + "," + (s.y0 - hc) + "V" + (s.y0 + 2) + "H" + (xx + s.w + 4) + "V" + (s.y0 - hc) + '"/>'); });
}
// La maison : sa surface vaut l'immeuble ; face à elle, ce qui est dû et la part des associés.
function maison() {
  var x = S.x, z = S.z, v = function (re) { return Math.abs(pr(ligne(x, re), 0)); }, im = v(/^Immeuble/), bq = v(/^Banque/), em = v(/^Emprunt/), de = v(/^Dépôt/), di = v(/^Impôt/), t = x.total, an = connus(x.serie), va = pr(x.avances, 0), s = px(18), na = an.length > 1 ? an.length : 0, ht = tel ? 40 : s * 1.7, bas = tel ? di ? 100 : 62 : s * 1.6, g = tel ? 10 : 34 * u, w = tel ? (z.w - 20) / 3.6 : (z.w - 3 * g - 28 * u) / 5, y0 = z.y + z.h - bas, part = .16, k = (z.h - ht - bas) / (im + bq + im * part);
  // Corps + demi-toit = l'immeuble : le toit monte d'autant plus haut que le corps est raccourci.
  var hb = bq * k, hi = im * k, tr = Math.min(im * part * 2 * k, hi * .5), corps = hi - tr / 2, xm = z.x, yh = y0 - hb - 3, xd = xm + w + g, du = de + di, deja = function () { return [de ? "Dépôts des locataires" + NB + ": <b>" + f(de) + "</b>" : "", di ? "Impôt" + NB + ": <b>" + f(di) + "</b>" : ""].filter(Boolean).join(tel ? "<br>" : ", "); };
  sv('<path class="pc-pignon" d="M' + xm + "," + (yh - corps) + "L" + (xm + w / 2) + "," + (yh - corps - tr) + "L" + (xm + w) + "," + (yh - corps) + 'Z"/>'); B("mai", xm, yh - corps - .5, w, corps + .5, "gris2", "Immeuble", im, { val: 0 }); B("bq", xm, y0 - hb, w, hb, "fonce", "", null, { val: bq });
  tx(xm, y0 + 6, w + (tel ? 10 : 30), "Banque" + (tel ? "<br>" : NB + ": ") + "<b>" + f(bq) + "</b>", tel ? 15 : s);
  B("H", xd, y0 - t * k, w, t * k, "bleu", "Associés", t, { het: va > 0 && va < t ? (t - va) * k : 0 }); if (va > 0 && va < t) B("av", xd, y0 - va * k, w, va * k, "fonce", tel || w < 260 ? "Dont avancé" : "Dont avancé en " + lib(C0), va, { dessus: 1 }); if (du) B("dep", xd, y0 - (t + du) * k, w, du * k - 2, "encre", "", null, { val: du }); B("emp", xd, y0 - (t + du + em) * k, w, em * k - 2, "gris", "Emprunt", em);
  tx(xd, y0 + 6, w + (tel ? 20 : di ? 240 : 60), deja(), tel ? 15 : s); tx(xm, z.y, w, "<b>" + (tel ? "Possédé" : "Ce que la SCI possède") + "</b>", s); tx(xd, z.y, w + 40, "<b>" + (tel ? "Dû, et reste" : "Ce qu’elle doit, et ce qui revient") + "</b>", s); if (!tel) trait(xm - 8, y0, xd + w + 8, y0);
  if (!na) return; if (tel) { var xt = xd + w + g; tx(xt, y0 - 34 - 42 * na, z.x + z.w - xt, "<b>Aux associés</b>" + an.map(function (a) { return "<br>" + X_(lib(a)) + "<br>" + (a === C0 ? "<b>" + neg(x.serie[a]) + "</b>" : neg(x.serie[a])); }).join(""), 15); return; }
  var xs = xd + w + g * 2, ws = (z.x + z.w - xs - 2 * 14 * u) / 3, vs = an.map(function (a) { return Math.max(0, x.serie[a]); }), nv = px(24), kk = k * w / ws; if (plusGrand(vs) * kk > z.h - bas - nv * 1.4 - s * 2 - 10) return anneesDroites(an, xs, y0, s);
  an.forEach(function (a, i) { var hh = vs[i] * kk, xx = xs + i * (ws + 14 * u); B("t" + a, xx, y0 - hh, ws, hh, a === C0 ? "bleu" : a === C1 ? "gris2" : "gris", "", null, { val: vs[i] }); tx(xx - 6, y0 - hh - nv * 1.4, ws + 12, n_(neg(x.serie[a])), taille([neg(x.serie[a])], nv, 15, 500, ws + 10), "c"); tx(xx, y0 + 6, ws, X_(lib(a)), s, "c"); });
  tx(xs, y0 - plusGrand(vs) * kk - nv * 1.4 - s * 2, 0, "<b>Ce qui revient aux associés" + surAns(na) + "</b>", s); trait(xs - 8, y0, z.x + z.w + 8, y0);
}
function anneesDroites(an, xs, y0, s) { tx(xs, y0 - an.length * s * 1.9 - s * 2, 0, "<b>Ce qui revient aux associés" + surAns(an.length) + "</b>", s); an.forEach(function (a, i) { tx(xs, y0 - (an.length - i) * s * 1.9, 0, X_(lib(a)) + NB + ": <b>" + neg(S.x.serie[a]) + "</b>", s); }); }

/* 80. Mise en scène d'un écran */
function compose(i) {
  var x = E[i], pas = tel ? 20 : W * .05, cou = x.id === "couverture", geant = x.id === "resultat", tb = x.id === "tableau", cote = !tel && x.id === "patrimoine" && format !== "sci", ph = T(x.phrase), note = mot(x), ht = cou ? "h1" : "h2", titre, suite = "";
  S = { x: x, b: [], h: "", s: "", leg: [], leg0: [], clair: 0, cote: cote }; titre = esc(T(x.titre));
  if (cou) { var t = String(x.titre), nom = D.nom && t.indexOf(D.nom) === 0 ? D.nom : t.split(", ")[0]; suite = t.slice(nom.length).replace(/^, /, ""); titre = X_(nom) + (suite ? '<span class="pc-cache">, </span><span class="pc-sous">' + X_(maj(suite)) + "</span>" : ""); }
  if (tel && /^(decisions|recommandations)$/.test(x.id)) ph = ""; if (tel && x.id === "patrimoine" && x.siValide && x.valideCabinet) note = "Ce n’est pas de l’argent en banque.";
  if (tb) ph = x.grandes && !toutes && x.phraseGrandes ? T(AN.length > 1 ? x.phraseGrandes : "Les mêmes paliers, en montants.") : ph + ((x.sig || x.tableau || []).some(function (l) { return pour100(l) === "n. s."; }) ? T(" n. s. : non significatif, plus de 200 %.") : "");
  if (x.pourquoi) note = note ? note.replace(/([^.!?])\s*$/, "$1.") + " Pourquoi : " + x.pourquoi : "Pourquoi : " + x.pourquoi;
  var st = tel ? cou ? 46 : geant ? 44 : 27 : cou || geant ? 104 * u : tb ? Math.max(24, 30 * u) : 52 * u, sp = tel ? 16 : tb ? Math.max(15, 16 * u) : px(cou ? 28 : 24), top = tel ? cou ? H * .1 : 14 : cou ? H * .22 : tb ? 10 * u : H * .045, lw = cote ? W * .3 : cou && format === "sci" && !tel ? W * .5 : W - 2 * pas;
  if (tb && !tel && x.grandes) lw = W * .9 - 250; if (cou && D.cabinet && tel) top = H * .14;
  var sec = document.createElement("section"); sec.className = "pc-t"; sec.innerHTML = '<div class="pc-mots" style="left:' + pas + "px;top:" + top + "px;width:" + lw + 'px"><' + ht + ' style="font-size:' + st + 'px">' + titre + "</" + ht + '><p class="pc-p" style="font-size:' + sp + "px" + (tb ? ";margin-top:2px;max-width:none" : "") + '">' + esc(ph) + "</p></div>" + (note ? '<p class="pc-mot" style="left:' + pas + "px;width:" + lw + "px;font-size:" + px(18) + 'px">' + X_(note).replace(/^([^:.]{3,60}?)(\u00a0:)/, "<b>$1</b>$2").replace(/\. (Amortissement|Avances|Pourquoi)(\u00a0:)/, ". <b>$1</b>$2") + (/[.!?]\s*$/.test(note) ? "" : ".") + "</p>" : "");
  scene.appendChild(sec); var m = sec.firstChild, tit = m.firstChild, libre = H * (cou ? format === "sci" && tel ? .36 : .46 : cote ? .6 : tb ? .12 : tel ? .3 : .34), tour; if (cou) libre = Math.min(libre, (tel ? H * (format === "sci" ? .48 : .64) : H * .72) - top);
  // Un nom ou un montant très long : le titre diminue jusqu'à laisser sa place au dessin.
  for (tour = 0; tour < 14 && st > (tel ? 20 : 24) && (m.offsetHeight > libre || tit.scrollWidth > tit.clientWidth + 1); tour++) { st *= .9; tit.style.fontSize = st + "px"; }
  var r = m.offsetTop + m.offsetHeight, mo = sec.querySelector(".pc-mot"), hm = mo ? mo.offsetHeight + (tel ? 12 : 22 * u) : tel ? 12 : 24 * u; if (mo) mo.style.top = cote ? r + 26 * u + "px" : H - mo.offsetHeight - (tel ? 10 : 18 * u) + "px"; S.basMots = cote && mo ? r + 26 * u + mo.offsetHeight : r;
  var gap = tel ? 14 : tb ? 6 * u : 30 * u, z = cote ? { x: W * .38, y: H * .05, w: W * .57, h: H * .9 } : { x: pas, y: r + gap, w: W - 2 * pas, h: H - hm - r - gap }, hl = 0; if (tb) z.h = H - z.y - 22; if (/^(decisions|recommandations)$/.test(x.id) && tel) z.h += 6;
  for (tour = 0; tour < 6; tour++) { S.b = []; S.h = ""; S.s = ""; S.leg0 = []; S.droite = 0; S.deux = 0; S.legal = 0; S.clair = 0; S.z = { x: z.x, y: z.y, w: z.w, h: z.h - hl }; (X[x.id] || X.autre)(); dehors(S.z); var besoin = hautLegende(z); if (besoin <= hl) break; hl = Math.min(besoin, z.h * .6); }
  S.h += legende(z, z.y + z.h - hl + 12);
  if (cou) S.h += '<p class="pc-tx" style="left:' + pas + "px;top:" + (H - (tel ? 60 : 62 * u)) + "px;font-size:" + px(20, 16) + 'px"><b>' + X_(D.mention || "Projet de comptes, à valider ensemble") + "</b></p>";
  if (S.legal) S.h += '<p class="pc-tx pc-m pc-legal" style="right:' + pas + "px;top:" + (H - 19) + 'px">Mission de présentation</p>';
  sec.insertAdjacentHTML("beforeend", '<svg class="pc-dess" aria-hidden="true">' + S.s + "</svg>" + S.h + '<p class="pc-cache">' + S.b.filter(function (b) { return b.t; }).map(function (b) { return X_(b.t) + (b.v ? NB + ": " + b.v : ""); }).join(". ") + "</p>");
  if (S.clair) sec.classList.add("pc-clair"); S.sec = sec; sec.dataset.id = x.id;
}
function montre(sec) {
  var vus = {}, H0 = blocs.H && blocs.H._g, anime = scene.classList.contains("pc-anime");
  S.b.forEach(function (b) {
    vus[b.k] = 1; var d = blocs[b.k], neuf = !d; if (neuf) { d = document.createElement("div"); d.dataset.k = b.k; couche.appendChild(d); blocs[b.k] = d; }
    var geo = function () { d.style.left = b.x + "px"; d.style.top = b.y + "px"; d.style.width = b.w + "px"; d.style.height = b.h + "px"; };
    d.style.clipPath = ""; d.style.transition = ""; d.style.zIndex = b.fond ? 0 : b.dessus ? 4 : 1; d.style.setProperty("--d", (b.d || 0) + "s"); d.style.opacity = "";
    if (neuf && anime) {   // Un morceau naît dans le bloc précédent, en bleu, puis prend sa couleur.
      var cx = b.x + b.w / 2, cy = b.y + b.h / 2, dedans = H0 && !b.fond && cx > H0.x && cx < H0.x + H0.w && cy > H0.y && cy < H0.y + H0.h && !/creux|ambre|creme|voile/.test(b.c);
      d.className = "pc-b " + (dedans ? "pc-bleu" : classe(b.c)); if (!dedans) d.style.opacity = 0; geo(); d.getBoundingClientRect(); d.style.opacity = "";
    }
    d.className = "pc-b " + classe(b.c); geo(); d._g = b; d.innerHTML = b.et || "";
  });
  Object.keys(blocs).forEach(function (k) { if (!vus[k]) { blocs[k].remove(); delete blocs[k]; } });
  if (S.apres) S.apres(sec);
}
function q_(c) { return racine.querySelector(".pc-" + c); }
function va(i, sec, v2) {
  i = Math.max(0, Math.min(N - 1, i)); tel = racine.clientWidth <= 820; racine.classList.toggle("pc-tel", tel); W = scene.clientWidth; H = scene.clientHeight; u = tel ? 1 : Math.min(W / 1440, H / 792);
  scene.classList.toggle("pc-anime", !sec); if (i !== e) { defil = 0; vue = 0; } if (v2) vue = v2 - 1;
  var avant = courant, perdu = avant && avant.contains(document.activeElement); e = i; if (avant) { avant.classList.add("pc-part"); avant.setAttribute("aria-hidden", "true"); if (sec) avant.remove(); else setTimeout(function () { avant.remove(); }, 130); }
  compose(i); courant = S.sec; montre(courant); fermeCalcul(); avance = 0; if (perdu) racine.focus();
  q_("no").textContent = (i + 1) + NB + "/" + NB + N + (S.deux ? ", vue" + NB + (vue + 1) + " sur" + NB + "2" : ""); var s = q_("suite"), fin = i === N - 1 && !(S.deux && !vue); s.setAttribute("aria-disabled", fin); s.style.setProperty("--m", 0); q_("calcul").hidden = /^(couverture|paliers)$/.test(E[i].id);
  if (!sec || v2) q_("dit").textContent = T("Écran " + (i + 1) + " sur " + N + ". " + E[i].titre + ". " + (E[i].phrase || ""));
}
function pas(d) { if (S.deux && (d > 0 ? !vue : vue)) return va(e, false, d > 0 ? 2 : 1); if (e + d >= 0 && e + d < N) va(e + d); }

/* 90. « Voir le calcul » : les lignes des données, posées */
function rang(s, l, m, c) { return "<tr" + (c ? ' class="pc-tot"' : "") + "><td>" + s + "</td><td>" + l + "</td><td>" + m + "</td></tr>"; }
function pose(c, tot, nom) { return "<table>" + c.map(function (q, i) { return rang(q[2] < 0 ? "−" : i && q[2] > 0 ? "+" : "", X_(maj(q[1])), nul(q[2]) ? "" : q[2] === 0 ? "aucun" : f(q[2])); }).join("") + rang("=", nom, neg(tot), 1) + "</table>"; }
function nomTotal(x) {
  var m = x.total < 0;
  return { ventes: "Écart", marge: "Marge", effets: "Marge " + X_(lib(C0)), frais: "Total des frais", equipe: m ? "Manque" : "Reste", "avant-cotisations": (m ? "Manque" : "Reste") + " avant vos cotisations", cotisations: m ? "Manque" : "Reste", impot: "Impôt de l’année", resultat: m ? "Perte de l’année" : "Bénéfice de l’année", banque: "Variation de la banque", "retraits-banque": "Variation de la banque", patrimoine: m ? "Ce qui manque, dettes déduites" : "Ce qui reste, dettes déduites", declare: "Montant déclaré", loyers: "Loyers encaissés", immeuble: "Total des frais", emprunt: m ? "Manque" : "Reste", "deux-resultats": "Résultat pour l’impôt", parts: "Total partagé" }[x.id] || "Total";
}
function depart(x) { var m = x.passage.de < 0; return x.id === "deux-resultats" ? m ? "Manque après les frais" : "Reste après les frais" : /^Impôt/.test(x.passage.pas[0][0]) ? "Avant impôt" : m ? "Manque, usure comprise" : "Reste, usure comptée"; }
function calcul() {
  var x = E[e], h = "<h3>Le calcul</h3>", l = function (c) { return c.map(function (m) { return ["", m[0], m[1]]; }); }, an = connus(x.serie); if (x.avantImpot) h = "<h3>Avant impôt</h3>" + pose(x.avantImpot.calcul, x.avantImpot.total, "Avant impôt") + "<h3>L’impôt</h3>";
  if (x.cascade) h += pose([["", "En banque au début", x.cascade.debut]].concat(l(x.cascade.marches)), x.cascade.fin, "En banque à la fin");
  else if (x.passage && x.passage.pas.length && x.id !== "impot") h += pose([["", depart(x), x.passage.de]].concat(l(x.passage.pas)), x.passage.a, x.id === "deux-resultats" ? "Résultat des comptes" : nomTotal(x)) + (x.id === "deux-resultats" ? "<h3>Pour l’impôt</h3>" + pose(x.calcul, x.total, nomTotal(x)) : "");
  else if (x.calcul) h += pose(x.depuis || x.calcul, x.total, nomTotal(x));
  else if (x.id === "amortissement") { var n = exemple(x), am = amort(x), av = x.nouveauTotal + am; h = "<h3>L’exemple</h3><table>" + rang("", "Prix de l’ordinateur", f(n[0])) + rang("÷", "Années d’usage", n[1]) + rang("=", "Par an", f(n[2]), 1) + "</table><h3>Chez vous</h3>" + pose([["", av < 0 ? "Il manquait déjà" : "Il restait", av], ["", "Usure", -am]], x.nouveauTotal, x.nouveauTotal < 0 ? "Il manque" : "Il reste de l’année"); }
  else if (x.id === "tableau") h += (x.grandes && !toutes ? "<p>Chaque ligne vient de la précédente, une famille de dépenses en moins.</p>" : "<p>Chaque ligne en gras se calcule avec les lignes qui la précèdent, selon leur signe.</p>") + (C1 ? "<p>Écart = " + X_(lib(C0)) + " − " + X_(lib(C1)) + "." + (x.grandes && !toutes ? "" : " Pourcentage = écart ÷ montant de " + X_(lib(C1)) + ".") + "</p>" : "");
  else if (x.cartes) h = "<h3>Les montants des cartes</h3><table>" + x.cartes.map(function (c) { return rang("", X_(c.action) + (c.sens ? "<br><small>" + X_(c.sens) + "</small>" : "") + (c.quoi ? "<br><small>" + X_(c.quoi) + "</small>" : "") + (c.pourquoi ? "<br><small>Pourquoi" + NB + ": " + X_(c.pourquoi) + "</small>" : ""), nul(c.chiffre) ? "" : neg(c.chiffre)); }).join("") + "</table>";
  else h = "";
  if (x.id === "marge") h += "<p>" + T("Sur 100 € vendus : marge ÷ ventes × 100, arrondi.") + "</p>";
  if (x.id === "effets" && x.calcul) h += "<p>Ventes en plus ou en moins" + NB + ": au même reste sur 100" + NB + "€ qu’en " + X_(lib(C1)) + ". Puis ce qui reste sur 100" + NB + "€ passe au niveau de " + X_(lib(C0)) + ".</p>";
  if (x.id === "ventes" && x.parMois && !(A.ventes && A.ventes.premierClient)) { var no = x.mois || nomsMois(x.parMois.length); var q = C1 && x.parMoisAvant; h += "<h3>Mois par mois</h3>" + (q ? "<p>" + X_(lib(C0)) + ", avec l’année " + X_(lib(C1)) + " et l’écart.</p>" : "") + "<table>" + x.parMois.map(function (v, i) { var e = q ? Math.round(v / 100) * 100 - Math.round(q[i] / 100) * 100 : 0; return nul(v) ? "" : rang("", no[i] + (q ? "<br><small>" + X_(lib(C1)) + NB + ": " + neg(q[i]) + ", écart " + (e > 0 ? "+" + NB + f(e) : neg(e)) + "</small>" : ""), neg(v)); }).join("") + "</table>"; }
  else if (an.length > 1 && !/^(ventes|effets)$/.test(x.id)) h += "<h3>D’une année à l’autre</h3><table>" + an.map(function (a) { return rang("", X_(lib(a)), neg(x.serie[a])); }).join("") + "</table>";
  return h;
}
function ouvreCalcul() { var c = q_("calc"); c.innerHTML = calcul() + '<button type="button" class="pc-f">Fermer le calcul</button>'; c.hidden = false; c.scrollTop = 0; q_("f").onclick = function () { fermeCalcul(true); }; q_("calcul").setAttribute("aria-expanded", "true"); c.focus(); }
function fermeCalcul(retour) { if (!racine) return; var c = q_("calc"); if (c.hidden) return; c.hidden = true; q_("calcul").setAttribute("aria-expanded", "false"); if (retour || c.contains(document.activeElement) || document.activeElement === document.body) q_("calcul").hidden ? racine.focus() : q_("calcul").focus(); }

/* 100. Commandes : boutons, clavier, molette, toucher. Le défilement automatique ne part qu'au clic sur « Lecture ». */
function boutonLecture() { var b = q_("lecture"); b.innerHTML = ic(lit ? "pause" : "lecture") + '<span class="pc-long">' + (lit ? "Pause" : "Lecture") + "</span>"; b.setAttribute("aria-label", lit ? "Pause" : "Lecture : les écrans avancent seuls"); }
function fenetreDessus() { return Array.prototype.some.call(document.querySelectorAll("dialog[open]"), function (d) { return !racine.contains(d); }); }
function actif() { return racine && !suspendu && !fenetreDessus(); }
function reste(c, d) { var t = c.closest && c.closest(".pc-pdefile, .pc-calc"); return t && t.scrollHeight > t.clientHeight + 2 && (d > 0 ? t.scrollTop + t.clientHeight < t.scrollHeight - 2 : t.scrollTop > 2); }
function touche(k) {
  if (!actif()) return; k.stopPropagation(); // les raccourcis du site ne jouent pas derrière le calque
  if (k.key === "Escape") { k.preventDefault(); if (!q_("calc").hidden) fermeCalcul(true); else ferme(); return; }
  if (k.key === "Tab") { var l = Array.prototype.filter.call(racine.querySelectorAll('button, [tabindex="0"]'), function (b) { return b.getClientRects().length && !b.closest(".pc-part"); }), a = document.activeElement, i = l.indexOf(a); if (k.shiftKey ? i <= 0 : i === l.length - 1) { k.preventDefault(); l[k.shiftKey ? l.length - 1 : 0].focus(); } return; }
  if (k.altKey || k.ctrlKey || k.metaKey || document.activeElement === q_("calc") && /^(Arrow(Up|Down)|Page|Home|End| )/.test(k.key)) return;
  var bt = /BUTTON/.test((document.activeElement || {}).tagName), s = { ArrowDown: 1, ArrowRight: 1, PageDown: 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1 }[k.key], td = document.activeElement && document.activeElement.closest(".pc-pdefile"); if (k.key === " " && !bt) s = 1;
  if (s && td && /^(Arrow(Up|Down)|Page)/.test(k.key) && reste(td, s)) return;
  if (s) { k.preventDefault(); if (!k.repeat) pas(s); } else if (k.key === "Home") { k.preventDefault(); va(0); } else if (k.key === "End") { k.preventDefault(); va(N - 1); }
}
// Un geste, un écran : l'inertie de la molette ne compte pas ; il faut 250 ms de silence pour le geste suivant.
function molette(w) { if (w.ctrlKey || w.target.closest(".pc-calc")) return; var t = Date.now(), suite = t - verrou < 250; verrou = t; if (suite || Math.abs(w.deltaY) < 4 || reste(w.target, w.deltaY)) return; pas(w.deltaY > 0 ? 1 : -1); }
var ty, tx0, bloque, minuteurTaille;
function pose1(t) { ty = t.touches.length > 1 ? null : t.touches[0].clientY; tx0 = t.touches[0].clientX; bloque = [reste(t.target, 1), reste(t.target, -1)]; }
function leve(t) { if (ty === null || t.target.closest(".pc-calc")) return; var dy = ty - t.changedTouches[0].clientY, dx = tx0 - t.changedTouches[0].clientX, d = Math.abs(dy) > Math.abs(dx) ? dy : dx; if (Math.abs(d) < 50 || d === dy && bloque[d > 0 ? 0 : 1]) return; pas(d > 0 ? 1 : -1); }
function retaille() { clearTimeout(minuteurTaille); minuteurTaille = setTimeout(function () { if (racine && !racine.hidden) va(e, true); }, 60); }
function garde(f) { if (actif() && !racine.contains(f.target)) racine.focus(); }   // le focus reste dans le calque
function bat() { if (!lit || !actif() || !q_("calc").hidden) return; avance += 100 / 140; q_("suite").style.setProperty("--m", avance); if (avance >= 100) { if (e < N - 1 || S.deux && !vue) pas(1); else { lit = false; avance = 0; q_("suite").style.setProperty("--m", 0); boutonLecture(); } } }

function ferme() {
  if (!racine) return; clearInterval(horloge); clearTimeout(minuteurTaille); cle++;
  removeEventListener("resize", retaille); document.removeEventListener("focusin", garde); document.removeEventListener("keydown", touche, true); racine.remove(); racine = null; courant = null; document.documentElement.classList.remove("pc-ouverte");
  if (origine && origine.isConnected && origine.focus) origine.focus(); if (O.surFermer) O.surFermer();
}
function ouvrir(donnees, options) {
  if (racine) ferme(); O = options || {}; charge(donnees || {}); if (!N) return null;
  origine = document.activeElement; memo = {}; blocs = {}; courant = null; e = -1; defil = 0; vue = 0; avance = 0; verrou = 0; suspendu = false; lit = !!O.lecture; toutes = !!O.sigComplet; var moi = ++cle;
  racine = document.createElement("div"); racine.className = "presentation-comptes"; racine.tabIndex = -1; racine.setAttribute("role", "dialog"); racine.setAttribute("aria-modal", "true"); racine.setAttribute("aria-label", "Présentation des comptes" + (D.nom ? ", " + D.nom : ""));
  racine.innerHTML = '<div class="pc-scene"><div class="pc-blocs" aria-hidden="true"></div><span class="pc-regle" aria-hidden="true"></span></div><div class="pc-calc" role="dialog" aria-label="Le calcul" tabindex="-1" hidden></div>' +
    '<div class="pc-bande"><div><button type="button" class="pc-lecture"></button><button type="button" class="pc-calcul" aria-expanded="false"><span class="pc-long">Voir le calcul</span><span class="pc-court">Calcul</span></button><span class="pc-no"></span></div><button type="button" class="pc-suite" aria-label="Écran suivant">' + ic("suite") + '</button><div class="pc-droite"><button type="button" class="pc-comptes" aria-label="Voir les comptes">' + ic("livre") + '<span class="pc-long">Voir les comptes</span><span class="pc-court">Comptes</span></button><button type="button" class="pc-fermer" aria-label="Fermer la présentation" title="Fermer">' + ic("croix") + '</button></div></div><p class="pc-cache pc-dit" aria-live="polite"></p>';
  document.body.appendChild(racine); document.documentElement.classList.add("pc-ouverte"); scene = q_("scene"); couche = q_("blocs"); regle = q_("regle");
  q_("suite").onclick = function () { pas(1); }; q_("lecture").onclick = function () { lit = !lit; avance = 0; q_("suite").style.setProperty("--m", 0); boutonLecture(); }; q_("fermer").onclick = ferme; q_("calcul").onclick = function () { if (q_("calc").hidden) ouvreCalcul(); else fermeCalcul(); };
  q_("comptes").onclick = function () { if (lit) { lit = false; avance = 0; boutonLecture(); } if (O.surComptes) O.surComptes(E[e].id); };
  racine.addEventListener("click", function (c) { if (!c.target.closest(".pc-calc, .pc-calcul")) fermeCalcul(); }); racine.addEventListener("wheel", molette, { passive: true }); racine.addEventListener("touchstart", pose1, { passive: true }); racine.addEventListener("touchend", leve);
  addEventListener("resize", retaille); document.addEventListener("focusin", garde); document.addEventListener("keydown", touche, true); horloge = setInterval(bat, 100);
  var d = typeof O.depart === "string" ? E.findIndex(function (x) { return x.id === O.depart; }) : O.depart || 0; boutonLecture(); va(Math.max(0, d), true); racine.focus();
  // La police peut arriver après l'ouverture : les textes sont alors mesurés de nouveau.
  if (document.fonts) document.fonts.load("500 20px 'Inter Tight'").then(function () { return document.fonts.ready; }).then(function () { if (racine && moi === cle) { memo = {}; va(e, true); racine.dataset.pret = 1; } });
  var mien = function (f) { return function (a) { if (racine && moi === cle) return f(a); }; };
  return {
    ferme: mien(ferme), ecran: mien(function () { return E[e].id; }), va: mien(function (i) { va(typeof i === "string" ? Math.max(0, E.findIndex(function (x) { return x.id === i; })) : i, true); }),
    // Pendant que la page montre les comptes : la présentation ne répond plus, mais reste derrière la fenêtre (rien de la page ne se voit) ;
    // suspend(true) la retire, si les comptes s'ouvrent dans la page elle-même.
    suspend: mien(function (retire) { suspendu = true; lit = false; boutonLecture(); racine.hidden = !!retire; if (retire) document.documentElement.classList.remove("pc-ouverte"); }),
    reprend: mien(function () { suspendu = false; racine.hidden = false; document.documentElement.classList.add("pc-ouverte"); va(e, true); q_("comptes").focus(); }),
    etat: mien(function () { return { e: e, N: N, id: E[e].id, x: E[e], deux: !!S.deux, lecture: lit, blocs: S.b, z: S.z }; })
  };
}
window.VuePresentation = { ouvrir: ouvrir };
})();
