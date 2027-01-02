// Méthodes de l'export Excel, outil par outil (moteur : excel.js). Chaque méthode reçoit le résultat donné par la page
// (window.donneesExcel) et bâtit le raisonnement : question posée, étapes et leur pourquoi, données, calcul en
// formules, écriture. Une étape = une question que l'on se pose, avec sa réponse.
//
//   methodes["nom-de-la-page"] = function (d, c) { … return x; }
//   c : { ecritures (lignes affichées par l'outil), alertes (textes de l'outil), etabli (date) }
//   x.fichier : nom du fichier, en morceaux.
//
// Un calcul changé dans un outil se change aussi ici : scripts/controle-excel.js recalcule les classeurs et compare.
(function (racine) {
  "use strict";
  var E = racine.MiniExcel, R = E.methodes;
  function M() { return racine.MiniOutils; }
  function pc(v) { return M().affiche(v).replace(/,00$/, "") + " %"; }   // centièmes de pour cent
  function eu(c) { return M().affiche(c) + " €"; }
  function dt(d) { return M().dateFr(d); }
  function clone(o, plus) { return Object.assign({}, o, plus); }
  function somme(l, k) { return l.reduce(function (t, x) { return t + (x[k] || 0); }, 0); }

  function classeur(c, o) { o.etabli = c.etabli; var x = E.creer(o); x.fichier = o.fichier.filter(Boolean).join(" "); return x; }
  // Montants de l'écriture reliés au calcul : [montant, centimes, « si » facultatif : (ligne d'écriture) -> vrai]. « montant » :
  // une clé, ou une formule avec ses {clés}. Une ligne prend le montant égal au sien ; deux montants peuvent être égaux par
  // hasard : « si » dit à quelles lignes un montant va, puis, du même côté, le moins servi passe d'abord, dans l'ordre.
  function lie(liens) {
    var servi = { D: [], C: [] };
    return function (e) {
      var cote = e.debit === null || e.debit === undefined ? "C" : "D", v = cote === "D" ? e.debit : e.credit, n = servi[cote], k = -1;
      liens.forEach(function (y, i) { if (Math.abs(y[1]) === v && (!y[2] || y[2](e)) && (k < 0 || (n[i] || 0) < (n[k] || 0))) k = i; });
      if (k < 0) return null;
      n[k] = (n[k] || 0) + 1;
      var f = /\{/.test(liens[k][0]) ? liens[k][0] : "{" + liens[k][0] + "}";
      return liens[k][1] < 0 ? "-(" + f + ")" : f;   // pas ABS : si le signe change, débit et crédit restent égaux
    };
  }
  function auDebit(e) { return e.debit !== null && e.debit !== undefined; }
  function auCredit(e) { return !auDebit(e); }
  function finit(x, c, liens, refs) { return x.ecritures(c.ecritures, lie(liens || [])).attention(c.alertes).references(refs); }

  // ==================== Dirigeant ====================
  R["loyer-bureau"] = function (d, c) {
    var L = racine.LOYERS_COMMUNES || {}, total = d.loyerPeriode + d.chargesPeriode;
    var x = classeur(c, { titre: "Loyer du bureau à domicile", onglet: "Loyer du bureau", fichier: ["Loyer bureau", d.dirigeant, d.dossier], dossier: d.dossier,
      infos: [["Dirigeant bailleur", d.dirigeant], ["Commune", d.commune ? d.commune.nom + " (" + d.commune.dep + ")" : ""], ["Logement", d.maison ? "Maison" : "Appartement"]],
      question: "Quel loyer la société peut-elle verser au dirigeant qui lui loue un bureau dans son logement ?", reponse: "loyer", reponseNom: "loyer mensuel hors charges",
      conclusion: "À part, la société rembourse aussi : {charges}. Le loyer doit rester au prix du marché : au-delà, l'excédent n'est pas déductible." });
    x.donnee("surface", "Surface du bureau (m²)", d.surface / 100, "dec", "Mesurée dans le logement ; seule la pièce réservée au travail compte")
      .donnee("m2", "Loyer au m² par mois, charges comprises", d.m2, "eur", d.m2Force ? "Saisi dans l'outil, à la place de la donnée de la commune" + (d.m2Commune ? " (" + eu(d.m2Commune) + ")" : "") : (L.titre || "Carte des loyers") + (L.producteur ? ", " + L.producteur : ""))
      .donnee("taux", "Charges en % du loyer hors charges", d.taux, "pct", "Hypothèse : la part de charges des annonces n'est pas publiée")
      .donnee("nb", "Nombre de mois", d.nb, "nb", "Période comptabilisée");
    x.etape("Quel est le loyer de marché de cette surface ?", "Le loyer versé à un dirigeant se compare à celui qu'un tiers paierait. On part donc du prix au m² de la commune.", "cc")
      .calcul("cc", "Loyer mensuel charges comprises", "ROUND({surface}*{m2},2)", d.loyerCC)
      .etape("Quelle part revient au loyer, quelle part aux charges ?", "Le prix au m² des annonces comprend les charges. On les sépare, car le dirigeant ne déclare que le loyer hors charges.", "loyer")
      .calcul("loyer", "Loyer mensuel hors charges", "ROUND({cc}/(1+{taux}),2)", d.loyer, "eur", "{cc} ÷ (1 + {taux})", true)
      .calcul("charges", "Charges mensuelles", "{cc}-{loyer}", d.charges)
      .etape("Combien la société enregistre-t-elle sur la période ?", "Le montant mensuel se répète autant de fois qu'il y a de mois.", "total")
      .calcul("loyerP", "Loyer de la période", "{loyer}*{nb}", d.loyerPeriode)
      .calcul("chargesP", "+ Charges de la période", "{charges}*{nb}", d.chargesPeriode)
      .resultat("total", "= Charge totale de la société", "{loyerP}+{chargesP}", total)
      .etape("Que déclare le dirigeant ?", "Le loyer est un revenu foncier. Il se déclare pour l'année civile où il est perçu. Jusqu'à 15 000 € de loyers dans l'année, le micro-foncier applique un abattement de 30 %.", d.annees.length > 1 ? d.annees.length + " années à déclarer" : "l" + d.annees[0].an)
      .donnee("m0", "Mois de la première écriture", d.moisDebut, "nb", "Date saisie dans l'outil");
    d.annees.forEach(function (y, i) {
      var avant = d.annees.slice(0, i).map(function (z) { return "-{n" + z.an + "}"; }).join("");
      x.calcul("n" + y.an, "Mois de " + y.an, i ? "MIN(12,{nb}" + avant + ")" : "MIN({nb},13-{m0})", y.mois, "nb")
        .calcul("l" + y.an, "Loyers de " + y.an, "{loyer}*{n" + y.an + "}", y.loyer, "eur", "{loyer} × {n" + y.an + "}. " + (y.micro ? "Case 4BE de la 2042" : "Plus de 15 000 € : régime réel, déclaration 2044"), true);
      if (y.micro) x.calcul("i" + y.an, "Revenu imposable de " + y.an + " après abattement", "ROUND({l" + y.an + "}*70%,2)", y.imposable, "eur", "{l" + y.an + "} × 70 % (100 % − 30 % d'abattement)");
    });
    return finit(x, c, [["cc", d.loyerCC, auCredit], ["charges", d.charges, function (e) { return auDebit(e) && / - Charges bureau /.test(e.libelle); }], ["loyer", d.loyer, function (e) { return auDebit(e) && !/ - Charges bureau /.test(e.libelle); }]], ["CGI, art. 32 : régime du micro-foncier, abattement de 30 % jusqu'à 15 000 € de loyers par an ; BOI-RFPI-DECLA-10 : limite sans prorata, même pour une location de quelques mois."].concat(L.titre ? ["Loyer au m² : " + L.titre + (L.source ? " (" + L.source + ")" : "") + ". Loyer d'annonce estimé, charges comprises, pour un bien loué vide."] : []));
  };

  R["indemnites-km"] = function (d, c) {
    var B = d.bareme, t = B.puissances[d.rangPuissance][1], s = B.seuils, coef = t[d.rang][0], fixe = t[d.rang][1];
    var x = classeur(c, { titre: "Indemnités kilométriques " + d.annee, onglet: "Indemnités km", fichier: ["Indemnites kilometriques", d.annee, d.vehicule || d.conducteur, d.dossier], dossier: d.dossier,
      infos: [["Conducteur", d.conducteur], ["Véhicule", d.vehicule], ["Barème appliqué", "Voitures, année " + d.anneeBareme]],
      question: "Combien rembourser au conducteur qui utilise sa voiture personnelle pour les déplacements professionnels de " + d.annee + " ?", reponse: "montant", reponseNom: "indemnité de l'année",
      conclusion: "Ce montant couvre l'usure, l'assurance, le carburant et l'entretien. Les péages et le stationnement se remboursent en plus, sur justificatif." });
    x.donnee("km", "Kilomètres professionnels de l'année", d.km, "nb", "Relevé des déplacements, à garder au dossier")
      .donnee("majoration", "Majoration pour véhicule électrique", d.electrique ? 2000 : 0, "pct", d.electrique ? "Véhicule électrique : barème majoré de 20 %" : "Véhicule thermique ou hybride : aucune")
      .tableau({ cle: "b", titre: "Barème pour une voiture de " + d.puissance, colonnes: [{ cle: "nom", nom: "Distance de l'année" }, { cle: "coef", nom: "Par km", format: "fin", fixe: true }, { cle: "fixe", nom: "Part fixe", format: "euros", fixe: true }],
        lignes: [["Jusqu'à " + M().affiche(s[0] * 100).replace(/,00$/, "") + " km", 0], ["De " + M().affiche(s[0] * 100 + 100).replace(/,00$/, "") + " à " + M().affiche(s[1] * 100).replace(/,00$/, "") + " km", 1], ["Au-delà de " + M().affiche(s[1] * 100).replace(/,00$/, "") + " km", 2]]
          .map(function (l) { return { nom: l[0], coef: t[l[1]][0] / 1000, fixe: t[l[1]][1] }; }) });
    x.etape("Dans quelle tranche du barème se trouve-t-on ?", "Le barème baisse avec la distance, car les frais fixes s'étalent sur plus de kilomètres. La distance de l'année entière choisit la tranche.", d.tranche.charAt(0).toUpperCase() + d.tranche.slice(1))
      .calcul("coef", "Montant par kilomètre", "IF({km}<=" + s[0] + ",{b.coef.1},IF({km}<=" + s[1] + ",{b.coef.2},{b.coef.3}))", coef / 1000, "fin", "Lu dans le barème, sur la ligne de la distance parcourue")
      .calcul("fixe", "Part fixe", "IF({km}<=" + s[0] + ",{b.fixe.1},IF({km}<=" + s[1] + ",{b.fixe.2},{b.fixe.3}))", fixe, "euros", "Lue sur la même ligne du barème")
      .etape("Quelle indemnité donne le barème ?", "On multiplie les kilomètres par le montant de la tranche, puis on ajoute la part fixe.", "base")
      .calcul("base", "Indemnité selon le barème", "ROUND({km}*{coef}+{fixe},2)", d.base)
      .etape("Le véhicule est-il électrique ?", "Le barème est majoré de 20 % pour une voiture électrique.", "montant")
      .resultat("montant", "Indemnité kilométrique annuelle", "ROUND(({km}*{coef}+{fixe})*(1+{majoration}),2)", d.montant, "eur", "({km} × {coef} + {fixe}) × (1 + {majoration})");
    return finit(x, c, [["montant", d.montant]], ["Barème kilométrique publié par l'administration (service-public.gouv.fr), année " + d.anneeBareme + "."]);
  };

  // ==================== Inventaire ====================
  R["interets-courus"] = function (d, c) {
    var P = d.periodes, n = P.length;
    var x = classeur(c, { titre: "Intérêts courus au " + d.cloture, onglet: "Intérêts courus", fichier: ["Interets courus", d.cloture.replace(/\//g, "-"), d.dossier], dossier: d.dossier,
      infos: [["Nature du compte", d.nature.nom.charAt(0).toUpperCase() + d.nature.nom.slice(1)], ["Compte", d.compte], ["Période", d.periode]],
      question: "Quels intérêts le compte a-t-il produits jusqu'à la clôture du " + d.cloture + " ?", reponse: "total", reponseNom: "intérêts courus" });
    x.donnee("taux", "Taux annuel", d.taux * 100, "pct", "Contrat ou convention").donnee("base", "Nombre de jours de l'année", d.base, "nb", "Base de calcul retenue");
    if (d.max) x.donnee("max", "Taux maximal déductible", d.max.taux * 100, "pct", "Publié pour une clôture au " + d.cloture + (d.max.provisoire ? " : dernier taux connu, provisoire" : ""));
    x.etape("Sur quelles périodes le solde est-il resté le même ?", "Les intérêts dépendent du solde et du temps. On découpe l'année à chaque mouvement du compte : entre deux dates, le solde ne bouge pas.", n + (n > 1 ? " périodes" : " période"))
      .etape("Combien d'intérêts pour chaque période ?", "Pour chaque période : solde × taux × nombre de jours ÷ jours de l'année. Un solde de sens contraire ne porte pas d'intérêts.", "p.interets.total")
      .tableau({ cle: "p", totalNom: "Total de la période", colonnes: [{ cle: "nom", nom: "Période" }, { cle: "du", nom: "Du", format: "date" }, { cle: "au", nom: "Au", format: "date" }, { cle: "jours", nom: "Jours", format: "nb", formule: "[au]-[du]+1" },
        { cle: "solde", nom: "Solde", format: "eur" }, { cle: "interets", nom: "Intérêts", format: "eur", formule: "ROUND(MAX(0,[solde])*{taux}*[jours]/{base},2)" }], totaux: ["jours", "interets"],
        lignes: P.map(function (p, i) { return clone(p, { nom: i ? "Après le mouvement du " + dt(p.du) : "Solde d'ouverture" }); }), comment: "jours = du premier au dernier jour, les deux compris ; intérêts = solde × {taux} × jours ÷ {base}." })
      .etape("Quel montant enregistrer à la clôture ?", "Ces intérêts appartiennent à l'exercice, même s'ils ne sont pas encore payés.", "total")
      .resultat("total", "Intérêts courus", "{p.interets.total}", d.total, "eur", "Somme des intérêts de toutes les périodes");
    if (d.max) x.etape("Tous ces intérêts sont-ils déductibles ?", "Les intérêts versés aux associés ne se déduisent que dans la limite d'un taux publié. Au-delà, la part en trop est ajoutée au résultat fiscal.", "non")
      .calcul("non", "Intérêts non déductibles, à réintégrer", "ROUND(MAX(0,{total}*({taux}-{max})/{taux}),2)", d.nonDeductible, "eur", "{total} × ({taux} − {max}) ÷ {taux} ; zéro si le taux ne dépasse pas le maximum");
    return finit(x, c, [["total", d.total]], d.max ? ["CGI, art. 39, 1-3° et 212 : limite de déduction des intérêts versés aux associés."] : []);
  };

  R["decomposition-immeuble"] = function (d, c) {
    var C = d.composants, n = C.length;
    var x = classeur(c, { titre: "Décomposition d'un immeuble", onglet: "Décomposition immeuble", fichier: ["Decomposition immeuble", d.ville, d.dossier], dossier: d.dossier, infos: [["Adresse du bien", d.adresse], ["Date d'acquisition", d.date ? dt(d.date) : ""], ["Date de mise en service", d.service ? dt(d.service) : ""]],
      question: "Comment répartir le prix de l'immeuble entre le terrain et les composants, et combien amortir chaque année ?", reponse: "dotation", reponseNom: "amortissement d'une année entière" });
    x.donnee("valeur", "Valeur d'origine", d.valeur, "eur", "Acte d'acquisition").donnee("droits", "Droits d'enregistrement", d.droits, "eur", "Décompte du notaire")
      .donnee("honoraires", "Honoraires de notaire ou d'agent immobilier", d.honoraires, "eur", "Décompte du notaire, facture de l'agence").donnee("taux", "Part du terrain", d.taux, "pct", "Estimée d'après des ventes comparables");
    x.etape("Quel est le coût total du bien ?", "Les frais d'acquisition font partie du coût de l'immeuble : ils sont répartis avec lui.", "total")
      .calcul("total", "Valeur totale du bien", "{valeur}+{droits}+{honoraires}", d.total)
      .etape("Quelle part ne s'use pas ?", "Un terrain ne perd pas de valeur avec le temps : il ne s'amortit pas. On l'isole en premier.", "terrain")
      .calcul("terrain", "Terrain", "ROUND({total}*{taux},2)", d.terrain).calcul("reste", "Construction à répartir", "{total}-{terrain}", d.reste)
      .etape("Comment répartir la construction ?", "Une toiture ne dure pas autant que la structure. Chaque élément important a sa part du coût et sa durée.", "k.valeur.total")
      .tableau({ cle: "k", totalNom: "Construction", totaux: ["valeur", "dotation"], colonnes: [{ cle: "nom", nom: "Composant" }, { cle: "cpt", nom: "Compte" }, { cle: "pct", nom: "Part du total", format: "pct" },
        { cle: "valeur", nom: "Valeur", format: "eur", formule: function (l, i) { return i === n - 1 ? "{reste}" + (n > 1 ? "-SUM({k.valeur.1}:{k.valeur." + (n - 1) + "})" : "") : "ROUND({total}*[pct],2)"; } },
        { cle: "duree", nom: "Durée (ans)", format: "nb" }, { cle: "dotation", nom: "Dotation par an", format: "eur", formule: "IF([duree]>0,ROUND([valeur]/[duree],2),0)" }],
        lignes: C.map(function (k) { return clone(k, { dotation: k.dotation || 0 }); }), comment: "valeur = {total} × part ; le dernier composant prend le reste, pour tomber juste au centime. Dotation = valeur ÷ durée." })
      .etape("Combien amortir par an ?", "La dotation d'une année entière est la somme des dotations des composants. La première année se compte au prorata du temps" + (d.service || d.date ? ", à partir du " + dt(d.service || d.date) + (d.service ? " (mise en service)" : " (acquisition)") : "") + ".", "dotation")
      .resultat("dotation", "Amortissement d'une année entière", "{k.dotation.total}", somme(C, "dotation"), "eur", "Somme des dotations des composants");
    return finit(x, c, [["total", d.total, auCredit], ["terrain", d.terrain, function (e) { return auDebit(e) && e.compte === d.cptTerrain; }]].concat(C.map(function (k, i) { return ["k.valeur." + (i + 1), k.valeur, function (e) { return auDebit(e) && e.compte === k.cpt && e.libelle.indexOf(k.nom) === 0; }]; })),
      ["PCG, art. 214-9 : décomposition d'une immobilisation en composants.", "BOI-ANNX-000115 : durées et quotes-parts moyennes par type d'immeuble, données pour repère."]);
  };

  R["subventions"] = function (d, c) {
    var L = d.r.lignes, non = d.non, k = L.indexOf(d.courant), nb = d.r.base, decale = L.some(function (l) { return l.avant; }), S = d.r.sortie;
    var x = classeur(c, { titre: "Reprise d'une subvention d'investissement", onglet: "Reprise subvention", fichier: ["Reprise subvention", d.organisme, d.cloture.a, d.dossier], dossier: d.dossier, infos: [["Organisme", d.organisme], ["Bien financé", d.bien], ["Exercice étudié", "clos le " + dt(d.cloture)]],
      question: "Quelle part de la subvention passer en produit pour l'exercice clos le " + dt(d.cloture) + " ?", reponse: "reprise", reponseNom: "reprise de l'exercice" });
    x.donnee("sub", "Montant de la subvention", d.montant, "eur", "Convention ou notification" + (d.organisme ? ", " + d.organisme : ""));
    if (non) x.donnee("nb", "Nombre d'exercices de reprise", nb, "nb", d.inalien ? "Durée d'inaliénabilité prévue au contrat" : "Pas de clause : un dixième par exercice");
    else x.donnee("cout", "Coût d'entrée du bien HT", d.cout, "eur", "Facture d'acquisition").donnee("duree", "Durée d'amortissement (ans)", d.duree, "nb", "Plan d'amortissement du bien");
    if (!non && !L[0].sortie) x.donnee("jours", "Jours du premier exercice, sur 360", d.r.joursPremier, "nb", "De la mise en service du " + dt(d.debut) + " à la première clôture, mois de 30 jours");
    if (S && !non) x.donnee("joursSortie", "Jours de la mise en service à la sortie du bien", S.joursTotal, "nb", "Jusqu'à la sortie du " + dt(S.date) + ", mois de 30 jours");
    x.etape("Sur quel rythme la subvention devient-elle un produit ?", non ? "Le bien ne s'amortit pas. La subvention suit la durée pendant laquelle il ne peut pas être vendu, ou dix ans à défaut." : "La subvention finance un bien qui s'use. Elle devient un produit au même rythme que l'amortissement du bien.", non ? nb + " exercices" : "Celui du bien, " + d.duree + " ans")
      .etape("Que donne le plan de reprise, exercice par exercice ?", "On calcule d'abord les cumuls, puis on retire ce qui a déjà été repris : la somme des reprises égale ainsi la subvention, au centime.", "p.reprise.total");
    var col = [{ cle: "nom", nom: "Exercice clos le" }];
    if (!non) col.push({ cle: "cumulDotation", nom: "Amortissements cumulés", format: "eur", formule: function (l, i) { return l.sortie ? "ROUND(MIN({cout},{cout}/{duree}*{joursSortie}/360),2)" : "ROUND(MIN({cout},{cout}/{duree}*({jours}/360+" + i + ")),2)"; } });
    col.push({ cle: "cible", nom: "Reprises cumulées", format: "eur", formule: function (l, i) { return non ? "ROUND({sub}*" + (i + 1) + "/{nb},2)" : "ROUND({sub}*[cumulDotation]/{cout},2)"; } },
      { cle: "reprise", nom: "Reprise de l'exercice", format: "eur", formule: function (l, i) { return l.avant ? "0" : l.sortie ? "{sub}" + (l.rattrapage || !i ? "" : "-[<cible]") : l.rattrapage || !i ? "[cible]" : "[cible]-[<cible]"; } },
      { cle: "nette", nom: "Reste à reprendre", format: "eur", formule: function (l) { return l.avant ? "{sub}" : l.sortie ? "0" : "{sub}-[cible]"; } });
    var cum = 0;
    x.tableau({ cle: "p", totaux: ["reprise"], totalNom: "Total du plan", colonnes: col, lignes: L.map(function (l, i) {
      cum = non ? Math.round(d.montant * (i + 1) / nb) : Math.round(d.montant * l.cumulDotation / d.cout);
      return { nom: dt(l.cloture) + (l === d.courant ? ", exercice étudié" + (l.sortie ? ", sortie du bien" : "") : l.sortie ? ", sortie du bien" : l.avant ? ", avant l'attribution" : ""), cumulDotation: l.cumulDotation, cible: cum, reprise: l.reprise, sortie: l.sortie, avant: l.avant, rattrapage: l.rattrapage, nette: l.avant ? d.montant : l.nette };
    }), comment: (non ? "reprises cumulées = {sub} × rang de l'exercice ÷ {nb}" : "reprises cumulées = {sub} × amortissements cumulés ÷ {cout}") + " ; reprise = cumul de l'exercice moins cumul précédent." + (decale ? " Les reprises des exercices d'avant l'attribution sont rattrapées sur l'exercice d'attribution." : "") + (S ? " L'année de la sortie, le cumul s'arrête au " + dt(S.date) + (S.solde ? " et la reprise comprend aussi le solde." : ".") : "") });
    if (S && S.solde) x.etape("Que devient la part non reprise quand le bien sort ?", "Le bien n'est plus là pour porter la subvention : le reste passe en produit sur l'exercice de la sortie.", "solde")
      .calcul("solde", "Solde à la sortie du bien", "{sub}-{p.cible." + L.length + "}", S.solde, "eur", "Subvention moins reprises cumulées à la sortie");
    x.etape("Quel montant pour l'exercice étudié ?", "C'est la ligne du plan qui correspond à la clôture.", "reprise")
      .resultat("reprise", "Reprise de l'exercice", k >= 0 ? "{p.reprise." + (k + 1) + "}" : "0", k >= 0 ? L[k].reprise : 0, "eur", k >= 0 ? "Ligne " + (k + 1) + " du plan" : "Aucune ligne du plan pour cette clôture");
    return finit(x, c, [["reprise", k >= 0 ? L[k].reprise : 0, function (e) { return /^Reprise /.test(e.libelle); }], ["sub", d.montant, function (e) { return !/^Reprise /.test(e.libelle); }]], [non ? "PCG, art. 312-1, 2° : bien non amortissable, reprise sur la durée d'inaliénabilité, ou par dixième à défaut." : "PCG, art. 312-1, 1° : bien amortissable, reprise sur la même durée et au même rythme que l'amortissement.",
      "PCG, art. 213-6 : la subvention ne réduit pas le coût du bien."].concat(S && S.solde ? ["BOI-BIC-PDSTK-10-30-10-20, § 130 : en cas de cession, le solde non rapporté est compris dans le bénéfice imposable."] : []));
  };

  R["revalorisation-loyer"] = function (d, c) {
    var dec = "ROUND({ancien}*{inouv}/{ibase},2)", P = d.retard > 1 ? d.paliers : null;   // P : révisions rattrapées, de la plus récente à la plus ancienne
    var x = classeur(c, { titre: "Revalorisation de loyer", onglet: "Revalorisation loyer", fichier: ["Revalorisation loyer", d.fin.slice(6), d.dossier], dossier: d.dossier, infos: [["Loyer", d.produit ? "Perçu (produit)" : "Versé (charge)"], ["Indice du bail", d.serie.nom + ", trimestre T" + d.t], ["Période provisionnée", "du " + d.debut + " au " + d.fin]],
      question: (P ? "Le loyer n'est plus révisé depuis " + d.retard + " ans" : "Le loyer aurait dû être révisé au " + d.revision) + " : quel complément reste à enregistrer ?", reponse: "total", reponseNom: "complément à provisionner, HT" });
    x.donnee("ancien", "Loyer avant révision", d.ancienLoyer, "eur", "Loyer comptabilisé").donnee("ibase", "Indice de base", d.iBase, "dec", "Publié par l'Insee : " + d.nomIndices).donnee("inouv", "Nouvel indice", d.iNouveau, "dec", P ? "Même trimestre, " + d.retard + " ans après" : "Même trimestre, année suivante");
    if (d.tva) x.donnee("tva", "TVA du complément", d.tva, "eur", "Calculée par l'outil sur le total HT");
    x.etape("De combien l'indice a-t-il varié ?", "Le bail lie le loyer à un indice publié. Le loyer suit sa variation, à la hausse comme à la baisse.", "var")
      .calcul("var", "Variation de l'indice", "{inouv}/{ibase}-1", (d.iNouveau / d.iBase - 1) * 10000, "pct", "{inouv} ÷ {ibase} − 1")
      .etape("Quel est le nouveau loyer ?", "On applique à l'ancien loyer le rapport des deux indices.", "nouveau").calcul("nouveau", "Loyer révisé, HT", dec, d.nouveauLoyer);
    if (P) x.etape("Quel loyer pour chaque révision oubliée ?", "Le loyer aurait dû changer chaque année. Entre deux révisions, il suit l'indice de la dernière.", P.length + " révisions")
      .tableau({ cle: "r", colonnes: [{ cle: "nom", nom: "Indice" }, { cle: "depuis", nom: "À partir du", format: "date" }, { cle: "indice", nom: "Valeur", format: "dec", fixe: true }, { cle: "loyer", nom: "Loyer révisé", format: "eur", formule: "ROUND({ancien}*[indice]/{ibase},2)" }], lignes: P, comment: "loyer révisé = loyer avant révision × indice ÷ indice de base." });
    var du = P ? function (l) { return "{r.loyer." + (l.rangPalier + 1) + "}"; } : function () { return "{nouveau}"; };
    x.etape("Quels loyers sont restés à l'ancien montant ?", "Chaque loyer enregistré après la date de révision à l'ancien prix laisse une différence à constater.", "l.complement.total")
      .tableau({ cle: "l", totaux: ["montant", "complement"], totalNom: "Total", colonnes: [{ cle: "libelle", nom: "Libellé" }, { cle: "date", nom: "Date", format: "date" }, { cle: "montant", nom: "Comptabilisé", format: "eur" },
        { cle: "revise", nom: "Loyer révisé", format: "eur", formule: function (l) { return "SIGN([montant])*" + du(l); } }, { cle: "complement", nom: "Complément", format: "eur", formule: function (l) { return "SIGN([montant])*MAX(0," + du(l) + "-ABS([montant]))"; } }], lignes: d.lignes,
        comment: "complément = loyer révisé moins loyer comptabilisé." })
      .etape("Quel montant provisionner ?", "La somme des différences appartient à l'exercice, même si la facture n'est pas encore émise.", "total")
      .resultat("total", "Provision HT au " + d.fin, "{l.complement.total}", d.total, "eur", "Somme des compléments");
    if (d.tva) x.calcul("ttc", "Provision TTC", "{total}+{tva}", d.total + d.tva);
    return finit(x, c, [["total", d.total]].concat(d.tva ? [["tva", d.tva], ["ttc", d.total + d.tva]] : []), ["Indices publiés par l'Insee : " + d.nomIndices + "."]);
  };

  R["fnp"] = function (d, c) {
    var K = d.calculs, ht = K.reduce(function (t, k) { return t + k.r.ht; }, 0), tva = K.reduce(function (t, k) { return t + k.r.tva; }, 0);
    var x = classeur(c, { titre: "Factures non parvenues au " + dt(d.cloture), onglet: "FNP", fichier: ["FNP", dt(d.cloture).replace(/\//g, "-")], infos: [["Clôture", dt(d.cloture)]],
      question: "Quelles charges sont déjà consommées à la clôture, sans que la facture soit arrivée ?", reponse: "total", reponseNom: "provision HT" });
    x.donnee("cloture", "Date de clôture", d.cloture, "date", "Exercice en cours")
      .tableau({ cle: "f", titre: "Dernières factures reçues", colonnes: [{ cle: "libelle", nom: "Facture" }, { cle: "compte", nom: "Compte" }, { cle: "debut", nom: "Du", format: "date" }, { cle: "fin", nom: "Au", format: "date" }, { cle: "montant", nom: "Montant HT", format: "eur" }, { cle: "taux", nom: "TVA", format: "pct" }],
        lignes: K.map(function (k, i) { return clone(k.f, { libelle: k.f.libelle || "Facture " + (i + 1) }); }) });
    x.etape("Combien coûte un jour de prestation ?", "La dernière facture sert de référence : son montant divisé par le nombre de jours qu'elle couvre, premier et dernier jour compris.", K.length === 1 ? "j.parJour.1" : K.length + " factures")
      .tableau({ cle: "j", colonnes: [{ cle: "nom", nom: "Facture" }, { cle: "jFacture", nom: "Jours facturés", format: "nb", formule: function (l, i) { return "{f.fin." + (i + 1) + "}-{f.debut." + (i + 1) + "}+1"; } },
        { cle: "parJour", nom: "Coût par jour", format: "fin", formule: function (l, i) { return "{f.montant." + (i + 1) + "}/[jFacture]"; } }], lignes: K.map(function (k, i) { return { nom: k.f.libelle || "Facture " + (i + 1), jFacture: k.r.jFacture, parJour: k.f.montant / 100 / k.r.jFacture }; }), comment: "jours facturés = fin − début + 1 ; coût par jour = montant HT ÷ jours facturés." })
      .etape("Combien de jours restent à enregistrer ?", "Du lendemain de la dernière facture à la clôture comprise : ces jours sont consommés, mais pas facturés.", K.length === 1 ? "p.jours.1" : "Voir le tableau")
      .etape("Quelle provision en découle ?", "Coût par jour × jours restants, arrondi à l'euro : une provision est une estimation.", "p.ht.total")
      .tableau({ cle: "p", totaux: ["ht", "tva"], totalNom: "Total", colonnes: [{ cle: "nom", nom: "Facture" }, { cle: "jours", nom: "Jours à provisionner", format: "nb", formule: function (l, i) { return "{cloture}-{f.fin." + (i + 1) + "}"; } },
        { cle: "exacte", nom: "Montant exact", format: "eur", formule: function (l, i) { return "ROUND({f.montant." + (i + 1) + "}*[jours]/{j.jFacture." + (i + 1) + "},2)"; } }, { cle: "ht", nom: "Provision HT", format: "eur", formule: "ROUND([exacte],0)" },
        { cle: "tva", nom: "TVA", format: "eur", formule: function (l, i) { return "ROUND([ht]*{f.taux." + (i + 1) + "},2)"; } }],
        lignes: K.map(function (k, i) { return { nom: k.f.libelle || "Facture " + (i + 1), jours: k.r.jProvision, exacte: k.r.exacte, ht: k.r.ht, tva: k.r.tva }; }), comment: "montant exact = montant HT ÷ jours facturés × jours à provisionner ; provision = arrondi à l'euro ; TVA = provision × taux de la facture." })
      .etape("Quel total enregistrer ?", "La charge s'inscrit HT ; la TVA attend la facture sur un compte à part.", "ttc")
      .resultat("total", "Provision HT", "{p.ht.total}", ht, "eur", "Somme des provisions").calcul("tva", "+ TVA à régulariser", "{p.tva.total}", tva, "eur", "Somme de la TVA").calcul("ttc", "= Dette fournisseur TTC", "{total}+{tva}", ht + tva);
    // Factures à recevoir et avoirs à recevoir : deux écritures, chacune avec son total.
    var liens = [];
    [1, -1].forEach(function (sens) {
      var T = [], sien = function (e) { return /^FNP /.test(e.libelle) === (sens > 0); }, plus = function (l) { return l.map(function (i) { return "{p.ht." + i + "}+{p.tva." + i + "}"; }).join("+"); };
      K.forEach(function (k, i) { if (k.r.ht * sens > 0 && k.f.compte) { T.push(i + 1); liens.push(["p.ht." + (i + 1), k.r.ht, function (e) { return sien(e) && auDebit(e) === (sens > 0) && e.compte === k.f.compte; }]); } });
      if (!T.length) return;
      var tout = T.length === K.length, tt = T.reduce(function (t, i) { return t + K[i - 1].r.tva; }, 0), hh = T.reduce(function (t, i) { return t + K[i - 1].r.ht; }, 0);
      liens.push([tout ? "tva" : T.map(function (i) { return "{p.tva." + i + "}"; }).join("+"), tt, function (e) { return sien(e) && auDebit(e) === (sens > 0); }], [tout ? "ttc" : plus(T), hh + tt, function (e) { return sien(e) && auDebit(e) !== (sens > 0); }]);
    });
    x.attention((d.aVoir || []).concat((d.ecartees || []).map(function (k) { return "Non retenue, à vérifier : " + (k.f.libelle || "facture " + k.f.compte) + ", facturée sur un seul jour ; elle donnerait " + eu(k.r.ht) + " HT."; })));
    return finit(x, c, liens, ["PCG, compte 408 : factures non parvenues ; 44586 : TVA sur factures non parvenues."]);
  };

  // ==================== Écritures courantes ====================
  R["abo-mensuel"] = function (d, c) {
    var ttc = d.principal + d.secondaire + d.tva, produit = d.sens === "produit";
    var x = classeur(c, { titre: "Abonnement mensuel", onglet: "Abonnement mensuel", fichier: ["Abonnement mensuel", d.tiers], infos: [["Tiers", d.tiers], ["Nature", produit ? "Produit" : "Charge"], ["Première date", dt(d.date)]],
      question: "Quelle écriture passer chaque mois pour cet abonnement, et quel total sur la période ?", reponse: "total", reponseNom: "total TTC de la période" });
    x.donnee("principal", "Montant principal HT", d.principal, "eur", "Bail, contrat ou facture").donnee("secondaire", "Montant secondaire HT", d.secondaire, "eur", "Charges ou complément, si le contrat en prévoit");
    if (d.taux) x.donnee("taux", "Taux de TVA", d.taux, "pct", "Facture du mois"); else x.donnee("tva", "TVA", d.tva, "eur", "Facture du mois");
    x.donnee("nb", "Nombre de mois", d.nb, "nb", "Période à générer");
    if (d.taux) x.etape("Quelle TVA chaque mois ?", "La TVA se calcule sur le montant HT du mois, charges comprises.", "tva").calcul("tva", "TVA du mois", "ROUND(({principal}+{secondaire})*{taux},2)", d.tva);
    x.etape("Combien le tiers " + (produit ? "doit-il" : "facture-t-il") + " chaque mois ?", "Le compte du tiers porte le TTC : c'est ce qui sera " + (produit ? "encaissé" : "payé") + ".", "ttc").calcul("ttc", "Montant TTC du mois", "{principal}+{secondaire}+{tva}", ttc)
      .etape("Dans quel sens enregistrer ?", produit ? "Un produit s'inscrit au crédit ; le client doit le TTC, au débit." : "Une charge s'inscrit au débit ; la dette envers le fournisseur, au crédit.", produit ? "Tiers au débit" : "Tiers au crédit")
      .texte(produit ? "Débit : tiers, TTC. Crédit : produits HT et TVA collectée." : "Débit : charges HT et TVA déductible. Crédit : tiers, TTC.")
      .etape("Quel total sur la période ?", "La même écriture se répète chaque mois, à la date du mois.", "total").resultat("total", "Total TTC de la période", "{ttc}*{nb}", ttc * d.nb)
      .calcul("ht", "Dont " + (produit ? "produit" : "charge") + " HT", "({principal}+{secondaire})*{nb}", (d.principal + d.secondaire) * d.nb);
    return finit(x, c, [["ttc", ttc, produit ? auDebit : auCredit]].concat(["principal", "secondaire", "tva"].map(function (k) { return [k, d[k], produit ? auCredit : auDebit]; })), []);
  };

  R["rem-gerance"] = function (d, c) {
    var prov = d.provision;
    var x = classeur(c, { titre: "Rémunération de gérance", onglet: "Rémunération gérance", fichier: ["Remuneration gerance", d.gerant], infos: [["Gérant", d.gerant], ["Première date", dt(d.date)]],
      question: "Que coûte à la société la rémunération du gérant, cotisations comprises ?", reponse: "total", reponseNom: "coût total de la période" });
    x.donnee("montant", "Rémunération mensuelle", d.montant, "eur", "Décision des associés").donnee("nb", "Nombre de mois", d.nb, "nb", "Période à générer");
    if (prov) x.donnee("taux", "Cotisations en % de la rémunération", d.taux, "pct", d.tauxCalcule ? "Barème des indépendants " + d.annee + ", pour douze mois de cette rémunération" : "Saisi dans l'outil");
    x.etape("Que verse-t-on au gérant ?", "La rémunération est une charge de la société. Elle est inscrite chaque mois sur le compte du gérant, qui la retire quand il veut.", "remun").calcul("remun", "Rémunération de la période", "{montant}*{nb}", d.montant * d.nb)
      .etape("Quelles cotisations prévoir ?", "Les cotisations du gérant sont appelées plus tard, puis régularisées. " + (d.solde ? "À la clôture, on calcule celles de l'exercice entier, pour les rattacher à la bonne année." : "Les provisionner chaque mois évite de découvrir la charge à la clôture."), prov ? "charges" : "Non provisionnées");
    if (prov) x.calcul("charges", "Cotisations du mois", "ROUND({montant}*{taux},2)", d.charges).calcul("cotis", "Cotisations de la période", "{charges}*{nb}", d.charges * d.nb);
    else x.texte("La provision des cotisations n'est pas demandée dans l'outil : seule la rémunération est enregistrée.");
    if (d.solde) x.donnee("appels", "Appels Urssaf déjà en charges", d.solde.appels, "eur", "Comptabilité de l'exercice, hors régularisation de l'année précédente")
      .etape("Que reste-t-il à provisionner à la clôture ?", "Les appels Urssaf de l'exercice sont déjà en charges. Provisionner toutes les cotisations les compterait deux fois : on ne passe que la différence.", "solde")
      .calcul("solde", d.solde.reste < 0 ? "Trop appelé, à retirer des charges" : "Reste à provisionner", "{cotis}-{appels}", d.solde.reste, "eur", d.solde.reste < 0 ? "{cotis} − {appels}. Négatif : l'écriture est inversée" : "{cotis} − {appels}", true);
    x.etape("Quel est le coût pour la société ?", "Le coût réel est la rémunération plus les cotisations.", "total").resultat("total", "Coût total de la période", prov ? "{remun}+{cotis}" : "{remun}", (d.montant + (prov ? d.charges : 0)) * d.nb);
    var social = function (e) { return / - (Charges sociales gérance|Solde charges sociales) \S+$/.test(e.libelle); };
    return finit(x, c, [["montant", d.montant, function (e) { return !social(e); }]].concat(d.solde ? [["solde", d.solde.reste, social]] : prov ? [["charges", d.charges, social]] : []), []);
  };

  // ==================== TVA ====================
  R["tva-annee"] = function (d, c) {
    var N = d.comptes.length, P = N > 1 && d.detail, J = (P ? d.detail : d.journaux).map(function (j) { return clone(j, { retenu: (P ? j.retenu : d.retenus.indexOf(j.nom) >= 0) ? "Oui" : "Non", net: d.collectee ? j.credit - j.debit : j.debit - j.credit }); }), a = d.collectee ? "credit" : "debit", b = d.collectee ? "debit" : "credit";
    var x = classeur(c, { titre: d.nomTva + " de l'année", onglet: "TVA de l'année", fichier: [d.nomTva + " annee", d.dossier], dossier: d.dossier, infos: [["Période", d.periode], ["Lignes retenues", String(d.nb)]],
      question: "Quel montant de " + d.nomTva + " l'année a-t-elle réellement produit, sans les écritures de déclaration ?", reponse: "euro", reponseNom: "à l'euro, comme sur la déclaration" });
    x.tableau({ cle: "j", titre: P ? "Total par journal et par compte" : "Total du compte, journal par journal", colonnes: [{ cle: "nom", nom: "Journal" }].concat(P ? [{ cle: "compte", nom: "Compte" }] : [], [{ cle: "retenu", nom: "Retenu ?", choix: true }, { cle: "lignes", nom: "Lignes", format: "nb" }, { cle: "debit", nom: "Débit", format: "eur" }, { cle: "credit", nom: "Crédit", format: "eur" }]), lignes: J });
    x.etape("Quels journaux garder ?", "Les déclarations de TVA soldent le compte chaque mois. Il faut les écarter, sinon le compte paraît vide. On garde les achats, les ventes et les autres journaux d'activité.", d.retenus.length + " sur " + d.journaux.length)
      .texte("Changez « Oui » ou « Non » dans la partie 30 pour retenir ou écarter " + (P ? "une ligne." : "un journal."), true);
    if (P) x.etape("Quels comptes garder ?", d.collectee ? "Chaque compte de TVA collectée collé est retenu, sauf s'il a été décoché." : d.immoRetenue ? d.immoRetenue.texte : "La TVA sur les immobilisations (44562) se suit à part : la mêler aux biens et services gonflerait le total.", d.comptesRetenus.length + " sur " + N);
    x.etape("Quel est le solde des journaux retenus ?", d.collectee ? "La TVA collectée naît au crédit ; les avoirs la diminuent au débit." : "La TVA déductible naît au débit ; les avoirs la diminuent au crédit.", "total")
      .calcul("a", "Total des " + (d.collectee ? "crédits" : "débits") + " retenus", "SUMIF({j.retenu},\"Oui\",{j." + a + "})", d.collectee ? d.totC : d.totD, "eur", "Somme des lignes marquées « Oui »")
      .calcul("b", "− Total des " + (d.collectee ? "débits" : "crédits") + " retenus", "SUMIF({j.retenu},\"Oui\",{j." + b + "})", d.collectee ? d.totD : d.totC, "eur", "Somme des lignes marquées « Oui »")
      .calcul("total", "= " + d.nomTva + " de l'année", "{a}-{b}", d.total)
      .etape("Quel montant comparer aux déclarations ?", "Les déclarations se remplissent en euros entiers.", "euro").resultat("euro", "Montant à l'euro", "ROUND({total},0)", Math.round(d.total / 100) * 100, "eur", "{total}, arrondi à l'euro le plus proche");
    return finit(x, c, [], ["CGI, art. 1724 : arrondi à l'euro le plus proche."]);
  };

  R["tva-avantages-nature"] = function (d, c) {
    var x = classeur(c, { titre: "TVA sur avantages en nature" + (d.date ? " " + d.date.a : ""), onglet: "TVA avantages nature", fichier: ["TVA avantages nature", d.date ? d.date.a : "", d.dossier], dossier: d.dossier,
      question: "Quelle TVA l'entreprise doit-elle sur la nourriture fournie au personnel ?", reponse: "tva", reponseNom: "TVA à comptabiliser" });
    if (d.ht) {
      x.donnee("montant", "Avantages en nature nourriture, HT", d.montant, "eur", "Bulletins de paie de la période").donnee("part", "Part taxée à 5,5 %", d.part, "pct", "Estimée d'après les achats de l'entreprise").donnee("t1", "Taux réduit", 550, "pct", "Produits alimentaires").donnee("t2", "Taux normal", 2000, "pct", "Autres produits");
      x.etape("Comment répartir le montant entre les deux taux ?", "Les repas mêlent des produits taxés à 5,5 % et à 20 %. On partage le montant selon la part de chacun dans les achats.", "ht55")
        .calcul("ht55", "Part à 5,5 %, HT", "ROUND({montant}*{part},2)", d.p55).calcul("ht20", "Part à 20 %, HT", "{montant}-{ht55}", d.p20)
        .etape("Quelle TVA sur chaque part ?", "La valeur retenue en paie est hors taxes : on applique directement le taux.", "tva")
        .calcul("tva55", "TVA à 5,5 %", "ROUND({ht55}*{t1},2)", d.tva55).calcul("tva20", "TVA à 20 %", "ROUND({ht20}*{t2},2)", d.tva20)
        .resultat("tva", "= TVA à comptabiliser", "{tva55}+{tva20}", d.tva);
      return finit(x, c, [["tva", d.tva]], []);
    }
    x.donnee("montant", "Avantages en nature nourriture, TTC", d.montant, "eur", "Coût réel des repas de la période").donnee("part", "Part taxée à 5,5 %", d.part, "pct", "Estimée d'après les achats de l'entreprise").donnee("t1", "Taux réduit", 550, "pct", "Produits alimentaires").donnee("t2", "Taux normal", 2000, "pct", "Autres produits");
    x.etape("Comment répartir le montant entre les deux taux ?", "Les repas mêlent des produits taxés à 5,5 % et à 20 %. On partage le montant selon la part de chacun dans les achats.", "ttc55")
      .calcul("ttc55", "Part à 5,5 %, TTC", "ROUND({montant}*{part},2)", d.ttc55).calcul("ttc20", "Part à 20 %, TTC", "{montant}-{ttc55}", d.ttc20)
      .etape("Quelle TVA contient chaque part ?", "Le coût réel est TTC. On revient d'abord au HT, puis on applique le taux.", "tva")
      .calcul("ht55", "HT de la part à 5,5 %", "{ttc55}/(1+{t1})", d.ttc55 / 1.055, "eur", "{ttc55} ÷ 1,055").calcul("tva55", "TVA à 5,5 %", "ROUND({ht55}*{t1},2)", d.tva55)
      .calcul("ht20", "HT de la part à 20 %", "{ttc20}/(1+{t2})", d.ttc20 / 1.2, "eur", "{ttc20} ÷ 1,20").calcul("tva20", "TVA à 20 %", "ROUND({ht20}*{t2},2)", d.tva20)
      .resultat("tva", "= TVA à comptabiliser", "{tva55}+{tva20}", d.tva);
    return finit(x, c, [["tva", d.tva]], []);
  };

  // Plusieurs biens : une ligne par bien, puis les reversements et les compléments, sans compensation.
  function regularisationBiens(d, c) {
    var an = d.cas === "annuelle", B = d.biens, deux = d.rev.biens.length && d.comp.biens.length, r = d.rev.biens.length || !d.comp.biens.length ? "rev" : "comp", TXT = { rev: ["TVA à reverser", "Reversement, ligne 15 de la CA3", "<0"], comp: ["TVA complémentaire à déduire", "Complément, ligne 21 de la CA3", ">0"] };
    var x = classeur(c, { titre: "Régularisation de TVA : " + d.titre.toLowerCase(), onglet: "Régularisation TVA", fichier: ["Regularisation TVA", d.dE.a, d.dossier], dossier: d.dossier, infos: [["Biens", String(B.length)], [an ? "Année régularisée" : "Événement", an ? String(d.dE.a) : dt(d.dE)]],
      question: "La TVA déduite à l'achat de ces biens doit-elle être en partie rendue, ou complétée ?", reponse: r + "D", reponseNom: d.sansObjet ? "aucune régularisation" : TXT[r][0], conclusion: d.sansObjet || (deux ? "S'y ajoute la TVA complémentaire à déduire : {compD}." : "") });
    x.donnee("cn", an ? "Coefficient définitif de l'année" : "Coefficient après l'événement", d.coefApres, "pct", { cession: d.coefApres ? "Cession taxée : bien réputé affecté à une activité taxée" : "Cession exonérée : plus aucun droit à déduction", cessation: "Plus d'activité ouvrant droit à déduction" }[d.cas] || "Saisi dans l'outil")
      .donnee("aE", an ? "Année régularisée" : "Année de l'événement", d.dE.a, "annee", "Date de l'événement");
    if (an) x.donnee("adm", "Coefficient d'admission", d.admission, "pct", "Part de TVA que la loi permet de déduire pour ces biens");
    x.tableau({ cle: "b", titre: "Biens concernés", totaux: ["tva"], totalNom: "Total", colonnes: [{ cle: "nom", nom: "Bien" }, { cle: "nature", nom: "Nature" }, { cle: "tva", nom: "TVA à l'achat", format: "eur" }, { cle: "coefInit", nom: "Part déduite", format: "pct" }, { cle: "aA", nom: "Année d'achat", format: "annee" }, { cle: "periode", nom: "Période (ans)", format: "nb" }],
      lignes: B.map(function (b) { return clone(b, { nature: b.nature === "immeuble" ? "Immeuble" : "Meuble", aA: b.dA.a }); }) });
    var de = function (k) { return function (l, i) { return k.replace(/@/g, String(i + 1)); }; };
    x.etape("Où en est chaque bien, et combien corriger ?", "La déduction n'est acquise que peu à peu : cinq ans pour un meuble, vingt ans pour un immeuble, chaque année civile commencée comptant en entier. " + (an ? "On ne régularise que si l'écart dépasse 10 points, et seulement après l'année d'acquisition." : "On corrige les années qui restent."), B.length + (B.length > 1 ? " biens" : " bien"))
      .tableau({ cle: "r", colonnes: [{ cle: "nom", nom: "Bien" }, { cle: "ecoulees", nom: an ? "Rang de l'année" : "Années écoulées", format: "nb", formule: de("{aE}-{b.aA.@}+1") }].concat(an ? [] : [{ cle: "restantes", nom: "Années restantes", format: "nb", formule: de("MAX(0,{b.periode.@}-[ecoulees])") }], [{ cle: "ecart", nom: "Écart de coefficient", format: "pct", formule: de("{cn}-{b.coefInit.@}") },
        { cle: "regul", nom: "Régularisation", format: "eur", formule: de(an ? "IF(AND([ecoulees]>1,[ecoulees]<={b.periode.@},ROUND(ABS([ecart])/{adm},6)>10%),ROUND({b.tva.@}*[ecart]/{b.periode.@},2),0)" : "ROUND({b.tva.@}*[ecart]*[restantes]/{b.periode.@},2)") }]),
        lignes: B.map(function (b) { return clone(b, { ecart: d.coefApres - b.coefInit }); }), comment: "régularisation = TVA à l'achat × écart de coefficient" + (an ? " ÷ période" : " × années restantes ÷ période") + ". Négative, elle se reverse." });
    (deux ? ["rev", "comp"] : [r]).forEach(function (k) {
      x.etape(k === "rev" ? "Quel montant reverser ?" : "Quel montant déduire en plus ?", deux ? "Reversements et compléments vont sur deux lignes de la CA3 : ils ne se compensent pas." : "On additionne les biens, puis on arrondit une seule fois à l'euro.", k + "D")
        .calcul(k, "Total des biens", "ABS(SUMIF({r.regul},\"" + TXT[k][2] + "\",{r.regul}))", d[k].total, "eur", "Somme des régularisations " + (k === "rev" ? "négatives" : "positives"))
        .resultat(k + "D", TXT[k][1], "ROUND({" + k + "},0)", d[k].declare, "eur", "Arrondi à l'euro le plus proche");
    });
    return finit(x, c, (deux ? ["rev", "comp"] : [r]).map(function (k) { return [k + "D", d[k].declare, function (e) { return /^Reversement/.test(e.libelle) === (k === "rev"); }]; }), d.refs);
  }

  R["regularisation-tva"] = function (d, c) {
    if (d.plusieurs) return regularisationBiens(d, c);
    var an = d.cas === "annuelle", s = d.sansObjet;
    var x = classeur(c, { titre: "Régularisation de TVA : " + d.titre.toLowerCase(), onglet: "Régularisation TVA", fichier: ["Regularisation TVA", d.dE ? d.dE.a : "", d.dossier], dossier: d.dossier, infos: [["Bien", d.nature === "immeuble" ? "Immeuble" : "Bien meuble"], ["Acquis le", dt(d.dA)], [an ? "Année régularisée" : "Événement", an ? String(d.dE.a) : dt(d.dE)]],
      question: "La TVA déduite à l'achat doit-elle être en partie rendue, ou complétée ?", reponse: "declare", reponseNom: s ? "aucune régularisation" : d.reversement ? "TVA à reverser" : "TVA complémentaire à déduire", conclusion: s || "" });
    x.donnee("base", "Base HT ayant supporté la TVA", d.base, "eur", "Facture d'acquisition").donnee("taux", "Taux de TVA", d.taux, "pct", "Facture d'acquisition").donnee("ci", "Coefficient de déduction initial", d.coefInit, "pct", "Part de la TVA déduite à l'achat")
      .donnee("cn", an ? "Coefficient définitif de l'année" : "Coefficient après l'événement", d.coefApres, "pct", { cession: d.coefApres ? "Cession taxée : bien réputé affecté à une activité taxée" : "Cession exonérée : plus aucun droit à déduction", cessation: "Plus d'activité ouvrant droit à déduction" }[d.cas] || "Saisi dans l'outil")
      .donnee("aA", "Année d'acquisition", d.dA.a, "annee", "Date d'acquisition").donnee("aE", an ? "Année régularisée" : "Année de l'événement", d.dE.a, "annee", "Date de l'événement").donnee("periode", "Période de déduction (ans)", d.periode, "nb", d.nature === "immeuble" ? "Vingt ans pour un immeuble" : "Cinq ans pour un bien meuble");
    if (an) x.donnee("adm", "Coefficient d'admission", d.admission, "pct", "Part de TVA que la loi permet de déduire pour ce bien");
    x.etape("Quelle TVA a été payée et déduite ?", "C'est le point de départ : on ne corrige que ce qui a été déduit au départ.", "deduite").calcul("tva", "TVA ayant grevé le bien", "ROUND({base}*{taux},2)", d.tvaTotale).calcul("deduite", "TVA initialement déduite", "ROUND({tva}*{ci},2)", d.deduite)
      .etape(an ? "L'année est-elle dans la période de déduction ?" : "Combien d'années restent à courir ?", "La déduction n'est acquise que peu à peu, sur " + d.periode + " ans. Chaque année civile commencée compte pour une année entière.", an ? "ecoulees" : "restantes")
      .calcul("ecoulees", an ? "Rang de l'année" : "Années écoulées", "{aE}-{aA}+1", d.ecoulees, "nb", "{aE} − {aA} + 1, l'année d'acquisition comprise");
    if (!an) x.calcul("restantes", "Années restant à courir", "MAX(0,{periode}-{ecoulees})", d.restantes, "nb");
    x.etape("De combien le droit à déduction a-t-il changé ?", an ? "On ne régularise que si l'écart dépasse 10 points, et seulement après l'année d'acquisition." : "C'est l'écart entre le nouveau coefficient et celui de l'achat. Négatif, il oblige à rendre de la TVA.", "ecart").calcul("ecart", "Écart de coefficient", "{cn}-{ci}", d.coefApres - d.coefInit, "pct");
    if (an) x.calcul("points", "Écart mesuré pour le seuil de 10 points", "ABS({ecart})/{adm}", Math.abs(d.coefApres - d.coefInit) * 10000 / d.admission, "pct", "{ecart}, hors coefficient d'admission");
    x.etape("Quel montant corriger ?", an ? "Chaque année vaut une fraction de la TVA d'origine : un " + d.fraction + "." : "Chaque année restante vaut une fraction de la TVA d'origine : un " + d.fraction + ".", "declare")
      .calcul("regul", "Régularisation calculée", an ? "IF(AND({ecoulees}>1,{ecoulees}<={periode},ROUND({points},6)>10%),ROUND({tva}*{ecart}/{periode},2),0)" : "ROUND({tva}*{ecart}*{restantes}/{periode},2)", s ? 0 : d.regul, "eur",
        an ? "{tva} × {ecart} ÷ {periode} ; zéro la première année, après la période, ou si l'écart ne dépasse pas 10 points" : null)
      .resultat("declare", s ? "Montant à déclarer" : d.reversement ? "Reversement, ligne 15 de la CA3" : "Complément, ligne 21 de la CA3", "ROUND(ABS({regul}),0)", s ? 0 : d.declare, "eur", "{regul}, sans son signe, arrondi à l'euro le plus proche");
    return finit(x, c, [["declare", d.declare]], d.refs);
  };

  // ==================== Véhicules ====================
  R["avantage-nature"] = function (d, c) {
    var loc = d.plafond !== null;
    var x = classeur(c, { titre: "Avantage en nature véhicule " + d.annee, onglet: "Avantage véhicule", fichier: ["Avantage en nature vehicule", d.annee, d.immat || d.beneficiaire, d.dossier], dossier: d.dossier, infos: [["Bénéficiaire", d.beneficiaire], ["Véhicule", [d.vehicule, d.immat].filter(Boolean).join(", ")], ["Mise à disposition", d.ancien ? "Avant le 1er février 2025" : "Depuis le 1er février 2025"]],
      question: "Quelle valeur ajouter au salaire pour l'usage privé du véhicule fourni par l'entreprise ?", reponse: "montant", reponseNom: "avantage en nature " + d.annee });
    x.donnee("base", d.nomBase, d.base, "eur", d.achat ? "Facture d'achat, TTC" : "Contrat de location, assurance et entretien, TTC").donnee("taux", "Taux du forfait", d.taux * 100, "pct", (d.achat ? "Véhicule acheté, " + (d.recent ? "cinq ans au plus" : "plus de cinq ans") : "Véhicule loué") + (d.electrique ? "" : d.carburant ? ", carburant pris en charge" : ", carburant non pris en charge"));
    if (loc) x.donnee("prixLoueur", "Prix d'achat TTC par le loueur", d.prixLoueur, "eur", "Contrat ou attestation du loueur").donnee("tauxAchat", "Taux du forfait d'un véhicule acheté", d.tauxAchat * 100, "pct", "Même véhicule, s'il avait été acheté");
    if (d.abattu) x.donnee("abat", "Abattement véhicule électrique", d.abatTaux * 100, "pct", d.ancien ? "Véhicule 100 % électrique" : "100 % électrique, éco-score atteint").donnee("abatMax", "Plafond de l'abattement", d.abatPlafond, "eur", "Montant de l'année");
    x.donnee("mois", "Mois de mise à disposition", d.mois, "nb", "Dates de remise et de retour du véhicule");
    if (d.redevance) x.donnee("redevance", "Redevance payée par le salarié, par mois", d.redevance, "eur", "Bulletins de paie ou versements du salarié");
    x.etape("Que vaut l'usage privé pour une année entière ?", "Suivre chaque trajet serait lourd. La règle permet un forfait : un pourcentage du coût du véhicule.", "forfait").calcul("forfait", "Forfait annuel", "ROUND({base}*{taux},2)", d.forfait);
    if (loc) x.calcul("plafond", "Forfait si le véhicule avait été acheté", "ROUND({prixLoueur}*{tauxAchat},2)", d.plafond).calcul("brut", "Avantage annuel retenu", "MIN({forfait},{plafond})", d.brut, "eur", "Le plus petit des deux : louer ne doit pas coûter plus cher au salarié qu'un achat");
    else x.calcul("brut", "Avantage annuel", "{forfait}", d.brut);
    x.etape("Un abattement s'applique-t-il ?", "Un véhicule 100 % électrique bénéficie d'un abattement, limité à un montant par an.", d.abattu ? "abattement" : "Non");
    if (d.abattu) x.calcul("abattement", "− Abattement", "MIN(ROUND({brut}*{abat},2),{abatMax})", d.abattement, "eur", "{brut} × {abat}, dans la limite du plafond de l'année ({abatMax})").calcul("annuel", "= Avantage annuel après abattement", "{brut}-{abattement}", d.annuel);
    else x.texte("Aucun abattement : l'avantage annuel est repris tel quel.").calcul("annuel", "Avantage annuel après abattement", "{brut}", d.annuel);
    x.etape("Combien pour la durée réelle ?", "Le forfait vaut pour douze mois. On le ramène au nombre de mois où le véhicule était disponible.", d.redevance ? "avant" : "montant");
    if (d.redevance) x.calcul("avant", "Avantage de l'année, avant redevance", "ROUND({annuel}*{mois}/12,2)", d.avant)
      .etape("Le salarié participe-t-il ?", "La redevance qu'il paie se déduit de l'avantage. Si elle le dépasse, il n'y a plus d'avantage.", "montant")
      .calcul("deduite", "− Redevance du salarié", "MIN({avant},{redevance}*{mois})", d.deduite, "eur", "{redevance} × {mois} mois, dans la limite de l'avantage")
      .resultat("montant", "Avantage en nature " + d.annee, "{avant}-{deduite}", d.montant).calcul("parMois", "Soit par mois", "ROUND({montant}/{mois},2)", d.parMois);
    else x.resultat("montant", "Avantage en nature " + d.annee, "ROUND({annuel}*{mois}/12,2)", d.montant);
    return finit(x, c, [["montant", d.montant]], ["Arrêté du 25 février 2025 relatif à l'évaluation des avantages en nature ; règles antérieures maintenues pour les véhicules mis à disposition avant le 1er février 2025."]);
  };

  R["plafond-vehicule"] = function (d, c) {
    var e = d.ligne, L = d.lignes, i = L.indexOf(e), zero = { annuite: 0, nonDed: 0, prive: 0, reint: 0, deduit: 0 };
    var x = classeur(c, { titre: "Plafond véhicule de tourisme " + d.exercice, onglet: "Plafond véhicule", fichier: ["Plafond vehicule", d.exercice, d.vehicule, d.dossier], dossier: d.dossier, infos: [["Véhicule", d.vehicule], ["Détention", d.achat ? "Achat" : "Location ou crédit-bail"], [d.achat ? "Acquis le" : "Loué depuis le", d.acq]].concat(d.is ? [["Société à l'IS, exercice clos en", d.cloture]] : []),
      question: "Quelle part du coût du véhicule n'est pas déductible en " + d.exercice + " ?", reponse: "reint", reponseNom: d.is ? "à réintégrer au résultat fiscal" : "à réintégrer, ligne 36 de la 2035" });
    x.donnee("prix", "Prix TTC du véhicule", d.prix, "eur", d.achat ? "Facture d'achat" : "Prix d'achat du bailleur").donnee("plafond", "Plafond de déduction", d.plafond === null ? d.prix : d.plafond, "eur", d.plafond === null ? "Pas de plafond : véhicule d'avant le 2 juin 2004" : "Barème selon le CO₂ (" + d.co2 + " g/km) et l'année : " + d.regle)
      .donnee("duree", "Durée d'amortissement (ans)", d.duree || 5, "nb", d.achat ? "Plan d'amortissement" : "Celle du bailleur");
    if (!d.is) x.donnee("pro", "Usage professionnel", d.pro, "pct", "Relevé des kilomètres");   // société à l'IS : pas de part privée
    if (!d.achat) x.donnee("loyers", "Loyers de l'exercice", e.annuite, "eur", "Factures du bailleur").donnee("jours", "Jours de location dans l'exercice, sur 360", e.jours, "nb", "Dates du contrat, mois de 30 jours");
    x.etape("Quelle fraction du prix dépasse le plafond ?", "La loi limite la déduction des véhicules de tourisme selon leur pollution. La part du prix au-delà du plafond n'est jamais déductible.", "excedent").calcul("excedent", "Prix au-delà du plafond", "MAX(0,{prix}-{plafond})", d.excedent);
    if (d.achat) {
      x.etape("Que devient chaque annuité d'amortissement ?", d.is ? "On amortit le prix entier. De chaque annuité, on retire la part au-delà du plafond. L'usage privé du dirigeant s'évalue à part, en avantage en nature." : "On amortit le prix entier. De chaque annuité, on retire d'abord la part au-delà du plafond, puis la part d'usage privé sur ce qui reste.", "a.reint.total")
        .tableau({ cle: "a", totaux: d.is ? ["annuite", "nonDed", "reint"] : ["annuite", "nonDed", "prive", "reint"],totalNom: "Total", colonnes: [{ cle: "nom", nom: "Année" }, { cle: "jours", nom: "Jours, sur 360", format: "nb" },
          { cle: "annuite", nom: "Annuité", format: "eur", formule: function (l, k) { var r = "{prix}" + (k ? "-SUM({a.annuite.1}:{a.annuite." + k + "})" : ""); return l.solde ? r : "MIN(" + r + ",ROUND({prix}*[jours]/(360*{duree}),2))"; } },
          { cle: "nonDed", nom: "Au-delà du plafond", format: "eur", formule: "ROUND([annuite]*{excedent}/{prix},2)" }].concat(d.is ? [] : [{ cle: "prive", nom: "Part privée", format: "eur", formule: "ROUND(([annuite]-[nonDed])*(1-{pro}),2)" }],
          [{ cle: "reint", nom: "À réintégrer", format: "eur", formule: d.is ? "[nonDed]" : "[nonDed]+[prive]" }, { cle: "deduit", nom: "Déduit", format: "eur", formule: "[annuite]-[reint]" }]),
          lignes: L.map(function (l, k) { var th = Math.round(d.prix * l.jours / (360 * d.duree)), reste = d.prix - somme(L.slice(0, k), "annuite"); return clone(l, { nom: String(l.annee) + (l === e ? ", exercice étudié" : ""), solde: l.annuite === reste && l.annuite > th }); }),
          comment: "annuité = {prix} × jours ÷ (360 × {duree}) ; au-delà du plafond = annuité × {excedent} ÷ {prix}" + (d.is ? "." : " ; part privée = reste × (1 − {pro}).") });
      var w = e || zero;
      x.etape("Que reste-t-il pour l'exercice " + d.exercice + " ?", "On lit la ligne de l'exercice : ce qui est à réintégrer s'ajoute au résultat fiscal.", "reint")
        .calcul("annuite", "Amortissement de l'exercice", e ? "{a.annuite." + (i + 1) + "}" : "0", w.annuite, "eur", "Tableau ci-dessus").resultat("reint", "À réintégrer", e ? "{a.reint." + (i + 1) + "}" : "0", w.reint, "eur", d.is ? "Part au-delà du plafond, à porter au tableau 2058-A (2033-B au régime simplifié)" : "Part au-delà du plafond + part privée")
        .calcul("deduit", "Charge réellement déduite", "{annuite}-{reint}", w.deduit);
      if (d.pv) {
        var p = d.pv;
        x.etape("Quel résultat de cession ?", "La plus-value se calcule avec tous les amortissements, même la part non déduite" + (d.is ? "." : ", puis se réduit à la part professionnelle."), "imposable")
          .calcul("cumul", "Amortissements jusqu'à la cession", "{a.annuite.total}", p.cumul, "eur", "Total du tableau").calcul("vnc", "Valeur nette", "{prix}-{cumul}", p.vnc)
          .donnee("prixCession", "Prix de cession, le " + p.date, p.prix, "eur", "Acte ou facture de cession").calcul("brute", "Résultat de cession", "{prixCession}-{vnc}", p.brute).resultat("imposable", "Résultat de cession imposable", d.is ? "{brute}" : "ROUND({brute}*{pro},2)", p.imposable);
        if (p.lt) x.calcul("ct", "Dont court terme", "MIN({imposable},ROUND({cumul}*{pro},2))", p.ct, "eur", "Dans la limite des amortissements professionnels").calcul("lt", "Dont long terme", "{imposable}-{ct}", p.lt);
      }
    } else {
      x.etape("Quelle part des loyers dépasse le plafond ?", "Le loyer rembourse l'amortissement du bailleur. La part qui correspond au prix au-delà du plafond n'est pas déductible.", "nonDed");
      if (e.estime) x.calcul("nonDed", "Part non déductible des loyers", "MIN({loyers},ROUND({excedent}*{jours}/(360*{duree}),2))", e.nonDed, "eur", "{excedent} ÷ {duree} × {jours} ÷ 360, dans la limite des loyers");
      else x.donnee("nonDed", "Part non déductible des loyers", e.nonDed, "eur", "Indiquée par le bailleur : ce montant prévaut sur une estimation");
      if (d.is) x.etape("Combien réintégrer ?", "Une société à l'IS n'a pas de part privée : l'usage privé du dirigeant s'évalue à part, en avantage en nature.", "reint").resultat("reint", "À réintégrer", "{nonDed}", e.reint).calcul("deduit", "Loyers réellement déduits", "{loyers}-{reint}", e.deduit);
      else x.etape("Et l'usage privé ?", "La part privée se calcule sur ce qui reste, après la part au-delà du plafond.", "prive").calcul("prive", "Part privée", "ROUND(({loyers}-{nonDed})*(1-{pro}),2)", e.prive, "eur", "({loyers} − {nonDed}) × (1 − {pro})")
        .etape("Combien réintégrer ?", "Les deux parts non déductibles s'ajoutent au résultat fiscal.", "reint").resultat("reint", "À réintégrer", "{nonDed}+{prive}", e.reint).calcul("deduit", "Loyers réellement déduits", "{loyers}-{reint}", e.deduit);
    }
    return finit(x, c, d.achat && e ? [["annuite", e.annuite]] : [], ["CGI, art. 39, 4 : plafond de déduction des véhicules de tourisme.", "BOI-BIC-AMT-20-40-50 : calcul pour les véhicules achetés et loués."]);
  };

  // ==================== Recouvrement ====================
  R["penalites-retard"] = function (d, c) {
    var T = d.r.tranches, bce = d.base === "bce", fixe = d.base === "fixe";
    var x = classeur(c, { titre: "Pénalités de retard", onglet: "Pénalités de retard", fichier: ["Penalites de retard", d.debiteur, d.dossier], dossier: d.dossier, infos: [["Client débiteur", d.debiteur], ["Échéance", dt(d.echeance)], ["Calcul arrêté au", dt(d.fin)]],
      question: "Combien réclamer au client pour son retard de paiement ?", reponse: "du", reponseNom: "somme due au titre du retard", conclusion: "Cette somme s'ajoute à la créance elle-même. Elle n'est pas soumise à la TVA." });
    x.donnee("montant", "Montant en litige", d.montant, "eur", "Facture impayée").donnee("echeance", "Date d'échéance", d.echeance, "date", "Facture").donnee("fin", "Calcul arrêté au", d.fin, "date", "Date de la réclamation");
    if (bce) x.donnee("majoration", "Majoration du taux de la BCE", 1000, "pct", "Code de commerce, art. L. 441-10 : 10 points, faute de taux prévu");
    else if (fixe) x.donnee("fixe", "Taux annuel prévu", d.tauxFixe, "pct", "Contrat ou conditions de vente ; trois fois le taux légal au moins");
    else x.donnee("multiple", "Multiple du taux légal", d.multiple / 100, "dec", d.client === "pro" ? "Conditions de vente ; trois fois au moins entre professionnels" : "Client particulier");
    if (d.avecIndemnite) x.donnee("factures", "Nombre de factures en retard", d.factures, "nb", "Factures impayées").donnee("forfait", "Indemnité par facture", Math.round(d.indemnite / d.factures), "eur", "Code de commerce, art. D. 441-5");
    x.etape("Combien de jours de retard ?", "Les intérêts courent du lendemain de l'échéance au jour du calcul.", "jours").calcul("jours", "Jours de retard", "{fin}-{echeance}", d.r.jours, "nb")
      .etape("Quel taux pour chaque semestre ?", bce ? "Aucun taux n'est prévu : la loi retient le taux de refinancement de la Banque centrale européenne, majoré de 10 points. Celui du 1er janvier vaut pour le premier semestre, celui du 1er juillet pour le second." : fixe ? "Le contrat fixe un taux unique. On découpe tout de même le retard par semestre, pour le comparer à trois fois le taux légal, le minimum permis." : "Le taux légal change tous les six mois. On découpe donc le retard par semestre, chacun à son taux.", T.length + (T.length > 1 ? " semestres" : " semestre"))
      .etape("Quels intérêts en résultent ?", "Montant × taux × jours ÷ 365, semestre par semestre.", "interets")
      .tableau({ cle: "s", totaux: ["jours", "interets"], totalNom: "Total", colonnes: [{ cle: "nom", nom: "Semestre" }, { cle: "debut", nom: "Du", format: "date" }, { cle: "fin", nom: "Au", format: "date" }, { cle: "jours", nom: "Jours", format: "nb", formule: "[fin]-[debut]+1" },
        { cle: "legal", nom: bce ? "Taux BCE" : "Taux légal", format: "pct" }, { cle: "applique", nom: "Taux appliqué", format: "pct", formule: bce ? "[legal]+{majoration}" : fixe ? "{fixe}" : "[legal]*{multiple}" }, { cle: "interets", nom: "Intérêts", format: "eur", formule: "ROUND({montant}*[applique]*[jours]/365,2)" }],
        lignes: T.map(function (t) { return clone(t, { nom: (t.debut.m < 7 ? "1er" : "2e") + " semestre " + t.debut.a }); }), comment: "taux appliqué = " + (bce ? "taux BCE + {majoration}" : fixe ? "{fixe}" : "taux légal × {multiple}") + " ; intérêts = {montant} × taux appliqué × jours ÷ 365." })
      .calcul("interets", "Intérêts de retard", "{s.interets.total}", d.r.interets, "eur", "Somme des semestres")
      .etape("Une indemnité s'ajoute-t-elle ?", "Entre professionnels, chaque facture en retard ouvre droit à 40 € pour frais de recouvrement, sans avoir à les justifier.", d.avecIndemnite ? "indemnite" : "Non");
    if (d.avecIndemnite) x.calcul("indemnite", "+ Indemnité forfaitaire", "{factures}*{forfait}", d.indemnite); else x.texte("Pas d'indemnité forfaitaire retenue dans l'outil.");
    x.etape("Combien réclamer ?", "On ajoute les intérêts et l'indemnité.", "du").resultat("du", "= Total dû au titre du retard", d.avecIndemnite ? "{interets}+{indemnite}" : "{interets}", d.du);
    return finit(x, c, [["du", d.du]], ["Code de commerce, art. L. 441-10 et D. 441-5 : pénalités de retard et indemnité forfaitaire entre professionnels.", bce ? "Taux des opérations principales de refinancement de la Banque centrale européenne (ecb.europa.eu), " + d.verifieLe + "." : "Taux d'intérêt légal, fixé par arrêté chaque semestre (service-public.gouv.fr), " + d.verifieLe + "."]);
  };

  // ==================== Impôts et taxes ====================
  R["tvs"] = function (d, c) {
    var T = racine.MoteurTVS, L = d.liste, tr = [], po = [], sal = [], noms = { wltp: "WLTP", nedc: "NEDC", pa: "Puissance fiscale" };
    var nom = function (p) { return [p.champs.immat, [p.champs.marque, p.champs.modele].filter(Boolean).join(" ")].filter(Boolean).join(", ") || "Sans immatriculation"; };
    var V = L.map(function (p, i) {
      var r = p.r, ex = !!r.exoneration;
      (r.co2.electrique ? [] : r.co2.tranches).forEach(function (t) { tr.push({ nom: nom(p), no: i + 1, de: t.de, a: isFinite(t.a) ? String(t.a) : "et plus", taux: t.taux, q: t.quantite, montant: t.montant, haut: t.a, i: i }); });
      r.polluants.periodes.forEach(function (t) { po.push({ nom: nom(p), no: i + 1, du: t.du, tarif: t.tarif, jours: t.jours, produit: t.tarif * t.jours }); });
      if (r.salarie) sal.push(i + 1);
      return { nom: nom(p), bareme: noms[r.methode.cle] || "", em: r.co2.retenu || 0, unite: r.co2.unite, jours: r.jours, coef: ex ? 0 : (r.salarie ? r.coefficient : 100) * 100, sort: ex ? "Exonéré" : r.salarie ? "Salarié remboursé" : "Taxé",
        tarif: r.co2.electrique ? 0 : r.co2.tarif, taxeCO2: r.taxeCO2, prod: somme(r.polluants.periodes.map(function (t) { return { x: t.tarif * t.jours }; }), "x"), taxePol: r.taxePolluants };
    });
    var x = classeur(c, { titre: "Taxes sur les véhicules de tourisme " + d.annee, onglet: "Taxes véhicules", fichier: ["Taxes vehicules", d.annee, d.dossier], dossier: d.dossier, infos: [["Année d'affectation", String(d.annee)], ["Déclaration", d.decl]],
      question: "Quelles taxes l'entreprise doit-elle pour les voitures utilisées en " + d.annee + " ?", reponse: "total", reponseNom: "taxes à payer" });
    x.donnee("an", "Nombre de jours de l'année", L[0].r.joursAnnee, "nb", "Année civile " + d.annee)
      .tableau({ cle: "v", titre: "Véhicules", colonnes: [{ cle: "nom", nom: "Véhicule" }, { cle: "bareme", nom: "Barème CO₂" }, { cle: "em", nom: "g/km ou CV", format: "nb", fixe: true }, { cle: "jours", nom: "Jours d'affectation", format: "nb" }, { cle: "coef", nom: "Part taxée", format: "pct" }, { cle: "sort", nom: "Situation" }], lignes: V,
        comment: "les émissions choisissent les tranches du barème : pour les changer, repartez de l'outil. Part taxée : 100 % pour un véhicule de l'entreprise, un pourcentage selon les kilomètres remboursés pour celui d'un salarié, 0 % pour un véhicule exonéré." });
    x.etape("Quel tarif annuel de CO₂ pour chaque voiture ?", "La première taxe vise le CO₂. Chaque tranche du barème a son prix : on additionne les tranches, comme pour l'impôt sur le revenu.", tr.length ? "tr.montant.total" : "Aucun : électrique ou hydrogène");
    if (tr.length) x.tableau({ cle: "tr", totaux: ["montant"], totalNom: "Total des tarifs annuels", colonnes: [{ cle: "nom", nom: "Véhicule" }, { cle: "no", nom: "N° véhicule", format: "nb", fixe: true }, { cle: "de", nom: "Tranche, de", format: "nb", fixe: true }, { cle: "a", nom: "à" }, { cle: "taux", nom: "Tarif par g ou CV", format: "euros", fixe: true },
        { cle: "q", nom: "Unités dans la tranche", format: "nb", formule: function (t) { return (isFinite(t.haut) ? "MIN({v.em." + t.no + "}," + t.haut + ")" : "{v.em." + t.no + "}") + "-" + (t.de - 1); } }, { cle: "montant", nom: "Tarif", format: "euros", formule: "[q]*[taux]" }], lignes: tr, comment: "tarif = unités dans la tranche × tarif de la tranche." });
    x.etape("Quel tarif pour les polluants ?", "La seconde taxe est un forfait par voiture, selon l'énergie et la norme Euro. En 2026, il change au 1er mars : chaque période se compte à part.", po.length + (po.length > 1 ? " périodes" : " période"))
      .tableau({ cle: "po", colonnes: [{ cle: "nom", nom: "Véhicule" }, { cle: "no", nom: "N° véhicule", format: "nb", fixe: true }, { cle: "du", nom: "À compter du", format: "date", fixe: true }, { cle: "tarif", nom: "Tarif annuel", format: "euros" }, { cle: "jours", nom: "Jours", format: "nb" }, { cle: "produit", nom: "Tarif × jours", format: "nb", formule: "[tarif]*[jours]" }], lignes: po, comment: "tarif × jours sert à l'étape suivante, où il est divisé par le nombre de jours de l'année." })
      .etape("Combien pour la durée réelle d'utilisation ?", "Le tarif vaut pour une année entière. On le ramène aux jours d'affectation, puis à la part taxée. Chaque taxe s'arrondit à l'euro.", "t.taxeCO2.total")
      .tableau({ cle: "t", totaux: ["taxeCO2", "taxePol"], totalNom: "Total du parc", colonnes: [{ cle: "nom", nom: "Véhicule" }, { cle: "tarif", nom: "Tarif CO₂ annuel", format: "euros", formule: function (l, i) { return tr.length ? "SUMIF({tr.no}," + (i + 1) + ",{tr.montant})" : "0"; } },
        { cle: "taxeCO2", nom: "Taxe CO₂", format: "eur", formule: function (l, i) { return "ROUND([tarif]*{v.jours." + (i + 1) + "}*{v.coef." + (i + 1) + "}/{an},0)"; } }, { cle: "prod", nom: "Polluants, tarif × jours", format: "nb", formule: function (l, i) { return "SUMIF({po.no}," + (i + 1) + ",{po.produit})"; } },
        { cle: "taxePol", nom: "Taxe polluants", format: "eur", formule: function (l, i) { return "ROUND([prod]*{v.coef." + (i + 1) + "}/{an},0)"; } }], lignes: V, comment: "taxe CO₂ = tarif annuel × jours × part taxée ÷ {an} ; taxe polluants = tarif × jours × part taxée ÷ {an}." });
    if (sal.length) x.etape("Un abattement s'applique-t-il ?", "Pour les voitures personnelles des salariés remboursées par l'entreprise, 15 000 € sont retirés du total des deux taxes.", "abat")
      .calcul("sal", "Taxes des véhicules de salariés", sal.map(function (i) { return "{t.taxeCO2." + i + "}+{t.taxePol." + i + "}"; }).join("+"), d.t.salaries, "eur", "Somme des lignes des salariés dans le tableau précédent").calcul("abat", "− Abattement", "MIN({sal},15000)", d.t.abattement, "eur", "{sal}, dans la limite de 15 000 €");
    x.etape("Combien déclarer ?", "Les deux taxes se déclarent ensemble, en janvier de l'année suivante.", "total")
      .resultat("total", "= Total à payer", "{t.taxeCO2.total}+{t.taxePol.total}" + (sal.length ? "-{abat}" : ""), d.t.total, "eur", "Taxe CO₂ + taxe polluants" + (sal.length ? " − abattement" : ""));
    // L'abattement réduit d'abord la taxe CO₂, puis la taxe polluants (tvs-moteur.js, parc).
    var surCO2 = sal.length ? "MIN({abat}," + sal.map(function (i) { return "{t.taxeCO2." + i + "}"; }).join("+") + ")" : "", debute = function (t) { return function (e) { return auDebit(e) && e.libelle.indexOf(t) === 0; }; };
    return finit(x, c, [["total", d.t.total, auCredit], ["{t.taxeCO2.total}" + (surCO2 ? "-" + surCO2 : ""), d.t.co2Declare, debute("Taxe CO2")], ["{t.taxePol.total}" + (surCO2 ? "-({abat}-" + surCO2 + ")" : ""), d.t.polluantsDeclare, debute("Taxe polluants")]], ["CIBS, art. L. 421-93 et suivants : taxes sur l'affectation des véhicules de tourisme.", "BOI-AIS-MOB-10-30-20 : barèmes du CO₂, tarifs des polluants et abattement."]);
  };

  R["medecins-secteur1"] = function (d, c) {
    var D = {}, g = d.g3, S = d.seuils, F = d.forfaits;
    d.deductions.forEach(function (y) { D[y.cas] = y; });
    var x = classeur(c, { titre: "Médecin du secteur 1, déductions " + d.annee, onglet: "Médecin secteur 1", fichier: ["Deductions medecin secteur 1", d.annee, d.dossier], dossier: d.dossier, infos: [["Catégorie", d.categorie]],
      question: "Quelles déductions propres au secteur 1 porter sur la déclaration 2035 de " + d.annee + " ?", reponse: "declare", reponseNom: "à porter ligne 43 de la 2035" });
    x.donnee("recettes", "Recettes brutes, dépassements compris", d.recettes, "eur", "Comptabilité de l'année").donnee("conv", "Dont honoraires conventionnels", d.conv, "eur", "Relevé annuel de l'assurance maladie").donnee("permanence", "Dont permanence des soins exonérée", d.permanence, "eur", "Relevé annuel de l'assurance maladie");
    if (d.quotePart) x.donnee("qp", "Quote-part dans la société", d.part, "pctFin", "Statuts de la société");
    if (g) {
      if (d.salaires) x.donnee("salaires", "Salaires médicaux", d.salaires, "eur", "Bulletins de paie de l'année");
      x.donnee("jours", "Jours d'activité, sur 360", g.jours, "nb", "Dates de début et de fin d'activité");
      x.tableau({ cle: "b", titre: "Barème du groupe III", colonnes: [{ cle: "nom", nom: "Honoraires de l'année" }, { cle: "de", nom: "Au-delà de", format: "euros", fixe: true }, { cle: "f", nom: "Forfait", format: "euros", fixe: true }], lignes: F.map(function (f, k) { return { nom: "Tranche " + (k + 1) + (k === d.rang ? ", retenue" : ""), de: k ? S[k - 1] : 0, f: f }; }) });
    }
    var q = d.quotePart ? "*{qp}" : "";
    x.etape("Sur quelles bases calculer ?", "Les 2 % portent sur toutes les recettes. Les deux autres déductions ne portent que sur les honoraires conventionnels, hors permanence des soins déjà exonérée.", "base")
      .calcul("rec", "Recettes retenues", "ROUND({recettes}" + q + ",2)", d.rec).calcul("base", "Honoraires conventionnels retenus", "ROUND(({conv}-{permanence})" + q + ",2)", d.base);
    if (D.DF) x.etape("Quels frais couvre l'abattement de 2 % ?", "Il remplace, sans justificatif, les petits frais : représentation, réception, cadeaux, blanchissage, petits déplacements.", "df").calcul("df", "Abattement de 2 % (case DF)", "ROUND({rec}*2%,2)", D.DF.montant);
    if (d.nonRepris) x.etape("Peut-on reprendre l'abattement de 2 % ?", "Des frais inscrits en charges font renoncer à cet abattement : il n'entre pas dans la ligne 43, et un reclassement n'est pas proposé.", "Non")
      .calcul("df", "Abattement de 2 %, non repris, frais en charges", "ROUND({rec}*2%,2)", d.df);
    if (d.aPreciser) x.texte("À préciser : si les frais couverts sont en charges, cet abattement ne peut pas être repris.");
    if (d.choix) {
      var h = d.choix, fr = h.frais.map(function (f, i) { x.donnee("fr" + i, "Frais réels : " + f.nom, f.montant, "eur", (f.compte ? "Compte " + f.compte + ", " : "") + (d.enCharges ? "enregistrés en charges" : d.aPreciser ? "enregistrement à préciser" : "au compte de l'exploitant")); return "{fr" + i + "}"; }).join("+");
      x.etape("Les 2 % sont-ils plus favorables que les frais réels ?", "Les deux modes s'excluent, pour l'année entière et pour tous les frais couverts. On compare l'abattement aux frais saisis.", "ecart")
        .calcul("reel", "Frais réels saisis", d.quotePart ? "ROUND((" + fr + ")*{qp},2)" : fr, h.reel).calcul("ecart", h.nom, h.mieux === "reel" ? "{reel}-{df}" : "{df}-{reel}", h.ecart);
    }
    if (D.DG) {
      x.etape("Quelle déduction complémentaire ?", "Les médecins conventionnés du secteur 1 déduisent 3 % de leurs honoraires conventionnels.", "dg").calcul("dg", "Déduction de 3 % (case DG)", "ROUND({base}*3%,2)", D.DG.montant)
        .etape("Quel forfait du groupe III ?", "Un barème donne un forfait selon les honoraires de l'année. Les salaires médicaux comptent pour choisir la tranche, puis réduisent le forfait.", "dh")
        .calcul("annuelle", "Honoraires ramenés à l'année", "ROUND({base}*360/{jours},2)", g.annuelle).calcul("lecture", "Montant pour lire le barème", d.salaires ? "{annuelle}+{salaires}" : "{annuelle}", g.lecture)
        .calcul("forfait", "Forfait de la tranche", "MAX(" + F.map(function (f, k) { return k ? "IF({lecture}>{b.de." + (k + 1) + "},{b.f." + (k + 1) + "},0)" : "{b.f.1}"; }).join(",") + ")", g.forfait, "eur", "Lu dans le barème de la partie 30")
        .calcul("dh", "Forfait du groupe III (case DH)", "IF({base}=0,0,ROUND({forfait}*{jours}/360" + (d.salaires ? "*{annuelle}/{lecture}" : "") + ",2))", D.DH.montant, "eur", "{forfait} × {jours} ÷ 360" + (d.salaires ? " × {annuelle} ÷ {lecture}" : ""));
    }
    var k = ["DF", "DG", "DH"].filter(function (y) { return D[y]; }).map(function (y) { return "{" + y.toLowerCase() + "}"; });
    x.etape("Quel total déclarer ?", "La 2035 se remplit en euros entiers : chaque case s'arrondit, puis on additionne.", "declare").calcul("total", "Total au centime", k.join("+") || "0", d.total).resultat("declare", "Total de la ligne 43", k.map(function (y) { return "ROUND(" + y + ",0)"; }).join("+") || "0", d.declare, "eur", "Somme des cases, chacune arrondie à l'euro");
    return finit(x, c, [], ["BOI-BAREME-000025 : barème du groupe III.", "Guide fiscal 2035, n° 390, 391 et 560."].concat(d.option2 ? ["BOI-BNC-SECT-40, § 130 et 140 : choix entre l'abattement de 2 % et les frais réels."] : []));
  };

  R["plus-values-is"] = function (d, c) {
    var S = d.S, tout = [], de = {};
    var suite = [["ct", "Court terme"], ["zero", "Long terme, 0 %"], ["t19", "Long terme, 19 %"], ["t15", "Long terme, 15 %"]];
    suite.forEach(function (s) { de[s[0]] = []; S[s[0]].forEach(function (y) { tout.push(clone(y, { sort: s[1] })); de[s[0]].push(tout.length); }); });
    var amorties = tout.filter(function (y) { return y.brut; });
    var add = function (cle, pos) { return de[cle].map(function (i) { return pos ? "MAX(0,{p.pv." + i + "})" : "{p.pv." + i + "}"; }).join("+") || "0"; };
    var x = classeur(c, { titre: "Plus-values de cession, société à l'IS", onglet: "Plus-values IS", fichier: ["Plus-values IS", d.cloture ? d.cloture.a : "", d.dossier], dossier: d.dossier, infos: [["Exercice clos le", d.cloture ? dt(d.cloture) : ""]],
      question: "Quel impôt sur les sociétés les cessions de l'exercice entraînent-elles ?", reponse: "total", reponseNom: d.total < 0 ? "économie d'impôt" : "impôt correspondant aux cessions" });
    x.donnee("taux", "Taux normal de l'IS", d.taux, "pct", "CGI, art. 219").tableau({ cle: "v", titre: "Cessions de l'exercice", colonnes: [{ cle: "nom", nom: "Bien cédé" }, { cle: "nature", nom: "Nature", large: 2 }, { cle: "date", nom: "Date" }, { cle: "prix", nom: "Prix", format: "eur" }, { cle: "vnc", nom: "Valeur fiscale", format: "eur", formule: function (l) { var k = amorties.indexOf(l) + 1; return k ? "{a.brut." + k + "}-{a.amort." + k + "}" : null; } }], lignes: tout });
    if (amorties.length) x.tableau({ cle: "a", titre: "Immobilisations amorties", colonnes: [{ cle: "nom", nom: "Bien cédé", large: 2 }, { cle: "brut", nom: "Valeur brute", format: "eur" }, { cle: "amort", nom: "Amortissements", format: "eur" }, { cle: "cptAmort", nom: "Compte d'amortissement", large: 2 }], lignes: amorties, comment: "valeur nette = valeur brute − amortissements, arrêtés à la date de cession. C'est la valeur fiscale du tableau précédent." });
    if (d.exo) x.donnee("val238", "Valeur des éléments cédés (branche complète)", d.valeur238, "eur", "Acte de cession");
    if (d.mvlt) x.donnee("mvlt", "Moins-values à long terme antérieures", d.mvlt, "eur", "Suivi des dix derniers exercices");
    x.etape("Que gagne ou perd la société sur chaque bien ?", "La plus-value est l'écart entre le prix de vente et la valeur du bien encore inscrite au bilan fiscal.", "p.pv.total")
      .tableau({ cle: "p", totaux: ["pv"], totalNom: "Total", colonnes: [{ cle: "nom", nom: "Bien cédé" }, { cle: "pv", nom: "Plus ou moins-value", format: "eur", formule: function (l, i) { return "{v.prix." + (i + 1) + "}-{v.vnc." + (i + 1) + "}"; } }, { cle: "duree", nom: "Détention" }, { cle: "sort", nom: "Secteur" }, { cle: "regime", nom: "Pourquoi ce secteur", large: 3 }], lignes: tout, comment: "plus-value = prix − valeur fiscale." })
      .etape("Quel régime pour chaque plus-value ?", "À l'IS, presque tout est au court terme, taxé au taux normal. Seuls certains titres, détenus assez longtemps, relèvent du long terme. On regroupe donc par secteur.", suite.filter(function (s) { return S[s[0]].length; }).map(function (s) { return s[1]; }).join(" ; "))
      .etape("Quel impôt au court terme ?", "Plus-values et moins-values se compensent, puis s'ajoutent au résultat taxé au taux normal.", "impotCt").calcul("ct", "Plus ou moins-value nette à court terme", add("ct"), d.ct, "eur", "Somme des lignes « Court terme » du tableau");
    if (d.exo) x.calcul("branche", "Dont plus-values de la branche complète", de.ct.filter(function (i) { return tout[i - 1].nat === "branche"; }).map(function (i) { return "MAX(0,{p.pv." + i + "})"; }).join("+"), d.pvBranche, "eur", "Lignes « Branche complète d'activité »")
      .calcul("fraction", "Part exonérée", "IF({val238}<500000,1,MAX(0,(1000000-{val238})/500000))", d.fraction, "pctFin", "Totale sous 500 000 €, puis (1 000 000 € − {val238}) ÷ 500 000 €").calcul("exo", "− Exonération", "ROUND({branche}*{fraction},2)", d.exo);
    x.calcul("ctI", "Montant imposable ou déductible", d.exo ? "{ct}-{exo}" : "{ct}", d.ctImposable).calcul("impotCt", d.impotCt < 0 ? "Économie d'impôt" : "Impôt à court terme", "ROUND({ctI}*{taux},2)", d.impotCt);
    var t = ["{impotCt}"];
    if (S.zero.length) {
      x.etape("Que coûtent les titres de participation ?", "Leur plus-value est taxée à 0 %. En échange, 12 % du montant brut des gains reste taxé au taux normal.", "impotQp").calcul("net0", "Plus ou moins-value nette", add("zero"), d.net0, "eur", "Somme des lignes « Long terme, 0 % »").calcul("brut0", "Total des seuls gains", add("zero", 1), d.brut0, "eur", "Les moins-values ne réduisent pas cette base")
        .calcul("qp", "Quote-part de frais et charges", "IF({net0}>0,ROUND({brut0}*12%,2),0)", d.qp, "eur", "{brut0} × 12 %, seulement si {net0} est un gain").calcul("impotQp", "Impôt sur la quote-part", "ROUND({qp}*{taux},2)", d.impotQp);
      t.push("{impotQp}");
    }
    if (S.t19.length || S.t15.length || d.mvlt) {
      var m = d.mvlt ? "{mvlt}" : "0";
      x.etape("Que taxer à 19 % et à 15 % ?", "Les pertes d'un secteur réduisent d'abord les gains de l'autre. Puis on impute les moins-values des dix années passées.", "impotLt")
        .calcul("n19", "Net du secteur 19 %", add("t19"), somme(S.t19, "pv"), "eur", "Somme des lignes « Long terme, 19 % »").calcul("n15", "Net du secteur 15 %", add("t15"), somme(S.t15, "pv"), "eur", "Somme des lignes « Long terme, 15 % »")
        .calcul("c19", "Secteur 19 % après compensation", "IF(AND({n19}>0,{n15}<0),MAX(0,{n19}+{n15}),IF(AND({n19}<0,{n15}>0),MIN(0,{n19}+{n15}),{n19}))", d.net19, "eur", "La perte de l'autre secteur est déduite du gain").calcul("c15", "Secteur 15 % après compensation", "{n19}+{n15}-{c19}", d.net15, "eur", "Le reste du net des deux secteurs")
        .calcul("i19", "Moins-values antérieures imputées à 19 %", "MIN(" + m + ",MAX(0,{c19}))", d.imp19, "eur", "Dans la limite du gain à 19 %").calcul("i15", "Moins-values antérieures imputées à 15 %", "MIN(" + m + "-{i19},MAX(0,{c15}))", d.imp15, "eur", "Le reste, dans la limite du gain à 15 %")
        .calcul("b19", "Base à 19 %", "MAX(0,{c19})-{i19}", d.base19).calcul("b15", "Base à 15 %", "MAX(0,{c15})-{i15}", d.base15).calcul("impotLt", "Impôt à long terme", "ROUND({b19}*19%,2)+ROUND({b15}*15%,2)", d.impot19 + d.impot15)
        .calcul("report", "Moins-value reportable sur dix ans", "MAX(0,-{c19})+MAX(0,-{c15})+" + m + "-{i19}-{i15}", d.mvReportable, "eur", "Pertes de l'exercice et moins-values antérieures non imputées");
      t.push("{impotLt}");
    }
    x.etape("Quel impôt au total ?", "On additionne l'impôt de chaque secteur.", "total").resultat("total", d.total < 0 ? "= Économie d'impôt totale" : "= Impôt correspondant aux cessions", t.join("+"), d.total);
    var liens = []; tout.forEach(function (y, i) { // Titres de placement et de portefeuille : prix au débit, valeur au crédit, et l'écart. Autres biens : prix et valeur des deux côtés.
      var net = y.nat === "place" || y.nat === "fcpr", lib = ("Cession " + y.nom).slice(0, 60), k = amorties.indexOf(y) + 1, sorti = function (e) { return !!k && (auDebit(e) ? e.compte === y.cptAmort : e.compte === y.compte); };
      var sien = function (cote) { return function (e) { return e.libelle === lib && e.date === y.date && !sorti(e) && (!cote || cote(e)); }; }, sortie = function (cote) { return function (e) { return e.libelle === lib && e.date === y.date && sorti(e) && cote(e); }; };
      if (k) liens.push(["a.brut." + k, y.brut, sortie(auCredit)], ["a.amort." + k, y.amort, sortie(auDebit)]);
      liens.push(["v.prix." + (i + 1), y.prix, sien(net && auDebit)], ["v.vnc." + (i + 1), y.vnc, sien(net && auCredit)]);
      if (net) liens.push(["p.pv." + (i + 1), y.pv, sien(y.pv < 0 ? auDebit : auCredit)]);
    });
    return finit(x, c, liens, d.refs);
  };

  R["taxes-marque"] = function (d, c) {
    var T = racine.MoteurMarques, L = [];
    d.offices.forEach(function (o) { T.depot(o, d.n).lignes.forEach(function (l) { L.push(clone(l, { office: T.BAREMES[o].office })); }); });
    var x = classeur(c, { titre: "Taxes de dépôt de marque", onglet: "Taxes de marque", fichier: ["Taxes marque", d.marque], infos: [["Marque", d.marque], ["Client", d.client], ["Date de dépôt", d.date ? dt(d.date) : ""], ["Offices", d.offices.map(function (o) { return T.BAREMES[o].nom; }).join(" et ")]],
      question: "Combien coûte le dépôt de la marque, et combien facturer au client ?", reponse: "ttc", reponseNom: "total à facturer TTC" });
    x.donnee("n", "Nombre de classes", d.n, "nb", "Produits et services désignés, classification de Nice").donnee("offices", "Nombre de dépôts", d.offices.length, "nb", "Un par office").donnee("marge", "Honoraires HT par dépôt", d.marge, "eur", "Fixés par le cabinet").donnee("taux", "Taux de TVA des honoraires", Math.round(d.taux * 100), "pct", "Taux normal");
    x.etape("Quelles taxes demande chaque office ?", "Le tarif comprend un nombre de classes ; chaque classe de plus s'ajoute. On compte donc les classes avant tout.", "debours")
      .tableau({ cle: "t", totaux: ["montant"], totalNom: "Total des taxes", colonnes: [{ cle: "libelle", nom: "Taxe", large: 2 }, { cle: "office", nom: "Office" }, { cle: "nombre", nom: "Nombre", format: "nb" }, { cle: "unitaire", nom: "Tarif", format: "eur" }, { cle: "montant", nom: "Montant", format: "eur", formule: "[nombre]*[unitaire]" }], lignes: L, comment: "montant = nombre × tarif de l'office." })
      .calcul("debours", "Débours, taxes de dépôt", "{t.montant.total}", d.debours, "eur", "Avancés pour le client, refacturés à l'euro près, sans TVA")
      .etape("Que facture le cabinet pour son travail ?", "Les taxes ne font que passer. Les honoraires, eux, rémunèrent le service : ils portent la TVA.", "honoraires").calcul("honoraires", "Honoraires HT", "{marge}*{offices}", d.margeTotale).calcul("tva", "TVA sur honoraires", "ROUND({honoraires}*{taux},2)", d.tva)
      .etape("Quel total demander au client ?", "Les débours, les honoraires et la TVA sur les honoraires.", "ttc").resultat("ttc", "= Total à facturer TTC", "{debours}+{honoraires}+{tva}", d.debours + d.margeTotale + d.tva);
    if (d.echeances.length) x.etape("Quelles dates suivre ?", "La marque est protégée dix ans. Un renouvellement oublié fait perdre les droits.", d.echeances.length + " dates")
      .tableau({ cle: "e", colonnes: [{ cle: "nom", nom: "Échéance", large: 2 }, { cle: "office", nom: "Office" }, { cle: "date", nom: "Date" }], lignes: d.echeances.map(function (e) { return { nom: e[0], office: e[1], date: e[2] }; }) });
    return finit(x, { ecritures: [], alertes: c.alertes }, [], ["CGI, art. 267, II-2° : débours exclus de la base de la TVA, s'ils sont justifiés et refacturés au montant exact."].concat(d.offices.map(function (o) { var b = T.BAREMES[o]; return b.nom + " : " + b.source + "."; })));
  };

  // ==================== Immobilier ====================
  R["marchand-de-biens"] = function (d, c) {
    var L = d.lots, n = L.length, S = d.scen, C = d.regimes, der = L.reduce(function (a, l, i) { return l.qp ? i : a; }, 0), derP = n - 1, tx = d.taux, nomR = function (k) { return C.filter(function (r) { return r.cle === k; })[0].nom; };
    var autres = function (col, k) { var l = []; for (var i = 1; i <= k; i++) l.push("{m." + col + "." + i + "}"); return l.length ? "-" + l.join("-") : ""; };
    var x = classeur(c, { titre: "Marchand de biens : choix du régime de TVA", onglet: "Marchand de biens", fichier: ["Marchand de biens", d.bien, d.dossier], dossier: d.dossier, infos: [["Opération", d.bien], ["Qualification", d.verdict]],
      question: d.horsTaxe ? "Quel régime de TVA laisse le meilleur résultat, au même prix hors taxe, l'acquéreur récupérant la TVA ?" : "Quel régime de TVA laisse le meilleur résultat, au même prix payé par l'acquéreur ?", reponse: d.meilleur + ".net", reponseNom: nomR(d.meilleur) + ", résultat net", conclusion: d.detail });
    x.donnee("prixAchat", "Prix de l'acte", d.prixAchat, "eur", "Acte d'acquisition").donnee("dmto", "Droits de mutation", d.dmto, "eur", d.nomDmto).donnee("frais", "Autres frais sans TVA", d.fraisSansTva, "eur", "Décompte du notaire").donnee("hon", "Honoraires HT", d.honorairesHT, "eur", "Factures avec TVA à 20 %")
      .donnee("trav", "Travaux HT", d.travauxHT, "eur", "Devis ou factures").donnee("txTrav", "TVA des travaux", d.tauxTravaux, "pct", "Factures de travaux").donnee("autres", "Autres charges HT", d.autresHT, "eur", "Budget de l'opération").donnee("tvaAchat", "TVA de l'acquisition", d.tvaAchat, "eur", "Acte, si l'achat a porté la TVA")
      .donnee("chg", "Charges augmentatives du prix", d.charges, "eur", "Charges du vendeur payées par l'acquéreur").donnee("tx", "Taux de TVA de la vente", tx, "pct", "Taux applicable à la vente").donnee("regulP", "Part de TVA à reverser en cas d'exonération", d.pctRegul, "pct", "Droit à déduction perdu")
      .tableau({ cle: "l", titre: "Lots vendus", totaux: ["prix", "qp"], totalNom: "Total", colonnes: [{ cle: "nom", nom: "Lot" }, { cle: "prix", nom: d.horsTaxe ? "Prix de vente HT" : "Prix de vente", format: "eur" }, { cle: "qp", nom: "Part de l'achat", format: "pct" }], lignes: L });
    x.etape("Quel régime la loi permet-elle ?", "Tout dépend de l'état de l'immeuble à la revente : neuf, il est taxé sur le prix total ; ancien, il est exonéré, ou taxé sur option.", C.filter(function (r) { return S[r.cle].statut !== "exclu"; }).map(function (r) { return r.nom; }).join(" ou "))
      .etape("Quel est le coût de l'opération ?", "Tous les coûts comptent dans le résultat. Mais seuls le prix, les droits et les frais sans TVA entrent dans le prix d'achat de la marge.", "cout")
      .calcul("baseAchat", "Prix d'achat retenu pour la marge", "{prixAchat}+{dmto}+{frais}", d.baseAchat).calcul("cout", "Coût de revient HT", "{baseAchat}+{hon}+{trav}+{autres}", d.coutHT)
      .calcul("tvaHon", "TVA sur honoraires", "ROUND({hon}*20%,2)", d.tvaHon).calcul("tvaTrav", "TVA sur travaux", "ROUND({trav}*{txTrav},2)", d.tvaTrav).calcul("deductible", "TVA déductible sur les dépenses", "{tvaHon}+{tvaTrav}+{tvaAchat}", S.exo.deductible)
      .etape("Quelle marge sur chaque lot ?", "La marge se calcule lot par lot : la perte d'un lot ne réduit pas la marge d'un autre. " + (d.horsTaxe ? "La TVA s'ajoute à la marge, car le prix est hors taxe." : "La TVA est comprise dans la marge."), "m.tvaMarge.total")
      .tableau({ cle: "m", totaux: ["ttc", "achat", "tvaMarge", "tvaTotal"], totalNom: "Total", colonnes: [{ cle: "nom", nom: "Lot" }, { cle: "charges", nom: "Charges réparties", format: "eur", formule: function (l, i) { return !l.charges && !d.charges ? "0" : i === derP ? "{chg}" + autres("charges", i) : "ROUND({chg}*{l.prix." + (i + 1) + "}/{l.prix.total},2)"; } },
        { cle: "ttc", nom: d.horsTaxe ? "Prix HT" : "Prix TTC", format: "eur", formule: function (l, i) { return "{l.prix." + (i + 1) + "}+[charges]"; } }, { cle: "achat", nom: "Prix d'achat retenu", format: "eur", formule: function (l, i) { return !l.qp ? "0" : i === der ? "{baseAchat}" + autres("achat", i) : "ROUND({baseAchat}*{l.qp." + (i + 1) + "},2)"; } },
        { cle: "marge", nom: d.horsTaxe ? "Marge HT" : "Marge TTC", format: "eur", formule: "[ttc]-[achat]" }, { cle: "tvaMarge", nom: "TVA sur marge", format: "eur", formule: "ROUND(MAX(0,[marge])*{tx}" + (d.horsTaxe ? "" : "/(1+{tx})") + ",2)" }, { cle: "tvaTotal", nom: "TVA sur prix total", format: "eur", formule: "ROUND([ttc]*{tx}" + (d.horsTaxe ? "" : "/(1+{tx})") + ",2)" }],
        lignes: L.map(function (l) { return clone(l, { ttc: l.prix + l.charges }); }), comment: d.horsTaxe ? "marge HT = prix HT − prix d'achat retenu ; TVA = montant HT × {tx} ; une marge négative ne porte pas de TVA." : "marge = prix TTC − prix d'achat retenu ; TVA comprise dans un montant TTC = montant ÷ (1 + {tx}) × {tx} ; une marge négative ne porte pas de TVA." })
      .etape("Que donne chaque régime ?", (d.horsTaxe ? "L'acquéreur récupère la TVA : on garde le même prix hors taxe, et la TVA s'y ajoute. Une vente exonérée" : "On garde le même prix pour l'acquéreur et on compare. La TVA collectée réduit le chiffre d'affaires ; une vente exonérée") + " oblige à rendre la TVA déduite.", d.meilleur + ".net");
    var g = function (cle, nom, f, comment, fort) { return { cle: cle, nom: nom, formule: f, valeur: function (k) { return cle === "prix" ? S[k.cle].prix + d.charges : cle === "coutR" ? d.coutHT : S[k.cle][cle]; }, comment: comment, fort: fort }; }, p = function (t) { return function (k) { return t.replace(/@/g, k.cle + "."); }; };
    x.grille({ nom: "Régime", colonnes: C, lignes: [
      { cle: "statut", nom: "Applicable ?", format: "txt", valeur: function (k) { return { droit: "De plein droit", option: "Sur option", reserve: "Sous réserve", exclu: "Non applicable" }[S[k.cle].statut]; }, comment: "Selon la qualification de l'opération" },
      { titre: "TVA à verser au Trésor" },
      g("collectee", "TVA collectée sur la vente", function (k) { return k.cle === "exo" ? "0" : k.cle === "marge" ? "{m.tvaMarge.total}" : "{m.tvaTotal.total}"; }, "Aucune si la vente est exonérée ; sinon, total de l'étape précédente"),
      g("deductible", "− TVA déductible sur les dépenses", p("{deductible}"), "{deductible}"),
      g("regul", "+ TVA déduite à reverser", function (k) { return k.cle === "exo" ? "ROUND({exo.deductible}*{regulP},2)" : "0"; }, "Vente exonérée seulement : {deductible} × {regulP}"),
      g("nette", "= TVA nette à verser", p("{@collectee}-{@deductible}+{@regul}"), "Collectée − déductible + à reverser", true),
      { titre: "Résultat de l'opération" },
      g("prix", "Prix payé par l'acquéreur", p(d.horsTaxe ? "{m.ttc.total}+{@collectee}" : "{m.ttc.total}"), d.horsTaxe ? "Prix hors taxe + TVA, que l'acquéreur récupère si elle figure dans l'acte" : "Identique dans les trois régimes"),
      g("caHT", "= Chiffre d'affaires HT", p("{@prix}-{@collectee}"), "Prix − TVA collectée", true),
      g("coutR", "− Coût de revient HT", p("{cout}"), "{cout}"),
      g("resultat", "= Résultat de l'opération", p("{@caHT}-{@coutR}-{@regul}"), "Chiffre d'affaires − coût − TVA à reverser, qui devient une charge", true),
      g("is", "− Impôt sur les sociétés", p(d.isReduit ? "ROUND(MIN(MAX(0,{@resultat}),42500)*15%,2)+ROUND(MAX(0,{@resultat}-42500)*25%,2)" : "ROUND(MAX(0,{@resultat})*25%,2)"), d.isReduit ? "15 % jusqu'à 42 500 €, 25 % au-delà ; zéro en cas de perte" : "25 % ; zéro en cas de perte"),
      g("net", "= Résultat net", p("{@resultat}-{@is}"), "Résultat − impôt", true)] });
    // Régime de l'écriture, lu sur sa ligne de TVA. Une ligne de vente par lot : son prix moins sa TVA.
    var E = c.ecritures, tvaE = E.length > n + 1 ? E[n + 1] : null, col = !tvaE ? "" : /^TVA sur marge /.test(tvaE.libelle) ? "tvaMarge" : "tvaTotal";
    var ht = d.horsTaxe, liens = [ht && col ? ["{l.prix.total}+{m." + col + ".total}", d.prixTotal + somme(L, col), auDebit] : ["l.prix.total", d.prixTotal, auDebit]];
    if (col) liens.push(["m." + col + ".total", somme(L, col), function (e) { return e === tvaE; }]);
    L.forEach(function (l, i) { liens.push(["{l.prix." + (i + 1) + "}" + (col && !ht ? "-{m." + col + "." + (i + 1) + "}" : ""), l.prix - (col && !ht ? l[col] : 0), function (e) { return e === E[i + 1]; }]); });
    return finit(x, c, liens, ["CGI, art. 256, 257, 260 et 268 : TVA immobilière, option et TVA sur marge ; art. 261, 5 : exonération.", "BOI-TVA-IMM-10-20-10 : base de la TVA sur marge ; BOI-TVA-IMM-10-10-10-20 : immeuble redevenu neuf."]);
  };

  // ==================== Tenue ====================
  R["cotisations-urssaf"] = function (e, c) {
    var d = e.d, v = e.v, aD = d.anneeDef || "N-1", aP = d.anneeProv || "N", arr = v.unite === 100 ? 0 : 2, col = { n1: "n1", prov: "prov" };
    var N = e.natures.filter(function (n) { return d.def[n.code] || d.appele[n.code] || d.prov[n.code]; }).map(function (n) {
      var k = n.code, a = d.def[k] || 0, b = d.appele[k] || 0, n1 = v.n1[k] ? v.n1[k].montant : 0, p = v.prov[k] ? v.prov[k].montant : 0;
      return { nom: n.nom, code: k, groupe: n.groupe, def: a, appele: b, prov0: d.prov[k] || 0, regul: a - b, ajust: n1 - (a - b), n1: n1, ajP: p - (d.prov[k] || 0), prov: p };
    }), rang = {}, ajuste = N.some(function (n) { return n.ajust || n.ajP; });
    N.forEach(function (n, i) { rang[n.code] = i + 1; });
    var ded = {}; v.lignes.forEach(function (l, i) { if (l.groupe === "csgDed") ded[l.periode] = i + 1; });
    var x = classeur(c, { titre: "Cotisations Urssaf " + aD + " et " + aP, onglet: "Cotisations Urssaf", fichier: ["Cotisations Urssaf", aP], infos: [["Cotisations définitives", String(aD)], ["Cotisations provisionnelles", String(aP)]],
      question: "Quelles charges enregistrer à la réception du courrier de l'Urssaf ?", reponse: "total", reponseNom: "charges à enregistrer" });
    x.donnee("td", "Taux de CSG déductible", Math.round(e.tauxDed * 100), "pct", "Part déductible du bénéfice").donnee("t1", "Taux de CSG ou CSG-CRDS " + aD, Math.round(e.tauxDef * 100), "pct", "Courrier de l'Urssaf").donnee("tp", "Taux de CSG ou CSG-CRDS " + aP, Math.round(e.tauxProv * 100), "pct", "Courrier de l'Urssaf")
      .tableau({ cle: "n", titre: "Montants du courrier", totaux: ["def", "appele", "prov0"], totalNom: "Total", colonnes: [{ cle: "nom", nom: "Cotisation" }, { cle: "def", nom: "Définitif " + aD, format: "eur" }, { cle: "appele", nom: "Déjà appelé " + aD, format: "eur" }, { cle: "prov0", nom: "Provisionnel " + aP, format: "eur" }], lignes: N });
    x.etape("Que reste-t-il dû pour " + aD + " ?", "L'an dernier, les cotisations ont été estimées. Maintenant que le revenu est connu, on compare le montant définitif à ce qui a déjà été appelé.", "r.regul.total");
    var cols = [{ cle: "nom", nom: "Cotisation" }, { cle: "regul", nom: "Régularisation " + aD, format: "eur", formule: function (l, i) { return "{n.def." + (i + 1) + "}-{n.appele." + (i + 1) + "}"; } }];
    if (ajuste) cols.push({ cle: "ajust", nom: "Ajustement du calendrier", format: "eur" });
    cols.push({ cle: "n1", nom: "Charge " + aD, format: "eur", formule: ajuste ? "[regul]+[ajust]" : "[regul]" });
    if (ajuste) cols.push({ cle: "ajP", nom: "Déjà comptabilisé", format: "eur" });
    cols.push({ cle: "prov", nom: "Charge " + aP, format: "eur", formule: function (l, i) { return "{n.prov0." + (i + 1) + "}" + (ajuste ? "+[ajP]" : ""); } });
    x.tableau({ cle: "r", totaux: cols.filter(function (y) { return y.format; }).map(function (y) { return y.cle; }), totalNom: "Total", colonnes: cols, lignes: N, comment: "régularisation = définitif − déjà appelé." + (ajuste ? " L'ajustement répartit entre les cotisations l'écart avec le calendrier et les échéances déjà comptabilisées ; il est calculé par l'outil." : "") })
      .etape("Dans quels comptes ranger ces montants ?", "Chaque cotisation a son compte. La CSG se coupe en deux : une part est déductible du bénéfice, l'autre non.", v.lignes.length + (v.lignes.length > 1 ? " lignes" : " ligne"))
      .tableau({ cle: "g", totaux: ["montant"], totalNom: "Total des charges", colonnes: [{ cle: "libelle", nom: "Charge", large: 2 }, { cle: "montant", nom: "Montant", format: "eur", formule: function (l, i) {
        var k = col[l.periode], t = l.periode === "n1" ? "{t1}" : "{tp}", csg = rang.csg ? "{r." + k + "." + rang.csg + "}" : "0";
        if (l.groupe === "csgDed") return "ROUND(" + csg + "*{td}/" + t + "," + arr + ")";
        var s = N.filter(function (n) { return n.groupe === l.groupe; }).map(function (n) { return "{r." + k + "." + rang[n.code] + "}"; });
        return l.groupe === "csgNd" ? (ded[l.periode] ? [csg + "-{g.montant." + ded[l.periode] + "}"] : []).concat(s).join("+") : s.join("+");
      } }, { cle: "comment", nom: "D'où vient ce montant", large: 4 }], lignes: v.lignes.map(function (l) { return clone(l, { comment: l.groupe === "csgDed" ? "CSG × taux déductible ÷ taux total" : l.groupe === "csgNd" ? "Reste de la CSG, et CRDS" : N.filter(function (n) { return n.groupe === l.groupe; }).map(function (n) { return n.nom; }).join(" + ") }); }) })
      .etape("Quel total enregistrer ?", "La somme des charges doit égaler celle des échéances du calendrier : c'est la preuve que rien n'a été oublié.", "total").resultat("total", "Charges à enregistrer", "{g.montant.total}", v.totalCharges, "eur", "Total du tableau précédent");
    var E = v.credits.filter(function (y) { return !y.exclue && !y.seul && y.montant; });
    if (E.length) x.tableau({ cle: "e", totaux: ["montant"], totalNom: "Total du calendrier", colonnes: [{ cle: "nom", nom: "Échéance" }, { cle: "date", nom: "Date", format: "date" }, { cle: "montant", nom: "Montant", format: "eur" }], lignes: E.map(function (y, i) { return clone(y, { nom: "Échéance " + (i + 1) }); }) })
      .calcul("ecart", "Écart entre les charges et le calendrier", "ROUND({total}-{e.montant.total},2)", v.totalCharges - v.totalCredits, "eur", "Attendu à zéro : {total} − {e.montant.total}");
    var li = 0, ech = 0;
    return x.ecritures(c.ecritures, function (y, i) { var k = i < c.ecritures.length - v.lignes.length ? (E.length ? "e.montant." + (++ech) : "total") : "g.montant." + (++li); return "ABS({" + k + "})"; }).attention(c.alertes)
      .references(["CGI, art. 154 quinquies : part déductible de la CSG."]);
  };

  R["releve-carte"] = function (d, c) {
    var P = d.paiements;
    var x = classeur(c, { titre: "Relevé de carte bancaire du " + dt(d.date), onglet: "Relevé de carte", fichier: ["Releve de carte", dt(d.date).replace(/\//g, "-")], infos: [["Date du débit", dt(d.date)], ["Paiements", String(P.length)]],
      question: "Le débit de la banque correspond-il bien aux achats payés par carte ?", reponse: "ecart", reponseNom: "écart à expliquer, attendu à zéro" });
    x.donnee("debit", "Montant débité par la banque", d.debit, "eur", "Relevé bancaire").tableau({ cle: "p", titre: "Paiements du relevé de carte", totaux: ["montant"], totalNom: "Total des paiements", colonnes: [{ cle: "commercant", nom: "Commerçant", large: 2 }, { cle: "lieu", nom: "Lieu" }, { cle: "date", nom: "Date", format: "date" }, { cle: "carte", nom: "Carte" }, { cle: "montant", nom: "Montant", format: "eur" }], lignes: P });
    x.etape("Quels achats composent le débit ?", "La banque ne montre qu'une ligne par mois. Le relevé de carte donne le détail : un achat par ligne, à justifier par une facture.", P.length + (P.length > 1 ? " paiements" : " paiement"))
      .etape("Quel est leur total ?", "On additionne tous les paiements ; un remboursement se compte en négatif.", "total").calcul("total", "Total des paiements", "{p.montant.total}", d.total, "eur", "Somme de la liste")
      .etape("Le total égale-t-il le débit ?", "Un écart signale une ligne oubliée ou mal lue. On n'enregistre rien tant qu'il n'est pas nul.", "ecart").resultat("ecart", "Écart", "{debit}-{total}", d.debit - d.total)
      .etape("Comment l'enregistrer ?", "Chaque achat reste en attente de sa facture ; le compte du relevé est soldé par le débit de la banque.", "total");
    return finit(x, c, [["total", d.total, function (e) { return e === c.ecritures[c.ecritures.length - 1]; }]].concat(P.map(function (p, i) { return ["p.montant." + (i + 1), p.montant, function (e) { return e !== c.ecritures[c.ecritures.length - 1]; }]; })), []);
  };

  R["extournes"] = function (d, c) {
    var L = d.lignes.map(function (e) { return { compte: e.compte, libelle: e.libelle.slice(d.prefixe.length), dO: e.credit || 0, cO: e.debit || 0, dE: e.debit || 0, cE: e.credit || 0 }; });
    var x = classeur(c, { titre: "Extournes au " + dt(d.date), onglet: "Extournes", fichier: ["Extournes", dt(d.date).replace(/\//g, "-")], infos: [["Date de l'extourne", dt(d.date)]], question: "Comment annuler les écritures de clôture au début du nouvel exercice ?", reponse: "i.dE.total", reponseNom: "total extourné" });
    x.tableau({ cle: "o", titre: "Écritures d'origine", totaux: ["dO", "cO"], totalNom: "Total", colonnes: [{ cle: "libelle", nom: "Libellé", large: 2 }, { cle: "compte", nom: "Compte" }, { cle: "dO", nom: "Débit", format: "eur" }, { cle: "cO", nom: "Crédit", format: "eur" }], lignes: L });
    x.etape("Quelles écritures extourner ?", "Une charge à payer ou une facture non parvenue est une estimation. Quand la vraie facture arrive, l'estimation doit avoir disparu, sinon la charge compterait deux fois.", L.length + (L.length > 1 ? " lignes" : " ligne"))
      .etape("Comment les annuler ?", "On passe la même écriture en sens inverse : le débit devient un crédit, et le crédit un débit.", "i.dE.total")
      .tableau({ cle: "i", totaux: ["dE", "cE"], totalNom: "Total", colonnes: [{ cle: "libelle", nom: "Libellé", large: 2 }, { cle: "compte", nom: "Compte" }, { cle: "dE", nom: "Débit", format: "eur", formule: function (l, i) { return "{o.cO." + (i + 1) + "}"; } }, { cle: "cE", nom: "Crédit", format: "eur", formule: function (l, i) { return "{o.dO." + (i + 1) + "}"; } }], lignes: L, comment: "débit de l'extourne = crédit d'origine ; crédit de l'extourne = débit d'origine." })
      .etape("L'annulation est-elle complète ?", "L'écriture d'origine et son extourne doivent s'annuler exactement.", "ctl").resultat("ctl", "Contrôle, attendu à zéro", "ROUND({o.dO.total}-{o.cO.total}+{i.dE.total}-{i.cE.total},2)", 0, "eur", "Débits moins crédits, origine et extourne ensemble");
    if (d.cote && d.cote.length) x.attention(d.cote.map(function (g) { return "Laissée de côté, non extournée : " + (g.lignes[0].libelle || "sans libellé") + " (" + g.lignes.map(function (l) { return l.compte; }).join(" / ") + "), " + eu(g.lignes.reduce(function (t, l) { return t + (l.debit || 0); }, 0)) + "."; }));
    return x.ecritures(c.ecritures, function (e, i) { return { debit: "{i.dE." + (i + 1) + "}", credit: "{i.cE." + (i + 1) + "}" }; }).attention(c.alertes);
  };

  R["import-banque"] = function (d, c) {
    var O = d.ops, e = somme(O, "entree"), s = somme(O, "sortie");
    var x = classeur(c, { titre: "Import d'un relevé bancaire", onglet: "Import banque", fichier: ["Import banque", d.banque], infos: [["Compte de banque", d.banque], ["Opérations", String(O.length)]], question: "Comment transformer le relevé de banque en écritures comptables ?", reponse: "var", reponseNom: "variation du compte de banque" });
    x.tableau({ cle: "o", titre: "Opérations du relevé", totaux: ["entree", "sortie"], totalNom: "Total", colonnes: [{ cle: "libelle", nom: "Libellé", large: 2 }, { cle: "date", nom: "Date" }, { cle: "piece", nom: "Pièce" }, { cle: "contrepartie", nom: "Contrepartie" }, { cle: "entree", nom: "Entrée", format: "eur" }, { cle: "sortie", nom: "Sortie", format: "eur" }], lignes: O });
    x.etape("L'argent entre-t-il ou sort-il ?", "Le relevé est écrit du point de vue de la banque. En comptabilité, le sens s'inverse : une entrée d'argent va au débit du compte de banque, une sortie au crédit.", O.length + (O.length > 1 ? " opérations" : " opération"))
      .etape("Quelle est la contrepartie ?", "Chaque mouvement a une raison : client, fournisseur, impôt… Quand elle n'est pas connue, l'opération attend sur un compte d'attente.", d.nbDefaut + " en attente")
      .etape("Le compte de banque est-il juste ?", "La variation calculée doit égaler l'écart entre le solde de fin et le solde de début du relevé.", "var").calcul("e", "Total des entrées", "{o.entree.total}", e, "eur", "Somme de la colonne « Entrée »").calcul("s", "− Total des sorties", "{o.sortie.total}", s, "eur", "Somme de la colonne « Sortie »").resultat("var", "= Variation du compte", "{e}-{s}", e - s);
    if (d.soldes) x.etape("Le relevé est-il complet ?", "Solde de départ + entrées − sorties doit redonner le solde du relevé. Un écart signale une ligne oubliée ou un sens inversé.", "ecartSolde").donnee("depart", "Solde de départ", d.soldes.depart, "eur", "Relevé de banque").donnee("fin", "Solde du relevé", d.soldes.releve, "eur", "Relevé de banque").calcul("calcule", "Solde calculé", "{depart}+{var}", d.soldes.calcule, "eur", "Départ + variation").resultat("ecartSolde", "Écart avec le relevé", "{calcule}-{fin}", d.soldes.ecart, "eur", d.soldes.ecart ? "À expliquer avant import" : "Les soldes concordent");
    return x.ecritures(c.ecritures, function (y, i) { var k = Math.floor(i / 2) + 1, a = "{o.entree." + k + "}", b = "{o.sortie." + k + "}"; return i % 2 ? { debit: b, credit: a } : { debit: a, credit: b }; }).attention(c.alertes);
  };

  R["combinaisons"] = function (d, c) {
    var k = d.contexte, s = d.solutions[d.choisie], L = s.lignes, sg = s.somme - s.ecart < 0 ? -1 : 1;
    var x = classeur(c, { titre: "Recherche de combinaisons" + (d.tiers ? " : " + d.tiers : ""), onglet: "Combinaisons", fichier: ["Combinaisons", d.tiers, M().affiche(k.cible).replace(/[^\d,]/g, "")], infos: [["Compte étudié", d.tiers], ["Lignes examinées", String(k.nbCandidates)]],
      question: "Quelles lignes du compte le règlement de " + eu(k.cible) + " solde-t-il ?", reponse: "somme", reponseNom: L.length + (L.length > 1 ? " lignes, total" : " ligne, total") });
    x.donnee("cible", "Règlement à retrouver", k.cible, "eur", k.reglement ? "Ligne du " + dt(k.reglement.date) + (k.reglement.libelle ? ", " + k.reglement.libelle : "") : "Saisi dans l'outil").donnee("solde", "Solde du compte avant lettrage", k.solde, "eur", "Débits moins crédits des lignes non lettrées");
    x.etape("Que cherche-t-on ?", "Un client paie souvent plusieurs factures en une fois, sans le préciser. On cherche les lignes dont la somme donne exactement le montant reçu.", "cible")
      .etape("Quelles lignes donnent ce total ?", "L'outil essaie les combinaisons et place en tête les lignes citées dans le libellé du règlement, en dernier les factures postérieures au règlement. Voici celle qui est retenue." + (d.indice(s) ? " " + d.indice(s) + "." : ""), "somme")
      .tableau({ cle: "l", totaux: ["debit", "credit"], totalNom: "Total", colonnes: [{ cle: "libelle", nom: "Libellé", large: 2 }, { cle: "date", nom: "Date", format: "date" }, { cle: "journal", nom: "Journal" }, { cle: "piece", nom: "Pièce" }, { cle: "debit", nom: "Débit", format: "eur" }, { cle: "credit", nom: "Crédit", format: "eur" }], lignes: L })
      .resultat("somme", "Total de la combinaison", sg < 0 ? "{l.credit.total}-{l.debit.total}" : "{l.debit.total}-{l.credit.total}", s.somme * sg, "eur", sg < 0 ? "Crédits − débits" : "Débits − crédits")
      .etape("Le total est-il exact ?", "Un écart de quelques centimes peut être un arrondi ; un écart plus grand demande une explication.", "ecart").calcul("ecart", "Écart avec le règlement", "{somme}-{cible}", s.ecart * sg)
      .etape("Est-ce la seule réponse possible ?", "Plusieurs combinaisons peuvent donner le même total. Dans ce cas, le hasard ne suffit pas : on confirme avec le client ou son avis de paiement.", d.solutions.length > 1 ? d.solutions.length + " combinaisons" : "Oui, une seule");
    if (d.solutions.length > 1) x.tableau({ cle: "a", colonnes: [{ cle: "nom", nom: "Combinaison" }, { cle: "nb", nom: "Lignes", format: "nb", fixe: true }, { cle: "total", nom: "Total", format: "eur", fixe: true }, { cle: "quoi", nom: "Détail", large: 2 }, { cle: "indice", nom: "Indice", large: 2 }], lignes: d.solutions.slice(0, 20).map(function (y, i) { return { nom: "Combinaison " + (i + 1) + (i === d.choisie ? ", retenue" : ""), nb: y.lignes.length, total: Math.abs(y.somme), indice: d.indice(y), quoi: y.lignes.slice(0, 6).map(function (l) { return (l.piece || dt(l.date)) + " " + M().affiche(Math.abs(l.v)); }).join(" + ") + (y.lignes.length > 6 ? "…" : "") }; }) });
    return x.attention(c.alertes);
  };

  // ==================== Dirigeant, transmission, juridique ====================
  // Pistes de calcul de la page (signe, libellé, montant, détail) mises en formules : chaque « = » devient un calcul,
  // un montant déjà obtenu est repris par son libellé, les autres deviennent des données de l'étape.
  function suitPistes(x, alias, speciaux) {
    var connus = {}, no = 0;
    var net = function (t) { return t.replace(/\u00a0/g, " ").replace(/^dont /, "").toLowerCase(); };
    var suite = {
      retient: function (nom, cle, valeur) { connus[net(nom)] = { cle: cle, v: valeur }; },
      cle: function (nom) { var c = connus[net(nom)]; return c && c.cle; },
      pose: function (lignes) {
        var expr = "", calcule = false;
        var terme = function (l) {
          var nom = l[1], v = l[2], p = /([\d,]+)\s*%/.exec(nom.replace(/\u00a0/g, " "));
          if (typeof v !== "number") return p ? p[1].replace(",", ".") + "%" : nom.replace(",", ".");
          var c = connus[net(alias[nom] || nom)];
          if (c && c.v === v) return "{" + c.cle + "}";
          var cle = "p" + (++no), s = speciaux(nom, v, suite), d = l[3] ? l[3].replace(/\u00a0/g, " ") : "";
          if (s && s[0]) x.calcul(cle, nom, s[0], v, "eur", s[1]); else if (s) x.donnee(cle, nom, v, "eur", s[1]); else x.donnee(cle, nom, v, "eur", d || "Repris de l'outil ; son détail n'est pas refait ici");
          suite.retient(nom, cle, v);
          return "{" + cle + "}";
        };
        lignes.forEach(function (l, i) {
          var s = l[0];
          if (s === "=") {
            var cle = "p" + (++no);
            if (typeof l[2] !== "number") return;
            x.calcul(cle, l[1], calcule ? "ROUND(" + expr + ",2)" : expr, l[2], "eur", null, i === lignes.length - 1);
            suite.retient(l[1], cle, l[2]); expr = "{" + cle + "}"; calcule = false;
          } else if (s === "") { expr = terme(l); calcule = false; }
          else if (s === "×" || s === "÷") { expr += (s === "×" ? "*" : "/") + terme(l); calcule = true; }
          else expr += (s === "+" ? "+" : "-") + terme(l);
        });
        return suite;
      }
    };
    return suite;
  }

  R["remuneration-dirigeant"] = function (d, c) {
    var s = d.retenu, p = d.p, P = d.pistes, D = d.impot, sarl = s.forme === "sarl", nom = (sarl ? "gérant de SARL" : "président de SAS") + ", " + s.nom.toLowerCase();
    var x = classeur(c, { titre: "Rémunération du dirigeant", onglet: "Rémunération dirigeant", fichier: ["Remuneration dirigeant", d.dossier], dossier: d.dossier, infos: [["Scénario détaillé", nom], ["Situation du foyer", d.nbParts + (p.parts > 100 ? " parts" : " part") + (p.couple ? ", imposition commune" : "")]],
      question: "Comment répartir " + eu(p.enveloppe) + " entre rémunération et dividendes, et que reste-t-il au dirigeant ?", reponse: "net", reponseNom: "revenu disponible du scénario retenu", conclusion: d.phrases.join(" ") });
    var MR = racine.MoteurRemuneration, BA = MR.BAREMES, vise = p.cible && s.atteint, cherche = vise && s.reserve;   // cherche : dividende trouvé par essais, pas par une formule
    var ent = function (v) { return eu(v).replace(/,00(?= €)/, ""); }, lit = function (v) { return String(v / 100); }, pcs = function (t) { return String(t / 100) + "%"; };
    x.donnee("env", "Somme consacrée au dirigeant", p.enveloppe, "eur", "Résultat avant rémunération et avant impôt");
    if (p.cible) x.donnee("cible", "Revenu disponible visé", p.cible, "eur", "Saisi dans l'outil : " + eu(Math.round(p.cible / 12)) + " par mois, sur douze mois");
    x.donnee("cout", "Rémunération, cotisations comprises", s.cout, "eur", "Choisie par l'outil, qui compare les répartitions" + (s.priseEnCharge ? ". Dont cotisations sur dividendes prises en charge : " + eu(s.priseEnCharge) : "")).donnee("parts", "Parts de quotient familial", p.parts / 100, "dec", "Situation du foyer");
    if (p.autres) x.donnee("autres", "Autres revenus du foyer", p.autres, "eur", "Déclaration de revenus");
    var t = suitPistes(x, { "Dividendes au-delà du seuil de 10 %": "Part au-delà du seuil", "Part au-delà du seuil de 10 %": "Part au-delà du seuil", "Bénéfice": "Bénéfice imposable" }, function (n, v, y) {
      var k = function (a) { return y.cle(a) ? "{" + y.cle(a) + "}" : null; };
      if (/^Bénéfice jusqu'à/.test(n)) return ["MIN(" + k("Bénéfice imposable") + ",42500)", "La part du bénéfice qui a droit au taux réduit"];
      if (n === "Abattement de 40 %") return ["ROUND(" + k("Dividende brut") + "*40%,2)", null];
      if (n === "CSG déductible") return ["ROUND(" + (k("Part jusqu'au seuil") || k("Dividende brut")) + "*6.8%,2)", null];
      if (n === "Capital, primes et compte courant du gérant") return [null, "Saisi dans l'outil : statuts et solde du compte courant"];
      if (n === "Abattement") {   // assietteTNS du moteur
        var T = BA.tns, aMin = MR.taux(BA.pass, T.abattementMin), aMax = MR.taux(BA.pass, T.abattementMax), rb = k("Revenu brut") || k("Rémunération, cotisations comprises");
        return ["MAX(0,MIN(" + rb + ",MIN(" + lit(aMax) + ",MAX(" + lit(aMin) + ",ROUND(" + rb + "*" + pcs(T.abattement) + ",2)))))", rb + " × 26 %, au moins " + ent(aMin) + " et au plus " + ent(aMax) + " (1,76 % et 130 % du plafond de la sécurité sociale)" + (v < aMin ? ", sans dépasser le revenu" : "")];
      }
      if (n === "CSG-CRDS non déductible" && sarl) return ["ROUND(" + k("Assiette des cotisations") + "*" + pcs(BA.tns.csgNonDeductible) + ",2)", k("Assiette des cotisations") + " × 2,9 %"];
      if (n === "CSG-CRDS non déductible" && rangCsg) return ["ROUND({co.base." + rangCsg + "}*" + pcs(BA.salarie.csgNonDeductible) + ",2)", "Base de la ligne « CSG et CRDS » × 2,9 %"];
      if (n === "Déduction de 10 %") {   // deductionFrais du moteur ; gérant : après le versement d'épargne retraite
        var F = BA.frais, per = sarl && k("Versement PER déductible"), re = k("Rémunération imposable"), ba = per ? "(" + re + "-" + per + ")" : re;
        return ["MAX(0,MIN(" + ba + ",MIN(" + lit(F.max) + ",MAX(" + lit(F.min) + ",ROUND(" + ba + "*" + pcs(F.taux) + ",2)))))", (per ? "(" + re + " − " + per + ")" : re) + " × 10 %, au moins " + ent(F.min) + " et au plus " + ent(F.max) + (v < F.min ? ", sans dépasser la rémunération" : "")];
      }
      if (n === "Décote") {   // impotDetail du moteur
        var ib = D.plafonne ? "(" + k("Impôt sans les demi-parts") + "-" + k("Avantage maximal du quotient familial") + ")" : k("Impôt au barème"), dq = p.couple ? BA.decote.couple : BA.decote.seul;
        return ["MAX(0,MIN(" + ib + "," + lit(dq) + "-ROUND(" + ib + "*" + pcs(BA.decote.taux) + ",2)))", ent(dq) + " − 45,25 % × " + (D.plafonne ? "l'impôt après plafonnement" : ib) + ", sans dépasser cet impôt"];
      }
      if (n === "Forfait sur les dividendes") return ["ROUND(" + k("Dividende brut") + "*12.8%,2)", null];
      if (n === "Impôt au barème" || n === "Impôt sans les demi-parts") return ["ROUND({b.montant.total}*" + (D.plafonne ? (p.couple ? 2 : 1) : "{parts}") + ",2)", "Total du barème par part × " + (D.plafonne ? (p.couple ? "2 parts" : "1 part") : "nombre de parts")];
      return null;
    });
    var rangCsg = 0;
    t.retient("Somme consacrée au dirigeant", "env", p.enveloppe); t.retient("Rémunération, cotisations comprises", "cout", s.cout); if (p.autres) t.retient("Autres revenus du foyer", "autres", p.autres);
    var cle = function (n) { return t.cle(n) || eu(0); }, fait = {};
    var etape = function (k, q, pq, rep) { var P1 = P[k]; if (!P1 || !P1.lignes || fait[k]) return; x.etape(q, pq, ""); var e = x.derniere(); t.pose(P1.lignes); e.reponse = cle(rep); };
    etape("is", "Quel impôt paie la société ?", "La rémunération est une charge : elle réduit le bénéfice. Ce qui reste est un bénéfice, et il est taxé avant toute distribution.", "Impôt sur les sociétés");
    if (cherche) {
      // Le moteur cherche la plus grande réserve qui laisse le revenu visé atteint (point) : le dividende est donc une donnée, vérifiée plus loin.
      x.etape("Quel dividende faut-il verser ?", s.dividende ? "On ne distribue que ce qu'il faut pour atteindre le revenu visé. L'outil essaie les dividendes, au centime près, et garde le plus petit qui suffit." : "La rémunération suffit à atteindre le revenu visé : aucun dividende n'est versé.", "div")
        .calcul("apresIs", "Bénéfice après impôt", "{" + t.cle("Bénéfice imposable") + "}-{" + t.cle("Impôt sur les sociétés") + "}", s.distribuable, "eur", "{" + t.cle("Bénéfice imposable") + "} − {" + t.cle("Impôt sur les sociétés") + "} : le dividende ne peut pas le dépasser")
        .donnee("div", "Dividende brut", s.dividende, "eur", s.dividende ? "Trouvé par essais dans l'outil. Preuve à l'étape « Que reste-t-il au dirigeant ? »" : "Aucun : la rémunération suffit");
      t.retient("Dividende brut", "div", s.dividende); fait.dividende = 1;
    }
    etape("dividende", "Quel dividende peut-on verser ?", "Le dividende est ce qui reste du bénéfice, une fois l'impôt de la société payé.", "Dividende brut");
    if (sarl && s.soumis) etape("seuil", "Le dividende dépasse-t-il 10 % du capital ?", "En SARL, la part du dividende du gérant au-delà de 10 % du capital, des primes et du compte courant supporte des cotisations sociales.", "Part au-delà du seuil");
    if (s.cotisations) {
      x.etape("Combien de cotisations sociales ?", sarl ? "Le gérant majoritaire cotise comme un indépendant, sur son revenu après un abattement de 26 %." : "Le président cotise comme un salarié : une part à la charge de la société, une part retenue sur son salaire.", "co.montant.total");
      if (sarl) {
        var i1 = P.cotisations.lignes.map(function (l) { return l[1]; }).indexOf("Assiette des cotisations");
        t.pose(P.cotisations.lignes.slice(0, i1 + 1));
        var L = [], ass = cle("Assiette des cotisations");
        s.detail.lignes.forEach(function (y) { y.parts.forEach(function (z) { L.push({ nom: y.nom, base: z[0], taux: z[1] / 10000, montant: Math.round(z[0] * z[1] / 10000) }); }); });
        x.tableau({ cle: "co", totaux: ["montant"], totalNom: "Cotisations sociales", colonnes: [{ cle: "nom", nom: "Cotisation", large: 2 }, { cle: "base", nom: "Base", format: "eur", formule: function (l) { return l.base === s.assiette ? "{" + ass + "}" : null; } }, { cle: "taux", nom: "Taux", format: "pctFin" }, { cle: "montant", nom: "Montant", format: "eur", formule: "ROUND([base]*[taux],2)" }], lignes: L, comment: "montant = base × taux. Certains taux montent avec le revenu, et certaines bases sont plafonnées : l'outil les lit dans le barème de l'Urssaf." });
      } else {
        var S = s.detail.lignes.filter(function (y) { return y.patronale || y.salariale; }).map(function (y) { return { nom: y.nom, base: y.base, tp: y.tauxPatronal / 10000, ts: y.tauxSalarial / 10000, pat: y.patronale, sal: y.salariale, montant: y.patronale + y.salariale }; });
        var ec = s.cotisations - somme(S, "montant");
        if (ec) S.push({ nom: "Arrondi au coût retenu, part patronale", base: null, tp: null, ts: null, pat: ec, sal: 0, montant: ec, fixe: 1 });
        x.donnee("brut", "Salaire brut", s.brut, "eur", "Retrouvé par l'outil à partir du coût total")
          .tableau({ cle: "co", totaux: ["pat", "sal", "montant"], totalNom: "Cotisations sociales", colonnes: [{ cle: "nom", nom: "Cotisation" }, { cle: "base", nom: "Base", format: "eur", formule: function (l) { return l.base === s.brut ? "{brut}" : null; } }, { cle: "tp", nom: "Taux patronal", format: "pctFin" }, { cle: "pat", nom: "Part patronale", format: "eur", formule: function (l) { return l.fixe ? null : "ROUND([base]*[tp],2)"; } },
            { cle: "ts", nom: "Taux salarial", format: "pctFin" }, { cle: "sal", nom: "Part salariale", format: "eur", formule: function (l) { return l.fixe ? null : "ROUND([base]*[ts],2)"; } }, { cle: "montant", nom: "Total", format: "eur", formule: "[pat]+[sal]" }], lignes: S, comment: "chaque part = base × taux. Une base plafonnée s'arrête au plafond de la sécurité sociale." });
        rangCsg = S.map(function (y) { return y.nom; }).indexOf("CSG et CRDS") + 1;
        t.retient("Part patronale", "co.pat.total", s.detail.patronales); t.retient("Part salariale", "co.sal.total", s.detail.salariales);
      }
      t.retient("Cotisations sociales", "co.montant.total", s.cotisations);
    }
    etape("nette", "Que reçoit le dirigeant en rémunération ?", "C'est ce que la société dépense, moins les cotisations.", "Rémunération nette");
    etape("ps", "Quels prélèvements sur le dividende ?", "Les prélèvements sociaux tiennent lieu de cotisations sur les revenus du capital. Ils n'ouvrent aucun droit à la retraite.", "Prélèvements sociaux");
    if (P.ir) {
      var I = P.ir.lignes, i2 = I.map(function (l) { return l[1]; }).indexOf("Revenu imposable"), par = D.plafonne ? (p.couple ? 2 : 1) : p.parts / 100, q = Math.max(0, s.imposable) / par, bas = 0;
      x.etape("Quel revenu le foyer déclare-t-il ?", "La rémunération est imposable après une déduction de 10 %. Les dividendes n'entrent ici que s'ils sont imposés au barème.", ""); var e2 = x.derniere();
      t.pose(I.slice(0, i2 + 1)); e2.reponse = cle("Revenu imposable");
      var B = d.bareme.map(function (b) { var l = { de: bas / 100, a: isFinite(b[0]) ? "à " + M().affiche(b[0]).replace(/,00$/, "") : "et plus", haut: b[0] / 100, taux: b[1], part: Math.max(0, Math.min(q, b[0]) - bas) }; l.montant = l.part * b[1] / 10000; bas = b[0]; return l; });
      x.etape("Quel impôt sur le revenu ?", "On divise le revenu par le nombre de parts, on applique le barème par tranches, puis on multiplie par les parts. On retire enfin l'impôt que les autres revenus auraient payé seuls.", "ir"); var e3 = x.derniere();
      x.calcul("q", "Revenu par part", "MAX(0,{" + e2.reponse + "})/" + (D.plafonne ? par : "{parts}"), q, "eur", "Revenu imposable ÷ " + (D.plafonne ? par + (par > 1 ? " parts" : " part") + ", car l'avantage du quotient familial est plafonné" : "nombre de parts"))
        .tableau({ cle: "b", totaux: ["part", "montant"], totalNom: "Impôt par part", colonnes: [{ cle: "de", nom: "Tranche, de", format: "euros", fixe: true }, { cle: "a", nom: "à" }, { cle: "part", nom: "Revenu dans la tranche", format: "eur", formule: function (l) { return "MAX(0," + (isFinite(l.haut) ? "MIN({q}," + l.haut + ")" : "{q}") + "-[de])"; } }, { cle: "taux", nom: "Taux", format: "pct", fixe: true }, { cle: "montant", nom: "Impôt", format: "eur", formule: "[part]*[taux]" }], lignes: B, comment: "impôt de la tranche = revenu dans la tranche × taux." });
      t.pose(I.slice(i2 + 1)); e3.reponse = cle("Impôt sur le revenu");
    }
    x.etape("Que reste-t-il au dirigeant ?", vise ? "C'est ce que le dirigeant garde, tout payé. On le compare au revenu visé." : "C'est le seul montant qui compte pour comparer : ce que le dirigeant garde, tout payé.", "net");
    var N = [["", "Rémunération nette", s.remuneration]].concat(P.net.lignes.slice(1, -1)), f = "", ouvre = [];
    N.forEach(function (l) { var k = t.cle(l[1]); if (!k) { k = "z" + ouvre.length; ouvre.push(1); x.donnee(k, l[1], l[2], "eur", "Montant du scénario retenu"); t.retient(l[1], k, l[2]); } f += (l[0] === "−" ? "-" : f ? "+" : "") + "{" + k + "}"; });
    x.resultat("net", "Revenu disponible", f, s.net);
    if (!cherche || !s.dividende) x.calcul("mois", "Soit par mois", "ROUND({net}/12,2)", Math.round(s.net / 12));   // sinon, c'est le revenu visé, déjà donné par mois
    t.retient("Revenu disponible", "net", s.net);
    if (p.cible) x.calcul("ecartCible", "Écart avec le revenu visé", "{net}-{cible}", s.net - p.cible, "eur", !vise ? "{net} − {cible}. Même en distribuant tout, le revenu visé n'est pas atteint" : cherche && s.dividende ? "{net} − {cible}" : "{net} − {cible}");
    if (cherche && s.dividende) {   // la borne trouvée par le moteur : un centime de plus ne suffit pas
      var moins = MR.repartition(s.forme, MR.decidee(s), p, s.reserve + 1).net;
      if (moins < p.cible) x.texte("Contre-épreuve de l'outil : un centime de plus laissé dans la société donnerait " + eu(moins) + ", sous le revenu visé.");
    }
    var V = d.versements, kv = function (n) { return t.cle(n) ? "{" + t.cle(n) + "}" : "0"; }, perso = s.cotisationsPersonnelles, per = s.per.versement;
    x.etape("Que reçoit le dirigeant, et quand ?", "La rémunération arrive chaque mois ; le dividende, en une fois, après l'assemblée. Un revenu moyen sur l'année n'est donc pas ce qui arrive chaque mois.", s.remuneration ? "vMois" : s.dividende ? "vApres" : "vTotal");
    if (s.dividende) x.calcul("vAcompte", "Acompte de 12,8 % sur le dividende", "ROUND(" + kv("Dividende brut") + "*12.8%,2)", V.acompte);
    if (!V.solde) x.calcul("vRetenue", "Impôt sur la rémunération", kv("Impôt sur le revenu") + (s.dividende ? "-{vAcompte}" : ""), V.retenue);
    else x.donnee("vRetenue", "Impôt sur la rémunération", V.retenue, "eur", "Barème appliqué à la rémunération et aux autres revenus, sans le dividende");
    x.calcul("vAn", "Rémunération reçue sur l'année", kv("Rémunération nette") + "-{vRetenue}", V.annee)
      .calcul("vMois", "Net reçu chaque mois", "ROUND({vAn}/12,2)", V.mois, "eur", null, true);
    if (s.dividende) x.calcul("vApres", "Dividende net, après l'assemblée", kv("Dividende brut") + "-" + kv("Prélèvements sociaux") + "-{vAcompte}", V.apres);
    if (V.solde) x.calcul("vSolde", V.solde < 0 ? "Trop-prélevé remboursé" : "Solde d'impôt à payer", V.solde < 0 ? "{vRetenue}" + (s.dividende ? "+{vAcompte}" : "") + "-" + kv("Impôt sur le revenu") : kv("Impôt sur le revenu") + "-{vRetenue}" + (s.dividende ? "-{vAcompte}" : ""), Math.abs(V.solde), "eur", "Avec le solde de l'impôt de l'année");
    x.calcul("vTotal", "Total sur l'année", "{vAn}" + (perso ? "-" + kv("Cotisations payées par le gérant") : "") + (per ? "-" + kv("Versement PER") : "") + (s.dividende ? "+{vApres}" : "") + (V.solde ? (V.solde < 0 ? "+" : "-") + "{vSolde}" : ""), s.net, "eur", "Le revenu disponible de l'étape précédente");
    if (V.manque) x.calcul("vMoyenne", "Moyenne par mois sur l'année", "ROUND({net}/12,2)", V.moyenne).calcul("vManque", "Manque chaque mois, avant le dividende", "{vMoyenne}-{vMois}", V.manque);
    if (V.texte) x.texte(V.texte);
    if (cherche) x.etape("Que reste-t-il dans la société ?", "Le revenu visé est atteint sans tout distribuer : le reste demeure disponible dans la société.", "reserve").resultat("reserve", "Laissé dans la société", "{apresIs}-{div}", s.reserve);
    else if (p.cible && P.reserve) etape("reserve", "Que reste-t-il dans la société ?", vise ? "Il faut tout distribuer pour atteindre le revenu visé." : "Tout est distribué, et le revenu visé n'est pas atteint.", "Laissé dans la société");
    var C = d.colonnes.map(function (y) { var z = y.s; return { nom: y.nom + (z === s ? ", retenu" : ""), cout: z.cout, rem: z.remuneration, div: z.dividende, pr: z.ps + z.ir + (z.cotisationsPersonnelles || 0) + (z.per.versement || 0), net: z.net, reserve: z.reserve || 0 }; });
    x.etape("Une autre répartition serait-elle meilleure ?", vise ? "L'outil refait le même calcul pour chaque scénario. Le revenu visé étant atteint, on compare ce qui reste dans la société." : "L'outil refait le même calcul pour chaque scénario. On compare le revenu disponible, à somme dépensée égale.", d.colonnes.length + " scénarios")
      .tableau({ cle: "sc", colonnes: [{ cle: "nom", nom: "Scénario" }, { cle: "cout", nom: "Rémunération chargée", format: "eur", fixe: true }, { cle: "rem", nom: "Rémunération nette", format: "eur", fixe: true }, { cle: "div", nom: "Dividende brut", format: "eur", fixe: true }, { cle: "pr", nom: "Prélevé au dirigeant", format: "eur", fixe: true }, { cle: "net", nom: "Revenu disponible", format: "eur", formule: "[rem]+[div]-[pr]" }, { cle: "reserve", nom: "Laissé en société", format: "eur", fixe: true }], lignes: C,
        comment: "revenu disponible = rémunération nette + dividende brut − prélevé au dirigeant (impôt, prélèvements sociaux, cotisations personnelles et versement d'épargne retraite). Les montants en noir sont calculés par l'outil, de la même façon pour chaque scénario." });
    return x.attention(c.alertes).references(["CGI, art. 197 : barème de l'impôt sur le revenu ; art. 219 : impôt sur les sociétés ; art. 200 A : imposition des dividendes ; art. 117 quater : acompte de 12,8 % et dispense.", "Code de commerce, art. L. 232-13 : dividende payé neuf mois au plus après la clôture.", "CSS, art. L. 131-6 : cotisations des indépendants et part des dividendes au-delà de 10 %."]);
  };

  R["transmission"] = function (d, c) {
    var h = d.h, S = d.participations, B = d.droits, fini = function (v) { return typeof v === "number" && isFinite(v) ? v : 0; }, meilleur = fini(d.pp.total) < fini(d.np.total) ? "pp" : "np", G = { np: d.np, pp: d.pp };
    var prog = function (v, b, cle) { return b.map(function (t, i) { var de = i ? b[i - 1].jusqua : 0; return "MAX(0," + (isFinite(t.jusqua) ? "MIN(" + v + "," + t.jusqua + ")" : v) + "-" + de + ")*{" + cle + ".taux." + (i + 1) + "}"; }).join("+"); };
    var x = classeur(c, { titre: "Transmission d'entreprise", onglet: "Transmission", fichier: ["Transmission", d.holding, d.dossier], dossier: d.dossier, infos: [["Société transmise", d.holding], ["Date d'évaluation", d.date]],
      question: "Que valent les titres donnés, et combien coûte la donation ?", reponse: meilleur + ".total", reponseNom: "coût le plus bas, donation en " + (meilleur === "np" ? "nue-propriété" : "pleine propriété"),
      conclusion: "Les valeurs reposent sur les informations communiquées et les hypothèses retenues. Elles restent soumises à la validation du dirigeant et du notaire." });
    x.donnee("dettes", "Dettes de la société transmise", h.dettes, "euros", "Bilan").donnee("decote", "Décote : " + d.decH.nom.charAt(0).toLowerCase() + d.decH.nom.slice(1), d.tauxDecote, "pctFin", "Choisie dans l'outil").donnee("part", "Part du capital donnée", d.part, "pctFin", "Projet de donation")
      .donnee("enfants", "Nombre d'enfants", d.enfants, "nb", "Projet de donation").donnee("tnp", "Valeur de la nue-propriété", d.np.fraction, "pctFin", "Selon l'âge du donateur" + (d.age === null ? "" : ", " + d.age + " ans") + " : CGI, art. 669")
      .donnee("anterieur", "Donations de moins de quinze ans, par enfant", d.anterieur, "euros", "Actes antérieurs");
    if (d.dutreil) x.donnee("txD", "Taux d'exonération Dutreil", d.tauxDutreil, "pctFin", "CGI, art. 787 B").donnee("clause", "Statuts : vote de l'usufruitier limité à l'affectation des bénéfices, confirmé", d.clause ? "Oui" : "Non", "txt", "Statuts de la société dont les titres sont donnés ; condition du Dutreil en nue-propriété (CGI, art. 787 B)");
    if (d.remise) x.donnee("remise", "Remise du notaire au-delà de 100 000 €", d.remise, "pctFin", "Accord du notaire");
    x.tableau({ cle: "b", titre: "Barème des droits en ligne directe", colonnes: [{ cle: "nom", nom: "Tranche", large: 2 }, { cle: "taux", nom: "Taux", format: "pctFin" }], lignes: B.map(function (t, i) { return { nom: (i ? "De " + M().affiche(B[i - 1].jusqua * 100).replace(/,00$/, "") : "Jusqu'à ") + (isFinite(t.jusqua) ? (i ? " à " : "") + M().affiche(t.jusqua * 100).replace(/,00$/, "") + " €" : " € et plus"), taux: t.taux }; }) })
      .tableau({ cle: "e", titre: "Barème des émoluments du notaire", colonnes: [{ cle: "nom", nom: "Tranche", large: 2 }, { cle: "taux", nom: "Taux", format: "pctFin" }], lignes: d.bareme.map(function (t, i) { return { nom: (i ? "De " + M().affiche(d.bareme[i - 1].jusqua * 100).replace(/,00$/, "") : "Jusqu'à ") + (isFinite(t.jusqua) ? (i ? " à " : "") + M().affiche(t.jusqua * 100).replace(/,00$/, "") + " €" : " € et plus"), taux: t.taux }; }) });
    S.forEach(function (p, k) {
      var r = p.resultat, s = p.societe, a = "s" + k, v = r.valeur, exp = s.type === "exploitation";
      x.etape("Que vaut " + (s.nom || "la société " + (k + 1)) + " ?", exp ? "Un acheteur paie une capacité à gagner de l'argent. On part donc d'un résultat normal, moyenné sur plusieurs exercices, que l'on multiplie." : "Une société immobilière vaut ce que vaut son bien, plus ce qu'elle possède, moins ce qu'elle doit.", v === null ? "Données à compléter" : a + "m");
      if (v === null) { x.donnee(a + "m", "Valeur de la participation", 0, "euros", "Des données manquent dans l'outil"); return; }
      if (exp) {
        var E = p.ex.map(function (e, i) { return { nom: "Exercice " + (i + 1), poids: e.poids || 0, ca: e.ca, ebe: e.ebe, ae: r.ajoutsEbe[i], rex: e.rex, ar: r.ajoutsRex[i] }; });
        x.tableau({ cle: a + "e", colonnes: [{ cle: "nom", nom: "Exercice" }, { cle: "poids", nom: "Poids", format: "nb" }, { cle: "ca", nom: "Chiffre d'affaires", format: "euros" }, { cle: "ebe", nom: "EBE", format: "euros" }, { cle: "ae", nom: "Retraitements de l'EBE", format: "euros" }, { cle: "rex", nom: "Résultat d'exploitation", format: "euros" }, { cle: "ar", nom: "Retraitements du résultat", format: "euros" }], lignes: E,
          comment: "l'EBE est l'excédent brut d'exploitation. Les retraitements ramènent la rémunération, le loyer et les éléments exceptionnels à un niveau normal ; leur détail est dans l'outil. Un exercice récent pèse plus lourd." + (p.source ? " " + p.source : "") });
        var moy = function (cle, nom2, col, aj, val2) { var l = E.map(function (e, i) { return typeof e[col] === "number" ? i + 1 : 0; }).filter(Boolean);
          x.calcul(a + cle, nom2, "(" + l.map(function (i) { return "({" + a + "e." + col + "." + i + "}" + (aj ? "+{" + a + "e." + aj + "." + i + "}" : "") + ")*{" + a + "e.poids." + i + "}"; }).join("+") + ")/(" + l.map(function (i) { return "{" + a + "e.poids." + i + "}"; }).join("+") + ")", val2, "euros", "Moyenne des exercices" + (aj ? ", retraitements compris" : "") + ", pondérée par leur poids"); };
        var m = s.methode, avecEbe = m === "ebe" || m === "moyenne", avecRex = m === "rex" || m === "moyenne", n = p.mult;
        if (m !== "ca") x.donnee(a + "df", "Dettes financières", r.dettesFin.valeur, "euros", "Dernier bilan").donnee(a + "tr", "Trésorerie nette", r.treso.valeur, "euros", "Dernier bilan").calcul(a + "dn", "Dette nette", "{" + a + "df}-{" + a + "tr}", r.detteNette, "euros", "Dettes financières − trésorerie ; un montant négatif s'ajoute à la valeur");
        if (avecEbe) { x.donnee(a + "me", "Multiple de l'EBE", n.ebe, "dec", "Pratique du secteur, choisi dans l'outil"); moy("ebe", "EBE normatif moyen", "ebe", "ae", r.moyennes.ebeNormatif.valeur); x.calcul(a + "ve", "Valeur par l'EBE", "{" + a + "me}*{" + a + "ebe}-{" + a + "dn}", r.methodes.ebe, "euros"); }
        if (avecRex) { x.donnee(a + "mr", "Multiple du résultat d'exploitation", n.rex, "dec", "Pratique du secteur, choisi dans l'outil"); moy("rex", "Résultat d'exploitation normatif moyen", "rex", "ar", r.moyennes.rexNormatif.valeur); x.calcul(a + "vr", "Valeur par le résultat", "{" + a + "mr}*{" + a + "rex}-{" + a + "dn}", r.methodes.rex, "euros"); }
        if (m === "ca") { x.donnee(a + "mc", "Multiple du chiffre d'affaires", n.ca, "dec", "Pratique du secteur, choisi dans l'outil"); moy("ca", "Chiffre d'affaires moyen", "ca", null, r.moyennes.ca.valeur); }
        x.calcul(a + "av", "Valeur retenue de la société", m === "ca" ? "{" + a + "mc}*{" + a + "ca}" : m === "moyenne" ? "({" + a + "ve}+{" + a + "vr})/2" : "{" + a + (m === "ebe" ? "ve" : "vr") + "}", r.avantDecote, "euros");
      } else {
        var bien = [];
        if (s.methode !== "expertise" && r.rendement !== null) { x.donnee(a + "l", "Loyer annuel", r.loyer, "euros", r.loyerDuCA ? "Chiffre d'affaires du dernier exercice" : "Bail").donnee(a + "t", "Taux de rendement attendu", p.taux, "pctFin", "Marché local, choisi dans l'outil").calcul(a + "vl", "Valeur par le loyer", "{" + a + "l}/{" + a + "t}", r.rendement, "euros"); bien.push("{" + a + "vl}"); }
        if (s.methode !== "rendement" && r.expertise !== null) { x.donnee(a + "x", "Valeur d'expertise", r.expertise, "euros", "Avis de valeur"); bien.push("{" + a + "x}"); }
        x.donnee(a + "ac", "Actif circulant", r.actifCirculant.valeur || 0, "euros", "Dernier bilan").donnee(a + "dt", "Dettes et provisions", (r.dettes.valeur || 0) + (r.provisions.valeur || 0), "euros", "Dernier bilan")
          .calcul(a + "b", "Valeur du bien", bien.length > 1 ? "(" + bien.join("+") + ")/2" : bien[0], r.bien, "euros", bien.length > 1 ? "Moyenne des deux valeurs" : null)
          .calcul(a + "av", "Actif net réévalué", s.plancher ? "MAX(0,{" + a + "b}+{" + a + "ac}-{" + a + "dt})" : "{" + a + "b}+{" + a + "ac}-{" + a + "dt}", r.avantDecote, "euros");
      }
      if (p.decote) x.donnee(a + "d", "Décote", p.decote, "pctFin", "Choisie dans l'outil");
      x.donnee(a + "p", "Part détenue", p.det, "pctFin", "Statuts").resultat(a + "m", "Valeur de la participation", "{" + a + "av}" + (p.decote ? "*(1-{" + a + "d})" : "") + "*{" + a + "p}", p.montant, "euros");
    });
    var A = d.actifs.map(function (y) { return { nom: y.libelle, montant: fini(y.montant), ok: y.eligible ? 1 : 0, oui: y.eligible ? "Oui" : "Non" }; });
    x.etape("Que valent les titres transmis ?", "On additionne ce que possède la société, on retire ses dettes, puis la décote. On ne retient que la part donnée.", "quote")
      .tableau({ cle: "a", totaux: ["montant"], totalNom: "Total des actifs", colonnes: [{ cle: "nom", nom: "Actif", large: 3 }, { cle: "montant", nom: "Valeur", format: "euros", formule: function (l, i) { return i < S.length ? "{s" + i + "m}" : null; } }, { cle: "oui", nom: "Éligible au Dutreil" }], lignes: A })
      .calcul("avant", "Valeur avant décote", "{a.montant.total}-{dettes}", h.avantDecote, "euros").calcul("valeur", "Valeur des titres", "{avant}*(1-{decote})", h.valeur, "euros").calcul("quote", "Quote-part donnée", "{valeur}*{part}", fini(h.quotePart), "euros");
    if (d.dutreil) x.etape("Quelle part échappe aux droits ?", "L'engagement Dutreil exonère les trois quarts de la valeur, mais seulement pour les actifs affectés à l'activité. En nue-propriété, il faut aussi que les statuts limitent le vote de l'usufruitier à l'affectation des bénéfices" + (d.clause ? " : c'est confirmé." : ". Ce n'est pas confirmé : la nue-propriété est chiffrée sans exonération."), "exo")
      .calcul("ratio", "Part éligible", "IF({a.montant.total}>0,MAX(0,MIN(1,SUMIF({a.oui},\"Oui\",{a.montant})/{a.montant.total})),0)", h.ratioDutreil, "pctFin", "Actifs éligibles ÷ {a.montant.total}").calcul("exo", "Part exonérée", "{ratio}*{txD}", d.pp.abattementDutreil, "pctFin");
    var ab = d.dutreil ? "{exo}" : "0", siClause = function (k, f) { return d.dutreil && k === "np" ? "IF({clause}=\"Oui\"," + f + ",0)" : f; }, col = [{ cle: "np", nom: "Nue-propriété" }, { cle: "pp", nom: "Pleine propriété" }];
    var l = function (cle, nom2, f, v, comment, fort) { return { cle: cle, nom: nom2, format: "euros", formule: function (k) { return typeof f === "function" ? f(k.cle) : f.replace(/@/g, k.cle + "."); }, valeur: function (k) { return fini(v(G[k.cle])); }, comment: comment, fort: fort }; };
    x.etape("Combien de droits à payer ?", "Donner la nue-propriété réduit la base ; donner la pleine propriété avant 70 ans, avec un engagement Dutreil, peut diviser les droits par deux. On compare les deux.", meilleur + ".droits")
      .calcul("dispo", "Abattement encore disponible, par enfant", "MAX(0,100000-{anterieur})", d.np.abattementDispo, "euros", "100 000 € − {anterieur}").calcul("deja", "Tranches déjà utilisées, par enfant", "MAX(0,{anterieur}-100000)", d.np.taxableAnterieur, "euros", "{anterieur} − 100 000 €, sans descendre sous zéro");
    var R790 = function (k) { return G[k].reduction790ParEnfant ? "0.5" : "0"; };
    x.grille({ nom: "Donation", colonnes: col, lignes: [l("exo", "Exonération Dutreil", function (k) { return siClause(k, "{quote}*" + ab); }, function (g) { return g.exonereDutreil; }, "{quote} × part exonérée" + (d.dutreil && !d.clause ? " ; zéro en nue-propriété, clause des statuts non confirmée" : "")),
      l("imposable", "Valeur imposable", function (k) { return "({quote}-{" + k + ".exo})" + (k === "np" ? "*{tnp}" : ""); }, function (g) { return g.imposable; }, "Valeur après exonération ; en nue-propriété, × {tnp}"),
      l("enfant", "Part de chaque enfant", "{@imposable}/{enfants}", function (g) { return g.parEnfant; }, "Valeur imposable ÷ {enfants}"),
      l("taxable", "Taxable par enfant", "MAX(0,{@enfant}-{dispo})", function (g) { return g.taxableParEnfant; }, "Part de l'enfant − {dispo}, sans descendre sous zéro"),
      l("bruts", "Droits par enfant, avant réduction", function (k) { return prog("({deja}+{" + k + ".taxable})", B, "b") + (d.anterieur > 100000 ? "-(" + prog("{deja}", B, "b") + ")" : ""); }, function (g) { return g.droitsBrutsParEnfant; }, "Barème des droits, tranche par tranche (partie 30)"),
      l("elig", "Dont droits sur la fraction éligible", function (k) { return d.dutreil ? siClause(k, prog("({deja}+MAX(0,{quote}*{ratio}*(1-{txD})" + (k === "np" ? "*{tnp}" : "") + "/{enfants}-{dispo}))", B, "b") + (d.anterieur > 100000 ? "-(" + prog("{deja}", B, "b") + ")" : "")) : "0"; }, function (g) { return g.droitsEligiblesParEnfant; }, "Même barème, sur la fraction éligible, taxée en premier"),
      l("red", "Réduction de 50 %", function (k) { return "{" + k + ".elig}*" + R790(k); }, function (g) { return g.reduction790ParEnfant; }, "Pleine propriété, engagement Dutreil et donateur de moins de 70 ans : 50 % des droits éligibles ; sinon zéro"),
      l("droits", "= Droits de donation, tous les enfants", "({@bruts}-{@red})*{enfants}", function (g) { return g.droits; }, "(Droits − réduction) × {enfants}", true)] });
    x.etape("Quel est le coût total ?", "Le notaire est payé selon un barème, sur la valeur en pleine propriété, dans les deux cas.", meilleur + ".total")
      .grille({ nom: "Donation", colonnes: col, lignes: [l("ht", "Émoluments du notaire HT", function () { return prog("{quote}", d.bareme, "e") + (d.remise ? "-{remise}*(" + prog("{quote}", d.bareme, "e") + "-(" + prog("MIN({quote},100000)", d.bareme, "e") + "))" : ""); }, function (g) { return g.emoluments.ht; }, "Barème des émoluments sur {quote}" + (d.remise ? ", moins la remise" : "")),
        l("tva", "TVA sur les émoluments", "{@ht}*20%", function (g) { return g.emoluments.tva; }, "20 % des émoluments"), l("total", "= Coût total de la donation", "{@droits}+{@ht}+{@tva}", function (g) { return g.total; }, "Droits + émoluments + TVA", true)] });
    return x.attention(c.alertes).references(["CGI, art. 777 et 779 : barème et abattement ; art. 669 : nue-propriété ; art. 787 B : engagement Dutreil ; art. 790 : réduction de 50 %.", "BOI-ENR-DMTG-20-30-20-50 : réduction et exonération partielle."]);
  };

  R["juridique-annuel"] = function (d, c) {
    var r = d.r, A = r.associes.filter(function (o) { return o.parts || o.a.nom.trim(); });
    var x = classeur(c, { titre: "Affectation du résultat", onglet: "Affectation du résultat", fichier: ["Juridique annuel", d.cloture.replace(/\//g, "-"), d.societe], infos: [["Société", d.societe], ["Forme", d.forme.nom], ["Exercice clos le", d.cloture]],
      question: "Comment affecter le résultat de l'exercice, et combien peut-on distribuer ?", reponse: "nouveau", reponseNom: "report à nouveau après affectation" });
    x.tableau({ cle: "cp", titre: "Capitaux propres à la clôture", totaux: ["montant"], totalNom: "Total des capitaux propres", colonnes: [{ cle: "nom", nom: "Poste", large: 3 }, { cle: "compte", nom: "Compte" }, { cle: "montant", nom: "Montant", format: "eur" }], lignes: d.cp.map(function (y) { return { nom: y[1], compte: y[2], montant: r[y[0]] }; }) });
    var P = {}; d.cp.forEach(function (y, i) { P[y[0]] = "{cp.montant." + (i + 1) + "}"; });
    if (r.prelev) x.donnee("prelev", "Prélèvement sur les réserves", r.prelev, "eur", "Décision des associés");
    x.donnee("autres", "Versement aux autres réserves", r.versAutres, "eur", "Décision des associés").donnee("div", "Dividendes", r.dividendes, "eur", "Décision des associés");
    if (d.forme.legale) x.etape("Faut-il doter la réserve légale ?", "La loi oblige à garder 5 % du bénéfice, jusqu'à ce que la réserve atteigne 10 % du capital. Les pertes passées se retirent d'abord.", "dot")
      .calcul("base", "Bénéfice, moins les pertes antérieures", "MAX(0,MAX(0," + P.resultat + ")-MAX(0,-" + P.ran + "))", r.baseLegale, "eur", "Résultat de l'exercice − report à nouveau débiteur, sans descendre sous zéro")
      .calcul("plafond", "Dotation encore possible", "MAX(0,ROUND(" + P.capital + "*10%,2)-" + P.legale + ")", r.plafond, "eur", "10 % du capital − réserve légale déjà constituée").calcul("min", "Dotation obligatoire", "MIN(ROUND({base}*5%,2),{plafond})", r.dotMin, "eur", "5 % de : {base}, dans la limite de : {plafond}");
    else x.etape("Faut-il doter la réserve légale ?", "Cette forme de société n'y est pas tenue.", "dot");
    if (r.dotSaisie || !d.forme.legale) x.donnee("dot", "Dotation retenue", r.dot, "eur", r.dotSaisie ? "Saisie dans l'outil" : "Aucune obligation"); else x.calcul("dot", "Dotation retenue", "{min}", r.dot);
    x.etape("Combien peut-on distribuer ?", "Le bénéfice distribuable comprend le résultat et le report à nouveau, moins la réserve légale. Distribuer plus serait un dividende fictif.", "distribuable")
      .calcul("distribuable", "Bénéfice distribuable", "MAX(0," + P.resultat + "+" + P.ran + "-{dot})", r.distribuable, "eur", "Résultat + report à nouveau − {dot}, sans descendre sous zéro")
      .calcul("ecart", "Marge après les dividendes décidés", "{distribuable}" + (r.prelev ? "+{prelev}" : "") + "-{div}", r.distribuable + r.prelev - r.dividendes, "eur", "Un montant négatif interdit la distribution")
      .etape("Comment répartir le résultat ?", "Tout ce qui est à répartir doit avoir une destination. Le reste va au report à nouveau.", "nouveau")
      .calcul("total", "Total à répartir", P.resultat + "+" + P.ran + (r.prelev ? "+{prelev}" : ""), r.total, "eur", "Résultat + report à nouveau antérieur" + (r.prelev ? " + {prelev}" : ""))
      .resultat("nouveau", "Report à nouveau après affectation", "{total}-{dot}-{autres}-{div}", r.nouveauRan).calcul("apres", "Capitaux propres après distribution", "{cp.montant.total}-{div}", r.cpApres);
    if (r.parts && r.dividendes) x.etape("Que reçoit chaque associé ?", "Le dividende se partage selon les parts. Les centimes restants vont aux plus forts restes, pour que le total tombe juste.", "as.dividende.total")
      .tableau({ cle: "as", totaux: ["parts", "dividende"], totalNom: "Total", colonnes: [{ cle: "nom", nom: "Associé", large: 2 }, { cle: "parts", nom: "Parts", format: "nb" }, { cle: "arrondi", nom: "Centimes d'arrondi", format: "eur", fixe: true }, { cle: "dividende", nom: "Dividende", format: "eur", formule: "ROUND({div}*[parts]/{as.parts.total},2)+[arrondi]" }], lignes: A.map(function (o) { return { nom: o.a.nom || "Associé", parts: o.parts, arrondi: o.arrondi, dividende: o.dividende }; }), comment: "dividende = dividendes × parts ÷ total des parts." });
    if (A.some(function (o) { return o.ouverture || o.apports || o.retraits || o.interets; })) x.etape("Où en sont les comptes courants ?", "Un compte courant est une dette de la société envers l'associé. Pour une personne physique, il ne doit jamais devenir débiteur.", "cc.cloture.total")
      .tableau({ cle: "cc", totaux: ["cloture"], totalNom: "Total", colonnes: [{ cle: "nom", nom: "Associé" }, { cle: "ouverture", nom: "Ouverture", format: "eur" }, { cle: "apports", nom: "Apports", format: "eur" }, { cle: "retraits", nom: "Retraits", format: "eur" }, { cle: "interets", nom: "Intérêts", format: "eur" }, { cle: "cloture", nom: "Clôture", format: "eur", formule: "[ouverture]+[apports]-[retraits]+[interets]" }], lignes: A.map(function (o) { return clone(o, { nom: o.a.nom || "Associé" }); }), comment: "clôture = ouverture + apports − retraits + intérêts." });
    // Une ligne d'écriture par destination ; celle qui réunit deux mouvements suit leur différence.
    var ligne = function (nom) { return function (e) { return e.libelle.slice(-nom.length) === nom; }; }, credit = "Report à nouveau créditeur", debit = "Report à nouveau débiteur", ranLiens = [];
    if ((r.ran < 0) === (r.nouveauRan < 0)) ranLiens.push([P.ran + "-{nouveau}", r.ran - r.nouveauRan, ligne(r.ran < 0 ? debit : credit)]);
    else ranLiens.push([P.ran, r.ran, ligne(r.ran < 0 ? debit : credit)], ["{nouveau}", r.nouveauRan, ligne(r.nouveauRan < 0 ? debit : credit)]);
    return finit(x, c, [[P.resultat, r.resultat, ligne(r.resultat < 0 ? "Perte affectée" : "Bénéfice affecté")], ["dot", r.dot, ligne("Réserve légale")], ["{autres}" + (r.prelev ? "-{prelev}" : ""), r.versAutres - r.prelev, ligne("Autres réserves")],
      ["div", r.dividendes, ligne("Dividendes à payer")]].concat(ranLiens), ["Code de commerce, art. L. 232-10 : réserve légale ; art. L. 232-11 : bénéfice distribuable ; art. L. 232-12 : dividendes."]);
  };

  // ==================== Contrôles et analyses ====================
  R["recap-ca3"] = function (r, c) {
    var L = r.lignes.filter(function (l) { return !l.vide; }), T = { B: 2000, C: 1000, D: 550, E: 210, F: 850 }, N = { B: "Base 20 %", C: "Base 10 %", D: "Base 5,5 %", E: "Base 2,1 %", F: "Base 8,5 %" };
    var K = Object.keys(T).filter(function (k) { return r.total[k]; }), th = somme(K.map(function (k) { return { v: r.tva[k] }; }), "v");
    var V = L.map(function (l) { var k = l.cols, o = clone(k, { nom: l.libelle, autres: k.G + k.H + k.I, ded: k.L + k.M + k.N, J: k.J }); o.ecart = o.K - o.ded - o.Q - o.O + o.P; return o; });
    var x = classeur(c, { titre: "Récapitulatif des déclarations de TVA" + (r.cadre ? " " + r.cadre.annee : ""), onglet: "Récapitulatif TVA", fichier: ["Recapitulatif TVA", r.cadre ? r.cadre.annee : ""], infos: [["Déclarations lues", String(L.length)]], question: "La TVA déclarée correspond-elle au chiffre d'affaires déclaré ?", reponse: "ecart", reponseNom: "écart à expliquer" });
    x.tableau({ cle: "b", titre: "Bases hors taxe déclarées", totaux: K.concat(["autres"]), totalNom: "Total", colonnes: [{ cle: "nom", nom: "Période" }].concat(K.map(function (k) { return { cle: k, nom: N[k], format: "eur" }; }), [{ cle: "autres", nom: "Autres taux et non taxé", format: "eur" }]), lignes: V })
      .donnee("declaree", "TVA déclarée sur ces mêmes bases", r.tvaDeclaree, "eur", "Lignes 08, 09, 9B, 10 et 11, hors acquisitions intracommunautaires");
    x.etape("Quel chiffre d'affaires a été déclaré ?", "On additionne toutes les périodes : c'est ce total que l'on rapprochera de la comptabilité.", "t.J.total")
      .tableau({ cle: "t", totaux: ["J", "K", "ded", "Q", "O", "P"], totalNom: "Total", colonnes: [{ cle: "nom", nom: "Période" }, { cle: "J", nom: "Total des bases", format: "eur", formule: function (l, i) { return K.concat(["autres"]).map(function (k) { return "{b." + k + "." + (i + 1) + "}"; }).join("+"); } }, { cle: "K", nom: "TVA brute", format: "eur" }, { cle: "ded", nom: "TVA déductible", format: "eur" }, { cle: "Q", nom: "Crédit reporté", format: "eur" }, { cle: "O", nom: "TVA à payer", format: "eur" }, { cle: "P", nom: "Crédit de TVA", format: "eur" }], lignes: V, comment: "total des bases = somme des bases de la période. TVA à payer ou crédit = TVA brute − TVA déductible − crédit reporté." })
      .calcul("arith", "Contrôle des déclarations, attendu à zéro", "{t.K.total}-{t.ded.total}-{t.Q.total}-{t.O.total}+{t.P.total}", somme(V, "ecart"), "eur", "TVA brute − déductible − crédit reporté − TVA à payer + crédit de TVA")
      .etape("Quelle TVA ces bases auraient-elles dû donner ?", "On recalcule la taxe à partir des bases, taux par taux. La TVA se déclare à l'euro : chaque total est arrondi.", K.length ? "th" : "0,00 €");
    K.forEach(function (k) { x.calcul("v" + k, "TVA à " + N[k].slice(5), "ROUND({b." + k + ".total}*" + T[k] / 100 + "%,0)", r.tva[k]); });
    x.calcul("th", "TVA théorique", K.map(function (k) { return "{v" + k + "}"; }).join("+") || "0", th, "eur", K.length ? null : "Aucune base taxée");
    x.etape("Y a-t-il un écart ?", "Quelques euros viennent des arrondis de chaque déclaration. Au-delà, un taux ou une base est à revoir.", "ecart").resultat("ecart", "TVA déclarée moins TVA théorique", "{declaree}-{th}", r.tvaDeclaree - th);
    var S = r.credits || { reports: [], reserves: [] }, per = racine.MoteurCA3 && racine.MoteurCA3.libellePeriode, oublis = S.reports.filter(function (y) { return !y.ok; }).length;
    if (S.reports.length) x.etape("Chaque crédit de TVA a-t-il été repris ?", "Le crédit à reporter (ligne 27) se reprend en ligne 22 de la déclaration suivante. Oublié, il manque aux déductions.", !oublis ? "Oui" : oublis + (oublis > 1 ? " écarts à expliquer" : " écart à expliquer"))
      .tableau({ cle: "cr", colonnes: [{ cle: "nom", nom: "Déclaration" }, { cle: "credit", nom: "Crédit à reporter (l. 27)", format: "eur" }, { cle: "sur", nom: "Déclaration suivante" }, { cle: "repris", nom: "Crédit repris (l. 22)", format: "eur" }, { cle: "ecart", nom: "Non repris", format: "eur", formule: "[credit]-[repris]" }, { cle: "suite", nom: "Conclusion" }],
        lignes: S.reports.map(function (y) { return { nom: per(y.de.periode), credit: y.credit, sur: per(y.vers.periode), repris: y.repris, ecart: y.ecart, suite: y.ok ? "Repris" : y.repare ? (y.ecart > 0 ? "Repris en " + per(y.repare.periode) : "Crédit de " + (y.reprend || [y.repare]).map(function (z) { return per(z.periode); }).join(" et ")) : y.ecart > 0 ? "Non reporté" : "Repris en trop" }; }), comment: "non repris = crédit à reporter − crédit repris ; un écart d'un euro au plus vient des arrondis." });
    return x.attention(r.alertes.concat(S.reserves)).references(["CGI, art. 287 : déclaration de TVA ; art. 1724 : arrondi à l'euro."].concat(S.reports.length ? ["Notice 3310-CA3, ligne 27 : crédit à reporter ligne 22 de la prochaine déclaration."] : []));
  };

  R["controle-coherence"] = function (d, c) {
    var s = d.seuils, T = d.lus, mots = ["Sans remarque", "À regarder", "Prioritaire"], sp = s.pct / 10000;
    var x = classeur(c, { titre: "Contrôle de cohérence " + d.exo, onglet: "Contrôle de cohérence", fichier: ["Controle de coherence", d.dossier], dossier: d.dossier, infos: [["Exercice", d.exo + " comparé à N-1"], ["Comptes lus", String(T.length)]],
      question: "Quels comptes ont trop changé d'une année à l'autre pour ne pas être expliqués ?", reponse: "nb", reponseNom: "comptes à justifier", conclusion: "Pour chaque compte à justifier : retrouver la cause de la variation, puis la noter au dossier." });
    x.donnee("sp", "Seuil de variation en %", s.pct, "pct", "Choisi dans l'outil").donnee("st", "Seuil en valeur, en % du total des soldes", d.sTotal, "pct", "Choisi dans l'outil").donnee("min", "Écart minimal", s.min || 0, "eur", "Choisi dans l'outil");
    x.etape("Que veut dire « trop changé » ?", "Un petit compte peut doubler sans importance ; un gros compte peut bouger de peu et peser lourd. On regarde donc deux seuils : en % et en valeur.", "seuil")
      .calcul("base", "Total des soldes, sans leur signe", "SUMPRODUCT(ABS({k.n}))", somme(T.map(function (l) { return { v: Math.abs(l.n) }; }), "v"), "eur", "Somme de la colonne " + d.exo + " du tableau suivant, sans les signes : charges et produits ne se compensent pas").calcul("seuil", "Seuil en valeur", "ROUND({base}*{st},2)", s.euros)
      .etape("Quels comptes dépassent ces seuils ?", "Au-delà des deux seuils, le compte est prioritaire. Au-delà d'un seul, il est à regarder.", "nb")
      .tableau({ cle: "k", abrege: true, totaux: ["n", "p"], totalNom: "Total", colonnes: [{ cle: "intitule", nom: "Intitulé" }, { cle: "compte", nom: "Compte" }, { cle: "n", nom: d.exo, format: "eur" }, { cle: "p", nom: "N-1", format: "eur" }, { cle: "v", nom: "Variation", format: "eur", formule: "ABS([n]-[p])" }, { cle: "vp", nom: "Variation en %", format: "pctFin", formule: "IF([p]=0,\"\",[v]/ABS([p]))" }, { cle: "etat", nom: "Conclusion", formule: function () { var A = "OR([p]=0,ROUND([v]-{sp}*ABS([p]),4)>0)", B = "AND({seuil}>0,[v]>{seuil})"; return "IF(OR([v]=0,[v]<{min}),\"" + mots[0] + "\",IF(AND(" + A + "," + B + "),\"" + mots[2] + "\",IF(OR(" + A + "," + B + "),\"" + mots[1] + "\",\"" + mots[0] + "\")))"; } }],
        lignes: T.map(function (l) { return clone(l, { vp: l.p ? l.v / Math.abs(l.p) : null, etat: mots[l.rang] }); }), comment: "variation = écart entre les deux soldes, sans le signe ; variation en % = variation ÷ solde N-1. Un compte sans solde N-1 est nouveau : il est toujours regardé." })
      .calcul("prio", "Comptes prioritaires", "COUNTIF({k.etat},\"Prioritaire\")", T.filter(function (l) { return l.rang === 2; }).length, "nb", "Nombre de lignes « Prioritaire »").calcul("reg", "Autres comptes à regarder", "COUNTIF({k.etat},\"À regarder\")", T.filter(function (l) { return l.rang === 1; }).length, "nb", "Nombre de lignes « À regarder »").resultat("nb", "Comptes à justifier", "{prio}+{reg}", T.filter(function (l) { return l.rang; }).length, "nb");
    if (d.anormaux.length) x.etape("Des soldes sont-ils du mauvais côté ?", "Un compte de charge créditeur ou un client créditeur mérite une explication, même sans variation.", d.anormaux.length + (d.anormaux.length > 1 ? " soldes anormaux" : " solde anormal"))
      .tableau({ cle: "z", colonnes: [{ cle: "intitule", nom: "Intitulé" }, { cle: "compte", nom: "Compte" }, { cle: "n", nom: d.exo, format: "eur", fixe: true }, { cle: "constat", nom: "Constat", large: 4 }], lignes: d.anormaux });
    return x.attention(c.alertes);
  };

  R["resultat-exceptionnel"] = function (E, c) {
    var rang = E.niveaux.map(function (n) { return n.cle; }).indexOf("exceptionnel") + 1, lignes = E.lignes.length > 0;
    var x = classeur(c, { titre: "Résultat exceptionnel", onglet: "Résultat exceptionnel", fichier: ["Resultat exceptionnel", E.fin.slice(6), E.dossier], dossier: E.dossier, infos: [["Exercice", "du " + E.debut + " au " + E.fin], ["Comptes relevés", String(E.comptes.length)]],
      question: "Que reste-t-il en résultat exceptionnel avec le nouveau plan comptable ?", reponse: "exc", reponseNom: "résultat exceptionnel après reclassement", conclusion: E.nb.trancher ? "Trancher les lignes restantes avant de passer l'écriture." : "Passer l'écriture de reclassement, puis compléter l'annexe si des lignes restent en exceptionnel." });
    x.etape("Quels comptes le plan ne prévoit-il plus, ou seulement sous condition ?", (E.exemple ? "Exemple fictif. " : "") + "Le résultat exceptionnel est réservé aux événements majeurs et inhabituels, aux écritures purement fiscales, à certains changements de méthode et aux corrections d'erreurs." + (E.anticipe ? " Application anticipée du nouveau plan : à vérifier dans l'annexe." : ""), E.comptes.length ? E.comptes.length + (E.comptes.length > 1 ? " comptes relevés" : " compte relevé") : "Aucun compte relevé");
    if (E.comptes.length) x.tableau({ cle: "xc", colonnes: [{ cle: "nom", nom: "Intitulé" }, { cle: "compte", nom: "Compte" }, { cle: "solde", nom: "Solde", format: "eur", fixe: true }, { cle: "etat", nom: "Au plan 2026", large: 2 }, { cle: "ref", nom: "Référence", large: 2 }], lignes: E.comptes, comment: "solde = crédit - débit, son effet sur le résultat : une charge est négative." });
    if (lignes) x.etape("Que devient chaque ligne ?", "La décision est prise ligne par ligne. Une ligne à trancher ne passe pas en écriture.", E.nb.trancher ? E.nb.trancher + (E.nb.trancher > 1 ? " lignes à trancher" : " ligne à trancher") : "Tout est tranché")
      .tableau({ cle: "xl", abrege: true, totaux: ["montant"], totalNom: "Total des lignes", colonnes: [{ cle: "libelle", nom: "Date et libellé" }, { cle: "compte", nom: "Compte" }, { cle: "montant", nom: "Montant", format: "eur" }, { cle: "decision", nom: "Décision", large: 2 }, { cle: "sens", nom: "Niveau de résultat", large: 2 }], lignes: E.lignes.map(function (l) { return clone(l, { libelle: l.date + " " + l.libelle }); }) });
    x.etape("Que reste-t-il à chaque niveau de résultat ?", "Un reclassement déplace un montant d'un niveau de résultat à un autre. Le résultat net ne bouge pas.", "exc")
      .tableau({ cle: "xn", totaux: ["avant", "effet", "apres"], totalNom: "Résultat net", colonnes: [{ cle: "nom", nom: "Niveau de résultat" }, { cle: "avant", nom: "Avant", format: "eur", fixe: true }, { cle: "effet", nom: "Effet", format: "eur", formule: function (n) { return !lignes ? "0" : "SUMIF({xl.sens},\"* vers " + n.court + "\",{xl.montant})-SUMIF({xl.sens},\"" + n.court + " vers *\",{xl.montant})"; } }, { cle: "apres", nom: "Après", format: "eur", formule: "[avant]+[effet]" }], lignes: E.niveaux,
        comment: "effet = montants qui rejoignent ce niveau, moins ceux qui le quittent." })
      .calcul("xnet", "Résultat net après reclassement", "{xn.apres.total}", E.net.apres, "eur", "Égal au résultat net avant")
      .resultat("exc", "Résultat exceptionnel après reclassement", "{xn.apres." + rang + "}", E.niveaux[rang - 1].apres, "eur", "Repris du tableau, ligne « Résultat exceptionnel »");
    x.references(["PCG (règlement ANC n° 2014-03, version au 1er janvier 2026), art. 513-5, p. 42 et 43 : contenu du résultat exceptionnel", "PCG, art. 1121-1, p. 133 à 149 : plan de comptes", "PCG, art. 832-21, p. 116 : information à donner en annexe"]);
    if (E.ecritures.length) x.ecritures(E.ecritures);
    return x.attention((c.alertes || []).concat(E.comptes.filter(function (k) { return k.avis; }).map(function (k) { return "Compte " + k.compte + " : " + k.avis; })));
  };

  // Conventions réglementées : personnes, opérations triées, questions posées au client. Le nombre de conventions se recompte sur le classement.
  R["conventions-reglementees"] = function (E, c) {
    var ops = E.ops, n = ops.length, cc = ops.filter(function (o) { return o.cc; }), nb = E.nb.reglementee, ecr = E.ecritures, avant = ops.some(function (o) { return o.avantConnu; });
    var compte = function (nom) { return n ? "COUNTIF({co.classe},\"" + nom + "\")" : "0"; };
    var x = classeur(c, { titre: "Conventions réglementées", onglet: "Conventions", fichier: ["Conventions reglementees", E.annee, E.dossier], dossier: E.dossier, infos: [["Exercice clos le", E.cloture], ["Forme", E.forme], ["Comptabilité", E.lu ? "Lue" : "Non lue, saisie à la main"]],
      question: "Quelles conventions de l'exercice faut-il soumettre aux associés ?", reponse: "regl", reponseNom: "convention(s) réglementée(s)",
      conclusion: !E.complet ? "Tri inachevé : " + E.bloque.join(" ; ") + ". Aucun document ne peut être remis." : E.sortie === "rapport" ? "Joindre le rapport spécial à l'approbation des comptes." : E.sortie === "registre" ? "Mentionner ces conventions au registre des décisions de l'associé unique." : "Transmettre la liste : l'outil ne rédige pas de rapport pour cette société." });
    x.etape("Qui est visé ?", (E.exemple ? "Exemple fictif. " : "") + "La forme de la société fixe les personnes visées. Une société ou un proche peut servir d'intermédiaire : il se cherche aussi.", E.personnes.length ? E.personnes.length + (E.personnes.length > 1 ? " personnes" : " personne") : "Aucune personne saisie");
    if (E.personnes.length) x.tableau({ cle: "cp", colonnes: [{ cle: "nom", nom: "Personne" }, { cle: "qualite", nom: "Qualité", large: 2 }, { cle: "part", nom: "Part" }, { cle: "visee", nom: "Visée" }, { cle: "noms", nom: "Noms recherchés", large: 2 }], lignes: E.personnes });
    if (ecr.length) x.etape("Quelles écritures la comptabilité montre-t-elle ?", "On retient la charge, le produit ou l'immobilisation de chaque écriture : le montant est hors taxes, et un règlement ne compte pas une seconde fois.", "cet")
      .tableau({ cle: "ce", abrege: true, totaux: ["montant"], totalNom: "Total des écritures", colonnes: [{ cle: "libelle", nom: "Date et libellé", large: 2 }, { cle: "no", nom: "Opération n°", format: "nb" }, { cle: "piece", nom: "Pièce" }, { cle: "compte", nom: "Compte" }, { cle: "montant", nom: "Montant HT", format: "eur" }], lignes: ecr })
      .calcul("cet", "Total des écritures retenues", "{ce.montant.total}", somme(ecr, "montant"), "eur", "Repris du total du tableau");
    if (cc.length) x.etape("Comment les comptes courants ont-ils évolué ?", "Un solde positif est une somme due par la société. Un solde négatif est une avance à la personne.", "ccs")
      .tableau({ cle: "cc", totaux: ["cloture"], totalNom: "Total", colonnes: [{ cle: "nom", nom: "Titulaire" }, { cle: "ouverture", nom: "Ouverture", format: "eur", fixe: true }, { cle: "apports", nom: "Apports", format: "eur" }, { cle: "retraits", nom: "Retraits", format: "eur" }, { cle: "interets", nom: "Intérêts", format: "eur" }, { cle: "cloture", nom: "Clôture", format: "eur", formule: "[ouverture]+[apports]-[retraits]+[interets]" }], lignes: cc.map(function (o) { return clone(o.courant, { nom: o.personne }); }), comment: "clôture = ouverture + apports - retraits + intérêts." })
      .calcul("ccs", "Total des comptes courants à la clôture", "{cc.cloture.total}", cc.reduce(function (t, o) { return t + o.courant.cloture; }, 0), "eur", "Repris du total du tableau");
    x.etape("Comment chaque opération est-elle classée ?", "Les questions s'arrêtent à la première réponse qui classe : " + E.questions.join(" ") + " Une opération habituelle à des conditions normales est libre.", "regl");
    if (n) {
      x.tableau({ cle: "co", colonnes: [{ cle: "nom", nom: "Opération" }, { cle: "montant", nom: "Montant HT", format: "eur", fixe: true, formule: function (o) { return o.cc ? "{cc.interets." + (cc.indexOf(o) + 1) + "}" : o.lignes ? "SUMIF({ce.no}," + o.no + ",{ce.montant})" : (o.montant / 100).toFixed(2); } }, { cle: "classe", nom: "Classement", large: 2 }, { cle: "motif", nom: "Motif", large: 3 }],
        lignes: ops.map(function (o) { o.nom = o.no + ". " + o.personne + ", " + o.nature.charAt(0).toLowerCase() + o.nature.slice(1); return o; }), comment: "montant = total des écritures qui portent le numéro de l'opération ; pour un compte courant, ses intérêts." });
      x.tableau({ cle: "cr", colonnes: [{ cle: "nom", nom: "Opération" }, { cle: "comptes", nom: "Comptes", large: 2 }].concat(avant ? [{ cle: "avant", nom: "N-1, HT", format: "eur", fixe: true }] : [], [{ cle: "reponses", nom: "Réponses aux questions", large: 3 }]), lignes: ops });
    }
    x.calcul("tran", "Opérations à trancher", compte("À trancher"), E.nb.trancher, "nb", "Lignes du tableau classées « À trancher »")
      .calcul("intd", "Opérations interdites", compte("Interdite"), E.nb.interdite, "nb", "Lignes du tableau classées « Interdite »")
      .calcul("libr", "Opérations libres", compte("Libre"), E.nb.libre, "nb", "Lignes du tableau classées « Libre »")
      .resultat("regl", "Conventions réglementées", compte("Réglementée"), nb, "nb", "Lignes du tableau classées « Réglementée »");
    x.etape("Que peut cacher la comptabilité ?", "Ces conventions peuvent ne laisser aucune écriture : la question est toujours posée.", E.oublis.some(function (o) { return !/^(Oui|Non)$/.test(o.reponse); }) ? "Réponses à compléter" : "Quatre réponses données")
      .tableau({ cle: "cq", colonnes: [{ cle: "question", nom: "Question", large: 4 }, { cle: "reponse", nom: "Réponse" }], lignes: E.oublis });
    var t = ops.filter(function (o) { return o.texte; });
    if (t.length) x.etape("Que dira le document ?", "Une phrase par convention réglementée, reprise telle quelle.", t.length + (t.length > 1 ? " phrases" : " phrase")).tableau({ cle: "ct", colonnes: [{ cle: "nom", nom: "Opération" }, { cle: "texte", nom: "Texte", large: 5 }], lignes: t });
    x.references(["« Les conventions réglementées et courantes », CNCC, février 2014, p. 9 à 37 et 43 : étude antérieure aux réformes de 2014 et de 2019"].concat(E.article ? ["Code de commerce, art. " + E.article + " : version en vigueur à vérifier"] : []));
    return x.attention((E.bloque || []).map(function (b) { return "Reste à faire : " + b + "."; }).concat(c.alertes || []));
  };

  R["analyse-achats"] = function (d, c) {
    var G = d.liste, L = [], b = d.benford, T = d.T, ventes = d.ventes, qui = ventes ? "Client" : "Fournisseur";
    G.forEach(function (g, i) { g.lignes.forEach(function (l) { L.push({ l: l, nom: g.nom, no: i + 1, date: l.date, libelle: l.libelle, montant: l.montant, premier: Math.abs(l.montant) >= 1000 ? Number(String(Math.abs(l.montant)).charAt(0)) : 0 }); }); });
    var dessus = d.auDessus.map(function (l) { return L.map(function (y) { return y.l; }).indexOf(l) + 1; });
    var x = classeur(c, { titre: ventes ? "Analyse des ventes" : "Analyse des achats", onglet: ventes ? "Analyse des ventes" : "Analyse des achats", fichier: [ventes ? "Analyse des ventes" : "Analyse des achats", d.compte, d.dossier], dossier: d.dossier, infos: [["Compte", d.compte], ["Période", d.periode], ["Lignes lues", String(L.length)]],
      question: "Quelles opérations du compte faut-il vérifier en premier ?", reponse: "tot", reponseNom: "opérations ponctuelles au-dessus du seuil" });
    x.donnee("seuil", "Seuil des opérations ponctuelles", d.seuil, "eur", "Choisi dans l'outil").donnee("rec", "Lignes pour être récurrent", d.recurrence, "nb", "Choisi dans l'outil")
      .tableau({ cle: "l", abrege: true, titre: "Lignes du compte", totaux: ["montant"], totalNom: "Total du compte", colonnes: [{ cle: "nom", nom: qui }, { cle: "no", nom: "N° " + qui.toLowerCase(), format: "nb", fixe: true }, { cle: "date", nom: "Date", format: "date" }, { cle: "libelle", nom: "Libellé", large: 2 }, { cle: "montant", nom: "Montant", format: "eur" }, { cle: "premier", nom: "Premier chiffre", format: "nb", formule: "IF(ABS([montant])<10,0,VALUE(LEFT(TEXT(ROUND(ABS([montant])*100,0),\"0\"),1)))" }], lignes: L, comment: "le premier chiffre sert à la dernière étape ; il vaut 0 pour un montant de moins de 10 €." });
    x.etape("Avec qui travaille-t-on ?", "Un tiers habituel rassure ; un tiers vu une seule fois demande un regard. On regroupe donc les lignes par nom.", G.length + (G.length > 1 ? " tiers" : " tiers"))
      .tableau({ cle: "g", totaux: ["nb", "total"], totalNom: "Total", colonnes: [{ cle: "nom", nom: qui }, { cle: "nb", nom: "Lignes", format: "nb", formule: function (g, i) { return "COUNTIF({l.no}," + (i + 1) + ")"; } }, { cle: "total", nom: "Total", format: "eur", formule: function (g, i) { return "SUMIF({l.no}," + (i + 1) + ",{l.montant})"; } }, { cle: "moy", nom: "Moyenne", format: "eur", formule: "ROUND([total]/[nb],2)" }, { cle: "du", nom: "Du", format: "date", fixe: true }, { cle: "au", nom: "Au", format: "date", fixe: true }, { cle: "sort", nom: "Fréquence", formule: "IF([nb]>={rec},\"Récurrent\",\"Ponctuel\")" }],
        lignes: G.map(function (g) { var m = Math.round(Math.abs(g.total) / g.lignes.length); return { nom: g.nom, nb: g.lignes.length, total: g.total, moy: g.total < 0 ? -m : m, du: g.du, au: g.au, sort: g.recurrent ? "Récurrent" : "Ponctuel" }; }), comment: "récurrent à partir de : {rec}." })
      .etape("Quelles opérations ponctuelles pèsent assez lourd ?", "Une opération isolée et importante est celle où une erreur, ou une dépense personnelle, coûte le plus.", "tot");
    if (dessus.length) x.tableau({ cle: "o", totaux: ["montant"], totalNom: "Total", colonnes: [{ cle: "nom", nom: qui }, { cle: "date", nom: "Date", format: "date", fixe: true }, { cle: "libelle", nom: "Libellé", large: 3 }, { cle: "montant", nom: "Montant", format: "eur", formule: function (l, i) { return "{l.montant." + dessus[i] + "}"; } }], lignes: d.auDessus.map(function (l) { return { nom: l.nom.toUpperCase(), date: l.date, libelle: l.libelle, montant: l.montant }; }) });
    x.resultat("tot", "Total à vérifier", dessus.length ? "{o.montant.total}" : "0", d.totAuDessus, "eur", "Opérations ponctuelles de plus de : {seuil}");
    x.etape("Une facture est-elle passée deux fois ?", "Même tiers et même montant à quelques jours d'écart, ou même numéro de facture : le doublon est possible.", d.doublons.length ? d.doublons.length + (d.doublons.length > 1 ? " doublons possibles" : " doublon possible") : "Aucun doublon repéré");
    if (d.doublons.length) x.tableau({ cle: "dd", colonnes: [{ cle: "nom", nom: qui }, { cle: "d1", nom: "Première date", format: "date", fixe: true }, { cle: "d2", nom: "Seconde date", format: "date", fixe: true }, { cle: "montant", nom: "Montant", format: "eur", fixe: true }, { cle: "motif", nom: "Pourquoi", large: 3 }], lignes: d.doublons.map(function (y) { return { nom: y.g.nom, d1: y.a.date, d2: y.b.date, montant: y.b.montant, motif: y.motif }; }) });
    if (d.sans) x.etape("Manque-t-il une facture ?", "Un " + qui.toLowerCase() + " habituel facture presque tous les mois. Un mois vide se vérifie : fermeture, ou facture oubliée. Habituel : au moins quatre mois avec facture, et deux mois sur trois depuis la première.", d.sans.length ? d.sans.length + " tiers à vérifier" : d.arrets.length ? "Contrat arrêté ?" : "Aucun mois vide repéré");
    if (d.sans && d.sans.length) x.tableau({ cle: "ms", colonnes: [{ cle: "nom", nom: qui, large: 2 }, { cle: "pleins", nom: "Mois avec facture", format: "nb", fixe: true }, { cle: "mois", nom: "Mois sans facture, à vérifier", large: 3 }], lignes: d.sans.map(function (y) { return { nom: y.nom, pleins: y.pleins, mois: y.mois.join(", ") }; }) });
    if (d.sans && d.arrets.length) x.tableau({ cle: "ma", titre: "Contrat arrêté ?", colonnes: [{ cle: "nom", nom: qui, large: 2 }, { cle: "pleins", nom: "Mois avec facture", format: "nb", fixe: true }, { cle: "depuis", nom: "Plus de facture depuis", large: 3 }], lignes: d.arrets });
    if (d.sans) x.texte(d.periodeMois + ". Un mois absent du collage, celui de la clôture par exemple, n'est pas signalé.");
    if (b.n) x.etape("Les montants paraissent-ils naturels ?", "Dans une série réelle, beaucoup de montants commencent par 1, peu par 9 : c'est la loi de Benford. Un écart n'est pas une preuve, seulement un signal.", "mad")
      .tableau({ cle: "b", totaux: ["nb"], totalNom: "Total", colonnes: [{ cle: "chiffre", nom: "Premier chiffre", format: "nb", fixe: true }, { cle: "nb", nom: "Montants", format: "nb", formule: "COUNTIF({l.premier},[chiffre])" }, { cle: "obs", nom: "Part observée", format: "pctFin", formule: "[nb]/{b.nb.total}" }, { cle: "att", nom: "Part attendue", format: "pctFin", formule: "LOG10(1+1/[chiffre])" }, { cle: "ecart", nom: "Écart", format: "pctFin", formule: "[obs]-[att]" }], lignes: b.chiffres })
      .calcul("mad", "Écart moyen", "SUMPRODUCT(ABS({b.ecart}))/9", b.mad, "fin", "Moyenne des neuf écarts, sans leur signe. " + d.verdict + " Lecture : " + b.niveau + ".");
    return x.attention(c.alertes);
  };

  R["dates-week-end"] = function (d, c) {
    var L = d.reperees, J = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"], V = L.map(function (l) { return clone(l, { nomJour: J[l.jour] }); }), F = d.feries;
    var x = classeur(c, { titre: F ? "Écritures des week-ends et jours fériés" : "Écritures datées du week-end", onglet: "Dates de week-end", fichier: ["Dates week-end", d.compte, d.dossier], dossier: d.dossier, infos: [["Compte", d.compte], ["Période", d.periode], ["Lignes lues", String(d.lues)]], question: "Quelles dépenses datées d'un " + d.joursVises + " faut-il justifier ?", reponse: "nb", reponseNom: "lignes à justifier" });
    x.tableau({ cle: "s", titre: "Répartition des lignes du compte", totaux: ["lignes", "debit", "credit"], totalNom: "Total", colonnes: [{ cle: "nom", nom: "Jour" }, { cle: "lignes", nom: "Lignes", format: "nb" }, { cle: "debit", nom: "Débit", format: "eur" }, { cle: "credit", nom: "Crédit", format: "eur" }], lignes: [1, 2, 3, 4, 5, 6, 0].map(function (k) { return clone(d.semaine[k], { nom: J[k].charAt(0).toUpperCase() + J[k].slice(1) }); }) });
    x.etape(F ? "Pourquoi regarder ces jours ?" : "Pourquoi regarder le week-end ?", "Une société travaille le plus souvent en semaine. Un achat du week-end " + (F ? "ou d'un jour férié " : "") + "peut être professionnel, mais il se justifie : restaurant, carburant, magasin.", d.joursVises)
      .etape("Quelles lignes sont concernées ?", "Le jour se calcule à partir de la date, sans se fier au libellé." + (F ? " Les jours fériés sont les onze fêtes légales" + (d.alsace ? ", plus le Vendredi saint et le 26 décembre d'Alsace-Moselle. Le Vendredi saint n'est férié que dans certaines communes : à vérifier." : ".") : ""), "nb");
    if (V.length) x.tableau({ cle: "l", totaux: ["debit", "credit"], totalNom: "Total", colonnes: [{ cle: "libelle", nom: "Libellé", large: F ? 1 : 2 }, { cle: "piece", nom: "Pièce" }, { cle: "date", nom: "Date", format: "date" }, { cle: "nomJour", nom: "Jour", formule: "CHOOSE(WEEKDAY([date],2),\"lundi\",\"mardi\",\"mercredi\",\"jeudi\",\"vendredi\",\"samedi\",\"dimanche\")" }].concat(F ? [{ cle: "ferie", nom: "Jour férié" }] : [], [{ cle: "debit", nom: "Débit", format: "eur" }, { cle: "credit", nom: "Crédit", format: "eur" }]), lignes: V, comment: "le jour est retrouvé par le tableur à partir de la date." })
      .calcul("sam", "Lignes du samedi", d.vise[6] ? "COUNTIF({l.nomJour},\"samedi\")" : "0", d.nbSam, "nb", "Nombre de lignes « samedi »").calcul("dim", "Lignes du dimanche", d.vise[0] ? "COUNTIF({l.nomJour},\"dimanche\")" : "0", d.nbDim, "nb", "Nombre de lignes « dimanche »");
    if (V.length && F) x.calcul("fer", "Lignes d'un jour férié, hors jours déjà comptés", "ROWS({l.nomJour})-{sam}-{dim}", d.nbFer, "nb", "Nombre de lignes − samedis − dimanches");
    x.resultat("nb", "Lignes à justifier", V.length ? "{sam}+{dim}" + (F ? "+{fer}" : "") : "0", V.length, "nb", V.length ? null : "Aucune ligne aux jours choisis");
    x.etape("Que demander au client ?", "L'objet professionnel de chaque dépense : lieu, personnes présentes, motif. Sans réponse, la dépense est personnelle.", V.length ? "Une explication par ligne" : "Rien à demander");
    return x.attention(c.alertes);
  };

  R["releve-factor"] = function (d, c) {
    var L = d.lignes.map(function (l) { return clone(l, { debit: l.debit || 0, credit: l.credit || 0, nom: (d.mouvements.filter(function (m) { return m.code === (l.code || "attente"); })[0] || {}).nom }); }), td = somme(L, "debit"), tc = somme(L, "credit"), suivi = d.precedent !== null && d.final !== null;
    var x = classeur(c, { titre: "Relevé du factor", onglet: "Relevé du factor", fichier: ["Releve factor", L.length ? dt(L[L.length - 1].date).replace(/\//g, "-") : ""], infos: [["Lignes du relevé", String(L.length)]], question: "Comment passer du relevé du factor à des écritures justes ?", reponse: suivi ? "ecart" : "eq", reponseNom: suivi ? "écart avec le solde du relevé, attendu à zéro" : "déséquilibre des comptes, attendu à zéro" });
    if (suivi) x.donnee("avant", "Solde du relevé précédent", d.precedent, "eur", "Relevé du compte courant").donnee("apres", "Solde du relevé", d.final, "eur", "Relevé du compte courant");
    x.tableau({ cle: "l", titre: "Lignes du relevé", totaux: ["debit", "credit"], totalNom: "Total", colonnes: [{ cle: "libelle", nom: "Libellé" }, { cle: "date", nom: "Date", format: "date" }, { cle: "nom", nom: "Classement", large: 3 }, { cle: "debit", nom: "Débit", format: "eur" }, { cle: "credit", nom: "Crédit", format: "eur" }], lignes: L });
    if (suivi) x.etape("Le relevé est-il complet ?", "Avant tout classement, on vérifie qu'aucune ligne ne manque : l'ancien solde et les lignes doivent redonner le nouveau solde.", "ecart").calcul("calc", "Solde calculé", "{avant}+{l.credit.total}-{l.debit.total}", d.precedent + tc - td).resultat("ecart", "Écart avec le relevé", "{calc}-{apres}", d.precedent + tc - td - d.final);
    x.etape("À quoi correspond chaque ligne ?", "Une même remise mêle des frais, de la TVA, des garanties et des virements. Chaque nature a son compte.", "m.debit.total")
      .tableau({ cle: "m", totaux: ["debit", "credit"], totalNom: "Total", colonnes: [{ cle: "nom", nom: "Compte", large: 3 }, { cle: "compte", nom: "Numéro" }, { cle: "debit", nom: "Débit", format: "eur", formule: function (m) { return m.code === "ccv" ? "{l.credit.total}" : "SUMIF({l.nom},[nom],{l.debit})"; } }, { cle: "credit", nom: "Crédit", format: "eur", formule: function (m) { return m.code === "ccv" ? "{l.debit.total}" : "SUMIF({l.nom},[nom],{l.credit})"; } }], lignes: d.mouvements, comment: "total des lignes du même classement. Le compte courant du factor reçoit la contrepartie : son débit est le total des crédits du relevé." })
      .calcul("eq", "Déséquilibre, attendu à zéro", "ROUND({m.debit.total}-{m.credit.total},2)", somme(d.mouvements, "debit") - somme(d.mouvements, "credit"), "eur", "Total des débits − total des crédits");
    var debut = 0, groupe = [];
    return x.ecritures(c.ecritures, function (e, i) {
      if (e.debut) groupe = [];
      if (e.origine >= 0 && L[e.origine]) { var o = L[e.origine], n = e.origine + 1; if (groupe.indexOf(n) < 0) groupe.push(n); return { debit: e.debit === o.debit ? "{l.debit." + n + "}" : null, credit: e.credit === o.credit ? "{l.credit." + n + "}" : null }; }
      return "ABS(" + groupe.map(function (n) { return "{l.credit." + n + "}-{l.debit." + n + "}"; }).join("+") + ")";
    }).attention(c.alertes);
  };

  R["lettrage-encaissements"] = function (d, c) {
    var L = d.lignes, G = [], par = {};
    L.forEach(function (l) { if (!l.code || l.methode === "existant") return; var g = par[l.code]; if (!g) { g = par[l.code] = { no: G.length + 1, code: l.code, methode: l.methode.charAt(0).toUpperCase() + l.methode.slice(1), nb: 0, debit: 0, credit: 0 }; G.push(g); } g.nb++; g.debit += l.debit; g.credit += l.credit; });
    var V = L.map(function (l) { return { libelle: l.libelle, date: l.date.split("-").reverse().join("/"), journal: l.journal, debit: l.debit, credit: l.credit, code: l.code, no: par[l.code] && l.methode !== "existant" ? par[l.code].no : 0 }; }), let_ = V.filter(function (l) { return l.no; }).length, deja = V.filter(function (l) { return l.code && !l.no; }).length;
    var x = classeur(c, { titre: "Lettrage des encaissements", onglet: "Lettrage", fichier: ["Lettrage des encaissements"], infos: [["Lignes lues", String(L.length)]], question: "Quel encaissement paie quelle facture ?", reponse: "reste", reponseNom: "solde des lignes encore ouvertes" });
    x.tableau({ cle: "l", abrege: true, titre: "Lignes du compte", totaux: ["debit", "credit"], totalNom: "Total", colonnes: [{ cle: "libelle", nom: "Libellé" }, { cle: "date", nom: "Date" }, { cle: "journal", nom: "Journal" }, { cle: "debit", nom: "Débit", format: "eur" }, { cle: "credit", nom: "Crédit", format: "eur" }, { cle: "code", nom: "Lettrage" }, { cle: "no", nom: "N° de groupe", format: "nb", fixe: true }], lignes: V, comment: "groupe 0 : ligne non lettrée, ou déjà lettrée dans la comptabilité." });
    x.etape("Quelles lignes vont ensemble ?", "On commence par la preuve la plus sûre, la référence de facture. Puis viennent le montant et la date, enfin les sommes d'une journée. Un cas douteux reste ouvert.", G.length + (G.length > 1 ? " groupes" : " groupe"));
    if (G.length) x.tableau({ cle: "g", totaux: ["nb", "debit", "credit"], totalNom: "Total", colonnes: [{ cle: "methode", nom: "Preuve retenue" }, { cle: "code", nom: "Lettrage" }, { cle: "no", nom: "N° de groupe", format: "nb", fixe: true }, { cle: "nb", nom: "Lignes", format: "nb", formule: "COUNTIF({l.no},[no])" }, { cle: "debit", nom: "Débit", format: "eur", formule: "SUMIF({l.no},[no],{l.debit})" }, { cle: "credit", nom: "Crédit", format: "eur", formule: "SUMIF({l.no},[no],{l.credit})" }, { cle: "ecart", nom: "Écart", format: "eur", formule: "ROUND([debit]-[credit],2)" }], lignes: G.map(function (g) { return clone(g, { ecart: g.debit - g.credit }); }), comment: "un groupe est juste quand son écart est nul." });
    x.etape("Que reste-t-il à expliquer ?", "Les lignes ouvertes sont des factures impayées, des acomptes ou des encaissements à identifier.", "reste")
      .calcul("total", "Solde du compte", "{l.debit.total}-{l.credit.total}", somme(L, "net")).calcul("soldes", "Solde des groupes proposés, attendu à zéro", G.length ? "{g.debit.total}-{g.credit.total}" : "0", somme(G, "debit") - somme(G, "credit"), "eur", "Un groupe lettré n'a plus de solde").resultat("reste", "Solde des autres lignes", "{total}-{soldes}", somme(L, "net") - somme(G, "debit") + somme(G, "credit"), "eur", deja ? "Lignes ouvertes, et lignes déjà lettrées dans la comptabilité" : null)
      .calcul("nb", "Lignes non lettrées", "COUNTIF({l.code},\"\")", L.length - let_ - deja, "nb", "Lignes sans code dans la colonne « Lettrage »");
    return x.attention(c.alertes);
  };

  // LMNP : raisonnement du justificatif PDF ; le classeur de l'outil est fait par lmnp-excel.js, avec la balance classée.
  R["lmnp"] = function (d, c) {
    var e = d.e, r = d.r, choisie = e.imputation !== null && e.imputation !== undefined;
    // Origine d'un montant : ses comptes, avec leur montant ; ou « Saisi dans l'outil ».
    var cite = function (poste) {
      return d.comptes.filter(function (l) { return l.poste === poste; }).map(function (l) { return l.compte + " " + l.libelle + " : " + M().affiche(/^7/.test(l.compte) ? -l.n : l.n) + (l.doute ? " (à vérifier)" : ""); }).join(" ; ");
    };
    var de = function (k) {
      if (!d.repris) return "Saisi dans l'outil";
      if (d.repris[k] !== e[k]) return "Saisi dans l'outil ; " + eu(d.repris[k]) + " selon la balance";
      if (k !== "comptable") return cite(k) || "Aucun compte dans la balance";
      return "Produits moins charges de la balance" + (cite("hors") ? ". Comptes sans effet sur l'amortissement déductible : " + cite("hors") : "");
    };
    var x = classeur(c, { titre: "Résultat fiscal LMNP", onglet: "LMNP", fichier: ["Resultat fiscal LMNP", d.cloture ? d.cloture.a : "", d.dossier], dossier: d.dossier, question: "Quel résultat déclarer, une fois l'amortissement ramené à ce que la loi permet de déduire ?", reponse: "fiscal", reponseNom: r.fiscal < 0 ? "déficit fiscal" : "résultat fiscal" });
    x.donnee("loyers", "Loyers", e.loyers, "eur", de("loyers")).donnee("externes", "Charges externes liées au bien", e.externes, "eur", de("externes")).donnee("taxes", "Impôts et taxes", e.taxes, "eur", de("taxes")).donnee("interets", "Intérêts d'emprunt", e.interets, "eur", de("interets"))
      .donnee("dotation", "Dotations aux amortissements", e.dotation, "eur", de("dotation")).donnee("comptable", "Résultat comptable", e.comptable, "eur", de("comptable")).donnee("stock", "Amortissements antérieurs non déduits", e.stock, "eur", "Dossier de l'exercice précédent");
    if (d.statut && d.statut.autres !== null) x.donnee("autres", "Autres revenus d'activité du foyer", d.statut.autres, "eur", "Montants nets : salaires, pensions, autres BIC, BA, BNC, gérants");
    if (choisie) x.donnee("choix", "Imputation choisie", e.imputation, "eur", "Saisie dans l'outil");
    // Bien vendu, loueur non professionnel : prix et valeur comptable sortent du résultat. Écart signé : négatif pour une moins-value.
    var v = d.cession, moins = v && v.prix < v.valeur, origine = function (classe) { return d.comptes.filter(function (l) { return l.poste === "cession" && l.compte[0] === classe; }).map(function (l) { return l.compte + " " + l.libelle + (l.doute ? " (à vérifier)" : ""); }).join(" ; ") || "Aucun compte dans la balance"; };
    if (v) x.donnee("prix", "Prix de cession", v.prix, "eur", origine("7")).donnee("vnc", "Valeur comptable du bien vendu", v.valeur, "eur", origine("6"));
    if (d.statut) x.etape("Le loueur est-il non professionnel ?", d.statut.texte.replace(d.statut.perimetre, "").trim(), { nonverifie: "Non vérifié", nonpro: "Oui, à confirmer", pro: "Non, LMP probable" }[d.statut.etat]);
    x.etape("Combien d'amortissement peut-on déduire ?", "L'amortissement ne peut pas créer de déficit : il se déduit dans la limite des loyers, moins les autres charges du bien.", "limite")
      .calcul("solde", "Loyers moins charges", "{loyers}-{externes}-{taxes}-{interets}", r.solde).resultat("limite", "Amortissement déductible (limite)", "MAX(0,{solde})", r.limite)
      .etape("L'amortissement de l'exercice tient-il dans cette limite ?", "Ce qui dépasse n'est pas perdu : on le réintègre cette année, et on le reporte sur les exercices suivants, jusqu'au 31 décembre 2036 pour un loueur non professionnel, dans des conditions à confirmer.", "non")
      .calcul("deduit", "Amortissement de l'exercice déduit", "MIN({dotation},{limite})", r.deduit).resultat("non", "Amortissement non déductible, à réintégrer", "{dotation}-{deduit}", r.nonDeduit)
      .etape("Peut-on utiliser les amortissements des années passées ?", "S'il reste de la place sous la limite, les amortissements reportés se déduisent à leur tour.", "impute")
      .calcul("place", "Marge pour les amortissements antérieurs", "{limite}-{deduit}", r.place).calcul("maximum", "Imputation maximale", "MIN({stock},{place})", r.maximum).resultat("impute", "Amortissements antérieurs imputés", choisie ? "MIN({choix},{maximum})" : "{maximum}", r.impute);
    if (v) x.etape("Un bien a-t-il été vendu ?", "Sa plus-value ne se déclare pas avec les loyers : elle suit le régime des particuliers et se calcule à part. On la retire du résultat comptable.", "cession")
      .resultat("cession", d.nomCession, moins ? "{vnc}-{prix}" : "{prix}-{vnc}", Math.abs(e.cession));
    x.etape("Quel est le résultat fiscal ?", "On part du résultat comptable, on ajoute ce qui n'est pas déductible, on retire ce que l'on récupère" + (v ? ", et l'effet de la vente." : "."), "fiscal").resultat("fiscal", r.fiscal < 0 ? "Déficit fiscal" : "Résultat fiscal", "{comptable}+{non}-{impute}" + (v ? (moins ? "+" : "-") + "{cession}" : ""), r.fiscal)
      .etape("Que reste-t-il pour les années suivantes ?", "Ce report est à suivre d'année en année : il servira dès que les loyers le permettront.", "report").resultat("report", "Amortissements à reporter", "{stock}+{non}-{impute}", r.stockFin);
    return x.attention(d.alertes.concat(d.statut ? ["Statut du loueur : " + d.statut.perimetre.charAt(0).toLowerCase() + d.statut.perimetre.slice(1)] : [])).references(d.refs);
  };

  R["cutoff"] = function (d, c) {
    var nat = function (compte, v) { return /^7/.test(compte) ? -v : v; }, E = [], P = [], A = [], ch = 0, pr = 0, o = d.reglages, jour = function (x) { return x.a * 10000 + x.m * 100 + x.j; };
    // Écriture et parts mensuelles en formules, du seul montant de la facture. « mensuel » refait la répartition de l'outil
    // (cutoff-moteur.js, repartit) : [{ mois, formule, centimes }], ou null si l'exercice s'ouvre ou se ferme en cours de mois.
    var F = new Map(), absolu = function (j) { return j.a * 12 + j.m - 1; }, dernierJour = function (n) { return new Date(Math.floor(n / 12), n % 12 + 1, 0).getDate(); };
    var mensuel = function (cle, montant, du, au) {
      if (o.ouverture.j !== 1 || o.cloture.j !== dernierJour(absolu(o.cloture))) return null;
      var P = [], total = 0, cumul = 0, n1 = absolu(du), n2 = absolu(au), i, b = "{" + cle + "}", reste = {};
      for (i = n1; i <= n2; i++) { var nb = dernierJour(i), j = (i === n2 ? au.j : nb) - (i === n1 ? du.j : 1) + 1; P.push({ n: i, j: j, nb: nb, poids: j / nb }); total += j / nb; }
      var entier = Math.abs(total - Math.round(total)) < 1e-9 ? String(Math.round(total)) : String(+total.toPrecision(15));
      return P.map(function (p, k) {
        var der = k === P.length - 1, v = der ? montant - cumul : Math.round(montant * p.poids / total), f = "ROUND(" + b + (p.j === p.nb ? "" : "*" + p.j + "/" + p.nb) + "/" + entier + ",2)";
        cumul += v;
        if (der) f = "(" + b + Object.keys(reste).map(function (y) { return "-" + (reste[y] > 1 ? reste[y] + "*" : "") + y; }).join("") + ")"; else reste[f] = (reste[f] || 0) + 1;
        return { n: p.n, f: f, v: v };
      });
    };
    var ensemble = function (l) {   // somme de mois ; les mois égaux sont comptés une fois
      var vus = {}; l.forEach(function (p) { vus[p.f] = (vus[p.f] || 0) + 1; });
      return { f: Object.keys(vus).map(function (f) { return (vus[f] > 1 ? vus[f] + "*" : "") + f; }).join("+"), v: somme(l, "v") };
    };
    // Pose les formules sur les paires de lignes, dans l'ordre du moteur : tout ou rien, et seulement si chaque montant est retrouvé.
    var relie = function (lignes, attendus) {
      attendus = attendus.filter(function (y) { return y.v; });
      if (lignes.length !== 2 * attendus.length || !lignes.every(function (e, i) { return (e.debit || e.credit) === Math.abs(attendus[i >> 1].v); })) return false;
      lignes.forEach(function (e, i) { var y = attendus[i >> 1]; if (y.f) F.set(e, y.v < 0 ? "ABS(" + y.f + ")" : y.f); });
      return true;
    };
    var etalement = function (k, x, l, debutP) {
      var f = x.effet, r = x.r, no = absolu(o.ouverture), nc = absolu(o.cloture), nr = r.estimation ? Math.min(absolu(x.l.date), nc) : 0, rep = r.estimation ? r.estimation.reprises : [];
      var S = l.tr && f.transfert === x.montant ? mensuel("e.tr." + E.length, l.tr, x.debut, x.fin) : null;
      if (!S || r.sansEffet) return;
      S.forEach(function (p) { p.b = Math.max(p.n, no); if (nr && p.b <= nr) p.b = nr; });
      var rang = debutP, parts = r.parts.map(function (p) {
        var t = ensemble(S.filter(function (y) { return y.b === p.n; })), ici = jour(p.date) <= jour(o.cloture);
        return { f: ici ? "{p.montant." + (++rang) + "}" : t.f, v: nat(k.compte, p.montant), g: ici ? t.f : null, bon: t.v === nat(k.compte, p.montant), rang: rang };
      });
      if (!parts.every(function (p) { return p.bon; })) return;
      var tete = [{ f: "{e.tr." + E.length + "}", v: l.tr }].concat(rep.map(function (p) { return { f: rep.length === 1 ? "{e.est." + E.length + "}" : null, v: nat(k.compte, p.montant) }; }));
      if (relie(r.ecritures, tete.concat(parts))) parts.forEach(function (p) { if (p.g) P[p.rang - 1].f = p.g; });
    };
    var estimation = function (k, a, l) {
      var S = a.estimation || a.r.corrections.length || a.sort ? null : mensuel("a.montant." + A.length, l.montant, a.du, a.au);
      if (!S) return;
      var parts = a.r.parts.map(function (p) { var t = S.filter(function (y) { return y.n === p.n; })[0]; return { n: p.n, f: t && t.f, v: t ? t.v : NaN, ok: t && t.v === p.montant }; });
      if (parts.length && parts.every(function (p) { return p.ok; }) && relie(a.r.ecritures, parts)) { var t = ensemble(parts); l.f = /^7/.test(k.compte) ? "-(" + t.f + ")" : t.f; }
    };
    d.comptes.forEach(function (k) {
      if (/^7/.test(k.compte)) pr -= k.solde; else ch += k.solde;
      k.lignes.forEach(function (x) {
        if (!x.on) return;
        var f = x.effet, l = { nom: k.compte + " - " + x.l.libelle, produit: /^7/.test(k.compte), du: x.debut, au: x.fin, tr: nat(k.compte, f.transfert), repris: nat(k.compte, f.repris), est: nat(k.compte, f.reprise || 0) };
        l.effet = (l.repris - l.tr - l.est) * (l.produit ? 1 : -1); E.push(l);
        var debutP = P.length;
        x.r.parts.forEach(function (p) { if (jour(p.date) <= jour(o.cloture)) P.push({ no: E.length, nom: l.nom, date: p.date, montant: nat(k.compte, p.montant) }); });
        etalement(k, x, l, debutP);
      });
      k.attentes.forEach(function (a) { if (!a.on || !a.r) return; var n = nat(k.compte, a.r.net); A.push({ nom: k.compte + " - " + a.libelle, produit: /^7/.test(k.compte), du: a.du, au: a.au, montant: a.montantRetenu, passe: n, effet: /^7/.test(k.compte) ? n : -n }); estimation(k, a, A[A.length - 1]); });
    });
    var et = somme(E, "effet"), es = somme(A, "effet");
    var x = classeur(c, { titre: "Abonnement sur FEC", onglet: "Abonnement sur FEC", fichier: ["Abonnement sur FEC", dt(o.cloture).replace(/\//g, "-"), d.dossier], dossier: d.dossier, infos: [["Exercice", "du " + dt(o.ouverture) + " au " + dt(o.cloture)], ["Étalements retenus", String(E.length)]],
      question: "Quelle part des charges et des produits appartient vraiment à l'exercice ?", reponse: "effet", reponseNom: "effet sur le résultat de l'exercice" });
    x.donnee("produits", "Produits de l'exercice, avant étalement", pr, "eur", "FEC, comptes 7").donnee("charges", "Charges de l'exercice, avant étalement", ch, "eur", "FEC, comptes 6")
      .etape("Quelles factures couvrent une période ?", "Une facture d'assurance ou de loyer paie plusieurs mois. La période se lit dans le libellé : chaque mois doit porter sa juste part.", E.length + (E.length > 1 ? " factures" : " facture"));
    if (P.length) x.tableau({ cle: "p", abrege: true, totaux: ["montant"], totalNom: "Total repris dans l'exercice", colonnes: [{ cle: "nom", nom: "Facture", large: 3 }, { cle: "no", nom: "N° de facture", format: "nb", fixe: true }, { cle: "date", nom: "Date", format: "date", fixe: true }, { cle: "montant", nom: "Part du mois", format: "eur", fixe: true, formule: function (l) { return l.f; } }], lignes: P,
      comment: "part du mois = montant de la facture ÷ durée de la période, au nombre de jours pour un mois entamé. Les mois après la clôture n'y figurent pas : ils restent dans le compte 4886." });
    x.etape("Combien reste-t-il dans l'exercice ?", "On sort la facture entière du compte de charge ou de produit, puis on y remet les seuls mois de l'exercice.", E.length ? "e.effet.total" : "Aucun étalement");
    if (E.length) x.tableau({ cle: "e", totaux: ["effet"], totalNom: "Effet des étalements", colonnes: [{ cle: "nom", nom: "Facture" }, { cle: "du", nom: "Du", format: "date", fixe: true }, { cle: "au", nom: "Au", format: "date", fixe: true }, { cle: "tr", nom: "Montant sorti", format: "eur" }, { cle: "repris", nom: "Remis dans l'exercice", format: "eur", formule: P.length ? function (l, i) { return "SUMIF({p.no}," + (i + 1) + ",{p.montant})"; } : null }, { cle: "est", nom: "Estimation reprise", format: "eur" }, { cle: "effet", nom: "Effet sur le résultat", format: "eur", formule: function (l) { return l.produit ? "[repris]-[tr]-[est]" : "[tr]+[est]-[repris]"; } }], lignes: E,
      comment: "pour une charge, effet = montant sorti + estimation reprise − montant remis dans l'exercice. Pour un produit (compte 7), les signes sont inversés." });
    x.etape("Quelles factures attendues manquent encore ?", "Une facture reçue chaque année finira par arriver. On passe une estimation d'après l'exercice précédent, jusqu'au " + dt(o.jusqua) + ".", A.length ? "a.effet.total" : "Aucune estimation");
    if (A.length) x.tableau({ cle: "a", totaux: ["effet"], totalNom: "Effet des estimations", colonnes: [{ cle: "nom", nom: "Facture attendue", large: 2 }, { cle: "du", nom: "Du", format: "date", fixe: true }, { cle: "au", nom: "Au", format: "date", fixe: true }, { cle: "montant", nom: "Montant attendu", format: "eur" }, { cle: "passe", nom: "Estimation nette", format: "eur", formule: function (l) { return l.f; } }, { cle: "effet", nom: "Effet sur le résultat", format: "eur", formule: function (l) { return l.produit ? "[passe]" : "-[passe]"; } }], lignes: A,
      comment: "estimation nette : parts des mois écoulés, moins ce qui a déjà été passé ou annulé. Une charge estimée diminue le résultat." });
    var V = d.mois && d.mois.mois.length > 1 && d.mois.mois.length <= 36 ? d.mois.mois.concat(d.mois.avant || []) : [], NM = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
    if (V.length) x.etape("Quel est le résultat de chaque mois ?", "Avant étalement, une facture annuelle pèse sur le seul mois où elle arrive. Après, chaque mois porte sa part.", "m.apres.total")
      .tableau({ cle: "m", totaux: ["produits", "charges", "fec", "effet", "apres"], totalNom: "Total de l'exercice", colonnes: [{ cle: "nom", nom: "Mois" }, { cle: "produits", nom: "Produits", format: "eur" }, { cle: "charges", nom: "Charges", format: "eur" }, { cle: "fec", nom: "Avant étalement", format: "eur", formule: "[produits]-[charges]" }, { cle: "effet", nom: "Écritures proposées", format: "eur" }, { cle: "apres", nom: "Après étalement", format: "eur", formule: "[fec]+[effet]" }],
        lignes: V.map(function (y) { return { nom: y.n === null ? "Avant l'exercice" : NM[y.n % 12] + " " + Math.floor(y.n / 12), produits: y.produits, charges: y.charges, fec: y.fec, effet: y.effet, apres: y.apres }; }), comment: "les factures attendues ne sont estimées que jusqu'au " + dt(o.jusqua) + "." });
    x.etape("Que devient le résultat ?", "Les étalements ne créent ni charge ni produit : ils les placent dans la bonne année.", "apres")
      .calcul("avant", "Résultat avant étalement", "{produits}-{charges}", pr - ch).calcul("effet", "Effet sur le résultat", (E.length ? "{e.effet.total}" : "0") + (A.length ? "+{a.effet.total}" : ""), et + es, "eur", E.length || A.length ? null : "Aucun étalement et aucune estimation").resultat("apres", "Résultat après étalement", "{avant}+{effet}", pr - ch + et + es);
    x.derniere().contenu.forEach(function (y) { if (y.cle === "effet") y.fort = true; });
    return x.attention(c.alertes).ecritures(c.ecritures, function (e) { return F.get(e); }).references(["PCG, art. 944-48 : charges et produits constatés d'avance.", "Code de commerce, art. L. 123-21 : seuls les produits et les charges de l'exercice entrent dans son résultat."]);
  };

  // ==================== Location nue ====================
  R["tableau-2072"] = function (d, c) {
    var t = d.t, SENS = ["a", "b", "c", "d"], regul = [], notes = [], sections = t.sections.filter(function (s) { return s.lignes.length; }), charges = sections.filter(function (s) { return s.cle !== "loyers"; }), loyers = t.sections[0], avecLoyers = loyers.lignes.length > 0;
    var effet = function (s, k) { return s.cle === "loyers" ? { a: "Encaissé d'avance, année N", b: "Encaissé d'avance, année N-1", c: "Loyer à recevoir, année N", d: "Loyer à recevoir, année N-1" }[k] : { a: "Charge à payer, année N", b: "Charge à payer, année N-1", c: "Charge payée d'avance, année N", d: "Charge payée d'avance, année N-1" }[k]; };
    sections.forEach(function (s) {
      s.lignes.forEach(function (l) {
        if (d.notes[l.compte]) notes.push({ nom: l.compte + " - " + l.libelle, note: d.notes[l.compte] });
        l.detail.forEach(function (x) {
          regul.push({ compte: l.compte, sens: effet(s, x.colonne), origine: x.correction ? "Correction" + (x.motif ? " : " + x.motif : "") : [x.tiers || x.libelle || "Compte " + x.source, x.piece && "pièce " + x.piece].filter(Boolean).join(", ") + (x.estime ? " (estimé)" : ""), effet: x.montant });
        });
      });
    });
    var x = classeur(c, { titre: "Tableau de passage 2072", onglet: "Passage 2072", fichier: ["Tableau 2072", d.annee, d.nom], dossier: d.nom, infos: [["Exercice", "clos le " + d.cloture], ["Associés", String(d.associes.length)]],
      question: "Quel résultat foncier la SCI déclare-t-elle sur la 2072 pour " + d.annee + " ?", reponse: "foncier", reponseNom: t.foncier < 0 ? "déficit foncier" : "revenus fonciers",
      conclusion: "La comptabilité est tenue en engagement : elle compte ce qui est dû. La 2072 compte ce qui est encaissé et payé. Tout le tableau sert à passer de l'un à l'autre." });
    x.donnee("comptable", "Résultat comptable", d.comptable, "eur", "FEC, comptes 7 moins comptes 6").donnee("lots", "Nombre de lots loués", t.lots, "nb", "Saisi dans l'outil").donnee("unite", "Forfait par lot", d.forfaitLot, "eur", "CGI, art. 31 : autres frais de gestion");
    if (d.associes.some(function (y) { return y.type === "morale"; })) x.donnee("retraitements", "Retraitements fiscaux", d.retraitements, "eur", "Réintégrations moins déductions, saisies dans l'outil");
    if (avecLoyers && d.encaisse) x.donnee("banque", "Règlements des locataires en banque, hors taxes", d.encaisse, "eur", "FEC, comptes 411 et 512 ; sert de contrôle à l'étape 3");
    if (d.totalParts) x.donnee("parts", "Total des parts de la SCI", d.totalParts, "dec", "Saisi dans l'outil, à rapprocher des statuts");

    x.etape("Quels comptes restent hors de la 2072 ?", "Une dotation aux amortissements ne donne lieu à aucun paiement : ce n'est pas une charge foncière. On écarte ces comptes avant tout calcul.", t.hors.length ? "h.solde.total" : "Aucun compte");
    if (t.hors.length) x.tableau({ cle: "h", totaux: ["solde"], totalNom: "Total non repris", colonnes: [{ cle: "nom", nom: "Compte", large: 2 }, { cle: "motif", nom: "Motif", large: 4 }, { cle: "solde", nom: "Solde comptable", format: "eur" }], lignes: t.hors.map(function (l) { return { nom: l.compte + " - " + l.libelle, motif: l.motif, solde: l.solde }; }), comment: "une charge porte le signe moins, un produit le signe plus." });

    x.etape("Quelles sommes sont à cheval sur deux années ?", "Un loyer dû en décembre et payé en janvier compte en janvier. On relève chaque décalage : à la clôture (année N) et à l'ouverture (année N-1).", regul.length ? "r.effet.total" : "Aucun décalage");
    if (regul.length) x.tableau({ cle: "r", abrege: true, totaux: ["effet"], totalNom: "Effet des décalages", colonnes: [{ cle: "origine", nom: "Origine", large: 2 }, { cle: "compte", nom: "Compte" }, { cle: "sens", nom: "Décalage", large: 3 }, { cle: "effet", nom: "Effet sur le résultat", format: "eur" }], lignes: regul,
      comment: "une charge encore à payer à la clôture est annulée, son effet est positif ; un loyer encore à recevoir est retiré, son effet est négatif. À l'ouverture, les signes s'inversent : la somme a été réglée pendant l'exercice. Une somme réglée d'avance suit la même logique, elle compte l'année du règlement." });

    // Un tableau par section : le solde du compte, corrigé de ses décalages (sommes prises dans la liste ci-dessus).
    var pose = function (s) {
      var courts = s.cle === "loyers" ? ["D'avance N", "D'avance N-1", "À recevoir N", "À recevoir N-1"] : ["À payer N", "À payer N-1", "D'avance N", "D'avance N-1"];
      x.tableau({ cle: s.cle, titre: s.nom, totaux: ["solde"].concat(SENS, ["total"]), totalNom: "Total", colonnes: [{ cle: "nom", nom: "Compte" }, { cle: "solde", nom: "Solde comptable", format: "eur" }].concat(SENS.map(function (k, i) {
        return { cle: k, nom: courts[i], format: "eur", formule: regul.length ? function (l) { return "SUMIFS({r.effet},{r.compte},\"" + l.compte + "\",{r.sens},\"" + effet(s, k) + "\")"; } : "0" };
      })).concat([{ cle: "total", nom: "Solde déclaration", format: "eur", formule: "[solde]+[a]+[b]+[c]+[d]" }]), lignes: s.lignes.map(function (l) { return { nom: l.compte + " - " + l.libelle, compte: l.compte, solde: l.solde, a: l.a, b: l.b, c: l.c, d: l.d, total: l.total }; }),
        comment: s === sections[0] || s === charges[0] ? "solde déclaration = solde comptable + les quatre décalages, repris de la liste de l'étape 2." : "" });
    };
    x.etape("Quels loyers la SCI a-t-elle encaissés ?", "Un loyer est imposé l'année où il est reçu, même s'il concerne une autre année.", avecLoyers ? "loyers.total.total" : "Aucun loyer");
    if (avecLoyers) pose(loyers);
    if (avecLoyers && d.encaisse) x.calcul("controle", "Contrôle : écart avec les règlements lus en banque", "{loyers.total.total}-{banque}", loyers.totaux.total - d.encaisse, "eur", "Loyers déclarés − {banque}. Un écart important demande de revoir les comptes locataires");
    var totalCharges = somme(charges.map(function (s) { return { v: s.totaux.total }; }), "v");
    x.etape("Quelles charges a-t-elle payées ?", "Même règle en sens inverse : une charge se déduit l'année où elle est payée.", charges.length ? "charges" : "Aucune charge");
    charges.forEach(pose);
    if (charges.length) x.calcul("charges", "Charges payées, toutes sections", charges.map(function (s) { return "{" + s.cle + ".total.total}"; }).join("+"), totalCharges, "eur", "Somme des totaux « Solde déclaration » des tableaux ci-dessus", true);
    if (notes.length) x.tableau({ cle: "n", titre: "Vos observations", totaux: [], colonnes: [{ cle: "nom", nom: "Compte", large: 2 }, { cle: "note", nom: "Observation", large: 5 }], lignes: notes });

    x.etape("Quel résultat foncier déclarer ?", "Aux loyers encaissés, on retire les charges payées, puis 20 € par local pour les petits frais de gestion.", "foncier")
      .calcul("forfait", "Forfait de 20 € par lot", "-{unite}*{lots}", t.forfait, "eur", "− {unite} × {lots}")
      .resultat("foncier", t.foncier < 0 ? "Déficit foncier" : "Revenus fonciers", (avecLoyers ? "{loyers.total.total}+" : "") + (charges.length ? "{charges}+" : "") + "{forfait}", t.foncier, "eur", (avecLoyers ? "Loyers encaissés + " : "") + (charges.length ? "{charges} + " : "") + "{forfait}. Les charges portent déjà le signe moins");

    x.etape("Retrouve-t-on ce résultat en partant de la comptabilité ?", "C'est la preuve du tableau : deux chemins différents doivent donner le même montant.", "ecart")
      .calcul("preuve", "Résultat foncier, depuis le résultat comptable", "{comptable}" + (t.hors.length ? "-{h.solde.total}" : "") + (regul.length ? "+{r.effet.total}" : "") + "+{forfait}", t.foncier, "eur", "{comptable}" + (t.hors.length ? " − total non repris (étape 1)" : "") + (regul.length ? " + effet des décalages (étape 2)" : "") + " + {forfait}")
      .calcul("ecart", "Écart entre les deux chemins", "ROUND({foncier}-{preuve},2)", 0, "eur", "{foncier} − {preuve}. L'écart doit être nul", true);

    var qui = [["physique", "Associés aux revenus fonciers", "foncier", t.foncier, "Résultat foncier"], ["morale", "Associés à l'IS, ou au réel BIC ou BA", "bic", d.bic, "Résultat BIC"]].map(function (g) { return g.concat([d.associes.filter(function (y) { return y.type === g[0]; })]); }).filter(function (g) { return g[5].length; });
    x.etape("Que déclare chaque associé ?", "Chacun reçoit sa part selon ses parts sociales. Un particulier ou une société à l'IR prend le résultat foncier. Une société à l'IS, ou une entreprise au réel BIC ou BA, prend le résultat calculé en engagement.", !d.associes.length ? "Associés à renseigner" : !d.totalParts ? "Parts à renseigner" : d.associes.length + (d.associes.length > 1 ? " associés" : " associé"));
    if (d.totalParts) qui.forEach(function (g) {
      if (g[0] === "morale") x.calcul("bic", "Résultat BIC", "{comptable}+{retraitements}", d.bic, "eur", "{comptable} + {retraitements}", true);
      x.tableau({ cle: g[0], titre: g[1], totaux: ["part"], totalNom: "Total réparti", colonnes: [{ cle: "nom", nom: "Associé", large: 3 }, { cle: "parts", nom: "Parts", format: "dec" }, { cle: "taux", nom: "Détention", format: "pct", formule: "[parts]/{parts}" }, { cle: "part", nom: g[4], format: "eur", formule: function (l) {
        var ecart = l.part - (g[3] < 0 ? -1 : 1) * Math.round(Math.abs(g[3]) * l.parts / d.totalParts);
        return "ROUND({" + g[2] + "}*[parts]/{parts},2)" + (ecart ? (ecart > 0 ? "+" : "-") + Math.abs(ecart) / 100 : "");
      } }], lignes: g[5].map(function (y) { return { nom: y.nom || "Sans nom", parts: y.parts, taux: 1e4 * y.parts / d.totalParts, part: y.part }; }),
        comment: "part de l'associé = " + g[4].toLowerCase().replace("bic", "BIC") + " × ses parts ÷ total des parts de la SCI. Le centime d'arrondi va à l'associé dont la part est la plus proche du centime supérieur." });
      if (g[0] !== "physique") return;
      // Annexe 2 au centime, puis lignes 111 à 114 de la 2044 en euros entiers (tableau-2072-moteur.js, annexe2 et report2044).
      var interets = sections.filter(function (s) { return s.cle === "interets"; })[0], prorata = function (base, montant, k) { return function (l, i) {
        var ecart = l.q[k] - (montant < 0 ? -1 : 1) * Math.round(Math.abs(montant) * l.parts / d.totalParts);
        return "ROUND(" + base + "*{physique.parts." + (i + 1) + "}/{parts},2)" + (ecart ? (ecart > 0 ? "+" : "-") + Math.abs(ecart) / 100 : "");
      }; };
      var A = avecLoyers ? loyers.totaux.total : 0, D = interets ? -interets.totaux.total : 0;
      x.tableau({ cle: "annexe", titre: "Part de chaque associé, annexe 2 de la 2072", totaux: ["brut", "frais", "int", "res"], totalNom: "Total réparti", colonnes: [{ cle: "nom", nom: "Associé", large: 3 }, { cle: "brut", nom: "Revenus bruts", format: "eur", formule: prorata(avecLoyers ? "{loyers.total.total}" : "0", A, 0) },
        { cle: "frais", nom: "Frais et charges", format: "eur", formule: function (l, i) { return "[brut]-[int]-{physique.part." + (i + 1) + "}"; } }, { cle: "int", nom: "Intérêts d'emprunt", format: "eur", formule: prorata(interets ? "(-{interets.total.total})" : "0", D, 2) }, { cle: "res", nom: "Résultat", format: "eur", formule: function (l, i) { return "{physique.part." + (i + 1) + "}"; } }],
        lignes: g[5].map(function (y) { return { nom: y.nom || "Sans nom", parts: y.parts, q: y.annexe, brut: y.annexe[0], frais: y.annexe[1], int: y.annexe[2], res: y.part }; }), comment: "les frais et charges, forfait compris, sont le solde : revenus bruts − intérêts − résultat." });
      x.tableau({ cle: "r44", titre: "À reporter par l'associé personne physique, déclaration 2044", totaux: [], colonnes: [{ cle: "nom", nom: "Associé", large: 3 }].concat([["l111", "Ligne 111, revenus bruts", "brut"], ["l112", "Ligne 112, frais et charges", "frais"], ["l113", "Ligne 113, intérêts", "int"]].map(function (y) {
        return { cle: y[0], nom: y[1], format: "eur", formule: function (l, i) { return "ROUND({annexe." + y[2] + "." + (i + 1) + "},0)"; } };
      }), [{ cle: "l114", nom: "Ligne 114, résultat", format: "eur", formule: "[l111]-[l112]-[l113]" }]),
        lignes: g[5].map(function (y) { return { nom: y.nom || "Sans nom", l111: y.report.l111 * 100, l112: y.report.l112 * 100, l113: y.report.l113 * 100, l114: y.report.l114 * 100 }; }), comment: "chaque ligne s'arrondit à l'euro le plus proche ; la ligne 114 = 111 − 112 − 113, sur les montants arrondis, et peut s'écarter d'un ou deux euros de la part au centime. Numéros de lignes de la 2044 des revenus 2025, à vérifier sur celle de l'année, ainsi que la ligne 112 bis (rénovation énergétique), non calculée." });
    });
    return x.attention(d.alertes).references(d.references);
  };

  // ==================== Tableau de flux de trésorerie ====================
  // Le raisonnement suit la page : résultat, charges et produits sans mouvement d'argent, comptes de bilan classés par poste,
  // passage, puis contrôle par les comptes de trésorerie et recoupements.
  R["tableau-flux-tresorerie"] = function (d, c) {
    var r = d.r, T0 = r.tresorerie, sans = r.groupes.filter(function (p) { return p.cle === "sans"; })[0], autres = r.groupes.filter(function (p) { return p.cle !== "sans"; });
    var T = racine.MoteurTresorerie, couleur = function (l) { return T.sens(l.effet); }, dit = "IF([effet]>0,\"" + T.SENS.genere + "\",IF([effet]<0,\"" + T.SENS.consomme + "\",\"" + T.SENS.nul + "\"))";
    // Postes de chaque étape, dans l'ordre du graphique : mêmes étapes que la page et le PDF client.
    var etapes = r.etapes.filter(function (e) { return e.postes.length; }), postes = [];
    etapes.forEach(function (e) { e.postes.forEach(function (p) { postes.push({ etape: e.nom, sens: T.SENS[T.sens(p.montant)], poste: p.nom, numeros: p.comptes, sans: p.cle === "sans", effet: p.montant }); }); });
    var x = classeur(c, { titre: "Tableau de flux de trésorerie", onglet: "Résultat à trésorerie", fichier: ["Flux de tresorerie", Math.floor((r.cloture || r.fin) / 10000), d.nom], dossier: d.nom, infos: [["Période", r.periode]],
      question: "Comment passe-t-on du résultat à la variation de la trésorerie ?", reponse: "variation", reponseNom: "variation de la trésorerie",
      conclusion: r.phrases.map(function (p) { return p.texte + (p.suite ? " " + p.suite : ""); }).join(" ") || "Aucun poste ne sépare le résultat de la trésorerie." });
    x.donnee("produits", "Produits", d.produits, "eur", "FEC, comptes 7, crédits moins débits").donnee("charges", "Charges", d.charges, "eur", "FEC, comptes 6, débits moins crédits");
    if (!r.sansAN) x.donnee("ouverture", "Trésorerie au départ", T0.ouverture, "eur", "FEC, à-nouveaux des comptes de trésorerie");
    x.etape("Quel est le résultat de la période ?", "C'est le point de départ. Il compte ce qui est facturé et dû, pas ce qui est encaissé et payé.", "resultat").calcul("resultat", "Résultat", "{produits}-{charges}", r.resultat, "eur", null, true);
    x.etape("Quelles charges et quels produits ne passent pas par la banque ?", "Une dotation ne sort pas d'argent. Un prix de cession est un encaissement d'investissement, compté à part. On les retire du résultat.", sans ? "s.effet.total" : "Aucun compte");
    if (sans) x.tableau({ cle: "s", totaux: ["effet"], totalNom: sans.nom, colonnes: [{ cle: "nom", nom: "Compte", large: 3 }, { cle: "debit", nom: "Débits", format: "eur" }, { cle: "credit", nom: "Crédits", format: "eur" }, { cle: "effet", nom: "Effet", format: "eur", formule: "[debit]-[credit]" }],
      lignes: sans.lignes.map(function (l) { return { nom: (l.c + " " + l.lib).trim(), debit: l.d, credit: l.k, effet: l.m }; }), comment: "effet = débits − crédits : une charge est rajoutée, un produit est retiré." });
    var comptes = [];
    autres.forEach(function (p) { p.lignes.forEach(function (l) { comptes.push({ compte: (l.c + " " + l.lib).trim(), poste: p.nom, net: l.k - l.d, part: l.m - (l.k - l.d), effet: l.m }); }); });
    x.etape("Qu'est-ce qui a bougé dans les autres comptes ?", "Une dette qui augmente laisse de l'argent en banque. Une créance, un stock ou une immobilisation qui augmente en prend.", comptes.length ? "b.effet.total" : "Aucun mouvement");
    if (comptes.length) x.tableau({ cle: "b", abrege: true, totaux: ["effet"], totalNom: "Total des comptes", colonnes: [{ cle: "compte", nom: "Compte", large: 2 }, { cle: "poste", nom: "Poste", large: 2 }, { cle: "net", nom: "Crédits moins débits", format: "eur" }, { cle: "part", nom: "Compté ailleurs", format: "eur" }, { cle: "effet", nom: "Effet", format: "eur", formule: "[net]+[part]" }], lignes: comptes,
      comment: "effet = crédits − débits + part comptée ailleurs. Cette part annule la contrepartie des dotations, reprises et sorties de biens, déjà retirées à l'étape 2 ; elle passe aussi d'un poste à l'autre la fraction d'un compte que ses écritures y rattachent ; pour un emprunt, elle sépare les sommes reçues des remboursements." });
    x.etape("Quelle étape a pris ou laissé de l'argent ?", "On additionne les comptes de chaque poste, puis les postes de chaque étape. Le total des étapes, ajouté au résultat, donne la variation de la trésorerie.", "variation");
    if (postes.length) {
      x.tableau({ cle: "p", titre: "Les postes", totaux: ["effet"], totalNom: "Total des postes", colonnes: [{ cle: "etape", nom: "Étape" }, { cle: "poste", nom: "Poste", large: 2 }, { cle: "numeros", nom: "Comptes", large: 2 }, { cle: "sens", nom: "Sens", formule: dit, sens: couleur }, { cle: "effet", nom: "Effet", format: "eur", sens: couleur, formule: function (l) { return l.sans ? "{s.effet.total}" : "SUMIFS({b.effet},{b.poste},\"" + l.poste + "\")"; } }],
        lignes: postes, comment: "chaque poste additionne ses comptes de l'étape 3" + (sans && sans.montant ? " ; celui des charges et produits sans mouvement d'argent vient de l'étape 2." : ".") });
      x.tableau({ cle: "e", titre: "Les étapes, du résultat à la trésorerie", totaux: ["effet"], totalNom: "Total des étapes", colonnes: [{ cle: "etape", nom: "Étape", large: 4 }, { cle: "sens", nom: "Sens", formule: dit, sens: couleur }, { cle: "effet", nom: "Effet", format: "eur", sens: couleur, formule: function (l) { return "SUMIFS({p.effet},{p.etape},\"" + l.etape + "\")"; } }],
        lignes: etapes.map(function (e) { return { etape: e.nom, sens: T.SENS[T.sens(e.montant)], effet: e.montant }; }), comment: "chaque étape additionne ses postes. Ce sont les étapes du graphique et du PDF client." });
    }
    if (postes.length) {
      var gagne = r.resultat > 0, perd = r.resultat < 0;
      x.calcul("genere", "Total généré", (gagne ? "{resultat}+" : "") + "SUMIF({e.effet},\">0\")", r.bilan.genere, "eur", (gagne ? "Bénéfice et étapes" : "Étapes") + " qui ont généré de la trésorerie");
      x.calcul("consomme", "Total consommé", (perd ? "{resultat}+" : "") + "SUMIF({e.effet},\"<0\")", r.bilan.consomme, "eur", (perd ? "Perte et étapes" : "Étapes") + " qui ont consommé de la trésorerie. Généré + consommé = variation");
    }
    x.resultat("variation", "Variation de la trésorerie", "{resultat}" + (postes.length ? "+{e.effet.total}" : ""), T0.variation, "eur", "{resultat}" + (postes.length ? " + total des étapes" : ""));
    if (!r.sansAN) x.calcul("cloture", "Trésorerie à l'arrivée", "{ouverture}+{variation}", T0.cloture);
    x.etape("Retrouve-t-on cette variation dans les comptes de trésorerie ?", r.definition + " L'écart est toujours nul si les écritures sont équilibrées : il prouve l'addition, pas le classement.", "ecart");
    if (T0.comptes.length) x.tableau({ cle: "t", totaux: ["effet"], totalNom: "Variation lue dans les comptes", colonnes: [{ cle: "nom", nom: "Compte", large: 3 }, { cle: "debit", nom: "Débits", format: "eur" }, { cle: "credit", nom: "Crédits", format: "eur" }, { cle: "effet", nom: "Variation", format: "eur", formule: "[debit]-[credit]" }], lignes: T0.comptes.map(function (l) { return { nom: (l.c + " " + l.lib).trim(), debit: l.d, credit: l.k, effet: l.m }; }), comment: "variation = débits − crédits, hors à-nouveaux." });
    x.calcul("ecart", "Écart", "ROUND({variation}" + (T0.comptes.length ? "-{t.effet.total}" : "") + ",2)", 0, "eur", "Variation expliquée − variation lue dans les comptes. L'écart doit être nul", true);
    if (d.plaquette) {   // tableau des comptes annuels : mêmes lignes que la page et son PDF
      var P = d.plaquette, L = T.lignesPlaquette(P.n, P.avant, P.masque), rang = {}, an = function (q) { return (q.cloture ? "Clos " : "Au ") + T.dateColonne(q); };
      L.forEach(function (y, i) { rang[y.n.cle] = i + 1; });
      // Un total additionne ses lignes ; le résultat et la trésorerie d'ouverture viennent des étapes précédentes ; le reste est repris de l'outil.
      var fait = function (col) { return function (y) {
        if (y.x[col].inconnu) return "";
        if (y.x[col].somme) return y.x[col].somme.filter(function (k) { return rang[k]; }).map(function (k) { return "{q." + col + "." + rang[k] + "}"; }).join("+") || "0";
        return col !== "n" ? "" : y.x.n.cle === "res" ? "{resultat}" : y.x.n.cle === "ouv" ? "{ouverture}" : "";
      }; }, cote = function (l) { return !l || l.inconnu || !l.montant && !l.total ? null : l.montant; };
      x.etape("Comment ces mouvements se présentent-ils dans la plaquette ?", "Les mêmes comptes, rangés en trois flux : exploitation, investissement et financement. Le tableau part aussi du résultat.", "q.n." + rang["var"]);
      x.tableau({ cle: "q", titre: "Tableau de flux de trésorerie, en euros", totaux: [], fort: function (y) { return y.x.n.total; },
        colonnes: [{ cle: "ligne", nom: "Ligne", large: P.avant ? 5 : 6 }, { cle: "n", nom: an(P.n), format: "plaquette", formule: fait("n") }].concat(P.avant ? [{ cle: "avant", nom: an(P.avant), format: "plaquette", formule: fait("avant") }] : []),
        lignes: L.map(function (y) { var l = y.n; return { x: y, ligne: (l.signe ? l.signe + " " : "") + l.nom + (l.renvoi ? " (" + l.renvoi + ")" : "") + (l.lettre ? " (" + l.lettre + ")" : ""), n: cote(l), avant: cote(y.avant) }; }),
        comment: "les montants en bleu rangent les comptes des étapes 2 et 3 par nature, et par sens pour les sommes reçues ou rendues. (e) = (b) + (c) + (d)" + (rang.prec ? " + montants à préciser" : "") + " ; (f) = (a) + (e). " + T.notesPlaquette(P.n, P.avant).join(" ") });
      x.calcul("raccord", "Écart avec la variation", "ROUND({q.n." + rang["var"] + "}-{variation},2)", 0, "eur", "Variation (e) du tableau − variation de l'étape 4. L'écart doit être nul", true);
    }
    var l = r.recoupements.filter(function (y) { return y.etat !== "sans" && y.cle !== "tresorerie"; });
    x.etape("Le classement résiste-t-il à d'autres contrôles ?", "Ces recoupements passent par d'autres comptes que le tableau. Un écart désigne une écriture à relire.", l.length ? l.every(function (y) { return y.etat === "ok"; }) ? "Tous conformes" : "À regarder" : "Sans objet");
    if (l.length) x.tableau({ cle: "k", titre: "Recoupements", totaux: [], colonnes: [{ cle: "nom", nom: "Contrôle", large: 2 }, { cle: "lu", nom: "Lu dans", large: 2 }, { cle: "calc", nom: "Recalculé", format: "eur" }, { cle: "attendu", nom: "Lu", format: "eur" }, { cle: "ecart", nom: "Écart", format: "eur", formule: "[calc]-[attendu]" }], lignes: l.map(function (y) { return { nom: y.nom, lu: y.nomTotal, calc: y.total, attendu: y.attendu, ecart: y.ecart }; }), comment: "écart = recalculé − lu dans les comptes." });
    return x.attention(d.alertes).references(d.references);
  };
})(typeof window !== "undefined" ? window : globalThis);
