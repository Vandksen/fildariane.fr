// Essai à l'aveugle : joue des gestes sur l'écran A ou B, sans dire lequel est la maquette, et les compte.
//   node essai.js reglage.json A|B gestes.json dossier-de-sortie
// Le réglage est celui d'avant-apres.js, avec "aveugle": { "A": "apres", "B": "avant" } (ordre à tirer au sort).
// gestes.json (tout est rejoué depuis le début à chaque appel ; [] pour seulement regarder) :
//   [["clic", "sélecteur ou text=Libellé"], ["saisie", "sélecteur", "valeur"], ["touche", "Tab"], ["attend", 500]]
// Sorties : 0.png (départ), 1.png… après chaque geste, puis le bilan dans la console.
const fs = require("fs"), path = require("path"), { chromium } = require("playwright"), ouvre = require("./ouvrir.js");
const [, , reglage, lettre, gestes, sortie] = process.argv;
const R = JSON.parse(fs.readFileSync(reglage, "utf8")), G = JSON.parse(fs.readFileSync(gestes, "utf8")), S = path.resolve(sortie || ".");
const cote = (R.aveugle || {})[lettre];
if (cote !== "avant" && cote !== "apres") { console.error(`Écran « ${lettre} » absent du champ "aveugle" du réglage`); process.exit(1); }
fs.mkdirSync(S, { recursive: true });

(async () => {
  const nav = await chromium.launch(), bilan = { ecran: lettre, clics: 0, saisies: 0, touches: 0, echecs: [], erreursDePage: [] };
  try {
    const { page } = await ouvre(nav, { ...R, echelle: 1 }, cote, (m) => bilan.erreursDePage.push(m));
    await page.screenshot({ path: path.join(S, "0.png") });
    for (const [k, [quoi, ou, valeur]] of G.entries()) {
      try {
        if (quoi === "clic") { await page.locator(ou).filter({ visible: true }).first().click({ timeout: 3000 }); bilan.clics++; }
        else if (quoi === "saisie") { await page.locator(ou).filter({ visible: true }).first().fill(String(valeur), { timeout: 3000 }); bilan.saisies++; }
        else if (quoi === "touche") { await page.keyboard.press(ou); bilan.touches++; }
        else if (quoi === "attend") await page.waitForTimeout(Math.min(+ou || 0, 5000));
        else throw new Error("geste inconnu : " + quoi);
      } catch (e) { bilan.echecs.push(`geste ${k + 1} (${quoi} ${ou}) : ${e.message.split("\n")[0]}`); }
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(S, k + 1 + ".png") });
    }
  } finally { await nav.close(); }
  console.log(JSON.stringify(bilan, null, 1));
  if (bilan.echecs.length) process.exitCode = 1;
})().catch((e) => { console.error(e.message); process.exit(1); });
