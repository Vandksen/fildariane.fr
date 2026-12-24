// Moteur des taxes de dépôt de marque : marque française (INPI) et marque de l'Union
// européenne (EUIPO). Taxes de dépôt selon le nombre de classes de Nice, échéances de
// l'enregistrement, et fichier calendrier (.ics) des relances de renouvellement.
//
// Montants en centimes. Dates au format {a, m, j}.
// Le fichier ne touche pas à la page : il sert au navigateur (window.MoteurMarques) comme aux
// contrôles lancés avec node (scripts/controle-marques.js).
(function (racine) {
  "use strict";

  // ---------- Barèmes. Quand un tarif change : tout est ici. ----------
  // Marques individuelles, dépôt et renouvellement en ligne.
  var BAREMES = {
    inpi: {
      nom: "Marque française (INPI)",
      office: "INPI",
      // Redevance de dépôt pour une classe, puis par classe au-delà de la première.
      depot: { premiere: 19000, deuxieme: 4000, suivantes: 4000 },
      renouvellement: { premiere: 29000, deuxieme: 4000, suivantes: 4000 },
      retard: { taux: 0.5, plafond: null },   // 50 % de la redevance de renouvellement due
      source: "INPI, « Tarifs applicables au 2 juillet 2026 » (arrêté du 24 avril 2008 modifié)",
      lien: "https://www.inpi.fr/ressources/propriete-intellectuelle/tarifs-procedures-et-prestations-de-linpi",
      verifieLe: "2026-12-02",
      confirme: true
    },
    euipo: {
      nom: "Marque de l'Union européenne (EUIPO)",
      office: "EUIPO",
      // Taxe de base (une classe), 2e classe, puis chaque classe à partir de la 3e.
      depot: { premiere: 85000, deuxieme: 5000, suivantes: 15000 },
      renouvellement: { premiere: 85000, deuxieme: 5000, suivantes: 15000 },
      retard: { taux: 0.25, plafond: 150000 },   // 25 % de la taxe de renouvellement, au plus 1 500 €
      source: "EUIPO, directives d'examen 2026 (version du 1er juillet 2026), partie B, section 2, et partie E, section 4 (règlement (UE) 2017/1001, annexe I)",
      lien: "https://guidelines.euipo.europa.eu/2319054/2445755/trade-mark-guidelines",
      verifieLe: "2026-12-02",
      // Montants lus dans les directives de l'EUIPO en vigueur : dépôt électronique 850 € /
      // 50 € / 150 € ; renouvellement en ligne identique ; retard 25 %, plafonné à 1 500 €.
      confirme: true
    }
  };

  // ---------- Classes ----------
  // « 9, 35 et 42 » -> [9, 35, 42] : numéros de 1 à 45, sans doublon, triés.
  // Les nombres hors de 1 à 45 sont rendus à part pour être signalés.
  function lireClasses(texte) {
    var vues = {}, classes = [], invalides = [];
    (String(texte).match(/\d+/g) || []).forEach(function (n) {
      var k = parseInt(n, 10);
      if (k < 1 || k > 45) { invalides.push(n); return; }
      if (!vues[k]) { vues[k] = true; classes.push(k); }
    });
    classes.sort(function (x, y) { return x - y; });
    return { classes: classes, invalides: invalides };
  }

  // ---------- Suggestion de classes ----------
  // À partir d'une description courte de l'activité, propose les classes de Nice dont le texte
  // officiel (intitulé, note explicative, éléments inclus) emploie les mêmes mots. Les exclusions
  // d'une classe renvoient à une autre (« la location de voitures (cl. 39) ») : leurs mots comptent
  // pour la classe de renvoi. S'y ajoutent des mots courants d'activité, absents des notes
  // officielles (MOTS_COURANTS). Une proposition à vérifier par le conseil, pas un classement.
  var VIDES = ("a au aux avec ce ces dans de des du en et est la le les leur leurs ou par pour sa se ses son sur un une " +
               "d l qu que qui nos notre vos votre plus tres tout tous toute toutes autre autres etc ainsi comme " +
               "activite activites societe entreprise client clients notamment exemple type types produit produits service services " +
               "vente ventes destine destines destinee destinees usage cette ceci non sans entre lors afin propose proposons " +
               "fait faire fabrication fabrique marque marques agence agences cabinet societes propre propres").split(" ");
  var EST_VIDE = {};
  VIDES.forEach(function (m) { EST_VIDE[m] = true; });
  function simplifie(t) {
    return String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/œ/g, "oe").replace(/[^a-z0-9]+/g, " ");
  }
  // Forme réduite d'un mot : sans la marque du pluriel ni le « e » final (« pâtisseries » et
  // « pâtisserie » -> « patisseri »). Volontairement légère : « traiteurs » ne doit pas rejoindre « traitement ».
  function radical(m) {
    if (m.length > 4 && /[sx]$/.test(m)) m = m.slice(0, -1);
    if (m.length > 4 && /e$/.test(m)) m = m.slice(0, -1);
    return m;
  }
  function mots(texte) {
    return simplifie(texte).split(" ").filter(function (m) { return m.length >= 3 && !EST_VIDE[m] && !/^\d+$/.test(m); });
  }

  // Mots courants d'une description d'activité et classes qu'ils désignent le plus souvent.
  // Choix éditorial, à enrichir avec les retours des utilisateurs.
  var MOTS_COURANTS = {
    3: "cosmetique cosmetiques parfum parfums maquillage savon savons shampoing creme cremes soin soins beaute lessive bougie parfumee",
    5: "medicament medicaments pharmacie pharmaceutique complement complements alimentaire alimentaires vitamines dietetique",
    9: "logiciel logiciels application applications appli mobile telechargeable smartphone ordinateur informatique electronique lunettes " +
       "jeu video jeux video casque podcast telechargeable ebook",
    12: "vehicule vehicules voiture voitures velo velos trottinette moto automobile",
    14: "bijou bijoux bijouterie joaillerie montre montres horlogerie",
    16: "livre livres papeterie magazine revue imprime imprimes affiche carte postale",
    18: "sac sacs maroquinerie bagage bagages valise portefeuille",
    20: "meuble meubles mobilier",
    21: "vaisselle ustensile ustensiles cuisine verrerie",
    25: "vetement vetements textile habillement mode pret porter chaussure chaussures tshirt casquette",
    28: "jouet jouets jeu societe jeux societe sport sportif",
    29: "viande viandes charcuterie fromage fromages lait laitier laitiers oeuf oeufs conserve conserves plat cuisine",
    30: "boulangerie patisserie pain pains viennoiserie chocolat chocolaterie confiserie cafe the epice glace glaces biscuit",
    31: "fruit fruits legume legumes frais fleur fleurs plante plantes semence animaux vivants",
    32: "biere bieres brasserie jus soda sodas boisson boissons sans alcool",
    33: "vin vins spiritueux alcool alcools champagne cidre cave viticole",
    34: "tabac cigarette cigarettes vapoteuse electronique",
    35: "ligne vendu vendus vendre revente commerce boutique magasin ecommerce distribution publicite marketing communication conseil gestion " +
        "comptabilite comptable recrutement franchise import export",
    36: "banque bancaire assurance assurances immobilier immobiliere agence financement investissement credit courtage " +
        "gestion patrimoine crypto",
    37: "construction batiment renovation travaux plomberie electricien maconnerie nettoyage reparation entretien installation",
    38: "telecommunication telecommunications diffusion streaming messagerie radio television",
    39: "transport transports livraison logistique voyage voyages tourisme demenagement stockage taxi chauffeur",
    40: "impression imprimerie recyclage traitement materiaux sur mesure",
    41: "formation formations enseignement education ecole cours coaching evenement evenements divertissement spectacle " +
        "concert edition sport salle sport musique cinema",
    42: "developpement logiciel saas cloud hebergement site internet conception creation web design informatique ingenierie " +
        "recherche architecture",
    43: "restaurant restaurants restauration traiteur bar bars cafe cafes hotel hotels hebergement chambre hote gite",
    44: "medecin medical sante soins coiffure coiffeur esthetique estheticienne spa massage veterinaire paysagiste jardinage " +
        "pharmacien opticien dentiste",
    45: "juridique avocat avocats droit securite gardiennage funeraire rencontre matrimoniale reseau social"
  };

  // Index : pour chaque racine, poids par classe (le plus fort rencontré).
  var indexSeul = null;
  function indexe(nice, liste) {
    var idx = {};
    function ajoute(texte, classe, poids) {
      mots(texte).forEach(function (m) {
        var r = radical(m), e = idx[r] || (idx[r] = {});
        if (!e[classe] || e[classe] < poids) e[classe] = poids;
      });
    }
    nice.classes.forEach(function (c) {
      ajoute(c.intitule, c.numero, 3);
      ajoute(c.essentiel, c.numero, 2);
      c.comprend.forEach(function (t) { ajoute(t, c.numero, 2); });
      c.exclus.forEach(function (x) { x.classes.forEach(function (k) { ajoute(x.texte, k, 2); }); });
    });
    // Liste alphabétique : chaque indication compte pour sa classe, comme l'intitulé.
    if (liste) preparees(liste).forEach(function (x) { x.radicaux.forEach(function (rad) {
      var e = idx[rad] || (idx[rad] = {});
      if (!e[x.classe] || e[x.classe] < 3) e[x.classe] = 3;
    }); });
    Object.keys(MOTS_COURANTS).forEach(function (k) { ajoute(MOTS_COURANTS[k], +k, 4); });
    return idx;
  }

  // Indications de la liste alphabétique, préparées une fois : {base, classe, texte, simple, radicaux}.
  // Le texte perd l'astérisque de la liste officielle (indication propre à la version française).
  var cachePreparees = null, sourcePreparees = null;
  function preparees(liste) {
    if (cachePreparees && sourcePreparees === liste) return cachePreparees;
    sourcePreparees = liste;
    cachePreparees = liste.indications.map(function (ligne) {
      var i = ligne.indexOf("|"), base = ligne.slice(0, i), texte = ligne.slice(i + 1).replace(/\*/g, "").trim();
      var vus = {}, radicaux = [];
      mots(texte).forEach(function (m) { var rad = radical(m); if (!vus[rad]) { vus[rad] = true; radicaux.push(rad); } });
      return { base: base, classe: Math.floor(+base / 10000), texte: texte, simple: simplifie(texte), radicaux: radicaux };
    });
    return cachePreparees;
  }
  function indication(base, liste) {
    var p = preparees(liste);
    for (var i = 0; i < p.length; i++) if (p[i].base === base) return p[i];
    return null;
  }

  // Classes proposées : [{numero, score, mots, indications}], de la plus pertinente à la moins pertinente.
  // Sans la liste alphabétique : d'après les intitulés, les notes et les mots courants.
  // Avec elle : chaque classe est notée sur ses indications les plus proches de la description
  // (un mot rare dans la liste pèse plus qu'un mot fréquent), avec l'appoint des intitulés ; elle
  // vient avec ces indications (3 au plus).
  function scoresIntitules(description, nice) {
    var index = indexSeul || (indexSeul = indexe(nice)), scores = {}, vus = {};
    mots(description).forEach(function (m) {
      var r = radical(m);
      if (vus[r]) return;
      vus[r] = true;
      var e = index[r];
      if (!e) return;
      var classes = Object.keys(e), rarete = Math.log(46 / classes.length);   // un mot présent partout pèse peu
      classes.forEach(function (k) {
        var s = scores[k] || (scores[k] = { numero: +k, score: 0, courant: 0, mots: [] });
        // Un mot courant d'activité garde un poids minimal, même s'il revient dans beaucoup de notes.
        if (e[k] === 4) { var c = Math.max(e[k] * rarete, 10); s.score += c; s.courant = Math.max(s.courant, c); }
        else s.score += e[k] * rarete;
        s.mots.push(m);
      });
    });
    return scores;
  }
  var frequences = null;
  function suggere(description, nice, max, liste) {
    var intitules = scoresIntitules(description, nice), classement;
    if (!liste) {
      classement = Object.keys(intitules).map(function (k) { return intitules[k]; });
    } else {
      var p = preparees(liste);
      if (!frequences) {
        frequences = {};
        p.forEach(function (x) { x.radicaux.forEach(function (r) { frequences[r] = (frequences[r] || 0) + 1; }); });
      }
      var cherches = {}, parClasse = {};
      mots(description).forEach(function (m) { var r = radical(m); if (frequences[r] && !cherches[r]) cherches[r] = m; });
      var radicaux = Object.keys(cherches);
      p.forEach(function (x) {
        var score = 0, n = 0, trouves = [];
        radicaux.forEach(function (r) {
          if (x.radicaux.indexOf(r) >= 0) { score += Math.log(p.length / frequences[r]); n++; trouves.push(cherches[r]); }
        });
        if (!n) return;
        score *= n / (n + (x.radicaux.length - n) * 0.3);   // une longue indication peu couverte pèse moins
        (parClasse[x.classe] || (parClasse[x.classe] = [])).push({ x: x, score: score, mots: trouves });
      });
      var numeros = {};
      Object.keys(parClasse).concat(Object.keys(intitules)).forEach(function (k) { numeros[k] = true; });
      classement = Object.keys(numeros).map(function (k) {
        var l = (parClasse[k] || []).sort(function (a, b) { return b.score - a.score || a.x.texte.length - b.x.texte.length; });
        var vus = {};
        l.slice(0, 3).forEach(function (y) { y.mots.forEach(function (m) { vus[m] = true; }); });
        if (intitules[k]) intitules[k].mots.forEach(function (m) { vus[m] = true; });
        return { numero: +k, mots: Object.keys(vus), indications: l.slice(0, 3).map(function (y) { return y.x; }),
                 // Le principal mot courant d'activité (« boulangerie » -> 30) compte en entier : la liste
                 // officielle ne l'emploie pas toujours (le pain y est « pain », pas « boulangerie »).
                 score: (l[0] ? l[0].score : 0) + (l[1] ? l[1].score * 0.3 : 0) +
                        (intitules[k] ? intitules[k].score * 0.3 + intitules[k].courant * 0.7 : 0) };
      });
    }
    classement.sort(function (x, y) { return y.score - x.score || x.numero - y.numero; });
    var meilleur = classement.length ? classement[0].score : 0;
    // Garde les classes assez proches de la meilleure, et assez marquées.
    var seuil = liste ? Math.max(4, meilleur * 0.45) : Math.max(5, meilleur / 3);
    return classement.filter(function (s) { return s.score >= seuil; }).slice(0, max || 6);
  }

  // Recherche dans la liste alphabétique : indications qui contiennent tous les mots cherchés,
  // celles qui commencent par le premier mot d'abord, puis les plus courtes.
  function chercheIndications(texte, liste, max) {
    var cherches = simplifie(texte).trim().split(" ").filter(function (m) { return m.length >= 2; });
    if (!cherches.length) return [];
    var trouvees = preparees(liste).filter(function (x) {
      return cherches.every(function (m) { return (" " + x.simple).indexOf(" " + m) >= 0; });
    });
    trouvees.sort(function (a, b) {
      var da = (" " + a.simple).indexOf(" " + cherches[0]) === 0 ? 0 : 1, db = (" " + b.simple).indexOf(" " + cherches[0]) === 0 ? 0 : 1;
      return da - db || a.texte.length - b.texte.length || a.classe - b.classe;
    });
    return trouvees.slice(0, max || 30);
  }

  // Recherche d'une classe dans le menu : par numéro ou par mots de l'intitulé et de la note.
  function filtreClasses(texte, nice) {
    var t = simplifie(texte).trim();
    if (!t) return nice.classes.slice();
    if (/^\d+$/.test(t)) return nice.classes.filter(function (c) { return String(c.numero).indexOf(t) === 0; });
    var cherches = t.split(" ").filter(Boolean);
    // Écart d'un texte aux mots cherchés : pour chacun, le mot du texte qui commence par lui et
    // en est le plus proche (« vete » -> « vetements » avant « veterinaires ») ; null s'il en manque un.
    function ecart(texte) {
      var liste = simplifie(texte).split(" "), total = 0;
      for (var i = 0; i < cherches.length; i++) {
        // Écart de longueur d'abord, puis place du mot : un mot en tête d'intitulé passe devant.
        var m = cherches[i], best = null;
        liste.forEach(function (x, k) { var v = (x.length - m.length) * 100 + Math.min(k, 99); if (x.indexOf(m) === 0 && (best === null || v < best)) best = v; });
        if (best === null) return null;
        total += best;
      }
      return total;
    }
    // D'abord l'intitulé, puis la note explicative, puis le mot n'importe où (« revêtements »).
    var trouvees = [];
    nice.classes.forEach(function (c) {
      var note = [c.essentiel].concat(c.comprend).join(" "), e;
      if ((e = ecart(c.intitule)) !== null) trouvees.push({ c: c, rang: e });
      else if ((e = ecart(note)) !== null) trouvees.push({ c: c, rang: 100000 + e });
      else if (cherches.every(function (m) { return simplifie(c.intitule + " " + note).indexOf(m) >= 0; })) trouvees.push({ c: c, rang: 200000 });
    });
    trouvees.sort(function (x, y) { return x.rang - y.rang || x.c.numero - y.c.numero; });
    return trouvees.map(function (x) { return x.c; });
  }

  // ---------- Taxes ----------
  // Détail d'une taxe à n classes : [{libelle, nombre, unitaire, montant}] et total.
  function detail(grille, n) {
    var lignes = [];
    if (n < 1) return { lignes: lignes, total: 0 };
    lignes.push({ libelle: "Première classe", nombre: 1, unitaire: grille.premiere, montant: grille.premiere });
    if (n >= 2) lignes.push({ libelle: "Deuxième classe", nombre: 1, unitaire: grille.deuxieme, montant: grille.deuxieme });
    if (n >= 3) lignes.push({ libelle: "Classes suivantes", nombre: n - 2, unitaire: grille.suivantes, montant: (n - 2) * grille.suivantes });
    // Quand la 2e classe et les suivantes ont le même prix (INPI), une seule ligne.
    if (n >= 3 && grille.deuxieme === grille.suivantes) {
      lignes.splice(1, 2, { libelle: "Classes supplémentaires", nombre: n - 1, unitaire: grille.suivantes, montant: (n - 1) * grille.suivantes });
    } else if (n === 2 && grille.deuxieme === grille.suivantes) {
      lignes[1].libelle = "Classes supplémentaires";
    }
    return { lignes: lignes, total: lignes.reduce(function (t, l) { return t + l.montant; }, 0) };
  }
  function depot(office, n) { return detail(BAREMES[office].depot, n); }
  function renouvellement(office, n) { return detail(BAREMES[office].renouvellement, n); }
  // Supplément pour renouvellement dans le délai de grâce.
  function surtaxe(office, n) {
    var r = BAREMES[office].retard, s = Math.round(renouvellement(office, n).total * r.taux);
    return r.plafond !== null ? Math.min(s, r.plafond) : s;
  }

  // ---------- Dates ----------
  function deux(n) { return (n < 10 ? "0" : "") + n; }
  function finDeMois(a, m) { return new Date(a, m, 0).getDate(); }
  // Décale de k mois : même jour, ramené à la fin du mois si besoin (29 février -> 28).
  function decale(d, k) {
    var t = (d.m - 1) + k, an = d.a + Math.floor(t / 12), mo = ((t % 12) + 12) % 12 + 1;
    return { a: an, m: mo, j: Math.min(d.j, finDeMois(an, mo)) };
  }
  function lendemain(d) {
    var x = new Date(d.a, d.m - 1, d.j + 1);
    return { a: x.getFullYear(), m: x.getMonth() + 1, j: x.getDate() };
  }
  function dateFr(d) { return deux(d.j) + "/" + deux(d.m) + "/" + d.a; }
  function iso(d) { return d.a + "-" + deux(d.m) + "-" + deux(d.j); }
  function compacte(d) { return d.a + deux(d.m) + deux(d.j); }
  // Lundi de Pâques, jeudi de l'Ascension et lundi de Pentecôte : 1, 39 et 50 jours après Pâques.
  function paques(an) {   // algorithme de Meeus (calendrier grégorien)
    var a = an % 19, b = Math.floor(an / 100), c = an % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
        g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
        l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
    return { a: an, m: Math.floor(n / 31), j: n % 31 + 1 };
  }
  function ferie(d) {
    if (["01-01", "05-01", "05-08", "07-14", "08-15", "11-01", "11-11", "12-25"].indexOf(deux(d.m) + "-" + deux(d.j)) >= 0) return true;
    var p = paques(d.a), ecart = Math.round((Date.UTC(d.a, d.m - 1, d.j) - Date.UTC(p.a, p.m - 1, p.j)) / 86400000);
    return ecart === 1 || ecart === 39 || ecart === 50;
  }
  // INPI : samedi, dimanche et jours fériés français. EUIPO : samedi et dimanche seulement, car
  // ses jours de fermeture sont fixés chaque année par son directeur exécutif.
  function jourOuvrable(office, d) {
    var s = new Date(d.a, d.m - 1, d.j).getDay();
    return s !== 0 && s !== 6 && !(office === "inpi" && ferie(d));
  }
  // Premier jour ouvrable suivant une échéance non ouvrée ; null si elle tombe un jour ouvrable.
  function report(office, d) {
    if (jourOuvrable(office, d)) return null;
    do { d = lendemain(d); } while (!jourOuvrable(office, d));
    return d;
  }

  // Échéances de l'enregistrement, à partir de la date de dépôt.
  //   INPI : l'enregistrement expire au jour anniversaire, 10 ans après le dépôt (CPI, L. 712-1) ;
  //     renouvellement dans l'année qui précède ce jour, puis délai de grâce de 6 mois à compter
  //     du lendemain, avec un supplément de 50 % (R. 712-24) : expiration le 9 novembre 2021,
  //     grâce du 10 novembre 2021 au 10 mai 2022 inclus (directives INPI, section A, 3.2) ; une échéance tombant un samedi,
  //     un dimanche ou un jour férié est reportée au premier jour ouvrable suivant (R. 718-2).
  //   EUIPO : l'enregistrement expire au jour anniversaire, 10 ans après le dépôt (règlement
  //     2017/1001, art. 52 et 53) ; renouvellement dans les 6 mois qui précèdent, puis délai de
  //     grâce de 6 mois, avec une surtaxe de 25 % plafonnée à 1 500 €. Dépôt du 10/06/2021 :
  //     renouvellement du 11/12/2030 au 10/06/2031, grâce jusqu'au 10/12/2031 (directives EUIPO,
  //     partie E, section 4, 7.4.1 et 7.4.2) ; une échéance tombant un samedi, un dimanche ou un
  //     jour de fermeture de l'office est reportée au premier jour ouvrable suivant (mêmes points).
  //   Le report ne change ni la fin de validité, ni le point de départ du délai de grâce.
  function echeances(office, dateDepot) {
    var expiration = decale(dateDepot, 120), ouverture, grace;
    if (office === "inpi") {
      ouverture = decale(expiration, -12);
      grace = decale(lendemain(expiration), 6);
    } else {
      ouverture = lendemain(decale(expiration, -6));
      grace = decale(expiration, 6);
    }
    // Relance à 6 mois : jamais avant l'ouverture du renouvellement (EUIPO : 6 mois avant
    // l'échéance tombe la veille de l'ouverture, le 10 décembre pour un 10 juin).
    var relance6 = decale(expiration, -6);
    if (iso(relance6) < iso(ouverture)) relance6 = ouverture;
    return {
      expiration: expiration,
      ouverture: ouverture,
      grace: grace,
      relance6: relance6,
      relance3: decale(expiration, -3),
      priorite: decale(dateDepot, 6),   // délai de priorité (Convention de Paris, art. 4) pour étendre la marque
      expirationOuvrable: jourOuvrable(office, expiration),
      expirationReport: report(office, expiration),   // dernier jour utile si l'échéance n'est pas ouvrée, sinon null
      graceReport: report(office, grace)
    };
  }

  // ---------- Calendrier (.ics, RFC 5545) ----------
  function echappe(t) {
    return String(t).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  }
  // Lignes de 75 octets au plus, suites précédées d'une espace.
  function plie(ligne) {
    var sortie = [], courant = "", taille = 0, limite = 75;
    Array.from(ligne).forEach(function (c) {
      var o = unescape(encodeURIComponent(c)).length;
      if (taille + o > limite) { sortie.push(courant); courant = " "; taille = 1; }
      courant += c; taille += o;
    });
    sortie.push(courant);
    return sortie.join("\r\n");
  }
  function euros(c) {
    var s = (c / 100).toFixed(2).split(".");
    return s[0].replace(/\B(?=(\d{3})+(?!\d))/g, " ") + "," + s[1] + " €";
  }
  // Petit hachage stable pour les identifiants d'événements.
  function hache(texte) {
    var h = 7;
    for (var i = 0; i < texte.length; i++) h = (h * 131 + texte.charCodeAt(i)) % 2176782336;
    return h.toString(36);
  }

  // Événements d'un dépôt : [{cle, date, titre, description}].
  // d = {office, marque, client, numero, dateDepot, classes:[...], priorite: bool}
  function evenements(d) {
    var e = echeances(d.office, d.dateDepot), b = BAREMES[d.office], n = d.classes.length;
    var nom = "« " + d.marque + " »" + (d.client ? " (" + d.client + ")" : "");
    var ident = [
      "Marque : " + d.marque,
      d.client ? "Client : " + d.client : "",
      "Office : " + b.nom,
      d.numero ? "N° de dépôt : " + d.numero : "",
      "Date de dépôt : " + dateFr(d.dateDepot),
      "Classes : " + d.classes.join(", ") + " (" + n + ")"
    ].filter(Boolean).join("\n");
    var reserve = d.office === "euipo" ? ", sous réserve des jours de fermeture de l'EUIPO" : "";
    var renouv = "Renouvellement possible du " + dateFr(e.ouverture) + " au " + dateFr(e.expiration) + ".\n" +
                 "Taxe de renouvellement en ligne au barème actuel : " + euros(renouvellement(d.office, n).total) + ".\n" +
                 "Délai de grâce jusqu'au " + dateFr(e.grace) + ", avec un supplément de " + euros(surtaxe(d.office, n)) +
                 (d.office === "inpi" ? " (50 %)." : " (25 %, au plus 1 500 €).") +
                 (e.graceReport ? "\nLa fin du délai de grâce n'est pas un jour ouvré : elle est reportée au premier jour ouvrable suivant, le " + dateFr(e.graceReport) + reserve + "." : "");
    var liste = [
      { cle: "relance6", date: e.relance6, titre: "Relance client : renouvellement de la marque " + nom + ", échéance dans 6 mois",
        description: "Échéance de l'enregistrement : " + dateFr(e.expiration) + ".\n" + renouv + "\n\n" + ident },
      { cle: "relance3", date: e.relance3, titre: "Relance client : renouvellement de la marque " + nom + ", échéance dans 3 mois",
        description: "Échéance de l'enregistrement : " + dateFr(e.expiration) + ".\n" + renouv + "\n\n" + ident },
      { cle: "expiration", date: e.expiration, titre: "Fin de validité de la marque " + nom + " (" + b.office + ")",
        description: "Dernier jour de l'enregistrement, 10 ans après le dépôt.\n" + renouv +
                     (e.expirationReport ? "\nCe jour n'est pas ouvré : le renouvellement reste possible sans supplément le premier jour ouvrable suivant, le " + dateFr(e.expirationReport) + reserve + "." : "") +
                     "\n\n" + ident }
    ];
    if (d.priorite) {
      liste.unshift({ cle: "priorite", date: e.priorite, titre: "Fin du délai de priorité de la marque " + nom + " (" + b.office + ")",
        description: "Dernier jour pour déposer la même marque dans d'autres pays en revendiquant la priorité de ce dépôt " +
                     "(6 mois, Convention de Paris, art. 4).\n\n" + ident });
    }
    return liste;
  }

  // Fichier .ics de plusieurs dépôts. maintenant : Date, pour l'horodatage.
  function calendrier(depots, maintenant) {
    var t = maintenant || new Date();
    var stamp = t.getUTCFullYear() + deux(t.getUTCMonth() + 1) + deux(t.getUTCDate()) + "T" +
                deux(t.getUTCHours()) + deux(t.getUTCMinutes()) + deux(t.getUTCSeconds()) + "Z";
    var l = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Le Fil d’Ariane//Taxes de depot de marque//FR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
    depots.forEach(function (d) {
      evenements(d).forEach(function (ev) {
        var uid = hache([d.office, d.marque, d.numero || "", iso(d.dateDepot), ev.cle].join("|")) + "-" + ev.cle + "@fildariane.fr";
        l.push("BEGIN:VEVENT",
               "UID:" + uid,
               "DTSTAMP:" + stamp,
               "DTSTART;VALUE=DATE:" + compacte(ev.date),
               "DTEND;VALUE=DATE:" + compacte(lendemain(ev.date)),
               "SUMMARY:" + echappe(ev.titre),
               "DESCRIPTION:" + echappe(ev.description),
               "TRANSP:TRANSPARENT",
               // Rappel le jour même, à 9 heures.
               "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + echappe(ev.titre), "TRIGGER:PT9H", "END:VALARM",
               "END:VEVENT");
      });
    });
    l.push("END:VCALENDAR");
    return l.map(plie).join("\r\n") + "\r\n";
  }

  var api = { BAREMES: BAREMES, lireClasses: lireClasses, depot: depot, renouvellement: renouvellement, surtaxe: surtaxe,
              echeances: echeances, evenements: evenements, calendrier: calendrier, decale: decale, dateFr: dateFr,
              iso: iso, euros: euros, suggere: suggere, filtreClasses: filtreClasses,
              chercheIndications: chercheIndications, indication: indication };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MoteurMarques = api;
})(typeof window !== "undefined" ? window : this);
