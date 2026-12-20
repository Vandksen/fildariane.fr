# Icônes de l'application « Espace client » (portail ARIANE EXPERTS) : le « a » orange d'ARIANE EXPERTS
# sur fond anthracite, réduit et centré. PNG écrits sans bibliothèque (zlib) ; le tracé vectoriel est
# aplati en polygones et rempli avec suréchantillonnage (bords lissés).
# Usage : python scripts/icones-client.py
import re, zlib, struct
D = ("M100.2 159.7H66.9C38.7 159.7 37.1 174.9 37.1 180.4C37.1 186.2 38.7 202.4 66.9 202.4C77.9 202.4 89.8 200.8 100.2 198.2V159.7Z"
     "M133.5 205C133.5 214 127.6 221.8 119.2 224.7C103.4 230.2 85 233.1 66.9 233.1C47.2 233.1 31.6 228.2 20.6 218.9C9.6 209.5 3.8 196.2 3.8 180.4"
     "C3.8 164.6 9.6 152.3 20.6 143.2C31.6 133.8 47.2 129 66.9 129H100.2V117.7C100.2 104.1 90.1 93.4 73.3 93.4C58.1 93.4 49.7 95.4 38.4 102.2"
     "C35.8 103.8 32.3 105.1 29.4 105.1C20.6 105.1 13.5 98.6 13.5 90.5C13.5 84.7 16.1 78.9 21.6 75.7C39.1 65.6 54.3 62.7 77.5 62.7"
     "C113.7 62.7 133.5 88.9 133.5 117.7V205Z")
FOND, LETTRE = (0x3D, 0x3E, 0x40), (0xF3, 0x97, 0x1A)
BOITE = (3.8, 62.7, 129.7, 170.4)   # x, y, largeur, hauteur du « a » dans son tracé

def contours():
    jetons = re.findall(r"[MHVCZ]|-?\d*\.?\d+", D); i = 0; cs = []; c = None; x = y = 0
    def nb():
        nonlocal i; i += 1; return float(jetons[i - 1])
    cmd = None
    while i < len(jetons):
        if jetons[i] in "MHVCZ": cmd = jetons[i]; i += 1
        if cmd == "M": x, y = nb(), nb(); c = [(x, y)]; cs.append(c)
        elif cmd == "H": x = nb(); c.append((x, y))
        elif cmd == "V": y = nb(); c.append((x, y))
        elif cmd == "C":
            x1, y1, x2, y2, x3, y3 = nb(), nb(), nb(), nb(), nb(), nb()
            for k in range(1, 17):
                t = k / 16; u = 1 - t
                c.append((u**3*x + 3*u*u*t*x1 + 3*u*t*t*x2 + t**3*x3, u**3*y + 3*u*u*t*y1 + 3*u*t*t*y2 + t**3*y3))
            x, y = x3, y3
        elif cmd == "Z": pass
    return cs

def png(nom, taille, hauteur_lettre, arrondi):
    """hauteur_lettre : part de l'icône occupée par la hauteur du « a » (le « a » est centré)."""
    ech = taille * hauteur_lettre / BOITE[3]
    ox = taille / 2 - (BOITE[0] + BOITE[2] / 2) * ech; oy = taille / 2 - (BOITE[1] + BOITE[3] / 2) * ech
    aretes = []
    for c in contours():
        pts = [(ox + px * ech, oy + py * ech) for px, py in c]
        for k in range(len(pts)):
            a, b = pts[k], pts[(k + 1) % len(pts)]
            if a[1] != b[1]: aretes.append((a, b))
    rx = taille * 48 / 256 if arrondi else 0; ss = 4; lignes = []
    for y in range(taille):
        cov = [[0, 0] for _ in range(taille)]   # [échantillons dans la forme, échantillons dans la lettre]
        for sy in range(ss):
            py = y + (sy + .5) / ss
            xs = sorted(a[0] + (py - a[1]) * (b[0] - a[0]) / (b[1] - a[1]) for a, b in aretes if (a[1] <= py) != (b[1] <= py))
            for sx in range(ss):
                for x in range(taille):
                    px = x + (sx + .5) / ss
                    if rx:
                        cx = min(max(px, rx), taille - rx); cy = min(max(py, rx), taille - rx)
                        if (px - cx) ** 2 + (py - cy) ** 2 > rx * rx: continue
                    cov[x][0] += 1
                    if sum(1 for v in xs if v < px) % 2: cov[x][1] += 1   # pair-impair : le trou du « a » reste vide
        l = bytearray([0]); n = ss * ss
        for dans, lettre in cov:
            if not dans: l += bytes(4); continue
            f = lettre / dans
            l += bytes([round(FOND[k] * (1 - f) + LETTRE[k] * f) for k in range(3)] + [round(255 * dans / n)])
        lignes.append(bytes(l))
    def bloc(t, d): return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    open(nom, "wb").write(b"\x89PNG\r\n\x1a\n" + bloc(b"IHDR", struct.pack(">IIBBBBB", taille, taille, 8, 6, 0, 0, 0))
                          + bloc(b"IDAT", zlib.compress(b"".join(lignes), 9)) + bloc(b"IEND", b""))

png("icones/client-192.png", 192, .56, True); png("icones/client-512.png", 512, .56, True)
png("icones/client-180.png", 180, .56, False); png("icones/client-512-maskable.png", 512, .46, False)
png("icones/client-sombre-192.png", 192, .56, True)
print("icônes « a » ARIANE EXPERTS")
