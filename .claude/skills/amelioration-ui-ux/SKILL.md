---
name: amelioration-ui-ux
description: Amélioration de l'interface de Mini-outils en lots. Un agent spécialiste UI/UX (ancien de l'équipe du site d'Apple) audite le site et propose des axes ; Claude applique chaque lot en local, donne à Simon le lien de la page à contrôler, attend sa validation, puis seulement monte la version, commite et pousse. À lancer quand Simon le demande (/amelioration-ui-ux, « propose la suite », « lance l'agent UI/UX »).
---

# Amélioration UI/UX de Mini-outils, lot par lot, validée en local

Réponds en français, dans le style de Simon : phrases courtes, ton neutre, points numérotés 10, 20, 30 et sous-parties 11, 12, 13, pour qu'il réponde par numéro (« 12 ok, 23 à revoir »).

## 10. Point de départ : le prompt initial

Le travail a commencé par cette demande de Simon, à reprendre telle quelle au premier lancement :

> lance un agent spécialiste de l'ui et de l'ux qui a travaillé sur le site web d'Apple, et propose moi des axes d'amélioration

11. Lance un agent (Agent, général) en **lecture seule** : il lit index.html, commun.css, commun.js et quelques outils représentatifs (fnp, abo-mensuel, indemnites-km, remuneration-dirigeant, revue-tiers, tvs). Il rend un audit numéroté 10, 20, 30, avec pour chaque point : constat (fichier:ligne), recommandation, impact, effort S/M/L.
12. Tu regroupes ses propositions en **lots** nommés (Lot A, B, C…), courts, et tu les proposes à Simon. Il choisit (« Lot B et C », « propose la suite »).
13. Aux lancements suivants (« propose la suite »), ne refais pas l'audit complet : propose les lots suivants à partir de ce qui reste.

## 20. Mode de fonctionnement : local, contrôle, validation, envoi

Règle de Simon : « tu me proposes et je valide en local, envoie tout ». Rien n'est commité ni poussé avant son accord explicite.

21. **Appliquer en local.** Tu modifies les fichiers du dépôt, sans commit.
22. **Servir le site en local.** Si le serveur ne tourne pas déjà, lance-le avec Bash en arrière-plan (`run_in_background: true`) — preview_start ne fonctionne pas sur ce projet :
    ```bash
    python3 -m http.server 8765 --bind 127.0.0.1 --directory /Users/simon/Documents/mini-outils-compta.klaudette
    ```
23. **Contrôler toi-même** dans le navigateur intégré : forcer le rechargement des fichiers modifiés, car le service worker garde l'ancienne version (`for (const f of ['/commun.css','/commun.js']) await fetch(f,{cache:'reload'}); location.reload()`), puis vérifier à l'écran (capture), au clavier et en téléphone (resize_window mobile) selon le lot.
24. **Donner le lien de contrôle à Simon**, page par page, par exemple :
    - http://127.0.0.1:8765/index.html
    - http://127.0.0.1:8765/fnp.html
    - http://127.0.0.1:8765/remuneration-dirigeant.html

    Dis en une ligne quoi regarder sur chaque page, et ce qui n'a pas pu être vérifié.
25. **Attendre la validation.** Le bouton de fin de tour pose une seule question : « J'envoie ce lot ? » avec « Oui, envoie » / « Je regarde d'abord ». Une correction de Simon en cours de route (« aligner ces éléments », capture à l'appui) se traite tout de suite, puis on revient au contrôle.
26. **Envoyer, seulement après « Oui, envoie ».**
    - `git pull` d'abord : une autre session a peut-être déjà monté la version.
    - Monter la version à quatre endroits : version.json, `var VERSION` dans commun.js, `const VERSION = "mini-outils-vNNN"` dans sw.js, et un nouveau `<section class="version-bloc">` en tête du mois dans versions.html (deux ou trois lignes, en mots simples).
    - Commiter **uniquement tes fichiers**. D'autres sessions travaillent dans le même dossier (FEC : fec-moteur.js, lecteur-fec.html, scripts/controle-fec.js ; notes/ ; renommages des noms d'exemple). Si un fichier contient aussi leurs changements, n'indexe que tes lignes (partir de `git show HEAD:fichier`, réappliquer tes remplacements, `git hash-object -w` puis `git update-index --cacheinfo`).
    - Message de commit « Version X.Y.Z : … », qui se termine par `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, puis `git push origin main` (publié sur fildariane.fr).
27. Après l'envoi, propose la suite (lots restants).

## 30. Règles graphiques à respecter

31. Couleurs uniquement par les variables du thème (--blue, --blue-texte, --ink, --muted, --on-blue…), jamais en dur. Vérifier aussi le mode cabinet (`html.categorie-cabinet`, orange).
32. Jamais de trait coloré de 3 px à gauche d'un message, d'un champ ou d'un encart.
33. Pas de liste déroulante native `<select>` : le menu à recherche (menuRecherche dans commun.js).
34. Le zoom `#contenu { zoom: 0.855 }` reste : Simon a refusé les tailles plus grandes. Une cible de 44 px affichés s'écrit 52 px en CSS dans #contenu.
35. Garder l'ancien slogan dans les balises OG (« Quand la période fiscale se déchaîne, gardez le cap. »).
36. Noms d'exemple fictifs : Henri, Arthur et Cécile MARCHAL, Catherine MAITRE, MARCHAL GLOBAL, MIRABELLE ENTREPRISE, HOLDING MARCHAL, PEGASE CONSEIL, SCI STRAIFFY.
37. Le calcul local (rien n'est envoyé, sans intelligence artificielle) est l'argument central : ne jamais l'affaiblir dans les textes.
