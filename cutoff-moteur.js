// Moteur de l'outil Abonnement (ex-Cutoff, cutoff.html) : périodes lues dans les libellés d'un FEC, répartition des
// charges et des produits mois par mois par un compte 4886 propre à chaque cycle, et reconnaissance
// des étalements déjà comptabilisés. Reprend les règles de « Cutter » (anciens-outils/etalement.html) :
// comptes 4886 par cycle, libellés « Transfert - … - CODE » et « … - AAAA/MM - CODE », code en pièce.
//
// Montants en centimes, signés débit moins crédit. Dates { a, m, j }. Le fichier ne touche pas à la
// page : il sert au navigateur (window.MoteurCutoff) comme à node (scripts/controle-cutoff.js).
(function (racine) {
  "use strict";

  // Cycle du compte, d'après ses 3 premiers chiffres (table de « Cutter ») ; K par défaut.
  var CYCLES = [
    ["B1", "B. Trésorerie", "627 658 661 664 665 666 667 668 686"],
    ["C1", "C. Achats", "601 602 604 605 607 608 609"],
    ["D1", "D. Charges", "606 611 612 613 614 615 616 617 618 619 622 623 624 625 626 628 629 651"],
    ["E1", "E. Ventes", "654 701 702 703 704 705 706 707 708 709 740 741 742 751 752 753 755 758 761 762 763 764 765 766 767 768 771 772 775 777 778 781 786 787 791 796 797"],
    ["F1", "F. Stocks", "603 713"],
    ["G1", "G. Immobilisations", "675 681 721 722"],
    ["H1", "H1. Personnel", "621 631 633 641 645 647 648 691"],
    ["H2", "H2. Direction", "644 646 653"],
    ["I1", "I. État", "635 637 695 696 698 699"],
    ["J1", "J. Capitaux", ""],                       // aucun compte 6 ou 7 : gardé pour la liste complète
    ["K1", "K. Autres", "655 671 672 678 687"]
  ];
  var PAR_RACINE = {}, NOMS = {};
  CYCLES.forEach(function (c) { NOMS[c[0]] = c[1]; c[2].split(" ").filter(Boolean).forEach(function (r) { PAR_RACINE[r] = c[0]; }); });
  function cycle(compte) { return PAR_RACINE[String(compte).slice(0, 3)] || "K1"; }
  function nomCycle(c) { return NOMS[c] || NOMS.K1; }
  // Intitulé du compte 4886 d'un cycle dans les dossiers : « DASH - Cycle D. Charges ».
  function intitule(c) { return "DASH - Cycle " + nomCycle(c); }
  function contrepartie(compte) { return "4886" + cycle(compte); }

  // ---------- Dates ----------
  function deux(n) { return (n < 10 ? "0" : "") + n; }
  function rang(d) { return d ? d.a * 10000 + d.m * 100 + d.j : 0; }
  function mois(d) { return d.a * 12 + d.m - 1; }                       // numéro de mois absolu
  function deMois(n, j) { return { a: Math.floor(n / 12), m: n % 12 + 1, j: j || 1 }; }
  function joursDuMois(a, m) { return new Date(Date.UTC(a, m, 0)).getUTCDate(); }
  function finDeMois(d) { return { a: d.a, m: d.m, j: joursDuMois(d.a, d.m) }; }
  function valide(d) { return d.m >= 1 && d.m <= 12 && d.j >= 1 && d.j <= joursDuMois(d.a, d.m); }
  function veille(d) {
    var t = new Date(Date.UTC(d.a, d.m - 1, d.j - 1));
    return { a: t.getUTCFullYear(), m: t.getUTCMonth() + 1, j: t.getUTCDate() };
  }
  function dateFr(d) { return d ? deux(d.j) + "/" + deux(d.m) + "/" + d.a : ""; }
  // Fin d'une période de n mois entiers : 15/03/2026 et 12 mois -> 14/03/2027.
  function finApres(debut, n) {
    var k = mois(debut) + n, a = Math.floor(k / 12), m = k % 12 + 1;
    return debut.j > joursDuMois(a, m) ? { a: a, m: m, j: joursDuMois(a, m) - 1 } : veille({ a: a, m: m, j: debut.j });
  }

  // Dates d'un libellé : jj/mm/aa, jj/mm/aaaa, jj.mm.aa, jj.mm.aaaa (ou avec des tirets), jjmmaa et
  // jjmmaaaa. Une année hors de [centre - 5 ; centre + 10] est écartée : c'est un numéro, pas une date.
  function dates(libelle, centre) {
    var t = String(libelle || ""), liste = [], m;
    var re = /(\d{1,2})([\/.\-])(\d{1,2})\2(\d{4}|\d{2})|\d+/g;
    while ((m = re.exec(t))) {
      var avant = t.charAt(m.index - 1), apres = t.charAt(m.index + m[0].length), d = null, serre = false;
      if (m[2]) {
        // « 101.01.26 » ou « 01.01.2026123 » : morceau d'un numéro. La recherche repart après le premier chiffre lu.
        if (/\d/.test(avant) || /\d/.test(apres)) { re.lastIndex = m.index + m[1].length; continue; }
        d = { j: +m[1], m: +m[3], a: +m[4] };
      } else if (m[0].length === 6 || m[0].length === 8) {
        d = { j: +m[0].slice(0, 2), m: +m[0].slice(2, 4), a: +m[0].slice(4) };
        serre = /[A-Za-zÀ-ÿ0-9]/.test(avant + apres);                // « FA010126 » : ne compte que dans une période
      } else continue;
      if (d.a < 100) d.a += 2000;
      if (!valide(d) || (centre && (d.a < centre - 5 || d.a > centre + 10))) continue;
      liste.push({ date: d, index: m.index, longueur: m[0].length, serre: serre });
    }
    return liste;
  }

  // Période d'un libellé : deux dates qui se suivent, séparées par « au », « à », un tiret ou une
  // simple espace ; la première peut être sans année (« 01/04 au 30/06/2026 »).
  // Renvoie { debut, fin, index, longueur }, avec incoherente: true si la fin précède le début, ou null.
  var LIEN = /^\s*(?:au|a|à|jusqu['’]?\s?au|-|–|—|>|→|\s)\s*$/i;
  function periode(libelle, centre) {
    var t = String(libelle || ""), l = dates(t, centre), rejet = null;
    for (var i = 0; i < l.length; i++) {
      var x = l[i], p = null;
      if (l[i + 1] && LIEN.test(t.slice(x.index + x.longueur, l[i + 1].index))) {
        var y = l[i + 1];
        p = { debut: x.date, fin: y.date, index: x.index, longueur: y.index + y.longueur - x.index };
      } else {
        var c = /(?:^|[^\d\/.\-])((\d{1,2})[\/.](\d{1,2})\s*(?:au|à)\s*)$/i.exec(t.slice(0, x.index));
        if (c) {
          var d = { j: +c[2], m: +c[3], a: x.date.a };
          if (d.m * 100 + d.j > x.date.m * 100 + x.date.j) d.a--;
          if (valide(d)) p = { debut: d, fin: x.date, index: x.index - c[1].length, longueur: x.longueur + c[1].length };
        }
      }
      if (!p) continue;
      if (rang(p.fin) >= rang(p.debut) && mois(p.fin) - mois(p.debut) < 120) return p;
      p.incoherente = true;
      rejet = rejet || p;
    }
    return rejet;
  }

  // ---------- Répartition ----------
  // Poids de chaque mois : 1 pour un mois entier, sinon jours couverts ÷ jours du mois. Un contrat du
  // 01/01 au 31/12 donne douze parts égales. Renvoie [{ n (mois absolu), poids }].
  function poids(debut, fin) {
    var l = [];
    for (var n = mois(debut); n <= mois(fin); n++) {
      var d = deMois(n), nb = joursDuMois(d.a, d.m);
      var du = n === mois(debut) ? debut.j : 1, au = n === mois(fin) ? fin.j : nb;
      l.push({ n: n, poids: (au - du + 1) / nb });
    }
    return l;
  }
  // Durée affichée, en mois (12 ; 12,5).
  function duree(debut, fin) {
    return Math.round(poids(debut, fin).reduce(function (t, p) { return t + p.poids; }, 0) * 10) / 10;
  }
  // Parts mensuelles d'un montant. o : { ouverture, cloture, apres (écrire aussi après la clôture),
  // finMois (dater en fin de mois) }. Le dernier mois absorbe l'arrondi. Les mois d'avant l'exercice sont
  // regroupés sur son premier mois ; ceux d'après la clôture restent en 4886 sauf o.apres.
  // Renvoie { parts: [{ date, a, m, montant }], anterieur, posterieur }.
  function repartit(montant, debut, fin, o) {
    var l = poids(debut, fin), total = l.reduce(function (t, p) { return t + p.poids; }, 0), cumul = 0;
    var r = { parts: [], anterieur: 0, posterieur: 0 };
    l.forEach(function (p, i) {
      var part = i === l.length - 1 ? montant - cumul : Math.round(montant * p.poids / total);
      cumul += part;
      var n = p.n, no = mois(o.ouverture);
      if (n > mois(o.cloture)) { r.posterieur += part; if (!o.apres) return; }
      if (n < no) { r.anterieur += part; n = no; }
      var d = deMois(n), jour = o.finMois ? finDeMois(d) : n === mois(debut) ? { a: d.a, m: d.m, j: debut.j } : d;
      // Jamais hors de l'exercice quand il s'ouvre ou se ferme en cours de mois.
      if (n === no && rang(jour) < rang(o.ouverture)) jour = o.ouverture;
      if (n === mois(o.cloture) && rang(jour) > rang(o.cloture)) jour = o.cloture;
      var derniere = r.parts[r.parts.length - 1];
      if (derniere && derniere.n === n) derniere.montant += part;
      else r.parts.push({ n: n, a: d.a, m: d.m, date: jour, montant: part });
    });
    return r;
  }

  // ---------- Codes et libellés ----------
  // Même calcul que MiniOutils.code6 : six caractères, majuscules et chiffres.
  function code6(texte) {
    var h = 7;
    for (var i = 0; i < texte.length; i++) h = (h * 131 + texte.charCodeAt(i)) % 2176782336;
    return ("00000" + h.toString(36).toUpperCase()).slice(-6);
  }
  // Libellé de base des écritures : celui de la pièce sans sa période, 40 caractères au plus, pour que
  // le mois et le code tiennent dans la zone de libellé du logiciel.
  function libelleBase(libelle, p) {
    var t = String(libelle || "");
    if (p && p.longueur) t = t.slice(0, p.index).replace(/(^|\s)(du|periode|période|pér\.?|per\.?)\s*:?\s*$/i, " ") + " " + t.slice(p.index + p.longueur);
    t = t.replace(/[\t\r\n]+/g, " ").replace(/\(\s*\)/g, " ").replace(/\s+/g, " ").replace(/^[\s\-–:,;]+|[\s\-–:,;]+$/g, "");
    return t.slice(0, 40).trim() || "Charge à répartir";
  }

  // ---------- Étalements déjà comptabilisés ----------
  // Une ligne sur un 4886 ou un 4887 dont le libellé finit par « - CODE » (ou dont la pièce est ce code,
  // si le logiciel a coupé le libellé) désigne un étalement ; toutes les lignes de même code en font partie.
  function codeDe(l) { var m = /\s-\s*([A-Z0-9]{6})\s*$/.exec(l.libelle || ""); return m ? m[1] : ""; }
  function reconnait(lignes) {
    var parCode = {}, liste = [], codes = new Map();
    lignes.forEach(function (l) {
      if (!/^488[67]/.test(l.compte)) return;
      var piece = String(l.piece || "").trim();
      var c = codeDe(l) || (/^[A-Z0-9]{6}$/.test(piece) && /^(Transfert|Estimation|Reprise estimation) - | - \d{4}\/\d{2}/.test(l.libelle || "") ? piece : "");
      if (!c || parCode[c]) return;
      liste.push(parCode[c] = { code: c, compte: "", contrepartie: l.compte, libelle: "", transfert: 0, repris: 0, mois: 0, attente: 0, source: null, dateTransfert: null,
        prevu: false, fnp: false, parMois: {} });
    });
    lignes.forEach(function (l) {
      var c = codeDe(l), e = parCode[c] || parCode[c = String(l.piece || "").trim()];
      if (!e || !/^([67]|488[67])/.test(l.compte)) return;
      codes.set(l, c);
      var mt = l.debit - l.credit;
      if (/^(Estimation|Reprise estimation) - /.test(l.libelle)) e.prevu = true;
      if (/^Reprise estimation - FNP/.test(l.libelle)) e.fnp = true;
      if (/^488/.test(l.compte)) { e.attente += mt; return; }
      e.compte = e.compte || l.compte;
      if (/^Transfert - /.test(l.libelle)) { e.transfert -= mt; e.dateTransfert = l.date; }
      else if (/^Reprise estimation - /.test(l.libelle)) e.repris += mt;
      else { e.repris += mt; e.mois++; e.parMois[mois(l.date)] = (e.parMois[mois(l.date)] || 0) + mt; }
      if (!e.libelle) e.libelle = l.libelle.replace(/^(Transfert|Estimation|Reprise estimation) - /, "").replace(/\s-\s*[A-Z0-9]{6}\s*$/, "").replace(/\s-\s*\d{4}\/\d{2}\s*$/, "");
    });
    // Facture étalée sous le code de son estimation : l'étalement est réel, plus rien n'est en attente de facture.
    liste.forEach(function (e) { if (e.transfert) e.prevu = false; });
    return { liste: liste, codes: codes, parCode: parCode };
  }

  // ---------- Analyse ----------
  // lignes : lignes du FEC (fec-moteur.js) sans les écritures de clôture. Renvoie
  // { lignes: [{ l, compte, montant, code, periode, dates, etalement (code reconnu) }], etalements }.
  // Le code d'une ligne vient de ce qu'elle est (date, compte, pièce, libellé, montant), pas de la période
  // retenue : l'étalement est reconnu au FEC suivant même si la période a été corrigée.
  function analyse(lignes, centre) {
    var rec = reconnait(lignes), vus = {}, liste = [];
    lignes.forEach(function (l) {
      if (!/^[67]/.test(l.compte)) return;
      var x = { l: l, compte: l.compte, montant: l.debit - l.credit, code: "", periode: null, dates: [], etalement: rec.codes.get(l) || "", dejaEtalee: "", prevu: false, estimation: "" };
      x.prevu = !!x.etalement && rec.parCode[x.etalement].prevu;
      if (!x.etalement) {
        var cle = ["cutoff", rang(l.date), l.compte, l.piece, l.libelle, x.montant].join("|");
        vus[cle] = (vus[cle] || 0) + 1;
        x.code = code6(cle + "|" + vus[cle]);
        x.periode = periode(l.libelle, centre);
        x.dates = dates(l.libelle, centre).filter(function (d) { return !d.serre; });
        if (rec.parCode[x.code]) { x.dejaEtalee = x.code; rec.parCode[x.code].source = x; }
      }
      liste.push(x);
    });
    // Étalement au code différent (saisi avec « Cutter ») : la pièce d'origine est celle du même compte,
    // de même date et de même montant.
    rec.liste.forEach(function (e) {
      if (e.source || !e.transfert) return;
      var x = liste.filter(function (y) {
        return !y.etalement && !y.dejaEtalee && y.compte === e.compte && y.montant === e.transfert && rang(y.l.date) === rang(e.dateTransfert);
      })[0];
      if (x) { x.dejaEtalee = e.code; e.source = x; }
    });
    return { lignes: liste, etalements: rec.liste, parCode: rec.parCode };
  }

  // Lignes d'une écriture à deux comptes. mt > 0 : débit du premier compte, crédit du second.
  function paire(liste, code, date, libelle, mt, premier, second) {
    if (!mt) return;
    var d = mt > 0 ? premier : second, c = mt > 0 ? second : premier, a = Math.abs(mt), cp = /^488/.test(d);
    [cp ? [d, a, null] : [c, null, a], cp ? [c, null, a] : [d, a, null]].forEach(function (v, i) {
      liste.push({ date: dateFr(date), jour: date, piece: code, compte: v[0], libelle: libelle + " - " + code, debit: v[1], credit: v[2], debut: i === 0 });
    });
  }

  // Étalement d'une ligne sur une période. Renvoie { parts, anterieur, posterieur, sansEffet, ecritures }.
  // sansEffet : tout le montant revient sur le mois où il est déjà comptabilisé.
  // est, facultatif : estimation déjà comptabilisée pour cette facture (un élément de « etalements »).
  // Les mois d'avant la réception ne sont alors pas touchés : l'estimation est reprise et le réel cumulé
  // est passé à la date de la facture, qui porte ainsi l'écart. r.estimation = { code, total, reprises,
  // cumul (réel passé au mois de réception), repriseReception }.
  function etale(x, debut, fin, o, est) {
    var r = repartit(x.montant, debut, fin, o), cp = contrepartie(x.compte), base = libelleBase(x.l.libelle, x.periode);
    if (est && est.attente) {
      var nr = mois(x.l.date), jour = o.finMois ? finDeMois(x.l.date) : x.l.date, cumul = 0, reprises = [], avant = 0;
      if (rang(jour) > rang(o.cloture)) jour = o.cloture;
      var suite = r.parts.filter(function (p) { if (p.n > nr) return true; cumul += p.montant; return false; });
      r.parts = (cumul ? [{ n: nr, a: x.l.date.a, m: x.l.date.m, date: jour, montant: cumul }] : []).concat(suite);
      Object.keys(est.parMois).map(Number).sort(function (a, b) { return a - b; }).forEach(function (n) {
        if (n <= nr || !est.parMois[n]) return;
        var dn = deMois(n), je = o.finMois ? finDeMois(dn) : dn;
        if (rang(je) > rang(o.cloture)) je = o.cloture;
        reprises.push({ n: n, date: je, montant: est.parMois[n] });
        avant += est.parMois[n];
      });
      // Au mois de réception : tout le reste de l'estimation (solde du 4886, au signe près).
      if (-est.attente - avant) reprises.unshift({ n: nr, date: jour, montant: -est.attente - avant });
      r.estimation = { code: est.code, total: -est.attente, reprises: reprises, cumul: cumul, repriseReception: -est.attente - avant };
    }
    r.sansEffet = !r.estimation && ( x.montant === 0 || (r.parts.length === 1 && r.parts[0].montant === x.montant && r.parts[0].n === mois(x.l.date)));
    r.contrepartie = cp;
    r.ecritures = [];
    // Une seule pièce par étalement : la facture reprend le code de son estimation, s'il y en a une.
    var code = r.code = r.estimation ? est.code : x.code;
    if (r.sansEffet) return r;
    var ecrit = function (date, libelle, mt, premier, second) { paire(r.ecritures, code, date, libelle, mt, premier, second); };
    ecrit(x.l.date, "Transfert - " + base, x.montant, cp, x.compte);
    if (r.estimation) r.estimation.reprises.forEach(function (p) { paire(r.ecritures, est.code, p.date, "Reprise estimation - " + (est.libelle || base), p.montant, cp, x.compte); });
    r.parts.forEach(function (p) { ecrit(p.date, base + " - " + p.a + "/" + deux(p.m), p.montant, x.compte, cp); });
    return r;
  }
  // Effet des écritures sur le compte de charge ou de produit, jusqu'à une date comprise.
  function effet(x, r, limite) {
    if (r.sansEffet) return { transfert: 0, repris: 0, net: 0 };
    var s = rang(limite), t = rang(x.l.date) <= s ? x.montant : 0;
    var repris = r.parts.reduce(function (c, p) { return c + (rang(p.date) <= s ? p.montant : 0); }, 0);
    if (!r.estimation) return { transfert: t, repris: repris, net: repris - t };
    var reprise = r.estimation.reprises.reduce(function (c, p) { return c + (rang(p.date) <= s ? p.montant : 0); }, 0);
    return { transfert: t, repris: repris, reprise: reprise, net: repris - t - reprise };
  }

  // ---------- Factures attendues, d'après le FEC N-1 ----------
  // Fournisseur de chaque ligne, lu sur le compte 40 de son écriture (à appeler sur le FEC entier) ;
  // regul : écriture de régularisation (486, 487, 408, 4886) sans fournisseur ni banque, qui n'est pas une facture.
  function poseTiers(lignes) {
    var par = {}, cle = function (l) { return l.journal + "\u0001" + (l.num || rang(l.date) + "|" + l.piece); };
    lignes.forEach(function (l) {
      var e = par[cle(l)] = par[cle(l)] || { tiers: {}, regul: false, reel: false };
      if (/^40[^89]/.test(l.compte) || /^F/i.test(l.compte)) {
        e.reel = true;
        var t = l.aux || (/^40\d0*$/.test(l.compte) ? "" : l.compte);
        if (t) e.tiers[t] = l.auxLib || l.compteLib || t;
      } else if (/^(5|42|45|46)/.test(l.compte)) e.reel = true;
      else if (/^(408|48[678])/.test(l.compte)) e.regul = true;
    });
    // Montant de la facture : ses lignes 6 et 7 réunies, hors taxes (une facture se ventile sur plusieurs comptes).
    var totaux = {}, cleF = function (l) { return l.piece ? l.journal + "\u0001" + rang(l.date) + "\u0001" + l.piece : ""; };
    lignes.forEach(function (l) { if (/^[67]/.test(l.compte) && cleF(l)) totaux[cleF(l)] = (totaux[cleF(l)] || 0) + l.debit - l.credit; });
    lignes.forEach(function (l) {
      if (/^[67]/.test(l.compte)) l.facture = Math.abs(cleF(l) ? totaux[cleF(l)] : l.debit - l.credit);
      var e = par[cle(l)], t = Object.keys(e.tiers);
      l.tiers = t.length === 1 ? t[0] : "";
      l.tiersLib = l.tiers ? e.tiers[l.tiers] : "";
      l.regul = e.regul && !e.reel;
    });
    return lignes;
  }

  // Ressemblance de deux libellés, de 0 à 1 : mots communs, sans chiffres, mois ni mots vides.
  var VIDES = /^(facture|fact|periode|annee|annuel|annuelle|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|pour|les|des|par|sur|avec|sas|sarl|estimation)$/;
  function mots(t) {
    var vu = {};
    return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z]+/).filter(function (w) {
      if (w.length < 3 || VIDES.test(w) || vu[w]) return false;
      return (vu[w] = true);
    });
  }
  function ressemble(a, b) {
    var x = mots(a), y = mots(b);
    if (!x.length || !y.length) return 0;
    return x.filter(function (w) { return y.indexOf(w) !== -1; }).length / Math.min(x.length, y.length);
  }
  function jours(d) { return Math.round(Date.UTC(d.a, d.m - 1, d.j) / 864e5); }
  function dateDe(n) { var t = new Date(n * 864e5); return { a: t.getUTCFullYear(), m: t.getUTCMonth() + 1, j: t.getUTCDate() }; }
  function lendemain(d) { return dateDe(jours(d) + 1); }
  function commun(p, q) { return Math.max(0, Math.min(jours(p.fin), jours(q.fin)) - Math.max(jours(p.debut), jours(q.debut)) + 1); }
  // Même jour, n mois plus tard ; une fin de mois reste une fin de mois.
  function decale(d, n) {
    var c = deMois(mois(d) + n), nb = joursDuMois(c.a, c.m);
    c.j = d.j === joursDuMois(d.a, d.m) ? nb : Math.min(d.j, nb);
    return c;
  }
  // Comptes où une facture unique sans période peut cacher un abonnement annuel.
  var ABONNES = /^(611|612|613|614|6156|616|618|626|628|651)/;

  // Ligne N-1 utile à la recherche : une période, ou un compte d'abonnement.
  // Montant de la facture d'une ligne ; à défaut (dossier enregistré avant la 1.160.0), celui de la ligne.
  function montantFacture(l) { return typeof l.facture === "number" ? l.facture : Math.abs(l.debit - l.credit); }
  function utileN1(l, centre) { return ABONNES.test(l.compte) || !!periode(l.libelle, centre); }
  function semblable(p, x) {
    if (p.compte !== x.compte || (p.montantN1 > 0) !== (x.montant > 0)) return -1;
    var s = ressemble(p.libelle, x.l.libelle);
    if (p.tiers && x.l.tiers) return p.tiers === x.l.tiers ? 1 + s : -1;
    return s >= 0.6 ? s : -1;           // « Assurance cyber » n'est pas « Assurance véhicule »
  }
  // n : analyse du FEC de l'exercice ; p : analyse du FEC N-1, ou null ; o : { ouverture, cloture }.
  // Une facture N-1 qui couvre plusieurs mois est attendue un an plus tard (ou à la suite, au-delà de
  // douze mois) si elle touche l'exercice. Les factures reçues, et celles de N-1 qui couvrent déjà
  // l'exercice, sont rapprochées par compte, fournisseur (sinon libellé), période et montant.
  // o.refus[codes[0]] : rapprochement refusé par l'utilisateur, la facture reste attendue.
  // Renvoie [{ code, codes, source, compte, compteLib, tiers, tiersLib, libelle, montantN1, montant, debut, fin,
  // lue (période lue dans le libellé), recue, factures, estimation }]. Pose x.estimation sur la facture
  // reçue dont une estimation reste à reprendre, et x.attendue (période proposée si le libellé n'en a pas).
  function attendues(n, p, o) {
    var liste = [], vus = {}, exo = { debut: o.ouverture, fin: o.cloture };
    n.lignes.forEach(function (x) { x.estimation = ""; x.attendue = null; });
    var facture = function (x) { return !x.etalement && !x.l.regul && x.montant !== 0; };
    if (p) {
      var seules = {}, cleSeule = function (x) { return x.compte + "|" + (x.l.tiers || mots(x.l.libelle).join(" ")); };
      p.lignes.forEach(function (x) { if (facture(x)) seules[cleSeule(x)] = (seules[cleSeule(x)] || 0) + 1; });
      p.lignes.forEach(function (x) {
        if (!facture(x) || !/^6/.test(x.compte) || x.montant <= 0) return;
        var q = x.periode && !x.periode.incoherente ? x.periode : null, a = null;
        if (q) {
          if (duree(q.debut, q.fin) < 1.5) return;
          var long = mois(q.fin) - mois(q.debut) >= 13, d = q.debut, f = q.fin;
          if (long) { d = lendemain(q.fin); f = dateDe(jours(d) + jours(q.fin) - jours(q.debut)); }
          else do { d = decale(d, 12); f = decale(f, 12); } while (rang(f) < rang(o.ouverture));
          a = { debut: d, fin: f, lue: true };
        } else if (!x.dates.length && ABONNES.test(x.compte) && seules[cleSeule(x)] === 1) a = { debut: o.ouverture, fin: o.cloture, lue: false };
        if (!a || !commun(a, exo)) return;
        liste.push({ source: x, origine: q, compte: x.compte, compteLib: x.l.compteLib, tiers: x.l.tiers || "", tiersLib: x.l.tiersLib || "", libelle: libelleBase(x.l.libelle, x.periode),
          montantN1: x.montant, montant: x.montant, debut: a.debut, fin: a.fin, lue: a.lue, recue: false, factures: [], couvre: [], codes: [], estimation: null });
      });
      // Exercice N-1 de plus de douze mois : deux factures successives donnent la même attente, la dernière compte.
      liste = liste.filter(function (a) {
        return !liste.some(function (b) {
          return a !== b && a.origine && b.origine && semblable(a, b.source) >= 0 && commun(a, b) && !commun(a.origine, b.origine) && rang(b.origine.debut) > rang(a.origine.debut);
        });
      });
      // Le code vient de la facture N-1 : il reste le même d'un FEC à l'autre.
      liste.forEach(function (a) {
        var l = a.source.l, base = ["estimation", rang(l.date), l.compte, l.piece, l.libelle, a.source.montant].join("|");
        vus[base] = (vus[base] || 0) + 1;
        a.base = base + "|" + vus[base];
        a.codes.push(code6(a.base + "|" + rang(a.debut)));
      });
      var part = function (a, c) { return c.reduce(function (t, q) { return t + commun(a, q); }, 0) / (jours(a.fin) - jours(a.debut) + 1); };
      var parCompte = {};
      liste.forEach(function (a) { (parCompte[a.compte] = parCompte[a.compte] || []).push(a); });
      var rapproche = function (x, deN) {
        if (!parCompte[x.compte] || !facture(x)) return;
        var q = x.periode && !x.periode.incoherente ? x.periode : null, meilleur = null, note = 0;
        parCompte[x.compte].forEach(function (a) {
          if (a.source === x || (deN && o.refus && o.refus[a.codes[0]]) || (!q && (!deN || a.factures.length)) || part(a, a.couvre) >= 0.9) return;
          var s = semblable(a, x), c = q ? commun(a, q) : 0;
          if (s < 0 || (q && !c)) return;
          // À période lue, on compare des montants mensuels : un petit avenant n'est pas la facture attendue.
          var rap = q ? (x.montant / duree(q.debut, q.fin)) / (a.montantN1 / duree(a.debut, a.fin)) : x.montant / a.montantN1;
          if (rap < (q ? 0.4 : 0.5) || rap > (q ? 2.5 : 2)) return;
          s += Math.min(rap, 1 / rap) + 2 * c / (jours(a.fin) - jours(a.debut) + 1);
          if (s > note) { note = s; meilleur = a; }
        });
        if (!meilleur) return;
        meilleur.couvre.push(q || { debut: meilleur.debut, fin: meilleur.fin });
        if (deN) meilleur.factures.push(x);
      };
      p.lignes.forEach(function (x) { rapproche(x, false); });
      n.lignes.slice().sort(function (x, y) { return rang(x.l.date) - rang(y.l.date); }).forEach(function (x) { rapproche(x, true); });

      liste.forEach(function (a) {
        var cle = function () { a.codes.push(code6(a.base + "|" + rang(a.debut))); };
        var total = duree(a.debut, a.fin), encore = true;
        // Facturation devenue trimestrielle, par exemple : l'attente repart après la dernière période facturée.
        a.couvre.sort(function (x, y) { return rang(x.debut) - rang(y.debut); });
        while (encore) {
          encore = a.couvre.some(function (q) {
            if (jours(q.debut) > jours(a.debut) + 15 || rang(q.fin) < rang(a.debut)) return false;
            a.debut = lendemain(q.fin);
            if (rang(a.debut) <= rang(a.fin)) cle();
            return true;
          });
        }
        if (rang(a.debut) > rang(a.fin) || jours(a.fin) - jours(a.debut) < 15 || part(a, a.couvre) >= 0.5) a.recue = true;
        else a.montant = Math.round(a.montantN1 * duree(a.debut, a.fin) / total);
        a.code = a.codes[a.codes.length - 1];
      });
    }

    // Estimations déjà comptabilisées : celle de chaque attente, puis la facture qui la solde.
    var liees = {};
    liste.forEach(function (a) {
      a.codes.forEach(function (c) {
        var e = n.parCode[c];
        if (e && e.transfert) a.recue = true;            // facture déjà étalée sous ce code
        if (!e || !e.prevu) return;
        if (c === a.code) a.estimation = e;
        var x = a.factures.filter(function (y) { return !y.dejaEtalee && !y.estimation; }).pop();
        if (e.attente && x && (a.recue || c !== a.code)) { x.estimation = c; x.attendue = { debut: a.debut, fin: a.fin }; liees[c] = true; }
      });
      if (a.recue && a.factures.length && !a.factures[0].periode) a.factures[0].attendue = originePlus(a);
    });
    n.etalements.forEach(function (e) {
      if (!e.prevu || !e.attente || liees[e.code]) return;
      var ns = Object.keys(e.parMois).map(Number), deb = deMois(Math.min.apply(null, ns)), fin = finDeMois(deMois(Math.max.apply(null, ns))), meilleur = null, note = 0;
      n.lignes.forEach(function (x) {
        if (!facture(x) || x.dejaEtalee || x.estimation || x.compte !== e.compte || x.montant <= 0) return;
        var q = x.periode && !x.periode.incoherente ? x.periode : null, s = ressemble(e.libelle, x.l.libelle);
        if (s < 0.5 || (q ? !commun(q, { debut: deb, fin: fin }) || duree(q.debut, q.fin) < 1.5 : x.montant < -e.attente * 0.8)) return;
        if (s >= note) { note = s; meilleur = x; }
      });
      if (!meilleur) return;
      meilleur.estimation = e.code;
      meilleur.attendue = { debut: deb, fin: finApres(deb, 12) };
      liste.forEach(function (a) { if (a.codes.indexOf(e.code) !== -1) { a.recue = true; a.factures.push(meilleur); } });
    });
    return liste.sort(function (a, b) { return a.compte < b.compte ? -1 : a.compte > b.compte ? 1 : b.montantN1 - a.montantN1; });
  }
  // Période attendue d'origine, avant déduction des factures reçues.
  function originePlus(a) { return a.origine ? { debut: decale(a.origine.debut, 12), fin: decale(a.origine.fin, 12) } : { debut: a.debut, fin: a.fin }; }

  // Écritures d'estimation d'une facture attendue, un mois sur l'autre, jusqu'au mois de « jusqua » compris.
  // a : { code, compte, libelle, estimation } ; sort : "" (reste en 4886), "fnp" (408100 à la clôture) ou
  // "annule" (reprise de ce qui est déjà écrit, à la date « jusqua »). Les mois déjà écrits ne le sont pas à nouveau,
  // ceux d'avant l'exercice non plus. Renvoie { parts, nouveau, deja, total, net (effet sur la charge), ecritures }.
  function estime(a, montant, debut, fin, jusqua, o, sort) {
    var tot = repartit(montant, debut, fin, { ouverture: debut, cloture: rang(fin) > rang(o.cloture) ? fin : o.cloture, apres: true, finMois: o.finMois });
    var e = a.estimation, cp = contrepartie(a.compte), limite = Math.min(mois(jusqua), mois(o.cloture));
    var r = { toutes: tot.parts, parts: [], nouveau: 0, deja: e ? -e.attente : 0, ecritures: [], contrepartie: cp };
    if (sort !== "annule") tot.parts.forEach(function (p) {
      if (p.n < mois(o.ouverture) || p.n > limite || (e && e.attente && e.parMois[p.n])) return;
      var d = p.date;
      if (rang(d) < rang(o.ouverture)) d = o.ouverture;
      if (rang(d) > rang(o.cloture)) d = o.cloture;
      r.parts.push({ n: p.n, a: p.a, m: p.m, date: d, montant: p.montant });
      r.nouveau += p.montant;
      paire(r.ecritures, a.code, d, "Estimation - " + a.libelle + " - " + p.a + "/" + deux(p.m), p.montant, a.compte, cp);
    });
    r.total = r.deja + r.nouveau;
    r.net = r.nouveau;
    if (sort === "fnp") paire(r.ecritures, a.code, o.cloture, "Reprise estimation - FNP " + a.libelle, r.total, cp, "408100");
    if (sort === "annule") {
      paire(r.ecritures, a.code, rang(jusqua) > rang(o.cloture) ? o.cloture : jusqua, "Reprise estimation - " + a.libelle, r.deja, cp, a.compte);
      r.net = -r.deja; r.total = 0;
    }
    return r;
  }

  var api = { CYCLES: CYCLES, cycle: cycle, nomCycle: nomCycle, intitule: intitule, contrepartie: contrepartie, dates: dates, periode: periode,
              poids: poids, duree: duree, finApres: finApres, repartit: repartit, code6: code6, libelleBase: libelleBase,
              reconnait: reconnait, analyse: analyse, etale: etale, poseTiers: poseTiers, ressemble: ressemble, attendues: attendues, utileN1: utileN1, montantFacture: montantFacture, estime: estime, effet: effet, rang: rang, mois: mois, finDeMois: finDeMois, dateFr: dateFr };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MoteurCutoff = api;
})(typeof window !== "undefined" ? window : this);
