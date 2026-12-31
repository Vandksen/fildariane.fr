// Moteur commun de l'export Excel des outils de calcul : un classeur d'un seul onglet, qui se lit comme un raisonnement.
//
//   10. La question posée, et la réponse
//   20. Le raisonnement : une ligne par étape (question, réponse, pourquoi)
//   30. Les données de départ (en bleu, modifiables), avec leur origine
//   40. Le calcul, étape par étape : une opération par ligne, avec sa formule et « Comment on l'obtient »
//   50. L'écriture comptable    60. Points d'attention    70. Références
//
// Le classeur se recalcule : tout montant calculé est une formule. Chaque montant porte un repère (D.1, D.2… pour les
// données, C.1, C.2… pour les calculs), repris dans la colonne « Comment on l'obtient ».
// Les méthodes propres à chaque outil sont dans excel-methodes.js ; la page ne donne que son résultat
// (window.donneesExcel). Lisible par node, pour scripts/controle-excel.js.
//
//   var x = MiniExcel.creer({ titre, onglet, dossier, infos: [[nom, texte]], question, reponse: "cle", reponseNom, conclusion });
//   x.donnee(cle, nom, valeur, format, origine)            valeur dans l'unité de l'outil (voir FORMATS)
//   x.etape(question, pourquoi, "cle" ou texte)            la réponse de l'étape
//   x.calcul(cle, nom, formule, valeur, format, comment)   formule Excel où {cle} désigne un montant
//   x.resultat(…)                                          comme calcul, en ligne forte
//   x.tableau({ cle, colonnes: [{ cle, nom, format, formule, large, comment }], lignes, totaux: ["cle"], totalNom })
//       formule d'une colonne : [cle] même ligne, [<cle] ligne précédente, {cle} montant du classeur ; texte ou fonction (ligne, rang)
//       {tableau.colonne} : la plage ; {tableau.colonne.total} : son total ; {tableau.colonne.3} : sa ligne 3 (à partir de 1)
//   x.grille({ colonnes: [{ cle, nom }], lignes: [{ cle, nom, format, formule(c), valeur(c), comment, fort, titre }] })
//       {colonne.ligne} : une case
//   x.texte(phrase, vrai : classeur seul) ; x.ecritures(liste, formules) (une formule par ligne, ou { debit, credit }) ; x.attention([textes]) ; x.references([textes])
//   x.classeur(logo) -> octets (MiniZip, docx.js)
//   x.pdf() -> { largeurs, lignes } : les mêmes lignes, montants déjà écrits en toutes lettres, pour pdf.js (MiniPdf.fiche)
//       tableau.fort : fonction (ligne) -> vrai pour une ligne en gras
//       tableau.abrege : longue liste reprise d'un journal, coupée après 12 lignes dans le PDF (entière dans le classeur)
(function (racine) {
  "use strict";
  // Formats : unité reçue de l'outil -> valeur de la cellule. « eur » et « plaquette » : centimes ; « euros » : euros entiers ; « pct » :
  // centièmes de pour cent (20 % = 2000) ; « nb » : nombre tel quel ; « date » : { a, m, j } ; « txt » : texte.
  var FORMATS = {
    eur: { code: "#,##0.00\\ \"€\";\\-#,##0.00\\ \"€\"", cellule: function (v) { return v / 100; } },
    euros: { code: "#,##0\\ \"€\";\\-#,##0\\ \"€\"", cellule: function (v) { return v; } },
    plaquette: { code: "#,##0;\\(#,##0\\);0", cellule: function (v) { return v / 100; } },   // comptes annuels : à l'euro, négatifs entre parenthèses
    pct: { code: "0.00##\\ %", cellule: function (v) { return v / 10000; } },
    pctFin: { code: "0.000\\ %", cellule: function (v) { return v; } },
    nb: { code: "#,##0", cellule: function (v) { return v; } },
    dec: { code: "#,##0.00", cellule: function (v) { return v; } },
    fin: { code: "#,##0.0000", cellule: function (v) { return v; } },
    annee: { code: "0", cellule: function (v) { return v; } },
    date: { code: "dd/mm/yyyy", cellule: function (d) { return Math.round((Date.UTC(d.a, d.m - 1, d.j) - Date.UTC(1899, 11, 30)) / 86400000); } },
    txt: { code: "@", cellule: function (v) { return v; } }
  };
  var LARGEURS = [9, 42, 15, 15, 15, 15, 15, 15], LETTRES = "ABCDEFGH", NB = LARGEURS.length;
  var BLEU = "1136DB", NUIT = "1B2350", GRIS = "565D78", CLAIR = "E8ECFC", PALE = "F4F6FD";
  var SENS = { genere: "1136DB", consomme: "B45309" };   // « sens » d'une colonne : fonction (ligne) -> « genere », « consomme » ou rien (Tableau de flux de trésorerie)

  function creer(o) {
    var donnees = [], etapes = [], fin = { ecritures: null, attention: [], references: [] };
    var noms = {}, reperes = {}, adresses = {}, nbD = 0, nbC = 0, courant = donnees;
    function ref(cle, nom, donnee) {
      if (noms[cle]) throw new Error("Clé en double : " + cle);
      noms[cle] = nom; reperes[cle] = donnee ? "D." + (++nbD) : "C." + (++nbC);   // le point : « C4 » se lirait comme une adresse de cellule
      return reperes[cle];
    }
    var x = {
      donnee: function (cle, nom, valeur, format, origine) {
        courant.push({ type: "donnee", cle: cle, rep: ref(cle, nom, true), nom: nom, valeur: valeur, format: format || "eur", origine: origine || "Saisi dans l'outil" });
        return x;
      },
      sousTitre: function (texte) { courant.push({ type: "sousTitre", texte: texte }); return x; },
      etape: function (question, pourquoi, reponse) {
        var e = { question: question, pourquoi: pourquoi, reponse: reponse, contenu: [] };
        etapes.push(e); courant = e.contenu;
        return x;
      },
      derniere: function () { return etapes[etapes.length - 1]; },   // étape ouverte : sa réponse peut être posée après coup
      calcul: function (cle, nom, formule, valeur, format, comment, fort) {
        courant.push({ type: "calcul", cle: cle, rep: ref(cle, nom), nom: nom, formule: formule, valeur: valeur, format: format || "eur", comment: comment, fort: !!fort });
        return x;
      },
      resultat: function (cle, nom, formule, valeur, format, comment) { return x.calcul(cle, nom, formule, valeur, format, comment, true); },
      tableau: function (t) {
        var enDonnees = courant === donnees;
        t.type = "tableau"; t.reps = {};
        t.colonnes.forEach(function (c) { noms[t.cle + "." + c.cle] = "colonne « " + c.nom + " »"; });
        (t.totaux || []).forEach(function (k) {
          var c = t.colonnes.filter(function (y) { return y.cle === k; })[0];
          noms[t.cle + "." + k + ".total"] = (t.totalNom || "Total") + (t.totaux.length > 1 ? ", " + c.nom.charAt(0).toLowerCase() + c.nom.slice(1) : "");
        });
        if (t.totaux && t.totaux.length) { t.rep = enDonnees ? "D." + (++nbD) : "C." + (++nbC); t.totaux.forEach(function (k) { reperes[t.cle + "." + k + ".total"] = t.rep; }); }
        courant.push(t);
        return x;
      },
      grille: function (g) {
        g.type = "grille";
        g.lignes.forEach(function (l) {
          if (l.titre) return;
          l.rep = "C." + (++nbC);
          g.colonnes.forEach(function (c) { noms[c.cle + "." + l.cle] = l.nom.replace(/^[−+=×÷] /, ""); reperes[c.cle + "." + l.cle] = l.rep; });
        });
        courant.push(g);
        return x;
      },
      texte: function (t, seul) { courant.push({ type: "texte", texte: t, seul: seul }); return x; },
      ecritures: function (liste, formules) { fin.ecritures = { liste: liste || [], formules: formules || [] }; return x; },
      attention: function (l) { fin.attention = fin.attention.concat(l || []); return x; },
      references: function (l) { fin.references = fin.references.concat(l || []); return x; },
      lignes: function () { return pose(); },
      pdf: function () {
        var L = pose().filter(function (l) { return !l.classeur; });
        L.forEach(function (l) { l.cellules.forEach(function (c) { c.texte = c.v !== undefined ? lisible(c.v, c.format) : c.t || ""; }); });
        return { fichier: x.fichier, question: o.question, largeurs: LARGEURS, lignes: L, ecritures: fin.ecritures ? fin.ecritures.liste : [] };
      },
      classeur: function (logo) { return classeur(o, pose(), logo); }
    };

    // Formule en mots : « Loyer (D1) × Surface (D2) ».
    function enMots(formule) {
      var s = formule.replace(/\{([^}]+)\}/g, function (_, k) {
        if (!noms[k]) throw new Error("Montant inconnu : " + k);
        return "\u0001" + noms[k].replace(/^[−+=×÷] /, "") + (reperes[k] ? " \u0002" + reperes[k] + "\u0003" : "") + "\u0001";
      });
      var morceaux = s.split("\u0001").map(function (m, i) {
        if (i % 2) return m;
        return m.replace(/\*/g, " × ").replace(/\//g, " ÷ ").replace(/([^(,;]|^)-/g, "$1 − ").replace(/\+/g, " + ").replace(/%/g, " %").replace(/(\d)\.(\d)/g, "$1,$2");
      }).join("");
      var avant;
      do {
        avant = morceaux;
        morceaux = morceaux
          .replace(/ROUND\(([^()]*),0\)/g, "$1, arrondi à l'euro").replace(/ROUND\(([^()]*),\d\)/g, "$1")
          .replace(/ABS\(([^()]*)\)/g, "$1").replace(/SUM\(([^(),]*)\)/g, "somme de la $1")
          .replace(/MAX\(0,([^(),]*)\)/g, "$1, sans descendre sous zéro").replace(/MIN\(([^(),]*),([^(),]*)\)/g, "le plus petit des deux : $1 ; $2")
          .replace(/MAX\(([^(),]*),([^(),]*)\)/g, "le plus grand des deux : $1 ; $2").replace(/\(([^()]*)\)/g, "\u0004$1\u0005");
      } while (avant !== morceaux);
      morceaux = morceaux.replace(/[\u0002\u0004]/g, "(").replace(/[\u0003\u0005]/g, ")").replace(/ +/g, " ").trim();
      if (/[A-Z]{2,}\(/.test(morceaux) || /[<>&"]/.test(morceaux)) throw new Error("Explication à écrire pour : " + formule);
      return morceaux.charAt(0).toUpperCase() + morceaux.slice(1);
    }
    function mots(comment) {   // explication écrite à la main : {cle} y devient « libellé (repère) »
      return comment.replace(/\{([^}]+)\}/g, function (_, k) { if (!noms[k]) throw new Error("Montant inconnu : " + k); return noms[k].replace(/^[−+=×÷] /, "") + (reperes[k] ? " (" + reperes[k] + ")" : ""); });
    }

    // Pose des lignes : [{ cellules: [{ c, l, v | t, f, style, format }], haut }], puis résolution des formules.
    function pose() {
      var L = [], dernierTxt = GRIS;
      nbEtapes(); adresses = {};
      function rang() { return L.length + 1; }
      function ligne(cellules, o2) { L.push(Object.assign({ cellules: cellules }, o2 || {})); }
      function vide() { ligne([]); }
      function cel(c, contenu, style, large, format) {
        var r = Object.assign({ c: c, l: large || 1, style: style || {}, format: format }, contenu); return r;
      }
      function t(texte) { return { t: String(texte === undefined || texte === null ? "" : texte).replace(/ (?=[?!:;»])/g, "\u00a0") }; }   // jamais de « ? » seul à la ligne
      function val(v, format) {
        if (v === null || v === undefined || v === "" || (typeof v === "number" && !isFinite(v))) return { t: "" };
        return format === "txt" ? t(v) : { v: FORMATS[format].cellule(v) };
      }
      function section(no, texte, serre) { if (!serre) vide(); vide(); ligne([cel(0, t(no + ". " + texte), { titre: 1 }, NB)], { haut: 22 }); vide(); }
      function entete(noms2) { ligne(noms2.map(function (n) { return cel(n[0], t(n[1]), { entete: 1, droite: n[3] }, n[2]); })); }
      function note(texte, o2) { ligne([cel(0, t(texte), { note: 1 }, NB)], o2); }
      function montant(b, i) {   // donnée ou calcul
        var fort = b.fort, r = rang(), txt = b.format === "txt", st = { fort: fort, bord: 1 };
        adresses[b.cle] = "$C$" + r;
        var c = b.type === "donnee" ? val(b.valeur, b.format) : Object.assign({ f: b.formule }, val(b.valeur, b.format));
        ligne([cel(0, t(b.rep), Object.assign({ repere: 1 }, st)), cel(1, t(b.nom), st),
               cel(2, c, Object.assign({ droite: 1, saisi: b.type === "donnee" }, st), 1, b.format),
               cel(3, t(b.type === "donnee" ? b.origine : b.comment ? mots(b.comment) : enMots(b.formule)), Object.assign({ gris: 1 }, st), 5)]);
      }
      function tableau(b) {
        if (b.titre) ligne([cel(0, t(b.titre), { sousTitre: 1 }, NB)]);
        var pos = [], c = 1;
        b.colonnes.forEach(function (k) { pos.push(c); c += k.large || 1; });
        if (c > NB) throw new Error("Tableau trop large : " + b.cle);
        entete([[0, "N°"]].concat(b.colonnes.map(function (k, i) { return [pos[i], k.nom, k.large || 1, k.format && k.format !== "txt"]; })));
        var debut = rang();
        b.lignes.forEach(function (lg, i) {
          var r = rang();
          ligne([cel(0, t(String(i + 1)), { repere: 1, bord: 1 })].concat(b.colonnes.map(function (k, j) {
            var fm = k.format || "txt", f = typeof k.formule === "function" ? k.formule(lg, i) : k.formule, v = val(lg[k.cle], fm);
            adresses[b.cle + "." + k.cle + "." + (i + 1)] = "$" + LETTRES[pos[j]] + "$" + r;
            if (f) v = Object.assign({ f: f.replace(/\[(<?)([^\]]+)\]/g, function (_, p, y) {
              var q = b.colonnes.map(function (z) { return z.cle; }).indexOf(y); if (q < 0) throw new Error("Colonne inconnue : " + y);
              return LETTRES[pos[q]] + (p ? r - 1 : r);
            }) }, v);
            if (k.choix) v.choix = 1;   // texte à choisir dans le classeur, lu par une formule
            return cel(pos[j], v, { bord: 1, fort2: b.fort && b.fort(lg), sens: k.sens && k.sens(lg), droite: fm !== "txt", saisi: k.choix || !f && fm !== "txt" && !k.fixe }, k.large || 1, fm);
          })), b.abrege && b.lignes.length > 20 && i >= 12 ? { coupe: i === 12 ? "… et " + (b.lignes.length - 12) + " autres lignes, toutes présentes dans le classeur Excel. Le total les compte." : true } : null);
        });
        var der = rang() - 1;
        b.colonnes.forEach(function (k, j) { adresses[b.cle + "." + k.cle] = "$" + LETTRES[pos[j]] + "$" + debut + ":$" + LETTRES[pos[j]] + "$" + Math.max(debut, der); });
        if (b.totaux && b.totaux.length) {
          var r2 = rang();
          ligne([cel(0, t(b.rep), { repere: 1, fort: 1, bord: 1 })].concat(b.colonnes.map(function (k, j) {
            var st = { fort: 1, bord: 1, droite: k.format && k.format !== "txt" };
            if (b.totaux.indexOf(k.cle) < 0) return cel(pos[j], t(j ? "" : b.totalNom || "Total"), st, k.large || 1);
            adresses[b.cle + "." + k.cle + ".total"] = "$" + LETTRES[pos[j]] + "$" + r2;
            var s = b.lignes.reduce(function (a, lg) { return a + (lg[k.cle] || 0); }, 0);
            return cel(pos[j], Object.assign({ f: der < debut ? "0" : "SUM(" + LETTRES[pos[j]] + debut + ":" + LETTRES[pos[j]] + der + ")" }, val(s, k.format)), st, k.large || 1, k.format);
          })));
        }
        if (b.comment) note("Comment lire ce tableau : " + mots(b.comment));
        else {
          var expl = b.colonnes.filter(function (k) { return k.comment; }).map(function (k) { return k.nom + " = " + mots(k.comment); });
          if (expl.length) note("Comment on l'obtient — " + expl.join(" ; ") + ".");
        }
      }
      function grille(g) {
        // Au plus quatre colonnes de montants : l'explication prend le reste de la largeur.
        var n = g.colonnes.length, lib = 1;
        if (n > 5) throw new Error("Grille trop large");
        entete([[0, "Repère"], [lib, g.nom || ""]].concat(g.colonnes.map(function (c, j) { return [2 + j, c.nom, 1, 1]; })).concat(n < 6 ? [[2 + n, "Comment on l'obtient", NB - 2 - n]] : []));
        g.lignes.forEach(function (l) {
          if (l.titre) { ligne([cel(0, t(l.titre), { sousTitre: 1 }, NB)]); return; }
          var r = rang(), st = { fort: l.fort, bord: 1 };
          g.colonnes.forEach(function (c, j) { adresses[c.cle + "." + l.cle] = "$" + LETTRES[2 + j] + "$" + r; });
          ligne([cel(0, t(l.rep), Object.assign({ repere: 1 }, st)), cel(1, t(l.nom), st)].concat(g.colonnes.map(function (c, j) {
            var f = l.formule && l.formule(c), v = val(l.valeur(c), l.format || "eur");
            return cel(2 + j, f ? Object.assign({ f: f }, v) : v, Object.assign({ droite: 1, saisi: l.saisi }, st), 1, l.format || "eur");
          })).concat([cel(2 + n, t(l.comment ? mots(l.comment) : ""), Object.assign({ gris: 1 }, st), NB - 2 - n)]));
        });
      }
      function bloc(b) {
        if (b.type === "sousTitre") ligne([cel(0, t(b.texte), { sousTitre: 1 }, NB)]);
        else if (b.type === "texte") ligne([cel(0, t(mots(b.texte)), { note: 1 }, NB)], { classeur: b.seul });
        else if (b.type === "tableau") tableau(b);
        else if (b.type === "grille") grille(b);
        else montant(b);
      }
      // Suite de blocs : l'en-tête « Repère, Libellé, Montant, Comment » revient après un tableau.
      function blocs(liste, colonne) {
        var ouvert = false;
        liste.forEach(function (b, i) {
          var simple = b.type === "donnee" || b.type === "calcul";
          if (simple && !ouvert) { if (i && liste[i - 1].type !== "sousTitre" && liste[i - 1].type !== "texte") vide(); entete([[0, "Repère"], [1, colonne[0]], [2, colonne[1], 1, 1], [3, colonne[2], 5]]); }
          if (!simple && i && b.type !== "texte") vide();
          ouvert = simple;
          bloc(b);
        });
      }

      // ---------- Tête ----------
      ligne([cel(0, t(o.titre), { grand: 1 })]);
      (o.dossier !== undefined ? [["Dossier", o.dossier || "Non renseigné"]] : []).concat(o.infos || []).concat([["Établi le", o.etabli]]).forEach(function (i) {
        if (i[1]) ligne([cel(0, t(i[0]), { gris: 1 }, 2), cel(2, t(i[1]), {}, 6)]);
      });
      section(10, "La question posée");
      ligne([cel(0, t(o.question), { question: 1 }, NB)]);
      if (o.reponse) ligne([cel(0, t("Réponse : " + (o.reponseNom || noms[o.reponse])), { reponse: 1 }, 5),
             cel(5, { lien: o.reponse }, { reponse: 1, droite: 1 }, 3)], { haut: 30 });
      ligne([cel(0, { t: "", alerte: "tete" }, { note: 1 }, NB)], { classeur: true });
      if (o.conclusion) ligne([cel(0, t(mots(o.conclusion)), { note: 1 }, NB)]);

      // ---------- Raisonnement ----------
      section(20, "Le raisonnement, étape par étape", true);
      entete([[0, "Étape"], [1, "La question à se poser"], [2, "Réponse", 1, 1], [3, "Pourquoi cette étape", 5]]);
      etapes.forEach(function (e, i) {
        ligne([cel(0, t(String(i + 1)), { repere: 1, bord: 1 }), cel(1, t(e.question), { bord: 1 }),
               cel(2, noms[e.reponse] ? { lien: e.reponse } : t(e.reponse), { bord: 1, droite: 1, fort2: 1 }), cel(3, t(e.pourquoi), { bord: 1, gris: 1 }, 5)]);
      });

      // ---------- Données ----------
      section(30, "Les données de départ");
      note("En bleu : les données que vous pouvez changer, les montants suivent. En noir : une donnée dont le calcul est déjà fait ; pour la changer, repartez de l'outil.",
        { pdf: "Chaque montant porte un repère, repris dans la colonne « Comment on l'obtient » : D pour une donnée de départ, C pour un montant calculé." });
      blocs(donnees, ["Donnée", "Valeur", "D'où elle vient"]);

      // ---------- Calcul ----------
      section(40, "Le calcul pas à pas");
      etapes.forEach(function (e, i) {
        if (i) vide();
        ligne([cel(0, t("Étape " + (i + 1) + ". " + e.question), { etape: 1 }, NB)]);
        ligne([cel(0, t(e.pourquoi), { pourquoi: 1 }, NB)]);
        if (!e.contenu.length && !noms[e.reponse]) ligne([cel(0, t("Réponse : " + e.reponse), { sousTitre: 1 }, NB)]);
        e.contenu.forEach(function (b) { if (b.type === "calcul" && b.cle === e.reponse) b.fort = true; });   // la ligne qui répond à la question
        blocs(e.contenu, ["Calcul", "Montant", "Comment on l'obtient"]);
      });

      // ---------- Écriture ----------
      var no = 50;
      if (fin.ecritures && fin.ecritures.liste.length) {
        section(no, "L'écriture comptable"); no += 10;
        L[L.length - 1].cellules = [cel(0, { t: "", alerte: "ecriture" }, { note: 1 }, NB)];   // dans la ligne vide du titre
        entete([[0, "N°"], [1, "Libellé"], [2, "Date"], [3, "Pièce"], [4, "Compte"], [5, "Débit", 1, 1], [6, "Crédit", 1, 1]]);
        var d0 = rang(), tD = 0, tC = 0;
        fin.ecritures.liste.forEach(function (e, i) {
          var F = fin.ecritures.formules, f = typeof F === "function" ? F(e, i) : F[i], st = { bord: 1 }, m = { bord: 1, droite: 1 };
          var cote = function (v, sens) { var g = f && typeof f === "object" ? f[sens] : f; if (v === null || v === undefined) return { t: "" }; return g ? Object.assign({ f: g }, val(v, "eur")) : val(v, "eur"); };
          tD += e.debit || 0; tC += e.credit || 0;
          ligne([cel(0, t(String(i + 1)), { repere: 1, bord: 1 }), cel(1, t(e.libelle), st), cel(2, t(e.date), st), cel(3, t(e.piece), st), cel(4, t(e.compte), st),
                 cel(5, cote(e.debit, "debit"), m, 1, "eur"), cel(6, cote(e.credit, "credit"), m, 1, "eur")]);
        });
        var d1 = rang() - 1, tf = { fort: 1, bord: 1 }, tm = { fort: 1, bord: 1, droite: 1 }, r = rang();
        ligne([cel(0, t(""), tf), cel(1, t("Total"), tf, 4), cel(5, Object.assign({ f: "SUM(F" + d0 + ":F" + d1 + ")" }, val(tD, "eur")), tm, 1, "eur"), cel(6, Object.assign({ f: "SUM(G" + d0 + ":G" + d1 + ")" }, val(tC, "eur")), tm, 1, "eur")]);
        ligne([cel(0, t("Contrôle : débit moins crédit, attendu à zéro"), { gris: 1 }, 5), cel(5, Object.assign({ f: "ROUND(F" + r + "-G" + r + ",2)" }, val(tD - tC, "eur")), { gris: 1, droite: 1 }, 1, "eur")]);
      }
      if (fin.attention.length) {
        section(no, "Points d'attention"); no += 10;
        fin.attention.forEach(function (a, i) { ligne([cel(0, t(String(i + 1)), { repere: 1, bord: 1 }), cel(1, t(a), { bord: 1 }, NB - 1)]); });
      }
      if (fin.references.length) {
        section(no, "Références");
        fin.references.forEach(function (a) { note(a); });
      }

      // ---------- Résolution ----------
      var parAdresse = {};
      L.forEach(function (l, i) { l.cellules.forEach(function (c) { parAdresse["$" + LETTRES[c.c] + "$" + (i + 1)] = c; }); });
      L.forEach(function (l) {
        l.cellules.forEach(function (c) {
          if (c.lien) {
            if (!adresses[c.lien]) throw new Error("Montant introuvable : " + c.lien);
            var s = parAdresse[adresses[c.lien]];
            c.f = "{" + c.lien + "}"; if (s.v !== undefined) c.v = s.v; else c.t = s.t; c.format = s.format;
          }
          if (c.f !== undefined) c.f = String(c.f).replace(/\{([^}]+)\}/g, function (_, k) { if (!adresses[k]) throw new Error("Montant introuvable : " + k); return adresses[k]; });
        });
      });
      surveille(L);
      return L;
    }
    // Donnée changée dans le classeur : les montants suivent, pas les phrases, les dates ni les alertes. Chaque donnée est
    // donc comparée à celle de l'outil. Une donnée qu'aucune formule ne lit n'est pas en bleu : la changer ne ferait rien.
    function surveille(L) {
      var lues = {}, bleues = [], tests = [], suite = [], reponse = "", tete = "";
      // Excel lit une constante sur 15 chiffres : l'écart toléré suit la taille du nombre.
      function nombre(v) { return String(+v.toPrecision(15)).toUpperCase(); }
      function ecart(calcul, v) { return "(ABS(" + calcul + "-(" + nombre(v) + "))>" + nombre(Math.max(0.000001, Math.abs(v) * 1e-12)) + ")"; }
      function chaque(faire) { L.forEach(function (l, i) { l.cellules.forEach(function (c) { faire(c, LETTRES[c.c] + (i + 1), i + 1); }); }); }
      chaque(function (c) {
        if (c.style.reponse && c.style.droite) reponse = c.v !== undefined ? lisible(c.v, c.format) : c.t || "";
        String(c.f || "").replace(/\$?([A-H])\$?(\d+)(?::\$?([A-H])\$?(\d+))?/g, function (_, a, n, b, m) {
          for (var i = +n; i <= +(m || n); i++) for (var j = LETTRES.indexOf(a); j <= LETTRES.indexOf(b || a); j++) lues[LETTRES[j] + i] = 1;
        });
      });
      chaque(function (c, a, r) {
        if (c.style.saisi && !lues[a]) c.style = Object.assign({}, c.style, { saisi: false });
        else if (c.style.saisi && c.v !== undefined) bleues.push({ a: a, c: c.c, r: r, v: c.v, test: ecart("N(" + a + ")", c.v) });
        else if (c.choix && lues[a]) tests.push("(" + a + '<>"' + c.t + '")');
      });
      bleues.sort(function (p, q) { return p.c - q.c || p.r - q.r; });
      // Longue suite d'une même colonne : sa somme, et sa somme pondérée par le rang. La formule reste courte.
      bleues.forEach(function (b, i) {
        var n = bleues[i + 1];
        suite.push(b);
        if (n && n.c === b.c && n.r === b.r + 1) return;
        var p = suite[0].a, z = p + ":" + b.a, total = function (f) { return suite.reduce(function (t, y, k) { return t + f(y.v, k + 1); }, 0); };
        if (suite.length < 4) suite.forEach(function (y) { tests.push(y.test); });
        else tests.push(ecart("SUM(" + z + ")", total(function (v) { return v; })), ecart("SUMPRODUCT(" + z + ",ROW(" + z + ")-ROW(" + p + ")+1)", total(function (v, k) { return v * k; })));
        suite = [];
      });
      var teste = tests.join("+");
      if (!teste || teste.length > 7000) return;   // Excel refuse une formule de plus de 8 192 caractères
      chaque(function (c, a, r) {
        if (!c.alerte) return;
        if (c.alerte === "tete") tete = "$A$" + r;
        c.f = c.alerte === "tete" ? "IF(" + teste + '>0,"Donnée modifiée depuis l\'export : les montants suivent, pas les phrases, les dates ni les alertes.' + (reponse.length < 80 ? " Réponse de l'outil : " + reponse.replace(/"/g, '""') + "." : "") + '","")'
          : "IF(" + tete + '="","","Donnée modifiée depuis l\'export : refaites le calcul dans l\'outil avant de saisir cette écriture.")';
        L.regles = (L.regles || []).concat([[a + ":" + LETTRES[NB - 1] + r, tete + '<>""']]);
      });
      L.regles = L.regles.concat(bleues.slice(0, 200).map(function (b) { return [b.a, b.test]; }));
    }
    function nbEtapes() { if (!etapes.length) throw new Error("Aucune étape"); }
    return x;
  }

  // Montant d'une cellule tel que le tableur l'affiche.
  function lisible(v, format) {
    var fr = function (n, mini, maxi) { return n.toLocaleString("fr-FR", { minimumFractionDigits: mini, maximumFractionDigits: maxi }).replace(/\u202f/g, "\u00a0"); };
    if (format === "eur") return fr(v, 2, 2) + "\u00a0€";
    if (format === "plaquette") return v <= -0.5 ? "(" + fr(-v, 0, 0) + ")" : fr(v, 0, 0).replace("-", "");
    if (format === "euros") return fr(v, 0, 0) + "\u00a0€";
    if (format === "pct") return fr(v * 100, 0, 4) + "\u00a0%";
    if (format === "pctFin") return fr(v * 100, 0, 3) + "\u00a0%";
    if (format === "annee") return String(v);
    if (format === "date") { var d = new Date(Date.UTC(1899, 11, 30) + v * 86400000), z = function (n) { return ("0" + n).slice(-2); }; return z(d.getUTCDate()) + "/" + z(d.getUTCMonth() + 1) + "/" + d.getUTCFullYear(); }
    return format === "nb" ? fr(v, 0, 0) : format === "fin" ? fr(v, 4, 4) : fr(v, 0, 2);
  }

  // ---------- Fichier .xlsx ----------
  var XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', NS = "http://schemas.openxmlformats.org/";
  function xml(v) { return String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

  // Styles : police, fond, bordure et format rassemblés au fil des cellules, sans doublon.
  function registre() {
    var polices = ['<font><sz val="10"/><name val="Arial"/></font>'], fonds = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'], xfs = [], cles = {};
    var bords = ['<border><left/><right/><top/><bottom/><diagonal/></border>', '<border><left/><right/><top/><bottom style="thin"><color rgb="FFD9DCE6"/></bottom><diagonal/></border>',
      '<border><left/><right/><top/><bottom style="thin"><color rgb="FF' + NUIT + '"/></bottom><diagonal/></border>'];
    var formats = Object.keys(FORMATS);
    function rang(l, v) { var i = l.indexOf(v); return i < 0 ? l.push(v) - 1 : i; }
    function police(taille, gras, couleur, ital) { return rang(polices, "<font>" + (gras ? "<b/>" : "") + (ital ? "<i/>" : "") + '<sz val="' + taille + '"/>' + (couleur ? '<color rgb="FF' + couleur + '"/>' : "") + '<name val="Arial"/></font>'); }
    function fond(c) { return c ? rang(fonds, '<fill><patternFill patternType="solid"><fgColor rgb="FF' + c + '"/></patternFill></fill>') : 0; }
    function style(s, format) {
      var cle = JSON.stringify(s) + format;
      if (cles[cle] !== undefined) return cles[cle];
      var p = 0, f = 0, v = "center", retrait = !s.droite && !s.grand && !s.titre && !s.note;
      if (s.grand) { p = police(16, true, NUIT); v = "bottom"; }   // le logo du cabinet occupe le haut de la ligne
      else if (s.titre) { p = police(14, true, NUIT); v = "bottom"; }
      else if (s.entete) { p = police(9, true, GRIS); v = "bottom"; }   // discret, comme dans le PDF : la réponse et les étapes dominent
      else if (s.etape) { p = police(11, true, NUIT); f = fond(CLAIR); }
      else if (s.pourquoi) { p = police(10, false, GRIS); f = fond(PALE); }
      else if (s.question) { p = police(12, true); f = fond(PALE); }
      else if (s.reponse) { p = police(s.droite ? 16 : 12, true, NUIT); f = fond(CLAIR); }
      else if (s.sousTitre) p = police(10, true, NUIT);
      else if (s.note) p = police(9, false, GRIS);
      else if (s.fort) { p = police(s.gris ? 9 : 10, true, s.repere ? GRIS : null); f = fond(CLAIR); }
      else if (s.saisi) p = police(10, false, BLEU);
      else if (s.fort2) p = police(10, true);
      else if (s.repere) p = police(9, false, GRIS);
      else if (SENS[s.sens]) p = police(10, true, SENS[s.sens]);
      else if (s.gris) p = police(9, false, GRIS);
      var nf = format && format !== "txt" ? 164 + formats.indexOf(format) : 0;
      xfs.push('<xf numFmtId="' + nf + '" fontId="' + p + '" fillId="' + f + '" borderId="' + (s.entete ? 2 : s.bord ? 1 : 0) + '" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="' + v + '" horizontal="' +
        (s.droite ? "right" : s.repere ? "center" : "left") + '"' + (retrait && !s.repere ? ' indent="1"' : "") + (s.grand ? "" : ' wrapText="1"') + "/></xf>");
      return cles[cle] = xfs.length;   // le style 0 est le style normal
    }
    return { style: style, feuille: function () {
      return XML + '<styleSheet xmlns="' + NS + 'spreadsheetml/2006/main"><numFmts count="' + formats.length + '">' + formats.map(function (k, i) { return '<numFmt numFmtId="' + (164 + i) + '" formatCode="' + xml(FORMATS[k].code) + '"/>'; }).join("") + "</numFmts>" +
        '<fonts count="' + polices.length + '">' + polices.join("") + '</fonts><fills count="' + fonds.length + '">' + fonds.join("") + '</fills><borders count="3">' + bords.join("") + "</borders>" +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="' + (xfs.length + 1) + '"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' + xfs.join("") + "</cellXfs>" +
        '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="1"><dxf><font><b/><color rgb="FF7A4100"/></font><fill><patternFill patternType="solid"><fgColor rgb="FFFFEBCC"/><bgColor rgb="FFFFEBCC"/></patternFill></fill></dxf></dxfs></styleSheet>';
    } };
  }
  function largeur(c) { var n = 0; for (var i = 0; i < c.l; i++) n += LARGEURS[c.c + i]; return n; }
  // Hauteur d'une ligne d'après son texte le plus long : Excel n'ajuste pas seul la hauteur des cellules fusionnées.
  function hauteur(l) {
    var h = 16, P = racine.MiniPdf;   // pdf.js, toujours chargé avant : largeurs réelles d'Arial
    l.cellules.forEach(function (c) {
      if (!c.t || c.style.grand) return;
      var s = c.style, gras = s.fort || s.fort2 || s.entete || s.etape || s.question || s.reponse || s.sousTitre || s.titre;
      var pt = s.titre ? 14 : s.question || s.reponse ? 12 : s.etape ? 11 : s.note || s.gris || s.repere || s.entete ? 9 : 10;
      // 5,25 points par caractère de largeur, moins les marges et le retrait ; 3 % de réserve.
      var place = (largeur(c) * 5.25 - 4 - (s.note || s.titre ? 0 : 7)) * 0.97;
      var n = P.couper(c.t, place, pt, gras).reduce(function (t, m) { return t + Math.max(1, Math.ceil(P.largeur(m, pt, gras) / place)); }, 0);
      h = Math.max(h, 5 + n * pt * 1.3);
    });
    return Math.max(l.haut || 0, Math.ceil(h));
  }
  function classeur(o, L, logo) {
    var S = registre(), fusions = [], REL = NS + "officeDocument/2006/relationships", MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
    var rangs = L.map(function (l, i) {
      var no = i + 1, cases = [];
      l.cellules.forEach(function (c) {
        var s = S.style(c.style, c.format), a = LETTRES[c.c] + no, tete = '<c r="' + a + '" s="' + s + '"', f = c.f !== undefined ? "<f>" + xml(c.f) + "</f>" : "";
        cases.push(c.v !== undefined ? tete + ">" + f + "<v>" + c.v + "</v></c>" : f ? tete + ' t="str">' + f + "<v>" + xml(c.t) + "</v></c>"
          : !c.t ? tete + "/>" : tete + ' t="inlineStr"><is><t xml:space="preserve">' + xml(c.t) + "</t></is></c>");
        for (var k = 1; k < c.l; k++) cases.push('<c r="' + LETTRES[c.c + k] + no + '" s="' + s + '"/>');
        if (c.l > 1) fusions.push(a + ":" + LETTRES[c.c + c.l - 1] + no);
      });
      return "<row r=\"" + no + "\"" + (no === 1 ? "" : l.cellules.length ? ' ht="' + hauteur(l) + '" customHeight="1"' : "") + ">" + cases.join("") + "</row>";
    });
    var nom = String(o.onglet || "Calcul").replace(/[\[\]:*?\/\\']/g, " ").slice(0, 31);
    var feuille = XML + '<worksheet xmlns="' + NS + 'spreadsheetml/2006/main" xmlns:r="' + REL + '"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/>' +
      "<cols>" + LARGEURS.map(function (w, k) { return '<col min="' + (k + 1) + '" max="' + (k + 1) + '" width="' + w + '" customWidth="1"/>'; }).join("") + "</cols><sheetData>" + rangs.join("") + "</sheetData>" +
      '<mergeCells count="' + fusions.length + '">' + fusions.map(function (f) { return '<mergeCell ref="' + f + '"/>'; }).join("") + "</mergeCells>" +
      (L.regles || []).map(function (r, k) { return '<conditionalFormatting sqref="' + r[0] + '"><cfRule type="expression" dxfId="0" priority="' + (k + 1) + '"><formula>' + xml(r[1]) + "</formula></cfRule></conditionalFormatting>"; }).join("") +
      '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>' +
      "<headerFooter><oddFooter>&amp;L&amp;8" + xml(xml(o.titre)).replace(/&amp;amp;/g, "&amp;amp;&amp;amp;") + "&amp;R&amp;8Page &amp;P / &amp;N</oddFooter></headerFooter>" +
      '<ignoredErrors><ignoredError sqref="A1:H' + L.length + '" numberStoredAsText="1"/></ignoredErrors></worksheet>';
    var liens = function (l) { return XML + '<Relationships xmlns="' + NS + 'package/2006/relationships">' + l.map(function (y, k) { return '<Relationship Id="rId' + (k + 1) + '" Type="' + REL + "/" + y[0] + '" Target="' + y[1] + '"/>'; }).join("") + "</Relationships>"; };
    return racine.MiniZip.creer()
      .ajoute("[Content_Types].xml", XML + '<Types xmlns="' + NS + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="' + MIME + 'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="' + MIME + 'worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="' + MIME + 'styles+xml"/></Types>')
      .ajoute("_rels/.rels", liens([["officeDocument", "xl/workbook.xml"]]))
      .ajoute("xl/workbook.xml", XML + '<workbook xmlns="' + NS + 'spreadsheetml/2006/main" xmlns:r="' + REL + '"><sheets><sheet name="' + xml(nom) + '" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>')
      .ajoute("xl/_rels/workbook.xml.rels", liens([["worksheet", "worksheets/sheet1.xml"], ["styles", "styles.xml"]]))
      .ajoute("xl/styles.xml", S.feuille())
      .ajoute("xl/worksheets/sheet1.xml", feuille)
      .logoClasseur(logo).octets();
  }

  racine.MiniExcel = { creer: creer, FORMATS: FORMATS, methodes: {} };
  if (typeof module !== "undefined" && module.exports) module.exports = racine.MiniExcel;
})(typeof window !== "undefined" ? window : globalThis);
