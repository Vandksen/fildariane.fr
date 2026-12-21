# Dépose des pages dans la table protégée wiki_pages (Supabase), par la fonction depose_wiki_page.
# Usage : python3 deposer.py DOSSIER page1 [page2 …]
#   page « index » ou clé d'une fiche : envoie DOSSIER/sortie/<page>.html
#   page « corrections-<cle> » : envoie DOSSIER/<cle>.corrections.json (gardé pour la prochaine copie)
# Le jeton est lu dans DOSSIER/.jeton (jamais affiché) ; la clé publique dans compte.js du site.
import json, os, re, sys, urllib.request, urllib.error
ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.normpath(os.path.join(ICI, '..', '..', '..', '..'))
W = sys.argv[1]
cle = re.search(r'CLE_PUBLIQUE\s*=\s*"([^"]+)"', open(os.path.join(RACINE, 'compte.js')).read()).group(1)
url = re.search(r'URL_PROJET\s*=\s*"([^"]+)"', open(os.path.join(RACINE, 'compte.js')).read()).group(1)
jeton = open(os.path.join(W, '.jeton')).read().strip()
ok = True
for page in sys.argv[2:]:
    chemin = os.path.join(W, page[12:] + '.corrections.json') if page.startswith('corrections-') else os.path.join(W, 'sortie', page + '.html')
    corps = json.dumps({'jeton': jeton, 'page': page, 'contenu': open(chemin).read()}).encode()
    r = urllib.request.Request(url + '/rest/v1/rpc/depose_wiki_page', data=corps, method='POST',
        headers={'apikey': cle, 'Authorization': 'Bearer ' + cle, 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(r) as rep: print(page, rep.status)
    except urllib.error.HTTPError as e:
        print(page, e.code, e.read()[:300]); ok = False
sys.exit(0 if ok else 1)
