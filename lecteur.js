/* Le Fil d’Ariane — lecture d'une carte grise déposée (PDF, scan ou photo) pour préremplir un outil.

   Tout se passe dans le navigateur : le fichier n'est envoyé nulle part.
   - PDF qui contient du texte : texte lu avec pdf.js (vendor/pdfjs).
   - PDF scanné ou photo : reconnaissance de caractères avec Tesseract en WebAssembly
     (vendor/tesseract), en français.
   Les bibliothèques sont des fichiers du site, chargés au premier dépôt seulement
   (environ 1,7 Mo pour pdf.js, 5 Mo de plus pour la reconnaissance de caractères), puis
   gardés en cache par le service worker pour le hors-ligne.

   Usage (page mini-scanner.html) :
     MiniLecteur.lireDocument(fichier, function (etat) { … }).then(function (doc) {
       var cg = MiniLecteur.carteGrise(doc);
     });
   doc.texte : tout le texte ; doc.lignes : ses lignes ; doc.ocr : true si lu par OCR ;
   doc.positions : pour chaque ligne d'un PDF à texte, ses morceaux { x, fin, t, y, h } en points
     (y : ligne de base comptée depuis le bas, h : corps du texte ; null si lue par OCR) ;
   doc.pages : pour chaque ligne, le numéro de sa page dans le document ;
   doc.formats : par numéro de page à texte, { cadre: [x0, y0, x1, y1], rotation } (depuis 1.150.0). */
window.MiniLecteur = (function () {
  "use strict";
  var M = window.MiniOutils, $ = M.$;
  // Racine du site : lecteur.js y est rangé.
  var RACINE = new URL(".", (document.currentScript && document.currentScript.src) || location.href).href;
  // Un PDF qui contient du texte est lu en entier : pdf.js en lit des dizaines de pages en
  // une ou deux secondes. PAGES_MAX n'est qu'un garde-fou contre un dépôt par erreur.
  // Une page scannée prend plusieurs secondes de reconnaissance de caractères : au plus
  // PAGES_OCR_MAX pages scannées sont reconnues, et la lecture s'arrête plus tôt quand
  // les données cherchées sont trouvées (option « assez » de lireDocument).
  var PAGES_MAX = 100;
  var PAGES_OCR_MAX = 10;
  var ARRET = { arret: true };   // rejet interne quand l'utilisateur arrête la lecture

  // ---------- Chargement des bibliothèques ----------
  var pdfjs = null, ocr = null, suivi = null;
  function chargePdf() {
    if (!pdfjs) {
      pdfjs = import(RACINE + "vendor/pdfjs/pdf.min.js").then(function (m) {
        m.GlobalWorkerOptions.workerSrc = RACINE + "vendor/pdfjs/pdf.worker.min.js";
        return m;
      });
      pdfjs.catch(function () { pdfjs = null; });
    }
    return pdfjs;
  }
  function chargeScript(src) {
    return new Promise(function (ok, ko) {
      var s = document.createElement("script");
      s.src = src;
      s.onload = ok;
      s.onerror = function () { ko(new Error("Chargement impossible : " + src)); };
      document.head.appendChild(s);
    });
  }
  function chargeOcr() {
    if (!ocr) {
      ocr = (window.Tesseract ? Promise.resolve() : chargeScript(RACINE + "vendor/tesseract/tesseract.min.js")).then(function () {
        // Chemins complets : sans eux, Tesseract irait chercher ses fichiers sur un CDN.
        return window.Tesseract.createWorker("fra", 1, {
          workerPath: RACINE + "vendor/tesseract/worker.min.js",
          corePath: RACINE + "vendor/tesseract/core",
          langPath: RACINE + "vendor/tesseract/lang",
          workerBlobURL: false,
          gzip: true,
          logger: function (m) { if (suivi) suivi(m); }
        });
      }).then(function (w) {
        // L'écart entre deux colonnes est gardé : sinon « METZ 57 » et « 120,50 » se lisent « 57 120,50 ».
        return w.setParameters({ preserve_interword_spaces: "1" }).then(function () { return w; });
      });
      ocr.catch(function () { ocr = null; });
    }
    return ocr;
  }

  // ---------- Lecture ----------
  // Texte d'une page de PDF, remis en lignes : les morceaux de même hauteur forment une
  // ligne, de gauche à droite ; un grand écart entre deux morceaux devient deux espaces.
  function lignesPage(contenu) {
    var morceaux = contenu.items.filter(function (it) { return it.str && it.str.trim(); }).map(function (it) {
      return { x: it.transform[4], y: it.transform[5], l: it.width || 0, h: Math.abs(it.transform[3]) || 10, t: it.str };
    });
    morceaux.sort(function (a, b) { return b.y - a.y || a.x - b.x; });
    // Texte écrit deux fois au même endroit (gras simulé de certaines impressions depuis le
    // navigateur) : le doublon est ignoré, sinon « A1 » serait lu « AA11 ».
    morceaux = morceaux.filter(function (m, i) {
      for (var j = i - 1; j >= 0 && morceaux[j].y - m.y < 1.5; j--) {
        if (morceaux[j].t === m.t && Math.abs(morceaux[j].x - m.x) < 1.5) return false;
      }
      return true;
    });
    var lignes = [];
    morceaux.forEach(function (m) {
      var l = lignes[lignes.length - 1];
      if (l && Math.abs(l.y - m.y) <= Math.max(2, m.h * 0.45)) l.m.push(m);
      else lignes.push({ y: m.y, m: [m] });
    });
    // Positions des morceaux de chaque ligne (x de début et de fin, en points), gardées à côté du
    // texte (lignes.positions) : un tableau à colonnes vides se lit par la position (depuis 1.131.0).
    var positions = [];
    var texte = lignes.map(function (l) {
      l.m.sort(function (a, b) { return a.x - b.x; });
      positions.push(l.m.map(function (m) { return { x: m.x, fin: m.x + m.l, t: m.t, y: m.y, h: m.h }; }));
      var txt = "", fin = null;
      l.m.forEach(function (m) {
        // Gras simulé en écrivant le texte deux fois, décalé d'une fraction de point :
        // pdf.js rend des morceaux qui se chevauchent (« A », « A - », « - M »…). Les
        // caractères du début du morceau déjà écrits à la fin du précédent sont retirés.
        if (fin !== null && fin - m.x > m.h * 0.2) {
          // Nombre de caractères repris, estimé d'après la largeur moyenne ; une lettre
          // étroite (« I », apostrophe) fausse l'estimation d'un caractère.
          var e = Math.round((fin - m.x) / (m.l / m.t.length));
          var k = [e, e + 1, e - 1].filter(function (n) {
            return n > 0 && n <= m.t.length && txt.slice(-n) === m.t.slice(0, n);
          })[0];
          if (k) {
            txt += m.t.slice(k);
            fin = m.x + m.l;
            return;
          }
        }
        if (fin !== null) {
          var ecart = m.x - fin;
          if (ecart > m.h * 1.5) txt += "  ";
          else if (ecart > m.h * 0.15 && !/\s$/.test(txt) && !/^\s/.test(m.t)) txt += " ";
        }
        txt += m.t;
        fin = m.x + m.l;
      });
      return txt.replace(/\s+$/, "");
    });
    texte.positions = positions;
    return texte;
  }

  // Texte qui compte pour dire qu'une page « contient du texte » : sans l'en-tête et le
  // pied de page qu'ajoute un navigateur à l'impression (titre et adresse de la page,
  // « 1 sur 2  21/02/2025, 10:54 »). Une page imprimée depuis le navigateur dont le contenu
  // est dessiné (et non écrit) n'a que ce texte-là : elle est lue comme un scan.
  function texteUtile(lignes) {
    return lignes.filter(function (l) {
      return !/https?:\/\/\S+/.test(l) && !/^\s*\d+ sur \d+\s+\d{1,2}\/\d{1,2}\/\d{2,4},? \d{1,2}:\d{2}\s*$/.test(l);
    }).join("").replace(/\s/g, "");
  }

  function etat(z, texte) { if (z) z(texte); }

  // Lecture d'un PDF, page après page. ctl : { arrete, signal } pour l'arrêt demandé par
  // l'utilisateur ; assez(lignes) : true quand les données cherchées sont trouvées.
  function lirePdf(fichier, z, ctl, assez, ocrMax, effacerCadres, pagesMax) {
    etat(z, "Ouverture du PDF…");
    return Promise.all([chargePdf(), fichier.arrayBuffer()]).then(function (r) {
      var lib = r[0];
      // isEvalSupported à false : aucun code tiré du document n'est exécuté.
      return lib.getDocument({ data: new Uint8Array(r[1]), isEvalSupported: false, disableFontFace: true }).promise;
    }).then(function (pdf) {
      var n = Math.min(pdf.numPages, pagesMax || PAGES_MAX);
      var lu = { pages: [], total: pdf.numPages, reste: pdf.numPages - n, scannees: 0, scanneesNonLues: 0, suffisant: false, arretPage: 0 };
      var toutes = function () { return lu.pages.reduce(function (t, pg) { return t.concat(pg.lignes); }, []); };
      function page(k) {
        if (k > n) return Promise.resolve();
        if (ctl.arrete) { lu.arretPage = k; return Promise.resolve(); }
        lu.enCours = k;
        etat(z, "Lecture de la page " + k + " sur " + n + "…");
        return pdf.getPage(k).then(function (pg) {
          return pg.getTextContent().then(function (c) {
            var lignes = lignesPage(c);
            // Format de la page (cadre et rotation) : sert à situer une ligne sur la page (depuis 1.150.0).
            if (texteUtile(lignes).length >= 30) { lu.pages.push({ lignes: lignes, positions: lignes.positions, ocr: false, numero: k, format: { cadre: pg.view.slice(), rotation: pg.rotate || 0 } }); return; }
            // Page sans texte : c'est un scan, la reconnaissance de caractères prend le
            // relais, sauf si les données sont déjà trouvées ou le plafond atteint.
            if (lu.suffisant || lu.scannees >= ocrMax) { lu.scanneesNonLues++; return; }
            lu.scannees++;
            // 3 : environ 215 points par pouce. Plus grand, des chiffres droits et nets se lisent mal (« 871 » lu « 8/71 »).
            var vue = pg.getViewport({ scale: effacerCadres ? 3 : 2.5 });
            var toile = document.createElement("canvas");
            toile.width = Math.ceil(vue.width); toile.height = Math.ceil(vue.height);
            return pg.render({ canvasContext: toile.getContext("2d"), viewport: vue }).promise.then(function () {
              if (effacerCadres) prepareImage(toile);
              return reconnait(toile, z, ctl, "Page " + k + " sur " + n + " (page scannée " + lu.scannees + " sur " + ocrMax + " au plus)");
            }).then(function (reconnues) {
              lu.pages.push({ lignes: reconnues, ocr: true, numero: k });
              if (assez && assez(toutes())) lu.suffisant = true;
            });
          });
        }).then(function () { return page(k + 1); });
      }
      return page(1).catch(function (e) {
        if (e !== ARRET) throw e;
        lu.arretPage = lu.arretPage || lu.enCours;
      }).then(function () { return lu; });
    });
  }

  // Fond local d'une image en niveaux de gris : les traits et les caractères, plus fins que 2 r + 1 pixels, sont
  // remplacés par ce qui les entoure ; un aplat plus grand (cellule teintée, papier gris) reste tel quel.
  // Fermeture : maximum sur un carré, puis minimum, chacun en lignes puis en colonnes.
  function fondLocal(gris, w, h, r) {
    var passe = function (src, n, pas, m, saut, signe) {   // m suites de n pixels, espacés de « pas » ; signe -1 : minimum
      var res = new Uint8Array(src.length), file = new Int32Array(n);
      for (var j = 0; j < m; j++) {
        var o = j * saut, tete = 0, fin = 0;
        for (var i = 0; i < n + r; i++) {
          if (i < n) {
            var v = src[o + i * pas] * signe;
            while (fin > tete && src[o + file[fin - 1] * pas] * signe <= v) fin--;
            file[fin++] = i;
          }
          if (i >= r) { if (file[tete] < i - 2 * r) tete++; res[o + (i - r) * pas] = src[o + file[tete] * pas]; }
        }
      }
      return res;
    };
    var haut = passe(passe(gris, w, 1, h, w, 1), h, w, w, 1, 1);
    return passe(passe(haut, w, 1, h, w, -1), h, w, w, 1, -1);
  }

  // Points dont le voisinage (carré de 2 r + 1 points de côté) est foncé pour plus de moitié.
  function zonesFoncees(gris, w, h, r) {
    var l = w + 1, somme = new Uint32Array(l * (h + 1)), res = new Uint8Array(w * h), x, y, n;
    for (y = 0; y < h; y++) for (x = 0, n = 0; x < w; x++) {
      if (gris[y * w + x] < 170) n++;
      somme[(y + 1) * l + x + 1] = somme[y * l + x + 1] + n;
    }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var g = Math.max(0, x - r), d = Math.min(w, x + r + 1), a = Math.max(0, y - r), b = Math.min(h, y + r + 1);
      if ((somme[b * l + d] - somme[a * l + d] - somme[b * l + g] + somme[a * l + g]) * 2 > (d - g) * (b - a)) res[y * w + x] = 1;
    }
    return res;
  }

  // Bandes foncées écrites en blanc (titre d'un tableau, ligne de total) : elles sont inversées dans « gris », donc lues
  // comme un texte foncé sur une cellule claire, et marquées 1 dans le masque rendu. Une bande est un rectangle à majorité
  // foncée, plus épais qu'un trait de cadre et long, où il y a plus de lettres blanches que de lettres noires.
  // zones : points des aplats foncés (zonesFoncees, rayon r) ; ceux d'une bande inversée, d'une
  // tache trop petite (croisement de traits épais) et de leur bord en sont retirés.
  function inverseBandes(gris, w, h, zones, r) {
    var reste = zones.slice(), bande = new Uint8Array(w * h), pile = [], x, y, i;
    var moitie = function (debut, pas, n) {   // plus de la moitié des n points est foncée
      for (var k = 0, t = 0; k < n; k++) if (gris[debut + k * pas] < 170) t++;
      return t * 2 > n;
    };
    var retire = function (g, d, a, b) {
      for (y = Math.max(0, a - r); y <= Math.min(h - 1, b + r); y++) zones.fill(0, y * w + Math.max(0, g - r), y * w + Math.min(w, d + r + 1));
    };
    for (var depart = reste.indexOf(1); depart >= 0; depart = reste.indexOf(1, depart + 1)) {
      var g = w, d = 0, a = h, b = 0;   // rectangle : colonnes g à d, lignes a à b
      reste[depart] = 0; pile.push(depart);
      while (pile.length) {
        i = pile.pop(); x = i % w; y = (i - x) / w;
        g = Math.min(g, x); d = Math.max(d, x); a = Math.min(a, y); b = Math.max(b, y);
        [x > 0 && i - 1, x < w - 1 && i + 1, y > 0 && i - w, y < h - 1 && i + w].forEach(function (v) { if (v !== false && reste[v]) { reste[v] = 0; pile.push(v); } });
      }
      // Bords ramenés à ceux de la bande : dernière ligne et dernière colonne à majorité foncée.
      while (a < b && !moitie(a * w + g, 1, d - g + 1)) a++;
      while (a < b && !moitie(b * w + g, 1, d - g + 1)) b--;
      while (g < d && !moitie(a * w + g, w, b - a + 1)) g++;
      while (g < d && !moitie(a * w + d, w, b - a + 1)) d--;
      while (a > 0 && moitie((a - 1) * w + g, 1, d - g + 1)) a--;
      while (b < h - 1 && moitie((b + 1) * w + g, 1, d - g + 1)) b++;
      while (g > 0 && moitie(a * w + g - 1, w, b - a + 1)) g--;
      while (d < w - 1 && moitie(a * w + d + 1, w, b - a + 1)) d++;
      if (d - g < 4 * r || b - a < r) { retire(g, d, a, b); continue; }
      var valeurs = new Uint32Array(256), fonces = 0, taille = (d - g + 1) * (b - a + 1), fond = 0, cumul = 0, blanches = 0, noires = 0;
      for (y = a; y <= b; y++) for (x = g; x <= d; x++) { i = gris[y * w + x]; valeurs[i]++; if (i < 170) fonces++; }
      while ((cumul += valeurs[fond]) * 2 < taille) fond++;
      if (fonces < taille * 0.6) continue;
      for (y = a; y <= b; y++) for (x = g + 1; x <= d; x++) {
        var v = gris[y * w + x], avant = gris[y * w + x - 1];
        if (v > 200 && avant <= 200) blanches++;
        if (v < fond - 60 && avant >= fond - 60) noires++;
      }
      if (blanches <= noires) continue;
      for (y = a; y <= b; y++) for (x = g; x <= d; x++) { i = y * w + x; if (!bande[i]) { bande[i] = 1; gris[i] = 255 - gris[i]; } }
      retire(g, d, a, b);
    }
    return bande;
  }

  // Angle, en degrés, dont un scan est penché (0 si la page est droite, à un dixième de degré près). Les bords hauts des
  // traits et des lettres sont comptés ligne par ligne le long de chaque angle essayé, jusqu'à 4 degrés : au bon angle,
  // ils tombent sur les mêmes lignes et la somme des carrés est la plus forte.
  function penchant(gris, w, h) {
    var xs = [], ys = [], x, y, k;
    for (x = 0; x < w; x += 3) for (y = 2; y < h; y++) if (gris[y * w + x] < 150 && gris[(y - 2) * w + x] >= 150 && gris[(y - 1) * w + x] >= gris[y * w + x]) { xs.push(x - w / 2); ys.push(y); y += 2; }
    var marge = Math.ceil(w * 0.04), force = function (angle) {
      var compte = new Uint32Array(h + 2 * marge), t = Math.tan(angle * Math.PI / 180), total = 0;
      for (k = 0; k < xs.length; k++) compte[Math.round(ys[k] - xs[k] * t) + marge]++;
      for (k = 0; k < compte.length; k++) total += compte[k] * compte[k];
      return total;
    };
    var angle = 0, mieux = force(0);
    [[4, 0.1], [0.1, 0.02]].forEach(function (p) {
      var centre = angle;
      for (var a = centre - p[0]; a <= centre + p[0] + 0.001; a += p[1]) { var f = force(a); if (f > mieux) { mieux = f; angle = a; } }
    });
    return Math.abs(angle) < 0.1 ? 0 : angle;
  }

  // Image à reconnaître : la page penchée est d'abord redressée, car les traits et les bandes d'un tableau ne se
  // repèrent que droits, puis ses cadres sont effacés.
  function prepareImage(toile) {
    var w = toile.width, h = toile.height, cx = toile.getContext("2d"), d = cx.getImageData(0, 0, w, h).data, gris = new Uint8Array(w * h);
    for (var i = 0; i < w * h; i++) gris[i] = Math.round(d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11);
    var angle = penchant(gris, w, h);
    if (angle) {
      var copie = document.createElement("canvas");
      copie.width = w; copie.height = h;
      copie.getContext("2d").drawImage(toile, 0, 0);
      cx.save();
      cx.setTransform(1, 0, 0, 1, 0, 0);
      cx.fillStyle = "#fff"; cx.fillRect(0, 0, w, h);
      cx.translate(w / 2, h / 2); cx.rotate(-angle * Math.PI / 180); cx.translate(-w / 2, -h / 2);
      cx.imageSmoothingQuality = "high";
      cx.drawImage(copie, 0, 0);
      cx.restore();
    }
    effaceCadres(toile);
  }

  // Page rendue avant reconnaissance : les traits des cadres (cases des montants, filets sous
  // les titres) sont effacés. Lus par l'OCR, ils deviennent des « [ », « | » ou « 1 » collés aux
  // chiffres. Trait horizontal : suite de pixels sombres d'au moins 4 % de la largeur (un
  // caractère est bien plus court) ; trait vertical : bord d'un cadre, qui relie deux traits
  // horizontaux effacés ou les bords d'une bande (une lettre posée sur un soulignement n'en touche qu'un), ou un seul
  // si le trait est plus haut qu'une lettre courante. Le bord gris d'un trait ou d'une bande est effacé avec lui. Un pixel est
  // sombre par rapport au fond qui l'entoure : un papier gris ou une cellule teintée n'est pas un trait.
  // Une bande foncée écrite en blanc est d'abord inversée : entre des lettres blanches, le foncé serait pris pour un trait.
  function effaceCadres(toile) {
    var w = toile.width, h = toile.height, cx = toile.getContext("2d");
    var img = cx.getImageData(0, 0, w, h), d = img.data;
    var sombre = new Uint8Array(w * h), efface = new Uint8Array(w * h), x, y, i;
    var gris = new Uint8Array(w * h);
    for (i = 0; i < w * h; i++) gris[i] = Math.round(d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11);
    var r = Math.max(4, Math.round(w * 0.015)), zones = zonesFoncees(gris, w, h, r), bande = inverseBandes(gris, w, h, zones, r), fond = fondLocal(gris, w, h, Math.max(2, Math.round(w * 0.005)));
    for (i = 0; i < w * h; i++) if (bande[i]) d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = gris[i];
    for (i = 0; i < w * h; i++) sombre[i] = gris[i] < fond[i] * 0.92 && (!zones[i]) ? 1 : 0;   // rien à effacer dans un aplat foncé non inversé
    var minH = Math.round(w * 0.04);
    var ligne = function (k) { return sombre[k] && !bande[k]; };   // dans une bande inversée, le cadre noir est déjà devenu blanc
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; ) {
        if (!ligne(y * w + x)) { x++; continue; }
        var debut = x, trou = 0;
        while (x < w && (ligne(y * w + x) || (trou < 2 && x + 1 < w && ligne(y * w + x + 1)))) { trou = ligne(y * w + x) ? 0 : trou + 1; x++; }
        if (x - debut >= minH) for (var k = debut; k < x; k++) efface[y * w + k] = 1;
      }
    }
    // Trait en escalier (scan en noir et blanc redressé) : suivi d'une rangée à la voisine ; exigé deux fois plus long, un mot n'y suffit pas.
    var voisin = function (k, pas) { return ligne(k) || ligne(k - pas) || ligne(k + pas); };
    for (y = 1; y < h - 1; y++) {
      for (x = 0; x < w; ) {
        for (debut = x; x < w && voisin(y * w + x, w); x++);
        if (x - debut >= 2 * minH) for (k = debut; k < x; k++) for (i = y * w + k - w; i <= y * w + k + w; i += w) if (ligne(i)) efface[i] = 1;
        x++;
      }
    }
    var touche = function (xx, yy) {
      for (var dy = -3; dy <= 3; dy++) for (var dx = -2; dx <= 2; dx++) {
        var a = xx + dx, b = yy + dy;
        if (a >= 0 && a < w && b >= 0 && b < h && (efface[b * w + a] === 1 || bande[b * w + a] !== bande[yy * w + xx])) return true;
      }
      return false;
    };
    var minV = Math.round(h * 0.008), long = Math.round(w * 0.03);
    for (x = 0; x < w; x++) {
      for (y = 0; y < h; ) {
        if (!sombre[y * w + x]) { y++; continue; }
        var haut = y;
        while (y < h && sombre[y * w + x]) y++;
        if (y - haut < minV) continue;
        var bouts = touche(x, haut) + touche(x, y - 1);
        if (bouts === 2 || (bouts === 1 && y - haut >= long)) for (var j = haut; j < y; j++) efface[j * w + x] = 2;
      }
    }
    for (x = 1; x < w - 1; x++) {
      for (y = 0; y < h; y++) {
        for (haut = y; y < h && voisin(y * w + x, 1); y++);
        if (y - haut >= long && touche(x, haut) && touche(x, y - 1)) for (j = haut; j < y; j++) for (i = j * w + x - 1; i <= j * w + x + 1; i++) if (ligne(i) && !efface[i]) efface[i] = 2;
      }
    }
    // Bord gris des traits (un point de chaque côté) et des bandes (deux points) : laissé, il se lit comme un trait fin.
    // Un point foncé voisin d'un trait est de l'encre : il reste.
    var bord = new Uint8Array(w * h);
    for (y = 2; y < h - 2; y++) for (x = 2; x < w - 2; x++) {
      i = y * w + x;
      if (efface[i]) [i - 1, i + 1, i - w, i + w].forEach(function (v) { if (gris[v] > fond[v] * 0.5) bord[v] = 1; });
      if (bande[i] !== bande[i + 1]) bord[i - 1] = bord[i] = bord[i + 1] = bord[i + 2] = 1;
      if (bande[i] !== bande[i + w]) bord[i - w] = bord[i] = bord[i + w] = bord[i + 2 * w] = 1;
    }
    // Le papier est ramené au blanc : une ombre qui varie dans la page fausse la reconnaissance. Un aplat foncé
    // qui n'a pas été inversé reste tel quel.
    for (i = 0; i < w * h; i++) {
      var f = zones[i] || (fond[i] < 150 && !bande[i]) ? 1 : 255 / fond[i];
      for (var c = i * 4; c < i * 4 + 3; c++) d[c] = efface[i] || bord[i] ? fond[i] * f : d[c] * f;
    }
    cx.putImageData(img, 0, 0);
  }

  // Image déposée (photo, capture) dont les cadres sont à effacer : dessinée à la taille d'une page de PDF scanné
  // (1 785 points de large, agrandissement limité à 4), car un trait trop fin se confond avec les chiffres.
  // Une image que le navigateur ne sait pas dessiner est rendue telle quelle.
  function imageSansCadres(fichier) {
    return createImageBitmap(fichier).then(function (im) {
      var k = Math.min(4, Math.max(1, 1785 / im.width)), toile = document.createElement("canvas");
      toile.width = Math.round(im.width * k); toile.height = Math.round(im.height * k);
      var cx = toile.getContext("2d");
      cx.fillStyle = "#fff"; cx.fillRect(0, 0, toile.width, toile.height);
      cx.imageSmoothingQuality = "high";
      cx.drawImage(im, 0, 0, toile.width, toile.height);
      prepareImage(toile);
      return toile;
    }).catch(function () { return fichier; });
  }

  // Lignes d'un texte reconnu, écrites comme celles d'un PDF à texte (lignesPage) : deux espaces entre deux colonnes, aucune au début.
  // Des taches lues comme du texte sont retirées : « … » ou « — » entre une date et un numéro de pièce d'au moins dix chiffres
  // (la ligne d'un relevé de factor ne serait plus reconnue), et le point qui suit un montant entier en fin de ligne (« 132 352. », « 6 875 . »).
  // Les codes de ligne « 9B » (devant « Taux réduit 10 % ») et « A1 » de la CA3 sont rétablis quand ils sont lus « 9oB » ou « Al ».
  // Un signe de ponctuation isolé en début de ligne (« , 5 août 2026 ») est une tache : l'échéance serait perdue.
  // Un « _ » isolé entre un code de ligne de deux caractères et son libellé (« 20 _ Autres biens et services ») est un tiret mal lu.
  // Ailleurs ces signes ont un sens : tiret du calendrier Urssaf (zéro), points de conduite de la CA3.
  function lignesOcr(texte) {
    return texte.split(/\r?\n/).map(function (l) {
      return l.trim().replace(/\s{2,}/g, "  ")
        .replace(/^[,.;:'‘’“”"]\s+/, "")
        .replace(/^(?:9oB|o9B|oB)(?=[\s—|]+Taux réduit 10)/, "9B").replace(/^A[Il](?=\s{2}|\s+[—|])/, "A1")
        .replace(/^(\d[A-Z\d]|[A-Z]\d)\s+_\s+/, "$1 ")
        .replace(/(\d{2}[\/.]\d{2}[\/.]\d{2})\s*[…–—][…–—\s]*(?=\d{10,13}\s)/, "$1  ")
        .replace(/(\s{2}\d{1,3}(?:\s\d{3})+)\s?\.$/, "$1");
    }).filter(Boolean);
  }
  // Reconnaissance de caractères d'une image ou d'une page rendue. Un arrêt demandé pendant
  // la reconnaissance l'interrompt aussitôt : le moteur est arrêté, puis rechargé au besoin.
  function reconnait(image, z, ctl, quoi) {
    etat(z, ocr ? (quoi ? quoi + " — r" : "R") + "econnaissance du texte…" :
                  (quoi ? quoi + " — p" : "P") + "réparation de la reconnaissance de caractères (5 Mo au premier usage)…");
    suivi = function (m) {
      if (m.status === "recognizing text") etat(z, (quoi ? quoi + " — r" : "R") + "econnaissance du texte : " + Math.round(m.progress * 100) + " %");
      else if (/loading/.test(m.status)) etat(z, "Chargement de la reconnaissance de caractères : " + Math.round((m.progress || 0) * 100) + " %");
    };
    var travail = chargeOcr().then(function (w) {
      if (ctl.arrete) throw ARRET;   // arrêt demandé pendant le chargement : le moteur est déjà en cours d'arrêt
      return w.recognize(image);
    });
    var fini = false;
    var arret = ctl.signal.then(function () {
      if (fini) return;   // page déjà lue : le moteur sert peut-être à une autre lecture
      var moteur = ocr;
      ocr = null;
      if (moteur) moteur.then(function (w) { w.terminate(); }, function () {});
      throw ARRET;
    });
    arret.catch(function () {});   // un arrêt demandé après la fin de cette page n'est pas une erreur
    return Promise.race([travail, arret]).then(function (r) {
      suivi = null; fini = true;
      return lignesOcr(r.data.text);
    }, function (e) { suivi = null; fini = true; throw e; });
  }

  function lire(fichier, z, ctl, assez, ocrMax, effacerCadres, pagesMax) {
    var pdf = fichier.type === "application/pdf" || /\.pdf$/i.test(fichier.name);
    if (pdf) return lirePdf(fichier, z, ctl, assez, ocrMax || PAGES_OCR_MAX, effacerCadres, pagesMax);
    if (/^image\//.test(fichier.type)) {
      return (effacerCadres ? imageSansCadres(fichier) : Promise.resolve(fichier)).then(function (image) {
        return reconnait(image, z, ctl, "");
      }).then(function (lignes) {
        return { pages: [{ lignes: lignes, ocr: true }], total: 1, reste: 0, scannees: 1, scanneesNonLues: 0, suffisant: false, arretPage: 0 };
      }, function (e) { throw e === ARRET ? new Error("Lecture arrêtée.") : e; });
    }
    return Promise.reject(new Error("Format non pris en charge : déposez un PDF ou une image (JPEG, PNG)."));
  }

  // ---------- Aides pour les extracteurs ----------
  // Minuscules sans accents, pour comparer des mots.
  function simple(s) { return String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  var MOIS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
  // Toutes les dates d'un texte, dans l'ordre : 15/03/2026, 15.03.2026, 15-03-26, 1er mars 2026,
  // 2026-03-15. La lecture ne commence jamais au milieu d'un nombre.
  function dates(txt) {
    var res = [], s = simple(txt), r = /(^|\D)(?:(\d{4})-(\d{2})-(\d{2})(?!\d)|(\d{1,2})(?:er)?\s*([\/.\-])\s*(\d{1,2})\s*\6\s*(\d{4}|\d{2})\b|(\d{1,2})(?:er)?\s+(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)\s+(\d{4}))/g, m;
    while ((m = r.exec(s))) {
      var d = m[2] ? { j: +m[4], m: +m[3], a: +m[2] } : m[5] ? { j: +m[5], m: +m[7], a: +m[8] }
        : { j: +m[9], m: MOIS.indexOf(m[10]) + 1, a: +m[11] };
      if (d.a < 100) d.a += d.a > 60 ? 1900 : 2000;
      if (M.lireDate(M.dateFr(d))) res.push({ d: d, index: m.index + m[1].length, texte: m[0].slice(m[1].length) });
    }
    return res;
  }
  function premiereDate(txt) { var d = dates(txt); return d.length ? d[0].d : null; }
  function iso(d) { return d.a + "-" + M.deux(d.m) + "-" + M.deux(d.j); }
  function jour(d) { return Math.round(Date.UTC(d.a, d.m - 1, d.j) / 86400000); }
  function extrait(ligne) { ligne = String(ligne).replace(/\s+/g, " ").trim(); return ligne.length > 90 ? ligne.slice(0, 87) + "…" : ligne; }

  // Pages laissées de côté par un plafond (pagesMax, pagesOcrMax) : sans ce message, leurs montants manqueraient
  // sans que rien ne le dise. Rien si la page a trouvé ce qu'elle cherche (« assez ») ou si l'utilisateur a arrêté.
  function signalePages(doc) {
    var n = doc.reste + doc.scanneesNonLues;
    if (!n || doc.suffisant || doc.arretPage || !M.notifie) return;
    doc.pagesSignalees = true;
    M.notifie("« " + doc.nom + " » : " + n + (n > 1 ? " pages non lues" : " page non lue") + " sur " + doc.total + " (document trop long). Vérifiez ce qui manque, ou déposez un fichier limité aux pages utiles.", { erreur: true, duree: 30000 });
  }

  // Lit un fichier. o : { etat: fonction qui reçoit l'avancement à afficher,
  //                        assez: fonction(doc partiel) -> true quand les données cherchées
  //                               sont trouvées : les pages scannées suivantes sont sautées,
  //                        pagesOcrMax: plafond de pages scannées reconnues, PAGES_OCR_MAX par défaut,
  //                        effacerCadres: true pour effacer les traits des cadres d'un PDF scanné ou d'une image avant l'OCR,
  //                        pagesMax: plafond de pages lues, PAGES_MAX par défaut,
  //                        signale: false si la page signale elle-même les pages non lues (message par défaut sinon) }.
  // Rend une promesse de { nom, lignes, texte, ocr, total, reste, scannees, scanneesNonLues,
  // suffisant, arretPage } ; la promesse porte arreter(), qui interrompt la lecture et garde
  // les pages déjà lues (arretPage : première page non lue).
  function lireDocument(fichier, o) {
    if (typeof o === "function") o = { etat: o };
    o = o || {};
    var ctl = { arrete: false };
    ctl.signal = new Promise(function (r) { ctl.declenche = r; });
    var assez = o.assez && function (lignes) { return o.assez({ lignes: lignes, texte: lignes.join("\n") }); };
    var p = lire(fichier, o.etat, ctl, assez, o.pagesOcrMax, o.effacerCadres, o.pagesMax).then(function (lu) {
      var lignes = [], positions = [], pages = [], formats = {}, ocr = false;
      lu.pages.forEach(function (pg) {
        lignes = lignes.concat(pg.lignes); ocr = ocr || pg.ocr;
        if (pg.format) formats[pg.numero] = pg.format;
        pages = pages.concat(pg.lignes.map(function () { return pg.numero || 1; }));
        positions = positions.concat(pg.positions || pg.lignes.map(function () { return null; }));
      });
      var doc = { nom: fichier.name, lignes: lignes, positions: positions, pages: pages, formats: formats, texte: lignes.join("\n"), ocr: ocr, total: lu.total, reste: lu.reste,
                  scannees: lu.scannees, scanneesNonLues: lu.scanneesNonLues, suffisant: lu.suffisant, arretPage: lu.arretPage };
      if (!doc.texte.replace(/\s/g, "")) throw new Error(lu.arretPage ? "Lecture arrêtée avant qu'un texte soit lu." : "Aucun texte lisible dans ce document.");
      if (o.signale !== false) signalePages(doc);
      return doc;
    });
    p.arreter = function () { if (!ctl.arrete) { ctl.arrete = true; ctl.declenche(); } };
    return p;
  }

  // ---------- Documents reconnus ----------
  // carteGrise(doc) rend les rubriques lues, chacune avec la ligne où elle a été trouvée
  // (pour l'afficher à côté de la valeur). La page choisit ensuite quels champs remplir.

  // Rubrique d'une carte grise (« V.7 », « D.1 », « B ») suivie de sa valeur. Les codes
  // sont tolérants aux erreurs courantes de la reconnaissance de caractères : point lu
  // comme virgule ou omis, parenthèse ou deux-points après le code.
  function rubrique(lignes, code, motif) {
    // La lettre I est souvent lue « | » ou « l » ; une rubrique à sous-numéro peut être
    // collée à sa valeur (« P3ES »).
    var p = code.split("."), lettre = p[0] === "I" ? "[I|l]" : p[0];
    var re = new RegExp("(?:^|[\\s(|\\[])" + lettre + (p[1] ? "\\s?[.,:·]?\\s?" + p[1] : "") + "\\s?[).:|\\]]*" + (p[1] ? "\\s*" : "\\s+") + motif);
    for (var i = 0; i < lignes.length; i++) {
      var m = re.exec(lignes[i]);
      if (m) return { valeur: m[1].trim(), ligne: lignes[i] };
    }
    return null;
  }
  var FIN_RUBRIQUE = "(?=\\s{2,}|\\s+[A-Z]\\s?[.,]\\s?\\d|$)";
  var ENERGIES = { ES: "essence", GO: "gazole", EL: "électrique", EE: "hybride rechargeable essence", EH: "hybride non rechargeable essence",
                   GE: "hybride rechargeable gazole", GH: "hybride non rechargeable gazole", GL: "hybride gazole", GP: "GPL", GN: "gaz naturel", H2: "hydrogène", FE: "superéthanol E85" };

  var MOTIF_IMMAT = "([A-Z]{2}\\s?-?\\s?\\d{3}\\s?-?\\s?[A-Z]{2})\\b";
  var MOTIF_JOUR = "(\\d{2}\\s?[\\/.\\-]\\s?\\d{2}\\s?[\\/.\\-]\\s?\\d{4})";
  // Rubrique A d'une ligne : { cle, texte, ligne, sure }. Ancien format (1234 AB 57) et format actuel mal lu
  // (GB-4S6-CD, chiffre pris pour une lettre) : seulement en début de ligne, pour ne pas lire une adresse.
  // « cle » rétablit les caractères confondus : le coupon mal lu reste avec sa carte. sure = false : à ne pas reporter.
  var CHIFFRES = { O: "0", Q: "0", D: "0", I: "1", L: "1", Z: "2", A: "4", S: "5", G: "6", T: "7", B: "8" };
  var LETTRES = { 0: "D", 1: "L", 2: "Z", 4: "A", 5: "S", 6: "G", 7: "T", 8: "B" };
  var VOIES = /^(AV|AVE|BD|BLD|RUE|RTE|ALL|CH|CHE|CRS|PL|IMP|SQ|QU|QUA|PAS|FG|LOT|RES|ZA|ZI|ZAC)$/;
  function rubriqueA(ligne) {
    var a = rubrique([ligne], "A", MOTIF_IMMAT), m, c;
    if (a) { c = a.valeur.replace(/[\s-]/g, ""); c = c.slice(0, 2) + "-" + c.slice(2, 5) + "-" + c.slice(5); return { cle: c, texte: c, ligne: ligne, sure: true }; }
    m = /^\W*A\s?[).:|\]]*\s+(\d{1,4})\s?-?\s?([A-Z]{2,3})\s?-?\s?(\d{2,3}|2[AB])\b/.exec(ligne);
    // « A 4 AV 11 NOVEMBRE » : une voie, un nombre puis un mot, c'est une adresse (sauf quatre chiffres : « 1234 PL 67 RENAULT »).
    if (m && m[1].length < 4 && VOIES.test(m[2]) && /^\s+[A-Za-zÀ-ÿ]{2}/.test(ligne.slice(m.index + m[0].length))) return null;
    if (m) { c = m[1] + " " + m[2] + " " + m[3]; return { cle: c, texte: c, ligne: ligne, sure: true, ancien: true }; }
    m = /^\W*A\s?[).:|\]]*\s+([A-Z0124-8]{2})\s?-?\s?([\dOQDILZASGTB]{3})\s?-?\s?([A-Z0124-8]{2})\b/.exec(ligne);
    if (!m || !/[A-Z]/.test(m[1] + m[3]) || !/\d/.test(m[2])) return null;
    var lettres = function (t) { return t.replace(/\d/g, function (x) { return LETTRES[x]; }); };
    c = lettres(m[1]) + "-" + m[2].replace(/[A-Z]/g, function (x) { return CHIFFRES[x]; }) + "-" + lettres(m[3]);
    return { cle: c, texte: m[1] + "-" + m[2] + "-" + m[3] + " (lecture incertaine)", ligne: ligne, sure: false };
  }
  // Rubriques propres au véhicule, sous une forme comparable (caractères confondus rétablis) : elles séparent deux
  // cartes grises quand les rubriques A et B ne suffisent pas. E : 17 caractères exactement, sinon mal lue.
  var PROPRES = [["E", "([A-Z0-9]{17})\\b"], ["D.1", "([A-Z][A-Z0-9' \\-]{1,24}?)" + FIN_RUBRIQUE], ["D.3", "([A-Za-z0-9][A-Za-z0-9' .+\\-]{0,29}?)" + FIN_RUBRIQUE],
                 ["P.3", "([A-Z][A-Z0-9])\\b"], ["P.6", "(\\d{1,2})\\b"], ["V.7", "(\\d{1,3})\\b"]];
  function comparable(v) { return v.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/[A-Z]/g, function (x) { return CHIFFRES[x] || x; }); }
  function chassis(lignes) {
    var e = rubrique(lignes, "E", PROPRES[0][1]);
    return e && /\d{3}/.test(e.valeur) ? comparable(e.valeur) : "";
  }
  function propres(lignes) {
    var r = { n: 0, v: {} };
    PROPRES.forEach(function (x) {
      var l = x[0] === "E" ? null : rubrique(lignes, x[0], x[1]), v = x[0] === "E" ? chassis(lignes) : l ? comparable(l.valeur) : "";
      if (v) { r.v[x[0]] = v; r.n++; }
    });
    return r;
  }
  // Page d'un autre véhicule : les deux côtés portent au moins deux de ces rubriques, dont une de valeur différente,
  // sans répéter le numéro de série (E).
  function autreVehicule(avant, page) {
    var a = propres(avant), b = propres(page);
    if (a.n < 2 || b.n < 2 || (a.v.E && a.v.E === b.v.E)) return false;
    return Object.keys(b.v).some(function (k) { return a.v[k] && a.v[k] !== b.v[k]; });
  }
  // Document de plusieurs cartes grises : seules les lignes de la première sont lues. Une autre carte commence à
  // une rubrique A, ou à une rubrique B (rubrique A illisible), répétée avec une autre valeur, ou au début de sa
  // page. À défaut, à une rubrique E répétée avec une autre valeur, ou à une page d'un autre véhicule. Le coupon détachable répète la même immatriculation : il reste avec sa carte.
  // Rend { lignes, autres: [ce qui désigne chacune des autres cartes] }.
  function premiereCarte(doc) {
    var L = doc.lignes, P = doc.pages, fin = L.length, autres = [], cles = [];
    var carte = { debut: -1 }, cartes = [carte];
    // Lignes qui suivent la ligne i, jusqu'à la fin de sa page ou à une rubrique A autre que « cle ».
    var suite = function (i, cle) {
      var n = i + 1;
      for (; n < L.length && (!P || P[n] === P[i]); n++) { var x = rubriqueA(L[n]); if (x && x.cle !== cle) break; }
      return L.slice(i + 1, n);
    };
    // Même numéro de série (E) : même véhicule, même si la rubrique A ou B est lue autrement (seconde copie, coupon).
    var memeSerie = function (i, cle) { return !!carte.e && chassis(suite(i, cle)) === carte.e; };
    // Date B lue juste après l'immatriculation de la carte en cours, répétée : même véhicule.
    var memeImmat = function (i) {
      for (var n = i; carte.a && n > carte.iA && (!P || P[n] === P[i]); n--) {
        var x = rubriqueA(L[n]);
        if (x) return x.cle === carte.a.cle;
        if (n < i && propres([L[n]]).n) return false;
      }
      return false;
    };
    // « A 5 RN 83 » a la forme d'une ancienne immatriculation mais peut être une adresse : si la page a déjà sa rubrique A,
    // elle n'ouvre une autre carte que si une rubrique qui la suit contredit la carte en cours.
    var adresse = function (i, a) {
      if (!a.ancien || (P && P[carte.vuA || carte.iA] !== P[i])) return false;
      var apres = suite(i, a.cle), b = rubrique(apres, "B", MOTIF_JOUR), jour = b && premiereDate(b.valeur);
      if (jour && M.dateFr(jour) !== carte.b) return false;
      var v = propres(L.slice(Math.max(carte.debut, 0), i)).v, w = propres(apres).v;
      return !Object.keys(w).some(function (k) { return v[k] && v[k] !== w[k]; });
    };
    var ouvre = function (debut) { carte = { debut: debut }; cartes.push(carte); };
    L.forEach(function (l, i) {
      var a = rubriqueA(l), b = rubrique([l], "B", MOTIF_JOUR), jour = b && premiereDate(b.valeur), e = chassis([l]);
      if (P && i && P[i] !== P[i - 1]) {
        var page = L.filter(function (x, n) { return P[n] === P[i]; }), aPage = page.map(rubriqueA).filter(Boolean)[0];
        if (!(carte.a && aPage && aPage.cle === carte.a.cle) && autreVehicule(L.slice(Math.max(carte.debut, 0), i), page)) ouvre(i);
      }
      if (e && carte.e && carte.e !== e && !(carte.vuA > carte.iE)) {
        // Sur la même page : la marque ou le modèle répétés, et les rubriques A et B lues depuis, sont ceux de l'autre véhicule.
        var de = carte, debut = i;
        for (var n = i - 1; n > de.iE; n--) if (rubrique([L[n]], "D.1", PROPRES[1][1]) || rubrique([L[n]], "D.3", PROPRES[2][1]) || n === de.iA || n === de.iB) debut = n;
        ouvre(debut);
        if (de.iA > de.iE) { carte.a = de.a; carte.iA = de.iA; de.a = null; }
        if (de.iB > de.iE) { carte.b = de.b; carte.iB = de.iB; de.b = ""; }
      }
      if (e && (!carte.e || carte.e === e)) { carte.e = e; carte.iE = i; }   // dernière répétition (coupon)
      if (a) {
        var autre = carte.a && carte.a.cle !== a.cle, voie = autre && adresse(i, a);
        if (autre && !voie && !memeSerie(i, a.cle)) ouvre(i);
        if (!carte.a) { carte.a = a; carte.iA = i; } else if (!voie) carte.vuA = i;
      }
      if (!jour) return;
      jour = M.dateFr(jour);
      if (carte.b && carte.b !== jour && !memeImmat(i) && !memeSerie(i, carte.a && carte.a.cle)) {
        // Rubrique A lue après la rubrique B de la carte en cours, sur la page de la nouvelle date : elle ouvre l'autre carte.
        if (carte.iA > carte.iB && (!P || P[carte.iA] === P[i])) { var sien = carte.a, iA = carte.iA; carte.a = null; ouvre(iA); carte.a = sien; carte.iA = iA; }
        else ouvre(i);
      }
      if (!carte.b) { carte.b = jour; carte.iB = i; }
    });
    if (cartes.length > 1) {
      var un = cartes[0], page = P && P[un.a ? un.iA : un.b ? un.iB : un.e ? un.iE : 0];
      fin = cartes[1].debut;
      if (P && P[fin] !== page) { var p = P[fin]; while (P[fin - 1] === p) fin--; }
      cartes.forEach(function (c, n) {
        var siennes = L.slice(Math.max(c.debut, 0), n + 1 < cartes.length ? cartes[n + 1].debut : L.length);
        var nom = [["D.1", 1], ["D.3", 2]].map(function (x) { var y = rubrique(siennes, x[0], PROPRES[x[1]][1]); return y ? y.valeur : ""; }).filter(Boolean).join(" ") || "autre véhicule";
        var cle = c.a ? c.a.cle : c.b || c.e || nom;
        if (n && cles.indexOf(cle) === -1) autres.push(c.a ? c.a.texte : c.b && c.b !== un.b ? "véhicule immatriculé pour la première fois le " + c.b : nom + (P ? " (page " + P[c.debut] + ")" : ""));
        cles.push(cle);
      });
    }
    return { lignes: L.slice(0, fin), autres: autres };
  }

  // r.autres : immatriculations (à défaut, dates B) des autres cartes grises du document, non lues.
  function carteGrise(doc) {
    var carte = premiereCarte(doc), L = carte.lignes, r = { autres: carte.autres };
    var a = null;
    L.some(function (l) { var x = rubriqueA(l); if (x && x.sure) a = { valeur: x.texte, ligne: l }; return a; });
    if (!a) {
      // Cherchée dans la première carte seulement, jamais dans la suivante.
      var g = /\b([A-HJ-NP-TV-Z]{2})[ -]?(\d{3})[ -]?([A-HJ-NP-TV-Z]{2})\b/.exec(L.join("\n"));
      if (g) a = { valeur: g[1] + "-" + g[2] + "-" + g[3], ligne: L.filter(function (l) { return l.indexOf(g[0]) !== -1; })[0] || g[0] };
    }
    if (a) r.immat = a;
    var b = rubrique(L, "B", MOTIF_JOUR);
    // Rubrique absente ou date impossible (31/02) : non lue. Aucune autre date du document ne la
    // remplace (date I, visite technique…) : la page demande la saisie.
    var jourB = b && premiereDate(b.valeur);
    if (jourB) r.b = { valeur: jourB, ligne: b.ligne };
    var i = rubrique(L, "I", "(\\d{2}\\s?[\\/.\\-]\\s?\\d{2}\\s?[\\/.\\-]\\s?\\d{4})");
    var jourI = i && premiereDate(i.valeur);
    if (jourI) r.i = { valeur: jourI, ligne: i.ligne };
    // Titulaire du certificat (C.1) : nom ou raison sociale, en majuscules.
    var c1 = rubrique(L, "C.1", "([A-ZÀ-Ü0-9][A-ZÀ-Ü0-9'&.,\\- ]{1,59}?)" + FIN_RUBRIQUE);
    if (c1) r.titulaire = { valeur: c1.valeur.replace(/[\s,.-]+$/, ""), ligne: c1.ligne };
    var d1 = rubrique(L, "D.1", "([A-Z][A-Z0-9' \\-]{1,24}?)" + FIN_RUBRIQUE);
    if (d1) r.marque = d1;
    var d3 = rubrique(L, "D.3", "([A-Za-z0-9][A-Za-z0-9' .+\\-]{0,29}?)" + FIN_RUBRIQUE);
    if (d3) r.modele = d3;
    var j1 = rubrique(L, "J.1", "([A-Z]{2,5})\\b");
    if (j1) r.genre = j1;
    var p3 = rubrique(L, "P.3", "([A-Z][A-Z0-9])\\b");
    if (p3) r.energie = { valeur: p3.valeur, ligne: p3.ligne, nom: ENERGIES[p3.valeur] || "" };
    var v7 = rubrique(L, "V.7", "(\\d{1,3})\\b");
    if (v7 && +v7.valeur <= 500) r.co2 = { valeur: String(+v7.valeur), ligne: v7.ligne };
    // Rubriques utiles aux taxes sur les véhicules de tourisme (ex-TVS) : catégorie européenne (J),
    // carrosseries (J.2, J.3), réception (K), puissance administrative (P.6), places assises (S.1)
    // et norme Euro (V.9).
    var j = rubrique(L, "J", "([MNLOT][1-7][A-Z]?)\\b");
    if (j) r.categorie = j;
    // J.2 : voiture, camionnette, camion… (A à F), ou usage spécial (SA camping-car, SB blindé, SC ambulance,
    // SD corbillard, SG autre usage spécial, SH accessible en fauteuil roulant).
    var j2 = rubrique(L, "J.2", "([A-F][A-Z]|S[A-DGH])\\b");
    if (j2) r.carrosserieCE = j2;
    var j3 = rubrique(L, "J.3", "([A-Z][A-Z .\\-]{0,18}?)" + FIN_RUBRIQUE);
    if (j3) r.carrosserie = j3;
    var k = rubrique(L, "K", "([eE]\\s?\\d{1,2}\\s?\\*[^\\s]{4,40}|[A-Z0-9*\\/]{5,40})");
    if (k) r.reception = { valeur: k.valeur, ligne: k.ligne, europeenne: /^e\s?\d/i.test(k.valeur) };
    var p6 = rubrique(L, "P.6", "(\\d{1,2})\\b");
    if (p6 && +p6.valeur > 0) r.cv = { valeur: String(+p6.valeur), ligne: p6.ligne };
    var s1 = rubrique(L, "S.1", "(\\d{1,2})\\b");
    if (s1 && +s1.valeur > 0) r.places = { valeur: String(+s1.valeur), ligne: s1.ligne };
    var v9 = rubrique(L, "V.9", "(.{2,80}?)" + FIN_RUBRIQUE);
    var euro = /EURO\s?([1-6]|VI|V|IV|III|II|I)\b/i.exec(v9 ? v9.valeur : "");
    if (v9) {
      var romains = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6 };
      r.euro = { valeur: euro ? String(romains[euro[1].toUpperCase()] || +euro[1]) : "", texte: v9.valeur, ligne: v9.ligne };
    }
    r.reconnue = !!(r.co2 || r.genre || r.energie || r.cv || (r.immat && r.b));
    // Autres cartes et pages non lues (la reconnaissance s'arrête dès la première carte trouvée) : signalées une
    // fois par document lu en entier (« total » ; absent d'une lecture en cours).
    var nl = r.reconnue && !doc.arretPage && !doc.pagesSignalees ? (doc.scanneesNonLues || 0) + (doc.reste || 0) : 0, alertes = [];
    if (r.autres.length) alertes.push("Ce document contient plusieurs cartes grises : seule la première est lue. Déposez séparément : " + r.autres.join(", ") + ".");
    if (nl) alertes.push(nl > 1 ? nl + " pages non lues : si elles contiennent d'autres cartes grises, déposez-les séparément." : "1 page non lue : si elle contient une autre carte grise, déposez-la séparément.");
    if (alertes.length && doc.total && !doc.autresSignalees && M.notifie) {
      doc.autresSignalees = true;
      M.notifie(alertes.join(" "), { erreur: true, duree: 30000 });
    }
    return r;
  }

  // Image de la première page du document (PDF ou photo), en JPEG, pour la joindre à un
  // justificatif : { largeur, hauteur (en pixels), jpeg (base64) }. largeurMax en pixels.
  function apercu(fichier, largeurMax) {
    largeurMax = largeurMax || 1400;
    var enJpeg = function (source, l, h) {
      var echelle = Math.min(1, largeurMax / l), toile = document.createElement("canvas");
      toile.width = Math.round(l * echelle); toile.height = Math.round(h * echelle);
      var ctx = toile.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, toile.width, toile.height);   // fond blanc sous un PNG transparent
      ctx.drawImage(source, 0, 0, toile.width, toile.height);
      return { largeur: toile.width, hauteur: toile.height, jpeg: toile.toDataURL("image/jpeg", 0.82).split(",")[1] };
    };
    if (/pdf$/i.test(fichier.type) || /\.pdf$/i.test(fichier.name)) {
      return Promise.all([chargePdf(), fichier.arrayBuffer()]).then(function (r) {
        // Polices de la page laissées au navigateur : un PDF aux polices non intégrées garde son texte.
        return r[0].getDocument({ data: new Uint8Array(r[1]), isEvalSupported: false, disableFontFace: false, useSystemFonts: true }).promise;
      }).then(function (pdf) { return pdf.getPage(1); }).then(function (pg) {
        var base = pg.getViewport({ scale: 1 }), vue = pg.getViewport({ scale: largeurMax / base.width });
        var toile = document.createElement("canvas");
        toile.width = Math.ceil(vue.width); toile.height = Math.ceil(vue.height);
        var ctx = toile.getContext("2d");
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, toile.width, toile.height);
        return pg.render({ canvasContext: ctx, viewport: vue }).promise.then(function () { return enJpeg(toile, toile.width, toile.height); });
      });
    }
    return createImageBitmap(fichier, { imageOrientation: "from-image" }).then(function (img) { return enJpeg(img, img.width, img.height); });
  }

  // Toutes les pages d'un PDF (jusqu'à « max »), ou l'image elle-même, en JPEG de largeur
  // « largeurMax » au plus : pour joindre un document en annexe d'un PDF produit par le site
  // (MiniPdf, doc.image). Rend { pages: [img…], total } ; total : pages du fichier.
  function pages(fichier, largeurMax, max) {
    largeurMax = largeurMax || 1400; max = max || 40;
    if (!(/pdf$/i.test(fichier.type) || /\.pdf$/i.test(fichier.name))) {
      return apercu(fichier, largeurMax).then(function (img) { return { pages: [img], total: 1 }; });
    }
    return Promise.all([chargePdf(), fichier.arrayBuffer()]).then(function (r) {
      return r[0].getDocument({ data: new Uint8Array(r[1]), isEvalSupported: false, disableFontFace: false, useSystemFonts: true }).promise;
    }).then(function (pdf) {
      var sortie = [], n = Math.min(pdf.numPages, max);
      var suite = function (i) {
        if (i > n) return { pages: sortie, total: pdf.numPages };
        return pdf.getPage(i).then(function (pg) {
          var base = pg.getViewport({ scale: 1 }), vue = pg.getViewport({ scale: Math.min(largeurMax / base.width, 2.5) });
          var toile = document.createElement("canvas");
          toile.width = Math.ceil(vue.width); toile.height = Math.ceil(vue.height);
          var ctx = toile.getContext("2d");
          ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, toile.width, toile.height);
          return pg.render({ canvasContext: ctx, viewport: vue }).promise.then(function () {
            sortie.push({ largeur: toile.width, hauteur: toile.height, jpeg: toile.toDataURL("image/jpeg", 0.82).split(",")[1] });
            toile.width = toile.height = 0;   // libère la mémoire de la toile
            return suite(i + 1);
          });
        });
      };
      return suite(1);
    });
  }

  return { lireDocument: lireDocument, apercu: apercu, pages: pages, PAGES_MAX: PAGES_MAX, PAGES_OCR_MAX: PAGES_OCR_MAX, dates: dates, premiereDate: premiereDate, simple: simple, iso: iso, jour: jour, extrait: extrait,
           carteGrise: carteGrise };
})();
