#!/usr/bin/env bash
# Montage du GIF à partir des images du tournage et de leurs durées (liste.txt).
# Usage : bash montage.sh dossier-images fichier.gif [vitesse]
#   vitesse : coefficient appliqué aux durées (1 par défaut : durées calées sur le temps de lecture ;
#   0.8 = plus rapide). Les gestes du curseur (moins d'une seconde) gardent leur durée.
set -euo pipefail
dossier="$1"; gif="$2"; vitesse="${3:-1}"
python3 - "$dossier/liste.txt" "$vitesse" > "$dossier/liste-montage.txt" <<'PY'
import re, sys
v = float(sys.argv[2])
s = open(sys.argv[1]).read()
print(re.sub(r"duration ([\d.]+)", lambda m: "duration %.1f" % (float(m.group(1)) * (v if float(m.group(1)) >= 1 else 1)), s), end="")
PY
# 10 images par seconde, 1 000 px de large, 128 couleurs sans tramage (texte net, fichier léger).
ffmpeg -loglevel error -y -f concat -safe 0 -i "$dossier/liste-montage.txt" \
  -vf "fps=10,split[a][b];[a]palettegen=max_colors=128:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle" \
  -loop 0 "$gif"
echo "GIF : $gif ($(du -h "$gif" | cut -f1), $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$gif") s)"
# Planche de contrôle : une vignette par plan, à regarder avant d'envoyer le GIF.
python3 - "$dossier" <<'PY'
import os, sys
from PIL import Image
d = sys.argv[1]
fs = [l.strip() for l in open(os.path.join(d, "planche.txt")) if l.strip()]
C, W, H = 3, 640, 397
pl = Image.new("RGB", (C * W, H * ((len(fs) + C - 1) // C)), "white")
for i, f in enumerate(fs): pl.paste(Image.open(f).convert("RGB").resize((W, H)), ((i % C) * W, (i // C) * H))
pl.save(os.path.join(d, "planche.png"))
PY
