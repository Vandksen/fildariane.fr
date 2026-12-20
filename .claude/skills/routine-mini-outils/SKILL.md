---
name: routine-mini-outils
description: Routine de contrôle de Mini-outils lancée à la main par Simon — contrôle de tous les outils, contrôle et mise à jour de la documentation locale, recherche de nouveaux outils sur le web et dans la veille, puis rapport écrit déposé dans le journal de la routine (journal-routine.html, réservé aux administrateurs). À lancer seulement quand Simon le demande (/routine-mini-outils ou « lance la routine »).
---

# Routine de contrôle de Mini-outils

Tu fais le tour complet du site Mini-outils (fildariane.fr) et tu en rends compte dans un rapport écrit. Réponds et écris en français, dans le style de Simon : phrases courtes, ton neutre, sections numérotées 10, 20, 30 et sous-parties 11, 12, 13.

Dépôt : la racine du projet. Le dépôt est publié tel quel sur fildariane.fr à chaque push sur main.

## Règles

- **Rien n'est publié par la routine** : ni commit, ni push, ni modification des outils. Elle contrôle, met à jour la copie locale de la documentation (`documentation/`, exclue de git) et écrit son rapport. Toute correction d'un outil est proposée dans le rapport, pour que Simon la décide.
- Les sources se lisent réellement à chaque passage : aucun chiffre, aucune date, aucune idée « de mémoire ».
- Le rapport ne contient ni nom de client, ni adresse mail, ni secret. Il est lisible par tous les administrateurs du site.
- Les exemples utilisent les noms fictifs habituels (Henri, Arthur ou Cécile MARCHAL, Catherine MAITRE, MARCHAL GLOBAL, MIRABELLE ENTREPRISE).
- Avant de commencer, lis le rapport précédent (le plus récent de `scripts/routine/rapports/`) : ne repropose pas une idée déjà écartée ou déjà notée, et indique ce qui a changé depuis.

## 10. Contrôler tous les outils

11. Lance `node scripts/routine/controle-outils.js --json <scratchpad>/controle.json`. Il vérifie les pages des listes de `commun.js`, les fichiers qu'elles appellent, la version (commun.js, version.json, versions.html), `sw.js`, `sitemap.xml`, l'âge des données mensuelles et tous les contrôles de moteurs `scripts/controle-*.js`. Reprends son bilan tel quel (nombre de contrôles réussis par moteur, anomalies).
12. Ouvre chaque page dans le navigateur intégré, pour voir les erreurs que le script ne voit pas :
    - lance le serveur en arrière-plan : `python3 -m http.server 8765 --bind 127.0.0.1 --directory <racine du dépôt>` (`preview_start` échoue sur ce poste) ;
    - ouvre `http://127.0.0.1:8765/index.html`, puis lance dans `javascript_tool` : `(0, eval)(await (await fetch('scripts/routine/controle-navigateur.js', {cache: 'no-store'})).text()); JSON.stringify(await controleNavigateur([...]))` avec la liste des pages de `controle.json` (`pages`). Chaque page est chargée avec un espion d'erreurs ; les outils s'ouvrent remplis de leur exemple, le calcul de départ est donc exercé ;
    - revois par une vraie navigation (`navigate` puis `read_console_messages`, `onlyErrors: true`) chaque page signalée en erreur : une erreur propre au cadre (« Failed to construct 'URL' ») n'est pas un défaut. Le message « An unknown error occurred when fetching the script » (service worker refusé en local) non plus. Une erreur de réseau vers Supabase ou un service externe se note à part ;
    - arrête le serveur à la fin : `pkill -f "http.server 8765"`.
13. Regarde `git status --short` et `git log -5 --oneline` : signale un travail en cours non publié (fichiers modifiés, branche autre que main), sans y toucher.

## 20. Contrôler et mettre à jour la documentation

21. Rafraîchis la copie locale `documentation/` en suivant pas à pas la procédure de la tâche `~/.claude/scheduled-tasks/refresh-documentation-klaudette/SKILL.md` (connecteur Google Drive) : chapitres nouveaux, modifiés ou retirés, nouvel index, nouveaux PDF pas encore découpés. Vérifie que `.gitignore` exclut toujours `documentation/`. Si le connecteur Drive ne répond pas, note-le et passe à la suite.
22. Pour chaque chapitre ajouté ou modifié, cherche les outils concernés (grep des notions clés dans les pages et moteurs) et dis en une ligne s'il faut revoir l'outil.
23. Relis la section des écarts de l'audit le plus récent (`notes/audit-documentation-*.md`) et vérifie dans le code, point par point, ceux qui sont corrigés et ceux qui restent ouverts.
24. Vérifie les dates des données publiées : celles que signale le contrôle 11 et les `verifieLe` des barèmes dans les moteurs (`grep -n verifieLe *-moteur.js`). Plus de 40 jours pour une donnée mensuelle, ou un barème d'une année passée : signale-le (la tâche `maj-donnees-mini-outils` s'en charge, ne la lance pas toi-même).

## 30. Chercher de nouveaux outils

31. **Dans la veille.** Lis `veille.json` (les fiches publiées depuis le rapport précédent, ou les 30 derniers jours au premier passage). Pour chaque fiche d'impact « fort » ou « moyen », demande-toi si un mini-outil aiderait le cabinet à l'appliquer (calcul, écriture, contrôle, document à remplir). Retiens seulement les idées concrètes, avec la fiche qui les fonde (titre, date, lien de la source).
32. **Sur le web.** Fais une dizaine de recherches au plus (mode standard), en parallèle, sur : les nouveautés fiscales et comptables des trois prochains mois (lois de finances, facturation électronique, barèmes), les simulateurs et calculateurs publiés par l'administration (impots.gouv.fr, urssaf.fr, service-public.fr, economie.gouv.fr), les outils proposés par les éditeurs et les ordres (CNOEC, Infodoc-experts), et les questions récurrentes des cabinets sur les forums professionnels. Lis les pages qui comptent (agent web-fetch). Retiens les besoins qu'un petit outil sans serveur peut couvrir.
33. Écarte ce qui existe déjà : outils au menu (`commun.js`), `anciens-outils/`, idées notées dans `notes/nouveaux-outils-*.md` et `notes/audit-documentation-*.md`, et rapports précédents de la routine.
34. Classe les idées retenues (cinq à dix au plus) : public, problème, entrées, sorties, sources, effort (S moins d'un jour, M deux à quatre jours, L plus d'une semaine), gratuit ou PRO. Mets en tête les deux qui ont le meilleur rapport utilité sur effort.

## 40. Rédiger et déposer le rapport

41. Écris le rapport dans `scripts/routine/rapports/AAAA-MM-JJ.md` (ajoute `-2`, `-3` s'il y a déjà un rapport ce jour-là ; dossier exclu de git). Plan :

    ```
    # Routine du JJ mois AAAA — version x.y.z

    ## 10. Synthèse
    (cinq lignes au plus : état général, anomalies bloquantes, ce qui a changé depuis la dernière routine, les deux idées à faire en premier)

    ## 20. Contrôle des outils
    ### 21. Contrôles automatiques   (tableau moteur | contrôles réussis | échecs)
    ### 22. Pages dans le navigateur  (tableau page | console | exemple)
    ### 23. Anomalies et corrections proposées
    ### 24. Travail en cours non publié

    ## 30. Documentation
    ### 31. Copie locale (ajouts, mises à jour, retraits, PDF à découper)
    ### 32. Outils à revoir
    ### 33. Écarts de l'audit : corrigés et ouverts
    ### 34. Données et barèmes à rafraîchir

    ## 40. Nouveaux outils
    ### 41. Idées tirées de la veille
    ### 42. Idées tirées du web
    ### 43. Classement

    ## 50. À décider par Simon
    (liste numérotée 51, 52… de décisions courtes, chacune actionnable)

    ## 60. Déroulement
    (heure de début et de fin, étapes sautées et pourquoi, sources injoignables)
    ```

42. Dépose-le dans la base : `python3 scripts/routine/depose-rapport.py scripts/routine/rapports/<fichier>.md --titre "Routine du JJ mois AAAA" --resume "<deux phrases de synthèse>"`. Il apparaît aussitôt dans `journal-routine.html` (lien depuis la page d'administration), lisible par les seuls administrateurs. Si le dépôt échoue (fonction pas encore installée, jeton refusé), recopie le message du script et la marche à suivre dans ta réponse : le rapport reste dans `scripts/routine/rapports/`.
43. Termine par un compte rendu court à Simon : la synthèse, le lien `https://fildariane.fr/journal-routine.html`, et les décisions de la section 50.
