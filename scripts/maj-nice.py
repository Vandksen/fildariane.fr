#!/usr/bin/env python3
"""Génère nice-donnees.js (page « Taxes de dépôt de marque ») : intitulés des 45 classes de Nice
et notes explicatives, en français.

Usage, depuis la racine du dépôt :

    python3 scripts/maj-nice.py                 # lit sources/nice-AAAA/ (voir maj-nice-liste.py)

Source : les 45 PDF de l'OMPI téléchargés par scripts/maj-nice-liste.py --telecharge, un par classe :
chacun porte l'intitulé et la note explicative, puis la liste alphabétique. L'INPI publie la même liste
plus tard dans l'hiver. À chaque nouvelle version (1er janvier) : changer ANNEE ici et dans
maj-nice-liste.py, relancer les deux scripts, puis augmenter VERSION dans commun.js.

Nécessite pdftotext (paquet poppler-utils). Aucune autre dépendance.
"""
import json
import re
import subprocess
import sys

ANNEE = sys.argv[1] if len(sys.argv) > 1 else "2027"
DOSSIER = "sources/nice-" + ANNEE
SORTIE = sys.argv[2] if len(sys.argv) > 2 else "nice-donnees.js"


def texte_pdf(chemin):
    return subprocess.run(["pdftotext", "-layout", chemin, "-"], check=True, capture_output=True, text=True).stdout


def nettoie(lignes):
    """Retire les en-têtes et pieds de page."""
    garde = []
    for l in lignes:
        s = l.strip()
        if s.startswith("CLASSIFICATION DE NICE") or s.startswith("Liste des classes avec notes") or re.fullmatch(r"(Classe \d+ - )?Page \d+", s):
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


def texte_classes():
    """Les 45 PDF à la suite, chacun arrêté avant sa liste alphabétique (« N° de base »)."""
    return "\n".join(re.split(r"(?m)^ *N° de base", texte_pdf("%s/classe-%02d.pdf" % (DOSSIER, n)))[0] for n in range(1, 46))


def main():
    donnees = classes(texte_classes())
    if [c["numero"] for c in donnees] != list(range(1, 46)):
        sys.exit("Lecture incomplète : classes trouvées " + str([c["numero"] for c in donnees]))
    entete = ("// Classification de Nice, 13e édition, version " + ANNEE + " : intitulés des 45 classes et notes explicatives.\n"
              "// Généré par scripts/maj-nice.py depuis les PDF de l'OMPI (" + DOSSIER + "/) : ne pas modifier à la main.\n")
    corps = json.dumps({"edition": "NCL (13-" + ANNEE + ")",
                        "source": "https://nclpub.wipo.int/enfr/?lang=fr&dateInForce=" + ANNEE + "0101",
                        "classes": donnees}, ensure_ascii=False, indent=1)
    with open(SORTIE, "w", encoding="utf-8") as f:
        f.write(entete + "(function (r) {\n  var d = " + corps + ";\n"
                "  if (typeof module !== \"undefined\" && module.exports) module.exports = d; else r.NICE = d;\n"
                "})(typeof window !== \"undefined\" ? window : this);\n")
    print(SORTIE + " : %d classes, %d éléments inclus, %d exclusions" % (
        len(donnees), sum(len(c["comprend"]) for c in donnees), sum(len(c["exclus"]) for c in donnees)))


if __name__ == "__main__":
    main()
