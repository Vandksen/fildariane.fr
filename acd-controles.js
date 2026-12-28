// Contrôles propres à une sauvegarde ACDCompta (« .cds ») : ils rapprochent les écritures des modules du
// dossier (déclarations de TVA, relevés importés, emprunts, immobilisations…), qu'un FEC ne contient pas.
//
//   ControlesAcd.analyser(sauvegarde, rang) -> [{ cle, nom, statut, constat, points }]
//
// sauvegarde : résultat de MoteurAcd.lire ; rang : exercice contrôlé (0 : le plus récent).
// statut : « ecart » (à corriger), « verifier », « ok » (concordant), « sans » (non contrôlé, avec sa raison).
// points : [{ titre, texte, montant, piste, lignes, compte }]. Montants en centimes.
//
// Règle : un contrôle n'affirme que ce que les données prouvent. Plusieurs comparent une écriture au
// module qui l'a produite : ils voient ce qui a changé depuis, pas une erreur d'origine. Une table vide
// donne « non contrôlé », jamais « sans anomalie ».
// Sert au navigateur (window.ControlesAcd) et à node (scripts/controle-acd-controles.js).
(function (racine) {
  "use strict";
  var NODE = typeof module !== "undefined" && module.exports;
  var F = NODE ? require("./fec-moteur.js") : racine.MoteurFec;
  var MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  var CA12 = ["ST", "AST", "ADT"], CA3 = ["EM", "ET", "EO", "AM", "RM", "RT", "AET", "ES"];

  // ---------- Outils ----------
  function c(v) { return Math.round((Number(v) || 0) * 100); }
  function vrai(v) { return v === 1 || v === "\x01" || v === "1"; }
  function date(t) { return !t || /^0000/.test(t) ? null : F.lireDate(String(t).slice(0, 10)); }
  function rang(d) { return d ? d.a * 10000 + d.m * 100 + d.j : 0; }
  function plus(d, jours) { var x = new Date(Date.UTC(d.a, d.m - 1, d.j + jours)); return { a: x.getUTCFullYear(), m: x.getUTCMonth() + 1, j: x.getUTCDate() }; }
  function finMois(a, m) { var x = new Date(Date.UTC(a, m, 0)); return { a: x.getUTCFullYear(), m: x.getUTCMonth() + 1, j: x.getUTCDate() }; }
  function euros(n) { var s = (Math.abs(n) / 100).toFixed(2).split("."); return (n < 0 ? "−" : "") + s[0].replace(/\B(?=(\d{3})+$)/g, "\u00a0") + "," + s[1] + "\u00a0€"; }
  function dans(d, e) { var k = rang(d); return k >= rang(e.debut) && k <= rang(e.fin); }
  function est(compte, racines) { return racines.some(function (r) { return String(compte).indexOf(r) === 0; }); }
  function pluriel(n, un, des) { return n + " " + (n > 1 ? des : un); }
  function somme(l, f) { return l.reduce(function (s, x) { return s + f(x); }, 0); }
  function net(l) { return l.debit - l.credit; }
  function solde(lignes, racines) { return somme(lignes, function (l) { return est(l.compte, racines) ? net(l) : 0; }); }
  function ecritures(lignes) {
    var par = {}, liste = [];
    lignes.forEach(function (l) { if (!par[l.repere]) liste.push(par[l.repere] = { lignes: [], date: l.date, an: false }); par[l.repere].lignes.push(l); });
    liste.forEach(function (e) { e.an = e.lignes.some(F.estAN); });
    return liste;
  }
  function piste(titre, lignes, note) { var p = { titre: titre, lignes: lignes }; if (note) p.note = note; return p; }
  function difference(titre, a, va, b, vb, note) { return piste(titre, [["", a, va], [vb < 0 ? "+" : "−", b, Math.abs(vb)], ["=", "Écart", va - vb]], note); }
  function sans(constat) { return { statut: "sans", constat: constat, points: [] }; }
  function exerciceDe(e) { return e.debut.a === e.fin.a ? String(e.fin.a) : e.debut.a + "/" + e.fin.a; }

  function prepare(s) {
    if (s.preparation) return s.preparation;
    var toutes = [];
    s.exercices.forEach(function (e) { toutes = toutes.concat(e.lignes); });
    var p = { ecritures: ecritures(toutes), banque: null }, der = null;
    toutes.forEach(function (l) { if (est(l.compte, ["512"]) && !F.estAN(l) && (!der || rang(l.date) > rang(der))) der = l.date; });
    p.banque = der;   // dernière écriture de banque du dossier
    var refs = {};
    (s.tables.ligne_cerfa_tva || []).forEach(function (l) { (refs[l.CT_CODE] = refs[l.CT_CODE] || {})[l.LCT_REF] = { ht: c(l.LCT_HT), tva: c(l.LCT_TVA) }; });
    p.declarations = (s.tables.cerfa_tva || []).filter(function (d) { return vrai(d.CT_TRANSMIS); }).map(function (d) {
      return { acompte: vrai(d.CT_ACOMPTE), regime: d.CT_DOS_REG || "", a: d.CT_ANNEE, m: d.CT_MOIS, fin: finMois(d.CT_ANNEE, d.CT_MOIS), refs: refs[d.CT_CODE] || {} };
    });
    Object.defineProperty(s, "preparation", { value: p, enumerable: false });
    return p;
  }

  // ---------- 1. Régime de TVA ----------
  function regime(s, e, p, k) {
    var decl = p.declarations.filter(function (d) { return dans(d.fin, e); }), codes = [];
    decl.forEach(function (d) { if (d.regime && codes.indexOf(d.regime) === -1) codes.push(d.regime); });
    var code = codes[codes.length - 1] || (k === 0 ? s.regimeTva : "");
    if (!code) return sans(k === 0 ? "Aucun régime de TVA n'est renseigné dans le dossier." : "Aucune déclaration de TVA transmise sur cet exercice : le régime de l'époque n'est pas connu.");
    var nom = CA12.indexOf(code) !== -1 ? "régime simplifié, déclaration annuelle CA12" : CA3.indexOf(code) !== -1 ? "déclarations CA3" : "";
    if (!nom) return sans("Le code « " + code + " » n'est pas reconnu : régime à lire dans la fiche du dossier.");
    var points = [];
    if (codes.length > 1) points.push({ titre: "Régime de TVA changé en cours d'exercice", texte: "Les déclarations transmises portent les codes " + codes.join(" et ") + ". Vérifier la date du changement, et que chaque période a sa déclaration." });
    if (k === 0 && codes.length && s.regimeTva && codes.indexOf(s.regimeTva) === -1) points.push({ titre: "Régime de TVA de la fiche", texte: "La fiche du dossier porte le code " + s.regimeTva + ", les déclarations transmises le code " + codes.join(", ") + ". Vérifier le régime en vigueur." });
    return { statut: points.length ? "verifier" : "ok", points: points, constat: "Régime lu dans " + (codes.length ? "les déclarations" : "la fiche du dossier") + " : " + nom + " (code " + code + "). " + pluriel(decl.length, "déclaration transmise", "déclarations transmises") + " sur l'exercice." };
  }

  // ---------- 2. TVA déclarée et payée ----------
  function paiementTva(s, e, p) {
    if (s.tables.cerfa_tva == null || !p.declarations.length) return sans("Aucune déclaration de TVA transmise depuis le dossier.");
    if (!p.attendus) {
      var bq = p.ecritures.filter(function (x) { return !x.an && x.lignes.some(function (l) { return est(l.compte, ["51", "53"]); }); }).map(function (x) {
        return { date: x.date, montant: solde(x.lignes, ["445"]), lignes: x.lignes, pris: false };
      }).filter(function (x) { return x.montant; });
      p.attendus = p.declarations.filter(function (d) { return CA12.indexOf(d.regime) !== -1; }).map(function (d) {
        var r = d.refs, l = (d.acompte ? "Acompte de TVA de " + (d.m === 11 || d.m === 12 ? "décembre" : d.m === 6 || d.m === 7 ? "juillet" : MOIS[d.m - 1]) + " " + d.a : "Solde de la déclaration annuelle " + d.a);
        // Déclaration annuelle : début mai pour une année civile, trois mois après la clôture sinon.
        var due = d.acompte ? finMois(d.m === 12 ? d.a : d.a, d.m === 12 ? 12 : d.m + 1) : d.m === 12 ? { a: d.a + 1, m: 5, j: 5 } : finMois(d.a + (d.m + 3 > 12 ? 1 : 0), (d.m + 2) % 12 + 1);
        var x = { libelle: l, due: due, debut: d.acompte ? plus(due, -45) : d.fin, limite: plus(due, d.acompte ? 45 : 75), montant: 0, detail: null };
        if (d.acompte) {
          x.montant = r.TVA3 ? r.TVA3.tva : 0;
          var brut = r["3514_MONTANT"] ? r["3514_MONTANT"].tva : 0, credit = r.CREDIT ? r.CREDIT.tva : 0;
          if (credit && brut - credit === x.montant) x.detail = [["", "Acompte calculé", brut], ["−", "Crédit de TVA imputé", credit]];
        } else {
          x.montant = r["33"] ? r["33"].tva : 0;
          if (!x.montant && r["50"] && r["50"].tva) { x.montant = -r["50"].tva; x.libelle = "Remboursement de TVA demandé, année " + d.a; x.limite = plus(due, 240); }
        }
        return x;
      }).filter(function (x) { return x.montant; }).sort(function (a, b) { return rang(a.due) - rang(b.due); });
      var fenetre = function (x, b) { return !b.pris && rang(b.date) >= rang(x.debut) && rang(b.date) <= rang(x.limite) && (b.montant > 0) === (x.montant > 0); };
      p.attendus.forEach(function (x) { x.paye = bq.filter(function (b) { return fenetre(x, b) && Math.abs(b.montant - x.montant) <= 100; })[0] || null; if (x.paye) x.paye.pris = true; });
      p.attendus.forEach(function (x) { if (!x.paye) { x.autre = bq.filter(function (b) { return fenetre(x, b); })[0] || null; if (x.autre) x.autre.pris = true; } });
    }
    var ca3 = p.declarations.some(function (d) { return CA3.indexOf(d.regime) !== -1 && !d.acompte && dans(d.fin, e); });
    var l = p.attendus.filter(function (x) { return dans(x.due, e); });
    if (!l.length) return sans(ca3 ? "Déclarations CA3 : le paiement n'est pas encore contrôlé, faute de dossier d'essai à ce régime." : "Aucun acompte ni solde de TVA attendu sur cet exercice.");
    var attente = 0, points = [];
    l.forEach(function (x) {
      if (x.paye) return;
      var sens = x.montant > 0 ? "payé" : "reçu";
      if (x.autre) points.push({ grave: true, titre: x.libelle, montant: Math.abs(x.montant) - Math.abs(x.autre.montant), lignes: x.autre.lignes, compte: "445",
        texte: euros(Math.abs(x.montant)) + " déclarés, " + euros(Math.abs(x.autre.montant)) + " " + sens + "s le " + F.dateFr(x.autre.date) + ". Rapprocher le relevé bancaire de la déclaration.",
        piste: piste("Écart entre déclaré et " + sens, (x.detail || []).concat([[x.detail ? "=" : "", "Montant déclaré", Math.abs(x.montant)], ["−", "Montant " + sens + " en banque", Math.abs(x.autre.montant)], ["=", "Écart", Math.abs(x.montant) - Math.abs(x.autre.montant)]])) });
      else if (!p.banque || rang(p.banque) < rang(plus(x.due, 10)) || x.montant < 0 && rang(p.banque) < rang(x.limite)) attente++;
      else points.push({ grave: false, titre: x.libelle, montant: Math.abs(x.montant), compte: "445",
        texte: "Aucun mouvement de ce montant n'est trouvé entre la banque et un compte 445. Vérifier le relevé : somme non " + sens + "e, " + sens + "e par un autre compte, ou enregistrée ailleurs (471, 108, 455).",
        piste: x.detail ? piste(x.libelle, x.detail.concat([["=", "Montant à payer", x.montant]])) : { titre: x.libelle, texte: "Montant repris de la déclaration transmise." } });
    });
    var ok = l.length - points.length - attente;
    return { statut: points.some(function (x) { return x.grave; }) ? "ecart" : points.length ? "verifier" : ok ? "ok" : "sans", points: points,
      constat: ok + " sur " + pluriel(l.length, "montant déclaré retrouvé en banque", "montants déclarés retrouvés en banque") + "." + (attente ? " " + pluriel(attente, "échéance", "échéances") + " en attente : la banque est saisie jusqu'au " + F.dateFr(p.banque) + "." : "") };
  }

  // ---------- 3. TVA déduite sans pièce jointe ----------
  function factures(s, e, p, k, ecr) {
    var l = ecr.filter(function (x) { return !x.an && x.lignes.some(function (y) { return est(y.compte, ["44562", "44566"]) && y.debit > 0; }) && x.lignes.some(function (y) { return est(y.compte, ["40"]) && y.credit > 0; }) && !x.lignes.some(function (y) { return est(y.compte, ["51", "53"]); }); });
    if (!l.length) return sans("Aucun achat avec TVA déduite sur cet exercice.");
    var manque = l.filter(function (x) { return !x.lignes.some(function (y) { return y.jointe; }); }), part = (l.length - manque.length) / l.length;
    var taux = (Math.floor(part * 1000) / 10).toString().replace(".", ",") + " %";
    if (part < 0.9) return sans("Pièces jointes sur " + taux + " des achats avec TVA. Sous 90 %, l'absence d'une pièce dans ACDCompta ne dit rien : les factures sont rangées ailleurs.");
    return { statut: manque.length ? "verifier" : "ok", constat: (l.length - manque.length) + " achats sur " + l.length + " portent leur pièce (" + taux + ").", points: manque.map(function (x) {
      var tva = solde(x.lignes, ["44562", "44566"]), f = x.lignes.filter(function (y) { return est(y.compte, ["40"]); })[0];
      return { titre: (f.auxLib || f.libelle || "Fournisseur") + ", " + F.dateFr(x.date), montant: tva, lignes: x.lignes, compte: f.compte,
        texte: "TVA de " + euros(tva) + " déduite sans pièce jointe. Demander la facture : elle conditionne la déduction (CGI, art. 271, II).",
        piste: { titre: "TVA déduite", texte: "Débit des comptes 44562 et 44566 de l'écriture." } };
    }) };
  }

  // ---------- 4. Exercice clos modifié ----------
  function closModifie(s, e) {
    if (!e.clos) return sans("Exercice non clos : ses soldes ne sont pas encore figés.");
    var a = (s.tables.archivage || []).filter(function (x) { return x.ARC_ANNEE === e.fin.a && x.ARC_MOIS === e.fin.m; });
    if (!a.length) return sans("Aucune balance de clôture n'est conservée pour cet exercice.");
    var fige = {}, calc = {}, noms = {};
    a.forEach(function (x) { fige[x.CPT_CODE] = { d: c(x.ARC_DEB_CUM), k: c(x.ARC_CRE_CUM) }; });
    e.lignes.forEach(function (l) { var x = calc[l.compteAcd] = calc[l.compteAcd] || { d: 0, k: 0, lignes: [] }; x.d += l.debit; x.k += l.credit; x.lignes.push(l); noms[l.compteAcd] = l; });
    var points = [], n = 0;
    Object.keys(Object.assign({}, fige, calc)).sort().forEach(function (code) {
      var f = fige[code] || { d: 0, k: 0 }, g = calc[code] || { d: 0, k: 0 }, l = noms[code], sf = f.d - f.k, sg = g.d - g.k;
      if (!f.d && !f.k && !g.d && !g.k) return;
      n++;
      // Un débit négatif passé au crédit gonfle les deux cumuls : seuls un solde ou un cumul diminué prouvent un changement.
      if (Math.abs(sf - sg) <= 1) return;
      points.push({ grave: true, titre: code + (l ? " " + (l.aux ? l.auxLib : l.compteLib) : ""), montant: sg - sf, compte: l ? l.compte : code,
        texte: "Solde figé à la clôture : " + euros(sf) + ". Solde recalculé aujourd'hui : " + euros(sg) + ". Une écriture a été ajoutée, modifiée ou supprimée après la clôture.",
        piste: difference("Écart depuis la clôture", "Solde recalculé", sg, "Solde figé à la clôture", sf) });
    });
    return { statut: points.length ? "ecart" : "ok", points: points, constat: points.length ? pluriel(points.length, "compte a changé", "comptes ont changé") + " depuis la clôture, sur " + n + "." : n + " comptes comparés : soldes inchangés depuis la clôture." };
  }

  // ---------- 5. Relevé importé et banque ----------
  function releve(s, e) {
    var t = s.tables.acd_banque_ligne || [], l = t.map(function (x) { return { date: date(x.ACD_LI_DAT), m: c(x.ACD_LI_CRE) - c(x.ACD_LI_DEB), nat: x.ACD_LI_NAT || "", lib: String(x.ACD_LI_LIB || "").trim(), pie: String(x.ACD_LI_PIE || "").trim() }; }).filter(function (x) { return x.date && dans(x.date, e); });
    if (!l.length) return sans("Aucun relevé bancaire importé dans ACDCompta sur cet exercice.");
    var jours = {}, mois = {}, comptes = {}, bornes = [Infinity, 0];
    var jour = function (d) { var k = rang(d); return jours[k] = jours[k] || { d: d, r: 0, b: 0, lignes: [] }; };
    l.forEach(function (x) { var k = rang(x.date), m = Math.floor(k / 100); mois[m] = mois[m] || { r: 0, b: 0 }; bornes = [Math.min(bornes[0], k), Math.max(bornes[1], k)]; if (x.nat === "O") { jour(x.date).r += x.m; mois[m].r += x.m; } });
    e.lignes.forEach(function (y) {
      var k = rang(y.date), m = Math.floor(k / 100);
      if (!est(y.compte, ["512"]) || F.estAN(y) || !mois[m] || k < bornes[0] || k > bornes[1]) return;
      var j = jour(y.date); j.b += net(y); j.lignes.push(y); mois[m].b += net(y); comptes[y.compte] = 1;
    });
    var banques = Object.keys(comptes).length, points = [], n = 0;
    Object.keys(jours).sort().forEach(function (k) {
      var j = jours[k], x = mois[Math.floor(k / 100)], ec = j.b - j.r;
      n++;
      if (!ec) return;
      var compense = x.b === x.r;
      points.push({ grave: !compense && banques === 1, titre: "Banque du " + F.dateFr(j.d), montant: ec, lignes: j.lignes, compte: "512",
        texte: "Relevé : " + euros(j.r) + ". Compte 512 : " + euros(j.b) + ". " + (compense ? "L'écart se compense dans le mois : vérifier les dates." : "Vérifier une écriture modifiée, oubliée ou passée deux fois."),
        piste: difference("Banque du " + F.dateFr(j.d), "Mouvement du compte 512", j.b, "Mouvement du relevé importé", j.r) });
    });
    // Lignes écartées à l'import, sans jumelle retenue ; et lignes retenues deux fois, pièce comprise.
    var vues = {}, dans2 = {};
    l.forEach(function (x) { if (x.nat === "O") { var k = rang(x.date) + "|" + x.m; vues[k] = 1; dans2[k + "|" + x.lib + "|" + x.pie] = (dans2[k + "|" + x.lib + "|" + x.pie] || 0) + 1; } });
    l.forEach(function (x) {
      var k = rang(x.date) + "|" + x.m, d = k + "|" + x.lib + "|" + x.pie;
      if (x.nat === "I" && !vues[k]) points.push({ titre: "Ligne de relevé ignorée, " + F.dateFr(x.date), montant: x.m, compte: "512", texte: (x.lib ? "« " + x.lib + " » : " : "") + "ligne écartée à l'import, sans ligne retenue de même date et de même montant.", piste: { titre: "Ligne ignorée", texte: "Montant lu sur la ligne du relevé importé." } });
      if (x.nat === "O" && dans2[d] > 1) { points.push({ titre: "Ligne de relevé en double, " + F.dateFr(x.date), montant: x.m, compte: "512", texte: (x.lib ? "« " + x.lib + " » : " : "") + dans2[d] + " lignes identiques, pièce comprise. Vérifier le relevé.", piste: { titre: "Ligne en double", texte: "Montant de l'une des lignes identiques du relevé importé." } }); dans2[d] = 0; }
    });
    return { statut: points.some(function (x) { return x.grave; }) ? "ecart" : points.length ? "verifier" : "ok", points: points,
      constat: n + " jours comparés sur " + pluriel(Object.keys(mois).length, "mois importé", "mois importés") + (points.length ? "." : " : la banque est inchangée depuis l'import du relevé.") + (banques > 1 ? " Plusieurs comptes 512 : seul leur total est comparé." : "") };
  }

  // ---------- 6. Emprunts ----------
  function emprunts(s, e, p) {
    var t = s.tables.emprunt || [];
    if (!t.length) return sans("Aucun emprunt n'est suivi dans le module d'ACDCompta.");
    // Exercice en cours : le compte est lu à la fin du dernier mois entièrement saisi en banque.
    var ref = e.fin, der = null;
    e.lignes.forEach(function (l) { if (est(l.compte, ["512"]) && !F.estAN(l) && (!der || rang(l.date) > rang(der))) der = l.date; });
    if (der && rang(der) < rang(e.fin)) ref = !e.clos ? (rang(der) === rang(finMois(der.a, der.m)) ? der : plus({ a: der.a, m: der.m, j: 1 }, -1)) : e.fin;
    if (rang(ref) < rang(e.debut)) return sans("Banque non saisie : le capital restant dû n'est pas encore comparable.");
    var par = {};
    t.forEach(function (x) {
      var debloc = date(x.EMP_DATE_DEBLOC);
      if (!debloc || rang(debloc) > rang(ref)) return;
      var ech = (s.tables.amortissement || []).filter(function (a) { return a.EMP_NUMERO === x.EMP_NUMERO; });
      if (!ech.length) return;
      var g = par[x.CPT_CODE] = par[x.CPT_CODE] || { nominal: 0, capital: 0, derniere: 0, noms: [] }, cap = function (a) { return c(a.AM_MT_ECHEANCE) - c(a.AM_MT_INT) - c(a.AM_MT_ASSUR) - c(a.AM_MT_COM); };
      ech = ech.filter(function (a) { return rang(date(a.AM_DATE)) <= rang(ref); }).sort(function (a, b) { return rang(date(a.AM_DATE)) - rang(date(b.AM_DATE)); });
      g.nominal += c(x.EMP_MT_NOMINAL); g.capital += somme(ech, cap); if (ech.length) g.derniere += cap(ech[ech.length - 1]);
      if (x.EMP_NOM_PRET) g.noms.push(x.EMP_NOM_PRET);
    });
    var codes = Object.keys(par), points = [], actifs = 0;
    codes.forEach(function (code) {
      var g = par[code], l = e.lignes.filter(function (y) { return y.compteAcd === code && rang(y.date) <= rang(ref); }), crd = g.nominal - g.capital, s164 = -somme(l, net), ec = crd - s164;
      if (!l.length && Math.abs(crd) <= 100) return;
      actifs++;
      if (Math.abs(ec) <= 100) return;
      var une = g.derniere && Math.abs(Math.abs(ec) - g.derniere) <= 100;
      points.push({ grave: e.clos && !une, titre: code + (g.noms.length ? " " + g.noms.join(", ") : " Emprunt"), montant: ec, compte: code,
        texte: "Capital restant dû au " + F.dateFr(ref) + " : " + euros(crd) + " au tableau, " + euros(s164) + " au compte. " + (une ? "L'écart égale le capital d'une échéance : vérifier la dernière échéance, prélevée peut-être le mois suivant." : "Vérifier les échéances passées, un report ou un remboursement anticipé."),
        piste: piste("Capital restant dû au " + F.dateFr(ref), [["", "Capital emprunté", g.nominal], ["−", "Capital remboursé au tableau", g.capital], ["=", "Capital restant dû au tableau", crd], [s164 < 0 ? "+" : "−", "Solde créditeur du compte " + code, Math.abs(s164)], ["=", "Écart", ec]]) });
    });
    if (!actifs) return sans("Aucun emprunt en cours sur cet exercice.");
    return { statut: points.some(function (x) { return x.grave; }) ? "ecart" : points.length ? "verifier" : "ok", points: points,
      constat: pluriel(actifs, "compte d'emprunt comparé", "comptes d'emprunt comparés") + " au " + F.dateFr(ref) + (points.length ? "." : " : les soldes suivent le tableau d'amortissement.") };
  }

  // ---------- 7. Immobilisations ----------
  function immobilisations(s, e, p, k) {
    var t = s.tables.archivage_immo || [];
    if (!(s.tables.immobilisations || []).length) return sans("Aucune immobilisation n'est suivie dans le module d'ACDCompta.");
    // Les biens sortis disparaissent du fichier : seul le dernier exercice clos se compare.
    var dernier = s.exercices.findIndex(function (x) { return x.clos; });
    if (k !== dernier) return sans(e.clos ? "Le fichier des immobilisations ne garde pas les biens sortis : seul le dernier exercice clos se compare." : "Exercice en cours : la comparaison se fait à la clôture.");
    var l = t.filter(function (x) { return dans(date(x.AI_DATE), e); });
    if (!l.length) return sans("Aucun état des immobilisations n'est conservé pour cet exercice.");
    var fiche = {}; s.tables.immobilisations.forEach(function (x) { fiche[x.IM_NUM] = x; });
    var brut = {}, cumul = 0, dot = 0;
    l.forEach(function (x) { var i = String((fiche[x.IM_NUM] || {}).IM_NPCI || "sans compte").trim(); brut[i] = (brut[i] || 0) + c(x.AI_BASE_ECO); cumul += c(x.AI_AMPRA_ECO) + c(x.AI_DOT_ECO); dot += c(x.AI_DOT_ECO); });
    var cpt = {}, noms = {}, points = [];
    e.lignes.forEach(function (y) { if (est(y.compte, ["20", "21"])) { cpt[y.compte] = (cpt[y.compte] || 0) + net(y); noms[y.compte] = y.compteLib; } });
    Object.keys(Object.assign({}, brut, cpt)).sort().forEach(function (code) {
      var a = brut[code] || 0, b = cpt[code] || 0, ec = b - a;
      if (Math.abs(ec) <= 100) return;
      points.push({ grave: code in brut, titre: code + " " + (noms[code] || ""), montant: ec, compte: code,
        texte: "Compte : " + euros(b) + ". Fichier des immobilisations : " + euros(a) + ". " + (!(code in brut) ? "Aucune fiche sur ce compte : bien non amortissable, ou fiche à créer." : ec > 0 ? "Une facture en classe 2 n'a peut-être pas sa fiche." : "Une sortie ou un reclassement n'est peut-être pas comptabilisé."),
        piste: difference("Valeur brute, compte " + code, "Solde du compte", b, "Total des fiches", a) });
    });
    var s28 = -solde(e.lignes, ["280", "281"]), s68 = solde(e.lignes, ["68111", "68112"]);
    if (Math.abs(s28 - cumul) > 100) points.push({ grave: true, titre: "Amortissements cumulés (280, 281)", montant: s28 - cumul, compte: "281", texte: "Comptes : " + euros(s28) + ". Fichier : " + euros(cumul) + ".", piste: difference("Amortissements cumulés", "Solde des comptes 280 et 281", s28, "Cumul du fichier", cumul) });
    if (Math.abs(s68 - dot) > 100) points.push({ grave: true, titre: "Dotation de l'exercice (6811)", montant: s68 - dot, compte: "6811", texte: "Comptes : " + euros(s68) + ". Fichier : " + euros(dot) + ".", piste: difference("Dotation de l'exercice", "Solde des comptes 6811", s68, "Dotation du fichier", dot) });
    return { statut: points.some(function (x) { return x.grave; }) ? "ecart" : points.length ? "verifier" : "ok", points: points,
      constat: pluriel(l.length, "fiche comparée", "fiches comparées") + " aux comptes : valeur brute, amortissements et dotation" + (points.length ? "." : " concordent.") };
  }

  // ---------- 8. Écritures supprimées ----------
  function supprimees(s, e, p) {
    var t = s.tables.ecriture_supprimee, par = {};
    if (t == null) return sans("Le journal des suppressions est absent de cette sauvegarde.");
    t.forEach(function (x) { (par[x.ECR_CODE] = par[x.ECR_CODE] || []).push(x); });
    var signe = function (d, l) { return rang(d) + "#" + l.map(function (y) { return y.join(":"); }).sort().join("|"); };
    var liste = Object.keys(par).map(function (k) { var g = par[k], a = g[0]; return { g: g, date: { a: a.ECR_ANNEE, m: a.ECR_MOIS, j: a.LE_JOUR || 1 } }; }).filter(function (x) { return dans(x.date, e); });
    if (!liste.length) return sans("Aucune écriture supprimée n'est enregistrée sur cet exercice.");
    if (!p.signes) { p.signes = {}; p.ecritures.forEach(function (x) { p.signes[signe(x.date, x.lignes.map(function (l) { return [l.compteAcd, net(l)]; }))] = 1; }); }
    var refaites = 0, points = [];
    liste.forEach(function (x) {
      var l = x.g.map(function (y) { return [String(y.CPT_CODE || "").trim(), c(y.LE_DEB_PIV) - c(y.LE_CRE_PIV)]; }), total = somme(l, function (y) { return Math.max(0, y[1]); });
      if (!total || p.signes[signe(x.date, l)]) { refaites++; return; }
      // À défaut : un même compte pour le même montant, à cinq jours près.
      var proche = p.ecritures.some(function (z) { return !z.an && rang(z.date) >= rang(plus(x.date, -5)) && rang(z.date) <= rang(plus(x.date, 5)) && l.some(function (y) { return y[1] && !est(y[0], ["512"]) && z.lignes.some(function (w) { return w.compteAcd === y[0] && net(w) === y[1]; }); }); });
      if (proche) { refaites++; return; }
      var lib = x.g.map(function (y) { return String(y.LE_LIB || "").trim(); }).filter(Boolean)[0], d = date(x.g[0].ES_DATE_SUPPR);
      points.push({ titre: "Écriture du " + F.dateFr(x.date) + ", journal " + String(x.g[0].JNL_CODE || "").trim(), montant: total, compte: "",
        texte: (lib ? "« " + lib + " », " : "") + "comptes " + l.map(function (y) { return y[0]; }).filter(function (y, i, a) { return a.indexOf(y) === i; }).join(", ") + (d ? ". Supprimée le " + F.dateFr(d) : "") + ". Rien d'équivalent en place : vérifier que la suppression est voulue.",
        piste: { titre: "Écriture supprimée", texte: "Total des débits de l'écriture supprimée." } });
    });
    return { statut: points.length ? "verifier" : "ok", points: points, constat: pluriel(liste.length, "écriture supprimée", "écritures supprimées") + ", dont " + refaites + " refaite" + (refaites > 1 ? "s" : "") + " à l'identique ou presque." };
  }

  // ---------- 9. TVA : base déclarée et encaissements ----------
  function encaissements(s, e, p, k, ecr) {
    var d = p.declarations.filter(function (x) { return !x.acompte && dans(x.fin, e); });
    if (!d.length) return sans("Aucune déclaration annuelle de TVA transmise sur cet exercice.");
    d = d.filter(function (x) { return CA12.indexOf(x.regime) !== -1 && x.fin.a === e.fin.a && x.fin.m === e.fin.m; });
    if (d.length !== 1) return sans("Contrôle réservé à une déclaration CA12 qui couvre tout l'exercice. Les déclarations CA3 attendent un dossier d'essai.");
    if (e.lignes.some(function (l) { return est(l.compte, ["701", "702", "703", "707"]); })) return sans("Ventes de biens au dossier : leur TVA est due à la livraison, les encaissements ne suffisent pas à la contrôler.");
    var r = d[0].refs, v = function (n, q) { return r[n] ? r[n][q] : 0; }, connus = { "5A": 1, "03": 1, "04": 1, "14": 1, AB: 1, AC: 1 };
    var autres = Object.keys(r).some(function (n) { return !connus[n] && r[n].ht; }) || Math.abs(v("19", "tva") - v("5A", "tva") - v("14", "tva") - v("AB", "tva") - v("AC", "tva")) > 100;
    if (autres) return sans("La déclaration porte d'autres taux ou d'autres opérations : à rapprocher à la main.");
    var taxe = v("5A", "ht") + v("5A", "tva"), exo = v("03", "ht") + v("04", "ht"), decl = taxe + exo;
    if (!p.clients) {   // client facturé toujours avec TVA, toujours sans, ou des deux façons
      p.clients = {};
      p.ecritures.forEach(function (x) {
        if (x.an || !x.lignes.some(function (l) { return est(l.compte, ["70"]); })) return;
        var g = x.lignes.some(function (l) { return est(l.compte, ["4457"]); }) ? "T" : "N";
        x.lignes.forEach(function (l) { if (est(l.compte, ["41"])) p.clients[l.compteAcd] = !p.clients[l.compteAcd] || p.clients[l.compteAcd] === g ? g : "?"; });
      });
    }
    var recu = { T: 0, N: 0, "?": 0 }, facture = 0;
    ecr.forEach(function (x) {
      if (x.an) return;
      var bq = x.lignes.some(function (l) { return est(l.compte, ["51", "53"]); }), vente = x.lignes.some(function (l) { return est(l.compte, ["70"]); });
      x.lignes.forEach(function (l) { if (est(l.compte, ["41"])) { if (bq) recu[p.clients[l.compteAcd] || "?"] -= net(l); else if (vente) facture += net(l); } });
    });
    var total = recu.T + recu.N + recu["?"], ec = total - decl;
    if (!total) return sans("Aucun encaissement ne passe par un compte client : à rapprocher des comptes 70.");
    var constat = euros(total) + " encaissés des clients, " + euros(decl) + " déclarés TTC.";
    if (Math.abs(ec) <= 500) return { statut: "ok", points: [], constat: constat + " Les deux concordent." };
    var debits = Math.abs(facture - decl) <= 500, juste = !recu["?"] && Math.abs(recu.T - taxe) <= 500;
    return { statut: "verifier", constat: constat, points: [{ titre: "Base de TVA déclarée, " + exerciceDe(e), montant: ec, compte: "411",
      texte: debits ? "La déclaration suit les factures (" + euros(facture) + "), pas les encaissements : vérifier l'option pour la TVA sur les débits."
        : juste ? "Les ventes avec TVA concordent : l'écart porte sur des ventes sans TVA, aucune TVA n'est en jeu. Chercher une créance déclarée à la facturation ou une créance perdue déclarée comme encaissée."
          : "Chercher " + (ec > 0 ? "une vente encaissée et non déclarée" : "une vente déclarée et non encaissée, ou déclarée deux fois") + ". Une créance perdue ou une compensation peut l'expliquer.",
      piste: piste("Encaissements et base déclarée", [["", "Encaissements des clients", total], ["−", "Ventes à 20 % déclarées, TTC", taxe, "dont TVA " + euros(v("5A", "tva"))], ["−", "Ventes sans TVA déclarées", exo], ["=", "Écart", ec]]) }] };
  }

  // ---------- 10. Charges constatées d'avance ----------
  function avances(s, e, p, k, ecr) {
    var t = s.tables.charge_constate_avance || [];
    var courant = s.courant && s.courant.debut, veille = courant ? rang(plus(courant, -1)) : 0;
    var avant = rang(e.fin) === veille, encours = !!courant && rang(e.debut) === rang(courant);
    if (!t.length || !avant && !encours) return sans(t.length ? "Le détail n'est gardé que pour l'exercice en cours et le précédent." : "Aucun détail de charges constatées d'avance dans ACDCompta.");
    var champ = avant ? "CCA_MT_SAISIE_NM1" : "CCA_MT_SAISIE", detail = somme(t, function (x) { return c(x[champ]); }), points = [], constats = [];
    var s486 = solde(e.lignes, ["486"]);
    if (avant || detail) {
      constats.push("Détail : " + euros(detail) + ". Compte 486 : " + euros(s486) + ".");
      if (Math.abs(s486 - detail) > 100) points.push({ grave: avant, titre: "486 Charges constatées d'avance", montant: s486 - detail, compte: "486", texte: "Le solde n'est pas égal au détail ligne par ligne. Compléter le détail, ou corriger l'écriture.", piste: difference("Compte 486", "Solde du compte", s486, "Total du détail", detail) });
    }
    if (encours) {
      var attendu = {}, repris = {};
      t.forEach(function (x) { var m = c(x.CCA_MT_SAISIE_NM1); if (m) attendu[String(x.CPT_CODE).trim()] = (attendu[String(x.CPT_CODE).trim()] || 0) + m; });
      if (Object.keys(attendu).length) {
        ecr.forEach(function (x) { if (!x.an && solde(x.lignes, ["486"]) < 0) x.lignes.forEach(function (l) { if (est(l.compte, ["6"])) repris[l.compte] = (repris[l.compte] || 0) + net(l); }); });
        var faux = Object.keys(attendu).filter(function (q) { return Math.abs(attendu[q] - (repris[q] || 0)) > 100; });
        constats.push("Reprise du détail précédent : " + (faux.length ? pluriel(faux.length, "compte à revoir", "comptes à revoir") : "faite, compte par compte") + ".");
        faux.forEach(function (q) { points.push({ grave: q in repris, titre: q + " Reprise de charge constatée d'avance", montant: attendu[q] - (repris[q] || 0), compte: q, texte: euros(attendu[q]) + " à reprendre d'après le détail, " + euros(repris[q] || 0) + " repris sur ce compte. Une charge étalée sur plusieurs exercices peut l'expliquer.", piste: difference("Reprise sur le compte " + q, "À reprendre d'après le détail", attendu[q], "Repris dans l'exercice", repris[q] || 0) }); });
      }
    }
    if (!constats.length) return sans("Aucune charge constatée d'avance saisie à ce jour.");
    return { statut: points.some(function (x) { return x.grave; }) ? "ecart" : points.length ? "verifier" : "ok", points: points, constat: constats.join(" ") };
  }

  var LISTE = [
    ["regime", "Régime de TVA", regime], ["paiement", "TVA déclarée et payée", paiementTva], ["encaissements", "TVA : base déclarée et encaissements", encaissements], ["factures", "TVA déduite sans facture jointe", factures],
    ["releve", "Relevé importé et banque", releve], ["clos", "Exercice clos modifié", closModifie], ["supprimees", "Écriture supprimée, non refaite", supprimees],
    ["emprunts", "Emprunts : tableau et comptes", emprunts], ["immobilisations", "Immobilisations : fichier et comptes", immobilisations], ["avances", "Charges constatées d'avance", avances]
  ];
  function analyser(s, k) {
    var e = s.exercices[k];
    if (!e) return [];
    var p = prepare(s), ecr = ecritures(e.lignes);
    return LISTE.map(function (x) {
      var r;
      // Une table inattendue ne doit pas priver des autres contrôles.
      try { r = x[2](s, e, p, k, ecr); } catch (err) { r = sans("Contrôle impossible sur cette sauvegarde : données non reconnues."); r.erreur = err && err.message; }
      return { cle: x[0], nom: x[1], statut: r.statut, constat: r.constat, points: r.points, erreur: r.erreur };
    });
  }

  var api = { analyser: analyser, euros: euros };
  if (NODE) module.exports = api; else racine.ControlesAcd = api;
})(typeof window !== "undefined" ? window : this);
