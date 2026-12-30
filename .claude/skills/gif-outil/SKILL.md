---
name: gif-outil
description: Réaliser le GIF de démonstration d'un outil Mini-outils (« réalise un gif qui explique l'outil … ») — extrait du document lu, étapes légendées et numérotées, élément commenté encadré en jaune, piste de calcul survolée, copie de l'écriture. Tournage Playwright sur le site local, montage ffmpeg, GIF d'environ 20 à 25 s et 1 Mo, déposé dans le scratchpad et envoyé à Simon. À utiliser dès que Simon demande un GIF, une animation ou une démo d'un outil.
---

# GIF de démonstration d'un outil Mini-outils

Réponds en français, dans le style de Simon : phrases courtes, ton neutre, points numérotés 10, 20, 30.

Exemple de référence : le GIF de « Relevé de carte différée » (releve-carte.html), réalisé en décembre 2026. Son scénario et son cadre sont dans `exemples/releve-carte/` : partir d'eux pour tout nouvel outil.

## Règles

- **Deux usages** : un GIF pour Simon (scratchpad, envoyé avec SendUserFile), ou la démo publiée sur la page de l'outil (section 60). Dans les deux cas, pas de commit sans l'accord de Simon (règles de `.claude/CLAUDE.md`).
- **Démo publiée : données fictives seulement.** L'exemple de départ de la page, ou un document fictif fabriqué pour l'occasion (noms fictifs habituels : MIRABELLE ENTREPRISE, MARCHAL GLOBAL, Henri MARCHAL…). Jamais un document de client, même anonymisé.
- **Pas de données de client visibles** : dans l'extrait du document, garder le titre et le tableau utile, laisser de côté l'en-tête (société, adresse, conseiller, numéro de compte) et masquer les noms de personnes (porteur de carte, gérant). Dans la page, retirer un nom de personne d'un message de lecture (action `remplace-texte`). Les noms de commerçants, montants et dates peuvent rester. Si Simon dit que le document est déjà anonymisé, ne pas y revenir.
- **Style didactique** (24 décembre 2026, demande de Simon : « le plus didactique ») : carte d'ouverture « Vous apportez → L'outil → Vous obtenez », puis pour chaque étape le geste du curseur (« Vous faites ») et son effet (« L'outil répond »), zoom sur l'élément, reste de l'écran assombri, montants modifiés surlignés, légende sous l'écran, carte « À retenir » en trois points.
- **Rythme** : durées calées sur le temps de lecture de la légende (2,1 s au moins, 35 à 55 s en tout). Pour aller plus vite : 3e argument de `montage.sh` (0.8 = 20 % plus rapide), sans refaire le tournage.
- **Logiciel** : ACDCompta (CADOR est le même logiciel, ne pas le présenter à part).

## 10. Préparer

11. Lire la page de l'outil : ses panneaux numérotés, les identifiants utiles (`#depot`, `#fichier`, `#etatLecture`, tableaux, `#totaux`, `#vide`, `#lignes`, `#copier`), ce qui porte une piste de calcul (`.a-piste`).
12. Choisir le document à lire : celui que Simon a fourni (le plus parlant), sinon l'exemple de la page. Copier l'exemple de référence dans un dossier de travail du scratchpad et y mettre le PDF sous le nom `document.pdf` :
    ```bash
    T=<scratchpad>/gif-<outil>; cp -r .claude/skills/gif-outil/exemples/releve-carte "$T"; cp <pdf> "$T/document.pdf"
    ```
13. Lancer le serveur local, limité dans le temps (une commande en arrière-plan sans limite est refusée) :
    ```bash
    (timeout 300 python3 -m http.server 8765 --bind 127.0.0.1 >/dev/null 2>&1 &)
    ```

## 20. Cadre « Le document lu » (si l'outil lit un document)

21. Rendre les pages : `pdftoppm -r 110 -png "$T/document.pdf" "$T/p"`, puis regarder chaque page (outil Read) pour relever les zones en pixels.
22. Remplir `cadre.json` : titre (« Le document lu : … »), sous-titre (ce qu'est ce document), et pour une ou deux pages les `morceaux` gardés (empilés de haut en bas : titre du document, puis tableau) et les `masques` (rectangles peints en blanc sur les noms).
23. Produire le cadre : `python3 .claude/skills/gif-outil/cadre-document.py "$T/cadre.json"`. Regarder l'extrait obtenu (`images/extrait1.png`…) avant de continuer : aucun nom de client, aucun numéro de compte.

## 30. Scénario (`scenario.json`)

Une étape = un ou plusieurs plans. Champs : `num` (numéro du panneau de l'outil, affiché « Cadre 3 » ; titre de l'outil pour la première étape, qui devient la carte d'ouverture ; 0 pour le document), `texte` (la légende), `cible` (élément éclairé), `actions` (faites avant la capture), `marge` (position de la cible, 170 px au moins), `cadre` (image fixe : `images/cadre.html`).

Champs facultatifs : `legendeGeste` (légende pendant le geste, si elle diffère du résultat), `cadrage` (largeur imposée, calée à gauche, pour un élément trop large : 860 par exemple), `largeur` (dézoom minimum), `vue: "haut"` (ne pas descendre dans un élément haut), `gestes` (nombre de gestes montrés, 2 par défaut). Sur une action, `montrer: false` tait un geste de service ou de remise en état.

Champs de tête : `intro` (`apport`, `outil`, `obtient` : 85 caractères au plus chacun) et `retenir` (trois phrases courtes).

Champs du scénario : `page` (fichier de l'outil), `serveur` (adresse du serveur local, `http://127.0.0.1:8765/` par défaut ; un port par tournage s'il y en a plusieurs en parallèle), `pro: true` pour un outil PRO (une session de démonstration lève le flou du verrou), `sortie` (dossier des images).

Pages réservées ou données nominatives (wiki, Bibliothèque de mails, Guide fiscal BNC, Ventes immobilières) : `python3 .claude/skills/gif-outil/donnees-fictives.py <dossier du scratchpad>` fabrique une copie du site aux données inventées, à servir sur le port 8770 (champ `serveur` de ces scénarios). Minotaure se tourne avec son moteur dans `prive/minotaure/` ; ne montrer qu’un ou deux points, jamais la liste des contrôles. Champs utiles : `iframe` (page affichée dans un cadre : les sélecteurs qui commencent par « @ » y sont cherchés, voir `exemples/wiki/`) et, sur une étape, `garde: true` (garde le champ actif et la page en place, pour une liste de propositions).

Actions possibles : `fichier` (dépose un PDF et attend la fin de lecture), `compta` (`fichiers` : ouvre un FEC, plusieurs, ou un `.cds` dans « Ouvrir une comptabilité » du menu, et attend que l'outil l'ait chargé ; cible de l'étape : `#compta-zone`), `remplir`, `choisir` (liste déroulante remplacée par les segments du site), `cocher` (case ou interrupteur, `valeur: false` pour décocher), `clic`, `survol` (avec `rang` pour viser la n-ième piste), `souris-ailleurs` (ferme l'aperçu d'une piste), `sortir` (quitte le champ en cours : date remise en JJ/MM/AAAA, texte revenu au début), `touche` (Échap par défaut), `masquer` (cache un élément gênant), `defile`, `remplace-texte`, `attendre`, `afficher` (montre un contenu masqué, `cacher` pour masquer l'autre : page réservée à l'espace client, ex. `exemples/releve-factor/`).

Pièges connus (tournage des 36 démos, décembre 2026) :
- `remplir` et `clic` font défiler la page vers le champ : terminer les actions par un `defile` si l'étape doit montrer autre chose. Après un clic qui déclenche un défilement doux, `attendre` avant `defile`.
- L'encadré jaune ne se voit pas sur un `tbody`, un `tr` ou un tableau dans `.cadre-table` : viser le conteneur (`div.cadre-table:has(#id)`, `section.panel:has(#id)`) ou une cellule.
- La barre du haut de la page prend 52 px (`--barre-outil`) : tout élément collé en haut d’une page doit l’ajouter à `--barre-page`.
- Barres fixées en haut de certaines pages (filtres de la Revue des tiers, recherche de Points en suspens) : `marge` de 270 à 330.
- Zone de collage : finir le texte collé par un saut de ligne, sinon elle reste défilée à droite.
- Les champs de date du site se remplissent en JJ/MM/AAAA.
- Navigateur de comptabilité : fabriquer d'abord la sauvegarde fictive, `node scripts/exemple-cds.js "$T/mirabelle.cds"`.
- Le tournage fixe la langue (fr-FR), coupe le réseau et marque la fenêtre d'avis comme déjà vue.

Trame à suivre, 6 à 9 étapes après la carte d'ouverture :
31. Titre de l'outil : ce qu'il fait en une ligne (« Du relevé de carte bancaire à l'écriture 467CB / 467RELCB »).
32. 0 : le document lu (cadre).
33. 1 : la zone de dépôt (« lu dans le navigateur, jamais envoyé »), puis le message de lecture (ce qui a été trouvé, en chiffres).
34. 2 : les réglages repris ou modifiables (date, pièce, comptes).
35. 3 : le tableau des données lues (« se vérifie et se corrige »), le contrôle, puis un survol de piste de calcul (« Survolez un total pour voir son calcul posé »).
36. 4 : un cas bloquant si l'outil en a un (écart, date manquante), remis en état à l'étape suivante ; puis l'écriture.
37. 5 : « Copier pour ACDCompta » cliqué (le bouton affiche « Copié », l'état « n lignes copiées »).

Légendes : une phrase, 110 caractères au plus, vocabulaire de la page (mêmes noms de comptes, de boutons, de colonnes), ce que l'utilisateur fait ou obtient, pas de détail technique.

## 40. Tourner et monter

```bash
node .claude/skills/gif-outil/tournage.js "$T/scenario.json"
bash .claude/skills/gif-outil/montage.sh "$T/images" "<scratchpad>/<outil>-demo.gif"      # 3e argument : vitesse, 1 par défaut
```
Le tournage accepte un dossier d'images et une adresse de serveur en 2e et 3e arguments. Il signale les erreurs JavaScript de la page, les cibles invisibles et les pistes non ouvertes : il ne doit y en avoir aucune. Il signale aussi une « unité seule à la ligne » (« € » ou « % » séparé de son nombre) : corriger la page (espace insécable `\u00a0`), puis retourner. `CONTROLE=1` joue le scénario sans produire d'images, `LARGEUR=390` le joue en largeur téléphone. Le montage donne la taille et la durée, et une planche de toutes les images (`images/planche.png`).

## 50. Contrôler, puis envoyer

51. Regarder la planche : chaque cible encadrée est visible, aucune légende ne cache l'élément commenté, aucun nom de client, l'aperçu de la piste est ouvert sur l'image du survol, l'image finale montre « Copié ».
52. Un défaut de l'outil vu pendant le tournage (libellé coupé, bouton sur deux lignes…) se corrige dans la page en local, puis le GIF se refait. Le dire à Simon : la correction attend son accord de publication.
53. Envoyer avec SendUserFile (`display: "render"`), chemin complet du scratchpad, puis la liste des images dans la réponse (numéro et contenu en une ligne), la durée et la taille.
54. Retouches demandées (« plus rapide », « montre le document ») : changer le coefficient de vitesse ou le scénario, et refaire seulement le tournage et le montage.

## 60. Publier la démo sur la page de l'outil

61. Le GIF va dans `demos/<page sans .html>.gif` (ex. `demos/releve-carte.gif`), monté avec `montage.sh` (1 000 px, environ 1 Mo). Il n'entre pas dans la liste du service worker : il n'est chargé qu'à l'ouverture de la fenêtre.
62. Ajouter la page à la liste `DEMOS` de `commun.js` : le bouton « Voir la démo » apparaît à gauche de « Copier le lien pour le partager », en haut à droite de la page, et ouvre le GIF dans une fenêtre (Échap ou clic sur le fond pour fermer). Le lien à partager est `<page>.html#demo` : il ouvre l'outil avec sa démo.
63. Un GIF à refaire (outil modifié) : relancer tournage et montage avec le même scénario, gardé dans `exemples/<page>/` du skill.
64. Publication : sur accord de Simon, avec la montée de version habituelle.
