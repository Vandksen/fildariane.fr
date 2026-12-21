# Applique à une fiche convertie les corrections validées par Simon. Notion n'est jamais modifié.
# Usage : python3 corriger.py DOSSIER cle
# Lit DOSSIER/<cle>.corrections.json : [{"num": "11", "avant": "texte exact", "apres": "texte corrigé", "motif": "…"}]
# et corrige DOSSIER/<cle>.corps.html, puis le sommaire DOSSIER/<cle>.toc.tsv (titres repris du corps).
# Chaque « avant » doit se trouver tel quel dans le corps (une seule fois, sauf "toutes": true).
import json, os, sys
W, cle = sys.argv[1], sys.argv[2]
p_corps, p_toc = os.path.join(W, cle + '.corps.html'), os.path.join(W, cle + '.toc.tsv')
corps, toc = open(p_corps).read(), open(p_toc).read()
erreurs = 0
for c in json.load(open(os.path.join(W, cle + '.corrections.json'))):
    n = corps.count(c['avant'])
    if n == 0 or (n > 1 and not c.get('toutes')):
        print(f"{c.get('num', '?')} : NON APPLIQUÉE ({n} occurrence(s)) — {c['avant'][:80]}")
        erreurs += 1
        continue
    corps = corps.replace(c['avant'], c['apres'])
    toc = toc.replace(c['avant'], c['apres'])
    print(f"{c.get('num', '?')} : appliquée ({n})")
open(p_corps, 'w').write(corps)
open(p_toc, 'w').write(toc)
sys.exit(1 if erreurs else 0)
