// Outils du portail client (client.html), partagés avec son administration (client-admin.html)
// et avec les pages des outils. Valeurs par défaut ci-dessous ; l'administration du portail peut
// changer, pour chaque outil, le client qui le voit et le fournisseur qui le signe (table
// « outils_portail » de Supabase, depuis 1.126.0). charge() fusionne ces réglages.
// Exemple : { cle: "mon-outil", fichier: "mon-outil.html", nom: "Mon outil", description: "…", acces: ["tarifold"], fournisseur: "ariane" }
// beta: true ajoute la pastille « BÊTA » sur la carte de l'outil (depuis 1.131.0).
window.MiniPortail = {
  OUTILS: [
    { cle: "releve-factor", fichier: "releve-factor.html", nom: "Relevé du factor", description: "Lit les documents du factor (compte courant, réserves, comptes acheteurs), les contrôle et prépare l'écriture d'OD.", acces: ["tarifold"], fournisseur: "ariane", beta: true },
    { cle: "lettrage-encaissements", fichier: "lettrage-encaissements.html", nom: "Lettrage des encaissements", description: "Rapproche les encaissements des factures d'un compte client par le numéro de facture du libellé, et propose un code de lettrage.", acces: ["era"], fournisseur: "ariane", beta: true }
  ],
  // Clients qui ont leur propre espace dans le portail : nom, logo et couleurs (depuis 1.139.0).
  MARQUES: {
    tarifold: { nom: "Tarifold", logo: "images/tarifold-logo.png", largeur: 120, hauteur: 30 },
    era: { nom: "ERA@C3", logo: "images/era-c3-logo.png", largeur: 101, hauteur: 30 }
  },
  // Types d'accès d'un domaine, dans l'ordre de la liste déroulante. Client et Tarifold ouvrent leur
  // espace du portail. Depuis 1.139.1, aucun type n'ouvre d'outil : seules les affectations comptent.
  TYPES: [["", "Aucun type"], ["cabinet", "ARIANE EXPERTS"], ["externe", "Externe"], ["client", "Client"], ["tarifold", "Tarifold"], ["era", "ERA@C3"]],
  PORTAIL: ["client", "tarifold", "cabinet"],
  // Client qui voit un outil : tous les comptes du portail, ou un type d'accès.
  CLIENTS: [["tous", "Tous les clients"], ["client", "Client"], ["tarifold", "Tarifold"], ["era", "ERA@C3"]],
  // Fournisseur qui signe l'outil (« Un service … ») : logo officiel, ni recoloré ni déformé.
  FOURNISSEURS: {
    // Logo sur une ligne, sans la mention « Expertise comptable, audit, conseil » (depuis 1.129.1).
    // base : position de la ligne de base de « ariane EXPERTS » dans le logo (231,5 px sur 234),
    // pour aligner le texte « Un service » sur elle plutôt que sur le centre de l'image.
    // Seul cabinet du portail depuis 1.139.6 (STRUCTURRE retiré).
    ariane: { nom: "ARIANE EXPERTS", logo: "images/ariane-experts-logo.svg", hauteur: 18, ratio: 1576 / 234, base: 231.5 / 234 }
  },
  // Types d'accès et cabinets d'une affectation (personne, outil, type, cabinet), depuis 1.138.0.
  TYPES_AFFECTATION: [["client", "Client"], ["tarifold", "Tarifold"], ["era", "ERA@C3"]],
  // Outils ouverts à un compte ({ categorie, admin, affectations }), chacun avec le type d'accès et le
  // cabinet de son affectation : copies { …outil, acces: [type], fournisseur: cabinet }.
  // Un administrateur les a tous, aux valeurs par
  // défaut de l'outil ; les autres comptes n'ont que les outils qui leur sont affectés (1.138.0).
  outilsDu: function (compte) {
    var P = this, c = compte || {};
    if (this.voitTout(c.categorie, c.admin)) return this.OUTILS.slice();
    return (c.affectations || []).map(function (a) {
      var o = P.outil(a.outil);
      if (!o) return null;
      var copie = {};
      Object.keys(o).forEach(function (k) { copie[k] = o[k]; });
      copie.acces = [a.type];
      if (P.FOURNISSEURS[a.cabinet]) copie.fournisseur = a.cabinet;
      return copie;
    }).filter(Boolean);
  },
  // L'outil de clé cle tel que le voit ce compte (type et cabinet de son affectation), ou undefined.
  outilPour: function (compte, cle) { return this.outilsDu(compte).filter(function (o) { return o.cle === cle; })[0]; },
  // Valeurs proposées à l'affectation d'un outil : celles de l'administration du portail.
  defautAffectation: function (cle) {
    var o = this.outil(cle) || {}, t = (o.acces || [])[0];
    return { type: this.MARQUES[t] ? t : "client", cabinet: this.FOURNISSEURS[o.fournisseur] ? o.fournisseur : "ariane" };
  },
  // Tous les outils : administrateurs seulement. Un compte Cabinet n'a plus que ses affectations,
  // comme les autres (depuis 1.139.1), pour donner chaque outil à la personne qui en a besoin.
  voitTout: function (categorie, admin) { return !!admin; },
  outil: function (cle) { return this.OUTILS.filter(function (o) { return o.cle === cle; })[0]; },
  // Relit les réglages de l'administration ; sans la table (script SQL pas relancé), garde les valeurs par défaut.
  // Rend true si les réglages ont pu être lus.
  charge: function (C) {
    var P = this;
    if (!C || !C.outilsPortail || !C.session()) return Promise.resolve(false);
    return C.outilsPortail().then(function (l) {
      (l || []).forEach(function (r) {
        var o = P.outil(r.outil);
        if (!o) return;
        if (r.client) o.acces = [r.client];
        if (P.FOURNISSEURS[r.fournisseur]) o.fournisseur = r.fournisseur;
      });
      return true;
    }, function () { return false; });
  },
  // Signature « Un service <logo> » du fournisseur.
  signature: function (cle) {
    var f = this.FOURNISSEURS[cle] || this.FOURNISSEURS.ariane;
    var s = document.createElement("span"), i = document.createElement("img");
    s.className = "signature";
    s.appendChild(document.createTextNode("Un service "));
    i.src = f.logo; i.alt = f.nom; i.height = f.hauteur; i.width = Math.round(f.hauteur * f.ratio);
    i.style.cssText = "display:inline-block;margin-left:6px;vertical-align:" + (f.base ? (-(1 - f.base) * f.hauteur).toFixed(2) + "px" : "middle");
    s.appendChild(i);
    if (f.nomVisible) {
      i.alt = "";
      var n = document.createElement("span");
      n.textContent = f.nom;
      n.style.cssText = "display:inline;margin:0 0 0 4px;vertical-align:baseline;font-size:inherit;color:#1b2430;font-weight:600;letter-spacing:.02em";
      s.appendChild(n);
    }
    return s;
  }
};
