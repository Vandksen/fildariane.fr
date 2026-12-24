// Images d'aperçu des liens partagés (1200 × 630), une par page qui déclare images/og/<page>.jpg.
// Usage, depuis la racine du dépôt :   node scripts/apercus.js [page …]     (sans argument : toutes)
// Le titre est celui de la page (son <h1>), le logo celui du site (images/fil-ariane-logo.svg).
// À relancer si le logo, le slogan ou le nom d'un outil change. Demande Node et Playwright.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path"), { pathToFileURL } = require("url");
const RACINE = path.join(__dirname, "..");
const lit = (f) => fs.readFileSync(path.join(RACINE, f), "utf8");
const adresse = (f) => pathToFileURL(path.join(RACINE, f)).href;

const choix = process.argv.slice(2);
const pages = fs.readdirSync(RACINE).filter((f) => f.endsWith(".html")).map((f) => {
  const html = lit(f), image = html.match(/og:image" content="[^"]*\/images\/og\/([^"?]+)/), titre = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
  return image && titre && { nom: f.replace(".html", ""), image: image[1], titre: titre[1].replace(/\s+/g, " ").trim().replace(/'/g, "’") };
}).filter((p) => p && (!choix.length || choix.includes(p.nom)));

const logo = lit("images/fil-ariane-logo.svg").replace(/<\?xml[^>]*>/, "").replace(/fill="#275CAA"/g, 'fill="#F8F3E6"');
const visuel = (titre) => `<!DOCTYPE html><meta charset="utf-8"><style>
@font-face { font-family: "Inter Tight"; font-weight: 100 900; src: url(${adresse("polices/inter-tight-latin.woff2")}); }
@font-face { font-family: "Instrument Serif"; font-style: italic; src: url(${adresse("polices/instrument-serif-italique-latin.woff2")}); }
* { box-sizing: border-box; margin: 0; }
body { position: relative; width: 1200px; height: 630px; padding: 54px 72px 58px; overflow: hidden; display: flex; flex-direction: column; justify-content: space-between;
  color: #F8F3E6; font-family: "Inter Tight"; background: linear-gradient(90deg, rgba(8,20,110,.62), rgba(8,20,110,.34) 50%, rgba(8,20,110,0) 78%), url(${adresse("images/fond-tempete.jpg")}) center 78% / cover; }
em { font-family: "Instrument Serif"; font-style: italic; font-weight: 400; }
.marque { display: flex; align-items: center; gap: 16px; font-size: 38px; font-weight: 700; letter-spacing: -.01em; line-height: 1; }
.marque svg { width: 76px; height: 78px; }
.marque em { font-size: 1.3em; letter-spacing: 0; }
h1 { max-width: 800px; font-size: 84px; font-weight: 500; line-height: 1.02; letter-spacing: -.02em; text-wrap: balance; }
h1 em { display: inline-block; font-size: 1.08em; letter-spacing: -.01em; }
p { font-size: 27px; font-weight: 500; color: #DCE1FA; }
</style><div class="marque">${logo}<span>Le Fil d’<em>Ariane</em></span></div><h1>${titre}</h1><p>fildariane.fr</p>`;

(async () => {
  const nav = await chromium.launch(), page = await nav.newPage({ viewport: { width: 1200, height: 630 } });
  const source = path.join(RACINE, "scripts", ".apercu.html");   // fichier passager : les polices et le fond se chargent en local
  try {
    for (const p of pages) {
      fs.writeFileSync(source, visuel(p.titre));
      await page.goto(pathToFileURL(source).href);
      await page.evaluate(() => document.fonts.ready);
      const trop = await page.evaluate(() => document.querySelector("h1").scrollWidth > 800 || document.querySelector("h1").offsetHeight > 300);
      await page.screenshot({ path: path.join(RACINE, "images", "og", p.image), type: "jpeg", quality: 86 });
      console.log((trop ? "TITRE TROP LONG " : "") + p.image + " : " + p.titre.replace(/<[^>]+>/g, ""));
    }
  } finally { fs.rmSync(source, { force: true }); await nav.close(); }
})();
