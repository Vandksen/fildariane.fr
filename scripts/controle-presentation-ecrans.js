/* Contrôle des écrans de la présentation des comptes (presentation-comptes-vue.js et presentation-comptes.css).
   Ouvre chaque dossier dans une page vide du site, écran par écran, et refuse : texte hors de l'écran, coupé, superposé,
   trop petit ou trop pâle ; montant affiché absent des données ; montant des données absent de l'écran ; surface qui ne
   respecte pas l'échelle. Puis les gestes : clavier, molette, toucher, calcul, lecture, comptes, fermeture, focus.
   Usage :   node scripts/controle-presentation-ecrans.js [GENERAL|BIC|BNC|SCI|gestes|extremes] [--donnees=fichier.json] [--images=dossier]
   Sans --donnees : les exemples fictifs de scripts/exemple-fec-presentation.js, passés dans presentation-comptes-moteur.js.
   Demande Node et Playwright. */
"use strict";
const { chromium } = require("playwright"), fs = require("fs"), path = require("path");
const RACINE = path.join(__dirname, ".."), BASE = "http://controle.local/", TYPES = { ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const arg = (n) => (process.argv.find((a) => a.startsWith("--" + n + "=")) || "").split("=")[1], partie = process.argv.slice(2).find((a) => !a.startsWith("--")), images = arg("images");
const defauts = []; let vus = 0, lus = 0;
const note = (ou, m) => defauts.push(ou + " : " + m);

// 10. Les dossiers : { nom du cas: donnees }
function exemples() {
  if (arg("donnees")) return JSON.parse(fs.readFileSync(arg("donnees"), "utf8"));
  const Moteur = require("../presentation-comptes-moteur.js"), ex = require("./exemple-fec-presentation.js"), sortie = {};
  const calcule = (nom, cle, plus, n) => { const d = ex.DOSSIERS[cle], r = Moteur.calcule(ex.exercices(cle).slice(0, n || 3), Object.assign({ format: d.format, tenue: d.tenue, forme: d.forme }, d.reglages, plus)); if (r.bloquants.length) note(nom, "bloquant : " + r.bloquants.join(" ; ")); else sortie[nom] = r.donnees; };
  Object.keys(ex.DOSSIERS).forEach((k) => calcule(k, k));
  // Réglages qui changent les écrans : SCI à l'impôt sur les sociétés, clients nommés, phrase du capital, deux exercices puis un seul.
  calcule("SCI_benefice_IS", "SCI_benefice", { impotIS: true }); calcule("SCI_perte_IS", "SCI_perte", { impotIS: true }); calcule("GENERAL_benefice_tiers_nommes", "GENERAL_benefice", { nommerTiers: true, pourquoi: { frais: "Le loyer a été révisé en mars, et un véhicule de plus roule depuis juin." } }); calcule("GENERAL_perte_capital", "GENERAL_perte", { phraseCapital: true });
  calcule("GENERAL_benefice_deux_exercices", "GENERAL_benefice", {}, 2); calcule("BIC_benefice_un_exercice", "BIC_benefice", {}, 1); calcule("SCI_benefice_un_exercice", "SCI_benefice", {}, 1);
  return sortie;
}
const copie = (o) => JSON.parse(JSON.stringify(o));
const parcourt = (o, f) => { if (Array.isArray(o)) o.forEach((v, i) => { o[i] = typeof v === "number" ? f(v, i, o) : (parcourt(v, f), v); }); else if (o && typeof o === "object") Object.keys(o).forEach((k) => { if (/^(n|rang|surCent|loue|part|taux|durees|moisVides)$/.test(k)) return; if (typeof o[k] === "number") o[k] = f(o[k]); else parcourt(o[k], f); }); };
// Cas limites, fabriqués à partir des exemples : chiffres, noms et nombres de lignes que la vue doit supporter.
function extremes(D) {
  const S = {}, par = (f, perte) => copie(Object.values(D).find((d) => d.format === f && (d.annees[d.exercices[0]].resultat.montant === undefined ? d.annees[d.exercices[0]].resultat : d.annees[d.exercices[0]].resultat.montant) < 0 === !!perte) || Object.values(D).find((d) => d.format === f)), e = (d, id) => d.ecrans.find((x) => x.id === id);
  const textes = (d) => d.ecrans.forEach((x) => { x.titre = x.id === "couverture" ? x.titre : "Titre de l’écran"; x.phrase = "Phrase de l’écran, sans montant."; if (x.cartes) x.cartes.forEach((c) => { c.quoi = "Une phrase courte."; }); });
  let d = par("GENERAL"); parcourt(d.ecrans, (v) => v * 1000); parcourt(d.annees, (v) => v * 1000); textes(d); S["GENERAL, montants × 1 000"] = d;
  d = par("BIC"); parcourt(d.ecrans, (v) => Math.round(v / 500)); parcourt(d.annees, (v) => Math.round(v / 500)); textes(d); S["BIC, montants ÷ 500"] = d;
  d = par("GENERAL"); const c0 = d.exercices[0]; d.nom = "SOCIÉTÉ COOPÉRATIVE DES MENUISIERS ET CHARPENTIERS RÉUNIS DE LA VALLÉE"; e(d, "couverture").titre = d.nom + ", votre année " + c0;
  if (d.annees[c0].ventes.premierClient) d.annees[c0].ventes.premierClient.nom = "GROUPEMENT INTERCOMMUNAL DES ARTISANS ET COMMERÇANTS DU LITTORAL"; e(d, "frais").calcul.forEach((l, i) => { l[1] = ["Location immobilière et charges locatives du siège social", "Énergie, carburant et fluides des trois ateliers"][i] || l[1]; });
  e(d, "frais").calcul.push(["", "Petite dépense", 9900]); e(d, "frais").total += 9900; S["GENERAL, noms longs"] = d;
  const cascade = (d, id, n, debut) => { const x = e(d, id), m = []; let s = debut; for (let i = 0; i < n; i++) { const v = (i % 2 ? -1 : 1) * (1350000 + i * 270000); m.push([["Ce que l’année a laissé en argent", "Clients : ils vous doivent plus", "Stocks, factures et taxes payés à un autre moment", "Machine achetée, véhicule vendu", "Emprunté", "Emprunt remboursé"][i % 6] + (i > 5 ? " (suite)" : ""), v]); s += v; } x.cascade = { debut: debut, marches: m, fin: s }; x.total = s - debut; x.calcul = m.map((q) => ["", q[0], q[1]]); x.serie = { [d.exercices[0]]: s, [d.exercices[1]]: debut }; x.titre = "Votre banque cette année"; x.phrase = "De l’argent entré, et de l’argent sorti."; x.mot = ""; d.ecrans = d.ecrans.filter((y) => y.id === id || y.id === "couverture"); return d; };
  S["GENERAL, 12 marches, banque négative"] = cascade(par("GENERAL"), "banque", 12, -2200000); S["GENERAL, 2 marches, banque négative à la fin"] = cascade(par("GENERAL"), "banque", 2, 100000); S["GENERAL, 7 marches"] = cascade(par("GENERAL"), "banque", 7, 500000);
  const unAn = (d) => { const [a, ...b] = d.exercices; d.exercices = [a]; b.forEach((k) => delete d.annees[k]); d.ecrans = d.ecrans.filter((x) => x.id !== "effets"); d.ecrans.forEach((x) => { if (x.serie) x.serie = { [a]: x.serie[a] }; if (x.grandes) x.grandes.forEach((g) => { g[2] = { [a]: g[2][a] }; }); [x.sig, x.tableau].forEach((l) => l && l.forEach((q) => b.forEach((k) => delete q[k]))); if (x.surCent) x.surCent = [x.surCent[0]]; if (x.id === "ventes") { x.calcul = [["", "Ventes", x.serie[a]]]; x.total = x.serie[a]; } }); textes(d); return d; };
  ["GENERAL", "BIC", "BNC", "SCI"].forEach((f) => { S[f + ", un seul exercice"] = unAn(par(f)); });
  d = par("BNC"); const [x0, x1, x2] = d.exercices, nouv = JSON.parse(JSON.stringify(d).split('"' + x1 + '"').join('"' + x0 + 'b"')); nouv.exercices = [x0, x0 + "b", x2]; nouv.libelles = { [x0]: "Déc. " + x0, [x0 + "b"]: "Juin " + x0, [x2]: x2 }; nouv.durees = { [x0]: 6, [x0 + "b"]: 18, [x2]: 12 }; nouv.annees[x2] = null; nouv.ecrans.forEach((x) => { if (x.serie) x.serie[x2] = null; if (x.grandes) x.grandes.forEach((g) => { g[2][x2] = null; }); }); S["BNC, durées différentes et année inconnue"] = nouv;
  const sci = (n, m) => { const d = par("SCI"), p = e(d, "parts"), l = e(d, "loyers"), t = p.total, c = [], a = d.exercices[0]; let r = t; for (let i = 0; i < n; i++) { const v = i === n - 1 ? r : Math.round(t / n); r -= v; c.push(["", i % 3 ? "Associé " + "ABCDEFGH"[i] : "Madame CATHERINE DE LA ROCHEFONTAINE-MARCHAL", v]); } p.calcul = c; d.annees[a].parts = c.map((q) => ({ nom: q[1], part: 1 / n, montant: q[2] })); l.logements = Array.from({ length: m }, (_, i) => ({ nom: i % 4 ? "Logement " + (i + 1) : "Appartement " + (i + 1) + ", troisième étage gauche", loue: 12 - i % 4 })); return d; };
  S["SCI, un associé, un logement"] = sci(1, 1); S["SCI, trois associés, trois logements"] = sci(3, 3); S["SCI, six associés, douze logements"] = sci(6, 12); S["SCI, huit associés, six logements"] = sci(8, 6);
  const garde = (d, x) => { d.ecrans = [e(d, "couverture"), x]; return d; }, k = (d) => d.exercices[0];
  d = par("SCI"); S["SCI, perte des comptes, bénéfice pour l’impôt"] = garde(d, { id: "deux-resultats", titre: "Vous êtes imposés malgré la perte", phrase: "Sauf dispositif particulier, l’usure ne compte pas pour cet impôt.", mot: "", calcul: [["", "Résultat des comptes", -300000], ["+", "Usure de l’immeuble", 1000000], ["−", "Forfait, 20 € par local loué", -4000]], total: 696000 });
  d = par("SCI"); S["SCI, loyers insuffisants"] = garde(d, { id: "emprunt", titre: "Les loyers ne paient pas tout l’emprunt", phrase: "Une partie manque.", mot: "", echeance: 2150000, calcul: [["", "Reste avant l’emprunt", 1250000], ["−", "Dette remboursée", -1400000], ["−", "Intérêts", -750000]], total: -900000 });
  d = par("GENERAL"); d.ecrans = d.ecrans.filter((x) => /couverture|impot|patrimoine/.test(x.id)); Object.assign(e(d, "impot") || {}, { titre: "L’impôt de la société", phrase: "Une partie est déjà payée.", mot: "", avantImpot: { calcul: [["", "Reste après l’équipe", 500000]], total: 500000 }, calcul: [["", "Déjà payé", 600000], ["", "À récupérer", -200000]], total: 400000, passage: { de: 500000, pas: [["Intérêts", -1000]], a: 499000 } });
  Object.assign(e(d, "patrimoine"), { titre: "Ce que la société possède, ce qu’elle doit", phrase: "Dettes déduites, il manque de l’argent.", siValide: false, calcul: [["", "Matériel", 300000], ["", "Stocks", 90000], ["", "Clients", 2400000], ["", "Impôt à récupérer", 20000], ["", "Banque", 15000], ["−", "Découvert en banque", -70000], ["−", "Emprunts", -1800000], ["−", "Fournisseurs", -3100000], ["−", "Salaires, cotisations et impôts dus", -900000], ["−", "Avances des associés", -40000]], total: -3085000 }); S["GENERAL, impôt à récupérer, dettes supérieures"] = d;
  d = par("BIC"); const am = e(d, "amortissement"); d.annees[k(d)].amortissements = 4000000; am.nouveauTotal = -1500000; am.phrase = "Un ordinateur de 1 800 € sur 3 ans : 600 € par an."; d.ecrans = [e(d, "couverture"), am, Object.assign({}, e(d, "frais"), { titre: "Vos frais généraux", phrase: "Ils dépassent ce qui restait.", calcul: [["", "Loyer", 16000000], ["", "Énergie", 4000000]], total: 20000000 })]; d.annees[k(d)].marge = 14200000; S["BIC, usure et frais supérieurs à ce qui reste"] = d;
  d = par("GENERAL"); const de = e(d, "decisions"); de.cartes = [{ action: "Décider du prochain investissement de l’atelier principal", chiffre: null, sens: "", date: "", quoi: "Demander trois devis, comparer un achat et une location, puis en parler avec la banque avant la fin du premier trimestre. Nous préparons avec vous un plan sur trois ans.", rang: 1 }, { action: "Une seule phrase", chiffre: 123400, sens: "Montant", date: "Mai " + (+k(d).slice(0, 4) + 1), quoi: "", rang: 2 }]; S["GENERAL, cartes sans montant et texte long"] = garde(d, de);
  return S;
}

// 20. Montants : ce qui est écrit doit venir des données, ou d'une différence simple refaite ici.
const eu = (c) => Math.round(Math.abs(c) / 100), net = (s) => s.replace(/[\s\u00a0\u202f]+/g, " ").trim();
const montants = (t) => t.split(/[\n\t]/).flatMap((l) => [...net(l).replace(/20\d\d(?= \d)/g, "an ").matchAll(/(?<![\d,])(\d{1,3}(?: \d{3})+|\d+) €/g)].map((m) => +m[1].replace(/ /g, "")));
const nombres = (o, s) => { if (typeof o === "number") s.add(eu(o)); else if (typeof o === "string") montants(o).forEach((v) => s.add(v)); else if (o && typeof o === "object") Object.values(o).forEach((v) => nombres(v, s)); return s; };
function attendus(D, x) {
  const s = nombres(x, new Set([1, 20, 100])), A = D.annees[D.exercices[0]] || {}, tot = (id) => (D.ecrans.find((e) => e.id === id) || {}).total, add = (...v) => v.forEach((c) => typeof c === "number" && isFinite(c) && s.add(eu(c)));
  nombres(A, s); if (x.surCent) x.surCent.forEach((q) => { s.add(Math.abs(q)); s.add(Math.round((100 - q) * 10) / 10); });
  if (x.id === "effets") ["marge", "ventes"].forEach((id) => { const q = D.ecrans.find((e) => e.id === id); if (q) nombres([q.serie], s); if (q && q.surCent) q.surCent.forEach((v) => s.add(v)); });
  if (x.id === "frais") { const b = [tot("marge"), A.marge, A.marge && A.marge.montant, A.ventes, A.ventes && A.ventes.total].find((v) => typeof v === "number"); add(b, b - x.total); }
  if (x.dontDirigeantSaisi) x.calcul.forEach((l) => l[1] === "Équipe" && add(-l[2] - x.dontDirigeantSaisi[D.exercices[0]]));
  if (x.parMoisAvant) x.parMois.forEach((v, i) => add((Math.round(v / 100) - Math.round(x.parMoisAvant[i] / 100)) * 100));   // écart du mois, en euros affichés
  if (x.id === "amortissement") { const am = A.dotations ? A.dotations.amortissements : A.amortissements; add(am, x.nouveauTotal + am, 180000, 60000); }
  if (x.avantImpot) add(x.avantImpot.total - x.total, x.total - x.calcul[0][2]); if (x.id === "immeuble") add(A.ventes - x.total); if (x.id === "emprunt") add(x.calcul[1][2] + x.calcul[2][2], x.calcul[0][2] - x.total, x.total - x.calcul[0][2]);
  if (x.id === "deux-resultats") add(x.calcul[0][2] + x.calcul[1][2]); if (x.id === "declare") add(x.total - x.calcul[0][2]); return s;
}
// Ce que l'écran doit montrer, hors « Voir le calcul ».
function obligatoires(x, tel) {
  const v = []; if (x.cascade) v.push(x.cascade.debut, x.cascade.fin, ...x.cascade.marches.map((m) => m[1])); else if (/^(frais|equipe|avant-cotisations|cotisations|immeuble|parts|patrimoine|impot)$/.test(x.id)) v.push(...(x.depuis || x.calcul).filter((l) => !(x.dontDirigeantSaisi && l[1] === "Équipe")).map((l) => l[2]));
  if (x.id === "emprunt") v.push(x.total, x.calcul[1][2], x.calcul[2][2]); if (/^(marge|effets|declare|resultat|deux-resultats)$/.test(x.id)) v.push(x.total); if (x.cartes) v.push(...x.cartes.map((c) => c.chiffre));
  if (x.serie && /^(resultat|cotisations|loyers)$/.test(x.id) && Object.values(x.serie).filter((q) => typeof q === "number").length > 1) v.push(...Object.values(x.serie)); return v.filter((q) => typeof q === "number" && q);
}
const INTERDITS = /valeur ajoutée|excédent brut|capacité d.autofinancement|immobilisations|provisions|capitaux propres|débiteur|créditeur|vacance|taux de marge|Remplace |undefined|\bNaN\b|\bnull\b|\[object|décalage/i;

// 30. Ce que voit l'œil, mesuré dans la page.
function mesure() {
  const R = document.querySelector(".presentation-comptes"), scene = R.querySelector(".pc-scene"), sc = scene.getBoundingClientRect(), pb = [], T = [], ec = PRES.etat(), tab = ec.id === "tableau", grand = R.querySelector(".pc-t:not(.pc-part) .pc-gl3"), defile = R.querySelector(".pc-pdefile");
  const cv = document.createElement("canvas").getContext("2d", { willReadFrequently: true }), rgb = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = "#000"; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; }, lum = (c) => { const q = c.slice(0, 3).map((v) => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * q[0] + .7152 * q[1] + .0722 * q[2]; };
  const blocs = [...R.querySelectorAll(".pc-b")].map((e) => ({ e, r: e.getBoundingClientRect(), k: e.dataset.k })), marche = document.createTreeWalker(scene, NodeFilter.SHOW_TEXT); let t;
  while ((t = marche.nextNode())) {
    const e = t.parentElement; if (!t.data.trim() || e.closest(".pc-cache, .pc-regle, .pc-part")) continue; const g = document.createRange(); g.selectNodeContents(t); const fs = parseFloat(getComputedStyle(e).fontSize);
    for (const r of g.getClientRects()) if (r.width >= 1) T.push({ e, fs, x: t.data.trim().slice(0, 40), c: e.closest(".pc-tx, .pc-b > span, .pc-mots h1, .pc-mots h2, .pc-p, .pc-mot, .pc-legende span, th, td, .pc-carte > span, .pc-l > span, .pc-plus") || e, l: r.left, r: r.right, t: r.top + fs * .12, b: r.bottom - fs * .12 });
  }
  T.forEach((a) => {
    const dansDefile = defile && defile.contains(a.e); if (dansDefile) { const q = a.e.closest(".pc-l > span").getBoundingClientRect(); if (a.r > q.right + 1.5 || a.l < q.left - 1.5) pb.push("case du tableau trop étroite : " + a.x); }
    else if (a.l < sc.left - 1 || a.r > sc.right + 1 || a.t < sc.top - 1 || a.b > sc.bottom + 1) pb.push("hors de l'écran : " + a.x);
    if (a.fs < (tab && !grand ? dansDefile ? 11.5 : 13.5 : tab && a.e.closest(".pc-legal") || tab && grand && R.classList.contains("pc-tel") ? 13.5 : 15) - .01) pb.push("texte de " + a.fs + " px : " + a.x);
    for (let q = a.e; q && q !== scene; q = q.parentElement) { const s = getComputedStyle(q); if (s.overflowY === "hidden" && !q.matches(".pc-ap")) { const r = q.getBoundingClientRect(); if (a.b > r.bottom + 1 || a.r > r.right + 1 || a.l < r.left - 1) pb.push("coupé dans son cadre : " + a.x); } if (q.tagName === "SPAN" && parseFloat(s.borderTopWidth) > 0) pb.push("cadre parasite : " + a.x); }
    const sien = a.e.closest(".pc-b"); if (!sien && !tab && !a.e.closest(".pc-carte")) blocs.forEach((q) => { if (Math.min(a.r, q.r.right) - Math.max(a.l, q.r.left) > 2 && Math.min(a.b, q.r.bottom) - Math.max(a.t, q.r.top) > 3 && !(q.r.width >= sc.width - 2 && q.r.height >= sc.height - 2)) pb.push("texte sur le bloc " + q.k + " : " + a.x); });
    let fond = null; for (let q = a.e; q && q !== scene && !q.classList.contains("pc-t"); q = q.parentElement) { const v = rgb(getComputedStyle(q).backgroundColor); if (v[3] > 250) { fond = v; break; } }
    if (!fond) { const cx = (a.l + a.r) / 2, cy = (a.t + a.b) / 2, q = blocs.filter((q) => q.e !== sien && cx > q.r.left && cx < q.r.right && cy > q.r.top && cy < q.r.bottom && rgb(getComputedStyle(q.e).backgroundColor)[3] > 250).pop(); fond = q ? rgb(getComputedStyle(q.e).backgroundColor) : rgb(getComputedStyle(R).backgroundColor); }
    if (!(dansDefile && a.e.closest(".pc-un"))) { const a1 = lum(rgb(getComputedStyle(a.e).color)), a2 = lum(fond), k = (Math.max(a1, a2) + .05) / (Math.min(a1, a2) + .05); if (k < (a.fs >= 24 ? 3 : 4.5)) pb.push("contraste " + k.toFixed(1) + " : " + a.x); }
  });
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const a = T[i], c = T[j], m = tab ? 1.5 : 0; if (a.c === c.c || defile && (defile.contains(a.e) || defile.contains(c.e))) continue; if (Math.min(a.r, c.r) - Math.max(a.l, c.l) > 1.5 && Math.min(a.b, c.b) - Math.max(a.t, c.t) > 1.5 + m) pb.push("superposés : « " + a.x + " » et « " + c.x + " »"); }
  blocs.forEach((q) => { if (!q.e.style.clipPath && q.r.width > .5 && q.r.height > .5 && (q.r.left < sc.left - 1 || q.r.right > sc.right + 1 || q.r.top < sc.top - 1 || q.r.bottom > sc.bottom + 1)) pb.push("bloc hors de l'écran : " + q.k); });
  const section = R.querySelector(".pc-t:not(.pc-part)"), calcul = R.querySelector(".pc-calcul"), fen = R.querySelector(".pc-calc"); let calc = "";
  const texte = section.innerText + "\n" + blocs.map((q) => q.e.innerText).join("\n"); if (!calcul.hidden) { calcul.click(); const r = fen.getBoundingClientRect(); calc = fen.innerText; if (fen.hidden || r.left < 0 || r.right > innerWidth || r.top < 0 || fen.scrollWidth > fen.clientWidth + 1) pb.push("fenêtre du calcul hors de l'écran"); calcul.click(); }
  const bande = [...R.querySelectorAll(".pc-bande button")].filter((b) => b.getClientRects().length).map((b) => b.getBoundingClientRect()); bande.forEach((r, i) => { if (r.left < 0 || r.right > innerWidth || i && r.left < bande[i - 1].right - 1) pb.push("commandes qui se chevauchent"); });
  return { pb, texte, calc, blocs: ec.blocs.filter((b) => b.val > 0).map((b) => ({ k: b.k, val: b.val, w: b.w, h: b.h })) };
}

// 40. Ouverture : une page vide du site, la police, le thème, la vue.
async function ouvre(nav, donnees, o) {
  o = o || {}; const ctx = await nav.newContext(Object.assign({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", serviceWorkers: "block" }, o.ctx)), page = await ctx.newPage();
  await ctx.route("**/*", (r) => { const u = new URL(r.request().url()), f = path.join(RACINE, decodeURIComponent(u.pathname)); if (u.pathname === "/") return r.fulfill({ contentType: "text/html", body: '<!doctype html><html lang="fr"' + (o.sombre ? ' class="theme-sombre"' : o.cabinet ? ' class="categorie-cabinet"' : "") + '><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/commun.css"><link rel="stylesheet" href="/presentation-comptes.css"></head><body><button id="origine">Présenter</button><p>Page</p><script src="/presentation-comptes-vue.js"></script></body></html>' }); if (!r.request().url().startsWith(BASE) || !f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.abort(); return r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || "application/octet-stream" }); });
  page.on("pageerror", (e) => note(o.ou || "page", "erreur de page " + e.message)); await page.goto(BASE); await page.evaluate(([d, op]) => { window.DIT = []; const b = document.getElementById("origine"); b.focus(); window.PRES = VuePresentation.ouvrir(d, Object.assign({ surComptes: (id) => DIT.push("comptes " + id), surFermer: () => DIT.push("fermer") }, op)); }, [donnees, o.options || {}]);
  await page.waitForSelector(".presentation-comptes[data-pret]"); return page;
}

// 50. Un dossier, à une taille donnée, écran par écran.
async function ecrans(nav, cas, D, taille, mode) {
  const [w, h] = taille.split("x").map(Number), p = await ouvre(nav, D, { ou: cas, sombre: mode === "sombre", cabinet: mode === "cabinet", ctx: { viewport: { width: w, height: h } } }), N = await p.evaluate(() => PRES.etat().N);
  for (let i = 0; i < N; i++) {
    const X = await p.evaluate((i) => { PRES.va(i); return PRES.etat().x; }, i), ou = cas + ", " + taille + (mode ? " " + mode : "") + ", écran " + (i + 1) + " " + X.id; vus++; let R = await p.evaluate(mesure);
    R.pb.forEach((m) => note(ou, m)); const ok = attendus(D, X), ecrit = new Set(montants(R.texte)); [["écran", R.texte], ["calcul", R.calc]].forEach(([q, t]) => montants(t).forEach((v) => { lus++; if (!ok.has(v)) note(ou, "montant sans source (" + q + ") : " + v + " €"); }));
    obligatoires(X).forEach((v) => { if (!ecrit.has(eu(v))) note(ou, "montant absent de l'écran : " + eu(v)); });
    if (X.id !== "tableau" && INTERDITS.test(R.texte + R.calc)) note(ou, "mot interdit : " + (R.texte + R.calc).match(INTERDITS)[0]); if (/undefined|NaN|null/.test(R.texte + R.calc)) note(ou, "valeur vide affichée");
    if (!/^(decisions|recommandations|amortissement|couverture|loyers)$/.test(X.id) && R.blocs.length > 1) { const g = R.blocs.slice().sort((a, c) => c.w * c.h - a.w * a.h)[0], k = g.w * g.h / g.val; R.blocs.forEach((q) => { const v = q.val * k; if (Math.abs(q.w * q.h - v) > Math.max((q.w + q.h) * 7 + 20, v * .05)) note(ou, "surface du bloc " + q.k + " : " + (q.w * q.h / v).toFixed(2) + " fois l'échelle"); }); }
    if (images) await p.screenshot({ path: path.join(images, (cas + "-" + taille + (mode ? "-" + mode : "") + "-" + String(i + 1).padStart(2, "0")).replace(/[^\wÀ-ÿ-]+/g, "_") + ".png") });
    if (X.id === "tableau") await toutesLignes(p, D, X, ou);
  }
  await p.context().close();
}
// Le tableau complet : chaque case, relue.
async function toutesLignes(p, D, X, ou) {
  const L = X.sig || X.tableau; if (!L) return; const an = D.exercices, lit = () => p.evaluate(() => [...document.querySelectorAll(".pc-t:not(.pc-part) :is(.pc-tab tbody tr, .pc-l:not(.pc-te))")].map((r) => [...r.children].map((c) => c.textContent))), ouvrir = X.grandes && await p.evaluate(() => { const b = document.querySelector(".pc-plus"); if (b) b.click(); return !!b; });
  let c = await lit(); (await p.evaluate(mesure)).pb.forEach((m) => note(ou, "toutes les lignes, " + m)); if (await p.evaluate(() => PRES.etat().deux)) { await p.keyboard.press("ArrowDown"); await p.waitForTimeout(160); c = c.concat(await lit()); (await p.evaluate(mesure)).pb.forEach((m) => note(ou, "vue 2, " + m)); }
  if (c.length !== L.length) note(ou, c.length + " lignes au lieu de " + L.length); const lu = (s) => s === "" ? null : (/\(/.test(s) ? -1 : 1) * +s.replace(/[^\d]/g, ""), ar = (v) => typeof v === "number" ? Math.sign(v) * eu(v) + 0 : null;
  L.forEach((l, k) => { if (!c[k]) return; if (!c[k][0].includes(l.libelle)) note(ou, "libellé " + c[k][0]); const v = an.map((a) => ar(l[a])); if (an.length > 1) v.push(typeof l[an[0]] === "number" && typeof l[an[1]] === "number" ? ar(l[an[0]] - l[an[1]]) : null); v.forEach((q, j) => { lus++; if ((lu(c[k][j + 1]) || 0) !== (q || 0) || q === null && c[k][j + 1]) note(ou, "case " + l.libelle + " : " + c[k][j + 1] + " au lieu de " + q); }); });
  if (images) await p.screenshot({ path: path.join(images, ou.replace(/[^\wÀ-ÿ-]+/g, "_") + "_complet.png") }); if (ouvrir) await p.evaluate(() => { const b = document.querySelector(".pc-plus"); if (b) b.click(); });
}

// 60. Les gestes.
async function gestes(nav, D) {
  const ok = (nom, v, plus) => { lus++; if (!v) note("gestes", nom + (plus === undefined ? "" : " (" + plus + ")")); }, G = Object.values(D).find((d) => d.format === "GENERAL"); let p = await ouvre(nav, G, { ctx: { reducedMotion: "no-preference" } }); const E = () => p.evaluate(() => PRES.etat().e), visible = () => p.locator(".pc-calc").isVisible(), N = G.ecrans.length, attend = (ms) => p.waitForTimeout(ms);
  ok("le calque prend le focus", await p.evaluate(() => document.activeElement.classList.contains("presentation-comptes")));
  for (const [k, v] of [["ArrowDown", 1], ["ArrowRight", 2], ["ArrowUp", 1], ["ArrowLeft", 0], ["ArrowUp", 0], ["End", N - 1], ["ArrowDown", N - 1], ["Home", 0]]) { await p.keyboard.press(k); ok("touche " + k, await E() === v, await E()); }
  await p.mouse.move(700, 400); for (let i = 0; i < 12; i++) { await p.mouse.wheel(0, 40); await attend(20); } ok("molette : une salve, un écran", await E() === 1, await E()); await attend(400); await p.mouse.wheel(0, -120); await attend(60); ok("molette vers le haut", await E() === 0);
  await p.click(".pc-suite"); await p.click(".pc-suite"); await p.click(".pc-suite"); ok("bouton suivant", await E() === 3); await attend(1500); ok("rien ne défile sans Lecture", await E() === 3);
  await p.click(".pc-calcul"); ok("calcul ouvert", await visible()); await p.keyboard.press("Escape"); ok("Échap ferme d'abord le calcul", !await visible() && await p.evaluate(() => !!document.querySelector(".presentation-comptes"))); ok("focus rendu au bouton du calcul", await p.evaluate(() => document.activeElement.classList.contains("pc-calcul")));
  for (let i = 0; i < 12; i++) await p.keyboard.press("Tab"); ok("la tabulation reste dans le calque", await p.evaluate(() => document.querySelector(".presentation-comptes").contains(document.activeElement))); ok("la tabulation ne change pas d'écran", await E() === 3);
  await p.evaluate(() => document.getElementById("origine").focus()); ok("un focus parti derrière revient", await p.evaluate(() => document.querySelector(".presentation-comptes").contains(document.activeElement)));
  const id = await p.evaluate(() => PRES.ecran()); await p.click(".pc-comptes"); ok("« Voir les comptes » donne l'écran", await p.evaluate(() => DIT.join()) === "comptes " + id); await p.evaluate(() => PRES.suspend()); ok("suspendue : elle reste derrière la fenêtre", await p.locator(".presentation-comptes").isVisible()); await p.evaluate(() => PRES.suspend(true)); ok("retirée : la page reparaît", !await p.locator(".presentation-comptes").isVisible()); await p.keyboard.press("ArrowDown"); await p.keyboard.press("Escape"); await p.evaluate(() => PRES.reprend()); ok("reprise au même écran", await p.evaluate(() => PRES.ecran()) === id && await p.locator(".presentation-comptes").isVisible());
  await p.evaluate(() => { const d = document.createElement("dialog"); d.id = "d"; d.innerHTML = "<input id=champ>"; document.body.appendChild(d); d.showModal(); }); await p.keyboard.type("a b"); ok("une fenêtre du site, par-dessus, garde ses touches", await p.evaluate(() => document.getElementById("champ").value) === "a b" && await E() === 3); await p.evaluate(() => document.getElementById("d").remove());
  await p.click(".pc-lecture"); ok("lecture en marche", await p.evaluate(() => PRES.etat().lecture)); await attend(15200); ok("Lecture avance seule", await E() === 4, await E()); await p.click(".pc-lecture"); ok("pause", !await p.evaluate(() => PRES.etat().lecture));
  await p.click(".pc-fermer"); ok("fermée : calque retiré, focus rendu, page prévenue", await p.evaluate(() => !document.querySelector(".presentation-comptes") && document.activeElement.id === "origine" && !document.documentElement.className.includes("pc-ouverte") && DIT.pop() === "fermer")); await p.context().close();
  p = await ouvre(nav, G, { options: { depart: "tableau", sigComplet: true }, ctx: { viewport: { width: 1280, height: 720 } } }); ok("départ sur un écran nommé, tableau complet", await p.evaluate(() => PRES.ecran()) === "tableau" && /Revenir/.test(await p.locator(".pc-plus").innerText())); await p.click(".pc-plus"); ok("retour aux grandes lignes", /complet/.test(await p.locator(".pc-plus").innerText()) && await p.evaluate(() => document.activeElement.classList.contains("pc-plus")));
  const geo = () => p.evaluate(() => JSON.stringify([...document.querySelectorAll(".pc-b")].map((q) => { const r = q.getBoundingClientRect(); return [r.x, r.y, r.width, r.height, getComputedStyle(q).opacity]; }))); await p.keyboard.press("ArrowRight"); const a1 = await geo(); await attend(700); ok("mouvement réduit : état final direct", a1 === await geo()); await p.keyboard.press("Escape"); ok("Échap ferme la présentation", !await p.evaluate(() => document.querySelector(".presentation-comptes"))); await p.context().close();
  p = await ouvre(nav, G, { options: { depart: 4 }, ctx: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } }); const s = await p.context().newCDPSession(p), glisse = async (y0, y1) => { await s.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 200, y: y0 }] }); for (let i = 1; i <= 6; i++) await s.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 200, y: y0 + (y1 - y0) * i / 6 }] }); await s.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await attend(150); };
  await glisse(600, 300); ok("toucher vers le haut : écran suivant", await E() === 5, await E()); await glisse(300, 600); ok("toucher vers le bas : précédent", await E() === 4, await E()); await p.context().close();
}

(async () => {
  const tous = exemples(), nav = await chromium.launch(), TAILLES = [["1440x900"], ["1440x900", "sombre"], ["1280x720"], ["1920x1080"], ["390x844"], ["390x844", "sombre"]], travaux = [];
  if (!partie || partie === "gestes") travaux.push(() => gestes(nav, tous));
  if (partie !== "gestes" && partie !== "extremes") Object.keys(tous).filter((k) => !partie || tous[k].format === partie).forEach((k) => TAILLES.concat(k === Object.keys(tous)[0] ? [["1440x900", "cabinet"]] : []).forEach((t) => travaux.push(() => ecrans(nav, k, tous[k], t[0], t[1]))));
  if (!partie || partie === "extremes") { const x = extremes(tous); Object.keys(x).forEach((k) => ["1440x900", "1280x720", "390x844"].forEach((t) => travaux.push(() => ecrans(nav, k, x[k], t)))); }
  await Promise.all([0, 1, 2, 3].map(async () => { while (travaux.length) await travaux.shift()(); })); await nav.close();
  const u = [...new Set(defauts)]; console.log(vus + " écrans ouverts, " + lus + " vérifications, " + u.length + " défaut(s)"); u.slice(0, +process.env.MAX || 60).forEach((d) => console.log("- " + d)); process.exit(u.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
