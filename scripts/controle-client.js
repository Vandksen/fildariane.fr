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
  const ouvre = async (compte = true, categorie = "gratuit") => {
    const ctx = await nav.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 800 } });
    await ctx.route("**/*", (r) => {
      const f = path.join(RACINE, decodeURIComponent(new URL(r.request().url()).pathname));
      if (!r.request().url().startsWith(BASE) || !f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.abort();
      return r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || "application/octet-stream" });
    });
    await ctx.addInitScript(([compte, categorie]) => {
      sessionStorage.setItem("fil-ariane-chargement-vu", "1");
      if (compte) localStorage.setItem("mini-outils-compte", JSON.stringify({ email: "essai@exemple.fr", id: "x", categorie, outils: [] }));
    }, [compte, categorie]);
    const equipe = (page) => {
      page.setDefaultTimeout(6000); page.setDefaultNavigationTimeout(20000);   // poste chargé : la page peut être lente à venir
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
    // Comptabilité chargée pour un client, puis autre client : rien ne reste, et « Annuler » rend tout.
    ...[["resultat-exceptionnel.html", "controle-coherence.html", "lmnp.html"], ["cutoff.html", "presentation-comptes.html", "tableau-2072.html", "tableau-flux-tresorerie.html"], ["supervision-tenue.html", "juridique-annuel.html", "conventions-reglementees.html"]].map((outils, k) => async () => {
      for (const u of outils) {
        const p = await ouvre(true, "cabinet"), vu = () => p.evaluate(() => [/Depuis la comptabilité ouverte/.test(document.body.innerText), /98[\s\u202f\u00a0]?765/.test(MiniDossiers.instantane().texte + document.getElementById("contenu").innerText)]);
        await p.va("fnp.html?fiche=f1"); await p.va(u);
        await p.setInputFiles("#compta-fichier", { name: "111222333FEC20261231.txt", mimeType: "text/plain", buffer: Buffer.from(FEC.replace(/300,00/g, "98765,00"), "latin1") }); await p.waitForTimeout(1800);
        await p.evaluate(() => { const b = [...document.querySelectorAll("button")].find((b) => b.textContent === "Charger dans PEGASE CONSEIL"); if (b) b.click(); }); await p.waitForTimeout(2500);
        const avant = await vu(), releve = () => p.evaluate((flux) => MiniDossiers.instantane().texte.replace(flux ? /"cloture":"[^"]*"/ : "", ""), /flux/.test(u)), texte = await releve();   // flux de trésorerie : ce petit FEC n'y donne aucun tableau, donc pas de clôture à garder
        await p.evaluate(() => MiniDossiers.ouvreClient("MIRABELLE ENTREPRISE")); await p.waitForTimeout(900);
        verifie("80. " + u + " : comptabilité de PEGASE chargée, puis MIRABELLE : plus rien", [avant[0], await p.titre(), await vu()], [true, "MIRABELLE ENTREPRISE — nouveau calcul", [false, false]]);
        if (u !== "presentation-comptes.html") verifie("80 bis. " + u + " : l'encart parle du nouveau client", await p.evaluate(() => [/Le dossier ouvert est « MIRABELLE ENTREPRISE »/.test(document.getElementById("compta-ici").textContent), [...document.querySelectorAll("#compta-ici button")].map((b) => b.textContent).includes("Charger la comptabilité ouverte")]), [true, false]);
        await p.clic("Annuler"); await p.waitForTimeout(700);
        verifie("81. " + u + " : annulé, tout revient", [await p.titre(), await releve() === texte], ["PEGASE CONSEIL — nouveau calcul", true]);
        await p.context().close();
      }
    }),
    async () => {
      const p = await ouvre(), nomme = (n) => p.evaluate((n) => { const c = JSON.parse(sessionStorage["fil-ariane-compta"]); c.nom = n; sessionStorage["fil-ariane-compta"] = JSON.stringify(c); }, n), autre = () => p.evaluate(() => MiniOutils.autreClient(MiniOutils.comptaOuverte()));
      await p.va("resultat-exceptionnel.html"); await p.setInputFiles("#compta-fichier", { name: "111222333FEC20261231.txt", mimeType: "text/plain", buffer: Buffer.from(FEC, "latin1") }); await p.waitForTimeout(1500);
      const dit = []; await p.evaluate(() => MiniDossiers.choisitClient("PEGASE CONSEIL"));
      for (const n of ["SAS PEGASE CONSEIL", "HOLDING PEGASE CONSEIL", "MIRABELLE ENTREPRISE", "SIREN 111 222 333"]) { await nomme(n); await p.va("tvs.html"); dit.push(await autre()); }
      verifie("82. Même société, nom voisin, autre, SIREN seul", dit, ["", "inconnu", "autre", "inconnu"]);
      await p.evaluate(() => MiniDossiers.sirenClient("999888777")); verifie("83. Autre SIREN rattaché au client", await autre(), "autre");
      await p.evaluate(() => MiniDossiers.choisitClient("")); await nomme("PEGASE CONSEIL"); await p.va("reprise-dossier.html"); await p.evaluate(() => MiniDossiers.ouvreClient("MIRABELLE ENTREPRISE")); await p.waitForTimeout(800);
      verifie("84. Le SIREN de la comptabilité ne passe pas à un autre client", await p.evaluate(() => /111 ?222 ?333/.test(MiniDossiers.instantane().texte)), false);
    },
    async () => {
      const p = await ouvre();
      await p.va("points-suspens.html");
      await p.evaluate(async () => { const cree = (id, n, d) => { const r = MiniDossiers.releve(); r.champs.client = n; r.champs.dirigeant = d; return { id, dossier: n, libelle: "2025", outil: "points-suspens.html", nomOutil: "Points en suspens", champs: r.champs, etat: r.etat, creeLe: "2026-12-01T09:00:00Z", modifieLe: "2026-12-02T09:00:00Z" }; }; await MiniDossiers.remet([cree("pp", "PEGASE CONSEIL", "Arthur MARCHAL"), cree("pm", "MIRABELLE ENTREPRISE", "Cécile MARCHAL")]); });
      await p.va("points-suspens.html?fiche=pm"); await p.mouse.click(640, 5);
      await p.evaluate(() => [...document.querySelectorAll(".ps-ancienne-ligne")].find((l) => /PEGASE/.test(l.textContent)).querySelector(".ps-ancienne-reprise").click()); await p.waitForTimeout(900);
      const la = [await p.titre(), await p.inputValue("#dirigeant")];
      await p.va("points-suspens.html?fiche=pm");
      verifie("85. « Repartir » de la liste d'un autre client : rien sous l'enregistrement ouvert", [la, await p.inputValue("#dirigeant"), await p.evaluate(() => /MIRABELLE/.test((document.querySelector(".reprise-saisie p") || {}).textContent || ""))], [["PEGASE CONSEIL — nouveau calcul", "Arthur MARCHAL"], "Cécile MARCHAL", false]);
    },
    async () => {
      const p = await ouvre(), bandeau = () => p.evaluate(() => (document.querySelector(".reprise-saisie:not(.calculs-existants) p") || {}).textContent || ""), va = async (n) => { await p.evaluate((n) => MiniDossiers.ouvreClient(n), n); await p.waitForTimeout(800); };
      await p.va("fnp.html?fiche=f1"); await p.va("interets-courus.html"); await p.fill("#taux", "3,21"); await p.waitForTimeout(900);
      await p.clic("Ouvrir « Clôture 2026 »"); await p.evaluate(() => MiniDossiers.fermeClient()); await p.waitForTimeout(500); await va("PEGASE CONSEIL");
      verifie("86. Saisie laissée en ouvrant un enregistrement : toujours proposée", /nouveau calcul de PEGASE CONSEIL/.test(await bandeau()), true);
      await p.clic("Reprendre"); await p.waitForTimeout(800); await va("MIRABELLE ENTREPRISE"); await p.fill("#taux", "4,80"); await p.evaluate(() => MiniDossiers.ouvreClient("PEGASE CONSEIL")); await p.waitForTimeout(600); await p.clic("Annuler"); await p.waitForTimeout(600);
      const la = [await p.titre(), await p.inputValue("#taux")];
      await va("PEGASE CONSEIL"); await p.clic("Reprendre"); await va("MIRABELLE ENTREPRISE"); await p.clic("Reprendre");
      verifie("87. Allers, annulations, retours : chaque saisie à sa place", [la, await p.titre(), await p.inputValue("#taux")], [["MIRABELLE ENTREPRISE — nouveau calcul", "4,80"], "MIRABELLE ENTREPRISE — nouveau calcul", "4,80"]);
      await p.va("tvs.html"); await p.evaluate(() => { Object.keys(localStorage).filter((k) => /reprise-/.test(k)).forEach((k) => localStorage.removeItem(k)); MiniDossiers.choisitClient("PEGASE CONSEIL"); }); await p.va("interets-courus.html?fiche=f0"); await p.evaluate(() => MiniDossiers.fermeClient()); await p.waitForTimeout(400); await va("PEGASE CONSEIL");
      await p.fill("#taux", "3,21"); await p.waitForTimeout(900); await p.clic("Ouvrir « Clôture 2026 »"); const ouvert = await bandeau(); await p.clic("Annuler"); await p.waitForTimeout(500);
      verifie("87 bis. Ouvrir puis « Annuler » : la saisie est là, le bandeau s'en va", [/nouveau calcul de PEGASE/.test(ouvert), await p.inputValue("#taux"), await bandeau()], [true, "3,21", ""]);
      await va("MIRABELLE ENTREPRISE"); await p.fill("#taux", "4,80"); await p.waitForTimeout(900);
      // Deux fenêtres sur le même calcul : aucune n'efface la saisie de l'autre.
      const q = await p.autre(); await q.va("tvs.html"); await q.evaluate(() => MiniDossiers.choisitClient("MIRABELLE ENTREPRISE")); await q.va("interets-courus.html"); await q.fill("#taux", "1,11"); await q.waitForTimeout(900);
      await p.fill("#taux", "2,20"); await p.waitForTimeout(900); await q.fill("#taux", "1,12"); await q.waitForTimeout(900);
      const gardees = () => p.evaluate(() => Object.keys(localStorage).filter((k) => /reprise-interets.*MIRABELLE/.test(k)).map((k) => JSON.parse(localStorage[k]).champs.taux));
      const g = await gardees(); await q.evaluate(() => document.getElementById("reinit").click()); await q.waitForTimeout(1000);
      verifie("88. Deux fenêtres : les deux saisies gardées, l'une vidée n'emporte pas l'autre", [g.includes("2,20"), g.includes("1,12"), (await gardees()).includes("2,20")], [true, true, true]);
      const r = await p.autre(); await r.addInitScript(() => localStorage.removeItem("mini-outils-compte")); await r.va("interets-courus.html");
      verifie("89. Déconnecté : aucun nom de client dans le bandeau", /MIRABELLE|PEGASE/.test(await r.evaluate(() => [...document.querySelectorAll(".reprise-saisie")].map((b) => b.textContent).join())), false);
    },
    async () => {
      const p = await ouvre();
      await p.va("fnp.html?fiche=f1"); await p.va("interets-courus.html"); await p.evaluate(() => MiniDossiers.fermeClient()); await p.waitForTimeout(400); await p.clic("Annuler"); await p.va("fnp.html");
      verifie("90. Dossier rouvert par « Annuler » : les autres outils gardent leur enregistrement", await p.titre(), "PEGASE CONSEIL — Loyer");
      await p.va("interets-courus.html"); await p.evaluate(() => MiniDossiers.ouvreClient("MIRABELLE ENTREPRISE")); await p.waitForTimeout(12600); await p.mouse.move(640, 5); await p.keyboard.press("Control+z"); await p.waitForTimeout(400);
      verifie("91. Message disparu : Ctrl+Z ne change plus de dossier", await p.titre(), "MIRABELLE ENTREPRISE — nouveau calcul");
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
