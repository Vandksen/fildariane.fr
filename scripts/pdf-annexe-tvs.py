"""Fabrique pdf-bofip-tvs.js : les pages du BOFiP BOI-AIS-MOB-10-30-20-20250528 qui portent les
barèmes des taxes sur l'affectation des véhicules de tourisme, en image, jointes à la fin du
justificatif PDF de « Taxes véhicules de tourisme (ex-TVS) » :

- page 7 : choix du barème (§ 210 et 220), barèmes WLTP, NEDC et puissance administrative (§ 230)
  et exemple 1, tarifs WLTP de 2024 à 2027 ;
- page 8 : fin de l'exemple 1 (2027), exemple 2, abattement E85 (§ 240) ;
- page 10 : tarifs de la taxe polluants (§ 280) et exemple du véhicule de salarié (§ 290).

Même rendu que scripts/pdf-annexe-bofip.py (150 dpi, 16 couleurs).

    python3 scripts/pdf-annexe-tvs.py sources/BOI-AIS-MOB-10-30-20-20250528.pdf
"""
import importlib.util, json, os, sys

ici = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("annexe", os.path.join(ici, "pdf-annexe-bofip.py"))
annexe = importlib.util.module_from_spec(spec)
spec.loader.exec_module(annexe)

source = sys.argv[1] if len(sys.argv) > 1 else "sources/BOI-AIS-MOB-10-30-20-20250528.pdf"
PAGES = [
    (7, "barèmes CO2 WLTP, NEDC et puissance administrative (§ 210 à 230)"),
    (8, "exemples chiffrés et abattement E85 (§ 230 et 240)"),
    (10, "tarifs de la taxe polluants et véhicules des salariés (§ 280 et 290)"),
]
pages = []
for numero, objet in PAGES:
    donnees = dict({"titre": "BOFiP BOI-AIS-MOB-10-30-20-20250528, page " + str(numero) + " — " + objet}, **annexe.image_page(source, numero))
    pages.append(donnees)
    print(numero, donnees["largeur"], donnees["hauteur"], len(donnees["donnees"]), "caractères")

with open("pdf-bofip-tvs.js", "w", encoding="utf-8") as f:
    f.write("/* Mini-outils — pages du BOFiP BOI-AIS-MOB-10-30-20-20250528 (barèmes des taxes sur l'affectation\n"
            "   des véhicules de tourisme), en image, jointes au justificatif de « Taxes véhicules de tourisme ».\n"
            "   Fichier fabriqué par scripts/pdf-annexe-tvs.py : ne pas modifier à la main. */\n")
    f.write("window.MiniPdfAnnexes = window.MiniPdfAnnexes || {};\n")
    f.write("window.MiniPdfAnnexes.bofipTVS = " + json.dumps(pages, ensure_ascii=False) + ";\n")
