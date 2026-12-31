// Le Fil d’Ariane — compte d'attente : lignes des comptes 471 à 473 qui restent en solde à une date, et leur
// version pour le client (classeur Excel, tableau du PDF). Sert à Points en suspens (points-suspens.html).
//
// Règle : PCG, art. 1214-47 (recueil au 1er janvier 2026, p. 170). Les opérations qui ne peuvent pas être imputées de
// façon certaine, ou qui demandent une information complémentaire, sont inscrites provisoirement en 471 à 473 ; elles
// sont imputées « dans les moindres délais possibles » et reclassées en fin d'exercice.
//
// Sens : une ligne au débit du 471 a la banque (512) au crédit, l'argent est sorti ; au crédit du 471, il est entré.
// La banque ou la caisse doit expliquer le montant de la ligne (voir explique) ; au moindre doute, elle reste au cabinet.
//
//   CompteAttente.lit(lu, { jusque })        lu : MoteurFec.lire() ; jusque : rang AAAAMMJJ -> { comptes, lignes, … }
//   CompteAttente.releve(attente, memoire)   note les cases et libellés changés à la main, ligne par ligne
//   CompteAttente.garde(memoire, nouvelle)   les remet sur une nouvelle lecture
//   CompteAttente.rapproche(attente)         solde, lignes envoyées, écart et ce qui l'explique, par compte
//   CompteAttente.lignesClient(attente)      lignes cochées, prêtes pour le client : aucun numéro de compte
//   CompteAttente.classeur(o, logo)          octets du .xlsx (MiniZip, docx.js)
//   CompteAttente.tableauPdf(doc, P, o)      tableau de l'annexe, page après page (pdf.js)
// Montants en centimes ; v = débit − crédit. Lisible par node : scripts/controle-compte-attente.js.
(function (racine) {
  "use strict";
  var F = typeof module !== "undefined" && module.exports ? require("./fec-moteur.js") : null;
  function fec() { return F || racine.MoteurFec; }
  var RACINES = /^47[123]/, BANQUE = /^51[24579]/, CAISSE = /^53/;   // 511 (valeurs à l'encaissement) et 518 n'ont pas encore touché la banque
  var SENS = { sorti: "Sorti de votre banque", recu: "Reçu sur votre banque", caisseSorti: "Sorti de votre caisse", caisseRecu: "Reçu dans votre caisse", autre: "Opération à préciser" };
  // Réponses de la liste déroulante. Excel limite une liste écrite dans la cellule à 255 caractères, virgules comprises.
  var SORTIES = ["Achat pour l'activité", "Salaire ou charges sociales", "Impôt ou taxe", "Remboursement d'emprunt", "Remboursement à un client", "Virement entre mes comptes", "Dépense personnelle", "Autre (à préciser)", "Je ne sais pas"];
  var ENTREES = ["Paiement d'un client", "Remboursement reçu", "Prêt reçu", "Aide ou subvention", "Apport personnel", "Virement entre mes comptes", "Autre (à préciser)", "Je ne sais pas"];
  var AUTRES = ["Achat pour l'activité", "Paiement d'un client", "Remboursement", "Virement entre mes comptes", "Opération personnelle", "Autre (à préciser)", "Je ne sais pas"];
  var DELAI = 10, INDICE = /rejet|retour|annul|impay|extourn|contrepass/i;   // jours entre deux lignes qui se soldent, ou indice dans la seconde
  function reponses(sens) { return /orti/.test(sens) ? SORTIES : sens === "autre" ? AUTRES : ENTREES; }

  function euros(c) { return (Math.abs(c) / 100).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0") + "\u00a0€"; }
  function propre(t) { return String(t || "").replace(/[\u0000-\u001f\s]+/g, " ").trim(); }
  // Libellé proposé au client : sans le numéro d'un compte d'attente du dossier.
  function libelleClient(t, comptes) {
    t = propre(t);
    comptes.forEach(function (c) { t = t.replace(new RegExp("(^|[^0-9A-Za-z])" + c.replace(/[^0-9A-Za-z]/g, "\\$&") + "(?![0-9A-Za-z])", "g"), "$1"); });
    return propre(t).replace(/^[-:–\s]+|[-:–\s]+$/g, "");
  }
  // Ce qui mérite une relecture avant envoi, ou "".
  function aRelire(t) {
    t = String(t || "");
    if (/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,}/i.test(t)) return "un numéro de compte ou de carte";
    if (/@/.test(t) || /(^|\D)0[1-9](?:[ .]?\d{2}){4}(?!\d)/.test(t) || /(\+|(^|\D)00)33[ .]?(\(0\))?[ .]?[1-9](?:[ .]?\d{2}){4}(?!\d)/.test(t)) return "un mail ou un téléphone";
    if (/\d{9,}/.test(t) || /[x*]{4,}/i.test(t)) return "un numéro de compte ou de carte";
    if (/(^|[^\p{L}\p{N}])(M\.?|MR|MME|MLLE|MONSIEUR|MADAME|MADEMOISELLE|DR|DOCTEUR)(?=[ .])/iu.test(t)) return "un nom de personne";
    if (/(^|[^0-9A-Za-z])(40[14]|411|421|455|467|47[1-3]|4[0-7]\d[0-9A-Z]{2,9})(?![0-9A-Za-z])/i.test(t)) return "un numéro de compte comptable";
    if (/(^|[^\p{L}\p{N}])(O\.?D|0D)(?![\p{L}\p{N}])/u.test(t) || /r[ée]gul(aris|\b)|reclass|[àa] voir|en attente/i.test(t)) return "une mention interne";
    return "";
  }

  // Groupes lettrés soldés à la date, compte par compte. Un code repris plus tard dans l'année est séparé par sa date de
  // lettrage. Rend f(ligne) : "" (non lettrée), "solde", "apres" (soldée par une écriture postérieure), "commun" (soldée avec
  // un autre compte d'attente, même code : elle reste visible, car chaque compte garde son solde) ou "partiel".
  function etatLettrage(toutes, jusque) {
    var A = fec(), g = {};
    var cles = function (l) { var d = "\u0001" + A.rang(l.dateLet), c = l.compte + "\u0001" + l.lettrage, t = "tous\u0001" + l.lettrage; return [c, c + d, t, t + d]; };
    toutes.forEach(function (l) {
      if (!l.lettrage) return;
      cles(l).forEach(function (k) {
        var x = g[k] = g[k] || { avant: 0, tout: 0 }, v = l.debit - l.credit;
        x.tout += v; if (A.rang(l.date) <= jusque) x.avant += v;
      });
    });
    return function (l) {
      if (!l.lettrage) return "";
      var x = cles(l).map(function (k) { return g[k]; });
      return !x[0].avant || !x[1].avant ? "solde" : !x[2].avant || !x[3].avant ? "commun" : x.some(function (y) { return !y.tout; }) ? "apres" : "partiel";
    };
  }

  // ---------- Sens de chaque ligne d'attente ----------
  // « Sorti » ou « reçu » n'est affirmé que si l'écriture n'a qu'une lecture possible. Tout autre cas reste au cabinet.
  function valeur(l) { return l.debit - l.credit; }
  function famille(l) { return BANQUE.test(l.compte) ? "banque" : CAISSE.test(l.compte) ? "caisse" : RACINES.test(l.compte) ? "attente" : "autre"; }
  function somme(t) { return t.reduce(function (n, l) { return n + valeur(l); }, 0); }
  function unSeulCompte(t) { return t.every(function (l) { return l.compte === t[0].compte; }); }
  // Une partie de ces lignes fait-elle ce montant ? Au-delà de 4 096 sommes possibles, la question reste sans réponse (null).
  function atteint(lignes, montant) {
    var vues = new Set([0]);
    for (var i = 0; i < lignes.length; i++) {
      Array.from(vues).forEach(function (n) { vues.add(n + valeur(lignes[i])); });
      if (vues.has(montant)) return true;
      if (vues.size > 4096) return null;
    }
    return false;
  }
  // Rend "banque" ou "caisse" si elle explique à coup sûr toutes les lignes d'attente, "doute" sinon, "" sans trésorerie.
  function explique(lignes) {
    var t = lignes.filter(valeur), att = [], treso = [], autres = [];
    t.forEach(function (l) { var q = famille(l); (q === "attente" ? att : q === "autre" ? autres : treso).push(l); });
    if (!treso.length) return "";
    var q = famille(treso[0]);
    if (!att.length || somme(t) || treso.some(function (l) { return famille(l) !== q; })) return "doute";
    var signe = valeur(att[0]) > 0 ? 1 : -1, sens = function (g, n) { return g.every(function (l) { return valeur(l) * n > 0; }); };
    // Attente toute du même sens, trésorerie en face, et au plus les frais de la banque (627 et leur TVA) avec l'attente.
    var frais = autres.every(function (l) { return /^(627|445)/.test(l.compte); }) && autres.some(function (l) { return /^627/.test(l.compte); });
    if (sens(att, signe) && sens(treso, -signe) && (!autres.length || frais && sens(autres, signe))) return q;
    // Une ligne d'attente et une ligne de trésorerie du même montant : aucune partie des autres comptes ne doit pouvoir répondre à la trésorerie.
    if (att.length === 1 && treso.length === 1 && !(valeur(att[0]) + valeur(treso[0])) && atteint(autres, valeur(att[0])) === false) return q;
    // Attente dans les deux sens : un seul compte d'attente, un seul compte de trésorerie, rien d'autre.
    if (!autres.length && unSeulCompte(att) && unSeulCompte(treso)) {
      if (att.length === 2 && treso.length === 1) return q;   // passée au net : reçu 300, sorti 120, banque 180
      var a = att.map(valeur).sort(), b = treso.map(function (l) { return -valeur(l); }).sort();
      if (a.join() === b.join()) return q;                    // expliquée une à une
    }
    return "doute";
  }
  // L'ordre du fichier sépare-t-il les écritures ? Non si tout est trié par compte, ou les débits d'un côté et les crédits de l'autre.
  function ordreSur(t) {
    var monte = true, descend = true, changes = 0;
    for (var i = 1; i < t.length; i++) {
      if (t[i].compte < t[i - 1].compte) monte = false;
      if (t[i].compte > t[i - 1].compte) descend = false;
      if (valeur(t[i]) * valeur(t[i - 1]) < 0) changes++;
    }
    return !monte && !descend && changes > 1;
  }
  // Par ligne d'attente : la réponse d'explique. Un même numéro, ou un même jour sans numéro, peut réunir plusieurs écritures :
  // si l'ensemble laisse un doute et que l'ordre est sûr, il est coupé là où le solde courant revient à zéro.
  function tresorerie(toutes, cle) {
    var par = new Map(), rendu = new Map(), pose = function (t, q) { t.forEach(function (l) { rendu.set(l, q); }); };
    toutes.forEach(function (l) { var k = cle(l); if (!par.has(k)) par.set(k, []); par.get(k).push(l); });
    par.forEach(function (groupe) {
      var t = groupe.filter(valeur), q = explique(t), parts = [], g = [], s = 0;
      pose(t, q);
      if (q !== "doute" || !t.some(function (l) { return famille(l) === "attente"; }) || !ordreSur(t)) return;
      t.forEach(function (l) { g.push(l); s += valeur(l); if (!s) { parts.push(g); g = []; } });
      if (parts.length < 2) return;
      parts.forEach(function (p) {
        var att = p.filter(function (l) { return famille(l) === "attente"; });
        if (!att.length) return;
        var r = explique(p);
        if (r && r !== "doute") {
          // Ailleurs dans l'ensemble, d'autres comptes peuvent répondre à cette trésorerie : doute.
          var dedans = new Set(p), ailleurs = t.filter(function (l) { return !dedans.has(l) && famille(l) === "autre"; });
          if (att.map(valeur).concat(somme(att)).some(function (m) { return ailleurs.some(function (l) { return valeur(l) === m; }) || atteint(ailleurs, m); })) r = "doute";
        }
        pose(p, r);
      });
    });
    return function (l) { return rendu.get(l) || ""; };
  }

  function lit(lu, o) {
    var A = fec(), clo = A.ecrituresCloture(lu.lignes), toutes = A.sansCloture(lu.lignes, clo), jusque = o.jusque;
    var cle = function (l) { return l.num ? A.cleEcriture(l) : clo.cle(l); };
    var treso = tresorerie(toutes, cle);
    var attente = toutes.filter(function (l) { return RACINES.test(l.compte); });
    var lettre = etatLettrage(attente, jusque), avant = attente.filter(function (l) { return A.rang(l.date) <= jusque; });
    var comptes = A.balance(avant).map(function (b) { return { compte: b.compte, libelle: propre(b.libelle), debit: b.debit, credit: b.credit, lettrees: 0 }; });
    var parCompte = {}, numeros = comptes.map(function (c) { return c.compte; }), vues = {};
    comptes.forEach(function (c) { parCompte[c.compte] = c; });

    var lignes = [];
    avant.slice().sort(function (a, b) { return A.rang(a.date) - A.rang(b.date) || a.ligne - b.ligne; }).forEach(function (l) {
      var v = l.debit - l.credit, etat = lettre(l);
      if (etat === "solde") { parCompte[l.compte].lettrees++; return; }
      if (!v) return;
      var an = A.estAN(l), t = an ? "" : treso(l), sens = t === "banque" ? v > 0 ? "sorti" : "recu" : t === "caisse" ? v > 0 ? "caisseSorti" : "caisseRecu" : "autre";
      // Repère stable d'une lecture à l'autre : deux lignes identiques se distinguent par leur rang.
      var id = [l.compte, A.rang(l.date), l.journal, l.num, l.piece, v, propre(l.libelle)].join("|");
      vues[id] = (vues[id] || 0) + 1;
      var x = { id: id + "|" + vues[id], compte: l.compte, rang: A.rang(l.date), origine: propre(l.libelle), libelle: libelleClient(l.libelle, numeros), v: v, sens: sens, an: an, doute: t === "doute", imputation: !an && !t, nature: "demande", motif: "", coche: true };
      if (etat === "apres") { x.nature = "solde"; x.motif = "Lettrée par une écriture passée après cette date"; }
      else if (etat === "commun") { x.nature = "solde"; x.motif = "Soldée avec un autre compte d'attente, même lettrage"; }
      else if (etat === "partiel") x.motif = "Lettrage incomplet à cette date";
      lignes.push(x);
    });

    // Lignes qui se soldent, dans un même compte : même montant en sens inverse, à DELAI jours au plus entre deux
    // mouvements de banque, sans limite si la seconde est une imputation (ni banque ni caisse) ou porte un indice (rejet, retour, annulation). Sans autant de lignes au débit qu'au crédit, on ne sait pas
    // lesquelles se répondent : elles restent toutes proposées, avec une mention.
    var no = 0, lies = function (d, c) {
      var tot = d.rang <= c.rang ? d : c, tard = tot === d ? c : d, ecart = numeroJour(tard.rang) - numeroJour(tot.rang);
      return ecart <= DELAI || tard.imputation || INDICE.test(tard.origine);
    };
    comptes.forEach(function (c) {
      var siennes = lignes.filter(function (x) { return x.compte === c.compte; }), libres = siennes.filter(function (x) { return x.nature === "demande"; }), par = {};
      // Compte à zéro : seulement quand des écritures sans banque soldent des mouvements tous de même sens.
      var od = siennes.filter(function (x) { return x.sens === "autre"; }), tr = siennes.filter(function (x) { return x.sens !== "autre"; });
      if (od.length && tr.length && c.debit === c.credit && tr.every(function (x) { return x.v * tr[0].v > 0; }) && od.every(function (x) { return x.v * tr[0].v < 0; }))
        libres.forEach(function (x) { x.nature = "solde"; x.motif = "Le compte est à zéro à cette date"; });
      libres.forEach(function (x) { var m = Math.abs(x.v); (par[m] = par[m] || { d: [], c: [] })[x.v > 0 ? "d" : "c"].push(x); });
      Object.keys(par).forEach(function (m) {
        var g = par[m], vus = [];
        g.d.forEach(function (depart) {
          if (vus.indexOf(depart) !== -1) return;
          // Toutes les lignes reliées de proche en proche.
          var d = [], cr = [], file = [depart]; vus.push(depart);
          while (file.length) {
            var x = file.pop(); (x.v > 0 ? d : cr).push(x);
            (x.v > 0 ? g.c : g.d).forEach(function (y) { if (vus.indexOf(y) === -1 && (x.v > 0 ? lies(x, y) : lies(y, x))) { vus.push(y); file.push(y); } });
          }
          if (!cr.length) { if (g.c.length && depart.nature === "demande" && !depart.motif) depart.motif = "Même montant en sens inverse à une autre date : à vérifier"; return; }
          var tri = function (a, b) { return a.rang - b.rang; }, tous = d.concat(cr);
          d.sort(tri); cr.sort(tri);
          if (d.length !== cr.length || !d.every(function (x, k) { return lies(x, cr[k]); })) {
            tous.forEach(function (x) { if (x.nature === "demande") x.motif = d.length + " au débit et " + cr.length + " au crédit pour ce montant : à vérifier"; });
            return;
          }
          no++;
          var pres = d.every(function (x, k) { return Math.abs(numeroJour(x.rang) - numeroJour(cr[k].rang)) <= DELAI; });
          tous.forEach(function (x) { x.groupe = no; x.nature = "solde"; x.motif = "Même montant en sens inverse, " + (pres ? "à " + DELAI + " jours au plus" : tous.some(function (x) { return x.imputation; }) ? "imputation sans banque" : "libellé de rejet, retour ou annulation") + " : à vérifier"; });
        });
      });
    });
    lignes.forEach(function (x) {
      if (x.nature === "demande" && x.sens === "autre") {
        x.nature = "interne";
        x.motif = x.an ? "Report de l'exercice précédent : date d'origine inconnue" : x.doute ? "La banque ou la caisse de l'écriture n'explique pas ce montant" : "Ni banque ni caisse en face dans l'écriture";
      }
      delete x.doute; delete x.imputation;
      x.coche = x.nature === "demande";
    });
    return { comptes: comptes, lignes: lignes, rejets: lu.rejets.length, cloture: clo.ecritures };
  }

  // Choix faits à la main, par ligne : { repère: { coche, libelle } }. Ils restent quand une lecture à une autre date ne
  // montre plus la ligne, et reviennent avec elle.
  function releve(attente, memoire) {
    ((attente && attente.lignes) || []).forEach(function (x) {
      if (!x.choisi && !x.corrige) return;
      var m = memoire[x.id] = {};
      if (x.choisi) m.coche = x.coche;
      if (x.corrige) m.libelle = x.libelle;
    });
    return memoire;
  }
  function garde(memoire, nouvelle) {
    var n = 0;
    nouvelle.lignes.forEach(function (x) {
      var a = Object.prototype.hasOwnProperty.call(memoire || {}, x.id) ? memoire[x.id] : null;
      if (!a) return;
      if (typeof a.coche === "boolean") { x.coche = a.coche; x.choisi = true; }
      if (typeof a.libelle === "string") { x.libelle = a.libelle; x.corrige = true; }
      n++;
    });
    return n;
  }
  // Empreinte du contenu d'un fichier, pour reconnaître le même FEC rouvert.
  function empreinte(t) {
    var a = 0xdeadbeef, b = 0x41c6ce57;
    for (var i = 0; i < t.length; i++) { var c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    return t.length + "-" + (a >>> 0).toString(36) + (b >>> 0).toString(36);
  }

  // Par compte : solde = lignes envoyées + lignes non envoyées (par raison) + lignes introuvables (toujours zéro, sauf anomalie).
  function rapproche(attente) {
    var somme = function (l) { return { n: l.length, v: l.reduce(function (t, x) { return t + x.v; }, 0), d: l.reduce(function (t, x) { return t + Math.max(0, x.v); }, 0), c: l.reduce(function (t, x) { return t + Math.max(0, -x.v); }, 0) }; };
    var calcule = function (compte, libelle, debit, credit, l) {
      var non = function (n) { return somme(l.filter(function (x) { return !x.coche && x.nature === n; })); };
      var r = { compte: compte, libelle: libelle, debit: debit, credit: credit, solde: debit - credit, envoye: somme(l.filter(function (x) { return x.coche; })),
                soldees: non("solde"), internes: non("interne"), decochees: non("demande") };
      r.ecart = r.solde - r.envoye.v;
      r.introuvable = r.ecart - r.soldees.v - r.internes.v - r.decochees.v;
      return r;
    };
    var t = attente.comptes.map(function (c) { return calcule(c.compte, c.libelle, c.debit, c.credit, attente.lignes.filter(function (x) { return x.compte === c.compte; })); });
    var s = function (k) { return attente.comptes.reduce(function (n, c) { return n + c[k]; }, 0); };
    return { comptes: t, total: calcule("", "Total", s("debit"), s("credit"), attente.lignes) };
  }

  function jour(r) { var d = function (n) { return (n < 10 ? "0" : "") + n; }; return d(r % 100) + "/" + d(Math.floor(r / 100) % 100) + "/" + Math.floor(r / 10000); }
  function lignesClient(attente) {
    return ((attente && attente.lignes) || []).filter(function (x) { return x.coche; }).map(function (x, k) { return [x, k]; })
      .sort(function (a, b) { return a[0].rang - b[0].rang || a[1] - b[1]; })
      .map(function (p, k) { var x = p[0]; return { no: k + 1, rang: x.an ? 0 : x.rang, date: x.an ? "Avant le " + jour(x.rang) : jour(x.rang), libelle: propre(x.libelle) || "(sans libellé)", sens: x.sens, sensDit: SENS[x.sens], montant: Math.abs(x.v) }; });
  }

  // Relecture d'une liste enregistrée : forme vérifiée, ou null.
  function choixSurs(c) {
    var s = {};
    Object.keys(c && typeof c === "object" ? c : {}).forEach(function (k) {
      if (k.slice(0, 2) !== "s:" || !c[k] || typeof c[k] !== "object") return;
      s[k] = {};
      Object.keys(c[k]).forEach(function (id) {
        var m = c[k][id]; if (id.indexOf("|") === -1 || !m || typeof m !== "object") return;
        s[k][id] = {};
        if (typeof m.coche === "boolean") s[k][id].coche = m.coche;
        if (typeof m.libelle === "string") s[k][id].libelle = m.libelle;
      });
    });
    return s;
  }
  function valide(a) {
    if (!a || typeof a !== "object" || !Array.isArray(a.lignes) || !Array.isArray(a.comptes)) return null;
    var ent = function (n) { return Math.round(Number(n)) || 0; };
    return { nom: String(a.nom || ""), siren: String(a.siren || ""), nomme: !!a.nomme, empreinte: String(a.empreinte || ""), dossier: a.dossier && typeof a.dossier === "object" ? { nom: String(a.dossier.nom || ""), siren: String(a.dossier.siren || "") } : null, choix: choixSurs(a.choix), fin: ent(a.fin), date: ent(a.date), rejets: ent(a.rejets), cloture: ent(a.cloture),
      comptes: a.comptes.map(function (c) { return { compte: String(c.compte), libelle: String(c.libelle || ""), debit: ent(c.debit), credit: ent(c.credit), lettrees: ent(c.lettrees) }; }),
      lignes: a.lignes.filter(function (x) { return x && ent(x.v) && ent(x.rang); }).map(function (x) {
        return { id: String(x.id), compte: String(x.compte), rang: ent(x.rang), origine: String(x.origine || ""), libelle: String(x.libelle || ""), v: ent(x.v), sens: SENS[x.sens] ? x.sens : "autre", an: !!x.an,
                 nature: /^(demande|solde|interne)$/.test(x.nature) ? x.nature : "interne", motif: String(x.motif || ""), groupe: ent(x.groupe), coche: !!x.coche, choisi: !!x.choisi, corrige: !!x.corrige };
      }) };
  }

  // ---------- Classeur Excel pour le client ----------
  // o : { client, date, retour, lignes: lignesClient() }. Aucun total : chaque montant n'y figure qu'une fois.
  var XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', NS = "http://schemas.openxmlformats.org/";
  var TITRES = ["N°", "Date", "Libellé de l'opération", "Sens", "Montant", "C'était quoi ?", "Commentaire"], LARGEURS = [6, 13, 48, 24, 15, 32, 42];
  function xml(v) { return String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function numeroJour(r) { return Date.UTC(Math.floor(r / 10000), Math.floor(r / 100) % 100 - 1, r % 100) / 86400000 + 25569; }
  function styles() {
    var police = function (taille, gras, couleur) { return "<font>" + (gras ? "<b/>" : "") + '<sz val="' + taille + '"/>' + (couleur ? '<color rgb="FF' + couleur + '"/>' : "") + '<name val="Arial"/></font>'; };
    var fond = function (c) { return '<fill><patternFill patternType="solid"><fgColor rgb="FF' + c + '"/></patternFill></fill>'; };
    var cote = function (n) { return "<" + n + ' style="thin"><color rgb="FFC9CDDA"/></' + n + ">"; };
    var xf = function (p, f, b, nf, align) { return '<xf numFmtId="' + nf + '" fontId="' + p + '" fillId="' + f + '" borderId="' + b + '" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment ' + align + "/></xf>"; };
    var gauche = 'vertical="center" horizontal="left" indent="1" wrapText="1"';
    // 0 normal ; 1 titre ; 2 sous-titre ; 3 consigne ; 4 en-tête ; 5 texte ; 6 date ; 7 montant ; 8 réponse à donner ; 9 numéro
    return XML + '<styleSheet xmlns="' + NS + 'spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;€&quot;"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts>' +
      '<fonts count="5">' + police(10) + police(16, true, "1B2350") + police(11, true, "1B2350") + police(10, true, "FFFFFF") + police(10, true) + "</fonts>" +
      '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' + fond("1B2350") + fond("FFF9E5") + "</fills>" +
      '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>' + ["left", "right", "top", "bottom"].map(cote).join("") + "<diagonal/></border></borders>" +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="10"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      xf(1, 0, 0, 0, 'vertical="bottom" horizontal="left"') + xf(2, 0, 0, 0, 'vertical="center" horizontal="left"') + xf(0, 0, 0, 0, gauche) + xf(3, 2, 1, 0, gauche) + xf(0, 0, 1, 0, gauche) +
      xf(0, 0, 1, 165, 'vertical="center" horizontal="center"') + xf(4, 0, 1, 164, 'vertical="center" horizontal="right"') + xf(0, 3, 1, 0, gauche) + xf(0, 0, 1, 0, 'vertical="center" horizontal="center"') +
      '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  }
  function classeur(o, logo) {
    var consignes = ["Pour chaque ligne, choisissez votre réponse dans la colonne « C'était quoi ? ». Une précision utile se note dans « Commentaire ».",
                     "Si vous avez la facture ou le reçu, joignez-le à votre retour." + (o.retour ? " Retour souhaité pour le " + o.retour + "." : "")];
    var t = function (a, s, v) { return '<c r="' + a + '" s="' + s + '" t="inlineStr"><is><t xml:space="preserve">' + xml(v) + "</t></is></c>"; };
    var fusions = [], rangs = [], L = "ABCDEFG", large = function (no, s, v, haut) { fusions.push("A" + no + ":G" + no); rangs.push('<row r="' + no + '"' + (haut ? ' ht="' + haut + '" customHeight="1"' : "") + ">" + t("A" + no, s, v) + "</row>"); };
    large(1, 1, "Opérations à expliquer");
    large(2, 2, (o.client ? o.client + ", au " : "Au ") + o.date, 20);
    large(3, 3, consignes[0], 18); large(4, 3, consignes[1], 18);
    var TETE = 6, plages = {};
    rangs.push('<row r="' + TETE + '" ht="24" customHeight="1">' + TITRES.map(function (x, k) { return t(L[k] + TETE, 4, x); }).join("") + "</row>");
    o.lignes.forEach(function (l, k) {
      var no = TETE + 1 + k, haut = 6 + 14 * Math.max(1, Math.ceil(l.libelle.length / 40));
      var genre = reponses(l.sens) === SORTIES ? "s" : l.sens === "autre" ? "a" : "e", p = plages[genre] = plages[genre] || [], d = p[p.length - 1];
      if (d && d[1] === no - 1) d[1] = no; else p.push([no, no]);
      rangs.push('<row r="' + no + '" ht="' + Math.max(24, haut) + '" customHeight="1"><c r="A' + no + '" s="9"><v>' + l.no + "</v></c>" +
        (l.rang ? '<c r="B' + no + '" s="6"><v>' + numeroJour(l.rang) + "</v></c>" : t("B" + no, 5, l.date)) + t("C" + no, 5, l.libelle) + t("D" + no, 5, l.sensDit) +
        '<c r="E' + no + '" s="7"><v>' + l.montant / 100 + '</v></c><c r="F' + no + '" s="8"/><c r="G' + no + '" s="8"/></row>');
    });
    var listes = [["s", SORTIES], ["e", ENTREES], ["a", AUTRES]].filter(function (x) { return plages[x[0]]; }).map(function (x) {
      return '<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" errorTitle="Réponse" error="Choisissez une réponse de la liste, puis précisez dans « Commentaire »." sqref="' +
        plages[x[0]].map(function (p) { return "F" + p[0] + ":F" + p[1]; }).join(" ") + '"><formula1>"' + xml(x[1].join(",")) + '"</formula1></dataValidation>';
    });
    var feuille = XML + '<worksheet xmlns="' + NS + 'spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0">' +
      '<pane ySplit="' + TETE + '" topLeftCell="A' + (TETE + 1) + '" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="F' + (TETE + 1) + '" sqref="F' + (TETE + 1) + '"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>' +
      LARGEURS.map(function (w, k) { return '<col min="' + (k + 1) + '" max="' + (k + 1) + '" width="' + w + '" customWidth="1"/>'; }).join("") + "</cols><sheetData>" + rangs.join("") + "</sheetData>" +
      '<mergeCells count="' + fusions.length + '">' + fusions.map(function (f) { return '<mergeCell ref="' + f + '"/>'; }).join("") + "</mergeCells>" +
      (listes.length ? '<dataValidations count="' + listes.length + '">' + listes.join("") + "</dataValidations>" : "") +
      '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;R&amp;8Page &amp;P / &amp;N</oddFooter></headerFooter></worksheet>';
    var REL = NS + "officeDocument/2006/relationships", MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
    var liens = function (l) { return XML + '<Relationships xmlns="' + NS + 'package/2006/relationships">' + l.map(function (y, k) { return '<Relationship Id="rId' + (k + 1) + '" Type="' + REL + "/" + y[0] + '" Target="' + y[1] + '"/>'; }).join("") + "</Relationships>"; };
    return racine.MiniZip.creer()
      .ajoute("[Content_Types].xml", XML + '<Types xmlns="' + NS + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="' + MIME + 'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="' + MIME + 'worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="' + MIME + 'styles+xml"/></Types>')
      .ajoute("_rels/.rels", liens([["officeDocument", "xl/workbook.xml"]]))
      .ajoute("xl/workbook.xml", XML + '<workbook xmlns="' + NS + 'spreadsheetml/2006/main" xmlns:r="' + REL + '"><sheets><sheet name="À expliquer" sheetId="1" r:id="rId1"/></sheets>' +
        "<definedNames><definedName name=\"_xlnm.Print_Titles\" localSheetId=\"0\">'À expliquer'!$" + TETE + ":$" + TETE + "</definedName></definedNames></workbook>")
      .ajoute("xl/_rels/workbook.xml.rels", liens([["worksheet", "worksheets/sheet1.xml"], ["styles", "styles.xml"]]))
      .ajoute("xl/styles.xml", styles())
      .ajoute("xl/worksheets/sheet1.xml", feuille)
      .logoClasseur(logo).octets();
  }

  // ---------- Tableau de l'annexe du PDF ----------
  // o : { lignes, x, largeur, bas, page: fonction qui ouvre une page et rend la hauteur de départ, fort (couleur des titres), texte, filet }.
  var CONSIGNE = "Pour chaque ligne, notez votre réponse dans la colonne « C'était quoi ? » et joignez la facture ou le reçu si vous l'avez.";
  function tableauPdf(doc, P, o) {
    var parts = [0.045, 0.115, 0.27, 0.125, 0.135, 0.155, 0.155], x = [], X = o.x, T = 8.5, y;
    parts.forEach(function (p) { x.push(X); X += p * o.largeur; });
    var l = function (k) { return parts[k] * o.largeur - 8; };
    // Un mot plus large que sa colonne (référence bancaire) est coupé.
    var coupe = function (t, max) {
      var r = [];
      P.couper(t, max, T).forEach(function (m) {
        while (P.largeur(m, T) > max && m.length > 1) { var n = m.length - 1; while (n > 1 && P.largeur(m.slice(0, n), T) > max) n--; r.push(m.slice(0, n)); m = m.slice(n); }
        r.push(m);
      });
      return r;
    };
    var tete = function () {
      TITRES.forEach(function (t, k) { t = k === 2 ? "Libellé" : t; doc.texte(k === 4 ? x[k] + l(k) + 4 : x[k] + 2, y + 10, t, { taille: 8, gras: true, couleur: o.fort, align: k === 4 ? "droite" : undefined }); });
      y += 16;
      doc.trait(o.x, y, o.x + o.largeur, y, o.fort, 0.8);
    };
    var ouvre = function () { y = o.page(); };
    ouvre();
    y = doc.paragraphe(o.x, y + 10, o.largeur, CONSIGNE, { taille: 9, couleur: o.texte }) + 2;
    tete();
    o.lignes.forEach(function (li) {
      var lib = coupe(li.libelle, l(2)), sens = coupe(li.sensDit, l(3)), date = coupe(li.date, l(1)), h = Math.max(30, 10 + 11 * Math.max(lib.length, sens.length, date.length));
      if (y + h > o.bas) { ouvre(); tete(); }
      doc.texte(x[0] + 2, y + 14, li.no, { taille: T, couleur: o.texte });
      [[1, date], [2, lib], [3, sens]].forEach(function (c) { c[1].forEach(function (m, k) { doc.texte(x[c[0]] + 2, y + 14 + 11 * k, m, { taille: T, couleur: o.texte }); }); });
      doc.texte(x[4] + l(4) + 4, y + 14, euros(li.montant), { taille: T, gras: true, couleur: o.texte, align: "droite" });
      doc.cadre(x[5] + 1, y + 3, parts[5] * o.largeur - 3, h - 6, o.filet, 0.6).cadre(x[6] + 1, y + 3, parts[6] * o.largeur - 2, h - 6, o.filet, 0.6);
      y += h;
      doc.trait(o.x, y, o.x + o.largeur, y, o.filet, 0.5);
    });
  }

  var api = { lit: lit, releve: releve, garde: garde, empreinte: empreinte, DELAI: DELAI, rapproche: rapproche, lignesClient: lignesClient, valide: valide, aRelire: aRelire, reponses: reponses, classeur: classeur, tableauPdf: tableauPdf, euros: euros, jour: jour, SENS: SENS, TITRES: TITRES, CONSIGNE: CONSIGNE };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; racine = globalThis; }
  else racine.CompteAttente = api;
})(typeof window !== "undefined" ? window : this);
