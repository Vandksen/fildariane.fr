// Icônes de l'application (1.151.2) : la silhouette d'Ariane d'images/fil-ariane-icone.svg, en blanc
// sur le bleu du site, à la place de l'ancien « M » en pixels. Les fichiers gardent leur nom
// (icone-m-*.png) : manifestes et pages n'ont pas à changer.
// À relancer seulement si le dessin change, depuis la racine du site :  node icones/generer-ariane.js
// (Playwright requis ; il n'est pas une dépendance du site.)
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const racine = path.join(__dirname, "..");
const source = fs.readFileSync(path.join(racine, "images/fil-ariane-icone.svg"), "utf8");
const dessin = source.slice(source.indexOf(">", source.indexOf("<g")) + 1, source.lastIndexOf("</g>"));
// arrondi : rayon des coins sur 256 (0 = carré plein, l'appareil découpe lui-même) ; echelle : taille du dessin.
function svg(arrondi, echelle) {
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="100%" height="100%">' +
    '<rect width="256" height="256" rx="' + arrondi + '" fill="#1136DB"/>' +
    '<g transform="translate(128 130) scale(' + echelle + ') translate(-271 -276)">' + dessin + "</g></svg>";
}
const ICONES = [
  ["icone-m-192.png", 192, 48, 0.39],
  ["icone-m-512.png", 512, 48, 0.39],
  ["icone-m-512-maskable.png", 512, 0, 0.31],  // zone sûre : le dessin tient dans le cercle central (80 %)
  ["icone-m-180.png", 180, 0, 0.36],           // iPhone : carré plein, arrondi par le système
];
(async () => {
  const b = await chromium.launch();
  for (const [nom, taille, arrondi, echelle] of ICONES) {
    const p = await b.newPage({ viewport: { width: taille, height: taille } });
    await p.setContent('<body style="margin:0">' + svg(arrondi, echelle) + "</body>");
    await p.screenshot({ path: path.join(__dirname, nom), omitBackground: true });
    await p.close();
    console.log(nom);
  }
  await b.close();
})();
