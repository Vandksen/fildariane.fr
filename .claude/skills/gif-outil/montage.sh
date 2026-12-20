#!/usr/bin/env bash
# Montage du GIF à partir des images du tournage et de leurs durées (liste.txt).
# Usage : bash montage.sh dossier-images fichier.gif [vitesse]
#   vitesse : coefficient appliqué aux durées du scénario (0.69 par défaut : rythme validé par Simon,
#   chaque image restant au moins 2,1 s). 1 = durées du scénario telles quelles.
set -euo pipefail
dossier="$1"; gif="$2"; vitesse="${3:-0.69}"
python3 - "$dossier/liste.txt" "$vitesse" > "$dossier/liste-montage.txt" <<'EOF'
import re, sys
v = float(sys.argv[2])
s = open(sys.argv[1]).read()
print(re.sub(r"duration ([\d.]+)", lambda m: "duration %.1f" % max(2.1, float(m.group(1)) * v), s), end="")
EOF
# 10 images par seconde, 1 000 px de large, palette de 128 couleurs : environ 1 Mo pour 20 à 25 s.
ffmpeg -loglevel error -y -f concat -safe 0 -i "$dossier/liste-montage.txt" \
  -vf "fps=10,scale=1000:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=4" \
  -loop 0 "$gif"
echo "GIF : $gif ($(du -h "$gif" | cut -f1), $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$gif") s)"
# Planche de contrôle : toutes les images en vignettes, à regarder avant d'envoyer le GIF.
python3 - "$dossier" <<'EOF'
import os, sys
from PIL import Image
d = sys.argv[1]
fs = sorted(f for f in os.listdir(d) if f.startswith("f") and f.endswith(".png"))
ims = [Image.open(os.path.join(d, f)).resize((640, 380)) for f in fs]
pl = Image.new("RGB", (1280, 380 * ((len(ims) + 1) // 2)), "white")
for i, im in enumerate(ims): pl.paste(im, ((i % 2) * 640, (i // 2) * 380))
pl.save(os.path.join(d, "planche.png"))
print("Planche : " + os.path.join(d, "planche.png"))
EOF
