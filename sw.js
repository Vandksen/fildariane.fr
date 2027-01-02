/* Le Fil d’Ariane — service worker : rend l'application installable et utilisable hors ligne.

   Stratégie :
   - pages HTML, commun.css, commun.js, avant.js, version.json et veille.json (mise à jour
     chaque jour sans changement de version) : le réseau d'abord, en revalidant auprès du serveur
     (cache: "no-cache") pour ne pas resservir la copie que le navigateur garde
     10 minutes ; la copie en cache si le réseau ne répond pas.
   - styles, scripts, polices, images et données : le cache d'abord, la copie gardée est
     servie aussitôt et le serveur consulté en arrière-plan (la page suivante a la
     nouvelle). Juste après une publication, une page peut donc avoir un ancien style :
     verifieVersion (commun.js) la recharge alors avec tous les fichiers redemandés
     au serveur (rechargeFrais, en cache: "reload", qui passe par le réseau ici).
     Ajouter un paramètre à l'adresse ne contourne pas le réseau de diffusion de GitHub
     Pages, qui l'ignore : c'est commun.js qui attend la fin d'un déploiement avant de
     recharger une page (voir verifieVersion).
   Les polices sont des fichiers du site comme les autres : rien n'est demandé à un tiers.
   Seules leurs versions « latin » sont préchargées : les « latin-ext » (lettres d'Europe
   centrale, Ł, ő…) ne servent presque jamais et se mettent en cache si une page en a besoin.

   Les bibliothèques de lecture des documents (vendor/, environ 7 Mo) ne sont pas
   préchargées : elles sont mises en cache au premier dépôt d'un document, comme tout
   fichier du site demandé.

   Quand un outil est ajouté, ajouter sa page à FICHIERS et augmenter VERSION. */
const VERSION = "mini-outils-v805";
const FICHIERS = [
  "./",
  "index.html",
  "manifeste.html",
  "fnp.html",
  "hors-connexion.html",
  "mini-scanner.html",
  "abo-mensuel.html",
  "loyer-bureau.html",
  "loyers-communes-exemple.js",
  "rem-gerance.html",
  "combinaisons.html",
  "revue-tiers.html",
  "revue-tiers-moteur.js",
  "points-suspens.html",
  "reunion-synthese.html",
  "note-synthese.html",
  "note-synthese-donnees.js",
  "juridique-annuel.html", "juridique-modeles.js",
  "points-suspens-donnees.js",
  "docx.js", "excel.js", "excel-methodes.js", "echeances.js",
  "lettrage.js",
  "remuneration-dirigeant.html",
  "recommandations.html",
  "recommandations-donnees.js",
  "transmission.html",
  "transmission-moteur.js",
  "penalites-retard.html",
  "indemnites-km.html",
  "avantage-nature.html",
  "tva-avantages-nature.html",
  "tva-annee.html",
  "interets-courus.html",
  "donnees-mensuelles.js",
  "decomposition-immeuble.html", "modeles/le-fil-d-ariane.int",
  "marchand-de-biens.html",
  "regularisation-tva.html",
  "plus-values-is.html",
  "lmnp.html",
  "lmnp-moteur.js",
  "lmnp-excel.js",
  "presentation-comptes.html", "presentation-comptes.css",
  "presentation-comptes-moteur.js", "presentation-comptes-vue.js", "presentation-comptes-page.js", "presentation-comptes-pdf.js",
  "tableau-flux-tresorerie.html",
  "tresorerie-moteur.js",
  "tresorerie-graphique.js",
  "tableau-2072.html",
  "tableau-2072-moteur.js",
  "tableau-2072-exports.js",
  "compte-attente-moteur.js",
  "resultat-exceptionnel.html",
  "resultat-exceptionnel-moteur.js",
  "conventions-reglementees.html",
  "conventions-moteur.js",
  "recherche-moteur.js",
  "mail-to-action.html",
  "subventions.html",
  "subventions-moteur.js",
  "plafond-vehicule.html",
  "medecins-secteur1.html",
  "revalorisation-loyer.html",
  "extournes.html",
  "import-banque.html",
  "cotisations-urssaf.html",
  "releve-carte.html",
  "releve-cb-moteur.js",
  "reprise-dossier.html",
  "resiliation-mission.html",
  "urssaf-moteur.js",
  "tvs.html",
  "tvs-moteur.js",
  "recap-ca3.html",
  "ca3-moteur.js",
  "taxes-marque.html",
  "marques-moteur.js",
  "nice-donnees.js",
  "nice-liste.js",
  "controle-coherence.html",
  "navigateur-fec.html",
  "cutoff.html",
  "cutoff-moteur.js",
  "fec-moteur.js",
  "acd-moteur.js",
  "acd-controles.js",
  "coherence-fec-moteur.js",
  "supervision-tenue.html",
  "supervision-tenue-moteur.js",
  "supervision-tenue-demo.js",
  "supervision-tenue-aide.html",
  "minotaure.html",
  "minotaure-demo.js",
  "minotaure-presentation.js",
  "droit-textes.js",
  "minotaure-presentation.css",
  "client.html",
  "releve-factor.html",
  "documentation-client.html",
  "aides-portail/releve-factor.html",
  "affacturage-moteur.js",
  "lettrage-encaissements.html",
  "lettrage-encaissements-moteur.js",
  "client-admin.html",
  "images/ariane-experts-logo.svg",
  "images/fil-ariane-icone.svg",
  "images/fil-ariane-logo.svg",
  "images/fil-ariane-buste.svg",
  "images/fil-ariane-dessin.svg",
  "outils-client.js",
  "client.webmanifest",
  "dates-week-end.html",
  "analyse-achats.html",
  "pcg.html",
  "reglement-pcg.html",
  "guide-bnc.html",
  "wiki.html",
  "pcg-donnees.js",
  "questions-clients.html",
  "taux-interets.html",
  "taux-interet-legal.html",
  "veille.html",
  "ventes-immobilieres.html",
  "questions-donnees.js",
  "mentions-legales.html",
  "versions.html",
  "logiciels-compatibles.html",
  "ressources.html",
  "a-propos.html",
  "mode-emploi.html",
  "securite.html",
  "aide.html",
  "cgu.html",
  "commun.css",
  "commun.js",
  "avant.js",
  "compte.js",
  "inscription.js",
  "dossiers.js",
  "dossiers.css",
  "dossiers.html",
  "connexion.html",
  "admin.html",
  "consentement.css",
  "consentement.js",
  "pdf.js",
  "pdf-bofip.js",
  "pdf-bofip-tvs.js",
  "pdf-tarifs-inpi.js",
  "remuneration-moteur.js",
  "lecteur.js",
  "tableur.js",
  "manifest.webmanifest",
  "icones/icone-m-192.png",
  "icones/icone-m-512.png",
  "icones/structurre.svg",
  "icones/client-180.png",
  "icones/client-192.png",
  "icones/client-512.png",
  "icones/client-512-maskable.png",
  "icones/client-sombre-192.png",
  "images/fond-tempete.webp",
  "images/fond-tempete-sans-navire.webp",
  "images/flots-scene.webp",
  "images/recolte-ciel.webp",
  "images/recolte-avant.webp",
  "images/flots-arriere.webp",
  "images/flots-avant.webp",
  "images/chateau-ile.webp",
  "images/eclair-1.webp",
  "images/eclair-2.webp",
  "images/chateau-porche.webp",
  "images/chateau-salle.webp",
  "images/fond-tempete-cabinet.webp",
  "images/ariane-kauffmann.webp",
  "images/minotaure-watts.webp",
  "images/formation-ariane.webp",
  "images/formation-pdf.webp",
  "images/formation-comptabilite.webp",
  "images/formation-piste.webp",
  "images/formation-annuler.webp",
  "images/formation-plan-de-comptes.webp",
  "images/formation-recherche.webp",
  "images/formation-installer.webp",
  "images/formation-excel.webp",
  "images/tarifold-logo.png",
  "images/era-c3-logo.png",
  "polices/instrument-serif-italique-latin.woff2",
  "polices/instrument-serif-latin.woff2",
  "polices/inter-tight-latin.woff2",
  "polices/jetbrains-mono-latin.woff2",
  "polices/space-mono-italique-latin.woff2"
];
self.addEventListener("install", (e) => {
  // Copies prises au serveur (cache: "reload") et non dans le cache du navigateur (10 min sur GitHub Pages) :
  // sinon, juste après une publication, la nouvelle version gardait d'anciennes images (logo d'Ariane, 1.157.7).
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHIERS.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((noms) => Promise.all(noms.filter((n) => n !== VERSION).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin !== self.location.origin) return;

  // Demandes partielles (en-tête Range) : laissées au navigateur. Le lecteur de PDF (pdf.js) lit le
  // fichier par morceaux ; servies depuis le cache ou refaites sans leur en-tête, elles renvoyaient le
  // fichier entier à la place du morceau, et le PDF ne s'ouvrait pas (« Bad end offset »).
  if (req.headers.has("range")) return;

  // Réseau d'abord : les pages, version.json (qui annonce les mises à jour) et toute demande
  // qui exige le serveur (cache "reload", "no-store" ou "no-cache" : rechargeFrais de commun.js).
  const reseauDabord = req.mode === "navigate" || url.pathname.endsWith(".html") || url.pathname.endsWith("/version.json") ||
                       url.pathname.endsWith("/veille.json") ||
                       // Le style et le script communs suivent la page : servis d'un cache plus ancien
                       // qu'elle, ses nouveaux éléments s'affichaient sans style juste après une publication.
                       /\/(commun\.css|commun\.js|avant\.js)$/.test(url.pathname) ||
                       req.cache === "reload" || req.cache === "no-store" || req.cache === "no-cache";
  // Demande qui exige le serveur, ou annonce de version : aucune copie plus ancienne ne convient.
  const exigeServeur = /\/(version|veille)\.json$/.test(url.pathname) ||
                       (req.mode !== "navigate" && ["reload", "no-store", "no-cache"].includes(req.cache));
  if (reseauDabord) { e.respondWith(exigeServeur ? reseau(req, url) : reseauOuCopie(e, req, url)); return; }

  // Cache d'abord pour le reste (styles, scripts, polices, images, données) : la copie gardée
  // est servie aussitôt, et le serveur est consulté en arrière-plan pour la page suivante.
  // Sans copie exacte (fichier jamais vu, ou « ?v=… » d'une nouvelle version) : le réseau.
  e.respondWith(
    caches.match(req).then((enCache) => {
      if (!enCache) return reseau(req, url);
      e.waitUntil(telecharge(req, url).catch(() => {}));
      return enCache;
    })
  );
});

// Réseau d'abord, mais sans attendre un réseau muet (Wi-Fi d'hôtel, VPN coupé) : passé DELAI_RESEAU
// sans réponse du serveur, la copie gardée est servie, et le téléchargement finit en arrière-plan.
// Une page et ses fichiers communs restent de la même version : c'est la page qui décide. Servie de sa
// copie, son script et ses styles le sont aussi, sans attendre ; venue du serveur, ils l'attendent.
const DELAI_RESEAU = 2000, pagesEnCopie = new Set();
function reseauOuCopie(e, req, url) {
  const page = req.mode === "navigate", suite = !page && pagesEnCopie.has(e.clientId);
  if (!page && !suite) return reseau(req, url);
  let repondu = false;
  const direct = telecharge(req, url, () => { repondu = true; });
  e.waitUntil(direct.catch(() => {}));
  const copie = () => caches.match(req).then((c) => c || caches.match(url.origin + url.pathname));
  const notee = (c) => { if (page && e.resultingClientId) pagesEnCopie.add(e.resultingClientId); return c; };
  const secours = new Promise((ok) => setTimeout(ok, suite ? 0 : DELAI_RESEAU))
    .then(() => (repondu ? null : copie())).then((c) => (c && !repondu ? notee(c) : direct));
  return Promise.race([direct, secours]).catch(() => copieOuHorsLigne(req, url).then(notee));
}

// Télécharge le fichier en revalidant auprès du serveur (cache: "no-cache"), pour ne pas
// reprendre la copie que le navigateur garde 10 minutes, et range une copie dans le cache.
// La réponse n'est rendue qu'une fois la copie rangée : après rechargeFrais, la page
// rechargée trouve ainsi les nouveaux fichiers dans le cache, et non les anciens.
// « des » (facultatif) : appelé dès que le serveur répond, avant la fin du téléchargement.
function telecharge(req, url, des) {
  return fetch(req.url, { cache: "no-cache" }).then((rep) => {
    if (des) des();
    if (!rep.ok) return rep;
    const copie = rep.clone(), sansParametre = url.search ? rep.clone() : null;
    return caches.open(VERSION).then((c) => Promise.all([
      c.put(req, copie),
      // Un fichier demandé avec « ?v=… » remplace aussi sa copie sans paramètre,
      // pour que le hors-ligne ne ressorte pas un exemplaire plus ancien.
      sansParametre ? c.put(url.origin + url.pathname, sansParametre) : null
    ])).then(() => rep, () => rep);
  });
}

// Réseau, puis hors ligne : la copie exacte d'abord, sinon celle du même fichier sans paramètre.
function reseau(req, url) { return telecharge(req, url).catch(() => copieOuHorsLigne(req, url)); }
function copieOuHorsLigne(req, url) {
  return caches.match(req)
    .then((exacte) => exacte || caches.match(url.origin + url.pathname))
    .then((enCache) => enCache || caches.match(req, { ignoreSearch: true }))
    .then((enCache) => enCache || (req.mode === "navigate" ? caches.match("hors-connexion.html") : Response.error()));
}
