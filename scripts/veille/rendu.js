/* Veille : lit des pages en JavaScript avec Chromium (appelé par collecte.py et lire.py).
   node rendu.js URL...          -> JSON [{url, liens:[{t,h}]}]   (liens de chaque page)
   node rendu.js --texte URL     -> JSON [{url, titre, texte}]    (texte lisible d'un article) */
const { chromium } = require('playwright');
(async () => {
  const args = process.argv.slice(2);
  const modeTexte = args[0] === '--texte';
  const urls = modeTexte ? args.slice(1) : args;
  const b = await chromium.launch();
  const ctx = await b.newContext({ locale: 'fr-FR', userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36' });
  const out = [];
  for (const u of urls) {
    const p = await ctx.newPage();
    try {
      await p.goto(u, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await p.waitForTimeout(3000);
      if (modeTexte) {
        const r = await p.evaluate(() => {
          const zone = document.querySelector('article') || document.querySelector('main') || document.body;
          return { titre: document.title, texte: (zone.innerText || '').replace(/\n{3,}/g, '\n\n').trim() };
        });
        out.push({ url: u, titre: r.titre, texte: r.texte });
      } else {
        const liens = await p.$$eval('a[href]', as => as.map(a => ({ t: (a.innerText || '').replace(/\s+/g, ' ').trim(), h: a.href })));
        out.push({ url: u, liens });
      }
    } catch (e) { out.push({ url: u, erreur: String(e).slice(0, 150) }); }
    await p.close();
  }
  await b.close();
  console.log(JSON.stringify(out));
})();
