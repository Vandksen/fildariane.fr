# Image « Le document lu » d'un GIF : extraits du PDF lu par l'outil, recadrés et masqués,
# posés sur une page 1280 x 653 aux couleurs du site.
#
# Usage : python3 cadre-document.py cadre.json [dossier des images]
# cadre.json : {
#   "pdf": "chemin du PDF", "dpi": 110, "sortie": "dossier (relatif au JSON)",
#   "titre": "Le document lu : …", "sous_titre": "…",
#   "extraits": [ { "page": 1, "legende": "Page 1 : …",
#                   "morceaux": [[x0, y0, x1, y1], …],   zones gardées, empilées de haut en bas
#                   "masques": [[x0, y0, x1, y1], …] } ]  zones peintes en blanc (noms, comptes…)
# }
# Coordonnées en pixels de la page rendue au dpi choisi : rendre d'abord la page
# (pdftoppm -r 110 -png doc.pdf p) et la regarder pour les relever.
import json, os, subprocess, sys
from PIL import Image, ImageDraw

conf_path = os.path.abspath(sys.argv[1])
base = os.path.dirname(conf_path)
c = json.load(open(conf_path, encoding="utf-8"))
sortie = os.path.abspath(sys.argv[2]) if len(sys.argv) > 2 else os.path.join(base, c.get("sortie", "images"))
os.makedirs(sortie, exist_ok=True)
dpi = str(c.get("dpi", 110))
pdf = os.path.join(base, c["pdf"]) if not os.path.isabs(c["pdf"]) else c["pdf"]
subprocess.run(["pdftoppm", "-r", dpi, "-png", pdf, os.path.join(sortie, "page")], check=True)
pages = sorted(f for f in os.listdir(sortie) if f.startswith("page-") and f.endswith(".png"))

cases = []
for k, e in enumerate(c["extraits"]):
    im = Image.open(os.path.join(sortie, pages[e["page"] - 1])).convert("RGB")
    d = ImageDraw.Draw(im)
    for m in e.get("masques", []):
        d.rectangle(tuple(m), fill="white")
    morceaux = [im.crop(tuple(z)) for z in e["morceaux"]]
    largeur = max(x.width for x in morceaux)
    out = Image.new("RGB", (largeur, sum(x.height for x in morceaux)), "white")
    y = 0
    for x in morceaux:
        out.paste(x, (0, y)); y += x.height
    nom = "extrait%d.png" % (k + 1)
    out.save(os.path.join(sortie, nom))
    cases.append('<div class="page"><img src="%s"><span>%s</span></div>' % (nom, e.get("legende", "")))

police = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", "polices", "inter-tight-latin.woff2"))
html = """<!DOCTYPE html><html><head><meta charset="utf-8"><style>
@font-face{font-family:IT;src:url(%s)}
body{margin:0;width:1280px;height:653px;background:#F3EFE6;font-family:IT,sans-serif;color:#1B2450;overflow:hidden}
h2{margin:0;padding:26px 40px 6px;font-size:32px;color:#1136DB}
p.s{margin:0 40px 18px;font-size:20px;color:#4a5275}
.pages{display:flex;gap:26px;padding:0 40px;align-items:flex-start}
.page{background:#fff;box-shadow:0 10px 30px rgba(17,26,58,.18);border-radius:4px;padding:8px;flex:1}
.page img{width:100%%;display:block}
.page span{display:block;font-size:17px;color:#4a5275;padding:6px 4px 2px}
</style></head><body>
<h2>%s</h2><p class="s">%s</p>
<div class="pages">%s</div></body></html>""" % (police, c["titre"], c.get("sous_titre", ""), "".join(cases))
open(os.path.join(sortie, "cadre.html"), "w", encoding="utf-8").write(html)
print("Cadre prêt : " + os.path.join(sortie, "cadre.html"))
