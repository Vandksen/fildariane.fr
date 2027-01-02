/* Minotaure — présentation des points relevés : un point par écran (ce qui est relevé, l'écriture, la règle de contrôle,
   la règle de droit), et le PDF de justification, en A4 paysage. Sur le modèle de la Présentation des comptes.
   Rien n'est recalculé : les points viennent du moteur, les règles du catalogue, tous deux donnés par la page.
   Le PDF peut être montré au client : il ne porte jamais de pièce jointe.

     PointsMinotaure.droit(reference, comptes, debut, fin)  → promesse : [{ nom, texte, suite, lien, source }]
     PointsMinotaure.ouvrir(donnees, { surEcriture, surFermer })
     PointsMinotaure.pdf(donnees)               → { nom, pages, octets, telecharger }
   donnees : { nom, fichier, exercice, debut, fin (dates AAAAMMJJ), provisoire, compte: { Rouge, Jaune, Vert }, groupes: [{ id, titre, importance, cycle, controle,
     pourquoi, regle, reference, droit, piece, points: [{ sujet, probleme, montant, calcul: { lignes, texte }, ecritures: [{ titre, lignes, reste }], liste, nb, traite, note }] }] } */
(function () {
  "use strict";
  var NB = "\u00a0", ETAT = { Rouge: "À corriger", Jaune: "À vérifier", Vert: "À améliorer" };
  var DIRE = { Rouge: "Une règle n'est pas respectée, ou un solde est anormal.", Jaune: "Le point peut être justifié, avec une pièce.", Vert: "Rien n'est faux : la tenue ou la présentation peut être améliorée." };
  function pl(n, un, des) { return n.toLocaleString("fr-FR") + NB + (n > 1 ? des : un); }
  function eur(c) { return (c < 0 ? "−" + NB : "") + (Math.abs(c) / 100).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+,)/g, NB) + NB + "€"; }
  function T(s) { return String(s == null ? "" : s).replace(/\u202f/g, NB).replace(/ ([€%:;?!»])/g, NB + "$1").replace(/« /g, "«" + NB).replace(/(\d) (?=\d{3}(\D|$))/g, "$1" + NB); }

  /* 10. La règle de droit. Le PCG est cité mot pour mot, depuis le texte du site (reglement-pcg-donnees.js) ; les autres textes,
     depuis droit-textes.js, extrait des codes officiels et du BOFiP par scripts/droit-textes.js ; sinon la référence seule : jamais un texte écrit de mémoire. */
  var attentes = {};
  function charge(src, test) {
    if (test()) return Promise.resolve();
    return attentes[src] || (attentes[src] = new Promise(function (ok) { var s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = function () { delete attentes[src]; ok(); }; document.head.appendChild(s); }));
  }
  var pcg = null;
  function article(num) {
    var R = window.REGLEMENT_PCG; if (!R) return null;
    if (pcg === null) pcg = R.pages.slice(8).join("\n");   // après le sommaire
    var m = new RegExp("^Art\\.? ?" + num + "(?!\\d)[ \\t]*", "gm"), x, P = [];
    while (!P.length && (x = m.exec(pcg))) P = alineas(x);   // la liste d'un chapitre peut nommer l'article avant son texte
    return P.length ? P : null;
  }
  function alineas(m) {
    var t = pcg.slice(m.index + m[0].length), f = /^(Art\.? ?\d{3,4}-\d+|(Sous-section|Section|SECTION|Chapitre|CHAPITRE|TITRE|Titre|Livre|LIVRE) [IVXLC\d]+\b)/m.exec(t);
    if (f) t = t.slice(0, f.index);
    var P = [], c = "";
    t.split("\n").forEach(function (l) {   // lignes de la page remises bout à bout, une puce par alinéa
      l = l.trim(); if (!l || /^\d{1,3}$/.test(l)) return;
      if (c && (/^[•o–-] |^\d+[.)] /.test(l) || /[.;:]$/.test(c) || /^\d{2,3} : /.test(c))) { P.push(c); c = ""; }
      c = c ? c + " " + l : l;
    });
    if (c) P.push(c);
    return P;
  }
  // Un article long est coupé à la fin d'un alinéa ; l'alinéa qui nomme le compte du point passe d'abord s'il est plus loin.
  function extrait(P, comptes, soldes) {   // soldes : pour un solde anormal, l'alinéa qui parle des soldes passe avant
    var max = 620, n = 0, i = 0, l = [], long = P.join(" ").length;
    while (i < P.length && (!l.length || n + P[i].length <= max)) { n += P[i].length; l.push(P[i++]); }
    if (i < P.length) {
      var k = P.slice(i).filter(function (p) { return comptes.some(function (c) { return new RegExp("compte[s]? (?:\\d+, )*" + c + "(?!\\d)").test(p); }); })[0], s = soldes && P.filter(function (p) { return /^Les soldes (débiteurs|créditeurs)/.test(p); })[0];
      k = s || k;
      if (k && k.length <= max) {
        l = P[0].length + k.length <= max ? [P[0], "[…]", k] : [k];
        // Un alinéa qui annonce une liste est cité avec elle.
        if (/:$/.test(k)) for (var q = P.indexOf(k) + 1, t = l.join(" ").length; q < P.length && /^[•o–-] /.test(P[q]) && t + P[q].length <= max; q++) { l.push(P[q]); t += P[q].length; }
      }
    }
    return { texte: l, suite: l.join(" ").length < long };
  }
  function decoupe(ref) {   // « PCG art. 1214-41, 1214-49 ; CGI art. 271 » → références séparées
    // Un point-virgule entre parenthèses ne sépare rien ; un nom de fichier du cabinet n'est pas une référence.
    return String(ref || "").split(/\s*;\s*(?![^()]*\))/).filter(function (r) { return r && !/\.(pdf|md|xlsx?)$/i.test(r); });
  }
  // Les articles d'une référence hors PCG : [{ cle: "cgi|39-1-3°", nom: "CGI, article 39-1-3°" }]. Sert aussi à scripts/droit-textes.js.
  var CODES = [["cgi2", /^CGI ann\. II art\. /, "CGI, annexe II"], ["cgi3", /^(CGI )?ann\. III art\. /, "CGI, annexe III"], ["cgi", /^CGI art\. /, "CGI"], ["cibs", /^CIBS art\. /, "CIBS"], ["lpf", /^LPF art\. /, "Livre des procédures fiscales"], ["ccom", /^C\. com\. art\. /, "Code de commerce"], ["cciv", /^C\. civ\. art\. /, "Code civil"], ["cass", /^C\. assur\. art\. /, "Code des assurances"], ["cmf", /^C\. monét\. fin\. art\. /, "Code monétaire et financier"], ["ctrav", /^C\. trav\. art\. /, "Code du travail"], ["cpi", /^CPI art\. /, "Code de la propriété intellectuelle"], ["csp", /^CSP art\. /, "Code de la santé publique"], ["css", /^CSS art\. /, "Code de la sécurité sociale"], ["ccom", /^(?=[LRD] \d)/, "Code de commerce"]];
  var ABSENT = { 1: "Cet article n'est plus dans le code en vigueur au 1er janvier 2027. Lire la version applicable à l'exercice.",
    2: "Cet article n'est plus dans le code en vigueur au 1er janvier 2027 : la TVA a rejoint le code des impositions sur les biens et services (ordonnance n° 2025-1247). Lire la version applicable à l'exercice." };
  // La TVA est passée du CGI au CIBS le 1er janvier 2027 : « CGI art. 271 (jusqu'au 31/12/2026) ; CIBS art. L 221-2 (depuis le 01/01/2027) ».
  // La présentation cite le texte de l'exercice ; les deux s'il est à cheval. « cgi@2026|… » : version au 31/12/2026.
  function periode(r) { return /\(jusqu'au 31\/12\/2026\)/.test(r) ? "avant" : /\(depuis le 01\/01\/2027\)/.test(r) ? "depuis" : ""; }
  function cles(r) {
    var b = /^(?:Barème kilométrique )?(BOI-[A-Z0-9-]+)(?: § (\d+))?/.exec(r); if (b) return [{ cle: "bofip|" + b[1] + (b[2] ? "|" + b[2] : ""), nom: b[1] + (b[2] ? ", § " + b[2] : "") }];
    var c = CODES.filter(function (x) { return x[1].test(r); })[0]; if (!c) return [];
    var l = [];
    r.replace(c[1], "").replace(/\s*\([^)]*(\)|$)/g, "").split(/,\s*/).forEach(function (p) {
      p = p.trim(); var e = /^(\d+) à (\d+)$/.exec(p), i; if (!p) return;
      if (e) { for (i = +e[1]; i <= +e[2]; i++) l.push(String(i)); return; }
      if (l.length && /^\d$/.test(p)) { l[l.length - 1] += "-" + p; return; }   // « 272, 2 »
      l.push(p.replace(/-[a-z] et [a-z]$/, "").replace(/ et .*$/, ""));
    });
    var code = c[0] + (periode(r) === "avant" ? "@2026" : "");
    return l.map(function (p) { return { cle: code + "|" + p, nom: c[2] + ", article " + p.replace(/^([LRD]) /, "$1. ") }; });
  }
  function droit(reference, comptes, debut, fin) {
    var avant = !debut || debut < "20270101", apres = !fin || fin >= "20270101", cheval = avant && apres;
    var R = decoupe(reference).filter(function (r) { var q = periode(r); return q === "avant" ? avant : q === "depuis" ? apres : true; }), pc = R.some(function (r) { return /PCG/.test(r); }), autres = R.some(function (r) { return cles(r).length; });
    comptes = (comptes || []).reduce(function (a, c) { c = String(c).replace(/0+$/, ""); for (var n = Math.min(5, c.length); n >= 3; n--) a.push(c.slice(0, n)); return a; }, []);
    return Promise.all([pc ? charge("reglement-pcg-donnees.js", function () { return !!window.REGLEMENT_PCG; }) : null, autres ? charge("droit-textes.js", function () { return !!window.DROIT_TEXTES; }) : null]).then(function () {
      var l = [], dansPcg = false, D = window.DROIT_TEXTES || { textes: {} };
      R.forEach(function (r) {
        dansPcg = /PCG/.test(r) || dansPcg && /^art\. \d{3,4}-\d/.test(r);
        if (dansPcg) {
          var nums = r.match(/\b\d{3,4}-\d+\b/g) || [], mis = 0;
          // « (selon le compte) » : seulement l'article des comptes du point (1214-40 pour un compte 401).
          if (/\(selon le compte\)/.test(r)) { nums = nums.filter(function (n) { return comptes.some(function (c) { return c.slice(0, 2) === n.split("-")[1]; }); }); if (!nums.length) return; }
          nums.forEach(function (n) {
            var P = article(n); if (!P) return; var x = extrait(P, comptes, /\(selon le compte\)/.test(r)); mis++;
            l.push({ nom: "PCG, article " + n, texte: x.texte, suite: x.suite, lien: "reglement-pcg.html#art=" + n, source: "Règlement ANC n° 2014-03, version au 1er janvier 2026" });
          });
          if (mis !== nums.length || !mis) l.push({ nom: r, texte: null });
          return;
        }
        var K = cles(r); if (!K.length) { l.push({ nom: r, texte: null }); return; }
        var quand = !cheval ? "" : periode(r) === "avant" ? " (jusqu'au 31/12/2026)" : periode(r) ? " (depuis le 01/01/2027)" : "";
        K.forEach(function (k) { var t = !apres && D.textes[k.cle.replace("|", "@2026|")] || D.textes[k.cle]; k.nom += quand; l.push(t ? { nom: k.nom, texte: t[0], suite: !!t[1], lien: t[2], source: t[3] } : { nom: k.nom, texte: null, note: ABSENT[(D.absents || {})[k.cle]] }); });
      });
      return l;
    });
  }

  /* 20. Les écrans */
  function el(n, c, t) { var e = document.createElement(n); if (c) e.className = c; if (t != null) e.textContent = T(t); return e; }
  function bouton(c, t, f) { var b = el("button", c, t); b.type = "button"; b.addEventListener("click", f); return b; }
  function pastille(i) { return el("span", "mp-etat mp-" + i, ETAT[i]); }
  function tableau(L, tout, somme) {   // tout : chaque ligne porte aussi sa date et sa pièce ; somme : total de l'écriture entière
    var k = el("div", "mp-cadre"), t = el("table", "mp-ecriture"), h = el("tr"), b = el("tbody"), H = el("thead"), mixte = L.some(function (l) { return l.cite; }) && L.some(function (l) { return !l.cite; }), d = 0, c = 0;
    (tout ? ["Date", "Pièce"] : []).concat(["Compte", "Libellé", "Débit", "Crédit"]).forEach(function (x) { var e = el("th", /bit$/.test(x) || x === "Crédit" ? "d" : "", x); e.scope = "col"; h.appendChild(e); });
    H.appendChild(h); t.appendChild(H);
    L.forEach(function (l) {
      var r = el("tr", mixte && l.cite ? "cite" : ""), n = el("td"); d += l.debit; c += l.credit;
      if (tout) { r.appendChild(el("td", "", l.date)); r.appendChild(el("td", "", l.piece)); }
      n.appendChild(el("b", "", l.compte)); if (l.nom) n.appendChild(el("small", "", l.nom)); r.appendChild(n);
      var q = el("td", "", l.libelle); if (mixte && l.cite) q.appendChild(el("span", "mp-cache", " (ligne relevée)")); r.appendChild(q);
      r.appendChild(el("td", "d", l.debit ? eur(l.debit) : "")); r.appendChild(el("td", "d", l.credit ? eur(l.credit) : "")); b.appendChild(r);
    });
    if (somme) { var f = el("tr", "somme"), g = el("td", "", "Total"); g.colSpan = 2; f.appendChild(g); f.appendChild(el("td", "d", eur(d))); f.appendChild(el("td", "d", eur(c))); b.appendChild(f); }
    t.appendChild(b); k.appendChild(t); k.tabIndex = -1; return k;
  }
  function calcul(c) {
    var t = el("table", "mp-calcul"), b = el("tbody");
    c.forEach(function (l) { var r = el("tr", l[0] === "=" ? "total" : ""); r.appendChild(el("td", "s", l[0])); r.appendChild(el("td", "", l[1] + (l[3] ? " (" + l[3] + ")" : ""))); r.appendChild(el("td", "d", typeof l[2] === "number" ? eur(l[2]) : l[2] == null ? "" : String(l[2]))); b.appendChild(r); });
    t.appendChild(b); return t;
  }
  function bloc(n, titre) { var s = el("section", "mp-bloc"), h = el("h3"); h.appendChild(el("span", "mp-n", String(n))); h.appendChild(document.createTextNode(titre)); s.appendChild(h); return s; }
  function texteDroit(z, g) {
    if (!g.reference) { z.appendChild(el("p", "", "Aucun texte n'est cité pour ce contrôle : c'est une règle de bonne tenue, suivie par le cabinet.")); return; }
    if (!g.droit) { z.appendChild(el("p", "mp-attente", "Lecture du texte…")); return; }
    g.droit.forEach(function (d) {
      var k = el("div", "mp-texte"); k.appendChild(el("p", "mp-ref", d.nom));
      if (d.texte) { var q = el("blockquote"); d.texte.forEach(function (p) { q.appendChild(el("p", "", p)); }); k.appendChild(q); var f = el("p", "mp-source", (d.suite ? "Extrait. " : "") + d.source + ". "); if (d.lien) { var a = el("a", "", d.suite ? "Lire l'article entier" : "Ouvrir le texte"); a.href = d.lien; a.target = "_blank"; a.rel = "noopener"; f.appendChild(a); } k.appendChild(f); }
      if (d.note) k.appendChild(el("p", "mp-source", d.note));
      z.appendChild(k);
    });
    if (g.droit.some(function (d) { return !d.texte && !d.note; })) z.appendChild(el("p", "mp-source", "Sans citation : seule la référence est donnée, le texte est à lire à sa source."));
  }

  var racine = null, D, O, pas, ici, origine, toucheX;
  function q(s) { return racine.querySelector(s); }
  function etapes(d) { var l = [{ t: "couverture" }]; d.groupes.forEach(function (g, i) { g.points.forEach(function (p, j) { l.push({ t: "point", g: g, i: i, p: p, j: j }); }); }); l.push({ t: "fin" }); return l; }
  function total(d) { return d.groupes.reduce(function (n, g) { return n + g.points.length; }, 0); }
  function couverture(z) {
    z.className = "mp-page mp-couverture";
    z.appendChild(el("p", "mp-sur", D.provisoire ? "Contrôle provisoire du fichier des écritures" : "Contrôle du fichier des écritures"));
    z.appendChild(el("h2", "", D.nom || "Les points relevés"));
    z.appendChild(el("p", "mp-phrase", "Exercice du " + D.exercice + ". " + pl(total(D), "point présenté", "points présentés") + ", pour " + pl(D.groupes.length, "contrôle", "contrôles") + "."));
    var u = el("ul", "mp-comptes"); ["Rouge", "Jaune", "Vert"].forEach(function (i) { var n = 0; D.groupes.forEach(function (g) { g.points.forEach(function (p) { if (p.importance === i) n++; }); }); if (!n) return; var li = el("li"); li.appendChild(el("b", "", String(n))); li.appendChild(pastille(i)); li.appendChild(el("span", "", DIRE[i])); u.appendChild(li); }); z.appendChild(u);
    z.appendChild(el("p", "mp-lecture", "Pour chaque point : ce qui est relevé, l'écriture, la règle de contrôle, puis la règle de droit."));
  }
  function ecranPoint(z, x) {
    var g = x.g, p = x.p; z.className = "mp-page";
    var t = el("div", "mp-tete"), s = el("p", "mp-sur"); s.appendChild(pastille(p.importance)); s.appendChild(document.createTextNode(T(g.id + " · " + g.cycle + (g.points.length > 1 ? " · point " + (x.j + 1) + " sur " + g.points.length : "") + (p.traite ? " · traité" : "")))); t.appendChild(s);
    var h = el("div", "mp-titre"); h.appendChild(el("h2", "", g.titre)); if (p.montant != null) h.appendChild(el("p", "mp-montant", eur(p.montant))); t.appendChild(h);
    var f = el("p", "mp-phrase"); f.appendChild(el("strong", "", p.sujet + " : ")); f.appendChild(document.createTextNode(T(p.probleme))); t.appendChild(f); z.appendChild(t);
    var c = el("div", "mp-deux"), a = el("div"), b = el("div"), n = 1;
    var e = bloc(n++, p.ecritures.length > 1 ? "Les écritures" : p.liste ? "Les lignes relevées" : p.ecritures.length ? "L'écriture" : "Ce que disent les comptes");
    p.ecritures.forEach(function (w) { e.appendChild(el("p", "mp-legende", w.titre)); e.appendChild(tableau(w.lignes, false, !w.reste)); if (w.reste) e.appendChild(el("p", "mp-source", "Et " + pl(w.reste, "autre ligne", "autres lignes") + " dans cette écriture.")); });
    if (p.liste) { e.appendChild(tableau(p.liste.slice(0, 12), true)); if (p.nb > Math.min(12, p.liste.length)) e.appendChild(el("p", "mp-source", "Les " + Math.min(12, p.liste.length) + " premières lignes sur " + p.nb.toLocaleString("fr-FR") + ".")); }
    if (!p.ecritures.length && !p.liste) e.appendChild(el("p", "", p.calcul && p.calcul.lignes ? "Ce point porte sur des totaux, pas sur une écriture précise. Voici le calcul." : p.montant == null && !p.calcul ? "Aucune écriture n'est à montrer : le contrôle relève une absence, ou un élément du fichier lui-même." : "Ce point porte sur un solde, pas sur une écriture précise."));
    if (p.calcul && p.calcul.lignes) { if (p.ecritures.length || p.liste) e.appendChild(el("p", "mp-legende", "Le calcul")); e.appendChild(calcul(p.calcul.lignes)); } else if (p.calcul && p.calcul.texte && !p.ecritures.length && !p.liste) e.appendChild(el("p", "", p.calcul.texte));
    a.appendChild(e);
    if (g.piece || p.note) { var k = bloc(n++, "Pour conclure"); if (g.piece) k.appendChild(el("p", "", "Pièce à demander : " + g.piece + ".")); if (p.note) k.appendChild(el("p", "", "Note : " + p.note)); }
    var r = bloc(n++, "La règle de contrôle"); r.appendChild(el("p", "", g.controle)); if (g.pourquoi) { r.appendChild(el("p", "mp-legende", "Pourquoi c'est important")); r.appendChild(el("p", "", g.pourquoi)); }
    if (g.regle && g.regle !== g.controle) { var m = el("details"); m.appendChild(el("summary", "", "La règle complète du cabinet")); m.appendChild(el("p", "", g.regle)); r.appendChild(m); }
    b.appendChild(r);
    var v = bloc(n++, "La règle de droit"); texteDroit(v, g); b.appendChild(v);
    if (k) a.appendChild(k);
    // Numéros dans l'ordre de lecture : écriture, règles, conclusion.
    [e, r, v, k].filter(Boolean).forEach(function (w, i) { w.querySelector(".mp-n").textContent = i + 1; });
    c.appendChild(a); c.appendChild(b); z.appendChild(c);
  }
  function ouvert(g) { return g.points.some(function (p) { return !p.traite; }); }
  function pieces(d) { var vu = {}, l = []; d.groupes.forEach(function (g) { if (!g.piece || !ouvert(g)) return; if (!vu[g.piece]) l.push(vu[g.piece] = { piece: g.piece, pour: [] }); vu[g.piece].pour.push(g.titre); }); return l; }
  function fin(z) {
    z.className = "mp-page"; var P = pieces(D);
    z.appendChild(el("h2", "", "Ce qu'il reste à faire"));
    var c = el("div", "mp-deux"), a = el("section", "mp-bloc"), b = el("section", "mp-bloc");
    a.appendChild(el("h3", "", "Les contrôles à reprendre")); var u = el("ul", "mp-liste"); D.groupes.filter(ouvert).forEach(function (g) { var li = el("li"); li.appendChild(pastille(g.importance)); li.appendChild(el("span", "", g.titre + (g.points.length > 1 ? " (" + g.points.length + " points)" : ""))); u.appendChild(li); }); a.appendChild(u);
    b.appendChild(el("h3", "", "Les pièces à demander")); if (P.length) { var w = el("ul", "mp-liste"); P.forEach(function (x) { var li = el("li"), s = el("span", "", x.piece); s.appendChild(el("small", "", "Pour : " + x.pour.join(", "))); li.appendChild(s); w.appendChild(li); }); b.appendChild(w); } else b.appendChild(el("p", "", "Aucune pièce n'est demandée pour ces points."));
    c.appendChild(a); c.appendChild(b); z.appendChild(c);
  }
  function dessine(annonce) {
    var x = pas[ici], z = el("div"), s = q(".mp-scene");
    if (x.t === "couverture") couverture(z); else if (x.t === "fin") fin(z); else ecranPoint(z, x);
    s.textContent = ""; s.appendChild(z); s.scrollTop = 0;
    q(".mp-no").textContent = x.t === "point" ? "Point " + ici + " sur " + (pas.length - 2) : x.t === "fin" ? "Conclusion" : "Couverture";
    q(".mp-avant").disabled = !ici; q(".mp-apres").disabled = ici === pas.length - 1; q(".mp-barre i").style.width = 100 * ici / (pas.length - 1) + "%";
    var e = x.t === "point" && premiere(x.p); q(".mp-livre").hidden = !(e && O.surEcriture);
    if (annonce) q(".mp-dit").textContent = (x.t === "point" ? q(".mp-no").textContent + ". " : "") + z.querySelector("h2").textContent;
    if (x.t === "point" && x.g.reference && !x.g.droit) lisDroit(x.g, D).then(function () { if (racine && pas[ici] === x) dessine(); });
  }
  function premiere(p) { var l = p.ecritures.length ? p.ecritures[0].lignes : p.liste || []; return l.filter(function (y) { return y.cite; })[0] || l[0]; }
  function lisDroit(g, d) { if (g.droit || !g.reference) return Promise.resolve(); var c = []; g.points.forEach(function (p) { var n = /^\d{3,}/.exec(p.sujet || ""); if (n) c.push(n[0]); (p.liste || []).concat.apply(p.liste || [], p.ecritures.map(function (e) { return e.lignes; })).forEach(function (l) { if (l.cite) c.push(l.numero); }); }); return droit(g.reference, c, d.debut, d.fin).then(function (t) { g.droit = t; }); }
  function va(i) { i = Math.max(0, Math.min(pas.length - 1, i)); if (i === ici) return; ici = i; sommaire(false); dessine(true); if (document.activeElement && document.activeElement.disabled || !racine.contains(document.activeElement)) racine.focus(); }
  function sommaire(ouvre) {
    var s = q(".mp-sommaire"), b = q(".mp-plan"); if (s.hidden === !ouvre) return; s.hidden = !ouvre; b.setAttribute("aria-expanded", String(ouvre)); if (!ouvre) { if (s.contains(document.activeElement)) b.focus(); return; }
    s.textContent = ""; s.appendChild(el("h3", "", "Sommaire")); var u = el("ul", "mp-liste"), n = 1, cible = null;
    D.groupes.forEach(function (g) { var k = n, li = el("li"), c = bouton(ici >= k && ici < k + g.points.length ? "ici" : "", "", function () { va(k); }); c.appendChild(pastille(g.importance)); c.appendChild(el("span", "", g.titre + (g.points.length > 1 ? " (" + g.points.length + ")" : ""))); if (c.className) { c.setAttribute("aria-current", "true"); cible = c; } li.appendChild(c); u.appendChild(li); n += g.points.length; });
    s.appendChild(u); (cible || u.querySelector("button")).focus();
  }
  function dessus() { return Array.prototype.some.call(document.querySelectorAll("dialog[open]"), function (d) { return !racine.contains(d); }); }
  function touche(k) {
    if (!racine || dessus()) return; k.stopPropagation();   // les raccourcis du site ne jouent pas derrière le calque
    if (k.key === "Escape") { k.preventDefault(); if (!q(".mp-sommaire").hidden) sommaire(false); else ferme(); return; }
    if (k.key === "Tab") { var l = Array.prototype.filter.call(racine.querySelectorAll("button, a[href], summary"), function (b) { return !b.disabled && b.getClientRects().length; }), i = l.indexOf(document.activeElement); if (k.shiftKey ? i <= 0 : i === l.length - 1) { k.preventDefault(); l[k.shiftKey ? l.length - 1 : 0].focus(); } return; }
    if (k.altKey || k.ctrlKey || k.metaKey || !q(".mp-sommaire").hidden) return;
    var s = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[k.key], sc = q(".mp-scene");
    if (k.key === " " && !/BUTTON|SUMMARY|A/.test(document.activeElement.tagName)) s = k.shiftKey ? -1 : 1;
    if (s) { k.preventDefault(); va(ici + s); } else if (k.key === "Home" || k.key === "End") { k.preventDefault(); va(k.key === "Home" ? 0 : pas.length - 1); }
    else if (k.key === "ArrowDown" || k.key === "ArrowUp") { k.preventDefault(); sc.scrollBy(0, k.key === "ArrowDown" ? 80 : -80); }
  }
  function garde(f) { if (racine && !dessus() && !racine.contains(f.target)) racine.focus(); }
  function ferme() {
    if (!racine) return; document.removeEventListener("keydown", touche, true); document.removeEventListener("focusin", garde); racine.remove(); racine = null; document.documentElement.classList.remove("mp-ouverte");
    if (origine && origine.isConnected && origine.focus) origine.focus(); if (O.surFermer) O.surFermer();
  }
  function trace(d) { return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  function ouvrir(donnees, options) {
    if (racine) ferme(); D = donnees; O = options || {}; if (!D.groupes.length) return; pas = etapes(D); ici = 0; origine = document.activeElement;
    racine = el("div", "mp"); racine.tabIndex = -1; racine.setAttribute("role", "dialog"); racine.setAttribute("aria-modal", "true"); racine.setAttribute("aria-label", "Présentation des points relevés");
    racine.innerHTML = '<div class="mp-barre" aria-hidden="true"><i></i></div><div class="mp-scene"></div><aside class="mp-sommaire" aria-label="Sommaire" hidden></aside><div class="mp-bande"><div><button type="button" class="mp-plan" aria-expanded="false">Sommaire</button><span class="mp-no"></span></div>' +
      '<div><button type="button" class="mp-avant" aria-label="Point précédent">' + trace("M15 5l-7 7 7 7") + '</button><button type="button" class="mp-apres" aria-label="Point suivant">' + trace("M9 5l7 7-7 7") + '</button></div><div><button type="button" class="mp-livre">Voir au grand livre</button><button type="button" class="mp-fermer" aria-label="Fermer la présentation" title="Fermer">' + trace("M6 6l12 12M18 6L6 18") + '</button></div></div><p class="mp-cache mp-dit" aria-live="polite"></p>';
    document.body.appendChild(racine); document.documentElement.classList.add("mp-ouverte");
    q(".mp-plan").onclick = function () { sommaire(q(".mp-sommaire").hidden); }; q(".mp-avant").onclick = function () { va(ici - 1); }; q(".mp-apres").onclick = function () { va(ici + 1); }; q(".mp-fermer").onclick = ferme; q(".mp-livre").onclick = function () { O.surEcriture(premiere(pas[ici].p)); };
    var sc = q(".mp-scene"); sc.addEventListener("click", function () { sommaire(false); });
    // Au doigt : un glissement de côté change de point ; de haut en bas, l'écran défile.
    sc.addEventListener("touchstart", function (t) { toucheX = t.touches.length > 1 || t.target.closest(".mp-cadre") && t.target.closest(".mp-cadre").scrollWidth > t.target.closest(".mp-cadre").clientWidth + 2 ? null : [t.touches[0].clientX, t.touches[0].clientY]; }, { passive: true });
    sc.addEventListener("touchend", function (t) { if (!toucheX) return; var x = toucheX[0] - t.changedTouches[0].clientX, y = toucheX[1] - t.changedTouches[0].clientY; if (Math.abs(x) > 60 && Math.abs(x) > 2 * Math.abs(y)) va(ici + (x > 0 ? 1 : -1)); });
    document.addEventListener("keydown", touche, true); document.addEventListener("focusin", garde); dessine(); racine.focus();
  }

  /* 30. Le PDF de justification. pdf.js écrit dans une page debout : on dessine plus bas, puis chaque page est basculée en paysage. */
  var L = 842, H = 595, DEC = 842 - 595, G = 42, DR = L - G, BAS = 548, LARG = DR - G;
  function net(s) { return T(s).replace(/→/g, "vers").replace(/−/g, "–").replace(/≥/g, "au moins").replace(/≤/g, "au plus").replace(/[\u2010\u2011]/g, "-").replace(/\u2015/g, "–"); }
  function pdf(d) {
    var M = window.MiniPdf, doc = M.creer(), y, titreCourant = "", bleu = "bleu", coul = { Rouge: "rouge", Jaune: "consomme", Vert: "vert" };
    doc.paysage = true;   // place de la mention de protection (pdf.js)
    function ecrit(x, yy, t, o) { doc.texte(x, yy + DEC, net(t), o); }
    function lignes(t, w, s, g) { return M.couper(net(t), w, s, g); }
    function page(suite) { if (y != null) doc.nouvellePage(); y = 46; if (suite) { ecrit(G, y, titreCourant + " (suite)", { taille: 11, gras: true, couleur: "gris" }); y += 20; } }
    function place(h) { if (y + h > BAS) page(true); }
    function para(t, o) { o = Object.assign({ taille: 10, x: G, l: LARG }, o); var p = o.taille * 1.42; lignes(t, o.l, o.taille, o.gras).forEach(function (q) { place(p); ecrit(o.x, y, q, o); y += p; }); }
    function inter(t, h) { place(h || 50);   // h : place à garder sous le titre, pour qu'il ne reste pas seul en bas
      y += 8; ecrit(G, y, t, { taille: 11.5, gras: true, couleur: bleu }); y += 17; }
    function table(C, R, o) {   // C : [titre, largeur, à droite] ; R : { c: cellules, g: gras, f: fond }
      var s = 9, pas = 12.2;
      function tete() { var x = G; doc.rectangle(G, y - 10 + DEC, LARG, 16, "fond"); C.forEach(function (c) { ecrit(c[2] ? x + c[1] - 6 : x + 6, y + 1, c[0], { taille: 8.5, gras: true, couleur: "gris", align: c[2] ? "droite" : "" }); x += c[1]; }); y += 18; }
      place(44); if (C[0][0] != null) tete();
      R.forEach(function (r) {
        var T_ = r.c.map(function (v, i) { return lignes(v, C[i][1] - 12, s, r.g || r.fort === i); }), h = Math.max.apply(null, T_.map(function (t) { return t.length; })) * pas + 4;
        if (y + h > BAS) { page(true); if (C[0][0] != null) tete(); }
        if (r.f) doc.rectangle(G, y - 10 + DEC, LARG, h, "fond");
        var x = G; T_.forEach(function (t, i) { t.forEach(function (q, k) { ecrit(C[i][2] ? x + C[i][1] - 6 : x + 6, y + k * pas, q, { taille: s, gras: r.g || r.fort === i, couleur: r.fort === i ? r.coul : "", align: C[i][2] ? "droite" : "" }); }); x += C[i][1]; });
        if (r.vise) renvois.push({ id: r.vise, page: doc.nbPages() - 1, x: DR - 6, y: y });
        y += h; doc.trait(G, y - 10 + DEC, DR, y - 10 + DEC, "trait", 0.4);
      });
      y += 6;
    }
    var renvois = [], ouEst = {};   // colonne « Page » du tableau des contrôles, écrite à la fin
    function ecriture(l, tout, somme) {
      var mixte = l.some(function (q) { return q.cite; }) && l.some(function (q) { return !q.cite; }), C = (tout ? [["Date", 62], ["Pièce", 82]] : []).concat([["Compte", tout ? 214 : 268], ["Libellé", tout ? 236 : 326], ["Débit", 82, 1], ["Crédit", 82, 1]]);
      var R = l.map(function (q) { return { g: mixte && q.cite, f: mixte && q.cite, c: (tout ? [q.date, q.piece] : []).concat([q.compte + (q.nom ? " " + q.nom : ""), q.libelle, q.debit ? eur(q.debit) : "", q.credit ? eur(q.credit) : ""]) }; });
      if (somme) R.push({ g: true, c: ["Total", "", eur(l.reduce(function (t, q) { return t + q.debit; }, 0)), eur(l.reduce(function (t, q) { return t + q.credit; }, 0))] });
      table(C, R);
    }
    // Couverture
    page(); var n = total(d), lg;
    doc.rectangle(0, DEC, L, H, bleu);
    ecrit(G, 92, d.provisoire ? "Contrôle provisoire du fichier des écritures" : "Contrôle du fichier des écritures", { taille: 13, couleur: "blanc" }); y = 142;
    lignes(d.nom || "Justification des points relevés", LARG, 34, true).forEach(function (q) { ecrit(G, y, q, { taille: 34, gras: true, couleur: "blanc" }); y += 42; });
    if (d.nom) { ecrit(G, y, "Justification des points relevés", { taille: 18, couleur: "blanc" }); y += 26; } ecrit(G, y, "Exercice du " + d.exercice, { taille: 12, couleur: "blanc" }); y += 46;
    ["Rouge", "Jaune", "Vert"].forEach(function (i) { var k = 0; d.groupes.forEach(function (g) { g.points.forEach(function (p) { if (p.importance === i) k++; }); }); if (!k) return; ecrit(G, y, String(k), { taille: 22, gras: true, couleur: "blanc" }); ecrit(G + 48, y - 6, ETAT[i], { taille: 12, gras: true, couleur: "blanc" }); ecrit(G + 48, y + 9, DIRE[i], { taille: 10, couleur: "blanc" }); y += 40; });
    lg = M.logoCabinet && M.logoCabinet(); if (lg) { var hl = 40, ll = hl * lg.largeur / lg.hauteur; doc.rectangle(DR - ll - 16, 40 + DEC, ll + 16, hl + 16, "blanc"); doc.image(DR - ll - 8, 48 + DEC, ll, hl, lg); }
    // Le tableau des contrôles passés, avec la page de chaque point présenté
    if (d.controles && d.controles.length) {
      var HORS = { non_evalue: ["non évalué", "non évalués"], a_la_cloture: ["en attente de la clôture", "en attente de la clôture"], sans_objet: ["sans objet pour ce dossier", "sans objet pour ce dossier"], a_mener: ["à vérifier à la main", "à vérifier à la main"] };
      var passes = d.controles.filter(function (q) { return !HORS[q.statut]; }), dits = Object.keys(HORS).map(function (k) { var v = d.controles.filter(function (q) { return q.statut === k; }).length; return v ? v + " " + HORS[k][v > 1 ? 1 : 0] : ""; }).filter(Boolean), vus = {};
      d.groupes.forEach(function (g) { vus[g.id] = 1; });
      page(); titreCourant = "Les contrôles"; y += 10; ecrit(G, y, titreCourant, { taille: 21, gras: true }); y += 24;
      para(pl(passes.length, "contrôle passé", "contrôles passés") + " sur le fichier, du plus grave au plus léger. La dernière colonne renvoie à la page qui explique le point."); y += 10;
      table([["Contrôle", 66], ["Titre", 262], ["Cycle", 140], ["Résultat", 98], ["Points", 48, 1], ["Montant principal", 100, 1], ["Page", 44, 1]], passes.map(function (q) {
        var t = { non_conforme: "rouge", alerte: "consomme", amelioration: "vert" }[q.statut];
        return { fort: t ? 3 : -1, coul: t, vise: vus[q.id] && q.id, c: [q.id, q.titre, q.cycle, q.dit, q.points ? String(q.points) : "", q.montant == null ? "" : eur(q.montant), ""] };
      }));
      if (dits.length) para("Autres contrôles : " + dits.join(", ") + ".", { taille: 9, couleur: "gris" });
    }
    // Une page par contrôle
    d.groupes.forEach(function (g) {
      page(); titreCourant = g.titre; ouEst[g.id] = doc.nbPages();
      ecrit(G, y, ETAT[g.importance], { taille: 10, gras: true, couleur: coul[g.importance] }); ecrit(DR, y, g.id + " · " + g.cycle, { taille: 9.5, couleur: "gris", align: "droite" }); y += 24;
      lignes(g.titre, LARG, 21, true).forEach(function (q) { ecrit(G, y, q, { taille: 21, gras: true }); y += 25; });
      var un = g.points.length === 1, num = function (p, k) { return (un ? "" : "Point " + (k + 1) + " : ") + p.sujet + (p.montant != null ? ", " + eur(p.montant) : "") + (p.traite ? " (traité)" : ""); };
      if (un) { y -= 2; para(num(g.points[0]), { taille: 11, gras: true }); para(g.points[0].probleme, { taille: 11 }); corps(g.points[0]); if (g.piece) { y += 6; para("Pièce à demander : " + g.piece + ".", { gras: true }); } }
      inter("La règle de contrôle"); para(g.controle); if (g.pourquoi) para("Pourquoi : " + g.pourquoi, { couleur: "gris" });
      inter("La règle de droit", g.reference ? 84 : 50);
      if (!g.reference) para("Aucun texte n'est cité pour ce contrôle : c'est une règle de bonne tenue, suivie par le cabinet.");
      (g.droit || []).forEach(function (q) {
        place(q.texte ? 58 : 30); para(q.nom, { gras: true });
        if (q.texte) { q.texte.forEach(function (p, i) { para((i ? "" : "« ") + p + (i === q.texte.length - 1 ? (q.suite ? " […]" : "") + " »" : ""), { x: G + 12, l: LARG - 12 }); }); para((q.suite ? "Extrait. " : "") + q.source + ".", { taille: 8.5, couleur: "gris", x: G + 12, l: LARG - 12 }); }
        if (q.note) para(q.note, { taille: 8.5, couleur: "gris", x: G + 12, l: LARG - 12 });
        y += 3;
      });
      if (!un) g.points.forEach(function (p, k) { place(90); y += 10; para(num(p, k), { taille: 11, gras: true }); para(p.probleme, { taille: 10.5 }); corps(p); });
      if (g.piece && !un) { inter("Pour conclure"); para("Pièce à demander : " + g.piece + "."); }
    });
    function corps(p) {
      if (p.ecritures.length) { inter(p.ecritures.length > 1 ? "Les écritures" : "L'écriture", 105); p.ecritures.forEach(function (w) { place(75); para(w.titre, { taille: 9, couleur: "gris" }); y += 5; ecriture(w.lignes, false, !w.reste); if (w.reste) para("Et " + pl(w.reste, "autre ligne", "autres lignes") + " dans cette écriture.", { taille: 8.5, couleur: "gris" }); }); }
      else if (p.liste) { inter("Les lignes relevées", 90); ecriture(p.liste, true); if (p.nb > p.liste.length) para("Les " + p.liste.length + " premières lignes sur " + p.nb.toLocaleString("fr-FR") + ".", { taille: 8.5, couleur: "gris" }); }
      if (p.calcul && p.calcul.lignes) { inter("Le calcul", 40 + 16.2 * Math.min(4, p.calcul.lignes.length)); table([[null, 24], [null, LARG - 24 - 130], [null, 130, 1]], p.calcul.lignes.map(function (l) { return { g: l[0] === "=", f: l[0] === "=", c: [l[0], l[1] + (l[3] ? " (" + l[3] + ")" : ""), typeof l[2] === "number" ? eur(l[2]) : l[2] == null ? "" : String(l[2])] }; })); }
      else if (!p.ecritures.length && !p.liste) { y += 6; para(p.calcul && p.calcul.texte || "Aucune écriture à montrer : le contrôle relève une absence, un solde ou un élément du fichier.", { couleur: "gris" }); }
      if (p.note) para("Note : " + p.note);
    }
    var P = pieces(d); if (P.length) { page(); titreCourant = "Les pièces à demander"; y += 10; ecrit(G, y, titreCourant, { taille: 21, gras: true }); y += 28; table([["Pièce", 330], ["Pour le contrôle", LARG - 330]], P.map(function (x) { return { c: [x.piece, x.pour.join(", ")] }; })); }
    var j = new Date(), N = doc.nbPages(), i, pied = [d.nom, "Fichier " + d.fichier, "Édité le " + ("0" + j.getDate()).slice(-2) + "/" + ("0" + (j.getMonth() + 1)).slice(-2) + "/" + j.getFullYear(), "Contrôles automatiques : chaque point se vérifie sur pièce avant correction"].filter(Boolean).join(" · ");
    renvois.forEach(function (v) { doc.allerPage(v.page); ecrit(v.x, v.y, String(ouEst[v.id]), { taille: 9, gras: true, couleur: bleu, align: "droite" }); });
    for (i = 0; i < N; i++) { doc.allerPage(i); ecrit(G, 574, lignes(pied, LARG - 60, 8)[0], { taille: 8, couleur: i ? "gris" : "blanc" }); ecrit(DR, 574, (i + 1) + " / " + N, { taille: 8.5, couleur: i ? "gris" : "blanc", align: "droite" }); }
    var brut = doc.octets, prets = null; doc.octets = function () { return prets || (prets = paysage(brut.call(doc))); };
    var nom = M.nomFichier("Minotaure - Justification des points - " + (d.nom || d.fichier.replace(/\.[a-z]{2,4}$/i, ""))) + ".pdf";
    return { nom: nom, pages: N, octets: doc.octets, telecharger: function () { doc.telecharger(nom); } };
  }
  // Même longueur de texte : les positions du fichier ne bougent pas.
  function paysage(o) { var a = "/MediaBox [0 0 595 842]", b = "/MediaBox [0 0 842 595]", i, j; for (i = 0; i < o.length - a.length; i++) { if (o[i] !== 47 || o[i + 1] !== 77) continue; for (j = 0; j < a.length && o[i + j] === a.charCodeAt(j); j++); if (j === a.length) for (j = 0; j < b.length; j++) o[i + j] = b.charCodeAt(j); } return o; }

  window.PointsMinotaure = { droit: droit, decoupe: decoupe, cles: cles, lisDroit: function (d) { return Promise.all(d.groupes.map(function (g) { return lisDroit(g, d); })); }, ouvrir: ouvrir, pdf: pdf };
})();
