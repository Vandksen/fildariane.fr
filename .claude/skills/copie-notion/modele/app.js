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
