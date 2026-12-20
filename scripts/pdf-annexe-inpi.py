"""Fabrique pdf-tarifs-inpi.js : les 5 pages du tableau des tarifs des prestations de l'INPI
applicables au 2 juillet 2026, en image, jointes à la fin du justificatif PDF de « Taxes de dépôt
de marque ».

Même rendu que scripts/pdf-annexe-bofip.py (150 dpi, 16 couleurs). Quand l'INPI publie un nouveau
tableau : le déposer dans sources/, puis relancer ce script avec son chemin et sa date.

    python3 scripts/pdf-annexe-inpi.py sources/INPI-tarifs-prestations-2026-07-02.pdf "2 juillet 2026"
"""
import importlib.util, json, os, subprocess, sys

ici = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("annexe", os.path.join(ici, "pdf-annexe-bofip.py"))
annexe = importlib.util.module_from_spec(spec)
spec.loader.exec_module(annexe)

source = sys.argv[1] if len(sys.argv) > 1 else "sources/INPI-tarifs-prestations-2026-07-02.pdf"
date = sys.argv[2] if len(sys.argv) > 2 else "2 juillet 2026"
infos = subprocess.run(["pdfinfo", source], capture_output=True, text=True, check=True).stdout
nb = int([l for l in infos.splitlines() if l.startswith("Pages:")][0].split()[1])
pages = []
for numero in range(1, nb + 1):
    donnees = dict({"titre": "tarifs des prestations de l'INPI au " + date + ", page " + str(numero) + "/" + str(nb)}, **annexe.image_page(source, numero))
    pages.append(donnees)
    print(numero, donnees["largeur"], donnees["hauteur"], len(donnees["donnees"]), "caractères")

with open("pdf-tarifs-inpi.js", "w", encoding="utf-8") as f:
    f.write("/* Mini-outils — tableau des tarifs des prestations de l'INPI (applicables au " + date + "), en image,\n"
            "   joint à la fin du justificatif de « Taxes de dépôt de marque ».\n"
            "   Fichier fabriqué par scripts/pdf-annexe-inpi.py : ne pas modifier à la main. */\n")
    f.write("window.MiniPdfAnnexes = window.MiniPdfAnnexes || {};\n")
    f.write("window.MiniPdfAnnexes.tarifsInpi = " + json.dumps(pages, ensure_ascii=False) + ";\n")
