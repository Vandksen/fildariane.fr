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
  var rang = F.rang, dateFr = F.dateFr, estAN = F.estAN, cle = F.cleEcriture;

  var STATUTS = { anomalie: "Anomalie", justifier: "À justifier", info: "Information", conforme: "Conforme", sansobjet: "Sans objet" };
  var ORDRE = { anomalie: 0, justifier: 1, info: 2, conforme: 3, sansobjet: 4 };
  var MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  var MAX_DETAIL = 12;

  // ---- Outils -------------------------------------------------------------------------------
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
  // Dates de l'exercice N, proposées à l'utilisateur qui peut les corriger.
  function exercice(rN, rP) {
    var debut, fin;
    if (rN.cloture) {
      fin = rN.cloture;
      debut = rP && finDe(rP) ? lendemain(finDe(rP)) : lendemain(plusMois(fin, -12));
    } else if (rP && finDe(rP)) {
      debut = lendemain(finDe(rP));
      fin = veille(plusMois(debut, 12));
    } else {
      var min = null;
      rN.lignes.forEach(function (l) { if (!min || rang(l.date) < rang(min)) min = l.date; });
      if (!min) return null;
      debut = { a: min.a, m: min.m, j: 1 };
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
    var R, pisteR, produits = 0, charges = 0;
    if (x.lP) {
      x.lP.forEach(function (l) {
        if (/^7/.test(l.compte)) produits += l.credit - l.debit;
        else if (/^6/.test(l.compte)) charges += l.debit - l.credit;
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
    var nature = R >= 0 ? "Bénéfice" : "Perte";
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
      c.message = nature + " N-1 de " + eur(Math.abs(R)) + " non affecté : le compte 12 n'est pas mouvementé dans l'exercice" +
        (tot ? ". L'assemblée doit statuer avant le " + dateFr(limite) + "." : ", alors que l'assemblée devait statuer avant le " + dateFr(limite) + ", six mois après la clôture.");
      c.action = "Passer l'écriture d'affectation selon le procès-verbal d'assemblée, ou obtenir ce procès-verbal.";
      c.montant = R;
      c.piste = { titre: "Résultat N-1", lignes: pisteR };
      return c;
    }
    var ecart = R - mouv;
    c.montant = ecart ? ecart : R;
    if (!ecart) {
      c.statut = "conforme";
      c.message = nature + " N-1 de " + eur(Math.abs(R)) + " affecté en totalité" + (detail ? " (" + detail + ")" : "") + ".";
      c.piste = { titre: "Résultat N-1", lignes: pisteR };
      return c;
    }
    c.statut = "anomalie";
    c.message = nature + " N-1 de " + eur(Math.abs(R)) + ", affectation passée pour " + eur(Math.abs(mouv)) + (detail ? " (" + detail + ")" : "") +
      " : écart de " + eur(Math.abs(ecart)) + ".";
    c.action = "Rapprocher l'écriture d'affectation du procès-verbal d'assemblée et la compléter.";
    c.piste = { titre: "Écart d'affectation", lignes: [["", "Résultat N-1", R, pisteR.length > 2 ? "dont produits " + eur(produits) + " et charges " + eur(charges) : ""],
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
    var reguliers = ordre.filter(function (j) {
      return j.mois.filter(function (v) { return v > 0; }).length >= Math.max(4, Math.ceil(n / 2));
    });
    if (!reguliers.length) { c.statut = "info"; c.message = "Aucun journal mouvementé au moins un mois sur deux : pas de régularité à contrôler."; return c; }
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
      note: "Journaux mouvementés au moins un mois sur deux. Mois faible : moins de 20 % de la moyenne mensuelle du journal." };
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
      c.message = "Les " + reguliers.length + " journaux réguliers sont mouvementés chaque mois, du " + dateFr(x.ex.debut) + " au " + dateFr(jusqua) + ".";
    }
    return c;
  }

  // ---- 122. CA mensuel -----------------------------------------------------------------------
  function c122(x) {
    var c = { num: "122", titre: "Chiffre d'affaires mensuel" };
    var n = nbMois(x.ex.debut, x.ex.fin);
    if (x.ex.arrete && rang(x.ex.arrete) < rang(x.ex.fin)) n = Math.min(n, nbMois(x.ex.debut, x.ex.arrete));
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
    if (caP) x.lP.forEach(function (l) { ajoute(caP, debutP, l); });
    var total = totCr - totDb;
    if (total <= 0) { c.statut = "sansobjet"; c.message = "Aucun chiffre d'affaires (comptes 70) dans l'exercice."; return c; }
    var moy = total / n, lignes = [], aJustifier = [], aRevoir = [];
    var pisteMois = function (t, nom) { return { titre: nom, lignes: [["", "Crédits des comptes 70", t.cr], ["−", "Débits des comptes 70", t.db], ["=", "CA HT du mois", t.cr - t.db]] }; };
    caN.forEach(function (t, i) {
      var d = plusMois({ a: x.ex.debut.a, m: x.ex.debut.m, j: 1 }, i), nom = moisDe(d);
      var v = t.cr - t.db, p = caP ? caP[i].cr - caP[i].db : null, constat = "";
      if (v <= 0) { constat = "Aucun CA"; aJustifier.push(nom + " : aucun chiffre d'affaires"); }
      else if (p !== null && p > 0 && Math.abs(v - p) > 0.5 * p && Math.abs(v - p) > x.seuil) {
        var pct = Math.round((v - p) / p * 100);
        constat = (pct > 0 ? "+" : "") + pct + " % sur N-1";
        aJustifier.push(nom + " : " + eur(v) + " contre " + eur(p) + " en " + moisDe(plusMois(d, -12)));
      } else if (p === null && v < 0.3 * moy && moy - v > x.seuil) {
        constat = "Très en dessous de la moyenne";
        aRevoir.push(nom + " : " + eur(v));
      }
      var ligne = [nom, { m: v, piste: pisteMois(t, "CA HT de " + nom) }];
      if (caP) {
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
      c.message = "Chiffre d'affaires de " + eur(total) + ", présent chaque mois" + (caP ? ", sans écart marqué avec N-1." : ".");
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
      if (estAN(l)) return;
      if (/^408/.test(l.compte) && l.credit > 0) { l408.push(l); return; }
      if (!/^40/.test(l.compte) || /^40[89]/.test(l.compte) || !l.credit || x.banques[l.journal]) return;
      var d = l.pieceDate && indexMois(l.pieceDate, x.ex.debut) >= 0 && indexMois(l.pieceDate, x.ex.debut) < n ? l.pieceDate : l.date;
      var i = indexMois(d, x.ex.debut);
      if (i < 0 || i >= n) return;
      var k = l.aux || l.compte, t = par[k];
      if (!t) { t = par[k] = { cle: k, aux: l.aux, nom: l.auxLib || l.compteLib || k, mois: [] }; for (var j = 0; j < n; j++) t.mois.push(0); ordre.push(t); }
      t.mois[i] += l.credit;
    });
    var simple = function (s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, ""); };
    var resultats = [];
    ordre.forEach(function (t) {
      var actifs = t.mois.filter(function (v) { return v > 0; });
      if (actifs.length < Math.ceil(0.75 * n)) return;
      var k = 0;
      while (k < n && !t.mois[n - 1 - k]) k++;
      if (!k) return;
      var nom = simple(t.nom).slice(0, 8);
      var couvert = l408.some(function (l) { return (t.aux && l.aux === t.aux) || (nom.length >= 4 && simple(l.libelle + " " + l.auxLib + " " + l.compteLib).indexOf(nom) !== -1); });
      if (couvert) return;
      var med = mediane(actifs);
      resultats.push({ t: t, actifs: actifs.length, k: k, med: med, est: med * k, derniere: moisDe(plusMois({ a: x.ex.debut.a, m: x.ex.debut.m, j: 1 }, n - 1 - k)) });
    });
    if (!resultats.length) {
      c.statut = "conforme";
      c.message = "Chaque fournisseur facturé au moins " + Math.ceil(0.75 * n) + " mois sur " + n + " l'est aussi sur le dernier mois, ou a une facture non parvenue (408).";
      return c;
    }
    resultats.sort(function (a, b) { return b.est - a.est; });
    c.statut = "justifier";
    c.message = pluriel(resultats.length, "fournisseur habituel sans facture", "fournisseurs habituels sans facture") + " sur la fin de l'exercice, sans facture non parvenue : " +
      resultats.slice(0, 4).map(function (r) { return r.t.nom + " (" + pluriel(r.k, "mois", "mois") + ", environ " + eur(r.est) + " TTC)"; }).join(", ") + (resultats.length > 4 ? "…" : "") + ".";
    c.action = "Obtenir les factures, ou comptabiliser des factures non parvenues (408) pour les mois manquants.";
    c.montant = 0;
    resultats.forEach(function (r) { c.montant += r.est; });
    c.piste = { titre: "Factures manquantes estimées, TTC", lignes: pisteSomme(resultats.map(function (r) { return [r.t.nom, r.est]; }), "Estimation totale") };
    c.tableau = { titres: ["Fournisseur", "Mois facturés", "Dernière facture", "Mois sans facture", "Médiane mensuelle", "Estimation"], droite: [false, true, false, true, true, true],
      lignes: resultats.slice(0, MAX_DETAIL).map(function (r) {
        return [r.t.nom, r.actifs + " / " + n, r.derniere, String(r.k), { m: r.med },
          { m: r.est, piste: { titre: "Estimation pour " + r.t.nom, lignes: [["", "Médiane des factures mensuelles", r.med], ["×", r.k + " mois sans facture"], ["=", "Estimation", r.est]] } }];
      }), reste: Math.max(0, resultats.length - MAX_DETAIL),
      note: "Montants TTC, lus au crédit des comptes fournisseurs hors journaux de banque. Fournisseur habituel : facturé au moins 75 % des mois." };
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
      c.message = "Les " + pluriel(cc.length, "compte courant d'associé reste", "comptes courants d'associés restent") + " créditeurs ou nuls chaque jour de l'exercice.";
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
    var pisteI = [["", "Débits du 6615", d], ["−", "Crédits du 6615", cr], ["=", "Intérêts comptabilisés", interets]];
    var taux = x.taux ? x.taux(x.ex.fin) : null;
    if (!encours) {
      c.statut = "justifier";
      c.message = "Intérêts de " + eur(interets) + " en 6615, alors qu'aucun compte courant d'associé n'est créditeur dans l'exercice.";
      c.action = "Identifier le bénéficiaire de ces intérêts et leur fondement.";
      c.montant = interets; c.piste = { titre: "Intérêts comptabilisés", lignes: pisteI };
      return c;
    }
    if (taux == null) {
      c.statut = "info";
      c.message = "Intérêts de " + eur(interets) + " pour un encours créditeur moyen de " + eur(encours) + ". Taux maximal déductible inconnu pour une clôture au " + dateFr(x.ex.fin) + ".";
      c.action = "Comparer au taux maximal de l'article 39-1-3° du CGI.";
      c.montant = interets; c.piste = { titre: "Intérêts comptabilisés", lignes: pisteI };
      return c;
    }
    var max = Math.round(encours * taux / 100 * jours / 365);
    var tauxTexte = String(taux).replace(".", ",") + " %";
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

  // ---- Analyse ------------------------------------------------------------------------------
  // rN, rP : résultats de MoteurFec.lire() (rP facultatif). o : { debut, fin, seuil (centimes), taux(fin) -> % }.
  function analyse(rN, rP, o) {
    o = o || {};
    var cloN = F.ecrituresCloture(rN.lignes), cloP = rP ? F.ecrituresCloture(rP.lignes) : null;
    var lN = F.sansCloture(rN.lignes, cloN), lP = rP ? F.sansCloture(rP.lignes, cloP) : null;
    var ex = o.debut && o.fin ? { debut: o.debut, fin: o.fin } : exercice(rN, rP);
    if (!ex || !lN.length) return null;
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
