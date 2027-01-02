"""Prépare legi.json pour scripts/droit-textes.js : la TVA du CIBS (livre II) et les versions du CGI au 31/12/2026.

Usage : python3 -I scripts/droit-legi.py <dossier des lots .tgz> <legi.json>
Source : https://echanges.dila.gouv.fr/OPENDATA/LEGI/ (DILA, Licence Ouverte), lots LEGI_*.tar.gz du 08/11/2026 au 01/01/2027,
qui portent toutes les versions des articles de TVA du CGI et du CIBS.
Sortie : { "cgi@2026": { num: { id, date, html } }, "cibs": { ... }, "au2027": { code: { ... } } }, avec la version applicable au 31/12/2026 ou au 01/01/2027."""
import json, re, sys, tarfile
from pathlib import Path

lots, sortie = map(Path, sys.argv[1:3])
CODES = {'LEGITEXT000006069577': ('cgi@2026', '2026-12-31'), 'LEGITEXT000044595989': ('cibs', '2027-01-01')}
vus = {}


def lit(x):
    """Une version d'article ; la plus récente lecture d'un même identifiant remplace la précédente."""
    m = re.search(r'<TEXTE [^>]*?cid="(LEGITEXT\d+)"', x)
    if not m:
        return
    v = lambda n: (re.search(f'<{n}>([^<]*)', x) or ['', ''])[1]
    bloc = re.search(r'<BLOC_TEXTUEL>(.*?)</BLOC_TEXTUEL>', x, re.S)
    vus[v('ID')] = (m[1], v('NUM'), v('ETAT'), v('DATE_DEBUT'), v('DATE_FIN'), bloc[1] if bloc else '')


for lot in sorted(lots.glob('*.tgz')):
    with tarfile.open(lot) as t:
        for m in t:
            if m.isfile() and '/article/' in m.name and '/LEGIARTI' in m.name:
                lit(t.extractfile(m).read().decode('utf-8'))
res = {n: {} for n, _ in CODES.values()}
neuf = {}  # articles de tous les codes dont une version commence le 01/01/2027
for i, (code, num, etat, deb, fin, html) in sorted(vus.items()):
    if etat in ('VIGUEUR', 'VIGUEUR_DIFF', 'ABROGE_DIFF') and deb == '2027-01-01' < fin:
        neuf.setdefault(code, {})[num] = {'id': i, 'date': deb, 'html': html}
    if code not in CODES:
        continue
    nom, jour = CODES[code]
    if etat != 'MODIFIE_MORT_NE' and deb <= jour < fin and (nom != 'cibs' or num.startswith('L2')):
        res[nom][num] = {'id': i, 'date': deb, 'html': html}
sortie.write_text(json.dumps({**res, 'au2027': neuf}, ensure_ascii=False), encoding='utf-8')
print({n: len(v) for n, v in res.items()})
