#!/usr/bin/env python3
"""Veille : affiche le texte lisible d'un article, pour le lire avant d'en faire une fiche.

Usage : python3 scripts/veille/lire.py URL [--navigateur] [--max 12000]

Lecture directe d'abord ; avec --navigateur, ou si la page est vide ou refusée, la page est
rendue par Chromium (rendu.js). Le texte est tronqué à --max caractères.
"""
import html
import json
import os
import re
import subprocess
import sys
import urllib.request

ICI = os.path.dirname(os.path.abspath(__file__))
AGENT = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"


def direct(url):
    req = urllib.request.Request(url, headers={"User-Agent": AGENT, "Accept-Language": "fr-FR,fr;q=0.9"})
    with urllib.request.urlopen(req, timeout=30) as r:
        corps = r.read(5_000_000)
        if "pdf" in (r.headers.get("Content-Type") or ""):
            return "", "[PDF : à lire avec pdftotext]"
        corps = corps.decode(r.headers.get_content_charset() or "utf-8", "replace")
    titre = re.search(r"<title[^>]*>(.*?)</title>", corps, re.S | re.I)
    zone = re.search(r"<article\b.*?</article>", corps, re.S | re.I) or re.search(r"<main\b.*?</main>", corps, re.S | re.I)
    corps = zone.group(0) if zone else corps
    corps = re.sub(r"<(script|style|nav|header|footer|aside|form)\b.*?</\1>", " ", corps, flags=re.S | re.I)
    corps = re.sub(r"<(br|/p|/div|/li|/h\d|/tr)\b[^>]*>", "\n", corps, flags=re.I)
    texte = html.unescape(re.sub(r"<[^>]+>", " ", corps))
    texte = re.sub(r"[ \t]+", " ", texte)
    texte = re.sub(r"\n\s*\n+", "\n\n", texte).strip()
    return html.unescape(titre.group(1).strip()) if titre else "", texte


def navigateur(url):
    r = subprocess.run(["node", os.path.join(ICI, "rendu.js"), "--texte", url], capture_output=True, text=True, timeout=90)
    d = json.loads(r.stdout or "[{}]")[0]
    if "erreur" in d:
        raise RuntimeError(d["erreur"])
    return d.get("titre", ""), d.get("texte", "")


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    url = sys.argv[1]
    maxi = int(sys.argv[sys.argv.index("--max") + 1]) if "--max" in sys.argv else 12000
    titre, texte = "", ""
    if "--navigateur" not in sys.argv:
        try:
            titre, texte = direct(url)
        except Exception as e:
            texte = ""
            print(f"[lecture directe impossible : {type(e).__name__} {str(e)[:100]}]", file=sys.stderr)
    if len(texte) < 400:
        try:
            titre, texte = navigateur(url)
        except Exception as e:
            sys.exit(f"Page illisible : {e}")
    print(f"TITRE : {titre}\nADRESSE : {url}\n")
    print(texte[:maxi])


if __name__ == "__main__":
    main()
