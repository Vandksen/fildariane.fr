// Moteur de l'outil Abonnement sur FEC (ex-Cutoff, cutoff.html) : périodes lues dans les libellés d'un FEC, répartition des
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
    ["E1", "E. Ventes", "654 701 702 703 704 705 706 707 708 709 740 741 742 747 751 752 753 755 757 758 761 762 763 764 765 766 767 768 771 772 775 777 778 781 786 787 791 796 797"],
    ["F1", "F. Stocks", "603 713"],
    ["G1", "G. Immobilisations", "657 675 681 721 722"],
    ["H1", "H1. Personnel", "621 631 633 641 645 647 648 649 691"],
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
  // 01/01 au 31/12 donne douze parts égales. Renvoie [{ n (mois absolu), poids, du, au (jours couverts) }].
  function poids(debut, fin) {
    var l = [];
    for (var n = mois(debut); n <= mois(fin); n++) {
      var d = deMois(n), nb = joursDuMois(d.a, d.m);
      var du = n === mois(debut) ? debut.j : 1, au = n === mois(fin) ? fin.j : nb;
      l.push({ n: n, poids: (au - du + 1) / nb, du: du, au: au });
    }
    return l;
  }
  // Durée affichée, en mois (12 ; 12,5).
  function duree(debut, fin) {
    return Math.round(poids(debut, fin).reduce(function (t, p) { return t + p.poids; }, 0) * 10) / 10;
  }
  // Nombre de mois d'une période qui en compte un nombre exact, avant tout arrondi ; sinon 0. Du 15/01 au
  // 14/04, la durée est de 3,015 mois : diviser par 3 ne donnerait pas la part écrite chaque mois.
  function moisEntiers(debut, fin) {
    var t = poids(debut, fin).reduce(function (s, p) { return s + p.poids; }, 0), n = Math.round(t);
    return Math.abs(t - n) < 1e-9 ? n : 0;
  }
  // Part d'un montant qui revient aux jours d'un mois jusqu'au jour « limite » compris.
  function jusquAu(montant, p, limite) {
    return Math.round(montant * Math.max(0, Math.min(p.au, limite) - p.du + 1) / (p.au - p.du + 1));
  }
  // Parts mensuelles d'un montant. o : { ouverture, cloture, apres (écrire aussi après la clôture),
  // finMois (dater en fin de mois) }. Le dernier mois absorbe l'arrondi. Les mois d'avant l'exercice sont
  // regroupés sur son premier mois ; ceux d'après la clôture restent en 4886 sauf o.apres.
  // Un exercice ouvert ou fermé en cours de mois coupe ce mois au jour près : la part d'après la clôture est
  // à part (apres: true), datée du lendemain de la clôture.
  // Renvoie { parts: [{ date, a, m, montant, apres }], anterieur, posterieur }.
  function repartit(montant, debut, fin, o) {
    var l = poids(debut, fin), total = l.reduce(function (t, p) { return t + p.poids; }, 0), cumul = 0;
    var r = { parts: [], anterieur: 0, posterieur: 0 };
    l.forEach(function (p, i) {
      var part = i === l.length - 1 ? montant - cumul : Math.round(montant * p.poids / total);
      cumul += part;
      var n = p.n, no = mois(o.ouverture), hors = 0;
      if (n === mois(o.cloture) && p.au > o.cloture.j) hors = part - jusquAu(part, p, o.cloture.j);
      if (n === no && p.du < o.ouverture.j) r.anterieur += jusquAu(part, p, o.ouverture.j - 1);
      if (n > mois(o.cloture)) { r.posterieur += part; if (!o.apres) return; }
      if (n < no) { r.anterieur += part; n = no; }
      var d = deMois(n), jour = o.finMois ? finDeMois(d) : n === mois(debut) ? { a: d.a, m: d.m, j: debut.j } : d;
      // Jamais hors de l'exercice quand il s'ouvre ou se ferme en cours de mois.
      if (n === no && rang(jour) < rang(o.ouverture)) jour = o.ouverture;
      if (n === mois(o.cloture) && rang(jour) > rang(o.cloture)) jour = o.cloture;
      var derniere = r.parts[r.parts.length - 1], dans = part - hors;
      if (derniere && derniere.n === n) derniere.montant += dans;
      else if (dans || !hors) r.parts.push({ n: n, a: d.a, m: d.m, date: jour, montant: dans });
      if (!hors) return;
      r.posterieur += hors;
      if (o.apres) r.parts.push({ n: n, a: d.a, m: d.m, date: o.finMois ? finDeMois(d) : p.du > o.cloture.j ? { a: d.a, m: d.m, j: p.du } : lendemain(o.cloture), montant: hors, apres: true });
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
  // sansEffet : tout le montant revient sur le mois où il est déjà comptabilisé, du même côté de la clôture.
  // est, facultatif : estimation déjà comptabilisée pour cette facture (un élément de « etalements »).
  // Les mois d'avant la réception ne sont alors pas touchés : l'estimation est reprise et le réel cumulé
  // est passé à la date de la facture, qui porte ainsi l'écart. Une facture reçue après la clôture régularise
  // l'exercice à la clôture : les mois suivants gardent leur date. r.estimation = { code, total, reprises,
  // mois (1 à 12) et cumul (réel) de la régularisation, repriseReception }.
  function etale(x, debut, fin, o, est) {
    var r = repartit(x.montant, debut, fin, o), cp = contrepartie(x.compte), base = libelleBase(x.l.libelle, x.periode);
    if (est && est.attente) {
      var nr = Math.min(mois(x.l.date), mois(o.cloture)), dr = deMois(nr), jour = o.finMois ? finDeMois(x.l.date) : x.l.date, cumul = 0, reprises = [], avant = 0;
      if (rang(jour) > rang(o.cloture)) jour = o.cloture;
      var suite = r.parts.filter(function (p) { if (p.n > nr || p.apres) return true; cumul += p.montant; return false; });
      r.parts = (cumul ? [{ n: nr, a: dr.a, m: dr.m, date: jour, montant: cumul }] : []).concat(suite);
      Object.keys(est.parMois).map(Number).sort(function (a, b) { return a - b; }).forEach(function (n) {
        if (n <= nr || !est.parMois[n]) return;
        var dn = deMois(n), je = o.finMois ? finDeMois(dn) : dn;
        if (n === mois(o.cloture) && rang(je) > rang(o.cloture)) je = o.cloture;
        reprises.push({ n: n, date: je, montant: est.parMois[n] });
        avant += est.parMois[n];
      });
      // Au mois de réception : tout le reste de l'estimation (solde du 4886, au signe près).
      if (-est.attente - avant) reprises.unshift({ n: nr, date: jour, montant: -est.attente - avant });
      r.estimation = { code: est.code, total: -est.attente, reprises: reprises, mois: dr.m, cumul: cumul, repriseReception: -est.attente - avant };
    }
    r.sansEffet = !r.estimation && ( x.montant === 0 || (r.parts.length === 1 && r.parts[0].montant === x.montant && r.parts[0].n === mois(x.l.date) &&
      rang(r.parts[0].date) <= rang(o.cloture) === rang(x.l.date) <= rang(o.cloture)));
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
  // Période de même durée qui commence au lendemain de la fin : en mois quand la période en compte un nombre
  // entier (01/01/2024 au 31/12/2025 : 24 mois), sinon en jours.
  function suivante(q) {
    var d = lendemain(q.fin);
    return { debut: d, fin: d.j === q.debut.j ? finApres(d, mois(d) - mois(q.debut)) : dateDe(jours(d) + jours(q.fin) - jours(q.debut)) };
  }
  // Comptes où une facture unique sans période peut cacher un abonnement annuel.
  var ABONNES = /^(611|612|613|614|6156|616|618|626|628|651)/;

  // Montant de la facture d'une ligne ; à défaut (dossier enregistré avant la 1.160.0), celui de la ligne.
  function montantFacture(l) { return typeof l.facture === "number" ? l.facture : Math.abs(l.debit - l.credit); }
  // Ligne N-1 utile à la recherche : une période, un compte d'abonnement, ou un avoir (il peut annuler une facture).
  function utileN1(l, centre) { return ABONNES.test(l.compte) || (/^6/.test(l.compte) && l.debit - l.credit < 0) || !!periode(l.libelle, centre); }
  function semblable(p, x) {
    if (p.compte !== x.compte || (p.montantN1 > 0) !== (x.montant > 0)) return -1;
    var s = ressemble(p.libelle, x.l.libelle);
    if (p.tiers && x.l.tiers) return p.tiers === x.l.tiers ? 1 + s : -1;
    return s >= 0.6 ? s : -1;           // « Assurance cyber » n'est pas « Assurance véhicule »
  }
  // Mots qui disent la nature ou le rythme d'une facture, pas de quel contrat il s'agit.
  var COURANTS = /^(assurances?|primes?|contrats?|abonnements?|cotisations?|polices?|maintenance|entretien|licences?|logiciels?|loyers?|locations?|services?|prestations?|trimestres?|trimestriel(le)?|semestres?|semestriel(le)?|mensuel(le)?|mensualites?|echeances?|appels?|avis|quittances?|renouvellement|reconduction|janv|fevr?|avr|juil|sept|oct|nov|dec)$/;
  // Deux libellés du même fournisseur dont les mots propres désignent deux contrats : « Assurance locaux » et
  // « Assurance flotte ». Sans mot propre d'un côté, rien ne les distingue. Un mot abrégé reste le même mot.
  function propres(v) { return mots(v).filter(function (w) { return !COURANTS.test(w); }); }
  function autreContrat(t, u) {
    var a = propres(t), b = propres(u);
    if (!a.length || !b.length) return false;
    if (a.length > b.length) { var c = a; a = b; b = c; }
    return a.filter(function (w) { return b.some(function (v) { return v.indexOf(w) === 0 || w.indexOf(v) === 0; }); }).length / a.length < 0.6;
  }
  // La facture N-1 « x », de période q, est-elle la suite de celle dont vient l'attente « a » ? Non si leurs périodes
  // se chevauchent (deux contrats en cours en même temps) ou si leurs libellés désignent deux contrats.
  function suite(a, x, q) { return !(a.origine && q && commun(a.origine, q) > 15) && !autreContrat(a.libelle, x.l.libelle); }
  // Libellé d'une ligne parmi « l », du même fournisseur que « x », qui porte les mots propres de « t ».
  function nomme(l, t, x) {
    return !!propres(t).length && l.some(function (y) {
      return !(y.l.tiers && x.l.tiers && y.l.tiers !== x.l.tiers) && propres(y.l.libelle).length > 0 && !autreContrat(t, y.l.libelle);
    });
  }
  // Factures d'un FEC soldées par un avoir : même compte, même fournisseur (sinon libellé semblable), même montant et même
  // période, ou avoir sans période. « couples » reçoit les [avoir, facture] trouvés. Un avoir n'en solde qu'une, la dernière avant lui. Sans période, il ne solde rien s'il
  // peut viser plusieurs échéances, sauf celle qui a été refacturée. Renvoie les lignes de ces factures.
  var AVOIR = /avoirs?|annul[a-zé]*|erreurs?|factur[a-zé]*|rembours[a-zé]*|r[ée]gularisation/gi;
  // La facture « x » peut-elle être celle que vise l'avoir « v » ? Pas après lui, même fournisseur (sinon libellé semblable), même contrat.
  function visee(v, x) {
    var nom = v.l.libelle.replace(AVOIR, " ");
    if (rang(x.l.date) > rang(v.l.date) || autreContrat(nom, x.l.libelle)) return false;
    return v.l.tiers && x.l.tiers ? v.l.tiers === x.l.tiers : ressemble(nom, x.l.libelle) >= 0.6;
  }
  function soldees(lignes, facture, couples) {
    var par = {}, r = [], cle = function (x, mt) { return x.compte + "|" + mt; }, meme = function (p, q) { return rang(p.debut) === rang(q.debut) && rang(p.fin) === rang(q.fin); };
    lignes.forEach(function (x) { if (/^6/.test(x.compte) && x.montant > 0 && facture(x)) (par[cle(x, x.montant)] = par[cle(x, x.montant)] || []).push(x); });
    lignes.forEach(function (v) {
      if (v.montant >= 0 || !par[cle(v, -v.montant)] || !facture(v)) return;
      var l = par[cle(v, -v.montant)].filter(function (x) {
        if (r.indexOf(x) !== -1 || !visee(v, x)) return false;
        return !v.periode || (!!x.periode && meme(v.periode, x.periode));
      });
      if (!v.periode && l.some(function (x) { return !x.periode || !l[0].periode ? x.periode !== l[0].periode : !meme(x.periode, l[0].periode); })) l = l.filter(function (x) {
        return x.periode && lignes.some(function (y) { return y !== x && y.compte === x.compte && y.montant > 0 && y.periode && facture(y) && r.indexOf(y) === -1 && y.l.tiers === x.l.tiers && meme(x.periode, y.periode) && !autreContrat(x.l.libelle, y.l.libelle); });
      });
      if (!l.length) return;
      r.push(l.reduce(function (a, b) { return rang(b.l.date) >= rang(a.l.date) ? b : a; }));
      couples.push([v, r[r.length - 1]]);
    });
    return r;
  }
  // La facture sans période « x » peut-elle remplacer la facture « f » que l'avoir « v » annule ? 0 : non. Même compte, même
  // fournisseur, et assez proche de « f » pour ne pas être l'échéance suivante. 1 : à vérifier, car elle porte un mot propre
  // absent de « f » (« franchise sinistre », ou le nom d'un site). 2 : oui, sous réserve du montant, jugé par refacture().
  function remplace(x, f, v) {
    var q = f.periode, nb = jours(q.fin) - jours(q.debut) + 1, ecart = jours(x.l.date) - jours(f.l.date);
    if (x.compte !== f.compte || ecart < 0 || ecart > nb * 0.75 || Math.abs(jours(x.l.date) - jours(v.l.date)) > nb / 2) return 0;
    if (x.l.tiers && f.l.tiers ? x.l.tiers !== f.l.tiers : ressemble(x.l.libelle, f.l.libelle) < 0.6) return 0;
    var a = propres(x.l.libelle.replace(AVOIR, " ").replace(/rectifi[a-zé]*|corrig[a-zé]*/gi, " ")), b = propres(f.l.libelle);
    if (a.every(function (w) { return b.some(function (u) { return u.indexOf(w) === 0 || w.indexOf(u) === 0; }); })) return 2;
    return b.length && !autreContrat(a.join(" "), f.l.libelle) ? 1 : 0;
  }
  // Factures émises à la place de « f » parmi « l » : une seule, de la moitié au double de son montant, ou plusieurs du même
  // jour dont le total en approche à un quart près. Renvoie { prises, doute } ; doute : l'outil ne peut pas trancher.
  function refacture(l, f, v) {
    var note = function (g) { var s = g.reduce(function (t, x) { return t + x.montant; }, 0) / f.montant; return Math.max(s, 1 / s); };
    var options = function (min) {
      var c = l.filter(function (x) { return remplace(x, f, v) >= min; }), vus = {}, r = c.filter(function (x) { return note([x]) <= 2; }).map(function (x) { return [x]; });
      c.forEach(function (x) {
        var g = vus[rang(x.l.date)] ? [] : c.filter(function (y) { return rang(y.l.date) === rang(x.l.date); });
        vus[rang(x.l.date)] = true;
        if (g.length > 1 && note(g) <= 1.25) r.push(g);
      });
      return r;
    };
    // La plus proche du montant annulé, si elle comprend toutes les autres ; une facture seule l'emporte sur son groupe à égalité.
    var choix = function (o) {
      var m = o.slice().sort(function (a, b) { return note(a) - note(b) || a.length - b.length; })[0];
      return m && o.every(function (g) { return m.length > 1 ? g.every(function (x) { return m.indexOf(x) !== -1; }) : g.indexOf(m[0]) !== -1; }) ? m : [];
    };
    var prises = choix(options(2)), doute = [];
    options(1).forEach(function (g) {
      if (!prises.length || (g.length > 1 && note(g) < note(prises))) g.forEach(function (x) { if (prises.indexOf(x) === -1 && doute.indexOf(x) === -1) doute.push(x); });
    });
    return { prises: prises, doute: doute };
  }
  // Une estimation n'est reprise que par une seule ligne. l : [{ code (estimation voulue), on (ligne étalée),
  // choisie (dans la liste « reprend ») }]. Une ligne étalée passe avant une ligne décochée, puis un choix de
  // l'utilisateur avant le rapprochement de l'outil, puis la première. Renvoie { code : indice de la ligne }.
  function porteurs(l) {
    var r = {}, note = function (v) { return (v.on ? 2 : 0) + (v.choisie ? 1 : 0); };
    l.forEach(function (v, i) { if (v.code && (r[v.code] === undefined || note(v) > note(l[r[v.code]]))) r[v.code] = i; });
    return r;
  }
  // n : analyse du FEC de l'exercice ; p : analyse du FEC N-1, ou null ; o : { ouverture, cloture }.
  // Une facture N-1 qui couvre plusieurs mois est attendue un an plus tard (ou à la suite, au-delà de
  // douze mois) si elle touche l'exercice. Les factures reçues, et celles de N-1 qui couvrent déjà
  // l'exercice, sont rapprochées par compte, fournisseur (sinon libellé), période et montant.
  // Une facture de l'exercice dont la période commence avant l'ouverture sert aussi de base (deN dans attend).
  // Si l'exercice continue après la période attendue (terme échu à cheval sur deux exercices), la suivante l'est aussi.
  // Une facture soldée par un avoir ne sert pas de base.
  // o.refus[codes[0]] : rapprochement refusé par l'utilisateur, la facture reste attendue.
  // Renvoie [{ code, codes, source, initiale (période attendue avant déduction des factures reçues), compte, compteLib, tiers, tiersLib, libelle, montantN1, montant, debut, fin,
  // lue (période lue dans le libellé), recue, autre (reçue, mais la facture porte le nom d'un autre contrat), factures, estimation }]. Pose x.estimation sur la facture
  // reçue dont une estimation reste à reprendre, x.groupe sur celle qui solde plusieurs attentes (les autres estimations
  // de ces attentes portent « groupee », à annuler), et x.attendue (période proposée si le libellé n'en a pas).
  // Un avoir sans période prend celle, lue, de la facture de l'exercice qu'il solde : x.attendue, et x.annule = cette facture.
  // La facture sans période émise à la place de celle-ci la prend aussi : x.attendue, et x.refacture = la facture annulée.
  // Si plusieurs factures peuvent convenir, aucune ne la prend : x.refactureDouteuse = la facture annulée.
  // o.ouvertureN1, facultatif : début de l'exercice N-1. Quand il compte moins de douze mois, les échéances du début de
  // l'exercice, qu'il ne peut pas donner, sont attendues à la suite de la dernière facture du contrat.
  // La liste porte « ecartees » : attentes jugées remplacées par un contrat d'un autre rythme, après une période sans facture,
  // et « doubles » : factures de l'exercice dont la période est déjà facturée en N-1 au même tarif, doublon ou second contrat,
  // et « isolees » : factures de N-1 qui couvrent l'exercice et suivent, seules, deux factures d'une même période au même tarif.
  // Exercice de plus de douze mois, même sans FEC N-1 : un contrat commencé dans l'exercice est prolongé jusqu'à la clôture. À l'année, il est
  // attendu à la suite ; plus court, seulement si deux factures au moins se suivent (« neuf » sur ces attentes). Une facture seule de
  // moins d'un an n'est pas prolongée : elle est rendue dans « courtes ».
  // À vérifier, sans effet sur l'estimation : a.avoir (avoir qui met peut-être fin au contrat), a.doute = { sorte, facture } (« interrompu » :
  // une facture plus récente du même contrat laisse un trou ; « couverte » : une facture de l'exercice couvre la période sans la solder),
  // x.regroupe (nombre de factures d'origine que la facture solde à elle seule) et, sur une estimation passée en FNP, e.factureFnp (facture reçue depuis).
  function attendues(n, p, o) {
    var liste = [], ecartees = [], doubles = [], isolees = [], courtes = [], vus = {}, exo = { debut: o.ouverture, fin: o.cloture };
    n.lignes.forEach(function (x) { x.estimation = ""; x.attendue = null; x.groupe = null; x.annule = null; x.refacture = null; x.refactureDouteuse = null; x.regroupe = 0; });
    var facture = function (x) { return !x.etalement && !x.l.regul && x.montant !== 0; }, couples = [], soldeesN = soldees(n.lignes, facture, couples);
    couples.forEach(function (c) {
      var v = c[0], q = c[1].periode;
      if (v.periode || !q || q.incoherente) return;
      v.annule = c[1];
      v.attendue = { debut: q.debut, fin: q.fin };
    });
    var longue = rang(o.cloture) >= rang(decale(o.ouverture, 12));
    if (!p && longue) p = { lignes: [] };
    if (p) {
      var couplesN1, seules = {}, cleSeule = function (x) { return x.compte + "|" + (x.l.tiers || mots(x.l.libelle).join(" ")); };
      p.lignes.forEach(function (x) { if (facture(x)) seules[cleSeule(x)] = (seules[cleSeule(x)] || 0) + 1; });
      var annulees = soldees(p.lignes, facture, couplesN1 = []).concat(soldeesN), apres = [];
      // Deux contrats au même libellé, prouvés par leurs factures. jumelles : la facture « x » et celles, des deux exercices, qui
      // la précèdent ou la suivent, de proche en proche, au même rythme et au même tarif. distincts : l'une d'elles court en même temps qu'une
      // jumelle de « y », à un autre rythme, à un autre tarif ou à d'autres dates. Une régularisation isolée ou une provision ne prouve rien.
      var datees = {}, cleTiers = function (x) { return x.compte + "|" + (x.l.tiers || ""); }, nbJours = function (q) { return jours(q.fin) - jours(q.debut) + 1; };
      var memeTarif = function (x, y) { var r = (x.montant / duree(x.periode.debut, x.periode.fin)) / (y.montant / duree(y.periode.debut, y.periode.fin)); return r > 0.67 && r < 1.5; };   // au mois, car les trimestres n'ont pas le même nombre de jours
      var memeRythme = function (x, y) { return Math.abs(nbJours(x.periode) - nbJours(y.periode)) <= 15; };
      var ecartDebuts = function (x, y) { return Math.abs(jours(x.periode.debut) - jours(y.periode.debut)); };
      var memeObjet = function (x, y) { return (x.l.tiers && y.l.tiers ? x.l.tiers === y.l.tiers : ressemble(x.l.libelle, y.l.libelle) >= 0.6) && !autreContrat(x.l.libelle, y.l.libelle); };
      // Au-delà de vingt jours d'écart, ce peut être l'échéance d'un autre contrat, décalé d'un mois.
      var succede = function (q, s) { var e = jours(s.debut) - jours(q.fin); return e > 0 && e <= 20; };
      [p, n].forEach(function (f) {
        f.lignes.forEach(function (x) { x.jumelles = null; if (/^6/.test(x.compte) && x.montant > 0 && x.periode && !x.periode.incoherente && facture(x) && annulees.indexOf(x) === -1) (datees[cleTiers(x)] = datees[cleTiers(x)] || []).push(x); });
      });
      var jumelles = function (x) {
        if (x.jumelles) return x.jumelles;
        var l = [x], c = (datees[cleTiers(x)] || []).filter(function (y) { return y !== x && memeRythme(x, y); });
        for (var i = 0; i < l.length; i++) c = c.filter(function (y) {
          if (!(succede(l[i].periode, y.periode) || succede(y.periode, l[i].periode)) || !memeTarif(l[i], y)) return true;
          if (memeObjet(x, y)) l.push(y);
          return false;
        });
        return (x.jumelles = l);
      };
      var distincts = function (x, y) {
        if (!x.periode || !y.periode) return false;
        var l = jumelles(x), m = jumelles(y);
        if (l.indexOf(y) !== -1 || (l.length < 2 && m.length < 2)) return false;
        return l.some(function (z) { return m.some(function (w) {
          if (commun(z.periode, w.periode) <= 15) return false;
          var dates = memeRythme(z, w) && ecartDebuts(z, w) <= 15;
          // « x » isolée : ni une facture aux mêmes dates, ni une facture plus courte que celles de l'autre contrat ne suffit.
          return l.length > 1 ? !(dates && memeTarif(z, w)) : !dates && nbJours(z.periode) >= nbJours(w.periode) - 15;
        }); });
      };
      // Factures « x » puis « y » de même durée, séparées de plus d'un mois sans facture entre elles, à d'autres dates
      // anniversaires : « y » n'est pas la suite de « x ». Ce sont deux contrats, l'un à terme échu et l'autre à échoir par exemple.
      var trou = function (x, y) {
        var vide = { debut: lendemain(x.periode.fin), fin: dateDe(jours(y.periode.debut) - 1) };
        return jours(vide.fin) - jours(vide.debut) >= 32 && !(datees[cleTiers(x)] || []).some(function (z) { return commun(z.periode, vide) > 15 && memeObjet(x, z); });
      };
      var decousues = function (x, y) {
        if (!x.periode || !y.periode || !memeRythme(x, y)) return false;
        var e = ecartDebuts(x, y) % 365.25;
        return Math.min(e, 365.25 - e) > 15 && trou(x, y);
      };
      // À un autre rythme, le même trou ne prouve rien : un contrat annuel arrêté puis un contrat au trimestre, ou un seul contrat
      // dont une facture manque. L'attente « a » reste remplacée par « b », mais elle est signalée, sauf si sa facture est reçue.
      var ecarte = function (a, b) {
        if (memeRythme(a.source, b.source) || !trou(a.source, b.source) || ecartees.some(function (c) { return c.source === a.source; })) return;
        if ((datees[cleTiers(a.source)] || []).some(function (z) { return z !== a.source && memeRythme(a.source, z) && memeObjet(a.source, z) && commun(z.periode, a) > 15; })) return;
        ecartees.push({ source: a.source, compte: a.compte, tiersLib: a.tiersLib, libelle: a.libelle, debut: a.debut, fin: a.fin, montant: a.montant });
      };
      // Même rythme, mais deux années facturées ensemble en N-1, l'une échue et l'autre à échoir : un contrat rattrapé puis renouvelé,
      // ou deux contrats que rien ne distingue. L'échéance « a », remplacée par « b », est signalée.
      var ensemble = function (a, b) {
        if (!memeRythme(a.source, b.source) || nbJours(a.source.periode) < 330 || ecartees.some(function (c) { return c.source === a.source; })) return;
        if (Math.abs(jours(a.source.l.date) - jours(b.source.l.date)) > nbJours(a.source.periode) / 2) return;
        if ((datees[cleTiers(a.source)] || []).some(function (z) { return z !== a.source && z !== b.source && memeObjet(a.source, z) && commun(z.periode, a) > 15; })) return;
        ecartees.push({ source: a.source, compte: a.compte, tiersLib: a.tiersLib, libelle: a.libelle, debut: a.debut, fin: a.fin, montant: a.montant, ensemble: true });
      };
      var pose = function (l, x, a, deN) { l.push({ source: x, recente: deN, origine: x.periode && !x.periode.incoherente ? x.periode : null, compte: x.compte, compteLib: x.l.compteLib, tiers: x.l.tiers || "", tiersLib: x.l.tiersLib || "", libelle: libelleBase(x.l.libelle, x.periode), initiale: { debut: a.debut, fin: a.fin },
        montantN1: x.montant, montant: x.montant, debut: a.debut, fin: a.fin, lue: a.lue, ancien: a.ancien || null, recue: false, factures: [], couvre: [], codes: [], estimation: null }); };
      // La facture N-1 « b » est annulée dans l'exercice, et « x » la remplace : avoir ou extourne de même période, ou sans période, du
      // montant de l'une ou de l'autre. L'avoir qui annule une facture de l'exercice pour cette même période ne compte pas.
      var avoirsPris = [], annuleN1 = function (b, x) {
        var meme = function (q) { return !!q && Math.abs(jours(q.debut) - jours(x.periode.debut)) <= 15 && Math.abs(jours(q.fin) - jours(x.periode.fin)) <= 15; };
        var v = n.lignes.filter(function (v) {
          return v.montant < 0 && v.compte === b.compte && !v.etalement && avoirsPris.indexOf(v) === -1 && (v.montant === -b.montant || v.montant === -x.montant) &&
            (!v.periode || meme(v.periode)) && visee(v, b) && !couples.some(function (c) { return c[0] === v && meme(c[1].periode); });
        })[0];
        if (v) avoirsPris.push(v);
        return !!v;
      };
      var attend = function (x, deN) {
        if (!facture(x) || annulees.indexOf(x) !== -1 || !/^6/.test(x.compte) || x.montant <= 0) return;
        var q = x.periode && !x.periode.incoherente ? x.periode : null, a = null;
        var neuf = deN && !!q && rang(q.debut) >= rang(o.ouverture);
        if (deN && (!q || (neuf && !(longue && duree(q.debut, q.fin) > 11.5)))) return;
        if (q) {
          if (duree(q.debut, q.fin) < 1.5) return;
          // Du 01/01 au 01/01 suivant reste une période d'un an : seul ce qui dépasse le jour anniversaire est plus long.
          var long = rang(q.fin) > rang(decale(q.debut, 12)), d = q.debut, f = q.fin;
          if (long) do { var s = suivante({ debut: d, fin: f }); d = s.debut; f = s.fin; } while (!deN && rang(f) < rang(o.ouverture));
          else do { d = decale(d, 12); f = decale(f, 12); } while (!deN && rang(f) < rang(o.ouverture));
          a = { debut: d, fin: f, lue: true };
          // De 12 à 13 mois : jusqu'à la version 1.160.2, cette facture était attendue douze mois plus tard. Ce début
          // d'alors reste dans le code, pour retrouver les estimations déjà comptabilisées.
          if (long && mois(q.fin) - mois(q.debut) < 13) { a.ancien = q.debut; do a.ancien = decale(a.ancien, 12); while (rang(decale(q.fin, mois(a.ancien) - mois(q.debut))) < rang(o.ouverture)); }
        } else if (!x.dates.length && ABONNES.test(x.compte) && seules[cleSeule(x)] === 1) a = { debut: o.ouverture, fin: o.cloture, lue: false };
        if (!a || !commun(a, exo)) return;
        if (neuf) {
          if (dejaSuite.some(function (b) { return b.origine && commun(a, b) > 15 && semblable(b, x) >= 0 && !autreContrat(b.libelle, x.l.libelle) && !distincts(x, b.source); })) return;
        } else if (deN) {
          var donne = deja.filter(function (b) { return semblable(b, x) >= 0 && !autreContrat(b.libelle, x.l.libelle) && (!b.origine || commun(a, b) > 15) && !distincts(x, b.source); });
          // Même période et même tarif dans les deux exercices : doublon, ou second contrat que rien d'autre ne distingue. À signaler.
          var double = donne.filter(function (b) { return b.origine && ecartDebuts(b.source, x) <= 15 && memeRythme(b.source, x) && memeTarif(b.source, x); })[0];
          if (double && !annuleN1(double.source, x)) doubles.push({ source: x, precedente: double.source, compte: x.compte, tiersLib: double.tiersLib, libelle: double.libelle, debut: q.debut, fin: q.fin, montant: x.montant });
          if (donne.length) return;
        }
        pose(liste, x, a, deN);
        var mere = liste[liste.length - 1];
        mere.neuf = neuf;
        // Périodes suivantes du même contrat, tant qu'elles commencent dans l'exercice.
        if (q) for (;;) {
          a = long ? suivante(a) : { debut: decale(a.debut, 12), fin: decale(a.fin, 12) };
          if (rang(a.debut) > rang(o.cloture)) break;
          a.lue = true;
          pose(apres, x, a, deN);
          apres[apres.length - 1].mere = mere;
          apres[apres.length - 1].neuf = neuf;
        }
      };
      p.lignes.forEach(function (x) { attend(x, false); });
      // Facture arrivée après la clôture précédente pour une période ouverte avant (terme échu, facture non parvenue) :
      // l'échéance de l'année suivante vient d'elle, sauf si une facture de N-1 du même contrat la donne déjà.
      var deja = liste.slice(), dejaSuite = liste.concat(apres);
      n.lignes.forEach(function (x) { attend(x, true); });
      // Exercice N-1 de plus de douze mois : deux factures successives donnent la même attente, la dernière compte.
      liste = liste.filter(function (a) {
        return !liste.some(function (b) {
          var r = a !== b && a.origine && b.origine && semblable(a, b.source) >= 0 && !autreContrat(a.libelle, b.source.l.libelle) && commun(a, b) && !commun(a.origine, b.origine) && rang(b.origine.debut) > rang(a.origine.debut) && !distincts(a.source, b.source) && !decousues(a.source, b.source);
          if (r) { ecarte(a, b); if (!b.recente) ensemble(a, b); }
          return r;
        });
      });
      // Période suivante déjà donnée par une facture plus récente du même contrat : celle-ci la remplace, au montant le
      // plus proche s'il y a plusieurs contrats semblables. Reçue dans l'exercice, elle en garde le code.
      apres = apres.filter(function (a) { return liste.indexOf(a.mere) !== -1; });
      liste.concat(apres).forEach(function (b) {
        var pris = [];
        if (b.origine) apres.filter(function (a) {
          return a !== b && !a.remplacee && rang(b.origine.debut) > rang(a.origine.debut) && commun(a, b) > 15 && !commun(a.origine, b.origine) && semblable(a, b.source) >= 0 && !autreContrat(a.libelle, b.source.l.libelle) &&
            !distincts(a.source, b.source) && !decousues(a.source, b.source);
        }).sort(function (a, c) { return Math.abs(a.montantN1 - b.montantN1) - Math.abs(c.montantN1 - b.montantN1); }).forEach(function (a) {
          if (pris.some(function (c) { return commun(a, c); })) return;
          pris.push(a);
          a.remplacee = true;
          ecarte(a, b);
          if (b.recente && !b.herite) b.herite = a;
        });
      });
      liste = liste.concat(apres);
      // Exercice N-1 de moins de douze mois : à la suite de la dernière facture de chaque contrat, les échéances que N-1 ne donne pas.
      if (o.ouvertureN1 && mois(o.ouverture) - mois(o.ouvertureN1) < 12) {
        var donnees = liste.filter(function (a) { return !a.remplacee && a.origine; }), ajoutees = [];
        Object.keys(datees).forEach(function (c) {
          datees[c].forEach(function (x) {
            var q = x.periode, lu = duree(q.debut, q.fin);
            if (lu < 1.5 || lu > 11.5 || rang(q.debut) >= rang(o.ouverture)) return;
            // Facture suivante déjà due avant l'ouverture, à un mois près, et absente : le contrat s'est arrêté.
            var s = suivante(q);
            if (jours(x.l.date) + jours(s.debut) - jours(q.debut) + 31 < jours(o.ouverture)) return;
            if (datees[c].some(function (y) { return y !== x && rang(y.periode.debut) > rang(q.debut) && rang(y.periode.debut) < rang(o.ouverture) && !commun(y.periode, q) && memeObjet(x, y) && !distincts(x, y); })) return;
            var tronc = liste.filter(function (a) { return a.source === x && !a.mere; })[0] || null;
            for (; rang(s.debut) <= rang(o.cloture); s = suivante(s)) {
              if (!commun(s, exo) || donnees.some(function (b) { return commun(b, s) > 15 && semblable(b, x) >= 0 && !autreContrat(b.libelle, x.l.libelle) && (b.source === x || !commun(b.origine, q)) && !distincts(x, b.source); })) continue;
              pose(ajoutees, x, { debut: s.debut, fin: s.fin, lue: true }, false);
              var n1 = ajoutees[ajoutees.length - 1];
              n1.tronc = tronc;
              tronc = tronc || n1;
            }
          });
        });
        liste = liste.concat(ajoutees);
      }
      // Exercice de plus de douze mois, contrat facturé plusieurs fois par an : les échéances qui suivent sa dernière facture de l'exercice.
      // Leur code vient de la première facture du contrat, pour ne pas changer quand la suivante arrive.
      if (longue) {
        var dues = liste.filter(function (a) { return !a.remplacee && a.origine; }), suites = [], deN = new Set(n.lignes);
        Object.keys(datees).forEach(function (c) {
          datees[c].forEach(function (x) {
            var q = x.periode, lu = duree(q.debut, q.fin), jum, tronc = null;
            if (lu < 1.5 || lu > 11.5 || !deN.has(x)) return;
            if (datees[c].some(function (y) { return y !== x && rang(y.periode.debut) > rang(q.debut) && !commun(y.periode, q) && memeObjet(x, y) && !distincts(x, y); })) return;
            jum = jumelles(x);
            for (var s = suivante(q); rang(s.debut) <= rang(o.cloture); s = suivante(s)) {
              if (!commun(s, exo) || dues.some(function (b) { return commun(b, s) > 15 && semblable(b, x) >= 0 && !autreContrat(b.libelle, x.l.libelle) && !distincts(x, b.source); })) continue;
              if (jum.length < 2) { courtes.push({ source: x, compte: x.compte, tiersLib: x.l.tiersLib || "", libelle: libelleBase(x.l.libelle, q), debut: q.debut, fin: q.fin, montant: x.montant }); break; }
              pose(suites, x, { debut: s.debut, fin: s.fin, lue: true }, true);
              var v = suites[suites.length - 1];
              v.neuf = true;
              v.ancre = jum.reduce(function (g, y) { return rang(y.periode.debut) < rang(g.periode.debut) ? y : g; });
              v.tronc = tronc;
              tronc = tronc || v;
            }
          });
        });
        liste = liste.concat(suites);
      }
      // Le code vient de la facture N-1 : il reste le même d'un FEC à l'autre.
      liste.forEach(function (a) {
        if (a.mere || a.tronc) { a.base = (a.mere || a.tronc).base; a.codes.push(code6(a.base + "|" + rang(a.debut))); return; }
        var de = a.ancre || a.source, l = de.l, base = ["estimation", rang(l.date), l.compte, l.piece, l.libelle, de.montant].join("|");
        vus[base] = (vus[base] || 0) + 1;
        a.base = base + "|" + vus[base];
        a.codes.push(code6(a.base + "|" + rang(a.ancien || a.debut)));
      });
      liste.forEach(function (a) { if (a.herite) { a.base = a.herite.base; a.codes = a.herite.codes.slice(); } });
      liste = liste.filter(function (a) { return !a.remplacee; });
      var part = function (a, c) { return c.reduce(function (t, q) { return t + commun(a, q); }, 0) / (jours(a.fin) - jours(a.debut) + 1); };
      var parCompte = {};
      liste.forEach(function (a) { (parCompte[a.compte] = parCompte[a.compte] || []).push(a); });
      // Deux attentes d'un même contrat facturé plusieurs fois en N-1 : périodes qui se suivent, même tarif mensuel à un tiers près.
      liste.forEach(function (a) {   // bornes en jours et tarif, lus une fois : la comparaison se fait deux à deux
        a.bornes = [a.origine, a.initiale].map(function (q) { return q ? [jours(q.debut), jours(q.fin)] : null; });
        a.tarif = a.montantN1 / duree(a.initiale.debut, a.initiale.fin);
      });
      var croise = function (p, q) { return p[0] <= q[1] && q[0] <= p[1]; };
      var memeContrat = function (a, b) {
        if (a.source === b.source) return a !== b;     // deux périodes successives d'une même facture
        if (!a.origine || !b.origine || croise(a.bornes[0], b.bornes[0]) || croise(a.bornes[1], b.bornes[1])) return false;
        var r = a.tarif / b.tarif;
        return r > 0.67 && r < 1.5 && (a.libelle === b.libelle || !autreContrat(a.libelle, b.libelle));
      };
      // La facture N-1 « x » court en même temps qu'une autre facture du contrat de l'attente « a » : ce sont deux contrats
      // au même libellé, l'un annuel et l'autre au trimestre par exemple. Elle ne couvre donc pas ses échéances.
      // Seules les attentes de l'exercice sont vues ici ; distincts() lit les factures, dont l'échéance peut tomber après la clôture.
      var parallele = function (a, x, q) {
        return !!q && !(Math.abs(jours(q.debut) - jours(a.initiale.debut)) <= 15 && Math.abs(jours(q.fin) - jours(a.initiale.fin)) <= 15 && jumelles(a.source).indexOf(x) !== -1) && parCompte[a.compte].some(function (b) { return b.source !== x && b.origine && !b.mere && commun(b.origine, q) > 15 && semblable(b, x) >= 0 && memeContrat(a, b); });
      };
      // Les factures des deux exercices, par compte.
      var facturees = [p, n].map(function (f) {
        var r = {};
        f.lignes.forEach(function (x) { if (parCompte[x.compte] && facture(x)) (r[x.compte] = r[x.compte] || []).push(x); });
        return r;
      });
      // Une facture de l'exercice au libellé d'un autre contrat ne solde l'attente que si rien ne la contredit, car un
      // contrat peut changer de nom : ni contrat à son nom en N-1, ni facture au nom de l'attente, et la même période.
      var etrangere = function (a, x, q) {
        if (!autreContrat(a.libelle, x.l.libelle)) return false;
        if (q && commun(a, q) < 0.8 * Math.max(jours(a.fin) - jours(a.debut) + 1, jours(q.fin) - jours(q.debut) + 1)) return true;
        return nomme(facturees[0][x.compte] || [], x.l.libelle, x) || nomme(facturees[1][x.compte] || [], a.libelle, x);
      };
      // Renouvellement d'un contrat commencé dans l'exercice : une facture sans période, bien antérieure, n'est pas la sienne.
      var tropTot = function (a, x) { return !!a.neuf && jours(x.l.date) < jours(a.debut) - 62; };
      // Facture reçue sans période, égale à un quart près au total de plusieurs attentes successives du même contrat
      // (quatre trimestres devenus une année) : { note, attentes }, ou null.
      var groupe = function (x) {
        var l = parCompte[x.compte].filter(function (a) {
          return a.origine && !a.mere && a.source !== x && !tropTot(a, x) && !a.factures.length && !a.couvre.length && !(o.refus && o.refus[a.codes[0]]) && semblable(a, x) >= 0 && ressemble(a.libelle, x.l.libelle) >= 0.6 && !autreContrat(a.libelle, x.l.libelle);
        }).sort(function (a, b) { return rang(a.debut) - rang(b.debut); }), mieux = null;
        l.forEach(function (a) {
          var c = [a], t = a.montantN1;
          l.forEach(function (b) {
            if (rang(b.debut) !== rang(lendemain(c[c.length - 1].fin)) || !c.every(function (v) { return memeContrat(v, b); })) return;
            c.push(b); t += b.montantN1;
            var rap = x.montant / t, s = semblable(a, x) + Math.min(rap, 1 / rap);
            if (rap >= 0.8 && rap <= 1.25 && (!mieux || s > mieux.note)) mieux = { note: s, attentes: c.slice() };
          });
        });
        return mieux;
      };
      // Une facture de l'exercice qui a la période d'une attente, à quinze jours près, et son montant, à un quart près, la solde
      // d'abord : sans cela, une facture d'un contrat voisin, plus ancienne, peut prendre sa place.
      var exacte = function (a, x, q) {
        var r = x.montant / a.montantN1;
        return !!q && r >= 0.8 && r <= 1.25 && Math.abs(jours(q.debut) - jours(a.debut)) <= 15 && Math.abs(jours(q.fin) - jours(a.fin)) <= 15 && !autreContrat(a.libelle, x.l.libelle);
      };
      var rapproche = function (x, deN, exact) {
        if (!parCompte[x.compte] || !facture(x)) return false;
        var q = x.periode && !x.periode.incoherente ? x.periode : null, prises = [], note = 0;
        // Contrat facturé moins souvent qu'en N-1 : la facture solde aussi les autres attentes de sa période.
        var proches = null, avecSuite = function (a) {
          var r = [a];
          if (!q) return r;
          proches = proches || parCompte[x.compte].filter(function (b) {
            return !(b.source === x || (deN && o.refus && o.refus[b.codes[0]]) || part(b, b.couvre) >= 0.9 || commun(b, q) <= 15 || semblable(b, x) < 0 || (deN ? autreContrat(b.libelle, x.l.libelle) : !suite(b, x, q) || parallele(b, x, q) || distincts(b.source, x) || decousues(b.source, x)));
          }).sort(function (b, c) { return rang(b.debut) - rang(c.debut); });
          proches.forEach(function (b) { if (r.every(function (c) { return b !== c && memeContrat(b, c); })) r.push(b); });
          return r;
        };
        parCompte[x.compte].forEach(function (a) {
          if (a.source === x || (deN && o.refus && o.refus[a.codes[0]]) || (!q && (!deN || a.factures.length || tropTot(a, x))) || part(a, a.couvre) >= 0.9 || (exact && !exacte(a, x, q))) return;
          if (deN ? etrangere(a, x, q) : !suite(a, x, q) || (q && decousues(a.source, x))) return;
          var s = semblable(a, x), c = q ? commun(a, q) : 0;
          if (s < 0 || (q && !c) || (!deN && (parallele(a, x, q) || distincts(a.source, x)))) return;
          // À période lue, on compare des montants mensuels : un petit avenant n'est pas la facture attendue.
          var rap = q ? (x.montant / duree(q.debut, q.fin)) / (a.montantN1 / duree(a.debut, a.fin)) : x.montant / a.montantN1;
          if (rap < (q ? 0.4 : 0.5) || rap > (q ? 2.5 : 2)) return;
          // Jours communs sur la plus longue des deux périodes : une facture annuelle n'est pas celle d'un contrat trimestriel.
          // Plusieurs échéances soldées ensemble se comparent par leur total ; à égalité, un contrat de même rythme l'emporte.
          var r = avecSuite(a), nb = 0, communs = 0, mt = 0, du = 0;
          r.forEach(function (b) { nb += jours(b.fin) - jours(b.debut) + 1; communs += q ? commun(b, q) : 0; mt += b.montantN1; du += duree(b.debut, b.fin); });
          if (r.length > 1) rap = (x.montant / duree(q.debut, q.fin)) / (mt / du);
          s += Math.min(rap, 1 / rap) + 2 * communs / Math.max(nb, q ? jours(q.fin) - jours(q.debut) + 1 : 0) - (r.length > 1 ? 0.3 : 0);
          if (s > note) { note = s; prises = r; }
        });
        if (exact && !prises.length) return false;
        var g = deN && !q ? groupe(x) : null;
        if (g && g.note > note) prises = g.attentes;
        if (deN && prises.length > 1) x.groupe = { debut: prises[0].debut, fin: prises[prises.length - 1].fin };
        if (deN && prises.length > 1) x.regroupe = prises.filter(function (a, i) { return prises.findIndex(function (b) { return b.source === a.source; }) === i; }).length;
        prises.forEach(function (a) {
          a.couvre.push(q || { debut: a.debut, fin: a.fin });
          if (deN) a.factures.push(x);
        });
        return true;
      };
      p.lignes.forEach(function (x) { rapproche(x, false); });
      n.lignes.slice().sort(function (x, y) { return rang(x.l.date) - rang(y.l.date); }).filter(function (x) { return !rapproche(x, true, true); }).forEach(function (x) { rapproche(x, true); });

      liste.forEach(function (a) {
        var cle = function () { a.codes.push(code6(a.base + "|" + rang(a.debut))); };
        // Dernier prix connu : la facture la plus récente du même contrat, de même rythme, reçue dans l'exercice. Deux contrats au même
        // libellé et aux mêmes dates : rien ne dit duquel vient cette facture, le prix de N-1 est gardé.
        if (a.origine && !(datees[cleTiers(a.source)] || []).some(function (z) { return z !== a.source && memeRythme(z, a.source) && ecartDebuts(z, a.source) <= 15 && memeObjet(a.source, z); })) {
          var l = jumelles(a.source).filter(function (y) { return y !== a.source && rang(y.periode.debut) > rang(a.origine.debut) && rang(y.periode.debut) < rang(a.debut); });
          var y = l.reduce(function (g, z) { return !g || rang(z.periode.debut) > rang(g.periode.debut) ? z : g; }, null);
          if (y && n.lignes.indexOf(y) !== -1 && y.montant !== a.montantN1 && !l.some(function (z) { return z !== y && ecartDebuts(z, y) <= 15; }) && !doubles.some(function (z) { return z.source === y; })) a.prix = y;
        }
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
        // Facture qui commence en cours d'échéance et la dépasse : seuls les jours d'avant restent attendus.
        if (part(a, a.couvre) < 0.5) a.couvre.forEach(function (q) {
          if (jours(q.debut) > jours(a.debut) + 15 && rang(q.debut) <= rang(a.fin) && rang(q.fin) >= rang(a.fin)) { a.fin = dateDe(jours(q.debut) - 1); a.coupee = true; }
        });
        if (rang(a.debut) > rang(a.fin) || jours(a.fin) - jours(a.debut) < 15 || part(a, a.couvre) >= 0.5) a.recue = true;
        else a.montant = Math.round((a.prix ? a.prix.montant : a.montantN1) * duree(a.debut, a.fin) / total);
        a.autre = a.recue && a.factures.some(function (x) { return autreContrat(a.libelle, x.l.libelle); });
        a.code = a.codes[a.codes.length - 1];
      });
      // Estimations gardées, mais à vérifier : le FEC ne dit pas s'il s'agit d'un seul contrat ou de deux, ni si un avoir y met fin.
      var FIN = /r[ée]sili[a-zé]*|cl[ôo]tur[a-zé]*|cessation|arr[êe]t|fin de contrat/gi;
      var avoirs = p.lignes.concat(n.lignes).filter(function (v) {
        return v.montant < 0 && /^6/.test(v.compte) && facture(v) && !couples.concat(couplesN1).some(function (c) { return c[0] === v; });
      });
      liste.forEach(function (a) {
        if (a.recue) return;
        var x = a.source, l = datees[cleTiers(x)] || [], derniere = a.origine ? jumelles(x).reduce(function (g, y) { return rang(y.periode.debut) > rang(g.periode.debut) ? y : g; }) : x, r = derniere.periode;
        // Avoir du même contrat, qui n'annule aucune facture en entier, porte sur la fin de la dernière période facturée (ou n'a pas de
        // période), et n'est suivi d'aucune facture qui aille jusqu'au bout de cette période.
        a.avoir = avoirs.filter(function (v) {
          var fini = v.l.libelle.search(FIN) !== -1, q = v.periode && !v.periode.incoherente ? v.periode : null;
          if (v.compte !== a.compte || !visee({ l: Object.assign({}, v.l, { libelle: v.l.libelle.replace(FIN, " ") }) }, derniere)) return false;
          if (!a.origine) return true;
          if (!fini && q && (!commun(q, r) || jours(q.fin) < jours(r.fin) - 15)) return false;
          return !l.some(function (z) { return z !== derniere && rang(z.l.date) >= rang(v.l.date) && jours(z.periode.fin) >= jours(r.fin) - 15 && memeObjet(x, z); });
        }).pop() || null;
        if (!a.origine) return;
        var y = l.filter(function (y) { return rang(y.periode.debut) > rang(a.origine.debut) && memeObjet(x, y) && decousues(x, y) && !distincts(x, y); })[0];
        if (y) { a.doute = { sorte: "interrompu", facture: y }; return; }
        // Pas de doute si la facture solde l'attente d'un contrat facturé en N-1 en même temps que celui-ci : ce sont deux contrats.
        y = (facturees[1][a.compte] || []).filter(function (y) {
          var q = y.periode;
          if (y === x || y.montant <= 0 || !q || q.incoherente || (o.refus && o.refus[a.codes[0]]) || part(a, [q]) < 0.5 || semblable(a, y) < 0 || autreContrat(a.libelle, y.l.libelle) || distincts(x, y)) return false;
          return (y.montant / duree(q.debut, q.fin)) / (a.montantN1 / duree(a.initiale.debut, a.initiale.fin)) >= 0.4 && !liste.some(function (b) { return b.factures.indexOf(y) !== -1 && b.origine && commun(b.origine, a.origine) > 15; });
        })[0];
        if (y) a.doute = { sorte: "couverte", facture: y };
      });
      // Deux factures de N-1 pour une même période, une seule pour la période suivante, qui court sur l'exercice : elle passe pour la
      // suite des deux. S'il y a deux contrats, l'échéance de l'un manque. À signaler, sauf si cette échéance reste attendue.
      p.lignes.forEach(function (x) {
        var l = datees[cleTiers(x)] || [], q = x.periode;
        if (l.indexOf(x) === -1 || rang(q.fin) < rang(o.ouverture)) return;
        l = l.filter(function (y) { return y !== x && memeRythme(x, y) && memeTarif(x, y) && memeObjet(x, y); });
        if (l.filter(function (y) { return succede(y.periode, q); }).length < 2 || l.some(function (y) { return commun(y.periode, q) > 15; }) ||
          liste.some(function (a) { return !a.recue && commun(a, q) > 15 && semblable(a, x) >= 0; })) return;
        isolees.push({ source: x, compte: x.compte, tiersLib: x.l.tiersLib || "", libelle: libelleBase(x.l.libelle, q), debut: q.debut, fin: q.fin, montant: x.montant });
      });
      // Estimations passées par une version antérieure, qui faisait repartir l'attente après la facture d'un autre
      // contrat du même fournisseur : leur code dépend de ce début. Le retrouver évite de les passer deux fois.
      var suivants = {};
      if (n.etalements.length) [p, n].forEach(function (f) {
        f.lignes.forEach(function (x) {
          if (!parCompte[x.compte] || !facture(x) || !x.periode || x.periode.incoherente) return;
          var d = lendemain(x.periode.fin), s = suivants[x.compte] = suivants[x.compte] || {};
          s[rang(d)] = d;
        });
      });
      liste.forEach(function (a) {
        var trouve = null, s = suivants[a.compte] || {}, premier = rang(a.ancien || a.initiale.debut);
        Object.keys(s).map(Number).sort(function (x, y) { return x - y; }).forEach(function (g) {
          if (g <= premier || g > rang(a.initiale.fin)) return;
          var c = code6(a.base + "|" + g), e = n.parCode[c];
          if (!e || e.compte !== a.compte || a.codes.indexOf(c) !== -1) return;
          a.codes.push(c);
          if (!trouve || e.attente || !n.parCode[trouve.code].attente) trouve = { code: c, debut: s[g] };
        });
        if (!trouve || a.factures.length || n.parCode[a.code]) return;
        a.code = trouve.code;
        if (trouve.debut.j > 1) a.partiel = mois(trouve.debut);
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
        // Facture qui solde plusieurs attentes : elle ne reprend qu'une estimation, les autres sont à annuler.
        else if (e.attente && !x && (a.recue || c !== a.code) && a.factures.some(function (y) { return y.groupe; })) { e.groupee = true; liees[c] = true; }
      });
      if (a.recue && a.factures.length && !a.factures[0].periode) a.factures[0].attendue = a.factures[0].groupe || a.initiale;
    });
    n.etalements.forEach(function (e) {
      if (!e.prevu || !e.attente || liees[e.code]) return;
      // Échéance coupée par une facture : son estimation reste à elle, ramenée à ses jours.
      if (liste.some(function (v) { return v.coupee && !v.recue && v.codes.indexOf(e.code) !== -1; })) return;
      var ns = Object.keys(e.parMois).map(Number), deb = deMois(Math.min.apply(null, ns)), fin = finDeMois(deMois(Math.max.apply(null, ns))), meilleur = null, note = 0;
      // Échéance dont vient l'estimation : ni la facture d'un autre fournisseur, ni celle d'une autre période, ni un refus.
      var de = liste.filter(function (v) { return v.codes.indexOf(e.code) !== -1; })[0];
      if (de && o.refus && o.refus[de.codes[0]]) return;
      n.lignes.forEach(function (x) {
        if (!facture(x) || x.dejaEtalee || x.estimation || x.compte !== e.compte || x.montant <= 0) return;
        var q = x.periode && !x.periode.incoherente ? x.periode : null, s = ressemble(e.libelle, x.l.libelle);
        if (de && (de.source === x || (de.tiers && x.l.tiers && de.tiers !== x.l.tiers) || (q && commun(q, de.initiale) <= 15))) return;
        if (s < 0.5 || autreContrat(e.libelle, x.l.libelle) || (q ? !commun(q, { debut: deb, fin: fin }) || duree(q.debut, q.fin) < 1.5 : x.montant < -e.attente * 0.8)) return;
        if (s >= note) { note = s; meilleur = x; }
      });
      if (!meilleur) return;
      meilleur.estimation = e.code;
      meilleur.attendue = meilleur.attendue || { debut: deb, fin: finApres(deb, 12) };
      liste.forEach(function (a) { if (a.codes.indexOf(e.code) !== -1) { a.recue = true; a.factures.push(meilleur); } });
    });
    // Estimation déjà passée en facture non parvenue, sans écriture inverse, alors que sa facture est dans l'exercice : charge comptée deux fois.
    n.etalements.forEach(function (e) {
      e.factureFnp = null;
      if (!e.fnp || e.attente || e.repris <= 0) return;
      var de = liste.filter(function (v) { return v.codes.indexOf(e.code) !== -1; })[0], ns = Object.keys(e.parMois).map(Number);
      if (n.lignes.some(function (x) { return !x.etalement && x.compte === e.compte && x.montant === -e.repris; })) return;     // reprise à la main
      if (de) { e.factureFnp = de.recue && de.factures[de.factures.length - 1] || null; return; }
      if (!ns.length) return;
      var q = { debut: deMois(Math.min.apply(null, ns)), fin: finDeMois(deMois(Math.max.apply(null, ns))) };
      e.factureFnp = n.lignes.filter(function (x) {
        return facture(x) && x.montant > 0 && x.compte === e.compte && x.periode && !x.periode.incoherente && commun(x.periode, q) > 15 && ressemble(e.libelle, x.l.libelle) >= 0.5 && !autreContrat(e.libelle, x.l.libelle);
      })[0] || null;
    });
    // Facture annulée par un avoir puis refacturée sans période : la refacturation prend sa période, sauf si une autre facture
    // du même contrat la porte déjà ou si plusieurs factures peuvent convenir sans former ensemble son montant.
    couples.forEach(function (c) {
      var f = c[1], q = f.periode;
      if (!q || q.incoherente || duree(q.debut, q.fin) < 1.5) return;
      var libres = n.lignes.filter(function (x) { return x !== f && facture(x) && x.montant > 0 && soldeesN.indexOf(x) === -1 && x.compte === f.compte; });
      if (libres.some(function (x) { return x.periode && commun(x.periode, q) > 15 && (x.l.tiers || "") === (f.l.tiers || "") && !autreContrat(x.l.libelle, f.l.libelle); })) return;
      var c2 = refacture(libres.filter(function (x) { return !x.periode && !x.attendue && !x.dejaEtalee; }), f, c[0]);
      c2.prises.forEach(function (x) { x.refacture = f; x.attendue = { debut: q.debut, fin: q.fin }; });
      c2.doute.forEach(function (x) { x.refactureDouteuse = f; });
    });
    liste.ecartees = ecartees;
    liste.doubles = doubles;
    liste.isolees = isolees;
    liste.courtes = courtes;
    return liste.sort(function (a, b) { return a.compte < b.compte ? -1 : a.compte > b.compte ? 1 : b.montantN1 - a.montantN1; });
  }

  // Écritures d'estimation d'une facture attendue, un mois sur l'autre, jusqu'au mois de « jusqua » compris.
  // a : { code, compte, libelle, estimation } ; sort : "" (reste en 4886), "fnp" (408100 à la clôture) ou
  // "annule" (reprise de ce qui est déjà écrit, à la date « jusqua »). Les mois déjà écrits ne le sont pas à nouveau,
  // ceux d'avant l'exercice non plus. a.ancien : estimations passées avec l'ancienne période (contrat de 12 à 13 mois) ;
  // la part écrite avant le début retenu est reprise sur son mois. a.partiel : mois où l'ancienne estimation commençait
  // en cours de mois, à compléter. a.coupee : fin avancée par une facture reçue ; les mois écrits au-delà sont repris. Renvoie { parts, nouveau, corrections, corrige, deja, total, net (effet sur la charge), ecritures }.
  function estime(a, montant, debut, fin, jusqua, o, sort) {
    var tot = repartit(montant, debut, fin, { ouverture: debut, cloture: o.cloture, apres: true, finMois: o.finMois });
    var e = a.estimation, cp = contrepartie(a.compte), limite = Math.min(mois(jusqua), mois(o.cloture));
    var r = { toutes: tot.parts, parts: [], nouveau: 0, corrections: [], corrige: 0, deja: e ? -e.attente : 0, ecritures: [], contrepartie: cp };
    var borne = function (d) { return rang(d) < rang(o.ouverture) ? o.ouverture : rang(d) > rang(o.cloture) ? o.cloture : d; };
    // Ramène un mois déjà écrit à ce qui revient à la période retenue ; daté du même mois, il n'est repris qu'une fois.
    var corrige = function (n, attendu) {
      var ecart = attendu - (e.parMois[n] || 0), dn = deMois(n);
      if (ecart >= 0) return;
      r.corrections.push({ n: n, a: dn.a, m: dn.m, date: borne(o.finMois ? finDeMois(dn) : dn), montant: ecart });
      r.corrige += ecart;
      paire(r.ecritures, a.code, r.corrections[r.corrections.length - 1].date, "Estimation - " + a.libelle + " - " + dn.a + "/" + deux(dn.m), ecart, a.compte, cp);
    };
    var revoit = !!(a.ancien && e && e.attente && sort !== "annule");
    if (revoit) Object.keys(e.parMois).map(Number).sort(function (x, y) { return x - y; }).forEach(function (n) { if (n >= mois(o.ouverture) && n < mois(debut)) corrige(n, 0); });
    var coupe = !!(a.coupee && e && e.attente && sort !== "annule");
    if (coupe) Object.keys(e.parMois).map(Number).sort(function (x, y) { return x - y; }).forEach(function (n) { if (n > mois(fin) && n <= mois(o.cloture)) corrige(n, 0); });
    if (sort !== "annule") tot.parts.forEach(function (p) {
      var ecrit = !!(e && e.attente && e.parMois[p.n]);
      if (p.n < mois(o.ouverture) || p.n > limite || p.apres || (ecrit && a.partiel !== p.n && !(revoit && p.n === mois(debut)) && !(coupe && p.n === mois(fin)))) return;
      var d = p.date, mt = p.montant;
      // Exercice ouvert en cours de mois : les jours d'avant l'ouverture ne sont pas estimés.
      if (p.n === mois(o.ouverture)) {
        var q = poids(debut, fin).filter(function (x) { return x.n === p.n; })[0];
        if (p.n === mois(o.cloture)) q.au = Math.min(q.au, o.cloture.j);
        mt -= jusquAu(mt, q, o.ouverture.j - 1);
        if (!mt && p.montant) return;
      }
      if (ecrit) {
        if ((revoit && p.n === mois(debut)) || (coupe && p.n === mois(fin))) corrige(p.n, mt);
        mt = a.partiel === p.n ? mt - e.parMois[p.n] : 0;
        if (mt <= 0) return;
      }
      if (!mt) return;
      d = borne(d);
      r.parts.push({ n: p.n, a: p.a, m: p.m, date: d, montant: mt });
      r.nouveau += mt;
      paire(r.ecritures, a.code, d, "Estimation - " + a.libelle + " - " + p.a + "/" + deux(p.m), mt, a.compte, cp);
    });
    r.total = r.deja + r.nouveau + r.corrige;
    r.net = r.nouveau + r.corrige;
    if (sort === "fnp") paire(r.ecritures, a.code, o.cloture, "Reprise estimation - FNP " + a.libelle, r.total, cp, "408100");
    if (sort === "annule") {
      paire(r.ecritures, a.code, rang(jusqua) > rang(o.cloture) ? o.cloture : jusqua, "Reprise estimation - " + a.libelle, r.deja, cp, a.compte);
      r.net = -r.deja; r.total = 0;
    }
    return r;
  }

  // ---------- Résultat de chaque mois ----------
  // lignes : { date, compte, debit, credit } du FEC ; ecritures : celles proposées, datées par « jour ». Rend un rang par
  // mois de l'exercice, même entamé : { n, produits, charges, fec, effet, apres }. Une ligne datée avant l'ouverture est
  // comptée à part (avant), comme le fait le solde des comptes ; après la clôture, elle ne compte pas.
  function parMois(lignes, ecritures, ouverture, cloture) {
    var n0 = mois(ouverture), fin = rang(cloture), r = [], vide = function (n) { return { n: n, produits: 0, charges: 0, fec: 0, effet: 0, apres: 0 }; }, avant = vide(null);
    for (var n = n0; n <= mois(cloture); n++) r.push(vide(n));
    var place = function (d) { return rang(d) > fin ? null : rang(d) < rang(ouverture) ? avant : r[mois(d) - n0]; };
    lignes.forEach(function (l) {
      var m = /^[67]/.test(l.compte) ? place(l.date) : null;
      if (!m) return;
      if (l.compte.charAt(0) === "7") m.produits += l.credit - l.debit; else m.charges += l.debit - l.credit;
    });
    ecritures.forEach(function (e) { var m = /^[67]/.test(e.compte) ? place(e.jour) : null; if (m) m.effet += (e.credit || 0) - (e.debit || 0); });
    r.concat([avant]).forEach(function (m) { m.fec = m.produits - m.charges; m.apres = m.fec + m.effet; });
    return { mois: r, avant: avant.produits || avant.charges || avant.effet ? avant : null };
  }

  var api = { CYCLES: CYCLES, cycle: cycle, nomCycle: nomCycle, intitule: intitule, contrepartie: contrepartie, dates: dates, periode: periode,
              poids: poids, duree: duree, moisEntiers: moisEntiers, finApres: finApres, repartit: repartit, code6: code6, libelleBase: libelleBase,
              reconnait: reconnait, analyse: analyse, etale: etale, poseTiers: poseTiers, ressemble: ressemble, attendues: attendues, porteurs: porteurs, utileN1: utileN1, montantFacture: montantFacture, visee: visee, estime: estime, effet: effet, parMois: parMois, rang: rang, mois: mois, finDeMois: finDeMois, lendemain: lendemain, dateFr: dateFr };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MoteurCutoff = api;
})(typeof window !== "undefined" ? window : this);
