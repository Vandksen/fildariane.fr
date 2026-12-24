// Moteur des contrôles de cohérence menés sur un FEC (Contrôle de cohérence, section 08).
// Entrée : le résultat de MoteurFec.lire() pour l'exercice N, et pour N-1 s'il est déposé.
// Les écritures de clôture (détermination du résultat, bilan de clôture) sont écartées avant
// tout calcul. Chaque contrôle rend un statut :
//   anomalie (règle franchie sans ambiguïté), justifier (écart à expliquer), info (à revoir),
//   conforme (contrôle mené, rien relevé), sansobjet (contrôle impossible, motif donné).
// Montants en centimes. Chaque montant calculé porte sa piste de calcul (lignes au format de
// M.pisteCalcul : [signe, libellé, montant, « dont … »]).
// Le fichier sert au navigateur (window.MoteurCoherenceFec) comme aux contrôles lancés avec node
// (scripts/controle-coherence-fec.js).
(function (racine) {
  "use strict";
  var F = typeof module !== "undefined" && module.exports ? require("./fec-moteur.js") : racine.MoteurFec;
  var rang = F.rang, dateFr = F.dateFr;

  var STATUTS = { anomalie: "Anomalie", justifier: "À justifier", info: "Information", conforme: "Conforme", sansobjet: "Sans objet" };
  var ORDRE = { anomalie: 0, justifier: 1, info: 2, conforme: 3, sansobjet: 4 };
  var MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  var MAX_DETAIL = 12;

  // ---- Outils -------------------------------------------------------------------------------
  // Écriture d'à-nouveaux : comme F.estAN, avec « à nouveau » en mots entiers (« La Nouveauté » ou
  // « S.A. NOUVEAU MONDE » n'en sont pas).
  // « Report à nouveau » est aussi le nom du compte 11 : dans le libellé d'une ligne, il ne vaut à-nouveau
  // que si l'écriture est datée de l'ouverture (voir marqueOuverture) et n'est pas une affectation du résultat.
  function sansAccents(t) { return String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function estAN(l) {
    if (/^(AN|RAN|A-?NOUV|ANO)$/i.test(l.journal)) return true;
    if (!/nouveau/i.test(l.journalLib + " " + l.libelle)) return false;
    var lib = texteAN(l.libelle);
    if (MOTIF_AN.test(texteAN(l.journalLib)) || MOTIF_AN.test(lib.replace(/reports?[^a-z0-9]*a[^a-z0-9]*nouveaux?/g, " "))) return true;
    return l.ouverture === true && estReport(l);
  }
  var MOTIF_AN = /(^|[^a-z0-9])a[^a-z0-9]*nouveaux?([^a-z]|$)/;
  function texteAN(s) { return sansAccents(s).replace(/(^|[^a-z0-9])s[. ]+a(?![a-z0-9])/g, "$1sa"); }
  function estReport(l) { var lib = texteAN(l.libelle); return MOTIF_AN.test(lib) && !/affect/.test(lib); }
  // Compte repris à l'ouverture, hors ceux que mouvemente aussi une affectation en « report à nouveau ».
  function compteRepris(l) { return !/^(1[0-2]|4[45])/.test(l.compte); }
  // Marque les lignes datées de l'ouverture : au plus tard le premier jour de l'exercice s'il est connu,
  // sinon à la première date du fichier.
  function marqueOuverture(lignes, debut) {
    var r = debut ? rang(debut) : lignes.reduce(function (m, l) { return Math.min(m, rang(l.date)); }, Infinity);
    lignes.forEach(function (l) { l.ouverture = rang(l.date) <= r; });
  }
  // Exercice encore inconnu : une écriture « Report à nouveau » qui reprend un autre compte de bilan que ceux d'une affectation
  // vaut aussi à-nouveau, même précédée d'écritures mal datées.
  function marqueReprises(lignes) {
    var reprises = {};
    lignes.forEach(function (l) { if (/^[1-5]/.test(l.compte) && compteRepris(l) && estReport(l)) reprises[cle(l)] = true; });
    lignes.forEach(function (l) { if (reprises[cle(l)]) l.ouverture = true; });
  }
  // Clé d'une écriture : journal et numéro. Numéro repris à plusieurs dates (numérotation mensuelle) : une date
  // dont les lignes s'équilibrent est une écriture à part. Sans numéro : la date, et la pièce quand ses lignes du
  // jour s'équilibrent, comme pour la reconnaissance de la clôture (voir marqueEcritures).
  function cle(l) { return l.ecriture || F.cleEcriture(l); }
  function marqueEcritures(lignes) {
    var dates = {}, pieces = {};
    var clePiece = function (l) { return F.cleEcriture(l) + "\u0001" + l.piece; };
    lignes.forEach(function (l) {
      if (!l.num && l.piece) pieces[clePiece(l)] = (pieces[clePiece(l)] || 0) + l.debit - l.credit;
      var d = dates[F.cleEcriture(l)] = dates[F.cleEcriture(l)] || {};
      d[rang(l.date)] = (d[rang(l.date)] || 0) + l.debit - l.credit;
    });
    lignes.forEach(function (l) {
      var k = F.cleEcriture(l), d = dates[k];
      if (!l.num) { l.ecriture = l.piece && pieces[clePiece(l)] === 0 ? clePiece(l) : k; return; }
      l.ecriture = Object.keys(d).length > 1 && d[rang(l.date)] === 0 ? k + "\u0001" + rang(l.date) : k;
    });
  }
  function deux(n) { return (n < 10 ? "0" : "") + n; }
  function eur(c) {
    var a = Math.abs(Math.round(c));
    return (c < 0 ? "-" : "") + String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + "," + deux(a % 100) + " €";
  }
  function pluriel(n, un, plusieurs) { return n + " " + (n > 1 ? plusieurs : un); }
  function jour(d) { return Date.UTC(d.a, d.m - 1, d.j) / 864e5; }
  function deJour(n) { var x = new Date(n * 864e5); return { a: x.getUTCFullYear(), m: x.getUTCMonth() + 1, j: x.getUTCDate() }; }
  function plusMois(d, k) {
    var t = d.a * 12 + d.m - 1 + k, a = Math.floor(t / 12), m = t - a * 12 + 1;
    return { a: a, m: m, j: Math.min(d.j, new Date(Date.UTC(a, m, 0)).getUTCDate()) };
  }
  function finDeMois(d) { return { a: d.a, m: d.m, j: new Date(Date.UTC(d.a, d.m, 0)).getUTCDate() }; }
  function lendemain(d) { return deJour(jour(d) + 1); }
  function veille(d) { return deJour(jour(d) - 1); }
  function moisDe(d) { return MOIS[d.m - 1] + " " + d.a; }
  // Index du mois de la date d dans l'exercice qui commence en debut (0 = premier mois).
  function indexMois(d, debut) { return (d.a * 12 + d.m) - (debut.a * 12 + debut.m); }
  function nbMois(debut, fin) { return indexMois(fin, debut) + 1; }
  // Compte sans ses zéros de fin, pour comparer deux plans de longueurs différentes (512 et 51200000).
  function court(c) { while (c.length > 3 && c.charAt(c.length - 1) === "0") c = c.slice(0, -1); return c; }
  function mediane(v) {
    var s = v.slice().sort(function (a, b) { return a - b; }), k = Math.floor(s.length / 2);
    return s.length % 2 ? s[k] : Math.round((s[k - 1] + s[k]) / 2);
  }
  function refLigne(l) { return [dateFr(l.date), l.journal, l.piece, l.libelle, { m: l.debit || null }, { m: l.credit || null }]; }
  var TITRES_LIGNES = ["Date", "Journal", "Pièce", "Libellé", "Débit", "Crédit"];
  var DROITE_LIGNES = [false, false, false, false, true, true];
  // Piste d'un total fait de plusieurs montants : les premiers, puis le reste regroupé.
  function pisteSomme(items, titreTotal, max) {
    max = max || 7;
    var lignes = [], total = 0, reste = 0, nbReste = 0;
    items.forEach(function (x, k) {
      total += x[1];
      if (k < max) lignes.push([k ? "+" : "", x[0], x[1]]);
      else { reste += x[1]; nbReste++; }
    });
    if (nbReste) lignes.push(["+", "Autres (" + nbReste + ")", reste]);
    lignes.push(["=", titreTotal, total]);
    return lignes;
  }

  // Fin de l'exercice d'un fichier : date de clôture du nom, ou fin du mois de la dernière écriture.
  function finDe(r) {
    if (r.cloture) return r.cloture;
    var max = null;
    r.lignes.forEach(function (l) { if (!estAN(l) && (!max || rang(l.date) > rang(max))) max = l.date; });
    return max ? finDeMois(max) : null;
  }
  // Date d'ouverture portée par un à-nouveau : daté de la veille (31/12), il compte pour le lendemain.
  function dateAN(l) { return l.date.j === finDeMois(l.date).j ? lendemain(l.date) : l.date; }
  // Première écriture hors à-nouveaux, et dernier à-nouveau au plus tard à cette date : un report détaillé
  // garde les dates d'origine.
  function premiereDate(lignes) {
    return lignes.reduce(function (m, l) { return !estAN(l) && (!m || rang(l.date) < rang(m)) ? l.date : m; }, null);
  }
  function dernierAN(lignes, limite) {
    return lignes.reduce(function (m, l) {
      var d = estAN(l) ? dateAN(l) : null;
      return d && (!limite || rang(d) <= rang(limite)) && (!m || rang(d) > rang(m)) ? d : m;
    }, null);
  }
  // Écritures (hors à-nouveaux) antérieures à la date d : isolées s'il n'y en a qu'une, ou au plus la moitié de ce
  // que compte en moyenne un mois à partir de d. Aucune : vrai.
  function isolees(lignes, d) {
    var avant = {}, apres = {}, max = d;
    lignes.forEach(function (l) {
      if (estAN(l)) return;
      (rang(l.date) < rang(d) ? avant : apres)[cle(l)] = true;
      if (rang(l.date) > rang(max)) max = l.date;
    });
    var mois = (max.a * 12 + max.m) - (d.a * 12 + d.m) + 1;
    return Object.keys(avant).length <= Math.max(1, Object.keys(apres).length / mois / 2);
  }
  // Ouverture donnée par la reprise des soldes, même précédée d'écritures mal datées si elles sont isolées ; null si
  // la reprise ne permet pas de conclure. debut : premier jour des douze mois. Un report détaillé garde les dates
  // d'origine : avant les douze mois, une date en cours de mois ne vaut ouverture que si les écritures antérieures aux
  // douze mois ne sont pas isolées. Reprise saisie en cours de mois : l'exercice s'ouvre le premier du mois.
  function ouvertureReprise(lignes, reprise, debut, min) {
    var vus = {}, dates = reprise.map(dateAN).filter(function (d) { return !vus[rang(d)] && (vus[rang(d)] = true); })
      .sort(function (a, b) { return rang(b) - rang(a); });
    for (var i = 0; i < dates.length; i++) {
      var d = dates[i], premier = { a: d.a, m: d.m, j: 1 }, ecart = (d.a * 12 + d.m) - (debut.a * 12 + debut.m);
      if (ecart < 0 && !(min && rang(min) < rang(debut))) return null;
      if (!isolees(lignes, premier)) continue;
      if (!ecart) return debut;
      if (ecart < 0 && d.j !== 1 && isolees(lignes, debut)) return null;
      return premier;
    }
    return null;
  }
  // Dates de l'exercice N, proposées à l'utilisateur qui peut les corriger.
  function exercice(rN, rP) {
    var debut, fin;
    marqueOuverture(rN.lignes);
    marqueEcritures(rN.lignes);
    marqueReprises(rN.lignes);
    if (rP) marqueOuverture(rP.lignes);
    var reprise = rN.lignes.filter(function (l) { return estAN(l) && compteRepris(l); });
    if (rN.cloture) {
      fin = rN.cloture;
      // Clôture en fin de mois : début au premier du mois suivant, un an plus tôt (28/02/2029 : 01/03/2028).
      var unAn = plusMois(fin, -12);
      debut = rP && finDe(rP) ? lendemain(finDe(rP)) : lendemain(fin.j === finDeMois(fin).j ? finDeMois(unAn) : unAn);
      if (!(rP && finDe(rP))) {
        // Exercice de plus ou de moins de douze mois : ouvert à la date des à-nouveaux, comme dans la Supervision.
        if (!reprise.some(function (l) { return rang(dateAN(l)) === rang(debut); })) {
          var premiere = premiereDate(rN.lignes), repris = ouvertureReprise(rN.lignes, reprise, debut, premiere);
          if (repris) debut = repris;
          else if (premiere && rang(premiere) < rang(debut)) {
            // Sans reprise probante, des écritures antérieures aux douze mois ne reculent l'ouverture que si elles ne
            // sont pas isolées, ou portent le capital d'une création ; sinon elles restent hors exercice (31).
            var limite = debut, creation = rN.lignes.some(function (l) { return !estAN(l) && /^101/.test(l.compte) && l.credit > 0 && rang(l.date) < rang(limite); });
            if (creation || !isolees(rN.lignes, debut)) debut = dernierAN(rN.lignes, premiere) || { a: premiere.a, m: premiere.m, j: 1 };
          }
        }
      }
    } else if (rP && finDe(rP)) {
      debut = lendemain(finDe(rP));
      fin = veille(plusMois(debut, 12));
    } else {
      var min = null;
      rN.lignes.forEach(function (l) {
        var d = estAN(l) ? dateAN(l) : l.date;
        if (!min || rang(d) < rang(min)) min = d;
      });
      if (!min) return null;
      // Des à-nouveaux précédés d'écritures isolées, mal datées, fixent l'ouverture, comme avec une date de clôture.
      debut = { a: min.a, m: min.m, j: 1 };
      debut = ouvertureReprise(rN.lignes, reprise, debut, min) || debut;
      fin = veille(plusMois(debut, 12));
    }
    return { debut: debut, fin: fin };
  }
  // Journaux de banque : plus de 80 % de leurs écritures touchent un 512.
  function journauxBanque(lignes) {
    var par = {};
    lignes.forEach(function (l) {
      if (estAN(l)) return;
      var j = par[l.journal] || (par[l.journal] = { ecritures: {}, banque: {} });
      var k = cle(l);
      j.ecritures[k] = true;
      if (/^512/.test(l.compte)) j.banque[k] = true;
    });
    var out = {};
    Object.keys(par).forEach(function (code) {
      var n = Object.keys(par[code].ecritures).length, b = Object.keys(par[code].banque).length;
      if (n && b / n > 0.8) out[code] = true;
    });
    return out;
  }

  // ---- 31. Écritures hors exercice -----------------------------------------------------------
  function c31(x) {
    var c = { num: "31", titre: "Écritures hors exercice" };
    var rd = rang(x.ex.debut), rf = rang(x.ex.fin), hors = [], avant = 0, apres = 0, ecr = {}, anDecales = {};
    x.lN.forEach(function (l) {
      var r = rang(l.date);
      if (estAN(l) && r <= rd) { if (r !== rd) anDecales[cle(l)] = true; return; }
      if (r < rd) { avant += l.debit; hors.push(l); ecr[cle(l)] = true; }
      else if (r > rf) { apres += l.debit; hors.push(l); ecr[cle(l)] = true; }
    });
    var nbAN = Object.keys(anDecales).length;
    if (!hors.length) {
      c.statut = nbAN ? "info" : "conforme";
      c.message = "Toutes les écritures sont datées entre le " + dateFr(x.ex.debut) + " et le " + dateFr(x.ex.fin) + "." +
        (nbAN ? " Les à-nouveaux sont datés avant le premier jour de l'exercice." : "");
      c.action = nbAN ? "Dater les à-nouveaux du " + dateFr(x.ex.debut) + "." : "";
      return c;
    }
    var nb = Object.keys(ecr).length;
    c.statut = "anomalie";
    c.message = pluriel(nb, "écriture datée", "écritures datées") + " hors de l'exercice du " + dateFr(x.ex.debut) + " au " + dateFr(x.ex.fin) +
      " (" + [avant ? eur(avant) + " avant le début" : "", apres ? eur(apres) + " après la fin" : ""].filter(Boolean).join(", ") + ", au débit).";
    c.action = "Reclasser ces écritures sur le bon exercice, ou vérifier que l'export ne couvre pas deux exercices et que les dates d'exercice saisies sont justes.";
    c.montant = avant + apres;
    c.piste = { titre: "Écritures hors exercice", lignes: [["", "Débits des écritures avant le " + dateFr(x.ex.debut), avant],
      ["+", "Débits des écritures après le " + dateFr(x.ex.fin), apres], ["=", "Montant en jeu", avant + apres]] };
    c.tableau = { titres: TITRES_LIGNES, droite: DROITE_LIGNES, lignes: hors.slice(0, MAX_DETAIL).map(refLigne), reste: Math.max(0, hors.length - MAX_DETAIL) };
    return c;
  }

  // ---- 41. À-nouveaux N = soldes de clôture N-1 ----------------------------------------------
  function c41(x) {
    var c = { num: "41", titre: "À-nouveaux N égaux aux soldes de clôture N-1" };
    if (!x.lP) {
      c.statut = "sansobjet";
      c.message = "Déposez aussi le FEC de N-1 : le contrôle compare les à-nouveaux de N aux soldes de clôture de N-1.";
      return c;
    }
    var an = x.lN.filter(estAN);
    if (!an.length) {
      c.statut = "justifier";
      c.message = "Aucune écriture d'à-nouveaux reconnue dans le FEC de N (journal AN, RAN, ANO, ou libellé « à nouveau »).";
      c.action = "Vérifier que l'export comprend les à-nouveaux : sans eux, les soldes de bilan du FEC ne sont que des mouvements de l'exercice.";
      return c;
    }
    var par = {}, ordre = [], res67 = 0, solde12 = 0;
    var ligneDe = function (k, l) {
      var r = par[k];
      if (!r) { r = par[k] = { compte: k, libelle: "", an: 0, clo: 0, gestion: /^[67]/.test(k) }; ordre.push(r); }
      if (!r.libelle && l && l.compteLib) r.libelle = l.compteLib;
      return r;
    };
    an.forEach(function (l) {
      if (!/^[1-7]/.test(l.compte)) return;
      ligneDe(/^12/.test(l.compte) ? "12" : court(l.compte), l).an += l.debit - l.credit;
    });
    x.lP.forEach(function (l) {
      if (/^[67]/.test(l.compte)) { res67 += l.debit - l.credit; return; }
      if (!/^[1-5]/.test(l.compte)) return;
      if (/^12/.test(l.compte)) { solde12 += l.debit - l.credit; ligneDe("12", null); return; }
      ligneDe(court(l.compte), l).clo += l.debit - l.credit;
    });
    // Compte 12 : solde N-1 après détermination du résultat (les écritures de clôture sont écartées).
    // Un résultat N-1 absent des à-nouveaux est un écart, même si aucun fichier ne porte de compte 12.
    if (solde12 + res67) ligneDe("12", null);
    if (par["12"]) { par["12"].clo = solde12 + res67; par["12"].libelle = "Résultat (comptes 12)"; }
    var ecarts = ordre.filter(function (r) { return r.an !== r.clo; }).sort(function (a, b) { return Math.abs(b.an - b.clo) - Math.abs(a.an - a.clo); });
    var nbBilan = ordre.filter(function (r) { return !r.gestion; }).length;
    if (!ecarts.length) {
      c.statut = "conforme";
      c.message = "Les à-nouveaux de N reprennent au centime les soldes de clôture N-1 des " + nbBilan + " comptes de bilan.";
      return c;
    }
    var gestion = ecarts.filter(function (r) { return r.gestion; }).length;
    c.statut = "anomalie";
    c.message = pluriel(ecarts.length, "compte dont l'à-nouveau diffère", "comptes dont l'à-nouveau diffère") + " du solde de clôture N-1" +
      (gestion ? ", dont " + pluriel(gestion, "compte de gestion (classe 6 ou 7) repris", "comptes de gestion (classe 6 ou 7) repris") + " en à-nouveau" : "") +
      ". Plus gros écart : compte " + ecarts[0].compte + ", " + eur(Math.abs(ecarts[0].an - ecarts[0].clo)) + ".";
    c.action = "Corriger les à-nouveaux : le bilan d'ouverture doit reprendre le bilan de clôture précédent (C. com., art. L123-19). Si le plan de comptes a changé, rapprocher les comptes un à un.";
    c.montant = 0;
    ecarts.forEach(function (r) { c.montant += Math.abs(r.an - r.clo); });
    c.piste = { titre: "Total des écarts, en valeur absolue", lignes: pisteSomme(ecarts.map(function (r) { return ["Compte " + r.compte, Math.abs(r.an - r.clo)]; }), "Total des écarts") };
    c.tableau = { titres: ["Compte", "Intitulé", "À-nouveau N", "Clôture N-1", "Écart"], droite: [false, false, true, true, true],
      lignes: ecarts.slice(0, MAX_DETAIL).map(function (r) {
        var clo = { m: r.clo, signe: true };
        if (r.compte === "12") clo.piste = { titre: "Solde du 12 après détermination du résultat N-1", lignes: [["", "Solde des comptes 12 au FEC N-1", solde12], ["+", "Solde des classes 6 et 7 de N-1", res67], ["=", "Clôture N-1", r.clo]] };
        return [r.compte, r.libelle + (r.gestion ? " (compte de gestion)" : ""), { m: r.an, signe: true }, clo,
          { m: r.an - r.clo, signe: true, piste: { titre: "Écart du compte " + r.compte, lignes: [["", "À-nouveau N", r.an], ["−", "Solde de clôture N-1", r.clo], ["=", "Écart", r.an - r.clo]] } }];
      }), reste: Math.max(0, ecarts.length - MAX_DETAIL), note: "Soldes positifs au débit, négatifs au crédit." };
    return c;
  }

  // ---- 42. Report et affectation du résultat N-1 -------------------------------------------
  function c42(x) {
    var c = { num: "42", titre: "Affectation du résultat N-1" };
    var R, pisteR, produits = 0, charges = 0, anterieur = 0;
    if (x.lP) {
      x.lP.forEach(function (l) {
        if (/^7/.test(l.compte)) produits += l.credit - l.debit;
        else if (/^6/.test(l.compte)) charges += l.debit - l.credit;
        else if (/^12/.test(l.compte)) anterieur += l.credit - l.debit;
      });
      R = produits - charges;
      pisteR = [["", "Produits N-1 (classe 7)", produits], ["−", "Charges N-1 (classe 6)", charges], ["=", "Résultat N-1", R]];
    } else {
      var an12 = 0, vu = false;
      x.lN.forEach(function (l) { if (estAN(l) && /^12/.test(l.compte)) { an12 += l.credit - l.debit; vu = true; } });
      if (!vu) {
        c.statut = "sansobjet";
        c.message = "Sans FEC de N-1 ni à-nouveau sur le compte 12, le résultat N-1 n'est pas connu.";
        return c;
      }
      R = an12;
      pisteR = [["", "À-nouveau du compte 12 (crédit moins débit)", an12], ["=", "Résultat N-1", R]];
    }
    var nature = R >= 0 ? "Bénéfice" : "Perte", accord = R >= 0 ? "" : "e", objet = nature + " N-1 de " + eur(Math.abs(R));
    // Résultat plus ancien encore au compte 12 à la clôture N-1 : il s'affecte avec celui de N-1 (même solde qu'au 41).
    if (anterieur) {
      var resultat = R;
      R += anterieur;
      pisteR.push([anterieur < 0 ? "−" : "+", "Solde des comptes 12 au FEC N-1", Math.abs(anterieur)], ["=", "Résultat à affecter", R]);
      objet = (resultat ? objet : "Résultat N-1 nul") + " et solde " + (anterieur < 0 ? "débiteur" : "créditeur") + " des comptes 12 de " + eur(Math.abs(anterieur)) + " au FEC de N-1, soit " +
        eur(Math.abs(R)) + (R < 0 ? " de perte" : "") + " à affecter";
      if (!R) { c.statut = "info"; c.message = objet + " : les deux se compensent."; return c; }
    }
    if (!R) { c.statut = "info"; c.message = "Résultat N-1 nul : aucune affectation attendue."; return c; }
    // Mouvements du 12 dans l'exercice, hors à-nouveaux (l'écriture de détermination de N est déjà écartée).
    var mouv = 0, ecr = {};
    x.lE.forEach(function (l) { if (!estAN(l) && /^12/.test(l.compte)) { mouv += l.debit - l.credit; ecr[cle(l)] = true; } });
    var contre = {}, ordre = [];
    x.lE.forEach(function (l) {
      if (!ecr[cle(l)] || /^12/.test(l.compte)) return;
      var r = contre[l.compte];
      if (!r) { r = contre[l.compte] = { compte: l.compte, libelle: l.compteLib, m: 0 }; ordre.push(r); }
      r.m += (R >= 0 ? 1 : -1) * (l.credit - l.debit);
    });
    var finP = x.rP ? finDe(x.rP) : veille(x.ex.debut);
    var limite = plusMois(finP, 6);
    c.tableau = ordre.length ? { titres: ["Compte", "Intitulé", "Montant affecté"], droite: [false, false, true],
      lignes: ordre.map(function (r) { return [r.compte, r.libelle, { m: r.m }]; }) } : null;
    var detail = ordre.map(function (r) { return r.compte + " : " + eur(r.m); }).join(", ");
    if (!mouv) {
      var tot = x.ex.arrete && rang(x.ex.arrete) <= rang(limite);
      c.statut = tot ? "info" : "justifier";
      c.message = objet + (anterieur ? ", sans affectation" : " non affecté" + accord) + " : le compte 12 n'est pas mouvementé dans l'exercice" +
        (tot ? ". L'assemblée doit statuer avant le " + dateFr(limite) + "." : ", alors que l'assemblée devait statuer avant le " + dateFr(limite) + ", six mois après la clôture.");
      c.action = "Passer l'écriture d'affectation selon le procès-verbal d'assemblée, ou obtenir ce procès-verbal.";
      c.montant = R;
      c.piste = { titre: anterieur ? "Résultat à affecter" : "Résultat N-1", lignes: pisteR };
      return c;
    }
    var ecart = R - mouv;
    c.montant = ecart ? ecart : R;
    if (!ecart) {
      c.statut = "conforme";
      c.message = objet + (anterieur ? ", affectation passée en totalité" : " affecté" + accord + " en totalité") + (detail ? " (" + detail + ")" : "") + ".";
      c.piste = { titre: anterieur ? "Résultat à affecter" : "Résultat N-1", lignes: pisteR };
      return c;
    }
    c.statut = "anomalie";
    var inverse = mouv * R < 0;
    c.message = objet + (inverse ? ", mais compte 12 " + (mouv < 0 ? "crédité" : "débité") + " de " + eur(Math.abs(mouv)) + " au lieu d'être " + (mouv < 0 ? "débité" : "crédité") + ", à l'inverse d'une affectation" : ", affectation passée pour " + eur(Math.abs(mouv))) + (detail ? " (" + detail + ")" : "") +
      " : écart de " + eur(Math.abs(ecart)) + ".";
    c.action = "Rapprocher l'écriture d'affectation du procès-verbal d'assemblée et la " + (inverse ? "corriger" : "compléter") + ".";
    c.piste = { titre: "Écart d'affectation", lignes: [["", anterieur ? "Résultat à affecter" : "Résultat N-1", R, pisteR.length > 2 ? "dont produits " + eur(produits) + " et charges " + eur(charges) + (anterieur ? ", solde des comptes 12 " + eur(anterieur) : "") : ""],
      ["−", "Affectation passée sur le compte 12", mouv], ["=", "Écart", ecart]] };
    return c;
  }

  // ---- 56. Mois vide par journal --------------------------------------------------------------
  function c56(x) {
    var c = { num: "56", titre: "Mois sans écriture, par journal" };
    var jusqua = x.ex.arrete && rang(x.ex.arrete) < rang(x.ex.fin) ? x.ex.arrete : x.ex.fin;
    if (jusqua === x.ex.arrete && x.ex.arrete.j < finDeMois(x.ex.arrete).j) jusqua = veille({ a: x.ex.arrete.a, m: x.ex.arrete.m, j: 1 });
    var n = rang(jusqua) >= rang(x.ex.debut) ? nbMois(x.ex.debut, jusqua) : 0;
    if (n < 3) { c.statut = "sansobjet"; c.message = "Moins de trois mois d'écritures : le contrôle demande une période plus longue."; return c; }
    var par = {}, ordre = [];
    x.lE.forEach(function (l) {
      if (estAN(l)) return;
      var i = indexMois(l.date, x.ex.debut);
      if (i < 0 || i >= n) return;
      var j = par[l.journal];
      if (!j) { j = par[l.journal] = { code: l.journal, libelle: l.journalLib, mois: [], vus: {} }; for (var k = 0; k < n; k++) j.mois.push(0); ordre.push(j); }
      var e = cle(l);
      if (!j.vus[e]) { j.vus[e] = true; j.mois[i]++; }
    });
    // Journal régulier : mouvementé au moins un mois sur deux, et au moins quatre mois (tous, sur trois mois).
    var minimum = Math.max(Math.min(4, n), Math.ceil(n / 2));
    var reguliers = ordre.filter(function (j) { return j.mois.filter(function (v) { return v > 0; }).length >= minimum; });
    if (!reguliers.length) { c.statut = "info"; c.message = "Aucun journal mouvementé au moins " + minimum + " mois sur " + n + " : pas de régularité à contrôler."; return c; }
    var lignes = [], textes = [], vides = 0, faibles = 0;
    reguliers.forEach(function (j) {
      var total = j.mois.reduce(function (a, b) { return a + b; }, 0), moy = total / n;
      var mv = [], mf = [];
      j.mois.forEach(function (v, i) {
        var m = moisDe(plusMois({ a: x.ex.debut.a, m: x.ex.debut.m, j: 1 }, i));
        if (!v) mv.push(m); else if (v < 0.2 * moy) mf.push(m + " (" + v + ")");
      });
      vides += mv.length; faibles += mf.length;
      if (mv.length) textes.push("journal " + j.code + " : aucune écriture en " + mv.join(", ").replace(/, ([^,]*)$/, " et $1"));
      lignes.push([j.code, j.libelle, String(total), (Math.round(moy * 10) / 10).toString().replace(".", ","), mv.join(", ") || "—", mf.join(", ") || "—"]);
    });
    c.tableau = { titres: ["Journal", "Libellé", "Écritures", "Par mois", "Mois sans écriture", "Mois faibles"], droite: [false, false, true, true, false, false], lignes: lignes,
      note: "Journaux mouvementés au moins " + minimum + " mois sur " + n + ". Mois faible : moins de 20 % de la moyenne mensuelle du journal." };
    if (vides) {
      c.statut = "justifier";
      c.message = textes.join(" ; ").replace(/^j/, "J") + ".";
      c.action = "Vérifier que les relevés, factures ou bandes de ces mois sont saisis.";
    } else if (faibles) {
      c.statut = "info";
      c.message = pluriel(faibles, "mois nettement plus faible", "mois nettement plus faibles") + " que la moyenne du journal : voir le détail.";
      c.action = "S'assurer que la baisse s'explique (saisonnalité, fermeture).";
    } else {
      c.statut = "conforme";
      c.message = (reguliers.length > 1 ? "Les " + reguliers.length + " journaux réguliers sont mouvementés" : "Le seul journal régulier est mouvementé") + " chaque mois, du " + dateFr(x.ex.debut) + " au " + dateFr(jusqua) + ".";
    }
    return c;
  }

  // ---- 122. CA mensuel -----------------------------------------------------------------------
  function c122(x) {
    var c = { num: "122", titre: "Chiffre d'affaires mensuel" };
    var n = nbMois(x.ex.debut, x.ex.fin);
    if (x.ex.arrete && rang(x.ex.arrete) < rang(x.ex.fin)) n = Math.min(n, nbMois(x.ex.debut, x.ex.arrete));
    // Dernier mois entamé : montré, mais ni comparé ni compté dans la moyenne. À quinze jours ou moins
    // de la clôture, l'exercice est tenu pour complet (même règle que le contrôle 68).
    var partiel = !!x.ex.arrete && x.ex.arrete.j < finDeMois(x.ex.arrete).j && jour(x.ex.arrete) < jour(x.ex.fin) - 15;
    var zero = function () { var t = []; for (var k = 0; k < n; k++) t.push({ cr: 0, db: 0 }); return t; };
    var caN = zero(), caP = x.lP ? zero() : null, totCr = 0, totDb = 0;
    var ajoute = function (t, debut, l) {
      if (estAN(l) || !/^70/.test(l.compte)) return false;
      var i = indexMois(l.date, debut);
      if (i < 0 || i >= n) return false;
      t[i].cr += l.credit; t[i].db += l.debit;
      return true;
    };
    x.lE.forEach(function (l) { if (ajoute(caN, x.ex.debut, l)) { totCr += l.credit; totDb += l.debit; } });
    var debutP = plusMois(x.ex.debut, -12);
    // Mois couverts par le FEC de N-1, de sa première à sa dernière écriture : ailleurs, le CA de N-1 est
    // inconnu et non nul (N-1 de moins de douze mois, ou exercice N de plus de douze mois). Des à-nouveaux,
    // seul compte le dernier avant la première écriture : un report détaillé garde les dates d'origine.
    var premierP = Infinity, dernierP = -Infinity, communs = 0;
    if (caP) x.lP.forEach(function (l) {
      ajoute(caP, debutP, l);
      if (estAN(l)) return;
      var i = indexMois(l.date, debutP);
      premierP = Math.min(premierP, i); dernierP = Math.max(dernierP, i);
    });
    var anP = caP ? dernierAN(x.lP, premiereDate(x.lP)) : null;
    if (anP) premierP = Math.min(premierP, indexMois(anP, debutP));
    var total = totCr - totDb;
    if (total <= 0) { c.statut = "sansobjet"; c.message = "Aucun chiffre d'affaires (comptes 70) dans l'exercice."; return c; }
    if (partiel && n < 2) { c.statut = "sansobjet"; c.message = "Moins d'un mois complet d'écritures : pas de comparaison mensuelle."; return c; }
    var moy = partiel ? (total - (caN[n - 1].cr - caN[n - 1].db)) / (n - 1) : total / n, lignes = [], aJustifier = [], aRevoir = [];
    var pisteMois = function (t, nom) { return { titre: nom, lignes: [["", "Crédits des comptes 70", t.cr], ["−", "Débits des comptes 70", t.db], ["=", "CA HT du mois", t.cr - t.db]] }; };
    caN.forEach(function (t, i) {
      var d = plusMois({ a: x.ex.debut.a, m: x.ex.debut.m, j: 1 }, i), nom = moisDe(d);
      var v = t.cr - t.db, p = caP && i >= premierP && i <= dernierP ? caP[i].cr - caP[i].db : null, constat = "";
      if (partiel && i === n - 1) constat = "Mois incomplet, non comparé";
      else if (v <= 0) { constat = "Aucun CA"; aJustifier.push(nom + " : aucun chiffre d'affaires"); }
      else if (p !== null && p > 0 && Math.abs(v - p) > 0.5 * p && Math.abs(v - p) > x.seuil) {
        var pct = Math.round((v - p) / p * 100);
        constat = (pct > 0 ? "+" : "") + pct + " % sur N-1";
        aJustifier.push(nom + " : " + eur(v) + " contre " + eur(p) + " en " + moisDe(plusMois(d, -12)));
      } else if (p === null && v < 0.3 * moy && moy - v > x.seuil) {
        constat = "Très en dessous de la moyenne";
        aRevoir.push(nom + " : " + eur(v));
      }
      if (p !== null) communs++;
      var ligne = [nom, { m: v, piste: pisteMois(t, "CA HT de " + nom) }];
      if (caP && p === null) ligne.push("—", "—");
      else if (caP) {
        ligne.push({ m: p, piste: pisteMois(caP[i], "CA HT de " + moisDe(plusMois(d, -12))) });
        ligne.push({ m: v - p, signe: true, piste: { titre: "Écart sur N-1, " + nom, lignes: [["", "CA HT N", v], ["−", "CA HT N-1", p], ["=", "Écart", v - p]] } });
      }
      ligne.push(constat || "—");
      lignes.push(ligne);
    });
    c.tableau = caP ? { titres: ["Mois", "CA N", "CA N-1", "Écart", "Constat"], droite: [false, true, true, true, false], lignes: lignes }
                    : { titres: ["Mois", "CA N", "Constat"], droite: [false, true, false], lignes: lignes };
    c.tableau.note = caP ? "Écart signalé au-delà de 50 % du même mois de N-1 et de l'écart minimal saisi en 01 (" + eur(x.seuil) + ")."
                         : "Sans N-1 : seuls les mois sans CA et les mois sous 30 % de la moyenne sont signalés.";
    if (caP && communs < n) c.tableau.note += " Mois absents du FEC de N-1 : signalés sous 30 % de la moyenne.";
    if (partiel) c.tableau.note += " Dernière écriture le " + dateFr(x.ex.arrete) + " : ce mois incomplet n'est pas comparé.";
    c.montant = total;
    c.piste = { titre: "CA HT de l'exercice", lignes: [["", "Crédits des comptes 70", totCr], ["−", "Débits des comptes 70", totDb], ["=", "CA HT de l'exercice", total]] };
    if (aJustifier.length) {
      c.statut = "justifier";
      c.message = aJustifier.join(" ; ") + ".";
      c.action = "Vérifier la facturation de ces mois (factures omises, ou rattachées au mauvais exercice), ou noter l'explication (saisonnalité, fermeture).";
    } else if (aRevoir.length) {
      c.statut = "info";
      c.message = "Mois très en dessous de la moyenne : " + aRevoir.join(" ; ") + ".";
      c.action = "S'assurer que la baisse s'explique.";
    } else {
      c.statut = "conforme";
      c.message = "Chiffre d'affaires de " + eur(total) + ", présent chaque mois" + (partiel ? " complet" : "") + (communs ? ", sans écart marqué avec N-1" + (communs < n ? " sur les mois comparables" : "") : "") + ".";
    }
    return c;
  }

  // ---- 68. Fournisseurs récurrents sans facture en fin d'exercice ---------------------------
  function c68(x) {
    var c = { num: "68", titre: "Fournisseurs habituels sans facture en fin d'exercice" };
    if (!x.ex.arrete || jour(x.ex.arrete) < jour(x.ex.fin) - 15) {
      c.statut = "sansobjet";
      c.message = "Le FEC s'arrête au " + (x.ex.arrete ? dateFr(x.ex.arrete) : "—") + " : le contrôle demande l'exercice complet, jusqu'au " + dateFr(x.ex.fin) + ".";
      return c;
    }
    var n = nbMois(x.ex.debut, x.ex.fin);
    if (n < 6) { c.statut = "sansobjet"; c.message = "Exercice de moins de six mois : pas de récurrence mesurable."; return c; }
    var par = {}, ordre = [], l408 = [];
    x.lE.forEach(function (l) {
      if (/^408/.test(l.compte) && l.credit !== l.debit) { l408.push({ l: l, an: estAN(l), r: rang(l.date), c: l.credit - l.debit, pris: false }); return; }
      if (estAN(l)) return;
      if (!/^40/.test(l.compte) || /^40[89]/.test(l.compte) || !l.credit || x.banques[l.journal]) return;
      var d = l.pieceDate && indexMois(l.pieceDate, x.ex.debut) >= 0 && indexMois(l.pieceDate, x.ex.debut) < n ? l.pieceDate : l.date;
      var i = indexMois(d, x.ex.debut);
      if (i < 0 || i >= n) return;
      var k = l.aux || l.compte, t = par[k];
      if (!t) { t = par[k] = { cle: k, aux: l.aux, nom: l.auxLib || l.compteLib || k, mois: [] }; for (var j = 0; j < n; j++) t.mois.push(0); ordre.push(t); }
      t.mois[i] += l.credit;
    });
    var simple = function (s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, ""); };
    // Mots significatifs d'un nom : sans forme sociale, civilité, article ni initiale isolée.
    var VIDES = /^(sarl|sas|sasu|eurl|earl|sa|sci|scp|scm|snc|scop|sca|selarl|selas|gie|ste|societe|ets|etablissements?|entreprise|le|la|les|de|du|des|et|au|aux|mr|mme|monsieur|madame)$/;
    // Premiers mots trop courants pour désigner seuls un fournisseur : le mot suivant doit aussi figurer.
    var COURANTS = /^(france|groupe|garage|cabinet|agence|hotel|restaurant|boulangerie|pharmacie|transports?|fournisseurs?|factures?|fnp|divers|service|services|centre|maison|atelier|ateliers|imprimerie|banque|credit|assurances?|mutuelle|compagnie|union|saint|sainte|loyer|location|honoraires|charges)$/;
    // Mots d'intitulé d'un compte fournisseurs collectif.
    var COLLECTIF = /^(achats?|biens|marchandises|prestations?|services?|exploitation|immobilisations?|divers|collectif|ordinaires|generaux|france|etrangers?|ue|cee|autres|frais|retenues?|garantie|effets?|payer)$/;
    var mots = function (s) { return String(s || "").split(/[^0-9A-Za-zÀ-ÖØ-öø-ÿ]+/).map(simple).filter(Boolean); };
    var premiers = {};
    ordre.forEach(function (t) {
      t.tous = mots(t.nom);
      t.mots = t.tous.filter(function (m) { return m.length >= 2 && !VIDES.test(m); });
      // Compte sans auxiliaire : « Fournisseurs », « Fournisseurs – Achats de biens » est collectif ; dans
      // « Fournisseur Dupont », seul le nom compte.
      if (!t.aux && /^fournisseurs?$/.test(t.mots[0])) {
        t.collectif = t.mots.slice(1).every(function (m) { return COLLECTIF.test(m); });
        if (!t.collectif) t.mots.shift();
      }
      if (t.mots.length) premiers[t.mots[0]] = (premiers[t.mots[0]] || 0) + 1;
    });
    // Mots qui désignent le fournisseur : le premier mot significatif ; s'il est courant, les suivants jusqu'au
    // premier qui ne l'est pas ; s'il est commun à plusieurs fournisseurs, le deuxième aussi.
    // t.motif retrouve les mêmes mots accolés ou séparés autrement (« TOTAL ENERGIES » et « TotalEnergies »), jamais
    // un nom qui n'a en commun que son début (« GARAGE DU PORT » et « garage du Centre »).
    ordre.forEach(function (t) {
      var fin = t.mots.length - 1, d = 0;
      while (d < fin && COURANTS.test(t.mots[d])) d++;
      if (!d && fin > 0 && premiers[t.mots[0]] > 1) d = 1;
      t.cles = t.mots.slice(0, d + 1);
      t.seul = d === fin && COURANTS.test(t.mots[d]);   // que des mots courants : le nom entier est demandé
      var colle = function (s) { return s.split("").join(" ?"); }, formes = [];
      var i0 = t.mots.length && !t.seul ? t.tous.indexOf(t.mots[0]) : 0;
      var i1 = t.mots.length && !t.seul ? t.tous.indexOf(t.mots[d], i0 + d) : t.tous.length - 1;
      [0, i0].forEach(function (i) {
        for (var j = i1; j < t.tous.length; j++) formes.push(colle(t.tous.slice(i, j + 1).join("")) + "(?![a-z])");
      });
      // Nom abrégé : huit lettres au moins, dont les mots qui désignent le fournisseur et trois lettres du suivant,
      // ou les huit premières lettres d'un premier mot qui suffit à le désigner.
      var base = t.tous.slice(i0).join(""), utile = t.tous.slice(i0, i1 + 1).join("").length;
      var n8 = !d && !t.seul && utile >= 8 ? 8 : Math.max(8, utile + 3);
      if (base.length >= n8) formes.push(colle(base.slice(0, n8)));
      t.motif = new RegExp("(^|[^a-z]|fnp)(" + formes.join("|") + ")");
    });
    // Fournisseur t cité par une ligne de 408 : même auxiliaire, nom dans le libellé (nom court : en mot entier),
    // ou mots qui le désignent, chacun en mot entier.
    var nomme = function (m, t) {
      if (t.aux && m.l.aux === t.aux) return true;
      var nom = simple(t.nom), champs = [m.l.libelle, m.l.auxLib, m.l.compteLib].map(mots);
      // Compte collectif : il ne désigne personne, toute FNP passée sur un compte « Fournisseurs… » le couvre.
      if (t.collectif && /fourniss/.test(simple(m.l.libelle + m.l.compteLib))) return true;
      var cites = [].concat.apply([], champs), cite = function (mot) {
        return cites.indexOf(mot) !== -1 || COURANTS.test(mot) && (cites.indexOf(mot + "s") !== -1 || cites.indexOf(mot.replace(/s$/, "")) !== -1);
      };
      if (nom.length < 4) return nom.length >= 2 && cite(nom);
      if (t.cles.length && !t.seul && t.cles.every(cite)) return true;
      return t.motif.test(champs.map(function (c) { return c.join(" "); }).join(" | "));
    };
    // FNP groupée : une seule ligne de 408 pour toute l'écriture, dont les lignes de charge (ou d'immobilisation) et de
    // TVA font le montant. Leurs libellés désignent aussi les fournisseurs, chacun pour sa part du 408 ; ce détail prime
    // sur le libellé d'une ligne de 408 qui cite plusieurs fournisseurs.
    // m.parts[t] : ht, part hors taxes, connue si l'écriture porte ses charges ; ttc, part TTC. Les taux de TVA de
    // chacun ne sont pas connus : ttc est alors le minimum d'une FNP et le maximum d'une reprise (TVA de 0 à 20 %),
    // au centime d'arrondi près par ligne de charge.
    var ecr408 = {};
    l408.forEach(function (m) { var k = cle(m.l); (ecr408[k] = ecr408[k] || { m: m, nb: 0, tva: 0, charges: [] }).nb++; });
    x.lE.forEach(function (l) {
      var e = ecr408[cle(l)];
      if (!e || e.nb > 1) return;
      if (/^[26]/.test(l.compte)) e.charges.push(l); else if (/^445/.test(l.compte)) e.tva += l.debit - l.credit;
    });
    var nommes = function (m) {
      var e = ecr408[cle(m.l)], ht = e.charges.reduce(function (s, l) { return s + l.debit - l.credit; }, 0);
      var groupee = e.nb === 1 && !m.an && ht && ht + e.tva === m.c;
      var sens = m.c > 0 ? 1 : -1, tva = e.tva * sens, marge = tva ? e.charges.length : 0;
      var cites = ordre.filter(function (t) { return nomme(m, t); });
      var plusieurs = groupee && cites.filter(function (t) { return !t.collectif; }).length > 1;
      var surCharge = function (l, t) { return nomme({ l: { libelle: l.libelle, aux: "", auxLib: "", compteLib: "" } }, t); };
      m.parts = {};
      return ordre.filter(function (t) {
        var cite = cites.indexOf(t) !== -1, siennes = [];
        if (groupee && (!cite || plusieurs && !t.collectif)) {
          siennes = e.charges.filter(function (l) { return surCharge(l, t); });
          // Cité par le 408 mais par aucune charge : celles qui ne nomment aucun des autres.
          if (cite && !siennes.length) siennes = e.charges.filter(function (l) { return !cites.some(function (u) { return surCharge(l, u); }); });
        }
        if (!siennes.length) {
          if (cite) m.parts[t.cle] = { ht: groupee ? ht : null, ttc: m.c };
          return cite;
        }
        var part = 0, autres = 0;
        e.charges.forEach(function (l) {
          var v = (l.debit - l.credit) * sens;
          if (siennes.indexOf(l) !== -1) part += v; else autres += Math.max(0, v);
        });
        m.parts[t.cle] = { ht: part * sens, ttc: sens > 0 ? part + Math.max(0, tva - Math.round(autres / 5)) - marge
                                                          : -(part + Math.min(tva, Math.round(Math.max(0, part) / 5)) + marge) };
        return true;
      });
    };
    // Seule une FNP encore ouverte à la clôture couvre un mois manquant. Chaque débit du 408 annule d'abord un
    // crédit antérieur du même compte et du même montant, au nom du même fournisseur de préférence.
    l408.forEach(function (m) { m.noms = nommes(m); });
    l408.sort(function (a, b) { return a.r - b.r; });
    l408.forEach(function (d) {
      if (d.c > 0) return;
      var cand = l408.filter(function (m) { return m.c === -d.c && !m.pris && m.l.compte === d.l.compte && m.r <= d.r; });
      var m = cand.filter(function (y) { return y.noms.some(function (t) { return d.noms.indexOf(t) !== -1; }); })[0] ||
        cand.filter(function (y) { return !y.noms.length || !d.noms.length; })[0];
      if (m) m.pris = d.pris = true;
    });
    // Reste ouvert : les débits postérieurs (extourne groupée) ne couvrent ni les crédits du fournisseur, ni ceux du compte.
    var ouverte = function (m, t) {
      if (m.c < 0 || m.an || m.pris || m.noms.indexOf(t) === -1) return false;
      var reste = l408.filter(function (y) { return !y.pris && y.l.compte === m.l.compte && (y.c > 0 ? y.r <= m.r : y.r >= m.r); });
      var somme = function (v) { return v.reduce(function (s, n) { return s + n; }, 0); };
      var parts = reste.map(function (y) { return y.parts[t.cle]; }).filter(Boolean);
      var enHT = parts.every(function (p) { return p.ht !== null; });
      return somme(reste.map(function (y) { return y.c; })) > 0 && somme(parts.map(function (p) { return enHT ? p.ht : p.ttc; })) > 0;
    };
    // Montant TTC des FNP ouvertes au nom de t, reprises postérieures déduites. Part incertaine (FNP groupée) :
    // le maximum possible, pour ne pas signaler un reste à tort.
    var couvert = function (t, fnp) {
      var debut = Math.min.apply(null, fnp.map(function (m) { return m.r; }));
      return l408.reduce(function (s, m) {
        var p = m.parts[t.cle];
        if (!p || m.an || m.pris || (m.c < 0 && m.r < debut)) return s;
        var e = ecr408[cle(m.l)], part = p.ht === null ? p.ttc : m.c > 0 ? Math.min(m.c, p.ht + Math.min(Math.max(0, e.tva), Math.round(Math.max(0, p.ht) / 5)) + (e.tva ? e.charges.length : 0)) : p.ht;
        return s + part;
      }, 0);
    };
    var resultats = [];
    ordre.forEach(function (t) {
      var actifs = t.mois.filter(function (v) { return v > 0; });
      if (actifs.length < Math.ceil(0.75 * n)) return;
      var k = 0;
      while (k < n && !t.mois[n - 1 - k]) k++;
      if (!k) return;
      var med = mediane(actifs), fnp = l408.filter(function (m) { return ouverte(m, t); }), deja = 0;
      if (fnp.length) {
        // Un seul mois sans facture : toute FNP ouverte le couvre. Plusieurs : la FNP est nettement insuffisante
        // quand elle ne dépasse pas, à 10 % près, la médiane d'un mois de moins.
        deja = couvert(t, fnp);
        if (k < 2 || deja > Math.round(med * (k - 1) * 1.1)) return;
      }
      resultats.push({ t: t, actifs: actifs.length, k: k, med: med, deja: deja, est: med * k - deja, derniere: moisDe(plusMois({ a: x.ex.debut.a, m: x.ex.debut.m, j: 1 }, n - 1 - k)) });
    });
    if (!resultats.length) {
      c.statut = "conforme";
      c.message = "Chaque fournisseur facturé au moins " + Math.ceil(0.75 * n) + " mois sur " + n + " l'est aussi sur le dernier mois, ou a une facture non parvenue (408) encore ouverte à la clôture.";
      return c;
    }
    resultats.sort(function (a, b) { return b.est - a.est; });
    c.statut = "justifier";
    c.message = pluriel(resultats.length, "fournisseur habituel sans facture", "fournisseurs habituels sans facture") + " sur la fin de l'exercice, sans facture non parvenue" + (resultats.some(function (r) { return r.deja; }) ? " suffisante" : "") + " : " +
      resultats.slice(0, 4).map(function (r) { return r.t.nom + " (" + pluriel(r.k, "mois", "mois") + ", environ " + eur(r.est) + " TTC" + (r.deja ? " en plus des " + eur(r.deja) + " déjà en 408" : "") + ")"; }).join(", ") + (resultats.length > 4 ? "…" : "") + ".";
    c.action = "Obtenir les factures, ou comptabiliser des factures non parvenues (408) pour les mois manquants.";
    c.montant = 0;
    resultats.forEach(function (r) { c.montant += r.est; });
    c.piste = { titre: "Factures manquantes estimées, TTC", lignes: pisteSomme(resultats.map(function (r) { return [r.t.nom, r.est]; }), "Estimation totale") };
    c.tableau = { titres: ["Fournisseur", "Mois facturés", "Dernière facture", "Mois sans facture", "Médiane mensuelle", "Estimation"], droite: [false, true, false, true, true, true],
      lignes: resultats.slice(0, MAX_DETAIL).map(function (r) {
        return [r.t.nom, r.actifs + " / " + n, r.derniere, String(r.k), { m: r.med },
          { m: r.est, piste: { titre: "Estimation pour " + r.t.nom, lignes: [["", "Médiane des factures mensuelles", r.med], ["×", r.k + " mois sans facture"], ["=", "Estimation", r.est + r.deja]].concat(r.deja ? [["−", "Factures non parvenues ouvertes (408)", r.deja], ["=", "Reste à couvrir", r.est]] : []) } }];
      }), reste: Math.max(0, resultats.length - MAX_DETAIL),
      note: "Montants TTC, lus au crédit des comptes fournisseurs hors journaux de banque. Fournisseur habituel : facturé au moins 75 % des mois." +
        " Une facture non parvenue ouverte couvre un mois manquant. S'il en manque plusieurs, le reste est signalé quand elle ne dépasse pas, à 10 % près, la médiane d'un mois de moins : l'estimation est alors nette de cette facture." };
    return c;
  }

  // ---- 55. Banque hors journal de banque ----------------------------------------------------
  function c55(x) {
    var c = { num: "55", titre: "Banque mouvementée hors du journal de banque" };
    var l512 = x.lE.filter(function (l) { return !estAN(l) && /^512/.test(l.compte); });
    if (!l512.length) { c.statut = "sansobjet"; c.message = "Aucun compte 512 mouvementé dans l'exercice."; return c; }
    var codes = Object.keys(x.banques);
    if (!codes.length) {
      c.statut = "info";
      c.message = "Aucun journal de banque reconnu (journal dont plus de 80 % des écritures touchent un 512) : le contrôle n'est pas mené.";
      return c;
    }
    var vers58 = {};
    x.lE.forEach(function (l) { if (/^58/.test(l.compte)) vers58[cle(l)] = true; });
    var hors = l512.filter(function (l) { return !x.banques[l.journal] && !vers58[cle(l)]; });
    if (!hors.length) {
      c.statut = "conforme";
      c.message = "Le 512 n'est mouvementé que par " + (codes.length > 1 ? "les journaux de banque " : "le journal de banque ") + codes.join(", ") + " (hors à-nouveaux et virements internes).";
      return c;
    }
    var d = 0, cr = 0, parJ = {};
    hors.forEach(function (l) { d += l.debit; cr += l.credit; parJ[l.journal] = (parJ[l.journal] || 0) + 1; });
    c.statut = "justifier";
    c.message = pluriel(hors.length, "ligne du 512 passée", "lignes du 512 passées") + " hors du journal de banque (" +
      Object.keys(parJ).map(function (j) { return parJ[j] + " en " + j; }).join(", ") + "), pour " + eur(d + cr) + ".";
    c.action = "Demander l'état de rapprochement bancaire et la justification de chaque écriture : une régularisation manuelle de banque peut masquer un écart.";
    c.montant = d + cr;
    c.piste = { titre: "Mouvements du 512 hors journal de banque", lignes: [["", "Débits du 512 hors journal de banque", d], ["+", "Crédits du 512 hors journal de banque", cr], ["=", "Montant en jeu", d + cr]] };
    c.tableau = { titres: TITRES_LIGNES, droite: DROITE_LIGNES, lignes: hors.slice(0, MAX_DETAIL).map(refLigne), reste: Math.max(0, hors.length - MAX_DETAIL) };
    return c;
  }

  // ---- 69. Compte courant d'associé débiteur, et intérêts ----------------------------------
  function comptesCourants(x) {
    var par = {}, ordre = [];
    x.lE.forEach(function (l) {
      if (!/^455/.test(l.compte)) return;
      var k = l.compte + (l.aux ? " " + l.aux : ""), a = par[k];
      if (!a) { a = par[k] = { cle: k, compte: l.compte, nom: l.auxLib || l.compteLib, lignes: [] }; ordre.push(a); }
      a.lignes.push(l);
    });
    var j0 = jour(x.ex.debut), jf = jour(x.ex.fin);
    ordre.forEach(function (a) {
      var dates = {}, liste = [];
      a.lignes.forEach(function (l) {
        var j = estAN(l) ? j0 : Math.max(j0, jour(l.date));
        var g = dates[j] || (dates[j] = { j: j, an: 0, d: 0, c: 0 });
        if (!dates[j].vu) { dates[j].vu = true; liste.push(g); }
        if (estAN(l)) g.an += l.debit - l.credit; else { g.d += l.debit; g.c += l.credit; }
      });
      liste.sort(function (p, q) { return p.j - q.j; });
      var s0 = 0, D = 0, C = 0, prec = j0, solde = 0, aire = 0, debutSpan = null;
      a.periodes = []; a.max = null; a.aire = 0;
      liste.forEach(function (g) {
        if (g.j > jf) return;
        aire += Math.max(-solde, 0) * (g.j - prec);
        s0 += g.an; D += g.d; C += g.c;
        solde = s0 + D - C;
        prec = g.j;
        if (solde > 0) {
          if (debutSpan === null) debutSpan = g.j;
          if (!a.max || solde > a.max.solde) a.max = { solde: solde, j: g.j, s0: s0, D: D, C: C };
        } else if (debutSpan !== null) { a.periodes.push([debutSpan, g.j - 1]); debutSpan = null; }
      });
      aire += Math.max(-solde, 0) * (jf + 1 - prec);
      if (debutSpan !== null) a.periodes.push([debutSpan, jf]);
      a.aire = aire;
    });
    return ordre;
  }
  function c69(x, cc) {
    var c = { num: "69", titre: "Compte courant d'associé débiteur en cours d'exercice" };
    if (!cc.length) { c.statut = "sansobjet"; c.message = "Aucun compte courant d'associé (455) dans l'exercice."; return c; }
    var deb = cc.filter(function (a) { return a.periodes.length; }).sort(function (p, q) { return q.max.solde - p.max.solde; });
    if (!deb.length) {
      c.statut = "conforme";
      c.message = (cc.length > 1 ? "Les " + cc.length + " comptes courants d'associés restent créditeurs ou nuls" : "Le compte courant d'associé reste créditeur ou nul") + " chaque jour de l'exercice.";
      return c;
    }
    var periode = function (p) { return p[0] === p[1] ? "le " + dateFr(deJour(p[0])) : "du " + dateFr(deJour(p[0])) + " au " + dateFr(deJour(p[1])); };
    var pisteMax = function (a) {
      var m = a.max, d = dateFr(deJour(m.j));
      return { titre: "Solde débiteur maximal, " + a.cle, lignes: [["", "Solde à l'ouverture", m.s0], ["+", "Débits jusqu'au " + d, m.D], ["−", "Crédits jusqu'au " + d, m.C], ["=", "Solde débiteur au " + d, m.solde]] };
    };
    c.statut = "anomalie";
    c.message = deb.slice(0, 3).map(function (a) {
      return a.cle + (a.nom ? " " + a.nom : "") + " débiteur " + a.periodes.slice(0, 2).map(periode).join(" et ") + (a.periodes.length > 2 ? " (" + a.periodes.length + " périodes)" : "") +
        ", jusqu'à " + eur(a.max.solde) + " le " + dateFr(deJour(a.max.j));
    }).join(" ; ") + (deb.length > 3 ? "…" : "") + ".";
    c.action = "Faire régulariser le compte et facturer des intérêts ; vérifier la forme sociale : le prêt d'une SARL à un gérant ou à un associé personne physique (C. com., art. L223-21), ou d'une SAS à un dirigeant (art. L227-12), est interdit.";
    c.montant = deb[0].max.solde;
    c.piste = pisteMax(deb[0]);
    c.tableau = { titres: ["Compte", "Associé", "Périodes débitrices", "Solde débiteur maximal"], droite: [false, false, false, true],
      lignes: deb.slice(0, MAX_DETAIL).map(function (a) { return [a.cle, a.nom, a.periodes.map(periode).join(", "), { m: a.max.solde, piste: pisteMax(a) }]; }),
      reste: Math.max(0, deb.length - MAX_DETAIL) };
    return c;
  }
  function c69bis(x, cc) {
    var c = { num: "69 bis", titre: "Intérêts de comptes courants d'associés" };
    var d = 0, cr = 0;
    x.lE.forEach(function (l) { if (!estAN(l) && /^6615/.test(l.compte)) { d += l.debit; cr += l.credit; } });
    var interets = d - cr;
    if (interets <= 0) { c.statut = "sansobjet"; c.message = "Aucun intérêt de compte courant (6615) comptabilisé."; return c; }
    var jours = jour(x.ex.fin) - jour(x.ex.debut) + 1, aire = 0;
    cc.forEach(function (a) { aire += a.aire; });
    var encours = Math.round(aire / jours);
    // Chaque compte courant s'examine séparément, sans compensation (BOI-BIC-CHG-50-50-30, § 130). Les intérêts
    // vont au compte 455 de leur écriture s'il est seul ; à plusieurs, à leurs crédits s'ils en font le total exact.
    // Le 4558 (intérêts courus) ne désigne pas un associé.
    var ecr = {}, ordreE = [], parCle = {}, nonVentiles = 0, reprises = 0;
    cc.forEach(function (a) { a.interets = 0; if (!/^4558/.test(a.compte)) parCle[a.cle] = a; });
    x.lE.forEach(function (l) {
      if (estAN(l) || !/^(6615|455)/.test(l.compte)) return;
      var k = cle(l), e = ecr[k];
      if (!e) { e = ecr[k] = { i: 0, comptes: {} }; ordreE.push(e); }
      if (/^6615/.test(l.compte)) { e.i += l.debit - l.credit; return; }
      var a = l.compte + (l.aux ? " " + l.aux : "");
      e.comptes[a] = (e.comptes[a] || 0) + l.credit - l.debit;
    });
    ordreE.forEach(function (e) {
      if (!e.i) return;
      var noms = Object.keys(e.comptes), connus = noms.length && noms.every(function (k) { return parCle[k]; });
      if (connus && noms.length === 1) parCle[noms[0]].interets += e.i;
      else if (connus && noms.reduce(function (s, k) { return s + e.comptes[k]; }, 0) === e.i) noms.forEach(function (k) { parCle[k].interets += e.comptes[k]; });
      else { nonVentiles += Math.abs(e.i); if (e.i < 0) reprises -= e.i; }
    });
    var suivis = cc.filter(function (a) { return parCle[a.cle] && (a.aire > 0 || a.interets); });
    var pisteI = [["", "Débits du 6615", d], ["−", "Crédits du 6615", cr], ["=", "Intérêts comptabilisés", interets]];
    // Le taux publié ne vaut que pour un exercice de douze mois (BOI-BIC-CHG-50-50-30, § 40) ; un mois
    // d'ouverture entamé compte pour un mois entier (§ 70).
    var douzeMois = jours === 365 || jours === 366 || (x.ex.fin.j === finDeMois(x.ex.fin).j && nbMois(x.ex.debut, x.ex.fin) === 12);
    var taux = x.taux && douzeMois ? x.taux(x.ex.fin) : null;
    if (!encours) {
      c.statut = "justifier";
      c.message = "Intérêts de " + eur(interets) + " en 6615, alors qu'aucun compte courant d'associé n'est créditeur dans l'exercice.";
      c.action = "Identifier le bénéficiaire de ces intérêts et leur fondement.";
      c.montant = interets; c.piste = { titre: "Intérêts comptabilisés", lignes: pisteI };
      return c;
    }
    if (taux == null) {
      c.statut = "info";
      c.message = "Intérêts de " + eur(interets) + " pour un encours créditeur moyen de " + eur(encours) + ". " + (douzeMois
        ? "Taux maximal déductible inconnu pour une clôture au " + dateFr(x.ex.fin) + "."
        : "L'exercice ne dure pas douze mois : le taux maximal publié par date de clôture ne s'applique pas.");
      c.action = douzeMois ? "Comparer au taux maximal de l'article 39-1-3° du CGI."
        : "Calculer le taux maximal d'après les taux trimestriels des trimestres couverts par l'exercice (CGI, art. 39-1-3° ; BOI-BIC-CHG-50-50-30, § 80 à 110), puis comparer.";
      if (suivis.length > 1) c.action += " Chaque compte courant s'examine séparément, sans compensation.";
      c.montant = interets; c.piste = { titre: "Intérêts comptabilisés", lignes: pisteI };
      return c;
    }
    var max = Math.round(encours * taux / 100 * jours / 365);
    var tauxTexte = String(taux).replace(".", ",") + " %";
    if (suivis.length > 1) return parCompte69bis(c, suivis, { interets: interets, max: max, encours: encours, taux: taux, tauxTexte: tauxTexte, jours: jours, nonVentiles: nonVentiles, reprises: reprises, piste: pisteI });
    var dont = "dont encours créditeur moyen " + eur(encours) + " × " + tauxTexte + " × " + jours + " / 365";
    if (interets > max) {
      c.statut = "justifier";
      c.message = "Intérêts de " + eur(interets) + " pour un maximum déductible d'environ " + eur(max) + " (taux de " + tauxTexte + ", encours créditeur moyen de " + eur(encours) + ") : excédent de " + eur(interets - max) + ".";
      c.action = "Réintégrer l'excédent au résultat fiscal (CGI, art. 39-1-3° et 212), et vérifier que le capital est entièrement libéré.";
      c.montant = interets - max;
      c.piste = { titre: "Excédent d'intérêts", lignes: [["", "Intérêts comptabilisés (6615)", interets], ["−", "Intérêts déductibles au plus", max, dont], ["=", "Excédent à réintégrer", interets - max]] };
    } else {
      c.statut = "conforme";
      c.message = "Intérêts de " + eur(interets) + ", sous le maximum déductible d'environ " + eur(max) + " (taux de " + tauxTexte + ").";
      c.montant = interets; c.piste = { titre: "Intérêts comptabilisés", lignes: pisteI };
    }
    c.tableau = null;
    return c;
  }

  // 69 bis avec plusieurs comptes courants : maximum et excédent de chaque compte, sans compensation.
  function parCompte69bis(c, suivis, t) {
    var exces = 0, enExces = [];
    var lignes = suivis.map(function (a) {
      var enc = Math.round(a.aire / t.jours), max = Math.round(enc * t.taux / 100 * t.jours / 365), ex = Math.max(0, a.interets - max);
      var pisteMax = { titre: "Intérêts déductibles au plus, " + a.cle, lignes: [["", "Encours créditeur moyen", enc], ["×", t.tauxTexte + " × " + t.jours + " / 365"], ["=", "Intérêts déductibles au plus", max]] };
      if (ex) { exces += ex; enExces.push({ a: a, max: max, ex: ex, dont: "dont encours créditeur moyen " + eur(enc) + " × " + t.tauxTexte + " × " + t.jours + " / 365" }); }
      return [a.cle, a.nom, { m: enc }, { m: max, piste: pisteMax }, { m: a.interets },
        ex ? { m: ex, piste: { titre: "Excédent d'intérêts, " + a.cle, lignes: [["", "Intérêts du compte", a.interets], ["−", "Intérêts déductibles au plus", max], ["=", "Excédent à réintégrer", ex]] } } : "—"];
    });
    c.tableau = { titres: ["Compte", "Associé", "Encours créditeur moyen", "Maximum déductible", "Intérêts du compte", "Excédent"], droite: [false, false, true, true, true, true],
      lignes: lignes.slice(0, MAX_DETAIL), reste: Math.max(0, lignes.length - MAX_DETAIL),
      note: "Chaque compte courant s'examine séparément, sans compensation (BOI-BIC-CHG-50-50-30, § 130)." +
        (t.nonVentiles ? " Intérêts dont l'écriture ne désigne pas le compte 455 de l'associé, non ventilés : " + eur(t.nonVentiles) + "." : "") };
    var action = "Réintégrer l'excédent au résultat fiscal (CGI, art. 39-1-3° et 212), et vérifier que le capital est entièrement libéré.";
    var ventiler = "Obtenir la ventilation des intérêts par associé, puis comparer chaque compte à son maximum.";
    // Une reprise d'intérêts non ventilée (extourne) peut réduire l'excédent d'un compte.
    var certain = Math.max(0, exces - t.reprises), global = Math.max(0, t.interets - t.max);
    if (certain && certain >= global) {
      c.statut = "justifier";
      c.message = enExces.slice(0, 3).map(function (y) {
        return y.a.cle + (y.a.nom ? " " + y.a.nom : "") + " : intérêts de " + eur(y.a.interets) + " pour un maximum déductible d'environ " + eur(y.max) + ", excédent de " + eur(y.ex);
      }).join(" ; ") + (enExces.length > 3 ? "…" : "") + " (taux de " + t.tauxTexte + ")." + (t.nonVentiles ? " Une partie des intérêts n'est pas ventilée par compte : l'excédent est un minimum." : "");
      c.action = action + (t.nonVentiles ? " " + ventiler : "");
      c.montant = certain;
      var u = enExces[0], p = enExces.length === 1
        ? [["", "Intérêts du compte " + u.a.cle, u.a.interets], ["−", "Intérêts déductibles au plus", u.max, u.dont]]
        : enExces.map(function (y, k) { return [k ? "+" : "", "Excédent du compte " + y.a.cle, y.ex]; });
      if (t.reprises) p.push(["−", "Reprises d'intérêts non ventilées", t.reprises]);
      c.piste = { titre: "Excédent d'intérêts", lignes: p.concat([["=", "Excédent à réintégrer", certain]]) };
      return c;
    }
    if (global) {
      c.statut = "justifier";
      c.message = "Intérêts de " + eur(t.interets) + " pour un maximum déductible d'environ " + eur(t.max) + ", tous comptes réunis (taux de " + t.tauxTexte + ") : excédent d'au moins " + eur(global) + ", à calculer compte par compte.";
      c.action = action + " " + ventiler;
      c.montant = global;
      c.piste = { titre: "Excédent d'intérêts, au moins", lignes: [["", "Intérêts comptabilisés (6615)", t.interets], ["−", "Intérêts déductibles au plus", t.max, "dont encours créditeur moyen " + eur(t.encours) + " × " + t.tauxTexte + " × " + t.jours + " / 365"], ["=", "Excédent à réintégrer", global]] };
      return c;
    }
    c.montant = t.interets; c.piste = { titre: "Intérêts comptabilisés", lignes: t.piste };
    if (t.nonVentiles) {
      c.statut = "info";
      c.message = "Intérêts de " + eur(t.interets) + " pour " + suivis.length + " comptes courants : le maximum de chaque compte est calculé, mais les écritures ne disent pas à quel associé reviennent tous les intérêts.";
      c.action = ventiler;
    } else {
      c.statut = "conforme";
      c.message = "Intérêts de " + eur(t.interets) + " : ceux de chacun des " + suivis.length + " comptes courants restent sous leur maximum déductible (taux de " + t.tauxTexte + ").";
    }
    return c;
  }

  // ---- Analyse ------------------------------------------------------------------------------
  // rN, rP : résultats de MoteurFec.lire() (rP facultatif). o : { debut, fin, seuil (centimes), taux(fin) -> % }.
  function analyse(rN, rP, o) {
    o = o || {};
    var cloN = F.ecrituresCloture(rN.lignes), cloP = rP ? F.ecrituresCloture(rP.lignes) : null;
    var lN = F.sansCloture(rN.lignes, cloN), lP = rP ? F.sansCloture(rP.lignes, cloP) : null;
    var ex = o.debut && o.fin ? { debut: o.debut, fin: o.fin } : exercice(rN, rP);
    if (!ex || !lN.length) return null;
    marqueOuverture(rN.lignes, ex.debut);
    marqueEcritures(rN.lignes);
    if (rP) { marqueOuverture(rP.lignes); marqueEcritures(rP.lignes); }
    var rd = rang(ex.debut), rf = rang(ex.fin), arrete = null;
    var lE = lN.filter(function (l) {
      var r = rang(l.date);
      if (estAN(l)) return r <= rf;
      if (r < rd || r > rf) return false;
      if (!arrete || r > rang(arrete)) arrete = l.date;
      return true;
    });
    ex.arrete = arrete;
    var x = { lN: lN, lP: lP, lE: lE, ex: ex, rN: rN, rP: rP, seuil: o.seuil || 0, taux: o.taux || null };
    x.banques = journauxBanque(lE);
    var cc = comptesCourants(x);
    var controles = [c31(x), c41(x), c42(x), c56(x), c122(x), c68(x), c55(x), c69(x, cc), c69bis(x, cc)];
    controles.forEach(function (c) { if (c.message) c.message = c.message.charAt(0).toUpperCase() + c.message.slice(1); });
    var compte = {};
    Object.keys(STATUTS).forEach(function (s) { compte[s] = 0; });
    controles.forEach(function (c) { compte[c.statut]++; });
    return { exercice: ex, clotureN: cloN, clotureP: cloP, controles: controles, compte: compte };
  }

  var api = { analyse: analyse, exercice: exercice, STATUTS: STATUTS, ORDRE: ORDRE, eur: eur };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MoteurCoherenceFec = api;
})(this);
