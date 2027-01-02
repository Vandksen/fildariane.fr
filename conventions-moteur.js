// Moteur des Conventions réglementées (conventions-reglementees.html) : opérations passées avec les dirigeants, les associés
// et leurs sociétés, relevées dans un FEC, puis triées par questions. Montants en centimes, hors taxe.
// Le moteur ne déclare jamais seul une opération libre ou hors procédure : il manque toujours une réponse. Hors champ d'office :
// seulement l'associé dont la part saisie ne dépasse pas le seuil de la SAS.
// Règles : « Les conventions réglementées et courantes », CNCC, février 2014 (pages citées). ÉTUDE ANTÉRIEURE à l'ordonnance du
// 31 juillet 2014 et à la loi PACTE : textes en vigueur à contrôler (TEXTES_A_VERIFIER). Toutes les règles de forme sont dans FORMES.
// Ne touche pas à la page : sert au navigateur (window.MoteurConventions) et à scripts/controle-conventions.js.
(function (racine) {
  "use strict";
  var node = typeof module !== "undefined" && module.exports;
  var F = node ? require("./fec-moteur.js") : racine.MoteurFec, S = node ? require("./recherche-moteur.js") : racine.MoteurRecherche;

  // seuil : part des droits de vote au-delà de laquelle un associé non dirigeant est visé (SAS) ; 0 : tout associé (SARL).
  // interdits : personnes physiques à qui l'avance est interdite ; rapport : rapport spécial, ou mention au registre.
  var FORMES = {
    sarl: { nom: "SARL", article: "L. 223-19", seuil: 0, interdits: "associes", rapport: true, organe: "la gérance", titre: "DE LA GÉRANCE", titres: "parts" },
    sarlu: { nom: "SARLU", article: "L. 223-19", seuil: 0, interdits: "associes", rapport: false, organe: "la gérance", titres: "parts" },
    sas: { nom: "SAS", article: "L. 227-10", seuil: 10, interdits: "dirigeants", rapport: true, organe: "le Président", titre: "DU PRÉSIDENT", titres: "actions" },
    sasu: { nom: "SASU", article: "L. 227-10", seuil: 10, interdits: "dirigeants", rapport: false, organe: "le Président", titres: "actions" },
    sci: { nom: "SCI", article: "", seuil: 0, interdits: "", rapport: false, organe: "la gérance", titres: "parts" },
    sc: { nom: "Société civile", article: "", seuil: 0, interdits: "", rapport: false, organe: "la gérance", titres: "parts" }
  };
  var TEXTES_A_VERIFIER = ["Code de commerce, art. L. 223-19 à L. 223-21 et R. 223-17 (SARL)", "Code de commerce, art. L. 227-10 à L. 227-12 (SAS)", "Code de commerce, art. L. 612-5 (personnes morales de droit privé ayant une activité économique, dont certaines SCI)"];

  var NATURES = {
    cc: "Compte courant", loyer: "Loyers", prestation: "Prestations et honoraires", personnel: "Mise à disposition de personnel", redevance: "Redevances",
    bien: "Achat d'un bien", cession: "Vente d'un bien", abandon: "Abandon de créance ou subvention", remuneration: "Rémunération", frais: "Remboursement de frais", interets: "Intérêts",
    achat: "Achats et charges", vente: "Ventes", pret: "Prêt gratuit d'un bien", caution: "Caution", avenir: "Contrat à effet futur", autre: "Autre opération"
  };
  // L'ordre compte : la première règle qui convient donne la nature.
  var REGLES = [
    [/^(613|614|752|7083)/, "loyer"], [/^(621|7084)/, "personnel"], [/^(651|751)/, "redevance"],
    [/^(604|611|622|706|708)/, "prestation"], [/^(641|644)/, "remuneration"], [/^625/, "frais"], [/^(661|76)/, "interets"],
    [/^(657|675|757|775)/, "cession"], [/^2(?![89])/, "bien"], [/^(60|61|62)/, "achat"], [/^70/, "vente"], [/^[67]/, "autre"]
  ];
  // Comptes relevés même quand aucune personne de la liste n'est citée. Une ligne par compte, jamais par fournisseur.
  var SENSIBLES = /^(613|614|621|622[1268]|651|751|752|757|775|6615|455|451)/;
  function natureDe(compte, libelle) {
    if (/^[67]/.test(compte) && /\b(abandon|retour a meilleure fortune|subvention)/.test(S.simple(libelle)) && !/^(74|777|747)/.test(compte)) return "abandon";
    for (var i = 0; i < REGLES.length; i++) if (REGLES[i][0].test(compte)) return REGLES[i][1];
    return "";
  }
  // Ligne qui porte le montant de l'opération : charge, produit ou immobilisation. Ni amortissement, ni charges sociales, ni impôt.
  function porteMontant(l) { return /^[267]/.test(l.compte) && !/^(28|29|63|645|646|647|648|68|69|71|72|78)/.test(l.compte); }
  function estCourant(c) { return /^(451|455|467)/.test(c); }
  function valeur(l) { return /^7/.test(l.compte) ? l.credit - l.debit : l.debit - l.credit; }

  // ---------- Personnes ----------
  // { id, nom, type: physique | societe, dirigeant, associe, part (en %, ou null), lien (id de la personne qui détient, dirige ou est proche), variantes }
  function variantes(p) {
    var l = [p.nom].concat(String(p.variantes || "").split(/[,;\n]/)).map(function (t) { return t.trim(); }).filter(function (t) { return S.simple(t).replace(/[^a-z0-9]/g, "").length > 1; });
    var mots = String(p.nom || "").trim().split(/\s+/);
    if (p.type !== "societe" && mots.length === 2) { l.push(mots[1] + " " + mots[0]); l.push(mots[1] + " " + mots[0].charAt(0)); l.push(mots[0].charAt(0) + " " + mots[1]); }
    if (p.type === "societe") { var nu = String(p.nom || "").replace(/^\s*(SASU?|SARL|EURL|SA|SNC|SCI|SC|SELARL|GIE)\s+|\s+(SASU?|SARL|EURL|SA|SNC|SCI|SELARL)\s*$/gi, "").trim(); if (nu.length > 3) l.push(nu); }
    return l.filter(function (t, i) { return l.indexOf(t) === i; });
  }
  // Nom de famille seul : il désigne parfois plusieurs personnes de la liste. L'écriture est alors relevée, à attribuer.
  function famille(p) { var m = String(p.nom || "").trim().split(/\s+/); return p.type !== "societe" && m.length > 1 ? m.slice(1).join(" ") : ""; }
  // Personnes citées dans un texte : [{ id, force }], la variante la plus longue d'abord. force 0 : nom de famille seul.
  function citees(texte, personnes) {
    var r = [];
    personnes.forEach(function (p) {
      var f = 0, nom = "";
      variantes(p).forEach(function (v) { var n = v.replace(/[^A-Za-zÀ-ÿ0-9]/g, "").length; if (n > f && S.trouveEntier(texte, v)) { f = n; nom = S.motsEntiers(v); } });
      if (f) r.push({ id: p.id, force: f, nom: nom });
      else if (famille(p) && S.trouveEntier(texte, famille(p))) r.push({ id: p.id, force: 0 });
    });
    r.sort(function (a, b) { return b.force - a.force; });
    if (!r.length) return { id: "", sur: false, ids: [] };
    // Plusieurs personnes citées : à attribuer, sauf si un nom est compris dans l'autre (« MARCHAL » dans « MARCHAL CONSEIL »).
    var tete = r.filter(function (x, i) { return !i || x.force === r[0].force || x.force > 0 && r[0].nom.indexOf(x.nom) === -1; });
    return { id: tete.length === 1 ? tete[0].id : "", sur: tete.length === 1 && tete[0].force > 0, ids: tete.map(function (x) { return x.id; }) };
  }
  // La personne est-elle visée ? "o", "n", ou "" quand l'outil ne peut pas le dire. Une société ou un proche suit la personne à qui il est lié.
  function visee(p, personnes, forme, vus) {
    var f = FORMES[forme] || FORMES.sarl;
    if (!p) return "";
    vus = vus || {};
    if (vus[p.id]) return "";
    vus[p.id] = true;
    if (p.dirigeant) return "o";
    if (p.associe && !f.seuil) return "o";
    if (p.associe && p.part != null && p.part > f.seuil) return "o";
    if (p.lien) { var q = personnes.filter(function (x) { return x.id === p.lien; })[0], v = visee(q, personnes, forme, vus); if (v === "o" || !p.associe) return v === "n" ? "" : v; }
    return p.associe && p.part != null ? "n" : "";
  }

  // ---------- Relevé ----------
  function dans(l, ex) { return !ex || F.rang(l.date) >= F.rang(ex.debut) && F.rang(l.date) <= F.rang(ex.fin); }
  // Une opération par personne et par nature, avec ses lignes. Renvoie { ops: { cle: op }, … } pour un exercice.
  function groupe(fec, ex, personnes) {
    var toutes = F.sansCloture(fec.lignes), par = {}, ordre = [], ops = {}, soldes = {};
    toutes.forEach(function (l) {
      if (estCourant(l.compte) && (F.estAN(l) || dans(l, ex))) {
        var k = l.compte + "\u0001" + l.aux, c = soldes[k] = soldes[k] || { compte: l.compte, aux: l.aux, nom: l.auxLib || l.compteLib || "", ouverture: 0, apports: 0, retraits: 0, interets: 0, jours: {}, lignes: [] };
        if (F.estAN(l)) c.ouverture += l.credit - l.debit;
        else { c.lignes.push(l); c.apports += l.credit; c.retraits += l.debit; var r = F.rang(l.date); c.jours[r] = (c.jours[r] || 0) + l.credit - l.debit; }
      }
      if (F.estAN(l) || !dans(l, ex)) return;
      var e = F.cleEcriture(l) + "\u0001" + (l.num ? "" : l.piece);
      if (!par[e]) { par[e] = []; ordre.push(e); }
      par[e].push(l);
    });
    var op = function (personne, nature, compte, ids) {
      var k = (personne || "?" + compte + (ids && ids.length ? "~" + ids.slice().sort().join("~") : "")) + "|" + nature;
      return ops[k] = ops[k] || { cle: k, personne: personne || "", nature: nature, comptes: [], montant: 0, lignes: [], tiers: [], candidats: [], incertaines: 0 };
    };
    var pose = function (o, l, m) {
      o.montant += m;
      o.lignes.push({ date: l.date, journal: l.journal, piece: l.piece, libelle: l.libelle, compte: l.compte, montant: m, ligne: l.ligne });
      if (o.comptes.indexOf(l.compte) === -1) o.comptes.push(l.compte);
    };
    ordre.forEach(function (k) {
      var ls = par[k], texteDe = function (l) { return S.motsEntiers([l.libelle, l.aux, l.auxLib, /^[4]/.test(l.compte) ? l.compteLib : ""].join("\n")); };
      // Tiers de l'écriture : avec un seul, toute l'écriture est la sienne ; avec plusieurs (paie, OD), chaque ligne répond de son propre texte.
      var tiers = {}, montants = ls.filter(porteMontant);
      ls.forEach(function (l) { if (/^(40|41|42|45|46)/.test(l.compte)) tiers[l.compte + "|" + l.aux] = l; });
      var nt = Object.keys(tiers), cite = nt.length <= 1 ? citees(ls.map(texteDe).join("\n"), personnes) : null;
      var nomTiers = nt.length === 1 ? tiers[nt[0]].auxLib || tiers[nt[0]].compteLib || "" : "";
      montants.forEach(function (l) {
        var memes = cite ? [] : ls.filter(function (x) { return l.piece && x.piece === l.piece && /^(40|41|42|45|46)/.test(x.compte); }), seul = memes.length && memes.every(function (x) { return x.compte === memes[0].compte && x.aux === memes[0].aux; });
        var c = cite || citees(texteDe(l) + (seul ? "\n" + texteDe(memes[0]) : ""), personnes), n = natureDe(l.compte, l.libelle + " " + l.compteLib), m = valeur(l), o;
        if (!n) return;
        // Intérêts d'un compte courant : rattachés à ce compte, pas comptés deux fois.
        if (n === "interets") { var cc = ls.filter(function (x) { return /^(451|455)/.test(x.compte); }); if (cc.length) { cc.forEach(function (x) { soldes[x.compte + "\u0001" + x.aux].interets += (x.credit - x.debit); }); return; } }
        if (c.ids.length) {
          o = op(c.id, n, l.compte, c.ids);
          if (!c.sur) { o.incertaines++; c.ids.forEach(function (i) { if (o.candidats.indexOf(i) === -1) o.candidats.push(i); }); }
        } else if (SENSIBLES.test(l.compte) || n === "abandon") {
          o = op("", n, l.compte);
          var t = (nomTiers || l.libelle).trim();
          if (t && o.tiers.indexOf(t) === -1) o.tiers.push(t);
        } else return;
        pose(o, l, m);
      });
    });
    // Comptes courants : une opération par titulaire, même sans intérêts.
    Object.keys(soldes).forEach(function (k) {
      var c = soldes[k];
      if (!c.ouverture && !c.lignes.length) return;
      var t = citees(S.motsEntiers(c.nom + "\n" + c.aux), personnes);
      if (!t.ids.length && /^(451|455)/.test(c.compte)) { var tout = citees(S.motsEntiers(c.lignes.map(function (l) { return l.libelle; }).join("\n")), personnes); if (tout.id) t = { id: tout.id, sur: false, ids: tout.ids }; }
      if (!t.ids.length && /^467/.test(c.compte)) return;
      var o = op(t.id, "cc", c.compte, t.ids), cours = c.ouverture, mini = Math.min(0, c.ouverture);
      Object.keys(c.jours).map(Number).sort(function (a, b) { return a - b; }).forEach(function (j) { cours += c.jours[j]; mini = Math.min(mini, cours); });
      var x = o.courant = o.courant || { ouverture: 0, apports: 0, retraits: 0, interets: 0, cloture: 0, mini: 0 };
      x.ouverture += c.ouverture; x.apports += c.apports - c.interets; x.retraits += c.retraits; x.interets += c.interets; x.cloture += c.ouverture + c.apports - c.retraits; x.mini = Math.min(x.mini, mini);
      o.montant = x.interets;
      c.lignes.forEach(function (l) { o.lignes.push({ date: l.date, journal: l.journal, piece: l.piece, libelle: l.libelle, compte: l.compte, montant: l.credit - l.debit, ligne: l.ligne }); });
      if (o.comptes.indexOf(c.compte) === -1) o.comptes.push(c.compte);
      if (!t.ids.length && c.nom && o.tiers.indexOf(c.nom) === -1) o.tiers.push(c.nom);
      if (t.ids.length && !t.sur) { o.incertaines += c.lignes.length || 1; t.ids.forEach(function (i) { if (o.candidats.indexOf(i) === -1) o.candidats.push(i); }); }
    });
    return ops;
  }
  function rythme(lignes) {
    var m = {};
    lignes.forEach(function (l) { m[l.date.a * 100 + l.date.m] = true; });
    var n = Object.keys(m).length;
    return n >= 11 ? "chaque mois" : n === 4 && lignes.length === 4 ? "chaque trimestre" : "";
  }
  // Total de chaque mois : [[« MM/AAAA », montant]], pour montrer le calcul d'un montant sans garder toutes ses écritures.
  function parMois(lignes) {
    var m = {};
    lignes.forEach(function (l) { var k = l.date.a * 100 + l.date.m; m[k] = (m[k] || 0) + l.montant; });
    return Object.keys(m).sort(function (a, b) { return a - b; }).map(function (k) { return [("0" + k % 100).slice(-2) + "/" + Math.floor(k / 100), m[k]]; });
  }
  // fN : FEC de l'exercice, fP : celui d'avant (facultatif), ex : { debut, fin }.
  function releve(fN, fP, ex, personnes) {
    var n = groupe(fN, ex, personnes), p = fP ? groupe(fP, null, personnes) : null, l = [];
    Object.keys(n).forEach(function (k) {
      var o = n[k], a = p && p[k];
      if (o.nature !== "cc" && !o.montant && !o.lignes.some(function (x) { return x.montant; })) return;
      o.lignes.sort(function (x, y) { return F.rang(x.date) - F.rang(y.date) || x.ligne - y.ligne; });
      o.comptes.sort(); o.nb = o.lignes.length; o.rythme = o.nature === "cc" ? "" : rythme(o.lignes);
      o.avant = p ? a ? a.montant : 0 : null;
      o.avantMois = a ? parMois(a.lignes) : []; o.courantAvant = a && a.courant || null;
      o.suivi = !p ? "" : o.nature === "cc" ? o.courant.ouverture || a ? "poursuivie" : "nouvelle" : !a ? "nouvelle" : a.montant === o.montant ? "poursuivie" : "modifiee";
      l.push(o);
    });
    if (p) Object.keys(p).forEach(function (k) {
      var a = p[k];
      if (n[k] || !a.personne || a.nature === "cc" || !a.montant || /^(bien|cession)$/.test(a.nature)) return;
      l.push({ cle: k, personne: a.personne, nature: a.nature, comptes: a.comptes.sort(), montant: 0, lignes: [], tiers: [], candidats: [], incertaines: 0, nb: 0, rythme: "", avant: a.montant, avantMois: parMois(a.lignes), courantAvant: null, suivi: "terminee" });
    });
    var rang = Object.keys(NATURES);
    return l.sort(function (a, b) { return !a.personne - !b.personne || rang.indexOf(a.nature) - rang.indexOf(b.nature) || Math.abs(b.montant) - Math.abs(a.montant) || (a.cle < b.cle ? -1 : 1); });
  }
  // Écritures qui contiennent tous les mots demandés, comme dans le Navigateur ; entier : mots entiers.
  function cherche(fecs, demande, entier) {
    var mots = S.motsDe(demande), l = [];
    if (!mots.length) return l;
    fecs.filter(Boolean).forEach(function (f) { f.lignes.forEach(function (x) { var t = S.texteLigne(x); if (entier) t = S.motsEntiers(t); if (mots.every(function (m) { return entier ? S.trouveEntier(t, m) : S.trouve(t, m); })) l.push(x); }); });
    return l;
  }

  // ---------- Tri ----------
  // Réponses : "o", "n", "x" (je ne sais pas) ou "" (sans réponse). Les questions s'arrêtent à la première réponse qui classe.
  var QUESTIONS = [
    { t: "La personne est-elle visée par la procédure ?", fin: "n", vers: "champ" },
    { t: "Est-ce un prêt, un découvert ou une caution au profit d'une personne physique ?", fin: "o", vers: "interdite", ref: "p. 35" },
    { t: "Est-ce une rémunération de mandat fixée par les associés ?", fin: "o", vers: "hors", ref: "p. 9 et 15" },
    { t: "La société fait-elle habituellement ce type d'opération ?", a: "La répétition est un indice, pas une preuve. Un bail commercial ou un achat important ne sont en principe pas habituels.", fin: "n", vers: "reglementee", ref: "p. 10 et 11" },
    { t: "Un tiers aurait-il obtenu les mêmes conditions ?", a: "Comparez le prix, les délais, les garanties et la durée. Un délai de paiement plus long suffit à répondre non.", fin: "", vers: "", ref: "p. 11 et 12" }
  ];
  // Ce que la comptabilité ne montre pas : une réponse « oui » demande une convention de cette nature.
  var OUBLIS = [
    { t: "Un local, un véhicule ou un bien est-il prêté gratuitement ?", nature: "pret" },
    { t: "La société s'est-elle portée caution, ou une caution est-elle rémunérée ?", nature: "caution" },
    { t: "Un compte courant est-il sans intérêts, ou une renonciation aux intérêts a-t-elle été consentie ?", nature: "cc" },
    { t: "Une convention signée cette année prendra-t-elle effet plus tard ?", nature: "avenir" }
  ];
  var CLASSES = { reglementee: "Réglementée", trancher: "À trancher", interdite: "Interdite", libre: "Libre", hors: "Hors procédure", champ: "Hors champ" };
  function aide(i, forme) {
    var f = FORMES[forme] || FORMES.sarl;
    if (i === 0) return f.seuil ? "En " + f.nom + " : le dirigeant, l'associé à plus de " + f.seuil + " % des droits de vote et la société qui le contrôle, directement ou par personne interposée (p. 43)." : f.article ? "En " + f.nom + " : le gérant et tout associé, directement ou par personne interposée (p. 34)." : "Dirigeant, associé, ou leur société.";
    if (i === 1) return f.interdits === "associes" ? "Interdit au gérant et à l'associé, à leur conjoint, à leurs ascendants et descendants (p. 35)." : f.interdits === "dirigeants" ? "Interdit au dirigeant personne physique." : "À examiner avec les statuts.";
    if (i === 2) return f.seuil ? "La décision des associés ou les statuts suffisent." : "La décision des associés suffit.";
    return QUESTIONS[i].a;
  }
  function classe(r) {
    for (var i = 0; i < 5; i++) {
      var v = r[i];
      if (v !== "o" && v !== "n") return "trancher";
      if (i === 4) return v === "o" ? "libre" : "reglementee";
      if (v === QUESTIONS[i].fin) return QUESTIONS[i].vers;
    }
  }
  function posees(r) { var i = 0; while (i < 4 && r[i] && r[i] !== "x" && r[i] !== QUESTIONS[i].fin) i++; return i + 1; }
  // Réponses proposées, toujours modifiables. Ce qui mènerait à « libre » ou « hors procédure » reste sans réponse.
  function propose(o, personnes, forme) {
    var f = FORMES[forme] || FORMES.sarl, p = personnes.filter(function (x) { return x.id === o.personne; })[0], r = ["", "", "", "", ""];
    r[0] = o.incertaines && !p ? "" : visee(p, personnes, forme);
    if (r[0] !== "o") return r;
    if (o.nature === "cc" && o.courant && o.courant.mini < 0 && p.type !== "societe") { r[1] = f.interdits === "associes" || f.interdits === "dirigeants" && p.dirigeant ? "o" : ""; return r; }
    if (o.nature === "caution") return r;
    r[1] = "n";
    if (o.nature === "remuneration") return r;
    r[2] = "n";
    if (/^(cc|loyer|bien|cession|abandon|pret)$/.test(o.nature)) r[3] = "n";
    else if (/^(vente|achat)$/.test(o.nature)) r[3] = "o";
    return r;
  }

  // ---------- Textes ----------
  function eur(c) { var a = Math.abs(c), e = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+$)/g, " "); return (c < 0 ? "-" : "") + e + (a % 100 ? "," + ("0" + a % 100).slice(-2) : "") + " euros"; }
  function nomEntier(p) { return !p ? "[[personne à préciser]]" : p.type === "societe" ? (/^SCI?\s/i.test(p.nom) ? "la " : /^GIE\s/i.test(p.nom) ? "le " : "la société ") + String(p.nom).toUpperCase() : (p.civ ? p.civ + " " : "") + p.nom; }
  function qualite(p, personnes, forme) {
    if (!p) return "";
    var f = FORMES[forme] || FORMES.sarl, fem = p.civ === "Madame", l = [];
    if (p.dirigeant) l.push(f.seuil ? fem ? "présidente" : "président" : fem ? "gérante" : "gérant");
    if (p.associe) l.push(fem ? "associée" : "associé");
    if (l.length) return l.join(" et ");
    var q = personnes.filter(function (x) { return x.id === p.lien; })[0];
    return q ? p.type === "societe" ? "liée à " + nomEntier(q) : "proche de " + nomEntier(q) : "";
  }
  // Phrase du rapport. precision : conditions saisies (prix, durée, taux, garanties).
  function phrase(o, personnes, forme, precision) {
    var p = personnes.filter(function (x) { return x.id === o.personne; })[0], q = qualite(p, personnes, forme), qui = nomEntier(p) + (q ? ", " + q : ""), t;
    var produit = o.comptes.length && o.comptes.every(function (c) { return /^7/.test(c); }), somme = eur(Math.abs(o.montant)) + (o.nature === "remuneration" ? "" : " hors taxes"), accord = /^(vente|prestation|redevance|personnel)$/.test(o.nature) ? "es" : "s";
    if (o.nature === "cc") {
      var c = o.courant || { cloture: 0, interets: 0 };
      t = "Compte courant de " + qui + (c.cloture ? " : solde de " + eur(Math.abs(c.cloture)) + (c.cloture < 0 ? " débiteur" : "") + " à la clôture, " : " : soldé à la clôture, ") + (c.interets > 0 ? eur(c.interets) + " d'intérêts sur l'exercice" : "sans intérêts");
    } else if (o.manuelle) t = NATURES[o.nature] + (o.nature === "caution" ? " concernant " : " avec ") + qui + (o.montant ? ", pour " + somme : "");
    else if (o.nature === "bien") t = "Achat d'un bien à " + qui + (o.nb === 1 ? ", le " + F.dateFr(o.lignes[0].date) : "") + ", pour " + somme;
    else if (o.nature === "cession") t = "Vente d'un bien à " + qui + ", pour " + somme;
    else if (o.nature === "abandon") t = "Abandon de créance ou subvention avec " + qui + ", pour " + somme;
    else t = NATURES[o.nature] + (produit ? " facturé" + accord + " à " : o.nature === "remuneration" ? " de " : " facturé" + accord + " par ") + qui + " : " + somme + " sur l'exercice" + (o.rythme ? ", " + o.rythme : "");
    if (precision) t += ". " + precision.trim().replace(/\.$/, "");
    return t + (o.suivi === "nouvelle" ? ". Convention nouvelle." : o.suivi ? ". Convention antérieure, poursuivie." : ".");
  }
  // Conclusion du dossier. d : { personnes, ops, reponses: { cle: [..] }, textes, motifs, oubli: [4 réponses], forme, cac }
  function conclut(d) {
    var f = FORMES[d.forme] || FORMES.sarl, r = { lignes: [], nb: {}, alertes: [], bloque: [] };
    Object.keys(CLASSES).forEach(function (k) { r.nb[k] = 0; });
    d.ops.forEach(function (o) {
      var rep = d.reponses[o.cle] || propose(o, d.personnes, d.forme), k = classe(rep), sansMotif = (k === "libre" || k === "hors") && !(d.motifs[o.cle] || "").trim();
      r.nb[k]++;
      r.lignes.push({ op: o, reponses: rep, classe: k, sansMotif: sansMotif, decide: !!d.reponses[o.cle], texte: d.textes[o.cle] || phrase(o, d.personnes, d.forme, "") });
    });
    r.reglementees = r.lignes.filter(function (x) { return x.classe === "reglementee"; });
    var motifs = r.lignes.filter(function (x) { return x.sansMotif; }).length, anonymes = r.reglementees.filter(function (x) { return !x.op.personne; }).length, oublis = [0, 1, 2, 3].filter(function (i) { return d.oubli[i] !== "o" && d.oubli[i] !== "n"; }).length;
    var attendues = OUBLIS.filter(function (q, i) { return d.oubli[i] === "o" && !d.ops.some(function (o) { return o.nature === q.nature; }); }).length;
    var n = function (k, un, des) { if (k) r.bloque.push(k + " " + (k > 1 ? des : un)); };
    if (!d.personnes.length) r.bloque.push("aucune personne à rechercher");
    if (!d.lu && !r.reglementees.length) r.bloque.push("aucune comptabilité lue");
    else if (!d.lu) r.alertes.push({ t: "Aucune comptabilité lue : seules les conventions saisies à la main sont reprises." });
    n(r.nb.trancher, "opération à trancher", "opérations à trancher");
    n(motifs, "motif à écrire", "motifs à écrire");
    n(anonymes, "convention sans personne désignée", "conventions sans personne désignée");
    n(oublis, "question sans réponse sur ce que la comptabilité ne montre pas", "questions sans réponse sur ce que la comptabilité ne montre pas");
    n(attendues, "convention signalée à décrire", "conventions signalées à décrire");
    r.complet = !r.bloque.length;
    if (r.nb.interdite) r.alertes.push({ grave: true, t: (r.nb.interdite > 1 ? r.nb.interdite + " opérations paraissent interdites" : "Une opération paraît interdite") + " : à régulariser. Une approbation ne la rend pas valable." });
    if (!f.article) r.alertes.push({ t: "Société civile : aucun rapport n'est rédigé. L'article L. 612-5 du Code de commerce peut s'appliquer si elle a une activité économique : à vérifier." });
    if (d.cac) r.alertes.push({ t: "Société avec commissaire aux comptes : le rapport spécial lui revient. L'outil fournit seulement la liste." });
    if ((d.forme === "sarl" || d.forme === "sarlu") && !d.cac && r.reglementees.some(function (x) { var p = d.personnes.filter(function (y) { return y.id === x.op.personne; })[0]; if (p && !p.dirigeant && !p.associe && p.lien) p = d.personnes.filter(function (y) { return y.id === p.lien; })[0]; return p && p.dirigeant && !p.associe && /^(nouvelle|)$/.test(x.op.suivi); }))
      r.alertes.push({ grave: true, t: "Convention conclue par un gérant non associé, sans commissaire aux comptes : l'approbation de l'assemblée doit être préalable (p. 34)." });
    var assoc = d.personnes.filter(function (p) { return p.associe; });
    if ((d.forme === "sarl" || d.forme === "sas") && assoc.length === 1) r.alertes.push({ t: "Un seul associé est saisi : complétez la liste, ou choisissez " + (d.forme === "sarl" ? "SARLU" : "SASU") + " s'il est unique." });
    r.sortie = !f.article || d.cac ? "liste" : f.rapport ? "rapport" : "registre";
    // Vote : l'intéressé ne vote pas sur sa convention (SARL, p. 34). En SAS, les statuts fixent la règle.
    r.votes = {};
    if (r.sortie === "rapport" && !f.seuil) r.reglementees.forEach(function (x) { var p = d.personnes.filter(function (y) { return y.id === x.op.personne; })[0], q = p && !p.associe && p.lien ? d.personnes.filter(function (y) { return y.id === p.lien; })[0] : p; if (q && q.associe) (r.votes[q.id] = r.votes[q.id] || []).push(x.op); });
    return r;
  }
  // Blocs du document : mêmes types que les modèles du Juridique annuel. Une donnée manquante reste entre crochets.
  function document_(d, r) {
    var f = FORMES[d.forme] || FORMES.sarl, b = [], manque = function (v, t) { return v || "[[" + t + "]]"; }, s = String(manque(d.societe, "dénomination")).toUpperCase(), clos = manque(d.cloture, "date de clôture"), liste = function () {
      [["Comptes courants", true], ["Autres conventions", false]].forEach(function (g) {
        var l = r.reglementees.filter(function (x) { return (x.op.nature === "cc") === g[1]; });
        if (l.length) { b.push({ t: "h3", texte: g[0] }); b.push({ t: "liste", lignes: l.map(function (x) { return x.texte; }) }); }
      });
    };
    b.push({ t: "entete", lignes: [s, { sarl: "Société à responsabilité limitée", sarlu: "Société à responsabilité limitée à associé unique", sas: "Société par actions simplifiée", sasu: "Société par actions simplifiée unipersonnelle", sci: "Société civile immobilière", sc: "Société civile" }[d.forme]].concat(d.capital ? ["au capital de " + d.capital + " euros"] : []) });
    if (r.sortie === "rapport") {
      b.push({ t: "h2", texte: "RAPPORT SPÉCIAL " + f.titre + " À L'ASSEMBLÉE GÉNÉRALE DU " + String(manque(d.dateAG, "date de l'assemblée")).toUpperCase() });
      b.push({ t: "p", texte: "Exercice clos le " + clos + "." });
      b.push({ t: "p", texte: f.seuil
        ? "En application de l'article L. 227-10 du Code de commerce, nous vous présentons un rapport sur les conventions intervenues directement ou par personne interposée entre la société et son Président, l'un de ses dirigeants, l'un de ses associés disposant d'une fraction des droits de vote supérieure à 10 % ou, s'il s'agit d'une société associée, la société la contrôlant au sens de l'article L. 233-3 du Code de commerce."
        : "En application de l'article L. 223-19 du Code de commerce, nous vous présentons un rapport sur les conventions intervenues directement ou par personne interposée entre la société et l'un de ses gérants, l'un de ses associés ou d'autres sociétés dans lesquelles le gérant ou un associé exercerait une fonction d'administration ou de direction, ou dont il serait associé indéfiniment responsable." });
    } else {
      b.push({ t: "h2", texte: r.sortie === "registre" ? "MENTION AU REGISTRE DES DÉCISIONS" : "LISTE DES CONVENTIONS RELEVÉES" });
      b.push({ t: "p", texte: "Exercice clos le " + clos + "." });
    }
    if (r.reglementees.length) {
      b.push({ t: "p", texte: r.sortie === "registre" ? "Les conventions suivantes, visées à l'article " + f.article + " du Code de commerce, sont intervenues ou se sont poursuivies au cours de l'exercice :" : "Au titre de l'exercice écoulé sont intervenues ou se sont poursuivies les conventions suivantes :" });
      liste();
    } else if (r.complet && f.article) b.push({ t: "p", texte: "Aucune convention visée à l'article " + f.article + " du Code de commerce n'est intervenue ou ne s'est poursuivie au cours de l'exercice écoulé." });
    else if (r.complet) b.push({ t: "p", texte: "Aucune convention relevée." });
    if (!r.complet) b.push({ t: "rediger", texte: "tri inachevé (" + r.bloque.join(" ; ") + "). Ce document ne peut pas être remis en l'état." });
    if (r.complet && r.sortie !== "liste") b.push({ t: "signature", lignes: ["Fait le [[date]]", (f.seuil ? "Le Président" : "La gérance")] });
    return b;
  }
  function message(d, r) {
    var l = [], liste = r.lignes.filter(function (x) { return x.classe === "trancher" || x.classe === "reglementee" && x.op.nature !== "cc"; }), nom = function (o) { var p = d.personnes.filter(function (y) { return y.id === o.personne; })[0]; return p ? nomEntier(p) : "compte " + o.comptes.join(", ") + (o.tiers.length ? " (" + o.tiers.slice(0, 4).join(", ") + (o.tiers.length > 4 ? "…" : "") + ")" : ""); };
    if (!liste.length) return "";
    l.push("Bonjour,", "", "Pour préparer l'approbation des comptes clos le " + (d.cloture || "[date]") + ", nous vérifions les conventions passées entre la société et ses dirigeants, ses associés ou leurs sociétés.", "", "Merci de nous transmettre :");
    liste.forEach(function (x, i) { l.push((i + 1) + ". " + NATURES[x.op.nature] + ", " + nom(x.op) + (x.op.montant ? ", " + eur(Math.abs(x.op.montant)) + " hors taxes" : "") + " : " + (x.classe === "trancher" ? x.op.personne ? "le contrat, et les conditions accordées à un tiers pour la même opération." : "ce bénéficiaire a-t-il un lien avec un dirigeant ou un associé ?" : "une copie du contrat.")); });
    l.push("", "Merci aussi de nous signaler tout bien prêté gratuitement, toute caution et tout contrat signé avec ces personnes.", "", "Bien cordialement,");
    return l.join("\n");
  }

  // ---------- Exemple fictif ----------
  function exemple() {
    var P = [
      { id: "a", civ: "Madame", nom: "Claire MARCHAL", type: "physique", dirigeant: true, associe: true, part: 60, lien: "", variantes: "" },
      { id: "b", civ: "Monsieur", nom: "Paul MARCHAL", type: "physique", dirigeant: false, associe: true, part: 40, lien: "", variantes: "" },
      { id: "c", civ: "", nom: "SCI LES TILLEULS", type: "societe", dirigeant: false, associe: false, part: null, lien: "a", variantes: "SCI TILLEULS" },
      { id: "d", civ: "", nom: "MARCHAL CONSEIL", type: "societe", dirigeant: false, associe: false, part: null, lien: "b", variantes: "" }];
    var T = "JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise";
    var fabrique = function (an, n) {
      var l = [T], num = 0, e = function (j, mmjj, lib, piece, cs) { num++; cs.forEach(function (c) { l.push([j, j, num, an + mmjj, c[0], c[1], c[4] || "", c[5] || "", piece, an + mmjj, lib, c[2] || 0, c[3] || 0, "", "", an + mmjj, "", ""].join("\t")); }); }, deux = function (k) { return ("0" + k).slice(-2); };
      e("AN", "0101", "A nouveau", "", [["512000", "Banque", 42500], ["455100", "C/C Claire MARCHAL", 0, 18500], ["455200", "C/C Paul MARCHAL", 0, 2000], ["101000", "Capital", 0, 22000]]);
      for (var m = 1; m <= 12; m++) {
        var j = deux(m), loyer = n ? 1500 : 1450;
        e("ACH", j + "02", "SCI TILLEULS LOYER " + j, "A-" + j + "1", [["613200", "Locations immobilières", loyer], ["445660", "TVA déductible", loyer * .2], ["401000", "Fournisseurs", 0, loyer * 1.2, "FTIL", "SCI LES TILLEULS"]]);
        e("BQ", j + "05", "VIR SCI TILLEULS", "B-" + j + "1", [["401000", "Fournisseurs", loyer * 1.2, 0, "FTIL", "SCI LES TILLEULS"], ["512000", "Banque", 0, loyer * 1.2]]);
        e("ACH", j + "10", "LOCATION SCANNER", "A-" + j + "2", [["613500", "Locations mobilières", 300], ["445660", "TVA déductible", 60], ["401000", "Fournisseurs", 0, 360, "FLOC", "LOCAMED"]]);
        e("OD", j + "28", "GERANCE MARCHAL CLAIRE", "P-" + j, [["644000", "Rémunération du gérant", 3000], ["421000", "Personnel, rémunérations dues", 0, 3000]]);
        e("VE", j + "30", "VENTES DU MOIS", "V-" + j, [["707000", "Ventes de marchandises", 0, 14000], ["445710", "TVA collectée", 0, 2800], ["411000", "Clients divers", 16800]]);
      }
      if (n) {
        ["0331", "0630", "0930", "1231"].forEach(function (d, i) { e("ACH", d, "MARCHAL CONSEIL PRESTATION T" + (i + 1), "A-C" + (i + 1), [["622600", "Honoraires", 2400], ["445660", "TVA déductible", 480], ["401000", "Fournisseurs", 0, 2880, "FMAR", "MARCHAL CONSEIL"]]); });
        e("OD", "0314", "ACHAT VEHICULE CLAIRE MARCHAL", "A-0131", [["218200", "Matériel de transport", 14500], ["467000", "Débiteurs et créditeurs divers", 0, 14500]]);
        e("BQ", "0415", "APPORT CLAIRE MARCHAL", "B-A", [["512000", "Banque", 5000], ["455100", "C/C Claire MARCHAL", 0, 5000]]);
        e("BQ", "0620", "REMBOURSEMENT C/C PAUL MARCHAL", "B-R", [["455200", "C/C Paul MARCHAL", 2000], ["512000", "Banque", 0, 2000]]);
        e("BQ", "0910", "REMBOURSEMENT C/C CLAIRE MARCHAL", "B-S", [["455100", "C/C Claire MARCHAL", 3200], ["512000", "Banque", 0, 3200]]);
        e("OD", "1231", "INTERETS C/C CLAIRE MARCHAL", "OD-I", [["661500", "Intérêts des comptes courants", 412.3], ["455100", "C/C Claire MARCHAL", 0, 412.3]]);
        e("VE", "0512", "PAUL MARCHAL MONTURE", "V-P1", [["707000", "Ventes de marchandises", 0, 400], ["445710", "TVA collectée", 0, 80], ["411000", "Clients divers", 480]]);
        e("VE", "1118", "PAUL MARCHAL VERRES", "V-P2", [["707000", "Ventes de marchandises", 0, 240], ["445710", "TVA collectée", 0, 48], ["411000", "Clients divers", 288]]);
      }
      var f = F.lire(l.join("\n"), "812345678FEC" + an + "1231.txt");
      return f;
    };
    return { societe: "OPTIQUE DES TILLEULS", siren: "812345678", forme: "sarl", personnes: P, n: fabrique(2025, true), p: fabrique(2024, false), ex: { debut: { a: 2025, m: 1, j: 1 }, fin: { a: 2025, m: 12, j: 31 } } };
  }

  var api = { FORMES: FORMES, NATURES: NATURES, CLASSES: CLASSES, QUESTIONS: QUESTIONS, OUBLIS: OUBLIS, TEXTES_A_VERIFIER: TEXTES_A_VERIFIER, variantes: variantes, famille: famille, citees: citees, visee: visee, natureDe: natureDe, porteMontant: porteMontant, valeur: valeur, parMois: parMois, releve: releve, cherche: cherche,
              aide: aide, classe: classe, posees: posees, propose: propose, eur: eur, nomEntier: nomEntier, qualite: qualite, phrase: phrase, conclut: conclut, document: document_, message: message, exemple: exemple };
  if (node) module.exports = api;
  else racine.MoteurConventions = api;
})(typeof window !== "undefined" ? window : this);
