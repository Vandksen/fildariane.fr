/* Le Fil d’Ariane — chargé tout en haut de <body>, avant l'affichage : pose tout de suite les classes
   que commun.js poserait en fin de page (menu en bandeau, couleurs du cabinet), pour que la page
   ne saute pas au chargement (colonne bleue qui devient bandeau, bleu qui passe à l'orange).
   commun.js reste la référence : il repose ou retire ces classes ensuite. */
(function () {
  try {
    var s = JSON.parse(localStorage.getItem("mini-outils-compte") || "null");
    if (s && s.email && s.categorie === "cabinet") document.documentElement.classList.add("categorie-cabinet");
    if (localStorage.getItem("mini-outils-menu-replie") !== "0" && document.body) document.body.classList.add("menu-replie");
    // Apparence : « clair », « sombre » ou rien (auto : le réglage de l'ordinateur).
    var a = localStorage.getItem("mini-outils-apparence");
    var sombre = a === "sombre" || (a !== "clair" && window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("theme-sombre", sombre);
  } catch (e) { /* stockage indisponible : commun.js s'en charge */ }
})();
