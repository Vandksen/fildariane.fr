#!/usr/bin/env python3
"""Dépose un rapport de la routine dans la base Supabase de Mini-outils (page journal-routine.html).

Usage, depuis la racine du dépôt :
    python3 scripts/routine/depose-rapport.py scripts/routine/rapports/AAAA-MM-JJ.md \
        --titre "Routine du 9 décembre 2026" --resume "Deux phrases de synthèse."
    python3 scripts/routine/depose-rapport.py --empreinte   # empreinte du jeton, pour la base

Le jeton est lu dans scripts/routine/.jeton (exclu de git). La base n'en garde que l'empreinte
SHA-256 (table routine_jeton, voir scripts/supabase.sql) ; l'URL du projet et la clé publique
sont lues dans compte.js. Aucune autre adresse n'est contactée.
"""
import argparse
import hashlib
import json
import pathlib
import re
import sys
import urllib.error
import urllib.request

RACINE = pathlib.Path(__file__).resolve().parents[2]
JETON = pathlib.Path(__file__).resolve().parent / ".jeton"


def lit_jeton():
    if not JETON.exists():
        sys.exit("Jeton absent : créez-le avec\n  python3 -c \"import secrets;print(secrets.token_urlsafe(32))\" > scripts/routine/.jeton")
    return JETON.read_text().strip()


def config():
    texte = (RACINE / "compte.js").read_text(encoding="utf-8")
    url = re.search(r'var URL_PROJET = "([^"]+)"', texte)
    cle = re.search(r'var CLE_PUBLIQUE = "([^"]+)"', texte)
    if not url or not cle:
        sys.exit("URL du projet ou clé publique introuvable dans compte.js")
    return url.group(1).rstrip("/"), cle.group(1)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("fichier", nargs="?", help="rapport en Markdown")
    p.add_argument("--titre", help="titre du rapport (par défaut : sa première ligne)")
    p.add_argument("--resume", default="", help="synthèse affichée dans la liste")
    p.add_argument("--empreinte", action="store_true", help="affiche l'empreinte SHA-256 du jeton et s'arrête")
    a = p.parse_args()

    jeton = lit_jeton()
    if a.empreinte:
        print(hashlib.sha256(jeton.encode("utf-8")).hexdigest())
        return
    if not a.fichier:
        p.error("indiquez le fichier du rapport")
    contenu = pathlib.Path(a.fichier).read_text(encoding="utf-8")
    titre = a.titre or contenu.strip().splitlines()[0].lstrip("# ").strip()

    url, cle = config()
    corps = json.dumps({"jeton": jeton, "titre": titre, "resume": a.resume, "contenu": contenu}).encode("utf-8")
    req = urllib.request.Request(url + "/rest/v1/rpc/depose_rapport_routine", data=corps, method="POST",
                                 headers={"apikey": cle, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            print("Rapport déposé dans la base (n° %s) : %s" % (r.read().decode().strip(), titre))
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", "replace")
        if e.code == 404:
            sys.exit("La fonction depose_rapport_routine n'existe pas encore : relancez scripts/supabase.sql dans l'éditeur SQL de Supabase.")
        if "Jeton de la routine refusé" in detail:
            sys.exit("Jeton refusé : inscrivez son empreinte dans la base (python3 scripts/routine/depose-rapport.py --empreinte).")
        sys.exit("Dépôt refusé (HTTP %s) : %s" % (e.code, detail[:500]))
    except urllib.error.URLError as e:
        sys.exit("Base injoignable : %s" % e.reason)


if __name__ == "__main__":
    main()
