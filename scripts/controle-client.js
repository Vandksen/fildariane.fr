// Contrôle du client ouvert d'un outil à l'autre (1.270.0) : barre unique, sous-titre, dossiers récents, fermeture et annulation, comptabilité d'une autre société.
// Usage :   node scripts/controle-client.js     Demande Node et Playwright. Données fictives.
"use strict";
const { chromium } = require("playwright"), fs = require("fs"), path = require("path");
const RACINE = path.join(__dirname, ".."), BASE = "https://controle.local/", TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
let ko = 0;
function verifie(nom, obtenu, attendu) {
  const a = JSON.stringify(obtenu), b = JSON.stringify(attendu);
  if (a !== b) ko++;
  console.log((a === b ? "ok    " : "ÉCHEC ") + nom + (a === b ? "" : " : " + a + ", attendu " + b));
}
const FICHES = [["PEGASE CONSEIL", "interets-courus.html", "Intérêts courus", "Clôture 2026", 30], ["PEGASE CONSEIL", "fnp.html", "Calcul de FNP", "Loyer", 29], ["PEGASE CONSEIL", "fnp.html", "Calcul de FNP", "Électricité", 28],
  ["MIRABELLE ENTREPRISE", "fnp.html", "Calcul de FNP", "Électricité", 20], ["MARCHAL GLOBAL", "transmission.html", "Transmission", "Projet 2027", 10]];
const ecriture = (n, d, c, D, C) => ["OD", "Divers", n, d, c, "Compte", "", "", "P" + n, d, "Ligne", D, C, "", "", d, "", ""].join("\t");
const FEC = ["JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise",
  ecriture(1, "20260105", "607000", "100,00", "0,00"), ecriture(1, "20260105", "401000", "0,00", "100,00"), ecriture(2, "20261231", "512000", "300,00", "0,00"), ecriture(2, "20261231", "707000", "0,00", "300,00")].join("\r\n");
(async () => {
  const nav = await chromium.launch(), plantes = [];
  const ouvre = async (compte = true) => {
    const ctx = await nav.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 800 } });
    await ctx.route("**/*", (r) => {
      const f = path.join(RACINE, decodeURIComponent(new URL(r.request().url()).pathname));
      if (!r.request().url().startsWith(BASE) || !f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.abort();
      return r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || "application/octet-stream" });
    });
    await ctx.addInitScript((compte) => {
      sessionStorage.setItem("fil-ariane-chargement-vu", "1");
      if (compte) localStorage.setItem("mini-outils-compte", JSON.stringify({ email: "essai@exemple.fr", id: "x", categorie: "gratuit", outils: [] }));
    }, compte);
    const equipe = (page) => {
      page.setDefaultTimeout(6000);
      page.on("pageerror", (e) => plantes.push(e.message));
      page.va = async (n) => { await page.goto(BASE + n, { waitUntil: "load" }); await page.waitForTimeout(1200); };
      page.titre = () => page.evaluate(() => { const b = document.getElementById("barre-page-dossier"); return b && !b.hidden ? b.textContent.trim() : ""; });
      page.clic = async (t) => { await page.evaluate((t) => [...document.querySelectorAll("button")].filter((x) => x.textContent.trim() === t && x.getClientRects().length).pop().click(), t); await page.waitForTimeout(600); };
      page.base = () => page.evaluate(async () => JSON.stringify(await MiniDossiers.toutes()));
      page.lignes = () => page.evaluate(() => [...document.querySelectorAll("#dossiers-recents .recent")].map((x) => x.firstElementChild.nextElementSibling && x.matches(".recent-client") ? x.children[1].textContent + " " + x.children[2].textContent : x.children[0].textContent));
      return page;
    };
    const page = equipe(await ctx.newPage());
    await page.va("dossiers.html");
    if (compte) await page.evaluate((l) => MiniDossiers.remet(l.map((a, i) => ({ id: "f" + i, dossier: a[0], outil: a[1], nomOutil: a[2], libelle: a[3], champs: {}, etat: null, creeLe: "2026-12-01T09:00:00Z", modifieLe: "2026-12-" + a[4] + "T10:00:00Z" }))), FICHES);
    page.autre = async () => equipe(await ctx.newPage());
    return page;
  };
  const essais = [
    async () => {
      const p = await ouvre(), avant = await p.base();
      await p.va("fnp.html?fiche=f1");
      verifie("10. Enregistrement ouvert, en sous-titre", await p.titre(), "PEGASE CONSEIL — Loyer");
      await p.va("interets-courus.html");
      verifie("11. Outil suivant : même client, nouveau calcul, rien de modifié", [await p.titre(), await p.inputValue("#dossier"), await p.evaluate(() => MiniDossiers.saisieModifiee())], ["PEGASE CONSEIL — nouveau calcul", "PEGASE CONSEIL", false]);
      verifie("12. Le calcul existant est proposé, pas ouvert", await p.textContent(".calculs-existants button"), "Ouvrir « Clôture 2026 »");
      await p.va("fnp.html");
      verifie("13. Retour : l'enregistrement ouvert dans cette fenêtre", await p.titre(), "PEGASE CONSEIL — Loyer");
      const q = await p.autre(); await q.va("fnp.html");
      verifie("14. Une autre fenêtre n'hérite de rien", await q.titre(), "Aucun dossier ouvert");
      verifie("15. Aucun enregistrement changé", await p.base() === avant, true);
    },
    async () => {
      const p = await ouvre();
      await p.va("fnp.html?fiche=f1"); await p.va("interets-courus.html");
      await p.fill("#taux", "3,21"); await p.waitForTimeout(1300);
      await p.va("tvs.html"); await p.va("interets-courus.html");
      verifie("20. Saisie non sauvegardée retrouvée, avec son client", [await p.titre(), await p.inputValue("#taux")], ["PEGASE CONSEIL — nouveau calcul", "3,21"]);
      await p.keyboard.press("Control+s"); await p.waitForTimeout(400);
      verifie("21. « Sauvegarder » propose le client ouvert", await p.inputValue("#dossier-nom"), "PEGASE CONSEIL");
      await p.keyboard.press("Escape");
      await p.click("#barre-page-dossier"); await p.clic("Fermer le dossier");
      verifie("22. Dossier fermé : outil vidé", [await p.titre(), await p.inputValue("#taux") !== "3,21"], ["Aucun dossier ouvert", true]);
      await p.clic("Annuler");
      verifie("23. « Annuler » rend le client et la saisie", [await p.titre(), await p.inputValue("#taux")], ["PEGASE CONSEIL — nouveau calcul", "3,21"]);
    },
    async () => {
      const p = await ouvre();
      await p.va("fnp.html");
      verifie("30. Dossiers récents", await p.lignes(), ["PEGASE CONSEIL 3", "MIRABELLE ENTREPRISE 1", "MARCHAL GLOBAL 1"]);
      await p.evaluate(() => document.querySelectorAll(".recent-client")[1].click());
      verifie("31. Déplier n'ouvre rien", [await p.titre(), (await p.lignes()).slice(1, 4)], ["Aucun dossier ouvert", ["MIRABELLE ENTREPRISE 1", "Ouvrir ce dossier", "Calcul de FNP"]]);
      await p.evaluate(() => document.querySelector(".recent-ouvrir").click()); await p.waitForTimeout(600);
      verifie("32. « Ouvrir ce dossier »", await p.titre(), "MIRABELLE ENTREPRISE — nouveau calcul");
      await p.evaluate(() => document.getElementById("entree-recents").click());
      verifie("33. Masqués depuis les réglages", await p.evaluate(() => document.getElementById("dossiers-recents").hidden), true);
      await p.evaluate(() => MiniDossiers.renommeDossier("MIRABELLE ENTREPRISE", "MIRABELLE")); await p.va("tvs.html");
      verifie("34. Dossier renommé ailleurs : plus de client fantôme", await p.titre(), "Aucun dossier ouvert");
    },
    async () => {
      const p = await ouvre(), ligne = () => p.evaluate(() => document.getElementById("compta-ici").innerText);
      await p.va("resultat-exceptionnel.html");
      await p.setInputFiles("#compta-fichier", { name: "111222333FEC20261231.txt", mimeType: "text/plain", buffer: Buffer.from(FEC, "latin1") }); await p.waitForTimeout(2000);
      await p.va("interets-courus.html?fiche=f0"); await p.va("resultat-exceptionnel.html"); await p.waitForTimeout(1200);
      verifie("40. Comptabilité d'une autre société : pas chargée, c'est dit", /non chargée ici.*Le dossier ouvert est « PEGASE CONSEIL »/.test(await ligne()), true);
      verifie("41. Un FEC n'a qu'un SIREN : au choix, pour ce client ou non", await p.evaluate(() => [...document.querySelectorAll("#compta-ici button")].map((b) => b.textContent)), ["Charger dans PEGASE CONSEIL", "Passer à SIREN 111 222 333"]);
      await p.va("presentation-comptes.html"); await p.waitForTimeout(1500);
      verifie("42. Présentation des comptes : pas chargée non plus", [/non chargée ici/.test(await ligne()), await p.titre()], [true, "PEGASE CONSEIL — nouveau calcul"]);
      await p.va("tvs.html");
      verifie("43. Pas d'encart d'identité sur un SIREN seul", await p.evaluate(() => !!document.getElementById("identite-ici")), false);
      await p.va("resultat-exceptionnel.html"); await p.waitForTimeout(1000); await p.fill("#dossier", "ESSAI"); await p.waitForTimeout(900);
      await p.evaluate(() => [...document.querySelectorAll("#compta-ici button")].find((b) => /^Passer à/.test(b.textContent)).click()); await p.waitForTimeout(300); await p.clic("Passer"); await p.waitForTimeout(3500);
      verifie("44. « Passer à … » ferme le dossier et charge", [/^Depuis la comptabilité ouverte/.test((await ligne()).trim()), await p.titre()], [true, "Aucun dossier ouvert"]);
      verifie("45. La saisie laissée garde son client", await p.evaluate(() => Object.keys(localStorage).filter((k) => /reprise-resultat/.test(k)).map((k) => JSON.parse(localStorage.getItem(k)).client)), ["PEGASE CONSEIL"]);
      await p.va("interets-courus.html?fiche=f0"); await p.va("resultat-exceptionnel.html"); await p.waitForTimeout(1200); await p.clic("Charger dans PEGASE CONSEIL"); await p.waitForTimeout(2500);
      const la = [/^Depuis la comptabilité ouverte/.test((await ligne()).trim()), await p.titre()];
      await p.va("lmnp.html"); await p.waitForTimeout(2500);
      verifie("46. « Charger dans … » : dans ce dossier, et les outils suivants la chargent", [la, /^Depuis la comptabilité ouverte/.test((await ligne()).trim())], [[true, "PEGASE CONSEIL — nouveau calcul"], true]);
    },
    async () => {
      const p = await ouvre(), lignes = () => p.evaluate(() => [...document.querySelectorAll("#palette-liste .palette-ligne span")].map((x) => x.textContent)), tape = async (t) => { await p.fill("#palette input", t); await p.waitForTimeout(150); return lignes(); };
      await p.va("interets-courus.html"); await p.keyboard.press("Control+k"); await p.waitForTimeout(400);
      verifie("60. Recherche à vide : les récents d'abord", (await lignes()).slice(0, 2), ["PEGASE CONSEIL — Clôture 2026", "PEGASE CONSEIL — Loyer"]);
      verifie("61. « march » : le client avant l'outil", (await tape("march")).slice(0, 2), ["MARCHAL GLOBAL", "Marchand de biens"]);
      verifie("62. « pdf » : l'export de l'outil d'abord", (await tape("pdf"))[0], "Justificatif PDF");
      await p.keyboard.press("Escape"); await p.fill("#taux", "3,33"); await p.keyboard.press("Tab"); await p.keyboard.press("Control+k"); await tape("justificatif"); await p.keyboard.press("Enter"); await p.waitForTimeout(400);
      verifie("65. PDF depuis la recherche : même avertissement sur l'exemple", await p.evaluate(() => /portent? encore l'exemple/.test((document.querySelector("dialog[open]") || {}).textContent || "")), true);
      await p.keyboard.press("Escape"); await p.evaluate(() => { window.copies = 0; document.getElementById("copier").addEventListener("click", () => window.copies++); });
      await p.keyboard.press("Control+k"); await tape("fnp"); await p.keyboard.press("Control+Enter"); await p.waitForTimeout(300);
      verifie("66. Ctrl+Entrée dans la recherche ne copie pas les écritures", await p.evaluate(() => window.copies), 0);
      await p.keyboard.press("Control+k"); await tape("march"); await p.keyboard.press("Enter"); await p.waitForTimeout(700);
      verifie("63. Entrée : le client s'ouvre dans l'outil", await p.titre(), "MARCHAL GLOBAL — nouveau calcul");
      await p.click("#recherche-menu"); await p.keyboard.type("fnp"); await p.keyboard.press("Enter"); await p.waitForTimeout(1200);
      verifie("64. Depuis le champ du menu", p.url().split("/").pop(), "fnp.html");
      await p.keyboard.press("Control+k"); await p.waitForTimeout(300); await p.keyboard.press("Escape"); await p.evaluate(() => localStorage.removeItem("mini-outils-compte")); await p.keyboard.press("Control+k"); await p.waitForTimeout(400);
      verifie("67. Déconnecté : plus aucun client affiché", (await lignes()).some((x) => /PEGASE|MARCHAL|MIRABELLE/.test(x)), false);
    },
    async () => {
      const p = await ouvre(), saisie = async (v) => { await p.fill("#taux", v); await p.waitForTimeout(1000); }, taux = () => p.inputValue("#taux"), bandeau = () => p.evaluate(() => (document.querySelector(".reprise-saisie:not(.calculs-existants) p") || {}).textContent || "");
      await p.va("fnp.html?fiche=f1"); await p.va("interets-courus.html"); await saisie("3,21");
      await p.click("#barre-page-dossier"); await p.clic("Fermer le dossier"); await p.va("tvs.html"); await p.va("interets-courus.html");
      verifie("70. Dossier fermé avec une saisie : elle est proposée, sous son client", /nouveau calcul de PEGASE CONSEIL/.test(await bandeau()), true);
      await saisie("4,56"); await p.clic("Reprendre");
      verifie("71. Reprise : la saisie et son client", [await taux(), await p.titre()], ["3,21", "PEGASE CONSEIL — nouveau calcul"]);
      await p.clic("Annuler");
      verifie("72. Annulée : la saisie d'avant revient", [await taux(), await p.titre()], ["4,56", "Aucun dossier ouvert"]);
      await p.clic("Reprendre"); await p.waitForTimeout(900);
      await p.evaluate(() => MiniDossiers.ouvreClient("MIRABELLE ENTREPRISE")); await p.waitForTimeout(600);
      verifie("73. Autre client : rien du précédent", [await p.titre(), await p.inputValue("#dossier"), await taux() !== "3,21"], ["MIRABELLE ENTREPRISE — nouveau calcul", "MIRABELLE ENTREPRISE", true]);
      await p.clic("Annuler"); await p.waitForTimeout(900);
      verifie("74. Annulé : la saisie revient et reste protégée", [await p.titre(), await taux(), await p.evaluate(() => MiniDossiers.saisieModifiee())], ["PEGASE CONSEIL — nouveau calcul", "3,21", true]);
      await p.evaluate(() => MiniDossiers.ouvreClient("MIRABELLE ENTREPRISE")); await p.waitForTimeout(600); await saisie("4,80");
      await p.evaluate(() => MiniDossiers.ouvreClient("PEGASE CONSEIL")); await p.waitForTimeout(800);
      verifie("75. Chaque client garde sa saisie", /nouveau calcul de PEGASE CONSEIL/.test(await bandeau()), true);
      await p.clic("Reprendre"); const un = await taux(); await p.waitForTimeout(900);
      await p.evaluate(() => MiniDossiers.ouvreClient("MIRABELLE ENTREPRISE")); await p.waitForTimeout(800); await p.clic("Reprendre");
      verifie("76. L'une puis l'autre", [un, await taux(), await p.titre()], ["3,21", "4,80", "MIRABELLE ENTREPRISE — nouveau calcul"]);
      await p.focus("#barre-page-dossier"); await p.keyboard.press("ArrowDown"); await p.waitForTimeout(200);
      verifie("77. Flèche bas : première ligne du menu", await p.evaluate(() => document.activeElement.textContent), "Autre dossier…");
    },
    async () => {
      const p = await ouvre(false);
      await p.va("fnp.html");
      verifie("50. Sans compte : ni sous-titre, ni dossiers récents", [await p.titre(), await p.evaluate(() => document.getElementById("dossiers-recents").hidden)], ["", true]);
      verifie("51. Une seule barre", await p.evaluate(() => document.documentElement.classList.contains("barre-unique") && document.querySelectorAll(".barre-page").length), 1);
    },
  ];
  await Promise.all(essais.map((e, i) => e().catch((x) => { ko++; console.log("ÉCHEC essai " + (i + 1) + "0 : " + x.message.split("\n")[0]); })));
  verifie("Aucune erreur dans les pages", plantes, []);
  await nav.close();
  console.log(ko ? "\n" + ko + " échec(s)." : "\nTous les contrôles passent.");
  process.exit(ko ? 1 : 0);
})();
