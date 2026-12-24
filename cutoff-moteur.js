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
      var c = codeDe(l) || (/^[A-Z0-9]{6}$/.test(piece) && /^Transfert - | - \d{4}\/\d{2}/.test(l.libelle || "") ? piece : "");
      if (!c || parCode[c]) return;
      liste.push(parCode[c] = { code: c, compte: "", contrepartie: l.compte, libelle: "", transfert: 0, repris: 0, mois: 0, attente: 0, source: null, dateTransfert: null });
    });
    lignes.forEach(function (l) {
      var c = codeDe(l), e = parCode[c] || parCode[c = String(l.piece || "").trim()];
      if (!e || !/^([67]|488[67])/.test(l.compte)) return;
      codes.set(l, c);
      var mt = l.debit - l.credit;
      if (/^488/.test(l.compte)) { e.attente += mt; return; }
      e.compte = e.compte || l.compte;
      if (/^Transfert - /.test(l.libelle)) { e.transfert -= mt; e.dateTransfert = l.date; }
      else { e.repris += mt; e.mois++; }
      if (!e.libelle) e.libelle = l.libelle.replace(/^Transfert - /, "").replace(/\s-\s*[A-Z0-9]{6}\s*$/, "").replace(/\s-\s*\d{4}\/\d{2}\s*$/, "");
    });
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
      var x = { l: l, compte: l.compte, montant: l.debit - l.credit, code: "", periode: null, dates: [], etalement: rec.codes.get(l) || "", dejaEtalee: "" };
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
    return { lignes: liste, etalements: rec.liste };
  }

  // Étalement d'une ligne sur une période. Renvoie { parts, anterieur, posterieur, sansEffet, ecritures }.
  // sansEffet : tout le montant revient sur le mois où il est déjà comptabilisé.
  function etale(x, debut, fin, o) {
    var r = repartit(x.montant, debut, fin, o), cp = contrepartie(x.compte), base = libelleBase(x.l.libelle, x.periode);
    r.sansEffet = x.montant === 0 || (r.parts.length === 1 && r.parts[0].montant === x.montant && r.parts[0].n === mois(x.l.date));
    r.contrepartie = cp;
    r.ecritures = [];
    if (r.sansEffet) return r;
    // mt > 0 : débit du premier compte, crédit du second.
    var ecrit = function (date, libelle, mt, premier, second) {
      if (!mt) return;
      var d = mt > 0 ? premier : second, c = mt > 0 ? second : premier, a = Math.abs(mt);
      [cp === d ? [d, a, null] : [c, null, a], cp === d ? [c, null, a] : [d, a, null]].forEach(function (v, i) {
        r.ecritures.push({ date: dateFr(date), jour: date, piece: x.code, compte: v[0], libelle: libelle + " - " + x.code, debit: v[1], credit: v[2], debut: i === 0 });
      });
    };
    ecrit(x.l.date, "Transfert - " + base, x.montant, cp, x.compte);
    r.parts.forEach(function (p) { ecrit(p.date, base + " - " + p.a + "/" + deux(p.m), p.montant, x.compte, cp); });
    return r;
  }
  // Effet des écritures sur le compte de charge ou de produit, jusqu'à une date comprise.
  function effet(x, r, limite) {
    if (r.sansEffet) return { transfert: 0, repris: 0, net: 0 };
    var s = rang(limite), t = rang(x.l.date) <= s ? x.montant : 0;
    var repris = r.parts.reduce(function (c, p) { return c + (rang(p.date) <= s ? p.montant : 0); }, 0);
    return { transfert: t, repris: repris, net: repris - t };
  }

  var api = { CYCLES: CYCLES, cycle: cycle, nomCycle: nomCycle, intitule: intitule, contrepartie: contrepartie, dates: dates, periode: periode,
              poids: poids, duree: duree, finApres: finApres, repartit: repartit, code6: code6, libelleBase: libelleBase,
              reconnait: reconnait, analyse: analyse, etale: etale, effet: effet, rang: rang, mois: mois, finDeMois: finDeMois, dateFr: dateFr };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MoteurCutoff = api;
})(typeof window !== "undefined" ? window : this);
