// Onglets : transforme chaque .onglets en barre de boutons
document.querySelectorAll('.onglets').forEach(function (bloc, n) {
  var panneaux = Array.prototype.filter.call(bloc.children, function (e) { return e.classList.contains('onglet'); });
  if (!panneaux.length) return;
  var barre = document.createElement('div');
  barre.className = 'onglets-barre'; barre.setAttribute('role', 'tablist');
  panneaux.forEach(function (p, i) {
    var b = document.createElement('button');
    b.type = 'button'; b.setAttribute('role', 'tab'); b.textContent = p.dataset.label || ('Onglet ' + (i + 1));
    b.id = 'ong-' + n + '-' + i; p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', b.id);
    b.addEventListener('click', function () { choisir(i); });
    barre.appendChild(b);
  });
  bloc.insertBefore(barre, bloc.firstChild);
  function choisir(k) {
    panneaux.forEach(function (p, i) { p.hidden = i !== k; barre.children[i].setAttribute('aria-selected', i === k ? 'true' : 'false'); });
  }
  choisir(0);
});

// Sommaire : suit la lecture. L'entrée de la section ou sous-section lue est mise en valeur, et le
// sommaire défile de lui-même pour la garder visible.
var som = document.querySelector('.sommaire');
var liens = Array.prototype.slice.call(document.querySelectorAll('.sommaire a[href^="#"]'));
if (som && liens.length) {
  var cibles = liens.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
  var actuel = null, attente = false;
  var suit = function () {
    attente = false;
    var k = 0;
    for (var i = 0; i < cibles.length; i++) {
      var c = cibles[i];
      if (c && c.offsetParent !== null && c.getBoundingClientRect().top <= 120) k = i;
    }
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) k = liens.length - 1;
    var a = liens[k];
    if (a === actuel) return;
    if (actuel) { actuel.classList.remove('actif'); actuel.removeAttribute('aria-current'); }
    a.classList.add('actif'); a.setAttribute('aria-current', 'location');
    actuel = a;
    // Garder l'entrée au tiers haut du sommaire, sans faire défiler la page.
    var haut = a.offsetTop - som.clientHeight / 3;
    if (a.offsetTop < som.scrollTop + 60 || a.offsetTop + a.offsetHeight > som.scrollTop + som.clientHeight - 100) som.scrollTo({ top: Math.max(0, haut), behavior: 'smooth' });
  };
  window.addEventListener('scroll', function () { if (!attente) { attente = true; requestAnimationFrame(suit); } }, { passive: true });
  window.addEventListener('resize', suit);
  document.addEventListener('toggle', suit, true);
  suit();
}

// Ouvre le dépliant visé par un lien du sommaire
// Lien de chaque paragraphe : chaque section, sous-section et titre de la fiche a une ancre stable
// (tirée de son titre) et un bouton qui copie son adresse. Dans le site, l'adresse est celle de la
// page du wiki : https://fildariane.fr/wiki.html#fiche~ancre ; seule, l'adresse de la page + #ancre.
var ICO_LIEN = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M10 14a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1 1"/><path d="M14 10a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1-1"/></svg>';
function ancreDe(texte, prises) {
  var base = texte.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'paragraphe';
  var id = base, n = 2;
  while (prises[id] || (document.getElementById(id) && !prises['@' + id])) id = base + '-' + n++;
  prises[id] = true;
  return id;
}
function adresseDe(id) {
  var page = document.body.getAttribute('data-page') || '';
  try {
    var p = window.parent;
    if (p && p !== window && /wiki\.html$/.test(p.location.pathname)) return p.location.origin + p.location.pathname + '#' + page + '~' + id;
  } catch (e) {}
  return location.href.split('#')[0] + '#' + id;
}
var bulle = null, minuterie = null;
function annonce(texte) {
  if (!bulle) { bulle = document.createElement('div'); bulle.className = 'bulle-lien'; bulle.setAttribute('role', 'status'); document.body.appendChild(bulle); }
  bulle.textContent = texte; bulle.classList.add('vue');
  clearTimeout(minuterie); minuterie = setTimeout(function () { bulle.classList.remove('vue'); }, 1800);
}
function copie(texte) {
  if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(texte).catch(function () { return copieAncienne(texte); });
  return copieAncienne(texte);
}
function copieAncienne(texte) {
  return new Promise(function (ok, ko) {
    var t = document.createElement('textarea'); t.value = texte; t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select();
    try { document.execCommand('copy') ? ok() : ko(); } catch (e) { ko(e); } finally { t.remove(); }
  });
}
(function () {
  var contenu = document.querySelector('.contenu');
  if (!contenu) return;
  var prises = {};
  Array.prototype.forEach.call(contenu.querySelectorAll('[id]'), function (e) { prises[e.id] = true; prises['@' + e.id] = true; });
  var cibles = contenu.querySelectorAll('section.sec, details.tg, .contenu h3, .contenu h4, .contenu h5');
  Array.prototype.forEach.call(cibles, function (c) {
    var titre = c.matches('section.sec') ? c.querySelector('h2') : c.matches('details') ? c.querySelector('summary') : c;
    if (!titre || titre.querySelector('.copier-lien')) return;
    if (!c.id) c.id = ancreDe(titre.textContent, prises);
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'copier-lien';
    b.title = 'Copier le lien de ce paragraphe';
    b.setAttribute('aria-label', 'Copier le lien : ' + titre.textContent.trim());
    b.innerHTML = ICO_LIEN;
    b.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      copie(adresseDe(c.id)).then(function () { annonce('Lien copié'); }, function () { annonce('Copie impossible : ' + adresseDe(c.id)); });
    });
    var porteur = c.matches('details') ? titre.querySelector('span') || titre : titre;
    porteur.appendChild(b);
  });
})();

// Ouvre le paragraphe visé par l'adresse : ses toggles parents sont dépliés, puis il est amené en vue.
function ouvrirCible() {
  var id = decodeURIComponent(location.hash.slice(1)), c = id && document.getElementById(id);
  if (!c) return;
  for (var e = c; e; e = e.parentElement) if (e.tagName === 'DETAILS') e.open = true;
  c.scrollIntoView({ block: 'start', behavior: 'auto' });
  c.classList.add('cible'); setTimeout(function () { c.classList.remove('cible'); }, 2200);
}
window.addEventListener('hashchange', ouvrirCible); ouvrirCible();
// Les polices arrivent après le premier affichage et déplacent le texte : on recale le paragraphe visé.
if (location.hash) {
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { var id = decodeURIComponent(location.hash.slice(1)), c = id && document.getElementById(id); if (c) c.scrollIntoView({ block: 'start', behavior: 'auto' }); });
  window.addEventListener('load', function () { var id = decodeURIComponent(location.hash.slice(1)), c = id && document.getElementById(id); if (c) c.scrollIntoView({ block: 'start', behavior: 'auto' }); });
}

// Recherche du wiki : le champ du haut interroge l'index « donnees-recherche » (titres, rubriques et
// texte des sections de toutes les fiches en ligne), que la page wiki.html du site charge une fois
// (window.parent.wikiIndex). Tous les mots tapés doivent se trouver ; titre et rubrique comptent plus.
(function () {
  var champ = document.querySelector('.recherche input');
  if (!champ) return;
  var parentOk = function () { try { return window.parent !== window && window.parent.wikiIndex; } catch (e) { return null; } };
  var plat = function (s) { return (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var boite = document.createElement('div');
  boite.className = 'resultats'; boite.hidden = true; boite.setAttribute('role', 'listbox');
  champ.closest('.recherche').appendChild(boite);
  champ.setAttribute('autocomplete', 'off');
  var index = null, attente = null, choix = -1;
  // L'index garde les entités HTML des pages (&#x27;, &amp;…) : décodées une fois au chargement.
  var deco = document.createElement('textarea');
  var texte = function (h) { deco.innerHTML = h || ''; return deco.value; };
  var decode = function (d) { return (d || []).map(function (f) {
    return { p: f.p, t: texte(f.t), r: texte(f.r), s: (f.s || []).map(function (x) { return [x[0], texte(x[1]), texte(x[2])]; }) }; }); };

  // Extrait autour du premier mot trouvé, mots surlignés.
  function extrait(texte, mots) {
    var p = plat(texte), pos = -1;
    // Positions comparables : le texte « plat » garde la longueur si l'on remplace caractère par caractère.
    var q = texte.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    for (var i = 0; i < mots.length && pos < 0; i++) pos = q.replace(/[^a-z0-9]/g, ' ').indexOf(mots[i]);
    var debut = Math.max(0, pos - 60), bout = texte.slice(debut, debut + 170);
    var h = esc(bout);
    mots.forEach(function (m) {
      if (m.length < 2) return;
      h = h.replace(new RegExp('(' + m.split('').map(function (c) { return c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[\\u0300-\\u036f]?'; }).join('') + ')', 'gi'), '<mark>$1</mark>');
    });
    return (debut > 0 ? '… ' : '') + h + (debut + 170 < texte.length ? ' …' : '');
  }

  function cherche() {
    var mots = plat(champ.value).split(' ').filter(Boolean);
    choix = -1;
    if (!mots.length) { boite.hidden = true; boite.innerHTML = ''; return; }
    if (!index) { boite.hidden = false; boite.innerHTML = '<p class="res-vide">Chargement de l’index…</p>'; return; }
    var res = [], phrase = mots.join(' ');
    index.forEach(function (f) {
      var tete = plat(f.t + ' ' + f.r);
      var sections = f.s.length ? f.s : [['', '', '']];
      var trouve = [];
      sections.forEach(function (s) {
        var tout = tete + ' ' + plat(s[1] + ' ' + s[2]);
        if (!mots.every(function (m) { return tout.indexOf(m) >= 0; })) return;
        var note = (' ' + tout + ' ').indexOf(' ' + phrase + ' ') >= 0 ? 100 : 0;
        mots.forEach(function (m) { if (plat(f.t).indexOf(m) >= 0) note += 6; if (plat(s[1]).indexOf(m) >= 0) note += 4; if (plat(s[2]).indexOf(m) >= 0) note += 1; });
        trouve.push({ s: s, note: note });
      });
      if (!trouve.length) return;
      trouve.sort(function (a, b) { return b.note - a.note; });
      res.push({ f: f, sections: trouve.slice(0, 3), note: trouve[0].note + trouve.length / 10 });
    });
    res.sort(function (a, b) { return b.note - a.note; });
    // L'expression exacte (mots entiers, dans l'ordre) trouvée quelque part : seules ces fiches restent.
    if (mots.length > 1 && res.some(function (r) { return r.note >= 100; })) res = res.filter(function (r) { return r.note >= 100; });
    if (!res.length) { boite.hidden = false; boite.innerHTML = '<p class="res-vide">Aucune fiche ne contient « ' + esc(champ.value.trim()) + ' ».</p>'; return; }
    boite.innerHTML = res.slice(0, 12).map(function (r) {
      return '<div class="res-fiche"><span class="res-rub">' + esc(r.f.r) + '</span>' +
        r.sections.map(function (x, k) {
          var href = r.f.p + '.html' + (x.s[0] ? '#' + x.s[0] : '');
          return '<a role="option" href="' + href + '"><b>' + (k ? '' : esc(r.f.t)) + (x.s[1] ? (k ? '' : ' › ') + esc(x.s[1]) : '') + '</b>' +
            (x.s[2] ? '<span>' + extrait(x.s[2], mots) + '</span>' : '') + '</a>';
        }).join('') + '</div>';
    }).join('');
    boite.hidden = false;
  }

  function charge() {
    if (index || attente) return;
    var p = parentOk();
    if (!p) { boite.hidden = false; boite.innerHTML = '<p class="res-vide">La recherche fonctionne depuis le wiki du site (fildariane.fr).</p>'; return; }
    attente = p().then(function (d) { index = decode(d); cherche(); }, function () {
      attente = null; boite.hidden = false; boite.innerHTML = '<p class="res-vide">L’index de recherche n’a pas pu être chargé.</p>';
    });
  }

  var minuterie = null;
  champ.addEventListener('focus', charge);
  champ.addEventListener('input', function () { charge(); clearTimeout(minuterie); minuterie = setTimeout(cherche, 120); });
  champ.addEventListener('keydown', function (e) {
    var liens = boite.querySelectorAll('a');
    if (e.key === 'Escape') { champ.value = ''; cherche(); champ.blur(); return; }
    if (!liens.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      choix = (choix + (e.key === 'ArrowDown' ? 1 : -1) + liens.length) % liens.length;
      liens.forEach(function (a, i) { a.classList.toggle('choisi', i === choix); });
      liens[choix].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') { e.preventDefault(); liens[Math.max(0, choix)].click(); }
  });
  document.addEventListener('click', function (e) { if (!e.target.closest('.recherche')) boite.hidden = true; });
  // Touche « / » : place le curseur dans la recherche.
  document.addEventListener('keydown', function (e) {
    if (e.key === '/' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); champ.focus(); }
  });
})();

// Lien propre de la page (en-tête) : le bouton le copie.
Array.prototype.forEach.call(document.querySelectorAll('.copier-page'), function (b) {
  b.addEventListener('click', function () {
    var l = b.getAttribute('data-lien');
    copie(l).then(function () { annonce('Lien de la page copié'); }, function () { annonce('Copie impossible : ' + l); });
  });
});

// Repère de lecture : quand le titre de la fiche sort de l'écran, la barre du haut affiche le nom
// de la fiche, puis la section lue (entrée active du sommaire).
(function () {
  var h1 = document.querySelector('.fiche-tete h1'), nav = document.querySelector('.barre .nav'), barre = document.querySelector('.barre');
  if (!h1 || !nav || !barre) return;
  var rep = document.createElement('span');
  rep.className = 'barre-titre'; rep.setAttribute('aria-hidden', 'true');
  rep.innerHTML = '<span class="bt-sep">›</span><b></b><span class="bt-sec"></span>';
  rep.querySelector('b').textContent = h1.textContent.trim();
  rep.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
  nav.appendChild(rep);
  var sec = rep.querySelector('.bt-sec'), attente = false;
  function maj() {
    attente = false;
    var cache = h1.getBoundingClientRect().bottom < barre.getBoundingClientRect().bottom;
    rep.classList.toggle('vu', cache);
    var a = document.querySelector('.sommaire a.actif');
    var t = cache && a && !/renvois/.test(a.getAttribute('href') || '') ? a.textContent.trim() : '';
    sec.textContent = t ? '› ' + t : '';
  }
  window.addEventListener('scroll', function () { if (!attente) { attente = true; requestAnimationFrame(maj); } }, { passive: true });
  window.addEventListener('resize', maj);
  maj();
})();
