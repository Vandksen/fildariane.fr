/* Le Fil d’Ariane — modèles de l'outil « Juridique annuel » (juridique-annuel.html).

   Textes de l'approbation des comptes, d'après le dossier type du cabinet (SARL) et adaptés
   à chaque forme traitée : SCI, SC, SARL, SARLU, SAS, SASU. Documents proposés :
     convocation   : une lettre par associé (sociétés pluripersonnelles) ;
     pv            : procès-verbal de l'assemblée, ou décisions de l'associé unique ;
     rapport       : rapport spécial sur les conventions (SARL et SAS pluripersonnelles) ;
     affectation   : décision d'affectation du résultat (proposition et résolution votée) ;
     confidentialite : déclaration de confidentialité des comptes (sociétés commerciales).

   window.JuridiqueModeles.documents(ctx) renvoie [{ cle, nom, blocs }]. Un bloc :
     { t: "entete", lignes }        en-tête centré de la société ;
     { t: "h2", texte }             titre centré ;
     { t: "h3", texte }             titre de résolution ou de partie ;
     { t: "p", texte, gras, italique, align } ;
     { t: "liste", lignes }         tirets ;
     { t: "montants", lignes }      [libellé, montant] aligné à droite ;
     { t: "vote", texte }           mention du vote, en gras italique ;
     { t: "signature", lignes, align } ;
     { t: "rediger", texte }        point à rédiger d'après les statuts ou le dossier ;
     { t: "saut" }                  page suivante.
   Dans un texte, [[…]] marque une donnée manquante. */
window.JuridiqueModeles = (function () {
  "use strict";

  // ---------- Nombres et dates en toutes lettres ----------
  var UNITES = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize"];
  var DIZAINES = ["", "dix", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];
  function moinsDeCent(n) {
    if (n < 17) return UNITES[n];
    if (n < 20) return "dix-" + UNITES[n - 10];
    var d = Math.floor(n / 10), u = n % 10;
    if (d === 7 || d === 9) return DIZAINES[d] + (d === 7 && u === 1 ? "-et-" : "-") + moinsDeCent(10 + u);
    if (u === 0) return DIZAINES[d] + (d === 8 ? "s" : "");
    return DIZAINES[d] + (u === 1 && d !== 8 ? "-et-" : "-") + UNITES[u];
  }
  function anneeLettres(a) {
    var r = a % 100, mille = Math.floor(a / 1000);
    return (mille === 2 ? "deux mille" : "mille") + (r ? " " + moinsDeCent(r) : "");
  }
  var MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  function jourMois(d) { return d ? (d.getDate() === 1 ? "1er" : d.getDate()) + " " + MOIS[d.getMonth()] : ""; }
  function dateLongue(d) { return d ? jourMois(d) + " " + d.getFullYear() : ""; }
  function manque(v, place) { return v ? v : "[[" + place + "]]"; }
  var ORDINAUX = ["Première", "Deuxième", "Troisième", "Quatrième", "Cinquième", "Sixième", "Septième", "Huitième", "Neuvième", "Dixième"];
  function simple(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, ""); }
  // Même personne : même nom, ou mêmes mots dans un autre ordre (« André MARTIN », « MARTIN André » d'un compte 455).
  function motsTries(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).sort().join(" "); }
  function memeNom(a, b) { a = titulaire(a).nom; b = titulaire(b).nom; return !!simple(a) && (simple(a) === simple(b) || motsTries(a) === motsTries(b)); }
  // Titulaire d'un compte 455 d'après son intitulé : « C/C M. MARTIN André » donne { nom: « MARTIN André », civ: « Monsieur » }.
  // « Associé » n'est ôté qu'en tête (« DURAND & ASSOCIES » reste entier) et pas devant un numéro ; un couple
  // (« M. et Mme MARTIN ») garde ses civilités ; un intitulé sans nom (« Associés - comptes courants ») est gardé tel quel.
  function titulaire(libelle) {
    var CC = "(?:c\\/c(?:\\/?a)?|c\\.c\\.|cca?|(?:comptes?|cpte?s?|cte)\\.?[\\s-]+courants?)", FIN = "(?=[\\s.:\\/–—-]|$)[\\s.:\\/–—-]*";
    var entier = String(libelle || "").trim(), t = entier, avant, civ = "";
    do {
      avant = t;
      t = t.replace(new RegExp("^(?:" + CC + FIN + "|c\\/c(?=[a-z]))", "i"), "").replace(new RegExp("^(?:d['’]\\s*)?associ[ée]e?s?(?![\\s.:–—-]*\\d)" + FIN, "i"), "");
    } while (t !== avant);
    t = t.replace(new RegExp("[\\s:(–—-]+" + CC + "(?:\\s+(?:d['’]\\s*)?associ[ée]e?)?\\)?$", "i"), "");
    var c = /\s(?:et|ou|&)\s/i.test(t) ? null : /^(?:de\s+)?(m(?=[\s.])|mr|monsieur|mme|mlle|madame|mademoiselle)(?:\.\s*|\s+)(?=\S)/i.exec(t);
    if (c) { civ = /^(?:mme|mlle|mad)/i.test(c[1]) ? "Madame" : "Monsieur"; t = t.slice(c[0].length); }
    t = t.trim();
    if (!civ && estSociete(t)) civ = "Société";
    return { nom: t || entier, civ: civ };
  }
  // Forme sociale dans le nom. « SA » et « SC » ne comptent qu'en tête ou en fin, et pas après « de » (« DE SA Maria »).
  function estSociete(nom) {
    var t = " " + String(nom || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\./g, "").replace(/[^a-z0-9]+/g, " ").trim() + " ";
    return / (sarlu?|eurl|sasu?|sci|scp|scm|sccv|scea|snc|selarl|selas|earl|gaec|gie|spfpl|holding|societe) /.test(t) || /^ (sa|sc) \S/.test(t) || (/\S sa $/.test(t) && !/ d[eao]s? sa $/.test(t));
  }
  // Compte 4558 « Intérêts courus » : il porte les intérêts des comptes courants et ne désigne pas un associé.
  // Un 4558 au nom d'une personne (« C/C DUPONT », huitième associé) reste un compte courant ordinaire.
  var MOTS_INTERETS = /\b(interets?|int|icne|courus?|non|echus?|payer|recevoir|crediteurs?|debiteurs?|remuneration|sur|des?|du|d|a|l|les|et|en|comptes?|cptes?|cc|c|cca|courants?|associes?|principal|exercice|\d+)\b/g;
  function estInteretsCourus(compte, libelle) { return /^4558/.test(compte) && /\bint(erets?)?\b|\bicne\b|\bcourus\b/.test(sansAccents(libelle)); }
  function sansAccents(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  // Porte chaque 4558 sur le compte courant de la personne qu'il nomme, ou sur le compte courant s'il est seul.
  // Rend { cc: comptes courants, reste: comptes 4558 à répartir par l'utilisateur, portes: comptes 4558 portés }.
  function rattacheInterets(liste) {
    var cc = liste.filter(function (x) { return !x.courus; }), reste = [], portes = [];
    liste.forEach(function (x) {
      if (!x.courus) return;
      var nom = estInteretsCourus("4558", x.nom) ? sansAccents(x.nom).replace(MOTS_INTERETS, " ").replace(/[^a-z0-9]+/g, " ").trim() : x.nom;
      var cibles = nom ? cc.filter(function (y) { return memeNom(y.nom, nom); }) : cc;
      if (cibles.length !== 1) { reste.push(x); return; }
      var c = cibles[0];
      ["ouverture", "apports", "retraits", "interets"].forEach(function (k) { c[k] += x[k]; });
      // Intérêts courus virés du 4558 au 4551 du même associé : ni apport ni remboursement.
      var v = (x.vires || {})[c.cle] || 0;
      c.apports -= v; c.retraits -= v;
      portes.push({ de: x.compte, vers: c.compte });
    });
    return { cc: cc, reste: reste, portes: portes };
  }

  function documents(x) {
    var F = x.F, r = x.r, s = x.soc, d = x.dir, cl = x.cloture, ag = x.dateAG;
    var euros = function (c) { return x.affiche(c) + " euros"; };
    var seul = r.seul, civile = !!F.civile, is = x.imposition === "is";
    var clos = "l'exercice clos le " + manque(dateLongue(cl), "date de clôture");
    var dateAG = manque(dateLongue(ag), "date de l'assemblée");
    var ville = manque(s.ville, "ville");
    var dateRapport = manque(dateLongue(x.dateRapport), "date du rapport");
    var assemblee = "Assemblée Générale Ordinaire Annuelle";
    var nomDirigeant = (d.civ + " " + manque(d.nom, "dirigeant")).trim();

    // Associés : nom complet (« Monsieur Pierre DUPONT », ou la société), qualité.
    var associes = r.associes.filter(function (o) { return o.a.nom.trim() || o.parts; });
    var nomAssocie = function (o, k) { var n = o.a.nom.trim() || "[[associé " + (k + 1) + "]]"; return o.a.civ && o.a.civ !== "Société" ? o.a.civ + " " + n : n; };
    var estDirigeant = function (o) { return memeNom(o.a.nom, d.nom); };
    var dirigeantAssocie = associes.some(estDirigeant);
    var qualiteDe = function (o) { return estDirigeant(o) ? d.titre + (o.a.civ === "Madame" ? " associée" : " associé") : (o.a.civ === "Madame" ? "associée" : "associé"); };
    var unique = associes[0];
    // Salutation des rapports et du procès-verbal, d'après les civilités des associés.
    var civs = associes.map(function (o) { return o.a.civ; }).filter(function (c) { return c === "Monsieur" || c === "Madame"; });
    var salutation = civs.length && civs.every(function (c) { return c === "Monsieur"; }) ? "Messieurs," : civs.length && civs.every(function (c) { return c === "Madame"; }) ? "Mesdames," : "Mesdames, Messieurs,";

    var entete = { t: "entete", lignes: [manque(s.nom, "dénomination"), F.long, "au capital de " + (r.capital ? s.capital : "[[capital]] euros"), "Siège social : " + manque(s.voie, "siège social")].concat(s.cpVille ? [s.cpVille] : []).concat([manque(s.rcs, "RCS")]) };
    var signature = function (align, extra) { return { t: "signature", align: align || "droite", lignes: (extra || []).concat([nomDirigeant, d.Titre]) }; };
    var faitA = function (date) { return { t: "signature", align: "droite", lignes: ["Fait à " + ville, "Le " + date] }; };

    // ---------- Conventions : comptes courants d'associés et conventions saisies ----------
    // SARL : tout associé ; SAS : dirigeant ou associé disposant de plus de 10 % des droits de vote.
    // Un compte courant mouvementé puis soldé avant la clôture est une convention poursuivie pendant l'exercice : il est cité.
    var mouvemente = function (o) { return !!(o.cloture || o.interets || o.ouverture || o.apports || o.retraits); };
    var detailSolde = function (o) {
      return [["ouverture", "solde à l'ouverture"], ["apports", "apports"], ["retraits", "remboursements"]].filter(function (y) { return o[y[0]]; })
        .map(function (y) { return y[1] + " de " + euros(o[y[0]]); }).join(", ");
    };
    var concernes = associes.filter(function (o) {
      if (!mouvemente(o)) return false;
      if (F.cle === "sas" || F.cle === "sasu") return F.cle === "sasu" || estDirigeant(o) || (r.parts && o.parts * 10 > r.parts);
      return true;
    });
    var texteCompte = function (o) {
      return (!o.cloture ? "Son compte courant d'associé, mouvementé pendant l'exercice, était soldé au " + manque(dateLongue(cl), "date de clôture") + (detailSolde(o) ? " (" + detailSolde(o) + ")" : "") + ". "
        : "Son compte courant d'associé présentait, au " + manque(dateLongue(cl), "date de clôture") + ", un solde " + (o.cloture >= 0 ? "créditeur" : "débiteur") + " s'élevant à " + euros(Math.abs(o.cloture)) + ". ") +
        (o.interets ? "Ce compte a été rémunéré au taux de " + manque(o.a.taux, "taux") + " % ; les intérêts de l'exercice s'élèvent à " + euros(o.interets) + "." + (r.interetsARepartir ? " [[Intérêts à compléter : " + euros(r.interetsARepartir) + " restent à répartir entre " + (r.groupe ? "associés et groupe" : "les associés") + "]]." : "") : r.interetsARepartir ? "[[Rémunération de ce compte : intérêts courus à répartir entre " + (r.groupe ? "associés et groupe" : "les associés") + "]]." : "Ce compte n'a pas été productif d'intérêts.");
    };
    var autres = String(x.autresConventions || "").split(/\n+/).map(function (l) { return l.trim(); }).filter(Boolean);
    var aConventions = concernes.length || autres.length;
    // Ce qui empêche d'affirmer qu'il n'y a pas (d'autre) convention : intérêts ou comptes 455 lus et non
    // repris dans les fiches ; en SAS, compte courant d'un associé sans titres saisis (seuil de 10 %).
    var aPreciser = [];
    if (!concernes.length && (r.interetsARepartir || r.ecart455 < 0)) aPreciser.push("comptes courants d'associés et intérêts lus en comptabilité, à rattacher à un associé");
    if (F.cle === "sas" && associes.some(function (o) { return mouvemente(o) && !o.parts && !estDirigeant(o); })) aPreciser.push("comptes courants des associés dont les titres restent à saisir (seuil de 10 % des droits de vote)");
    var mention = aPreciser.length ? "[[Conventions à compléter : " + aPreciser.join(" ; ") + "]]" : "";

    // ---------- Ordre du jour ----------
    var odj = function () {
      var l = ["Lecture du rapport de gestion établi par " + F.org + ","];
      l.push("Approbation des comptes de " + clos + (x.quitus ? " et quitus " + F.aOrg : "") + ",");
      l.push("Affectation du résultat de l'exercice,");
      if (F.conv) l.push("Lecture du rapport spécial sur les conventions visées à l'article " + F.conv + " du Code de commerce, et décision à cet égard,");
      if (x.protection) l.push("Autorisation d'affiliation des mandataires sociaux assimilés aux salariés aux contrats de protection sociale complémentaire,");
      if (r.moitie) l.push("Capitaux propres inférieurs à la moitié du capital social : décision sur la dissolution anticipée,");
      l.push("Pouvoirs pour l'accomplissement des formalités.");
      return l;
    };

    // ---------- Affectation : proposition et résolution ----------
    // sujet : « L'Assemblée Générale approuve la proposition de la gérance et décide » ou « Nous vous proposons ».
    function affectation(sujet, bloc) {
      var b = [], R = r.resultat, solde = R + r.prelev - r.dot - r.versAutres - r.dividendes;
      var auxAssocies = civile && !is;
      if (R < 0 && !r.prelev && !r.dot && !r.versAutres && !r.dividendes) {
        b.push({ t: "p", texte: sujet + " d'affecter la perte de l'exercice s'élevant à " + euros(-R) + " en totalité au compte « report à nouveau » qui s'élève ainsi à " + euros(r.nouveauRan) + "." });
      } else {
        b.push({ t: "p", texte: sujet + " d'affecter " + (R >= 0 ? "le bénéfice" : "la perte") + " de l'exercice s'élevant à " + euros(Math.abs(R)) + " de la manière suivante :" });
        var m = [[R >= 0 ? "Bénéfice de l'exercice" : "Perte de l'exercice", euros(Math.abs(R))]];
        if (r.prelev) m.push(["Prélèvement sur les autres réserves", euros(r.prelev)]);
        if (r.dot) m.push(["À la réserve légale", euros(r.dot)]);
        if (r.versAutres) m.push(["Aux autres réserves", euros(r.versAutres)]);
        if (r.dividendes) m.push([auxAssocies ? "Aux associés" : "À titre de dividendes", euros(r.dividendes)]);
        if (solde > 0) m.push(["Le solde", euros(solde)]);
        else if (solde < 0) m.push(["Prélèvement sur le report à nouveau", euros(-solde)]);
        b.push({ t: "montants", lignes: m });
        if (solde > 0) b.push({ t: "p", texte: "En totalité au compte « report à nouveau » qui s'élève ainsi à " + euros(r.nouveauRan) + "." });
        else if (solde < 0) b.push({ t: "p", texte: "Le compte « report à nouveau » s'élève ainsi à " + euros(r.nouveauRan) + "." });
      }
      if (r.dividendes) {
        var parTitre = r.parts ? euros(Math.round(r.divParTitre)) : "[[montant]]";
        if (auxAssocies) b.push({ t: "p", texte: "La somme attribuée aux associés est portée au crédit de leur compte courant d'associé, au prorata de leurs droits, soit " + parTitre + " par part sociale." });
        else {
          b.push({ t: "p", texte: "Le dividende revenant à chaque " + (F.titres === "actions" ? "action" : "part sociale") + " s'élève à " + parTitre + ". " + (x.datePaiement ? "Il sera mis en paiement le " + dateLongue(x.datePaiement) + "." : "Date de mise en paiement : [[date de mise en paiement]].") });
          // Abattement de 40 % : réservé aux sociétés passibles de l'impôt sur les sociétés (BOI-RPPM-RCM-20-10-30-10).
          if (is) b.push({ t: "p", texte: "Ce dividende est éligible, pour les associés personnes physiques fiscalement domiciliés en France, à l'abattement de 40 % prévu à l'article 158, 3-2° du Code général des impôts, en cas d'option pour le barème progressif de l'impôt sur le revenu." });
        }
        if (!seul && r.parts) b.push({ t: "montants", lignes: associes.filter(function (o) { return o.parts; }).map(function (o, k) { return [nomAssocie(o, k) + " (" + x.nb(o.parts) + " " + F.titres + ")", euros(o.dividende)]; }) });
      }
      if (is) {
        var ant = x.anterieurs, an = cl ? cl.getFullYear() : null;
        var qui = bloc === "proposition" ? "nous vous rappelons" : (seul ? "l'associé unique constate" : "l'Assemblée Générale constate");
        b.push({ t: "p", texte: ant.some(Boolean)
          ? "Conformément aux dispositions de l'article 243 bis du Code général des impôts, " + qui + " que les dividendes distribués au titre des trois exercices précédents ont été les suivants : " +
            ant.map(function (v, k) { return (an ? "exercice " + (an - k - 1) : "exercice N-" + (k + 1)) + " : " + (v ? euros(v) : "néant"); }).join(" ; ") + ". Ces dividendes étaient éligibles, pour les associés personnes physiques, à l'abattement de 40 % prévu au 2° du 3 de l'article 158 du même code."
          : "Conformément aux dispositions de l'article 243 bis du Code général des impôts, " + qui + " qu'aucune distribution de dividende n'a été effectuée au titre des trois derniers exercices." });
      }
      return b;
    }
    var phraseDepenses = function (sujet) {
      if (!is) return null;
      return x.depenses
        ? sujet + " que les comptes de l'exercice écoulé prennent en charge une somme de " + euros(x.depenses) + " correspondant à des dépenses non déductibles fiscalement au regard de l'article 39-4 du Code général des impôts, ainsi que l'impôt correspondant."
        : sujet + " que les comptes de l'exercice écoulé ne prennent pas en charge de dépenses non admises dans les charges déductibles au regard de l'article 39-4 du Code général des impôts.";
    };
    var vote = x.vote === "majorite" ? "Cette résolution est adoptée à la majorité requise." : "Cette résolution est adoptée à l'unanimité.";

    var docs = [];

    // ---------- Convocations (une par associé) ----------
    if (!seul) {
      var bc = [];
      var modeConv = F.cle === "sas" ? "[[Mode de convocation prévu par les statuts]]" : "Lettre recommandée avec demande d'avis de réception";
      (associes.length ? associes : [null]).forEach(function (o, k) {
        if (k) bc.push({ t: "saut" });
        bc.push(entete);
        bc.push({ t: "signature", align: "droite", lignes: [o ? nomAssocie(o, k) : "[[associé]]", "[[adresse de l'associé]]"] });
        bc.push({ t: "p", texte: modeConv, italique: true });
        bc.push({ t: "p", texte: "Fait à " + ville + ", le " + dateRapport, align: "droite" });
        bc.push({ t: "p", texte: "Objet : convocation à l'Assemblée Générale Ordinaire Annuelle du " + dateAG, gras: true });
        var civ = o && o.a.civ === "Madame" ? "Madame," : o && o.a.civ === "Monsieur" ? "Monsieur," : "Madame, Monsieur,";
        bc.push({ t: "p", texte: civ });
        bc.push({ t: "p", texte: "Nous avons l'honneur de vous convoquer à l'" + assemblee + " des associés de la société " + manque(s.nom, "dénomination") + ", qui se tiendra le " + dateAG +
          " à " + manque(x.heure, "heure") + ", " + x.lieu + ", à l'effet de délibérer sur l'ordre du jour suivant :" });
        bc.push({ t: "liste", lignes: odj() });
        if (civile) {
          bc.push({ t: "p", texte: "Vous trouverez ci-joints le rapport écrit de la gérance sur l'activité de la société au cours de l'exercice écoulé, les comptes annuels de " + clos + " et le texte des résolutions proposées, conformément à l'article 1856 du Code civil et aux articles 40 et 41 du décret n° 78-704 du 3 juillet 1978." });
        } else {
          bc.push({ t: "p", texte: "Vous trouverez ci-joints les comptes annuels de " + clos + ", le rapport de gestion" + (F.conv ? ", le rapport spécial sur les conventions visées à l'article " + F.conv + " du Code de commerce" : "") +
            " et le texte des résolutions proposées. L'inventaire est tenu à votre disposition au siège social." });
          if (F.cle === "sarl") bc.push({ t: "p", texte: "À compter de la communication de ces documents, vous avez la faculté de poser par écrit des questions auxquelles la gérance sera tenue de répondre au cours de l'assemblée (article L. 223-26 du Code de commerce)." });
        }
        bc.push({ t: "p", texte: F.cle === "sarl" ? "Si vous ne pouvez assister à cette assemblée, vous pouvez vous faire représenter par votre conjoint ou par un autre associé, ou par toute autre personne si les statuts le permettent."
          : "Si vous ne pouvez assister à cette assemblée, vous pouvez vous faire représenter dans les conditions prévues par les statuts." });
        bc.push({ t: "p", texte: "Nous vous prions d'agréer, " + civ.replace(/,$/, "") + ", l'expression de nos salutations distinguées." });
        bc.push(signature("droite"));
      });
      docs.push({ cle: "convocation", nom: associes.length > 1 ? "Convocations" : "Convocation", blocs: bc });
    }

    // ---------- Procès-verbal ----------
    var b = [entete];
    var n = 0, resolution = function () { b.push({ t: "h3", texte: (ORDINAUX[n] || (n + 1) + "e") .toUpperCase() + (seul ? " DÉCISION" : " RÉSOLUTION") }); n += 1; };
    var finResolution = function (texteVote) { if (!seul) b.push({ t: "vote", texte: texteVote || vote }); };
    if (seul) {
      var titreUnique = unique ? nomAssocie(unique, 0) : "[[associé unique]]";
      var associeGerant = unique && estDirigeant(unique);
      b.push({ t: "h2", texte: "DÉCISIONS DE L'ASSOCIÉ UNIQUE DU " + dateAG.toUpperCase() });
      b.push({ t: "p", texte: "L'an " + (ag ? anneeLettres(ag.getFullYear()) : "[[année]]") + ",\nLe " + manque(jourMois(ag), "date") + ",\nÀ " + manque(x.heure, "heure") + "," });
      var elle = unique && unique.a.civ === "Madame";
      b.push({ t: "p", texte: (elle ? "La soussignée, " : "Le soussigné, ") + titreUnique + (elle ? ", associée unique" : ", associé unique") + " de la société " + manque(s.nom, "dénomination") + ", " + F.long.charAt(0).toLowerCase() + F.long.slice(1) + " au capital de " + s.capital +
        ", propriétaire de la totalité des " + (r.parts ? x.nb(r.parts) + " " : "") + F.titres + " composant le capital social," });
      b.push({ t: "p", texte: "Après avoir pris connaissance de l'inventaire et des comptes annuels de " + clos + ", ainsi que du rapport de gestion établi par " + F.org + "," });
      b.push({ t: "p", texte: "A pris les décisions suivantes :" });
      resolution();
      b.push({ t: "p", texte: "L'associé unique, après avoir pris connaissance du rapport de gestion, approuve les comptes annuels de " + clos + ", tels qu'ils lui ont été présentés, ainsi que les opérations traduites dans ces comptes et résumées dans ce rapport, qui font apparaître " + (r.resultat >= 0 ? "un bénéfice de " + euros(r.resultat) : "une perte de " + euros(-r.resultat)) + "." });
      var dep1 = phraseDepenses("Il prend acte"); if (dep1) b.push({ t: "p", texte: dep1 });
      if (x.quitus && !associeGerant) b.push({ t: "p", texte: "En conséquence, il donne " + F.aOrg + " quitus de sa gestion pour " + clos + "." });
      resolution();
      affectation("L'associé unique décide", "resolution").forEach(function (y) { b.push(y); });
      if (F.conv) {
        resolution();
        if (aConventions) {
          b.push({ t: "p", texte: (associeGerant || F.cle === "sasu"
            ? "L'associé unique prend acte des conventions visées à l'article " + F.conv + " du Code de commerce intervenues au cours de l'exercice, qui sont mentionnées au registre des décisions :"
            : "L'associé unique, statuant sur les conventions visées à l'article " + F.conv + " du Code de commerce, approuve les conventions suivantes :") });
          b.push({ t: "liste", lignes: concernes.map(function (o, k) {
            return "compte courant de " + nomAssocie(o, k) + (!o.cloture ? " : mouvementé pendant l'exercice et soldé au " + manque(dateLongue(cl), "date de clôture") + (detailSolde(o) ? " (" + detailSolde(o) + ")" : "") : " : solde " + (o.cloture >= 0 ? "créditeur" : "débiteur") + " de " + euros(Math.abs(o.cloture)) + " au " + manque(dateLongue(cl), "date de clôture")) +
              (o.interets ? ", rémunéré au taux de " + manque(o.a.taux, "taux") + " % (intérêts de l'exercice : " + euros(o.interets) + ")" + (r.interetsARepartir ? " [[intérêts à compléter : " + euros(r.interetsARepartir) + " restent à répartir entre " + (r.groupe ? "associés et groupe" : "les associés") + "]]" : "") : r.interetsARepartir ? ", [[rémunération : intérêts courus à répartir]]" : ", non productif d'intérêts") + ";";
          }).concat(autres, mention || []) });
        } else if (mention) b.push({ t: "p", texte: mention + "." });
        else b.push({ t: "p", texte: "L'associé unique prend acte qu'aucune convention visée à l'article " + F.conv + " du Code de commerce n'est intervenue au cours de l'exercice écoulé." });
      }
    } else {
      b.push({ t: "h2", texte: "PROCÈS-VERBAL DES DÉLIBÉRATIONS DE L'" + assemblee.toUpperCase() + " DU " + dateAG.toUpperCase() });
      b.push({ t: "p", texte: "L'an " + (ag ? anneeLettres(ag.getFullYear()) : "[[année]]") + ",\nLe " + manque(jourMois(ag), "date") + ",\nÀ " + manque(x.heure, "heure") + "," });
      b.push({ t: "p", texte: "Les associés de la société " + manque(s.nom, "dénomination") + ", " + F.long.charAt(0).toLowerCase() + F.long.slice(1) + " au capital de " + s.capital + ", se sont réunis en " + assemblee + ", " + x.lieu + ", sur convocation " + F.deOrg + "." });
      b.push({ t: "p", texte: "Sont présents :\n" + (associes.length ? associes.map(function (o, k) { return nomAssocie(o, k) + ", propriétaire de " + (o.parts ? x.nb(o.parts) : "[[nombre]]") + " " + F.titres; }).join(",\n") : "[[associés présents]]") + "," });
      b.push({ t: "p", texte: "seuls associés de la Société et représentant en tant que tels la totalité des " + F.titres + " composant le capital de la Société." });
      b.push({ t: "p", texte: "L'Assemblée est déclarée régulièrement constituée et peut valablement délibérer." });
      var president = associes.filter(estDirigeant)[0];
      b.push({ t: "p", texte: "L'Assemblée est présidée par " + nomDirigeant + ", " + (president ? qualiteDe(president) : d.titre) + "." });
      b.push({ t: "p", texte: "Le Président rappelle que l'Assemblée est appelée à délibérer sur l'ordre du jour suivant :" });
      b.push({ t: "h3", texte: "ORDRE DU JOUR", centre: true });
      b.push({ t: "liste", lignes: odj() });
      b.push({ t: "p", texte: "Le Président dépose sur le bureau et met à la disposition des membres de l'Assemblée :" });
      b.push({ t: "liste", lignes: ["l'inventaire et les comptes annuels arrêtés au " + manque(dateLongue(cl), "date de clôture") + ",", "le rapport de gestion établi par " + F.org + ","]
        .concat(F.conv ? ["le rapport spécial sur les conventions visées à l'article " + F.conv + " du Code de commerce,"] : []).concat(["le texte du projet des résolutions qui sont soumises à l'Assemblée."]) });
      b.push({ t: "p", texte: "Le Président déclare que les documents et renseignements prévus par les dispositions législatives et réglementaires ont été adressés aux associés ou tenus à leur disposition au siège social pendant le délai fixé par lesdites dispositions." });
      b.push({ t: "p", texte: "L'Assemblée lui donne acte de cette déclaration." });
      b.push({ t: "p", texte: "Le Président présente et commente les comptes de l'exercice écoulé avant de donner lecture à l'Assemblée du rapport de gestion" + (F.conv ? " et du rapport spécial sur les conventions visées à l'article " + F.conv + " du Code de commerce" : "") + (F.conv ? ", établis par " : ", établi par ") + F.org + "." });
      b.push({ t: "p", texte: "Puis, le Président déclare la discussion ouverte." });
      b.push({ t: "p", texte: "Personne ne demandant la parole, le Président met successivement aux voix les résolutions suivantes :" });
      resolution();
      b.push({ t: "p", texte: "L'Assemblée Générale, après avoir entendu la lecture du rapport de gestion, approuve les comptes annuels de " + clos + ", tels qu'ils lui ont été présentés, ainsi que les opérations traduites dans ces comptes et résumées dans ce rapport." });
      var dep2 = phraseDepenses("Elle prend acte"); if (dep2) b.push({ t: "p", texte: dep2 });
      if (x.quitus) b.push({ t: "p", texte: "En conséquence, elle donne " + F.aOrg + " quitus de sa gestion pour " + clos + "." });
      finResolution();
      resolution();
      affectation("L'Assemblée Générale approuve la proposition " + F.deOrg + " et décide", "resolution").forEach(function (y) { b.push(y); });
      finResolution();
      if (F.conv) {
        resolution();
        if (aConventions) {
          if (mention) b.push({ t: "p", texte: mention + "." });
          b.push({ t: "p", texte: "L'Assemblée Générale, après avoir entendu la lecture du rapport spécial sur les conventions visées à l'article " + F.conv + " du Code de commerce et statuant sur ce rapport, approuve successivement chacune desdites conventions." });
          finResolution("Chaque intéressé n'ayant pas pris part au vote de la convention le concernant, cette résolution est adoptée à " + (x.vote === "majorite" ? "la majorité requise" : "l'unanimité") + " des autres associés présents ou représentés.");
        } else if (mention) {
          b.push({ t: "p", texte: mention + "." });
          finResolution();
        } else {
          b.push({ t: "p", texte: "L'Assemblée Générale, après avoir entendu la lecture du rapport spécial sur les conventions visées à l'article " + F.conv + " du Code de commerce, prend acte qu'aucune convention n'est intervenue ou ne s'est poursuivie au cours de l'exercice écoulé." });
          finResolution();
        }
      }
    }
    if (x.protection) {
      resolution();
      b.push({ t: "p", texte: (seul ? "L'associé unique" : "L'Assemblée Générale, après avoir entendu le rapport " + F.deOrg + ",") + " autorise les mandataires sociaux non titulaires d'un contrat de travail mais qui sont assimilés aux salariés, en application de l'article L. 311-3 du Code de la sécurité sociale, à bénéficier des contrats de protection sociale complémentaire que la Société aurait éventuellement souscrits au profit des salariés." });
      finResolution();
    }
    if (r.moitie) {
      resolution();
      b.push({ t: "p", texte: (seul ? "L'associé unique" : "L'Assemblée Générale") + " constate que, du fait des pertes constatées dans les documents comptables, les capitaux propres de la Société, soit " + euros(r.cpApres) + ", sont devenus inférieurs à la moitié du capital social." });
      b.push({ t: "rediger", texte: "Décision sur la dissolution anticipée dans les quatre mois de l'approbation des comptes (article " + F.moitie + " du Code de commerce), puis publicité et dépôt au greffe." });
      finResolution();
    }
    resolution();
    b.push({ t: "p", texte: (seul ? "L'associé unique" : "L'Assemblée Générale") + " donne tous pouvoirs au porteur de copies ou d'extraits du présent " + (seul ? "acte" : "procès-verbal") + " pour remplir toutes formalités de droit." });
    finResolution();
    if (seul) {
      b.push({ t: "p", texte: "De tout ce que dessus, il a été dressé le présent procès-verbal, signé par l'associé unique après lecture." });
      b.push({ t: "signature", align: "droite", lignes: [unique ? nomAssocie(unique, 0) : "[[associé unique]]", "Associé unique"] });
    } else {
      b.push({ t: "p", texte: "L'ordre du jour étant épuisé et personne ne demandant plus la parole, le Président déclare la séance levée." });
      b.push({ t: "p", texte: "De tout ce que dessus, il a été dressé le présent procès-verbal qui a été signé après lecture par les associés ou leurs mandataires." });
      b.push({ t: "signature", align: "colonnes", lignes: associes.length ? associes.map(nomAssocie) : ["[[associés]]"] });
    }
    docs.push({ cle: "pv", nom: seul ? "Décisions" : "Procès-verbal", blocs: b });

    // ---------- Rapport spécial (SARL et SAS pluripersonnelles) ----------
    if (F.conv && !seul) {
      var rs = [entete, { t: "h2", texte: "RAPPORT SPÉCIAL " + F.deOrg.toUpperCase() + " À L'" + assemblee.toUpperCase() + " DU " + dateAG.toUpperCase() }, { t: "p", texte: salutation }];
      rs.push({ t: "p", texte: F.cle === "sas"
        ? "En application de l'article L. 227-10 du Code de commerce, nous vous présentons un rapport sur les conventions intervenues directement ou par personne interposée entre la société et son Président, l'un de ses dirigeants, l'un de ses associés disposant d'une fraction des droits de vote supérieure à 10 % ou, s'il s'agit d'une société associée, la société la contrôlant au sens de l'article L. 233-3 du Code de commerce."
        : "En application de l'article L. 223-19 du Code de commerce, nous vous présentons un rapport sur les conventions intervenues directement ou par personne interposée entre la société et l'un de ses gérants, l'un de ses associés ou d'autres sociétés dans lesquelles le gérant ou un associé exercerait une fonction d'administration ou de direction, ou dont il serait associé indéfiniment responsable." });
      if (aConventions) {
        rs.push({ t: "p", texte: "Au titre de l'exercice écoulé sont intervenues ou se sont poursuivies les conventions suivantes :" });
        concernes.forEach(function (o, k) {
          rs.push({ t: "p", texte: "- Conventions concernant " + nomAssocie(o, k) + ", " + qualiteDe(o), gras: true, italique: true });
          rs.push({ t: "p", texte: texteCompte(o) });
        });
        if (autres.length) {
          rs.push({ t: "p", texte: "- Autres conventions", gras: true, italique: true });
          autres.forEach(function (l) { rs.push({ t: "p", texte: l }); });
        }
        if (mention) rs.push({ t: "p", texte: mention + "." });
      } else if (mention) rs.push({ t: "p", texte: mention + "." });
      else rs.push({ t: "p", texte: "Nous vous informons qu'aucune convention visée à l'article " + F.conv + " du Code de commerce n'est intervenue ou ne s'est poursuivie au cours de l'exercice écoulé." });
      rs.push(faitA(dateRapport));
      rs.push(signature("droite"));
      docs.push({ cle: "rapport", nom: "Rapport spécial", blocs: rs });
    }

    // ---------- Décision d'affectation du résultat ----------
    var ba = [entete, { t: "h2", texte: "DÉCISION D'AFFECTATION DU RÉSULTAT DE L'EXERCICE CLOS LE " + manque(dateLongue(cl), "date de clôture").toUpperCase() }];
    ba.push({ t: "h3", texte: "PROPOSITION D'AFFECTATION DU RÉSULTAT" });
    ba.push({ t: "p", texte: "Nous vous proposons de bien vouloir approuver les comptes annuels (bilan, compte de résultat et annexe) tels qu'ils vous sont présentés et qui font apparaître " + (r.resultat >= 0 ? "un bénéfice de " + euros(r.resultat) : "une perte de " + euros(-r.resultat)) + "." });
    affectation("Nous vous proposons également de bien vouloir décider", "proposition").forEach(function (y) { ba.push(y); });
    ba.push({ t: "p", texte: "Compte tenu de cette affectation, les capitaux propres de la Société seraient de " + euros(r.cpApres) + "." });
    ba.push({ t: "h3", texte: seul ? "DÉCISION DE L'ASSOCIÉ UNIQUE DU " + dateAG.toUpperCase() : "RÉSOLUTION VOTÉE PAR L'ASSEMBLÉE GÉNÉRALE DU " + dateAG.toUpperCase() });
    affectation(seul ? "L'associé unique décide" : "L'Assemblée Générale approuve la proposition " + F.deOrg + " et décide", "resolution").forEach(function (y) { ba.push(y); });
    if (!seul) ba.push({ t: "vote", texte: vote });
    ba.push({ t: "p", texte: "Certifié conforme.", gras: true });
    ba.push(faitA(dateAG));
    ba.push(signature("droite"));
    docs.push({ cle: "affectation", nom: "Affectation", blocs: ba });

    // ---------- Déclaration de confidentialité (sociétés commerciales) ----------
    if (!civile && x.confidentialite !== "non") {
      var micro = x.confidentialite !== "petite";
      var bf = [{ t: "h2", texte: micro ? "DÉCLARATION DE CONFIDENTIALITÉ DES COMPTES ANNUELS POUR LES MICRO-ENTREPRISES" : "DÉCLARATION DE CONFIDENTIALITÉ DU COMPTE DE RÉSULTAT POUR LES PETITES ENTREPRISES" },
                { t: "p", texte: "Article L. 232-25 du code de commerce", align: "centre" },
                { t: "p", texte: "1. Déclarant (1)", gras: true },
                { t: "p", texte: "Dénomination ou raison sociale de la personne morale : " + manque(s.nom, "dénomination") },
                { t: "p", texte: "Immatriculée au RCS, numéro : " + manque(s.rcs, "RCS") },
                { t: "p", texte: "Identité et qualité du représentant légal signataire : " + manque(d.nom, "dirigeant") + ", " + d.titre + "." },
                { t: "p", texte: "2. Objet de la déclaration", gras: true }];
      bf.push({ t: "p", texte: micro
        ? "Déclare que les comptes annuels de " + clos + " et qui sont déposés en annexe au registre du commerce et des sociétés auront une publicité restreinte en application de l'article L. 232-25 du code de commerce et du premier alinéa de l'article L. 524-6-6 du code rural et de la pêche maritime."
        : "Déclare que le compte de résultat de " + clos + ", déposé en annexe au registre du commerce et des sociétés, ne sera pas rendu public, en application du deuxième alinéa de l'article L. 232-25 du code de commerce." });
      bf.push({ t: "p", texte: "3. Engagement du déclarant", gras: true });
      bf.push({ t: "p", texte: micro
        ? (d.civ === "Madame" ? "La soussignée" : "Le soussigné") + " atteste sur l'honneur que les renseignements contenus dans la présente déclaration sont exacts et que la société susvisée répond à la définition des micro-entreprises au sens de l'article L. 123-16-1 du code de commerce, n'est pas mentionnée à l'article L. 123-16-2 et n'a pas pour activité la gestion des titres de participations et de valeurs mobilières."
        : (d.civ === "Madame" ? "La soussignée" : "Le soussigné") + " atteste sur l'honneur que les renseignements contenus dans la présente déclaration sont exacts et que la société susvisée répond à la définition des petites entreprises au sens de l'article L. 123-16 du code de commerce et n'est pas mentionnée à l'article L. 123-16-2." });
      bf.push({ t: "p", texte: "Toute fausse déclaration de confidentialité des comptes annuels constitue un faux et un usage de faux passible des peines d'amende et d'emprisonnement prévues aux articles 441-1 et suivants du code pénal." });
      bf.push(faitA(dateAG));
      bf.push({ t: "signature", align: "droite", lignes: [manque(d.nom, "dirigeant")] });
      bf.push({ t: "p", texte: "(1) Informations telles que figurant au RCS", italique: true });
      docs.push({ cle: "confidentialite", nom: "Confidentialité", blocs: bf });
    }
    return docs;
  }

  // FEC : intérêts de l'exercice constatés sur un compte 468 (écriture au 6615), puis crédités au compte
  // courant « cle » (compte|auxiliaire) par une écriture qui débite ce 468. Ce qui reste dû au 468 à la
  // clôture n'a pas été crédité : un virement des intérêts de l'exercice précédent n'est pas compté, ni ce que la même
  // écriture (ou le même jour, sans numéro) crédite à un compte 45 autre que 455 (451 groupe…).
  function interetsVires(lignes, cle, cleEcriture, estAN) {
    var charge = {}, courus = {}, constates = 0, solde = 0, debits = {}, vires = 0;
    lignes.forEach(function (l) { if (/^6615/.test(l.compte)) charge[cleEcriture(l)] = true; });
    lignes.forEach(function (l) { if (/^468/.test(l.compte) && charge[cleEcriture(l)] && !estAN(l)) { courus[l.compte] = true; constates += l.credit - l.debit; } });
    lignes.forEach(function (l) {
      if (!courus[l.compte]) return;
      solde += l.credit - l.debit;
      if (!charge[cleEcriture(l)] && !estAN(l)) debits[cleEcriture(l)] = (debits[cleEcriture(l)] || 0) + l.debit;
    });
    lignes.forEach(function (l) {
      if (l.credit && /^45[^5]/.test(l.compte) && !estAN(l) && debits[cleEcriture(l)]) debits[cleEcriture(l)] = Math.max(0, debits[cleEcriture(l)] - l.credit);
    });
    lignes.forEach(function (l) {
      if (!l.credit || l.compte + "|" + (l.aux || "") !== cle || estAN(l)) return;
      var p = Math.min(l.credit, debits[cleEcriture(l)] || 0);
      vires += p;
      if (p) debits[cleEcriture(l)] -= p;
    });
    return Math.max(0, Math.min(vires, constates - Math.max(0, solde)));
  }

  // FEC : part des mouvements du 6615 qui revient à un compte 45 autre que 455 (451 groupe…), par écriture :
  // { debit, credit, doute }. Écriture numérotée sans compte 455 : tout le 6615. Sinon (associé et groupe réunis, ou
  // FEC sans numéro), les montants égaux à une ligne de 6615, ceux des 455 d'abord, puis le reste du groupe s'il tient
  // dans le 6615 que les 455 laissent. À défaut rien n'est retiré, et « doute » le signale.
  function partGroupe(lignes, cleEcriture) {
    var par = {}, parts = {}, somme = function (l) { return l.reduce(function (t, x) { return t + x; }, 0); };
    lignes.forEach(function (l) {
      var type = /^6615/.test(l.compte) ? "charge" : /^455/.test(l.compte) ? "associe" : /^45/.test(l.compte) ? "groupe" : "";
      if (!type) return;
      var e = par[cleEcriture(l)] = par[cleEcriture(l)] || { num: l.num, charge: { debit: [], credit: [] }, associe: { debit: [], credit: [] }, groupe: { debit: [], credit: [] } };
      if (l.debit) e[type].debit.push(l.debit);
      if (l.credit) e[type].credit.push(l.credit);
    });
    Object.keys(par).forEach(function (k) {
      var e = par[k], x = parts[k] = { debit: 0, credit: 0, doute: false };
      if (!e.groupe.debit.length && !e.groupe.credit.length) return;
      var seul = e.num && !e.associe.debit.length && !e.associe.credit.length;
      [["debit", "credit"], ["credit", "debit"]].forEach(function (sens) {
        var charge = e.charge[sens[0]].slice();
        if (seul) { x[sens[0]] = somme(charge); return; }
        // Montants sans ligne de 6615 égale ; les autres sont retirés de la charge.
        var sansEgal = function (montants) {
          return montants.filter(function (m) { var i = charge.indexOf(m); if (i !== -1) charge.splice(i, 1); return i === -1; });
        };
        var associe = somme(sansEgal(e.associe[sens[1]])), avant = somme(charge), groupe = sansEgal(e.groupe[sens[1]]), libre = somme(charge);
        x[sens[0]] = avant - libre;
        if (!groupe.length) return;
        if (somme(groupe) <= libre - associe) x[sens[0]] += somme(groupe);
        else if (libre || groupe.some(function (m) { return e.charge[sens[0]].indexOf(m) !== -1; })) x.doute = true;
      });
    });
    return parts;
  }

  // FEC : intérêts de l'exercice précédent compris dans les intérêts crédités aux comptes 455 (« credites ») : ce qui
  // dépasse la charge 6615 de l'exercice, dans la limite des extournes du 6615 passées hors des comptes 455 (compte 468). Écritures réunies sous une même clé
  // (FEC sans numéro) avec un compte 455 : l'extourne est le crédit du 6615, dans la limite du débit des comptes 468.
  // La part d'un compte 45 autre que 455 (451 groupe…) est écartée (partGroupe).
  function interetsAnterieurs(lignes, credites, cleEcriture) {
    var par = {}, parts = partGroupe(lignes, cleEcriture), charge = 0, extournes = 0;
    lignes.forEach(function (l) {
      var e = par[cleEcriture(l)] = par[cleEcriture(l)] || { net: 0, credit: 0, debit468: 0, associe: false };
      if (/^6615/.test(l.compte)) { e.net += l.debit - l.credit; e.credit += l.credit; }
      else if (/^468/.test(l.compte)) e.debit468 += l.debit;
      else if (/^455/.test(l.compte)) e.associe = true;
    });
    Object.keys(par).forEach(function (k) {
      var e = par[k], g = parts[k];
      if (g) { e.net -= g.debit - g.credit; e.credit -= g.credit; }
      charge += e.net;
      if (e.associe) extournes += Math.min(e.credit, e.debit468);
      else if (e.net < 0) extournes -= e.net;
    });
    return Math.max(0, Math.min(credites - charge, extournes));
  }

  // Écriture d'affectation du résultat, datée de l'assemblée : [{ cle, compte, nom, debit, credit, parts }], une ligne par
  // compte, sans ligne nulle. r : montants signés de la page, en centimes ; comptes : numéros par rôle (COMPTES_AFFECTATION).
  // parts : [libellé, montant signé (débit positif)] des mouvements réunis sur la ligne.
  var COMPTES_AFFECTATION = { benefice: "120000", perte: "129000", ranCrediteur: "110000", ranDebiteur: "119000", legale: "106110", autres: "106800", dividendes: "457000" };
  var NOMS_AFFECTATION = { benefice: "Bénéfice affecté", perte: "Perte affectée", ranCrediteur: "Report à nouveau créditeur", ranDebiteur: "Report à nouveau débiteur",
                           legale: "Réserve légale", autres: "Autres réserves", dividendes: "Dividendes à payer" };
  // Société civile à l'impôt sur le revenu : la part des associés va à leur compte courant, comme l'écrit le procès-verbal.
  var COMPTE_PART_ASSOCIES = "455000";
  function ecritureAffectation(r, comptes) {
    var par = {}, ordre = [];
    var ajoute = function (cle, libelle, montant) {
      if (!montant) return;
      var n = comptes[cle], l = par[n];
      if (!l) { l = par[n] = { cle: cle, compte: n, nom: cle === "dividendes" && /^455/.test(n) ? "Associés, comptes courants" : NOMS_AFFECTATION[cle], net: 0, parts: [] }; ordre.push(l); }
      l.net += montant; l.parts.push([libelle, montant]);
    };
    ajoute(r.resultat < 0 ? "perte" : "benefice", "Résultat de l'exercice", r.resultat);
    ajoute(r.ran < 0 ? "ranDebiteur" : "ranCrediteur", "Report à nouveau antérieur", r.ran);
    ajoute("autres", "Prélèvement sur les autres réserves", r.prelev);
    ajoute("legale", "À la réserve légale", -r.dot);
    ajoute("autres", "Aux autres réserves", -r.versAutres);
    ajoute("dividendes", "Dividendes", -r.dividendes);
    ajoute(r.nouveauRan < 0 ? "ranDebiteur" : "ranCrediteur", "Au report à nouveau", -r.nouveauRan);
    return ordre.filter(function (l) { return l.net; }).sort(function (a, b) { return (a.net < 0) - (b.net < 0); }).map(function (l) {
      return { cle: l.cle, compte: l.compte, nom: l.nom, debit: l.net > 0 ? l.net : null, credit: l.net < 0 ? -l.net : null, parts: l.parts };
    });
  }

  return { ecritureAffectation: ecritureAffectation, COMPTE_PART_ASSOCIES: COMPTE_PART_ASSOCIES, COMPTES_AFFECTATION: COMPTES_AFFECTATION, interetsVires: interetsVires, partGroupe: partGroupe, interetsAnterieurs: interetsAnterieurs, documents: documents, memeNom: memeNom, titulaire: titulaire, estInteretsCourus: estInteretsCourus, rattacheInterets: rattacheInterets, anneeLettres: anneeLettres, dateLongue: dateLongue };
})();
