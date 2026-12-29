// Contrôle des justificatifs PDF en forme de raisonnement (pdf.js, MiniPdf.fiche avec « sans »).
// Pour chaque outil équipé : clic sur « Justificatif PDF », puis lecture du fichier. Vérifie la question posée, la
// réponse (la même que dans le classeur Excel), les parties 10 à 40 dans l'ordre et la numérotation sans trou.
// Usage :   node scripts/controle-pdf.js [page …]     Demande Node, Playwright et pdftotext.
//   JUSTIFICATIFS=dossier : garde les PDF dans ce dossier. CABINET=1 : présentation du compte du cabinet.
//   PART=1/4 : ne traite que la première de quatre parts, pour lancer les parts en même temps.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { execFileSync } = require("child_process");
const RACINE = path.join(__dirname, ".."), choix = process.argv.slice(2);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png", ".woff2": "font/woff2" };
const pages = fs.readdirSync(RACINE).filter((f) => f.endsWith(".html") && /MiniPdf\.fiche\(.*\{ sans: /.test(fs.readFileSync(path.join(RACINE, f), "utf8"))).map((f) => f.slice(0, -5)).filter((p) => !choix.length || choix.includes(p));
if (process.env.PART) { const [k, n] = process.env.PART.split("/").map(Number); for (let i = pages.length - 1; i >= 0; i--) if (i % n !== k - 1) pages.splice(i, 1); }
const CAS = require("./controle-excel-cas.js"), serre = (t) => String(t).replace(/\s+/g, " ").trim();

(async () => {
  const serveur = http.createServer((q, r) => {
    const f = path.join(RACINE, decodeURIComponent(q.url.split("?")[0]));
    if (!f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
  }).listen(0);
  await new Promise((ok) => serveur.once("listening", ok));
  const base = "http://localhost:" + serveur.address().port + "/", sortie = process.env.JUSTIFICATIFS || fs.mkdtempSync(path.join(os.tmpdir(), "pdf-"));
  fs.mkdirSync(sortie, { recursive: true });
  const nav = await chromium.launch();
  let ko = 0;
  for (const p of pages) for (const c of [{ nom: "" }].concat(CAS[p] || []).filter((c, i, l) => !(l[1] && l[1].seul && !i))) {
    const nom = p + (c.nom ? "-" + c.nom : ""), ctx = await nav.newContext({ serviceWorkers: "block", acceptDownloads: true }), page = await ctx.newPage(), plantes = [], fautes = [];
    await page.route((u) => !u.href.startsWith(base) && !/^(data|blob):/.test(u.href), (r) => r.abort());
    page.on("pageerror", (e) => plantes.push(e.message));
    page.on("console", (m) => { if (/Raisonnement du PDF/.test(m.text())) plantes.push(m.text()); });
    try {
      await page.goto(base + p + ".html", { waitUntil: "load" });
      await page.waitForFunction(() => window.MiniOutils);
      await page.waitForTimeout(200);
      if (c.fait) { await page.evaluate(c.fait); await page.waitForTimeout(200); }
      if (process.env.CABINET) await page.evaluate(async () => { document.documentElement.classList.add("categorie-cabinet"); await window.MiniOutils.chargeExcel(); await window.MiniPdf.prepareLogo(); });
      const [t] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.evaluate(() => document.getElementById("pdf").click())]);
      const fichier = path.join(sortie, nom + ".pdf");
      await t.saveAs(fichier);
      const lu = serre(execFileSync("pdftotext", ["-layout", fichier, "-"]).toString());
      const m = await page.evaluate(() => { const x = window.MiniOutils.raisonnement(); if (!x) return null; const r = x.lignes.map((l) => l.cellules).find((l) => l[0] && l[0].style.reponse); return { question: x.question, reponse: r && r[1].texte }; });
      if (!m) fautes.push("raisonnement non établi");
      else {
        const colle = (t) => serre(t).replace(/ /g, "");
        if (!colle(lu).includes(colle(m.question))) fautes.push("question absente");
        if (m.reponse && !colle(lu).includes(colle(m.reponse))) fautes.push("réponse absente : " + m.reponse);
        const nos = [...lu.matchAll(/(?:^| )(\d0)\. [A-ZÀ-Ý’']{2}/g)].map((x) => +x[1]);
        if (nos.some((n, i) => n !== (i + 1) * 10) || nos.length < 4) fautes.push("numérotation " + nos.join(", "));
      }
      if (/undefined|NaN|\[object/.test(lu)) fautes.push("valeur illisible");
      if (plantes.length) fautes.push(plantes[0]);
      const n = execFileSync("pdfinfo", [fichier]).toString().match(/Pages:\s+(\d+)/)[1];
      if (fautes.length) ko++;
      console.log((fautes.length ? "KO  " : "ok  ") + nom + " : " + n + " page(s)" + (fautes.length ? " — " + fautes.join(" ; ") : ""));
    } catch (e) { ko++; console.log("KO  " + nom + " : " + (plantes[0] || String(e.message).split("\n")[0])); }
    await ctx.close();
  }
  await nav.close(); serveur.close();
  if (!process.env.JUSTIFICATIFS) fs.rmSync(sortie, { recursive: true, force: true });
  console.log(ko ? ko + " anomalie(s)" : "Tout est juste");
  process.exit(ko ? 1 : 0);
})();
