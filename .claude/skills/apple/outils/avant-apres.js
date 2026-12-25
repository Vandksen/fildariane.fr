// Images « avant / après » d'une proposition, éléments changés entourés et numérotés, plus un détail agrandi de chacun.
//   node avant-apres.js reglage.json dossier-de-sortie
// Le site n'est pas modifié : la maquette (CSS et JavaScript) est injectée dans la page ouverte.
// Réglage :
// {
//   "adresse": "http://127.0.0.1:8765/note-synthese.html",
//   "largeur": 1280, "hauteur": 900, "sombre": false,
//   "acces": ["reunion-synthese"],            outils ouverts au compte fictif (facultatif)
//   "prepare": "JavaScript",                  joué des deux côtés : remplir l'outil avec des données fictives
//   "css": "…", "js": "…",                    la maquette, jouée du seul côté « après »
//   "cadre": "main .panel",                   facultatif : ne montrer que cet élément
//   "changements": [{ "avant": "sélecteur", "apres": "sélecteur" }]   l'un des deux suffit (élément ajouté ou retiré)
// }
// Sorties : avant.png, apres.png, focus-1-avant.png, focus-1-apres.png…
const fs = require("fs"), path = require("path"), { chromium } = require("playwright");
const R = JSON.parse(fs.readFileSync(process.argv[2], "utf8")), SORTIE = path.resolve(process.argv[3] || ".");
fs.mkdirSync(SORTIE, { recursive: true });

async function vue(nav, cote) {
  const contexte = await nav.newContext({ viewport: { width: R.largeur || 1280, height: R.hauteur || 900 }, deviceScaleFactor: 2, serviceWorkers: "block", colorScheme: R.sombre ? "dark" : "light" });
  const hote = new URL(R.adresse).hostname;
  await contexte.route((u) => u.hostname !== hote, (r) => r.abort());
  await contexte.addInitScript((outils) => localStorage.setItem("mini-outils-compte", JSON.stringify({ email: "essai@exemple.fr", id: "x", categorie: "gratuit", outils })), R.acces || []);
  const page = await contexte.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => console.log(cote, "erreur de page :", e.message));
  await page.goto(R.adresse);
  await page.waitForTimeout(900);
  await page.evaluate((sombre) => {
    document.documentElement.classList.toggle("theme-sombre", sombre);
    [...document.querySelectorAll("button")].filter((b) => b.textContent.trim() === "Refuser").forEach((b) => b.click());
  }, !!R.sombre);
  const joue = (code) => page.evaluate((c) => new (Object.getPrototypeOf(async function () {}).constructor)(c)(), code);
  if (R.prepare) await joue(R.prepare);
  if (cote === "apres") { if (R.css) await page.addStyleTag({ content: R.css }); if (R.js) await joue(R.js); }
  await page.waitForTimeout(400);

  const cibles = (R.changements || []).map((c, k) => ({ n: k + 1, sel: c[cote] })).filter((c) => c.sel);
  // Détails d'abord, sans repère ; puis la vue d'ensemble, avec les repères.
  for (const c of cibles) {
    const e = page.locator(c.sel).first();
    if (!(await e.count()) || !(await e.isVisible())) { console.log(cote, "introuvable ou caché :", c.sel); process.exitCode = 1; continue; }
    await e.scrollIntoViewIfNeeded();
    const b = await e.boundingBox(), v = page.viewportSize(), m = 24, x = Math.max(0, b.x - m), y = Math.max(0, b.y - m);
    await page.screenshot({ path: path.join(SORTIE, `focus-${c.n}-${cote}.png`), clip: { x, y, width: Math.min(v.width - x, b.width + 2 * m), height: Math.min(v.height - y, b.height + 2 * m) } });
  }
  const cadre = R.cadre ? page.locator(R.cadre).first() : null;
  if (cadre) await cadre.scrollIntoViewIfNeeded(); else await page.evaluate(() => window.scrollTo(0, 0));
  await page.evaluate((cibles) => cibles.forEach((c) => {
    const e = document.querySelector(c.sel); if (!e) return;
    const r = e.getBoundingClientRect(), d = document.createElement("div"), p = document.createElement("b");
    d.style.cssText = `position:absolute;z-index:2147483647;pointer-events:none;box-sizing:border-box;left:${r.left + scrollX - 5}px;top:${r.top + scrollY - 5}px;width:${r.width + 10}px;height:${r.height + 10}px;border:3px solid #C2410C;border-radius:10px`;
    p.textContent = c.n;
    p.style.cssText = "position:absolute;right:-13px;top:-13px;width:26px;height:26px;border-radius:13px;background:#C2410C;color:#fff;font:700 15px/26px Arial,sans-serif;text-align:center";
    d.appendChild(p); document.documentElement.appendChild(d);
    // Au-dessus des fenêtres de dialogue ouvertes, qui recouvrent tout le reste.
    if (d.showPopover) { d.style.cssText += ";inset-inline-end:auto;inset-block-end:auto;margin:0;padding:0;background:transparent;overflow:visible"; d.popover = "manual"; d.showPopover(); }
  }), cibles);
  const fichier = path.join(SORTIE, cote + ".png");
  if (cadre) await cadre.screenshot({ path: fichier }); else await page.screenshot({ path: fichier });
  await contexte.close();
}

(async () => {
  const nav = await chromium.launch();
  try { await Promise.all([vue(nav, "avant"), vue(nav, "apres")]); } finally { await nav.close(); }
  console.log("Images dans", SORTIE);
})().catch((e) => { console.error(e.message); process.exit(1); });
