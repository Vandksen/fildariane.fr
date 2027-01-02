/* Le Fil d’Ariane — dossiers enregistrés sur le poste.
   Le contenu saisi dans un outil peut être enregistré dans un dossier (un client), rouvert plus
   tard, exporté et importé. Tout reste dans le navigateur (IndexedDB) : rien n'est envoyé.

   Ce fichier est demandé par commun.js sur les pages d'outils et sur dossiers.html. Il apporte :
     - le stockage : une « fiche » par enregistrement, { id, dossier, outil, nomOutil, libelle,
       champs, etat, creeLe, modifieLe } ; un dossier est le nom que partagent plusieurs fiches ;
     - le relevé et la restauration des champs d'un outil, sans code propre à chaque page ;
     - sur chaque outil, les commandes de l'onglet « Dossier » de la barre : « Ouvrir », « Enregistrer »,
       « Enregistrer sous », « Importer » et « Exporter », à côté de « Réinitialiser ».
       Le premier « Enregistrer » demande le dossier ; les suivants écrivent dans le même
       enregistrement, sans fenêtre. « Enregistrer sous » crée un nouvel enregistrement.

   Une page qui garde un choix hors de ses champs (case cochée dans un tableau, par exemple) le
   déclare avec MiniOutils.etatDossier({ lit: function () { … }, ecrit: function (etat) { … } }). */
window.MiniDossiers = (function () {
  "use strict";
  var M = window.MiniOutils, $ = M.$;
  // L'entrée d'historique retient l'enregistrement ouvert et la visite dont il reste une saisie : « Précédent » et le rechargement
  // les rendent. Le numéro de visite, gardé aussi avec la saisie, évite de reprendre celle d'un autre onglet ou d'un autre client.
  var entree = (history.state || {}).filAriane || null, visite = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  function noteEntree(o) { try { var e = history.state || {}; history.replaceState(Object.assign({}, e, { filAriane: Object.assign({}, e.filAriane, o) }), ""); } catch (x) {} }
  var BASE = "mini-outils", MAGASIN = "fiches", FORMAT = "mini-outils-dossiers";

  // ---------- Stockage (IndexedDB) ----------
  var base = null;
  function ouvre() {
    if (!base) {
      base = new Promise(function (ok, ko) {
        if (!window.indexedDB) { ko(new Error("Stockage indisponible dans ce navigateur")); return; }
        var d;
        try { d = indexedDB.open(BASE, 1); } catch (e) { ko(e); return; }
        d.onupgradeneeded = function () {
          var m = d.result.createObjectStore(MAGASIN, { keyPath: "id" });
          m.createIndex("outil", "outil");
          m.createIndex("dossier", "dossier");
        };
        d.onsuccess = function () { ok(d.result); };
        d.onerror = function () { ko(d.error || new Error("Stockage indisponible")); };
      });
    }
    return base;
  }
  // Une transaction : « faire » reçoit le magasin et peut rendre une demande, dont le résultat est rendu.
  function magasin(mode, faire) {
    return ouvre().then(function (db) {
      return new Promise(function (ok, ko) {
        var t = db.transaction(MAGASIN, mode), r = faire(t.objectStore(MAGASIN));
        t.oncomplete = function () { ok(r ? r.result : undefined); if (mode === "readwrite") { prevoitCopie(); document.dispatchEvent(new Event("mini-outils-fiches")); } };
        t.onerror = t.onabort = function () { ko(t.error || new Error("Enregistrement impossible")); };
      });
    });
  }
  function identifiant() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
  }
  function parDate(a, b) { return a.modifieLe < b.modifieLe ? 1 : (a.modifieLe > b.modifieLe ? -1 : 0); }

  // Outils renommés : un ancien enregistrement s'affiche sous le nom actuel ; son contenu ne change pas.
  var RENOMMES = { "cutoff.html": "Abonnement sur FEC" };
  function toutes() {
    return magasin("readonly", function (m) { return m.getAll(); }).then(function (l) {
      (l || []).forEach(function (f) { if (RENOMMES[f.outil]) f.nomOutil = RENOMMES[f.outil]; });
      return (l || []).sort(parDate);
    });
  }
  // filtre : { outil, dossier }, l'un, l'autre ou aucun. Les plus récentes d'abord.
  function liste(filtre) {
    filtre = filtre || {};
    return toutes().then(function (l) {
      return l.filter(function (f) { return (!filtre.outil || f.outil === filtre.outil) && (filtre.dossier === undefined || f.dossier === filtre.dossier); });
    });
  }
  function lit(id) { return magasin("readonly", function (m) { return m.get(id); }); }
  // « histoire » : empreintes des contenus successifs d'un enregistrement (200 au plus). Elle suit l'enregistrement dans ses
  // exports : à l'import, on sait ainsi si une version vient de l'autre, ou si les deux ont changé chacune de leur côté.
  function empreinte(f) {
    var t = JSON.stringify([f.champs, f.etat || null]), a = 0xdeadbeef, b = 0x41c6ce57;
    for (var i = 0; i < t.length; i++) { var c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }
  // Histoire des enregistrements donnés, du plus ancien au plus récent ; l'empreinte du dernier la termine.
  function histoire() {
    var h = [];
    Array.prototype.forEach.call(arguments, function (f) {
      if (!f) return;
      (Array.isArray(f.histoire) ? f.histoire : []).concat(empreinte(f)).forEach(function (e) {
        if (typeof e !== "string" || e.length > 16) return;
        if (h.indexOf(e) !== -1) h.splice(h.indexOf(e), 1);
        h.push(e);
      });
    });
    return h.slice(-200);
  }
  function enregistre(f) {
    var maintenant = new Date().toISOString();
    if (!f.id) { f.id = identifiant(); f.creeLe = maintenant; }
    f.modifieLe = maintenant;
    return magasin("readwrite", function (m) {
      m.get(f.id).onsuccess = function (e) { f.histoire = histoire(e.target.result, f); m.put(f); };
    }).then(function () {
      // Demande au navigateur de ne pas effacer ces données de lui-même s'il manque de place.
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
      return f;
    });
  }
  function supprime(id) { return magasin("readwrite", function (m) { m.delete(id); }); }
  function supprimeDossier(nom) {
    return liste({ dossier: nom }).then(function (l) {
      return magasin("readwrite", function (m) { l.forEach(function (f) { m.delete(f.id); }); }).then(function () { return l.length; });
    });
  }
  // Remet des enregistrements supprimés tels qu'ils étaient, dates comprises (annulation).
  function remet(l) { return magasin("readwrite", function (m) { l.forEach(function (f) { m.put(f); }); }); }
  function renommeFiche(id, libelle) {
    return lit(id).then(function (f) { if (!f) throw new Error("enregistrement introuvable"); f.libelle = libelle; return remet([f]); });
  }
  // Copie dans le même dossier : « Clôture 2026 (copie) », puis « (copie 2) ».
  function nomCopie(l, f) {
    var base = (f.libelle || "").replace(/ ?\(copie(?: \d+)?\)$/, ""), k = 1, nom = "";
    do { nom = (base ? base + " " : "") + "(copie" + (k > 1 ? " " + k : "") + ")"; k++; }
    while (l.some(function (x) { return x.outil === f.outil && x.dossier === f.dossier && (x.libelle || "") === nom; }));
    return nom;
  }
  function libelleCopie(f) { return toutes().then(function (l) { return nomCopie(l, f); }); }
  function dupliqueFiche(id) {
    return lit(id).then(function (f) {
      if (!f) throw new Error("enregistrement introuvable");
      return libelleCopie(f).then(function (nom) {
        return enregistre({ dossier: f.dossier, outil: f.outil, nomOutil: f.nomOutil, libelle: nom, champs: f.champs, etat: f.etat });
      });
    });
  }
  // Change des enregistrements de dossier, sans jamais rien remplacer : un libellé déjà pris pour le même outil reçoit « (copie) ».
  // Les dates ne changent pas. Rend { n, annule } ; « annule » relit chaque enregistrement et ne remet que son dossier et son libellé.
  function deplace(ids, vers) {
    var pose = function (noms) {
      return magasin("readwrite", function (m) {
        Object.keys(noms).forEach(function (id) {
          m.get(id).onsuccess = function (e) { var f = e.target.result; if (f) m.put(Object.assign(f, noms[id])); };
        });
      });
    };
    return toutes().then(function (l) {
      var avant = {}, apres = {};
      l.forEach(function (f) {
        if (ids.indexOf(f.id) === -1 || f.dossier === vers) return;
        var pris = memePlace(l.filter(function (x) { return ids.indexOf(x.id) === -1; }), f, vers);   // ceux qui arrivent ensemble gardent leurs libellés
        avant[f.id] = { dossier: f.dossier, libelle: f.libelle || "" };
        if (pris) f.libelle = nomCopie(l, { outil: f.outil, dossier: vers, libelle: f.libelle });
        f.dossier = vers;
        apres[f.id] = { dossier: vers, libelle: f.libelle || "" };
      });
      return pose(apres).then(function () { return { n: Object.keys(apres).length, annule: function () { return pose(avant); } }; });
    });
  }
  // L'enregistrement de « l » qui porte déjà ce libellé, pour cet outil, dans le dossier « vers ».
  function memePlace(l, f, vers) { return l.filter(function (x) { return x.id !== f.id && x.outil === f.outil && x.dossier === vers && (x.libelle || "") === (f.libelle || ""); })[0]; }
  function renommeDossier(ancien, nouveau) { return liste({ dossier: ancien }).then(function (l) { return deplace(l.map(function (f) { return f.id; }), nouveau); }); }

  // ---------- Copie automatique (1.268.0, Chrome et Edge sur ordinateur) ----------
  // Un dossier choisi une fois reçoit une copie « .ariane » de tous les dossiers : celle du jour est réécrite après chaque
  // changement, les sept dernières de ce poste sont gardées, aucun autre fichier n'est touché. Sauvegarder ne pose jamais de
  // question : si le navigateur a retiré son accord, la copie se met en pause et Mes dossiers propose de l'autoriser de nouveau.
  // Le dossier choisi est gardé dans une base à part, l'état (poste, nom, dernière copie, pause) dans localStorage.
  var CLE_COPIE = "mini-outils-copie", minuteurCopie = 0;
  function etatCopie() {
    var e = {};
    try { e = JSON.parse(localStorage.getItem(CLE_COPIE) || "{}") || {}; } catch (x) {}
    e.possible = !!(window.showDirectoryPicker && navigator.locks);
    return e;
  }
  function noteCopie(o) {
    var e = Object.assign(etatCopie(), o);
    delete e.possible;
    try { localStorage.setItem(CLE_COPIE, JSON.stringify(e)); } catch (x) {}
    document.dispatchEvent(new CustomEvent("mini-outils-copie"));
  }
  function baseCopie(mode, faire) {
    return new Promise(function (ok, ko) {
      var d = indexedDB.open("fil-ariane-copie", 1);
      d.onupgradeneeded = function () { d.result.createObjectStore("dossier"); };
      d.onerror = function () { ko(d.error); };
      d.onsuccess = function () {
        var t = d.result.transaction("dossier", mode), r = faire(t.objectStore("dossier"));
        t.oncomplete = function () { ok(r.result); d.result.close(); };
        t.onerror = t.onabort = function () { ko(t.error); d.result.close(); };
      };
    });
  }
  function jourIso() { var d = new Date(); return d.getFullYear() + "-" + M.deux(d.getMonth() + 1) + "-" + M.deux(d.getDate()); }
  function prevoitCopie() {
    var e = etatCopie();
    if (!e.nom || !e.possible) return;
    noteCopie({ aFaire: identifiant() });   // page quittée avant la fin de l'écriture : la suivante la fera
    clearTimeout(minuteurCopie);
    minuteurCopie = setTimeout(copie, 1200);
  }
  // Une fenêtre à la fois ; chacune relit tous les dossiers avant d'écrire. Aucun dossier : rien n'est écrit, la dernière copie reste.
  function copie() {
    clearTimeout(minuteurCopie);
    var e = etatCopie();
    if (!e.nom || !e.possible || !connecte()) return Promise.resolve();
    return navigator.locks.request("fil-ariane-copie", async function () {
      var dossier = await baseCopie("readonly", function (m) { return m.get("choisi"); });
      if (!dossier) return noteCopie({ echec: true });
      if (await dossier.queryPermission({ mode: "readwrite" }) !== "granted") {
        var jour = jourIso(), deja = etatCopie();
        noteCopie({ pause: deja.pause || new Date().toISOString(), dit: jour });
        if (outil && deja.dit !== jour) M.notifie("La copie automatique de vos dossiers est en pause : voir Mes dossiers.");
        return;
      }
      var demande = etatCopie().aFaire, fait = function (o) { noteCopie(Object.assign(etatCopie().aFaire === demande ? { aFaire: false } : {}, o)); };
      var contenu = await exporte();
      noteCopie({ pause: "", echec: false });
      if (!contenu.fiches.length) return fait({});
      var debut = "fil-ariane-copie-" + e.poste + "-", fichier = await dossier.getFileHandle(debut + jourIso() + ".ariane", { create: true }), flux = await fichier.createWritable();
      await flux.write(JSON.stringify(contenu));
      await flux.close();
      fait({ derniere: contenu.exporteLe });
      var miennes = [], noms = dossier.keys(), n;
      while (!(n = await noms.next()).done) if (n.value.indexOf(debut) === 0 && /^\d{4}-\d\d-\d\d\.ariane$/.test(n.value.slice(debut.length))) miennes.push(n.value);
      miennes = miennes.sort().slice(0, -7);
      for (var i = 0; i < miennes.length; i++) await dossier.removeEntry(miennes[i]);
    }).catch(function () { noteCopie({ echec: true, aFaire: true }); });
  }
  // À appeler depuis un clic : le navigateur ouvre son sélecteur, puis demande l'accord d'écriture.
  function choisitCopie() {
    return window.showDirectoryPicker({ id: "fil-ariane-copie", mode: "readwrite", startIn: "documents" }).then(function (d) {
      return baseCopie("readwrite", function (m) { return m.put(d, "choisi"); }).then(function () {
        var poste = etatCopie().poste || Array.from(crypto.getRandomValues(new Uint8Array(4)), function (x) { return "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[x % 32]; }).join("");
        noteCopie({ nom: d.name, poste: poste, pause: "", echec: false, derniere: "", dit: "" });
        return copie();
      });
    });
  }
  function autoriseCopie() {
    return baseCopie("readonly", function (m) { return m.get("choisi"); }).then(function (d) {
      if (!d) { noteCopie({ echec: true }); return; }
      return d.requestPermission({ mode: "readwrite" }).then(function (r) { if (r === "granted") return copie(); });
    });
  }
  // Les copies déjà écrites restent dans le dossier choisi.
  function arreteCopie() {
    return baseCopie("readwrite", function (m) { return m.delete("choisi"); }).then(function () { noteCopie({ nom: "", pause: "", echec: false, aFaire: false }); });
  }

  // ---------- Export et import ----------
  // Texte d'un fichier à importer : un « .ariane » tel quel ; un PDF exporté par le Fil d’Ariane, sa pièce
  // jointe « fil-ariane.ariane » (voir pdf.js), compressée ou non si un autre logiciel l'a réenregistré.
  function estPdf(fichier) { return /\.pdf$/i.test(fichier.name || "") || fichier.type === "application/pdf"; }
  function lisFichier(fichier) {
    if (/\.xls[xm]?$/i.test(fichier.name || "")) return Promise.reject(new Error("un classeur Excel ne se réimporte pas. Prenez le justificatif PDF du même calcul (même nom), ou un fichier « .ariane » fait avec « Exporter »"));
    if (!estPdf(fichier) && !/\.ariane$/i.test(fichier.name || "")) return Promise.reject(new Error("ce fichier n'est ni un fichier « .ariane » ni un PDF exporté depuis le Fil d’Ariane"));
    if (!estPdf(fichier)) return fichier.text();
    return fichier.arrayBuffer().then(function (tampon) {
      var octets = new Uint8Array(tampon), texte = "";
      for (var i = 0; i < octets.length; i += 32768) texte += String.fromCharCode.apply(null, octets.subarray(i, i + 32768));
      var m = /\/Subtype\s*\/application#2[Ff]x-mini-outils[^]*?stream\r?\n/.exec(texte);
      if (!m) throw new Error("ce PDF ne contient pas le contenu d'un outil (PDF exporté avant la version 1.116, envoyé au client, ou réenregistré par un autre logiciel)");
      // Dictionnaire de la pièce, en entier (depuis « 12 0 obj ») : l'ordre de ses entrées est libre.
      var debut = m.index + m[0].length, dico = texte.slice(texte.lastIndexOf(" obj", m.index) + 1, debut);
      // Fin du flux : sa longueur (/Length), sinon « endstream » sans le saut de ligne qui le précède.
      var longueur = /\/Length\s+(\d+)(?!\d|\s+\d+\s+R)/.exec(dico), fin = texte.indexOf("endstream", debut);
      if (longueur) fin = debut + Number(longueur[1]);
      else while (fin > debut && (texte[fin - 1] === "\n" || texte[fin - 1] === "\r")) fin--;
      var brut = octets.subarray(debut, fin).slice();
      if (!/FlateDecode/.test(dico)) return new TextDecoder().decode(brut).trim();
      return new Response(new Blob([brut]).stream().pipeThrough(new DecompressionStream("deflate"))).text();
    });
  }
  // Fichier « .ariane » (comme le Fil d’Ariane) : du JSON, sous une extension propre au site. Aucune
  // autre extension ne s'importe.
  function exporte(dossier) {
    return liste(dossier === undefined ? {} : { dossier: dossier }).then(paquet);
  }
  function paquet(l) {
    return { format: FORMAT, version: 1, exporteLe: new Date().toISOString(), fiches: l.map(function (f) { return Object.assign({}, f, { histoire: histoire(f) }); }) };
  }
  function ficheValide(f) {
    return f && typeof f.id === "string" && f.id && typeof f.dossier === "string" && /^[a-z0-9-]+\.html$/.test(f.outil || "") &&
           f.champs && typeof f.champs === "object" && typeof f.modifieLe === "string";
  }
  // Fusion : une fiche inconnue est ajoutée ; entre deux versions d'une même fiche, celle qui vient de l'autre l'emporte, quelle que
  // soit sa date (bilan.gardees : la version du poste est restée). Sans histoire commune, la plus récente l'emporte.
  // Si les deux ont changé chacune de leur côté, la plus récente garde sa place et l'autre est rangée à côté, en « (copie) ».
  // bilan.defait() rend les dossiers tels qu'ils étaient, sauf un enregistrement modifié depuis l'import.
  function importe(contenu) {
    if (!contenu || contenu.format !== FORMAT || !Array.isArray(contenu.fiches)) return Promise.reject(new Error("Ce fichier n'est pas un export de dossiers du Fil d’Ariane."));
    var bilan = { ajoutees: 0, remplacees: 0, ignorees: 0, copies: 0, gardees: {} }, avant = {}, copies = [];
    return toutes().then(function (l) {
      var connues = {};
      l.forEach(function (f) { connues[f.id] = f; });
      var aEcrire = contenu.fiches.filter(function (f) {
        if (!ficheValide(f)) { bilan.ignorees++; return false; }
        if (!(f.id in connues)) { bilan.ajoutees++; return true; }
        var ici = connues[f.id], recent = ici.modifieLe < f.modifieLe, sien = empreinte(f), mien = empreinte(ici);
        var hf = Array.isArray(f.histoire) ? f.histoire : [], hi = Array.isArray(ici.histoire) ? ici.histoire : [];
        var connu = hi.indexOf(sien) !== -1, suite = hf.indexOf(mien) !== -1;
        // Fichier d'avant 1.267.1, sans histoire : s'il est plus ancien, rien ne change ; plus récent, la version du poste est gardée.
        if (sien !== mien && !connu && !suite && (recent || hf.length)) copies.push(recent ? ici : f);
        if (sien === mien || connu === suite ? recent : suite) { bilan.remplacees++; return true; }
        bilan.ignorees++;
        if (sien !== mien) bilan.gardees[f.id] = true;
        return false;
      }).map(function (f) {
        return { id: f.id, dossier: f.dossier, outil: f.outil, nomOutil: String(f.nomOutil || ""), libelle: String(f.libelle || ""),
                 champs: f.champs, etat: f.etat === undefined ? null : f.etat, creeLe: String(f.creeLe || f.modifieLe), modifieLe: f.modifieLe,
                 histoire: histoire(connues[f.id], f) };
      });
      // La version gardée connaît l'autre : réimporter le même fichier ne refait pas de copie.
      var tous = l.concat(aEcrire);
      copies.forEach(function (f) {
        var ici = connues[f.id];
        if (f !== ici) aEcrire.push(Object.assign({}, ici, { histoire: histoire(f, ici) }));
        var c = { id: identifiant(), dossier: ici.dossier, outil: ici.outil, nomOutil: ici.nomOutil, libelle: nomCopie(tous, ici), champs: f.champs,
                  etat: f.etat === undefined ? null : f.etat, creeLe: String(f.creeLe || f.modifieLe), modifieLe: f.modifieLe, histoire: histoire(f) };
        tous.push(c); aEcrire.push(c);
      });
      bilan.copies = copies.length;
      aEcrire.forEach(function (f) { avant[f.id] = connues[f.id] || null; });
      bilan.defait = function () {
        return magasin("readwrite", function (m) {
          aEcrire.forEach(function (f) {
            m.get(f.id).onsuccess = function (e) {
              var g = e.target.result;
              if (g && g.modifieLe !== f.modifieLe) return;
              if (avant[f.id]) m.put(avant[f.id]); else m.delete(f.id);
            };
          });
        });
      };
      return magasin("readwrite", function (m) { aEcrire.forEach(function (f) { m.put(f); }); }).then(function () { return bilan; });
    });
  }
  function texteCopies(b) {
    return !b || !b.copies ? "" : b.copies === 1 ? " Les deux versions avaient changé : l'autre est gardée à côté, en « (copie) »."
      : " " + b.copies + " enregistrements avaient changé des deux côtés : l'autre version est gardée à côté, en « (copie) ».";
  }
  function telecharge(contenu, nom) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(contenu, null, 1)], { type: "application/x-mini-outils" }));
    a.download = nom;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  // debut : début du nom du fichier, « mini-outils-dossiers » si rien n'est donné.
  function nomExport(dossier, debut) {
    var d = new Date(), jour = d.getFullYear() + "-" + M.deux(d.getMonth() + 1) + "-" + M.deux(d.getDate());
    var suffixe = dossier ? "-" + dossier.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) : "";
    return (debut || "fil-ariane-dossiers") + suffixe + "-" + jour + ".ariane";
  }
  function jourFr(iso) {
    var d = new Date(iso);
    return isNaN(d) ? "" : M.deux(d.getDate()) + "/" + M.deux(d.getMonth() + 1) + "/" + d.getFullYear() + " à " + M.deux(d.getHours()) + "h" + M.deux(d.getMinutes());
  }
  function titreFiche(f) { return (f.dossier || "Sans dossier") + (f.libelle ? " — " + f.libelle : ""); }

  // ---------- Relevé et restauration des champs d'un outil ----------
  // Tous les champs de la page qui ont un identifiant, sauf les fichiers déposés.
  function champsPage() {
    return Array.prototype.filter.call(document.querySelectorAll("#contenu input[id], #contenu select[id], #contenu textarea[id]"), function (c) {
      return c.type !== "file" && c.type !== "password";
    });
  }
  function estCase(c) { return c.type === "checkbox" || c.type === "radio"; }
  function releve() {
    var champs = {}, e = M.etatPage && M.etatPage();
    champsPage().forEach(function (c) { champs[c.id] = estCase(c) ? c.checked : c.value; });
    return { champs: champs, etat: e && e.lit ? e.lit() : null };
  }
  function pose(c, v) { if (estCase(c)) c.checked = !!v; else c.value = String(v); }
  function differe(c, v) { return estCase(c) ? c.checked !== !!v : c.value !== String(v); }
  // Icône « Enregistrer » (Floppy Disk, Phosphor), aussi utilisée par les raccourcis des outils.
  var TRACE_ENREGISTRER = "M219.31,72,184,36.69A15.86,15.86,0,0,0,172.69,32H48A16,16,0,0,0,32,48V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V83.31A15.86,15.86,0,0,0,219.31,72ZM208,208H184V152a16,16,0,0,0-16-16H88a16,16,0,0,0-16,16v56H48V48H172.69L208,83.31ZM160,72a8,8,0,0,1-8,8H96a8,8,0,0,1,0-16h56A8,8,0,0,1,160,72Z";
  // Icône « Ouvrir » (Folder Open, Phosphor), aussi utilisée par les raccourcis des outils.
  var TRACE_OUVRIR = "M245,110.64A16,16,0,0,0,232,104H216V88a16,16,0,0,0-16-16H130.67L102.94,51.2a16.14,16.14,0,0,0-9.6-3.2H40A16,16,0,0,0,24,64V208h0a8,8,0,0,0,8,8H211.1a8,8,0,0,0,7.59-5.47l28.49-85.47A16.05,16.05,0,0,0,245,110.64ZM93.34,64,123.2,86.4A8,8,0,0,0,128,88h72v16H69.77a16,16,0,0,0-15.18,10.94L40,158.7V64Z";
  var enRestauration = false;
  // Évènement « mini-outils-enregistre » sur document : le contenu de l'outil vient d'être
  // enregistré, exporté ou rouvert (detail.type : "enregistre", "exporte" ou "ouvert"). Une page
  // peut s'en servir pour savoir s'il reste des modifications non enregistrées.
  // detail.dossier : le dossier (et le libellé) de l'enregistrement ouvert, s'il y en a un.
  function signale(type) { document.dispatchEvent(new CustomEvent("mini-outils-enregistre", { detail: { type: type, dossier: courante ? titreFiche(courante) : "" } })); }
  // Remet les champs d'une fiche, en trois temps : les valeurs d'abord, sans évènement ; puis les
  // évènements, comme une saisie ; enfin, les champs qu'un automatisme de la page a réécrits au
  // passage (un taux proposé au changement d'une liste, par exemple) sont reposés.
  // Un champ absent de la fiche (enregistrée avant l'ajout de ce champ) reprend sa valeur de départ :
  // la fiche donne ainsi le même résultat que sur une page neuve, quelle que soit la saisie en cours.
  function restaure(f) {
    var champs = champsPage().filter(function (c) { return Object.prototype.hasOwnProperty.call(f.champs, c.id); });
    var depart = (M.valeursDepart && M.valeursDepart()) || {};
    enRestauration = true;
    try {
      var absents = champsPage().filter(function (c) {
        if (Object.prototype.hasOwnProperty.call(f.champs, c.id) || !Object.prototype.hasOwnProperty.call(depart, c.id) || !differe(c, depart[c.id])) return false;
        var avant = c.value;
        pose(c, depart[c.id]);
        if (!differe(c, depart[c.id])) return true;
        c.value = avant;   // valeur absente de la liste
        return false;
      });
      champs.forEach(function (c) { pose(c, f.champs[c.id]); });
      document.dispatchEvent(new Event("mini-outils-reinitialise"));
      absents.concat(champs).forEach(function (c) {
        c.dispatchEvent(new Event("input", { bubbles: true }));
        if (c.tagName === "SELECT" || estCase(c)) c.dispatchEvent(new Event("change", { bubbles: true }));
      });
      // Une liste remise à une autre valeur au passage (« Compte » du Lecteur de FEC, reconstruite à
      // la lecture du fichier) : la page doit relire le choix d'origine, donc « change » compris. La
      // passe suivante repose ce que cet évènement aurait réécrit ailleurs.
      champs.forEach(function (c) {
        if (c.tagName !== "SELECT" || !differe(c, f.champs[c.id])) return;
        pose(c, f.champs[c.id]);
        if (differe(c, f.champs[c.id])) return;   // valeur absente de la liste
        c.dispatchEvent(new Event("input", { bubbles: true }));
        c.dispatchEvent(new Event("change", { bubbles: true }));
      });
      champs.forEach(function (c) {
        if (!differe(c, f.champs[c.id])) return;
        pose(c, f.champs[c.id]);
        c.dispatchEvent(new Event("input", { bubbles: true }));
        // Un champ de saisie peut n'être lu qu'à sa validation (montant de « Votre répartition »,
        // Rémunération du dirigeant). Pas les listes ni les cases : leur automatisme repasserait.
        if (c.tagName !== "SELECT" && !estCase(c)) c.dispatchEvent(new Event("change", { bubbles: true }));
      });
      var e = M.etatPage && M.etatPage();
      if (e && e.ecrit && f.etat !== null && f.etat !== undefined) {
        e.ecrit(f.etat);
        if (champs[0]) champs[0].dispatchEvent(new Event("input", { bubbles: true }));   // relance le calcul avec cet état
      }
    } finally { enRestauration = false; }
    document.dispatchEvent(new Event("mini-outils-dossier-ouvert"));
    signale("ouvert");
  }

  // ---------- Fenêtres ----------
  function fenetre(id, titre, corps) {
    var d = document.createElement("dialog");
    d.className = "fenetre fenetre-dossier";
    d.id = id;
    d.setAttribute("aria-labelledby", id + "-titre");
    d.innerHTML = '<div class="fenetre-corps"><div class="barre"><p class="eyebrow" id="' + id + '-titre"></p>' +
                  '<button class="fermer" type="button" aria-label="Fermer" title="Fermer">' + M.icone("fermer", 20) + '</button></div>' + corps + '</div>';
    d.querySelector(".eyebrow").textContent = titre;
    document.body.appendChild(d);
    d.querySelector(".fermer").addEventListener("click", function () { d.close(); });
    d.addEventListener("click", function (e) { if (e.target === d) d.close(); });
    return d;
  }

  // ---------- Réservé aux comptes connectés ----------
  // Les dossiers (ouvrir, enregistrer, enregistrer sous, page Mes dossiers) demandent un compte
  // connecté sur le poste. Importer et exporter un fichier « .ariane » restent ouverts à tous : sans
  // compte, l'import remplit l'outil sans rien enregistrer dans les dossiers. Leur contenu reste
  // dans le navigateur : la connexion ne l'envoie pas.
  // Un enregistrement fait avant reste sur le poste et réapparaît une fois connecté.
  var CLE_SESSION = "mini-outils-compte";
  function connecte() { return !!(M.compteConnecte && M.compteConnecte()); }
  function adresseConnexion(page) { return "connexion.html?retour=" + encodeURIComponent(page || location.pathname.split("/").pop() || "index.html"); }
  // Suit une connexion ou une déconnexion faite dans un autre onglet.
  function surCompte(faire) { window.addEventListener("storage", function (e) { if (e.key === CLE_SESSION) faire(); }); }

  // ---------- Client ouvert dans cette fenêtre (1.270.0) ----------
  // Le dossier ouvert reste ouvert d'un outil à l'autre : son nom, et pour chaque outil l'enregistrement ouvert ici ("" : un nouveau
  // calcul), ainsi que la visite de la saisie en cours. Gardé dans sessionStorage : chaque fenêtre a le sien. Rien ne s'ouvre que
  // l'utilisateur n'ait ouvert dans cette fenêtre, et « Sauvegarder » n'écrit jamais dans un enregistrement dont le nom n'est pas affiché.
  var CLE_CLIENT = "fil-ariane-client";
  function etatClient() {
    var e = null;
    try { e = JSON.parse(sessionStorage.getItem(CLE_CLIENT) || "null"); } catch (x) {}
    return e && e.nom && connecte() ? e : { nom: "", fiches: {}, saisies: {} };
  }
  function noteClient(e) {
    try { if (e.nom) sessionStorage.setItem(CLE_CLIENT, JSON.stringify(e)); else sessionStorage.removeItem(CLE_CLIENT); } catch (x) {}
    document.dispatchEvent(new Event("fil-ariane-client"));
  }
  function client() { return etatClient().nom; }
  // SIREN que l'utilisateur a rattaché au client ouvert, en chargeant sa comptabilité (commun.js) : un FEC ne porte pas de nom.
  function sirenClient(s) { var e = etatClient(); if (s && e.nom) { e.siren = s; noteClient(e); } return e.siren || ""; }
  function choisitClient(nom) { if (nom !== client()) noteClient({ nom: nom || "", fiches: {}, saisies: {} }); majRappel(); }
  // L'outil vient d'ouvrir, d'écrire ou de quitter un enregistrement : le client ouvert suit.
  function suitClient() {
    if (!outil) return;
    var e = etatClient();
    if (courante && e.nom !== (courante.dossier || "")) e = { nom: courante.dossier || "", fiches: {}, saisies: {} };
    if (e.nom) { e.fiches[outil.fichier] = courante ? courante.id : ""; noteClient(e); }
    else if (courante) noteClient(e);
  }
  function noteSaisie(v) {
    noteEntree({ saisie: v });
    var e = etatClient();
    if (!outil || !e.nom || (e.saisies[outil.fichier] || false) === v) return;
    e.saisies[outil.fichier] = v;
    try { sessionStorage.setItem(CLE_CLIENT, JSON.stringify(e)); } catch (x) {}
  }
  // Outil sans enregistrement ouvert : « <client> — nouveau calcul ». Le nom du client remplace celui de l'exemple, et une ligne rappelle
  // les calculs qu'il a déjà dans cet outil.
  var ligneCalculs = null;
  function nouveauCalcul(neuf) {   // « neuf » : l'outil vient d'être remis à son départ
    var nom = client();
    if (ligneCalculs) { ligneCalculs.remove(); ligneCalculs = null; }
    if (!nom || courante) return Promise.resolve();
    return liste({ dossier: nom }).then(function (l) {
      if (courante || client() !== nom) return;
      if (!l.length) { choisitClient(""); return; }   // dossier renommé ou supprimé depuis
      // Une saisie à l'écran (rendue par « Annuler », ou tapée entre-temps) reste une saisie : ni complétée, ni prise pour un départ.
      if (neuf || !touche || !saisieModifiee()) { if (M.poseClient) M.poseClient(nom); nouveauDepart(); }
      majRappel();
      var ici = l.filter(function (f) { return f.outil === outil.fichier; });
      if (pretReprise && !(bandeauReprise && bandeauReprise.client === nom) && !saisieModifiee() && saisiesGardees().some(function (g) { return !g.id && g.client === nom; })) proposeReprise();
      if (!ici.length || ligneCalculs) return;
      var b = document.createElement("div"), un = ici.length === 1;
      b.className = "reprise-saisie calculs-existants"; b.setAttribute("role", "status");
      b.innerHTML = M.icone("dossier", 18) + '<p></p><button type="button" class="btn ghost"></button>';
      b.querySelector("p").textContent = nom + " a déjà " + (un ? "un calcul" : ici.length + " calculs") + " dans cet outil.";
      b.querySelector("button").textContent = un ? "Ouvrir" + (ici[0].libelle ? " « " + ici[0].libelle + " »" : "") : "Ouvrir…";
      b.querySelector("button").addEventListener("click", function () {
        if (!un) { ouvrir(nom); return; }
        lit(ici[0].id).then(function (f) { if (f) { var s = instantane(); ouvreFiche(f); M.annulable("« " + titreFiche(f) + " » ouvert.", function () { rappelle(s); nouveauCalcul(); }, "", true); } });
      });
      ligneCalculs = b; poseLigne(b);
    }, function () {});
  }
  function videOutil() {   // l'outil revient à son ouverture ; la saisie non sauvegardée reste proposée
    laisseSaisie(); noteClient({ nom: "" }); courante = null; touche = false; conflitSignale = "";
    $("reinit").click();
    document.dispatchEvent(new Event("mini-outils-autre-client"));   // un outil qui garde un fichier hors de sa saisie le rend aussi
    nouveauDepart();
  }
  // « Fermer le dossier » : l'outil se vide, l'enregistrement n'est pas touché, « Annuler » rouvre tout.
  function fermeClient() {
    var nom = courante ? courante.dossier : client(), s = outil && instantane(), avant = etatClient();
    if (!courante && !client()) return;
    if (outil) videOutil(); else noteClient({ nom: "" });
    majRappel();
    setTimeout(function () { M.annulable("Dossier « " + (nom || "Sans dossier") + " » fermé.", function () { if (s) rappelle(s); else { noteClient(avant); majRappel(); } }, "Dossier rouvert.", true); }, 20);
  }
  // Dossier choisi dans le menu : les outils suivent. Un calcul ouvert ici, ou une saisie, laisse la place ; « Annuler » le rend.
  function ouvreClient(nom) {
    if (nom === client()) return;   // déjà ouvert : rien ne bouge
    var s = outil && instantane(), avant = etatClient();
    if (outil) videOutil();   // toujours : une comptabilité chargée, ou un SIREN repris d'elle, ne compte pas comme une saisie
    choisitClient(nom);
    if (outil) { suitClient(); nouveauCalcul(); if (M.ligneCompta) M.ligneCompta(); }   // l'encart de la comptabilité ouverte parle du nouveau client
    setTimeout(function () { M.annulable("Dossier « " + nom + " » ouvert.", function () { if (s) { rappelle(s); nouveauCalcul(); } else { noteClient(avant); majRappel(); } }, "Dossier refermé.", true); }, 20);
  }

  // ---------- Sur un outil : « Ouvrir » et « Enregistrer » ----------
  var outil = null, courante = null, fenetreEnregistrer = null, fenetreOuvrir = null;

  function majRappel() {
    var nomDuClient = client();
    noteEntree({ fiche: courante ? courante.id : "", client: nomDuClient });
    if (ligneCalculs && (courante || !nomDuClient)) { ligneCalculs.remove(); ligneCalculs = null; }
    if ($("fermer-dossier")) $("fermer-dossier").style.display = courante || nomDuClient ? "" : "none";
    if (M.noteDernierOutil) M.noteDernierOutil(courante ? courante.id : "");   // reprise au lancement de l'application
    var r = $("rappel-dossier");
    if (!r) return;
    var ok = connecte();
    ["ouvrir-dossier", "enregistrer-dossier", "enregistrer-sous-dossier"].forEach(function (id) { if ($(id)) $(id).disabled = !ok; });
    r.textContent = "";
    // Nom de l'enregistrement ouvert, dans la barre d'outils de la page (barrePage, commun.js).
    var nom = $("barre-page-dossier");
    if (nom) {
      var bouton = nom.tagName === "BUTTON", dit = courante ? titreFiche(courante) : nomDuClient ? nomDuClient + " — nouveau calcul" : bouton ? "Aucun dossier ouvert" : "";
      nom.hidden = !ok || !dit;
      (bouton ? nom.firstChild : nom).textContent = nom.hidden ? "" : dit;
      nom.title = nom.hidden ? "" : courante ? "Dossier ouvert : " + dit + ", enregistré le " + jourFr(courante.modifieLe) : dit;
    }
    if (!ok) {
      r.classList.add("sans-fiche");
      var lien = document.createElement("a");
      lien.href = adresseConnexion();
      lien.textContent = "Connectez-vous";
      r.append(lien, " pour enregistrer et rouvrir vos dossiers ; importer et exporter restent possibles");
      return;
    }
    r.classList.toggle("sans-fiche", !courante && !nomDuClient);
    r.textContent = courante ? "Dossier : " + titreFiche(courante) + " — enregistré le " + jourFr(courante.modifieLe) : nomDuClient ? "Dossier : " + nomDuClient + " — nouveau calcul" : "Dossier : aucun enregistrement ouvert";
  }
  // Rouvre un enregistrement et le garde comme enregistrement ouvert (les « Enregistrer » suivants
  // écrivent dedans). Sert aussi aux pages qui listent elles-mêmes leurs enregistrements.
  function ouvreFiche(f) {
    laisseSaisie();   // ce qui n'est pas sauvegardé ici reste proposé à la reprise
    restaure(f);
    courante = f;
    versionOuverte = f.modifieLe;
    contenuPropre();
    suitClient();
    majRappel();
    proposeReprise();
  }

  // État de l'outil gardé en mémoire avant une action qui remplace tout (Vider, Remettre l'exemple,
  // Importer, Ouvrir), pour pouvoir l'annuler (M.annulable, commun.js) : champs, état et enregistrement ouvert.
  function instantane() { var r = releve(); return { champs: r.champs, etat: r.etat, courante: courante, client: client(), ouvert: etatClient(), depart: depart, version: versionOuverte, propre: propre, touche: touche, exemple: M.exemple && M.exemple(), texte: JSON.stringify([r.champs, r.etat]) }; }
  function differeDe(s) { var r = releve(); return JSON.stringify([r.champs, r.etat]) !== s.texte; }
  function rappelle(s) {
    var c = JSON.parse(s.texte), autre = s.client !== undefined && s.client !== client();
    if (autre || (s.courante || {}).id !== (courante || {}).id) laisseSaisie();   // tapée sous un autre client ou un autre enregistrement : elle y reste proposée
    if (!s.courante && s.depart) depart = s.depart; restaure({ champs: c[0], etat: c[1] }); courante = s.courante; versionOuverte = s.version; propre = s.propre; touche = s.touche;
    if (autre && s.ouvert) noteClient(s.ouvert); else if (!courante && autre) choisitClient(s.client);
    suitClient(); majRappel(); programmeGarde(); if (s.exemple) M.exemple(s.exemple);
    if (autre && M.ligneCompta) M.ligneCompta();
    if (bandeauReprise && bandeauReprise.cle === cleReprise()) { bandeauReprise.remove(); bandeauReprise = null; }   // la saisie proposée est de nouveau à l'écran
  }

  // ---------- Annuler et rétablir, pas à pas (1.272.0) ----------
  // Ctrl+Z (⌘Z) recule d'une modification, cinquante au plus ; Ctrl+Y ou Ctrl+Maj+Z (⇧⌘Z) la rétablit. Seul le contenu recule :
  // l'enregistrement ouvert ne change jamais, et rien n'est écrit. L'historique se vide dès qu'un autre enregistrement ou un autre
  // client est ouvert. Dans un champ en cours de frappe, Ctrl+Z reste celui du navigateur ; juste après « Vider » ou « Retirer », celui du
  // message « Annuler ». Réservé aux outils dont l'affichage revient à l'identique (contrôle : scripts/controle-historique.js).
  var A_HISTORIQUE = ["analyse-achats.html", "avantage-nature.html", "indemnites-km.html", "interets-courus.html", "loyer-bureau.html", "penalites-retard.html",
    "plafond-vehicule.html", "remuneration-dirigeant.html", "reprise-dossier.html", "subventions.html", "taxes-marque.html", "tva-avantages-nature.html"];
  function historique() { return !!outil && A_HISTORIQUE.indexOf(outil.fichier) !== -1; }
  function installeHistorique() {
    if (!historique()) return;
    var pas = [], refaire = [], ici = null, debut = null, recule = false, minuteur = 0, mac = /Mac|iP/.test(navigator.platform);
    var qui = function (s) { return s.courante ? "f:" + s.courante.id : "c:" + s.client; };
    var vide = function () { clearTimeout(minuteur); pas = []; refaire = []; ici = null; };
    var texte = function (c) { return c && c.matches && c.matches("#contenu input:not([type=checkbox], [type=radio], [type=file], [type=range], [type=button]), #contenu textarea"); };
    var enFrappe = function () { var a = document.activeElement; return texte(a) && debut && debut.c === a && debut.frappe && a.value !== debut.v; };
    var note = function () {
      if (recule || !ici) return;
      var s = instantane();
      if (qui(s) !== qui(ici)) { vide(); return; }
      if (s.texte === ici.texte) return;
      pas.push(ici); if (pas.length > 50) pas.shift();
      ici = s; refaire = [];
    };
    // L'état de départ est relevé au premier geste : l'outil a alors fini de s'installer.
    var depart = function (e) { if (!ici && !(e.target.closest && e.target.closest("dialog, #menu"))) ici = instantane(); };
    ["pointerdown", "keydown"].forEach(function (t) { document.addEventListener(t, depart, true); });
    document.addEventListener("focusin", function (e) { if (texte(e.target)) debut = { c: e.target, v: e.target.value }; });
    document.addEventListener("input", function (e) { if (e.isTrusted && debut && debut.c === e.target) debut.frappe = true; }, true);
    document.addEventListener("change", function (e) { clearTimeout(minuteur); attend = e.isTrusted; minuteur = setTimeout(function () { attend = false; note(); }, 50); if (texte(e.target)) debut = { c: e.target, v: e.target.value }; });
    var attend = false;   // un changement validé attend d'être noté : il l'est avant le clic qui suit, même très bref
    document.addEventListener("click", function () { if (attend && !recule) { clearTimeout(minuteur); note(); } attend = false; }, true);
    document.addEventListener("click", function () { if (recule) return; clearTimeout(minuteur); minuteur = setTimeout(function () { if (!enFrappe()) note(); }, 120); });
    document.addEventListener("mini-outils-dossier-ouvert", function () { if (!recule) setTimeout(function () { if (ici && qui(instantane()) !== qui(ici)) vide(); }, 0); });
    document.addEventListener("mini-outils-depot", vide);
    document.addEventListener("fil-ariane-client", function () { if (ici && !recule && !courante && qui({ client: client() }) !== qui(ici)) vide(); });
    // Premier enregistrement d'un nouveau calcul : mêmes pas, désormais ceux de l'enregistrement. « Enregistrer sous » : ils s'effacent.
    document.addEventListener("mini-outils-enregistre", function (e) {
      if (e.detail.type !== "enregistre" || !ici || !courante || ici.courante && ici.courante.id === courante.id) return;
      if (ici.courante || ici.client && ici.client !== courante.dossier) { vide(); return; }
      var s = instantane();
      pas.concat(refaire, ici).forEach(function (x) { x.courante = s.courante; x.client = s.client; });
    });
    document.addEventListener("fil-ariane-annule", function () {   // « Annuler » du message : le pas correspondant est rendu aussi
      clearTimeout(minuteur);
      if (!ici) return;
      var s = instantane(), d = pas[pas.length - 1];
      if (qui(s) !== qui(ici)) vide(); else if (d && d.texte === s.texte) { refaire.push(ici); ici = pas.pop(); } else note();
    });
    var va = function (de, vers, dit) {
      clearTimeout(minuteur); note();
      var m = instantane(), c = document.activeElement;
      if (!de.length || !ici || qui(m) !== qui(ici)) return;
      recule = true;
      vers.push(ici); ici = de.pop();
      rappelle(Object.assign({}, ici, { courante: m.courante, client: m.client, depart: m.depart, version: m.version, propre: m.propre, touche: ici.texte !== m.propre }));
      if (texte(c) && c.isConnected) { c.focus(); debut = { c: c, v: c.value }; }
      setTimeout(function () { recule = false; }, 0);
      M.notifie(dit, { duree: 2500 });
    };
    window.addEventListener("keydown", function (e) {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.isComposing) return;
      var k = (e.key || "").toLowerCase(), z = k === "z" && !e.shiftKey, r = k === "z" && e.shiftKey || k === "y" && !mac;
      if (!z && !r || document.querySelector("dialog[open]") || e.target.closest && e.target.closest("#menu") || enFrappe() || z && M.annulationPrete()) return;
      if (r && !refaire.length && debut && debut.frappe && debut.c === document.activeElement) return;   // frappe annulée dans ce champ : au navigateur de la rendre
      e.preventDefault(); e.stopImmediatePropagation();
      if (z) va(pas, refaire, "Modification annulée."); else va(refaire, pas, "Modification rétablie.");
    }, true);
  }

  // « Enregistrer » : une fois l'outil enregistré (ou rouvert), écrit dans le même enregistrement,
  // sans fenêtre. Sinon, demande le dossier comme « Enregistrer sous ».
  // L'enregistrement est relu avant d'être écrit : s'il a changé depuis son ouverture (une autre
  // fenêtre du même dossier), rien n'est remplacé sans l'avoir demandé.
  // « auto » : sauvegarde automatique d'un outil ; elle n'ouvre pas de fenêtre et signale le cas une fois.
  var conflitSignale = "";
  function echecEnregistrement(e) { messageOutil("L'enregistrement a échoué (" + (e && e.message || "erreur") + ").", true); }
  function enregistrer(auto) {
    if (!connecte()) return;
    if (!courante) { enregistrerSous(); return; }
    var ouverte = courante;
    lit(ouverte.id).then(function (g) {
      if (!courante || courante.id !== ouverte.id) return;
      var r = releve(), version = versionOuverte;
      if (g && version && g.modifieLe !== version && !memeContenu(g, r)) {
        if (auto !== true) { fenetreConflit(g); return; }
        if (conflitSignale === g.modifieLe) return;
        conflitSignale = g.modifieLe;
        messageOutil("« " + titreFiche(g) + " » a été sauvegardé dans une autre fenêtre. Choisissez «\u00a0Sauvegarder\u00a0» pour dire que faire de vos modifications.", true);
        return;
      }
      return ecritCourante(g || ouverte);
    }).catch(echecEnregistrement);
  }
  // Écrit le contenu affiché dans l'enregistrement « f » (nom et libellé relus : renommés ailleurs, ils le restent).
  function ecritCourante(f) {
    var r = releve();
    return enregistre({ id: f.id, creeLe: f.creeLe, dossier: f.dossier, libelle: f.libelle || "", histoire: courante && courante.histoire,
                        outil: outil.fichier, nomOutil: outil.nom, champs: r.champs, etat: r.etat })
      .then(function (g) {
              apresSauvegarde(g, r);
              signale("enregistre");
              // Sans fenêtre, l'heure du rappel peut ne pas changer : une confirmation, effacée après 3 s.
              var texte = "Enregistré dans « " + titreFiche(g) + " ».";
              messageOutil(texte, false, true);
              setTimeout(function () { if ($("message-outil") && $("message-outil").textContent === texte) messageOutil(""); }, 3000);
            });
  }
  function memeContenu(f, r) { return JSON.stringify(f.champs) === JSON.stringify(r.champs) && JSON.stringify(f.etat || null) === JSON.stringify(r.etat || null); }
  // Même dossier modifié dans une autre fenêtre : garder les deux versions, remplacer, ou ne rien faire.
  var fenetreConflits = null, conflit = null;
  function fenetreConflit(g) {
    conflit = g;
    if (!fenetreConflits) {
      fenetreConflits = fenetre("fenetre-conflit", "Dossier modifié ailleurs",
        '<p class="texte-conflit"></p><p class="aide-dossier">« Garder les deux » range vos modifications dans une copie, à côté de l\'enregistrement.</p>' +
        '<div class="actions-fenetre"><button class="btn ghost" type="button" data-choix="non">Annuler</button>' +
        '<button class="btn ghost" type="button" data-choix="remplacer">Remplacer</button>' +
        '<button class="btn bouton-sauver" type="button" data-choix="deux">Garder les deux</button></div>');
      fenetreConflits.addEventListener("click", function (e) {
        var b = e.target.closest("[data-choix]"), choix = b && b.getAttribute("data-choix"), f = conflit;
        if (!b) return;
        fenetreConflits.close();
        if (choix === "remplacer") ecritCourante(f).catch(echecEnregistrement);
        else if (choix === "deux") {
          libelleCopie(f).then(function (libelle) { return ecritCourante({ dossier: f.dossier, libelle: libelle }); }).catch(echecEnregistrement);
        }
      });
    }
    fenetreConflits.querySelector(".texte-conflit").textContent = "« " + titreFiche(g) + " » a été sauvegardé dans une autre fenêtre le " + jourFr(g.modifieLe) + ". Que faire de vos modifications ?";
    fenetreConflits.showModal();
    fenetreConflits.querySelector('[data-choix="deux"]').focus();
  }

  // Nom du client saisi dans l'outil : champ « Dossier » (id dossier) ou « Client » (id client).
  // Vide si le champ manque, est vide ou garde sa valeur par défaut (l'exemple de la page).
  var CHAMPS_CLIENT = ["dossier", "client"];
  function clientRenseigne() {
    for (var i = 0; i < CHAMPS_CLIENT.length; i++) {
      var c = document.querySelector("#contenu #" + CHAMPS_CLIENT[i]);
      if (!c || c.value === undefined) continue;
      var v = c.value.trim();
      if (v && v !== String(c.defaultValue || "").trim()) return v;
    }
    return "";
  }

  // « Enregistrer sous » : un nouvel enregistrement, dans le dossier choisi. Il devient
  // l'enregistrement ouvert : les « Enregistrer » suivants écrivent dedans.
  function enregistrerSous() {
    if (!connecte()) return;
    if (!fenetreEnregistrer) {
      fenetreEnregistrer = fenetre("fenetre-enregistrer", "Enregistrer dans un dossier",
        '<form class="form-dossier" autocomplete="off">' +
        '<label for="dossier-nom">Dossier</label>' +
        '<input id="dossier-nom" type="text" list="dossiers-connus" maxlength="120" placeholder="Nom du client ou du dossier" required>' +
        '<datalist id="dossiers-connus"></datalist>' +
        '<label for="dossier-libelle">Libellé <span>facultatif</span></label>' +
        '<input id="dossier-libelle" type="text" maxlength="120" placeholder="Par exemple : Clôture 2026">' +
        '<p class="aide-dossier">Enregistré dans ce navigateur, sur ce poste. Rien n\'est envoyé.</p>' +
        '<p class="message-dossier" id="dossier-message" role="status"></p>' +
        '<div class="actions-fenetre"><button class="btn" type="submit" id="dossier-valider">Enregistrer</button></div></form>');
      var ecrit = function () {
        var nom = $("dossier-nom").value.trim(), libelle = $("dossier-libelle").value.trim();
        if (!nom) { $("dossier-nom").focus(); return; }
        var r = releve();
        var pose = function (id, creeLe) {
          return enregistre({ id: id, creeLe: creeLe, dossier: nom, libelle: libelle, outil: outil.fichier, nomOutil: outil.nom, champs: r.champs, etat: r.etat })
            .then(function (f) { apresSauvegarde(f, r); messageOutil(""); fenetreEnregistrer.close(); signale("enregistre"); });
        };
        var echec = function (e) { $("dossier-message").textContent = "L'enregistrement a échoué (" + (e && e.message || "erreur") + ")."; };
        // Nouvelle fiche : si ce dossier a déjà une fiche du même libellé pour cet outil, on propose de la remplacer.
        liste({ outil: outil.fichier, dossier: nom }).then(function (l) {
          var meme = l.filter(function (f) { return (f.libelle || "") === libelle; })[0];
          if (!meme) return pose();
          fenetreEnregistrer.close();
          M.confirmer("Remplacer la fiche existante ?", "« " + titreFiche(meme) + " » existe déjà pour cet outil, enregistrée le " + jourFr(meme.modifieLe) + ".",
            "Remplacer", function () { pose(meme.id, meme.creeLe).catch(echec); });
        }).catch(echec);
      };
      fenetreEnregistrer.querySelector("form").addEventListener("submit", function (e) { e.preventDefault(); ecrit(); });
    }
    // Le nom du dossier proposé est celui du client renseigné dans l'outil, sauf s'il est resté
    // l'exemple affiché par défaut.
    $("fenetre-enregistrer-titre").textContent = courante ? "Enregistrer sous" : "Enregistrer dans un dossier";
    var saisi = clientRenseigne(), ouvert = client();   // le client ouvert, sauf si l'outil en nomme un autre
    $("dossier-nom").value = ouvert && !(saisi && M.autreNom(ouvert, saisi)) ? ouvert : saisi;
    $("dossier-libelle").value = "";
    $("dossier-message").textContent = "";
    toutes().then(function (l) {
      var noms = {}, liste = $("dossiers-connus");
      liste.textContent = "";
      l.forEach(function (f) {
        if (!f.dossier || noms[f.dossier]) return;
        noms[f.dossier] = true;
        var o = document.createElement("option");
        o.value = f.dossier;
        liste.appendChild(o);
      });
    }, function () {});
    fenetreEnregistrer.showModal();
    $("dossier-nom").focus();
    $("dossier-nom").select();
  }

  function ouvrir(cherche) {
    if (!connecte()) return;
    if (!fenetreOuvrir) {
      fenetreOuvrir = fenetre("fenetre-ouvrir", "Ouvrir un enregistrement",
        '<input id="ouvrir-recherche" class="recherche-dossier" type="search" placeholder="Chercher un dossier" aria-label="Chercher un dossier" autocomplete="off" spellcheck="false">' +
        '<ul class="liste-fiches" id="ouvrir-liste"></ul>' +
        '<p class="message-dossier" id="ouvrir-vide"></p>' +
        '<p class="aide-dossier"><a href="dossiers.html">Tous mes dossiers</a> : renommer, supprimer, exporter, importer.</p>');
    }
    var fiches = [];
    var remplit = function () {
      var q = $("ouvrir-recherche").value.trim().toLowerCase(), ul = $("ouvrir-liste"), n = 0;
      ul.textContent = "";
      fiches.forEach(function (f) {
        if (q && titreFiche(f).toLowerCase().indexOf(q) === -1) return;
        n++;
        var li = document.createElement("li"), b = document.createElement("button"), nom = document.createElement("strong"), date = document.createElement("span");
        b.type = "button";
        nom.textContent = titreFiche(f);
        date.textContent = jourFr(f.modifieLe);
        b.append(nom, date);
        b.addEventListener("click", function () { fenetreOuvrir.close(); var s = instantane(); ouvreFiche(f); M.annulable("« " + titreFiche(f) + " » ouvert.", function () { rappelle(s); }, "", true); });
        li.appendChild(b);
        // Supprimer l'enregistrement depuis la liste, après confirmation.
        var s = document.createElement("button");
        s.type = "button";
        s.className = "supprimer-fiche";
        s.title = "Supprimer cet enregistrement";
        s.setAttribute("aria-label", "Supprimer l'enregistrement « " + titreFiche(f) + " »");
        s.innerHTML = M.icone("supprimer", 18);
        s.addEventListener("click", function () {
          M.confirmer("Supprimer cet enregistrement ?", "« " + titreFiche(f) + " », enregistré le " + jourFr(f.modifieLe) + ", sera supprimé de ce poste. Vous pourrez annuler juste après.",
            "Supprimer", function () {
              supprime(f.id).then(function () {
                fiches = fiches.filter(function (x) { return x.id !== f.id; });
                var ouverte = courante && courante.id === f.id ? courante : null;
                if (ouverte) { courante = null; majRappel(); }
                remplit();
                // La fenêtre est devant le message du bas de l'écran : « Annuler » est donc proposé ici.
                var p = $("ouvrir-vide"), a = document.createElement("button");
                a.type = "button"; a.className = "btn ghost petit"; a.textContent = "Annuler";
                a.addEventListener("click", function () {
                  remet([f]).then(function () {
                    fiches.push(f); fiches.sort(parDate);
                    if (ouverte && !courante) { courante = ouverte; majRappel(); }
                    remplit();
                  }, function () { p.textContent = "L'enregistrement n'a pas pu être rétabli."; });
                });
                p.textContent = "« " + titreFiche(f) + " » supprimé. ";
                p.appendChild(a);
                a.focus();
              }, function () { $("ouvrir-vide").textContent = "La suppression a échoué."; });
            });
        });
        li.appendChild(s);
        ul.appendChild(li);
      });
      $("ouvrir-vide").textContent = n ? "" : (fiches.length ? "Aucun dossier ne correspond." : "Aucun enregistrement pour cet outil. Renseignez l'outil puis cliquez sur « Enregistrer ».");
    };
    $("ouvrir-recherche").value = typeof cherche === "string" ? cherche : "";
    liste({ outil: outil.fichier }).then(function (l) {
      fiches = l;
      // La recherche garde la liste la plus récente, même si la fenêtre a déjà servi.
      $("ouvrir-recherche").oninput = remplit;
      remplit();
    }, function () { $("ouvrir-vide").textContent = "Les enregistrements n'ont pas pu être lus."; });
    fenetreOuvrir.showModal();
    $("ouvrir-recherche").focus();
  }

  // Message d'export, d'import ou d'erreur : en bas de l'écran (M.notifie). « discret » : la barre
  // d'actions l'affiche déjà (« Sauvegardé à … »).
  function messageOutil(texte, erreur, discret) {
    var m = $("message-outil");
    if (!m) return;
    m.textContent = texte;
    if (!discret) M.notifie(texte, { erreur: erreur });
  }
  // Exporte le contenu affiché par l'outil dans un fichier « .ariane », sans rien enregistrer sur le
  // poste. Si une fiche est ouverte, le fichier garde son identité (dossier, libellé) : importé,
  // il la met à jour au lieu d'en créer une autre.
  // Contenu du fichier « .ariane » de l'outil affiché ; null hors d'un outil. Sert aussi aux PDF,
  // qui le portent en pièce jointe (pdf.js).
  function contenuOutil() {
    if (!outil) return null;
    var r = releve(), maintenant = new Date().toISOString(), champ = $("dossier");
    var f = { id: courante ? courante.id : identifiant(), dossier: courante ? courante.dossier : (champ && champ.value.trim()) || "",
              outil: outil.fichier, nomOutil: outil.nom, libelle: courante ? (courante.libelle || "") : "",
              champs: r.champs, etat: r.etat, creeLe: courante ? courante.creeLe : maintenant, modifieLe: maintenant };
    f.histoire = histoire(courante, f);
    if (courante) courante.histoire = f.histoire;   // un export fait avant de sauvegarder reste une étape de cet enregistrement
    return { format: FORMAT, version: 1, exporteLe: maintenant, fiches: [f] };
  }
  function exporteOutil() {
    var contenu = contenuOutil(), f = contenu.fiches[0];
    var nom = nomExport(f.dossier, "fil-ariane-" + outil.fichier.replace(/\.html$/, ""));
    telecharge(contenu, nom);
    messageOutil("Contenu exporté dans « " + nom + " ».");
    signale("exporte");
  }
  // Contenu lu d'un fichier « .ariane » ou PDF, et ses enregistrements valides.
  function contenuDe(fichier) {
    return lisFichier(fichier).then(function (t) { try { return JSON.parse(t); } catch (e) { throw new Error("fichier illisible"); } });
  }
  function fichesDe(contenu) { return contenu && contenu.format === FORMAT && Array.isArray(contenu.fiches) ? contenu.fiches.filter(ficheValide) : []; }
  // Ce qui vient d'être ouvert, pour le message : le dossier (à défaut la dénomination saisie dans l'outil), le fichier
  // d'où il vient et sa date d'export. Ex. : « Dossier MTM rouvert depuis le PDF exporté le 24/12/2026 à 10h15. »
  var CHAMPS_NOM = ["dossier", "denomination", "societe", "nomClient", "client"];   // « client » est un choix de liste dans Pénalités de retard
  function nomFiche(f) {
    if (f.dossier) return titreFiche(f);
    if (f.outil === "penalites-retard.html") return "";
    return CHAMPS_NOM.map(function (c) { return typeof f.champs[c] === "string" ? f.champs[c].trim() : ""; }).filter(Boolean)[0] || "";
  }
  function dateExport(contenu, f) { return jourFr(contenu.exporteLe) || jourFr(f.modifieLe); }
  function texteOuvert(f, contenu, pdf) {
    var nom = nomFiche(f), le = dateExport(contenu, f);
    if (nom.length > 60) nom = nom.slice(0, 59) + "…";
    return (nom ? "Dossier " + nom : "Contenu") + " rouvert depuis le " + (pdf ? "PDF" : "fichier") + (le ? " exporté le " + le : "") + ".";
  }
  // Compte connecté : « local », l'enregistrement du poste, est gardé quand il est plus récent que celui du fichier.
  function texteLocal(local, contenu, f) {
    return "La version de ce poste, du " + jourFr(local.modifieLe) + (local.modifieLe > f.modifieLe ? ", est plus récente que" : ", comprend déjà") + " celle du fichier, du " + dateExport(contenu, f) + " : c'est elle qui est ouverte.";
  }
  // Ouvre un enregistrement d'un fichier dans son outil, depuis une autre page. Avec un compte, il rejoint
  // les dossiers du poste (une version locale plus récente est gardée) ; sans compte, il passe par la
  // mémoire de l'onglet, lue puis effacée par l'outil, et rien n'est enregistré.
  var CLE_A_OUVRIR = "mini-outils-a-ouvrir";
  function versOutil(contenu, f, pdf) {
    var note = function (o) { try { sessionStorage.setItem(CLE_A_OUVRIR, JSON.stringify(o)); return true; } catch (e) { return false; } };
    var bilan = null;
    if (connecte()) return importe(contenu).then(function (b) { bilan = b; return lit(f.id); }).then(function (g) {
      note({ message: (g && bilan.gardees[f.id] ? texteLocal(g, contenu, f) : texteOuvert(f, contenu, pdf)) + texteCopies(bilan) });
      location.href = f.outil + "?fiche=" + encodeURIComponent(f.id);
    });
    if (!note({ fiche: f, texte: texteOuvert(f, contenu, pdf) })) return Promise.reject(new Error("fichier trop volumineux ; ouvrez l'outil, puis « Importer »"));
    location.href = f.outil;
    return Promise.resolve();
  }
  function aOuvrir() {
    var o = null;
    try { o = JSON.parse(sessionStorage.getItem(CLE_A_OUVRIR) || "null"); sessionStorage.removeItem(CLE_A_OUVRIR); } catch (e) {}
    if (!o) return;
    if (o.message) { messageOutil(o.message); return; }
    if (!ficheValide(o.fiche) || o.fiche.outil !== outil.fichier) return;
    restaure(o.fiche);
    courante = null;
    majRappel();
    messageOutil((o.texte || "Fichier ouvert.") + " " + (connecte() ? "« Sauvegarder » le garde dans vos dossiers." : "Connectez-vous pour l'enregistrer dans vos dossiers."));
  }
  // Fichier « .ariane » déposé n'importe où dans la page : un voile l'annonce, puis
  // « faire » le reçoit. Le nom n'est pas connu pendant le survol : le voile ne paraît que pour un
  // fichier unique au type inconnu du navigateur, ou pour un PDF tenu hors des zones de dépôt ; jamais pour
  // une image, un texte ou un tableur, que ces zones attendent. Tout autre fichier suit son chemin habituel.
  // Un PDF est d'abord lu : s'il porte les saisies d'un outil (justificatif exporté par le site), « faire »
  // le reçoit ; sinon, le dépôt est refait à l'identique au même endroit, pour la zone ou la page.
  function depotFichier(faire) {
    var refait = false, cache = M.cacheVoile, montre = M.montreVoile;
    var seul = function (e, type) {
      var t = e.dataTransfer, l = t && t.items ? Array.prototype.filter.call(t.items, function (i) { return i.kind === "file"; }) : [];
      return l.length === 1 && type.test(l[0].type) && !document.querySelector("dialog[open]");
    };
    window.addEventListener("dragover", function (e) {
      if (!seul(e, /^$|mini-outils/)) return;
      e.preventDefault();   // le voile vient de commun.js : rien ne distingue ici un « .ariane » d'un « .cds »
      if (!document.getElementById("compta-zone") || document.getElementById("compta-zone").hidden) montre(["ariane"]);
    }, true);
    // PDF : après les zones de l'outil. Celle qui l'attend l'a déjà pris (« defaultPrevented »), et le voile s'efface.
    // Le contenu n'est pas connu pendant le survol : le texte dit quel PDF s'ouvre, le tri se fait au dépôt.
    document.addEventListener("dragover", function (e) {
      if (!seul(e, /^application\/pdf$/)) return;
      if (e.defaultPrevented) { cache(); return; }
      montre(["pdf"]);
    });
    window.addEventListener("drop", function (e) {
      cache();
      var l = e.dataTransfer && e.dataTransfer.files;
      if (refait || !l || l.length !== 1 || document.querySelector("dialog[open]")) return;
      var f = l[0], cible = e.target, pdf = estPdf(f);
      if (!pdf && !/\.ariane$/i.test(f.name)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!pdf) { faire(f); return; }
      M.porteSaisies(f).then(function (oui) {
        if (oui) { faire(f); return; }
        var t = new DataTransfer();
        t.items.add(f);
        refait = true;
        try { (cible.isConnected ? cible : document.body).dispatchEvent(new DragEvent("drop", { dataTransfer: t, bubbles: true, cancelable: true, composed: true })); }
        finally { refait = false; }
      });
    }, true);
  }
  // Importe un fichier « .ariane » : ses enregistrements rejoignent les dossiers
  // du poste, et celui de cet outil est ouvert. S'il y en a plusieurs, la fenêtre « Ouvrir » les propose.
  function importeOutil(fichier) {
    messageOutil("");
    contenuDe(fichier).then(function (contenu) {
      // Le message de la page peut porter un complément, que la notification laisse de côté (« bref »).
      var s = instantane(), annule = function (texte, bref) { $("message-outil").textContent = texte; M.annulable(bref || texte, function () { rappelle(s); }); };
      var rouvert = function (f) { return texteOuvert(f, contenu, estPdf(fichier)); };
      // Un seul enregistrement, d'un autre outil : cet outil s'ouvre avec lui, après accord.
      var valides = fichesDe(contenu);
      if (valides.length === 1 && valides[0].outil !== outil.fichier) {
        M.confirmer("Ouvrir un autre outil ?", "Ce fichier vient de l'outil « " + (valides[0].nomOutil || valides[0].outil) + " ». La saisie en cours ici reste proposée à la reprise.",
          "Ouvrir", function () { versOutil(contenu, valides[0], estPdf(fichier)).catch(function (e) { messageOutil("Ouverture impossible : " + (e && e.message || "erreur") + ".", true); }); }, true);
        return;
      }
      // Sans compte : l'outil est rempli avec l'enregistrement le plus récent du fichier, rien
      // n'est ajouté aux dossiers du poste.
      if (!connecte()) {
        if (!contenu || contenu.format !== FORMAT || !Array.isArray(contenu.fiches)) throw new Error("ce n'est pas un fichier exporté depuis le Fil d’Ariane");
        var ici = contenu.fiches.filter(function (f) { return ficheValide(f) && f.outil === outil.fichier; }).sort(parDate);
        if (!ici.length) { messageOutil("Ce fichier ne contient aucun enregistrement pour cet outil.", true); return; }
        gardeSaisie();
        restaure(ici[0]);
        courante = null;
        majRappel();
        annule(rouvert(ici[0]) + (ici.length > 1 ? " C'est le plus récent des " + ici.length + " enregistrements du fichier." : "") +
          " Connectez-vous pour l'enregistrer dans vos dossiers.", rouvert(ici[0]));
        return;
      }
      return importe(contenu).then(function (b) {
        var ici = contenu.fiches.filter(function (f) { return ficheValide(f) && f.outil === outil.fichier; });
        var total = b.ajoutees + b.remplacees + b.ignorees;
        if (!ici.length) {
          messageOutil(total ? "Fichier importé dans vos dossiers, mais il ne contient aucun enregistrement pour cet outil." + texteCopies(b) : "Ce fichier ne contient aucun enregistrement.", !total);
          return;
        }
        if (ici.length > 1) { messageOutil(ici.length + " enregistrements importés pour cet outil : choisissez celui à ouvrir." + texteCopies(b)); ouvrir(); return; }
        return lit(ici[0].id).then(function (f) {
          if (!f) return;
          ouvreFiche(f);
          var texte = (b.gardees[f.id] ? texteLocal(f, contenu, ici[0]) : rouvert(f)) + texteCopies(b);
          $("message-outil").textContent = texte;
          // « Annuler » rend l'écran d'avant, et les dossiers du poste.
          M.annulable(texte, function () { rappelle(s); b.defait().catch(echecEnregistrement); });
        });
      });
    }).catch(function (e) { messageOutil("Import impossible : " + (e && e.message || "erreur") + ".", true); });
  }

  // « Sauvegarder » pour un raccourci de l'outil (bouton flottant, Ctrl+S) : « Enregistrer » dans
  // Mes dossiers (le dossier ouvert, ou le nom demandé comme « Enregistrer sous »). Sans compte
  // connecté, rien n'est fait : renvoie "connexion" pour que l'outil invite à se connecter.
  // « auto » (vrai) : appel d'une sauvegarde automatique, sans geste de l'utilisateur.
  function sauvegarder(auto) {
    if (!outil) return "";
    if (!connecte()) return "connexion";
    enregistrer(auto === true);
    return "enregistrer";
  }

  // « Enregistrer sous » pour la barre d'actions ; sans compte connecté, renvoie "connexion".
  function sauvegarderSous() {
    if (!outil) return "";
    if (!connecte()) return "connexion";
    enregistrerSous();
    return "enregistrer";
  }

  // Enregistrement ouvert (dossier — libellé), ou "" : un outil peut s'en servir pour savoir si
  // « Enregistrer » écrira directement, sans demander de nom (sauvegarde automatique).
  function ficheOuverte() { return courante ? courante.id : ""; }
  function dossierOuvert() { return courante ? titreFiche(courante) : ""; }
  // Vrai sur la page d'un outil dont le contenu s'enregistre (bandeau de mise à jour de commun.js).
  function outilPresent() { return !!outil; }
  // Détache l'outil de l'enregistrement ouvert (nouvelles données chargées) : le prochain
  // « Enregistrer » demandera le dossier, comme « Enregistrer sous », au lieu d'écraser l'ancien.
  function fermerDossier() { var n = !!courante; if (n || client()) laisseSaisie(); courante = null; if (client()) noteClient({ nom: "" }); majRappel(); return n; }

  // « Ouvrir » pour un raccourci de l'outil : la fenêtre « Ouvrir un enregistrement » ; sans compte
  // connecté, renvoie "connexion".
  function ouvrirDossier() {
    if (!outil) return "";
    if (!connecte()) return "connexion";
    ouvrir();
    return "ouvrir";
  }

  // Mise à jour du site (rechargeFrais, commun.js) : le dossier ouvert est rouvert après le rechargement.
  var CLE_RECHARGEMENT = "mini-outils-rechargement";
  function noteRechargement() {
    if (outil && courante) try { sessionStorage.setItem(CLE_RECHARGEMENT, JSON.stringify({ outil: outil.fichier, fiche: courante.id })); } catch (e) {}
  }
  function ficheRechargee() {
    try {
      var n = JSON.parse(sessionStorage.getItem(CLE_RECHARGEMENT) || "null");
      if (!n || n.outil !== outil.fichier) return "";
      sessionStorage.removeItem(CLE_RECHARGEMENT);
      return n.fiche || "";
    } catch (e) { return ""; }
  }

  // Pose les boutons sur la page d'un outil, à côté de « Réinitialiser », puis ouvre la fiche
  // demandée par l'adresse (« ?fiche=… », depuis la page Mes dossiers).
  function installe(o) {
    var reinit = $("reinit");
    if (!reinit || !window.indexedDB || !champsPage().length) return Promise.resolve();
    outil = o;
    // Le navigateur ne remplit plus les champs lui-même au retour : il le faisait sans relancer le calcul.
    window.addEventListener("pagehide", sansRemplissage); sansRemplissage();
    installeHistorique();
    // Les commandes se trouvent dans l'onglet « Dossier » de la barre d'actions (lignesFichier, commun.js),
    // qui clique sur les boutons posés ici, masqués (dossiers.css). Il ne reste à l'écran que le nom de
    // l'enregistrement ouvert, sur téléphone ; sur ordinateur, il est dans la barre d'outils.
    var premier = reinit.closest(".panel"), repere = premier.closest(".grille") || premier;
    var cadre = document.createElement("div"), actions = document.createElement("div");
    cadre.className = "cadre-dossier";
    actions.className = "actions-dossier";
    // Icônes des boutons : Folder Open, Floppy Disk, File Arrow Up et File Arrow Down (Phosphor, graisse Fill).
    var icone = function (trace) { return '<svg width="16" height="16" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="' + trace + '"/></svg>'; };
    var ICONE_OUVRIR = icone(TRACE_OUVRIR);
    var ICONE_ENREGISTRER = icone(TRACE_ENREGISTRER);
    // « Enregistrer sous » : Floppy Disk Back ; Importer et Exporter : fichier à flèche (dictionnaire de commun.js).
    var ICONE_ENREGISTRER_SOUS = icone(M.TRACES.enregistrerSous);
    var ICONE_IMPORTER = icone(M.TRACES.importer);
    var ICONE_EXPORTER = icone(M.TRACES.telecharger);
    var bouton = function (id, image, texte, titre, faire) {
      var b = document.createElement("button");
      b.type = "button"; b.id = id; b.className = "btn ghost btn-icone"; b.innerHTML = image + texte; b.title = titre;
      b.addEventListener("click", faire);
      actions.appendChild(b);
    };
    bouton("ouvrir-dossier", ICONE_OUVRIR, "Ouvrir", "Rouvrir un enregistrement de cet outil", ouvrir);
    bouton("enregistrer-dossier", ICONE_ENREGISTRER, "Enregistrer", "Enregistrer le contenu de l'outil, dans le dossier ouvert s'il y en a un", function () { enregistrer(); });
    bouton("enregistrer-sous-dossier", ICONE_ENREGISTRER_SOUS, "Enregistrer sous", "Enregistrer le contenu de l'outil dans un nouveau dossier", enregistrerSous);
    // Import et export d'un fichier « .ariane », sans passer par la page Mes dossiers.
    var choix = document.createElement("input");
    choix.type = "file"; choix.accept = ".ariane,.pdf,application/pdf"; choix.hidden = true;
    choix.addEventListener("change", function () {
      var f = choix.files && choix.files[0];
      choix.value = "";
      if (f) importeOutil(f);
    });
    bouton("importer-dossier", ICONE_IMPORTER, "Importer", "Ouvrir un fichier « .ariane » ou un PDF exporté depuis le Fil d’Ariane", function () { choix.click(); });
    bouton("fermer-dossier", ICONE_OUVRIR, "Fermer le dossier", "L'outil revient à son départ ; rien n'est supprimé", fermeClient);
    bouton("exporter-dossier", ICONE_EXPORTER, "Exporter", "Exporter le contenu de l'outil dans un fichier « .ariane »", exporteOutil);
    actions.appendChild(reinit);
    if ($("vider")) actions.appendChild($("vider"));
    var rappel = document.createElement("p");
    rappel.id = "rappel-dossier";
    rappel.className = "rappel-dossier";
    var info = document.createElement("p");
    info.id = "message-outil";
    info.className = "message-dossier";
    info.setAttribute("role", "status");
    cadre.appendChild(rappel);
    cadre.appendChild(actions);
    cadre.appendChild(choix);
    cadre.appendChild(info);
    repere.parentNode.insertBefore(cadre, repere);
    majRappel();
    surCompte(majRappel);
    // « Réinitialiser » revient aux données de départ : plus de fiche ouverte.
    document.addEventListener("mini-outils-reinitialise", function () { if (enRestauration) return; courante = null; suitClient(); majRappel(); messageOutil(""); if (client()) setTimeout(function () { nouveauCalcul(true); }, 0); });

    depotFichier(importeOutil);
    setTimeout(aOuvrir, 0);   // après la reprise de la dernière saisie, qui relève l'état de départ
    var rechargee = ficheRechargee(), demandee = new URLSearchParams(location.search).get("fiche"), id = demandee || rechargee || (entree && entree.fiche);
    if (!connecte()) return Promise.resolve();
    // Rien de demandé : le client ouvert dans cette fenêtre, sur l'enregistrement ouvert ici, sinon un nouveau calcul.
    var e = etatClient(), duClient = false;
    if (!id && entree && entree.client && entree.client !== e.nom) { choisitClient(entree.client); e = etatClient(); }
    else if (!id && e.nom && !(entree && (entree.saisie || entree.client))) {
      id = e.fiches[outil.fichier] || ""; duClient = !!id;
      entree = { fiche: id, saisie: e.saisies[outil.fichier] || false };
    }
    if (!id) return nouveauCalcul();
    if (demandee) history.replaceState(history.state, "", location.pathname);
    return lit(id).then(function (f) {
      if (duClient && !(f && f.outil === outil.fichier && f.dossier === e.nom)) { entree = null; return nouveauCalcul(); }   // supprimé ou déplacé depuis
      var bon = f && f.outil === outil.fichier, repris = M.repris && M.repris();
      if (bon) { ouvreFiche(f); if (repris) M.notifie("Repris là où vous étiez."); else if (rechargee) M.notifie("Mise à jour faite. Dossier « " + titreFiche(f) + " » rouvert."); }
      else if (repris) location.replace("dossiers.html");   // lancement de l'application, enregistrement supprimé depuis
    }, function () {});
  }

  // ---------- Reprise de la dernière saisie ----------
  // La saisie en cours de chaque outil est gardée dans le navigateur (localStorage, sur ce poste,
  // jamais envoyée), quelques instants après chaque modification, sous le nom de l'enregistrement ouvert :
  // « mini-outils-reprise-<outil>|<id> », « |c:<client> » pour un nouveau calcul du client ouvert, ou rien de plus sans dossier. En rouvrant l'outil, un
  // bandeau dit de quel dossier vient la saisie et propose de la reprendre ; rien n'est rempli sans clic,
  // pour ne pas mêler deux dossiers, sauf au retour sur la même page de l'historique (repriseDirecte). Une saisie
  // sauvegardée n'est plus proposée.
  // La frappe continue d'être gardée pendant que le bandeau attend : une saisie d'une visite précédente
  // sous le même nom est d'abord mise de côté (« ~<date> »), jamais remplacée.
  var CLE_REPRISE = "", minuteurGarde = 0, pretReprise = false, bandeauReprise = null;
  var versionOuverte = "";              // date de l'enregistrement ouvert, telle que lue à son ouverture
  var depart = "", propre = "";         // contenu de départ de la page ; contenu sauvegardé de l'enregistrement ouvert
  var touche = false;                   // un geste de l'utilisateur depuis l'ouverture ou la sauvegarde
  var clesVisite = {};                  // clés écrites ou reprises pendant cette visite, avec la visite qui y est inscrite
  // Deux fenêtres sur le même calcul : la clé appartient à celle qui l'a prise en dernier, l'autre garde sa saisie à part (« ~visite »).
  function prise(cle) { var g = clesVisite[cle] && litReprise(cle); return !!g && (g.visite || "-") !== clesVisite[cle]; }
  function effaceGarde(cle) {
    var part = cle + "~" + visite;
    try { if (clesVisite[cle] && !prise(cle)) localStorage.removeItem(cle); if (clesVisite[part]) localStorage.removeItem(part); } catch (e) {}
  }
  function texteDe(r) { return JSON.stringify([r.champs, r.etat || null]); }
  function contenuPropre() { propre = texteDe(releve()); touche = false; }
  function cleReprise() { var c = courante ? "" : client(); return CLE_REPRISE + (courante ? "|" + courante.id : c ? "|c:" + encodeURIComponent(c).replace(/~/g, "%7E") : ""); }
  function litReprise(cle) { try { return JSON.parse(localStorage.getItem(cle) || "null"); } catch (e) { return null; } }
  // Garde tout de suite la saisie non sauvegardée, ou retire ce qui n'a plus lieu d'être gardé.
  function gardeSaisie() {
    clearTimeout(minuteurGarde);
    if (!CLE_REPRISE || enRestauration || parti) return;
    var r = releve(), t = texteDe(r), cle = cleReprise();
    try {
      if (courante ? !touche || t === propre : t === depart) { noteSaisie(false); effaceGarde(cle); return; }
      if (prise(cle)) cle += "~" + visite; else if (clesVisite[cle + "~" + visite]) localStorage.removeItem(cle + "~" + visite);
      var avant = clesVisite[cle] ? null : litReprise(cle);
      if (avant && avant.champs && texteDe(avant) !== t) localStorage.setItem(cle + "~" + avant.quand, JSON.stringify(avant));
      localStorage.setItem(cle, JSON.stringify({ quand: new Date().toISOString(), titre: courante ? titreFiche(courante) : "", version: courante ? versionOuverte : "", visite: visite, client: courante ? courante.dossier : client(),
                                                 champs: r.champs, etat: r.etat }));
      clesVisite[cle] = visite; noteSaisie(visite);
    } catch (e) { /* stockage plein ou indisponible : pas de reprise */ }
  }
  // La saisie en cours est gardée, et laissée là : l'outil passe à un autre client. Elle sera proposée à son retour.
  function laisseSaisie() { gardeSaisie(); delete clesVisite[cleReprise()]; delete clesVisite[cleReprise() + "~" + visite]; }
  var parti = false;   // la page va se recharger : plus rien n'est gardé
  function programmeGarde() { if (!enRestauration) noteSaisie(visite); clearTimeout(minuteurGarde); minuteurGarde = setTimeout(gardeSaisie, 700); }
  // Le contenu « r » vient d'être écrit dans « f », qui devient l'enregistrement ouvert.
  function apresSauvegarde(f, r) {
    effaceGarde(cleReprise());
    if (M.oublieAnnulation) M.oublieAnnulation();
    courante = f; versionOuverte = f.modifieLe; conflitSignale = "";
    propre = texteDe(r);
    touche = texteDe(releve()) !== propre;   // frappe faite pendant l'écriture : encore à sauvegarder
    suitClient();
    majRappel();
    if (touche) programmeGarde();
  }
  // Saisies gardées de cet outil : [{ cle, id, quand, titre, version, champs, etat }], la plus récente d'abord,
  // et avant toutes celle de l'enregistrement ouvert.
  function saisiesGardees() {
    var l = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var cle = localStorage.key(i), suite = cle.slice(CLE_REPRISE.length);
        if (cle.indexOf(CLE_REPRISE) !== 0 || !/^($|[|~])/.test(suite) || clesVisite[cle]) continue;
        var g = litReprise(cle);
        if (!g || !g.champs) continue;
        g.cle = cle; g.id = suite.replace(/~.*$/, "").slice(1); if (/^c:/.test(g.id)) g.id = "";
        l.push(g);
      }
    } catch (e) {}
    var ici = courante ? courante.id : "", nom = client(), vue = entree && entree.saisie || "?";
    return l.sort(function (a, b) { return (b.visite === vue) - (a.visite === vue) || (b.id === ici) - (a.id === ici) || (!b.id && (b.client || "") === nom) - (!a.id && (a.client || "") === nom) || (a.quand < b.quand ? 1 : -1); });
  }
  function proposeReprise() {
    if (!CLE_REPRISE || !pretReprise) return;
    if (bandeauReprise) { bandeauReprise.remove(); bandeauReprise = null; }
    var l = saisiesGardees().filter(function (g) { return !g.id && !g.client || connecte(); });
    var suivante = function () {
      var g = l.shift();
      if (!g) return;
      if (!g.id) {
        if (texteDe(g) === depart) { try { localStorage.removeItem(g.cle); } catch (e) {} suivante(); return; }
        bandeau(g, null, suivante); repriseDirecte(g, null);
        return;
      }
      lit(g.id).then(function (f) {
        // Déjà sauvegardée : rien à reprendre.
        if (f && memeContenu(f, g)) { try { localStorage.removeItem(g.cle); } catch (e) {} suivante(); return; }
        bandeau(g, f || null, suivante); repriseDirecte(g, f);
      }, suivante);
    };
    suivante();
  }
  // Même page de l'historique, même enregistrement, inchangé depuis : la saisie revient sans question ; « Annuler » rend le bandeau.
  function repriseDirecte(g, f) {
    var e = entree; entree = null;
    if (!e || !e.saisie || e.saisie !== g.visite || !bandeauReprise || g.id !== (e.fiche || "") || !g.id && (g.client || "") !== client() || f && g.version !== f.modifieLe || g.id && !f) return;
    var avant = instantane(), texte = JSON.stringify({ quand: g.quand, titre: g.titre, version: g.version, visite: g.visite, client: g.client, champs: g.champs, etat: g.etat });
    bandeauReprise.querySelector(".btn:not(.ghost)").click();
    M.annulable("Saisie non sauvegardée reprise.", function () {
      rappelle(avant); clearTimeout(minuteurGarde); delete clesVisite[g.cle];
      try { localStorage.setItem(g.cle, texte); } catch (x) {} proposeReprise();
    }, "Saisie mise de côté.");
  }
  // Rechargement qui remplace la saisie, avec l'accord de l'utilisateur (autre comptabilité, commun.js) : elle ne revient pas seule.
  function oublieEntree() { clearTimeout(minuteurGarde); gardeSaisie(); parti = true; noteEntree = function () {}; try { history.replaceState(Object.assign({}, history.state, { filAriane: null }), ""); } catch (x) {} }
  function bandeau(g, f, suivante) {
    if (bandeauReprise) return;
    var b = document.createElement("div"), ici = !!(f && courante && courante.id === f.id), nom = f ? titreFiche(f) : g.titre;
    bandeauReprise = b; b.cle = g.cle; b.client = g.id ? f ? f.dossier : "" : g.client || "";
    b.className = "reprise-saisie";
    b.setAttribute("role", "region");
    b.setAttribute("aria-label", "Reprendre la saisie précédente");
    b.innerHTML = M.icone("info", 18) + '<p></p>' +
      '<button type="button" class="btn"></button><button type="button" class="btn ghost">Ignorer</button>';
    b.querySelector("p").textContent = !g.id && g.client ? "Un nouveau calcul de " + g.client + ", non sauvegardé, a été gardé sur ce poste le " + jourFr(g.quand) + ". Le reprendre ?" : !g.id ? "Une saisie de cet outil, sans dossier, a été gardée sur ce poste le " + jourFr(g.quand) + ". La reprendre ?"
      : f ? nom + " a une saisie non sauvegardée du " + jourFr(g.quand) + "."
      : nom + ", supprimé depuis, a une saisie non sauvegardée du " + jourFr(g.quand) + ".";
    b.querySelector(".btn:not(.ghost)").textContent = f && !ici ? "Ouvrir " + (f.dossier || "Sans dossier") : "Reprendre";
    var ferme = function () { b.remove(); if (bandeauReprise === b) bandeauReprise = null; };
    b.querySelector(".btn:not(.ghost)").addEventListener("click", function () {
      var avant = instantane(), perdue = saisieModifiee();
      ferme();
      laisseSaisie();
      // La frappe faite pendant que le bandeau attendait a pris la place de la saisie proposée, mise de côté (gardeSaisie).
      var gardee = litReprise(g.cle);
      if (gardee && gardee.quand !== g.quand && litReprise(g.cle + "~" + g.quand)) g.cle += "~" + g.quand;
      if (f && !ici) restaure(f);
      courante = f;
      if (f) { contenuPropre(); versionOuverte = g.version || f.modifieLe; }
      if (!f) choisitClient(g.client || "");   // la saisie garde son client, ou l'absence de client
      restaure({ champs: g.champs, etat: g.etat });
      touche = true; suitClient();
      // La saisie reprise vit désormais sous la clé de l'enregistrement ouvert.
      if (g.cle !== cleReprise()) try { localStorage.removeItem(g.cle); } catch (e) {}
      if (g.cle === cleReprise()) clesVisite[g.cle] = g.visite || "-";
      majRappel();
      gardeSaisie();
      if (perdue) M.annulable("Saisie reprise.", function () { laisseSaisie(); rappelle(avant); gardeSaisie(); proposeReprise(); }, "Saisie d'avant remise.");
    });
    b.querySelector(".btn.ghost").addEventListener("click", function () {
      try { localStorage.removeItem(g.cle); } catch (e) {}
      ferme();
      M.annulable("Saisie ignorée.", function () {
        var copie = { quand: g.quand, titre: g.titre, version: g.version, client: g.client, champs: g.champs, etat: g.etat }, cle = g.cle;
        if (localStorage.getItem(cle) !== null) cle = cle.replace(/~.*$/, "") + "~" + g.quand;
        try { localStorage.setItem(cle, JSON.stringify(copie)); } catch (e) {}
        proposeReprise();
      }, "Saisie de nouveau proposée.");
      suivante();
    });
    poseLigne(b);
  }
  // Au-dessus des cadres de l'outil, après l'enregistrement ouvert.
  function poseLigne(b) {
    var menu = document.querySelector("main .cadre-dossier"), grille = document.querySelector("main .conteneur .grille");
    if (menu) menu.parentNode.insertBefore(b, menu.nextSibling);
    else if (grille) grille.parentNode.insertBefore(b, grille);
  }
  function sansRemplissage() { Array.prototype.forEach.call(document.querySelectorAll("#contenu input, #contenu select, #contenu textarea"), function (c) { c.setAttribute("autocomplete", "off"); }); }
  function reprise(outil) {
    CLE_REPRISE = "mini-outils-reprise-" + outil.fichier;
    depart = texteDe(releve());
    var contenu = $("contenu");
    // Premier geste sur l'outil : ce que la page a elle-même complété après l'ouverture n'est pas une saisie.
    var geste = function (e) { if (!touche && e.isTrusted && !enRestauration) { if (courante) propre = texteDe(releve()); touche = true; } };
    ["pointerdown", "keydown", "beforeinput", "paste", "drop"].forEach(function (t) { document.addEventListener(t, geste, true); });
    contenu.addEventListener("input", programmeGarde);
    contenu.addEventListener("change", programmeGarde);
    window.addEventListener("pagehide", gardeSaisie);
    // Page rendue telle quelle par « Précédent » : si le client ouvert a changé entre-temps, elle se recharge sous le sien (installe).
    window.addEventListener("pageshow", function (e) { if (!e.persisted) return; if (courante) { suitClient(); majRappel(); } else if (((history.state || {}).filAriane || {}).client !== client()) location.reload(); });
  }

  // Comptabilité ouverte (commun.js) : la page est-elle installée, porte-t-elle une saisie, et nouveau départ une fois le fichier lu.
  function estPret() { return pretReprise; }
  function saisieModifiee() { return !!CLE_REPRISE && (courante ? touche && texteDe(releve()) !== propre : texteDe(releve()) !== depart); }
  function nouveauDepart() { if (CLE_REPRISE && !courante) { depart = texteDe(releve()); touche = false; } }

  // Feuille de style des dossiers, à part de commun.css.
  var style = document.createElement("link");
  style.rel = "stylesheet";
  style.href = "dossiers.css";
  document.head.appendChild(style);

  // Sur un outil : une fois la page prête, et après que « Réinitialiser » a relevé ses valeurs de départ.
  if (etatCopie().aFaire) setTimeout(copie, 2500);
  var o = M.outilPage && M.outilPage();
  if (o) {
    var pret = function () { setTimeout(function () { reprise(o); var ouvert = installe(o); ouvert.then(function () { pretReprise = true; proposeReprise(); }); }, 0); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", pret); else pret();
  }

  return { toutes: toutes, liste: liste, lit: lit, enregistre: enregistre, supprime: supprime, remet: remet, renommeFiche: renommeFiche, dupliqueFiche: dupliqueFiche, deplace: deplace, memePlace: memePlace, etatCopie: etatCopie, copie: copie, choisitCopie: choisitCopie, autoriseCopie: autoriseCopie, arreteCopie: arreteCopie, paquet: paquet, supprimeDossier: supprimeDossier, renommeDossier: renommeDossier,
           exporte: exporte, importe: importe, lisFichier: lisFichier, contenuOutil: contenuOutil, telecharge: telecharge, nomExport: nomExport, jourFr: jourFr, titreFiche: titreFiche,
           releve: releve, restaure: restaure, fenetre: fenetre, ouvreFiche: ouvreFiche,
           historique: historique, client: client, sirenClient: sirenClient, choisitClient: choisitClient, ouvreClient: ouvreClient, fermeClient: fermeClient,
           instantane: instantane, differeDe: differeDe, rappelle: rappelle, sauvegarderSous: sauvegarderSous,
           contenuDe: contenuDe, fichesDe: fichesDe, texteCopies: texteCopies, versOutil: versOutil, depotFichier: depotFichier,
           connecte: connecte, adresseConnexion: adresseConnexion, surCompte: surCompte, sauvegarder: sauvegarder, ouvrirDossier: ouvrirDossier, dossierOuvert: dossierOuvert, ficheOuverte: ficheOuverte, pret: estPret, saisieModifiee: saisieModifiee, nouveauDepart: nouveauDepart, outilPresent: outilPresent, exporteOutil: exporteOutil, fermerDossier: fermerDossier, oublieEntree: oublieEntree, noteRechargement: noteRechargement, TRACE_ENREGISTRER: TRACE_ENREGISTRER, TRACE_OUVRIR: TRACE_OUVRIR };
})();
