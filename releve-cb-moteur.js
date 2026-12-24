/* Relevé de carte à débit différé : lecture du relevé mensuel des paiements par carte
   et écriture de solde du compte d'attente.

   Les paiements par carte à débit différé sont regroupés par la banque et débités en une fois
   (fin de mois). Chaque achat est passé, avec sa pièce, au crédit du compte d'attente des
   paiements par carte (467CB) ; le débit de la banque est imputé, depuis le relevé de compte, au
   débit du compte du relevé (467RELCB). Le relevé de carte solde l'un par l'autre :
   débit 467CB, une ligne par paiement (lettrage avec la pièce d'achat) ;
   crédit 467RELCB du total débité (lettrage avec la ligne de banque).

   lire(lignes) -> { reconnu, banque, dateReleve, debit: { date, montant }, cartes: [{ numero, porteur }],
                     paiements: [{ date, commercant, lieu, montant, carte, devise }], alertes }
   Formats lus : relevés PDF des banques (« CB*3670 », « 02/10/26 AMAZON … 19,35 € ») et page « Espace
   personnel » du Crédit Mutuel / CIC imprimée en PDF (« Carte Business 5137 42xx xxxx 6425 … »,
   « Prélevé fin novembre 2026 : », achats signés « -525,00 EUR », remboursements « +727,76 EUR »).
   Montants en centimes ; un remboursement (avoir du commerçant) est un montant négatif.
   ecritures(donnees, options) -> lignes au format de M.rendre. */
(function () {
  "use strict";

  function deux(n) { return (n < 10 ? "0" : "") + n; }
  function simple(t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
  function centimes(t) {
    var s = String(t).replace(/[\s  €]/g, "").replace(/EUR$/i, "");
    var neg = /^-/.test(s) || /-$/.test(s);
    s = s.replace(/^-|-$/g, "");
    if (/^\d{1,3}(\.\d{3})+,\d{2}$/.test(s)) s = s.replace(/\./g, "");
    if (!/^\d+[,.]\d{2}$/.test(s)) return null;
    var c = Math.round(parseFloat(s.replace(",", ".")) * 100);
    return neg ? -c : c;
  }
  function annee(a) { a = parseInt(a, 10); return a < 100 ? 2000 + a : a; }
  function date(j, m, a) {
    var d = { a: annee(a), m: parseInt(m, 10), j: parseInt(j, 10) };
    return existe(d) ? d : null;
  }
  // Date du calendrier : ni 31/09, ni 29/02 hors année bissextile.
  function existe(d) { return d.m >= 1 && d.m <= 12 && d.j >= 1 && d.j <= new Date(Date.UTC(d.a, d.m, 0)).getUTCDate(); }
  function jourDe(d) { return Date.UTC(d.a, d.m - 1, d.j) / 864e5; }
  function memeDate(a, b) { return a && b && a.a === b.a && a.m === b.m && a.j === b.j; }

  // Montant avec ou sans séparateur de milliers (« 4 858,07 », « 4.858,07 », « 4858,07 »).
  var MONTANT = "([-+]\\s?)?(\\d{1,3}(?:[ \\u00a0\\u202f.]\\d{3})+,\\d{2}|\\d+,\\d{2})\\s*(?:€|EUR)?\\s*(-|CR|CREDIT|CRÉDIT)?";
  // Montant en fin de ligne, pris en entier : jamais la fin d'un nombre plus long ni l'année d'une date.
  var RE_MONTANT_FIN = new RegExp("(?:^|[^\\d.,/])" + MONTANT + "\\s*$", "i");
  function crediteur(suffixe) { return /^(CR|CREDIT|CRÉDIT|-)$/i.test(suffixe || ""); }
  // Ligne datée qui n'est pas un paiement : « TOTAL », « SOLDE AU… », « REPORT DU… ». Un commerçant
  // dont le nom commence ainsi (« TOTAL ENERGIES », « REPORTAGE PHOTO ») reste un paiement.
  var RE_LIGNE_TOTAL = /^(total|solde|report)\s*(?:$|:|(?:de|des|du|au|a|en|cb|carte|cartes|general|mensuel|debit|debite|credit|debiteur|crediteur|operations|paiements|achats|precedent|anterieur|ancien|nouveau|releve|compte|periode|mois)\b)/;
  // Date du paiement, l'année facultative. Une année sur quatre chiffres peut être collée au
  // commerçant (Crédit Mutuel, CIC : « 17/11/20262CO COM BITDEFEN ») ; sur deux chiffres, une
  // espace suit toujours.
  var RE_PAIEMENT = new RegExp("^\\s*(\\d{2})[/.](\\d{2})(?:[/.](\\d{4})\\s*|[/.](\\d{2})\\s+|\\s+)(.+?)\\s+" + MONTANT + "\\s*$", "i");
  // Carte de l'espace personnel Crédit Mutuel / CIC : « Carte Business 5137 42xx xxxx 6425 M COIFFARD ARTHUR -3 386,25 EUR ».
  var RE_CARTE_CM = new RegExp("^carte\\b.*?\\d{4}\\s*\\d{2}[x*]{2}\\s*[x*]{4}\\s*(\\d{4})\\s+(.*?)(?:\\s+" + MONTANT + ")?\\s*$", "i");
  var MOIS_LUS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
  var RE_CARTE = /\bCB\s*\*\s*(\d{4})\b\s*(.*)$/i;
  // Numéro masqué ou entier (« carte n° 4974 XXXX XXXX 1234 ») : la carte est désignée par ses quatre
  // derniers chiffres, jamais par les premiers, communs aux cartes d'une même banque.
  // Quatre chiffres suivis d'euros ou de centimes sont un montant (« plafond de votre carte : 3000 € »), et suivis du
  // prix de l'appel un téléphone (« votre carte : 3225 (service gratuit) »).
  var RE_CARTE2 = /\bcarte\s*(?:n°|no|numero|numéro)?\s*:?\s*(?:\d{4}(?:[\s.-]?[\dx*•]{4}){2}[\s.-]?|\d{4,6}[\s.-]*[x*•][x*•\s.-]*|[x*•\s]*)(\d{4})\b(?![\s.]*\d{2}[\s.]\d{2}[\s.]\d{2}\b)(?![.,]\d|\s*(?:€|eur(?:os?)?\b)|\s*\(?\s*(?:service\s+(?:gratuit|\d)|prix\b|appel\b))\s*(.*)$/i;
  // Autres intitulés, avec le réseau ou la gamme avant le numéro : « Carte Visa n° 4974 XXXX XXXX 1234 »,
  // « CB n° 4974 XXXX XXXX 1234 », « Carte Business *1234 », « Carte se terminant par 1234 ». Un texte libre
  // n'est admis que devant un numéro masqué ou entier : « carte perdue : appelez le numéro 3639 » n'en est pas un.
  var RE_CARTE3 = new RegExp("\\b(?:carte|cb)\\b(?:[^\\d*•]{0,40}?(?:\\d{4}(?:[\\s.-]?[\\dx*•]{4}){2}[\\s.-]?|\\d{4,6}[\\s.-]*[x*•][x*•\\s.-]*|(?:[*•]|x{3,})[x*•\\s.-]*|(?:termin|finiss)[a-zé]*\\s+par\\s*:?\\s*)" +
    "|(?:\\s+(?:visa|mastercard|cb|bancaire|bleue|business|affaires|corporate|gold|premier|classic|platinum|infinite|world|elite))*\\s*(?:n°|no|num[eé]ro)\\s*:?\\s*)(\\d{4})\\b(?!\\s*[\\dx*•])(?![.,]\\d|\\s*(?:€|eur(?:os?)?\\b)|\\s*\\(?\\s*(?:service\\s+(?:gratuit|\\d)|prix\\b|appel\\b))\\s*(.*)$", "i");
  // Carte désignée par un texte : { numero, porteur }, ou null. Quatre chiffres suivis d'autres paires sont un
  // téléphone (« service carte 0969 39 12 34 »), et une année nue dans une phrase n'est pas un numéro (« relevé de carte 2026 »).
  function carteDe(t) {
    var m = t.match(RE_CARTE);
    if (m) return { numero: m[1], porteur: m[2].trim() };
    m = t.match(RE_CARTE2);
    if (m && m.index && /^carte\s*:?\s*20\d{2}\b/i.test(m[0])) m = null;
    m = m || t.match(RE_CARTE3);
    // Numéro nu : une phrase de service (« Assistance carte 3639 ») ou un plafond (« Plafond carte : 3000 par mois »)
    // porte un téléphone ou un montant.
    if (m && !/\d{4}[\s.-]?[\dx*•]|[*•]|x{3}/i.test(m[0].slice(0, m[0].length - m[2].length)) &&
      (/\b(plafonds?|assistance|opposition|perte|vol|urgence|tel|telephone|appel|appelez|contact|service)\b/.test(simple(t.slice(0, m.index))) || /^par\s+(jour|semaine|mois|an)\b/i.test(m[2]))) m = null;
    return m ? { numero: m[1], porteur: m[2].replace(/^[-:\s]+/, "").trim() } : null;
  }
  // Carte nommée par une ligne de débit (« Montant débité carte n° 4974 XXXX XXXX 1234 : 20,00 »), jamais le
  // numéro du compte débité.
  function carteDuDebit(t) {
    var c = carteDe(t), i = t.search(/\b(?:carte|cb)\b/i);
    return c && !/\bcompte\b/i.test(t.slice(i, t.lastIndexOf(c.numero))) ? c.numero : "";
  }

  function lire(lignes) {
    var r = { reconnu: false, banque: "", dateReleve: null, debit: null, cartes: [], paiements: [], alertes: [], totalLu: null };
    var carte = null, dernier = null, annonce = false;
    // Relevé à montants signés (espace personnel Crédit Mutuel / CIC) : un achat y est écrit
    // « -525,00 EUR » et un remboursement « +727,76 EUR », à l'inverse de la convention du moteur.
    var signeBanque = false, totauxCartes = {}, debitMoins = false, debitPlus = false, totalSigne = "", totaux = [], sansAnnee = [];
    var signes = [], debits = [], preleves = false, masqueCM = false, periodeCM = false, ligneCarte = false, debitEnTete = false;
    // Carte en cours. Un débit annoncé juste avant peut être le sien : gardé dans « suivante ».
    var ouvreCarte = function () { debits.forEach(function (x) { if (!x.suivante) x.suivante = carte.numero; }); };
    var poseCarte = function (c) {
      var connue = r.cartes.filter(function (x) { return x.numero === c.numero; })[0];
      carte = c;
      if (!connue) r.cartes.push(c);
      else if (!connue.porteur) connue.porteur = c.porteur;
    };
    (lignes || []).forEach(function (brute) {
      var l = String(brute).replace(/ /g, " ").trim();
      if (!l) return;
      var s = simple(l);
      if (/releve .*(carte|cb)|operations par carte|debit differe/.test(s)) annonce = true;
      if (!r.banque) {
        if (/banque populaire|\bbpalc\b/.test(s)) r.banque = "Banque Populaire";
        else if (/credit agricole/.test(s)) r.banque = "Crédit Agricole";
        else if (/credit mutuel/.test(s)) r.banque = "Crédit Mutuel";
        else if (/\bcic\b/.test(s)) r.banque = "CIC";
        else if (/societe generale/.test(s)) r.banque = "Société Générale";
        else if (/\bbnp\b/.test(s)) r.banque = "BNP Paribas";
        else if (/caisse d.epargne/.test(s)) r.banque = "Caisse d'Epargne";
        else if (/\blcl\b/.test(s)) r.banque = "LCL";
      }
      var m;
      // Date du relevé : « relevé mensuel d'opérations par carte bancaire au 30/10/2026 ».
      if (!r.dateReleve && /releve/.test(s) && (m = l.match(/\bau\s+(\d{2})\/(\d{2})\/(\d{4})/i))) r.dateReleve = date(m[1], m[2], m[3]);
      // Débit en compte : « débit passé à votre compte le 30/10/2026 pour un total de 4 858,07 € ».
      if (/debit .*compte|preleve .*compte|sera debite|montant debite|total debite/.test(s)) {
        var md = l.match(/(\d{2})\/(\d{2})\/(\d{2,4})/), mm = l.match(RE_MONTANT_FIN);
        if (mm) {
          r.debit = { date: md ? date(md[1], md[2], md[3]) : null, montant: centimes(mm[2]) * (/^CR/i.test(mm[3] || "") ? -1 : 1) };
          debitMoins = (mm[1] || "").trim() === "-" || mm[3] === "-";
          debitPlus = (mm[1] || "").trim() === "+";
          var cd = carteDuDebit(l.slice(0, mm.index));
          // Débit nommant sa carte avant tout paiement : il sert d'en-tête aux paiements qui le suivent, comme
          // les débits suivants tant que le relevé n'a pas d'autre ligne de carte.
          if (cd && !ligneCarte && (!r.paiements.length || debitEnTete)) { debitEnTete = true; poseCarte({ numero: cd, porteur: "" }); }
          // Débit nommant sa carte après des paiements sans carte : égal à leur somme, il ferme leur section.
          else if (cd && !ligneCarte) {
            var sansCarte = r.paiements.filter(function (p) { return !p.carte; });
            // Débits groupés à la fin : un débit déjà resté sans paiements montre que ceux-ci ne sont pas au suivant.
            var enAttente = debits.some(function (x) { return x.nomme && x.montant && x.carte !== cd && !r.cartes.some(function (y) { return y.numero === x.carte; }); });
            if (sansCarte.length && !enAttente && Math.abs(somme(sansCarte)) === Math.abs(r.debit.montant)) {
              sansCarte.forEach(function (p) { p.carte = cd; });
              if (!r.cartes.some(function (x) { return x.numero === cd; })) r.cartes.push({ numero: cd, porteur: "" });
            }
          }
          debits.push({ carte: cd || (carte ? carte.numero : ""), suivante: cd, nomme: !!cd, date: r.debit.date, montant: r.debit.montant, moins: debitMoins, plus: debitPlus });
          annonce = true;
          return;
        }
      }
      // Espace personnel Crédit Mutuel / CIC : « Prélevé fin novembre 2026 : -3 386,25 EUR »,
      // débité le dernier jour du mois ; une ligne par carte, cumulée.
      if ((m = s.match(/^preleve (?:fin|le)?\s*(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)\s+(\d{4})/))) {
        var mp = l.match(RE_MONTANT_FIN);
        if (mp) {
          // « +202,76 » : mois créditeur, les remboursements dépassent les achats.
          var preleve = centimes(mp[2]) * ((mp[1] || "").trim() === "+" ? -1 : 1);
          var mo = MOIS_LUS.indexOf(m[1]) + 1, an = parseInt(m[2], 10);
          var dp = { a: an, m: mo, j: new Date(Date.UTC(an, mo, 0)).getUTCDate() };
          if (r.debit && r.debit.montant !== null && memeDate(r.debit.date, dp)) r.debit.montant += preleve;
          else { r.debit = { date: dp, montant: preleve }; debitMoins = debitPlus = false; }
          signeBanque = preleves = true;
          annonce = true;
          return;
        }
      }
      if (/^achats effectues sur la periode/.test(s)) { periodeCM = annonce = true; return; }
      if (/^date\s+commerce\b.*\bdebit\b.*\bcredit\b/.test(s)) { signeBanque = true; annonce = true; return; }
      // Total du relevé ou d'une carte (« TOTAL CB*1111 50,00 ») : gardé pour le contrôle, trié après la lecture.
      if (/^total\b/.test(s)) {
        var mt = l.match(RE_MONTANT_FIN);
        if (mt) {
          var avantMontant = l.slice(0, mt.index), mc = avantMontant.match(RE_CARTE) || avantMontant.match(/\b(?:cb|carte)\b.*?(\d{4})\D*$/i);
          var nommee = mc && (/\*\s*\d{4}\D*$/.test(avantMontant) || r.cartes.some(function (c) { return c.numero === mc[1]; }));
          totaux.push({ nommee: !!nommee, carte: nommee ? mc[1] : carte ? carte.numero : "",
                        montant: centimes(mt[2]) * (/^CR/i.test(mt[3] || "") ? -1 : 1), signe: (mt[1] || "").trim() || (mt[3] === "-" ? "-" : "") });
        }
        return;
      }
      if (/^sous-total\b/.test(s)) return;
      if ((m = l.match(RE_CARTE_CM)) && !RE_PAIEMENT.test(l)) {
        poseCarte({ numero: m[1], porteur: m[2].trim() });
        ligneCarte = true;
        // L'espace personnel masque avec des x (« 5137 42xx xxxx 6425 ») ; un masque à étoiles est d'une autre banque.
        if (/\d{2}x{2}\s*x{4}/i.test(l)) masqueCM = true;
        if (m[4]) totauxCartes[carte.numero] = centimes(m[4]) * ((m[3] || "").trim() === "+" || /^CR/i.test(m[5] || "") ? -1 : 1);
        // Seul le montant signé de la ligne désigne la page du Crédit Mutuel / CIC : d'autres banques
        // masquent le numéro de la même façon (« 4974 01** **** 1234 M DUPONT »).
        if (m[3]) signeBanque = true;
        else ouvreCarte();
        annonce = true;
        return;
      }
      // Carte et porteur : « CB*3670 S.RIVALAIN ».
      if ((m = carteDe(l)) && !RE_PAIEMENT.test(l)) {
        poseCarte(m);
        ligneCarte = true;
        ouvreCarte();
        return;
      }
      // Montant d'origine en devise, sous le paiement : « ORIGINE:19,35 EUR » ou « ORIGINE:25,00 USD ».
      if ((m = l.match(/^origine\s*:?\s*([\d\s.,]+)\s*([A-Z]{3})/i))) {
        if (dernier && m[2].toUpperCase() !== "EUR") dernier.devise = m[1].trim() + " " + m[2].toUpperCase();
        return;
      }
      if (/^1\s*euro\s*=/i.test(l) || /^commission/i.test(s) && !RE_PAIEMENT.test(l)) return;
      // Paiement : « 02/10/26  AMAZON EU SARL  FR PAYLI2090401  19,35 € ».
      if ((m = l.match(RE_PAIEMENT))) {
        var montant = centimes(m[7]);
        if (montant === null) return;
        var signe = (m[6] || "").trim();
        if (signeBanque) { if (signe === "+") montant = -montant; }
        else if (signe === "-" || crediteur(m[8])) montant = -montant;
        var a = m[3] || m[4] || (r.dateReleve ? r.dateReleve.a : (r.debit && r.debit.date ? r.debit.date.a : new Date().getFullYear()));
        if (+m[2] < 1 || +m[2] > 12 || +m[1] < 1 || +m[1] > 31) return;
        // Sans année, le 29/02 est gardé jusqu'au choix de l'année, plus bas.
        var annuelle = !m[3] && !m[4], dt = date(m[1], m[2], annuelle ? 2028 : a);
        var texte = m[5].trim(), morceaux = texte.split(/\s{2,}/);
        if (RE_LIGNE_TOTAL.test(simple(texte))) {
          r.alertes.push("Ligne ignorée (total, solde ou report) : « " + l + " ». Si c'est un paiement, ajoutez-le dans le tableau 03.");
          return;
        }
        // « Regroupement » (paiements regroupés par le Crédit Mutuel) collé devant la ville.
        var p = { date: dt, commercant: morceaux[0].trim(), lieu: morceaux.slice(1).join(" ").replace(/^regroupement\s*/i, "").trim(), montant: montant, carte: carte ? carte.numero : "", devise: "" };
        // Les mots « avoir » et « remboursement » ne servent qu'à défaut de signe : un relevé à montants
        // signés écrit « -45,00 » un achat, quel que soit le nom du commerçant.
        var moins = signe === "-" || m[8] === "-";
        if (/\bavoirs?\b|rembours/i.test(texte) && montant > 0 && !(signeBanque && moins)) p.montant = -montant;
        r.paiements.push(p);
        signes.push({ p: p, lu: montant, signe: moins ? "-" : signe || (crediteur(m[8]) ? "CR" : "") });
        if (!dt) r.alertes.push("Date impossible sur la ligne « " + l + " » : complétez-la dans le tableau 03.");
        else if (annuelle) sansAnnee.push(p);
        dernier = p;
      }
    });
    // Date sans année : un relevé de janvier porte des achats de décembre, de l'année d'avant. L'année
    // retenue est celle qui place l'achat au plus près du relevé (ou du jour, sans date de relevé).
    var maintenant = new Date(), repere = [r.dateReleve, r.debit && r.debit.date].reduce(function (x, y) { return !x || (y && jourDe(y) > jourDe(x)) ? y : x; }, null) ||
      { a: maintenant.getFullYear(), m: maintenant.getMonth() + 1, j: maintenant.getDate() };
    sansAnnee.forEach(function (p) {
      p.date.a = repere.a;
      if (jourDe(p.date) - jourDe(repere) > 183) p.date.a--;
      if (!existe(p.date)) {
        p.date = null;
        r.alertes.push("Date impossible sur le paiement « " + p.commercant + " » : complétez-la dans le tableau 03.");
      }
    });
    // Totaux par carte : ceux qui nomment une carte, ou, sur un relevé à plusieurs cartes, le premier total
    // de chaque section quand plusieurs sections en portent un. Le dernier des autres est celui du relevé.
    var parSection = {}, general = null, deCarte = {};
    totaux.forEach(function (t) { if (!t.nommee && t.carte && !parSection[t.carte]) parSection[t.carte] = t; });
    var sections = Object.keys(parSection).length > 1;
    totaux.forEach(function (t) {
      if (t.nommee || sections && parSection[t.carte] === t) deCarte[t.carte] = t; else general = t;
    });
    // Sans total du relevé, la somme des totaux de cartes en tient lieu, si chaque carte a le sien.
    var totauxLus = Object.keys(deCarte).map(function (k) { return deCarte[k]; });
    var complet = !general && totauxLus.length > 0 && r.paiements.every(function (p) { return deCarte[p.carte]; });
    if (general) { r.totalLu = general.montant; totalSigne = general.signe; }
    else if (complet && totauxLus.every(function (t) { return t.signe === totauxLus[0].signe; })) {
      r.totalLu = totauxLus.reduce(function (s, t) { return s + t.montant; }, 0); totalSigne = totauxLus[0].signe;
    }
    var parts = preleves ? null : debitsParCarte();
    if (parts) {
      r.debit = { date: parts.reduce(function (d, x) { return d || x.date; }, null), montant: parts.reduce(function (s, x) { return s + x.montant; }, 0) };
      debitMoins = parts.some(function (x) { return x.moins; });
      debitPlus = parts.every(function (x) { return x.plus; });
    }
    // Le repère de l'espace personnel (« Prélevé fin… », en-tête, total signé d'une carte) peut suivre les
    // paiements, dans une page collée en partie : il vaut alors aussi pour ceux qui le précèdent.
    if (!signeBanque) signeBanque = montantsSignes();
    else if (signes.every(function (y) { return y.signe; })) retourne();
    function retourne() { signes.forEach(function (y) { y.p.montant = y.signe === "-" ? Math.abs(y.lu) : -Math.abs(y.lu); }); }
    // Même règle pour « TOTAL -70,00 » que pour le débit : sur un relevé à montants signés, le plus est
    // un crédit ; ailleurs, le moins n'est un crédit que si les remboursements dépassent les achats.
    var sensTotal = function (montant, signe, paiements) { return (signeBanque ? signe === "+" : signe === "-" && somme(paiements) < 0) ? -montant : montant; };
    if (general) r.totalLu = sensTotal(r.totalLu, totalSigne, r.paiements);
    Object.keys(deCarte).forEach(function (k) {
      var t = deCarte[k];
      t.montant = sensTotal(t.montant, t.signe, r.paiements.filter(function (p) { return p.carte === k; }));
      if (totauxCartes[k] === undefined) totauxCartes[k] = t.montant;
    });
    if (complet) r.totalLu = totauxLus.reduce(function (s, t) { return s + t.montant; }, 0);
    // « débit … de -30,00 € » : mois créditeur quand les remboursements dépassent les achats ; sinon
    // le signe est seulement celui du débit en compte.
    if (parts) {
      // Sans paiement lu pour la carte, un débit signé à l'inverse des autres est un crédit.
      var melange = parts.some(function (x) { return x.moins; }) && !parts.every(function (x) { return x.moins; });
      r.debit.montant = parts.reduce(function (s, x) {
        var siens = deLaCarte(x.k), credit = siens.length ? (x.moins || signeBanque && x.plus) && somme(siens) < 0
          : (signeBanque ? x.plus : x.moins) && (melange || somme(r.paiements) < 0);
        var m = credit ? -x.montant : x.montant;
        if (totauxCartes[x.k] === undefined) totauxCartes[x.k] = m;
        return s + m;
      }, 0);
    } else if (r.debit && debitMoins && somme(r.paiements) < 0) r.debit.montant = -r.debit.montant;
    function deLaCarte(k) { return r.paiements.filter(function (p) { return p.carte === k; }); }
    // Relevé à plusieurs cartes, un débit annoncé pour chacune : rend ces débits, à additionner, ou null.
    // Un débit général, seul, répété en haut de chaque page ou écrit après ceux des cartes, ne s'additionne pas.
    function debitsParCarte() {
      var tout = Math.abs(somme(r.paiements)), abs = Math.abs;
      var lus = function (x) { return abs(somme(deLaCarte(x.k))); };
      var retient = function (x) { r.debit = { date: x.date, montant: x.montant }; debitMoins = x.moins; debitPlus = x.plus; return null; };
      // Débit rattaché à la carte qui le précède (« carte ») ou à celle qui le suit (« suivante »).
      var vues = ["carte", "suivante"].map(function (cle) {
        var par = {}, v = { l: [], general: null };
        debits.forEach(function (x) {
          var k = x[cle], y = par[k];
          if (k && !y) { par[k] = y = Object.assign({ k: k }, x); v.l.push(y); }
          else if (!k || y.montant !== x.montant) v.general = x;
        });
        // Lecture sûre : chaque débit est plus proche des paiements de sa carte que du total du relevé.
        v.sure = v.l.length > 1 && r.paiements.every(function (p) { return par[p.carte]; }) && v.l.every(function (x) {
          var m = abs(x.montant);
          return (x.date && v.l[0].date ? memeDate(x.date, v.l[0].date) : x.date === v.l[0].date) && abs(m - lus(x)) < abs(m - tout);
        });
        return v;
      });
      var sures = vues.filter(function (x) { return x.sure; }), v = sures.filter(function (x) { return !x.general; })[0] || sures[0];
      // Le débit général fait foi, qu'il précède ou suive ceux des cartes.
      if (v) return v.general ? retient(v.general) : v.l;
      if (r.cartes.length < 2 && vues[0].l.length < 2 && vues[1].l.length < 2) return null;
      if (debits.every(function (x) { return !x.nomme && x.montant === debits[0].montant; })) {
        // Même débit partout : c'est le débit général, répété. Une carte sans paiement lu reste signalée.
        var vides = debits.length > 1 ? r.cartes.filter(function (c) { return !deLaCarte(c.numero).length; }) : [];
        if (vides.length && debits[0].montant && abs(debits[0].montant) === tout) r.alertes.push("Aucun paiement lu pour la carte *" + vides.map(function (c) { return c.numero; }).join(", *") +
          " : le même débit (" + affiche(debits[0].montant) + " €), écrit plusieurs fois, est pris pour celui du relevé entier. Vérifiez-le.");
        return null;
      }
      var dates = debits.filter(function (x) { return x.date; });
      if (dates.every(function (x) { return memeDate(x.date, dates[0].date); })) {
        // Paiements non lus, ou carte sans opération : un débit par carte s'additionne, pour que l'écart se voie.
        v = vues.filter(function (x) { return x.l.length > 1 && !x.general; })[0];
        if (v) {
          var der = v.l[v.l.length - 1];
          // Débit général écrit sous la dernière carte, dont le débit manque.
          if (!der.nomme && abs(der.montant) === tout && lus(der) !== tout && v.l.every(function (x) { return x === der || abs(x.montant) === lus(x); })) retient(der);
          else return v.l;
        } else {
          v = vues.filter(function (x) {
            if (x.l.length < 2 || x.general.nomme) return false;
            var g = abs(x.general.montant), t = function (moins) { return abs(x.l.reduce(function (s, y) { return s + (y.moins ? moins : 1) * y.montant; }, 0)); };
            return x.l.every(function (y) { return y.nomme; }) || g === t(1) || g === t(-1);
          })[0];
          if (v) return retient(v.general);
          // Débits incomplets : le plus élevé est, au plus près, celui du relevé.
          retient(debits.reduce(function (x, y) { return abs(y.montant) > abs(x.montant) ? y : x; }));
        }
      }
      r.alertes.push("Débits différents lus sur le relevé (" + debits.map(function (x) { return affiche(x.montant) + " €"; }).join(", ") + ") : " +
        affiche(r.debit.montant) + " € retenu. Vérifiez le montant débité et les paiements de chaque carte.");
      return null;
    }
    // Relevé sans en-tête connu, dont chaque montant porte un signe : l'achat y est-il écrit avec un moins
    // (vu du compte) ou avec un plus ? Le débit, ou à défaut le total, tranche s'il est écrit sans signe ;
    // sinon un relevé où des plus et des moins donnent un total négatif est un relevé à montants signés.
    // Sans l'un ni l'autre, la page du Crédit Mutuel / CIC se reconnaît à « Achats effectués sur la période »,
    // ou au masque de la carte joint à des remboursements écrits avec un plus.
    // Rend true, après avoir retourné les paiements, si le moins est un achat.
    function montantsSignes() {
      var a = function (x) { return signes.filter(function (y) { return y.signe === x; }); };
      var moins = a("-"), plus = a("+");
      if (!moins.length || a("").length) return false;
      var tot = function (l) { return l.reduce(function (t, y) { return t + Math.abs(y.lu); }, 0); };
      var achats = tot(moins) - tot(plus) - tot(a("CR"));
      // Référence écrite sans signe (« CR » : négative) ; « signe » : celui qu'elle porte.
      var ref = r.debit ? r.debit.montant : r.totalLu, signe = r.debit ? (debitMoins ? "-" : debitPlus ? "+" : "") : totalSigne;
      var lecture = tot(plus) - tot(moins) - tot(a("CR")), sure = ref !== null && !signe;
      var inverse = sure && ref === achats && ref !== lecture || plus.length > 0 && lecture < 0 && !(sure && ref < 0) ||
        periodeCM && !(sure && ref === lecture);
      // Indice plus faible, sans débit ni total pour le confirmer : le sens retenu est signalé.
      if (!inverse && masqueCM && plus.length > 0 && ref === null) {
        inverse = true;
        r.alertes.push("Montants signés : les moins sont lus comme des achats et les plus comme des remboursements, comme sur l'espace personnel du Crédit Mutuel ou du CIC. Vérifiez le sens sur le relevé.");
      }
      if (!inverse) {
        if (!(sure && ref === lecture) && (!plus.length || signe === "+")) r.alertes.push(plus.length
          ? "Montants signés : les plus sont lus comme des achats et les moins comme des remboursements. Vérifiez le sens sur le relevé."
          : "Tous les montants portent un moins : ils sont lus comme des remboursements. Si ce sont des achats, retirez le signe moins des paiements dans le tableau 03 et du montant débité.");
        return false;
      }
      retourne();
      return true;
    }
    r.reconnu = r.paiements.length > 0 && (annonce || !!r.debit);
    if (!r.debit && r.totalLu !== null) r.debit = { date: r.dateReleve, montant: r.totalLu };
    if (r.debit && !r.debit.date) r.debit.date = r.dateReleve;
    if (!r.dateReleve && r.debit) r.dateReleve = r.debit.date;
    r.cartes.forEach(function (c) {
      var t = totauxCartes[c.numero];
      if (t === undefined || t === null) return;
      var lus = somme(r.paiements.filter(function (p) { return p.carte === c.numero; }));
      if (lus !== t) r.alertes.push("Carte *" + c.numero + " : le total de la carte (" + affiche(t) + " €) diffère de la somme des paiements lus (" + affiche(lus) + " €).");
    });
    if (r.totalLu !== null && r.debit && r.totalLu !== r.debit.montant) r.alertes.push("Le total du relevé (" + affiche(r.totalLu) + " €) diffère du montant débité (" + affiche(r.debit.montant) + " €).");
    return r;
  }

  function somme(paiements) { return paiements.reduce(function (t, p) { return t + (p.montant || 0); }, 0); }
  // Sous-totaux par carte, dans l'ordre du relevé.
  function parCarte(paiements) {
    var ordre = [], t = {};
    paiements.forEach(function (p) {
      var k = p.carte || "";
      if (!(k in t)) { t[k] = { carte: k, paiements: [], total: 0 }; ordre.push(k); }
      t[k].paiements.push(p);
      t[k].total += p.montant || 0;
    });
    return ordre.map(function (k) { return t[k]; });
  }

  var MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  function dateTexte(d) { return d ? deux(d.j) + "/" + deux(d.m) + "/" + d.a : ""; }

  /* options : { date (date du débit), piece, compteCB, compteReleve, prefixe, dateAchat (true : chaque
     ligne à la date de l'achat), detail ("paiement" | "carte") } */
  function ecritures(d, o) {
    o = o || {};
    var cb = o.compteCB || "467CB", rel = o.compteReleve || "467RELCB", prefixe = o.prefixe == null ? "CB " : o.prefixe;
    var dDebit = dateTexte(o.date), r = [];
    var ligne = function (dt, compte, libelle, montant, sens) {
      // sens : "D" ou "C" pour un montant positif ; un montant négatif passe de l'autre côté.
      var debit = sens === "D" ? montant : -montant;
      r.push({ date: dt, piece: o.piece || "", compte: compte, libelle: libelle.slice(0, 60),
               debit: debit > 0 ? debit : null, credit: debit < 0 ? -debit : null, debut: !r.length });
    };
    var total = somme(d.paiements);
    if (o.detail === "carte") {
      parCarte(d.paiements).forEach(function (g) {
        if (!g.total) return;
        ligne(dDebit, cb, prefixe + (g.carte ? "carte *" + g.carte + " " : "") + (o.date ? MOIS[o.date.m - 1] + " " + o.date.a : ""), g.total, "D");
      });
    } else {
      d.paiements.forEach(function (p) {
        if (!p.montant) return;
        ligne(o.dateAchat ? dateTexte(p.date) : dDebit, cb, prefixe + (p.date ? deux(p.date.j) + "/" + deux(p.date.m) + " " : "") + p.commercant, p.montant, "D");
      });
    }
    if (total) ligne(dDebit, rel, "Relevé CB " + (o.date ? MOIS[o.date.m - 1] + " " + o.date.a : ""), total, "C");
    return r;
  }

  function affiche(c) {
    var s = c < 0 ? "-" : "", a = Math.abs(c), e = Math.floor(a / 100), ct = a % 100;
    return s + String(e).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + "," + deux(ct);
  }

  var api = { lire: lire, ecritures: ecritures, somme: somme, parCarte: parCarte, centimes: centimes, memeDate: memeDate, MOIS: MOIS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.MoteurReleveCB = api;
})();
