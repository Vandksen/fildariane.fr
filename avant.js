/* Le Fil d’Ariane — chargé tout en haut de <body>, avant l'affichage : pose tout de suite les classes
   que commun.js poserait en fin de page (menu en bandeau, couleurs du cabinet), pour que la page
   ne saute pas au chargement (colonne bleue qui devient bandeau, bleu qui passe à l'orange).
   commun.js reste la référence : il repose ou retire ces classes ensuite. */
(function () {
  // Application installée : elle s'ouvre sur « index.html?reprendre » (manifest.webmanifest) et rend le dernier outil
  // affiché, avec son dossier (gardés sur ce poste par commun.js, noteDernierOutil). Rien de gardé : l'accueil.
  try {
    if (location.search === "?reprendre") {
      var d = JSON.parse(localStorage.getItem("mini-outils-dernier-outil") || "null");
      if (d && /^[a-z0-9-]+\.html$/.test(d.page || "")) {
        sessionStorage.setItem("mini-outils-repris", "1");
        location.replace(d.page + (d.fiche ? "?fiche=" + encodeURIComponent(d.fiche) : ""));
        return;
      }
      history.replaceState(null, "", location.pathname);
    }
  } catch (e) { /* stockage indisponible : l'accueil */ }
  try {
    var s = JSON.parse(localStorage.getItem("mini-outils-compte") || "null");
    if (s && s.email && s.categorie === "cabinet") document.documentElement.classList.add("categorie-cabinet");
    // Menu : le choix gardé sur ce poste (« 1 » en bandeau, « 0 » à gauche) ; sinon à gauche dès 1 440 px de large.
    var place = localStorage.getItem("mini-outils-menu-replie");
    if ((place ? place !== "0" : !matchMedia("(min-width: 1440px)").matches) && document.body) document.body.classList.add("menu-replie");
    // Plan de comptes ouvert à droite (panneauPcg, commun.js) : sa place est faite avant l'affichage.
    var pcg = JSON.parse(sessionStorage.getItem("mini-outils-pcg") || "null"), corps = document.body;
    if (pcg && pcg.ouvert && corps && innerWidth > 820 && !/(^|\/)pcg(\.html)?$/.test(location.pathname)) {
      var enHaut = corps.classList.contains("menu-replie") || (innerWidth < 1800 && !pcg.gauche);
      if (innerWidth - 380 - (enHaut ? 0 : 260) - (corps.classList.contains("avec-filtres") ? 300 : 0) >= 720) {
        corps.classList.add("pcg-ouvert");
        if (enHaut) corps.classList.add("menu-replie");
      }
    }
    // Apparence : « clair », « sombre » ou rien (auto : le réglage de l'ordinateur).
    var a = localStorage.getItem("mini-outils-apparence");
    var sombre = a === "sombre" || (a !== "clair" && window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("theme-sombre", sombre);
    // Barre de titre de l'application installée : la teinte du menu (couleurFenetre, commun.js).
    var titre = document.querySelector('meta[name="theme-color"]'), teinte = getComputedStyle(document.documentElement).getPropertyValue("--chip").trim();
    if (titre && teinte && document.querySelector('link[href="manifest.webmanifest"]')) titre.content = teinte;
  } catch (e) { /* stockage indisponible : commun.js s'en charge */ }
})();
