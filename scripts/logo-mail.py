"""Génère images/logo-mail.png : le nom « MINI-OUTILS » en pixels (blanc, ombre bleu foncé) sur le
bleu du site, pour l'en-tête des mails de connexion (les messageries n'affichent pas les SVG).

À relancer seulement si le logo change :  python3 scripts/logo-mail.py
Le dessin doit rester identique à LETTRES, PENTE et motPixel dans commun.js. Aucune dépendance.
"""
import os
import struct
import zlib

LETTRES = {
    "M": ["11....11", "111..111", "11111111", "11.11.11", "11....11", "11....11", "11....11"],
    "I": ["11", "11", "11", "11", "11", "11", "11"],
    "N": ["11...11", "111..11", "1111.11", "11.1111", "11..111", "11...11", "11...11"],
    "-": ["..", "..", "..", "11", "..", "..", ".."],
    "O": [".1111.", "11..11", "11..11", "11..11", "11..11", "11..11", ".1111."],
    "U": ["11..11", "11..11", "11..11", "11..11", "11..11", "11..11", ".1111."],
    "T": ["111111", "..11..", "..11..", "..11..", "..11..", "..11..", "..11.."],
    "L": ["11...", "11...", "11...", "11...", "11...", "11...", "11111"],
    "S": [".1111.", "11..11", "11....", ".1111.", "....11", "11..11", ".1111."],
}
PENTE = [2, 2, 1, 1, 1, 0, 0]          # « OUTILS » est penché
DROIT, PENCHE = "MINI-", "OUTILS"
FOND, BLANC, OMBRE = (17, 54, 219), (255, 255, 255), (10, 31, 140)
CASE = 6                                # pixels par case : affiché à 3 px, net sur écran dense

cases, x0 = set(), 0
for i, lettre in enumerate(DROIT + PENCHE):
    for y, ligne in enumerate(LETTRES[lettre]):
        for x, c in enumerate(ligne):
            if c == "1":
                cases.add((x0 + x + (PENTE[y] if i >= len(DROIT) else 0), y))
    x0 += len(LETTRES[lettre][0]) + 1
largeur, hauteur = x0 + 2, 8

lignes = []
for py in range(hauteur * CASE):
    ligne = bytearray([0])              # filtre PNG « aucun »
    for px in range(largeur * CASE):
        gx, gy = px // CASE, py // CASE
        ligne += bytes(BLANC if (gx, gy) in cases else OMBRE if (gx - 1, gy - 1) in cases else FOND)
    lignes.append(bytes(ligne))


def bloc(nom, donnees):
    corps = nom + donnees
    return struct.pack(">I", len(donnees)) + corps + struct.pack(">I", zlib.crc32(corps))


chemin = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "images", "logo-mail.png")
with open(chemin, "wb") as f:
    f.write(b"\x89PNG\r\n\x1a\n" + bloc(b"IHDR", struct.pack(">IIBBBBB", largeur * CASE, hauteur * CASE, 8, 2, 0, 0, 0))
            + bloc(b"IDAT", zlib.compress(b"".join(lignes), 9)) + bloc(b"IEND", b""))
print("Logo du mail :", largeur * CASE, "x", hauteur * CASE, "px, à afficher en", largeur * CASE // 2, "x", hauteur * CASE // 2)
