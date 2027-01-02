/* Contrôle du filigrane et des protections contre la recopie (section 70 de .claude/CLAUDE.md) : chaque page, chaque
   classeur Excel, chaque PDF, robots.txt et AGENTS.md.
   Usage : node scripts/controle-filigrane.js */
"use strict";
var fs = require("fs"), path = require("path"), vm = require("vm"), racine = path.join(__dirname, ".."), fautes = [];
function source(nom) { return fs.readFileSync(path.join(racine, nom), "utf8"); }
function exige(vrai, message) { if (!vrai) fautes.push(message); }
function liste(dossier, fin) { return fs.readdirSync(path.join(racine, dossier)).filter(function (f) { return f.endsWith(fin); }).map(function (f) { return path.posix.join(dossier, f); }); }

// 10. Une seule mention, la même partout.
var MENTION = /var PROTECTION = "([^"]+)"/.exec(source("pdf.js"))[1];
exige(source("docx.js").indexOf('var PROTECTION = "' + MENTION + '"') > 0, "docx.js : mention différente de pdf.js");
exige(source("commun.js").indexOf("© " + MENTION) > 0, "commun.js : mention du pied de page différente de pdf.js");

// 20. Pages : mention, réserve de fouille et filigrane. Seule exception : le fichier de vérification de Google.
var pages = liste(".", ".html").concat(liste("anciens-outils", ".html"), liste("aides-portail", ".html")).filter(function (f) { return !/^google[0-9a-f]+\.html$/.test(f); });
pages.forEach(function (f) {
  var s = source(f);
  exige(s.indexOf('<meta name="copyright" content="' + MENTION) > 0, f + " : mention « copyright » absente");
  exige(s.indexOf('<meta name="tdm-reservation" content="1">') > 0, f + " : « tdm-reservation » absente");
  exige(/<link rel="stylesheet" href="(\.\.\/)?filigrane\.css">/.test(s), f + " : filigrane.css non appelé");
  // L'adresse de la feuille suit <base>, qui doit donc être lu avant.
  exige(s.indexOf("<base ") < s.indexOf("filigrane.css"), f + " : filigrane.css appelé avant <base>, donc introuvable");
});
exige(source("sw.js").indexOf('"filigrane.css"') > 0, "sw.js : filigrane.css absent de FICHIERS");

// 30. Sources des exports : aucun classeur ni PDF fabriqué hors des deux passages communs.
liste(".", ".js").concat(pages).forEach(function (f) {
  var s = source(f);
  if (/"\[Content_Types\]\.xml"/.test(s) && /xl\/workbook\.xml/.test(s) && f !== "docx.js") exige(/\.logoClasseur\(/.test(s), f + " : classeur sans logoClasseur, donc sans filigrane");
  if (f !== "pdf.js") exige(!/["'`]%PDF-/.test(s), f + " : PDF écrit sans pdf.js, donc sans filigrane");
});

// 40. Essais : un classeur avec et sans logo, un PDF entier, discret, paysage, et une page de tiers.
var fen = {};
fen.window = fen;
fen.document = { documentElement: { classList: { contains: function () { return false; } } }, getElementById: function () { return null; }, querySelector: function () { return null; }, currentScript: null };
Object.assign(fen, { atob: atob, btoa: btoa, TextEncoder: TextEncoder, TextDecoder: TextDecoder, Uint8Array: Uint8Array, setTimeout: setTimeout, URL: URL, Image: function () {}, MutationObserver: function () { this.observe = function () {}; }, location: { href: "http://localhost/" },
  fetch: function () { return Promise.reject(new Error("hors ligne")); }, XMLHttpRequest: function () { this.open = this.send = this.overrideMimeType = function () {}; }, localStorage: { getItem: function () { return null; }, setItem: function () {} } });
vm.createContext(fen);
vm.runInContext(source("docx.js"), fen);
vm.runInContext(source("pdf.js"), fen);
[null, { largeur: 1, hauteur: 1, jpeg: "AAAA" }].forEach(function (logo) {
  ["", '<pageMargins left="1"/><headerFooter><oddFooter>x</oddFooter></headerFooter><ignoredErrors/>', "<ignoredErrors/><tableParts/>"].forEach(function (suite) {
    var lu = Buffer.from(fen.MiniZip.creer().ajoute("[Content_Types].xml", "<Types></Types>").ajoute("xl/worksheets/sheet1.xml", '<worksheet><sheetData><row r="1"></row></sheetData>' + suite + "</worksheet>").logoClasseur(logo).octets()).toString("utf8");
    var ordre = ["<sheetData", "<headerFooter", "<oddHeader", "<oddFooter", "<ignoredErrors", "<drawing ", "<picture ", "<tableParts"].map(function (b) { return lu.indexOf(b); }).filter(function (k) { return k >= 0; });
    exige(lu.indexOf(MENTION) > 0 && lu.indexOf("<picture ") > 0 && lu.indexOf("xl/media/filigrane.png") > 0, "classeur : filigrane absent");
    exige(ordre.every(function (k, i) { return !i || k > ordre[i - 1]; }), "classeur : éléments de la feuille dans le désordre");
    exige((lu.indexOf("<drawing ") > 0) === !!logo, "classeur : logo");
  });
});
function pdf(prepare) { var d = fen.MiniPdf.creer(); d.texte(50, 50, "Essai"); prepare(d); return Buffer.from(d.octets()).toString("latin1"); }
var nb = function (s, r) { return (s.match(r) || []).length; }, BAS = /9 Td \(Le Fil d/g, TRAVERS = / cm \/Fil Do/g;
var entier = pdf(function (d) { d.nouvellePage(); });
exige(nb(entier, BAS) === 2 && nb(entier, TRAVERS) === 2, "PDF : filigrane absent d'une page");
var discret = pdf(function (d) { d.filigrane = "discret"; });
exige(nb(discret, /9 Td \(Mod.le de document prot/g) === 1 && nb(discret, TRAVERS) === 0 && !/ Td \([^)]*Ariane/.test(discret), "PDF discret : la mention seule est attendue, sans le nom du site");
var tiers = pdf(function (d) { d.nouvellePage().pageTierce(); });
exige(nb(tiers, BAS) === 1, "PDF : page de tiers, sans filigrane");
exige(pdf(function (d) { d.paysage = true; }) !== pdf(function () {}), "PDF paysage : place du filigrane");

// 50. Robots et agents d'intelligence artificielle.
var robots = source("robots.txt"), groupe = robots.slice(0, robots.indexOf("User-agent: *"));
["GPTBot", "ChatGPT-User", "ClaudeBot", "Claude-User", "Google-Extended", "PerplexityBot", "CCBot", "Bytespider", "Meta-ExternalAgent", "MistralAI-User"].forEach(function (r) { exige(groupe.indexOf("User-agent: " + r + "\n") >= 0, "robots.txt : " + r + " non bloqué"); });
exige(/\nDisallow: \/\n/.test(groupe), "robots.txt : interdiction des robots d'IA absente");
exige(/recopier/.test(source("AGENTS.md")) && /recopier/.test(source(".claude/CLAUDE.md")), "consigne aux IA absente");

if (fautes.length) { console.log(fautes.join("\n") + "\n" + fautes.length + " anomalie(s)"); process.exit(1); }
console.log("Filigrane et protections : " + pages.length + " pages, classeurs et PDF, tout est juste.");
