/* Le Fil d’Ariane — chargé tout en haut de <body>, avant l'affichage : pose tout de suite les classes
   que commun.js poserait en fin de page (menu, compte connecté ou non), pour que la page ne saute
   pas au chargement (menu qui se replie, outils PRO qui disparaissent sans compte).
   commun.js reste la référence : il repose ou retire ces classes ensuite. */
(function () {
  // Application installée : elle s'ouvre sur « index.html?reprendre » (manifest.webmanifest) et rend le dernier outil
  // utilisé, avec son dossier (gardés sur ce poste par commun.js, noteDernierOutil).
  try {
    if (location.search === "?reprendre") {
      var d = JSON.parse(localStorage.getItem("mini-outils-dernier-outil") || "null");
      if (d && /^[a-z0-9-]+\.html$/.test(d.page || "")) {
        sessionStorage.setItem("mini-outils-repris", "1");
        if (d.y > 0) sessionStorage.setItem("mini-outils-repris-y", String(d.y));   // hauteur de la page, remise par commun.js
        window.filArianeRedirige = true;   // l'écran de chargement attend la page de l'outil (plus bas)
        location.replace(d.page + (d.fiche ? "?fiche=" + encodeURIComponent(d.fiche) : ""));
        return;
      }
      // Aucun outil utilisé : « Mes dossiers » avec un compte, l'accueil sinon.
      var qui = JSON.parse(localStorage.getItem("mini-outils-compte") || "null");
      if (qui && qui.email) { window.filArianeRedirige = true; location.replace("dossiers.html"); return; }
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

/* Animation d'Ariane, commune à l'écran de chargement (ci-dessous) et à l'écran de veille (commun.js, ecranVeille), 1.222.0.
   Les deux animations sont liées : mêmes textes, même scène (Ariane, barre, phrase), mêmes couleurs, même mouvement,
   mêmes touches. Tout se règle ici, une seule fois ; chaque écran ne garde que ses différences (barre et fin pour le
   chargement, plein écran pour la veille). Fiche des textes : documentation/fiche-textes-chargement.md (non publiée). */
window.FilArianeAnimation = {
  taches: ["Amortissement des immobilisations", "Vidage du 471", "Relance des clients", "Préparation de la TVA", "Lettrage des fournisseurs",
    "Rapprochement bancaire", "Calcul des charges constatées d'avance", "Pointage de la caisse", "Équilibrage de la balance",
    "Provision pour congés payés", "Contrôle du FEC", "Inventaire des stocks", "Calcul de l'impôt sur les sociétés", "Cut-off des factures"],
  humour: ["Lancement d'une partie de baby-foot", "Sabrage du champagne", "Déconnexion des câbles du collègue",
    "Pilage des capsules de guarana", "Commande d'une tournée de B52",
    "Déchirage des impressions du collègue",
    "Lancement du direct de Roland-Garros",
    "Digestion des pastis tomates",
    "Sieste dans la salle serveur"],
  pas: 1100,   // une phrase toutes les 1,1 s (10 % plus lent qu'à une par seconde, 1.194.21)
  logo: "images/fil-ariane-logo.svg",
  // Suite des messages (1.194.22) : des groupes de trois phrases tirés au hasard, soit une comptable et deux d'humour,
  // soit deux comptables et une d'humour, la phrase comptable en tête. Chaque liste est remélangée à chaque tour
  // (1.222.0), sans que le nouveau tour commence par la dernière phrase du précédent.
  // humour() donne une phrase d'humour qui clôt le groupe en cours (dernier message de l'écran de chargement).
  serie: function () {
    var A = this, groupe = [];
    var pioche = function (liste) {
      var tour = [], derniere = null;
      return function () {
        if (!tour.length) {
          tour = A.melange(liste);
          if (tour.length > 1 && tour[0] === derniere) tour.push(tour.shift());
        }
        derniere = tour.shift();
        return derniere + "…";
      };
    };
    var compta = pioche(A.taches), drole = pioche(A.humour);
    return {
      suivant: function () {
        if (!groupe.length) groupe = Math.random() < 0.5 ? ["c", "h", "h"] : ["c", "c", "h"];
        return groupe.shift() === "c" ? compta() : drole();
      },
      humour: function () { groupe = []; return drole(); }
    };
  },
  melange: function (l) { l = l.slice(); for (var i = l.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = l[i]; l[i] = l[j]; l[j] = t; } return l; },
  // Styles de la scène (#id), communs aux deux écrans. Couleurs du thème du site (commun.css), avec leur valeur en secours.
  css: function (id) {
    var s = "#" + id, ENTREE = "cubic-bezier(.2,.7,.2,1)", SORTIE = "cubic-bezier(.4,0,.2,1)";
    return s + "{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;" +
        "background:var(--cream,#F4EFE3);color:var(--ink,#1B2450);opacity:1;transition:opacity 320ms " + SORTIE + "}" +
      s + " .corps{display:flex;flex-direction:column;align-items:center;gap:22px;transition:transform 320ms " + SORTIE + "}" +
      // Sortie : l'écran s'efface et son contenu monte de 4 px. Il garde les clics jusqu'à sa suppression :
      // le clic qui suit un toucher ne traverse pas vers la page.
      s + ".fin{opacity:0}" + s + ".fin .corps{transform:translateY(-4px)}" +
      s + ".avant{opacity:0}" +
      s + " .ariane{width:123px;height:130px;background:var(--ink,#1B2450);" +
        "-webkit-mask:url(" + this.logo + ") center/contain no-repeat;mask:url(" + this.logo + ") center/contain no-repeat;" +
        "animation:ariane-entree 500ms " + ENTREE + " both,ariane-flotte 3s ease-in-out 500ms infinite}" +
      s + " .barre{width:180px;height:3px;border-radius:3px;background:color-mix(in srgb,var(--ink,#1B2450) 14%,transparent);overflow:hidden}" +
      s + " .barre i{display:block;height:100%;width:100%;background:var(--blue-texte,#1136DB);border-radius:3px;transform-origin:left;transform:scaleX(0)}" +
      s + " .tache{margin:-8px 0 0;min-height:22px;font:500 15.7px/22px 'Inter Tight',system-ui,sans-serif;color:var(--muted,#565D78);" +
        "letter-spacing:.01em;text-align:center;padding:0 24px;opacity:1;transform:none;" +
        "transition:opacity 240ms " + ENTREE + ",transform 240ms " + ENTREE + "}" +
      s + " .tache.sort{opacity:0;transition:opacity 160ms ease}" +
      s + " .tache.vient{opacity:0;transform:translateY(3px);transition:none}" +
      s + " .aide{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}" +
      "@keyframes ariane-entree{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}" +
      "@keyframes ariane-flotte{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}" +
      // Très petits téléphones : place pour deux lignes, sans que la scène saute d'une phrase à l'autre.
      "@media (max-width:359px){" + s + " .tache{min-height:44px;padding:0 16px;text-wrap:balance}}" +
      "@media (prefers-reduced-motion: reduce){" + s + " .ariane{animation:ariane-apparait 500ms ease both}" +
        s + " .tache.vient{transform:none}" + s + ".fin .corps{transform:none}}" +
      "@keyframes ariane-apparait{from{opacity:0}to{opacity:1}}" +
      // Contraste élevé (couleurs forcées) : Ariane et la barre restent visibles.
      "@media (forced-colors: active){" + s + " .ariane{forced-color-adjust:none;background:CanvasText}" +
        s + " .barre{outline:1px solid CanvasText}" + s + " .barre i{forced-color-adjust:none;background:Highlight}}" +
      "@media print{" + s + "{display:none}}";
  },
  // Scène commune. o : { id, duree (ms, barre de chargement ; sans durée, barre invisible à la même place), nb (nombre
  // de phrases, la dernière d'humour ; sans nb, sans fin), delaiEcoutes (ms avant qu'un clic ou une touche ferme),
  // attributs (de l'écran), aide (texte lu par un lecteur d'écran), apparition (fondu d'entrée de l'écran),
  // surFermeture (au début de la sortie), apresFermeture (écran retiré) }.
  // Renvoie { element, ferme }.
  scene: function (o) {
    var A = this, serie = A.serie(), style = document.createElement("style");
    style.textContent = A.css(o.id) + (o.duree ?
      "#" + o.id + " .barre i{animation:ariane-barre " + o.duree + "ms forwards;animation-timing-function:cubic-bezier(.5,0,.85,.6);" +
        "animation-timing-function:linear(0,.09 15%,.2 35%,.3 55%,.4 70%,.58 82%,.8 92%,1)}" +   // régulière, puis accélération finale
      "@keyframes ariane-barre{from{transform:scaleX(0)}to{transform:scaleX(1)}}" :
      "#" + o.id + " .barre{visibility:hidden}");
    document.head.appendChild(style);
    var e = document.createElement("div");
    e.id = o.id;
    Object.keys(o.attributs || {}).forEach(function (k) { e.setAttribute(k, o.attributs[k]); });
    e.innerHTML = '<div class="corps" aria-hidden="true"><div class="ariane"></div><div class="barre"><i></i></div><p class="tache"></p></div>' +
      (o.aide ? '<span class="aide" id="' + o.id + '-aide">' + o.aide + '</span>' : "");
    if (o.apparition) e.classList.add("avant");
    document.body.appendChild(e);
    if (o.apparition) requestAnimationFrame(function () { requestAnimationFrame(function () { e.classList.remove("avant"); }); });
    // Phrases : sortie en fondu (160 ms), puis entrée (240 ms, 3 px). La première vient 150 ms après Ariane.
    var tache = e.querySelector(".tache"), vues = 0, minuteur = null, attente = null;
    var montre = function (texte) {
      tache.classList.add("vient"); tache.textContent = texte;
      void tache.offsetWidth;   // fixe l'état de départ avant le fondu d'entrée
      tache.classList.remove("vient");
    };
    var change = function () {
      vues++;
      var texte = o.nb && vues >= o.nb ? serie.humour() : serie.suivant();
      if (o.nb && vues >= o.nb) clearInterval(minuteur);
      if (vues === 1) return montre(texte);
      tache.classList.add("sort");
      attente = setTimeout(function () { tache.classList.remove("sort"); montre(texte); }, 160);
    };
    var depart = setTimeout(function () { change(); minuteur = setInterval(change, A.pas); }, 150);
    // Touches : une touche de modification seule (Maj, Ctrl, Alt, Cmd) ne ferme pas ; les autres ferment. Leur effet
    // sur la page est bloqué sauf avec une touche de modification (Cmd+P imprime) et pour Tab (le focus avance).
    var MODIF = /^(Shift|Control|Alt|AltGraph|Meta|OS|CapsLock|Fn)$/, fini = false;
    var ferme = function (ev) {
      if (fini) return;
      if (ev && ev.type === "keydown") {
        if (MODIF.test(ev.key)) return;
        if (!(ev.ctrlKey || ev.metaKey || ev.altKey) && ev.key !== "Tab") ev.preventDefault();
      }
      fini = true;
      if (o.surFermeture) o.surFermeture();
      clearTimeout(depart); clearTimeout(attente); clearInterval(minuteur);
      ["pointerdown", "keydown"].forEach(function (t) { document.removeEventListener(t, ferme, true); });
      e.classList.add("fin");
      setTimeout(function () { e.remove(); style.remove(); if (o.apresFermeture) o.apresFermeture(); }, 360);
    };
    // Les clics qui atteignent l'écran (fin d'un toucher, double clic pendant le fondu) s'y arrêtent.
    e.addEventListener("click", function (ev) { ev.preventDefault(); ev.stopPropagation(); });
    setTimeout(function () {
      if (!fini) ["pointerdown", "keydown"].forEach(function (t) { document.addEventListener(t, ferme, true); });
    }, o.delaiEcoutes || 0);
    return { element: e, ferme: ferme };
  }
};
// Ariane est le premier dessin de l'écran de chargement : on le demande dès maintenant (mode CORS, comme un masque).
(function () {
  try {
    var l = document.createElement("link");
    l.rel = "preload"; l.as = "image"; l.href = window.FilArianeAnimation.logo; l.crossOrigin = "anonymous";
    document.head.appendChild(l);
  } catch (err) { /* sans préchargement */ }
})();

/* Écran de chargement (1.190.0) : à l'ouverture du site, une fois par session (onglet), ordinateur et téléphone.
   Dans l'application installée : à la toute première ouverture seulement (1.268.0).
   Fond crème, Ariane au centre, petite barre qui se remplit, et des phrases qui changent sous la barre.
   Il est factice : la page se charge derrière lui. 3,5 s, ou moins : un clic, une touche ou un toucher le passent.
   Pas dans un cadre (panneau du Plan de comptes), ni dans une fenêtre à part, ni à l'impression.
   Onglet ouvert en arrière-plan : il attend que l'onglet soit affiché, et n'est plus joué au-delà de 10 s (1.222.0). */
(function () {
  try {
    var CLE = "fil-ariane-chargement-vu", DUREE = 3500;
    if (window.filArianeRedirige || window.top !== window || /[?&]fenetre(=|&|$)/.test(location.search) || sessionStorage.getItem(CLE) || !document.body) return;
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) DUREE = 1750;
    var appli = window.matchMedia && matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
    if (appli && localStorage.getItem(CLE)) return;
    var A = window.FilArianeAnimation;
    var lance = function () {
      sessionStorage.setItem(CLE, "1");
      if (appli) localStorage.setItem(CLE, "1");
      // Nombre de phrases qui tiennent dans la durée (la dernière reste lisible au moins 0,6 s), la dernière d'humour.
      var NB = Math.max(1, Math.floor((DUREE - 600) / A.pas) + 1);
      // Tout l'écran est masqué aux lecteurs d'écran : la page est déjà prête derrière lui, et ses phrases ne
      // décrivent pas de vraies actions.
      var sc = A.scene({ id: "chargement", duree: DUREE, nb: NB, attributs: { "aria-hidden": "true" } });
      setTimeout(sc.ferme, DUREE + 150);
    };
    if (document.visibilityState !== "hidden") return lance();
    var visible = function () {
      if (document.visibilityState === "hidden") return;
      document.removeEventListener("visibilitychange", visible);
      if (!(window.performance && performance.now() > 10000) && !sessionStorage.getItem(CLE)) lance();
    };
    document.addEventListener("visibilitychange", visible);
  } catch (err) { /* stockage indisponible : pas d'écran de chargement */ }
})();
