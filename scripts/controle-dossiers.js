// Contrôle de « Mes dossiers » (1.268.0) : deux volets au clavier, déplacement et réunion annulables, copie automatique.
// Le dossier choisi est simulé par le stockage interne du navigateur : la vraie demande d'accord de Chrome et d'Edge se vérifie sur un poste.
// Usage :   node scripts/controle-dossiers.js     Demande Node et Playwright. Données fictives.
"use strict";
const { chromium } = require("playwright"), fs = require("fs"), path = require("path");
const RACINE = path.join(__dirname, ".."), BASE = "https://controle.local/", TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
let ko = 0;
function verifie(nom, obtenu, attendu) {
  const a = JSON.stringify(obtenu), b = JSON.stringify(attendu);
  if (a !== b) ko++;
  console.log((a === b ? "ok    " : "ÉCHEC ") + nom + (a === b ? "" : " : " + a + ", attendu " + b));
}
const FICHES = [["PEGASE CONSEIL", "interets-courus.html", "Intérêts courus", "Clôture 2026", 30], ["PEGASE CONSEIL", "fnp.html", "Calcul de FNP", "Électricité", 28], ["MIRABELLE ENTREPRISE", "tvs.html", "Taxes sur les véhicules", "2026", 22],
  ["MIRABELLE ENTREPRISE", "fnp.html", "Calcul de FNP", "Électricité", 20], ["MARCHAL GLOBAL", "transmission.html", "Transmission", "Projet 2027", 10]];
(async () => {
  const nav = await chromium.launch(), plantes = [];
  const ouvre = async () => {
    const ctx = await nav.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 800 } }), page = await ctx.newPage();
    await ctx.route("**/*", (r) => {
      const f = path.join(RACINE, decodeURIComponent(new URL(r.request().url()).pathname));
      if (!r.request().url().startsWith(BASE) || !f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.abort();
      return r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || "application/octet-stream" });
    });
    await ctx.addInitScript(() => {
      sessionStorage.setItem("fil-ariane-chargement-vu", "1");
      localStorage.setItem("mini-outils-compte", JSON.stringify({ email: "essai@exemple.fr", id: "x", categorie: "gratuit", outils: [] }));
      window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle("Copies", { create: true });
      FileSystemHandle.prototype.queryPermission = async () => localStorage.getItem("essai-accord") || "granted";
      FileSystemHandle.prototype.requestPermission = async () => { localStorage.removeItem("essai-accord"); return "granted"; };
    });
    page.setDefaultTimeout(6000);
    page.on("pageerror", (e) => plantes.push(e.message));
    page.va = async (n) => { await page.goto(BASE + n + ".html", { waitUntil: "load" }); await page.waitForTimeout(700); };
    await page.va("dossiers");
    await page.evaluate((l) => MiniDossiers.remet(l.map((a, i) => ({ id: "f" + i, dossier: a[0], outil: a[1], nomOutil: a[2], libelle: a[3], champs: { a: String(i) }, etat: null, creeLe: "2026-12-01T09:00:00Z", modifieLe: "2026-12-" + a[4] + "T10:00:00Z" }))), FICHES);
    await page.va("dossiers");
    page.base = () => page.evaluate(async () => (await MiniDossiers.toutes()).map((f) => [f.dossier, f.nomOutil, f.libelle, f.modifieLe].join("/")).sort());
    page.clic = (t) => page.evaluate((t) => [...document.querySelectorAll("button")].filter((x) => x.textContent.trim() === t && x.getClientRects().length).pop().click(), t);
    return page;
  };
  const essais = [
    async () => {
      const p = await ouvre(), ou = () => p.evaluate(() => [document.activeElement.getAttribute("data-ligne") || document.activeElement.id, document.querySelector("#detail h2").textContent]);
      const k = async (...t) => { for (const x of t) await p.keyboard.press(x); return ou(); };
      await p.focus("#recherche");
      verifie("10. Flèche bas : client suivant, ses enregistrements à droite", await k("ArrowDown", "ArrowDown"), ["d:MIRABELLE ENTREPRISE", "MIRABELLE ENTREPRISE"]);
      verifie("11. Flèche droite : premier enregistrement", await k("ArrowRight"), ["f:f2", "MIRABELLE ENTREPRISE"]);
      verifie("12. Flèche gauche : retour au client", await k("ArrowDown", "ArrowLeft"), ["d:MIRABELLE ENTREPRISE", "MIRABELLE ENTREPRISE"]);
      verifie("13. Une seule ligne par liste dans la tabulation", await p.evaluate(() => ["clients", "detail"].map((z) => document.querySelectorAll("#" + z + ' [data-ligne][tabindex="0"]').length)), [1, 1]);
      await p.setViewportSize({ width: 600, height: 800 }); await p.waitForTimeout(300);
      verifie("14. Fenêtre étroite : la liste d'une colonne", await p.evaluate(() => [document.querySelectorAll("#liste details").length, document.getElementById("volets").hidden]), [3, true]);
      await p.context().close();
    },
    async () => {
      const p = await ouvre(), avant = await p.base();
      await p.evaluate(() => [...document.querySelectorAll("#detail tr")].find((x) => /lectricit/.test(x.textContent)).querySelector(".plus-actions").click());
      await p.clic("Déplacer vers…"); await p.keyboard.type("mirabelle entreprise");
      verifie("20. Même libellé à l'arrivée : dit avant", await p.textContent("#deplace-valider"), "Garder les deux");
      await p.keyboard.press("Enter"); await p.waitForTimeout(500);
      verifie("21. Déplacé, rien de remplacé", (await p.base()).filter((x) => /^MIRABELLE.*FNP/.test(x)), ["MIRABELLE ENTREPRISE/Calcul de FNP/Électricité (copie)/2026-12-28T10:00:00Z", "MIRABELLE ENTREPRISE/Calcul de FNP/Électricité/2026-12-20T10:00:00Z"]);
      await p.clic("Annuler"); await p.waitForTimeout(500);
      verifie("22. Annulé à l'identique", await p.base(), avant);
      await p.evaluate(() => document.querySelector(".tete-client .plus-actions").click()); await p.clic("RenommerF2"); await p.fill("#nouveau-nom", "MARCHAL GLOBAL");
      verifie("23. Nom d'un autre dossier : dit avant", await p.textContent("#fenetre-renommer [type=submit]"), "Réunir les deux dossiers");
      await p.keyboard.press("Enter"); await p.waitForTimeout(500);
      verifie("24. Réunis", (await p.base()).filter((x) => /^MARCHAL GLOBAL/.test(x)).length, 3);
      await p.clic("Annuler"); await p.waitForTimeout(500);
      verifie("25. Séparés à l'identique", await p.base(), avant);
      const jumelles = (await p.evaluate(async () => { const x = (await MiniDossiers.toutes()).filter((f) => /^PEGASE/.test(f.dossier)); x.forEach((f) => { f.outil = "fnp.html"; f.libelle = ""; }); await MiniDossiers.remet(x); await MiniDossiers.renommeDossier("PEGASE CONSEIL", "PEGASE"); return (await MiniDossiers.toutes()).filter((f) => f.dossier === "PEGASE").map((f) => f.libelle); }));
      verifie("26. Renommer un dossier ne touche pas aux libellés", jumelles, ["", ""]);
      await p.context().close();
    },
    async () => {
      const p = await ouvre(), etat = () => p.evaluate(() => document.getElementById("derniereSauvegarde").textContent);
      const copies = () => p.evaluate(async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle("Copies", { create: true }), l = []; for await (const [n, h] of d.entries()) l.push([n, (await (await h.getFile()).text())]); return l.sort().map((x) => { let k = ""; try { k = JSON.parse(x[1]).fiches.length; } catch (e) {} return [x[0].replace(/copie-(?!ZZZZ)....-/, "copie-POSTE-"), k]; }); });
      const sauve = (l) => p.evaluate((l) => MiniDossiers.enregistre({ dossier: "MARCHAL GLOBAL", libelle: l, outil: "fnp.html", nomOutil: "FNP", champs: { a: l }, etat: null }).then(() => {}), l);
      await p.click("#copieAuto");
      verifie("30. Ce que contient la copie est dit avant le choix", /données de tous vos clients.*ce service l'enverra/.test(await p.textContent("#fenetre-copie")), true);
      await p.click("#copie-choisir"); await p.waitForTimeout(900);
      verifie("31. Première copie écrite", (await copies()).map((x) => x[1]), [5]);
      await p.evaluate(async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle("Copies"), po = MiniDossiers.etatCopie().poste, e = async (n) => { const w = await (await d.getFileHandle(n, { create: true })).createWritable(); await w.write("x"); await w.close(); }; for (let i = 1; i < 10; i++) { await e("fil-ariane-copie-" + po + "-2026-12-0" + i + ".ariane"); await e("fil-ariane-copie-ZZZZ-2026-11-0" + i + ".ariane"); } await e("bilan.pdf"); });
      await sauve("b"); await p.waitForTimeout(2000);
      const l = await copies();
      verifie("32. Sept copies de ce poste, la dernière à jour, aucun autre fichier touché", [l.filter((x) => /POSTE/.test(x[0])).length, l.filter((x) => x[1] === 6).length, l.filter((x) => /ZZZZ|bilan/.test(x[0])).length], [7, 1, 10]);
      // Écriture lente, page quittée avant la fin : l'écriture reste à faire, la page suivante la fait.
      await p.evaluate(() => { const c = FileSystemFileHandle.prototype.createWritable; FileSystemFileHandle.prototype.createWritable = async function () { await new Promise((o) => setTimeout(o, 3000)); return c.apply(this, arguments); }; });
      await sauve("b2"); await p.waitForTimeout(1700); await p.va("fnp"); await p.waitForTimeout(5200);
      verifie("32 bis. Page quittée pendant l'écriture : refaite ensuite", (await copies()).filter((x) => x[1] === 7).length, 1);
      await p.va("dossiers");
      await p.evaluate(() => localStorage.setItem("essai-accord", "prompt")); await sauve("c"); await p.waitForTimeout(1800);
      verifie("33. Accord retiré : en pause, sans question", /^Copie automatique en pause depuis le/.test(await etat()), true);
      await p.click("#copieAuto"); await p.waitForTimeout(900);
      verifie("34. « Autoriser de nouveau » : copie faite", [/^Dernière copie aujourd'hui/.test(await etat()), (await copies()).filter((x) => x[1] === 8).length], [true, 1]);
      await p.evaluate(async () => { for (const f of await MiniDossiers.toutes()) await MiniDossiers.supprime(f.id); }); await p.waitForTimeout(1900);
      verifie("35. Plus aucun dossier : la dernière copie reste", (await copies()).filter((x) => x[1] === 8).length, 1);
      await sauve("d"); await p.evaluate(async () => { await (await navigator.storage.getDirectory()).removeEntry("Copies", { recursive: true }); await MiniDossiers.copie(); });
      await p.waitForTimeout(1500);
      verifie("36. Dossier disparu : dit", /^La copie n'a pas pu être écrite/.test(await etat()), true);
      await p.context().close();
    }
  ];
  try { await Promise.all(essais.map((f) => f())); } catch (e) { ko++; console.log("ÉCHEC " + e.message.slice(0, 400)); }
  verifie("Aucune erreur dans les pages", plantes, []);
  await nav.close();
  console.log(ko ? "\n" + ko + " échec(s)" : "\nTous les contrôles passent.");
  process.exit(ko ? 1 : 0);
})();
