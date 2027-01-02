/* Présentation des comptes : page de configuration.
   Lit la comptabilité ouverte dans le menu (trois exercices au plus), propose un format, règle les choix du cabinet, puis lance
   la vue (presentation-comptes-vue.js) ou le PDF (presentation-comptes-pdf.js) avec les données du moteur
   (presentation-comptes-moteur.js). Montants en centimes. Rien de la comptabilité n'est enregistré : un dossier ne garde que
   les réglages, rattachés au SIREN de la société. */
(function () {
  "use strict";
  var M = window.MiniOutils, $ = M.$, F = window.MoteurFec;
  var FORMATS = { GENERAL: "société à l'IS", BIC: "BIC", BNC: "BNC", SCI: "SCI" };
  var MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  var MOIS_COURTS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  var MAX_RECO = 3, MAX_POURQUOI = 240, SANS_POURQUOI = ["couverture", "paliers", "decisions"];

  // etat : ce qui s'enregistre hors des champs de la page. jeu : exercices lus. autre : comptabilité ouverte d'une autre société que le dossier.
  // complet : calcul avec tous les écrans ; courant : le même, sans les écrans éteints.
  var etat = neuf(), jeu = null, autre = null, complet = null, courant = null, scene = null, minuteur = 0, proposition = null;
  function neuf() { return { confirme: false, masques: {}, pourquoi: {}, reco: [], associes: [], logements: [], source: null }; }

  function el(t, classe, texte) { var e = document.createElement(t); if (classe) e.className = classe; if (texte !== undefined) e.textContent = texte; return e; }
  function bouton(classe, texte, faire) { var b = el("button", classe, texte); b.type = "button"; b.addEventListener("click", faire); return b; }
  // « 51 725 € » ; les centimes ne s'affichent que s'il y en a.
  function euros(c) { return M.affiche(c).replace("-", "−").replace(/,00$/, "") + "\u00a0€"; }
  function liste(l) { return l.length > 1 ? l.slice(0, -1).join(", ") + " et " + l[l.length - 1] : l[0] || ""; }
  function dateDe(v) { v = String(v); return v.slice(6) + "/" + v.slice(4, 6) + "/" + v.slice(0, 4); }
  function pluriel(n, un, des) { return n + " " + (n > 1 ? des : un); }
  function plat(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  function copie(o) { return JSON.parse(JSON.stringify(o)); }
  function poseChamp(id, v) {
    var c = $(id);
    if (c.type === "checkbox") c.checked = !!v; else c.value = v;
    c.dispatchEvent(new Event("input", { bubbles: true }));
    if (c.type === "checkbox" || c.tagName === "SELECT") c.dispatchEvent(new Event("change", { bubbles: true }));
  }
  // Montant facultatif : null s'il est vide, NaN s'il est illisible.
  function montantLu(t) { return String(t || "").trim() ? M.centimes(t) : null; }
  // Un choix fait hors d'un champ compte aussi comme une saisie à garder (dossiers.js).
  function saisi() { $("contenu").dispatchEvent(new Event("change", { bubbles: true })); }
  // Redessine une zone sans perdre le champ ou le bouton en cours (attribut data-foyer).
  function redessine(zone, faire) {
    var a = document.activeElement, cle = zone.contains(a) && a.getAttribute("data-foyer"), debut = null, fin = null;
    if (cle) try { debut = a.selectionStart; fin = a.selectionEnd; } catch (e) {}
    zone.textContent = "";
    faire(zone);
    if (!cle) return;
    var n = zone.querySelector('[data-foyer="' + cle + '"]');
    if (!n) return;
    n.focus({ preventScroll: true });
    if (debut !== null && debut !== undefined) try { n.setSelectionRange(debut, fin); } catch (e) {}
  }

  // ---------- Réglages donnés au moteur ----------
  function accesReco() { return !!window.MiniCompte && window.MiniCompte.aAcces("recommandations"); }
  // etat.reco : les cartes, dans l'ordre. { proposition: clé, titre, texte, echeance, sur } vient des comptes : son montant reste au
  // moteur, sans texte ni échéance, ceux du moteur ; les autres viennent du catalogue et suivent l'accès à Recommandations.
  function montrees() { var ok = accesReco(); return etat.reco.filter(function (x) { return x.proposition || ok; }); }
  function duCatalogue() { return etat.reco.filter(function (x) { return !x.proposition; }); }
  function proposee(cle) { return (complet && complet.propositions || []).filter(function (p) { return p.cle === cle; })[0]; }
  // Phrase modifiée dont la phrase calculée a changé depuis : celle du moteur est montrée, jusqu'à relecture.
  function phraseARelire(x) { var p = proposee(x.proposition); return !!(x.texte && p && x.sur !== p.quoi); }
  function masques() { return Object.keys(etat.masques).filter(function (k) { return etat.masques[k]; }); }
  function empreinte(e) { return JSON.stringify([e.titre, e.total === undefined ? null : e.total, e.serie || null]); }
  // Une explication dont les chiffres ont changé n'est plus montrée, jusqu'à relecture.
  function aRelire(id) { var p = etat.pourquoi[id], e = ecranDe(id); return !!(p && p.texte.trim() && e && p.sur !== empreinte(e)); }
  function ecranDe(id) { return complet && complet.donnees ? complet.donnees.ecrans.filter(function (e) { return e.id === id; })[0] : null; }
  function associesLus() {
    return etat.associes.filter(function (a) { return a.nom.trim() || a.part.trim(); }).map(function (a, i) {
      var p = Number(a.part.replace(/[\s%\u00a0\u202f]/g, "").replace(",", "."));
      return { nom: a.nom.trim() || "Associé " + (i + 1), part: a.part.trim() && p >= 0 ? p / 100 : NaN };
    });
  }
  function logementsLus() {
    return etat.logements.filter(function (l) { return l.nom.trim() || l.loyer.trim(); }).map(function (l, i) {
      return { nom: l.nom.trim() || "Logement " + (i + 1), loyerMensuel: montantLu(l.loyer), moisVides: l.vides.slice().sort(function (a, b) { return a - b; }) };
    });
  }
  function reglages(plus) {
    var f = $("format").value, sci = f === "SCI", exploitant = f === "BIC" || f === "BNC", cot = montantLu($("cotisations").value), mots = {};
    Object.keys(etat.pourquoi).forEach(function (id) { var t = etat.pourquoi[id].texte.trim(); if (t && !aRelire(id)) mots[id] = t; });
    var r = {
      format: f, tenue: $("tenue").value, nom: $("dossier").value.trim(), forme: $("forme").value.trim(),
      sousTraitance: $("sousTraitance").value, q747: $("q747").value, nommerTiers: $("nommerTiers").checked, comptesApprouves: $("comptesApprouves").checked,
      phraseCapital: f === "GENERAL" && $("phraseCapital").checked, masques: masques(), pourquoi: mots,
      recommandations: montrees().map(function (x, i) {
        if (x.proposition) return { proposition: x.proposition, quoi: phraseARelire(x) ? "" : String(x.texte || "").trim(), date: x.echeance, rang: i };
        return { id: x.id, titre: x.titre, texte: x.texte, montant: x.montant, echeance: x.echeance, pourquoi: x.pourquoi, rang: i };
      })
    };
    if (sci) {
      r.impotIS = $("impotIS").value === "oui";
      var a = associesLus(), l = logementsLus();
      if (a.length && !erreurParts(a)) r.associes = a;
      if (l.length && l.every(function (x) { return x.loyerMensuel > 0; })) r.logements = l;
    }
    if (exploitant && cot > 0) r.cotisationsRattrapage = cot;
    if (f === "BNC" && isFinite(montantLu($("declare").value)) && montantLu($("declare").value) !== null) r.resultatDeclare = montantLu($("declare").value);
    return Object.assign(r, plus || {});
  }
  function erreurParts(a) {
    if (a.some(function (x) { return !(x.part >= 0); })) return "Une part manque ou n'est pas un nombre.";
    var t = Math.round(a.reduce(function (s, x) { return s + x.part; }, 0) * 10000) / 100;
    return t === 100 ? "" : "Le total des parts est de " + String(t).replace(".", ",") + " %, au lieu de 100 %.";
  }

  // ---------- Calcul ----------
  // Exercices présentés : le plus récent d'abord, autant que le cabinet en choisit.
  function presents() { return jeu.exercices.slice(0, +$("nbExercices").value || 3); }
  function lance(r) {
    try { return window.MoteurPresentation.calcule(presents(), r); }
    catch (e) { if (window.console) console.error(e); return { donnees: null, alertes: [], bloquants: ["Le calcul s'est arrêté sur une donnée inattendue de cette comptabilité."], comptesParEcran: {} }; }
  }
  function calcule() {
    clearTimeout(minuteur); minuteur = 0;
    if (!jeu || !window.MoteurPresentation) { complet = courant = null; peint(); return; }
    if (+$("nbExercices").value > jeu.exercices.length) poseChamp("nbExercices", String(jeu.exercices.length));
    complet = lance(reglages({ masques: [], pourquoi: {} }));
    retireDisparues();
    courant = lance(reglages());
    peint();
  }
  // Une décision que les comptes ne justifient plus quitte les cartes, avec un message.
  function retireDisparues() {
    if (!complet.donnees || complet.bloquants.length) return;
    var parties = etat.reco.filter(function (x) { return x.proposition && !proposee(x.proposition); });
    if (!parties.length) return;
    etat.reco = etat.reco.filter(function (x) { return parties.indexOf(x) === -1; });
    M.notifie((parties.length > 1 ? "Décisions retirées" : "Décision retirée") + " : " + liste(parties.map(function (x) { return "« " + x.titre + " »"; })) + ". Les comptes présentés ne " + (parties.length > 1 ? "les" : "la") + " proposent plus.", { duree: 9000 });
  }
  function planifie() { clearTimeout(minuteur); minuteur = setTimeout(calcule, 250); }

  // Ce qui empêche de présenter : le moteur, puis ce que le cabinet doit encore dire.
  function bloquants() {
    if (!window.MoteurPresentation) return ["Une partie de l'outil n'est pas chargée. Rechargez la page."];
    var s = etat.source, clos = s && s.fin ? dateDe(s.fin) : "";
    if (!jeu) return [autre ? "Le dossier ouvert ne correspond pas à la comptabilité ouverte." : clos && !s.exemple ? "Les réglages sont repris, pas la comptabilité : ouvrez dans le menu celle de " + ($("dossier").value.trim() || "cette société") + ", exercice clos le " + clos + "." : "Ouvrez une comptabilité dans le menu : sauvegarde ACDCompta ou FEC."];
    var l = (courant && courant.bloquants || []).slice();
    if (!etat.confirme) l.push("Le format n'est pas confirmé.");
    if (!$("dossier").value.trim()) l.push("Le nom de la société manque.");
    return l;
  }
  function alertes() {
    var l = (courant && courant.alertes || []).slice(), n;
    if (!jeu) return [];
    if (!$("forme").value.trim()) l.push("Forme à préciser : elle manque en couverture.");
    n = Object.keys(etat.pourquoi).filter(aRelire).length;
    if (n) l.push(pluriel(n, "explication à relire : ses chiffres ont changé. Elle n'est pas montrée en attendant.", "explications à relire : leurs chiffres ont changé. Elles ne sont pas montrées en attendant."));
    if ($("format").value === "SCI") {
      var a = associesLus(), e = a.length ? erreurParts(a) : "";
      if (e) l.push(e + " Les parts ne sont pas présentées.");
      if (logementsLus().some(function (x) { return !(x.loyerMensuel > 0); })) l.push("Un loyer mensuel manque ou n'est pas lisible : les logements ne sont pas présentés.");
    }
    if (!$("cadreExploitant").hidden && !(montantLu($("cotisations").value) >= 0)) l.push("La part des cotisations de l'année passée n'est pas lisible.");
    if ($("format").value === "BNC" && $("declare").value.trim() && !isFinite(montantLu($("declare").value))) l.push("Le résultat déclaré n'est pas lisible.");
    if (duCatalogue().length && !accesReco()) l.push(pluriel(duCatalogue().length, "recommandation gardée, non montrée", "recommandations gardées, non montrées") + " : votre compte n'a pas accès à l'outil Recommandations.");
    return l;
  }

  // ---------- Affichage ----------
  function libelle(ex) { var d = complet && complet.donnees; return d && d.libelles && d.libelles[ex] || ex; }
  function peint() {
    var f = $("format").value;
    $("champImpot").hidden = $("cadreSci").hidden = f !== "SCI";
    $("cadreExploitant").hidden = f !== "BIC" && f !== "BNC";
    $("champDeclare").hidden = $("declareEtat").hidden = f !== "BNC";
    $("champCapital").hidden = $("garde").hidden = f !== "GENERAL";
    $("libelleApprouves").textContent = f === "BIC" || f === "BNC" ? "Comptes définitifs" : "Comptes approuvés";
    $("champExercices").hidden = !jeu || jeu.exercices.length < 2;
    if (jeu) Array.prototype.forEach.call($("nbExercices").nextElementSibling.querySelectorAll("button"), function (b, i) { b.hidden = i >= jeu.exercices.length; });
    $("cadreExemple").hidden = !(jeu && jeu.exemple);
    peintPret(); peintProposition(); peintClassement(); peintEcrans(); peintReco(); peintTotaux();
  }
  function peintPret() {
    var b = bloquants(), z = $("raison"), d = courant && courant.donnees, ul = $("alertes"), bloque = b.length > 0 || !d;
    $("nomAffiche").textContent = $("dossier").value.trim() || (jeu ? "Nom à préciser" : autre ? "Autre société" : "Aucune comptabilité lue");
    var mots = [];
    if (d) {
      mots.push("Format " + FORMATS[$("format").value]);
      mots.push((d.exercices.length > 1 ? "exercices " : "exercice ") + liste(d.exercices.map(libelle)));
      mots.push(pluriel(d.ecrans.length, "écran", "écrans"));
    }
    $("resume").textContent = mots.join(" · ");
    z.hidden = !b.length;
    var signature = JSON.stringify(b);
    if (z.signature !== signature) {
      z.signature = signature; z.textContent = "";
      if (b.length) {
        z.appendChild(el("strong", "", "Présentation impossible pour l'instant"));
        var l = el("ul"); b.forEach(function (t) { l.appendChild(el("li", "", t)); }); z.appendChild(l);
        if (!jeu && !autre && !etat.source && window.MoteurPresentation) z.appendChild(bouton("btn", "Essayer avec un exemple", function () { chargeExemple($("exempleChoix").value); }));
      }
    }
    $("presenter").disabled = bloque; $("pdf").disabled = bloque || !window.PdfPresentation;
    var textes = alertes();
    if (ul.signature !== JSON.stringify(textes)) {
      ul.signature = JSON.stringify(textes); ul.textContent = "";
      textes.forEach(function (t) { var li = el("li"); li.innerHTML = M.icone("alerte", 16); li.appendChild(el("span", "", t)); ul.appendChild(li); });
    }
  }
  function peintProposition() {
    var z = $("proposition"), f = $("format").value, p = proposition, t;
    z.hidden = !jeu;
    if (!jeu) return;
    if (!etat.confirme) t = "Proposé : " + FORMATS[f] + ". " + (p && p.format === f ? (p.raisons || []).join(" ") : "");
    else t = "Format confirmé : " + FORMATS[f] + "." + (p && p.format !== f ? " L'outil proposait : " + FORMATS[p.format] + ". " + (p.raisons || []).join(" ") : "");
    $("texteProposition").textContent = t.trim();
    $("confirmer").hidden = etat.confirme;
  }

  // Classement de 611 et 747 : les deux calculs côte à côte, le choix en gras.
  function soldeDe(k, compte) {
    var x = jeu.exercices[k];
    if (!x.balance) { x.balance = {}; F.sansCloture(x.lignes).forEach(function (l) { x.balance[l.compte] = (x.balance[l.compte] || 0) + l.debit - l.credit; }); }
    return Object.keys(x.balance).reduce(function (s, c) { return c.indexOf(compte) === 0 ? s + x.balance[c] : s; }, 0);
  }
  var CLASSEMENTS = [
    { compte: "611", champ: "sousTraitance", sens: 1, cle: "marge", ligne: /^MARGES/, nom: "Marge", choix: [["externes", "En charges externes"], ["marge", "Dans la marge"]], poste: "Sous-traitance générale", signe: -1 },
    { compte: "747", champ: "q747", sens: -1, cle: "ebe", ligne: /^EXC.DENT BRUT/i, nom: "EBE", choix: [["autres", "En autres produits"], ["ebe", "Dans l'EBE"]], poste: "Quote-part de subvention", signe: 1 }
  ];
  // Les montants se lisent dans le tableau des soldes, libellés compris.
  function soldeSig(d, motif, e) { var l = ligneSig(d, motif), v = l && l[e]; return v === undefined ? null : v; }
  function sigDe(d) { var t = d && d.ecrans.filter(function (x) { return x.id === "tableau"; })[0]; return t && t.sig || []; }
  function ligneSig(d, motif) { return sigDe(d).filter(function (l) { return l.solde && motif.test(l.libelle); })[0]; }
  function peintClassement() {
    var f = $("format").value, vus = 0, d = complet && complet.donnees;
    CLASSEMENTS.forEach(function (c) {
      var bloc = $("classe" + c.compte), exos = d ? d.exercices : [], montants = exos.map(function (e, k) { return c.sens * soldeDe(k, c.compte); });
      var utile = !!d && (f === "GENERAL" || f === "BIC") && montants.some(Boolean);
      bloc.hidden = !utile;
      if (!utile) return;
      vus++;
      var autreChoix = {}, pris = $(c.champ).value, calculs = {};
      c.choix.forEach(function (x) { autreChoix[c.champ] = x[0]; calculs[x[0]] = x[0] === pris ? complet : lance(reglages(Object.assign({ masques: [], pourquoi: {} }, autreChoix))); });
      var valeur = function (choix, e) { return soldeSig(calculs[choix].donnees, c.ligne, e); };
      var libre = c.choix.filter(function (x) { return x[0] !== pris; })[0][0], a = valeur(pris, exos[0]), b = valeur(libre, exos[0]), res = soldeSig(d, /^R.SULTAT DE L/i, exos[0]);
      var nomDe = function (x) { return "« " + $(c.champ).querySelector('[value="' + x + '"]').textContent + " »"; };
      $("effet" + c.compte).textContent = a === null || b === null ? "" : a === b ? "En " + libelle(exos[0]) + ", ce choix ne change rien : pas de montant sur ce compte." :
        (c.cle === "marge" ? "La marge" : "L'EBE") + " " + libelle(exos[0]) + " est de " + euros(a) + ". Avec " + nomDe(libre) + ", " + (c.cle === "marge" ? "elle" : "il") + " serait de " + euros(b) + "." + (res === null ? "" : " Le résultat reste de " + euros(res) + ".");
      redessine($("table" + c.compte), function (t) {
        t.appendChild(el("caption", "sr-only", c.nom + " selon le classement du compte " + c.compte));
        var h = el("thead"), r = el("tr"), corps = el("tbody");
        r.appendChild(el("th", "", c.nom)); exos.forEach(function (e) { var x = el("th", "", libelle(e)); x.scope = "col"; r.appendChild(x); }); h.appendChild(r); t.appendChild(h);
        c.choix.forEach(function (x, rang) {
          var tr = el("tr", x[0] === pris ? "choisi" : ""), th = el("th", "", x[1]); if (x[0] === pris) th.appendChild(el("span", "sr-only", ", choisi")); th.scope = "row"; tr.appendChild(th);
          exos.forEach(function (e, k) {
            var td = el("td"), v = valeur(x[0], e), base = valeur(c.choix[0][0], e);
            if (v !== null) {
              var s = el("span", "", euros(v)); s.setAttribute("data-foyer", c.compte + x[0] + e); td.appendChild(s);
              M.pisteCalcul(s, { contexte: c.nom + " " + libelle(e), titre: x[1], lignes: rang ? pisteVers(c, base, montants[k], v, x[1]) : pisteDe(c, calculs[x[0]].donnees, e, v) });
            }
            tr.appendChild(td);
          });
          corps.appendChild(tr);
        });
        t.appendChild(corps);
        M.navigationFleches(t, ".a-piste");
      });
    });
    $("cadreClassement").hidden = !vus;
  }
  function pisteVers(c, base, montant, v, nom) {
    return [["", c.nom + ", " + c.choix[0][1].toLowerCase().replace("l'ebe", "l'EBE"), base], [c.signe * montant < 0 ? "−" : "+", c.poste + " (" + c.compte + ")", Math.abs(montant)], ["=", c.nom + ", " + nom.toLowerCase().replace("l'ebe", "l'EBE"), v]];
  }
  // Le premier calcul : les lignes du tableau des soldes, jusqu'au solde cherché.
  function pisteDe(c, d, e, v) {
    var l = [], fini = false, somme = 0;
    sigDe(d).forEach(function (x) {
      if (fini) return;
      if (x.solde) { fini = c.ligne.test(x.libelle); return; }
      var m = /[-−–]/.test(x.signe) ? -x[e] : x[e];
      if (m) { somme += m; l.push([m < 0 ? "−" : l.length ? "+" : "", x.libelle, Math.abs(m)]); }
    });
    return somme === v ? l.concat([["=", c.nom, v]]) : [["=", c.nom, v]];
  }

  // Écrans : ceux du moteur, puis ceux qu'il n'a pas pu faire, avec la raison.
  function peintEcrans() {
    var d = complet && complet.donnees;
    $("ecransVide").hidden = !!d;
    redessine($("ecrans"), function (z) {
      if (!d) return;
      var dernier = $("presenter").disabled;
      d.ecrans.forEach(function (e, i) {
        var fixe = e.id === "couverture", eteint = !!etat.masques[e.id], li = el("li", "pcc-ecran" + (eteint ? " eteint" : "")), mot = etat.pourquoi[e.id], outils = el("div", "outils");
        var titre = el("p", "titre", e.titre);
        if (fixe) li.appendChild(el("span", "fixe", "Fixe"));
        else {
          var c = el("input", "bascule"); c.type = "checkbox"; c.checked = !eteint; c.setAttribute("role", "switch"); c.setAttribute("data-foyer", "voir-" + e.id); c.setAttribute("aria-label", "Montrer l'écran « " + e.titre + " »");
          c.addEventListener("change", function () { if (c.checked) delete etat.masques[e.id]; else etat.masques[e.id] = true; calcule(); });
          var cible = el("label", "cible"); cible.appendChild(c); li.appendChild(cible);   // zone à toucher plus grande que l'interrupteur
        }
        if (eteint) titre.appendChild(el("small", "", "Éteint"));
        li.appendChild(titre);
        if (SANS_POURQUOI.indexOf(e.id) === -1 && !eteint) {
          var b = bouton("btn ghost", mot && mot.texte.trim() ? "Modifier" : "Pourquoi ?", function () {
            var m = etat.pourquoi[e.id] = etat.pourquoi[e.id] || { texte: "", sur: "" };
            m.ouvert = !m.ouvert; peintEcrans();
            if (m.ouvert) { var t = $("ecrans").querySelector('[data-foyer="mot-' + e.id + '"]'); if (t) t.focus(); }
          });
          b.setAttribute("data-foyer", "pourquoi-" + e.id); b.setAttribute("aria-expanded", String(!!(mot && mot.ouvert))); b.setAttribute("aria-label", b.textContent + " Explication de l'écran « " + e.titre + " »");
          outils.appendChild(b);
        }
        if (!eteint) {
          var v = bouton("btn ghost", "Voir", function () { presente(e.id); });
          v.disabled = dernier; v.setAttribute("data-foyer", "ouvrir-" + e.id); v.setAttribute("aria-label", "Voir l'écran « " + e.titre + " »");
          outils.appendChild(v);
        }
        li.appendChild(outils);
        if (mot && !eteint && (mot.ouvert || aRelire(e.id))) li.appendChild(champPourquoi(e, mot));
        z.appendChild(li);
      });
      (d.absents || []).forEach(function (a) {
        var li = el("li", "pcc-ecran eteint"), t = el("p", "titre", nomAbsent(a.id)); t.appendChild(el("small", "", a.raison));
        li.appendChild(el("span", "fixe", "Sans")); li.appendChild(t); z.appendChild(li);
      });
    });
  }
  var NOMS_ECRANS = { paliers: "Les paliers", tableau: "Le tableau des soldes", ventes: "Les ventes", recettes: "Les recettes", marge: "Ce qui reste après les achats", marges: "Ce qui reste après les achats", effets: "Pourquoi la marge bouge",
    frais: "Les frais", externes: "Les frais généraux", equipe: "L'équipe", "avant-cotisations": "Avant vos cotisations", cotisations: "Vos cotisations", amortissement: "L'achat durable, année par année", impot: "L'impôt de la société", resultat: "Le résultat",
    banque: "La banque", tresorerie: "La trésorerie", retraits: "Retraits et banque", patrimoine: "Ce que l'on a, ce que l'on doit", bilan: "Ce que l'on a, ce que l'on doit", declaration: "Le montant déclaré", declare: "Le montant déclaré", loyers: "Les loyers", immeuble: "Les frais de l'immeuble",
    emprunt: "L'emprunt", "deux-resultats": "Le montant imposé", parts: "La part de chacun", decisions: "Vos prochaines décisions" };
  function nomAbsent(id) { return NOMS_ECRANS[id] || id.charAt(0).toUpperCase() + id.slice(1).replace(/-/g, " "); }
  function champPourquoi(e, mot) {
    var z = el("div", "pcc-pourquoi"), t = el("textarea"), p = el("p", "legende"), relire = aRelire(e.id);
    t.value = mot.texte; t.maxLength = MAX_POURQUOI; t.placeholder = "La raison, en une ou deux phrases"; t.setAttribute("data-foyer", "mot-" + e.id); t.setAttribute("aria-label", "Explication lue par le client, écran « " + e.titre + " »");
    var etatMot = function (r) { p.className = "legende" + (r ? " pcc-relire" : ""); p.textContent = r ? "À relire : les chiffres ont changé. Non montrée en attendant." : "Lue par le client. " + (MAX_POURQUOI - t.value.length) + " caractères restants."; };
    etatMot(relire);
    t.addEventListener("input", function () { mot.texte = t.value; mot.ouvert = true; mot.sur = empreinte(ecranDe(e.id) || e); etatMot(false); planifie(); });
    z.appendChild(t); z.appendChild(p);
    if (relire) { var b = bouton("btn ghost", "Toujours juste", function () { mot.sur = empreinte(e); saisi(); calcule(); }); b.setAttribute("data-foyer", "juste-" + e.id); z.appendChild(b); }
    return z;
  }

  // ---------- SCI : associés et logements ----------
  function champTexte(valeur, nom, foyer, change) {
    var c = el("input"); c.type = "text"; c.value = valeur; c.autocomplete = "off"; c.setAttribute("aria-label", nom); c.setAttribute("data-foyer", foyer);
    c.addEventListener("input", function () { change(c.value, c); peintTotaux(); planifie(); });
    return c;
  }
  function retire(nom, faire) { var b = bouton("pcc-rond", "", faire); b.innerHTML = M.icone("fermer", 16); b.setAttribute("aria-label", "Retirer " + nom); b.title = "Retirer"; return b; }
  function peintSaisiesSci() {
    redessine($("associes"), function (z) {
      etat.associes.forEach(function (a, i) {
        var li = el("li", "pcc-ligne pcc-associe"), p;
        li.appendChild(champTexte(a.nom, "Nom de l'associé " + (i + 1), "associe-" + i, function (v) { a.nom = v; }));
        p = champTexte(a.part, "Part de l'associé " + (i + 1) + ", en pourcentage", "part-" + i, function (v) { a.part = v; }); p.inputMode = "decimal"; p.className = "pcc-montant"; li.appendChild(p);
        li.appendChild(retire("l'associé " + (a.nom || i + 1), function () { etat.associes.splice(i, 1); saisi(); peintSaisiesSci(); calcule(); $("ajouteAssocie").focus(); }));
        z.appendChild(li);
      });
    });
    redessine($("logements"), function (z) {
      etat.logements.forEach(function (l, i) {
        var li = el("li", "pcc-ligne pcc-logement"), p, mois = el("fieldset", "pcc-mois"), nom = l.nom || "logement " + (i + 1);
        li.appendChild(champTexte(l.nom, "Nom du logement " + (i + 1), "logement-" + i, function (v) { l.nom = v; }));
        p = champTexte(l.loyer, "Loyer mensuel du logement " + (i + 1) + ", en euros", "loyer-" + i, function (v, c) { l.loyer = v; c.classList.toggle("erreur", isNaN(montantLu(v))); }); p.inputMode = "decimal"; p.className = "pcc-montant"; li.appendChild(p);
        li.appendChild(retire("le " + nom, function () { etat.logements.splice(i, 1); saisi(); peintSaisiesSci(); calcule(); $("ajouteLogement").focus(); }));
        mois.appendChild(el("legend", "", "Mois vides : touchez un mois"));
        MOIS.forEach(function (m, k) {
          var b = bouton("", MOIS_COURTS[k], function () { var r = l.vides.indexOf(k + 1); if (r === -1) l.vides.push(k + 1); else l.vides.splice(r, 1); saisi(); peintSaisiesSci(); calcule(); });
          b.setAttribute("aria-pressed", String(l.vides.indexOf(k + 1) !== -1)); b.setAttribute("aria-label", m + ", vide"); b.setAttribute("data-foyer", "vide-" + i + "-" + k); mois.appendChild(b);
        });
        li.appendChild(mois); z.appendChild(li);
      });
    });
  }
  function peintTotaux() {
    if ($("format").value !== "SCI") return;
    var a = associesLus(), l = logementsLus().filter(function (x) { return x.loyerMensuel > 0; }), zp = $("totalParts"), zl = $("totalLoyers");
    var pct = function (v) { return String(Math.round(v * 10000) / 100).replace(".", ",") + " %"; };
    zp.textContent = a.length ? pct(a.reduce(function (s, x) { return s + (x.part || 0); }, 0)) : "—";
    $("partsEtat").textContent = a.length ? erreurParts(a) : "Facultatif. Sans associé saisi, l'écran des parts n'est pas montré.";
    var lignes = [], total = 0;
    l.forEach(function (x) {
      var n = 12 - x.moisVides.length, m = n * x.loyerMensuel; total += m;
      lignes.push([lignes.length ? "+" : "", x.nom + " : " + pluriel(n, "mois loué", "mois loués") + " × " + euros(x.loyerMensuel), m]);
    });
    var neuve = el("span", "", l.length ? euros(total) : "—"); neuve.id = "totalLoyers"; zl.parentNode.replaceChild(neuve, zl);
    if (l.length) M.pisteCalcul(neuve, { contexte: "Logements", titre: "Loyers attendus, mois vides déduits", lignes: lignes.concat([["=", "Loyers attendus, mois vides déduits", total]]) });
  }
  $("ajouteAssocie").addEventListener("click", function () { etat.associes.push({ nom: "", part: "" }); peintSaisiesSci(); $("associes").lastElementChild.querySelector("input").focus(); });
  $("ajouteLogement").addEventListener("click", function () { etat.logements.push({ nom: "", loyer: "", vides: [] }); peintSaisiesSci(); $("logements").lastElementChild.querySelector("input").focus(); });

  // ---------- Recommandations retenues ----------
  function echange(l, i, j) { var x = l[i]; l[i] = l[j]; l[j] = x; }
  function peintReco() {
    var ouvert = accesReco(), n = duCatalogue().length, vues = montrees(), props = complet && complet.propositions || [], plein = vues.length >= MAX_RECO;
    redessine($("propositions"), function (z) {
      props.forEach(function (p) {
        var li = el("li", "pcc-prop"), lab = el("label"), c = el("input"), t = el("span"), m = el("span", "montant"), pris = etat.reco.filter(function (x) { return x.proposition === p.cle; })[0];
        c.type = "checkbox"; c.checked = !!pris; c.disabled = plein && !pris; c.setAttribute("data-foyer", "prop-" + p.cle);
        c.addEventListener("change", function () {
          if (c.checked) etat.reco.push(carteProposee(p)); else etat.reco.splice(etat.reco.indexOf(pris), 1);
          saisi(); calcule();
        });
        m.textContent = p.sens + (p.chiffre === null ? "" : " : ");
        if (p.chiffre !== null) m.appendChild(el("strong", "", euros(p.chiffre)));
        t.appendChild(el("b", "", p.action)); t.appendChild(m); t.appendChild(el("span", "", p.quoi));
        lab.appendChild(c); lab.appendChild(t); li.appendChild(lab); z.appendChild(li);
      });
    });
    $("propositionsVide").hidden = props.length > 0 && !plein;
    $("propositionsVide").textContent = !jeu ? "Elles apparaissent une fois la comptabilité lue." : !props.length ? "Ces comptes ne donnent aucune décision à proposer." : "Trois cartes sont choisies : retirez-en une pour en prendre une autre.";
    $("recoEtat").textContent = ouvert ? (n ? pluriel(n, "recommandation choisie.", "recommandations choisies.") : "Aucune pour l'instant.") :
      (n ? pluriel(n, "choix gardé, non montré", "choix gardés, non montrés") + " : votre compte n'a pas accès à l'outil Recommandations." : "Outil PRO. Les décisions d'après les comptes restent libres.");
    $("choisirReco").textContent = !ouvert ? "Voir comment y accéder" : n ? "Changer les recommandations" : "Choisir des recommandations";
    $("compteCartes").textContent = "(" + vues.length + " sur " + MAX_RECO + ")"; $("retenuesVide").hidden = vues.length > 0;
    redessine($("retenues"), function (z) {
      vues.forEach(function (r, i) {
        var li = el("li", "pcc-reco"), tete = el("div", "pcc-reco-tete"), outils = el("div", "outils"), champs = el("div", "pcc-reco-champs"), p = r.proposition && proposee(r.proposition), titre = p ? p.action : r.titre, cle = r.proposition || r.id, rang = etat.reco.indexOf(r);
        tete.appendChild(el("span", "", (i + 1) + ".")); tete.appendChild(el("b", "", titre));
        [["↑", "Monter", i - 1], ["↓", "Descendre", i + 1]].forEach(function (o) {
          var b = bouton("pcc-rond", o[0], function () { echange(etat.reco, rang, etat.reco.indexOf(vues[o[2]])); saisi(); calcule(); var c = $("retenues").querySelector('[data-foyer="' + o[1] + o[2] + '"]'); if (c && !c.disabled) c.focus(); else { var v = $("retenues").children[o[2]].querySelector(".pcc-rond:not(:disabled)"); if (v) v.focus(); } });
          b.disabled = !vues[o[2]]; b.setAttribute("aria-label", o[1] + " « " + titre + " »"); b.title = o[1]; b.setAttribute("data-foyer", o[1] + i); outils.appendChild(b);
        });
        outils.appendChild(retire("« " + titre + " »", function () {
          etat.reco.splice(rang, 1); saisi(); calcule(); $("choisirReco").focus();
          M.annulable("« " + titre + " » retirée.", function () { if (montrees().length < MAX_RECO && etat.reco.indexOf(r) === -1) etat.reco.splice(rang, 0, r); saisi(); calcule(); }, "Carte remise.");
        }));
        tete.appendChild(outils); li.appendChild(tete);
        var champ = function (nom, c, large) { var l = el("label", large ? "large" : "", nom); l.appendChild(c); champs.appendChild(l); return c; };
        if (p) {
          // Montant calculé : il suit les comptes et les réglages, il ne se saisit pas.
          var fige = el("p", "pcc-fige", p.sens + (p.chiffre === null ? "" : " : "));
          if (p.chiffre !== null) { var s = el("strong", "", euros(p.chiffre)); s.setAttribute("data-foyer", "montant-" + cle); fige.appendChild(s); M.pisteCalcul(s, { contexte: "D'après les comptes", titre: titre, texte: p.sens + " : " + euros(p.chiffre) + ". " + p.quoi }); }
          champs.appendChild(fige);
        } else {
          var m = el("input", "pcc-montant"); m.type = "text"; m.inputMode = "decimal"; m.autocomplete = "off"; m.placeholder = "Facultatif"; m.value = r.saisie === undefined ? (r.montant === null ? "" : M.affiche(r.montant)) : r.saisie; m.setAttribute("data-foyer", "reco-montant-" + cle);
          m.addEventListener("input", function () { var v = montantLu(m.value); r.saisie = m.value; r.montant = v === null || isNaN(v) ? null : v; m.classList.toggle("erreur", v !== null && isNaN(v)); m.setAttribute("aria-invalid", String(v !== null && isNaN(v))); planifie(); });
          champ("Montant (€)", m);
        }
        var d = el("input"); d.type = "text"; d.autocomplete = "off"; d.maxLength = 60; d.placeholder = p ? p.date : "Ex. : juin 2027"; d.value = r.echeance; d.setAttribute("data-foyer", "reco-date-" + cle);
        d.addEventListener("input", function () { r.echeance = d.value; planifie(); });
        champ("Échéance", d, !!p);
        var t = el("textarea", "pcc-zone"), relire = p && phraseARelire(r); t.maxLength = p ? 400 : MAX_POURQUOI; t.setAttribute("data-foyer", "reco-pourquoi-" + cle);
        if (p) {
          t.value = r.texte === null ? p.quoi : r.texte; t.placeholder = p.quoi;
          t.addEventListener("input", function () { r.texte = t.value === p.quoi ? null : t.value; r.sur = p.quoi; planifie(); });
          champ("Phrase lue par le client", t, true);
          if (relire) {
            champs.appendChild(el("p", "legende large pcc-relire", "À relire : les chiffres ont changé. En attendant, le client lit : " + p.quoi));
            champs.appendChild(bouton("btn ghost", "Garder ma phrase", function () { r.sur = p.quoi; saisi(); calcule(); }));
          }
          if (r.texte !== null) champs.appendChild(bouton("btn ghost", "Reprendre la phrase calculée", function () { r.texte = null; saisi(); calcule(); }));
        } else {
          t.placeholder = "Ce qui la justifie pour ce client"; t.value = r.pourquoi;
          t.addEventListener("input", function () { r.pourquoi = t.value; planifie(); });
          champ("Pourquoi, pour ce client", t, true);
        }
        li.appendChild(champs); z.appendChild(li);
      });
    });
  }
  function carteProposee(p) { return { proposition: p.cle, titre: p.action, texte: null, echeance: "", sur: p.quoi }; }

  // ---------- Fenêtre de choix ----------
  // Même verrou que l'outil Recommandations (compte.js, verrouPro, clé « recommandations ») : sans accès, la fenêtre ne
  // charge ni ne dessine aucune carte, elle montre seulement le cadre « Outil PRO ».
  var fenReco = null, brouillon = [], situation = "toutes", chargement = null;
  function cartesChargees() {
    if (window.RECO_PAQUETS) return Promise.resolve();
    chargement = chargement || new Promise(function (ok, ko) { var s = el("script"); s.src = "recommandations-donnees.js"; s.onload = ok; s.onerror = function () { chargement = null; s.remove(); ko(); }; document.head.appendChild(s); });
    return chargement;
  }
  function installeReco() {
    var d = fenReco = el("dialog", "fenetre pcc-fenetre");
    d.id = "fenetreReco"; d.setAttribute("aria-labelledby", "titreReco");
    d.innerHTML = '<div class="fenetre-corps"><div class="barre"><p class="eyebrow" id="titreReco">Recommandations</p><button class="fermer" type="button" aria-label="Fermer" title="Fermer">' + M.icone("fermer", 20) + '</button></div>' +
      '<div class="zone-pro" id="zoneReco"><div class="contenu-pro"><div class="pcc-filtres"><input type="search" id="chercheReco" placeholder="Chercher : trésorerie, retraite, TVA…" aria-label="Chercher une recommandation" autocomplete="off"><div class="segments" id="situationReco" role="group" aria-label="Situation du client"></div></div>' +
      '<div class="pcc-cartes" id="cartesReco"></div><div class="pcc-pied"><p id="compteReco" role="status"></p><div class="actions"><button class="btn ghost" type="button" data-choix="non">Annuler</button><button class="btn" type="button" data-choix="oui">Intégrer</button></div></div></div><div class="verrou-pro" hidden></div></div></div>';
    document.body.appendChild(d);
    d.querySelector(".fermer").addEventListener("click", function () { d.close(); });
    d.querySelector('[data-choix="non"]').addEventListener("click", function () { d.close(); });
    d.querySelector('[data-choix="oui"]').addEventListener("click", integre);
    d.addEventListener("click", function (e) { if (e.target === d) d.close(); });
    d.addEventListener("close", function () { $("choisirReco").focus(); });
    $("chercheReco").addEventListener("input", peintCartes);
    var zone = $("zoneReco");
    window.MiniCompte.verrouPro("recommandations", zone);
    var suit = function () {
      // Le cadre commun cite le titre de la page : ici, c'est l'accès à Recommandations qui est demandé.
      var a = zone.querySelector("a.demande-acces"), ici = encodeURIComponent(document.title.split(" — ")[0]), la = encodeURIComponent("Recommandations");
      if (a && a.href.indexOf(ici) !== -1) a.href = a.getAttribute("href").replace(ici, la);
      if (!accesReco()) $("cartesReco").textContent = ""; else if (d.open) ouvreCartes();
      planifie();
    };
    new MutationObserver(suit).observe(zone, { attributes: true, attributeFilter: ["class"] });
    suit();
  }
  $("choisirReco").addEventListener("click", function () {
    brouillon = duCatalogue().map(function (r) { return r.id; });
    var f = $("format").value;
    situation = f === "GENERAL" ? "is" : f === "SCI" ? "toutes" : "ei";
    $("chercheReco").value = "";
    fenReco.showModal();
    if (accesReco()) ouvreCartes(); else { var a = fenReco.querySelector(".verrou-pro a:not([hidden])"); if (a) a.focus(); }
  });
  function ouvreCartes() {
    cartesChargees().then(function () { if (!accesReco()) return; peintSituation(); peintCartes(); if (!window.matchMedia("(pointer: coarse)").matches) $("chercheReco").focus(); },
      function () { $("compteReco").textContent = "Les recommandations n'ont pas pu être chargées. Fermez la fenêtre, puis recommencez."; });
  }
  function peintSituation() {
    redessine($("situationReco"), function (z) {
      [["toutes", "Toutes"], ["is", "Société à l'IS"], ["ei", "Entreprise individuelle"]].forEach(function (o) {
        var b = bouton("", o[1], function () { situation = o[0]; peintSituation(); peintCartes(); });
        b.setAttribute("aria-pressed", String(situation === o[0])); b.setAttribute("data-foyer", o[0]); z.appendChild(b);
      });
    });
  }
  function carteDe(id) { var t = null; (window.RECO_PAQUETS || []).forEach(function (p) { p.cartes.forEach(function (c) { if (c.cle === id) t = c; }); }); return t; }
  function peintCartes() {
    if (!accesReco() || !window.RECO_PAQUETS) return;
    var mots = plat($("chercheReco").value).split(/\s+/).filter(Boolean), n = 0, autres = etat.reco.length - duCatalogue().length, total = brouillon.length + autres, plein = total >= MAX_RECO;
    redessine($("cartesReco"), function (z) {
      window.RECO_PAQUETS.forEach(function (p) {
        var l = p.cartes.filter(function (c) {
          var texte = plat([p.nom, c.titre, c.sous, c.accroche, c.mots].join(" ") + " " + c.rubriques.map(function (r) { return r.titre + " " + r.court; }).join(" "));
          return (situation === "toutes" || !c.pour || c.pour === situation) && mots.every(function (m) { return texte.indexOf(m) !== -1; });
        });
        if (!l.length) return;
        z.appendChild(el("h3", "", p.nom + " · " + p.maj));
        l.forEach(function (c) {
          n++;
          var bloc = el("div", "pcc-carte"), lab = el("label"), i = el("input"), texte = el("span"), det = el("details"), rang = brouillon.indexOf(c.cle);
          i.type = "checkbox"; i.checked = rang !== -1; i.disabled = plein && rang === -1; i.setAttribute("data-foyer", c.cle);
          i.addEventListener("change", function () { if (i.checked) brouillon.push(c.cle); else brouillon.splice(brouillon.indexOf(c.cle), 1); peintCartes(); });
          texte.appendChild(el("b", "", c.titre)); texte.appendChild(el("span", "", c.accroche)); lab.appendChild(i); lab.appendChild(texte); bloc.appendChild(lab);
          det.appendChild(el("summary", "", "Lire le détail"));
          c.rubriques.forEach(function (r) { det.appendChild(el("p", "", r.titre + " : " + r.court)); });
          bloc.appendChild(det); z.appendChild(bloc);
        });
      });
      if (!n) z.appendChild(el("p", "legende", "Aucune recommandation ne répond. Effacez la recherche ou choisissez « Toutes »."));
    });
    $("compteReco").textContent = total + " sur " + MAX_RECO + (total > 1 ? " cartes" : " carte") + (autres ? ", dont " + autres + " d'après les comptes" : "") + (plein ? " : retirez-en une pour en choisir une autre." : "");
    fenReco.querySelector('[data-choix="oui"]').textContent = brouillon.length ? "Intégrer" : "Ne rien intégrer";
  }
  // Une carte déjà retenue garde son montant, son échéance et son « pourquoi ».
  function integre() {
    if (!accesReco()) return;
    etat.reco = etat.reco.filter(function (r) { return r.proposition || brouillon.indexOf(r.id) !== -1; });
    brouillon.forEach(function (id) {
      var c = carteDe(id);
      if (c && montrees().length < MAX_RECO && !etat.reco.some(function (r) { return r.id === id; })) etat.reco.push({ id: id, titre: c.titre, texte: c.accroche, montant: null, echeance: "", pourquoi: "" });
    });
    saisi(); fenReco.close(); calcule();
  }

  // ---------- Présenter ----------
  function presente(depart) {
    if (minuteur) calcule();
    if ($("presenter").disabled || scene || !window.VuePresentation) return;
    var retour = document.activeElement, foyer = retour && retour.getAttribute("data-foyer");
    M.cacheBulleInfo();
    scene = window.VuePresentation.ouvrir(courant.donnees, {
      depart: depart, sigComplet: false, lecture: false, surComptes: ouvreComptes,
      surFermer: function () { scene = null; var r = retour && retour.isConnected ? retour : foyer && document.querySelector('[data-foyer="' + foyer + '"]') || $("presenter"); r.focus({ preventScroll: true }); }
    });
  }
  $("presenter").addEventListener("click", function () { presente(); });

  // PDF : tiers jamais nommés, quel que soit le réglage de l'écran.
  $("pdf").addEventListener("click", function () {
    if (minuteur) calcule();
    if ($("pdf").disabled) return;
    var z = $("etatPdf"), prets = window.MiniPdf && window.MiniPdf.prepareLogo ? window.MiniPdf.prepareLogo() : Promise.resolve();
    z.textContent = "PDF en préparation…";
    prets.catch(function () {}).then(function () {
      var r = reglages({ nommerTiers: false }), c = lance(r), logo = window.MiniPdf.logoCabinet && window.MiniPdf.logoCabinet();
      return window.PdfPresentation.faire(c.donnees, { cabinet: { logo: logo || null }, mentions: [c.donnees.mention], annexeSig: true });
    }).then(function (f) {
      telecharge(f);
      z.textContent = "PDF téléchargé : tiers non nommés, aucun numéro de compte.";
    }).catch(function (e) { if (window.console) console.error(e); z.textContent = ""; M.notifie("Le PDF n'a pas pu être fait. Recommencez.", { erreur: true, duree: 9000 }); });
  });
  function telecharge(f) {
    if (!f) throw new Error("PDF vide");
    if (f.doc && f.doc.telecharger) { f.doc.telecharger(f.nom); return; }
    var blob = f instanceof Blob ? f : f.blob, a = el("a"), nom = f.nom || window.MiniPdf.nomFichier("Presentation des comptes " + $("dossier").value) + ".pdf";
    a.href = URL.createObjectURL(blob); a.download = /\.pdf$/i.test(nom) ? nom : nom + ".pdf"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 30000);
  }

  // ---------- Voir les comptes ----------
  // Le Navigateur de comptabilité s'ouvre dans un cadre, par-dessus la présentation. Il ne reçoit qu'un extrait : les lignes
  // des comptes de l'écran, sans les salaires, avec des tiers numérotés. Ce qui est masqué n'est donc pas dans le cadre :
  // ni la recherche, ni une contrepartie, ni un export ne peuvent le montrer. Les cases cochées refont l'extrait.
  var fenComptes = null, ecranComptes = "", essaiComptes = 0;
  var TIERS = { 40: "Fournisseur", 41: "Client", 42: "Salarié", 45: "Associé", 46: "Tiers", 10: "Associé" };
  function estSalaire(c) { return /^42/.test(c) || /^64/.test(c) && !(/^64[46]/.test(c) && /^(BIC|BNC)$/.test($("format").value)); }   // 644 et 646 : l'exploitant lui-même
  // Intitulé du plan de comptes du site (pcg-donnees.js), au plus près du numéro ; jamais celui du fichier, qui peut porter un nom.
  var intitules = null;
  function intitule(c) {
    if (!intitules) {
      intitules = {};
      (window.PCG ? window.PCG.comptes : []).forEach(function (x) { var k = x[0].replace(/0+$/, ""); if (/^\d+$/.test(x[0]) && !intitules[k]) intitules[k] = x[1]; });
    }
    for (var n = c.length; n > 1; n--) if (intitules[c.slice(0, n)]) return intitules[c.slice(0, n)];
    return "Compte " + c.slice(0, 2);
  }
  // Journal : un intitulé courant, ou un numéro.
  var JOURNAUX = [["AN", "À-nouveaux", /nouveau|ouverture/], ["AC", "Achats", /achat|fournisseur/], ["VE", "Ventes", /vente|client|recette/], ["CA", "Caisse", /caisse/], ["BQ", "Banque", /banque|bancaire|credit|caisse d.epargne/], ["SA", "Salaires", /salaire|paie|paye/], ["OD", "Opérations diverses", /divers/]];
  function journalNeutre(y, numero) {
    var t = plat(y.journalLib + " " + (F.estAN(y) ? "nouveau" : "")), j = JOURNAUX.filter(function (x) { return x[2].test(t); })[0] || ["J", "Journal", null], n = numero("journal " + j[0], y.journal + "|" + y.journalLib);
    return j[2] && n === 1 ? [j[0], j[1]] : [j[0] + n, j[1] + " n° " + n];
  }
  function extrait(racines, avecSalaires, avecTiers) {
    var caches = 0, regroupe = false, numeros = {}, rangs = {}, total = 0;
    var numero = function (racine, cle) { var k = racine + "|" + cle; if (!numeros[k]) { rangs[racine] = (rangs[racine] || 0) + 1; numeros[k] = rangs[racine]; } return numeros[k]; };
    var compteNeutre = function (c) { if (!/\D/.test(c)) return c; var debut = c.slice(0, 3).replace(/\D/g, "0"); return debut + "9" + ("000" + numero("compte " + debut, c)).slice(-4); };
    var fichiers = presents().map(function (x) {
      var toutes = F.sansCloture(x.lignes), paie = {}, groupes = {};
      // Écritures qui touchent le personnel : leurs autres lignes (virement d'un net, cotisations) donneraient la paie de chacun.
      // Sans la case « salaires », elles sont réunies par compte et par mois ; le solde de chaque compte reste le même.
      if (!avecSalaires) toutes.forEach(function (y) { if (estSalaire(y.compte) && !F.estAN(y)) paie[F.cleEcriture(y)] = true; });
      var l = toutes.filter(function (y) {
        if (!racines.some(function (r) { return y.compte.indexOf(r) === 0; })) return false;
        if (!avecSalaires && estSalaire(y.compte)) { caches++; return false; }
        if (paie[F.cleEcriture(y)] && !F.estAN(y)) {
          var d = F.rang(y.date), k = y.compte + "|" + Math.floor(d / 100), g = groupes[k] = groupes[k] || { y: y, d: 0, m: 0 };
          g.d = Math.max(g.d, d); g.m += y.debit - y.credit; regroupe = true;
          return false;
        }
        return true;
      });
      var reunies = Object.keys(groupes).map(function (k) { return groupes[k]; }).filter(function (g) { return g.m; });
      total += l.length + reunies.length;
      var texte = [["JournalCode", "JournalLib", "EcritureNum", "EcritureDate", "CompteNum", "CompteLib", "CompAuxNum", "CompAuxLib", "PieceRef", "PieceDate", "EcritureLib", "Debit", "Credit", "EcritureLet", "DateLet", "ValidDate", "Montantdevise", "Idevise"]];
      l.forEach(function (y) {
        var d = String(F.rang(y.date)), v = { j: y.journal, jl: y.journalLib, num: y.num, c: y.compte, lib: y.compteLib, aux: y.aux, auxLib: y.auxLib, piece: y.piece, mot: y.libelle, let: y.lettrage }, rac = y.compte.slice(0, 2);
        // Sans la case « noms », aucun texte du fichier ne passe : chacun est remplacé par un intitulé du plan ou un numéro.
        if (!avecTiers) {
          var j = journalNeutre(y, numero), n = TIERS[rac] && (y.aux || y.auxLib) ? numero("tiers " + rac, y.aux || y.auxLib) : 0;
          v = { j: j[0], jl: j[1], num: numero("écriture " + x.fin + j[0], y.num), c: y.compte, lib: intitule(y.compte.replace(/\D.*$/, "")), aux: n ? String(n) : "", auxLib: n ? TIERS[rac] + " n° " + n : "", piece: String(y.piece || "").replace(/\D/g, ""), mot: j[1], let: y.lettrage ? "L" + numero("lettrage", y.lettrage) : "" };
          v.c = compteNeutre(v.c);
        }
        texte.push([v.j, v.jl, v.num, d, v.c, v.lib, v.aux, v.auxLib, v.piece, "", v.mot, F.brut(y.debit), F.brut(y.credit), v.let || "", "", d, "", ""]);
      });
      reunies.forEach(function (g, i) {
        var c = g.y.compte, t = "Personnel, regroupé";
        texte.push(["PERS", t, "R" + (i + 1), g.d, avecTiers ? c : compteNeutre(c), avecTiers ? g.y.compteLib : intitule(c.replace(/\D.*$/, "")), "", "", "", "", t, F.brut(Math.max(0, g.m)), F.brut(Math.max(0, -g.m)), "", "", g.d, "", ""]);
      });
      // Nom sans SIREN : le Navigateur n'a pas à interroger l'annuaire.
      return l.length + reunies.length ? new File([texte.map(function (t) { return t.map(function (v) { return String(v === undefined || v === null ? "" : v).replace(/[\t\r\n]+/g, " "); }).join("\t"); }).join("\r\n")], "Comptes " + Math.floor(Number(x.fin) / 10000) + ".txt", { type: "text/plain" }) : null;
    }).filter(Boolean);
    return { fichiers: fichiers, caches: caches, regroupe: regroupe, total: total };
  }
  // Même base de passage que « Naviguer dans ce FEC » (commun.js, baseNav) : lue puis effacée par le Navigateur.
  function deposeExtrait(fichiers) {
    var cle = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    return new Promise(function (ok, ko) {
      var d = indexedDB.open("fil-ariane-navigation", 1);
      d.onupgradeneeded = function () { d.result.createObjectStore("fichiers"); };
      d.onerror = function () { ko(d.error); };
      d.onsuccess = function () {
        var b = d.result, t = b.transaction("fichiers", "readwrite"); t.objectStore("fichiers").put(fichiers, cle);
        t.oncomplete = function () { b.close(); ok(cle); }; t.onerror = t.onabort = function () { b.close(); ko(t.error); };
      };
    });
  }
  function installeComptes() {
    var d = fenComptes = el("dialog", "fenetre pcc-comptes");
    d.id = "fenetreComptes"; d.setAttribute("aria-labelledby", "titreComptes");
    d.innerHTML = '<div class="fenetre-corps"><div class="pcc-comptes-tete"><h2 id="titreComptes"></h2><label><input type="checkbox" id="montreSalaires">Montrer les salaires</label><label><input type="checkbox" id="montreTiers">Montrer les noms</label>' +
      '<button class="btn" id="fermeComptes" type="button">Revenir à la présentation</button></div><div class="pcc-cadre" id="cadreComptesNav"></div><p class="legende" id="noteComptes"></p></div>';
    d.querySelector("#fermeComptes").addEventListener("click", function () { d.close(); });
    ["montreSalaires", "montreTiers"].forEach(function (id) { d.querySelector("#" + id).addEventListener("change", chargeComptes); });
    d.addEventListener("close", function () {
      essaiComptes++;
      d.querySelector("#cadreComptesNav").textContent = "";   // l'extrait quitte la page avec le cadre
      if (scene) scene.reprend();
    });
    // Le clavier de la présentation ne doit pas avancer pendant que les comptes sont ouverts.
    d.addEventListener("keydown", function (e) { e.stopPropagation(); });
  }
  function ouvreComptes(id) {
    if (!jeu || !complet) return;
    if (!fenComptes) installeComptes();
    if (fenComptes.open) return;
    document.body.appendChild(fenComptes);   // en dernier : la vue peut rendre inerte ce qui était là avant elle
    ecranComptes = id;
    if (scene) scene.suspend();
    fenComptes.querySelector("#montreSalaires").checked = fenComptes.querySelector("#montreTiers").checked = false;
    var e = ecranDe(id);
    $("titreComptes").textContent = "Comptes de l'écran « " + (e ? e.titre : "Présentation") + " »";
    fenComptes.showModal();
    $("fermeComptes").focus();
    chargeComptes();
  }
  function chargeComptes() {
    var moi = ++essaiComptes, zone = $("cadreComptesNav"), par = courant && courant.comptesParEcran || {}, racines = (par[ecranComptes] || complet.comptesParEcran[ecranComptes] || []).map(String);
    var salaires = $("montreSalaires").checked, x = extrait(racines, salaires, $("montreTiers").checked), dit = [];
    zone.textContent = "";
    var p = el("p", "attente", "Lecture des comptes…"); p.setAttribute("role", "status"); zone.appendChild(p);
    dit.push("Dans une comptabilité, les ventes s'écrivent en négatif : c'est normal.");
    if (x.caches) dit.push("Les comptes de salaires ne sont pas montrés.");
    if (x.regroupe) dit.push("Les paiements du personnel sont réunis par mois.");
    if (!$("montreTiers").checked) dit.push("Les noms sont retirés : intitulés du plan de comptes, tiers et journaux numérotés.");
    $("noteComptes").textContent = racines.length ? dit.join(" ") : "";
    $("montreSalaires").parentNode.hidden = $("montreTiers").parentNode.hidden = !racines.length;
    if (!racines.length) { p.textContent = "Cet écran ne repose sur aucun compte précis : rien à ouvrir ici."; return; }
    if (!x.total) { p.textContent = x.caches ? "Cet écran repose sur des comptes de salaires. Cochez « Montrer les salaires » pour les ouvrir." : "Aucune écriture sur les comptes de cet écran."; return; }
    deposeExtrait(x.fichiers).then(function (cle) {
      if (moi !== essaiComptes) return;
      var c = el("iframe", "attend"), debut = Date.now();
      c.title = "Navigateur de comptabilité"; c.tabIndex = 0;
      // « fiche » sans valeur : le Navigateur ne charge pas, en plus, la comptabilité entière ouverte dans le menu.
      c.src = "navigateur-fec.html?fenetre&cadre&fiche=#fec=" + cle;
      c.addEventListener("load", function () {
        var w = c.contentWindow, doc = c.contentDocument;
        if (!doc || !doc.head) { p.textContent = "Les comptes n'ont pas pu s'ouvrir ici."; return; }
        // Ce qui n'a pas sa place devant le client : encart de la comptabilité ouverte, bandeaux du site, envoi vers un autre outil.
        var s = doc.createElement("style"); s.textContent = "#compta-ici,#avis-mobile,#consentement,.consentement,.bandeau-reprise,#nouveautes,#envoisFec,#cadreAgir,[data-envoi],[data-a-part],[data-grand-ecran],#voile-depot,.maj{display:none!important}"; doc.head.appendChild(s);
        // Échap : d'abord ce que le Navigateur sait fermer, puis la fenêtre.
        var laisse = false;
        w.addEventListener("keydown", function (e) { if (e.key !== "Escape") return; var b = doc.getElementById("bulle-info"); laisse = !!doc.querySelector("dialog[open]") || !!(b && !b.hidden) || !!(e.target.matches && e.target.matches("input, textarea") && e.target.value); }, true);
        w.addEventListener("keydown", function (e) { if (e.key === "Escape" && !laisse && !e.defaultPrevented) { e.preventDefault(); fenComptes.close(); } });
        (function attend() {
          if (moi !== essaiComptes) return;
          var n = w.navigateurFec && w.navigateurFec().tous, pret = n && n.length && /^Comptes /.test(n[0].nom);
          if (!pret && Date.now() - debut < 20000) { setTimeout(attend, 80); return; }
          if (!pret) { p.textContent = "Les comptes n'ont pas pu être lus. Fermez cette fenêtre, puis recommencez."; return; }
          p.remove(); c.classList.remove("attend");
        })();
      });
      zone.appendChild(c);
    }).catch(function () { if (moi === essaiComptes) p.textContent = "Ce navigateur refuse de transmettre les comptes (navigation privée ?)."; });
  }

  // ---------- Comptabilité ouverte dans le menu ----------
  var encart = null, cleVue = "", erreurMenu = "", lectureEnCours = false;
  function cleCompta() { var c = M.comptaOuverte(); return c ? c.id + "/" + c.exo : ""; }
  function dossierOuvert() { var D = window.MiniDossiers; return D && D.dossierOuvert ? D.dossierOuvert() : ""; }
  function nomNu(n) { return String(n || "").replace(/\.(txt|csv|tsv|cds)$/i, "").trim(); }
  function litCompta() {
    var c = M.comptaOuverte();
    return M.fichiersCompta(3).then(function (f) {
      if (!f) throw new Error("La comptabilité ouverte n'est plus disponible : ouvrez-la à nouveau dans le menu.");
      return Promise.all(f.exercices.map(function (x) {
        return x.fichier.arrayBuffer().then(function (t) {
          var texte; try { texte = new TextDecoder("utf-8", { fatal: true }).decode(t); } catch (e) { texte = new TextDecoder("windows-1252").decode(t); }
          return F.lire(texte, x.fichier.name);
        });
      }));
    }).then(function (l) {
      var nom = nomNu(c.nom); if (/^SIREN\b/.test(nom)) nom = "";
      return { exemple: false, cle: c.id + "/" + c.exo, siren: c.siren || l[0].siren || "", nom: nom, fin: c.exercices[c.exo].fin,
        exercices: l.map(function (r, i) { var e = c.exercices[c.exo + i]; return { lignes: r.lignes, debut: String(e.debut), fin: String(e.fin), nom: nom, siren: c.siren || r.siren || "" }; }) };
    });
  }
  function memeSociete(s, R) { return !!s && !s.exemple && (s.siren && R.siren ? s.siren === R.siren : !!s.nom && s.nom === R.nom); }
  function sourceDe(R) { return { exemple: R.exemple ? R.exemple : "", siren: R.siren, nom: R.nom, fin: R.fin }; }
  function photo() { var c = {}; CHAMPS.forEach(function (id) { c[id] = $(id).type === "checkbox" ? $(id).checked : $(id).value; }); return { etat: copie(etat), jeu: jeu, champs: c, proposition: proposition }; }
  function remet(p) { etat = p.etat; jeu = p.jeu; proposition = p.proposition; autre = null; CHAMPS.forEach(function (id) { poseChamp(id, p.champs[id]); }); peintSaisiesSci(); calcule(); peintEncart(); }
  var CHAMPS = ["format", "impotIS", "tenue", "dossier", "forme", "sousTraitance", "q747", "cotisations", "declare", "nbExercices", "comptesApprouves", "nommerTiers", "phraseCapital"];
  var DEPART = { format: "GENERAL", impotIS: "non", tenue: "engagement", dossier: "", forme: "", sousTraitance: "externes", q747: "autres", cotisations: "", declare: "", nbExercices: "3", comptesApprouves: false, nommerTiers: false, phraseCapital: false };
  // Une société nouvelle repart des réglages prudents ; la même société garde les siens.
  function prend(R) {
    var garde = memeSociete(etat.source, R), avant = jeu && !jeu.exemple && !garde ? photo() : null;
    autre = null; jeu = R;
    try { proposition = window.MoteurPresentation ? window.MoteurPresentation.propose(R.exercices) : null; } catch (e) { proposition = null; }
    if (!garde) {
      etat = neuf();
      var p = proposition || {};
      CHAMPS.forEach(function (id) { poseChamp(id, DEPART[id]); });
      if (p.format) poseChamp("format", p.format);
      if (p.tenue) poseChamp("tenue", p.tenue);
      poseChamp("dossier", String(R.nom || p.nom || "").toUpperCase()); poseChamp("forme", p.forme || "");
    }
    etat.source = sourceDe(R);
    peintSaisiesSci(); calcule();
    M.comptaReprise(!garde);
    if (avant) M.annulable("Nouvelle société : les réglages précédents sont remplacés.", function () { remet(avant); }, "Réglages précédents remis.");
    chercheNom(R);
  }
  // Un FEC ne porte ni nom ni forme : l'annuaire public les donne d'après le SIREN, jamais par-dessus une saisie.
  function chercheNom(R) {
    if (R.exemple || !R.siren || !M.sirenValide(R.siren) || $("dossier").value.trim() && $("forme").value.trim()) return;
    M.entrepriseParSiren(R.siren).then(function (e) {
      if (!e || jeu !== R) return;
      if (!$("dossier").value.trim()) poseChamp("dossier", String(e.nom || "").toUpperCase());
      if (!$("forme").value.trim() && e.forme) poseChamp("forme", e.forme);
      if (window.MiniDossiers && window.MiniDossiers.nouveauDepart && !dossierOuvert()) window.MiniDossiers.nouveauDepart();
    });
  }
  // Appelée par commun.js quand la comptabilité ouverte ou son exercice change. pret : la page et ses dossiers sont installés.
  function suitMenu(z, pret) {
    encart = z;
    var cle = cleCompta();
    if (pret && cle !== cleVue) {
      cleVue = cle; erreurMenu = ""; lectureEnCours = !!cle;
      litCompta().then(function (R) { if (cle !== cleCompta()) return; lectureEnCours = false; accorde(R); })
        .catch(function (e) { if (cle !== cleCompta()) return; lectureEnCours = false; erreurMenu = e && /[éèà« ]/.test(e.message || "") ? e.message : "La comptabilité ouverte n'a pas pu être lue."; peint(); }).then(peintEncart);
    }
    peintEncart();
  }
  // Dossier ouvert d'une autre société : rien n'est remplacé sans accord.
  var lue = null;
  function accorde(R) {
    lue = R;
    if (dossierOuvert() ? !memeSociete(etat.source, R) : M.autreClient(M.comptaOuverte())) { autre = R; jeu = null; calcule(); }
    else prend(R);
    peintEncart();
  }
  function peintEncart() {
    var c = M.comptaOuverte(), ici = jeu && !jeu.exemple && jeu.cle === cleCompta(), fin = function (x) { return dateDe(x.fin); };
    if (!encart || !encart.isConnected || !c) return;
    encart.className = "compta-ici" + (ici ? " posee" : "");
    encart.innerHTML = M.icone("dossier", 16);
    var p = el("p"); encart.appendChild(p);
    if (erreurMenu) { p.textContent = erreurMenu; return; }
    if (lectureEnCours) { p.textContent = "Lecture de la comptabilité ouverte : " + nomNu(c.nom) + "…"; return; }
    if (ici) {
      var l = jeu.exercices.map(fin), reste = c.exercices.length - c.exo - l.length;
      p.textContent = "Depuis la comptabilité ouverte : " + nomNu(c.nom) + ", " + (l.length > 1 ? "exercices clos les " : "exercice clos le ") + liste(l) + "." +
        (l.length === 1 ? " Sans exercice précédent, aucune comparaison n'est montrée." : reste > 0 ? " Trois exercices consécutifs au plus." : "");
      return;
    }
    p.textContent = autre ? dossierOuvert() || M.autreClient(c) === "autre" ? "Le dossier « " + (dossierOuvert() || window.MiniDossiers.client()) + " » porte sur une autre société que la comptabilité ouverte (" + nomNu(c.nom) + "). Il n'est pas modifié." : "Comptabilité ouverte, non chargée ici : " + nomNu(c.nom) + ". Le dossier ouvert est « " + window.MiniDossiers.client() + " »." : "Comptabilité ouverte, non chargée ici : " + nomNu(c.nom) + ".";
    if (!lue || lue.cle !== cleCompta()) return;
    if (autre && !dossierOuvert() && M.autreClient(c) === "inconnu") encart.appendChild(bouton("btn ghost", "Charger dans " + window.MiniDossiers.client(), function () { window.MiniDossiers.sirenClient(c.siren); etat.source = null; prend(lue); peintEncart(); }));
    encart.appendChild(bouton("btn ghost", "Présenter cette comptabilité", function () {
      var faire = function () { var D = window.MiniDossiers; if (D && D.fermerDossier && (dossierOuvert() || D.client())) D.fermerDossier(); etat.source = null; prend(lue); peintEncart(); };
      if (autre) M.confirmer("Repartir de zéro ?", "Le dossier ouvert sera fermé, sans être modifié. Les réglages repartent des valeurs proposées pour " + nomNu(c.nom) + ".", "Repartir de zéro", faire, true); else faire();
    }));
  }

  // ---------- Exemple fictif ----------
  // Trois exercices écrits comme un FEC, puis lus comme un vrai fichier. Montants en euros, débit positif.
  // v : ventes ; ch : charges (compte, libellé, trois montants, fournisseur) ; autres clés : mouvements de bilan.
  var EXEMPLES = {
    GENERAL: { nom: "MIRABELLE ENTREPRISE", forme: "SARL", tenue: "engagement", tva: true, ventes: ["707000", "Ventes de marchandises", [640000, 680000, 760000]],
      clients: [["ATELIER DES VOSGES", 0.38], ["COMPTOIR DU LAVOIR", 0.24], ["GALERIE DU PORT", 0.2], ["PEGASE CONSEIL", 0.18]],
      ch: [["607000", "Achats de marchandises", [299000, 319000, 360500]], ["604000", "Achats d'études et prestations", [12000, 14000, 20800]], ["611000", "Sous-traitance générale", [9000, 12000, 18500]], ["606100", "Énergie et carburant", [14000, 15000, 17000]],
        ["613200", "Loyer", [30000, 30000, 31000]], ["616000", "Assurances", [5000, 5200, 5500]], ["622600", "Honoraires", [9000, 9500, 10000]], ["625100", "Déplacements", [6000, 6500, 7000]], ["626000", "Télécommunications", [3000, 3000, 3200]]],
      direct: [["635110", "Impôts et taxes", [5000, 5200, 5300]], ["641100", "Salaires", [130000, 138000, 142000]], ["645100", "Charges sociales", [50000, 54000, 57000]]],
      stock: [36000, 38000, 40000], dot: [15000, 17000, 19000], interets: [3000, 2800, 2600], rembourse: [16000, 16500, 17000], emprunt: [0, 0, 30000], achat: [8000, 10000, 35500], q747: [1200, 1200, 1200], clos: { clients: [94000, 99000, 120000], fournisseurs: [52000, 54000, 60000] },
      verse: [10000, 12000, 18000], is: true, an: { 101000: -60000, 106100: -6000, 110000: -48000, 131000: -12000, 164000: -58000, 215400: 95000, 281540: -30000, 370000: 35000, 411000: 90000, 401000: -50000, 512000: 44000 } },
    BIC: { nom: "ATELIER DES TILLEULS", forme: "Entreprise individuelle", tenue: "engagement", tva: true, ventes: ["707000", "Ventes de marchandises", [195000, 205000, 220000]],
      clients: [["COMPTOIR DU LAVOIR", 0.3], ["Clients de passage", 0.7]],
      ch: [["607000", "Achats de marchandises", [68250, 71750, 78000]], ["613200", "Loyer", [14400, 14400, 14400]], ["606100", "Énergie", [7000, 7600, 8600]], ["616000", "Assurances", [3600, 3700, 3800]], ["622600", "Honoraires", [3200, 3300, 3400]], ["626000", "Télécommunications", [1600, 1700, 1800]], ["625100", "Déplacements", [1800, 1900, 2000]]],
      direct: [["635110", "Impôts et taxes", [2800, 2900, 3000]], ["641100", "Salaires", [28000, 29000, 30000]], ["645100", "Charges sociales", [11000, 11500, 12000]], ["646000", "Cotisations sociales de l'exploitant", [13000, 14000, 15000]]],
      stock: [12000, 12000, 12000], dot: [8000, 8000, 8000], interets: [1400, 1200, 1000], rembourse: [9000, 9000, 9000], emprunt: [0, 0, 0], achat: [0, 0, 0], clos: { clients: [13000, 14000, 15000], fournisseurs: [9000, 9500, 10500] },
      verse: [30000, 32000, 36000], exploitant: true, cotisations: "1 500", an: { 101000: -40000, 164000: -36000, 215400: 72000, 281540: -24000, 370000: 12000, 411000: 12000, 401000: -8000, 512000: 12000 } },
    BNC: { nom: "Madame CLAIRE MARTINET", forme: "Infirmière libérale", tenue: "tresorerie", ventes: ["706000", "Honoraires encaissés", [124000, 131000, 140000]],
      direct: [["622600", "Honoraires rétrocédés", [13000, 14500, 16000]], ["613200", "Loyer du cabinet", [7200, 7200, 7200]], ["625100", "Frais de véhicule", [7000, 7600, 8000]], ["616000", "Assurances", [2400, 2500, 2600]], ["606400", "Fournitures", [1900, 2100, 2200]], ["626000", "Télécommunications", [1900, 2000, 2000]],
        ["635110", "Impôts et taxes", [1800, 1900, 2000]], ["641100", "Salaires", [12000, 12500, 13000]], ["645100", "Charges sociales", [4500, 4800, 5000]], ["646000", "Cotisations personnelles", [25000, 27000, 30000]]],
      dot: [5000, 5000, 5000], interets: [800, 700, 600], rembourse: [6000, 6000, 6000], emprunt: [0, 0, 0], achat: [0, 0, 0], verse: [38000, 40000, 44000], exploitant: true, cotisations: "4 000", declare: "46 400", an: { 101000: -9000, 164000: -24000, 215400: 35000, 281540: -10000, 512000: 8000 } },
    SCI: { nom: "SCI DES GLYCINES", forme: "SCI à l'impôt sur le revenu", tenue: "tresorerie", ventes: ["706000", "Loyers encaissés", [36000, 36000, 33000]],
      direct: [["615200", "Travaux et entretien", [1150, 1200, 2500]], ["622600", "Gestion", [2000, 2000, 2000]], ["616000", "Assurance", [750, 800, 800]], ["635120", "Taxe foncière", [3000, 3100, 3200]]],
      immeuble: true, dot: [10000, 10000, 10000], interets: [8500, 8000, 7500], rembourse: [13000, 13500, 14000], emprunt: [0, 0, 0], achat: [0, 0, 0], verse: [6000, 6000, 0],
      associes: [{ nom: "Associé A", part: "60" }, { nom: "Associé B", part: "40" }], logements: [{ nom: "Logement A", loyer: "1 500", vides: [] }, { nom: "Logement B", loyer: "1 500", vides: [5, 6] }],
      an: { 101000: -45500, 164000: -246500, 165000: -3000, 213000: 300000, 281300: -10000, 512000: 5000 } }
  };
  var LIBELLES = { 101000: "Capital", 106100: "Réserve légale", 108000: "Compte de l'exploitant", 110000: "Report à nouveau", 120000: "Résultat de l'exercice", 131000: "Subvention d'investissement", 164000: "Emprunt", 165000: "Dépôts des locataires", 213000: "Immeuble", 215400: "Matériel", 281300: "Amortissement de l'immeuble", 281540: "Amortissement du matériel",
    370000: "Stock de marchandises", 401000: "Fournisseurs", 411000: "Clients", 421000: "Personnel, salaires à payer", 444000: "Impôt sur les bénéfices", 445660: "TVA déductible", 445710: "TVA collectée", 445510: "TVA à payer", 455000: "Associés, comptes courants", 457000: "Dividendes à payer", 512000: "Banque", 603700: "Variation des stocks", 661000: "Intérêts d'emprunt", 681100: "Dotations aux amortissements", 695000: "Impôt sur les bénéfices", 747000: "Quote-part de subvention d'investissement" };
  function fabrique(f) {
    var E = EXEMPLES[f], ouverture = Object.assign({}, E.an), noms = Object.assign({}, LIBELLES), exercices = [], arr = function (x) { return Math.round(x * 100) / 100; };
    noms[E.ventes[0]] = E.ventes[1]; (E.ch || []).concat(E.direct).forEach(function (c) { noms[c[0]] = c[1]; });
    // Tiers : [code, nom, part du compte]. Chacun garde son propre solde d'une année à l'autre.
    var somme = (E.ch || []).reduce(function (t, c) { return t + c[2][0]; }, 0);
    var tiers = { 411000: (E.clients || []).map(function (c, k) { return ["C0" + (k + 1), c[0], c[1]]; }), 401000: (E.ch || []).map(function (c, k) { return ["F0" + (k + 1), "FOURNISSEUR FICTIF " + (k + 1), c[2][0] / somme]; }) };
    var partage = function (compte, total) { var reste = total, l = tiers[compte]; return l.map(function (t, k) { var p = k < l.length - 1 ? arr(total * t[2]) : arr(reste); reste = arr(reste - p); return [compte, p, t]; }); };
    [2024, 2025, 2026].forEach(function (an, i) {
      var ops = [], s = {}, parTiers = {}, n = 0, tva = E.tva ? 0.2 : 0, collectee = 0, deductible = 0;
      // op(journal, mois, libellé, [[compte, montant, tiers]…])
      var op = function (j, mois, lib, l) { l = l.filter(function (x) { return arr(x[1]); }); if (!l.length) return; ops.push([j, mois, lib, l, ++n]); l.forEach(function (x) { s[x[0]] = arr((s[x[0]] || 0) + x[1]); if (x[2]) parTiers[x[2][0]] = arr((parTiers[x[2][0]] || 0) + x[1]); }); };
      op("AN", 1, "À-nouveaux", [].concat.apply([], Object.keys(ouverture).map(function (c) { return tiers[c] ? partage(c, ouverture[c]) : [[c, ouverture[c]]]; })));
      // Le résultat de l'année passée rejoint les réserves, ou le compte de l'exploitant.
      if (s[120000]) op("OD", 6, "Affectation du résultat", [["120000", -s[120000]], [E.exploitant ? "101000" : "110000", s[120000]]]);
      var total = E.ventes[2][i], poids = [0.07, 0.07, 0.08, 0.08, 0.08, 0.08, 0.07, 0.05, 0.09, 0.11, 0.11], vides = E.logements && i === 2 ? [5, 6] : [], fait = 0;
      for (var m = 1; m <= 12; m++) {
        var v = E.logements ? (vides.indexOf(m) === -1 ? 3000 : 1500) : m < 12 ? arr(total * poids[m - 1]) : arr(total - fait); fait = arr(fait + v);
        if (!E.clients) { op("BQ", m, E.ventes[1], [["512000", v], [E.ventes[0], -v]]); continue; }
        var donne = 0;
        E.clients.forEach(function (c, k) { var p = k < E.clients.length - 1 ? arr(v * c[1]) : arr(v - donne), t = arr(p * tva); donne = arr(donne + p); collectee += t; op("VE", m, "Facture " + c[0], [["411000", arr(p + t), ["C0" + (k + 1), c[0]]], [E.ventes[0], -p], ["445710", -t]]); });
      }
      (E.ch || []).forEach(function (c, k) { for (var q = 0; q < 4; q++) { var p = arr(c[2][i] / 4), t = arr(p * tva); deductible += t; op("AC", q * 3 + 2, c[1], [[c[0], p], ["445660", t], ["401000", -arr(p + t), ["F0" + (k + 1), "FOURNISSEUR FICTIF " + (k + 1)]]]); } });
      E.direct.forEach(function (c) { var paie = /^641/.test(c[0]); for (var q = 0; q < 4; q++) { op("BQ", q * 3 + 3, c[1], [[c[0], c[2][i] / 4], [paie ? "421000" : "512000", -c[2][i] / 4, paie ? ["S01", "Cécile MARCHAL"] : null]]); if (paie) op("BQ", q * 3 + 3, "Virement des salaires", [["421000", c[2][i] / 4, ["S01", "Cécile MARCHAL"]], ["512000", -c[2][i] / 4]]); } });
      if (E.stock) op("OD", 12, "Variation des stocks", [["370000", E.stock[i] - s[370000]], ["603700", s[370000] - E.stock[i]]]);
      if (E.achat[i]) { op("BQ", 4, "Achat d'une machine", [["215400", E.achat[i]], ["445660", E.achat[i] * tva], ["512000", -E.achat[i] * (1 + tva)]]); deductible += E.achat[i] * tva; }
      op("OD", 12, "Amortissement de l'année", [["681100", E.dot[i]], [E.immeuble ? "281300" : "281540", -E.dot[i]]]);
      if (E.q747) op("OD", 12, "Quote-part de subvention", [["131000", E.q747[i]], ["747000", -E.q747[i]]]);
      op("BQ", 4, "Emprunt reçu", [["512000", E.emprunt[i]], ["164000", -E.emprunt[i]]]);
      op("BQ", 10, "Échéances de l'emprunt", [["164000", E.rembourse[i]], ["661000", E.interets[i]], ["512000", -E.rembourse[i] - E.interets[i]]]);
      op("BQ", 7, E.exploitant ? "Retraits personnels" : "Versement aux associés", [[E.exploitant ? "108000" : "110000", E.verse[i]], ["512000", -E.verse[i]]]);
      if (E.is) {
        if (s[444000]) op("BQ", 5, "Solde de l'impôt", [["444000", -s[444000]], ["512000", s[444000]]]);
        var base = -Object.keys(s).reduce(function (t, c) { return /^[67]/.test(c) ? t + s[c] : t; }, 0), is = Math.round(Math.min(base, 42500) * 0.15 + Math.max(0, base - 42500) * 0.25);
        op("OD", 12, "Impôt sur les bénéfices", [["695000", is], ["444000", -is]]); op("BQ", 9, "Acomptes d'impôt", [["444000", Math.round(is * 0.56 / 100) * 100], ["512000", -Math.round(is * 0.56 / 100) * 100]]);
      }
      if (E.clos) {
        [["411000", E.clos.clients[i], "Règlement "], ["401000", -E.clos.fournisseurs[i], "Règlement à "]].forEach(function (q) {
          partage(q[0], q[1]).forEach(function (x) { var p = arr(parTiers[x[2][0]] - x[1]); op("BQ", 11, q[2] + x[2][1], [["512000", p], [q[0], -p, x[2]]]); });
        });
        collectee = arr(-s[445710]); deductible = arr(s[445660]);
        op("OD", 12, "Déclaration de TVA", [["445710", collectee], ["445660", -deductible], ["445510", deductible - collectee]]);
        var paye = arr(-s[445510] - (collectee - deductible) / 12); op("BQ", 12, "TVA payée", [["445510", paye], ["512000", -paye]]);
      }
      if (E.exploitant && s[108000]) { var suivant = s[108000]; }
      var T = ["JournalCode|JournalLib|EcritureNum|EcritureDate|CompteNum|CompteLib|CompAuxNum|CompAuxLib|PieceRef|PieceDate|EcritureLib|Debit|Credit|EcritureLet|DateLet|ValidDate|Montantdevise|Idevise".split("|").join("\t")], J = { AN: "À-nouveaux", VE: "Ventes", AC: "Achats", BQ: "Banque", OD: "Opérations diverses" };
      ops.forEach(function (o) { var d = an + ("0" + o[1]).slice(-2) + (o[0] === "AN" ? "01" : o[1] === 12 && o[0] === "OD" ? "31" : "15"); o[3].forEach(function (x) { var t = x[2] || ["", ""], e = function (z) { return z.toFixed(2).replace(".", ","); }; T.push([o[0], J[o[0]], o[4], d, x[0], noms[x[0]], t[0], t[1], String(o[4]), d, o[2], e(Math.max(0, x[1])), e(Math.max(0, -x[1])), "", "", d, "", ""].join("\t")); }); });
      exercices.unshift({ lignes: F.lire(T.join("\r\n"), "900000001FEC" + an + "1231.txt").lignes, debut: an + "0101", fin: an + "1231", nom: E.nom, siren: "900000001" });
      // Ouverture de l'année suivante : soldes de bilan, résultat au 120 ; les retraits rejoignent le capital de l'exploitant.
      var r = 0; ouverture = {};
      Object.keys(s).forEach(function (c) { if (/^[67]/.test(c)) r = arr(r + s[c]); else if (s[c]) ouverture[c] = s[c]; });
      ouverture[120000] = r;
      if (suivant) { ouverture[101000] = arr(ouverture[101000] + suivant); delete ouverture[108000]; suivant = 0; }
    });
    return { exemple: f, cle: "", siren: "900000001", nom: E.nom, fin: 20261231, exercices: exercices };
  }
  function chargeExemple(f) {
    var E = EXEMPLES[f]; jeu = fabrique(f); autre = null;
    try { proposition = window.MoteurPresentation ? window.MoteurPresentation.propose(jeu.exercices) : null; } catch (e) { proposition = null; }
    etat = neuf(); etat.confirme = true; etat.source = sourceDe(jeu);
    etat.associes = copie(E.associes || []); etat.logements = copie(E.logements || []);
    CHAMPS.forEach(function (id) { poseChamp(id, DEPART[id]); });
    poseChamp("format", f); poseChamp("tenue", E.tenue); poseChamp("dossier", E.nom); poseChamp("forme", E.forme); poseChamp("cotisations", E.cotisations || ""); poseChamp("declare", E.declare || "");
    if ($("exempleChoix").value !== f) poseChamp("exempleChoix", f);
    // Exemple fictif : les décisions proposées sont cochées d'office ; jamais pour une vraie comptabilité.
    peintSaisiesSci(); calcule();
    if (complet) { etat.reco = (complet.propositions || []).slice(0, MAX_RECO).map(carteProposee); calcule(); }
  }

  // ---------- Évènements et dossier ----------
  CHAMPS.forEach(function (id) { $(id).addEventListener("input", planifie); $(id).addEventListener("change", planifie); });
  // Les choix segmentés sont des boutons posés par commun.js : un clic de l'utilisateur vaut confirmation du format.
  var groupeFormat = $("format").nextElementSibling;
  if (groupeFormat) groupeFormat.addEventListener("click", function (e) { if (e.isTrusted && e.target.closest("button")) { etat.confirme = true; calcule(); } });
  $("confirmer").addEventListener("click", function () { etat.confirme = true; saisi(); calcule(); $("presenter").focus({ preventScroll: true }); });
  $("exempleChoix").addEventListener("change", function () { if (jeu && jeu.exemple && jeu.exemple !== $("exempleChoix").value) chargeExemple($("exempleChoix").value); });
  M.etatDossier({
    lit: function () { var e = copie(etat); Object.keys(e.pourquoi).forEach(function (k) { delete e.pourquoi[k].ouvert; if (!e.pourquoi[k].texte.trim()) delete e.pourquoi[k]; }); e.reco.forEach(function (r) { delete r.saisie; }); return e; },
    ecrit: function (e) {
      var v = copie(e || {}); etat = neuf();
      Object.keys(etat).forEach(function (k) { if (v[k] !== undefined && v[k] !== null) etat[k] = v[k]; });
      etat.reco = etat.reco.slice(0, 2 * MAX_RECO);   // trois montrées au plus ; celles du catalogue peuvent attendre l'accès
      // Le dossier ne contient pas la comptabilité : l'exemple se refait, une vraie se reprend dans le menu.
      var s = etat.source;
      autre = null;
      if (s && s.exemple && EXEMPLES[s.exemple]) { jeu = fabrique(s.exemple); }
      else if (lue && lue.cle === cleCompta() && memeSociete(s, lue)) jeu = lue;
      else { jeu = null; if (lue && lue.cle === cleCompta() && s) autre = lue; }
      try { proposition = jeu && window.MoteurPresentation ? window.MoteurPresentation.propose(jeu.exercices) : null; } catch (x) { proposition = null; }
      peintSaisiesSci(); calcule(); peintEncart();
    }
  });
  document.addEventListener("mini-outils-reinitialise", function () { chargeExemple("GENERAL"); setTimeout(peintEncart, 0); });
  document.addEventListener("mini-outils-vide", function () { jeu = null; autre = null; etat = neuf(); proposition = null; CHAMPS.forEach(function (id) { poseChamp(id, DEPART[id]); }); peintSaisiesSci(); calcule(); peintEncart(); });

  installeReco();
  chargeExemple("GENERAL");
  M.suitComptabilite(suitMenu);
})();
