// Contrôle dans la page de trois outils : Plafond véhicule, Taxes véhicules et Médecins du secteur 1.
// Saisies jamais perdues, frais en charges, textes du PDF : ce que les moteurs seuls ne montrent pas. Attendus calculés à la main.
// Usage :   node scripts/controle-pages-vehicules.js     Demande Node et Playwright.
"use strict";
const { chromium } = require("playwright"), fs = require("fs"), path = require("path"), http = require("http");
const RACINE = path.join(__dirname, ".."), TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json" };
let ko = 0;
function verifie(nom, bon, vu) { if (!bon) ko++; console.log((bon ? "ok    " : "ÉCHEC ") + nom + (bon ? "" : " : " + JSON.stringify(vu))); }
// PDF d'une page, une ligne de texte par élément.
function pdf(nom, lignes) {
  const s = "BT /F1 11 Tf 14 TL 50 780 Td " + lignes.map((l) => "(" + l.replace(/[()\\]/g, "\\$&") + ") Tj T*").join(" ") + " ET", x = [];
  let p = "%PDF-1.4\n";
  ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    "<</Length " + s.length + ">>\nstream\n" + s + "\nendstream", "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"].forEach((t, i) => { x.push(p.length); p += (i + 1) + " 0 obj\n" + t + "\nendobj\n"; });
  const d = p.length;
  p += "xref\n0 6\n0000000000 65535 f \n" + x.map((n) => String(n).padStart(10, "0") + " 00000 n \n").join("") + "trailer<</Size 6/Root 1 0 R>>\nstartxref\n" + d + "\n%%EOF";
  return { name: nom, mimeType: "application/pdf", buffer: Buffer.from(p, "latin1") };
}
const carte = (nom, i, b, marque, modele, co2, cv, energie) => pdf(nom, ["CERTIFICAT D'IMMATRICULATION", "A " + i, "B " + b, "C.1 MIRABELLE ENTREPRISE", "D.1 " + marque, "D.3 " + modele, "J M1", "J.1 VP", "J.3 CI",
  "K e2*2007/46*0405*00", "P.3 " + energie, "P.6 " + cv, "S.1 5", "V.7 " + co2, "V.9 715/2007*2018/1832EURO6"]);
const C1 = carte("carte 1.pdf", "GH-624-EZ", "28/06/2022", "PEUGEOT", "308", "134", "7", "GO"), C2 = carte("carte 2.pdf", "GK-318-LM", "14/03/2023", "RENAULT", "CLIO", "118", "5", "ES");
const VIDE = { name: "vide.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(0) }, ABIME = { name: "abime.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 abime") };

(async () => {
  const serveur = http.createServer((q, r) => {
    const f = path.join(RACINE, decodeURIComponent(q.url.split("?")[0]));
    if (!f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
  }).listen(0);
  await new Promise((ok) => serveur.once("listening", ok));
  const base = "http://localhost:" + serveur.address().port + "/", nav = await chromium.launch();
  const ouvre = async (nom, fait) => {
    const ctx = await nav.newContext({ serviceWorkers: "block" }), page = await ctx.newPage(), plantes = [];
    page.setDefaultTimeout(15000);
    await page.route((u) => !u.href.startsWith(base) && !/^(data|blob):/.test(u.href), (r) => r.abort());
    await ctx.addInitScript(() => sessionStorage.setItem("fil-ariane-chargement-vu", "1"));
    page.on("pageerror", (e) => plantes.push(e.message));
    await page.goto(base + nom + ".html", { waitUntil: "load" });
    await page.waitForFunction(() => window.MiniOutils && window.MiniDossiers);
    await page.waitForTimeout(400);
    const pose = (v) => page.evaluate((v) => Object.keys(v).forEach((id) => {
      const e = document.getElementById(id); if (e.type === "checkbox") e.checked = v[id]; else e.value = v[id];
      e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true }));
    }), v);
    const t = (id) => page.evaluate((id) => document.getElementById(id).textContent.replace(/[\u00a0\u202f]/g, " ").trim(), id);
    // Dossier enregistré avant l'ajout d'un champ : l'exemple, sans ce champ.
    const ancien = async (sans, change) => {
      const champs = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#contenu input[id]:not([type=file]), #contenu select[id]")].map((e) => [e.id, e.type === "checkbox" ? e.checked : e.value])));
      sans.forEach((k) => delete champs[k]);
      const quand = "2026-01-01T00:00:00Z", f = { format: "mini-outils-dossiers", version: 1, exporteLe: quand,
        fiches: [{ id: "ancien", dossier: "MIRABELLE ENTREPRISE", outil: nom + ".html", nomOutil: nom, libelle: "", champs: Object.assign(champs, change), etat: null, creeLe: quand, modifieLe: quand }] };
      await page.locator('input[type=file][accept*=".ariane"]').first().setInputFiles({ name: "ancien.ariane", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(f)) });
      await page.waitForTimeout(700);
    };
    await fait({ page, pose, t, ancien });
    verifie(nom + " : aucune erreur de page", !plantes.length, plantes);
    await ctx.close();
  };
  let r;

  // Exemple : recettes 98 000, honoraires 85 000. DF 1 960 + DG 2 550 + DH 3 050 = 7 560 ; sans DF, 5 600.
  await ouvre("medecins-secteur1", async ({ page, pose, t, ancien }) => {
    await pose({ fraisOu: "charges" });
    r = { total: await t("resultat"), table: await t("deductions"), note: await t("note"), xl: await page.evaluate(() => { const d = window.donneesExcel(); return [d.declare, d.df, d.nonRepris.replace(/[\u00a0\u202f]/g, " ")]; }),
      piste: await page.evaluate(() => { const l = document.querySelector("#deductions .a-piste").pisteCalcul.lignes; return l[l.length - 1][2]; }) };
    verifie("Frais en charges : 5 600 €, abattement hors du total", r.total === "5 600 €" && r.piste === 560000 && r.xl[0] === 560000 && r.xl[1] === 196000, r);
    verifie("… « non repris » à l'écran, dans la note et l'export", [r.table, r.xl[2]].every((x) => /Abattement de 2 % : 1 960 €, non repris, frais en charges/.test(x)) && /1\.960,00 Euros, non repris, frais en charges/.test(r.note) && /5\.600 Euros/.test(r.note), r);
    await pose({ option3: false });
    verifie("Frais en charges, sans les 3 % : 0 €, aucune déduction", await t("resultat") === "0 €" && /aucune déduction retenue/.test(await t("note")), await t("note"));
    await pose({ option3: true, fraisOu: "exploitant" });
    verifie("Compte de l'exploitant : 7 560 €, ni renoncement ni état à préciser", await t("resultat") === "7 560 €" && !/renoncement|À préciser/.test(await t("alertes")), await t("alertes"));
    await ancien(["fraisOu"], { dossier: "ANCIEN DOSSIER" });
    r = [await t("resultat"), await page.inputValue("#fraisOu"), await t("alertes"), await t("note"), await page.inputValue("#dossier")];
    verifie("Ancien dossier : total gardé, choix à préciser et demandé", r[4] === "ANCIEN DOSSIER" && r[0] === "7 560 €" && r[1] === "preciser" && /^À préciser/.test(r[2]) && /5 600 €/.test(r[2]) && /À préciser/.test(r[3]), r);
  });

  // Fiche ZZ-999-ZZ : l'exemple (1 509 €) sous une autre plaque ; cartes 1 (1 509 €) et 2 (488 €). Total 3 506 €.
  await ouvre("tvs", async ({ page, pose, t }) => {
    const lance = async (l) => { await page.evaluate(() => { document.getElementById("etatLecture").textContent = ""; }); await page.setInputFiles("#fichier", l); };
    const fini = () => page.waitForFunction(() => /fichiers :|lu\.$|illisible|vide|protégé/.test(document.getElementById("etatLecture").textContent) && document.getElementById("arreter").hidden, null, { timeout: 30000 });
    await pose({ immat: "ZZ-999-ZZ" });
    await lance([C1, C2]);
    verifie("Lot, fiche non enregistrée : confirmation avant toute lecture", await page.locator("dialog[open]").count() === 1 && /ZZ-999-ZZ/.test(await page.locator("dialog[open]").textContent()));
    await page.keyboard.press("Escape");
    verifie("… Échap : rien n'est lu, la fiche reste", await page.inputValue("#immat") === "ZZ-999-ZZ" && await page.evaluate(() => document.getElementById("lot").hidden));
    await lance([C1, C2]);
    await page.locator('dialog[open] [data-choix="oui"]').press("Enter");
    verifie("… pendant la lecture, la fiche et le parc sont fermés à la saisie", await page.evaluate(() => document.getElementById("fiche").inert && document.getElementById("parc").inert));
    await fini();
    r = [await t("montantTotal"), await t("parc"), await page.evaluate(() => document.getElementById("fiche").inert)];
    verifie("… les trois véhicules sont comptés : 3 506 €", r[0] === "3 506 €" && /ZZ-999-ZZ/.test(r[1]) && !r[2], r);
    await page.locator("#parc button", { hasText: "Modifier" }).first().click();
    await pose({ co2: "150" });
    await lance([C1, C2]);
    r = await page.locator("dialog[open]").textContent();
    await page.locator('dialog[open] [data-choix="oui"]').click();
    await fini();
    verifie("Modification non enregistrée du parc : demandée, puis gardée", /modifications ne sont pas enregistrées/.test(r) && /150 g\/km/.test(await t("parc")), [r, await t("parc")]);
    await lance(VIDE); await fini(); r = [await t("etatLecture")];
    await lance(ABIME); await fini(); r.push(await t("etatLecture"));
    await lance([VIDE, ABIME]); await fini(); r.push(await t("lot"));
    verifie("PDF vide ou abîmé : message en français, seul ou dans un lot", r[0] === "Fichier vide." && r[1] === "Fichier illisible." && /Fichier vide : aucun.*Fichier illisible : aucun/.test(r[2]), r);
  });
  await ouvre("tvs", async ({ page, t }) => {
    await page.setInputFiles("#fichier", [C1, C2]);
    verifie("Exemple intact : le lot est lu sans question", await page.locator("dialog[open]").count() === 0);
    await page.waitForFunction(() => /fichiers :/.test(document.getElementById("etatLecture").textContent));
    verifie("… 1 997 €", await t("montantTotal") === "1 997 €", await t("montantTotal"));
    await page.locator("#immat").focus(); await page.keyboard.type("ZZ-999-ZZ");
    await page.locator("#ajouter").focus(); await page.keyboard.press("Enter");
    verifie("Clavier : Entrée sur « Ajouter au parc »", /ZZ-999-ZZ/.test(await t("parc")));
    await page.locator("#parc button", { hasText: "Modifier" }).first().focus(); await page.keyboard.press("Enter");
    verifie("Clavier : Entrée sur « Modifier » ouvre la fiche du véhicule", await page.inputValue("#immat") === "GH-624-EZ");
  });

  await ouvre("plafond-vehicule", async ({ page, pose }) => {
    // Textes confiés au PDF, relevés à la source.
    const textes = () => page.evaluate(() => {
      const vrai = window.MiniPdf.fiche, l = [];
      window.MiniPdf.fiche = function () {
        const f = vrai.apply(this, arguments);
        ["texte", "ligne", "tableau"].forEach((n) => { const a = f[n]; f[n] = function () { l.push(JSON.stringify([].slice.call(arguments))); return a.apply(this, arguments); }; });
        return f;
      };
      try { window.justificatifPdf(); } finally { window.MiniPdf.fiche = vrai; }
      return l.join("\n");
    });
    await pose({ declaration: "is", cede: true, dateCession: "2028-12-31" }); r = await textes();
    verifie("PDF d'une société à l'IS : ni colonne « Part privée », ni guide 2035, ni part professionnelle", /pas de part privée/.test(r) && !/"Part privée"|2035|part professionnelle/.test(r), r.slice(-900));
    await pose({ mode: "location", cede: false }); r = await textes();
    verifie("… de même en location", /pas de part privée/.test(r) && !/"Part privée"|2035/.test(r), r.slice(-600));
    await pose({ mode: "achat", declaration: "bnc" }); r = await textes();
    verifie("PDF d'un libéral : part privée et guide 2035 gardés", /"Part privée"/.test(r) && /Guide fiscal 2035/.test(r));
    // Tabulation depuis le dossier jusqu'au choix de la déclaration, puis flèche ou Entrée.
    const choix = page.locator(".champ:has(#declaration) button, .champ:has(#declaration) [role=radio]");
    await choix.last().focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(150);
    verifie("Clavier : Entrée choisit la société à l'IS", await page.inputValue("#declaration") === "is");
    await page.locator("#dotation").focus(); await page.keyboard.press("Space");
    verifie("Clavier : Espace active l'écriture de dotation", await page.locator("#lignes tr").count() === 2);
  });

  const compat = fs.readFileSync(path.join(RACINE, "logiciels-compatibles.html"), "utf8").split("\n").filter((l) => /medecins-secteur1\.html/.test(l)).join("");
  verifie("Logiciels compatibles : plus d'écriture annoncée pour les médecins", compat && !/[Éé]criture|6 colonnes/.test(compat), compat);

  await nav.close(); serveur.close();
  console.log(ko ? "\n" + ko + " contrôle(s) en échec." : "\nTous les contrôles sont bons.");
  process.exitCode = ko ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });
