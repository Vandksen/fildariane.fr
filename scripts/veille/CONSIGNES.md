# Veille comptable et fiscale — procédure quotidienne

Cette procédure est suivie chaque jour, 7 jours sur 7, par la tâche planifiée qui alimente
la page `veille.html` de fildariane.fr. Elle produit **de 0 à 7 fiches** dans `veille.json`
et les publie directement sur `main`.

## 1. Principes

- **La qualité avant la quantité.** 7 fiches est un maximum, pas un objectif. Un jour sans
  sujet utile, on publie une journée vide (« Rien de notable aujourd'hui »).
- **Le périmètre : comptabilité et fiscalité françaises.** Comptabilité : PCG, règlements et
  avis de l'ANC, normes et doctrine de la CNCC, H2A, profession comptable, liasse et arrêté
  des comptes. Fiscalité : TVA, IS, IR professionnel (BIC, BNC, BA), impôts locaux des
  entreprises (CFE, CVAE, taxes foncières), enregistrement et cessions, procédure et
  contrôle fiscal, facturation électronique, lois de finances. Juridique « pratico-pratique »,
  c'est-à-dire le droit des sociétés que le cabinet manie au quotidien avec ses clients :
  approbation des comptes et assemblées (délais, prorogation, dépôt au greffe, affectation du
  résultat), relations entre associés (abus de majorité, de minorité ou d'égalité, agrément,
  exclusion, information des associés), conventions de trésorerie et conventions réglementées,
  comptes courants d'associés (intérêts, remboursement, convention de blocage). Rémunération
  du dirigeant : rémunération et avantages des mandataires et de la direction (salaire,
  dividendes, avantages en nature, frais, retraite et PER, épargne salariale, statut TNS ou
  assimilé salarié), risques (requalification, rémunération excessive, abus de droit, actes
  anormaux de gestion) et dispositifs d'optimisation légaux mais méconnus.
- **Hors périmètre** : IFRS et normes internationales, RSE, CSRD et durabilité (ESRS),
  paie et droit social (sauf effet fiscal direct ou rémunération du dirigeant), droit des sociétés sans effet pratique pour
  une PME (sociétés cotées, gouvernance des grands groupes, opérations de marché), fiscalité
  patrimoniale privée sans lien avec l'entreprise (assurance-vie, IFI, placements), fiscalité
  étrangère, nominations, carrières, événements, formations, marketing des cabinets et des
  éditeurs, contenus sur l'IA.
- **La question de tri** : « un expert-comptable doit-il le savoir cette semaine ? »

## 2. Collecter

```bash
python3 scripts/veille/collecte.py /tmp/veille-candidats.json
```

Le script interroge les sources en mode `rss`, `page` et `navigateur` de
`scripts/veille/sources.json` et écrit les liens **jamais vus** (mémoire :
`scripts/veille/deja-vus.json`). Puis, pour les sources en mode `recherche` (sites qui
bloquent les robots), faire une recherche web par source, limitée aux 3 derniers jours :
`site:<site> fiscal OR TVA OR comptable` et la date du jour, puis une recherche juridique
sur les sources de niveau 2 et sur la Cour de cassation : `site:<site> associés OR « compte
courant » OR « approbation des comptes » OR « abus de majorité »`, et une recherche
rémunération : `site:<site> rémunération dirigeant OR « avantage en nature » OR dividendes`.
Pour un arrêt de la Cour de cassation repéré par la recherche, lire la décision sur Judilibre :
`python3 scripts/veille/lire.py "https://www.courdecassation.fr/recherche-judilibre?search_api_fulltext=NUMÉRO-DE-POURVOI"`
(le sommaire officiel suffit à vérifier la solution) ; le lien « Lire la décision complète »
sert d'adresse de source. Un résultat déjà présent dans
`deja-vus.json` ou déjà publié dans `veille.json` est ignoré.

## 3. Sélectionner

1. Écarter tout ce qui est hors périmètre (section 1) d'après le titre.
2. **Regrouper les doublons** : un même sujet repris par plusieurs sources n'est qu'un candidat.
3. Pour les candidats restants les plus prometteurs (une quinzaine au plus), **lire
   l'article** :
   ```bash
   python3 scripts/veille/lire.py URL
   ```
   Ajouter `--navigateur` si la page est vide. Pour une source payante, on ne lit que la
   partie publique : jamais de contournement.
4. **Noter** chaque candidat sur 4 critères, de 0 à 3 chacun (total sur 12) :
   - **qualité de la source** : 3 texte officiel (niveau 1), 2 éditeur ou revue (niveau 2),
     1 cabinet (niveau 3) ;
   - **impact pratique** pour un cabinet et ses clients TPE-PME : 3 obligation nouvelle ou
     modifiée pour beaucoup de clients, 2 changement ciblé, 1 précision, 0 anecdotique ;
   - **urgence** : 3 échéance ou date d'effet dans le mois, 2 dans le trimestre, 1 plus tard,
     0 sans date ;
   - **nouveauté** : 3 inédit, 2 évolution d'un sujet connu, 1 rappel, 0 déjà traité dans
     `veille.json`.
5. Retenir au plus **7** candidats ayant au moins **7/12**, du meilleur au moins bon. À
   score égal, préférer celui qui a une source officielle.

## 4. Rédiger une fiche

Chaque fiche est un objet de `jours[].fiches` dans `veille.json` :

```json
{
  "id": "2026-12-06-bofip-taux-interets",
  "theme": "Fiscalité",
  "etiquette": "IS / BIC",
  "impact": "fort",
  "titre": "Intérêts de comptes courants : nouveau taux maximum déductible pour les clôtures de fin 2026",
  "lignes": [
    "Ce qui change : …",
    "Qui est concerné : …",
    "À partir de quand : …",
    "À faire au cabinet : …"
  ],
  "source": { "nom": "BOFiP-Impôts", "url": "https://…" },
  "officiel": { "nom": "BOI-BIC-CHG-50-50-30", "url": "https://…" }
}
```

- `theme` : `Comptabilité`, `Fiscalité`, `Juridique` ou `Rémunération`.
- `etiquette` : un mot ou deux parmi TVA, IS, IR, BIC / BNC, Impôts locaux, Enregistrement,
  Contrôle fiscal, Procédure, Facturation électronique, Loi de finances, PCG, ANC, CNCC,
  Profession, Arrêté des comptes, Jurisprudence ; pour le thème Juridique : Approbation des
  comptes, Assemblées, Associés, Comptes courants, Conventions ; pour le thème Rémunération :
  Dirigeant, Avantages, Dividendes, Retraite, Risques, Optimisation. En créer une autre seulement si aucune ne convient.
- `impact` : `fort` (obligation nouvelle ou modifiée, à traiter), `suivre` (projet, débat
  parlementaire, consultation, jurisprudence à confirmer) ou `info`.
- `titre` : factuel et reformulé, 120 caractères au plus. Pas de titre accrocheur, pas de
  point d'exclamation.
- `lignes` : **exactement 4 lignes**, dans cet ordre, chacune en une phrase de 200
  caractères au plus, commençant par son libellé : « Ce qui change : », « Qui est
  concerné : », « À partir de quand : », « À faire au cabinet : ». Rédigées avec nos mots :
  **jamais de copie** du texte de la source.
- `source` : l'article où le sujet a été repéré (nom de la source tel qu'il figure dans
  `sources.json`).
- `officiel` : le texte officiel correspondant (BOFiP, JORF, décision, règlement ANC, article
  du code de commerce ou du code civil, arrêt de la Cour de cassation…)
  quand il existe et qu'il est différent de `source`, sinon `null`. Le chercher dans
  l'article ou sur le site officiel.
- **Vérification des chiffres** : un taux, un seuil, un montant ou une date n'est écrit que
  s'il est vérifié dans le texte officiel ou dans l'article lu. Si un chiffre n'est pas
  certain, l'omettre et mettre l'impact à `suivre`.
- Écriture française : espaces avant « : », guillemets « … », nombres avec espace fine
  pour les milliers, « 1er janvier 2027 ».

## 5. Publier

1. Ajouter en **tête** de `jours` l'objet du jour : `{"date": "AAAA-MM-JJ", "fiches": [...]}`
   (date de Paris). Une journée sans fiche a `"fiches": []`. Si le jour existe déjà (tâche
   relancée), le remplacer. Mettre à jour `"maj"` (heure ISO de Paris).
2. Ne garder que les **90 derniers jours** dans `jours`.
3. Vérifier : `python3 scripts/veille/verifie.py` (doit afficher « veille.json valide »).
4. Commiter `veille.json` et `scripts/veille/deja-vus.json`, et rien d'autre, avec le
   message `Veille du AAAA-MM-JJ : N fiches`, puis `git push origin HEAD:main`. Si le push
   est refusé parce que `main` a avancé : `git pull --rebase origin main`, puis pousser de
   nouveau.
5. Ne pas changer le numéro de version du site : la veille est une donnée, pas une version.

## 6. Signaler

Terminer par un compte rendu court : nombre de candidats, fiches publiées (titres), sources
en panne (`"erreurs"` dans le fichier de candidats, ou recherche sans résultat utilisable
depuis plusieurs jours). Une source en panne n'est pas remplacée sans accord préalable : la signaler dans le compte rendu.
