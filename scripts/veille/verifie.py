#!/usr/bin/env python3
"""Veille : vérifie la forme de veille.json avant publication (python3 scripts/veille/verifie.py)."""
import json
import os
import re
import sys

RACINE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LIBELLES = ("Ce qui change :", "Qui est concerné :", "À partir de quand :", "À faire au cabinet :")
erreurs = []


def err(ou, msg):
    erreurs.append(f"{ou} : {msg}")


d = json.load(open(os.path.join(RACINE, "veille.json"), encoding="utf-8"))
if not isinstance(d.get("jours"), list):
    sys.exit("veille.json : « jours » doit être une liste")
dates = [j.get("date") for j in d["jours"]]
if dates != sorted(dates, reverse=True) or len(set(dates)) != len(dates):
    err("jours", "dates non uniques ou pas dans l'ordre décroissant")
if len(dates) > 90:
    err("jours", f"{len(dates)} jours, 90 au plus")
ids = set()
for j in d["jours"]:
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", j.get("date") or ""):
        err(j.get("date"), "date invalide")
    fiches = j.get("fiches", [])
    if len(fiches) > 7:
        err(j["date"], f"{len(fiches)} fiches, 7 au plus")
    for f in fiches:
        ou = f"{j['date']} / {f.get('id')}"
        if not f.get("id") or f["id"] in ids:
            err(ou, "id absent ou en double")
        ids.add(f.get("id"))
        if f.get("theme") not in ("Comptabilité", "Fiscalité", "Juridique", "Rémunération"):
            err(ou, "theme : Comptabilité, Fiscalité, Juridique ou Rémunération")
        if f.get("impact") not in ("fort", "suivre", "info"):
            err(ou, "impact : fort, suivre ou info")
        if not f.get("etiquette"):
            err(ou, "etiquette absente")
        if not f.get("titre") or len(f["titre"]) > 140:
            err(ou, "titre absent ou trop long")
        lignes = f.get("lignes", [])
        if len(lignes) != 4:
            err(ou, "il faut exactement 4 lignes")
        else:
            for l, lib in zip(lignes, LIBELLES):
                if not l.startswith(lib):
                    err(ou, f"la ligne doit commencer par « {lib} »")
                if len(l) > 260:
                    err(ou, f"ligne trop longue ({len(l)} caractères)")
        for cle in ("source", "officiel"):
            v = f.get(cle)
            if cle == "officiel" and v is None:
                continue
            if not isinstance(v, dict) or not v.get("nom") or not str(v.get("url", "")).startswith("https://"):
                err(ou, f"{cle} : nom et adresse https:// attendus")
if erreurs:
    sys.exit("\n".join(erreurs))
print(f"veille.json valide : {len(d['jours'])} jours, {len(ids)} fiches")
