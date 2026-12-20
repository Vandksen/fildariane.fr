"""Fabrique pdf-bofip.js : la page du BOFiP BOI-ANNX-000115-20141013 (méthode par composants),
en image, jointe à la fin du justificatif PDF de « Décomposition d'un immeuble ».

La page est rendue à 150 dpi (pdftoppm, poppler-utils), ramenée à 16 couleurs (Pillow), puis
ses données PNG compressées sont reprises telles quelles : le PDF sait les lire avec le filtre
FlateDecode et le prédicteur PNG, sans les décompresser ici.

    python3 scripts/pdf-annexe-bofip.py sources/BOI-ANNX-000115-20141013.pdf
"""
import base64, io, json, struct, subprocess, sys, tempfile, os
from PIL import Image

def image_page(source, page=None):
    """Page `page` (1 pour la première ; toute la page unique si None) de `source`, en image PNG
    indexée : dictionnaire prêt pour MiniPdf (largeur, hauteur, bits, couleurs, palette, donnees)."""
    with tempfile.TemporaryDirectory() as dossier:
        choix = ["-f", str(page), "-l", str(page)] if page else []
        subprocess.run(["pdftoppm", "-r", "150", "-png", "-singlefile"] + choix + [source, os.path.join(dossier, "page")], check=True)
        image = Image.open(os.path.join(dossier, "page.png")).convert("RGB")
    indexee = image.quantize(colors=16, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    tampon = io.BytesIO()
    indexee.save(tampon, format="PNG", optimize=True, bits=4)
    png = tampon.getvalue()

    # Morceaux du PNG : en-tête (IHDR), palette (PLTE), données (IDAT, mises bout à bout).
    i, idat, palette, entete = 8, b"", b"", None
    while i < len(png):
        longueur, nom = struct.unpack(">I4s", png[i:i + 8])
        morceau = png[i + 8:i + 8 + longueur]
        if nom == b"IHDR": entete = struct.unpack(">IIBBBBB", morceau)
        elif nom == b"PLTE": palette = morceau
        elif nom == b"IDAT": idat += morceau
        i += 12 + longueur
    largeur, hauteur, bits, type_couleur, _, _, entrelace = entete
    assert type_couleur == 3 and entrelace == 0, "PNG indexé, non entrelacé attendu"
    return {"largeur": largeur, "hauteur": hauteur, "bits": bits, "couleurs": len(palette) // 3,
            "palette": palette.hex().upper(), "donnees": base64.b64encode(idat).decode("ascii")}


if __name__ == "__main__":
    source = sys.argv[1] if len(sys.argv) > 1 else "sources/BOI-ANNX-000115-20141013.pdf"
    donnees = dict({"titre": "BOFiP, BOI-ANNX-000115-20141013 — Évaluation des actifs immobilisés, méthode par composants"}, **image_page(source))
    with open("pdf-bofip.js", "w", encoding="utf-8") as f:
        f.write("/* Mini-outils — page du BOFiP BOI-ANNX-000115-20141013 (méthode par composants), en image,\n"
                "   jointe au justificatif de « Décomposition d'un immeuble ». Fichier fabriqué par\n"
                "   scripts/pdf-annexe-bofip.py : ne pas modifier à la main. */\n")
        f.write("window.MiniPdfAnnexes = window.MiniPdfAnnexes || {};\n")
        f.write("window.MiniPdfAnnexes.bofipComposants = " + json.dumps(donnees, ensure_ascii=False) + ";\n")
    print(donnees["largeur"], donnees["hauteur"], donnees["bits"], donnees["couleurs"], len(donnees["donnees"]), "caractères")
