// Recherche de mots dans les écritures, commune au Navigateur de comptabilité et aux Conventions réglementées : les deux
// outils trouvent les mêmes lignes pour la même demande. Sans accent ni majuscule. Ne touche pas à la page : sert au
// navigateur (window.MoteurRecherche) comme aux contrôles lancés avec node.
(function (racine) {
  "use strict";
  function simple(t) { return String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  // Mots d'un filtre, tous présents, dans n'importe quel ordre : un espace ou « + » les sépare (« canal+ » garde le sien). « ? » remplace un caractère, « * » une suite ; entouré d'espaces, « * » relie ses voisins dans l'ordre (« experts * social »).
  function motsDe(t) { return simple(t).trim().replace(/(^|\s)\++(?=\s|$)/g, " ").replace(/([^\s+])\++(?=[^\s+])/g, "$1 ").trim().replace(/\s+\*+(?=\s)\s+/g, "*").split(/\s+/).filter(function (m) { return /[^*]/.test(m); }); }
  var motifs = {};
  function trouve(texte, m, debut) {
    if (!/[*?]/.test(m)) { var i = texte.indexOf(m); return debut ? i === 0 : i !== -1; }
    var c = (debut ? "^" : "") + m, r = motifs[c] || (motifs[c] = new RegExp((debut ? "^" : "") + m.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*+/g, ".*?").replace(/\?/g, ".")));
    return r.test(texte);
  }
  // Texte d'une ligne du FEC où les mots sont cherchés.
  function texteLigne(l) { return simple([l.libelle, l.piece, l.compte, l.compteLib, l.aux, l.auxLib].join("\n")); }
  // Mots entiers : « marin » ne trouve pas « marine ». La ponctuation sépare les mots (« SCI-TILLEULS », « DUPONT/LOYER »).
  function motsEntiers(t) { return " " + simple(t).replace(/[^a-z0-9*?\n]+/g, " ").replace(/ *\n */g, " \n ").trim() + " "; }
  // Expression entière, mots dans l'ordre et côte à côte ; « * » et « ? » admis. texte : rendu par motsEntiers().
  function trouveEntier(texte, expression) {
    var e = motsEntiers(expression).trim();
    if (!/[a-z0-9]/.test(e)) return false;
    if (!/[*?]/.test(e)) return texte.indexOf(" " + e + " ") !== -1;
    var c = "=" + e, r = motifs[c] || (motifs[c] = new RegExp(" " + e.replace(/\*+/g, "[a-z0-9]*").replace(/\?/g, "[a-z0-9]") + " "));
    return r.test(texte);
  }
  var api = { simple: simple, motsDe: motsDe, trouve: trouve, texteLigne: texteLigne, motsEntiers: motsEntiers, trouveEntier: trouveEntier };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MoteurRecherche = api;
})(typeof window !== "undefined" ? window : this);
