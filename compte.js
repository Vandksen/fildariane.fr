/* Le Fil d’Ariane — compte et accès aux outils PRO.
   La connexion passe par Supabase (lien magique reçu par mail, sans mot de passe). Ce fichier
   parle directement à l'interface de Supabase, sans bibliothèque :
     /auth/v1  : envoi du lien, session, déconnexion ;
     /rest/v1  : tables « comptes » et « acces » (voir scripts/supabase.sql).
   Il est chargé par connexion.html, admin.html et les pages des outils PRO. Le menu (commun.js)
   lit seulement la session gardée sur le poste, sans ce fichier.

   Barrière d'affichage, pas une protection des données : un outil PRO reste flouté tant que le
   compte connecté n'y a pas accès, mais les fichiers du site restent publics. */
window.MiniCompte = (function () {
  "use strict";

  // ---------- Réglage : projet Supabase « Le Fil d’Ariane » ----------
  // URL du projet (Project Settings > Data API), sans barre finale, par ex. "https://abcdefgh.supabase.co".
  var URL_PROJET = "https://rhlcvqkukljfqfnyjmpy.supabase.co";
  // Clé PUBLIQUE du projet (Project Settings > API Keys > Publishable key, « sb_publishable_… »).
  // Elle peut figurer ici. Ne jamais y mettre une clé secrète (« sb_secret_… » ou « service_role »).
  var CLE_PUBLIQUE = "sb_publishable_XDVRR_M8nZnrHbreYLjBGg_uLhT3yFD";

  // Protection contre les robots (Cloudflare Turnstile) : clé PUBLIQUE du widget (« 0x4AAA… »). Vide, la
  // vérification est inactive. La clé secrète va seulement dans Supabase (Authentication > Attack Protection).
  // Ordre d'activation : publier d'abord le site avec cette clé, puis activer la protection dans Supabase ;
  // dans l'autre sens, plus aucun mail de connexion ne partirait.
  var CLE_ROBOT = "0x4AAAAAAHJ5HN1ujFFklno8";

  // Session gardée sur le poste : { acces, rafraichir, expire, id, email, admin, bloque, prenom, nom, couleur, avatar, palette, outils }.
  // Le menu (commun.js, entreeCompte) lit la même clé.
  var CLE_SESSION = "mini-outils-compte";
  var CLE_IDENTITE = "mini-outils-compte-identite";   // prénom, nom et avatar d'une inscription en attente du mail
  var CLE_RETOUR = "mini-outils-compte-retour";   // page à rouvrir après la connexion

  function configure() { return !!(URL_PROJET && CLE_PUBLIQUE); }
  function lit() { try { return JSON.parse(localStorage.getItem(CLE_SESSION)) || null; } catch (e) { return null; } }
  function ecrit(s) { try { localStorage.setItem(CLE_SESSION, JSON.stringify(s)); } catch (e) {} }
  function efface() { try { localStorage.removeItem(CLE_SESSION); } catch (e) {} previent(); }
  // Le menu (commun.js) se met à jour : l'événement « storage » ne part que vers les autres onglets.
  function previent() { try { window.dispatchEvent(new Event("mini-outils-compte")); } catch (e) {} }
  function maintenant() { return Math.floor(Date.now() / 1000); }

  // Appel de Supabase. jeton : jeton d'accès de l'utilisateur, s'il y en a un. Rend le JSON de
  // la réponse (null si elle est vide) ; en cas de refus, une erreur qui porte « statut ».
  function appel(methode, chemin, corps, jeton, entetes) {
    var h = { apikey: CLE_PUBLIQUE };
    if (jeton) h.Authorization = "Bearer " + jeton;
    if (corps !== undefined && corps !== null) h["Content-Type"] = "application/json";
    Object.keys(entetes || {}).forEach(function (k) { h[k] = entetes[k]; });
    return fetch(URL_PROJET + chemin, { method: methode, headers: h, body: corps !== undefined && corps !== null ? JSON.stringify(corps) : undefined })
      .then(function (rep) {
        return rep.text().then(function (texte) {
          var donnees = null;
          try { donnees = texte ? JSON.parse(texte) : null; } catch (e) {}
          if (rep.ok) return donnees;
          var err = new Error((donnees && (donnees.msg || donnees.message || donnees.error_description || donnees.error)) || ("Erreur " + rep.status));
          err.statut = rep.status;
          err.code = donnees && (donnees.error_code || donnees.code);
          throw err;
        });
      });
  }

  // Date d'expiration (secondes) inscrite dans un jeton d'accès.
  function expiration(jeton) {
    try {
      var p = jeton.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      return JSON.parse(atob(p + "===".slice((p.length + 3) % 4))).exp || 0;
    } catch (e) { return 0; }
  }

  // Jeton d'accès valide : celui de la session, renouvelé s'il expire dans la minute.
  // Session refusée par Supabase (compte supprimé, session révoquée) : elle est effacée.
  var renouvellement = null;
  function jeton() {
    var s = lit();
    if (!s || !configure()) return Promise.reject(new Error("Non connecté"));
    if (s.expire - maintenant() > 60) return Promise.resolve(s.acces);
    if (!renouvellement) {
      renouvellement = appel("POST", "/auth/v1/token?grant_type=refresh_token", { refresh_token: s.rafraichir })
        .then(function (r) {
          var t = lit() || s;
          t.acces = r.access_token; t.rafraichir = r.refresh_token; t.expire = expiration(r.access_token);
          ecrit(t);
          return t.acces;
        }, function (err) {
          if (err.statut === 400 || err.statut === 401 || err.statut === 403) efface();
          throw err;
        })
        .then(function (x) { renouvellement = null; return x; }, function (e) { renouvellement = null; throw e; });
    }
    return renouvellement;
  }

  // Domaine d'une adresse mail, en minuscules (« ariane-experts.com »).
  function domaineDe(email) { var e = String(email || "").toLowerCase(); return e.slice(e.indexOf("@") + 1); }

  // Relit le compte et ses accès, et les range dans la session. Rend la session.
  function profil() {
    return jeton().then(function (j) {
      var s = lit();
      return Promise.all([
        // Prénom, nom, couleur et avatar : encart du menu (1.216.0, 1.218.0, 1.221.0), absents tant que scripts/supabase.sql n'est pas relancé.
        appel("GET", "/rest/v1/comptes?select=admin,bloque,prenom,nom,couleur,avatar&id=eq." + s.id, null, j).catch(function (err) {
          if (err.statut === 400) return appel("GET", "/rest/v1/comptes?select=admin,bloque,prenom,nom,couleur&id=eq." + s.id, null, j);
          throw err;
        }).catch(function (err) {
          if (err.statut === 400) return appel("GET", "/rest/v1/comptes?select=admin,bloque&id=eq." + s.id, null, j);
          throw err;
        }),
        appel("GET", "/rest/v1/acces?select=outil&compte=eq." + s.id, null, j),
        // Catégorie du domaine de l'adresse (couleurs du site) ; table absente tant que
        // scripts/supabase.sql n'est pas relancé : le site garde alors le bleu d'origine.
        appel("GET", "/rest/v1/domaines?select=categorie&domaine=eq." + encodeURIComponent(domaineDe(s.email)), null, j).catch(function () { return []; }),
        // Outils du portail affectés à ce compte (type d'accès et cabinet), depuis 1.138.0.
        appel("GET", "/rest/v1/affectations?select=outil,type,cabinet&compte=eq." + s.id, null, j).catch(function () { return []; }),
        // Palette des pastilles (1.219.0) ; sans elle, commun.js garde les douze couleurs d'origine.
        appel("GET", "/rest/v1/couleurs?select=id,nom,code&order=id", null, j).catch(function () { return null; })
      ]).then(function (r) {
        var t = lit() || s;
        t.categorie = (r[2] && r[2][0] && r[2][0].categorie) || "";
        t.admin = !!(r[0] && r[0][0] && r[0][0].admin);
        t.bloque = !!(r[0] && r[0][0] && r[0][0].bloque);
        t.prenom = (r[0] && r[0][0] && r[0][0].prenom) || "";
        t.nom = (r[0] && r[0][0] && r[0][0].nom) || "";
        t.couleur = r[0] && r[0][0] && r[0][0].couleur != null ? r[0][0].couleur : null;
        t.avatar = (r[0] && r[0][0] && r[0][0].avatar) || null;
        t.outils = (r[1] || []).map(function (l) { return l.outil; });
        t.affectations = r[3] || [];
        t.palette = r[4] && r[4].length ? r[4] : null;
        ecrit(t);
        previent();   // entrée « Administration » du menu, selon le rôle relu
        return t;
      });
    });
  }

  // Adresse de connexion.html, où le lien du mail ramène.
  function adresseConnexion() { return location.origin + location.pathname.replace(/[^\/]*$/, "") + "connexion.html"; }

  // ---------- Vérification anti-robots ----------
  // Chargée seulement au moment d'un envoi de mail, jamais à l'ouverture d'une page. Le plus souvent
  // rien ne s'affiche ; en cas de doute, une case à cocher apparaît au centre de l'écran. La preuve ne sert
  // qu'une fois : chaque envoi en demande une nouvelle. C'est Supabase qui la contrôle, pas cette page.
  var chargementRobot = null;
  function chargeRobot() {
    if (window.turnstile) return Promise.resolve();
    if (!chargementRobot) {
      chargementRobot = new Promise(function (ok, non) {
        var s = document.createElement("script"), delai = setTimeout(function () { s.onerror(); }, 15000);
        s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        s.onload = function () { clearTimeout(delai); if (window.turnstile) ok(); else s.onerror(); };
        s.onerror = function () { clearTimeout(delai); chargementRobot = null; s.remove(); non(refusRobot()); };
        document.head.appendChild(s);
      });
    }
    return chargementRobot;
  }
  function refusRobot() { return new Error("la vérification anti-robots n'a pas abouti ; vérifiez votre connexion ou votre bloqueur de publicités, puis réessayez"); }
  function preuveRobot() {
    if (!CLE_ROBOT) return Promise.resolve(null);
    return chargeRobot().then(function () {
      return new Promise(function (ok, non) {
        var cadre = document.createElement("div"), id = null, fini = false, delai = 0;
        cadre.className = "verif-robot";
        cadre.style.cssText = "position:fixed;z-index:2147483000;left:50%;top:50%;transform:translate(-50%,-50%)";
        document.body.appendChild(cadre);
        var termine = function (suite, valeur) {
          if (fini) return;
          fini = true; clearTimeout(delai);
          try { window.turnstile.remove(id); } catch (e) {}
          cadre.remove(); suite(valeur);
        };
        var echec = function () { termine(non, refusRobot()); return true; };
        delai = setTimeout(echec, 120000);
        try {
          id = window.turnstile.render(cadre, { sitekey: CLE_ROBOT, action: "connexion", appearance: "interaction-only", language: "fr", theme: "light",
            callback: function (preuve) { termine(ok, preuve); }, "error-callback": echec, "timeout-callback": echec, "unsupported-callback": echec });
        } catch (e) { echec(); }
      });
    });
  }
  // Seul point d'envoi d'un mail de connexion (connexion, inscription, invitation, portail client).
  // Sans preuve (Cloudflare injoignable ou bloqué), la demande part quand même : Supabase la refuse si la
  // protection y est active, et l'accepte sinon. Désactiver l'option dans Supabase suffit donc à tout rétablir.
  function demandeMail(cible, corps) {
    return preuveRobot().catch(function () { return null; }).then(function (preuve) {
      if (preuve) corps.gotrue_meta_security = { captcha_token: preuve };
      return appel("POST", "/auth/v1/otp?redirect_to=" + encodeURIComponent(cible), corps);
    }).catch(function (err) { throw /captcha/i.test((err.code || "") + " " + err.message) ? refusRobot() : err; });
  }

  // Envoie le lien magique. retour : page à rouvrir une fois connecté (facultatif).
  // identite : { prenom, nom, avatar } d'une inscription (facultatif). La base la reprend à la création du
  // compte ; elle est aussi gardée sur le poste, pour compléter un compte déjà créé sans nom.
  // arrivee : page qui reçoit le lien du mail (facultatif, connexion.html par défaut). Le modèle de
  // mail de Supabase la lit ({{ .RedirectTo }}) : le portail client (client.html) reçoit ainsi son
  // propre mail, sobre. Elle doit figurer dans les « Redirect URLs » de Supabase.
  function demandeLien(email, retour, arrivee, identite) {
    if (!configure()) return Promise.reject(new Error("Les comptes ne sont pas encore ouverts."));
    try { if (retour) localStorage.setItem(CLE_RETOUR, retour); else localStorage.removeItem(CLE_RETOUR); } catch (e) {}
    var cible = arrivee ? location.origin + location.pathname.replace(/[^\/]*$/, "") + arrivee : adresseConnexion();
    return demandeMail(cible, identite ? { email: email, create_user: true, data: identite } : { email: email, create_user: true })
      .then(function (r) {
        try { if (identite) localStorage.setItem(CLE_IDENTITE, JSON.stringify({ email: email.toLowerCase(), identite: identite })); } catch (e) {}
        return r;
      });
  }
  // La personne connectée complète son propre compte : sans effet si un nom y figure déjà (complete_identite).
  function completeIdentite(i) {
    return jeton().then(function (j) { return appel("POST", "/rest/v1/rpc/complete_identite", { p_prenom: i.prenom, p_nom: i.nom, p_avatar: i.avatar || null }, j); }).then(profil);
  }
  // Première ouverture de session après une inscription faite sur ce poste : le nom saisi rejoint le compte s'il lui manque.
  function reprendIdentite(s) {
    var g = null;
    try { g = JSON.parse(localStorage.getItem(CLE_IDENTITE)); } catch (e) {}
    if (!g || !g.identite || g.email !== String(s.email).toLowerCase()) return s;
    try { localStorage.removeItem(CLE_IDENTITE); } catch (e) {}
    return s.prenom || s.nom ? s : completeIdentite(g.identite).catch(function () { return s; });
  }

  // À l'ouverture de connexion.html : si l'adresse porte les jetons du lien magique
  // (« #access_token=…&refresh_token=… »), ouvre la session. Rend la session, ou null s'il n'y
  // avait pas de lien ; un lien expiré ou déjà utilisé donne une erreur.
  function retourLien() {
    var p = new URLSearchParams(location.hash.replace(/^#/, ""));
    if (!p.get("access_token") && !p.get("error_description") && !p.get("error")) return Promise.resolve(null);
    history.replaceState(null, "", location.pathname + location.search);   // les jetons ne restent pas dans l'adresse
    if (!p.get("access_token")) {
      var perime = p.get("error_code") === "otp_expired";
      return Promise.reject(new Error(perime ? "Ce lien a expiré ou a déjà servi. Demandez-en un nouveau." : (p.get("error_description") || "Connexion refusée.")));
    }
    var acces = p.get("access_token");
    return appel("GET", "/auth/v1/user", null, acces).then(function (u) {
      ecrit({ acces: acces, rafraichir: p.get("refresh_token"), expire: expiration(acces), id: u.id, email: u.email, admin: false, outils: [] });
      return profil().then(reprendIdentite);
    });
  }
  // Session rendue par Supabase après vérification d'un code ou d'un jeton (POST /auth/v1/verify).
  function ouvreSession(r) {
    if (!r || !r.access_token) throw new Error("Connexion refusée.");
    var u = r.user || {};
    ecrit({ acces: r.access_token, rafraichir: r.refresh_token, expire: expiration(r.access_token), id: u.id, email: u.email, admin: false, outils: [] });
    return profil().then(reprendIdentite);
  }
  function messageRefus(err) {
    var code = String(err && (err.code || "") || ""), texte = String(err && err.message || "");
    if (/expired|invalid|otp/i.test(code + " " + texte)) return new Error("Ce code ou ce lien a expiré, a déjà servi ou n'est pas le bon. Demandez-en un nouveau.");
    return err;
  }
  // Code reçu par mail ({{ .Token }} des modèles) : saisi sur ce poste, il ne peut pas être
  // « consommé » par l'antivirus d'une messagerie qui ouvre les liens avant l'utilisateur.
  // Supabase l'accepte en type « email » (connexion) ; une première connexion peut demander
  // « signup ».
  function verifieCode(email, code) {
    if (!configure()) return Promise.reject(new Error("Les comptes ne sont pas encore ouverts."));
    var corps = function (type) { return { type: type, email: String(email || "").trim(), token: String(code || "").replace(/\s+/g, "") }; };
    return appel("POST", "/auth/v1/verify", corps("email"))
      .catch(function (err) { if (err.statut >= 400 && err.statut < 500) return appel("POST", "/auth/v1/verify", corps("signup")).catch(function () { throw err; }); throw err; })
      .then(ouvreSession, function (err) { throw messageRefus(err); });
  }
  // Lien du mail qui porte un jeton (« connexion.html?token_hash=…&type=… ») : la page ne le valide
  // qu'au clic sur « Terminer la connexion ». Un antivirus qui ouvre le lien ne le consomme pas.
  function jetonDuLien() {
    var p = new URLSearchParams(location.search);
    return p.get("token_hash") ? { jeton: p.get("token_hash"), type: p.get("type") || "email" } : null;
  }
  function valideLien(l) {
    if (!configure()) return Promise.reject(new Error("Les comptes ne sont pas encore ouverts."));
    return appel("POST", "/auth/v1/verify", { type: l.type, token_hash: l.jeton })
      .then(function (r) { history.replaceState(null, "", location.pathname); return ouvreSession(r); }, function (err) { throw messageRefus(err); });
  }
  // Page à rouvrir après la connexion (lue une seule fois) : un fichier du site, rien d'autre.
  function retourPrevu() {
    var r = "";
    try { r = localStorage.getItem(CLE_RETOUR) || ""; localStorage.removeItem(CLE_RETOUR); } catch (e) {}
    return /^[a-z0-9-]+\.html$/.test(r) ? r : "";
  }

  function deconnecte() {
    var s = lit();
    efface();
    if (!s || !configure()) return Promise.resolve();
    return appel("POST", "/auth/v1/logout", null, s.acces).catch(function () {});
  }

  // Session connue sur le poste (sans appel au serveur), ou null.
  function session() {
    var s = lit();
    return s && s.email ? { id: s.id, email: s.email, admin: !!s.admin, bloque: !!s.bloque, outils: s.outils || [], prenom: s.prenom || "", nom: s.nom || "" } : null;
  }
  // Le compte connecté a-t-il accès à cet outil PRO ? D'après la session gardée ; un administrateur
  // a tout, un compte bloqué n'a rien.
  function aAcces(outil) {
    var s = session();
    return !!s && !s.bloque && (s.admin || s.outils.indexOf(outil) !== -1);
  }

  // ---------- Administration (refusé par la base si le compte n'est pas administrateur) ----------
  // « vu_le » (dernière activité) n'existe qu'une fois scripts/supabase.sql relancé : sans elle,
  // la liste est relue sans cette colonne.
  function comptes() {
    return jeton().then(function (j) {
      var lecture = function (champs) { return appel("GET", "/rest/v1/comptes?select=" + champs + "&order=email", null, j); };
      return Promise.all([
        // « prenom », « nom » (1.216.0), « couleur » (1.218.0) et « avatar » (1.221.0) : même précaution que « vu_le ».
        lecture("id,email,admin,bloque,cree_le,vu_le,prenom,nom,couleur,avatar").catch(function (err) {
          if (err.statut === 400) return lecture("id,email,admin,bloque,cree_le,vu_le,prenom,nom,couleur");
          throw err;
        }).catch(function (err) {
          if (err.statut === 400) return lecture("id,email,admin,bloque,cree_le,vu_le");
          throw err;
        }).catch(function (err) {
          if (err.statut === 400) return lecture("id,email,admin,bloque,cree_le");
          throw err;
        }),
        appel("GET", "/rest/v1/acces?select=compte,outil", null, j)
      ]);
    }).then(function (r) {
      var parCompte = {};
      (r[1] || []).forEach(function (a) { (parCompte[a.compte] = parCompte[a.compte] || []).push(a.outil); });
      return (r[0] || []).map(function (c) { return { id: c.id, email: c.email, admin: c.admin, bloque: c.bloque, creeLe: c.cree_le, vuLe: c.vu_le || "", outils: parCompte[c.id] || [],
                                                     prenom: c.prenom || "", nom: c.nom || "", nommable: "nom" in c, couleur: c.couleur == null ? null : c.couleur, avatar: "avatar" in c ? c.avatar || null : undefined }; });
    });
  }
  // Catégories des domaines : { "ariane-experts.com": "cabinet", … }. Vide si la table n'existe pas encore.
  function categoriesDomaines() {
    return jeton().then(function (j) { return appel("GET", "/rest/v1/domaines?select=domaine,categorie", null, j); })
      .then(function (l) { var m = {}; (l || []).forEach(function (x) { m[x.domaine] = x.categorie; }); return m; });
  }
  // Range un domaine dans une catégorie (« cabinet » ou « externe »), ou lui retire sa catégorie (vide).
  function definitCategorie(domaine, categorie) {
    return jeton().then(function (j) {
      if (!categorie) return appel("DELETE", "/rest/v1/domaines?domaine=eq." + encodeURIComponent(domaine), null, j, { Prefer: "return=minimal" });
      return appel("POST", "/rest/v1/domaines?on_conflict=domaine", { domaine: domaine, categorie: categorie, modifie_le: new Date().toISOString() }, j,
                   { Prefer: "return=minimal,resolution=merge-duplicates" });
    });
  }
  function donneAcces(compte, outil) {
    return jeton().then(function (j) {
      return appel("POST", "/rest/v1/acces?on_conflict=compte,outil", { compte: compte, outil: outil }, j, { Prefer: "return=minimal,resolution=ignore-duplicates" });
    });
  }
  function retireAcces(compte, outil) {
    return jeton().then(function (j) {
      return appel("DELETE", "/rest/v1/acces?compte=eq." + compte + "&outil=eq." + encodeURIComponent(outil), null, j, { Prefer: "return=minimal" });
    });
  }

  // Invite une adresse : son compte est créé aussitôt et elle reçoit le mail de connexion (le même
  // lien magique que sur connexion.html, valable une heure). Passé ce délai, la personne demande
  // elle-même un nouveau lien : son compte et ses accès l'attendent. L'appel part sans le jeton de
  // l'administrateur et ne touche pas à la page de retour de ce poste.
  // arrivee : page qui reçoit le lien (client.html pour une invitation au portail, qui reçoit alors son mail sobre).
  function invite(email, arrivee) {
    if (!configure()) return Promise.reject(new Error("Les comptes ne sont pas encore ouverts."));
    var cible = arrivee ? location.origin + location.pathname.replace(/[^\/]*$/, "") + arrivee : adresseConnexion();
    return demandeMail(cible, { email: email, create_user: true });
  }
  // Prénom et nom d'un compte, saisis par un administrateur (vides : effacés).
  function definitNom(compte, prenom, nom) {
    return jeton().then(function (j) { return appel("POST", "/rest/v1/rpc/definit_nom", { cible: compte, prenom: prenom || "", nom: nom || "" }, j); });
  }
  // Couleur de la pastille (numéro dans la palette) ; null : bleu du site.
  function definitCouleur(compte, couleur) {
    return jeton().then(function (j) { return appel("POST", "/rest/v1/rpc/definit_couleur", { cible: compte, couleur: couleur }, j); });
  }
  // Avatar (nom d'une image de images/avatars, liste AVATARS de commun.js) ; null : pastille de couleur.
  function definitAvatar(compte, avatar) {
    return jeton().then(function (j) { return appel("POST", "/rest/v1/rpc/definit_avatar", { cible: compte, avatar: avatar }, j); });
  }
  // Palette des pastilles : [{ id, nom, code }]. Ajout (id vide), changement et suppression, administrateur seul.
  function couleurs() {
    return jeton().then(function (j) { return appel("GET", "/rest/v1/couleurs?select=id,nom,code&order=id", null, j); });
  }
  function enregistreCouleur(id, nom, code) {
    return jeton().then(function (j) { return appel("POST", "/rest/v1/rpc/enregistre_couleur", { p_id: id, p_nom: nom, p_code: code }, j); });
  }
  function supprimeCouleur(id) {
    return jeton().then(function (j) { return appel("POST", "/rest/v1/rpc/supprime_couleur", { p_id: id }, j); });
  }
  // « Henri MARCHAL » ; vide si le compte n'a pas de nom.
  function nomComplet(c) { return [c.prenom, String(c.nom || "").toLocaleUpperCase("fr")].filter(Boolean).join(" "); }
  // Recherche d'un compte par son nom ou son adresse, sans tenir compte des accents ni des majuscules.
  function correspond(c, recherche) {
    var simple = function (t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); };
    var texte = simple(nomComplet(c) + " " + c.nom + " " + c.prenom + " " + c.email);
    return simple(recherche).split(/\s+/).every(function (mot) { return texte.indexOf(mot) !== -1; });
  }
  // Bloque ou débloque un compte : bloqué, il peut se connecter mais n'ouvre plus aucun outil PRO.
  function bloqueCompte(compte, bloquer) {
    return jeton().then(function (j) { return appel("POST", "/rest/v1/rpc/bloque_compte", { cible: compte, bloquer: !!bloquer }, j); });
  }
  // Nomme un autre compte administrateur, ou lui retire le rôle. La base refuse si l'appelant n'est
  // pas administrateur, s'il se retire le rôle à lui-même, s'il s'agit du dernier administrateur ou
  // si le compte à nommer est bloqué (scripts/supabase.sql, definit_admin).
  function definitAdmin(compte, admin) {
    return jeton().then(function (j) { return appel("POST", "/rest/v1/rpc/definit_admin", { cible: compte, admin: !!admin }, j); });
  }
  // Supprime un compte et ses accès. La même adresse peut se réinscrire, sans aucun accès.
  function supprimeCompte(compte) {
    return jeton().then(function (j) { return appel("POST", "/rest/v1/rpc/supprime_compte", { cible: compte }, j); });
  }
  // Journal des actions, les plus récentes d'abord (table « journal », tenue par la base).
  // filtre : "connexions" (les connexions seules), "actions" (tout sauf les connexions), ou vide.
  function journal(nombre, filtre) {
    var condition = filtre === "connexions" ? "&action=eq.connexion" : filtre === "actions" ? "&action=neq.connexion" : "";
    return jeton().then(function (j) {
      return appel("GET", "/rest/v1/journal?select=id,fait_le,action,cible,outil,par" + condition + "&order=fait_le.desc,id.desc&limit=" + (nombre || 200), null, j);
    }).then(function (l) {
      return (l || []).map(function (x) { return { id: x.id, faitLe: x.fait_le, action: x.action, cible: x.cible || "", outil: x.outil || "", par: x.par || "" }; });
    });
  }
  // Rapports de la routine (table « rapports_routine », lisible par les seuls administrateurs) :
  // les plus récents d'abord ; le contenu complet n'est lu que pour le rapport ouvert.
  function rapportsRoutine(nombre) {
    return jeton().then(function (j) {
      return appel("GET", "/rest/v1/rapports_routine?select=id,cree_le,titre,resume&order=cree_le.desc,id.desc&limit=" + (nombre || 100), null, j);
    }).then(function (l) {
      return (l || []).map(function (x) { return { id: x.id, creeLe: x.cree_le, titre: x.titre, resume: x.resume || "" }; });
    });
  }
  function rapportRoutine(id) {
    return jeton().then(function (j) { return appel("GET", "/rest/v1/rapports_routine?select=contenu&id=eq." + Number(id), null, j); })
      .then(function (l) { return (l && l[0] && l[0].contenu) || ""; });
  }
  function supprimeRapportRoutine(id) {
    return jeton().then(function (j) { return appel("DELETE", "/rest/v1/rapports_routine?id=eq." + Number(id), null, j); });
  }
  // Réglages des outils du portail (table « outils_portail », 1.126.0) : client qui voit l'outil et
  // fournisseur qui le signe. Chaque compte lit les lignes qui le concernent ; un administrateur les change.
  function outilsPortail() {
    return jeton().then(function (j) { return appel("GET", "/rest/v1/outils_portail?select=outil,client,fournisseur", null, j); });
  }
  function definitOutilPortail(outil, client, fournisseur) {
    return jeton().then(function (j) {
      return appel("POST", "/rest/v1/outils_portail?on_conflict=outil", { outil: outil, client: client, fournisseur: fournisseur, modifie_le: new Date().toISOString() }, j,
                   { Prefer: "return=minimal,resolution=merge-duplicates" });
    });
  }
  // Affectations du portail (table « affectations », 1.138.0) : une personne, un outil, un type
  // d'accès (client, tarifold) et un cabinet (ariane). Un administrateur les lit toutes
  // et les change ; affecte() crée ou remplace l'affectation de cet outil pour ce compte.
  function affectations() {
    return jeton().then(function (j) { return appel("GET", "/rest/v1/affectations?select=compte,outil,type,cabinet", null, j); });
  }
  function affecte(compte, outil, type, cabinet) {
    return jeton().then(function (j) {
      return appel("POST", "/rest/v1/affectations?on_conflict=compte,outil", { compte: compte, outil: outil, type: type, cabinet: cabinet, donne_le: new Date().toISOString() }, j,
                   { Prefer: "return=minimal,resolution=merge-duplicates" });
    });
  }
  function retireAffectation(compte, outil) {
    return jeton().then(function (j) {
      return appel("DELETE", "/rest/v1/affectations?compte=eq." + compte + "&outil=eq." + encodeURIComponent(outil), null, j, { Prefer: "return=minimal" });
    });
  }
  // Nouveaux comptes, adresse confirmée, dont aucun administrateur ne s'est encore occupé (« traite_le » vide).
  function comptesATraiter() {
    return jeton().then(function (j) {
      return appel("GET", "/rest/v1/comptes?select=id,email,prenom,nom,avatar,couleur,cree_le&traite_le=is.null&vu_le=not.is.null&admin=is.false&bloque=is.false&order=cree_le.desc", null, j);
    });
  }
  // Classe un nouveau compte sans lui ouvrir d'accès. Un premier accès ouvert le classe tout seul (base).
  function classeCompte(compte) {
    return jeton().then(function (j) { return appel("POST", "/rest/v1/rpc/classe_compte", { cible: compte }, j); });
  }
  // Inscrit au journal une invitation qui vient de partir (le mail ne passe pas par la base).
  function noteInvitation(email) {
    return jeton().then(function (j) { return appel("POST", "/rest/v1/rpc/note_invitation", { adresse: email }, j); });
  }

  // Annonce d'un outil PRO préparée dans admin.html : les comptes prévenus sont notés au journal.
  function noteAnnonce(adresses, outil) {
    return jeton().then(function (j) { return appel("POST", "/rest/v1/rpc/note_annonce", { adresses: adresses, p_outil: outil }, j); });
  }
  // Comptes déjà prévenus d'un outil : { adresse en minuscules: date ISO de la dernière annonce }.
  function annonces(outil) {
    return jeton().then(function (j) {
      return appel("GET", "/rest/v1/journal?select=cible,fait_le&action=eq.annonce&outil=eq." + encodeURIComponent(outil) + "&order=fait_le.asc", null, j);
    }).then(function (l) {
      var r = {};
      (l || []).forEach(function (x) { if (x.cible) r[x.cible.toLowerCase()] = x.fait_le; });
      return r;
    });
  }

  // Dernière activité du compte connecté (appelée par commun.js, une fois par jour au plus).
  function noteActivite() {
    return jeton().then(function (j) { return appel("POST", "/rest/v1/rpc/note_activite", {}, j); });
  }

  // ---------- Fichier privé (stockage Supabase) ----------
  // Document protégé d'un outil PRO (guide fiscal BNC…), rangé dans un seau privé du stockage :
  // la base ne le rend qu'aux comptes qui ont l'accès à l'outil (scripts/supabase.sql, seau
  // « guides »). chemin : « seau/outil/fichier ». Rend le contenu (ArrayBuffer).
  function fichierPrive(chemin) {
    return jeton().then(function (j) {
      return fetch(URL_PROJET + "/storage/v1/object/authenticated/" + chemin, { headers: { apikey: CLE_PUBLIQUE, Authorization: "Bearer " + j } });
    }).then(function (rep) {
      if (rep.ok) return rep.arrayBuffer();
      var err = new Error(rep.status === 400 || rep.status === 404 ? "Fichier introuvable ou accès refusé" : "Erreur " + rep.status);
      err.statut = rep.status;
      throw err;
    });
  }

  // ---------- Page du wiki (table protégée) ----------
  // Pages du wiki du cabinet rangées dans la table wiki_pages : la base ne les rend qu'aux comptes
  // qui ont l'accès « wiki » (scripts/supabase.sql). Rend le HTML de la page (texte).
  function pageWiki(page) {
    return jeton().then(function (j) {
      return fetch(URL_PROJET + "/rest/v1/wiki_pages?select=contenu&page=eq." + encodeURIComponent(page),
        { headers: { apikey: CLE_PUBLIQUE, Authorization: "Bearer " + j }, cache: "no-store" });
    }).then(function (rep) {
      if (!rep.ok) { var e = new Error("Erreur " + rep.status); e.statut = rep.status; throw e; }
      return rep.json();
    }).then(function (l) {
      if (!l || !l.length) { var e = new Error("Page introuvable ou accès refusé"); e.statut = 404; throw e; }
      return l[0].contenu;
    });
  }

  // ---------- Fichier d'un outil PRO (table protégée) ----------
  // Table outils_prives : la base ne rend un fichier qu'aux comptes qui ont l'accès à l'outil
  // (scripts/supabase.sql). Rend son contenu (texte).
  function outilPrive(outil, nom) {
    return jeton().then(function (j) {
      return fetch(URL_PROJET + "/rest/v1/outils_prives?select=contenu&outil=eq." + encodeURIComponent(outil) + "&nom=eq." + encodeURIComponent(nom),
        { headers: { apikey: CLE_PUBLIQUE, Authorization: "Bearer " + j }, cache: "no-store" });
    }).then(function (rep) {
      if (!rep.ok) { var e = new Error("Erreur " + rep.status); e.statut = rep.status; throw e; }
      return rep.json();
    }).then(function (l) {
      if (!l || !l.length) { var e = new Error("Fichier introuvable ou accès refusé"); e.statut = 404; throw e; }
      return l[0].contenu;
    });
  }

  // ---------- Verrou d'un outil PRO ----------
  // zone : élément de classe « zone-pro » qui contient « .contenu-pro » (l'outil) et « .verrou-pro »
  // (le cadre affiché par-dessus). L'outil est débloqué aussitôt d'après la session du poste, puis
  // l'accès est revérifié auprès de Supabase. surOuverture : appelée quand l'outil se débloque.
  // Le cadre « Outil PRO » est le même sur toutes les pages : il suffit d'y poser
  // <div class="verrou-pro" hidden></div>, son contenu est écrit ici.
  function verrouPro(outil, zone, surOuverture) {
    var contenu = zone.querySelector(".contenu-pro"), cadre = zone.querySelector(".verrou-pro");
    if (!cadre.firstElementChild) {
      cadre.innerHTML = '<div class="panel carte-compte"><span class="logo-compte logo-ariane" aria-hidden="true">' +
        '</span>' +
        '<p class="eyebrow">Outil PRO</p><p class="titre-verrou"></p>' +
        // Ce qu'apporte un outil PRO, puis l'action principale (demander l'accès) et la connexion en second.
        '<ul class="atouts-pro"><li>Des outils plus poussés, réservés aux cabinets partenaires.</li>' +
        '<li>Les mêmes garanties : calcul dans le navigateur, rien n\'est envoyé.</li>' +
        '<li>L\'accès est ouvert compte par compte, sur simple demande.</li></ul>' +
        '<a class="btn demande-acces" href="#">Demander l\'accès</a><a class="btn creer-compte" href="#">Créer un compte</a><a class="btn ghost lien-connexion" href="connexion.html">Se connecter</a></div>';
    }
    var ouvert = null;
    var applique = function () {
      var s = session(), ok = aAcces(outil);
      zone.classList.toggle("verrouillee", !ok);
      contenu.inert = !ok;
      if (ok) contenu.removeAttribute("aria-hidden"); else contenu.setAttribute("aria-hidden", "true");
      cadre.hidden = ok;
      var texte = cadre.querySelector(".titre-verrou"), lien = cadre.querySelector("a.btn");
      if (texte) texte.textContent = !configure() ? "Les comptes ne sont pas encore ouverts." :
        (s && s.bloque ? "Votre compte (" + s.email + ") est bloqué." :
         s ? "Votre compte (" + s.email + ") n'a pas encore accès à cet outil." : "Connectez-vous pour utiliser cet outil.");
      lien = cadre.querySelector("a.lien-connexion") || lien;
      if (lien) {
        lien.textContent = s ? "Voir mon compte" : "Se connecter";
        lien.href = "connexion.html" + (s ? "" : "?retour=" + encodeURIComponent(outil + ".html"));
      }
      // « Demander l'accès » : un courriel prérempli, avec l'outil et le compte s'il y en a un.
      var demande = cadre.querySelector("a.demande-acces");
      if (demande) {
        // Visiteur : il crée son compte, un administrateur est prévenu. Compte sans accès : il écrit.
        var creer = cadre.querySelector("a.creer-compte");
        creer.hidden = !!s; creer.href = "connexion.html?inscription=1&retour=" + encodeURIComponent(outil + ".html");
        demande.hidden = !s || s.bloque;
        demande.href = "mailto:simon@structurre.fr?subject=" + encodeURIComponent("Accès à l'outil PRO « " + document.title.split(" — ")[0] + " »") +
          "&body=" + encodeURIComponent("Bonjour,\n\nJe souhaite accéder à cet outil" + (s ? " avec le compte " + s.email : "") + ".\n\nMerci.");
      }
      if (ok && ouvert !== true && surOuverture) surOuverture();
      ouvert = ok;
    };
    applique();
    if (session() && configure()) profil().then(applique, applique);
    // Connexion ou déconnexion dans un autre onglet.
    window.addEventListener("storage", function (e) { if (e.key === CLE_SESSION) applique(); });
  }

  return { configure: configure, session: session, aAcces: aAcces, demandeLien: demandeLien, completeIdentite: completeIdentite, comptesATraiter: comptesATraiter, classeCompte: classeCompte, retourLien: retourLien, retourPrevu: retourPrevu,
           verifieCode: verifieCode, jetonDuLien: jetonDuLien, valideLien: valideLien,
           profil: profil, deconnecte: deconnecte, comptes: comptes, donneAcces: donneAcces, retireAcces: retireAcces,
           invite: invite, bloqueCompte: bloqueCompte, definitNom: definitNom, definitCouleur: definitCouleur, definitAvatar: definitAvatar, couleurs: couleurs, enregistreCouleur: enregistreCouleur, supprimeCouleur: supprimeCouleur, nomComplet: nomComplet, correspond: correspond, definitAdmin: definitAdmin, supprimeCompte: supprimeCompte, journal: journal, rapportsRoutine: rapportsRoutine, rapportRoutine: rapportRoutine, supprimeRapportRoutine: supprimeRapportRoutine, noteInvitation: noteInvitation, noteAnnonce: noteAnnonce, annonces: annonces, noteActivite: noteActivite,
           fichierPrive: fichierPrive, pageWiki: pageWiki, outilPrive: outilPrive, verrouPro: verrouPro, domaineDe: domaineDe, categoriesDomaines: categoriesDomaines, definitCategorie: definitCategorie,
           outilsPortail: outilsPortail, definitOutilPortail: definitOutilPortail,
           affectations: affectations, affecte: affecte, retireAffectation: retireAffectation };
})();
