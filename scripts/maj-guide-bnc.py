#!/usr/bin/env python3
"""Prépare les fichiers de la page « Guide fiscal BNC » (guide-bnc.html, outil PRO) depuis le PDF
du guide fiscal BNC (déclaration 2035), édition 2026 pour les revenus 2025.

Usage, depuis la racine du dépôt :

    python3 scripts/maj-guide-bnc.py "chemin/Guide fiscal BNC 2026 pour 2025.pdf"

Le guide est un document protégé (© JCM Editions, diffusé par les ex-OGA) : il n'est PAS publié
avec le site. Le script écrit deux fichiers dans prive/, dossier exclu de git :
  - prive/guide-bnc/guide-bnc-2026.pdf : copie du PDF, affiché tel quel dans la page (pdf.js) ;
  - prive/guide-bnc/guide-bnc-donnees.json : ce qui sert à la navigation et à la recherche :
      pages       : le texte de chaque page, pour la recherche plein texte et ses extraits ;
      numeros     : le numéro imprimé de chaque page du PDF (null pour la couverture) ;
      sommaire    : le sommaire imprimé du guide, [niveau, titre, page du PDF, hauteur depuis le haut] ;
      paragraphes : la page et la hauteur de chaque paragraphe numéroté (« n° 396 ») ;
      index       : la table alphabétique, [entrée, sous-entrée, renvois imprimés, [numéros]].

En ligne, la page lit ces deux fichiers dans le stockage privé Supabase (seau « guides », dossier
« guide-bnc/ ») : seuls les comptes qui ont l'accès « guide-bnc » peuvent les télécharger
(scripts/supabase.sql). Après une nouvelle édition : relancer ce script, puis déposer les deux
fichiers de prive/guide-bnc/ dans le seau « guides », dossier « guide-bnc », en remplaçant les
anciens (Supabase > Storage). Changer ensuite FICHIER_PDF dans guide-bnc.html si le nom change.

Dépendances : PyMuPDF (pip install pymupdf) et pdftotext (poppler-utils).
"""
import json
import re
import shutil
import subprocess
import sys
import unicodedata
from pathlib import Path

import fitz  # PyMuPDF

RACINE = Path(__file__).resolve().parent.parent
DOSSIER = RACINE / "prive" / "guide-bnc"
PDF_SORTIE = DOSSIER / "guide-bnc-2026.pdf"
DONNEES = DOSSIER / "guide-bnc-donnees.json"

# Ligne technique de la mise en page (hors de la zone imprimée, mais lue par pdftotext) :
# « P1a57-2026.qxp_P1a44 10/02/2026 13:17 Page 19 ».
REPERE = re.compile(r"^.*\.qxp.*\d{2}/\d{2}/\d{4} \d{2}:\d{2} Page \d+\s*$", re.M)
# Pied de page : « GUIDE FISCAL 2035 - 2026 | 19 » ou « 18 | GUIDE FISCAL 2035 - 2026 ».
PIED = re.compile(r"^\s*(?:\d+\s*\|\s*)?GUIDE FISCAL 2035 - 2026\s*(?:\|\s*\d+)?\s*$", re.M)


def nettoie(t):
    t = unicodedata.normalize("NFC", t).replace(" ", " ").replace("’", "'")
    return re.sub(r"[ \t]+", " ", t).strip()


def texte_pages(pdf, nb):
    brut = subprocess.run(["pdftotext", "-cropbox", str(pdf), "-"], capture_output=True, check=True).stdout.decode("utf-8")
    pages = []
    for t in brut.split("\f")[:nb]:
        t = PIED.sub("", REPERE.sub("", t))
        lignes = [nettoie(l) for l in t.splitlines()]
        pages.append("\n".join(l for l in lignes if l))
    return pages


def numeros_pages(doc):
    """Numéro imprimé de chaque page, lu dans le pied de page ; null s'il n'y en a pas."""
    r = []
    for page in doc:
        m = re.search(r"(?:^|\n)\s*(?:(\d+)\s*\|\s*GUIDE FISCAL|GUIDE FISCAL 2035 - 2026\s*\|\s*(\d+))", page.get_text())
        r.append(int(m.group(1) or m.group(2)) if m else None)
    # Pages sans pied (titres pleine page) : déduites des voisines.
    for i, n in enumerate(r):
        if n is None and 0 < i < len(r) - 1:
            avant = next((r[k] + (i - k) for k in range(i - 1, -1, -1) if r[k] is not None), None)
            apres = next((r[k] - (k - i) for k in range(i + 1, len(r)) if r[k] is not None), None)
            if avant is not None and avant == apres:
                r[i] = avant
    return r


def sommaire(pdf, doc, numeros):
    """Sommaire imprimé (page 2 du PDF), lu en mise en page : le titre et ses pages sur la même ligne."""
    texte = subprocess.run(["pdftotext", "-layout", "-cropbox", "-f", "2", "-l", "2", str(pdf), "-"],
                           capture_output=True, check=True).stdout.decode("utf-8")
    vers_pdf = {n: i + 1 for i, n in enumerate(numeros) if n is not None}
    entrees, orphelins = [], []
    for ligne in texte.splitlines():
        brut = ligne.rstrip()
        # Lettres verticales « ANNEXES » posées dans la marge du sommaire.
        brut = re.sub(r"^\s{0,20}[A-Z]\s{3,}(?=[•\-.])", "", brut)
        l = brut.strip()
        if not l or l in ("Sommaire", "page(s)") or l.startswith("Les changements") or ".qxp" in l:
            continue
        if re.fullmatch(r"\d+", l):
            orphelins.append(int(l))
            continue
        m = re.match(r"^(.*?)[\s.]*?(?:\s\.)+\s*(\d[\d\s\-àet&]*)?$", l)
        titre, pages = (m.group(1), m.group(2)) if m else (l, None)
        titre = nettoie(titre).rstrip(" .:")
        niveau = 0
        if titre.startswith("- "):
            niveau, titre = 1, titre[2:]
        elif titre.startswith(". "):
            niveau, titre = 2, titre[2:]
        elif titre.startswith("• "):
            niveau, titre = 1, titre[2:]
        if titre.isupper():
            titre = titre.capitalize().replace("Alphabetique", "alphabétique").replace("alphabetique", "alphabétique")
        titre = titre[:1].upper() + titre[1:]
        page = int(re.match(r"\d+", pages).group()) if pages else None
        entrees.append({"niveau": niveau, "titre": titre, "page": page, "annexe": l.startswith("•")})
    # Annexes sans numéro sur leur ligne : leurs pages sont imprimées à part, dans l'ordre.
    for e in entrees:
        if e["page"] is None and e["annexe"] and orphelins:
            e["page"] = orphelins.pop(0)
    # Groupe « Annexes » au-dessus des puces ; « Sociétés » prend la page de sa première ligne.
    res, annexes_vues = [], False
    for i, e in enumerate(entrees):
        if e["annexe"] and not annexes_vues:
            annexes_vues = True
            res.append({"niveau": 0, "titre": "Annexes", "page": e["page"]})
        if e["page"] is None and i + 1 < len(entrees):
            e["page"] = entrees[i + 1]["page"]
        res.append(e)
    # Pages du PDF hors sommaire imprimé : sommaire et abréviations.
    sortie = [[0, "Sommaire", 2, None]]
    for e in res:
        p = vers_pdf.get(e["page"])
        if p is None:
            continue
        sortie.append([e["niveau"], e["titre"], p, hauteur(doc[p - 1], e["titre"])])
    sortie.append([0, "Abréviations", len(doc) - 1, None])
    # Les titres d'une même page suivent l'ordre du sommaire : une hauteur qui remonterait est oubliée.
    for k in range(1, len(sortie)):
        a, b = sortie[k - 1], sortie[k]
        if b[2] == a[2] and b[3] is not None and a[3] is not None and b[3] < a[3]:
            b[3] = None
    return sortie


def replie(t):
    t = unicodedata.normalize("NFD", t.replace("’", "'").lower())
    return re.sub(r"\s+", " ", "".join(c for c in t if unicodedata.category(c) != "Mn")).strip()


def hauteur(page, titre):
    """Hauteur (points depuis le haut de la page) du titre sur sa page, ou None s'il n'est pas trouvé.
    Seules les lignes de titre (corps 10,5 et plus) comptent : une simple mention dans le texte
    n'est pas le titre. Titre et ligne se comparent sur leurs premiers mots, sans accents."""
    titres = []
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            s = l["spans"][0]
            texte = replie("".join(x["text"] for x in l["spans"]))
            if s["size"] >= 10.5 and re.search(r"[a-z]{3}", texte):
                titres.append((l["bbox"][1], texte))
    titres.sort()
    mots = replie(re.sub(r"\(.*?\)", "", titre)).split()
    for cle in (" ".join(mots[:3]), " ".join(mots[:2]), mots[0] if mots and len(mots[0]) >= 6 else None):
        if not cle:
            continue
        for y, texte in titres:
            if cle in texte:
                return round(y)
    return None


def paragraphes(doc):
    """Numéros de paragraphe : chiffres gras (CorporateA-Demi, corps 9 à 10,5) en tête de colonne."""
    cand = []
    for i, page in enumerate(doc):
        for b in page.get_text("dict")["blocks"]:
            for l in b.get("lines", []):
                s = l["spans"][0]
                m = re.match(r"^\s*(\d{1,3})(?:\s|$)", s["text"])
                if not m or "CorporateA-Demi" not in s["font"] or not 8.8 <= s["size"] <= 10.6:
                    continue
                x, y = s["bbox"][0], s["bbox"][1]
                if not (x < 62 or 285 < x < 325) or y > 800:
                    continue
                cand.append((int(m.group(1)), i + 1, round(y)))
    # Les numéros vont croissant au fil des pages : on garde la plus longue suite de numéros dont
    # les pages ne reculent jamais, ce qui écarte les chiffres gras des tableaux et des exemples.
    # (L'ordre des colonnes ne suffit pas : un titre pleine largeur relance deux colonnes plus bas.)
    import bisect
    cand.sort()
    vus, uniques = set(), []
    for c in cand:
        if c[0] not in vus:
            vus.add(c[0]); uniques.append(c)
    fins, idx, prec = [], [], [-1] * len(uniques)
    for k, c in enumerate(uniques):
        j = bisect.bisect_right(fins, c[1])
        if j == len(fins):
            fins.append(c[1]); idx.append(k)
        else:
            fins[j] = c[1]; idx[j] = k
        prec[k] = idx[j - 1] if j else -1
    garde, k = [], idx[-1] if idx else -1
    while k != -1:
        garde.append(uniques[k]); k = prec[k]
    return {str(c[0]): [c[1], c[2]] for c in reversed(garde)}


def index_alpha(doc, debut):
    """Table alphabétique (deux colonnes par page) : entrée, sous-entrée, renvois."""
    lignes = []
    for i in range(debut - 1, len(doc)):
        page = doc[i]
        if "TABLE ALPHABETIQUE" not in page.get_text() and i > debut - 1 and not lignes:
            break
        rangs = []
        for b in page.get_text("dict")["blocks"]:
            for l in b.get("lines", []):
                t = nettoie("".join(s["text"] for s in l["spans"]))
                if t:
                    rangs.append((0 if l["bbox"][0] < 290 else 1, l["bbox"][1], t))
        rangs.sort()
        lignes += [r[2] for r in rangs]
        if i + 1 < len(doc) and not re.search(r"\.{8,}", doc[i + 1].get_text()):
            break
    res, tete = [], ""
    for t in lignes:
        if t.startswith(("TABLE ALPHABETIQUE", "Les numéros renvoient")) or re.fullmatch(r"[A-Z] _+", t) or "GUIDE FISCAL" in t:
            continue
        m = re.match(r"^(.*?)\s*\.[\s.]{3,}\s*(.+)$", t)
        if not m:
            tete = t.rstrip(" :")
            continue
        libelle, renvois = m.group(1).strip(" ."), m.group(2).strip()
        nums = [int(n) for n in re.findall(r"(?<!\d)(\d{1,4})(?!\d)", renvois.replace("O", "0"))]
        if libelle.startswith("- "):
            res.append([tete, libelle[2:], renvois, nums])
        else:
            tete = libelle
            res.append([libelle, "", renvois, nums])
    return res


def main(pdf):
    doc = fitz.open(str(pdf))
    numeros = numeros_pages(doc)
    pages = texte_pages(pdf, len(doc))
    som = sommaire(pdf, doc, numeros)
    paras = paragraphes(doc)
    debut_index = next(p for n, t, p, h in som if t.upper().startswith("TABLE ALPHAB"))
    index = index_alpha(doc, debut_index)
    # Renvois à quatre chiffres : le dernier est un alinéa collé au numéro (« 2655 » pour 265, 5°).
    # Renvois vers des numéros absents du guide (coquilles de l'édition) : écartés.
    for e in index:
        nums = [int(str(n)[:3]) if n > 999 and str(n)[:3] in paras else n for n in e[3]]
        e[3] = [n for i, n in enumerate(nums) if str(n) in paras and n not in nums[:i]]
    DOSSIER.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(pdf, PDF_SORTIE)
    donnees = {"source": pdf.name, "pages": pages, "numeros": numeros, "sommaire": som, "paragraphes": paras, "index": index}
    DONNEES.write_text(json.dumps(donnees, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{DONNEES.relative_to(RACINE)} : {len(pages)} pages, {len(som)} entrées de sommaire, "
          f"{len(paras)} paragraphes, {len(index)} entrées d'index, {DONNEES.stat().st_size // 1024} Ko")
    print(f"{PDF_SORTIE.relative_to(RACINE)} : {PDF_SORTIE.stat().st_size // 1024} Ko")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))
