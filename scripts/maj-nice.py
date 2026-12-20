#!/usr/bin/env python3
"""Génère nice-donnees.js (page « Taxes de dépôt de marque ») depuis la liste des classes de
Nice publiée par l'INPI : intitulés des 45 classes et notes explicatives.

Usage, depuis la racine du dépôt :

    python3 scripts/maj-nice.py sources/INPI_Classification_Nice_2026_Fr.pdf

Source : https://www.inpi.fr/sites/default/files/2025-12/INPI_Classification_Nice_2026_Fr.pdf
(« Classification de Nice - 13e édition, version 2026 - Liste des classes avec notes explicatives »).
À chaque nouvelle version de la classification (1er janvier) : télécharger le nouveau PDF dans
sources/, relancer le script, puis augmenter VERSION dans commun.js.

Nécessite pdftotext (paquet poppler-utils). Aucune autre dépendance.
"""
import json
import re
import subprocess
import sys


def texte_pdf(chemin):
    return subprocess.run(["pdftotext", "-layout", chemin, "-"], check=True, capture_output=True, text=True).stdout


def nettoie(lignes):
    """Retire les en-têtes et pieds de page."""
    garde = []
    for l in lignes:
        s = l.strip()
        if s.startswith("CLASSIFICATION DE NICE") or s.startswith("Liste des classes avec notes") or re.fullmatch(r"Page \d+", s):
            continue
        garde.append(l.rstrip())
    return garde


def joint(lignes):
    return re.sub(r"\s+", " ", " ".join(l.strip() for l in lignes)).strip()


def puces(lignes):
    """Lignes d'une liste à puces « - … » -> éléments, en recollant les suites de ligne."""
    elements, courant = [], None
    for l in lignes:
        s = l.strip()
        if not s:
            continue
        if s.startswith("- "):
            if courant is not None:
                elements.append(courant)
            courant = s[2:]
        elif courant is not None:
            courant += " " + s
    if courant is not None:
        elements.append(courant)
    return [re.sub(r"\s+", " ", e).rstrip(";.").strip() for e in elements]


def renvois(element):
    """« … (cl. 5) », « (cl. 16, 20) » -> [5] ou [16, 20]."""
    numeros = []
    for groupe in re.findall(r"\(cl\. ([\d ,et]+)\)", element):
        numeros += [int(n) for n in re.findall(r"\d+", groupe)]
    return sorted(set(numeros))


def segments(element):
    """Une exclusion peut renvoyer à plusieurs classes : « les résines naturelles (cl. 2), les résines
    artificielles mi-ouvrées (cl. 17) » -> un segment par renvoi, chacun avec sa ou ses classes."""
    morceaux, debut = [], 0
    for m in re.finditer(r"\(cl\. ([\d ,et]+)\)", element):
        texte = element[debut:m.start()].strip(" ,;:")
        texte = re.sub(r"^(et|ou|ainsi que)\s+", "", texte)
        morceaux.append({"texte": texte, "classes": renvois(m.group(0))})
        debut = m.end()
    if not morceaux:
        morceaux.append({"texte": element, "classes": []})
    return morceaux


def classes(texte):
    lignes = nettoie(texte.splitlines())
    blocs, courant = {}, None
    for l in lignes:
        m = re.fullmatch(r"Classe (\d+)", l.strip())
        if m:
            courant = int(m.group(1))
            blocs[courant] = []
        elif courant is not None:
            blocs[courant].append(l)
    resultat = []
    for numero in sorted(blocs):
        b = blocs[numero]
        i_note = next(i for i, l in enumerate(b) if l.strip() == "Note explicative")
        intitule = joint(b[:i_note])
        note = b[i_note + 1:]
        i_comp = next((i for i, l in enumerate(note) if l.strip().startswith("Cette classe comprend notamment")), None)
        i_excl = next((i for i, l in enumerate(note) if l.strip().startswith("Cette classe ne comprend pas notamment")), None)
        fin_essentiel = min(x for x in (i_comp, i_excl, len(note)) if x is not None)
        essentiel = joint(note[:fin_essentiel])
        comprend = puces(note[i_comp + 1:i_excl if i_excl is not None else len(note)]) if i_comp is not None else []
        exclus = [x for e in (puces(note[i_excl + 1:]) if i_excl is not None else []) for x in segments(e)]
        resultat.append({"numero": numero, "intitule": intitule, "essentiel": essentiel, "comprend": comprend, "exclus": exclus})
    return resultat


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    donnees = classes(texte_pdf(sys.argv[1]))
    if [c["numero"] for c in donnees] != list(range(1, 46)):
        sys.exit("Lecture incomplète : classes trouvées " + str([c["numero"] for c in donnees]))
    entete = ("// Classification de Nice, 13e édition, version 2026 : intitulés des 45 classes et notes explicatives.\n"
              "// Généré par scripts/maj-nice.py depuis sources/INPI_Classification_Nice_2026_Fr.pdf : ne pas modifier à la main.\n")
    corps = json.dumps({"edition": "NCL (13-2026)",
                        "source": "https://www.inpi.fr/sites/default/files/2025-12/INPI_Classification_Nice_2026_Fr.pdf",
                        "classes": donnees}, ensure_ascii=False, indent=1)
    with open("nice-donnees.js", "w", encoding="utf-8") as f:
        f.write(entete + "(function (r) {\n  var d = " + corps + ";\n"
                "  if (typeof module !== \"undefined\" && module.exports) module.exports = d; else r.NICE = d;\n"
                "})(typeof window !== \"undefined\" ? window : this);\n")
    print("nice-donnees.js : %d classes, %d éléments inclus, %d exclusions" % (
        len(donnees), sum(len(c["comprend"]) for c in donnees), sum(len(c["exclus"]) for c in donnees)))


if __name__ == "__main__":
    main()
