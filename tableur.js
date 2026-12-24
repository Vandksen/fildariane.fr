// Lecture d'un classeur Excel (.xlsx) dans le navigateur, sans bibliothèque ni envoi : le
// fichier est une archive zip de fichiers XML, décompressée avec DecompressionStream (ou zlib
// sous node, pour les contrôles).
//
//   Tableur.lireXlsx(octets) -> promesse de { feuilles: [{ nom, lignes: [[cellule, …], …] }] }
//
// Cellules : texte, nombre, ou date au format "jj/mm/aaaa" quand le format de la cellule est une
// date ; null pour une cellule vide. Les lignes vides gardent leur place (tableau vide).
(function (racine) {
  "use strict";

  var NODE = typeof module !== "undefined" && module.exports;

  // ---------- Archive zip ----------
  function u16(o, p) { return o[p] | (o[p + 1] << 8); }
  function u32(o, p) { return (o[p] | (o[p + 1] << 8) | (o[p + 2] << 16)) + o[p + 3] * 16777216; }
  function texte(o) { return new TextDecoder("utf-8").decode(o); }
  function decompresse(o) {
    if (NODE) return Promise.resolve(new Uint8Array(require("zlib").inflateRawSync(o)));
    var flux = new Blob([o]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Response(flux).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  // Fichiers de l'archive : { nom: fonction qui rend une promesse de leur texte }.
  function archive(octets) {
    var o = octets instanceof Uint8Array ? octets : new Uint8Array(octets);
    if (o.length < 22 || u32(o, 0) !== 0x04034b50) throw new Error("Ce fichier n'est pas un classeur Excel (.xlsx).");
    var fin = -1;
    for (var p = o.length - 22; p >= Math.max(0, o.length - 65557); p--) if (u32(o, p) === 0x06054b50) { fin = p; break; }
    if (fin === -1) throw new Error("Classeur Excel illisible (archive incomplète).");
    var n = u16(o, fin + 10), q = u32(o, fin + 16), fichiers = {};
    for (var k = 0; k < n; k++) {
      if (u32(o, q) !== 0x02014b50) break;
      var methode = u16(o, q + 10), taille = u32(o, q + 20), lNom = u16(o, q + 28), lExtra = u16(o, q + 30), lCom = u16(o, q + 32);
      var local = u32(o, q + 42), nom = texte(o.subarray(q + 46, q + 46 + lNom));
      (function (methode, taille, local) {
        fichiers[nom] = function () {
          var debut = local + 30 + u16(o, local + 26) + u16(o, local + 28), donnees = o.subarray(debut, debut + taille);
          if (methode === 0) return Promise.resolve(texte(donnees));
          if (methode !== 8) return Promise.reject(new Error("Classeur Excel compressé d'une façon non prise en charge."));
          return decompresse(donnees).then(texte);
        };
      })(methode, taille, local);
      q += 46 + lNom + lExtra + lCom;
    }
    return fichiers;
  }

  // ---------- XML ----------
  function entites(s) {
    return s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, function (t, e) {
      if (e[0] === "#") return String.fromCharCode(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
      return { lt: "<", gt: ">", amp: "&", quot: "\"", apos: "'" }[e.toLowerCase()];
    });
  }
  // Ramène un XML valide à la forme lue plus bas : balises du classeur sans préfixe (« <x:row> »
  // -> « <row> »), attributs entre guillemets doubles et sans espace autour du « = ». Seul le préfixe
  // des espaces de noms du classeur et de ses liens est retiré ; ceux des extensions restent.
  function normalise(xml) {
    var re = /\sxmlns:([\w.-]+)\s*=\s*["']http:\/\/(?:schemas\.openxmlformats\.org\/(?:spreadsheetml\/2006\/main|package\/2006\/relationships)|purl\.oclc\.org\/ooxml\/spreadsheetml\/main)["']/g;
    var prefixes = {}, m;
    while ((m = re.exec(xml))) prefixes[m[1]] = true;
    Object.keys(prefixes).forEach(function (p) { xml = xml.replace(new RegExp("<(/?)" + p.replace(/[.-]/g, "\\$&") + ":", "g"), "<$1"); });
    if (!/=\s*'|\s=\s*"|=\s+"/.test(xml)) return xml;
    return xml.replace(/<[A-Za-z_](?:"[^"]*"|'[^']*'|[^<>"'])*>/g, function (balise) {
      return balise.replace(/(\s[\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g, function (t, nom, a, b) {
        return nom + "=\"" + (a !== undefined ? a : b.replace(/"/g, "&quot;")).replace(/>/g, "&gt;") + "\"";
      });
    });
  }
  function attribut(balise, nom) {
    var m = new RegExp("\\s" + nom + "=\"([^\"]*)\"").exec(balise);
    return m ? entites(m[1]) : null;
  }
  // Texte d'un élément riche (<si>, <is>) : toutes ses balises <t>, hors indications phonétiques.
  function textes(xml) {
    var s = "", re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t\s*\/>/g, m;
    xml = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");
    while ((m = re.exec(xml))) s += m[1] ? entites(m[1]) : "";
    return s;
  }
  function colonne(ref) {
    var c = 0, m = /^[A-Z]+/.exec(ref || "");
    if (!m) return -1;
    for (var i = 0; i < m[0].length; i++) c = c * 26 + m[0].charCodeAt(i) - 64;
    return c - 1;
  }

  // Formats de date : identifiants intégrés d'Excel, ou format personnalisé fait de j, m, a.
  var DATES_INTEGREES = [14, 15, 16, 17, 22, 27, 30, 36, 45, 46, 47, 50, 57];
  function estFormatDate(code) {
    var s = String(code || "").replace(/"[^"]*"|\[[^\]]*\]|\\./g, "")
      .replace(/s[.,]0+/gi, "s");   // millièmes de seconde (« ss.000 ») : pas un format de nombre
    return /[dmy]/i.test(s) && !/[0#?]/.test(s.replace(/[^0#?.]/g, "").replace(/\./g, "")) && !/^general$/i.test(s);
  }
  function deux(n) { return (n < 10 ? "0" : "") + n; }
  // Numéro de série Excel (jours depuis le 30/12/1899, calendrier 1900) -> "jj/mm/aaaa".
  // Calendrier 1904 (classeurs venus d'un ancien Excel pour Mac) : jours depuis le 01/01/1904.
  // Avant le 01/03/1900, Excel compte un 29/02/1900 qui n'a pas existé : du 01/01 au 28/02/1900, un jour de plus.
  function dateExcel(n, calendrier1904) {
    if (!calendrier1904 && n >= 1 && n < 60) n++;
    var d = new Date(Date.UTC(1899, 11, 30) + Math.round((n + (calendrier1904 ? 1462 : 0)) * 86400000));
    return deux(d.getUTCDate()) + "/" + deux(d.getUTCMonth() + 1) + "/" + d.getUTCFullYear();
  }
  // Cellule de type « d » (classeur Open XML strict) : date écrite en ISO, « 2026-12-31T00:00:00 »
  // -> "jj/mm/aaaa" ; une heure seule reste telle quelle.
  function dateIso(txt) {
    var m = /^\s*(\d{4})-(\d{2})-(\d{2})(?!\d)/.exec(txt);
    return m ? m[3] + "/" + m[2] + "/" + m[1] : txt;
  }

  function lireXlsx(octets) {
    var f;
    try { f = archive(octets); } catch (e) { return Promise.reject(e); }
    var lit = function (nom) { return f[nom] ? f[nom]().then(normalise) : Promise.resolve(""); };
    return Promise.all([lit("xl/workbook.xml"), lit("xl/_rels/workbook.xml.rels"), lit("xl/sharedStrings.xml"), lit("xl/styles.xml")]).then(function (r) {
      var classeur = r[0], liens = {}, partages = [], dates = [];
      if (!classeur) throw new Error("Ce fichier n'est pas un classeur Excel (.xlsx).");
      var pr = /<workbookPr\b[^>]*>/.exec(classeur), d1904 = /^(1|true)$/.test((pr && attribut(pr[0], "date1904")) || "");
      (r[1].match(/<Relationship\b[^>]*>/g) || []).forEach(function (b) { liens[attribut(b, "Id")] = attribut(b, "Target"); });
      (r[2].match(/<si>[\s\S]*?<\/si>|<si\/>/g) || []).forEach(function (si) { partages.push(textes(si)); });
      // Styles : formats de nombre personnalisés, puis format de chaque style de cellule.
      var formats = {};
      (r[3].match(/<numFmt\b[^>]*>/g) || []).forEach(function (b) { formats[attribut(b, "numFmtId")] = attribut(b, "formatCode"); });
      var xfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(r[3]);
      ((xfs && xfs[1].match(/<xf\b[^>]*>/g)) || []).forEach(function (b) {
        var id = +attribut(b, "numFmtId");
        dates.push(DATES_INTEGREES.indexOf(id) !== -1 || (formats[id] !== undefined && estFormatDate(formats[id])));
      });
      var feuilles = (classeur.match(/<sheet\b[^>]*>/g) || []).map(function (b) {
        var lien = /\s[\w.-]+:id="([^"]*)"/.exec(b), cible = (lien && liens[entites(lien[1])]) || "";
        cible = cible.charAt(0) === "/" ? cible.slice(1) : "xl/" + cible.replace(/^\.\//, "");
        return { nom: attribut(b, "name"), chemin: cible };
      });
      // Plutôt un message qu'un classeur lu vide sans rien dire.
      if (!feuilles.some(function (fe) { return f[fe.chemin]; })) throw new Error("Classeur Excel illisible (aucune feuille reconnue).");
      return Promise.all(feuilles.map(function (fe) { return lit(fe.chemin); })).then(function (xmls) {
        return {
          feuilles: feuilles.map(function (fe, k) {
            var lignes = [], re = /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g, m;
            while ((m = re.exec(xmls[k]))) {
              var numero = +attribut(m[0], "r") || lignes.length + 1, ligne = [];
              var rc = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, c, place = 0;
              while ((c = rc.exec(m[2] || ""))) {
                var ref = attribut(c[0], "r"), col = ref ? colonne(ref) : place, type = attribut(c[0], "t"), style = +attribut(c[0], "s") || 0;
                var v = /<v>([\s\S]*?)<\/v>/.exec(c[2] || ""), val = null;
                if (type === "s") val = v ? partages[+v[1]] : null;
                else if (type === "inlineStr") val = textes(c[2] || "");
                else if (type === "str" || type === "e") val = v ? entites(v[1]) : null;
                else if (type === "b") val = v ? v[1] === "1" : null;
                else if (type === "d") val = v ? dateIso(entites(v[1])) : null;
                else if (v) { val = parseFloat(v[1]); if (dates[style] && !isNaN(val)) val = dateExcel(val, d1904); }
                while (ligne.length < col) ligne.push(null);
                ligne[col] = val === "" ? null : val;
                place = col + 1;
              }
              while (lignes.length < numero - 1) lignes.push([]);
              lignes.push(ligne);
            }
            return { nom: fe.nom, lignes: lignes };
          })
        };
      });
    });
  }

  var api = { lireXlsx: lireXlsx, dateExcel: dateExcel, estFormatDate: estFormatDate };
  if (NODE) module.exports = api;
  else racine.Tableur = api;
})(typeof window !== "undefined" ? window : this);
