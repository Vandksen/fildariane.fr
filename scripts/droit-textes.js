/* Extrait, mot pour mot, les articles cités par Minotaure dans droit-textes.js.
   Usage : node scripts/droit-textes.js <dossier des codes .xml et bofip.json> <catalogue.json>
   Codes : https://codes.droit.org/payloads/<nom du code>.xml (données Légifrance), un fichier par code : cgi.xml, cgi2.xml, ccom.xml…
   TVA : legi.json, fait par scripts/droit-legi.py : le CIBS au 01/01/2027, et le CGI au 31/12/2026 (clés « cgi@2026|… »).
   BOFiP : bofip.json, { "BOI-…": { date, lien, html } }, depuis data.economie.gouv.fr (bofip-vigueur). */
const fs = require("fs"), path = require("path");
const [dossier, catalogue] = process.argv.slice(2), MAX = 620;
global.window = global; require("../minotaure-presentation.js");
const P = window.PointsMinotaure, refs = new Map();
JSON.parse(fs.readFileSync(catalogue, "utf8")).controles.forEach((c) => P.decoupe(c.reference).forEach((r) => { if (!/PCG/.test(r)) P.cles(r).forEach((k) => { refs.set(k.cle, k.nom); if (/^cgi\|/.test(k.cle)) refs.set(k.cle.replace("|", "@2026|"), k.nom); }); }));
const net = (h) => h.replace(/<br\s*\/?>/g, " ").replace(/<[^>]+>/g, "").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const codes = {}, LEGI = JSON.parse(fs.readFileSync(path.join(dossier, "legi.json"), "utf8"));
const alineas = (h) => { const corps = h.replace(/<nota[\s\S]*?<\/nota>/g, "").replace(/<table[\s\S]*?<\/table>/g, "<p>[tableau, à lire à la source]</p>"); return (corps.match(/<p[ >][\s\S]*?<\/p>|<li[ >][\s\S]*?<\/li>/g) || [corps]).map(net).filter((t) => t && !/^\(\d+\) /.test(t)); };   // sans les notes de bas d'article
function code(c) {
  if (codes[c]) return codes[c];
  if (LEGI[c]) {
    const A = new Map(); Object.entries(LEGI[c]).forEach(([n, v]) => A.set(n.replace(/^([LRDA])\*? ?(?=\d)/, "$1"), { l: alineas(v.html.replace(/<br\s*\/?>\s*(<br\s*\/?>\s*)*/g, "</p><p>").replace(/^/, "<p>").replace(/$/, "</p>")), id: v.id, date: v.date }));
    return (codes[c] = { nom: c === "cibs" ? "Code des impositions sur les biens et services" : "Code général des impôts", maj: "", A });
  }
  const x = fs.readFileSync(path.join(dossier, c + ".xml"), "utf8"), A = new Map(), nom = /<code nom="([^"]+)" id="[^"]+" lastup="([^"]+)"/.exec(x), cid = /<code nom="[^"]+" id="([^"]+)"/.exec(x)[1];
  for (const m of x.matchAll(/<article ([^>]*)>([\s\S]*?)<\/article>/g)) {
    const a = (n) => (new RegExp(" ?" + n + '="([^"]*)"').exec(m[1]) || [])[1];
    if (a("etat") !== "VIGUEUR") continue;
    const l = alineas(m[2]);
    A.set(a("num").replace(/^([LRDA])\*? ?(?=\d)/, "$1"), { l, id: a("id"), date: a("date") });
  }
  // Un article changé le 1er janvier 2027 : sa nouvelle version remplace celle du fichier, daté de fin décembre.
  Object.entries(LEGI.au2027[cid] || {}).forEach(([n, v]) => { n = n.replace(/^([LRDA])\*? ?(?=\d)/, "$1"); if (A.has(n) && A.get(n).id !== v.id) A.set(n, { l: alineas(/<p[ >]/.test(v.html) ? v.html : "<p>" + v.html.replace(/(<br\s*\/?>\s*)+/g, "</p><p>") + "</p>"), id: v.id, date: v.date }); });
  return (codes[c] = { nom: nom[1], maj: nom[2], A });
}
const SUF = "(?: (?:bis|ter|quater|quinquies|sexies|septies|octies|nonies|decies))?";
const genre = (t) => /^[IVX]+\b/.test(t) ? "R" : /^\d+°/.test(t) ? "D" : /^\d/.test(t) ? "N" : "L";
function marques(p) {   // « I. - 1. La taxe… » → ["I", "1"]
  const l = [], re = new RegExp("^(?:([IVX]+" + SUF + ")(?:\\.| ?[-–—])|(\\d+°" + SUF + ")|(\\d+" + SUF + ")(?:\\.|\\)| [-–—])|([a-z]" + SUF + ")(?:\\.|\\)| [-–—]))[ .–—-]*");
  let m; while ((m = re.exec(p))) { l.push((m[1] || m[2] || m[3] || m[4]).trim()); p = p.slice(m[0].length); } return l;
}
// Références du catalogue dont l'article, aujourd'hui, parle d'autre chose : jamais citées.
const ECARTES = { "cgi2|272": "parle de la distillation des mélasses" };
const dites = new Set(JSON.parse(fs.readFileSync(catalogue, "utf8")).controles.flatMap((c) => P.decoupe(c.reference).flatMap((r) => /PCG/.test(r) ? [] : P.cles(r).map((k) => k.cle))));
const absents = {};
const dateFr = (d) => d.split("-").reverse().join("/"), manque = [], textes = {};
// Un alinéa très long est arrêté à la fin d'une phrase.
function coupe(l, i, fin) { if (l[i] && l[i].length > 1000) { const p = l[i].slice(0, 900), k = p.lastIndexOf(". "); if (k > 200) return [[l[i].slice(0, k + 1)], -1]; } const o = []; let n = 0; for (; i < fin && (!o.length || n + l[i].length <= MAX); i++) { o.push(l[i]); n += l[i].length; } return [o, i]; }
for (const [cle, nom] of refs) {
  const [c, piece, par] = cle.split("|");
  if (ECARTES[cle]) { manque.push(cle + " (écarté : " + ECARTES[cle] + ")"); continue; }
  if (c === "bofip") {
    const B = JSON.parse(fs.readFileSync(path.join(dossier, "bofip.json"), "utf8"))[piece]; if (!B) { manque.push(cle + " (document absent)"); continue; }
    const l = [...B.html.matchAll(/<(p|h[1-6]|li)[ >][\s\S]*?<\/\1>/g)].map((m) => net(m[0])).filter(Boolean);
    let i = par ? l.indexOf(par) : l.findIndex((p) => /^\d+$/.test(p)); if (i < 0) { manque.push(cle + " (paragraphe absent)"); continue; }
    let f = l.findIndex((p, k) => k > i && /^\(?\d+/.test(p) && /^\(?\d+( à \d+)?\)?$/.test(p)); if (f < 0) f = l.length;
    const [o] = coupe(l, i + 1, f); if (!o.length) { manque.push(cle + " (vide)"); continue; }
    textes[cle] = [o, 1, B.lien, "BOFiP, document publié le " + dateFr(B.date)]; continue;
  }
  const K = code(c), q = piece.replace(/^([LRDA]) ?(?=\d)/, "$1");
  let num = null; for (const n of K.A.keys()) if ((q === n || q.startsWith(n) && /[ -]/.test(q[n.length])) && (!num || n.length > num.length)) num = n;
  const suff = num && / (bis|ter|quater|quinquies|[A-Z]{1,2})$/.test(q.slice(0, num.length + 7).replace(/-.*$/, "")) && /^ (bis|ter|quater|[A-Z] ?)/.test(q.slice(num.length)) && !/^ [IVX]+/.test(q.slice(num.length));
  if (!num || suff) { manque.push(cle + " (article absent du code en vigueur)"); absents[cle] = c === "cgi" && parseInt(q, 10) >= 256 && parseInt(q, 10) <= 302 ? 2 : 1; continue; }
  const a = K.A.get(num), reste = q.slice(num.length).replace(/^[ -]+/, ""), pas = reste ? reste.split(/-| (?!bis|ter|quater|quinquies|sexies|septies|octies|nonies|decies)/).filter(Boolean) : [];
  let i = 0, j = 0, ok = true;
  for (const t of pas) {
    let vu = false;
    for (; i < a.l.length && !vu; i++, j = 0) { const k = marques(a.l[i]).indexOf(t, j); if (k >= 0) { vu = true; j = k + 1; break; } }
    if (!vu) { ok = false; break; }
  }
  if (!ok) { manque.push(cle + " (subdivision introuvable)"); continue; }
  let fin = a.l.length; if (pas.length) { const der = pas[pas.length - 1], G = pas.map(genre); for (let k = i + 1; k < a.l.length; k++) if (marques(a.l[k]).some((m) => G.includes(genre(m)))) { fin = k; break; } }
  const [o, k] = coupe(a.l, i, fin); if (!o.length || !o.join("")) { manque.push(cle + " (vide)"); continue; }
  textes[cle] = [o, k < 0 || k < a.l.length || i > 0 ? 1 : 0, "https://www.legifrance.gouv.fr/codes/article_lc/" + a.id, K.nom + ", version en vigueur au " + (c === "cgi@2026" ? "31/12/2026" : "01/01/2027") + " (Légifrance)"];   // l'attribut « date » des codes est celui de la dernière modification, pas de l'entrée en vigueur
}
// La version au 31/12/2026 d'un article cité sans période n'est gardée que si elle diffère de la version actuelle.
for (const k of [...refs.keys()]) if (/@2026\|/.test(k) && !dites.has(k)) { const n = k.replace("@2026", ""); if (!textes[k] || textes[n] && textes[k][2] === textes[n][2]) { delete textes[k]; refs.delete(k); } delete absents[k]; }
fs.writeFileSync(path.join(__dirname, "..", "droit-textes.js"), "/* Articles de loi et extraits du BOFiP cités par Minotaure, mot pour mot. Fait par scripts/droit-textes.js : ne pas modifier à la main.\n   Sources : Légifrance (DILA) et BOFiP (DGFiP), Licence Ouverte. Codes lus à leur version du " + dateFr(Object.values(codes).map((k) => k.maj).sort().pop()) + ".\n   { \"code|article\": [alinéas, 1 si extrait, lien, source] } ; cgi@2026 : version au 31/12/2026 ; absents : 1, article sorti du code ; 2, article de TVA recodifié. */\nwindow.DROIT_TEXTES = { textes: " + JSON.stringify(textes, null, 0).replace(/"\],"/g, '"],\n"') + ",\nabsents: " + JSON.stringify(absents) + " };\n");
console.log(refs.size, "références,", Object.keys(textes).length, "citées"); console.log("Manquent :\n" + manque.join("\n"));
