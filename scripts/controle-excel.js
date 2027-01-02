// Contrôle des classeurs Excel (excel.js, excel-methodes.js).
// Pour chaque outil équipé (window.donneesExcel), ouvre la page avec son exemple, fait le classeur, puis le
// recalcule dans LibreOffice sans les valeurs de l'outil : chaque cellule recalculée doit égaler celle de l'outil.
// Vérifie aussi : un seul onglet, la réponse remplie, le logo du cabinet présent pour lui seul.
// Usage :   node scripts/controle-excel.js [page …]     Demande Node, Playwright, LibreOffice (soffice) et unzip.
//   CLASSEURS=dossier : garde les classeurs dans ce dossier.
//   VARIANTES=1 : refait le classeur pour chaque choix de chaque liste, case et bouton radio de la page.
//   PART=1/4 : ne traite que la première de quatre parts, pour lancer les parts en même temps.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { execFileSync } = require("child_process");
const RACINE = path.join(__dirname, ".."), choix = process.argv.slice(2);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2" };
const pages = fs.readdirSync(RACINE).filter((f) => f.endsWith(".html") && /window\.donneesExcel = /.test(fs.readFileSync(path.join(RACINE, f), "utf8"))).map((f) => f.slice(0, -5)).filter((p) => !choix.length || choix.includes(p));

// Saisies complémentaires : un outil sans résultat dans son exemple, ou un second cas à couvrir.
if (process.env.PART) { const [k, n] = process.env.PART.split("/").map(Number); for (let i = pages.length - 1; i >= 0; i--) if (i % n !== k - 1) pages.splice(i, 1); }
const CAS = fs.existsSync(path.join(__dirname, "controle-excel-cas.js")) ? require("./controle-excel-cas.js") : {};

function cellules(fichier) {   // { A1: valeur } de la feuille ; textes partagés de LibreOffice compris
  const lis = (n) => { try { return execFileSync("unzip", ["-p", fichier, n], { maxBuffer: 1e9, stdio: ["ignore", "pipe", "ignore"] }).toString("utf8"); } catch (e) { return ""; } };
  const clair = (t) => t.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  const partages = (lis("xl/sharedStrings.xml").match(/<si>[\s\S]*?<\/si>|<si\/>/g) || []).map(clair), r = {};
  for (const m of lis("xl/worksheets/sheet1.xml").matchAll(/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    if (!m[3]) continue;
    const v = (m[3].match(/<v>([\s\S]*?)<\/v>/) || [])[1], t = (m[2].match(/ t="(\w+)"/) || [])[1];
    r[m[1]] = { f: /<f/.test(m[3]), v: t === "s" ? partages[+v] : t === "inlineStr" || t === "str" || t === "e" ? clair(m[3].replace(/<f[\s\S]*?<\/f>/, "")) : v === undefined ? undefined : Number(v), t };
  }
  return r;
}

(async () => {
  const serveur = http.createServer((q, r) => {
    const f = path.join(RACINE, decodeURIComponent(q.url.split("?")[0]));
    if (!f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
  }).listen(0);
  await new Promise((ok) => serveur.once("listening", ok));
  const base = "http://localhost:" + serveur.address().port + "/", temp = fs.mkdtempSync(path.join(os.tmpdir(), "excel-")), garde = process.env.CLASSEURS;
  if (garde) fs.mkdirSync(garde, { recursive: true });
  const nav = await chromium.launch(), aVoir = [];
  let ko = 0;
  const erreur = (n, t) => { ko++; console.log("KO  " + n + " : " + t); };
  try {
    for (const p of pages) {
      const cas = [{ nom: "" }].concat(CAS[p] || []).filter((c, i, l) => !(l[1] && l[1].seul && !i));
      for (const c of cas) {
        const nom = p + (c.nom ? "-" + c.nom : "");
        const ctx = await nav.newContext({ serviceWorkers: "block" }), page = await ctx.newPage(), plantes = [];
        await page.route((u) => !u.href.startsWith(base) && !/^(data|blob):/.test(u.href), (r) => r.abort());
        page.on("pageerror", (e) => plantes.push(e.message));
        try {
          await page.goto(base + p + ".html", { waitUntil: "load" });
          await page.waitForFunction(() => window.MiniOutils);
          await page.waitForTimeout(150);
          if (c.fait) await page.evaluate(c.fait);
          if (c.fait) await page.waitForTimeout(200);
          const r = await page.evaluate(async (logo) => {
            const b64 = (o) => { let s = ""; for (let i = 0; i < o.length; i += 8192) s += String.fromCharCode.apply(null, o.subarray(i, i + 8192)); return btoa(s); };
            const a = await window.MiniOutils.classeurExcel();
            if (!a) return null;
            const creer = window.MiniZip.creer;   // second classeur, sans les valeurs de l'outil
            window.MiniZip.creer = function () { const z = creer(), aj = z.ajoute; z.ajoute = function (n, t) { return aj.call(z, n, /sheet1\.xml$/.test(n) ? t.replace(/(<\/f>)<v>[^<]*<\/v>/g, "$1") : t); }; return z; };
            const n = await window.MiniOutils.classeurExcel();
            window.MiniZip.creer = creer;
            // Logo : absent pour un visiteur, présent dès que le compte du cabinet est connecté.
            const image = (o) => { let s = ""; for (let i = 0; i < o.length; i += 8192) s += String.fromCharCode.apply(null, o.subarray(i, i + 8192)); return s.includes("xl/media/logo."); };
            const sans = image(a.octets);
            document.documentElement.classList.add("categorie-cabinet");
            const avec = image((await window.MiniOutils.classeurExcel()).octets);
            document.documentElement.classList.remove("categorie-cabinet");
            return { nom: a.nom, plein: b64(a.octets), nu: b64(n.octets), logo: !sans && avec, sans: sans, avec: avec };
          });
          if (!r) { erreur(nom, "pas de résultat avec l'exemple"); continue; }
          if (!r.logo) erreur(nom, "logo du cabinet : " + (r.sans ? "présent sans compte du cabinet" : "absent pour le cabinet"));
          fs.writeFileSync(path.join(temp, nom + ".plein.xlsx"), Buffer.from(r.plein, "base64"));
          fs.writeFileSync(path.join(temp, nom + ".xlsx"), Buffer.from(r.nu, "base64"));
          if (garde) fs.copyFileSync(path.join(temp, nom + ".plein.xlsx"), path.join(garde, nom + ".xlsx"));
          aVoir.push([nom, r.nom]);
          if (process.env.VARIANTES) {
            const v = await page.evaluate(async () => {
              const pause = (n) => new Promise((ok) => setTimeout(ok, n)), sortie = [], b64 = (o) => { let s = ""; for (let i = 0; i < o.length; i += 8192) s += String.fromCharCode.apply(null, o.subarray(i, i + 8192)); return btoa(s); };
              const creer = window.MiniZip.creer, page = document.getElementById("contenu") || document.querySelector("main"), dit = (e) => ["input", "change"].forEach((t) => e.dispatchEvent(new Event(t, { bubbles: true })));
              const essaie = async (nom) => {
                await pause(20);
                try {
                  const a = await window.MiniOutils.classeurExcel(); if (!a) return;
                  window.MiniZip.creer = function () { const z = creer(), aj = z.ajoute; z.ajoute = function (n, t) { return aj.call(z, n, /sheet1\.xml$/.test(n) ? t.replace(/(<\/f>)<v>[^<]*<\/v>/g, "$1") : t); }; return z; };
                  const n = await window.MiniOutils.classeurExcel(); window.MiniZip.creer = creer;
                  sortie.push({ nom, plein: b64(a.octets), nu: b64(n.octets) });
                } catch (e) { window.MiniZip.creer = creer; sortie.push({ nom, faute: e.message }); }
              };
              for (const e of [...page.querySelectorAll("select, input[type=checkbox], input[type=radio], button[aria-pressed=false]")].filter((e) => !e.disabled && (e.offsetParent || e.parentElement.offsetParent) && !/^import/.test(e.id)).slice(0, 45)) {
                if (!e.isConnected) continue;   // la page a redessiné ce champ
                const id = e.id || e.name || e.className || "champ";
                if (e.tagName === "SELECT") { const avant = e.value; for (const o of [...e.options].slice(0, 12)) if (o.value !== avant) { e.value = o.value; dit(e); await essaie(id + "=" + o.value); if (!e.isConnected) break; } e.value = avant; dit(e); }
                else if (e.tagName === "BUTTON") { const avant = [...e.parentElement.children].find((b) => b.getAttribute("aria-pressed") === "true"); e.click(); await essaie("bouton " + e.textContent.trim().slice(0, 30)); if (avant && avant.isConnected) avant.click(); }
                else if (e.type === "checkbox") { e.click(); await essaie(id + "=" + e.checked); if (e.isConnected) e.click(); }
                else if (!e.checked) { const avant = e.name && page.querySelector('input[name="' + e.name + '"]:checked'); e.click(); await essaie(id + "=" + e.value); if (avant && avant.isConnected) avant.click(); }
              }
              return sortie;
            });
            v.forEach((x, i) => {
              const n = nom + "~" + i;
              if (x.faute) return erreur(nom + " (" + x.nom + ")", x.faute);
              fs.writeFileSync(path.join(temp, n + ".plein.xlsx"), Buffer.from(x.plein, "base64")); fs.writeFileSync(path.join(temp, n + ".xlsx"), Buffer.from(x.nu, "base64"));
              aVoir.push([n, x.nom]);
            });
          }
        } catch (e) { erreur(nom, String(e.message).split("\n")[0]); }
        finally { if (plantes.length) erreur(nom, "erreur de la page : " + plantes[0]); await ctx.close(); }
      }
    }
    if (aVoir.length) {
      const sortie = path.join(temp, "recalcul");
      execFileSync("soffice", ["-env:UserInstallation=file://" + path.join(temp, "profil"), "--headless", "--convert-to", "xlsx", "--outdir", sortie].concat(aVoir.map((v) => path.join(temp, v[0] + ".xlsx"))), { stdio: "ignore" });
      for (const [nom, fichier] of aVoir) {
        const a = cellules(path.join(temp, nom + ".plein.xlsx")), b = cellules(path.join(sortie, nom + ".xlsx"));
        const feuilles = execFileSync("unzip", ["-Z1", path.join(temp, nom + ".plein.xlsx")]).toString().match(/worksheets\/[^/]+\.xml/g).length;
        let n = 0; const ecarts = [];
        for (const k in a) {
          if (!a[k].f) continue;
          n++;
          const x = a[k].v, y = b[k] && b[k].v;
          if (typeof x === "number" ? !(typeof y === "number" && Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(x))) : String(x || "") !== String(y === undefined ? "" : y)) ecarts.push(k + " outil " + x + ", tableur " + y);
        }
        if (feuilles !== 1) erreur(nom, feuilles + " onglets");
        if (ecarts.length) erreur(nom, ecarts.length + " écarts : " + ecarts.slice(0, 6).join(" | "));
        else console.log("ok  " + nom + " : " + n + " formules — " + fichier);
      }
    }
  } finally { await nav.close(); serveur.close(); fs.rmSync(temp, { recursive: true, force: true }); }
  console.log(ko ? ko + " anomalie(s)" : "Tout est juste : " + aVoir.length + " classeurs");
  process.exit(ko ? 1 : 0);
})();
