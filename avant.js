/* Le Fil d’Ariane — chargé tout en haut de <body>, avant l'affichage : pose tout de suite les classes
   que commun.js poserait en fin de page (menu, compte connecté ou non), pour que la page ne saute
   pas au chargement (menu qui se replie, outils PRO qui disparaissent sans compte).
   commun.js reste la référence : il repose ou retire ces classes ensuite. */
(function () {
  // Application installée : elle s'ouvre sur « index.html?reprendre » (manifest.webmanifest) et rend le dernier outil
  // affiché, avec son dossier (gardés sur ce poste par commun.js, noteDernierOutil). Rien de gardé : l'accueil.
  try {
    if (location.search === "?reprendre") {
      var d = JSON.parse(localStorage.getItem("mini-outils-dernier-outil") || "null");
      if (d && /^[a-z0-9-]+\.html$/.test(d.page || "")) {
        sessionStorage.setItem("mini-outils-repris", "1");
        window.filArianeRedirige = true;   // l'écran de chargement attend la page de l'outil (plus bas)
        location.replace(d.page + (d.fiche ? "?fiche=" + encodeURIComponent(d.fiche) : ""));
        return;
      }
      history.replaceState(null, "", location.pathname);
    }
  } catch (e) { /* stockage indisponible : l'accueil */ }
  try {
    var s = JSON.parse(localStorage.getItem("mini-outils-compte") || "null");
    if (s && s.email && s.categorie === "cabinet") document.documentElement.classList.add("categorie-cabinet");
    if (!(s && s.email)) document.documentElement.classList.add("sans-compte");   // outils PRO et « Mes dossiers » masqués
    // Menu : toujours à gauche depuis 1.186.0 ; replié si on l'a replié sur ce poste (1.187.0).
    if (localStorage.getItem("mini-outils-menu-ferme") === "1" && document.body && innerWidth > 820) document.body.classList.add("menu-ferme");
    // Plan de comptes ouvert à droite (panneauPcg, commun.js) : sa place est faite avant l'affichage.
    var pcg = JSON.parse(sessionStorage.getItem("mini-outils-pcg") || "null"), corps = document.body;
    if (pcg && pcg.ouvert && corps && innerWidth > 820 && !/(^|\/)pcg(\.html)?$/.test(location.pathname)) {
      if (innerWidth - 380 - (corps.classList.contains("menu-ferme") ? 0 : 260) - (corps.classList.contains("avec-filtres") ? 300 : 0) >= 720) corps.classList.add("pcg-ouvert");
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

/* Animation d'Ariane, commune à l'écran de chargement (ci-dessous) et à l'écran de veille (commun.js, ecranVeille), 1.194.6.
   Les deux animations sont liées : mêmes textes, même taille d'Ariane et du texte, mêmes couleurs, même flottement.
   Toute modification se fait ici, une seule fois. Fiche des textes : documentation/fiche-textes-chargement.md (non publiée). */
window.FilArianeAnimation = {
  taches: ["Amortissement des immobilisations", "Vidage du 471", "Relance des clients", "Préparation de la TVA", "Lettrage des fournisseurs",
    "Rapprochement bancaire", "Calcul des charges constatées d'avance", "Pointage de la caisse", "Équilibrage de la balance",
    "Provision pour congés payés", "Contrôle du FEC", "Inventaire des stocks", "Calcul de l'impôt sur les sociétés", "Cut-off des factures"],
  humour: ["Lancement d'une partie de baby-foot", "Sabrage du champagne", "Déconnexion des câbles du collègue",
    "Pilage des capsules de guarana dans le café du collègue", "Commande d'une tournée de B52",
    "Déchirage des impressions du collègue",
    "Lancement du direct de Roland-Garros",
    "Digestion des pastis tomates",
    "Sieste dans la salle serveur"],
  pas: 1100,   // une phrase toutes les 1,1 s (10 % plus lent qu'à une par seconde, 1.194.21)
  // Suite des messages, commune aux deux animations (1.194.22) : des groupes de trois phrases tirés au hasard,
  // soit une comptable et deux d'humour, soit deux comptables et une d'humour, la phrase comptable en tête.
  // Chaque liste est mélangée et parcourue sans répétition avant d'être reprise.
  // humour() donne une phrase d'humour qui clôt le groupe en cours (dernier message de l'écran de chargement).
  serie: function () {
    var A = this, t = A.melange(A.taches), h = A.melange(A.humour), i = 0, j = 0, groupe = [];
    var compta = function () { return t[i++ % t.length] + "…"; }, drole = function () { return h[j++ % h.length] + "…"; };
    return {
      suivant: function () {
        if (!groupe.length) groupe = Math.random() < 0.5 ? ["c", "h", "h"] : ["c", "c", "h"];
        return groupe.shift() === "c" ? compta() : drole();
      },
      humour: function () { groupe = []; return drole(); }
    };
  },
  melange: function (l) { l = l.slice(); for (var i = l.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = l[i]; l[i] = l[j]; l[j] = t; } return l; },
  // Styles partagés de la scène (#id) : Ariane, texte, apparence sombre, flottement.
  css: function (id) {
    var s = "#" + id;
    return s + "{background:#F4EFE3;color:#1B2450}" +
      s + " .ariane{width:123px;height:130px;background:#1B2450;-webkit-mask:url(images/fil-ariane-logo.svg) center/contain no-repeat;mask:url(images/fil-ariane-logo.svg) center/contain no-repeat}" +
      s + " .tache{min-height:22px;font:500 15.7px/22px 'Inter Tight',system-ui,sans-serif;color:#5B6280;letter-spacing:.01em;text-align:center;padding:0 24px}" +
      "html.theme-sombre " + s + "{background:#0E1328;color:#E9E6DC}html.theme-sombre " + s + " .ariane{background:#E9E6DC}html.theme-sombre " + s + " .tache{color:#A7ADC4}" +
      "@keyframes ariane-flotte{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}" +
      s + " .ariane{animation:ariane-flotte 3s ease-in-out infinite}" +
      "@media (prefers-reduced-motion: reduce){" + s + " .ariane{animation:none !important}}";
  }
};

/* Écran de chargement (1.190.0) : à l'ouverture du site, une fois par session (onglet), ordinateur et téléphone.
   Fond crème, Ariane au centre, petite barre qui se remplit, et une tâche comptable qui change sous la barre.
   Il est factice : la page se charge derrière lui. 3,5 s, ou moins : un clic, une touche ou un toucher le passent.
   Pas dans un cadre (panneau du Plan de comptes), ni dans une fenêtre à part, ni à l'impression. */
(function () {
  try {
    var CLE = "fil-ariane-chargement-vu", DUREE = 3500;
    if (window.filArianeRedirige || window.top !== window || /[?&]fenetre(=|&|$)/.test(location.search) || sessionStorage.getItem(CLE) || !document.body) return;
    sessionStorage.setItem(CLE, "1");
    var reduit = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduit) DUREE = 1750;
    var A = window.FilArianeAnimation;
    // Nombre de phrases qui tiennent dans la durée (la dernière reste lisible au moins 0,6 s). La dernière est toujours
    // une phrase d'humour : avec 3 phrases, comptable, humour, humour ou comptable, comptable, humour.
    var NB = Math.max(1, Math.floor((DUREE - 600) / A.pas) + 1), serie = A.serie();
    var style = document.createElement("style");
    style.textContent =
      A.css("chargement") +   // Ariane, texte, couleurs, sombre, flottement : communs avec l'écran de veille
      "#chargement{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;" +
      "opacity:1;transition:opacity .35s ease;cursor:default}" +
      "#chargement.fin{opacity:0;pointer-events:none}" +
      "#chargement .ariane{animation:chargement-entree .5s ease both,ariane-flotte 3s ease-in-out .5s infinite}" +   // entrée, puis flottement commun
      "#chargement .barre{width:180px;height:3px;border-radius:3px;background:rgba(27,36,80,.14);overflow:hidden}" +
      "#chargement .barre i{display:block;height:100%;width:100%;background:#1136DB;border-radius:3px;transform-origin:left;transform:scaleX(0);animation:chargement-barre " + DUREE + "ms linear forwards}" +
      "#chargement .tache{margin:-8px 0 0}" +
      "@keyframes chargement-barre{0%{transform:scaleX(0);animation-timing-function:cubic-bezier(.3,.2,.6,1)}72%{transform:scaleX(.38);animation-timing-function:cubic-bezier(.7,0,1,.5)}100%{transform:scaleX(1)}}" +   // lente, puis accélération finale
      "@keyframes chargement-entree{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}" +
      // Apparence sombre (classe theme-sombre posée plus haut) : bleu nuit du site, Ariane et texte crème, barre bleu clair.
      "html.theme-sombre #chargement .barre{background:rgba(233,230,220,.16)}" +
      "html.theme-sombre #chargement .barre i{background:#9DB0FF}" +
      "@media print{#chargement{display:none}}";
    document.head.appendChild(style);
    var e = document.createElement("div");
    e.id = "chargement"; e.setAttribute("role", "status"); e.setAttribute("aria-label", "Chargement du Fil d’Ariane");
    e.innerHTML = '<div class="ariane" aria-hidden="true"></div><div class="barre" aria-hidden="true"><i></i></div><p class="tache"></p>';
    document.body.appendChild(e);
    // Dernier message : une note d'humour (1.194.4), affichée un peu avant la fin pour avoir le temps d'être lue.
    var tache = e.querySelector(".tache"), pas = A.pas;   // une tâche par seconde : le temps de la lire
    var vues = 0;
    var change = function () { tache.textContent = ++vues >= NB ? serie.humour() : serie.suivant(); if (vues >= NB) clearInterval(minuteur); };   // humour en dernier
    var minuteur = setInterval(change, pas);
    change();
    var fini = false;
    var termine = function () {
      if (fini) return; fini = true;
      clearInterval(minuteur);
      e.classList.add("fin");
      ["click", "keydown", "touchstart"].forEach(function (t) { document.removeEventListener(t, termine, true); });
      setTimeout(function () { e.remove(); style.remove(); }, 400);
    };
    setTimeout(termine, DUREE + 150);
    ["click", "keydown", "touchstart"].forEach(function (t) { document.addEventListener(t, termine, true); });
  } catch (err) { /* stockage indisponible : pas d'écran de chargement */ }
})();
