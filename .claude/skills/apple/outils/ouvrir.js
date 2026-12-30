// Ouvre une page du site local, telle quelle (« avant ») ou avec la maquette injectée (« apres »).
// Partagé par avant-apres.js, essai.js et cibles.js. Le format du réglage est en tête d'avant-apres.js.
const joue = (page, code) => page.evaluate((c) => new (Object.getPrototypeOf(async function () {}).constructor)(c)(), code);

module.exports = async function ouvre(nav, R, cote, surErreur) {
  const contexte = await nav.newContext({ viewport: { width: R.largeur || 1280, height: R.hauteur || 900 }, deviceScaleFactor: R.echelle || 2, serviceWorkers: "block", colorScheme: R.sombre ? "dark" : "light" });
  const hote = new URL(R.adresse).hostname;
  await contexte.route((u) => u.hostname !== hote, (r) => r.abort());
  // Écran de chargement (avant.js) : déjà vu, sinon il recouvre la page pendant plusieurs secondes.
  await contexte.addInitScript(() => sessionStorage.setItem("fil-ariane-chargement-vu", "1"));
  await contexte.addInitScript((outils) => localStorage.setItem("mini-outils-compte", JSON.stringify({ email: "essai@exemple.fr", id: "x", categorie: "gratuit", outils })), R.acces || []);
  const page = await contexte.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => surErreur(e.message));
  await page.goto(R.adresse);
  await page.waitForTimeout(900);
  await page.waitForFunction(() => !document.getElementById("chargement"));
  await page.evaluate((sombre) => {
    document.documentElement.classList.toggle("theme-sombre", sombre);
    [...document.querySelectorAll("button")].filter((b) => b.textContent.trim() === "Refuser").forEach((b) => b.click());
  }, !!R.sombre);
  if (R.prepare) await joue(page, R.prepare);
  if (cote === "apres") { if (R.css) await page.addStyleTag({ content: R.css }); if (R.js) await joue(page, R.js); }
  await page.waitForTimeout(400);
  return { contexte, page };
};
