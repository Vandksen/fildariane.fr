"""Depuis 1.151.2, les icônes de l'application sont la silhouette d'Ariane (icones/generer-ariane.js) ;
ce script ne produit plus que celles des fichiers « .ariane ». Autrefois : génère les icônes PNG de l'application (le « M » du logo en pixels sur fond bleu) et celle
des fichiers « .ariane ».

À relancer seulement si le dessin change :  python3 icones/generer.py
Le dessin doit rester identique à PIXELS dans commun.js. Aucune dépendance.
"""
import os
import struct
import zlib

PIXELS = [
    "........................",
    "........................",
    "........................",
    "........................",
    "...1111........1111.....",
    "...1111........1111.....",
    "...111111....11111133...",
    "...111111....11111133...",
    "...111111111111111133...",
    "...111111111111111133...",
    "...111133111133111133...",
    "...111133111133111133...",
    "...111133..3333111133...",
    "...111133..3333111133...",
    "...111133......111133...",
    "...111133......111133...",
    "...111133......111133...",
    "...111133......111133...",
    ".....3333........3333...",
    ".....3333........3333...",
    "........................",
    "........................",
    "........................",
    "........................",
]
FOND = (17, 54, 219)        # bleu du site
COULEURS = {"1": (255, 255, 255), "3": (155, 176, 255)}


def couverture(x, y, taille, rayon):
    """Part (0 à 1) du pixel (x, y) à l'intérieur du carré aux coins arrondis, mesurée sur 4 × 4 points."""
    if rayon == 0:
        return 1.0
    dedans = 0
    for sy in range(4):
        for sx in range(4):
            px, py = x + (sx + 0.5) / 4, y + (sy + 0.5) / 4
            cx = min(max(px, rayon), taille - rayon)
            cy = min(max(py, rayon), taille - rayon)
            if (px - cx) ** 2 + (py - cy) ** 2 <= rayon ** 2:
                dedans += 1
    return dedans / 16


def png(chemin, taille, case, rayon=0):
    """Écrit un PNG carré : fond bleu, dessin centré, `case` pixels par case.
    Avec `rayon`, les coins sont arrondis et transparents (PNG RVBA)."""
    n = len(PIXELS)
    marge = (taille - n * case) // 2
    lignes = []
    for y in range(taille):
        ligne = bytearray([0])  # filtre PNG « aucun »
        for x in range(taille):
            gx, gy = (x - marge) // case, (y - marge) // case
            couleur = FOND
            if 0 <= gx < n and 0 <= gy < n and x >= marge and y >= marge:
                couleur = COULEURS.get(PIXELS[gy][gx], FOND)
            ligne += bytes(couleur)
            if rayon:
                ligne.append(round(255 * couverture(x, y, taille, rayon)))
        lignes.append(bytes(ligne))

    def bloc(nom, donnees):
        corps = nom + donnees
        return struct.pack(">I", len(donnees)) + corps + struct.pack(">I", zlib.crc32(corps))

    entete = struct.pack(">IIBBBBB", taille, taille, 8, 6 if rayon else 2, 0, 0, 0)  # 8 bits, RVBA ou RVB
    with open(chemin, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + bloc(b"IHDR", entete)
                + bloc(b"IDAT", zlib.compress(b"".join(lignes), 9)) + bloc(b"IEND", b""))


def png_fichier(chemin, taille):
    """Écrit l'icône d'un fichier « .ariane » : une page bleue au coin haut droit replié, avec le « M »
    du logo. Le tour est transparent. Chaque pixel est mesuré sur 4 × 4 points, pour des bords lisses."""
    n = len(PIXELS)
    x0, x1, y0, y1 = 0.17 * taille, 0.83 * taille, 0.05 * taille, 0.95 * taille   # la page
    rayon, pli = 0.06 * taille, 0.22 * taille
    case = max(1, round(taille * 0.027))
    gauche = round((x0 + x1) / 2 - n * case / 2)
    haut = round((y0 + y1) / 2 - n * case / 2 + 0.05 * taille)
    clair = COULEURS["3"]

    def point(px, py):
        """Couleur du point, ou None hors de la page."""
        cx, cy = min(max(px, x0 + rayon), x1 - rayon), min(max(py, y0 + rayon), y1 - rayon)
        if (px - cx) ** 2 + (py - cy) ** 2 > rayon ** 2:
            return None
        if px > x1 - pli and py < y0 + pli:          # coin replié
            if px - py > x1 - y0 - pli:
                return None                           # partie enlevée
            return clair                              # revers du pli
        gx, gy = int((px - gauche) // case), int((py - haut) // case)
        if 0 <= gx < n and 0 <= gy < n:
            return COULEURS.get(PIXELS[gy][gx], FOND)
        return FOND

    lignes = []
    for y in range(taille):
        ligne = bytearray([0])
        for x in range(taille):
            r = v = b = dedans = 0
            for sy in range(4):
                for sx in range(4):
                    c = point(x + (sx + 0.5) / 4, y + (sy + 0.5) / 4)
                    if c:
                        r += c[0]; v += c[1]; b += c[2]; dedans += 1
            ligne += bytes((r // dedans, v // dedans, b // dedans, round(255 * dedans / 16)) if dedans else (0, 0, 0, 0))
        lignes.append(bytes(ligne))

    def bloc(nom, donnees):
        corps = nom + donnees
        return struct.pack(">I", len(donnees)) + corps + struct.pack(">I", zlib.crc32(corps))

    with open(chemin, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + bloc(b"IHDR", struct.pack(">IIBBBBB", taille, taille, 8, 6, 0, 0, 0))
                + bloc(b"IDAT", zlib.compress(b"".join(lignes), 9)) + bloc(b"IEND", b""))


ici = os.path.dirname(os.path.abspath(__file__))
# Icônes « any » de l'application installée : petits coins arrondis (environ 12 % du côté).
# png(os.path.join(ici, "icone-m-192.png"), 192, 7, rayon=23)  # remplacé par generer-ariane.js (1.151.2)
# png(os.path.join(ici, "icone-m-512.png"), 512, 18, rayon=61)  # remplacé par generer-ariane.js (1.151.2)
# Icône « maskable » : dessin plus petit, pour rester dans la zone sûre une fois rognée en rond.
# Carrée : c'est le système qui la découpe.
# png(os.path.join(ici, "icone-m-512-maskable.png"), 512, 14)  # remplacé par generer-ariane.js (1.151.2)
# Écran d'accueil iPhone / iPad : carrée, iOS arrondit lui-même (des coins transparents y deviendraient noirs).
# png(os.path.join(ici, "icone-m-180.png"), 180, 6)  # remplacé par generer-ariane.js (1.151.2)
# Fichier « .ariane » (export des dossiers) : icône montrée par le système quand l'application est installée
# (file_handlers du manifeste).
png_fichier(os.path.join(ici, "fichier-ariane-192.png"), 192)
png_fichier(os.path.join(ici, "fichier-ariane-512.png"), 512)
print("Icônes générées dans", ici)
