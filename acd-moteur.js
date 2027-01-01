// Lecture d'une sauvegarde de dossier ACDCompta (« .cds »), dans le navigateur et sans envoi.
//
// Le fichier est une archive zip. Il contient « compta.gz », l'export SQL de la base du dossier (ou, dans une ancienne
// sauvegarde, ses bases Access « D_COMPTA.MDB », « D_IMMO.MDB » et « D_REVISION.MDB », lues par baseAccess), et la
// fiche du dossier (« <code>.SVD »). Sont lus : le plan comptable, les journaux, les écritures de
// l'exercice en cours (ecriture, ligne_ecriture) et celles des exercices clos (histo_ecriture,
// histo_ligne_ecriture). Les écritures sont rendues au format de fec-moteur.js, un bloc par exercice.
//
//   MoteurAcd.lire(octets) -> promesse de { nom, siren, code, exercices: [{ debut, fin, clos, lignes }], rejets,
//                                           regimeTva, courant: { debut, fin }, tables, quand }
// quand : date et heure de la sauvegarde, écrites par ACDCompta dans l'archive (millisecondes, heure du poste) ; 0 si absentes.
//
// tables : lignes brutes des modules du dossier (TVA, relevés, emprunts, immobilisations…), pour
// acd-controles.js. Une table absente de l'export vaut null ; une table vide, []. clos : écritures historisées.
// Chaque ligne d'écriture dit si une pièce est jointe (jointe), et son compte dans ACD (compteAcd).
//   MoteurAcd.versFec(sauvegarde, k) -> { nom, texte, provisoires } : l'exercice k écrit comme un FEC, pour les outils
//                                           qui lisent un FEC (commun.js, « Sauvegarde ACDCompta dans un outil qui lit un FEC »)
//
// exercices : du plus récent au plus ancien ; debut et fin { a, m, j } viennent du paramétrage du
// dossier, pas de l'année civile. Montants en centimes. Une sauvegarde n'est pas un FEC : les écritures
// de l'exercice en cours n'ont ni numéro ni date de validation.
// Sert au navigateur (window.MoteurAcd) et à node (scripts/controle-acd.js).
(function (racine) {
  "use strict";

  var NODE = typeof module !== "undefined" && module.exports;
  var F = NODE ? require("./fec-moteur.js") : racine.MoteurFec;

  // ---------- Archive ----------
  function u16(o, p) { return o[p] | (o[p + 1] << 8); }
  function u32(o, p) { return (o[p] | (o[p + 1] << 8) | (o[p + 2] << 16)) + o[p + 3] * 16777216; }
  function latin(o) { return new TextDecoder("windows-1252").decode(o); }
  function decompresse(o, format) {
    if (NODE) return Promise.resolve().then(function () { var z = require("zlib"); return new Uint8Array(format === "gzip" ? z.gunzipSync(o) : z.inflateRawSync(o)); });
    return new Response(new Blob([o]).stream().pipeThrough(new DecompressionStream(format))).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  // Date et heure d'un fichier de l'archive (format DOS). Une date impossible ou d'avant 2000 est écartée.
  function instant(h, d) {
    var a = 1980 + (d >> 9), m = d >> 5 & 15, j = d & 31, x = new Date(a, m - 1, j, h >> 11, h >> 5 & 63, (h & 31) * 2);
    return a >= 2000 && x.getMonth() === m - 1 && x.getDate() === j ? x.getTime() : 0;
  }
  // { nom sans dossier: fonction qui rend une promesse des octets }, leurs dates et le commentaire de l'archive.
  function archive(o) {
    if (o.length < 22 || u32(o, 0) !== 0x04034b50) throw new Error("ce n'est pas une sauvegarde ACDCompta (.cds).");
    var fin = -1;
    for (var p = o.length - 22; p >= Math.max(0, o.length - 65557); p--) if (u32(o, p) === 0x06054b50) { fin = p; break; }
    if (fin === -1) throw new Error("sauvegarde incomplète : refaites-la dans ACDCompta.");
    var n = u16(o, fin + 10), q = u32(o, fin + 16), r = { fichiers: {}, dates: {}, commentaire: latin(o.subarray(fin + 22, fin + 22 + u16(o, fin + 20))) };
    for (var k = 0; k < n && u32(o, q) === 0x02014b50; k++) {
      var lNom = u16(o, q + 28), nom = latin(o.subarray(q + 46, q + 46 + lNom)).replace(/^.*[\\\/]/, "").toLowerCase();
      r.dates[nom] = instant(u16(o, q + 12), u16(o, q + 14));
      ajoute(nom, u16(o, q + 8), u16(o, q + 10), u32(o, q + 20), u32(o, q + 42));
      q += 46 + lNom + u16(o, q + 30) + u16(o, q + 32);
    }
    function ajoute(nom, drapeaux, methode, taille, local) {
      r.fichiers[nom] = function () {
        if (drapeaux & 1) return Promise.reject(new Error("sauvegarde protégée par un mot de passe : refaites-la sans cocher « Mot de passe »."));
        var d = local + 30 + u16(o, local + 26) + u16(o, local + 28), donnees = o.subarray(d, d + taille);
        if (methode === 0) return Promise.resolve(donnees);
        if (methode !== 8) return Promise.reject(new Error("compression de la sauvegarde non prise en charge."));
        return decompresse(donnees, "deflate-raw");
      };
    }
    return r;
  }

  // ---------- Export SQL ----------
  function decodeSql(o) {
    try { return new TextDecoder("utf-8", { fatal: true }).decode(o); } catch (e) { return latin(o); }
  }
  // Libellés enregistrés deux fois en UTF-8 dans ACD (« ConfrÃ©rie ») : remis en clair quand c'est sûr.
  var OCTET = null;
  function repare(t) {
    if (!/[\u00c2\u00c3]/.test(t)) return t;
    if (!OCTET) { OCTET = {}; for (var i = 0; i < 256; i++) OCTET[latin(new Uint8Array([i]))] = i; }
    var o = [];
    for (var k = 0; k < t.length; k++) { if (!(t[k] in OCTET)) return t; o.push(OCTET[t[k]]); }
    try { return new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(o)); } catch (e) { return t; }
  }
  var ECHAPPE = { n: "\n", r: "\r", t: "\t", "0": "\0", Z: "\x1a", b: "\b" };
  // Appelle ligne({ colonne: valeur }) pour chaque ligne de la table. Valeurs : texte, nombre ou null.
  // Renvoie false si la table n'existe pas dans l'export.
  function parcours(sql, table, ligne) {
    var debut = sql.indexOf("CREATE TABLE `" + table + "` (");
    if (debut === -1) return false;
    var definition = sql.slice(debut, sql.indexOf(") ENGINE", debut)), colonnes = [], m, re = /^\s+`(\w+)`/gm;
    while ((m = re.exec(definition))) colonnes.push(m[1]);
    var tete = "INSERT INTO `" + table + "` VALUES ", i = 0;
    while ((i = sql.indexOf(tete, i)) !== -1) {
      i += tete.length;
      while (sql[i] === "(") {
        i++;
        var o = {}, k = 0;
        for (;;) {
          var v;
          if (sql[i] === "'") {
            var s = "", d = ++i;
            for (;;) {
              var c = sql[i];
              if (c === undefined) throw new Error("base comptable incomplète : refaites la sauvegarde.");
              if (c === "\\") { s += sql.slice(d, i) + (ECHAPPE[sql[i + 1]] || sql[i + 1]); i += 2; d = i; }
              else if (c === "'") { if (sql[i + 1] !== "'") break; s += sql.slice(d, i + 1); i += 2; d = i; }
              else i++;
            }
            v = s + sql.slice(d, i);
            i++;
          } else {
            var e = i;
            while (sql[i] !== "," && sql[i] !== ")") { if (sql[i] === undefined) throw new Error("base comptable incomplète : refaites la sauvegarde."); i++; }
            var brut = sql.slice(e, i);
            v = brut === "NULL" ? null : Number(brut);
          }
          o[colonnes[k++]] = v;
          if (sql[i] !== ",") break;
          i++;
        }
        i++;
        ligne(o);
        if (sql[i] !== ",") break;
        i++;
      }
    }
    return true;
  }

  // ---------- Base Access ----------
  // Avant l'export SQL, ACDCompta sauvegardait ses bases Access (« D_COMPTA.MDB »…) : mêmes tables, mêmes colonnes.
  // Lecteur minimal, Access 97 (pages de 2 Ko) et 2000 (4 Ko) : textes, nombres, dates et oui/non ; les mémos ne sont pas lus.
  // Rend { nom de table en minuscules: fonction(ligne) qui appelle ligne({ colonne: valeur }) }, valeurs comme parcours().
  function baseAccess(o) {
    if (o.length < 4096 || latin(o.subarray(4, 19)) !== "Standard Jet DB") throw new Error("base comptable non reconnue.");
    var v4 = o[20] >= 1, T = v4 ? 4096 : 2048, vue = new DataView(o.buffer, o.byteOffset, o.byteLength), pages = {};
    var large = new TextDecoder("utf-16le");
    for (var g = 1; g * T + T <= o.length; g++) if (o[g * T] === 1) { var p = u32(o, g * T + 4); (pages[p] = pages[p] || []).push(g); }
    // Définition d'une table, étalée sur une ou plusieurs pages.
    function definition(page) {
      var bouts = [], n = 0, vues = {};
      for (var q = page; q && o[q * T] === 2 && !vues[q]; q = u32(o, q * T + 4)) { vues[q] = 1; var b = o.subarray(q * T + (n ? 8 : 0), q * T + T); bouts.push(b); n += b.length; }
      if (!n) return null;
      var d = new Uint8Array(n), k = 0, colonnes = [];
      bouts.forEach(function (b) { d.set(b, k); k += b.length; });
      var nb = u16(d, v4 ? 45 : 25), i = v4 ? 63 + 12 * u32(d, 51) : 43 + 8 * u32(d, 31), pas = v4 ? 25 : 18, j = i + nb * pas;
      for (k = 0; k < nb; k++, i += pas) {
        var l = v4 ? u16(d, j) : d[j], nom = d.subarray(j + (v4 ? 2 : 1), j + (v4 ? 2 : 1) + l);
        j += (v4 ? 2 : 1) + l;
        colonnes.push({ nom: v4 ? large.decode(nom) : latin(nom), type: d[i], rang: u16(d, i + (v4 ? 5 : 1)), variable: u16(d, i + (v4 ? 7 : 3)),
                        fixe: !!(d[i + (v4 ? 15 : 13)] & 1), place: u16(d, i + (v4 ? 21 : 14)) });
      }
      return { page: page, lignes: u32(d, v4 ? 16 : 12), colonnes: colonnes };
    }
    function valeur(type, a, b) {
      if (type === 2) return o[a];
      if (type === 3) return vue.getInt16(a, true);
      if (type === 4) return vue.getInt32(a, true);
      if (type === 5) return (vue.getInt32(a + 4, true) * 4294967296 + vue.getUint32(a, true)) / 10000;
      if (type === 6) return vue.getFloat32(a, true);
      if (type === 7) return vue.getFloat64(a, true);
      if (type === 8) return new Date(Date.UTC(1899, 11, 30) + Math.round(vue.getFloat64(a, true) * 86400000)).toISOString().slice(0, 19).replace("T", " ");
      if (type !== 10) return null;
      if (!v4) return latin(o.subarray(a, b));
      if (o[a] !== 255 || o[a + 1] !== 254) return large.decode(o.subarray(a, b));
      // Texte « compressé » : un octet par caractère, deux après chaque octet nul.
      var s = "", court = true;
      for (a += 2; a < b;) { if (o[a] === 0) { court = !court; a++; } else if (court) s += String.fromCharCode(o[a++]); else { s += String.fromCharCode(u16(o, a)); a += 2; } }
      return s;
    }
    // Une ligne occupe les octets a (compris) à z (non compris).
    function decode(def, a, z) {
      var n = v4 ? u16(o, a) : o[a], m = (n + 7) >> 3, nuls = z - m, x = {}, debuts = [], k;
      var nv = v4 ? u16(o, nuls - 2) : o[nuls - 1];
      if (v4) for (k = 0; k <= nv; k++) debuts.push(u16(o, nuls - 4 - 2 * k));
      else {
        var sauts = (z - a - 1) >> 8, c = nuls - 2 - sauts, faits = 0;
        if (((c - a - nv) >> 8) < sauts) sauts--;
        for (k = 0; k <= nv; k++) { while (faits < sauts && k === o[nuls - 2 - faits]) faits++; debuts.push(o[c - k] + faits * 256); }
      }
      def.colonnes.forEach(function (col) {
        var la = col.rang < n && !!(o[nuls + (col.rang >> 3)] & (1 << (col.rang & 7)));
        if (col.type === 1) x[col.nom] = la ? 1 : 0;
        else if (!la) x[col.nom] = null;
        else if (col.fixe) x[col.nom] = valeur(col.type, a + (v4 ? 2 : 1) + col.place, 0);
        else x[col.nom] = col.variable < nv ? valeur(col.type, a + debuts[col.variable], a + debuts[col.variable + 1]) : null;
      });
      return x;
    }
    function parcourt(def, ligne) {
      var lues = 0, tete = v4 ? 14 : 10;
      var bornes = function (g, k) { return [g * T + (u16(o, g * T + tete + 2 * k) & 8191), k ? g * T + (u16(o, g * T + tete + 2 * k - 2) & 8191) : g * T + T]; };
      (pages[def.page] || []).forEach(function (g) {
        for (var k = 0, n = u16(o, g * T + tete - 2); k < n; k++) {
          var r = u16(o, g * T + tete + 2 * k), b = bornes(g, k);
          if (r & 32768) continue;                                        // effacée, ou suite d'une ligne déplacée
          if (r & 16384) { var q = u32(o, b[0]); b = bornes(Math.floor(q / 256), q & 255); }   // déplacée dans une autre page
          ligne(decode(def, b[0], b[1]));
          lues++;
        }
      });
      if (lues !== def.lignes) throw new Error("base comptable incomplète : refaites la sauvegarde.");
    }
    var tables = {}, catalogue = definition(2);
    if (!catalogue) throw new Error("base comptable non reconnue.");
    (pages[2] || []).length && parcourtCatalogue();
    function parcourtCatalogue() {
      parcourt({ page: 2, lignes: catalogue.lignes, colonnes: catalogue.colonnes }, function (x) {
        if (x.Type !== 1 || !x.Name || /^MSys/i.test(x.Name)) return;
        tables[x.Name.toLowerCase()] = function (ligne) { var d = definition(x.Id & 16777215); if (d) parcourt(d, ligne); };
      });
    }
    return tables;
  }

  // ---------- Écritures ----------
  function texte(t) { return repare(String(t == null ? "" : t)).trim(); }
  function centimes(v) { return F.centimes(typeof v === "number" ? v.toFixed(4) : v); }
  function dateSql(t) { return /^0000/.test(t || "") ? null : F.lireDate(t); }
  // Compte général d'un tiers : ACD rattache les clients et les fournisseurs à un collectif (« 40 », « 41 »),
  // qui devient 401 et 411 dans le FEC.
  function collectif(c) {
    var code = texte(c.CPT_CPT_COL) || (c.CPT_CATEG === "F" ? "40" : "41");
    return code === "40" || code === "41" ? code + "1" : code;
  }

  // Modules lus pour les contrôles : seules les colonnes utiles sont gardées.
  var MODULES = {
    cerfa_tva: ["CT_CODE", "CT_ANNEE", "CT_MOIS", "CT_TRANSMIS", "CT_ACOMPTE", "CT_DOS_REG"],
    ligne_cerfa_tva: ["CT_CODE", "LCT_REF", "LCT_HT", "LCT_TVA"],
    acd_banque_ligne: ["ACD_LI_DAT", "ACD_LI_DEB", "ACD_LI_CRE", "ACD_LI_NAT", "ACD_LI_LIB", "ACD_LI_PIE"],
    archivage: ["ARC_MOIS", "ARC_ANNEE", "ARC_DEB_CUM", "ARC_CRE_CUM", "CPT_CODE"],
    emprunt: ["EMP_NUMERO", "EMP_NOM_PRET", "CPT_CODE", "EMP_MT_NOMINAL", "EMP_DATE_DEBLOC"],
    amortissement: ["EMP_NUMERO", "AM_DATE", "AM_MT_ECHEANCE", "AM_MT_INT", "AM_MT_ASSUR", "AM_MT_COM"],
    immobilisations: ["IM_NUM", "IM_NPCI", "IM_NPCA", "IM_LIB"],
    archivage_immo: ["IM_NUM", "AI_DATE", "AI_BASE_ECO", "AI_AMPRA_ECO", "AI_DOT_ECO"],
    charge_constate_avance: ["CPT_CODE", "CCA_LIB", "CCA_MT_SAISIE", "CCA_MT_SAISIE_NM1"],
    ecriture_supprimee: ["ECR_CODE", "ECR_ANNEE", "ECR_MOIS", "LE_JOUR", "JNL_CODE", "CPT_CODE", "LE_DEB_PIV", "LE_CRE_PIV", "LE_LIB", "ES_DATE_SUPPR"]
  };
  // « lit(table, ligne) » lit l'export SQL ou les bases Access ; faux si la table n'existe pas.
  function modules(lit) {
    var t = {};
    Object.keys(MODULES).forEach(function (nom) {
      var l = [], cols = MODULES[nom];
      t[nom] = lit(nom, function (o) { var x = {}; cols.forEach(function (c) { x[c] = typeof o[c] === "string" ? repare(o[c]) : o[c] == null ? null : o[c]; }); l.push(x); }) ? l : null;
    });
    return t;
  }

  function extrait(lit) {
    var comptes = {}, journaux = {}, bornes = [], rejets = [], lignes = [];
    var absentes = [];
    var lis = function (table, f) { if (!lit(table, f)) absentes.push(table); };
    lis("compte", function (c) { comptes[c.CPT_CODE] = c; });
    lis("journal", function (j) { journaux[j.JNL_CODE] = texte(j.JNL_LIB); });
    lis("parametre_compta", function (p) {
      for (var k = 1; k <= 9; k++) {
        var d = dateSql(p["PAR_DEB_EX" + k]), f = dateSql(p["PAR_FIN_EX" + k]);
        if (d && f) bornes.push({ debut: d, fin: f });
      }
    });
    [["ecriture", "ECR_", "ligne_ecriture", "LE_"], ["histo_ecriture", "HE_", "histo_ligne_ecriture", "HLE_"]].forEach(function (t) {
      var tetes = {}, cle = t[1] + "CODE";
      lis(t[0], function (e) { tetes[e[cle]] = e; });
      lis(t[2], function (l) {
        var e = tetes[l[cle]], a = t[3];
        var date = e && F.lireDate(e[t[1] + "ANNEE"] + "-" + ("0" + e[t[1] + "MOIS"]).slice(-2) + "-" + ("0" + l[a + "JOUR"]).slice(-2));
        var debit = centimes(l[a + "DEB_ORG"] || 0), credit = centimes(l[a + "CRE_ORG"] || 0), n = l[a + "CODE"];
        var motif = !e ? "ligne sans écriture" : !date ? "date invalide" : !l.CPT_CODE ? "compte absent" : isNaN(debit) || isNaN(credit) ? "montant illisible" : "";
        if (motif) { rejets.push({ ligne: n, motif: motif }); return; }
        if (debit < 0) { credit -= debit; debit = 0; }
        if (credit < 0) { debit -= credit; credit = 0; }
        var c = comptes[l.CPT_CODE] || {}, tiers = c.CPT_CATEG === "F" || c.CPT_CATEG === "C", general = tiers ? collectif(c) : texte(l.CPT_CODE);
        var g = tiers ? comptes[texte(c.CPT_CPT_COL) || general.slice(0, 2)] || comptes[general] || {} : c, lib = texte(c.CPT_LIB);
        lignes.push({
          ligne: n, ordre: l[a + "ORDRE"], journal: texte(e.JNL_CODE), journalLib: journaux[e.JNL_CODE] || "", num: e[t[1] + "NUM_FEC"] ? String(e[t[1] + "NUM_FEC"]) : "",
          // Le code interne sépare les écritures, même sans numéro.
          repere: t[1] + e[cle], date: date, compte: general, compteLib: texte(g.CPT_LIB) || (tiers ? (c.CPT_CATEG === "F" ? "Fournisseurs" : "Clients") : ""),
          aux: tiers ? texte(l.CPT_CODE) : "", auxLib: tiers ? lib : "", piece: texte(l[a + "PIECE"]), pieceDate: null, libelle: texte(l[a + "LIB"]),
          debit: debit, credit: credit, lettrage: texte(l[a + "LET"]), dateLet: dateSql(l[a + "DATE_LET"]), validDate: dateSql(e[t[1] + "DATE_VAL"]), validTexte: "",
          compteAcd: texte(l.CPT_CODE), jointe: !!(texte(l[a + "GED"]) || texte(e[t[1] + "GED"])), historique: t[1] === "HE_"
        });
      });
    });
    var manque = absentes.filter(function (t) { return !/^histo_/.test(t); });
    if (manque.length) throw new Error("base comptable non reconnue (absent : " + manque.join(", ") + ").");
    return { bornes: bornes, lignes: lignes, rejets: rejets, tables: modules(lit) };
  }

  // Répartit les lignes par exercice. Une ligne hors de toutes les bornes va dans un exercice à part,
  // après le dernier ou avant le premier, plutôt que d'être perdue.
  function parExercice(x, courant) {
    var liste = x.bornes.slice();
    if (courant.debut && courant.fin && !liste.some(function (b) { return F.rang(b.fin) === F.rang(courant.fin); })) liste.push(courant);
    liste = liste.map(function (b) { return { debut: b.debut, fin: b.fin, lignes: [] }; }).sort(function (a, b) { return F.rang(b.fin) - F.rang(a.fin); });
    var hors = {};
    x.lignes.forEach(function (l) {
      var k = F.rang(l.date);
      for (var i = 0; i < liste.length; i++) if (k >= F.rang(liste[i].debut) && k <= F.rang(liste[i].fin)) { liste[i].lignes.push(l); return; }
      var a = l.date.a;
      (hors[a] = hors[a] || { debut: { a: a, m: 1, j: 1 }, fin: { a: a, m: 12, j: 31 }, lignes: [], horsBornes: true }).lignes.push(l);
    });
    Object.keys(hors).forEach(function (a) { liste.push(hors[a]); });
    liste.forEach(function (e) { e.clos = e.lignes.length > 0 && e.lignes.every(function (l) { return l.historique; }); });
    return liste.filter(function (e) { return e.lignes.length; }).sort(function (a, b) { return F.rang(b.fin) - F.rang(a.fin); });
  }

  function lire(octets) {
    return Promise.resolve().then(function () {
      var z = archive(octets instanceof Uint8Array ? octets : new Uint8Array(octets));
      // Sauvegarde d'avant l'export SQL : les bases Access du dossier.
      var access = z.fichiers["compta.gz"] ? [] : ["d_compta.mdb", "d_immo.mdb", "d_revision.mdb"].filter(function (n) { return z.fichiers[n]; });
      if (!z.fichiers["compta.gz"] && access[0] !== "d_compta.mdb") throw new Error("cette sauvegarde ne contient pas la comptabilité. Choisissez « Dossier » dans les éléments à sauvegarder.");
      var fiche = Object.keys(z.fichiers).filter(function (n) { return /\.svd$/.test(n); })[0];
      var lecture = access.length ? Promise.all(access.map(function (n) { return z.fichiers[n](); })).then(function (l) {
        var tables = Object.assign.apply(null, [{}].concat(l.map(baseAccess).reverse()));
        return function (t, ligne) { if (!tables[t]) return false; tables[t](ligne); return true; };
      }) : z.fichiers["compta.gz"]().then(function (o) { return decompresse(o, "gzip"); }).then(function (o) {
        var sql = decodeSql(o);
        return function (t, ligne) { return parcours(sql, t, ligne); };
      });
      return Promise.all([lecture, fiche ? z.fichiers[fiche]() : new Uint8Array(0)]).then(function (r) {
        var d = {}, x = extrait(r[0]);
        latin(r[1]).split(/\r?\n/).forEach(function (l) { var m = /^(\w+)=(.*)$/.exec(l); if (m && !(m[1] in d)) d[m[1]] = m[2].trim(); });
        // Le commentaire de l'archive porte la raison sociale avec sa forme juridique.
        var rs = /Raison sociale\s*:\s*([^\r\n|]+)/i.exec(z.commentaire);
        var courant = { debut: F.lireDate(d.DOS_DEB_EX0), fin: F.lireDate(d.DOS_FIN_EX0) };
        return {
          regimeTva: d.DOS_REG || "", courant: courant, tables: x.tables,
          nom: texte(rs ? rs[1] : d.DOS_RS).toUpperCase(), siren: (d.DOS_SIREN || "").replace(/\D/g, ""), code: d.DOS_CODE || "",
          exercices: parExercice(x, courant), rejets: x.rejets, quand: z.dates[access[0] || "compta.gz"]
        };
      });
    });
  }

  // Un exercice écrit au format du FEC, 18 colonnes. Rien n'est inventé, sauf ce qu'un FEC exige et que l'exercice en
  // cours n'a pas encore : un numéro provisoire pour chaque écriture sans numéro, à la suite des numéros existants. Elle
  // reste sans date de validation, ce qui la signale comme provisoire. Date de pièce : absente de la sauvegarde, celle
  // de l'écriture. Collectif des tiers (« 401 ») : complété à la longueur habituelle des comptes du dossier. provisoires : nombre d'écritures numérotées ici.
  var ENTETE = "JournalCode JournalLib EcritureNum EcritureDate CompteNum CompteLib CompAuxNum CompAuxLib PieceRef PieceDate EcritureLib Debit Credit EcritureLet DateLet ValidDate Montantdevise Idevise".split(" ");
  function versFec(s, k) {
    var e = s.exercices[k], par = {}, ecritures = [], max = 0, provisoires = 0;
    var propre = function (t) { return String(t == null ? "" : t).replace(/[\t\r\n|]+/g, " ").trim(); };
    var amj = function (d) { return d ? String(F.rang(d)) : ""; };
    var longueurs = {}, longueur = 0;
    s.exercices.forEach(function (x) { x.lignes.forEach(function (l) { if (!l.aux) longueurs[l.compte.length] = (longueurs[l.compte.length] || 0) + 1; }); });
    Object.keys(longueurs).forEach(function (n) { if (!longueur || longueurs[n] > longueurs[longueur]) longueur = +n; });
    var compte = function (l) { return l.aux && /^\d+$/.test(l.compte) ? l.compte.padEnd(longueur, "0") : l.compte; };
    var montant = function (c) { return Math.floor(c / 100) + "," + ("0" + c % 100).slice(-2); };
    e.lignes.forEach(function (l) {
      var x = par[l.repere];
      if (!x) ecritures.push(x = par[l.repere] = { rang: Infinity, code: +l.repere.replace(/\D/g, "") || 0, num: l.num, lignes: [] });
      x.lignes.push(l); x.rang = Math.min(x.rang, F.rang(l.date));
      if (/^\d+$/.test(l.num)) max = Math.max(max, +l.num);
    });
    ecritures.sort(function (a, b) { return a.rang - b.rang || a.code - b.code; });
    var t = [ENTETE.join("\t")];
    ecritures.forEach(function (x) {
      var pose = !x.num;
      if (pose) { x.num = String(++max); provisoires++; }
      x.lignes.sort(function (a, b) { return (a.ordre || 0) - (b.ordre || 0) || a.ligne - b.ligne; }).forEach(function (l) {
        t.push([l.journal, l.journalLib || l.journal, x.num, amj(l.date), compte(l), l.compteLib || compte(l), l.aux, l.auxLib, l.piece, amj(l.pieceDate || l.date), l.libelle,
          montant(l.debit), montant(l.credit), l.lettrage, amj(l.dateLet), pose ? "" : amj(l.validDate), "", ""].map(propre).join("\t"));
      });
    });
    var siren = s.siren.slice(0, 9);
    return { nom: (siren.length === 9 ? siren : propre(s.code || "DOSSIER").replace(/[^\w-]/g, "")) + "FEC" + amj(e.fin) + ".txt", texte: t.join("\r\n") + "\r\n", provisoires: provisoires };
  }

  var api = { lire: lire, versFec: versFec, estSauvegarde: function (nom) { return /\.cds$/i.test(String(nom || "")); } };
  if (NODE) module.exports = api;
  else racine.MoteurAcd = api;
})(typeof window !== "undefined" ? window : this);
