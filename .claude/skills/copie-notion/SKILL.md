---
name: copie-notion
description: Copier une fiche du wiki Notion « Le Fil d'Ariane » dans le wiki PRO de fildariane.fr (« copie la fiche … », « transfère la page … dans le wiki », « mets à jour la fiche … »). Contrôle le contenu de la page Notion et propose des corrections numérotées à Simon, applique celles qu'il valide à la copie (jamais dans Notion), construit les pages, les dépose dans la table protégée wiki_pages, puis met à jour les propriétés « fildariane.fr » et « Dernier transfert » de la fiche dans Notion.
---

# Copie d'une fiche Notion dans le wiki de fildariane.fr

Réponds en français, dans le style de Simon : phrases courtes, ton neutre, points numérotés 10, 20, 30 (sous-points 11, 12), jamais « 1/ ». Civilités en toutes lettres, noms de sociétés en capitales.

## 10. Règles à ne jamais enfreindre

11. Le contenu du wiki est réservé à l'accès PRO. Il n'entre jamais dans le dépôt GitHub (public) : ni texte, ni titre de fiche, ni capture. Tout le travail se fait dans `prive/wiki-source/` (exclu de git) et les pages vont dans la table Supabase `wiki_pages`.
12. Notion n'est pas modifié, sauf deux propriétés de la fiche copiée : « fildariane.fr » (= « Transféré », ou « Ne pas synchroniser » pour une fiche que Simon écarte du wiki) et « Dernier transfert » (date du jour, vidée pour une fiche écartée). Les corrections validées s'appliquent à la copie seulement ; Simon les reporte lui-même dans Notion s'il le souhaite.
13. Le jeton de dépôt reste dans `prive/wiki-source/.jeton` : jamais affiché, jamais écrit ailleurs. Seule son empreinte sha256 passe par SQL.
14. Rien n'est déposé ni aucune propriété Notion modifiée avant l'accord de Simon sur les corrections (étape 40) puis sur la copie (étape 70).
15. Ce skill ne touche pas au site : une nouvelle fiche s'ouvre dans wiki.html sans modifier le code (la liste des pages est dans la base). Aucun commit n'est nécessaire.

## 20. Préparer

21. Dossier de travail : `W=prive/wiki-source` depuis la racine du dépôt fildariane.fr (`mkdir -p $W && chmod 700 $W`). Les scripts sont dans `.claude/skills/copie-notion/outils/`.
22. Jeton de dépôt (valable 24 h) — à refaire s'il a expiré :
    ```bash
    (umask 077; python3 -c "import secrets;open('prive/wiki-source/.jeton','w').write(secrets.token_urlsafe(32))")
    python3 -c "import hashlib;print(hashlib.sha256(open('prive/wiki-source/.jeton').read().strip().encode()).hexdigest())"
    ```
    Puis, avec l'outil Supabase `execute_sql` (projet `rhlcvqkukljfqfnyjmpy`) :
    `insert into public.wiki_jeton (empreinte, expire_le) values ('<empreinte>', now() + interval '24 hours');`
23. Base Notion du wiki : data source `collection://b04b7d0b-5c8d-8241-afe4-070922fb6af6`. Propriétés utiles : Titre, Catégorie, Sous-catégorie, Status, Référent.e, Dernière modification, fildariane.fr, Dernier transfert.

## 30. Lire Notion

31. Retrouver la fiche demandée dans la base (requête SQL sur « Titre ») et relever son URL et ses propriétés.
32. Relever aussi toutes les fiches déjà copiées (`"fildariane.fr" = 'Transféré'`) : l'accueil du wiki les cite toutes. Une fiche marquée « Ne pas synchroniser » n'est jamais proposée au transfert, même finalisée.
33. Lire la page avec `notion-fetch` et enregistrer la réponse brute, telle quelle, dans `$W/<cle>.notion.md` (`<cle>` : nom court en minuscules, lettres, chiffres et tirets, par ex. `ma-fiche` ; jamais `index` ni `corrections-…`).
34. Si la page a déjà été copiée, lire les corrections gardées la fois précédente :
    `select contenu from public.wiki_pages where page = 'corrections-<cle>';` (JSON de l'étape 52).

## 40. Contrôler le contenu et proposer des corrections

41. Relire toute la page et dresser la liste des propositions, groupée par nature (41 à 46), chaque proposition numérotée dans son groupe (411, 412…) :
    - 41 orthographe, grammaire, accords, typographie (espaces insécables, guillemets « »)
    - 42 exactitude : taux, seuils, montants, années, millésimes de formulaires, références légales (à vérifier avec la documentation klaudette ou une source officielle ; dire la source)
    - 43 cohérence : contradictions internes, titres et numérotation, termes employés de deux façons
    - 44 renvois : liens vers des pages Notion non copiées (deviendront du texte simple), liens externes morts
    - 45 ce qui ne sera pas copié : pièces jointes, captures, vidéos, sous-pages, bases intégrées, blocs synchronisés — à signaler, pas à corriger
    - 46 liens vers les outils du site : chaque passage qui décrit un calcul ou un travail qu'un outil de fildariane.fr fait renvoie à cet outil (par ex. la ventilation terrain / construction d'un immeuble acquis la première année d'une SCI renvoie à « Décomposition immeuble », le calcul de l'avantage en nature véhicule à « Avantage en nature véhicule », les taux d'intérêts de comptes courants à « Taux d'intérêts déductibles »). La liste des outils est le tableau `{ fichier, nom, sous, mots }` de `commun.js` : chercher dans `nom` et `mots`. Proposer pour chaque lien : passage visé, outil, texte du lien.
42. Pour chaque proposition : emplacement (section), texte actuel exact, texte proposé, motif en quelques mots. Reprendre les corrections de l'étape 34 encore utiles.
43. Présenter la liste à Simon et attendre sa réponse par numéros (« 411 ok, 423 non »). Ne rien inventer : en cas de doute sur un chiffre, le signaler comme « à vérifier » au lieu de le corriger.

## 50. Convertir et corriger la copie

51. `python3 .claude/skills/copie-notion/outils/convertir.py $W/<cle>.notion.md $W/<cle>.corps.html $W/<cle>.toc.tsv`
    Le convertisseur omet ce qui reste dans Notion et retire les cadres, dépliants et sections devenus vides, les tableaux vides et le double filet entre sections.
52. Écrire les corrections validées dans `$W/<cle>.corrections.json` :
    `[{"num": "411", "avant": "texte exact tel qu'il figure dans <cle>.corps.html", "apres": "texte corrigé", "motif": "accord"}]`
    (`"toutes": true` si le même texte revient plusieurs fois et doit partout être corrigé). Puis :
    `python3 .claude/skills/copie-notion/outils/corriger.py $W <cle>` — chaque correction doit être « appliquée » ; sinon ajuster « avant » sur le texte du corps et relancer.
    Un lien vers un outil validé (46) s'écrit comme une correction, le texte du passage devenant : `<a class="lien-outil" href="<fichier>"><nom de l'outil></a>` (nom de fichier seul, sans `/` ni `https://` : wiki.html ouvre alors l'outil dans la fenêtre du site, hors du cadre du wiki).
53. Écrire `$W/fiches.json` : une entrée par fiche copiée (celles de l'étape 32 et la nouvelle) :
    `{"cle": "ma-fiche", "titre": "…", "court": "titre court", "categorie": "<Catégorie Notion>", "groupe": "<Sous-catégorie ou vide>", "date_notion": "JJ/MM/AAAA (Dernière modification)", "statut": "<Status>", "referents": ["Prénom Nom"], "transfert": "AAAA-MM-JJ", "resume": "une phrase", "notion": "<url>"}`
    Pour les fiches déjà copiées, reprendre leur clé en ligne (`select page from public.wiki_pages`) et leur « Dernier transfert ».

## 60. Construire et vérifier

61. `python3 .claude/skills/copie-notion/outils/construire.py $W` → `$W/sortie/index.html` et `$W/sortie/<cle>.html` (seules les fiches converties cette fois sont reconstruites).
62. Vérifier en local : copier `$W/sortie/*.html` dans `prive/wiki/`, lancer `python3 -m http.server 8766` (en arrière-plan), ouvrir `http://localhost:8766/wiki.html#<cle>` avec Playwright, sur ordinateur et en iPhone 13 :
    - aucune erreur de page, aucun lien du sommaire sans cible, aucun `.fichier`, `.media` ou `.note-sync` ;
    - le sommaire reste en place au défilement (ordinateur) et rien ne déborde à droite (téléphone) ;
    - les corrections validées apparaissent.
63. Montrer une capture à Simon si la fiche est nouvelle.

## 70. Déposer (après l'accord de Simon : « copie », « publie »…)

71. `python3 .claude/skills/copie-notion/outils/deposer.py $W index <cle> corrections-<cle>` — chaque ligne doit répondre 204. `corrections-<cle>` garde les corrections pour la prochaine copie ; il n'est jamais affiché.
72. Contrôler : `select page, modifie_le, length(contenu) from public.wiki_pages order by page;`
73. Une fiche de la même rubrique déjà en ligne garde son ancien encadré « Dans la même rubrique » : proposer à Simon de la recopier aussi si la liste a changé.
74. Index de la recherche : exécuter `outils/recherche.sql` (execute_sql) après chaque dépôt, retrait de fiche ou correction faite en base. Il régénère la page « donnees-recherche » (titres, rubriques et texte des sections de toutes les fiches en ligne), que lit le champ « Rechercher dans le wiki ». Contrôle : le nombre de sections renvoyé doit dépasser nettement le nombre de fiches.
75. Chaque page porte son lien propre (`https://fildariane.fr/wiki.html#<cle>`) et un bouton « Copier le lien » dans l'en-tête (construire.py, `lien_page`).
76. Le menu « Formations » de l'en-tête liste les entrées de `$W/formations.json` : `[{"cle": "formation-…", "titre": "…", "duree": "60 minutes"}]`. Une formation ne figure pas dans la liste des fiches de l'accueil : elle s'ouvre par ce menu et par un lien dans la fiche concernée. Ajouter une formation oblige à redéposer toutes les fiches, car le menu est dans chaque page.

## 80. Mettre à jour Notion (deux propriétés seulement)

81. `notion-update-page`, commande `update_properties`, sur la page de la fiche : `{"fildariane.fr": "Transféré", "date:Dernier transfert:start": "AAAA-MM-JJ", "date:Dernier transfert:is_datetime": 0}`.
82. Vérifier par une requête sur la base que les deux valeurs sont posées.
83. Retirer une fiche du wiki : supprimer ses lignes (`delete from public.wiki_pages where page in ('<cle>', 'corrections-<cle>')`), l'enlever de `fiches.json`, redéposer l'accueil sans elle, puis dans Notion mettre « fildariane.fr » à « Ne pas synchroniser » si Simon l'écarte définitivement (sinon `null`) et vider « Dernier transfert ».

## 90. Compte rendu à Simon

91. Fiche copiée, adresse `https://fildariane.fr/wiki.html#<cle>`.
92. Corrections appliquées (numéros) et corrections refusées ; liste à reporter dans Notion s'il le souhaite.
93. Ce qui n'a pas été copié (propositions 451…).
94. Propriétés Notion mises à jour, vérifiées.
95. Liens vers les outils ajoutés (46), et outils qui pourraient manquer au site pour cette fiche.
