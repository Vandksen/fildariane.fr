/* Échéances des barèmes du site (depuis 1.263.0) : chaque valeur datée connaît sa date de fin.
   fin : dernier jour où la valeur est à jour. Passé ce jour, l'outil le dit à l'écran et scripts/controle-baremes.js échoue,
   sauf si « report » (AAAA-MM-JJ) est posé avec son motif : la nouvelle valeur n'est pas publiée, ou pas encore relue.
   Un report repousse le contrôle, jamais le message à l'écran. Barème mis à jour : changer « fin », retirer « report ». */
(function (racine) {
  "use strict";
  var L = [
    { nom: "Taux maximal des intérêts déductibles", fichier: "donnees-mensuelles.js", pages: ["taux-interets", "interets-courus"], fin: "2027-01-30", source: "service-public.gouv.fr, F32966 ; clôtures du 31/12/2026 au 30/01/2027 à confirmer (4,54 %, LégiFiscal)" },
    { nom: "Indices des loyers ILC, ILAT et ICC", fichier: "donnees-mensuelles.js", pages: ["revalorisation-loyer"], fin: "2027-03-31", source: "Insee, parution trimestrielle" },
    { nom: "Taux de l'intérêt légal", fichier: "donnees-mensuelles.js", pages: ["taux-interet-legal", "penalites-retard"], fin: "2027-06-30", source: "arrêté semestriel, service-public.gouv.fr, F783" },
    { nom: "Taux de refinancement de la BCE", fichier: "donnees-mensuelles.js", pages: ["penalites-retard"], fin: "2027-06-30", source: "Banque centrale européenne" },
    { nom: "Droits de mutation par département", fichier: "donnees-mensuelles.js", pages: ["marchand-de-biens"], fin: "2027-05-31", source: "impots.gouv.fr, édition annuelle de juin" },
    { nom: "Impôt sur le revenu, décote et quotient familial", fichier: "remuneration-moteur.js", pages: ["remuneration-dirigeant"], fin: "2027-12-31", source: "loi de finances" },
    { nom: "Cotisations sociales", fichier: "remuneration-moteur.js", pages: ["remuneration-dirigeant", "rem-gerance"], fin: "2027-12-31", source: "Urssaf ; décret n° 2026-1364 du 30 décembre 2026 ; circulaire Agirc-Arrco 2026-4-SG-DRJ" },
    { nom: "Frais professionnels de 10 %, minimum et maximum", fichier: "remuneration-moteur.js", pages: ["remuneration-dirigeant"], fin: "2026-12-31", report: "2027-03-31", motif: "Les limites des revenus de 2026 ne sont pas encore publiées : celles des revenus de 2025 sont reprises.", source: "CGI, art. 83 ; impots.gouv.fr" },
    { nom: "Points de retraite complémentaire des indépendants", fichier: "remuneration-moteur.js", pages: ["remuneration-dirigeant"], fin: "2026-12-31", report: "2027-03-31", motif: "Les valeurs de 2027 n'ont pas été trouvées : celles de 2026 sont reprises.", source: "Conseil de la protection sociale des travailleurs indépendants" },
    { nom: "Points de retraite Agirc-Arrco", fichier: "remuneration-moteur.js", pages: ["remuneration-dirigeant"], fin: "2027-10-31", source: "Agirc-Arrco" },
    { nom: "Taxes sur les véhicules", fichier: "tvs-moteur.js", pages: ["tvs"], fin: "2027-12-31", source: "Code des impositions sur les biens et services" },
    { nom: "Abattement des véhicules électriques", fichier: "avantage-nature.html", pages: ["avantage-nature"], fin: "2027-12-31", source: "Urssaf, avantages en nature au 1er janvier 2027 ; arrêté du 25 février 2025" },
    { nom: "Barème kilométrique", fichier: "indemnites-km.html", pages: ["indemnites-km"], fin: "2027-04-30", source: "impots.gouv.fr, parution au printemps" },
    { nom: "Émoluments du notaire", fichier: "transmission-moteur.js", pages: ["transmission"], fin: "2028-02-29", source: "Code de commerce, art. A444-67" },
    { nom: "Classification de Nice", fichier: "nice-donnees.js", pages: ["taxes-marque"], fin: "2027-12-31", source: "OMPI, NCL 13-2027" },
    { nom: "Déficit foncier de 21 400 €", fichier: "tableau-2072.html", pages: ["tableau-2072"], fin: "2027-12-31", source: "CGI, art. 156" },
    { nom: "Ventes immobilières", fichier: "dvf/meta.json", pages: ["ventes-immobilieres"], fin: "2027-05-31", source: "data.gouv.fr, édition du printemps" },
    { nom: "Règlement du plan comptable, version 2026", fichier: "reglement-pcg-donnees.js", pages: ["reglement-pcg"], fin: "2027-02-28", source: "Autorité des normes comptables : version 2026 toujours en ligne le 02/01/2027, pas de version 2027" },
    { nom: "Guide BNC, revenus de 2025", fichier: "guide-bnc.html", pages: ["guide-bnc"], fin: "2027-03-31", source: "éditeur du guide" },
    { nom: "Montants liés au plafond de la sécurité sociale", fichier: "recommandations-donnees.js", pages: ["recommandations"], fin: "2027-12-31", source: "arrêté du 18 novembre 2026" },
    { nom: "Seuils de franchise de TVA", fichier: "recommandations-donnees.js", pages: ["recommandations"], fin: "2027-12-31", source: "impots.gouv.fr (maintien en 2027 repris de LégiFiscal)" },
    { nom: "Cesu préfinancé", fichier: "recommandations-donnees.js", pages: ["recommandations"], fin: "2026-12-31", report: "2027-02-28", motif: "Le plafond de 2027 n'est pas encore publié : celui de 2026 (2 591 €) est affiché.", source: "economie.gouv.fr" }
  ];
  // Barèmes échus à la date donnée (« AAAA-MM-JJ »), pour une page ou pour tout le site.
  function echus(jour, page) { return L.filter(function (e) { return e.fin < jour && (!page || e.pages.indexOf(page) !== -1); }); }
  var api = { LISTE: L, echus: echus };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else racine.EcheancesBaremes = api;
})(typeof window !== "undefined" ? window : this);
