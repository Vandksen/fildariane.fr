#!/usr/bin/env python3
"""Prépare reglement-pcg-donnees.js (page « Règlement du PCG », reglement-pcg.html) depuis
le PDF du règlement ANC n° 2014-03 relatif au plan comptable général, version consolidée.

Usage, depuis la racine du dépôt :

    python3 scripts/maj-reglement-pcg.py sources/ANC-PCG-2026-01-01.pdf

Le PDF reste affiché tel quel dans la page (pdf.js) : ce fichier n'en garde que ce qui sert à
la navigation et à la recherche, sans rien télécharger :
  - sommaire : les signets du PDF (livres, titres, chapitres, sections, sous-sections), avec
    leur page et leur hauteur dans la page ;
  - pages : le texte de chaque page, pour la recherche plein texte et ses extraits ;
  - articles : la page où commence chaque article (« Art. 121-1 ») ;
  - comptes : les comptes du plan (Titre XI), numéro, libellé et page ;
  - fonctionnement : la page qui commente chaque compte (Titre XII, « 10 : Capital et réserves »).

Après une nouvelle version du règlement : déposer le PDF dans sources/, relancer ce script en
lui donnant le nouveau fichier, changer SOURCE dans reglement-pcg.html, puis augmenter VERSION
dans commun.js et commiter.

Dépendances : pypdf (pip install pypdf) et pdftotext (poppler-utils).
"""
import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

from pypdf import PdfReader

RACINE = Path(__file__).resolve().parent.parent
SORTIE = RACINE / "reglement-pcg-donnees.js"
# Pied de page de chaque page : « Version 1er janvier 2026   Page 10 sur 11 ».
PIED = re.compile(r"^\s*Version\s+1\s*er\s+janvier.*$|^\s*Page\s+\d+\s+sur\s+\d+\s*$", re.I | re.M)


def nettoie(t):
    t = unicodedata.normalize("NFC", t).replace(" ", " ").replace("’", "'")
    return re.sub(r"[ \t]+", " ", t).strip()


def main(pdf):
    lecteur = PdfReader(str(pdf))
    sommaire = []

    def parcourt(entrees, niveau):
        for e in entrees:
            if isinstance(e, list):
                parcourt(e, niveau + 1)
                continue
            titre = re.sub(r"\s+", " ", e.title).strip()
            page = lecteur.get_destination_page_number(e) + 1
            haut = getattr(e, "top", None)
            sommaire.append([niveau, titre, page, round(float(haut)) if haut is not None else None])
    parcourt(lecteur.outline, 0)

    brut = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True, check=True).stdout.decode("utf-8")
    pages_layout = brut.split("\f")[: len(lecteur.pages)]
    pages = []
    for t in pages_layout:
        t = PIED.sub("", t)
        lignes = [nettoie(l) for l in t.splitlines()]
        pages.append("\n".join(l for l in lignes if l))

    # Articles : « Art. 121-1 » en tête de ligne ; la première occurrence en tête de ligne est
    # celle de l'article lui-même (les renvois sont dans le corps du texte).
    articles = {}
    for i, t in enumerate(pages):
        for m in re.finditer(r"^Art\.\s*(\d{3,4}-\d+(?:-\d+)?)\b", t, re.M):
            articles.setdefault(m.group(1), i + 1)

    # Comptes du plan (Titre XI) et fonctionnement des comptes (Titre XII).
    debut_plan = next(p for n, t, p, h in sommaire if t.lower().startswith("titre xi ") or t.lower().startswith("titre xi –"))
    debut_fonct = next(p for n, t, p, h in sommaire if t.lower().startswith("titre xii"))
    comptes, vus = [], set()
    for p in range(debut_plan, debut_fonct):
        for l in pages_layout[p - 1].splitlines():
            for m in re.finditer(r"(?:^|\s{2,})(\d{2,6})\s{1,8}([A-ZÉÈÀÂÎÔÛÇ«(][^\n]*?)(?=\s{3,}\d{2,6}\s|$)", l):
                num, lib = m.group(1), nettoie(m.group(2))
                if num in vus or len(lib) < 3:
                    continue
                vus.add(num)
                comptes.append([num, lib, p])
    # « Art. 1214-40 / 40 : Fournisseurs et comptes rattachés » ; « 61/62 : … » vaut pour les deux.
    fonctionnement = {}
    for p in range(debut_fonct, len(pages) + 1):
        for m in re.finditer(r"^Art\.\s*\d+-[\d/]+\n(\d{2,4}(?:/\d{2,4})*) ?: ?(.+)$", pages[p - 1], re.M):
            for numero in m.group(1).split("/"):
                fonctionnement.setdefault(numero, [m.group(2).strip(), p])
    # Section du Titre XII de chaque classe (« … (Classe 3) »), pour un compte sans article propre.
    for n, t, p, h in sommaire:
        m = re.search(r"\(Classe (\d)\)", t)
        if p >= debut_fonct and m:
            fonctionnement.setdefault("classe" + m.group(1), [t, p])

    donnees = {"pages": pages, "sommaire": sommaire, "articles": articles, "comptes": comptes, "fonctionnement": fonctionnement}
    entete = ("/* Mini-outils — règlement ANC n° 2014-03 relatif au plan comptable général (reglement-pcg.html) :\n"
              "   sommaire, texte des pages, articles et comptes, pour la navigation et la recherche.\n"
              "   Fichier généré par scripts/maj-reglement-pcg.py depuis " + pdf.name + " : ne pas le modifier à la main. */\n")
    SORTIE.write_text(entete + "window.REGLEMENT_PCG = " + json.dumps(donnees, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(f"{SORTIE.name} : {len(pages)} pages, {len(sommaire)} entrées de sommaire, {len(articles)} articles, "
          f"{len(comptes)} comptes, {len(fonctionnement)} comptes commentés, {SORTIE.stat().st_size // 1024} Ko")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))
