---
name: apple
description: Améliore un outil du site avec l'approche d'une application Apple. Un designer UI, un designer UX, un professeur et un expert métier proposent ; un orchestrateur critique et fait retravailler ; un testeur compare à l'aveugle ; l'agent simon tranche. Rend une présentation avant / après, puis développe en local les numéros acceptés. Sans nom d'outil, classe les outils à améliorer. À lancer quand Simon le demande (/apple, « lance les agents Apple », « /apple note de synthèse », « /apple rapide cutoff », « 12 ok » après une présentation, « lance l'agent UI/UX », « propose la suite »).
---

# Apple : une équipe d'agents, une présentation, puis le développement

Réponds en français, à Simon, en phrases courtes et neutres. Points numérotés en dizaines (10, 20, 30) et unités (11, 12, 13), pour qu'il réponde par numéro.

Les chemins `roles/`, `outils/`, `decisions.md` et `regles-graphiques.md` sont relatifs à `.claude/skills/apple/`.

## 10. Règles premières

11. **Toujours une présentation avant de développer.** Avant la réponse de Simon par numéro, aucun fichier du site n'est modifié. Seul `decisions.md` l'est.
12. **Deux accords distincts.** « 12 ok » vaut pour développer en local (section 70). La mise en ligne demande un second accord (`.claude/CLAUDE.md`, règles 12 à 14).
13. L'avis d'un agent, `simon` compris, ne vaut jamais accord de Simon.
14. « Apple » désigne une exigence de qualité, pas une identité. Les agents ont le regard de professionnels passés par Apple ; aucun document ne les présente comme de vraies personnes ni au nom d'Apple. Ni logo, ni icône, ni police SF, ni faux boutons rouge, jaune, vert. Une règle d'Apple n'est citée qu'avec sa page.

## 15. Quel passage ?

| Demande | Passage |
|---|---|
| `/apple <outil>` | **Complet** : sections 20 à 60, tous les agents, neuf propositions au plus. |
| `/apple rapide <outil>` | **Rapide** : UX, expert métier et orchestrateur, un tour de reprise, trois propositions au plus. Ni testeur ni `simon`, et la présentation le dit. |
| `/apple` seul, « propose la suite » | **Choix de la cible** : section 25, puis attendre le choix de Simon. |
| « 12 ok, 23 à revoir » | **Développement** : section 70. |

Un ou deux outils par passage.

## 20. Préparer

21. `git status` : note les fichiers déjà modifiés, qui ne sont pas à toi. `git pull` si rien ne l'empêche. Relève la version et ce que versions.html, aide.html et mode-emploi.html disent de l'outil.
22. Lis `decisions.md` : ce qui a été refusé pour cet outil, et ce qui a été accepté sans être développé.
23. Sers le site en local (`python3 -m http.server 8765 --bind 127.0.0.1`, en arrière-plan, depuis le dépôt). Note le PID : c'est le seul programme à arrêter à la fin. Port occupé : prends-en un autre.
24. Écris une **consigne commune** dans le dossier temporaire de la session, lue par tous les agents sauf le testeur :
    - la demande de Simon, mot pour mot, et la cible (fichiers) ;
    - lecture seule : ni modification, ni commit, ni changement de branche ; scripts et captures dans le dossier de chaque agent ;
    - l'adresse du site local, Playwright déjà installé, réseau extérieur coupé dans le navigateur, données fictives, scripts d'une minute au plus ;
    - ce qui est déjà en ligne, et les lignes de `decisions.md` qui concernent l'outil ;
    - les règles du site : `.claude/CLAUDE.md` et `regles-graphiques.md`.

## 25. Choisir la cible

26. Lance le site en local (23), puis `node .claude/skills/apple/outils/cibles.js`. Il mesure chaque outil du menu sur téléphone, page ouverte sans saisie, et donne la date du dernier passage.
27. Ces mesures disent où regarder, pas ce qui compte. Croise-les avec l'usage en cabinet, la saison (échéances des deux prochains mois), les décisions acceptées restées à faire et les nouveautés de versions.html. Ouvre toi-même les cinq premiers candidats.
28. Rends trois outils au plus : pourquoi lui, ce qu'on peut en attendre, passage complet ou rapide. Recommande le premier, puis attends le choix de Simon. Aucun agent n'est lancé avant.

## 30. Lancer les agents

31. Lance **en parallèle**, chacun avec son rôle et la consigne à lire (Agent, `general-purpose`, sauf l'expert quand un agent dédié existe) :
    - **Designer UI** : `roles/designer-ui.md`, ce que l'on voit ;
    - **Designer UX** : `roles/designer-ux.md`, ce que l'on fait ;
    - **Professeur** : `roles/professeur.md`, ce que l'on comprend et retient ;
    - **Expert métier** : ce qui est juste et utile au dossier. Rémunération du dirigeant : agent `specialiste-remuneration-dirigeant`. Supervision de la tenue (hors menu, remplacée par Minotaure) : `expert-tresorerie` et `expert-engagement`. Autre outil : `general-purpose`. Dans tous les cas, avec `roles/expert-metier.md`, dont le format de rendu l'emporte.
32. Enregistre chaque rapport dans un fichier. Lance ensuite l'**orchestrateur** (`roles/orchestrateur.md`) avec tous les rapports. Il note, critique et rend une demande de reprise par agent.
33. **Reprise.** Renvoie à chaque agent ses critiques (SendMessage, il garde son contexte). Il corrige, défend avec une preuve, ou retire. Puis l'orchestrateur juge les nouvelles versions.
34. Deux tours de reprise au plus. S'arrêter dès que l'orchestrateur ne demande plus rien. Au moins un tour a lieu : une première version n'est jamais présentée telle quelle.
35. **Vérifie toi-même** à l'écran ou dans le code chaque constat retenu. Un rapport d'agent n'est pas une preuve. Un constat non reproduit est écarté, ou annoncé comme non vérifié.
36. **Une erreur de calcul confirmée** n'attend pas la présentation : signale-la tout de suite à Simon, avec le calcul posé et la source. Sa correction demande aussi son accord.

## 40. Montrer l'avant et l'après

41. Pour chaque proposition retenue, produis les images avec `outils/avant-apres.js` :
    ```bash
    node .claude/skills/apple/outils/avant-apres.js reglage.json dossier-de-sortie
    ```
    Le même écran est pris deux fois : tel qu'il est, puis avec la maquette (CSS et JavaScript injectés dans la page, sans toucher au site). Le script entoure et numérote les éléments changés, et donne un détail agrandi de chacun. Le format du réglage est en tête du script. Garde les réglages : ils servent au testeur et au développement.
42. L'avant est une vraie capture. L'après porte la mention « maquette » tant que rien n'est développé. Même contenu, même cadrage, même largeur des deux côtés.
43. Regarde chaque image avant de l'utiliser : texte lisible, rien de coupé, données fictives.

## 45. Essayer, puis trancher (passage complet)

46. **Testeur.** Pour chaque proposition qui change un geste ou la compréhension, et dont la maquette fonctionne vraiment, ajoute au réglage `"aveugle"`, en tirant l'ordre au sort. Lance un agent `general-purpose` **neuf** avec `roles/testeur.md`, la tâche écrite par l'orchestrateur, le réglage et l'écran par lequel commencer. Ne lui dis ni ce qui a changé, ni ce qu'on espère. Un testeur peut enchaîner plusieurs tâches du même outil.
47. Traduis ensuite A et B en avant et après. Sans gain constaté, la proposition est écartée, ou gardée pour une autre raison, écrite. Un seul essai est un indice, pas une statistique : présente-le comme tel. Une maquette sans comportement réel n'est pas testée : dis-le.
48. **Simon (l'agent).** Lance l'agent `simon` avec la sélection de l'orchestrateur, les rapports et les constats du testeur. Il valide, valide avec réserve, reporte ou rejette. Une proposition rejetée ne va pas dans les slides, sauf au titre des idées écartées. Une relance bloquante part à l'agent concerné, une seule fois.

## 50. La présentation

51. Lis le guide des présentations de l'outil Artefacts avant de créer (`guide`, intention « slides »), et crée la présentation à partir du type qu'il indique. Style de départ : `outils/slides.css`. Sans cet outil, rends un fichier HTML ou PDF de même contenu.
52. Ordre des slides :
    1. **Couverture** : l'outil, le nombre de propositions, le point à traiter en premier.
    2. Pour chaque proposition, **vue d'ensemble** : avant à gauche, après à droite, éléments changés entourés et numérotés.
    3. Puis **focus** : le détail agrandi avant et après et, sous le même numéro, ce qui change et **pourquoi** (la gêne constatée, le principe suivi, le gain pour un collaborateur, ce que le testeur a constaté). Une proposition simple tient sur une seule slide.
    4. **Ce que la critique a fait changer** : deux ou trois critiques marquantes, et les idées écartées avec leur raison.
    5. **Décision** : la liste par numéro, avec effort et risque, et la recommandation.
53. Trois lots et neuf propositions au plus (trois en passage rapide). Une idée par slide, titres en phrase, pas de texte sous 26 px.
54. Contrôle chaque slide à l'écran (débordement, image manquante, accents) avant de donner le lien.

## 60. Terminer le passage

61. Ajoute à `decisions.md` une ligne par proposition montrée, en `en attente`. Quand Simon répond, mets à jour la décision et sa raison ; sans raison donnée, écris « non précisée ».
62. Arrête le serveur local que tu as lancé. Vérifie que `git status` ne montre aucun autre changement dû au passage que `decisions.md`.
63. `decisions.md` part avec le prochain envoi accepté par Simon. Dans une session dans le cloud, rappelle-lui en une ligne qu'il serait perdu sans envoi.
64. Donne à Simon le lien, la recommandation en deux phrases, ce qui n'a pas pu être vérifié, puis une seule question : quels numéros développer en local.

## 70. Développer les numéros acceptés

71. Seulement les numéros acceptés. « À revoir » repart à l'agent concerné avec la remarque de Simon, puis revient en présentation.
72. Pars des réglages de la section 41, mais écris du vrai code dans les fichiers du site : composants de commun.js, variables du thème, règles de `.claude/CLAUDE.md` (piste de calcul, PDF, Excel, PRO). Mets à jour aide.html si le geste change.
73. **Contrôle**, sans rien affaiblir pour passer :
    - tous les `node scripts/controle-*.js` ; un échec déjà présent avant ton travail est signalé comme tel ;
    - `controle-excel.js` et `controle-pdf.js` dès qu'un calcul ou un barème change ;
    - l'écran réel comparé à la maquette acceptée, en 1 280 et 390 px, clair, sombre et mode cabinet, au clavier, sans erreur de page. Un écart avec la maquette est corrigé ou annoncé.
74. Fais relire `git diff` par un agent neuf qui n'a pas écrit le code : défauts, sortie du périmètre, règles du site. Corrige ce que tu confirmes.
75. Passe l'état à `en local` dans `decisions.md`. Donne à Simon les captures réelles et ce qui n'a pas été vérifié, puis demande : « J'envoie ? »
76. **Envoi, après son accord seulement** : `.claude/CLAUDE.md`, règle 14. Uniquement tes fichiers ; si l'un d'eux contient aussi le travail d'une autre session, n'indexe que tes lignes. État : `publié (version)`.

## 80. Étendre au reste du site

81. Après la validation d'un développement, cherche si la même gêne existe ailleurs : lance `coherence-graphique` sur ce seul point (composant, icône, message, geste), avec le code retenu comme référence.
82. Vérifie toi-même les pages citées, puis propose l'extension **en une fois** : liste des outils, avant / après sur deux exemples, effort. Mise en commun dans commun.js ou commun.css plutôt que copie page par page.
83. Rien n'est étendu sans accord ; la section 70 s'applique ensuite.
