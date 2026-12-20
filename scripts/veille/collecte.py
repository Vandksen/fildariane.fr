#!/usr/bin/env python3
"""Veille comptable et fiscale : collecte des publications nouvelles des sources.

Lit scripts/veille/sources.json, interroge chaque source (flux RSS, page lue directement,
ou page en JavaScript lue par Chromium via rendu.js), et écrit la liste des liens jamais
vus dans un fichier JSON de candidats. Les sources en mode « recherche » (sites qui bloquent
les robots) ne sont pas interrogées ici : elles sont listées pour que la tâche les cherche
sur le web.

Usage :
  python3 scripts/veille/collecte.py SORTIE.json            collecte normale
  python3 scripts/veille/collecte.py SORTIE.json --amorce   marque tout comme vu (premier passage)

Le fichier scripts/veille/deja-vus.json garde chaque adresse rencontrée avec sa date de
première rencontre : un lien n'est proposé qu'une fois. On l'élague au-delà de 180 jours.
"""
import concurrent.futures as cf
import datetime as dt
import email.utils
import html
import json
import os
import re
import subprocess
import sys
import urllib.request
import xml.etree.ElementTree as ET
from urllib.parse import urljoin, urlsplit, urlunsplit

ICI = os.path.dirname(os.path.abspath(__file__))
SOURCES = os.path.join(ICI, "sources.json")
DEJA_VUS = os.path.join(ICI, "deja-vus.json")
RENDU = os.path.join(ICI, "rendu.js")
AGENT = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
GARDE_JOURS = 180
TITRE_MIN = 25          # un lien de page dont le texte est plus court est de la navigation
FENETRE_RSS_JOURS = 4   # un article de flux plus ancien n'est pas une nouveauté

# Liens de navigation, de partage ou de service, jamais des articles.
EXCLUS = re.compile(
    r"(twitter\.com|x\.com/|facebook\.com|linkedin\.com|youtube\.com|instagram\.com|mailto:|javascript:|"
    r"/recherche|/search|/contact|/mentions-legales|/plan-du-site|/cookies|/connexion|/login|/abonnement|"
    r"/newsletter|/rss|/feed|/tag/|/tags/|/auteur|/author|/page/\d|\?page=|#)", re.I)


def maintenant():
    return dt.datetime.now(dt.timezone.utc)


def normalise(url):
    """Adresse sans fragment, sans paramètres de suivi, sans barre finale : la clé de « déjà vu »."""
    p = urlsplit(url.strip())
    requete = "&".join(q for q in p.query.split("&") if q and not q.lower().startswith(("utm_", "xtor", "at_", "fbclid")))
    chemin = p.path.rstrip("/") or "/"
    return urlunsplit((p.scheme.lower(), p.netloc.lower(), chemin, requete, ""))


def lire(url, delai=25):
    req = urllib.request.Request(url, headers={"User-Agent": AGENT, "Accept-Language": "fr-FR,fr;q=0.9"})
    with urllib.request.urlopen(req, timeout=delai) as r:
        brut = r.read(3_000_000)
        jeu = r.headers.get_content_charset() or "utf-8"
        return r.url, brut.decode(jeu, "replace")


def texte(s):
    s = re.sub(r"<[^>]+>", " ", s or "")
    return re.sub(r"\s+", " ", html.unescape(s)).strip()


def date_rss(s):
    if not s:
        return None
    try:
        d = email.utils.parsedate_to_datetime(s)
    except (TypeError, ValueError):
        try:
            d = dt.datetime.fromisoformat(s.strip().replace("Z", "+00:00"))
        except ValueError:
            return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=dt.timezone.utc)
    return d


def flux(url):
    """Articles d'un flux RSS ou Atom : [{titre, url, date, resume}]."""
    _, corps = lire(url)
    corps = re.sub(r"^[^<]+", "", corps)
    try:
        racine = ET.fromstring(corps.encode("utf-8"))
    except ET.ParseError:
        return flux_tolerant(url, corps)
    articles = []
    for item in racine.iter():
        nom = item.tag.split("}")[-1]
        if nom not in ("item", "entry"):
            continue
        champ = {c.tag.split("}")[-1]: c for c in item}
        lien = champ.get("link")
        adresse = ""
        if lien is not None:
            adresse = (lien.text or "").strip() or lien.get("href", "")
        titre = texte(champ["title"].text if "title" in champ else "")
        date = None
        for cle in ("pubDate", "published", "updated", "date"):
            if cle in champ and champ[cle].text:
                date = date_rss(champ[cle].text)
                break
        resume = ""
        for cle in ("description", "summary", "content"):
            if cle in champ and champ[cle].text:
                resume = texte(champ[cle].text)[:400]
                break
        if adresse and titre:
            articles.append({"titre": titre, "url": urljoin(url, adresse), "date": date.isoformat() if date else None, "resume": resume})
    return articles


def flux_tolerant(url, corps):
    """Flux mal formé (caractère interdit, entité inconnue) : lecture des balises une à une."""
    def champ(bloc, *noms):
        for n in noms:
            m = re.search(r"<%s\b[^>]*?(?:href=\"([^\"]+)\"[^>]*)?(?:/>|>(.*?)</%s>)" % (n, n), bloc, re.S)
            if m:
                v = m.group(2) or m.group(1) or ""
                return texte(re.sub(r"<!\[CDATA\[(.*?)\]\]>", r"\1", v, flags=re.S))
        return ""
    articles = []
    for bloc in re.findall(r"<(?:item|entry)\b.*?</(?:item|entry)>", corps, re.S):
        titre, adresse = champ(bloc, "title"), champ(bloc, "link")
        date = date_rss(champ(bloc, "pubDate", "published", "updated", "dc:date"))
        if titre and adresse:
            articles.append({"titre": titre, "url": urljoin(url, adresse), "date": date.isoformat() if date else None,
                             "resume": champ(bloc, "description", "summary")[:400]})
    return articles


def liens_html(base, corps):
    liens = []
    for m in re.finditer(r'<a\b[^>]*href="([^"]+)"[^>]*>(.*?)</a>', corps, re.I | re.S):
        liens.append({"t": texte(m.group(2)), "h": urljoin(base, html.unescape(m.group(1)))})
    return liens


def rendu(urls):
    """Pages en JavaScript, lues par Chromium (rendu.js) : {url: [liens] ou erreur}."""
    if not urls:
        return {}
    try:
        sortie = subprocess.run(["node", RENDU] + urls, capture_output=True, text=True, timeout=60 + 45 * len(urls))
        return {r["url"]: r.get("liens", r.get("erreur", "erreur")) for r in json.loads(sortie.stdout or "[]")}
    except (subprocess.SubprocessError, ValueError) as e:
        return {u: "rendu impossible : " + str(e)[:120] for u in urls}


def articles_de_page(source, base, liens):
    filtre = re.compile(source["filtre"], re.I) if source.get("filtre") else None
    hote = urlsplit(base).netloc.split(".", 1)[-1]
    vus, articles = set(), []
    for l in liens:
        t, h = l.get("t", ""), l.get("h", "")
        if len(t) < TITRE_MIN or not h.startswith("http") or EXCLUS.search(h):
            continue
        if hote not in urlsplit(h).netloc:
            continue
        if filtre and not (filtre.search(h) or filtre.search(t)):
            continue
        cle = normalise(h)
        if cle in vus or cle == normalise(base):
            continue
        vus.add(cle)
        t = re.sub(r"^(Voir la page|Lire la suite|En savoir plus)\s*:?\s*", "", t, flags=re.I)
        articles.append({"titre": t[:220], "url": h, "date": None, "resume": ""})
    return articles


def interroge(source):
    """Retourne (articles, erreurs) pour une source en mode rss ou page."""
    articles, erreurs = [], []
    filtre = re.compile(source["filtre"], re.I) if source.get("filtre") else None
    for u in source.get("rss", []):
        try:
            for a in flux(u):
                if filtre and not (filtre.search(a["url"]) or filtre.search(a["titre"]) or filtre.search(a["resume"])):
                    continue
                articles.append(a)
        except Exception as e:  # une source en panne ne doit pas arrêter la veille
            erreurs.append(f"{u} : {type(e).__name__} {str(e)[:100]}")
    if source["mode"] == "page" or (source["mode"] == "rss" and not articles and source.get("pages")):
        for u in source.get("pages", []):
            try:
                base, corps = lire(u)
                articles += articles_de_page(source, base, liens_html(base, corps))
            except Exception as e:
                erreurs.append(f"{u} : {type(e).__name__} {str(e)[:100]}")
    return articles, erreurs


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    sortie, amorce = sys.argv[1], "--amorce" in sys.argv
    sources = json.load(open(SOURCES, encoding="utf-8"))["sources"]
    deja = json.load(open(DEJA_VUS, encoding="utf-8")) if os.path.exists(DEJA_VUS) else {}
    jour = maintenant().date().isoformat()
    limite_rss = maintenant() - dt.timedelta(days=FENETRE_RSS_JOURS)

    resultats = {}
    directes = [s for s in sources if s["mode"] in ("rss", "page")]
    with cf.ThreadPoolExecutor(10) as ex:
        for s, r in zip(directes, ex.map(interroge, directes)):
            resultats[s["id"]] = r
    navigateur = [s for s in sources if s["mode"] == "navigateur"]
    pages = rendu([u for s in navigateur for u in s.get("pages", [])])
    for s in navigateur:
        articles, erreurs = [], []
        for u in s.get("pages", []):
            r = pages.get(u, "page non rendue")
            if isinstance(r, str):
                erreurs.append(f"{u} : {r}")
            else:
                articles += articles_de_page(s, u, r)
        resultats[s["id"]] = (articles, erreurs)

    candidats, etat = [], []
    for s in sources:
        if s["mode"] == "recherche":
            etat.append({"id": s["id"], "nom": s["nom"], "mode": "recherche", "site": s["site"]})
            continue
        articles, erreurs = resultats.get(s["id"], ([], ["non interrogée"]))
        nouveaux = 0
        for a in articles:
            cle = normalise(a["url"])
            if cle in deja:
                continue
            deja[cle] = jour
            if a["date"] and dt.datetime.fromisoformat(a["date"]) < limite_rss:
                continue
            nouveaux += 1
            if not amorce:
                candidats.append(dict(a, source=s["id"], source_nom=s["nom"], niveau=s["niveau"], domaine=s["domaine"], acces=s["acces"]))
        etat.append({"id": s["id"], "nom": s["nom"], "mode": s["mode"], "liens": len(articles), "nouveaux": nouveaux, "erreurs": erreurs})

    seuil = (maintenant() - dt.timedelta(days=GARDE_JOURS)).date().isoformat()
    deja = {k: v for k, v in deja.items() if v >= seuil}
    with open(DEJA_VUS, "w", encoding="utf-8") as f:
        json.dump(dict(sorted(deja.items())), f, ensure_ascii=False, indent=0)
        f.write("\n")
    candidats.sort(key=lambda a: (a["niveau"], a["date"] or ""), reverse=False)
    with open(sortie, "w", encoding="utf-8") as f:
        json.dump({"date": jour, "amorce": amorce, "candidats": candidats, "sources": etat}, f, ensure_ascii=False, indent=1)

    pannes = [e for e in etat if e.get("erreurs") and not e.get("liens")]
    print(f"{len(candidats)} candidats nouveaux ; {sum(1 for e in etat if e['mode'] == 'recherche')} sources à chercher sur le web ; "
          f"{len(pannes)} sources sans réponse : {', '.join(e['id'] for e in pannes) or 'aucune'}")


if __name__ == "__main__":
    main()
