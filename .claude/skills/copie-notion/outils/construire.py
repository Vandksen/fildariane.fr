# Construit les pages du wiki (accueil + une page par fiche copiée) à partir du dossier de travail.
# Usage : python3 construire.py DOSSIER
# DOSSIER (dans prive/, jamais publié) contient :
#   fiches.json        liste des fiches copiées (voir SKILL.md, étape 50)
#   <cle>.corps.html   corps converti puis corrigé ; <cle>.toc.tsv  sommaire
# Sortie : DOSSIER/sortie/index.html et DOSSIER/sortie/<cle>.html, styles et script intégrés.
import html, json, os, re, sys, unicodedata
ICI = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(ICI, 'icones.py')).read())
W = sys.argv[1]
MODELE = os.path.join(ICI, '..', 'modele')
CSS = open(os.path.join(MODELE, 'style.css')).read()
JS = open(os.path.join(MODELE, 'app.js')).read()
FICHES = json.load(open(os.path.join(W, 'fiches.json')))
# Formations du wiki, listées dans le menu « Formations » : [{"cle": "formation-…", "titre": "…", "duree": "…"}].
F = os.path.join(W, 'formations.json')
FORMATIONS = json.load(open(F)) if os.path.exists(F) else []
os.makedirs(os.path.join(W, 'sortie'), exist_ok=True)

def e(t): return html.escape(t or '')
def slug(t):
    t = unicodedata.normalize('NFD', t or '').encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', t).strip('-') or 'divers'
CATS = sorted({f['categorie'] or 'Divers' for f in FICHES}, key=lambda c: slug(c))
LOUPE = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>'
PIED = ('<footer class="pied"><div>Wiki du cabinet · réservé aux comptes PRO. Seules les fiches copiées depuis Notion y figurent.</div></footer>'
        '<script>\n' + JS + '\n</script></body></html>')

def tete(titre, page):
    nav = (f'<a href="index.html"{" aria-current=\"page\"" if page == "index" else ""}><span class="pst">{svg("accueil", 15)}</span><span>Accueil</span></a>')
    menu = ''.join(f'<a href="{f["cle"]}.html"><span class="pst pst-l">{svg("chapeau", 18)}</span><span>{e(f["titre"])}<small>{e(f.get("duree"))}</small></span></a>' for f in FORMATIONS)
    if menu: nav += f'<details class="menu-rub"><summary><span class="pst">{svg("chapeau", 15)}</span><span>Formations</span></summary><div class="panneau-rub">{menu}</div></details>'
    return f'''<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(titre)} — Le Fil d'Ariane</title><meta name="robots" content="noindex,nofollow"><style>
{CSS}
</style></head>
<body data-page="{page}"><header class="barre"><div class="barre-in">
<nav class="nav" aria-label="Navigation principale">{nav}</nav>
<label class="recherche">{LOUPE}<input type="search" placeholder="Rechercher dans le wiki" aria-label="Rechercher"></label>
</div></header>'''

def lien(f): return f'<li><a href="{f["cle"]}.html">{e(f["titre"])} <span class="copie">Disponible</span></a></li>'

def rubriques():
    o = []
    for c in CATS:
        fs = [f for f in FICHES if (f['categorie'] or 'Divers') == c]
        o.append(f'<section class="rubrique" id="r-{slug(c)}"><h3>{svg(icone_categorie(c), 22)}{e(c)}</h3>')
        groupes = []
        for f in fs:
            g = f.get('groupe') or ''
            if g not in groupes: groupes.append(g)
        for g in groupes:
            if g: o.append(f'<h4>{e(g)}</h4>')
            o.append('<ul>' + ''.join(lien(f) for f in fs if (f.get('groupe') or '') == g) + '</ul>')
        o.append('</section>')
    return '\n'.join(o)

# Fiche à la une : la dernière copiée.
# Lien propre de chaque page du wiki (adresse du site) et bouton qui le copie (app.js).
def lien_page(cle):
    url = 'https://fildariane.fr/wiki.html' + ('' if cle == 'index' else '#' + cle)
    return (f'<span class="lien-page"><a href="{url}">{e(url[8:])}</a>'
            f'<button type="button" class="copier-page" data-lien="{url}">Copier le lien</button></span>')
une = max(FICHES, key=lambda f: f.get('transfert') or '')
index = tete('Accueil', 'index') + f'''
<section class="heros" style="padding-bottom:24px"><span class="surtitre">Wiki du cabinet</span><h1>Le Fil d'Ariane</h1>
<div class="meta">{lien_page("index")}</div></section>
<main class="page accueil">
<h2 class="titre-fiches">Fiches du wiki</h2>
<div class="haut4 sans-doc">
 {rubriques()}
 <a class="une" href="{une["cle"]}.html"><span class="surtitre">Dernière fiche copiée</span>
  <h2>{e(une["titre"])}</h2>
  <p>{e(une.get("resume", ""))}</p>
  <span class="lien-fort">Ouvrir la fiche ›</span></a>
</div>
</main>''' + PIED
open(os.path.join(W, 'sortie', 'index.html'), 'w').write(index)

faites = ['index']
for f in FICHES:
    cle = f['cle']
    # Fiche non recopiée cette fois : sa page en ligne reste telle quelle ; seul l'accueil la cite.
    if not os.path.exists(os.path.join(W, cle + '.corps.html')): continue
    faites.append(cle)
    corps = open(os.path.join(W, cle + '.corps.html')).read()
    toc = [l.split('\t') for l in open(os.path.join(W, cle + '.toc.tsv')).read().splitlines() if l]
    voisines = [v for v in FICHES if v['cle'] != cle and v['categorie'] == f['categorie']]
    som = ''.join((f'<a class="sous" href="#{a}">{e(b.strip())}</a>' if b.startswith('  ') else f'<a href="#{a}">{e(b)}</a>') for a, b in toc)
    if voisines: som += '<a href="#renvois">Dans la même rubrique</a>'
    # Sous le sommaire de la fiche : les fiches de sa rubrique, la fiche ouverte mise en évidence.
    cat = f['categorie'] or 'Divers'
    rubs = (f'<span class="surtitre som-rub-titre">{e(cat)}</span><nav class="som-rub" aria-label="Fiches de la rubrique {e(cat)}">' +
            ''.join(f'<a class="ici" aria-current="page" href="{v["cle"]}.html">{e(v.get("court") or v["titre"])}</a>' if v['cle'] == cle
                    else f'<a href="{v["cle"]}.html">{e(v.get("court") or v["titre"])}</a>'
                    for v in FICHES if (v['categorie'] or 'Divers') == cat) + '</nav>')
    meta = [f'<span>Copie de la fiche Notion du {e(f.get("date_notion", ""))}</span>']
    if f.get('referents'): meta.append(f'<span>Référent.e : {e(", ".join(f["referents"]))}</span>')
    if f.get('statut'): meta.append(f'<span>Statut : {e(f["statut"])}</span>')
    renvois = ('<section class="renvois sec" id="renvois"><h2>Dans la même rubrique</h2>' +
               ''.join(f'<a class="ligne" href="{v["cle"]}.html">{svg("fiche", 20)}<b>{e(v["titre"])}<small>Fiche copiée</small></b><span>›</span></a>' for v in voisines) +
               '</section>') if voisines else ''
    page = tete(f['titre'], cle) + f'''
<div class="fil"><a href="index.html">Le Fil d'Ariane</a><span>›</span><a href="index.html#r-{slug(f["categorie"])}">{e(f["categorie"])}</a><span>›</span><span>{e(f.get("court") or f["titre"])}</span></div>
<header class="fiche-tete"><span class="surtitre">{e(f["categorie"])}{(" · " + e(f["groupe"])) if f.get("groupe") else ""}</span>
<h1>{e(f["titre"])}</h1>
<div class="meta">{"".join(meta)}{lien_page(cle)}</div></header>
<div class="fiche">
<aside class="sommaire"><span class="surtitre">Sommaire</span><nav aria-label="Sommaire de la fiche">{som}</nav>{rubs}</aside>
<article class="contenu">
{corps}
{renvois}
</article></div>''' + PIED
    open(os.path.join(W, 'sortie', cle + '.html'), 'w').write(page)
print('ok :', ', '.join(faites))
