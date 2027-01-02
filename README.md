# Le Fil d’Ariane

Suite d'outils web pour experts-comptables, publiée sur [fildariane.fr](https://fildariane.fr).

Le dépôt est publié tel quel à chaque push sur `main` : il n'y a pas d'étape de compilation. Chaque page `.html` à la racine est un outil ou une page du site ; les fichiers `*-moteur.js` portent les calculs, `commun.js` et `commun.css` le socle partagé.

## 10. Travailler sur le dépôt

11. **Règles de travail** : [`.claude/CLAUDE.md`](.claude/CLAUDE.md). Travail directement sur `main`. Rien n'est commité ni poussé sans l'accord explicite de Simon. Le même fichier fixe les conventions de la piste de calcul (`M.pisteCalcul`), de la pièce jointe des PDF (contenu de l'outil, jamais dans un document client) et de l'usage de la documentation de référence.
12. **Envoi** : `git pull`, puis montée de la version à quatre endroits (`version.json`, `var VERSION` dans `commun.js`, `const VERSION` dans `sw.js`, ligne dans `versions.html`), commit des seuls fichiers modifiés, `git push origin main`.
13. **Serveur local** : configurations dans [`.claude/launch.json`](.claude/launch.json).

```bash
python -m http.server 8765 --bind 127.0.0.1
```

14. **Journal des versions** : [`versions.html`](versions.html) (page « Nouveautés »).
15. **Documentation de référence** : copies locales dans `documentation/reference/`, exclues du dépôt par `.gitignore` et jamais publiées.
16. **Licence** : [`LICENSE`](LICENSE).

## 20. Skills et agents Claude

21. [`.claude/skills/routine-mini-outils/SKILL.md`](.claude/skills/routine-mini-outils/SKILL.md) : routine de contrôle lancée à la main. Contrôle de tous les outils, contrôle et mise à jour de la documentation, recherche de nouveaux outils, rapport déposé dans `journal-routine.html`.
22. [`.claude/skills/apple/SKILL.md`](.claude/skills/apple/SKILL.md) : amélioration d'un outil par une équipe d'agents, présentée en avant / après, puis développée en local après accord.
23. [`.claude/skills/gif-outil/SKILL.md`](.claude/skills/gif-outil/SKILL.md) : GIF de démonstration d'un outil (tournage Playwright, montage ffmpeg). Scénarios par outil dans `exemples/`, GIF publiés dans `demos/`.
24. [`.claude/agents/coherence-graphique.md`](.claude/agents/coherence-graphique.md) : audit de la cohérence graphique entre pages, choix d'une icône unique par famille.
25. [`.claude/agents/idees-hors-cadre.md`](.claude/agents/idees-hors-cadre.md) : propositions de fonctionnalités, de ponts entre outils et d'outils nouveaux.
26. [`.claude/agents/specialiste-remuneration-dirigeant.md`](.claude/agents/specialiste-remuneration-dirigeant.md) : audit des barèmes et des calculs de l'outil Rémunération du dirigeant.
27. [`.claude/agents/expert-tresorerie.md`](.claude/agents/expert-tresorerie.md) et [`expert-engagement.md`](.claude/agents/expert-engagement.md) : éprouvent la Supervision de la tenue sur un FEC tenu en trésorerie, puis en engagement.
28. [`.claude/agents/controle-supervision.md`](.claude/agents/controle-supervision.md) : confronte les deux rapports, tranche, liste les corrections et rédige la page d'aide de l'outil.
29. [`.claude/agents/simon.md`](.claude/agents/simon.md) : synthétise les rapports des autres agents et valide ou rejette chaque proposition.

## 30. Procédures et scripts

Chaque script porte sa documentation dans son en-tête. Tous se lancent depuis la racine du dépôt.

### 31. Veille comptable et fiscale

| Fichier | Objet |
|---|---|
| [`scripts/veille/CONSIGNES.md`](scripts/veille/CONSIGNES.md) | Procédure quotidienne : principes, collecte, sélection, rédaction, publication, signalement. Produit 0 à 7 fiches dans `veille.json`. |
| `scripts/veille/collecte.py` | Collecte des publications nouvelles des sources. |
| `scripts/veille/lire.py` | Affiche le texte lisible d'un article. |
| `scripts/veille/verifie.py` | Vérifie la forme de `veille.json` avant publication. |
| `scripts/veille/rendu.js` | Lit les pages en JavaScript avec Chromium. |
| `scripts/veille/sources.json`, `deja-vus.json` | Sources suivies et articles déjà traités. |

### 32. Routine

| Fichier | Objet |
|---|---|
| `scripts/routine/controle-outils.js` | Contrôle de tous les outils (`--json sortie.json` pour une sortie fichier). |
| `scripts/routine/controle-navigateur.js` | Contrôle des pages dans le navigateur, sur le site servi en local. |
| `scripts/routine/depose-rapport.py` | Dépose le rapport dans Supabase (`journal-routine.html`). |

### 33. Contrôles des moteurs de calcul

À lancer avec `node scripts/controle-xxx.js`.

| Fichier | Outil contrôlé |
|---|---|
| `controle-affacturage.js` | Relevé du factor (`affacturage-moteur.js`). |
| `controle-ca3.js` | Récapitulatif des déclarations CA3. |
| `controle-cutoff.js` | Abonnement (`cutoff.html`) : périodes lues, répartition, écritures et reconnaissance (`cutoff-moteur.js`). |
| `controle-fec.js` | Lecteur de FEC. |
| `controle-marques.js` | Taxes de dépôt de marque (grille INPI du 02.07.2026, barème EUIPO). |
| `controle-remuneration.js` | Rémunération du dirigeant. |
| `controle-resultat-exceptionnel.js` | Résultat exceptionnel : comptes 67, 77, 79 et comptes supprimés, propositions, effet et écriture (`resultat-exceptionnel-moteur.js`). |
| `controle-page-conventions.js` | Conventions réglementées, dans la page : parcours complet, documents, exercice suivant, recherche, dossier rouvert et Navigateur. Demande Playwright. |
| `controle-conventions.js` | Conventions réglementées : personnes citées, relevé dans le FEC, tri, document et votes (`conventions-moteur.js`, `recherche-moteur.js`). |
| `controle-revue-tiers.js` | Revue assistée des tiers et lettrage partagé (`lettrage.js`). |
| `controle-supervision-tenue.js` | Supervision de la tenue, sur le FEC de démonstration. |
| `controle-subventions.js` | Reprise des subventions d'investissement (PCG, art. 312-1). |
| `controle-tresorerie.js` | Tableau de flux de trésorerie : du résultat à la trésorerie, postes, refus et recoupements (`tresorerie-moteur.js`). |
| `controle-tableau-2072.js` | Tableau de passage 2072 : régularisations, résultat foncier, répartitions (`tableau-2072-moteur.js`). |
| `controle-transmission.js` | Valorisation et transmission. |
| `controle-tvs.js` | Taxes sur l'affectation des véhicules de tourisme. |

### 34. Mise à jour des données

| Fichier | Produit |
|---|---|
| `scripts/maj-pcg.py` | À l'arrêt : `pcg-donnees.js` se modifie directement, Airtable n'est plus mis à jour. |
| `scripts/maj-reglement-pcg.py` | `reglement-pcg-donnees.js`, depuis le PDF de l'ANC. |
| `scripts/maj-guide-bnc.py` | Fichiers de `guide-bnc.html` (outil PRO), depuis le PDF source. |
| `scripts/maj-nice.py`, `maj-nice-liste.py` | `nice-donnees.js` et `nice-liste.js` (classification de Nice). |
| `scripts/maj-dmto.py` | Bloc « dmto » de `donnees-mensuelles.js`, depuis le barème de la DGFiP. |
| `scripts/loyers-communes.py` | `loyers-communes.js`, depuis la carte des loyers du ministère. |
| `scripts/dvf.py` | Dossier `dvf/`, depuis le dernier fichier DVF. |
| `scripts/pdf-annexe-bofip.py`, `pdf-annexe-tvs.py`, `pdf-annexe-inpi.py` | `pdf-bofip.js`, `pdf-bofip-tvs.js`, `pdf-tarifs-inpi.js`. |
| `scripts/goodies.py`, `goodies/visuels.html`, `logo-mail.py` | Goodies (stickers, fonds d'écran) et logo des mails. |

### 35. Comptes et accès PRO (Supabase)

| Fichier | Objet |
|---|---|
| `scripts/supabase.sql` | Comptes et accès aux outils PRO. Relançable sans risque. |
| `scripts/supabase-mail-connexion.html` | Mail de connexion (lien magique). |
| `scripts/supabase-mail-premiere-connexion.html` | Mail de première connexion. |

## 40. Sources officielles

Textes de référence conservés dans [`sources/`](sources/), sur lesquels les moteurs de calcul sont construits.

| Fichier | Objet |
|---|---|
| `2857-FC`, `2858-FC` (formulaires et notices 2026) | Taxes sur l'affectation des véhicules de tourisme. |
| `3310-A-SD-2026`, `3310-CA3-NOT-SD-2026` | Déclaration de TVA CA3. |
| `3517-S-SD-2026`, `3517-S-NOT-SD-2026` | Déclaration annuelle de TVA CA12. |
| `ANC-PCG-2026-01-01.pdf` | Plan comptable général (règlement ANC 2014-03) au 01.01.2026. |
| `BOI-AIS-MOB-10-…` (4 fichiers) | BOFiP : taxes d'affectation des véhicules. |
| `BOI-ANNX-000115-20141013.pdf` | BOFiP : méthode par composants (décomposition des immeubles). |
| `CIBS-L421-…` (4 fichiers, 2025 à 2027) | Code des impositions sur les biens et services, art. L421-106 à L421-136. |
| `INPI-tarifs-prestations-2026-07-02.pdf` | Tarifs INPI du 02.07.2026. |
| `nice-2027/` | Classification de Nice 2027 (OMPI) : un PDF par classe (45), lus par `scripts/maj-nice.py` et `scripts/maj-nice-liste.py`. |
| `INPI_Classification_Nice_2026_Fr.pdf`, `nice-2026/` | Classification de Nice 2026 : document complet et un PDF par classe (45). |

## 50. Pages de documentation publiées

| Page | Objet |
|---|---|
| [`aide.html`](aide.html) | Aide et questions fréquentes. |
| [`a-propos.html`](a-propos.html) | À propos. |
| [`manifeste.html`](manifeste.html) | Pourquoi le Fil d’Ariane existe. |
| [`securite.html`](securite.html) | Sécurité et confidentialité. |
| [`logiciels-compatibles.html`](logiciels-compatibles.html) | Écritures à coller dans ACDCompta ou Sage Génération Experts. |
| [`supervision-tenue-aide.html`](supervision-tenue-aide.html) | Fonctionnement de la Supervision de la tenue (outil retiré, remplacé par Minotaure). |
| [`documentation-client.html`](documentation-client.html) | Documentation de l'espace client. |
| [`guide-bnc.html`](guide-bnc.html) | Guide fiscal BNC 2026 (outil PRO). |
| [`reglement-pcg.html`](reglement-pcg.html), [`pcg.html`](pcg.html) | Règlement du PCG et plan de comptes. |
| [`veille.html`](veille.html) | Veille comptable et fiscale. |
| [`journal-routine.html`](journal-routine.html) | Journal de la routine (administrateurs). |
| [`ressources.html`](ressources.html) | Kit de communication : stickers et fonds d'écran. |
| [`cgu.html`](cgu.html), [`mentions-legales.html`](mentions-legales.html) | Conditions générales et mentions légales. |
