// Icônes de l'application : le buste d'Ariane (images/fil-ariane-buste.svg, depuis 1.151.26), en blanc
// sur le bleu du site. Avant 1.151.26 : la silhouette entière d'images/fil-ariane-icone.svg, qui reste
// le dessin des PDF (pdf.js). Les fichiers gardent leur nom (icone-m-*.png) : manifestes et pages n'ont pas à changer.
// À relancer seulement si le dessin change, depuis la racine du site :  node icones/generer-ariane.js
// (Playwright requis ; il n'est pas une dépendance du site.)
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const racine = path.join(__dirname, "..");
const source = fs.readFileSync(path.join(racine, "images/fil-ariane-buste.svg"), "utf8");
// Dessin : tout ce qui suit le carré de fond (défs du découpage comprises), sans la balise de fin.
const defs = source.slice(source.indexOf("<defs>"), source.indexOf("</defs>") + 7);
const dessin = source.slice(source.indexOf("<g"), source.lastIndexOf("</svg>"));
// arrondi : rayon des coins sur 256 (0 = carré plein, l'appareil découpe lui-même) ; echelle : taille du dessin (1 = comme dans le SVG).
function svg(arrondi, echelle) {
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="100%" height="100%">' +
    '<rect width="256" height="256" rx="' + arrondi + '" fill="#1136DB"/>' +
    defs + '<g transform="translate(128 128) scale(' + echelle + ') translate(-128 -128)">' + dessin + "</g></svg>";
}
// Fichier « .ariane » (file_handlers du manifeste) : une page bleue au coin haut droit replié, avec le même buste.
function svgFichier() {
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="100%" height="100%">' +
    '<path d="M59 13H156L212 69V228A15 15 0 0 1 197 243H59A15 15 0 0 1 44 228V28A15 15 0 0 1 59 13Z" fill="#1136DB"/>' +
    '<path d="M156 13L212 69H156Z" fill="#9BB0FF"/>' +
    defs + '<g transform="translate(128 152) scale(0.98) translate(-128 -128)">' + dessin + "</g></svg>";
}
const ICONES = [
  ["icone-m-192.png", 192, 48, 1],
  ["icone-m-512.png", 512, 48, 1],
  ["icone-m-512-maskable.png", 512, 0, 0.9],  // zone sûre : le dessin tient dans le cercle central (80 %)
  ["icone-m-180.png", 180, 0, 1],           // iPhone : carré plein, arrondi par le système
  ["fichier-ariane-192.png", 192],
  ["fichier-ariane-512.png", 512],
];
(async () => {
  const b = await chromium.launch();
  for (const [nom, taille, arrondi, echelle] of ICONES) {
    const p = await b.newPage({ viewport: { width: taille, height: taille } });
    await p.setContent('<body style="margin:0">' + (echelle ? svg(arrondi, echelle) : svgFichier()) + "</body>");
    await p.screenshot({ path: path.join(__dirname, nom), omitBackground: true });
    await p.close();
    console.log(nom);
  }
  await b.close();
})();
