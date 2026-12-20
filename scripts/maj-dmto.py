#!/usr/bin/env python3
"""Met à jour le bloc « dmto » de donnees-mensuelles.js depuis le barème de la DGFiP.

Usage, depuis la racine du dépôt :

    python3 scripts/maj-dmto.py            # écrit le bloc dans donnees-mensuelles.js
    python3 scripts/maj-dmto.py --apercu   # montre les écarts, n'écrit rien

Source : la page « Droits d'enregistrement » d'impots.gouv.fr (espace Partenaire, Notaires)
publie chaque mois un PDF « dmto_AAAA-MM.pdf » : taux du droit départemental voté par chaque
département. Le script prend le plus récent, en extrait les taux (outil pdftotext, paquet
poppler-utils) et réécrit le bloc « dmto ». La colonne « Taux voté » de l'article 116 de la loi
de finances pour 2025 (jusqu'à 5 %, hors primo-accédants) prime sur celle de l'article 1594 D
du CGI quand elle est remplie : un marchand de biens n'est jamais primo-accédant.

Il ne publie rien : après une mise à jour, monter la version comme pour toute publication.
Le contrôle de la routine (scripts/routine/controle-outils.js) signale le bloc s'il n'a pas
été vérifié depuis plus de 40 jours.

Dépendances : Python 3 et pdftotext.
"""
import argparse
import datetime
import os
import re
import subprocess
import sys
import tempfile
import urllib.request

PAGE = "https://www.impots.gouv.fr/droits-denregistrement"
BASE = "https://www.impots.gouv.fr/sites/default/files/media/1_metier/3_partenaire/notaires/dmto/"
FICHIER = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "donnees-mensuelles.js")
ENTETE = "Mozilla/5.0 (compatible; mini-outils)"


def telecharge(url):
    req = urllib.request.Request(url, headers={"User-Agent": ENTETE})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def dernier_bareme():
    """Nom du PDF le plus récent cité par la page (dmto_AAAA-MM.pdf)."""
    page = telecharge(PAGE).decode("utf-8", "replace")
    noms = sorted(set(re.findall(r"dmto_(\d{4})-(\d{2})\.pdf", page)))
    if not noms:
        sys.exit("Aucun barème dmto_AAAA-MM.pdf trouvé sur " + PAGE)
    a, m = noms[-1]
    return "dmto_%s-%s.pdf" % (a, m), "%s-%s-01" % (a, m)


def taux_departements(pdf):
    """[(code, nom, taux en %)] lus sur la première partie du barème."""
    with tempfile.TemporaryDirectory() as d:
        chemin = os.path.join(d, "dmto.pdf")
        open(chemin, "wb").write(pdf)
        texte = subprocess.run(["pdftotext", "-layout", chemin, "-"], check=True, capture_output=True, text=True).stdout
    lignes, prec = [], ""
    debut = re.compile(r"^\s*((?:\d{2,3}|2[AB])(?:/\d{2})?)\s*(?:–\s*)?(\S.*?)?\s*$")
    for brut in texte.splitlines():
        taux = re.findall(r"(\d,\d{2}) %", brut)
        tete = re.match(r"^\s*((?:\d{2,3}|2[AB])(?:/\d{2})?)\s*(?:–\s*)?(.*?)(?:\s{2,}\d,\d{2} %.*)?$", brut)
        if tete and taux:
            # Ligne complète : code, nom, puis le ou les taux. Le premier taux est celui de la
            # loi de finances pour 2025 quand il est rempli, sinon celui de l'article 1594 D.
            lignes.append([tete.group(1), tete.group(2).strip(), float(taux[0].replace(",", "."))])
            prec = ""
        elif taux and prec:
            # Nom coupé : le code et le début du nom sont sur la ligne précédente.
            m = debut.match(prec)
            lignes.append([m.group(1), (m.group(2) or "").strip(), float(taux[0].replace(",", "."))])
            prec = "suite"
        elif prec == "suite" and brut.strip() and not taux:
            lignes[-1][1] += " " + brut.strip()   # fin du nom (« unique de Corse »)
            prec = ""
        else:
            prec = brut if debut.match(brut) and len(brut.strip()) > 3 else ""
        if lignes and lignes[-1][0] == "976":
            break
    return [tuple(l) for l in lignes]


def bloc(lignes, date_bareme, nom_pdf):
    aujourdhui = datetime.date.today().isoformat()
    sortie = [
        "  // Droits de mutation à titre onéreux : taux du droit départemental voté par chaque département",
        "  // (CGI, art. 1594 D ; loi de finances pour 2025, art. 116, jusqu'à 5 % du 1er avril 2025 au",
        "  // 31 mars 2028). Taux global = taux départemental × 1,0237 (frais d'assiette) + 1,20 % (taxe",
        "  // communale). Bloc écrit par scripts/maj-dmto.py : ne pas le modifier à la main.",
        "  // Chaque ligne : [code, département, taux départemental en %].",
        "  dmto: {",
        '    source: "%s%s",' % (BASE, nom_pdf),
        '    bareme: "%s",' % date_bareme,
        '    verifieLe: "%s",' % aujourdhui,
        "    lignes: [",
    ]
    sortie.append(",\n".join('      ["%s", "%s", %.2f]' % (c, n.replace('"', "'"), t) for c, n, t in lignes))
    sortie += ["    ]", "  }"]
    return "\n".join(sortie)


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--apercu", action="store_true", help="montre le bloc sans l'écrire")
    args = ap.parse_args()
    nom_pdf, date_bareme = dernier_bareme()
    lignes = taux_departements(telecharge(BASE + nom_pdf))
    if len(lignes) < 95:
        sys.exit("Lecture incomplète du barème %s : %d départements seulement. Rien n'est écrit." % (nom_pdf, len(lignes)))
    nouveau = bloc(lignes, date_bareme, nom_pdf)
    texte = open(FICHIER, encoding="utf-8").read()
    motif = re.compile(r"  // Droits de mutation à titre onéreux.*?\n  dmto: \{.*?\n  \}", re.S)
    if motif.search(texte):
        maj = motif.sub(lambda _: nouveau, texte)
    else:
        maj = re.sub(r"\n\s*\};\s*$", lambda _: ",\n\n" + nouveau + "\n\n};\n", texte.rstrip() + "\n")
    print("Barème %s : %d départements, %d à 5 %%." % (nom_pdf, len(lignes), sum(1 for l in lignes if l[2] >= 5)))
    if args.apercu:
        print(nouveau)
        return
    open(FICHIER, "w", encoding="utf-8").write(maj)
    print("donnees-mensuelles.js mis à jour.")


if __name__ == "__main__":
    main()
