// Cas complémentaires de scripts/controle-excel.js : outils sans exemple affiché au départ, et variantes de saisie.
// Chaque « fait » est exécuté dans la page. « seul » : l'exemple de départ n'a pas de résultat, on ne contrôle que le cas.
module.exports = {
  // Conventions réglementées : tout trié, aucune convention, aucune opération, convention à la main.
  "conventions-reglementees": (function () {
    var trie = function (f) { var Q = function (s) { return document.querySelector(s); }, n = document.querySelectorAll("#cadreListe .cv-ligne").length;
      for (var i = 0; i < n; i++) { document.querySelectorAll("#cadreListe .cv-ligne")[i].click(); f(Q, document.querySelectorAll("#cadreListe .cv-ligne")[i].textContent); var m = Q('[data-f="motif"]'); if (m) { m.value = "Motif du contrôle"; m.dispatchEvent(new Event("input", { bubbles: true })); } }
      for (i = 0; i < 4; i++) Q('[data-f="oubli' + i + 'n"]').click(); }, src = "var trie = " + trie + ";";
    return [{ nom: "tout trié", fait: new Function(src + 'trie(function (Q, t) { var c = function (f) { Q(\'#cadreTri [data-f="\' + f + \'"]\').click(); }; if (/Prestations/.test(t)) c("q3n"); if (/Rémunération/.test(t)) c("q2o"); if (/Ventes/.test(t)) c("q4o"); if (/Bénéficiaire/.test(t)) c("q0n"); }); var d = window.donneesExcel(); if (!d.complet || d.nb.reglementee !== 5) throw new Error("tri complet et 5 conventions attendus : " + d.nb.reglementee + ", " + d.bloque.join(" ; "));') },
      { nom: "aucune convention", fait: new Function(src + 'trie(function (Q) { Q(\'#cadreTri [data-f="q0n"]\').click(); }); var d = window.donneesExcel(); if (!d.complet || d.nb.reglementee) throw new Error("aucune convention attendue : " + d.bloque.join(" ; "));') },
      { nom: "aucune opération", fait: function () { document.dispatchEvent(new Event("mini-outils-vide")); document.querySelector('[data-f="+a"]').click(); var d = window.donneesExcel(); if (d && d.ops.length) throw new Error("aucune opération attendue"); } },
      { nom: "à la main", fait: function () { document.querySelector('[data-f="+op"]').click(); var m = document.querySelector('[data-f="m.montant"]'); m.value = "1 250,50"; m.dispatchEvent(new Event("change", { bubbles: true }));
        if (!window.donneesExcel().ops.some(function (o) { return o.montant === 125050; })) throw new Error("convention à la main : 1 250,50 attendus"); } }];
  })(),
  // Taux des pénalités : taux de la BCE majoré de 10 points, puis taux fixe du contrat.
  "tva-avantages-nature": [{ nom: "valeur de la paie, hors taxes", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("valeur", "ht");
      var d = window.donneesExcel(); if (JSON.stringify(d).indexOf("92100") === -1) throw new Error("12 000 hors taxes : 921,00 attendus"); } },
    { nom: "coût toutes taxes comprises", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("valeur", "ttc");
      var d = window.donneesExcel(); if (JSON.stringify(d).indexOf("83175") === -1) throw new Error("12 000 toutes taxes : 831,75 attendus"); } }],
  "penalites-retard": [{ nom: "BCE + 10", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); if (e.type === "checkbox") e.checked = v; else e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("base", "bce"); } },
    { nom: "taux fixe", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); if (e.type === "checkbox") e.checked = v; else e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("base", "fixe"); pose("tauxFixe", "12,00"); } }],
  // Jours fériés d'Alsace-Moselle, puis samedis et dimanches seuls.
  "dates-week-end": [{ nom: "Alsace-Moselle", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); if (e.type === "checkbox") e.checked = v; else e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("alsace", true); pose("source", "Date\tLibellé\tDébit\tCrédit\n03/04/2026\tRepas\t20,00\t\n01/05/2026\tRepas\t30,00\t\n13/06/2026\tRepas\t40,00\t\n26/12/2025\tRepas\t50,00\t\n16/07/2026\tRepas\t60,00\t"); } },
    { nom: "sans jours fériés", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); if (e.type === "checkbox") e.checked = v; else e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("feries", false); } },
    { nom: "jours fériés seuls", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); if (e.type === "checkbox") e.checked = v; else e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("samedi", false); pose("dimanche", false); pose("source", "Date\tLibellé\tDébit\tCrédit\n01/05/2026\tRepas\t30,00\t\n15/08/2026\tRepas\t40,00\t\n16/08/2026\tRepas\t50,00\t"); } }],
  // Export de banque à points-virgules, montant unique signé.
  "import-banque": [{ nom: "soldes du relevé", fait: function () { var e = document.getElementById("source"); e.value = "Date\tLibellé\tDébit\tCrédit\n31/08/2026\tSOLDE AU 31/08/2026\t\t8450,00\n02/09/2026\tLoyer\t1200,00\t\n03/09/2026\tClient\t\t3000,00\n30/09/2026\tNOUVEAU SOLDE AU 30/09/2026\t\t10250,00"; e.dispatchEvent(new Event("input", { bubbles: true })); } }, { nom: "montant signé", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); if (e.type === "checkbox") e.checked = v; else e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("source", "Date;Date de valeur;Libellé;Montant\n02/09/2026;02/09/2026;PRLV LOYER;-1 200,00\n03/09/2026;03/09/2026;VIR CLIENT;3 000,00"); } },
    { nom: "5e colonne « Compte »", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("source", "Date\tLibellé\tDébit\tCrédit\tCompte\n02/09/2026\tLOYER\t1200,00\t\t613200\n03/09/2026\tVIR\t\t3000,00\t411000");
      var lu = window.donneesExcel().ops.map(function (o) { return o.date + " " + o.libelle + " " + o.sortie + " " + o.entree + " " + o.contrepartie; }).join(" | "), attendu = "02/09/2026 LOYER 120000 0 613200 | 03/09/2026 VIR 0 300000 411000";
      if (lu !== attendu) throw new Error("lu : " + lu + " ; attendu : " + attendu);
      if (document.getElementById("alertes").textContent.indexOf("") === -1) throw new Error("alerte absente : " + ""); } },
    { nom: "5e colonne « Compte contrepartie »", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("source", "Date\tLibellé\tDébit\tCrédit\tCompte contrepartie\n02/09/2026\tLOYER\t1200,00\t\t613200\n03/09/2026\tVIR\t\t3000,00\t411000");
      var lu = window.donneesExcel().ops.map(function (o) { return o.date + " " + o.libelle + " " + o.sortie + " " + o.entree + " " + o.contrepartie; }).join(" | "), attendu = "02/09/2026 LOYER 120000 0 613200 | 03/09/2026 VIR 0 300000 411000";
      if (lu !== attendu) throw new Error("lu : " + lu + " ; attendu : " + attendu);
      if (document.getElementById("alertes").textContent.indexOf("") === -1) throw new Error("alerte absente : " + ""); } },
    { nom: "5e colonne sans titre", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("source", "Date\tLibellé\tDébit\tCrédit\t\n02/09/2026\tLOYER\t1200,00\t\t613200\n03/09/2026\tVIR\t\t3000,00\t411000");
      var lu = window.donneesExcel().ops.map(function (o) { return o.date + " " + o.libelle + " " + o.sortie + " " + o.entree + " " + o.contrepartie; }).join(" | "), attendu = "02/09/2026 LOYER 120000 0 613200 | 03/09/2026 VIR 0 300000 411000";
      if (lu !== attendu) throw new Error("lu : " + lu + " ; attendu : " + attendu);
      if (document.getElementById("alertes").textContent.indexOf("") === -1) throw new Error("alerte absente : " + ""); } },
    { nom: "5e colonne « Affectation »", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("source", "Date\tLibellé\tDébit\tCrédit\tAffectation\n02/09/2026\tLOYER\t1200,00\t\t613200\n03/09/2026\tVIR\t\t3000,00\t411000");
      var lu = window.donneesExcel().ops.map(function (o) { return o.date + " " + o.libelle + " " + o.sortie + " " + o.entree + " " + o.contrepartie; }).join(" | "), attendu = "02/09/2026 LOYER 120000 0 613200 | 03/09/2026 VIR 0 300000 411000";
      if (lu !== attendu) throw new Error("lu : " + lu + " ; attendu : " + attendu);
      if (document.getElementById("alertes").textContent.indexOf("") === -1) throw new Error("alerte absente : " + ""); } },
    { nom: "sens − et +", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("source", "Date;Libellé;Montant;Sens\n02/09/2026;LOYER;1200,00;-\n03/09/2026;VIR;3000,00;+\n04/09/2026;AUTRE;5,00;X\n05/09/2026;VIDE;5,00;");
      var lu = window.donneesExcel().ops.map(function (o) { return o.date + " " + o.libelle + " " + o.sortie + " " + o.entree + " " + o.contrepartie; }).join(" | "), attendu = "02/09/2026 LOYER 120000 0 471000 | 03/09/2026 VIR 0 300000 471000";
      if (lu !== attendu) throw new Error("lu : " + lu + " ; attendu : " + attendu);
      if (document.getElementById("alertes").textContent.indexOf("Ligne 4 ignorée : le sens « X »") === -1) throw new Error("alerte absente : " + "Ligne 4 ignorée : le sens « X »"); } },
    { nom: "sens, titre Débit et Crédit", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("source", "Date;Libellé;Montant;Débit/Crédit\n02/09/2026;LOYER;1200,00;D\n03/09/2026;VIR;3000,00;C");
      var lu = window.donneesExcel().ops.map(function (o) { return o.date + " " + o.libelle + " " + o.sortie + " " + o.entree + " " + o.contrepartie; }).join(" | "), attendu = "02/09/2026 LOYER 120000 0 471000 | 03/09/2026 VIR 0 300000 471000";
      if (lu !== attendu) throw new Error("lu : " + lu + " ; attendu : " + attendu);
      if (document.getElementById("alertes").textContent.indexOf("") === -1) throw new Error("alerte absente : " + ""); } },
    { nom: "contrepartie montant, tabulations", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("source", "02/09/2026\tLOYER\t1200,00\t\t500,00\n03/09/2026\tVIR\t\t3000,00\t3 500,00");
      var lu = window.donneesExcel().ops.map(function (o) { return o.date + " " + o.libelle + " " + o.sortie + " " + o.entree + " " + o.contrepartie; }).join(" | "), attendu = "02/09/2026 LOYER 120000 0 471000 | 03/09/2026 VIR 0 300000 471000";
      if (lu !== attendu) throw new Error("lu : " + lu + " ; attendu : " + attendu);
      if (document.getElementById("alertes").textContent.indexOf("Contrepartie refusée, c'est un montant et non un compte (lignes 1, 2)") === -1) throw new Error("alerte absente : " + "Contrepartie refusée, c'est un montant et non un compte (lignes 1, 2)"); } },
    { nom: "contrepartie montant, points-virgules", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("source", "02/09/2026;LOYER;1200,00;;500,00\n03/09/2026;VIR;;3000,00;3500,00");
      var lu = window.donneesExcel().ops.map(function (o) { return o.date + " " + o.libelle + " " + o.sortie + " " + o.entree + " " + o.contrepartie; }).join(" | "), attendu = "02/09/2026 LOYER 120000 0 471000 | 03/09/2026 VIR 0 300000 471000";
      if (lu !== attendu) throw new Error("lu : " + lu + " ; attendu : " + attendu);
      if (document.getElementById("alertes").textContent.indexOf("Contrepartie refusée") === -1) throw new Error("alerte absente : " + "Contrepartie refusée"); } },
    { nom: "soldes et totaux", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("source", "Date;Libellé;Débit;Crédit\n01/09/2026;SOLDE INITIAL;;5 000,00\n02/09/2026;VIR SOLDE FACTURE 12;1200,00;0,00\n03/09/2026;SOLDE FACTURE 12;;10,00\n04/09/2026;TOTAL ENERGIES;20,00;\n05/09/2026;DOUBLE;1,00;2,00\n30/09/2026;TOTAL DES MOUVEMENTS;1200,00;3000,00\n30/09/2026;SOLDE FINAL;;3 800,00");
      var lu = window.donneesExcel().ops.map(function (o) { return o.date + " " + o.libelle + " " + o.sortie + " " + o.entree + " " + o.contrepartie; }).join(" | "), attendu = "02/09/2026 VIR SOLDE FACTURE 12 120000 0 471000 | 03/09/2026 SOLDE FACTURE 12 0 1000 471000 | 04/09/2026 TOTAL ENERGIES 2000 0 471000";
      if (lu !== attendu) throw new Error("lu : " + lu + " ; attendu : " + attendu);
      if (document.getElementById("alertes").textContent.indexOf("Solde ou total, pas une opération (lignes 2, 7, 8)") === -1) throw new Error("alerte absente : " + "Solde ou total, pas une opération (lignes 2, 7, 8)"); } },
    { nom: "titres concurrents", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("source", "Date;Nature de l'opération;Libellé;Montant en devise;Montant EUR\n02/09/2026;PRELEVEMENT;LOYER;-1300,00;(1200,00)\n03/09/2026;VIREMENT;VIR;3300,00;3000,00");
      var lu = window.donneesExcel().ops.map(function (o) { return o.date + " " + o.libelle + " " + o.sortie + " " + o.entree + " " + o.contrepartie; }).join(" | "), attendu = "02/09/2026 LOYER 120000 0 471000 | 03/09/2026 VIR 0 300000 471000";
      if (lu !== attendu) throw new Error("lu : " + lu + " ; attendu : " + attendu);
      if (document.getElementById("alertes").textContent.indexOf("") === -1) throw new Error("alerte absente : " + ""); } },
    { nom: "dates courtes et heures", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("source", "Date;Libellé;Montant\n02/09/26;LOYER;-1200,00\n03/09/2026 10:15;VIR;3000,00\n09/13/2026;US;-2,00");
      var lu = window.donneesExcel().ops.map(function (o) { return o.date + " " + o.libelle + " " + o.sortie + " " + o.entree + " " + o.contrepartie; }).join(" | "), attendu = "02/09/2026 LOYER 120000 0 471000 | 03/09/2026 VIR 0 300000 471000";
      if (lu !== attendu) throw new Error("lu : " + lu + " ; attendu : " + attendu);
      if (document.getElementById("alertes").textContent.indexOf("ignorée (ligne 4)") === -1) throw new Error("alerte absente : " + "ignorée (ligne 4)"); } }],
  // Factures citées dans le libellé du règlement, et facture postérieure au règlement.
  "combinaisons": [{ nom: "factures citées", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); if (e.type === "checkbox") e.checked = v; else e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("cible", "2000,00"); pose("source", "Date\tPièce\tLibellé\tDébit\tCrédit\n02/02/2026\t30101\tFacture 101\t1200,00\t\n10/02/2026\t30102\tFacture 102\t800,00\t\n31/03/2026\t40118\tVIR FACT 101 ET 102\t\t2000,00\n15/04/2026\t30105\tFacture 105\t2000,00\t"); } },
    // Le montant du règlement, écrit dans son libellé, n'est pas un numéro de facture.
    { nom: "montant cité", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("cible", "1500,00");
      [["VIR 1500 EUR FACT 1499", "1499"], ["VIR 1 500,00 FACT 1499", "1499"], ["VIR 1500 FACT 1499", "1499"], ["VIR FACT 1500", "1500"]].forEach(function (c) {
        pose("source", "Date\tPièce\tLibellé\tDébit\tCrédit\n01/02/2026\t1500\tFacture 1500\t1500,00\t\n02/02/2026\t1499\tFacture 1499\t1500,00\t\n31/03/2026\t9\t" + c[0] + "\t\t1500,00");
        var d = window.donneesExcel(), lu = d.solutions[d.choisie].lignes[0].piece, nb = d.solutions.filter(function (s) { return s.citees; }).length;
        if (lu !== c[1] || nb !== 1) throw new Error(c[0] + " : pièce " + lu + " retenue, " + nb + " citée(s)");
      }); } }],
  "lettrage-encaissements": [{ nom: "exemple", seul: true, fait: function () { document.getElementById("exemple").click(); } }],
  "juridique-annuel": [{ nom: "exemple", seul: true, fait: function () { document.getElementById("exemple").click(); } },
    { nom: "perte", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      document.getElementById("exemple").click(); pose("versAutres", ""); pose("dividendes", ""); pose("cp_ran", "3 000"); pose("cp_resultat", "-8 000"); } },
    { nom: "prélèvement", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      document.getElementById("exemple").click(); pose("prelevement", "6 000"); pose("versAutres", ""); pose("cp_ran", "2 000"); } }],
  // Loyers à cheval sur quatre années civiles, avec micro-foncier et régime réel.
  "loyer-bureau": [{ nom: "quatre années", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("date", "30/09/2026"); pose("mois", "36"); pose("m2Force", "150"); } }],
  // Provision passée en une fois à la clôture : reste à provisionner, puis trop appelé (écriture inversée).
  "rem-gerance": [{ nom: "solde", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); if (e.type === "checkbox") e.checked = v; else e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("provision", true); pose("quand", "cloture"); pose("appels", "6300,00"); } },
    { nom: "trop appelé", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); if (e.type === "checkbox") e.checked = v; else e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("provision", true); pose("quand", "cloture"); pose("appels", "11000,00"); } }],
  // Versements : trop-prélevé remboursé, versement d'épargne retraite, solde d'impôt à payer.
  "remuneration-dirigeant": [{ nom: "année 2027", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("annee", "2027"); } },
    { nom: "président, trop-prélevé", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("perimetre", "sas"); pose("per", "3000"); } },
    { nom: "hauts revenus", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("question", "tout"); pose("enveloppe", "900000"); pose("autres", "30000"); } }].concat([
    ["revenu visé non atteint", { cible: "9000" }], ["sans dividende", { enveloppe: "5000", cible: "1500" }], ["président, épargne retraite", { perimetre: "sas", per: "6000" }],
    ["cotisations payées par le gérant", { cible: "100" }], ["cotisations sans rémunération", { question: "tout", enveloppe: "1000" }]].map(function (c) {
      // Le code est exécuté dans la page : les saisies y sont écrites en clair.
      return { nom: c[0], fait: new Function("var o = " + JSON.stringify(c[1]) + "; for (var id in o) { var e = document.getElementById(id); e.value = o[id]; ['input', 'change'].forEach(function (t) { e.dispatchEvent(new Event(t, { bubbles: true })); }); }") };
    })),
  // Sortie du bien avant la fin du plan, bien amortissable puis terrain.
  "subventions": [{ nom: "sortie", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("cloture", "2029-12-31"); pose("sortie", "2029-06-30"); } },
    { nom: "sortie terrain", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("type", "non"); pose("sortie", "2027-03-01"); pose("cloture", "2027-12-31"); } },
    { nom: "sortie et rattrapage", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("attribution", "2027-05-02"); pose("cloture", "2027-12-31"); pose("sortie", "2027-06-30"); } },
    { nom: "sortie premier exercice", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("sortie", "2026-06-30"); } },
    { nom: "sortie sans solde", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("cloture", "2036-12-31"); pose("sortie", "2036-06-30"); } }],
  "revalorisation-loyer": [{ nom: "révisions oubliées", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("retard", "3"); } }],
  "decomposition-immeuble": [{ nom: "mise en service", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      pose("service", "2026-09-01"); } }],
  "recap-ca3": [{ nom: "deux mois", seul: true, fait: function () {
    var efi = function (mois, base, taxe, abs) { return ["N° 3310-CA3", "Taxe sur la valeur ajoutée et taxes assimilées  Régime du réel normal – mini réel", "Dénomination : SARL EXEMPLE", "Période d'imposition : " + mois,
      "A  MONTANT DES OPÉRATIONS RÉALISÉES", "A1  Ventes, prestations de services  " + base, "F2  Livraisons intracommunautaires à destination d'une personne assujettie  8 000", "B  DÉCOMPTE DE LA TVA À PAYER", "Base hors taxe  Taxe due",
      "08  Taux normal 20 %  " + base + "  " + taxe, "16  Total de la TVA brute due (lignes 08 à 5B)  " + taxe, "20  Autres biens et services  " + (abs || "4 300"), "23  Total TVA déductible (lignes 19 à 2C)  " + (abs || "4 300")].concat(abs ? ["25  Crédit de TVA (ligne 23 - ligne 16)  5 000", "27  Crédit de TVA à reporter  5 000"] : ["TD  TVA due (ligne 16 - ligne 23)  5 700", "28  TVA nette due (ligne TD - ligne X5)  5 700", "32  Total à payer  5 700"]); };
    var C = window.MoteurCA3, r = C.recapitulatif(C.lire(efi("Janvier 2026", "100 000", "20 000", "25 000"), "a.pdf").concat(C.lire(efi("Février 2026", "50 000", "10 000"), "b.pdf")));
    window.donneesExcel = function () { return r; };
  } }],
  // Report de crédit oublié, puis repris ; TVA sur immobilisations mise à part ; acquéreur qui récupère la TVA ; plusieurs biens.
  "tva-annee": [{ nom: "immobilisations", fait: function () {
    var s = document.getElementById("source");
    s.value += "\n15/04/2026\tAC\t445620\tFA0410\tVéhicule utilitaire\t4800,00\t\n16/04/2026\tVE\t445660\tFA0411\tAutre\t10,00\t";
    s.dispatchEvent(new Event("input", { bubbles: true }));
  } }, { nom: "immobilisations comprises en partie", fait: function () {
    var s = document.getElementById("source");
    s.value += "\n15/04/2026\tAC\t445620\tFA0410\tVéhicule utilitaire\t4800,00\t\n16/04/2026\tAC\t445621\tFA0411\tMachine\t700,00\t";
    s.dispatchEvent(new Event("input", { bubbles: true }));
    Array.prototype.filter.call(document.querySelectorAll("#comptes input"), function (c) { return c.getAttribute("data-compte") === "445621"; })[0].click();
  } }],
  "marchand-de-biens": [{ nom: "TVA récupérée", fait: function () {
    var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
    pose("acqRecupere", "oui"); pose("lot2", "Lot B"); pose("prix2", "150000,33"); pose("charges", "1234,56");
  } }],
  "regularisation-tva": [{ nom: "plusieurs biens", fait: function () {
    var pose = function (e, v) { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
    pose(document.getElementById("cas"), "utilisation"); pose(document.getElementById("coefNouveau"), "35"); pose(document.getElementById("nbBiens"), "plusieurs");
    var d = new DataTransfer(); d.setData("text", "Bien\tNature\tDate\tTVA\nFour\tmeuble\t10/09/2023\t2480,33\nTravaux\timmeuble\t20/06/2019\t17000\t10\nOrdinateurs\tmeuble\t05/02/2020\t1200");
    document.querySelector("#biens input").dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true }));
  } }, { nom: "plusieurs biens, année", fait: function () {
    var pose = function (e, v) { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
    pose(document.getElementById("cas"), "annuelle"); pose(document.getElementById("coefNouveau"), "85"); pose(document.getElementById("nbBiens"), "plusieurs");
  } }, { nom: "plusieurs biens, arrondi à 0 €", fait: function () {
    var pose = function (e, v) { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
    pose(document.getElementById("nbBiens"), "plusieurs");
    var d = new DataTransfer(); d.setData("text", "Four\tMeuble\t15/03/2025\t0,50");
    document.querySelector("#biens input").dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true }));
  } }],
  // Déficit, correction, observation et parts qui ne tombent pas juste au centime.
  "tableau-2072": [{ nom: "déficit", fait: function () {
    var pose = function (e, v) { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
    document.getElementById("ajoutCorrection").click();
    var l = document.getElementById("corrections").lastChild.querySelectorAll("input"); pose(l[0], "615200"); pose(l[l.length - 2], "-47 123,45"); pose(l[l.length - 1], "Travaux payés au notaire");
    ["17", "13", "7,5"].forEach(function (v, i) { pose(document.getElementById("associes").children[i].querySelector("input.droite"), v); });
    pose(document.getElementById("retraitements"), "-1 234,56");
  } }],
  // Perte, exercice précédent (sans raccord : l'écart passe dans les alertes) et lignes à zéro masquées.
  "tableau-flux-tresorerie": [{ nom: "perte et N-1", fait: function () {
    var T = window.MoteurTresorerie, lit = function (t) { return T.analyse(window.MoteurFec.lire(t, "").lignes, {}); }, t = T.exemple(), d = t.split("\n")[1].split("\t"), ligne = function (c, debit, credit) { var l = d.slice(); l[0] = "BQ"; l[1] = "Banque"; l[2] = "9999"; l[3] = l[9] = l[15] = "20261220"; l[4] = c; l[5] = "Compte " + c; l[10] = "Loyers"; l[11] = debit; l[12] = credit; return l.join("\t"); };
    var perte = lit([t, ligne("613200", "90000,37", "0,00"), ligne("512000", "0,00", "90000,37")].join("\n"));
    window.MiniOutils.etatPage().ecrit({ source: { nom: "cas", siren: "" }, base: perte, choix: {}, lecture: [], precedent: { nom: "cas N-1", base: lit(t.replace(/2026/g, "2025")) } });
    var m = document.getElementById("masquer"); m.checked = true; m.dispatchEvent(new Event("change", { bubbles: true }));
  } },
  // Compte 590 compté en trésorerie, frais d'emprunt, avance à une filiale, achat réglé par l'emprunt, clôture inconnue.
  { nom: "590 déplacé et avances", fait: function () {
    var T = window.MoteurTresorerie, t = T.exemple(), d = t.split("\n")[1].split("\t"), n = 9000, l = [t];
    [["BQ", [["481600", "20,00", "0,00"], ["451000", "800,00", "0,00"], ["512000", "0,00", "820,00"]]], ["OD", [["686650", "150,37", "0,00"], ["590000", "0,00", "150,37"]]], ["OD", [["404000", "3000,00", "0,00"], ["164000", "0,00", "3000,00"]]]].forEach(function (x) {
      n++; x[1].forEach(function (y) { var c = d.slice(); c[0] = c[1] = x[0]; c[2] = String(n); c[3] = c[9] = c[15] = "20261220"; c[4] = y[0]; c[5] = "Compte " + y[0]; c[10] = "Divers"; c[11] = y[1]; c[12] = y[2]; l.push(c.join("\t")); });
    });
    window.MiniOutils.etatPage().ecrit({ source: { nom: "cas", siren: "" }, base: T.analyse(window.MoteurFec.lire(l.join("\n"), "").lignes, {}), choix: { 590000: "tresorerie" }, lecture: [] });
  } }],
  // Immobilisation amortie : sortie de la valeur brute, puis bien entièrement amorti et fonds cédé avec amortissements.
  "plus-values-is": [{ nom: "amortie", fait: function () { var pose = function (n, k, v) { var e = document.querySelectorAll('#cessions [data-k="' + k + '"]')[n]; e.value = v; e.dispatchEvent(new Event(k === "nat" ? "change" : "input", { bubbles: true })); };
      pose(2, "brut", "22000"); pose(2, "amort", "14500"); } },
    { nom: "entièrement amortie", fait: function () { var pose = function (n, k, v) { var e = document.querySelectorAll('#cessions [data-k="' + k + '"]')[n]; e.value = v; e.dispatchEvent(new Event(k === "nat" ? "change" : "input", { bubbles: true })); };
      pose(2, "brut", "12000"); pose(2, "amort", "12000"); pose(0, "nat", "branche"); pose(0, "brut", "90 000"); pose(0, "amort", "10000,50"); } }],
  // Loueur professionnel probable : loyers au-dessus de 23 000 € et des autres revenus du foyer.
  "lmnp": [{ nom: "professionnel", fait: function () { var pose = function (id, v) { var e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); };
      pose("loyers", "31200"); pose("autresRevenus", "24000"); } },
    // Bien vendu, plus-value puis moins-value : la vente sort du résultat.
    { nom: "cession", fait: function () { var z = document.getElementById("balance"); z.value = "Compte\tIntitulé\tSolde 31/12/2025\n706000\tLoyers meublés\t-12000,00\n614000\tCharges de copropriété\t3000,00\n622600\tHonoraires comptables\t600,00\n635120\tTaxe foncière\t1000,00\n661160\tIntérêts d'emprunt\t2000,00\n675200\tValeur comptable des immobilisations cédées\t160000,00\n681120\tDotations aux amortissements\t5000,00\n775200\tProduits des cessions\t-250000,00"; z.dispatchEvent(new Event("input", { bubbles: true })); } }, { nom: "moins-value", fait: function () { var z = document.getElementById("balance"); z.value = "Compte\tIntitulé\tSolde 31/12/2025\n706000\tLoyers meublés\t-12000,00\n614000\tCharges de copropriété\t3000,00\n622600\tHonoraires comptables\t600,00\n635120\tTaxe foncière\t1000,00\n661160\tIntérêts d'emprunt\t2000,00\n675200\tValeur comptable des immobilisations cédées\t160000,00\n681120\tDotations aux amortissements\t5000,00\n775200\tProduits des cessions\t-150000,00"; z.dispatchEvent(new Event("input", { bubbles: true })); } }],
  // Clause des statuts confirmée, seule puis avec une donation antérieure ; sans Dutreil.
  "transmission": [{ nom: "clause", fait: function () { document.getElementById("clauseUsufruit").click(); } },
    { nom: "clause et rappel", fait: function () { document.getElementById("clauseUsufruit").click(); document.getElementById("anterieurs").click();
      var e = document.getElementById("anterieur"); e.value = "150000"; e.dispatchEvent(new Event("input", { bubbles: true })); } },
    { nom: "sans Dutreil", fait: function () { document.getElementById("dutreil").click(); } }],
  "analyse-achats": [{ nom: "ventes", fait: function () { var n = document.getElementById("nature"); n.value = "ventes"; n.dispatchEvent(new Event("change", { bubbles: true })); } }]
};
