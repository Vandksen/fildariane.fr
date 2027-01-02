/* Échéances des barèmes du site (depuis 1.263.0) : chaque valeur datée connaît sa date de fin.
   fin : dernier jour où la valeur est à jour. Passé ce jour, l'outil le dit à l'écran et scripts/controle-baremes.js échoue,
   sauf si « report » (AAAA-MM-JJ) est posé avec son motif : la nouvelle valeur n'est pas publiée, ou pas encore relue.
   Un report repousse le contrôle, jamais le message à l'écran. Barème mis à jour : changer « fin », retirer « report ». */
(function (racine) {
  "use strict";
  var L = [
    { nom: "Taux maximal des intérêts déductibles", fichier: "donnees-mensuelles.js", pages: ["taux-interets", "interets-courus"], fin: "2026-12-30", report: "2027-02-15", motif: "Le taux des clôtures à partir du 31 décembre 2026 n'a pas été relevé.", source: "service-public.gouv.fr, F32966" },
    { nom: "Indices des loyers ILC, ILAT et ICC", fichier: "donnees-mensuelles.js", pages: ["revalorisation-loyer"], fin: "2027-03-31", source: "Insee, parution trimestrielle" },
    { nom: "Taux de l'intérêt légal", fichier: "donnees-mensuelles.js", pages: ["taux-interet-legal", "penalites-retard"], fin: "2027-06-30", source: "arrêté semestriel, service-public.gouv.fr, F783" },
    { nom: "Taux de refinancement de la BCE", fichier: "donnees-mensuelles.js", pages: ["penalites-retard"], fin: "2027-06-30", source: "Banque centrale européenne" },
    { nom: "Droits de mutation par département", fichier: "donnees-mensuelles.js", pages: ["marchand-de-biens"], fin: "2027-05-31", source: "impots.gouv.fr, édition annuelle de juin" },
    { nom: "Impôt sur le revenu, décote et quotient familial", fichier: "remuneration-moteur.js", pages: ["remuneration-dirigeant"], fin: "2027-12-31", source: "loi de finances" },
    { nom: "Cotisations sociales et frais de 10 %", fichier: "remuneration-moteur.js", pages: ["remuneration-dirigeant", "rem-gerance"], fin: "2026-12-31", report: "2027-03-31", motif: "Les taux de cotisations de 2027 n'ont pas été relus : ceux de 2026 sont repris.", source: "Urssaf" },
    { nom: "Points de retraite Agirc-Arrco", fichier: "remuneration-moteur.js", pages: ["remuneration-dirigeant"], fin: "2027-10-31", source: "Agirc-Arrco" },
    { nom: "Taxes sur les véhicules", fichier: "tvs-moteur.js", pages: ["tvs"], fin: "2027-12-31", source: "Code des impositions sur les biens et services" },
    { nom: "Abattement des véhicules électriques", fichier: "avantage-nature.html", pages: ["avantage-nature"], fin: "2026-12-31", report: "2027-02-28", motif: "L'abattement de 2027 n'a pas été relu.", source: "Urssaf et Bulletin officiel de la Sécurité sociale" },
    { nom: "Barème kilométrique", fichier: "indemnites-km.html", pages: ["indemnites-km"], fin: "2027-04-30", source: "impots.gouv.fr, parution au printemps" },
    { nom: "Émoluments du notaire", fichier: "transmission-moteur.js", pages: ["transmission"], fin: "2028-02-29", source: "Code de commerce, art. A444-67" },
    { nom: "Classification de Nice", fichier: "nice-donnees.js", pages: ["taxes-marque"], fin: "2026-12-31", report: "2027-02-28", motif: "La version 2027 s'applique depuis le 1er janvier 2027 ; l'outil porte encore celle de 2026.", source: "OMPI, NCL 13-2027" },
    { nom: "Déficit foncier de 21 400 €", fichier: "tableau-2072.html", pages: ["tableau-2072"], fin: "2027-12-31", source: "CGI, art. 156" },
    { nom: "Ventes immobilières", fichier: "dvf/meta.json", pages: ["ventes-immobilieres"], fin: "2027-05-31", source: "data.gouv.fr, édition du printemps" },
    { nom: "Règlement du plan comptable, version 2026", fichier: "reglement-pcg-donnees.js", pages: ["reglement-pcg"], fin: "2026-12-31", report: "2027-02-28", motif: "L'existence d'une version 2027 n'a pas été contrôlée.", source: "Autorité des normes comptables" },
    { nom: "Guide BNC, revenus de 2025", fichier: "guide-bnc.html", pages: ["guide-bnc"], fin: "2027-03-31", source: "éditeur du guide" },
    { nom: "Montants liés au plafond de la sécurité sociale, Cesu, repas et franchise de TVA", fichier: "recommandations-donnees.js", pages: ["recommandations"], fin: "2026-12-31", report: "2027-02-28", motif: "Les montants de 2027 n'ont pas été relus : ceux de 2026 sont affichés.", source: "Urssaf, economie.gouv.fr, impots.gouv.fr" }
  ];
  // Barèmes échus à la date donnée (« AAAA-MM-JJ »), pour une page ou pour tout le site.
  function echus(jour, page) { return L.filter(function (e) { return e.fin < jour && (!page || e.pages.indexOf(page) !== -1); }); }
  var api = { LISTE: L, echus: echus };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else racine.EcheancesBaremes = api;
})(typeof window !== "undefined" ? window : this);
