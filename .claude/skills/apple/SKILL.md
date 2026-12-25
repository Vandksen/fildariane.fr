---
name: apple
description: Améliore un outil du site avec l'approche d'une application Apple. Lance un designer UI, un designer UX et un professeur (pédagogie et didactique), puis un orchestrateur qui critique leurs propositions et les fait retravailler. Rend une présentation avant / après, avec un focus sur les éléments changés et le pourquoi. Rien n'est développé avant l'accord de Simon. À lancer quand Simon le demande (/apple, « lance les agents Apple », « /apple note de synthèse »).
---

# Apple : quatre agents, une présentation avant / après

Réponds en français, à Simon, en phrases courtes et neutres. Points numérotés en dizaines (10, 20, 30) et unités (11, 12, 13), pour qu'il réponde par numéro.

## 10. Règle première

11. **Toujours une présentation avant de développer.** Ce skill s'arrête aux slides. Il ne modifie aucun fichier du site.
12. L'accord sur un numéro (« 12 ok ») vaut pour développer en local. La mise en ligne demande un second accord (`.claude/CLAUDE.md`, règles 12 à 14).
13. « Apple » désigne une exigence de qualité, pas une identité. Les agents ont le regard de professionnels passés par Apple ; aucun document ne les présente comme de vraies personnes ni au nom d'Apple. Ni logo, ni icône, ni police SF, ni faux boutons rouge, jaune, vert. Une règle d'Apple n'est citée qu'avec sa page.

## 20. Préparer

21. **La cible.** L'outil est donné à l'appel (`/apple note de synthèse`). Sinon, demande lequel ; un ou deux outils par passage.
22. `git pull`, puis relève la version et ce que versions.html, aide.html et mode-emploi.html disent de l'outil.
23. Sers le site en local (`python3 -m http.server 8765 --bind 127.0.0.1`, en arrière-plan, depuis le dépôt). Note le PID : c'est le seul programme à arrêter à la fin.
24. Écris une **consigne commune** dans le dossier temporaire de la session, lue par les quatre agents :
    - la demande de Simon, mot pour mot, et la cible (fichiers) ;
    - lecture seule : ni modification, ni commit, ni changement de branche ; scripts et captures dans le dossier de chaque agent ;
    - l'adresse du site local, Playwright déjà installé, réseau extérieur coupé, données fictives, scripts d'une minute au plus ;
    - ce qui est déjà en ligne et ce que Simon a déjà refusé, à ne pas reproposer ;
    - les règles du site : `.claude/CLAUDE.md`, section 30 de `.claude/skills/amelioration-ui-ux/SKILL.md`, et jamais de trait coloré à gauche d'un élément (choix actif : fond plein et gras ; encart : fond teinté, coins arrondis).

## 30. Lancer les agents

31. Lance **en parallèle** trois agents (Agent, `general-purpose`), chacun avec son rôle et la consigne à lire :
    - **Designer UI** : `roles/designer-ui.md`, ce que l'on voit ;
    - **Designer UX** : `roles/designer-ux.md`, ce que l'on fait ;
    - **Professeur** : `roles/professeur.md`, ce que l'on comprend et retient.
32. Enregistre chaque rapport dans un fichier. Lance ensuite l'**orchestrateur** (`roles/orchestrateur.md`) avec les trois rapports. Il note, critique et rend une demande de reprise par agent.
33. **Reprise.** Renvoie à chaque agent ses critiques (SendMessage, il garde son contexte). Il corrige, défend avec une preuve, ou retire. Puis l'orchestrateur juge les nouvelles versions.
34. Deux tours de reprise au plus. S'arrêter dès que l'orchestrateur ne demande plus rien. Au moins un tour a lieu : une première version n'est jamais présentée telle quelle.
35. **Vérifie toi-même** à l'écran ou dans le code chaque constat retenu. Un rapport d'agent n'est ni une preuve, ni un accord de Simon. Un constat non reproduit est écarté, ou annoncé comme non vérifié.

## 40. Montrer l'avant et l'après

41. Pour chaque proposition retenue, produis les images avec `outils/avant-apres.js` :
    ```bash
    node .claude/skills/apple/outils/avant-apres.js reglage.json dossier-de-sortie
    ```
    Le même écran est pris deux fois : tel qu'il est, puis avec la maquette (CSS et JavaScript injectés dans la page, sans toucher au site). Le script entoure et numérote les éléments changés, et donne un détail agrandi de chacun. Le format du réglage est en tête du script.
42. L'avant est une vraie capture. L'après porte la mention « maquette » tant que rien n'est développé. Même contenu, même cadrage, même largeur des deux côtés.
43. Regarde chaque image avant de l'utiliser : texte lisible, rien de coupé, données fictives.

## 50. La présentation

51. Lis le guide des présentations de l'outil Artefacts avant de créer (`guide`, intention « slides »), et crée la présentation à partir du type qu'il indique. Style de départ : `outils/slides.css`. Sans cet outil, rends un fichier HTML ou PDF de même contenu.
52. Ordre des slides :
    1. **Couverture** : l'outil, le nombre de propositions, le point à traiter en premier.
    2. Pour chaque proposition, **vue d'ensemble** : avant à gauche, après à droite, éléments changés entourés et numérotés.
    3. Puis **focus** : le détail agrandi avant et après et, sous le même numéro, ce qui change et **pourquoi** (la gêne constatée, le principe suivi, le gain pour un collaborateur). Une proposition simple tient sur une seule slide.
    4. **Ce que l'orchestrateur a fait changer** : deux ou trois critiques marquantes, et les idées écartées avec leur raison.
    5. **Décision** : la liste par numéro, avec effort et risque, et la recommandation.
53. Trois lots et neuf propositions au plus. Une idée par slide, titres en phrase, pas de texte sous 26 px.
54. Contrôle chaque slide à l'écran (débordement, image manquante, accents) avant de donner le lien.

## 60. Terminer

61. Arrête le serveur local que tu as lancé. Vérifie que `git status` ne montre aucun changement dû au passage.
62. Donne à Simon le lien, la recommandation en deux phrases, ce qui n'a pas pu être vérifié, puis une seule question : quels numéros développer en local.
