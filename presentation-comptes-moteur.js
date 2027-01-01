// Moteur de « Présentation des comptes » : d'un à trois exercices lus par fec-moteur.js, il fait les montants et les textes des écrans.
// Quatre formats : GENERAL (société), BIC et BNC (exploitant), SCI. Montants en centimes. Un montant inconnu vaut null, jamais 0.
// La banque vient de tresorerie-moteur.js, le résultat foncier de tableau-2072-moteur.js.
(function (racine) {
  "use strict";
  var NODE = typeof module !== "undefined" && module.exports;
  var F = NODE ? require("./fec-moteur.js") : racine.MoteurFec, T = NODE ? require("./tresorerie-moteur.js") : racine.MoteurTresorerie;
  function moteur2072() { return NODE ? require("./tableau-2072-moteur.js") : racine.Moteur2072; }

  // ---------- 10. Écriture des montants et des textes ----------
  var MOIS = "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split(" ");
  var NOMBRES = "zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf vingt vingt-et-un vingt-deux vingt-trois vingt-quatre".split(" ");
  var A_FIXER = "Date à fixer pendant ce rendez-vous";
  function milliers(n) { return String(n).replace(/\B(?=(\d{3})+$)/g, " "); }
  function euro(c) { return Math.round(Math.abs(c) / 100); }
  function f(c) { return milliers(euro(c)) + " €"; }
  function exact(c) { var a = Math.abs(c); return milliers(Math.floor(a / 100)) + "," + ("0" + a % 100).slice(-2) + " €"; }
  function moins(c, ecrit) { return (c < 0 ? "− " : "") + (ecrit || f)(c); }
  function plus(c) { return (c < 0 ? "− " : "+ ") + f(c); }
  function nombre(n) { return NOMBRES[n] || String(n); }
  function maj(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function min(t) { return /^[A-ZÉÈÊÀÔÎÇ][A-ZÉÈÊÀÔÎÇ]/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1); }
  function liste(l) { return l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " et " + l[l.length - 1]; }
  function typo(t) { return String(t || "").replace(/'/g, "’"); }
  function virgule(n) { return String(n).replace(".", ","); }
  function nul(x) { return x === null || x === undefined; }
  // Une opération écrite en phrase. Les euros arrondis qui ne tombent pas juste passent au centime.
  function operation(de, pas, a) {
    var perte = de < 0 && a < 0, s = Math.round(de / 100) + pas.reduce(function (t, p) { return t + Math.round(p[1] / 100); }, 0), e = s === Math.round(a / 100) && !pas.some(function (p) { return Math.abs(p[1]) < 50; }) ? f : exact;
    if (!pas.length) return perte ? f(a) + " de manque" : moins(a);
    var t = perte ? e(de) + " de manque" : moins(de, e);
    pas.forEach(function (p) { t += (p[1] < 0 === perte ? " + " : " − ") + e(p[1]) + " " + p[0]; });
    return t + " = " + (perte ? e(a) : moins(a, e));
  }

  // ---------- 20. Dates et durées ----------
  function rang(d) { return !d ? 0 : typeof d === "object" ? F.rang(d) : +String(d).replace(/\D/g, "").slice(0, 8) || 0; }
  function jour(r) { return new Date(Date.UTC(Math.floor(r / 10000), Math.floor(r / 100) % 100 - 1, r % 100)); }
  function suivant(r) { var d = new Date(jour(r).getTime() + 864e5); return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(); }
  function dureeMois(a, b) { return Math.max(1, Math.round((jour(b) - jour(a) + 864e5) / 864e5 / 30.4375)); }
  function moisCivils(a, b) { return (Math.floor(b / 10000) - Math.floor(a / 10000)) * 12 + Math.floor(b / 100) % 100 - Math.floor(a / 100) % 100 + 1; }   // mois du calendrier touchés par l'exercice
  function jourMois(r) { return (r % 100 === 1 ? "1er" : r % 100) + " " + MOIS[Math.floor(r / 100) % 100 - 1]; }
  // Mois qui suit la clôture de « k » mois : { texte: "mai 2027", rang: 202705 }.
  function apres(fin, k) { var n = Math.floor(fin / 10000) * 12 + Math.floor(fin / 100) % 100 - 1 + k, a = Math.floor(n / 12), m = n % 12; return { texte: MOIS[m] + " " + a, rang: a * 100 + m + 1 }; }
  function rangDate(t) {
    t = String(t || ""); var m;
    if (/^chaque (semaine|mois)/i.test(t)) return 0;
    if (m = t.match(/(20\d\d)-(\d\d)/)) return +m[1] * 100 + +m[2];
    if (m = t.match(/\d\d?\/(\d\d?)\/(20\d\d)/)) return +m[2] * 100 + +m[1];
    m = t.toLowerCase().match(/([a-zéû]+) (20\d\d)/); var k = m ? MOIS.indexOf(m[1]) : -1;
    return k < 0 ? 999999 : +m[2] * 100 + k + 1;
  }

  // ---------- 30. Comptes de charges et de produits vers les lignes du SIG ----------
  // La racine la plus longue l'emporte. Montant signé : produit +, charge −.
  // 675, 775 et 777, ancien plan, restent en exceptionnel, comme ils ont été comptabilisés.
  var LIGNES = { vm: "707 7097", am: "607 6087 6097", vsm: "6037", pv: "70", ps: "71", pi: "72", aa: "60", vsa: "603", st: "604 605 6084 6085 6094 6095", ans: "606 6086 6096", ace: "61 62", se: "74",
    ir: "631 633", ai: "63", sal: "64", cs: "645 646 647", rep: "781 78", ap: "75 747", tc: "79", dot: "681 68", ac: "65", com: "755 655", pf: "76 786 796", cf: "66 686", pe: "77 787 797", ce: "67 687", part: "691", is: "69" };
  var RACINES = [];
  Object.keys(LIGNES).forEach(function (k) { LIGNES[k].split(" ").forEach(function (r) { RACINES.push([r, k]); }); });
  RACINES.sort(function (a, b) { return b[0].length - a[0].length; });
  // Comptes du plan, avant et depuis 2025. Un compte général (64, 640000) est admis ; 693, 730 ou 799 ne le sont pas.
  var CONNUS = /^(60[1-9]|61[1-9]|62[1-9]|63[135678]|64[1-9]|65[1-8]|66[1-8]|67[124568]|68[1679]|69[156789]|70[1-9]|71[1-5]|72[1-6]|74[0-8]|75[1-8]|76[1-8]|77[124578]|78[1679]|79[167]|(6[0-9]|7[0-2]|7[4-9])0*$)/;
  // [clé, signe ou 0 pour un solde, libellé] : ordre et libellés du SIG du cabinet.
  var SIG = [["ca", 0, "CHIFFRE D'AFFAIRES"], ["vm", "", "Ventes de marchandises"], ["am", "-", "Achats de marchandises"], ["vsm", "-", "Variation stocks de marchandises"], ["margeCom", 0, "MARGE COMMERCIALE (a)"],
    ["pv", "", "Production vendue"], ["ps", "+", "Variation production stockée"], ["pi", "+", "Production immobilisée"], ["production", 0, "PRODUCTION DE L'EXERCICE"], ["aa", "-", "Achats stockés approvisionnement"],
    ["vsa", "-", "Variation des stocks et approvisionnement"], ["st", "-", "Achats de sous-traitance directe"], ["margeProd", 0, "MARGE BRUTE PRODUCTION (b)"], ["marges", 0, "MARGES (Commerciale + Production)"],
    ["ans", "-", "Achats non stockés (c)"], ["ace", "-", "Autres charges externes (c)"], ["conso", 0, "CONSOMMATION DE L'EXERCICE EN PROVENANCE DES TIERS"], ["va", 0, "VALEUR AJOUTÉE PRODUITE (a+b-c)"],
    ["se", "+", "Subventions d'exploitation"], ["ir", "-", "Impôts, taxes sur rémunérations"], ["ai", "-", "Autres impôts et taxes"], ["sal", "-", "Salaires et traitements"], ["cs", "-", "Charges sociales"], ["ebe", 0, "EXCÉDENT BRUT D'EXPLOITATION"],
    ["rep", "+", "Reprises sur amortissements et provisions"], ["ap", "+", "Autres produits d'exploitation"], ["tc", "+", "Transfert de charges d'exploitation"], ["dot", "-", "Dotations aux amort., dépréciations et provisions"],
    ["ac", "-", "Autres charges de gestion courante"], ["rex", 0, "RÉSULTAT EXPLOITATION"], ["com", "", "Bénéfice-perte sur opérations en commun"], ["pf", "+", "Produits financiers"], ["cf", "-", "Charges financières"],
    ["rcai", 0, "RÉSULTAT COURANT AVANT IMPÔTS"], ["pe", "", "Produits exceptionnels"], ["ce", "-", "Charges exceptionnelles"], ["exc", 0, "RÉSULTAT EXCEPTIONNEL"], ["part", "-", "Participation des salariés"], ["is", "-", "Impôts sur les bénéfices"], ["res", 0, "RÉSULTAT DE L'EXERCICE"]];
  function classe67(c) { return /^[67]/.test(c); }
  function ligneSig(c, o) {
    if (!CONNUS.test(c)) return null;
    if (o.sousTraitance === "marge" && /^611/.test(c)) return "st";
    if (o.q747 === "ebe" && /^7[47]7/.test(c)) return "se";
    var r = RACINES.filter(function (x) { return c.indexOf(x[0]) === 0; })[0];
    return r ? r[1] : null;
  }
  function soldes(bal, o) {
    var l = {}, s, net = 0, hors = [], doute = [], g = bal.filter(function (b) { return classe67(b.compte); }), a = function (re) { return g.some(function (b) { return re.test(b.compte) && b.solde; }); };
    Object.keys(LIGNES).forEach(function (k) { l[k] = 0; });
    var negoce = a(/^(707|607|6037)/), production = a(/^(70[1-68]|60[12]|603[12])/);
    g.forEach(function (b) {
      net -= b.solde;
      var k = ligneSig(b.compte, o); if (!k) { hors.push(b); return; }
      // Comptes généraux 603, 608, 609, 709 : en marchandises si le dossier n'a que du négoce, signalés s'il a les deux activités.
      if (/^(6030*|6080*|609[08]?0*|709[08]?0*)$/.test(b.compte) && b.solde && negoce) { if (!production) k = { vsa: "vsm", aa: "am", pv: "vm" }[k] || k; else doute.push(b.compte); }
      l[k] -= b.solde;
    });
    s = { ca: l.vm + l.pv, margeCom: l.vm + l.am + l.vsm, production: l.pv + l.ps + l.pi };
    s.margeProd = s.production + l.aa + l.vsa + l.st; s.marges = s.margeCom + s.margeProd; s.conso = l.ans + l.ace; s.va = s.marges + s.conso;
    s.ebe = s.va + l.se + l.ir + l.ai + l.sal + l.cs; s.rex = s.ebe + l.rep + l.ap + l.tc + l.dot + l.ac; s.rcai = s.rex + l.com + l.pf + l.cf; s.exc = l.pe + l.ce; s.res = s.rcai + s.exc + l.part + l.is;
    return { l: l, s: s, net: net, hors: hors, doute: doute };
  }
  function produit(bal, re) { return bal.reduce(function (t, b) { return re.test(b.compte) ? t - b.solde : t; }, 0); }
  function charge(bal, re) { return -produit(bal, re) || 0; }
  // Argent dégagé par l'activité (capacité d'autofinancement), par deux voies.
  var CESSIONS = /^(757|657|7671|6671|775|675)/, QUOTE_PART = /^7[47]7/;
  function caf(bal, g) {
    var hors = produit(bal, CESSIONS) + produit(bal, QUOTE_PART), qpEbe = g.qpEbe || 0;
    return { soustractive: g.net - produit(bal, /^[67]8/) - hors,
             additive: g.s.ebe - qpEbe + g.l.ap + g.l.tc + g.l.ac + g.l.com + g.l.pf + g.l.cf + g.l.pe + g.l.ce + g.l.part + g.l.is - produit(bal, /^[67]8[67]/) - produit(bal, CESSIONS) - (produit(bal, QUOTE_PART) - qpEbe) };
  }

  // ---------- 40. Bilan, impôt, tiers ----------
  function famille(c) {
    var k = /^2[89]/.test(c) ? c.charAt(2) : c.charAt(1), d = /^2[89]/.test(c) ? c.charAt(3) : c.charAt(2);
    return k === "0" ? "incorporel" : k === "6" || k === "7" ? "financier" : k === "1" && /[1-4]/.test(d) ? "immeuble" : "materiel";
  }
  // « prive » : le compte de l'exploitant ou des associés (45) fait partie de ce qui leur revient.
  function bilan(lignes, net, prive) {
    var p = {}, b = { immobilise: 0, circulant: 0, cp: net, provisions: 0, dettes: 0, divers: 0 };
    var d = { immeuble: 0, materiel: 0, incorporel: 0, financier: 0, stocks: 0, clients: 0, impotARecuperer: 0, recevoir: 0, placements: 0, banque: 0, emprunts: 0, depots: 0, fournisseurs: 0, fiscalSocial: 0, associes: 0, autres: 0, depreciationClients: 0, capital: 0, reserveLegale: 0, libres: 0, report: 0, avancesDebit: 0, decouvert: 0 };
    lignes.forEach(function (l) { if (/^[1-5]/.test(l.compte)) { var k = l.compte + "|" + (l.compte[0] === "4" ? l.aux || l.auxLib || "" : ""); p[k] = (p[k] || 0) + l.debit - l.credit; } });
    Object.keys(p).forEach(function (k) {
      var v = p[k], c = k.split("|")[0]; if (!v) return;
      if (/^(269|279)/.test(c)) { b.dettes -= v; d.autres -= v; }
      else if (/^2/.test(c)) { b.immobilise += v; d[famille(c)] += v; }
      else if (/^(109|169|481|476)/.test(c)) { b.divers += v; d.recevoir += v; }
      else if (/^477/.test(c)) { b.divers += v; d.autres -= v; }
      else if (/^1[0-4]/.test(c) || prive && /^45/.test(c)) {
        b.cp -= v; if (/^101/.test(c)) d.capital -= v; if (/^1061/.test(c)) d.reserveLegale -= v; if (/^(11|12|1068)/.test(c)) d.libres -= v; if (/^1[12]/.test(c)) d.report -= v;
      }
      else if (/^15/.test(c)) b.provisions -= v;
      else if (/^1/.test(c)) { b.dettes -= v; d[/^165/.test(c) ? "depots" : "emprunts"] -= v; }
      else {
        var actif = /^(3|49|59)/.test(c) || v > 0; if (actif) b.circulant += v; else b.dettes -= v;
        if (/^3/.test(c)) d.stocks += v;
        else if (/^5/.test(c)) { d[/^5[09]/.test(c) ? "placements" : "banque"] += v; if (!actif) d.decouvert += v; }
        else if (/^491/.test(c)) { d.clients += v; d.depreciationClients -= v; }
        else if (/^49/.test(c)) d.recevoir += v;
        else if (actif) { if (/^45/.test(c)) d.avancesDebit += v; d[/^41/.test(c) ? "clients" : /^444/.test(c) ? "impotARecuperer" : "recevoir"] += v; }
        else d[/^40/.test(c) ? "fournisseurs" : /^4[234]/.test(c) ? "fiscalSocial" : /^45[1-6]/.test(c) ? "associes" : "autres"] -= v;
      }
    });
    b.detail = d; b.ecart = b.immobilise + b.circulant + b.divers - b.cp - b.provisions - b.dettes;
    return b;
  }
  function som(l, re, g) { return l.reduce(function (t, x) { return re.test(x.compte) ? t + (g ? g(x) : x.debit - x.credit) : t; }, 0); }
  // Payé et reste à payer ne sont donnés que si tout passe par le 444 (ou la banque), sans autre mouvement.
  // Les versements soldent d'abord l'impôt de l'exercice précédent ; s'ils n'y suffisent pas, rien n'est attribué.
  function impot(lignes, connu) {
    var an = lignes.filter(F.estAN), mv = lignes.filter(function (l) { return !F.estAN(l); }), ouv = connu ? -som(an, /^444/) : null, solde = -som(lignes, /^444/), par = {}, net = 0, prouve = connu;
    mv.forEach(function (l) { var k = F.cleEcriture(l); (par[k] = par[k] || []).push(l); });
    Object.keys(par).forEach(function (k) {
      var e = par[k], c = som(e, /^69(?!1)/), q = som(e, /^444/), b = -som(e, /^5/), charge = e.some(function (l) { return /^69(?!1)/.test(l.compte); });
      if (charge) { if (c !== -q + b) prouve = false; net += b; } else if (q) { if (b) net += q; else prouve = false; }
    });
    var r = { charge: som(mv, /^69(?!1)/), soldeOuverture: ouv, verseDansLAnnee: som(mv, /^444/, function (x) { return x.debit; }), verseSurCetExercice: null, resteAPayer: null, aRecuperer: null, resteAvant: 0, prouve: false };
    if (!connu) return r;
    if (ouv > 0 && net < ouv) { r.resteAvant = net ? 0 : ouv; if (net) prouve = false; ouv = 0; }
    var paye = net - ouv; r.ecart = solde - (r.soldeOuverture + r.charge - net);
    if (!prouve || paye < 0) { r.resteAvant = 0; return r; }
    r.prouve = true; r.verseSurCetExercice = paye; r.resteAPayer = Math.max(0, r.charge - paye); r.aRecuperer = Math.max(0, paye - r.charge);
    return r;
  }
  // Part de chaque tiers, hors taxes : les écritures où un seul compte auxiliaire fait face aux comptes cherchés. Le reste n'est à personne.
  var COLLECTIF = /divers|comptoir$|comptants?\b|passage|caisse|particuliers/i;
  function tiers(lignes, compte, gestion, sens) {
    var par = {}, t = {}, r = { total: 0, rattache: 0, plus: 0, moins: 0, classement: [] };
    lignes.forEach(function (l) { if (!F.estAN(l)) { var k = F.cleEcriture(l); (par[k] = par[k] || []).push(l); } });
    Object.keys(par).forEach(function (k) {
      var m = sens * som(par[k], gestion), a = {}, cles; if (!m) return; r.total += m;
      par[k].forEach(function (l) { if (compte.test(l.compte) && (l.auxLib || l.aux)) a[l.aux || l.auxLib] = l.auxLib || l.aux; });
      cles = Object.keys(a);
      if (cles.length === 1) { var x = t[cles[0]] = t[cles[0]] || { cle: cles[0], nom: a[cles[0]], montant: 0 }; x.montant += m; r.rattache += m; }
      else r[m > 0 ? "plus" : "moins"] += Math.abs(m);
    });
    r.classement = Object.keys(t).map(function (k) { return t[k]; }).sort(function (x, y) { return y.montant - x.montant; });
    // Le premier n'est retenu que si rien de non rattaché ne peut changer le rang.
    var l = r.classement.filter(function (x) { return !COLLECTIF.test(x.nom); });
    r.premier = l.length && l[0].montant > 0 && l[0].montant - r.moins > (l[1] ? l[1].montant : 0) + r.plus ? l[0] : null;
    return r;
  }

  // ---------- 50. Frais généraux, par famille ----------
  // Une famille d'un seul compte prend le libellé du fichier si les tiers peuvent être nommés : il peut porter un nom.
  var FRAIS = [[/^60614/, "Carburant"], [/^6061/, "Énergie et eau"], [/^6063/, "Petit équipement"], [/^6064/, "Fournitures de bureau"], [/^606|^6[01]9/, "Autres fournitures"], [/^611/, "Sous-traitance"], [/^612/, "Crédit-bail"],
    [/^6135/, "Locations de matériel"], [/^613/, "Loyer"], [/^614/, "Charges locatives"], [/^615/, "Entretien et réparations"], [/^616/, "Assurances"], [/^61[78]/, "Études et documentation"], [/^621/, "Personnel extérieur"],
    [/^622/, "Honoraires"], [/^623/, "Publicité"], [/^624/, "Transports"], [/^625/, "Déplacements et réceptions"], [/^626/, "Téléphone, internet et courrier"], [/^627/, "Frais bancaires"], [/^628/, "Cotisations et divers"], [/^60/, "Achats"]];
  var FRAIS_SCI = [[/^615/, "Travaux"], [/^622/, "Gestion"], [/^616/, "Assurance"], [/^614/, "Copropriété"]];
  function propre(t) { t = String(t || "").trim(); return t && t === t.toUpperCase() ? maj(t.toLowerCase()) : t; }
  function frais(bal, o, sci, tout) {
    var g = {};
    bal.forEach(function (b) {
      if (!b.solde || !classe67(b.compte) || (tout ? ["am", "vsm", "aa", "vsa", "st", "ans", "ace"] : ["ans", "ace"]).indexOf(ligneSig(b.compte, o)) < 0) return;
      // Les honoraires reversés à des confrères sont une famille à part.
      var x = sci ? FRAIS_SCI.filter(function (y) { return y[0].test(b.compte); })[0] : null, nom = sci ? x && x[1] : /r[ée]trocession/i.test(b.libelle) ? "Rétrocessions d'honoraires" : (x = FRAIS.filter(function (y) { return y[0].test(b.compte); })[0]) && x[1];
      if (!nom) nom = "Autres frais";
      var k = g[nom] = g[nom] || { nom: nom, montant: 0, libelles: {} }; k.montant += b.solde; k.libelles[propre(b.libelle)] = true;
    });
    return Object.keys(g).map(function (k) {
      var l = Object.keys(g[k].libelles); if (o.nommerTiers === true && !sci && l.length === 1 && l[0] && !/^compte\b/i.test(l[0])) g[k].nom = l[0];
      return { cle: k, nom: typo(g[k].nom), montant: g[k].montant };
    }).map(function (x, i, t) { return t.some(function (y, j) { return j !== i && y.nom === x.nom; }) ? { cle: x.cle, nom: typo(x.cle), montant: x.montant } : x; }).sort(function (a, b) { return b.montant - a.montant; });
  }

  // ---------- 60. Entre ce qui reste après l'équipe et le résultat avant impôt ----------
  // [nom, comptes, nature, famille pour les phrases]. Le premier qui convient l'emporte.
  var ELEMENTS = [["Provisions pour garantie et risques", /^(6815|7815)/, "courant", "risques"], ["Dépréciations de l'actif circulant", /^(6817|7817)/, "courant", "risques"], ["Vente d'un bien", CESSIONS, "cession", "cession"],
    ["Quote-part de subvention d'investissement", QUOTE_PART, "courant", "divers"], ["Remboursements de charges", /^791/, "courant", "divers"], ["Créances perdues", /^654/, "creance", "pertes"], ["Intérêts d'emprunt", /^661/, "courant", "interets"],
    ["Indemnité d'assurance", /^7587/, "exceptionnel", "indemnite"], ["Pénalités et autres éléments exceptionnels", /^([67]7|[67]87)/, "exceptionnel", "exceptionnel"], ["Autres produits et frais financiers", /^([67]6|[67]86|796)/, "courant", "divers"],
    ["Participation des salariés", /^691/, "courant", "divers"], ["Autres produits et charges", /^/, "courant", "divers"]];
  var AMORTISSEMENT = /^681(1|0*$)/, PLANCHER = 100000, PART = 0.25;
  function autres(bal, lignes, o) {
    var l = ELEMENTS.map(function (e) { return { nom: e[0], nature: e[2], famille: e[3], produits: 0, charges: 0, effet: 0, sortDuBloc: false }; });
    bal.forEach(function (b) {
      var k = classe67(b.compte) && ligneSig(b.compte, o);
      if (!k || !/^(rep|ap|tc|dot|ac|com|pf|cf|pe|ce|part)$/.test(k) || AMORTISSEMENT.test(b.compte)) return;
      var i = 0; while (!ELEMENTS[i][1].test(b.compte)) i++;
      if (b.compte[0] === "7") l[i].produits -= b.solde; else l[i].charges += b.solde;
    });
    l = l.filter(function (x) { x.effet = x.produits - x.charges; return x.produits || x.charges; });
    // Un véhicule n'est nommé que si le compte 2182 a été crédité.
    if (lignes.some(function (x) { return /^2182/.test(x.compte) && x.credit && !F.estAN(x); }) && !lignes.some(function (x) { return /^2(?!182|[89])/.test(x.compte) && x.credit && !F.estAN(x); })) l.forEach(function (x) { if (x.nature === "cession") x.nom = "Vente d'un véhicule"; });
    var seuil = Math.max(PLANCHER, Math.round(l.reduce(function (t, x) { return t + Math.abs(x.effet); }, 0) * PART)), r = { produits: 0, charges: 0, effet: 0, seuilInhabituel: seuil, elements: l, effetRestantDansLeBloc: 0 };
    l.forEach(function (x) { x.sortDuBloc = x.nature !== "courant" && Math.abs(x.effet) >= seuil; if (x.nature === "cession") { x.prix = x.produits; x.valeurComptable = x.charges; } r.produits += x.produits; r.charges += x.charges; if (!x.sortDuBloc) r.effetRestantDansLeBloc += x.effet; });
    r.effet = r.produits - r.charges;
    return r;
  }
  // Pas d'un palier au suivant : [[libellé, montant, mots de la phrase]].
  function pasAutres(a) {
    var pas = [], FAM = { risques: ["risques", "de risques"], pertes: ["factures perdues", "de factures perdues"], interets: ["intérêts", "d’intérêts"], divers: ["divers", "divers"] }, vus = {}, noms = [], mots = [];
    a.elements.forEach(function (x) {
      if (!x.sortDuBloc) { if (x.effet) vus[FAM[x.famille] ? x.famille : "divers"] = true; return; }
      pas.push(x.nature === "cession" ? [(x.effet < 0 ? "Perte" : "Gain") + " sur la " + typo(min(x.nom)), x.effet, "de " + (x.effet < 0 ? "perte" : "gain") + " sur la " + typo(min(x.nom))]
        : x.nature === "creance" ? ["Factures perdues", x.effet, "de factures perdues"] : x.famille === "indemnite" ? ["Indemnité d’assurance", x.effet, "d’indemnité d’assurance"] : ["Éléments exceptionnels", x.effet, "d’éléments exceptionnels"]);
    });
    Object.keys(FAM).forEach(function (k) { if (vus[k]) { noms.push(FAM[k][0]); mots.push(FAM[k][1]); } });
    if (a.effetRestantDansLeBloc) pas.push([maj(liste(noms)), a.effetRestantDansLeBloc, liste(mots)]);
    return pas;
  }

  // ---------- 70. Un exercice ----------
  function estExploitant(format) { return format === "BIC" || format === "BNC"; }
  function prepare(ex) {
    var l = (ex && ex.lignes || []).slice(), d = rang(ex && ex.debut), g = rang(ex && ex.fin), a = 99999999, z = 0;
    l.forEach(function (x) { var r = F.rang(x.date); a = Math.min(a, r); z = Math.max(z, r); });
    if (l.length) { if (!d) d = Math.floor(a / 100) * 100 + 1; if (!g) { var y = Math.floor(z / 10000), m = Math.floor(z / 100) % 100; g = y * 10000 + m * 100 + new Date(Date.UTC(y, m, 0)).getUTCDate(); } }
    return { lignes: l, debut: d, fin: g, nom: ex && ex.nom || "", siren: ex && ex.siren || "", hors: l.filter(function (x) { var r = F.rang(x.date); return r < d || r > g; }).length };
  }
  // Soldes de clôture, résultat compris, en écritures d'ouverture de l'exercice suivant.
  function reprise(m, debut) {
    var p = {}, d = { a: Math.floor(debut / 10000), m: Math.floor(debut / 100) % 100, j: debut % 100 }, l = [];
    var pose = function (x, v) { var k = x.compte + "|" + (x.aux || x.auxLib || ""); p[k] = p[k] || { x: x, v: 0 }; p[k].v += v; };
    m.lignes.forEach(function (x) { if (/^[1-5]/.test(x.compte)) pose(x, x.debit - x.credit); });
    pose({ compte: "120000", compteLib: "Résultat de l'exercice" }, -m.g.net);
    Object.keys(p).forEach(function (k) {
      var x = p[k].x, v = p[k].v;
      if (v) l.push({ ligne: 0, journal: "AN", journalLib: "À-nouveaux", num: "AN", date: d, compte: x.compte, compteLib: x.compteLib || "", aux: x.aux || "", auxLib: x.auxLib || "", piece: "", pieceDate: null, libelle: "À nouveau", debit: Math.max(0, v), credit: Math.max(0, -v), lettrage: "", dateLet: null, validDate: null, validTexte: "" });
    });
    return l;
  }
  // Part des produits et des charges externes écrite directement face à la banque ou à la caisse.
  function tenueDe(lignes) {
    var par = {}, tot = 0, dir = 0;
    lignes.forEach(function (l) { if (!F.estAN(l)) { var k = F.cleEcriture(l); (par[k] = par[k] || []).push(l); } });
    Object.keys(par).forEach(function (k) {
      var m = som(par[k], /^(70|6[0-2])/, function (x) { return Math.abs(x.debit - x.credit); }); tot += m;
      if (par[k].some(function (x) { return /^5[1-4]/.test(x.compte); })) dir += m;
    });
    return { part: tot ? dir / tot : null, mode: !tot ? null : dir / tot >= .8 ? "tresorerie" : dir / tot <= .2 ? "engagement" : null };
  }
  function mesure(ex, avant, o, format) {
    var m = { debut: ex.debut, fin: ex.fin, mois: dureeMois(ex.debut, ex.fin), nom: ex.nom, siren: ex.siren, alertes: [], bloquants: [] }, B = m.bloquants, exploitant = estExploitant(format), sci = format === "SCI";
    if (!ex.lignes.length) { B.push("Aucune écriture."); return m; }
    m.lignes = F.sansCloture(ex.lignes);
    if (ex.hors) m.alertes.push(ex.hors + (ex.hors > 1 ? " lignes sont datées" : " ligne est datée") + " hors de l'exercice : elles sont comptées.");
    // À-nouveaux absents : la clôture précédente les remplace quand les deux exercices se suivent.
    m.suit = !!(avant && avant.lignes && !avant.bloquants.length && suivant(avant.fin) === ex.debut);
    m.ouvert = m.lignes.some(F.estAN); m.premier = false;
    var brut = ex.lignes;
    if (!m.ouvert && m.suit && avant.ouvert) {
      var an = reprise(avant, ex.debut); m.lignes = an.concat(m.lignes); brut = an.concat(brut); m.ouvert = true;
      m.alertes.push("Pas d'à-nouveaux : l'ouverture est reprise de la clôture précédente.");
    } else if (!m.ouvert && som(m.lignes, /^101/, function (x) { return x.credit; }) && !exploitant) {
      m.ouvert = m.premier = true; m.alertes.push("Pas d'à-nouveaux, et un capital versé pendant l'exercice : il est traité comme le premier de la société.");
    }
    m.bal = F.balance(m.lignes); m.tenue = tenueDe(m.lignes);
    // Une clôture non reconnue ou des écritures déséquilibrées rendent tous les totaux faux.
    var t = T.analyse(brut, {}); if (t.refus === "sansAN") t = T.analyse(brut, { sansAN: true });
    if (t.refus) {
      if (t.refus === "melees") m.alertes.push("Banque non présentée. " + t.texte); else B.push(t.titre + ". " + t.texte);
      m.refus = t.titre;
    }
    if (F.gestionSoldee(ex.lignes) && !B.length) B.push("Clôture non reconnue : " + F.ALERTE_SOLDEE);
    // Tous les comptes de gestion soldés par une écriture vers le report ou le compte de l'exploitant : clôture, elle aussi.
    else if (!B.length && m.bal.some(function (b) { return classe67(b.compte); }) && m.bal.every(function (b) { return !classe67(b.compte) || !b.solde; })) {
      var vu = {}; m.lignes.forEach(function (l) { if (!F.estAN(l)) { var k = F.cleEcriture(l); vu[k] = vu[k] | (l.compte[0] === "6" ? 1 : l.compte[0] === "7" ? 2 : /^(1|45)/.test(l.compte) ? 4 : 0); } });
      if (Object.keys(vu).some(function (k) { return vu[k] === 7; })) B.push("Clôture non reconnue : " + F.ALERTE_SOLDEE);
    }
    var g = m.g = soldes(m.bal, o); g.qpEbe = o.q747 === "ebe" ? produit(m.bal, QUOTE_PART) : 0;
    g.hors.forEach(function (b) { B.push("Compte " + b.compte + (b.libelle ? " « " + b.libelle + " »" : "") + " inconnu du plan comptable : " + exact(b.solde) + ". Il manque dans les soldes. Corrigez le compte, puis reprenez la comptabilité."); });
    if (!g.hors.length && g.s.res !== g.net) B.push("Le total des soldes diffère du résultat de " + exact(g.s.res - g.net) + ".");
    if (g.doute.length) m.alertes.push("Comptes " + g.doute.join(", ") + " : marchandises et production existent dans ce dossier, leur partage est à vérifier.");
    var c = caf(m.bal, g); m.caf = c.soustractive;
    if (c.soustractive !== c.additive && !g.hors.length) B.push("L'argent dégagé par l'année diffère selon la voie de calcul : " + exact(c.soustractive - c.additive) + ".");
    m.b = bilan(m.lignes, g.net, exploitant || sci);
    if (m.b.ecart && !B.length) B.push("Ce que l'on possède et ce que l'on doit diffèrent de " + exact(m.b.ecart) + ".");
    m.bo = m.ouvert ? bilan(m.lignes.filter(function (l) { return F.estAN(l) && /^[1-5]/.test(l.compte); }), 0, exploitant || sci) : null;
    m.impot = impot(m.lignes, m.ouvert);
    m.clients = tiers(m.lignes, /^411/, /^70/, -1); m.fournisseurs = tiers(m.lignes, /^401/, /^60[1457]/, 1);
    if (o.nommerTiers !== true) [m.clients, m.fournisseurs].forEach(function (x) { x.anonyme = true; });
    // Ventes de chaque mois de l'exercice.
    var m0 = Math.floor(ex.debut / 10000) * 12 + Math.floor(ex.debut / 100) % 100; m.parMois = []; m.civils = moisCivils(ex.debut, ex.fin);
    for (var i = 0; i < m.civils; i++) m.parMois.push(0);
    m.lignes.forEach(function (l) { if (/^70/.test(l.compte) || sci && /^752/.test(l.compte)) { var k = Math.max(0, Math.min(m.civils - 1, l.date.a * 12 + l.date.m - m0)); m.parMois[k] += l.credit - l.debit; } });
    m.autres = autres(m.bal, m.lignes, o);
    if (!t.refus) m.flux = flux(m, t, exploitant, sci);
    if (m.flux && m.flux.ecart) B.push("Les mouvements de banque diffèrent de la variation du compte de " + exact(m.flux.ecart) + ".");
    return m;
  }
  function flux(m, base, exploitant, sci) {
    var r = T.compose(base, exploitant ? { exploitant: true } : {}), P = {}, t = r.tresorerie; r.postes.forEach(function (p) { P[p.cle] = p.montant; });
    // Créances perdues : sans paiement pour le résultat, elles reviennent aux clients ; le reste de l'écart va aux autres décalages.
    var sans = r.postes.filter(function (p) { return p.cle === "sans"; })[0], perdues = sans.lignes.reduce(function (s, l) { return s + (/^654/.test(l.c) ? l.m : 0); }, 0), reste = P.sans - (m.caf - m.g.net) - perdues;
    var x = { caf: m.caf, clients: P.clients + perdues, stocks: P.stocks, fournisseurs: P.fournisseurs, tva: P.tva, impot: P.is, social: P.social, autres: P.autres + reste, achats: P.invest, ventes: P.cessions, titres: P.titres + P.placements, depots: P.depots, recus: P.recus, rembourses: P.rembourses, associes: P.associes, aclasser: P.aclasser };
    // Subvention d'investissement reçue : comptes 13, moins ce que le 441 attend encore. Le 441 des aides d'exploitation reste avec les dettes.
    var aides = som(m.lignes, /^74/, function (l) { return Math.abs(l.debit - l.credit); }) > 0, l13 = m.lignes.some(function (l) { return /^13/.test(l.compte); });
    x.subventions = r.postes.filter(function (p) { return p.cle === "autres"; })[0].lignes.reduce(function (s, l) { return l13 && (/^4411/.test(l.c) || !aides && /^441(?!7)/.test(l.c)) ? s + l.m : s; }, 0);
    // Quote-part reprise au résultat (139 contre 747 ou 777) : aucun argent ne sort, elle n'est pas une subvention rendue.
    var parts = {}; m.lignes.forEach(function (l) { if (F.estAN(l)) return; var k = l.journal + "|" + l.num + "|" + l.date.a + "-" + l.date.m + "-" + l.date.j, q = parts[k] = parts[k] || { s: 0, p: 0 }; if (/^13/.test(l.compte)) q.s += l.debit - l.credit; else if (/^7[47]7/.test(l.compte)) q.p += l.credit - l.debit; });
    x.subventions += Object.keys(parts).reduce(function (s, k) { var q = parts[k]; return s - q.s + (q.s > 0 ? Math.max(0, Math.min(q.s, q.p)) : q.s < 0 ? Math.min(0, Math.max(q.s, q.p)) : 0); }, 0);
    x.autres -= x.subventions;
    x.decalages = x.stocks + x.fournisseurs + x.tva + x.impot + x.social + x.autres;
    x.investissements = x.achats + x.ventes + x.titres; x.emprunts = x.recus + x.rembourses;
    // Capital (10), à part des avances et des versements (45, 11, 12).
    x.capital = x.avances = x.verses = 0;
    base.flux.forEach(function (l) { if (l.p !== "associes") return; if (!exploitant && /^10[1-49]/.test(l.c)) x.capital += l.m; else if (l.m > 0) x.avances += l.m; else x.verses -= l.m; });
    var e = x.associes - x.capital - x.avances + x.verses; if (e > 0) x.avances += e; else x.verses -= e;
    // Charge portée au compte courant sans passer par la banque (intérêts, rémunération, dépense payée par l'associé) : rien n'est « avancé » en banque, la somme est laissée.
    var ecr = {}; if (!exploitant) m.lignes.forEach(function (l) { if (F.estAN(l)) return; var k = l.journal + "|" + l.num + "|" + l.date.a + "-" + l.date.m + "-" + l.date.j, q = ecr[k] = ecr[k] || { cc: 0, ch: 0, bq: false }, v = l.credit - l.debit; if (/^45(?![67])/.test(l.compte)) q.cc += v; else if (/^6/.test(l.compte)) q.ch -= v; else if (/^5[1-4]/.test(l.compte)) q.bq = true; });
    x.laisse = Object.keys(ecr).reduce(function (s, k) { var q = ecr[k]; return s + (q.bq ? 0 : Math.max(0, Math.min(q.cc, q.ch))); }, 0);
    x.apports = x.avances + Math.max(0, x.capital); x.retraits = x.verses + Math.max(0, -x.capital);
    x.variation = t.variation; x.ouverture = m.ouvert ? t.ouverture : null; x.cloture = m.ouvert ? t.cloture : null;
    x.ecart = x.caf + x.clients + x.decalages + x.investissements + x.depots + x.emprunts + x.subventions + x.associes + x.aclasser - x.variation;
    x.nomDepots = sci && !m.lignes.some(function (l) { return /^275/.test(l.compte) && !F.estAN(l); }) ? "Dépôts des locataires" : "Dépôts de garantie";
    m.alertesBanque = (r.alertes.filter(function (a) { return !/^Aucun compte client ni fournisseur/.test(a); }));
    return x;
  }
  // Les mêmes grandeurs, à plat, pour les quatre formats.
  function aPlat(m, format) {
    var l = m.g.l, s = m.g.s, x = estExploitant(format), simple = format === "BNC" || format === "SCI", loyers = format === "SCI" ? produit(m.bal, /^752/) : 0, cot = x ? charge(m.bal, /^646/) : 0;
    var p = { ventes: s.ca + loyers, production: l.ps + l.pi, achats: simple ? 0 : s.ca + l.ps + l.pi - s.marges, externes: -s.conso + (simple ? s.ca + l.ps + l.pi - s.marges : 0) };
    p.marge = p.ventes + p.production - p.achats; p.subvention = l.se; p.taxes = -(l.ir + l.ai) || 0; p.salaires = -l.sal || 0; p.chargesSociales = -l.cs - cot || 0; p.cotisationsExploitant = cot;
    p.ebe = s.ebe + loyers; p.avantCotisations = p.ebe + cot; p.amortissements = charge(m.bal, AMORTISSEMENT); p.interets = charge(m.bal, /^66/); p.impot = -l.is || 0; p.resultat = m.g.net; p.caf = m.caf;
    // Intérêts versés à la banque : 661 sauf les comptes courants (6615), moins ceux qui restent dus (1688, 5186).
    p.interetsEmprunt = charge(m.bal, /^661(?!5)/); p.interetsPayes = p.interetsEmprunt + som(m.lignes.filter(function (z) { return !F.estAN(z); }), /^(1688|5186)/);
    p.divers = p.resultat + p.impot - (p.ebe - p.amortissements - p.interets);
    return p;
  }

  // ---------- 80. Données de chaque année ----------
  function masses(b) { var d = b.detail; return { immob: b.immobilise, stocks: d.stocks, creances: d.clients + d.impotARecuperer + d.recevoir + d.placements, banque: d.banque, emprunt: d.emprunts, dettes: b.dettes - d.emprunts + b.provisions + d.decouvert, propres: b.cp }; }
  function nomme(c) { return c.classement.map(function (x, i) { return { nom: c.anonyme ? "" : x.nom, montant: x.montant }; }); }
  function annee(m, format, o, regl) {
    var p = m.plat, l = m.g.l, s = m.g.s, x = m.flux, b = m.b, d = b.detail;
    if (format !== "GENERAL") {
      var r = { ventes: p.ventes, achats: p.achats, frais: {}, externes: p.externes, taxes: p.taxes, salaires: p.salaires, chargesSociales: p.chargesSociales, cotisationsExploitant: p.cotisationsExploitant, amortissements: p.amortissements, interets: p.interets,
        retraits: x ? x.retraits : null, apports: x ? x.apports : null, capitalRembourse: x ? -x.rembourses || 0 : null, marge: p.marge, avantCotisations: p.avantCotisations, ebe: p.ebe, resultat: p.resultat, caf: p.caf,
        decalages: x ? { clients: x.clients, stocks: x.stocks, dettes: x.decalages - x.stocks } : null, variationBanque: x ? x.variation : null, ouverture: m.bo ? masses(m.bo) : null, cloture: m.ouvert ? masses(b) : null, parMois: m.parMois, plat: p };
      if (p.production) r.production = p.production; if (p.subvention) r.subvention = p.subvention; if (p.divers) r.divers = p.divers; if (p.impot) r.impot = p.impot;
      if (x && x.subventions) r.subventionsInvestissement = x.subventions;
      if (x && x.recus) r.empruntsRecus = x.recus; if (x && x.investissements + x.depots) r.investissementsNets = x.investissements + x.depots;
      return r;
    }
    var o611 = charge(m.bal, /^611/), q = produit(m.bal, QUOTE_PART), enMarge = o.sousTraitance === "marge" ? 0 : o611, enEbe = o.q747 === "ebe" ? 0 : q, premier = m.clients.premier, pf = m.fournisseurs.premier;
    return {
      ventes: { total: s.ca, parMois: m.parMois, premierClient: premier ? { nom: m.clients.anonyme ? "" : premier.nom, montant: premier.montant } : null, partRattachee: m.clients.total ? m.clients.rattache / m.clients.total : null, clients: nomme(m.clients) },
      marge: { achats: p.achats, montant: p.marge, taux: s.ca > 0 ? p.marge / (s.ca + p.production) : null, premierFournisseur: pf ? { nom: m.fournisseurs.anonyme ? "" : pf.nom, montant: pf.montant } : null, fournisseurs: nomme(m.fournisseurs) },
      chargesExternes: { total: p.externes, troisPremieres: m.frais.slice(0, 3).map(function (z) { return { nom: z.nom, montant: z.montant }; }), valeurAjoutee: s.va },
      equipe: { salaires: p.salaires, chargesSociales: p.chargesSociales, taxes: p.taxes, subventionExploitation: p.subvention, ebe: s.ebe },
      dotations: { total: -l.dot || 0, amortissements: p.amortissements, provisionsEtDepreciations: -l.dot - p.amortissements || 0, reprises: l.rep },
      autres: m.autres,
      avantImpot: { ebe: s.ebe, reprises: l.rep, autresProduits: l.ap, transferts: l.tc, dotations: l.dot, autresCharges: l.ac, financier: l.pf + l.cf, exceptionnel: s.exc, resultatAvantImpot: m.avantImpot },
      impot: m.impot, resultat: { montant: p.resultat, caf: p.caf },
      flux: x ? { banqueOuverture: x.ouverture, capaciteAutofinancement: x.caf, clientsStocksDettes: x.clients + x.decalages, investissementsNets: x.investissements + x.depots, emprunts: x.emprunts, subventions: x.subventions, associes: x.associes, variationBanque: x.variation, banqueCloture: x.cloture,
        detail: { clients: x.clients, stocks: x.stocks, fournisseurs: x.fournisseurs, tva: x.tva, impot: x.impot, social: x.social, autres: x.autres, achatsDeBiens: x.achats, ventesDeBiens: x.ventes, empruntsRecus: x.recus, empruntsRembourses: x.rembourses } } : null,
      bilan: m.ouvert ? { actif: b.immobilise + b.circulant + b.divers, passif: b.cp + b.provisions + b.dettes, immobilise: b.immobilise, circulant: b.circulant, capitauxPropres: b.cp, dontResultat: p.resultat, capital: d.capital, provisions: b.provisions, dettes: b.dettes,
        detailCirculant: { stocks: d.stocks, clients: d.clients, etatImpotARecuperer: d.impotARecuperer, banque: d.banque }, detailDettes: { emprunts: d.emprunts + d.depots, fournisseurs: d.fournisseurs, fiscalesEtSociales: d.fiscalSocial, comptesCourants: d.associes } } : null,
      options: { sousTraitance611EnMarge: { marges: s.marges - enMarge, margeProduction: s.margeProd - enMarge, chargesExternes: p.externes - enMarge, valeurAjoutee: s.va }, quotePart747DansEbe: { ebe: s.ebe + enEbe, autresProduits: l.ap - enEbe } },
      plat: p
    };
  }

  // ---------- 90. Écrans ----------
  // Mot expliqué et comptes de chaque écran (les comptes ne sont montrés qu'au cabinet).
  var MOTS = {
    couverture: ["", []], paliers: ["Bénéfice : ce qui reste quand tout est compté", ["6", "7"]], tableau: ["", ["6", "7"]], ventes: ["Chiffre d’affaires : vos ventes hors taxes", ["70"]],
    marge: ["Marge : ce qui reste après les achats", ["70", "71", "72", "601", "602", "603", "604", "605", "607", "608", "609"]], effets: ["Deux raisons, une par une : combien vous vendez, puis ce que chaque vente laisse", ["70", "71", "72", "60"]],
    frais: ["Frais généraux : ce que coûte l’activité, hors achats et salaires", ["606", "61", "62"]], equipe: ["Équipe : salaires et cotisations, dirigeant compris", ["63", "64", "74"]],
    "avant-cotisations": ["Équipe : les salaires et les cotisations de vos salariés", ["63", "64", "74"]], cotisations: ["Protection sociale : retraite, maladie, famille ; déjà comptée dans le résultat", ["646"]],
    amortissement: ["Usure : le prix d’un achat durable, réparti sur ses années d’usage (nom comptable : amortissement)", ["6811"]], impot: ["Impôt de la société, pas le vôtre", ["695", "696", "697", "698", "699", "444"]],
    resultat: ["Bénéfice : ce qui reste quand tout est compté", ["6", "7"]], banque: ["", ["1", "2", "3", "4", "5"]], "retraits-banque": ["", ["108", "455", "164", "4", "5"]], patrimoine: ["", ["1", "2", "3", "4", "5"]],
    declare: ["Déclaré : le montant porté sur votre déclaration professionnelle (formulaire n° 2035)", ["6", "7"]], loyers: ["Attendus : les loyers de l’année si tous les logements sont toujours loués", ["70", "752"]],
    immeuble: ["Frais : ce que coûte l’immeuble, hors emprunt", ["60", "61", "62", "63"]], emprunt: ["Rembourser la dette n’est pas une charge ; les intérêts, si.", ["164", "661"]],
    "deux-resultats": ["", ["6", "7"]], parts: ["Chaque part suit le pourcentage de l’associé dans la SCI", ["6", "7"]], decisions: ["", []]
  };
  var MOTS_BNC = { ventes: "Encaissé : reçu en banque dans l’année", frais: "Frais professionnels : ce que coûte l’activité, hors salaires" };
  var PERTE_FOYER = "Cette perte peut réduire l’impôt de votre foyer ; nous le vérifions avec vous.", FOYER = "Vous payez l’impôt sur ce bénéfice avec votre foyer.", PAS_BANQUE = "ce n’est pas de l’argent en banque";
  var DEFICIT = "Ce déficit réduit d’abord vos revenus fonciers. Hors intérêts d’emprunt, il peut aussi réduire vos autres revenus, jusqu’à 10 700 € par an. Le reste se reporte 10 ans.";
  var ORDINATEUR = "Un ordinateur de 1 800 € sur 3 ans : 600 € par an. Chez vous : ";
  function sansZero(l) { return l.filter(function (x) { return x[x.length > 2 ? 2 : 1]; }); }
  function calc(signe, nom, m) { return [signe, nom, m]; }

  function ecrans(C) {
    var M = C.mesures, n = M[0], p = M[1] || null, N = C.cles[0], format = C.format, G = format === "GENERAL", sci = format === "SCI", bnc = format === "BNC", x = n.plat, a = p && p.plat, lN = C.lib(0), lP = p && C.lib(1), sorties = [], absents = [], h = C.reglages;
    var compare = !!p && C.comparable, r = x.resultat, perte = r < 0, fx = n.flux, qui = sci ? "La SCI" : G ? "La société" : "Votre entreprise";
    function serie(g) { var s = {}; M.forEach(function (m, i) { var v = g(m); s[C.cles[i]] = nul(v) ? null : v; }); return s; }
    function pose(id, titre, phrase, champs) { sorties.push(Object.assign({ id: id, titre: titre, phrase: phrase, comptes: MOTS[id][1].join(", "), mot: bnc && id === "ventes" && C.tenue !== "tresorerie" ? "Facturé : vos honoraires de l’année, payés ou non" : bnc && MOTS_BNC[id] || MOTS[id][0] }, champs || {})); }
    // Solde de la banque, du début à la fin ; une seule somme quand il n'a pas bougé.
    function deA() { return Math.round(fx.ouverture / 100) === Math.round(fx.cloture / 100) ? (Math.round(fx.cloture / 100) ? moins(fx.cloture) : "Rien") + " en banque, au début comme à la fin." : "De " + moins(fx.ouverture) + " à " + moins(fx.cloture) + " en banque."; }
    function absent(id, raison) { absents.push({ id: id, raison: raison }); }
    function ecart(v, w, fem) { var d = euro(Math.abs(v - w) < 50 ? 0 : v - w); return !d || Math.round(v / 100) === Math.round(w / 100) ? ", autant qu’en " + lP : ", " + milliers(Math.abs(Math.round(v / 100) - Math.round(w / 100))) + " € de " + (v > w ? "plus" : "moins") + " qu’en " + lP; }
    var resteOuManque = function (v) { return Math.round(v / 100) === 0 ? "il ne reste rien" : v < 0 ? "il manque " + f(v) : "il reste " + f(v); };
    var durees = p && !compare ? (p.mois !== n.mois ? "L’exercice " + lN + " compte " + nombre(n.mois) + " mois, " + lP + " en compte " + nombre(p.mois) + " : les montants ne se comparent pas." : "Les comptes n’étaient pas tenus de la même façon en " + lP + " : les montants ne se comparent pas.") : "";

    // Couverture
    var nom = C.nom, compares = M.length === 3 ? "comparé" + (n.mois > 1 ? "s" : "") + " aux deux exercices d’avant" : "comparé" + (n.mois > 1 ? "s" : "") + " à l’exercice d’avant", an = n.mois === 12 && M.every(function (m) { return m.mois === 12; });
    if (an) compares = compares.replace("exercices", "années").replace("l’exercice", "l’année");
    var regime = h.impotIS ? "SCI à l’impôt sur les sociétés : la SCI paie elle-même son impôt." : "SCI à l’impôt sur le revenu : chacun paie l’impôt sur sa part.", lots = h.logements || [];
    pose("couverture", (nom ? nom + ", votre " : "Votre ") + (n.mois === 12 ? "année " : "exercice ") + lN + ", jusqu’au " + jourMois(n.fin),
      sci ? regime + (lots.length ? " " + maj(nombre(lots.length)) + (lots.length > 1 ? " logements." : " logement.") : "") : (C.forme ? C.forme + ". " : "") + (n.civils === n.mois ? maj(nombre(n.mois)) + " mois" : "Du " + jourMois(n.debut) + " au " + jourMois(n.fin)) + (p ? ", " + compares : "") + ".");

    // Paliers et tableau
    var avecMarge = (G || format === "BIC") && M.some(function (m) { return m.plat.achats; }), avecCot = estExploitant(format) && M.some(function (m) { return m.plat.cotisationsExploitant; }), avecEmprunt = sci && (x.interetsEmprunt || fx && fx.rembourses), fin = M.some(function (m) { return m.plat.resultat < 0; }) ? "Bénéfice ou perte" : "Bénéfice";
    var marches = sci ? ["Loyers", "Après les frais de l’immeuble"].concat(avecEmprunt ? ["Après l’emprunt"] : [])
      : G ? ["Ventes"].concat(avecMarge ? ["Marge"] : [], ["Après les frais généraux", "Après l’équipe", "Bénéfice ou perte"])
      : bnc ? ["Recettes", "Après vos frais et salaires"].concat(avecCot ? ["Après vos cotisations"] : [], ["Bénéfice ou perte"])
      : ["Ventes"].concat(avecMarge ? ["Marge"] : [], ["Après les frais et l’équipe"], avecCot ? ["Après vos cotisations"] : [], ["Bénéfice ou perte"]);
    pose("paliers", sci ? "De vos loyers à ce qui reste" : "Votre résultat se construit par paliers",
      sci ? "On part des loyers, on retire les frais" + (avecEmprunt ? ", puis l’échéance de la banque." : ".") : bnc ? "On part de l’argent encaissé, puis on retire les dépenses." : "On part des ventes, puis on retire les dépenses, famille par famille.", { marches: marches, mot: sci && avecEmprunt ? "Échéance : ce que vous payez à la banque, dette remboursée et intérêts" : perte ? "Perte : ce qui manque quand tout est compté" : MOTS.paliers[0] });
    var source = sci ? "loyers" : bnc ? "recettes" : "ventes", issue = Math.round(r / 100) ? f(r) + " de " + (perte ? "perte" : "bénéfice") : "un résultat à zéro";
    var t3 = { };
    if (G || format === "BIC") t3.sig = lignesSig(M, C.cles); else t3.tableau = lignesSimples();
    if (!sci) {
      var gr = [];
      gr.push([bnc ? "Recettes" : "Ventes", bnc ? "" : "Chiffre d’affaires", serie(function (m) { return m.plat.ventes; })]);
      if (avecMarge) gr.push(["Marge, ce qui reste après les achats", "Marges", serie(function (m) { return m.plat.marge; })]);
      if (G) gr.push(["Après les frais généraux", "Valeur ajoutée", serie(function (m) { return m.g.s.va; })], ["Après l’équipe et les taxes", "Excédent brut d’exploitation", serie(function (m) { return m.plat.ebe; })]);
      else { gr.push([bnc ? "Après vos frais et salaires" : "Après les frais et l’équipe", "", serie(function (m) { return m.plat.avantCotisations; })]); if (avecCot) gr.push(["Après vos cotisations", bnc ? "" : "Excédent brut d’exploitation", serie(function (m) { return m.plat.ebe; })]); }
      gr.push([fin, bnc ? "" : "Résultat de l’exercice", serie(function (m) { return m.plat.resultat; })]);
      t3.grandes = gr; t3.phraseGrandes = M.length > 2 ? "Les mêmes paliers, sur trois ans." : M.length > 1 ? "Les mêmes paliers, sur deux ans." : "Les mêmes paliers, en montants.";
    }
    pose("tableau", x.ventes > 0 ? "De " + f(x.ventes) + " de " + source + " à " + issue + (sci ? " dans les comptes" : "") : maj(/^un /.test(issue) ? issue : "une année à " + issue), "Un montant entre parenthèses est négatif." + (durees ? " " + durees : ""), t3);

    // Ventes, ou loyers
    var tresorerie = C.tenue === "tresorerie", verbe = G ? "vendu" : tresorerie ? "encaissé" : "facturé";
    if (sci) loyers();
    else if (!(x.ventes > 0)) absent("ventes", "Aucune vente dans cet exercice.");
    else pose("ventes", "Vous avez " + verbe + " " + f(x.ventes) + (compare ? ecart(x.ventes, a.ventes) : ""), phraseVentes(), { serie: serie(function (m) { return m.plat.ventes; }), calcul: compare ? [calc("", (G ? "Ventes " : maj(verbe) + " en ") + lN, x.ventes), calc("−", (G ? "Ventes " : maj(verbe) + " en ") + lP, -a.ventes)] : [calc("", G ? "Ventes " + lN : maj(verbe) + " en " + lN, x.ventes)], total: compare ? x.ventes - a.ventes : x.ventes, parMois: n.parMois, parMoisAvant: moisAvant() });

    // Marge et effets
    if (G || format === "BIC") {
      if (!(x.ventes + x.production > 0) || !(x.ventes > 0)) { absent("marge", "Aucune vente dans cet exercice."); absent("effets", "Aucune vente dans cet exercice."); }
      else if (!avecMarge) { absent("marge", "Aucun achat de marchandises, de matières ni de sous-traitance."); absent("effets", "Aucun achat : la marge est égale aux ventes."); }
      else { marge(); effets(); }
    }

    // Frais
    if (sci) immeuble();
    else if (!x.externes) absent("frais", "Aucun frais dans cet exercice.");
    else {
      var trois = C.trois, autresFrais = x.externes - trois.reduce(function (t, z) { return t + z.montant; }, 0), va = x.marge - x.externes, noms = trois.map(function (z) { return min(reverse(z.nom, true)); });
      pose("frais", "Vos frais " + (bnc ? "professionnels" : "généraux") + " : " + moins(x.externes), (trois.length > 1 ? (trois.length === 3 ? "Les trois plus gros : " : "Les deux plus gros : ") + noms.join(", ") + "." : "Un seul poste : " + noms[0] + ".") + (G ? " " + maj(resteOuManque(va)) + "." : ""),
        { serie: serie(function (m) { return m.plat.externes; }), calcul: sansZero(trois.map(function (z) { return calc("", reverse(z.nom), z.montant); }).concat([calc("", "Autres frais", autresFrais)])), total: x.externes });
    }

    // Équipe
    var equipe = x.salaires + x.chargesSociales;
    if (G) {
      var dir = C.dirigeant(0), couts = [];
      if (equipe) couts.push("L’équipe a " + (equipe < 0 ? "rapporté " : "coûté ") + f(equipe) + (dir ? ", dont " + f(dir) + " pour le dirigeant" : "") + "."); else couts.push(x.taxes ? "Aucun salaire dans cet exercice." : "Aucun salaire ni taxe dans cet exercice.");
      pose("equipe", maj((equipe ? "L’équipe payée, " : x.taxes ? "Les taxes payées, " : x.externes ? "Les frais payés, " : avecMarge ? "Les achats payés, " : "") + resteOuManque(x.ebe)), couts.join(" "),
        Object.assign({ serie: serie(function (m) { return m.plat.ebe; }), calcul: sansZero([calc("", "Reste après les frais", n.g.s.va), calc("+", "Subvention", x.subvention), calc("−", "Équipe", -equipe), calc("−", "Taxes", -x.taxes)]), total: x.ebe }, dir ? { dontDirigeantSaisi: C.dirigeants() } : {}));
    } else if (!sci) {
      var l1 = [[equipe, "L’équipe a "], [x.taxes, "Les taxes ont "]].filter(function (z) { return z[0]; }).map(function (z, i) { return i && equipe > 0 && z[0] > 0 ? "les taxes " + f(z[0]) : (i ? min(z[1]) : z[1]) + (z[0] < 0 ? "rapporté " : "coûté ") + f(z[0]); }).join(", "), suite = [calc("+", bnc ? "Autres recettes" : "Subvention", x.subvention), calc("−", "Équipe", -equipe), calc("−", "Taxes", -x.taxes)];
      
      pose("avant-cotisations", avecCot ? "Avant vos cotisations, " + resteOuManque(x.avantCotisations) : "Les frais payés, " + resteOuManque(x.avantCotisations), l1 ? l1 + "." : "Aucun salaire ni taxe dans cet exercice.",
        { serie: serie(function (m) { return m.plat.avantCotisations; }), calcul: sansZero([calc("", bnc ? "Recettes" : "Marge", x.marge), calc("−", "Frais", -x.externes)].concat(suite)), total: x.avantCotisations, depuis: sansZero([calc("", "Reste après les frais", x.marge - x.externes)].concat(suite)) });
      if (!x.cotisationsExploitant) absent("cotisations", "Aucune cotisation personnelle au compte 646.");
      else {
        var rattrapage = +h.cotisationsRattrapage || 0; if (rattrapage > 0 && rattrapage > x.cotisationsExploitant) { C.alertes.push("Le rattrapage de cotisations saisi dépasse les cotisations de l'année : il n'est pas montré."); rattrapage = 0; }
        pose("cotisations", x.cotisationsExploitant > 0 ? "Votre protection sociale a coûté " + f(x.cotisationsExploitant) : "Votre protection sociale vous a rendu " + f(x.cotisationsExploitant), (rattrapage > 0 ? "Dont " + f(rattrapage) + " de rattrapage de l’an dernier. " : "") + maj(resteOuManque(x.ebe)) + ".",
          { serie: serie(function (m) { return m.plat.cotisationsExploitant; }), calcul: [calc("", "Reste avant cotisations", x.avantCotisations), calc("−", "Vos cotisations", -x.cotisationsExploitant)], total: x.ebe });
      }
    }

    if (sci) { emprunt(); banque(); }
    // Usure
    var apresUsure = x.ebe - x.amortissements;
    if (!sci || h.impotIS) {
      if (x.amortissements > 0) pose("amortissement", "Un achat durable compte sur plusieurs années", ORDINATEUR + f(x.amortissements) + " ; ce n’est pas une sortie d’argent.", { nouveauTotal: apresUsure, serie: serie(function (m) { return m.plat.amortissements; }) });
      else absent("amortissement", "Aucune dotation aux amortissements dans cet exercice.");
    }

    // Impôt et résultat
    var origine = x.ebe < 0 ? "Manque après " : "Reste après ";
    if (G) {
      var pas = pasAutres(n.autres), i = n.impot, avant = n.avantImpot, seuls = pas.map(function (z) { return [z[0], z[1]]; }), debut = [calc("", origine + "l’équipe", x.ebe), calc("−", "Usure", -x.amortissements)];
      var avantCalcul = sansZero(debut.concat(seuls.map(function (z) { return calc("", z[0], z[1]); }))), mots = pas.map(function (z) { return [z[2], z[1]]; });
      if (i.charge > 0) {
        var reste = i.prouve ? i.resteAPayer - i.aRecuperer : null, paye = i.verseSurCetExercice, quand = apres(n.fin, Math.floor(n.fin / 100) % 100 === 12 ? 5 : 4);
        var sort = !i.prouve ? "" : reste > 0 ? "Reste " + f(reste) + " à payer en " + quand.texte + "." : reste < 0 ? "Vous avez versé " + f(reste) + " de trop : la société les récupère." : "Il est entièrement payé.";
        if (i.resteAvant) sort += " L’impôt " + (lP ? "de " + lP : "de l’exercice précédent") + ", " + f(i.resteAvant) + ", n’est pas encore payé.";
        pose("impot", "L’impôt de la société : " + f(i.charge), ((pas.length ? operation(apresUsure, mots, avant) + " avant impôt. " : "Il se calcule à partir de " + f(avant) + " avant impôt. ") + sort).trim(),
          { serie: serie(function (m) { return m.impot.charge; }), avantImpot: { calcul: avantCalcul, total: avant }, calcul: i.prouve ? sansZero([calc("", "Déjà payé", paye), calc("", reste < 0 ? "À récupérer" : "Reste à payer", reste)]) : [calc("", "Impôt de l’année", i.charge)], total: i.charge, paiementConnu: i.prouve, resteAvant: i.resteAvant, passage: { de: apresUsure, pas: seuls, a: avant }, quand: reste > 0 ? maj(quand.texte) : "" });
        pose("resultat", titreResultat(), operation(avant, [["d’impôt", -i.charge]], r) + "." + (Math.round(r / 100) > 0 ? " Cet argent est à la société, pas encore à vous." : ""), { serie: serieR(), calcul: [calc("", "Avant impôt", avant), calc("−", "Impôt de la société", -i.charge)], total: r, passage: { de: avant, pas: [["Impôt de la société", -i.charge]], a: r } });
      } else {
        absent("impot", "Aucun impôt sur les bénéfices dans cet exercice.");
        if (i.charge < 0) { seuls.push(["Impôt récupéré", -i.charge]); mots.push(["d’impôt récupéré", -i.charge]); avantCalcul.push(calc("+", "Impôt récupéré", -i.charge)); }
        pose("resultat", titreResultat(), (mots.length ? operation(apresUsure, mots, r) + "." : "Aucune autre charge ni aucun autre produit.") + (Math.round(r / 100) > 0 ? " Cet argent est à la société, pas encore à vous." : ""), { serie: serieR(), calcul: avantCalcul, total: r, passage: { de: apresUsure, pas: seuls, a: r }, mot: i.charge ? MOTS.resultat[0] : "Pas d’impôt sur les bénéfices cette année." });
      }
    } else if (!sci || h.impotIS) {
      var q = [["Intérêts", -x.interets, "d’intérêts"], [x.divers < 0 ? "Autres charges" : "Autres produits", x.divers, x.divers < 0 ? "d’autres charges" : "d’autres produits"], [sci ? "Impôt de la SCI" : "Impôt", -x.impot, "d’impôt"]].filter(function (z) { return z[1]; });
      var ph = q.length ? operation(apresUsure, q.map(function (z) { return [z[2], z[1]]; }), r) + "." : "";
      pose("resultat", titreResultat(), (ph + " " + (sci ? "" : perte ? PERTE_FOYER : r ? FOYER : "")).trim(),
        { serie: serieR(), calcul: sansZero([calc("", origine + (sci ? "les frais" : avecCot ? "cotisations" : "les frais"), x.ebe), calc("−", "Usure", -x.amortissements)].concat(q.map(function (z) { return calc(z[1] < 0 ? "−" : "+", z[0], z[1]); }))), total: r, passage: { de: apresUsure, pas: q.map(function (z) { return [z[0], z[1]]; }), a: r },
          mot: sci ? (x.impot > 0 ? "Ce bénéfice n’est pas imposé chez vous tant que la SCI ne vous le verse pas." : "La SCI ne paie pas d’impôt cette année.") : perte ? "Vos retraits n’ont pas augmenté cette perte." : "Vos retraits n’ont pas réduit ce bénéfice." });
    } else foncier();

    if (!sci) banque();
    patrimoine();
    if (bnc) {
      // Le montant déclaré ne se lit pas dans les comptes : il est saisi, jamais supposé égal au résultat.
      var dec = h.resultatDeclare;
      if (typeof dec === "number" && isFinite(dec)) pose("declare", dec < 0 ? "Cette perte est déclarée à votre nom" : "Ce bénéfice est déclaré à votre nom", dec < 0 ? PERTE_FOYER : "Votre impôt se calcule avec les revenus de votre foyer.", { calcul: [calc("", "Résultat des comptes", r), calc(dec < r ? "−" : dec > r ? "+" : "", "Différence", dec - r)], total: dec });
      else absent("declare", "Saisissez le résultat de la déclaration 2035 pour montrer cet écran.");
    }
    decisions();
    return { ecrans: sorties, absents: absents };

    // ----- Détail des écrans -----
    function serieR() { return serie(function (m) { return m.plat.resultat; }); }
    function titreResultat() {
      if (!Math.round(r / 100)) return qui + " finit l’année à l’équilibre";
      if (bnc) return (perte ? "Votre perte : " : "Votre bénéfice : ") + f(r);
      return qui + " a " + (perte ? "perdu " : "gagné ") + f(r) + (sci && x.impot > 0 && !perte ? ", impôt déduit" : "");
    }
    function reverse(t, long) { return /^r[ée]trocession/i.test(t) ? (long ? "Honoraires reversés à des confrères" : "Reversé à des confrères") : t; }
    // Les mêmes mois de l'année d'avant : seulement si les deux exercices commencent le même mois et en comptent autant.
    function moisAvant() { return compare && n.civils === p.civils && n.civils <= 12 && Math.floor(n.debut / 100) % 100 === Math.floor(p.debut / 100) % 100 ? p.parMois : null; }
    function phraseVentes() {
      var c = n.clients, k = c.premier, part = function (m, t) { var z = Math.round(m / t * 100); return z < 1 ? "moins de 1 %" : z + " %"; }, t = durees;
      if (k && Math.round(k.montant / c.total * 100) >= 1 && Math.round(k.montant / c.total * 100) < 100) {
        var av = p && !p.clients.plus && !p.clients.moins && p.clients.total > 0 && p.clients.classement.filter(function (z) { return z.cle === k.cle && z.montant > 0; })[0];
        t = (c.anonyme ? "Votre premier client fait " : k.nom + ", votre premier client, fait ") + part(k.montant, c.total) + " de ces ventes" + (!av ? "" : part(av.montant, p.clients.total) === part(k.montant, c.total) ? ", comme en " + lP : ", contre " + part(av.montant, p.clients.total) + " en " + lP) + "." + (t ? " " + t : "");
      } else {
        var o = n.parMois.map(function (v, i) { return { v: v, i: i }; }).sort(function (y, z) { return z.v - y.v; }), m0 = Math.floor(n.debut / 100) % 100 - 1, av2 = moisAvant();
        if (av2) {
          var d = o.map(function (z) { return { v: Math.round(z.v / 100) - Math.round(av2[z.i] / 100), i: z.i }; }).sort(function (y, z) { return z.v - y.v || y.i - z.i; }), dit = function (nom, z, signe) { return z.v * signe > 0 ? nom + " : " + MOIS[(m0 + z.i) % 12] + ", " + (signe > 0 ? "+ " : "− ") + milliers(Math.abs(z.v)) + " €." : ""; };
          d = [dit("Plus forte hausse", d[0], 1), dit("Plus forte baisse", d[d.length - 1], -1)]; if (x.ventes < a.ventes) d.reverse(); d = d.filter(Boolean).join(" ");
          if (d) return d + (t ? " " + t : "");
        }
        if (n.mois > 5 && n.civils <= 12 && o[2].v > 0 && o[2].v > o[3].v) t = "Les mois les plus forts : " + liste(o.slice(0, 3).sort(function (y, z) { return y.i - z.i; }).map(function (z) { return MOIS[(m0 + z.i) % 12]; })) + "." + (t ? " " + t : "");
      }
      return t || (M.length > 1 ? "Montants hors taxes." : n.civils === n.mois ? "Montant hors taxes, sur " + nombre(n.mois) + " mois." : "Montant hors taxes.");
    }
    function marge() {
      var base = x.ventes + x.production, baseP = a ? a.ventes + a.production : 0, t = [x.marge / base * 100, baseP > 0 ? a.marge / baseP * 100 : null], unite = t[1] === null ? Math.abs(t[0] - Math.round(t[0])) < .05 : Math.round(t[0]) !== Math.round(t[1]);
      var w = t.map(function (v) { return v === null ? null : unite ? Math.round(v) : Math.round(v * 10) / 10; }), e = function (v) { return (v < 0 ? "− " : "") + virgule(Math.abs(v)) + " €"; };
      pose("marge", "Sur 100 € vendus" + (x.production ? " ou produits" : "") + ", " + (w[0] < 0 ? "il manque " + e(-w[0]) : "il " + (G ? "" : "vous ") + "reste " + e(w[0])), (Math.round(x.achats / 100) ? "Marchandises, matières et sous-traitance ont " + (x.achats < 0 ? "rapporté " : "coûté ") + f(x.achats) + "." : "Aucun achat dans cet exercice.") + (w[1] === null ? "" : w[1] === w[0] ? " Il restait autant en " + lP + "." : " En " + lP + ", il " + (w[1] < 0 ? "manquait " + e(-w[1]) : "restait " + e(w[1])) + "."),
        { serie: serie(function (m) { return m.plat.marge; }), calcul: sansZero([calc("", "Ventes", x.ventes), calc(x.production < 0 ? "−" : "+", "Production gardée", x.production), calc(x.achats < 0 ? "+" : "−", "Achats", -x.achats)]), total: x.marge, surCent: w });
    }
    function effets() {
      if (!p) return absent("effets", "Il faut l'exercice d'avant pour comparer.");
      if (!compare) return absent("effets", p.mois !== n.mois ? "Les deux exercices n'ont pas la même durée." : "Les comptes n'étaient pas tenus de la même façon.");
      var b0 = a.ventes + a.production, b1 = x.ventes + x.production; if (!(b0 > 0) || !(a.ventes > 0)) return absent("effets", "Aucune vente dans l'exercice d'avant.");
      var v = Math.round((b1 - b0) * a.marge / b0), t = x.marge - a.marge - v, d = v + t, ph = [];
      if (Math.abs(v) >= 50) ph.push("Vendre " + (b1 > b0 ? "plus" : "moins") + " a " + (v > 0 ? "ajouté " : "retiré ") + f(v) + ".");
      if (Math.abs(t) >= 50) ph.push("Garder " + (t > 0 ? "plus" : "moins") + " sur chaque vente a " + (t > 0 ? "ajouté " : "retiré ") + f(t) + ".");
      pose("effets", Math.abs(d) < 50 ? "Votre marge ne change pas" : "Votre marge " + (d > 0 ? "augmente" : "baisse") + " de " + f(d), ph.join(" ") || "Elle est de " + moins(x.marge) + ", comme en " + lP + ".",
        { variation: d, calcul: [calc("", "Marge " + lP, a.marge), calc("", "Effet des ventes en " + (b1 < b0 ? "moins" : "plus"), v), calc("", "Effet d’une marge plus " + (t > 0 ? "forte" : "faible") + " sur chaque vente", t)], total: x.marge });
    }
    function lignesSimples() {
      var l = [], ajoute = function (signe, libelle, g, garde) { var s = serie(g); if (garde || C.cles.some(function (k) { return s[k]; })) l.push(Object.assign(s, { signe: signe, libelle: libelle })); };
      ajoute("", sci ? "Loyers " + (C.tenue === "engagement" ? "facturés" : "encaissés") : C.tenue === "engagement" ? "Honoraires facturés" : "Recettes encaissées", function (m) { return m.plat.ventes; }, true);
      ajoute("+", "Autres recettes", function (m) { return m.plat.subvention + m.plat.production; });
      C.trois.forEach(function (t) { ajoute("−", sci && t.nom === "Travaux" ? "Travaux et entretien" : reverse(t.nom, true), function (m) { return C.partFrais(m, t.cle); }); });
      ajoute("−", "Autres frais", function (m) { return m.plat.externes - C.trois.reduce(function (s, t) { return s + C.partFrais(m, t.cle); }, 0); });
      ajoute("−", C.nomTaxes, function (m) { return m.plat.taxes; }); ajoute("−", "Salaires", function (m) { return m.plat.salaires; }); ajoute("−", "Charges sociales des salariés", function (m) { return m.plat.chargesSociales; });
      if (sci) ajoute("=", "Reste avant l’emprunt", function (m) { return m.plat.ebe; }, true);
      else { ajoute("=", avecCot ? "Reste avant vos cotisations" : "Reste après les frais", function (m) { return m.plat.avantCotisations; }, true); if (avecCot) { ajoute("−", "Vos cotisations personnelles", function (m) { return m.plat.cotisationsExploitant; }, true); ajoute("=", "Reste après vos cotisations", function (m) { return m.plat.ebe; }, true); } }
      ajoute("−", sci ? M.some(function (m) { return m.plat.interets !== m.plat.interetsEmprunt; }) ? "Intérêts et frais financiers" : "Intérêts d’emprunt" : "Intérêts", function (m) { return m.plat.interets; }); ajoute("−", sci ? "Amortissement de l’immeuble" : "Amortissements", function (m) { return m.plat.amortissements; });
      ajoute("+", "Autres produits et charges", function (m) { return m.plat.divers; }); ajoute("−", sci ? "Impôt de la SCI" : "Impôt", function (m) { return m.plat.impot; });
      ajoute("=", "Bénéfice ou perte" + (sci ? " des comptes" : ""), function (m) { return m.plat.resultat; }, true);
      return l;
    }

    // SCI
    function loyers() {
      var mot = C.tenue === "engagement" ? "facturés" : "encaissés", s = serie(function (m) { return m.plat.ventes; });
      if (!lots.length) {
        if (!(x.ventes > 0)) return absent("loyers", "Aucun loyer dans cet exercice.");
        pose("loyers", "Vous avez " + mot.slice(0, -1) + " " + f(x.ventes) + " de loyers" + (compare ? ecart(x.ventes, a.ventes) : ""), durees || "Les logements et leurs mois vides sont à préciser.", { serie: s, calcul: compare ? [calc("", "Loyers " + lN, x.ventes), calc("−", "Loyers " + lP, -a.ventes)] : [calc("", "Loyers " + lN, x.ventes)], total: compare ? x.ventes - a.ventes : x.ventes, logements: [] });
        return;
      }
      var at = 0, vides = 0, d = lots.map(function (l) { var v = Math.min(n.mois, (l.moisVides || []).length); at += l.loyerMensuel * n.mois; vides += l.loyerMensuel * v; return { nom: l.nom, loue: n.mois - v, vide: v, perdu: l.loyerMensuel * v }; }), autre = x.ventes - at + vides, seuls = d.filter(function (l) { return l.vide; });
      var phrase = seuls.length === 1 ? typo("Le " + min(seuls[0].nom)).replace(/^Le (?!logement|studio|local|garage|bureau|parking|T\d)/, "") + " est resté vide " + nombre(seuls[0].vide).replace(/.*/, seuls[0].vide) + " mois : " + f(vides) + " de loyers en moins." : seuls.length ? nombre(seuls.length).replace(/^./, function (z) { return z.toUpperCase(); }) + " logements sont restés vides une partie de l’année : " + f(vides) + " de loyers en moins." : "Aucun mois vide cette année.";
      if (Math.abs(autre) >= 100) { phrase += " Autre écart : " + plus(autre) + "."; C.alertes.push("Loyers : " + f(at - vides) + " attendus hors mois vides, " + f(x.ventes) + " dans les comptes. Écart de " + f(autre) + " à expliquer (retard, révision, charges récupérées)."); }
      n.attendus = at; n.vides = vides; n.logements = d;
      pose("loyers", f(x.ventes) + " " + mot + " sur " + f(at) + " attendus", phrase, { serie: s, logements: d.map(function (l) { return { nom: l.nom, loue: l.loue }; }), calcul: sansZero([calc("", "Loyers attendus", at), calc("−", "Mois vides", -vides), calc("", "Autre écart", autre)]), total: x.ventes });
    }
    function immeuble() {
      var total = x.externes + x.taxes, l = n.frais.slice(0, 4).map(function (z) { return calc("", z.nom, z.montant); }), ordre = ["Travaux", "Gestion", "Assurance", "Copropriété"], tr = n.frais.filter(function (z) { return z.cle === "Travaux"; })[0], reste = x.ebe;
      if (!total) return absent("immeuble", "Aucun frais dans cet exercice.");
      l.sort(function (y, z) { return (ordre.indexOf(y[1]) + 9) % 9 - (ordre.indexOf(z[1]) + 9) % 9; }); var vu = l.reduce(function (t, z) { return t + z[2]; }, 0);
      pose("immeuble", "Les frais de l’immeuble : " + moins(total), (reste < 0 ? "Il manque déjà " + f(reste) : "Il reste " + f(reste)) + (avecEmprunt ? " avant l’emprunt." : ".") + (tr && tr.montant * 2 > total ? " Les travaux font " + f(tr.montant) + "." : ""),
        { serie: serie(function (m) { return m.plat.externes + m.plat.taxes; }), calcul: sansZero(l.concat([calc("", "Autres frais", x.externes - vu), calc("", C.nomTaxes, x.taxes)])), total: total });
    }
    function emprunt() {
      var rb = fx ? -fx.rembourses || 0 : 0, it = x.interetsPayes, total = x.ebe - rb - it, g = function (m) { return m.flux ? m.plat.ebe + m.flux.rembourses - m.plat.interetsPayes : null; };
      if (!avecEmprunt) return absent("emprunt", "Aucun emprunt remboursé dans cet exercice.");
      if (!fx) return absent("emprunt", "La banque n'a pas pu être lue : " + n.refus + ".");
      n.echeance = rb + it; if (!n.echeance) return absent("emprunt", "Rien n'a été payé à la banque pour l'emprunt dans cet exercice.");
      pose("emprunt", Math.round(total / 100) === 0 ? "Les loyers paient l’emprunt, tout juste" : total > 0 ? "Les loyers paient l’emprunt, il reste " + f(total) : "Les loyers ne paient pas l’emprunt : il manque " + f(total), "Vous avez payé " + f(n.echeance) + " à la banque" + (rb && it ? " : " + f(rb) + " de dette remboursée et " + f(it) + " d’intérêts." : rb ? ", tout en dette remboursée." : ", seulement des intérêts."),
        { echeance: n.echeance, serie: serie(g), calcul: sansZero([calc("", x.ebe < 0 ? "Manque avant l’emprunt" : "Reste avant l’emprunt", x.ebe), calc("−", "Dette remboursée", -rb), calc("−", "Intérêts", -it)]), total: total });
    }
    function foncier() {
      var z = C.foncier, fo;
      if (!z || z.raison) { absent("deux-resultats", z ? z.raison : "Résultat foncier non calculé."); return absent("parts", "Le montant imposé n'est pas calculé."); }
      fo = z.forfait; var autre = z.foncier - r - x.amortissements + fo, t = z.foncier, lignes = sansZero([calc("", "Résultat des comptes", r), calc("+", "Usure de l’immeuble", x.amortissements), calc("−", "Forfait, 20 € par local loué", -fo), calc("", "Payé ou reçu à un autre moment", autre)]);
      var bouts = [["d’usure", x.amortissements], ["de forfait", -fo], ["d’autres écarts", autre]].filter(function (q) { return q[1]; });
      pose("deux-resultats", t < 0 ? "Pour l’impôt, le déficit est de " + f(t) : r < 0 || Math.round(t / 100) === Math.round(r / 100) ? "Vous êtes imposés sur " + f(t) : "Vous êtes imposés sur " + f(t) + ", pas sur " + f(r), operation(r, bouts, t).replace("de manque", "de perte") + "." + (x.amortissements ? " Sauf dispositif particulier, l’usure ne compte pas pour cet impôt." : ""),
        { serie: serie(function (m) { return m.foncier && !m.foncier.raison ? m.foncier.foncier : null; }), calcul: lignes, total: t, mot: "Dans vos comptes : " + operation(x.ebe, [["d’intérêts", -x.interets], ["d’usure", -x.amortissements], ["d’autres produits et charges", x.divers], ["d’impôt", -x.impot]].filter(function (q) { return q[1]; }), r),
          passage: { de: x.ebe, pas: [["Intérêts", -x.interets], ["Usure de l’immeuble", -x.amortissements], ["Autres produits et charges", x.divers], ["Impôt", -x.impot]].filter(function (q) { return q[1]; }), a: r } });
      if (!z.parts) return absent("parts", "Les parts des associés sont à saisir.");
      pose("parts", t < 0 ? "Ce déficit se partage entre vous" : "Chacun déclare sa part, même sans rien recevoir", t < 0 ? "Une part chacun, selon son pourcentage dans la SCI." : "L’impôt dépend du foyer de chacun.", Object.assign({ calcul: z.parts.map(function (q) { return calc("", q.nom, q.montant); }), total: t }, t < 0 ? { mot: DEFICIT } : {}));
    }

    // Banque : du solde de début au solde de fin
    function banque() {
      var id = estExploitant(format) ? "retraits-banque" : "banque";
      if (!fx || fx.cloture === null) return absent(id, fx ? "Pas d'à-nouveaux : les soldes de la banque ne sont pas connus." : "La banque n'a pas pu être lue : " + n.refus + ".");
      // « apporté 1 000 € de capital et avancé 50 000 € »
      var verses = function (avances) { return [fx.capital > 0 ? "apporté " + f(fx.capital) + " de capital" : "", avances > 0 ? (fx.laisse ? "avancé ou laissé " : "avancé ") + f(avances) : ""].filter(Boolean).join(" et "); };
      var l = [], anLabel = fx.caf < 0 ? "Ce que l’année a coûté en argent" : "Ce que l’année a laissé en argent", va = fx.variation, c = [], ass;
      var nomInvest = !fx.investissements ? "" : fx.achats && fx.ventes ? "Biens achetés, moins biens vendus" : fx.ventes && !fx.titres ? "Biens vendus" : fx.achats && !fx.titres ? "Biens achetés" : "Biens et placements";
      var nomEmprunt = fx.recus && fx.rembourses ? fx.emprunts > 0 ? "Emprunté, moins remboursé" : "Remboursé, moins emprunté" : fx.recus ? "Emprunté" : "Emprunt remboursé", nomCapital = fx.capital < 0 ? "Capital rendu aux associés" : "Capital apporté par les associés", nomAide = fx.subventions < 0 ? "Subvention rendue" : "Subvention reçue";
      var anneeM = [anLabel, fx.caf], nomAvance = fx.laisse ? "Avancé ou laissé par les associés" : "Avancé par les associés";
      if (sci) {
        // « Après l'emprunt » : ce qui reste des loyers, intérêts et dette remboursée compris. Les autres produits ont leur ligne.
        var ap = x.ebe - x.interetsPayes + fx.rembourses;
        l = [[ap < 0 ? "Manque après " + (avecEmprunt ? "l’emprunt" : "les frais") : "Reste après " + (avecEmprunt ? "l’emprunt" : "les frais"), ap], ["Autres produits, charges et impôt", fx.caf - (x.ebe - x.interetsEmprunt)], ["Payé ou reçu à un autre moment", fx.clients + fx.decalages - x.interetsEmprunt + x.interetsPayes], [nomInvest, fx.investissements], [nomAide, fx.subventions], ["Emprunté", fx.recus], [fx.nomDepots, fx.depots], [nomCapital, fx.capital], [nomAvance, fx.avances], ["Versé aux associés", -fx.verses], ["À préciser", fx.aclasser]];
        c = l.map(function (m) { return calc("", m[0].replace(/^Avancé (ou laissé )?par les associés$/, "Avances des associés"), m[1]); });
      } else {
        l = [anneeM, [fx.clients < 0 ? "Clients : ils vous doivent plus" : "Clients : ils vous doivent moins", fx.clients], ["Stocks, factures et taxes payés à un autre moment", fx.decalages], [nomInvest, fx.investissements], [nomAide, fx.subventions], [fx.nomDepots, fx.depots]];
        if (G) { ass = fx.associes - fx.capital; l.push([nomEmprunt, fx.emprunts], [nomCapital, fx.capital], [ass < 0 ? "Versé aux associés" : nomAvance, ass]); }
        else l.push(["Emprunté", fx.recus], ["Remis par vous", fx.apports], ["Vos retraits", -fx.retraits], ["Emprunt remboursé", fx.rembourses]);
        l.push(["À préciser", fx.aclasser]);
        c = [calc("", (perte ? "Perte" : "Bénéfice") + ", sans l’usure", fx.caf), calc("", "Clients", fx.clients)];
        if (G) c.push(calc("", "Stocks, fournisseurs et dettes", fx.decalages), calc("", "Investissements, moins ventes", fx.investissements), calc("", fx.nomDepots, fx.depots), calc("", nomAide, fx.subventions), calc("", "Emprunts", fx.emprunts), calc("", nomCapital, fx.capital), calc("", "Associés", ass), calc("", "À préciser", fx.aclasser));
        else c.push(calc("", "Stocks", fx.stocks), calc("", "Fournisseurs et dettes", fx.decalages - fx.stocks), calc("", "Investissements, moins ventes", fx.investissements), calc("", nomAide, fx.subventions), calc("", fx.nomDepots, fx.depots), calc("", "Emprunté", fx.recus), calc("", "Vos apports", fx.apports), calc("−", "Vos retraits", -fx.retraits), calc("−", "Emprunt remboursé", fx.rembourses), calc("", "À préciser", fx.aclasser));
      }
      l = l.filter(function (m) { return m[1]; });
      // Une perte plus grande que la banque du début : les entrées d'abord, pour ne pas montrer un découvert qui n'a pas existé.
      var s = fx.ouverture, sous = false; l.forEach(function (m) { s += m[1]; if (s < 0) sous = true; });
      if (sous && fx.ouverture >= 0 && fx.cloture >= 0) l = l.filter(function (m) { return m[1] > 0; }).reverse().concat(l.filter(function (m) { return m[1] < 0; }));
      var hausse = Math.round(va / 100) > 0, banqueBouge = Math.round(va / 100) === 0 ? "la banque n’a pas bougé" : "la banque a " + (hausse ? "augmenté" : "baissé") + " de " + f(va), titre, phrase, moinsL = l.filter(function (m) { return m[1] < 0; }).map(function (m) { return /^Clients/.test(m[0]) ? "clients" : /^Stocks/.test(m[0]) ? "stocks et factures" : /^Biens/.test(m[0]) ? "achats de biens" : /mprunt/.test(m[0]) ? "emprunt" : /associés/.test(m[0]) ? "associés" : "dépenses"; });
      if (sci) {
        titre = maj(banqueBouge);
        phrase = ap < 0 ? "Les loyers n’ont pas suffi." + (verses(fx.avances) ? " Vous avez " + verses(fx.avances) + "." : "") : deA() + (fx.retraits ? " " + f(fx.retraits) + " versés aux associés." : " Aucun versement aux associés cette année.");
      } else if (G) {
        titre = (Math.round(r / 100) ? (perte ? "Perte" : "Bénéfice") + " de " + f(r) : "Résultat à zéro") + ", " + banqueBouge;
        phrase = perte ? (verses(ass) ? "Les associés ont " + verses(ass) + ". " : "") + (hausse ? "D’autres mouvements ont fait monter la banque." : fx.associes > 0 && va < 0 ? "La banque baisse quand même." : deA())
          : Math.round(r / 100) === 0 ? "Ni bénéfice ni perte : les autres mouvements expliquent la banque." : va >= r ? "L’argent en banque a augmenté au moins autant que le bénéfice." : moinsL.length ? "Le bénéfice ne reste pas tout en banque : " + liste(moinsL) + " en prennent une partie.".replace("prennent", moinsL.length > 1 || /s$/.test(moinsL[0]) ? "prennent" : "prend") : "Le bénéfice ne reste pas tout en banque.";
      } else {
        titre = (Math.round(r / 100) ? "Vous avez " + (perte ? "perdu " : "gagné ") + f(r) : "Votre résultat est à zéro") + (fx.retraits ? ", et retiré " + f(fx.retraits) : ", sans rien retirer");
        phrase = fx.retraits && fx.rembourses ? "Vos retraits et l’emprunt remboursé sortent de la banque, mais ne sont pas des charges." : fx.retraits ? "Vos retraits sortent de la banque, mais ne sont pas des charges." : fx.rembourses ? "L’emprunt remboursé sort de la banque, mais n’est pas une charge." : deA();
      }
      var d = { serie: serie(function (m) { return m.flux ? m.flux.cloture : null; }), calcul: sansZero(c), total: va }; if (!sci || l.length > 1) d.cascade = { debut: fx.ouverture, marches: l, fin: fx.cloture };
      if (estExploitant(format)) d.serieRetraits = serie(function (m) { return m.flux ? m.flux.retraits : null; });
      if (!sci && fx.caf !== r) d.mot = (perte ? f(r) + " de perte " : f(r) + " de bénéfice ") + (fx.caf > r === perte ? "− " : "+ ") + f(fx.caf - r) + " d’usure" + (G || fx.caf - r !== x.amortissements ? " et divers" : "") + ", non payés cette année = " + (perte && fx.caf > 0 ? "+ " : "") + f(fx.caf);
      pose(id, titre, phrase, d);
    }
    function patrimoine() {
      if (!n.ouvert) return absent("patrimoine", "Pas d'à-nouveaux : ce que l'on possède et ce que l'on doit ne sont pas connus.");
      var b = n.b, d = b.detail, cp = b.cp, l = [], imm = sci ? "Immeuble" : "Immeubles";
      l.push(calc("", imm, d.immeuble), calc("", bnc && !d.immeuble ? "Matériel" : "Matériel et aménagements", d.materiel), calc("", "Fonds, droits et logiciels", d.incorporel), calc("", "Titres et dépôts versés", d.financier), calc("", "Stocks", d.stocks), calc("", sci ? "Loyers à recevoir" : d.depreciationClients ? "Clients, net des pertes prévues" : "Clients", d.clients),
        calc("", "Impôt à récupérer", d.impotARecuperer), calc("", "Autres sommes à recevoir", d.recevoir), calc("", "Placements", d.placements), d.banque < 0 ? calc("−", "Banque, à découvert", d.banque) : calc("", "Banque", d.banque), calc("−", G ? "Emprunts" : "Emprunt", -d.emprunts));
      if (G) l.push(calc("−", "Fournisseurs", -d.fournisseurs), calc("−", "Salaires, cotisations et impôts dus", -d.fiscalSocial), calc("−", "Avances des associés", -d.associes), calc("−", "Dépôts reçus", -d.depots), calc("−", "Autres dettes", -d.autres));
      else l.push(calc("−", sci ? "Dépôts des locataires" : "Dépôts reçus", -d.depots), calc("−", sci ? "Autres dettes" : "Fournisseurs et autres dettes", -d.fournisseurs - d.fiscalSocial - d.associes - d.autres));
      l.push(calc("−", "Mis de côté pour des risques", -b.provisions)); l = sansZero(l);
      var aQui = G ? " à la société" : sci ? " aux associés" : " à vous", texte = cp < 0 ? "Dettes déduites, il manque " + f(cp) + "." : "Dettes déduites, il reste " + f(cp) + aQui + (sci && fx && fx.apports ? ", dont " + [fx.capital > 0 ? f(fx.capital) + " de capital apportés" : "", fx.avances ? f(fx.avances) + (fx.laisse ? " avancés ou laissés" : " avancés") : ""].filter(Boolean).join(" et ") + " en " + lN + "." : "."), e = { serie: serie(function (m) { return m.ouvert ? m.b.cp : null; }), calcul: l, total: cp, capital: d.capital || null };
      if (sci) { e.avances = fx ? fx.avances : null; if (fx && !fx.apports) texte += " Les associés n’ont pas avancé d’argent cette année."; }
      e.mot = sci ? "C’est une valeur dans les comptes, " + PAS_BANQUE + ". L’immeuble y est à son prix d’achat, usure déduite" : G ? "Ce qui reste à la société : ce qu’elle possède, moins ce qu’elle doit ; " + PAS_BANQUE : "Votre part : ce qui reste, dettes déduites ; " + PAS_BANQUE;
      if (G && C.demiCapital) { e.phraseSansAlerte = texte; if (h.phraseCapital === true) { e.siValide = e.valideCabinet = true; texte = (cp < 0 ? "Dettes déduites, il manque " : "Dettes déduites, il reste ") + f(cp) + ". C’est moins de la moitié du capital de " + f(d.capital) + " : les associés doivent voter, dans les 4 mois qui suivent l’approbation des comptes, pour continuer ou dissoudre la société."; } }
      pose("patrimoine", sci ? "L’immeuble, l’emprunt et ce qui revient aux associés".replace(d.emprunts ? "" : "l’emprunt ", "") : bnc ? (d.emprunts && d.materiel > 0 ? "Votre matériel, votre emprunt, votre banque" : "Ce que vous possédez, ce que vous devez") : G ? "Ce que la société possède, ce qu’elle doit" : "Ce que l’entreprise possède, ce qu’elle doit", texte, e);
    }

    // Cartes : celles du cabinet, trois au plus. Sans choix transmis, celles que les comptes permettent de proposer.
    // Un choix { proposition: clé, quoi, date, rang } reprend une carte proposée : son montant et son sens restent ceux du moteur ;
    // une clé qui n'est plus proposée ne donne pas de carte.
    function decisions() {
      var choix = h.recommandations || h.decisions, l;
      C.propositions = proposees(); C.propositions.forEach(function (p) { p.cle = /^Relouer /.test(p.action) ? "relouer" : p.action; });
      if (Array.isArray(choix)) {
        choix = choix.map(function (c) { if (!c.proposition) return c; var p = C.propositions.filter(function (q) { return q.cle === c.proposition; })[0]; return p && Object.assign({}, p, { quoi: c.quoi || p.quoi, date: c.date || p.date, rang: nul(c.rang) ? p.rang : c.rang, propose: true }); }).filter(Boolean);
        if (choix.length > 3) C.alertes.push("Trois recommandations au plus : les suivantes ne sont pas montrées.");
        l = choix.slice(0, 3).map(function (c) { if (c.propose) return c; var m = nul(c.montant) ? c.chiffre : c.montant, d = c.echeance || c.date || ""; return { id: c.id || "", action: c.titre || c.action || "", quoi: c.texte || c.quoi || "", chiffre: nul(m) ? null : m, date: d || A_FIXER, sens: c.sens || "", pourquoi: c.pourquoi || "", rang: nul(c.rang) ? rangDate(d) : c.rang }; });
      } else l = C.propositions;
      if (!l.length) return absent("decisions", "Aucune décision ni recommandation choisie.");
      pose("decisions", "Vos prochaines décisions", l.length > 1 ? "Une action, un montant, une échéance." : "Une action à décider ensemble.", { cartes: l });
    }
    function proposees() {
      var l = [], un = apres(n.fin, 1), d = n.b.detail, bq = n.ouvert ? d.banque : null, finAn = "fin " + lN, carte = function (action, chiffre, sens, quoi, date, rg, plusDe) { if (l.length < 3) l.push(Object.assign({ action: action, chiffre: chiffre, date: date || A_FIXER, sens: sens, quoi: quoi, rang: nul(rg) ? 999999 : rg }, plusDe || {})); };
      var prevoir = function () { if (bq !== null) carte("Prévoir votre argent sur 12 mois", bq, "En banque " + finAn, "Lister les entrées et les sorties, mois par mois, pour voir venir un manque.", maj(un.texte), un.rang); };
      var fraisFixes = function () { var hs = compare ? x.externes - a.externes : 0, m2 = apres(n.fin, 2); if (Math.round(hs / 100) > 0) carte("Revoir vos frais fixes", x.externes, "Frais de " + lN, "C’est " + f(hs) + " de plus qu’en " + lP + ". Relire chaque contrat, en commençant par le plus gros.", maj(m2.texte), m2.rang, { hausse: hs }); };
      if (G && !perte) {
        var brutC = d.clients + d.depreciationClients, im = n.impot, ma;
        if (n.ouvert && brutC > 0) carte("Relancer les clients", brutC, "Facturés, pas encore reçus", d.depreciationClients > 0 ? "Appeler d’abord les retards. " + f(d.depreciationClients) + " de pertes sont prévues, d’où " + f(d.clients) + " dans vos comptes." : "Appeler d’abord les retards, puis noter la date promise.", "Chaque semaine", 0, { pertePrevue: d.depreciationClients, auBilan: d.clients });
        if (im.charge > 0 && im.resteAPayer > 0) { var qd = apres(n.fin, Math.floor(n.fin / 100) % 100 === 12 ? 5 : 4); carte("Mettre l’impôt de côté", im.resteAPayer, "Reste à payer sur " + lN, "Garder cette somme en banque jusqu’au paiement." + (im.resteAvant ? " Ajouter " + f(im.resteAvant) + " pour l’impôt " + (lP ? "de " + lP : "de l’exercice précédent") + ", pas encore payé." : ""), maj(qd.texte), qd.rang); }
        ma = C.distribuable;
        if (ma > 0 && bq > 0 && !C.fraisEtablissement) carte("Décider du versement aux associés", Math.min(ma, bq), ma > bq ? "Au plus" : "Au plus, après approbation des comptes", (ma > bq ? "Après approbation des comptes, les bénéfices gardés permettent " + f(ma) + ", mais la banque a " + f(bq) + " : c’est elle qui limite, et l’année à venir reste à payer." : "C’est ce que permettent les bénéfices gardés. La banque a " + f(bq) + ", et l’année à venir reste à payer.") + " Ce montant est avant l’impôt de chaque associé.", "", null, { distribuable: ma, banque: bq });
      } else if (G) {
        prevoir();
        if (C.demiCapital && h.phraseCapital === true) carte("Réunir les associés", n.b.cp, "Reste à la société " + finAn, "Moins de la moitié du capital : voter pour continuer ou non, dans les 4 mois qui suivent l’approbation des comptes.", "", null, { siValide: true, valideCabinet: true });
        if (n.ouvert && d.impotARecuperer > 0) carte("Récupérer l’impôt versé d’avance", d.impotARecuperer, "À récupérer " + finAn, "Cette somme est inscrite dans vos comptes. La demander, ou la déduire d’un prochain impôt.");
        fraisFixes();
      } else if (!sci && !perte) {
        var co = x.cotisationsExploitant, re = fx ? fx.retraits : 0;
        if (co > 0) carte("Garder de quoi payer vos cotisations", co, (C.tenue === "tresorerie" ? "Payé en " : "Compté en ") + lN, "Mettre " + f(co / n.mois) + " de côté chaque mois : c’est le montant de " + lN + ", divisé par " + n.mois + ". Si votre bénéfice augmente, vos cotisations augmenteront aussi, avec un rattrapage l’année suivante.", "Dès " + un.texte, un.rang, { parMois: Math.round(co / n.mois) });
        if (re > 0) carte("Fixer un retrait mensuel", Math.round(re / n.mois), "Par mois, en " + lN, f(re) + " retirés en " + lN + ", divisés par " + n.mois + ". Un montant fixe évite les surprises.", "Dès " + un.texte, un.rang);
        if (bq > 0) { var six = apres(n.fin, 6); carte("Préparer le prochain achat de matériel", bq, "En banque " + finAn, "Demander un devis, puis choisir : payer avec cette somme ou emprunter.", maj(six.texte), six.rang); }
      } else if (!sci) {
        if (fx && fx.retraits) carte("Limiter vos retraits", fx.retraits, "Retirés en " + lN, "L’activité a perdu de l’argent. Fixer ensemble un montant par mois.", "Dès " + un.texte, un.rang);
        prevoir(); fraisFixes();
      } else {
        var vide = (n.logements || []).filter(function (z, i) { return z.vide && (lots[i].moisVides || []).indexOf(Math.floor(n.fin / 100) % 100) >= 0; })[0], mois = function (k) { return apres(n.fin, k); };
        if (vide) carte(typo("Relouer le " + min(vide.nom)), lots[n.logements.indexOf(vide)].loyerMensuel, "Par mois, une fois loué", "Publier l’annonce dès maintenant : " + vide.vide + " mois vides ont coûté " + f(vide.perdu) + " en " + lN + ".", maj(mois(2).texte), mois(2).rang, { loyersPerdus: vide.perdu });
        if (fx && fx.avances) carte("Prévoir les avances des associés", fx.avances, (fx.laisse ? "Avancés ou laissés en " : "Avancés en ") + lN, "Décider qui avance, et combien, si les loyers ne suffisent pas.", maj(un.texte), un.rang);
        if (perte && n.echeance) carte("Voir l’échéance avec la banque", n.echeance, "Payés à la banque en " + lN, "Demander des échéances plus basses, ou une pause, le temps que les loyers suffisent.", maj(mois(3).texte), mois(3).rang);
        if (n.attendus) carte("Réviser les loyers selon l’indice", n.attendus, "Loyers d’une année pleine", "Possible si le bail le prévoit, et jamais pour un logement classé F ou G. Par exemple, 1 % de hausse : " + f(n.attendus / 100) + " par an.", "", null, { unPourCent: Math.round(n.attendus / 100) });
        var tf = charge(n.bal, /^63512/), y = Math.floor(n.fin / 100) % 100, oc = apres(n.fin, (22 - y) % 12 || 12), tr = n.frais.filter(function (z) { return z.cle === "Travaux"; })[0];
        if (tf > 0) carte("Garder de quoi payer la taxe foncière", tf, "Taxe de " + lN, "Sans mensualisation, elle se paie en octobre. Garder ce montant sur le compte de la SCI.", maj(oc.texte), oc.rang);
        if (tr && tr.montant > 0 && bq !== null) carte("Chiffrer les prochains travaux", tr.montant, "Travaux de " + lN, "Demander des devis avant de décider : la SCI a " + moins(bq) + " en banque.", maj(mois(6).texte), mois(6).rang, { banque: bq });
      }
      return l;
    }
  }
  // Comptes derrière les cartes proposées : ceux qui donnent leur montant.
  var CARTES = [[/clients/, ["411", "413", "416", "418", "491"]], [/impôt/, ["444"]], [/versement/, ["1068", "11", "12", "512"]], [/argent|achat de matériel/, ["51", "53"]], [/Réunir/, ["10", "11", "12"]], [/frais fixes/, ["606", "61", "62"]], [/cotisations/, ["646"]], [/retrait/, ["108", "455"]],
    [/Relouer|loyers/, ["70", "752"]], [/avances/, ["455"]], [/échéance/, ["164", "661", "1688"]], [/taxe foncière/, ["63512"]], [/travaux/, ["615"]]];
  function comptesDesCartes(l) {
    var r = []; l.forEach(function (c) { CARTES.forEach(function (x) { if (x[0].test(c.action)) x[1].forEach(function (y) { if (r.indexOf(y) < 0) r.push(y); }); }); }); return r.sort();
  }
  function lignesSig(M, cles) {
    return SIG.map(function (s) {
      var o = {}; M.forEach(function (m, i) { var v = s[1] === 0 ? m.g.s[s[0]] : m.g.l[s[0]]; o[cles[i]] = (s[1] === "-" || s[0] === "conso" ? -v : v) || 0; });
      return Object.assign(o, { signe: s[1] || "", libelle: s[2], solde: s[1] === 0 });
    });
  }

  // ---------- 100. SCI à l'impôt sur le revenu : résultat foncier ----------
  function foncier(m, avant, regl, alertes, lib) {
    var X = moteur2072(), a, t, lots, doute, parts = null, as = regl.associes || [];
    if (!X) return { raison: "Calcul du résultat foncier non chargé." };
    try { a = X.analyse(m.lignes, avant ? avant.lignes : null); } catch (e) { return { raison: "Le résultat foncier n'a pas pu être calculé." }; }
    lots = (regl.logements || []).length || X.lotsProposes(a); t = X.tableau(a, {}, [], lots);
    doute = t.hors.filter(function (l) { return l.doute && l.total; });
    if (doute.length || a.nonVentiles.length) {
      alertes.push("Résultat foncier " + lib + " non présenté : " + (doute.length ? "comptes à classer dans l'outil Tableau 2072 (" + doute.map(function (l) { return l.compte; }).join(", ") + ")" : "des sommes dues ou à recevoir n'ont pas de compte d'origine") + ".");
      return { raison: "Des comptes sont à classer pour l'impôt (outil Tableau 2072)." };
    }
    var total = as.reduce(function (s, x) { return s + (+x.part || 0); }, 0);
    if (as.length && total > 0) {
      if (Math.abs(total - 1) > 1e-6 && Math.abs(total - 100) > 1e-4) alertes.push("Les parts des associés ne font pas 100 % : elles ne sont pas présentées.");
      else { var q = X.repartit(t.foncier, as.map(function (x) { return { parts: Math.round(x.part * (total > 2 ? 1e4 : 1e6)) }; }), 1e6); parts = as.map(function (x, i) { return { nom: x.nom || "Associé " + (i + 1), part: total > 2 ? x.part / 100 : x.part, montant: q[i] }; }); }
    }
    return { foncier: t.foncier, forfait: -t.forfait || 0, lots: lots, parts: parts };
  }

  // ---------- 110. Proposition de format ----------
  function propose(exercices) {
    var ex = (exercices || []).map(prepare).filter(function (x) { return x.lignes.length; }).sort(function (a, b) { return b.fin - a.fin; })[0], R = [];
    if (!ex) return { format: "GENERAL", tenue: "engagement", forme: "", nom: "", impotIS: false, raisons: ["Aucune écriture lue."] };
    var l = F.sansCloture(ex.lignes), b = F.balance(l), a = function (re) { return b.some(function (x) { return re.test(x.compte) && (x.debit || x.credit); }); }, t = tenueDe(l), nom = ex.nom, ca = produit(b, /^70/) + produit(b, /^752/), format, forme = "";
    var is = a(/^(695|444)/), societe = a(/^(1061|1013|457|455|644)/), exploitant = a(/^108/) || a(/^646/) && !societe, loyers = produit(b, /^(706|7083|752)/), immeuble = som(l, /^213/) > 0;
    var legale = nom.match(/\b(SASU|SAS|SARL|EURL|SELARL|SELAS|SNC|SA|SCP|SCM)\b/i);
    if (/\bSCI\b/i.test(nom) || immeuble && ca > 0 && loyers >= ca * .9 && !a(/^(60[1-7]|641|707)/)) { format = "SCI"; forme = is ? "SCI à l'impôt sur les sociétés" : "SCI à l'impôt sur le revenu"; R.push(/\bSCI\b/i.test(nom) ? "Le nom contient « SCI »." : "Un immeuble et des loyers font l'essentiel des comptes.", is ? "Un impôt sur les bénéfices est comptabilisé." : "Aucun impôt sur les bénéfices n'est comptabilisé."); }
    else if (legale || is || societe && !a(/^108/)) { format = "GENERAL"; forme = legale ? legale[1].toUpperCase() : ""; R.push(legale ? "Le nom contient « " + legale[1].toUpperCase() + " »." : is ? "Un impôt sur les bénéfices est comptabilisé." : "Des comptes propres aux sociétés sont utilisés."); }
    else if (exploitant) {
      var negoce = a(/^(707|607|3)/);
      format = negoce || t.mode !== "tresorerie" ? "BIC" : "BNC"; forme = format === "BIC" ? "Entreprise individuelle" : "Profession libérale";
      R.push("Le compte de l'exploitant est utilisé.", negoce ? "Des marchandises ou des stocks sont suivis." : format === "BNC" ? "Recettes et dépenses passent directement par la banque, sans stock." : "Les ventes passent par un compte client.");
    } else { format = "GENERAL"; R.push("Rien n'indique un exploitant ni une SCI : à confirmer."); }
    var tenue = t.mode || (format === "BNC" || format === "SCI" ? "tresorerie" : "engagement");
    if (!t.mode) R.push("La façon de tenir les comptes n'est pas nette : à confirmer.");
    return { format: format, tenue: tenue, forme: forme, nom: nom, impotIS: format === "SCI" && is, raisons: R };
  }

  // ---------- 120. Calcul complet ----------
  function calcule(exercices, reglages) {
    var h = reglages || {}, alertes = [], bloquants = [], ex = (exercices || []).map(prepare).sort(function (a, b) { return b.fin - a.fin; }).slice(0, 3), pr = h.format && h.tenue ? null : propose(exercices), format = h.format || pr.format, vide = { donnees: null, alertes: alertes, bloquants: bloquants, comptesParEcran: {}, propositions: [] };
    if (!ex.length) { bloquants.push("Aucune comptabilité ouverte."); return vide; }
    if (/^(GENERAL|BIC|BNC|SCI)$/.test(format) === false) { bloquants.push("Format inconnu : " + format + "."); return vide; }
    h = Object.assign({}, h, { impotIS: format === "SCI" && (nul(h.impotIS) ? /soci[ée]t[ée]s/i.test(h.forme || "") : !!h.impotIS) });
    var o = { sousTraitance: h.sousTraitance, q747: h.q747, nommerTiers: h.nommerTiers };
    // Clés : l'année de clôture ; deux clôtures la même année prennent leur mois.
    function etiquettes(ex) {
      var an = ex.map(function (x) { return String(Math.floor(x.fin / 10000)); }), cles = [], libelles = {};
      ex.forEach(function (x, i) { var deux = an.filter(function (y) { return y === an[i]; }).length > 1, mm = Math.floor(x.fin / 100) % 100, k = deux ? an[i] + "-" + ("0" + mm).slice(-2) : an[i]; while (cles.indexOf(k) >= 0) k += "b"; cles.push(k); libelles[k] = deux ? MOIS[mm - 1] + " " + an[i] : an[i]; });
      return { cles: cles, libelles: libelles };
    }
    var mesures = [], garde = ex.length;
    for (var i = ex.length - 1; i >= 0; i--) {
      var avant = mesures[i + 1] || null, m = mesures[i] = mesure(ex[i], avant, o, format);
      // Deux fois la même période : rien ne dit laquelle est la bonne. Un simple chevauchement écarte la plus ancienne.
      if (avant && ex[i].debut <= ex[i + 1].fin) (ex[i].fin === ex[i + 1].fin ? m : avant).bloquants.push(ex[i].fin === ex[i + 1].fin ? "Deux comptabilités ont la même clôture : elles se chevauchent." : "Sa période chevauche celle de l'exercice suivant.");
    }
    // Un exercice d'avant inutilisable est écarté, et les plus anciens avec lui. Seul un défaut du dernier exercice bloque.
    for (i = ex.length - 1; i > 0; i--) if (mesures[i].bloquants.length) garde = i;
    var E = etiquettes(ex);
    if (garde < ex.length && !mesures[0].bloquants.length) alertes.push("Exercice " + E.libelles[E.cles[garde]] + " écarté" + (garde < ex.length - 1 ? ", et le plus ancien avec lui" : "") + " : " + mesures[garde].bloquants[0] + " La présentation porte sur " + E.cles.slice(0, garde).map(function (k) { return E.libelles[k]; }).join(" et ") + ".");
    ex = ex.slice(0, garde); mesures = mesures.slice(0, garde); E = etiquettes(ex); var cles = E.cles, libelles = E.libelles;
    for (i = ex.length - 1; i >= 0; i--) {
      var lib = libelles[cles[i]]; avant = mesures[i + 1] || null; m = mesures[i];
      if (avant && !m.suit) m.alertes.push("Cet exercice ne suit pas directement le précédent.");
      if (avant && m.suit && m.ouvert && avant.ouvert && m.bo) {
        // Ouverture et clôture précédente : mêmes soldes, compte par compte ; le résultat peut avoir changé de compte.
        var dif = ["immobilise", "circulant", "cp", "provisions", "dettes"].filter(function (k) { return m.bo[k] !== avant.b[k]; });
        if (dif.length) m.alertes.push("L'ouverture ne reprend pas exactement la clôture précédente" + (m.bo.cp !== avant.b.cp ? " : écart de " + exact(m.bo.cp - avant.b.cp) + " sur ce qui revient " + (format === "GENERAL" ? "à la société" : "au propriétaire") : m.bo.detail.banque !== avant.b.detail.banque ? " : écart de " + exact(m.bo.detail.banque - avant.b.detail.banque) + " en banque" : "") + ".");
      }
      if (!i) m.bloquants.forEach(function (t) { bloquants.push("Exercice " + lib + " : " + t); });
      m.alertes.concat(i ? [] : m.alertesBanque || []).forEach(function (t) { alertes.push((ex.length > 1 ? lib + " : " : "") + t); });
    }
    if (bloquants.length) return vide;

    var n = mesures[0], p = mesures[1], sci = format === "SCI";
    mesures.forEach(function (x, i) {
      x.plat = aPlat(x, format); x.frais = frais(x.bal, o, sci, sci || format === "BNC"); x.avantImpot = x.g.s.rcai + x.g.s.exc + x.g.l.part;
      if (sci && !h.impotIS) { x.foncier = foncier(x, mesures[i + 1] && x.suit ? mesures[i + 1] : null, h, i ? [] : alertes, libelles[cles[i]]); if (i && h.logements && x.foncier.lots !== h.logements.length) x.foncier = { raison: "" }; }
    });
    var C = { mesures: mesures, cles: cles, format: format, reglages: h, alertes: alertes, lib: function (i) { return libelles[cles[i]]; }, nom: typo(h.nom || n.nom), forme: typo(nul(h.forme) ? pr ? pr.forme : "" : h.forme), tenue: h.tenue || pr.tenue, foncier: n.foncier };
    var tp = p && n.tenue.mode && p.tenue.mode && n.tenue.mode !== p.tenue.mode;
    C.comparable = !!p && n.mois === p.mois && !tp;
    if (p && n.mois !== p.mois) alertes.push("Durées différentes (" + n.mois + " et " + p.mois + " mois) : aucune variation n'est calculée.");
    if (tp) alertes.push("La façon de tenir les comptes change entre les deux exercices : aucune variation n'est calculée.");
    if (n.tenue.mode && n.tenue.mode !== C.tenue) alertes.push("Les écritures ressemblent à une tenue " + (n.tenue.mode === "tresorerie" ? "en recettes et dépenses" : "en créances et dettes") + ", pas à celle choisie.");
    C.partFrais = function (m, cle) { var x = m.frais.filter(function (z) { return z.cle === cle; })[0]; return x ? x.montant : 0; };
    C.trois = (sci ? n.frais.filter(function (z) { return z.cle !== "Autres frais"; }).sort(function (a, b) { var q = ["Travaux", "Gestion", "Assurance", "Copropriété"]; return q.indexOf(a.cle) - q.indexOf(b.cle); }) : n.frais.filter(function (z) { return z.montant > 0; }).slice(0, 3));
    C.nomTaxes = sci && mesures.every(function (m) { return charge(m.bal, /^63512/) === m.plat.taxes; }) ? "Taxe foncière" : "Impôts et taxes";
    // Rémunération du dirigeant : compte 644, ou montant saisi ({ cle: montant }, ou un nombre pour le dernier exercice).
    C.dirigeant = function (i) { var s = h.dirigeant, v = s && typeof s === "object" ? s[cles[i]] : i ? null : s; if (v > 0) return v; v = charge(mesures[i].bal, /^644/); return v > 0 ? v : null; };
    C.dirigeants = function () { var r = {}; cles.forEach(function (k, i) { r[k] = C.dirigeant(i); }); return r; };
    var b = n.b, d = b.detail;
    if (format === "GENERAL") {
      // Bénéfices que la loi permet de verser : résultat, report et réserves libres, moins la dotation à la réserve légale (5 %, jusqu'à 10 % du capital).
      // Base de la dotation : le bénéfice, moins les pertes antérieures. Les autres réserves ne les effacent pas.
      var ben = n.g.net + Math.min(0, d.report), dot = ben > 0 ? Math.min(Math.round(ben * .05), Math.max(0, Math.round(d.capital / 10) - d.reserveLegale)) : 0;
      C.distribuable = n.ouvert ? d.libres + n.g.net - dot : null;
      var sansRegle = /\b(SNC|SCP|SCM|SCI|GIE)\b|nom collectif|soci[ée]t[ée] civile/i.test(C.forme + " " + C.nom);   // la règle de la moitié du capital ne vise pas ces formes
      C.fraisEtablissement = som(n.lignes, /^(20|280|290)[13]/) !== 0;
      if (C.fraisEtablissement) alertes.push("Frais d'établissement ou de développement non amortis : aucun dividende possible, sauf réserves libres au moins égales (C. com., art. R. 123-187).");
      C.demiCapital = !sansRegle && n.ouvert && d.capital > 0 && b.cp * 2 < d.capital;
      if (C.demiCapital) alertes.push("Ce qui reste à la société (" + exact(b.cp) + (b.cp < 0 ? ", en négatif" : "") + ") est inférieur à la moitié du capital (" + exact(d.capital) + ")." + (h.phraseCapital === true ? "" : " La phrase destinée au client est masquée : vous pouvez l'activer."));
      if (d.avancesDebit) alertes.push("Un compte courant d'associé ou de groupe (45) est débiteur de " + exact(d.avancesDebit) + " : la société lui a avancé de l'argent. À vérifier avant le rendez-vous.");
      if (!n.impot.charge && n.avantImpot > 0) alertes.push("Bénéfice sans impôt comptabilisé : déficits antérieurs, exonération ou écriture à passer.");
      if (n.impot.charge > 0 && !n.impot.prouve) alertes.push("Le paiement de l'impôt ne se lit pas entièrement dans le compte 444" + (n.impot.ecart ? " (" + exact(n.impot.ecart) + " d'autres mouvements)" : "") + " : « payé » et « reste à payer » ne sont pas montrés.");
      if (n.impot.resteAvant) alertes.push("L'impôt de l'exercice précédent, " + exact(n.impot.resteAvant) + ", n'est pas payé à la clôture : il est montré à part.");
    } else {
      if (n.plat.impot && !h.impotIS) alertes.push("Un impôt sur les bénéfices (69) est comptabilisé, alors que ce format n'en a pas : " + exact(n.plat.impot) + ".");
      if (h.impotIS && !n.plat.impot && n.g.net > 0) alertes.push("SCI à l'impôt sur les sociétés : bénéfice sans impôt comptabilisé. Aucun montant d'impôt n'est estimé.");
      if (estExploitant(format) && !n.plat.cotisationsExploitant) alertes.push("Aucune cotisation personnelle au compte 646 : vérifiez qu'elles ne sont pas dans un autre compte.");
    }
    if (d.banque < 0 && n.ouvert) alertes.push("La banque est à découvert à la clôture : " + exact(d.banque) + ".");

    var S = ecrans(C), annees = {}, duree = {}, debut = {}, fin = {}, masques = h.masques || [], ordre = h.ordre || [];
    mesures.forEach(function (x, i) {
      var k = cles[i], a = annees[k] = annee(x, format, o, h); duree[k] = x.mois; debut[k] = String(x.debut); fin[k] = String(x.fin);
      if (format !== "GENERAL") {
        C.trois.forEach(function (t) { a.frais[t.nom] = C.partFrais(x, t.cle); });
        var r = x.plat.externes - C.trois.reduce(function (s, t) { return s + C.partFrais(x, t.cle); }, 0); if (r) a.frais["Autres frais"] = r;
      }
      if (sci) Object.assign(a, { loyersAttendus: i || !x.attendus ? null : x.attendus, moisVides: i || !x.logements ? null : x.logements.reduce(function (s, l) { return s + l.vide; }, 0), logements: i || !x.logements ? null : x.logements.map(function (l) { return { nom: l.nom, loue: l.loue }; }),
        forfait2072: x.foncier && !x.foncier.raison && !nul(x.foncier.forfait) ? x.foncier.forfait : null, resultatFoncier: x.foncier && !nul(x.foncier.foncier) ? x.foncier.foncier : null, parts: x.foncier && x.foncier.parts || null });
      if (!i && estExploitant(format) && +h.cotisationsRattrapage > 0) a.dontRegularisationSaisie = +h.cotisationsRattrapage;
    });
    var l = S.ecrans.filter(function (e) { return e.id === "couverture" || masques.indexOf(e.id) < 0; }), place = function (e, i) { var k = ordre.indexOf(e.id); return e.id === "couverture" ? -1 : k < 0 ? ordre.length + i : k; };
    if (ordre.length) l = l.map(function (e, i) { return [place(e, i), e]; }).sort(function (a, b) { return a[0] - b[0]; }).map(function (x) { return x[1]; });
    var par = {};
    l.forEach(function (e, i) { e.n = i + 1; if (h.pourquoi && h.pourquoi[e.id]) e.pourquoi = h.pourquoi[e.id]; par[e.id] = MOTS[e.id][1].slice(); });
    if (par.decisions) par.decisions = comptesDesCartes(Array.isArray(h.recommandations || h.decisions) ? (l.filter(function (e) { return e.id === "decisions"; })[0] || { cartes: [] }).cartes.filter(function (c) { return c.propose; }) : C.propositions); l.forEach(function (e) { if (e.id === "decisions") e.comptes = par.decisions.join(", "); });
    var donnees = { format: format, tenue: C.tenue, nom: C.nom, forme: C.forme, exercices: cles, libelles: libelles, durees: duree, debut: debut, fin: fin, ecrans: l, absents: S.absents, annees: annees,
      moisCivils: cles.reduce(function (t, k, i) { t[k] = mesures[i].civils; return t; }, {}), mention: estExploitant(format) ? h.comptesApprouves === true ? "Comptes définitifs" : "Projet de comptes, à valider ensemble" : h.comptesApprouves === true ? "Comptes approuvés" : "Projet de comptes, non approuvés" };
    if (sci) donnees.impotIS = h.impotIS;
    if (h.cabinet) donnees.cabinet = { nom: h.cabinet.nom || "", logo: h.cabinet.logo || "" };
    return { donnees: donnees, alertes: alertes.filter(function (t, i) { return alertes.indexOf(t) === i; }), bloquants: bloquants, comptesParEcran: par, propositions: C.propositions || [] };
  }

  var api = { propose: propose, calcule: calcule, SIG: SIG, compteConnu: function (c) { return !classe67(String(c)) || CONNUS.test(String(c)); } };
  if (NODE) module.exports = api; else racine.MoteurPresentation = api;
})(typeof self !== "undefined" ? self : this);
