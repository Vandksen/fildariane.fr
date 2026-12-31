// Relevé des outils du menu, pour choisir la prochaine cible de /apple. Lecture seule.
//   node cibles.js [http://127.0.0.1:8765] [page.html …]
// Par page : erreurs, débordement sur téléphone (390 px), champs sans nom accessible, petites cibles au toucher,
// textes sous 11 px affichés, champs visibles et dernier passage noté dans decisions.md.
// Ce sont des indices pour savoir où regarder : ils ne disent rien de l'utilité métier d'un outil.
const fs = require("fs"), path = require("path"), { chromium } = require("playwright"), ouvre = require("./ouvrir.js");
const RACINE = path.resolve(__dirname, "../../../.."), base = (process.argv[2] || "http://127.0.0.1:8765").replace(/\/$/, "");
const commun = fs.readFileSync(path.join(RACINE, "commun.js"), "utf8"), decisions = fs.readFileSync(path.join(__dirname, "../decisions.md"), "utf8");
const liste = (nom) => {
  const m = commun.match(new RegExp("var " + nom + " = \\[([^\\]]*)\\];"));
  const corps = m ? m[1].split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n") : "";
  return [...corps.matchAll(/fichier:\s*"([^"]+)",[^}]*?\bnom:\s*"([^"]+)"/g)].filter((x) => !x[1].includes("#")).map((x) => ({ page: x[1], nom: x[2] }));
};
// Les catégories se lisent dans la définition d'OUTILS : elles changent de temps en temps.
const def = commun.match(/var OUTILS = (\w+)\.concat\(([^)]*)\)/);
const noms = def ? [def[1], ...def[2].split(",").map((n) => n.trim()), "ANALYSE", "CONTROLES_FEC"] : [];
const vides = noms.filter((n) => !liste(n).length);
if (vides.length) console.error("Catégories non lues dans commun.js :", vides.join(", "));
let outils = noms.flatMap(liste).filter((o, k, t) => t.findIndex((x) => x.page === o.page) === k);
if (outils.length < 10) { console.error("Listes des outils introuvables dans commun.js : le format a changé"); process.exit(1); }
if (process.argv.length > 3) outils = outils.filter((o) => process.argv.slice(3).includes(o.page));
const acces = outils.map((o) => o.page.replace(".html", ""));

const mesure = () => {
  const visibles = [...document.querySelectorAll(["input:not([type=hidden])", "textarea", "select", "button", "a[href]"].map((b) => "#contenu " + b).join())].filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
  const champs = visibles.filter((e) => /INPUT|TEXTAREA|SELECT/.test(e.tagName));
  const nomme = (e) => (e.labels && e.labels.length) || e.getAttribute("aria-label") || e.getAttribute("aria-labelledby") || e.title;
  const textes = [...document.querySelectorAll("#contenu *")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && e.checkVisibility());
  return {
    deborde: Math.max(0, document.documentElement.scrollWidth - innerWidth),
    champs: champs.length, sansNom: champs.filter((e) => !nomme(e)).length,
    petites: visibles.filter((e) => !(e.tagName === "A" && getComputedStyle(e).display === "inline")).filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < 24 || r.height < 24); }).length,
    petitTexte: textes.filter((e) => parseFloat(getComputedStyle(e).fontSize) * (e.currentCSSZoom || 1) < 11).length
  };
};

(async () => {
  const nav = await chromium.launch(), lignes = [];
  const file = [...outils];
  const travaille = async () => {
    for (let o; (o = file.shift());) {
      const erreurs = []; let m;
      try {
        const { contexte, page } = await ouvre(nav, { adresse: base + "/" + o.page, largeur: 390, hauteur: 844, echelle: 1, acces }, "avant", (e) => erreurs.push(e));
        m = await page.evaluate(mesure); await contexte.close();
      } catch (e) { erreurs.push("page non mesurée : " + e.message.split("\n")[0]); }
      const passages = decisions.split("\n").filter((l) => l.startsWith("|") && l.includes("`" + o.page + "`")).map((l) => l.split("|")[1].trim());
      lignes.push({ ...o, erreurs, ...m, passage: passages.sort().pop() || "jamais" });
    }
  };
  try { await Promise.all([1, 2, 3, 4].map(travaille)); } finally { await nav.close(); }
  const poids = (l) => l.erreurs.length * 100 + (l.deborde > 2 ? 20 : 0) + (l.sansNom || 0) * 2 + (l.petites || 0) + (l.petitTexte || 0) / 5;
  lignes.sort((a, b) => poids(b) - poids(a));
  console.log("| Outil | Page | Erreurs | Déborde (px) | Champs | Sans nom | Petites cibles | Petits textes | Dernier passage |\n|---|---|---|---|---|---|---|---|---|");
  lignes.forEach((l) => console.log(`| ${l.nom} | ${l.page} | ${l.erreurs.length} | ${l.deborde ?? "?"} | ${l.champs ?? "?"} | ${l.sansNom ?? "?"} | ${l.petites ?? "?"} | ${l.petitTexte ?? "?"} | ${l.passage} |`));
  lignes.filter((l) => l.erreurs.length).forEach((l) => console.log("\n" + l.page + " : " + l.erreurs.join(" ; ")));
})().catch((e) => { console.error(e.message); process.exit(1); });
