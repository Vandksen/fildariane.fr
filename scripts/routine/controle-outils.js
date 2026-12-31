// Contrôle de tous les outils de Mini-outils, pour la routine lancée à la main (/routine-mini-outils).
// À lancer depuis la racine du dépôt : node scripts/routine/controle-outils.js [--json sortie.json]
//
// Ce que le script vérifie, sans navigateur :
//   10. chaque page des listes de commun.js (menu, wiki, référentiel, hors menu) existe, charge
//       commun.js, a un <title> et une description, et ses scripts et styles locaux existent ;
//   20. le numéro de version est le même dans commun.js, version.json et en tête de versions.html ;
//   30. chaque fichier mis en cache par sw.js existe, et chaque page d'outil y figure ;
//   40. chaque page d'outil publique figure dans sitemap.xml ;
//   50. les données mensuelles (donnees-mensuelles.js) ont été vérifiées il y a moins de 40 jours ;
//   60. chaque contrôle de moteur scripts/controle-*.js passe (lignes « ok » et « ÉCHEC »).
// Le contrôle des pages dans le navigateur (erreurs de la console) est fait à part par la routine.
"use strict";
var fs = require("fs");
var path = require("path");
var execFileSync = require("child_process").execFileSync;

var RACINE = path.resolve(__dirname, "..", "..");
var lit = function (f) { return fs.readFileSync(path.join(RACINE, f), "utf8"); };
var existe = function (f) { return fs.existsSync(path.join(RACINE, f)); };
var anomalies = [];   // { gravite: "erreur" | "alerte", ou, quoi }
function signale(gravite, ou, quoi) { anomalies.push({ gravite: gravite, ou: ou, quoi: quoi }); }

// ---------- 10. Pages des listes de commun.js ----------
var commun = lit("commun.js");
function liste(nom) {
  // Les listes ne contiennent pas de crochet : on s'arrête au premier « ] » (liste vide comprise).
  var m = commun.match(new RegExp("var " + nom + " = \\[([^\\]]*)\\];"));
  if (!m) { signale("erreur", "commun.js", "liste " + nom + " introuvable"); return []; }
  var r = [], re = /\{\s*fichier:\s*"([^"]+)"[^}]*\}/g, x;
  // Les lignes commentées (outils retirés) ne comptent pas.
  var corps = m[1].split("\n").filter(function (l) { return !/^\s*\/\//.test(l); }).join("\n");
  while ((x = re.exec(corps))) {
    var n = /\bnom:\s*"([^"]+)"/.exec(x[0]);
    // « minotaure.html#controles » : une vue d'une page déjà dans la liste.
    if (n && x[1].indexOf("#") === -1) r.push({ fichier: x[1], nom: n[1], pro: /pro:\s*true/.test(x[0]), liste: nom });
  }
  if (!r.length) signale("erreur", "commun.js", "liste " + nom + " vide ou illisible");
  return r;
}
// Les catégories d'outils se lisent dans la définition d'OUTILS : elles changent de temps en temps.
var def = commun.match(/var OUTILS = (\w+)\.concat\(([^)]*)\)/);
var categories = (def ? [def[1]].concat(def[2].split(",").map(function (n) { return n.trim(); })) : []).concat("CONTROLES_FEC", "ANALYSE", "HORS_MENU");
var outils = [].concat.apply([], categories.map(liste));
var donnees = [].concat(liste("WIKI"), liste("REFERENTIEL"));
var pages = outils.concat(donnees);
if (!def || outils.length < 40) signale("erreur", "commun.js", "listes des outils introuvables ou presque vides (" + outils.length + " outils lus) : le format de commun.js a peut-être changé");

pages.forEach(function (o) {
  if (!existe(o.fichier)) { signale("erreur", o.fichier, "page au menu introuvable"); return; }
  var html = lit(o.fichier);
  if (!/<script src="commun\.js/.test(html)) signale("erreur", o.fichier, "ne charge pas commun.js");
  if (!/<title>[^<]+<\/title>/.test(html)) signale("alerte", o.fichier, "pas de <title>");
  if (!/<meta name="description" content="[^"]+"/.test(html)) signale("alerte", o.fichier, "pas de description");
  var re = /(?:src|href)="([^"#?:]+\.(?:js|css|json|webmanifest))(?:\?[^"]*)?"/g, x;
  while ((x = re.exec(html))) if (!existe(x[1])) signale("erreur", o.fichier, "fichier appelé introuvable : " + x[1]);
});

// ---------- 20. Numéro de version ----------
var vCommun = (commun.match(/var VERSION = "([^"]+)"/) || [])[1];
var vJson = "";
try { vJson = JSON.parse(lit("version.json")).version; } catch (e) { signale("erreur", "version.json", "illisible"); }
var vPage = (lit("versions.html").match(/<span class="numero">([^<]+)<\/span>/) || [])[1] || "";
if (vCommun !== vJson) signale("erreur", "version.json", "version " + vJson + " différente de commun.js (" + vCommun + ")");
// versions.html regroupe les correctifs sous le numéro mineur (1.81 pour 1.81.3).
if (vCommun && vPage && vCommun.indexOf(vPage) !== 0) signale("alerte", "versions.html", "le premier bloc (" + vPage + ") ne correspond pas à la version " + vCommun);

// ---------- 30. Service worker ----------
var sw = lit("sw.js");
var cache = ((sw.match(/const FICHIERS = \[([\s\S]*?)\];/) || [])[1] || "").match(/"([^"]+)"/g) || [];
cache = cache.map(function (s) { return s.slice(1, -1); });
cache.forEach(function (f) { if (f !== "./" && !existe(f)) signale("erreur", "sw.js", "fichier mis en cache introuvable : " + f); });
pages.forEach(function (o) { if (cache.indexOf(o.fichier) === -1) signale("alerte", "sw.js", o.fichier + " n'est pas dans FICHIERS (pas disponible hors ligne)"); });

// ---------- 40. Plan du site ----------
var sitemap = lit("sitemap.xml");
// Une page « noindex » (Minotaure, wiki…) n'a pas à y figurer.
pages.filter(function (o) { return o.liste !== "HORS_MENU" && existe(o.fichier) && !/<meta name="robots" content="noindex/.test(lit(o.fichier)); }).forEach(function (o) {
  if (sitemap.indexOf("/" + o.fichier + "<") === -1) signale("alerte", "sitemap.xml", o.fichier + " absent du plan du site");
});

// ---------- 50. Données mensuelles ----------
var aujourdhui = new Date();
// Chaque bloc de premier niveau (deux espaces de retrait) porte sa date verifieLe.
var dm = lit("donnees-mensuelles.js"), re50 = /^  (\w+): \{\n(?:(?!^  \w+: \{)[\s\S])*?verifieLe:\s*"(\d{4}-\d{2}-\d{2})"/gm, y;
var blocs = [];
while ((y = re50.exec(dm))) {
  var jours = Math.round((aujourdhui - new Date(y[2] + "T12:00:00")) / 864e5);
  blocs.push({ bloc: y[1], verifieLe: y[2], jours: jours });
  if (jours > 40) signale("alerte", "donnees-mensuelles.js", y[1] + " vérifié le " + y[2] + " (il y a " + jours + " jours) : lancer la tâche maj-donnees-mini-outils");
}

// ---------- 60. Contrôles des moteurs ----------
var moteurs = fs.readdirSync(path.join(RACINE, "scripts")).filter(function (f) { return /^controle-.+\.js$/.test(f); }).sort();
var resultats = moteurs.map(function (f) {
  var sortie = "", code = 0;
  try { sortie = execFileSync("node", [path.join("scripts", f)], { cwd: RACINE, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 120000 }); }
  catch (e) { sortie = String(e.stdout || "") + String(e.stderr || ""); code = e.status || 1; }
  var ok = (sortie.match(/^ok\b/gm) || []).length, echecs = sortie.split("\n").filter(function (l) { return /^ÉCHEC/.test(l); });
  if (echecs.length) echecs.forEach(function (l) { signale("erreur", f, l.replace(/^ÉCHEC\s*/, "")); });
  else if (code) signale("erreur", f, "arrêt en erreur (code " + code + ") : " + sortie.trim().split("\n").slice(-1)[0]);
  return { script: f, ok: ok, echecs: echecs.length, code: code };
});

// ---------- Compte rendu ----------
var bilan = {
  date: aujourdhui.toISOString().slice(0, 10),
  version: vCommun,
  pages: pages.map(function (o) { return { fichier: o.fichier, nom: o.nom, liste: o.liste, pro: o.pro }; }),
  moteurs: resultats,
  donnees: blocs,
  anomalies: anomalies
};
var i = process.argv.indexOf("--json");
if (i !== -1 && process.argv[i + 1]) fs.writeFileSync(process.argv[i + 1], JSON.stringify(bilan, null, 2));

console.log("Version " + vCommun + " — " + outils.length + " outils, " + donnees.length + " pages du wiki et du référentiel");
resultats.forEach(function (r) { console.log((r.echecs || r.code ? "ÉCHEC " : "ok    ") + r.script + " : " + r.ok + " contrôles réussis" + (r.echecs ? ", " + r.echecs + " en échec" : "")); });
blocs.forEach(function (b) { console.log((b.jours > 40 ? "VIEUX " : "ok    ") + "donnée " + b.bloc + " vérifiée le " + b.verifieLe); });
var err = anomalies.filter(function (a) { return a.gravite === "erreur"; }).length;
console.log(anomalies.length ? "\n" + anomalies.length + " anomalie(s), dont " + err + " erreur(s) :" : "\nAucune anomalie.");
anomalies.forEach(function (a) { console.log("  [" + a.gravite + "] " + a.ou + " — " + a.quoi); });
process.exit(err ? 1 : 0);
