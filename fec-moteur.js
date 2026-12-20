// Moteur du Lecteur de FEC : lecture d'un fichier des écritures comptables (LPF, art. A47 A-1),
// balance recalculée, contrôles de forme et grand livre d'un compte au format des outils
// « détail » du site (ligne de titres Date, Journal, Compte, Pièce, Libellé, Débit, Crédit, Lettrage).
//
// Formats lus :
// - 18 colonnes séparées par une tabulation ou une barre verticale, avec ligne de titres
//   (JournalCode, JournalLib, EcritureNum, EcritureDate, CompteNum, CompteLib, CompAuxNum,
//   CompAuxLib, PieceRef, PieceDate, EcritureLib, Debit, Credit, EcritureLet, DateLet,
//   ValidDate, Montantdevise, Idevise) ;
// - variante « Montant » et « Sens » (D ou C, +1 ou -1) au lieu de Debit et Credit, admise pour
//   les entreprises au BNC ou au BA tenues en comptabilité de trésorerie.
// Les colonnes sont repérées par leur nom, quel que soit l'ordre ; des colonnes en plus sont
// ignorées. Dates AAAAMMJJ (ou JJ/MM/AAAA), montants avec virgule ou point décimal.
// Montants en centimes. Le fichier ne touche pas à la page : il sert au navigateur
// (window.MoteurFec) comme aux contrôles lancés avec node (scripts/controle-fec.js).
(function (racine) {
  "use strict";

  // Nom de colonne simplifié -> champ lu.
  var COLONNES = {
    journalcode: "journal", journallib: "journalLib", ecriturenum: "num", ecrituredate: "date",
    comptenum: "compte", comptelib: "compteLib", compauxnum: "aux", compauxlib: "auxLib",
    pieceref: "piece", piecedate: "pieceDate", ecriturelib: "libelle", debit: "debit", credit: "credit",
    ecriturelet: "lettrage", datelet: "dateLet", validdate: "validDate", montantdevise: "montantDevise",
    idevise: "devise", montant: "montant", sens: "sens"
  };
  // Colonnes sans lesquelles le fichier n'est pas lu : champ -> nom dans le FEC.
  var OBLIGATOIRES = { journal: "JournalCode", num: "EcritureNum", date: "EcritureDate", compte: "CompteNum",
                       compteLib: "CompteLib", piece: "PieceRef", libelle: "EcritureLib" };

  function simplifie(t) {
    return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z]/g, "");
  }
  function deux(n) { return (n < 10 ? "0" : "") + n; }

  // « 1234,56 », « 1234.56 », « -12,5 », « 1 234,56 », « 1.234,56 », « 1,234.56 » -> centimes ;
  // vide -> 0 ; illisible -> NaN. Quand le point et la virgule sont tous deux présents, le dernier
  // des deux est la décimale et l'autre sépare les milliers ; un même signe répété (« 1.234.567 »)
  // sépare les milliers.
  function centimes(t) {
    var s = String(t == null ? "" : t).replace(/[\s  ]/g, "");
    if (s === "") return 0;
    var v = s.lastIndexOf(","), p = s.lastIndexOf(".");
    if (v !== -1 && p !== -1) {
      var dec = v > p ? "," : ".";
      s = s.split(dec === "," ? "." : ",").join("").replace(dec, ".");
    } else if (v !== -1 || p !== -1) {
      var sep = v !== -1 ? "," : ".";
      s = s.split(sep).length > 2 ? s.split(sep).join("") : s.replace(sep, ".");
    }
    if (!/^[-+]?\d*\.?\d+$/.test(s)) return NaN;
    return Math.round(parseFloat(s) * 100);
  }
  // AAAAMMJJ, JJ/MM/AAAA ou AAAA-MM-JJ -> {a, m, j} ; vide ou invalide -> null. Une heure qui
  // suit la date (« 20261231 00:00:00 », « 31/12/2026 00:00 ») est ignorée.
  function lireDate(t) {
    var s = String(t || "").trim().replace(/[ T]+\d{1,2}:\d{2}(:\d{2}([.,]\d+)?)?\s*$/, ""), d = /^(\d{4})(\d{2})(\d{2})$/.exec(s), r = null;
    if (d) r = { a: +d[1], m: +d[2], j: +d[3] };
    else if ((d = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/.exec(s))) r = { a: +d[3], m: +d[2], j: +d[1] };
    else if ((d = /^(\d{4})-(\d{2})-(\d{2})/.exec(s))) r = { a: +d[1], m: +d[2], j: +d[3] };
    if (!r || r.m < 1 || r.m > 12 || r.j < 1 || r.j > new Date(Date.UTC(r.a, r.m, 0)).getUTCDate()) return null;
    return r;
  }
  function rang(d) { return d ? d.a * 10000 + d.m * 100 + d.j : 0; }
  function dateFr(d) { return d ? deux(d.j) + "/" + deux(d.m) + "/" + d.a : ""; }
  // Montant au format du collage ACD : « 1234,56 », vide si nul.
  function brut(c) {
    if (!c) return "";
    var a = Math.abs(c);
    return (c < 0 ? "-" : "") + Math.floor(a / 100) + "," + deux(a % 100);
  }

  // Nom du fichier normalisé : SIREN + « FEC » + date de clôture AAAAMMJJ. Certains logiciels
  // glissent un mot entre les deux (« 981923956ExportStructureFEC20261231.txt ») : il est admis.
  function lireNom(nom) {
    var m = /(\d{9})[^\d]*?FEC[^\d]*?(\d{8})/i.exec(String(nom || ""));
    return m ? { siren: m[1], cloture: lireDate(m[2]) } : { siren: "", cloture: null };
  }

  // Lit le texte d'un FEC. Renvoie { lignes, rejets, separateur, format, manquantes, siren, cloture }.
  // rejets : [{ ligne (numéro dans le fichier), motif }] ; manquantes : colonnes obligatoires absentes.
  function lire(texte, nomFichier) {
    var r = { lignes: [], rejets: [], separateur: "", format: "", manquantes: [], colonnesLues: 0 };
    var nom = lireNom(nomFichier);
    r.siren = nom.siren;
    r.cloture = nom.cloture;
    var brutes = String(texte || "").replace(/^﻿/, "").split(/\r?\n/);
    var i0 = 0;
    while (i0 < brutes.length && !brutes[i0].trim()) i0++;
    if (i0 >= brutes.length) { r.manquantes = ["toutes"]; return r; }
    var tete = brutes[i0];
    r.separateur = tete.indexOf("\t") !== -1 ? "\t" : (tete.indexOf("|") !== -1 ? "|" : (tete.indexOf(";") !== -1 ? ";" : "\t"));
    var places = {};
    tete.split(r.separateur).forEach(function (t, k) {
      var champ = COLONNES[simplifie(t)];
      if (champ && !(champ in places)) places[champ] = k;
    });
    r.colonnesLues = tete.split(r.separateur).length;
    r.format = "debit" in places && "credit" in places ? "debitcredit" : ("montant" in places && "sens" in places ? "montantsens" : "");
    r.manquantes = Object.keys(OBLIGATOIRES).filter(function (c) { return !(c in places); }).map(function (c) { return OBLIGATOIRES[c]; });
    if (!r.format) r.manquantes.push("Debit et Credit (ou Montant et Sens)");
    if (r.manquantes.length) return r;

    for (var i = i0 + 1; i < brutes.length; i++) {
      var ligne = brutes[i];
      if (!ligne.trim()) continue;
      var c = ligne.split(r.separateur);
      var v = function (champ) { return champ in places ? String(c[places[champ]] == null ? "" : c[places[champ]]).trim() : ""; };
      var date = lireDate(v("date"));
      var debit, credit;
      if (r.format === "debitcredit") { debit = centimes(v("debit")); credit = centimes(v("credit")); }
      else {
        var m = centimes(v("montant")), s = v("sens").toUpperCase();
        var auDebit = s === "D" || s === "+1" || s === "1", auCredit = s === "C" || s === "-1";
        debit = auDebit ? m : 0; credit = auCredit ? m : 0;
        if (!auDebit && !auCredit) debit = NaN;
      }
      var motif = "";
      if (!date) motif = "date d'écriture absente ou invalide";
      else if (!v("compte")) motif = "numéro de compte absent";
      else if (isNaN(debit) || isNaN(credit)) motif = "montant ou sens illisible";
      if (motif) { r.rejets.push({ ligne: i + 1, motif: motif }); continue; }
      // Montants négatifs : un débit négatif est un crédit, et inversement.
      if (debit < 0) { credit -= debit; debit = 0; }
      if (credit < 0) { debit -= credit; credit = 0; }
      r.lignes.push({
        ligne: i + 1, journal: v("journal"), journalLib: v("journalLib"), num: v("num"), date: date,
        compte: v("compte"), compteLib: v("compteLib"), aux: v("aux"), auxLib: v("auxLib"),
        piece: v("piece"), pieceDate: lireDate(v("pieceDate")), libelle: v("libelle"),
        debit: debit, credit: credit, lettrage: v("lettrage"), dateLet: lireDate(v("dateLet")),
        validDate: lireDate(v("validDate")), validTexte: v("validDate")
      });
    }
    return r;
  }

  // Écriture d'à-nouveaux : journal AN, RAN, ANO ou A-NOUV, ou libellé « à nouveau ».
  function estAN(l) {
    return /^(AN|RAN|A-?NOUV|ANO)$/i.test(l.journal) || /a.?nouveau|report a nouveau|à nouveau/i.test(l.journalLib + " " + l.libelle);
  }
  // Clé d'une écriture : journal et numéro (la date quand le numéro manque).
  function cleEcriture(l) { return l.journal + "\u0001" + (l.num || rang(l.date)); }
  // Écritures de clôture, à écarter de toute analyse :
  // - détermination du résultat : toutes les lignes sur les classes 6 et 7, le compte 12 ou un 89,
  //   dont au moins une ligne de classe 6 ou 7 ; sans elle, charges et produits seraient soldés et le
  //   résultat lu serait nul ;
  // - bilan de clôture : écriture du dernier jour qui touche un 89, sans classe 6 ni 7 ; sans elle,
  //   tous les comptes de bilan seraient soldés.
  // Les à-nouveaux n'en sont jamais. Renvoie { cles: { cle: true }, ecritures, lignes }.
  function ecrituresCloture(lignes) {
    var parCle = {}, ordre = [], max = 0;
    lignes.forEach(function (l) {
      var k = cleEcriture(l), e = parCle[k];
      if (!e) { e = parCle[k] = { an: false, autres: false, gestion: false, resultat: false, bilan89: false, date: 0, nb: 0 }; ordre.push(k); }
      e.nb++;
      if (estAN(l)) e.an = true;
      if (/^[67]/.test(l.compte)) e.gestion = true;
      else if (/^(12|89)/.test(l.compte)) { e.resultat = true; if (/^89/.test(l.compte)) e.bilan89 = true; }
      else e.autres = true;
      e.date = Math.max(e.date, rang(l.date));
      max = Math.max(max, rang(l.date));
    });
    var r = { cles: {}, ecritures: 0, lignes: 0 };
    ordre.forEach(function (k) {
      var e = parCle[k];
      if (e.an) return;
      var determination = e.gestion && e.resultat && !e.autres;
      var bilan = e.bilan89 && !e.gestion && e.date === max;
      if (determination || bilan) { r.cles[k] = true; r.ecritures++; r.lignes += e.nb; }
    });
    return r;
  }
  // Lignes du fichier sans les écritures de clôture.
  function sansCloture(lignes, clo) {
    clo = clo || ecrituresCloture(lignes);
    return clo.ecritures ? lignes.filter(function (l) { return !clo.cles[cleEcriture(l)]; }) : lignes;
  }

  // Balance des comptes généraux : [{ compte, libelle, debit, credit, solde }] triée par compte.
  // solde > 0 : débiteur.
  function balance(lignes) {
    var parCompte = {}, liste = [];
    lignes.forEach(function (l) {
      var b = parCompte[l.compte];
      if (!b) { b = parCompte[l.compte] = { compte: l.compte, libelle: l.compteLib, debit: 0, credit: 0, nb: 0 }; liste.push(b); }
      if (!b.libelle && l.compteLib) b.libelle = l.compteLib;
      b.debit += l.debit;
      b.credit += l.credit;
      b.nb++;
    });
    liste.forEach(function (b) { b.solde = b.debit - b.credit; });
    return liste.sort(function (a, b) { return a.compte < b.compte ? -1 : (a.compte > b.compte ? 1 : 0); });
  }

  // Contrôles de forme et chiffres clés.
  function controle(r) {
    var c = { nbLignes: r.lignes.length, totalDebit: 0, totalCredit: 0, journaux: [], premiere: null, derniere: null,
              desequilibrees: [], sansNum: 0, sansValidation: 0, apresCloture: 0, resultat: 0, nbEcritures: 0, cloture: null };
    var parJournal = {}, parEcriture = {}, ordre = [];
    // Le résultat est lu hors écritures de clôture, qui soldent les classes 6 et 7.
    var clo = ecrituresCloture(r.lignes);
    c.cloture = { ecritures: clo.ecritures, lignes: clo.lignes };
    r.lignes.forEach(function (l) {
      c.totalDebit += l.debit;
      c.totalCredit += l.credit;
      if (!c.premiere || rang(l.date) < rang(c.premiere)) c.premiere = l.date;
      if (!c.derniere || rang(l.date) > rang(c.derniere)) c.derniere = l.date;
      var j = parJournal[l.journal];
      if (!j) { j = parJournal[l.journal] = { code: l.journal, libelle: l.journalLib, nb: 0, debit: 0, credit: 0 }; c.journaux.push(j); }
      j.nb++; j.debit += l.debit; j.credit += l.credit;
      if (!l.num) c.sansNum++;
      if (!l.validDate) c.sansValidation++;
      if (r.cloture && rang(l.date) > rang(r.cloture)) c.apresCloture++;
      if (/^[67]/.test(l.compte) && !clo.cles[cleEcriture(l)]) c.resultat += l.credit - l.debit;
      // Une écriture : même journal et même numéro.
      var cle = l.journal + "\u0001" + l.num;
      var e = parEcriture[cle];
      if (!e) { e = parEcriture[cle] = { journal: l.journal, num: l.num, date: l.date, debit: 0, credit: 0, nb: 0 }; ordre.push(e); }
      e.debit += l.debit; e.credit += l.credit; e.nb++;
    });
    c.nbEcritures = ordre.length;
    c.desequilibrees = ordre.filter(function (e) { return e.num && e.debit !== e.credit; });
    c.journaux.sort(function (a, b) { return a.code < b.code ? -1 : 1; });
    return c;
  }

  // Lignes d'un compte, ou de tous les comptes qui commencent par une racine.
  function lignesDe(lignes, compte, opts) {
    opts = opts || {};
    return lignes.filter(function (l) {
      if (opts.racine ? l.compte.indexOf(compte) !== 0 : l.compte !== compte) return false;
      if (opts.sansLettrees && l.lettrage) return false;
      return true;
    }).sort(function (a, b) { return rang(a.date) - rang(b.date) || a.ligne - b.ligne; });
  }

  // Texte du grand livre au format collé par les outils « détail » : ligne de titres, puis une ligne par écriture.
  var TITRES = ["Date", "Journal", "Compte", "Pièce", "Libellé", "Débit", "Crédit", "Lettrage"];
  function texteGrandLivre(lignes) {
    var propre = function (t) { return String(t || "").replace(/[\t\r\n]+/g, " "); };
    return [TITRES.join("\t")].concat(lignes.map(function (l) {
      var lib = l.libelle + (l.auxLib && l.libelle.indexOf(l.auxLib) === -1 ? " - " + l.auxLib : "");
      return [dateFr(l.date), l.journal, l.compte, l.piece, lib, brut(l.debit), brut(l.credit), l.lettrage].map(propre).join("\t");
    })).join("\n");
  }

  // Balance comparative au format du Contrôle de cohérence : compte, intitulé, solde N, solde N-1.
  // balN et balP : résultats de balance() ; balP peut être vide. La date de clôture va dans le titre.
  function texteBalanceComparative(balN, balP, cloture) {
    var parCompte = {}, liste = [];
    var ajoute = function (b, champ) {
      var x = parCompte[b.compte];
      if (!x) { x = parCompte[b.compte] = { compte: b.compte, libelle: b.libelle, n: 0, p: 0 }; liste.push(x); }
      if (!x.libelle) x.libelle = b.libelle;
      x[champ] += b.solde;
    };
    balN.forEach(function (b) { ajoute(b, "n"); });
    (balP || []).forEach(function (b) { ajoute(b, "p"); });
    liste.sort(function (a, b) { return a.compte < b.compte ? -1 : 1; });
    var zero = function (c) { return c ? brut(c) : "0,00"; };
    return ["Compte\tIntitulé\tSld. " + (cloture ? dateFr(cloture) : "N") + "\tSolde N-1"].concat(liste.map(function (x) {
      return [x.compte, String(x.libelle || "").replace(/[\t\r\n]+/g, " ") || "-", zero(x.n), zero(x.p)].join("\t");
    })).join("\n");
  }

  var api = { lire: lire, lireNom: lireNom, lireDate: lireDate, centimes: centimes, balance: balance, controle: controle,
              lignesDe: lignesDe, texteGrandLivre: texteGrandLivre, texteBalanceComparative: texteBalanceComparative,
              dateFr: dateFr, rang: rang, brut: brut, estAN: estAN, cleEcriture: cleEcriture,
              ecrituresCloture: ecrituresCloture, sansCloture: sansCloture };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.MoteurFec = api;
})(typeof window !== "undefined" ? window : this);
