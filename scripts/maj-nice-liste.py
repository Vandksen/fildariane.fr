#!/usr/bin/env python3
"""Génère nice-liste.js (page « Taxes de dépôt de marque ») : la liste alphabétique complète des
produits et services de la classification de Nice, en français, avec leur numéro de base.

Usage, depuis la racine du dépôt :

    python3 scripts/maj-nice-liste.py --telecharge    # télécharge les 45 PDF de l'OMPI dans sources/nice-2026/
    python3 scripts/maj-nice-liste.py                 # lit sources/nice-2026/ et écrit nice-liste.js

Source : NCLPub de l'OMPI, « Classification de Nice - 13e édition, version 2026 », un PDF par classe :
https://nclpub.wipo.int/enfr/pdf-download.pdf?lang=fr&tab=&viewMode=flat&dateInForce=20260101&classNumber=N
À chaque nouvelle version (1er janvier) : changer EDITION et DATE ci-dessous, retélécharger, relancer,
puis augmenter VERSION dans commun.js.

Nécessite pdftotext (paquet poppler-utils). Aucune autre dépendance.
"""
import json
import os
import re
import subprocess
import sys
import time
import urllib.request

EDITION = "NCL (13-2026)"
DATE = "20260101"
DOSSIER = "sources/nice-2026"
URL = "https://nclpub.wipo.int/enfr/pdf-download.pdf?lang=fr&tab=&viewMode=flat&dateInForce=" + DATE + "&classNumber=%d"


def telecharge():
    os.makedirs(DOSSIER, exist_ok=True)
    for n in range(1, 46):
        requete = urllib.request.Request(URL % n, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(requete, timeout=60) as r, open(os.path.join(DOSSIER, "classe-%02d.pdf" % n), "wb") as f:
            f.write(r.read())
        time.sleep(1)


def indications(chemin, classe):
    """Lignes du tableau « N° de base / Indication » d'un PDF de classe, en lecture dans l'ordre du texte :
    le numéro de base sur une ligne, puis l'indication, parfois sur plusieurs lignes."""
    texte = subprocess.run(["pdftotext", chemin, "-"], check=True, capture_output=True, text=True).stdout
    lignes = texte.splitlines()
    debut = next(i for i, l in enumerate(lignes) if l.strip() == "N° de base")
    resultat, base, morceaux = [], None, []
    for l in lignes[debut + 1:]:
        s = l.strip()
        if not s or s == "Indication" or s.startswith("CLASSIFICATION DE NICE") or re.fullmatch(r"Classe \d+ - Page \d+", s):
            continue
        if re.fullmatch(r"\d{6}", s):
            if base:
                resultat.append((base, " ".join(morceaux)))
            base, morceaux = s, []
        elif base:
            morceaux.append(s)
    if base:
        resultat.append((base, " ".join(morceaux)))
    for b, t in resultat:
        if int(b) // 10000 != classe or not t:
            sys.exit("Ligne inattendue en classe %d : %s %r" % (classe, b, t))
    return resultat


def main():
    if "--telecharge" in sys.argv:
        telecharge()
    toutes = []
    for n in range(1, 46):
        for base, texte in indications(os.path.join(DOSSIER, "classe-%02d.pdf" % n), n):
            toutes.append(base + "|" + re.sub(r"\s+", " ", texte).strip())
    entete = ("// Classification de Nice, " + EDITION + " : liste alphabétique des produits et services, en français.\n"
              "// Une ligne par indication : « numéro de base|indication » ; la classe est le numéro de base divisé par 10 000.\n"
              "// Généré par scripts/maj-nice-liste.py depuis les PDF de l'OMPI (" + DOSSIER + "/) : ne pas modifier à la main.\n")
    corps = json.dumps({"edition": EDITION, "source": "https://nclpub.wipo.int/enfr/?lang=fr&dateInForce=" + DATE,
                        "indications": toutes}, ensure_ascii=False, separators=(",", ":"))
    with open("nice-liste.js", "w", encoding="utf-8") as f:
        f.write(entete + "(function (r) {\n  var d = " + corps.replace('","', '",\n"') + ";\n"
                "  if (typeof module !== \"undefined\" && module.exports) module.exports = d; else r.NICE_LISTE = d;\n"
                "})(typeof window !== \"undefined\" ? window : this);\n")
    print("nice-liste.js : %d indications" % len(toutes))


if __name__ == "__main__":
    main()
