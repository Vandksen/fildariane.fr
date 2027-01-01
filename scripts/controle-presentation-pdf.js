// Contrôle du PDF client de la Présentation des comptes (presentation-comptes-pdf.js), sans navigateur.
// Pour les 8 jeux (quatre formats, bénéfice et perte), avec 3, 2 et 1 exercice : fabrique le PDF, relit son texte et vérifie
// les montants, les mentions, le format paysage, l'absence de pièce jointe, de numéro de compte et de nom de tiers, aucun texte
// hors page, aucun chevauchement de textes. Puis les cas limites : logo, recommandations longues, tiers nommés.
// Usage :   node scripts/controle-presentation-pdf.js [jeu …]     Demande Node, pdftotext et pdfinfo.
//   JUSTIFICATIFS=dossier : garde les PDF. CABINET=1 : couleurs du compte du cabinet. JEUX=fichier.json : dossiers déjà calculés.
const fs = require("fs"), path = require("path"), os = require("os"), { execFileSync, spawnSync } = require("child_process");
const RACINE = path.join(__dirname, ".."), choix = process.argv.slice(2), NB = "\u00a0";

// 10. pdf.js et le PDF de l'outil, chargés hors navigateur : seul le strict nécessaire de la page est simulé.
global.window = global;
global.document = { documentElement: { classList: { contains: () => !!process.env.CABINET } } };
global.MutationObserver = function () { this.observe = () => {}; };
global.XMLHttpRequest = function () { this.open = this.send = () => {}; };
const charge = (f) => new Function(fs.readFileSync(path.join(RACINE, f), "utf8")).call(global);
global.fetch = () => new Promise(() => {});
charge("pdf.js"); charge("presentation-comptes-pdf.js");

// 20. Les jeux : calculés par le moteur, sinon lus dans JEUX.
const copie = (x) => JSON.parse(JSON.stringify(x));
function jeux(n) {
  if (process.env.JEUX) {
    const D = JSON.parse(fs.readFileSync(process.env.JEUX, "utf8")).dossiers;
    return Object.keys(D).map((nom) => {
      const d = copie(D[nom]); d.exercices = Object.keys(d.annees).sort().reverse().slice(0, n); d.durees = {}; d.debut = {}; d.fin = {};
      d.exercices.forEach((k) => { d.durees[k] = 12; d.debut[k] = k + "0101"; d.fin[k] = k + "1231"; });
      if (n < 2) d.ecrans = d.ecrans.filter((e) => e.id !== "effets");
      return { nom, d };
    });
  }
  const M = require("../presentation-comptes-moteur.js"), X = require("./exemple-fec-presentation.js"), moteur = M.calcule ? M : global.MoteurPresentation;
  return Object.keys(X.DOSSIERS).map((nom) => {
    const d = X.DOSSIERS[nom], ex = X.exercices(nom).slice(0, n), lance = (oui) => { const c = moteur.calcule(ex, Object.assign({ format: d.format, tenue: d.tenue, nom: d.nom, forme: d.forme }, d.reglages, { nommerTiers: oui })); if (!c.donnees) throw new Error(nom + " : " + JSON.stringify(c.bloquants)); return copie(c.donnees); };
    // « nomme » : les mêmes données, tiers nommés ; « noms » : tous les tiers du FEC, qu'aucune page ne doit citer.
    return { nom, d: lance(false), nomme: lance(true), noms: [...new Set(ex.flatMap((e) => e.lignes.map((l) => String(l.auxLib || l.CompAuxLib || "").trim())).filter((t) => t.length > 3))] };
  });
}

// 30. Lecture du PDF
const colle = (t) => String(t).replace(/[\s\u00a0\u202f]+/g, "").replace(/[−–]/g, "-").replace(/’/g, "'");
const entier = (c) => Math.round(Math.abs(c) / 100).toString().replace(/\B(?=(\d{3})+$)/g, NB);
const euros = (c) => entier(c) + NB + "€", ok = (v) => typeof v === "number" && isFinite(v);
function lis(fichier) {
  const x = execFileSync("pdftotext", ["-bbox", fichier, "-"]).toString(), code = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&apos;": "'" };
  return x.split("<page ").slice(1).map((p) => ({ l: +/width="([\d.]+)"/.exec(p)[1], h: +/height="([\d.]+)"/.exec(p)[1],
    mots: [...p.matchAll(/<word xMin="([-\d.]+)" yMin="([-\d.]+)" xMax="([-\d.]+)" yMax="([-\d.]+)">(.*?)<\/word>/g)].map((m) => ({ x1: +m[1], y1: +m[2], x2: +m[3], y2: +m[4], t: m[5].replace(/&[a-z#0-9]+;/g, (e) => code[e] || e) })) }))
    .map((p) => Object.assign(p, { texte: p.mots.map((m) => m.t).join(" ") }));
}
const tiers = (d) => [...new Set(Object.values(d.annees || {}).flatMap((a) => { const v = (a && a.ventes) || {}, m = (a && a.marge) || {}; return [v.premierClient, m.premierFournisseur].concat(v.clients || [], m.fournisseurs || []).filter((q) => q && q.nom).map((q) => q.nom); }))].filter((n) => !/^(votre|vos) /i.test(n));

function controle(nom, d, o, sortie) {
  const fautes = [], r = PdfPresentation.faire(d, Object.assign({ date: "2027-01-15T10:00:00" }, o)), octets = Buffer.from(r.octets()), fichier = path.join(sortie, nom + ".pdf");
  fs.writeFileSync(fichier, octets);
  const brut = octets.toString("latin1"), info = spawnSync("pdfinfo", ["-l", "99", fichier]), P = lis(fichier), tout = colle(P.map((p) => p.texte).join(" "));
  const attend = (quoi, t) => { if (!tout.includes(colle(t))) fautes.push(quoi + " absent : " + t); };
  // Fichier
  if (String(info.stderr).trim()) fautes.push("fichier mal formé : " + String(info.stderr).split("\n")[0]);
  if (/EmbeddedFile|\/Filespec|\.ariane|\/AcroForm|\/JavaScript/.test(brut)) fautes.push("pièce jointe ou formulaire");
  if (!/^[A-Za-z0-9-]+\.pdf$/.test(r.nom)) fautes.push("nom de fichier " + r.nom);
  if (P.length !== r.pages) fautes.push(P.length + " pages lues pour " + r.pages);
  // Chaque page
  const noms = o.nommerTiers ? [] : [...new Set(tiers(d).concat(o.interdits || []))], mentions = (o.mentions || [d.mention || "Projet de comptes, non approuvés"]).concat("Mission de présentation", "Édité le 15/01/2027");
  P.forEach((p, i) => {
    const ou = "page " + (i + 1) + " : ", c = colle(p.texte);
    if (p.l !== 842 || p.h !== 595) fautes.push(ou + "format " + p.l + " × " + p.h);
    mentions.forEach((m) => { if (!c.includes(colle(m))) fautes.push(ou + "mention absente, " + m); });
    if (!c.includes(i + 1 + "/" + P.length)) fautes.push(ou + "numéro de page absent");
    if (/undefined|NaN|\[object|null|Infinity/.test(p.texte)) fautes.push(ou + "valeur illisible");
    const colles = /\d[A-ZÀ-Þ][a-zà-ÿ]+/.exec(p.texte); if (colles) fautes.push(ou + "textes collés, « " + colles[0] + " »");
    if (/\?/.test(p.texte)) fautes.push(ou + "signe remplacé par « ? »");
    noms.forEach((n) => { if (p.texte.includes(n)) fautes.push(ou + "tiers nommé, " + n); });
    // Numéros de compte : ni « compte 411 », ni nombre de 4 à 8 chiffres d'un bloc (hors années et formulaire 2035).
    const sans = p.texte.replace(/\d\d\/\d\d\/\d{4}/g, "").replace(/\b(?:19|20)\d\d\b/g, "");
    const n = /\b(?:comptes?|cpte)\s+(?:n°\s*)?\d{2,}(?![\d\s]*€|\d*\s\d{3}\b)/i.exec(sans) || /(?<![\d,])\d{4,8}(?![\d,])/.exec(sans); if (n) fautes.push(ou + "numéro de compte, " + n[0]);
    // Un mot par boîte : rien hors de la page, rien l'un sur l'autre (le jambage d'une ligne peut frôler la suivante).
    p.mots.forEach((m, a) => {
      if (m.x1 < 20 || m.x2 > p.l - 20 || m.y1 < 15 || m.y2 > p.h - 3) fautes.push(ou + "hors page, « " + m.t + " »");
      const hm = (m.y2 - m.y1) * .22;
      for (let b = a + 1; b < p.mots.length; b++) { const q = p.mots[b], hq = (q.y2 - q.y1) * .22; if (Math.min(m.x2, q.x2) - Math.max(m.x1, q.x1) > .8 && Math.min(m.y2 - hm, q.y2 - hq) - Math.max(m.y1 + hm, q.y1 + hq) > .3) fautes.push(ou + "chevauchement, « " + m.t + " » et « " + q.t + " »"); }
    });
  });
  // Montants : repris de « donnees », au format de la page.
  const lus = (x) => noms.reduce((t, n) => t.split(n + ", votre premier client, ").join("Votre premier client ").split(n).join("votre premier client"), x), anx = P[P.length - 1];
  d.ecrans.forEach((x) => {
    if (x.id === "couverture") { attend("nom", d.nom); return; }
    if (x.id === "decisions") { if (!o.recommandations) { if (x.cartes.length > 3) return; x.cartes.forEach((c) => { attend("carte", c.action); if (ok(c.chiffre)) attend("montant de carte", euros(c.chiffre)); }); } return; }
    attend("titre", lus(x.titre));
    if (x.phrase && x.id !== "tableau") attend("phrase", lus(x.phrase));
    if (/^(frais|immeuble|patrimoine|impot|parts)$/.test(x.id)) (x.calcul || []).forEach((q) => { if (q[2]) attend(x.id + ", " + q[1], euros(q[2])); });
    if (x.cascade) x.cascade.marches.forEach((m) => attend(x.id + ", " + m[0], (m[1] < 0 ? "-" : "+") + euros(m[1])));
    if (x.cascade) { attend("banque au début", euros(x.cascade.debut)); attend("banque à la fin", euros(x.cascade.fin)); }
    if (/^(equipe|avant-cotisations|cotisations|emprunt|patrimoine|resultat|marge|declare)$/.test(x.id) && ok(x.total)) attend(x.id + ", total", euros(x.total));
    if (x.serie && /^(ventes|resultat|patrimoine|loyers)$/.test(x.id)) d.exercices.forEach((k) => { if (ok(x.serie[k])) attend(x.id + " " + k, euros(x.serie[k])); });
    if (x.id === "tableau" && o.annexeSig !== false) {
      // Les mots de l'annexe, remis en lignes : chaque ligne porte son libellé, puis ses montants, du plus récent au plus ancien.
      const L = []; anx.mots.slice().sort((a, b) => a.y1 - b.y1).forEach((m) => { const q = L[L.length - 1]; if (q && Math.abs(q[0].y1 - m.y1) < 2) q.push(m); else L.push([m]); });
      const t = L.map((q) => colle(q.sort((a, b) => a.x1 - b.x1).map((m) => m.t).join(" "))); (x.sig || x.tableau).forEach((l) => { const v = d.exercices.filter((k) => ok(l[k])).map((k) => (l[k] < 0 ? "(" + entier(l[k]) + ")" : entier(l[k]))).join(""); if (!t.some((q) => q.replace(/^[+-]/, "").startsWith(colle(l.libelle + v)))) fautes.push("annexe, ligne absente ou fausse : " + l.libelle); });
    }
  });
  return { fautes, pages: P.length, P, tout };
}

// 40. Les 8 jeux en 3, 2 et 1 exercice, puis les cas limites
const sortie = process.env.JUSTIFICATIFS || fs.mkdtempSync(path.join(os.tmpdir(), "pdf-")); fs.mkdirSync(sortie, { recursive: true });
let ko = 0, lus = 0;
const dit = (nom, f, suite) => { lus++; if (f.length) ko++; console.log((f.length ? "KO  " : "ok  ") + nom + (suite || "") + (f.length ? " — " + f.slice(0, 6).join(" ; ") + (f.length > 6 ? " ; et " + (f.length - 6) + " autres" : "") : "")); };
for (const n of [3, 2, 1]) for (const j of jeux(n)) {
  if (choix.length && !choix.some((c) => j.nom.toLowerCase().includes(c.toLowerCase()))) continue;
  const nom = j.nom + "-" + n + "ex", avant = JSON.stringify(j.d);
  try { const r = controle(nom, j.d, { interdits: j.noms }, sortie); if (JSON.stringify(j.d) !== avant) r.fautes.push("données modifiées"); dit(nom, r.fautes, " : " + r.pages + " pages"); } catch (e) { dit(nom, [String(e.stack).split("\n").slice(0, 2).join(" ")]); }
}
if (!choix.length) {
  const jeu = jeux(3).find((j) => /GENERAL.*benef/i.test(j.nom)), g = jeu.d, gn = jeu.nomme || g, essai = (nom, d, o, plus) => { try { const r = controle(nom, d, o, sortie); dit(nom, r.fautes.concat(plus ? plus(r) : []), " : " + r.pages + " pages"); } catch (e) { dit(nom, [String(e.stack).split("\n").slice(0, 2).join(" ")]); } };
  // Une petite image JPEG grise, aux proportions d'un logo.
  const logo = { largeur: 8, hauteur: 2, jpeg: "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABsSFBcUERsXFhceHBsgKEIrKCUlKFE6PTBCYFVlZF9VXVtqeJmBanGQc1tdhbWGkJ6jq62rZ4C8ybqmx5moq6T/wAALCAACAAgBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAABf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVf/Z" };
  essai("cas-logo", g, { cabinet: { nom: "CABINET ESSAI", logo } }, (r) => (fs.readFileSync(path.join(sortie, "cas-logo.pdf"), "latin1").split("/DCTDecode").length === 3 ? [] : ["logo attendu en couverture et en annexe"]));
  essai("cas-approuves", g, { mentions: [] }, (r) => (r.tout.includes(colle("non approuvés")) ? ["« non approuvés » encore écrit"] : []));
  const long = "Comparer les contrats en cours, demander deux devis, puis décider ensemble. ".repeat(14).trim(), R = [1, 2, 3, 4].map((i) => ({ id: "r" + i, titre: "Conseil numéro " + "un deux trois quatre".split(" ")[i - 1], texte: i === 2 ? long : "Décider ensemble.", montant: i === 3 ? null : i * 100000, echeance: i === 1 ? "" : "Mars 2027", pourquoi: "les frais ont augmenté." }));
  essai("cas-recommandations", g, { recommandations: R }, (r) => [].concat(r.tout.includes(colle("Conseil numéro quatre")) ? ["quatrième carte affichée"] : [], r.tout.includes(colle(long)) ? [] : ["texte long non repris en entier"]));
  const nom1 = tiers(gn)[0];
  essai("cas-tiers-nommes", gn, { nommerTiers: true }, (r) => (nom1 && r.tout.includes(colle(nom1)) ? [] : ["premier client non nommé"]));
  essai("cas-tiers-masques", gn, { interdits: jeu.noms }, () => (nom1 ? [] : ["aucun tiers à masquer dans l'essai"]));
  // Appel de la page sans recommandation ni logo : les cartes du moteur restent.
  essai("cas-sans-recommandation", g, { recommandations: [], cabinet: { logo: null } }, (r) => (r.tout.includes(colle(g.ecrans.find((x) => x.id === "decisions").cartes[0].action)) ? [] : ["cartes du moteur perdues"]));
  const mot = copie(g); mot.ecrans.forEach((x) => { if (!/^(couverture|decisions)$/.test(x.id)) x.pourquoi = "nous en parlons ensemble pendant ce rendez-vous."; });
  essai("cas-pourquoi", mot, {}, (r) => (r.tout.split(colle("Pourquoi : nous en parlons")).length - 1 === mot.ecrans.filter((x) => x.pourquoi).length ? [] : ["une phrase « pourquoi » manque"]));
  essai("cas-sans-annexe", g, { annexeSig: false }, (r) => (/Soldes intermédiaires/.test(r.P[r.P.length - 1].texte) ? ["annexe encore présente"] : []));
  // Deux exercices clos la même année, durées inégales, montant inconnu.
  const c = copie(g), vieux = c.exercices[1], neuf = vieux + "-2", cle = (o) => { if (!o || typeof o !== "object") return; Object.keys(o).forEach((k) => { cle(o[k]); if (k === vieux) { o[neuf] = o[k]; delete o[k]; } }); };
  cle(c); c.exercices[1] = neuf; c.libelles = { [neuf]: "juin " + c.exercices[0] }; c.durees[neuf] = 6; const pat = c.ecrans.find((x) => x.id === "patrimoine"); if (pat && pat.serie) pat.serie[c.exercices[2]] = null;
  essai("cas-exercices-meme-annee", c, {}, (r) => (r.tout.includes(colle(neuf)) ? ["clé d'exercice affichée"] : r.tout.includes("6mois") ? [] : ["durée de 6 mois absente"]));
}
if (!process.env.JUSTIFICATIFS) fs.rmSync(sortie, { recursive: true, force: true });
console.log(ko ? ko + " anomalie(s) sur " + lus : "Tout est juste (" + lus + " PDF)");
process.exit(ko ? 1 : 0);
