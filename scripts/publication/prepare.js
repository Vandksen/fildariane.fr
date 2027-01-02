/* Prépare la version publique du site dans _site/ : seuls les fichiers utiles aux visiteurs y sont copiés.
   Tout le reste (.claude/, scripts/, README.md, AGENTS.md…) reste dans le dépôt et n'est jamais publié.
   Principe : liste de ce qui est autorisé. Un nouveau dossier n'est publié que s'il est ajouté à DOSSIERS.
   Usage, depuis la racine du dépôt : node scripts/publication/prepare.js */
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const RACINE = path.resolve(__dirname, "..", ".."), SORTIE = path.join(RACINE, "_site");
const DOSSIERS = ["aides-portail", "anciens-outils", "demos", "dvf", "goodies", "icones", "images", "modeles", "polices", "sources", "vendor"];
const RACINE_OK = /^(?:[^/]+\.(?:html|css|js|webmanifest)|robots\.txt|sitemap\.xml|version\.json|veille\.json|LICENSE)$/;
const REFUS = /(?:^|\/)(?:\.[^/]*|controle-[^/]*\.js|[^/]*\.(?:md|py|sql|sh|toml|jsonc))$/;

const suivis = execFileSync("git", ["ls-files", "-z"], { cwd: RACINE, maxBuffer: 1 << 26 }).toString("utf8").split("\0").filter(Boolean);
const publies = suivis.filter((f) => !REFUS.test(f) && (f.includes("/") ? DOSSIERS.includes(f.split("/")[0]) : RACINE_OK.test(f)));

fs.rmSync(SORTIE, { recursive: true, force: true });
for (const f of publies) {
  const cible = path.join(SORTIE, f);
  fs.mkdirSync(path.dirname(cible), { recursive: true });
  fs.copyFileSync(path.join(RACINE, f), cible);
}

// Contrôle : un fichier appelé par une page ou gardé hors connexion, présent dans le dépôt mais écarté, arrête la publication.
const ensemble = new Set(publies), ecartes = new Set(suivis.filter((f) => !ensemble.has(f))), manquants = new Set();
const verifie = (adresse, origine) => {
  if (/^(?:[a-z]+:|\/\/|#)/i.test(adresse)) return;
  let f = adresse.split(/[?#]/)[0];
  try { f = decodeURIComponent(f); } catch (e) { return; }
  f = path.posix.normalize(f).replace(/^\//, "");
  if (ecartes.has(f)) manquants.add(f + " (demandé par " + origine + ")");
};
for (const f of publies.filter((x) => x.endsWith(".html"))) {
  for (const m of fs.readFileSync(path.join(RACINE, f), "utf8").matchAll(/(?:href|src)="([^"]+)"/g)) verifie(m[1], f);
}
const liste = fs.readFileSync(path.join(RACINE, "sw.js"), "utf8").match(/const FICHIERS = \[([\s\S]*?)\n\];/);
if (!liste) { console.error("Liste FICHIERS introuvable dans sw.js."); process.exit(1); }
for (const m of liste[1].matchAll(/"([^"]+)"/g)) {
  verifie(m[1], "sw.js");
  if (m[1] !== "./" && !ensemble.has(m[1])) manquants.add(m[1] + " (demandé par sw.js)");
}
if (manquants.size) { console.error("Publication arrêtée, fichiers manquants :\n- " + [...manquants].join("\n- ")); process.exit(1); }
console.log(publies.length + " fichiers publiés, " + ecartes.size + " gardés privés.");
