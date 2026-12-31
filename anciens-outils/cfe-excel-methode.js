// Méthode Excel de l'ancien outil CFE : à remettre dans excel-methodes.js si l'outil revient.
  R["cfe-plafonnement"] = function (d, c) {
    var r = d.r, va = r.va, deg = r.l1.degrevBase + r.l1.degrevAutres, micro = r.micro;
    var x = classeur(c, { titre: "Plafonnement de la CET selon la valeur ajoutée " + d.annee, onglet: "Plafonnement CET", fichier: ["Plafonnement CET", d.annee, d.dossier], dossier: d.dossier, infos: [["Année d'imposition", String(d.annee)], ["Formulaire", r.formulaire], ["Demande à déposer avant le", dt(r.delai)]],
      question: "La cotisation foncière dépasse-t-elle ce que l'entreprise doit supporter, compte tenu de sa valeur ajoutée ?", reponse: "demande", reponseNom: "dégrèvement à demander", conclusion: r.demande ? "La demande vaut réclamation : elle se dépose au service des impôts de l'établissement principal, au plus tard le " + dt(r.delai) + "." : "Aucun dégrèvement à demander pour cette année." });
    x.donnee("cfe", "Cotisations de CFE", r.l1.montant, "euros", "Avis de CFE, " + d.etabs.length + (d.etabs.length > 1 ? " établissements" : " établissement"));
    if (deg) x.donnee("deg", "Dégrèvements déjà obtenus", deg, "euros", "Avis de CFE");
    if (r.l2) x.donnee("mini2", "Cotisation minimum due", r.l2, "euros", "Avis : elle n'est pas plafonnée"); else x.donnee("mini", "Cotisation minimum de l'établissement principal", r.l62 || 0, "euros", "Avis de l'établissement principal");
    if (!micro) x.donnee("cvae", "CVAE due", r.l4, "euros", "Déclaration de l'année");
    x.donnee("taux", "Taux de plafonnement", Math.round(r.taux * 10000) / 100, "pct", "Fixé par la loi pour " + d.annee);
    var det = (va.details || []).filter(function (y) { return y.montant; }).map(function (y) { return { libelle: y.libelle, ligne: String(y.ligne || ""), montant: y.montant * y.sens }; });
    if (det.length) x.tableau({ cle: "va", titre: "Valeur ajoutée, poste par poste (les charges sont en négatif)", totaux: ["montant"], totalNom: "Total", colonnes: [{ cle: "libelle", nom: "Poste", large: 4 }, { cle: "ligne", nom: "Ligne" }, { cle: "montant", nom: "Montant", format: "euros" }], lignes: det });
    else x.donnee("vaSaisie", micro ? "Recettes, moins achats et rétrocessions" : "Valeur ajoutée retenue", micro ? va.produite : va.retenue, "euros", micro ? "Comptabilité de la période" : "Liasse fiscale");
    if (d.reprise && d.reprise.comptes.length) x.tableau({ cle: "fec", titre: d.reprise.texte, colonnes: [{ cle: "libelle", nom: "Poste", large: 3 }, { cle: "comptes", nom: "Comptes repris", large: 2 }, { cle: "montant", nom: "Montant", format: "euros" }], lignes: d.reprise.comptes });
    if (va.ca) x.donnee("ca", "Chiffre d'affaires de la période", va.ca, "euros", "Même période que la valeur ajoutée");
    x.etape("Quelles cotisations peuvent être plafonnées ?", "On part de la CFE des avis. On retire ce qui a déjà été dégrevé, et la cotisation minimum quand elle est due.", "l3")
      .calcul("l3", "Cotisations à plafonner", "MAX(0,{cfe}" + (deg ? "-{deg}" : "") + (r.l2 ? "-{mini2}" : "") + ")", r.l3, "euros", "{cfe}" + (deg ? " − {deg}" : "") + (r.l2 ? " − {mini2}" : ""))
      .calcul("cet", micro ? "Contribution économique territoriale" : "Avec la CVAE", micro ? "{l3}" : "{l3}+{cvae}", r.cet, "euros");
    x.etape("Quelle richesse l'entreprise a-t-elle créée ?", "La valeur ajoutée mesure ce que l'entreprise produit, moins ce qu'elle achète. Elle est limitée à une part du chiffre d'affaires.", "retenue");
    if (micro) x.calcul("retenue", "Valeur ajoutée retenue", "MAX(0,ROUND({vaSaisie}*80%,0))", va.retenue, "euros", "80 % de : {vaSaisie}");
    else if (!det.length) x.calcul("retenue", "Valeur ajoutée retenue", "{vaSaisie}", va.retenue, "euros");
    else {
      x.calcul("prod", "Valeur ajoutée produite", "{va.montant.total}", va.produite, "euros", "Total des postes")
        .calcul("lim", "Limite : " + va.pctCa + " % du chiffre d'affaires", "ROUND({ca}*" + va.pctCa + "%,0)".replace("{ca}", va.ca ? "{ca}" : "0"), Math.round(va.ca * va.pctCa / 100), "euros", va.ca ? null : "Chiffre d'affaires nul")
        .calcul("avant", "Le plus petit des deux", "MIN({prod},{lim})", va.corrigee !== null ? va.corrigee : va.produite, "euros");
      if (va.anneePleine !== null) x.donnee("mois", "Mois de la période de référence", va.mois, "nb", "Exercice de l'entreprise").calcul("retenue", "Valeur ajoutée d'une année pleine", "MAX(0,ROUND({avant}*12/{mois},0))", va.retenue, "euros", "{avant} × 12 ÷ {mois}");
      else x.calcul("retenue", "Valeur ajoutée retenue", "MAX(0,{avant})", va.retenue, "euros");
    }
    x.etape("Quel est le plafond ?", "La loi limite la contribution à un faible pourcentage de cette valeur ajoutée.", "plafond").calcul("plafond", "Plafond", "ROUND({retenue}*{taux},0)", r.plafond, "euros")
      .etape("De combien dépasse-t-on ?", "Tout ce qui dépasse le plafond peut être rendu.", "exces").calcul("exces", "Part au-delà du plafond", "MAX(0,{cet}-{plafond})", r.degrevement, "euros")
      .etape("Peut-on tout demander ?", "Le dégrèvement ne peut ni descendre sous la cotisation minimum, ni dépasser la CFE elle-même.", "demande");
    if (r.l2) x.resultat("demande", "Dégrèvement à demander", "MIN({exces},{l3})", r.demande, "euros");
    else x.calcul("max", "Dégrèvement maximum", "MAX(0,{cet}-{mini})", r.l63, "euros").resultat("demande", "Dégrèvement à demander", "MIN({exces},{max},{l3})", r.demande, "euros", "Le plus petit des trois : {exces} ; {max} ; {l3}");
    return finit(x, c, [["demande", r.demande * 100]], ["CGI, art. 1647 B sexies : plafonnement selon la valeur ajoutée ; art. 1647 D : cotisation minimum.", "BOI-IF-CFE-40-30-20-30 : calcul de la valeur ajoutée et demande de dégrèvement."]);
  };
