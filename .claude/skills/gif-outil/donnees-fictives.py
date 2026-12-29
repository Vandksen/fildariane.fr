#!/usr/bin/env python3
"""Fabrique une copie du site aux données fictives, pour tourner les démos des pages réservées.

Usage : python3 donnees-fictives.py DOSSIER     (dossier de travail, hors du dépôt)
puis :  (cd DOSSIER; timeout 1200 python3 -m http.server 8770 --bind 127.0.0.1 &)

DOSSIER reçoit des liens vers les fichiers du site, sauf ce qui est réservé ou nominatif :
  prive/wiki, prive/mail-to-action, prive/guide-bnc : textes écrits pour la démo (rien du wiki,
      des modèles du cabinet ni du guide, qui est un document protégé) ;
  dvf : une commune inventée et des ventes inventées (les conditions d'utilisation des DVF
      interdisent de diffuser les ventes réelles dans une image publique) ;
  prive/minotaure : lien vers le moteur local s'il est présent.
Dépendance : reportlab et pdftotext, pour le faux guide.
"""
import html, json, os, random, re, subprocess, sys
from pathlib import Path

ICI = Path(__file__).resolve().parent
SITE = ICI.parents[2]
D = Path(sys.argv[1]).resolve()
assert SITE not in D.parents and D != SITE, "dossier de travail hors du dépôt"
D.mkdir(parents=True, exist_ok=True)
for f in SITE.iterdir():
    if f.name in ("prive", "dvf") or f.name.startswith("."): continue
    c = D / f.name
    if not c.is_symlink() and not c.exists(): c.symlink_to(f)
P = D / "prive"; P.mkdir(exist_ok=True)
if (SITE / "prive/minotaure").is_dir() and not (P / "minotaure").exists(): (P / "minotaure").symlink_to(SITE / "prive/minotaure")
def ecris(chemin, texte):
    chemin.parent.mkdir(parents=True, exist_ok=True); chemin.write_text(texte, encoding="utf-8")

# ---------- Ventes immobilières ----------
random.seed(7)
rues = ["RUE DES TILLEULS", "RUE DU MOULIN", "AVENUE DE LA GARE", "RUE DES ECOLES", "CHEMIN DU VERGER", "PLACE DU MARCHE", "RUE DE LA FONTAINE"]
lignes = []
for i in range(64):
    t = random.choice("MMMAAALT"); s = {"M": random.randint(78, 165), "A": random.randint(32, 96), "L": random.randint(40, 180), "T": 0}[t]
    m2 = {"M": 1950, "A": 2300, "L": 1400, "T": 0}[t] * random.uniform(.8, 1.22)
    terrain = random.randint(250, 1100) if t == "M" else random.randint(420, 1500) if t == "T" else 0
    prix = round((s * m2 if s else terrain * random.uniform(48, 85)) / 500) * 500
    pieces = max(1, round(s / 23)) if t in "MA" else 0
    lignes.append(f"88999|2026{random.randint(1,6):02d}{random.randint(1,28):02d}|V|{prix}|{t}|{s}|{pieces}|{1 if s else 0}|{terrain}|{random.randint(1,48)} {random.choice(rues)}|88999")
ecris(D / "dvf/communes.txt", f"88998|MIRABELLE-LE-HAUT|88|6\n88999|MIRABELLE-SUR-VIGNE|88|{len(lignes)}\n")
ecris(D / "dvf/88.txt", "\n".join(lignes) + "\n")
ecris(D / "dvf/meta.json", (SITE / "dvf/meta.json").read_text(encoding="utf-8"))

# ---------- Bibliothèque de mails ----------
def mail(cle, titre, tags, objet, corps, notes=""):
    return dict(cle=cle, titre=titre, tags=tags, objet=objet, corps=corps, destinataire="", notes=notes, pieces=[])
APPEL, FIN = "Bonjour Madame XXX, [ ou ] Bonjour Monsieur XXX,\n\n", "\n\nJe reste à votre disposition.\n\nCordialement,"
ecris(P / "mail-to-action/mails.json", json.dumps({"mails": [
    mail("releves-bancaires", "Relevés bancaires manquants", ["Tenue", "Relance"], "DOSSIER x Relevés bancaires manquants",
         APPEL + "Pour avancer sur la comptabilité de DOSSIER, il nous manque les relevés bancaires du dernier trimestre.\n\n10. Merci de les télécharger au format PDF depuis votre espace bancaire.\n20. Déposez-les dans votre espace client, un fichier par mois." + FIN),
    mail("justificatifs", "Justificatifs d'achats à fournir", ["Tenue", "Relance"], "DOSSIER x Justificatifs à fournir",
         APPEL + "Plusieurs paiements de DOSSIER n'ont pas de facture. Vous trouverez la liste en pièce jointe.\n\nSans facture, la TVA ne peut pas être déduite." + FIN),
    mail("rendez-vous-bilan", "Rendez-vous de présentation du bilan", ["Bilan", "Rendez-vous"], "DOSSIER x Présentation du bilan",
         APPEL + "Les comptes annuels de DOSSIER sont prêts. Je vous propose un rendez-vous d'une heure pour vous les présenter.\n\nQuelles sont vos disponibilités la semaine prochaine ?" + FIN),
    mail("pieces-bilan", "Pièces à préparer pour le bilan", ["Bilan", "Relance"], "DOSSIER x Pièces pour le bilan",
         APPEL + "Pour établir le bilan de DOSSIER, merci de préparer :\n\n10. L'inventaire des stocks à la clôture.\n20. Les factures reçues après la clôture.\n30. Les contrats signés dans l'année." + FIN),
    mail("avis-tva", "TVA du mois à payer", ["TVA"], "DOSSIER x TVA du mois", APPEL + "La déclaration de TVA de DOSSIER est prête. Le montant sera prélevé sur votre compte professionnel." + FIN),
    mail("bienvenue", "Bienvenue au cabinet", ["Entrée en relation"], "DOSSIER x Bienvenue", APPEL + "Nous sommes heureux de vous accompagner. Voici les premières étapes pour DOSSIER." + FIN),
    mail("embauche", "Première embauche : informations utiles", ["Social"], "DOSSIER x Embauche", APPEL + "Vous prévoyez une embauche chez DOSSIER. Voici les informations à nous transmettre avant l'arrivée du salarié." + FIN),
]}, ensure_ascii=False))

# ---------- Wiki : outils de la skill copie-notion, fiches écrites pour la démo ----------
W = D / ".wiki"
def fiche(cle, titre, categorie, groupe, sections, **k):
    corps, toc = "", ""
    for i, (t, h) in enumerate(sections, 1):
        corps += f'<section class="sec" id="s{i}"><h2>{html.escape(t)}</h2>{h}</section>\n'; toc += f"s{i}\t{t}\n"
    ecris(W / f"{cle}.corps.html", corps); ecris(W / f"{cle}.toc.tsv", toc)
    return dict(cle=cle, titre=titre, categorie=categorie, groupe=groupe, date_notion="01/12/2026", transfert=k.get("transfert", "2026-12-01"), resume=k.get("resume", ""), statut="Exemple", sections=sections)
ul = lambda *l: "<ul>" + "".join(f"<li>{x}</li>" for x in l) + "</ul>"
F = [
    fiche("notes-de-frais", "Notes de frais", "Saisie", "Achats", [
        ("Pièces à demander", "<p>Une note de frais sans justificatif n'est pas saisie.</p>" + ul("Le reçu ou la facture, lisible", "Le motif de la dépense", "Les personnes invitées, pour un repas d'affaires")),
        ("Saisie", "<p>Une écriture par note, à la date de la note. Le collaborateur est crédité, la charge et la TVA déductible sont débitées.</p>"),
        ("Points de contrôle", ul("Pas de dépense personnelle", "Pas de doublon avec la carte de la société", "TVA déduite seulement quand elle est récupérable")),
    ], resume="Les pièces à demander, la saisie et les points de contrôle.", transfert="2026-12-20"),
    fiche("factures-achats", "Factures d'achats", "Saisie", "Achats", [
        ("Avant la saisie", "<p>Vérifier le nom de la société, la date et le numéro de la facture.</p>"),
        ("Points de contrôle", ul("Une facture d'immobilisation ne passe pas en charge", "La note de frais du dirigeant n'est pas une facture fournisseur"))]),
    fiche("releves-bancaires", "Relevés bancaires", "Saisie", "Banque", [("Import", "<p>Importer le relevé, puis rapprocher le solde.</p>"), ("Écart de solde", "<p>Chercher d'abord une ligne en double.</p>")]),
    fiche("revision-annuelle", "Révision annuelle", "Clôture", "Bilan", [("Ordre des cycles", "<p>Trésorerie, achats, ventes, personnel, État, immobilisations, capitaux.</p>"), ("Note de synthèse", "<p>Un point, un constat, une suite à donner.</p>")]),
    fiche("cut-off", "Charges et produits à rattacher", "Clôture", "Bilan", [("Principe", "<p>Chaque charge est rattachée à l'exercice qu'elle concerne.</p>")]),
    fiche("accueil-client", "Accueil d'un nouveau client", "Relation client", "Entrée", [("Premier rendez-vous", "<p>Présenter l'équipe, le calendrier et l'espace client.</p>"), ("Pièces", "<p>Statuts, pièce d'identité, derniers comptes annuels.</p>")]),
    fiche("fin-de-mission", "Fin de mission", "Relation client", "Sortie", [("Restitution", "<p>Rendre les documents au client et préparer le dossier de reprise.</p>")]),
]
ecris(W / "fiches.json", json.dumps(F, ensure_ascii=False))
subprocess.run([sys.executable, str(ICI.parent / "copie-notion/outils/construire.py"), str(W)], check=True)
for f in (W / "sortie").glob("*.html"): ecris(P / "wiki" / f.name, f.read_text(encoding="utf-8"))
nu = lambda h: re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", h)).strip()
ecris(P / "wiki/donnees-recherche.html", json.dumps([dict(p=f["cle"], t=f["titre"], r=f["categorie"] + " · " + f["groupe"], s=[[f"s{i}", t, nu(h)] for i, (t, h) in enumerate(f["sections"], 1)]) for f in F], ensure_ascii=False))

# ---------- Guide fiscal BNC : un faux guide, de même forme ----------
from reportlab.pdfgen import canvas
from reportlab.lib.utils import simpleSplit
G = P / "guide-bnc"; G.mkdir(parents=True, exist_ok=True)
CHAP = [("Recettes", [("Recettes encaissées", "En comptabilité de trésorerie, une recette compte à la date de son encaissement."), ("Provisions reçues", "Une somme reçue d'avance est une recette de l'année où elle est encaissée.")]),
        ("Dépenses", [("Conditions de déduction", "Une dépense est déduite si elle est nécessaire à l'activité, payée dans l'année et justifiée."), ("Achats et petit matériel", "Le petit outillage de faible valeur peut passer directement en dépense.")]),
        ("Véhicule", [("Frais réels", "Les frais réels sont retenus à hauteur de l'usage professionnel du véhicule."), ("Barème kilométrique", "Le barème s'applique aux kilomètres professionnels, avec un relevé des trajets. Le choix vaut pour l'année entière.")]),
        ("Repas", [("Frais de repas pris seul", "Les frais de repas se déduisent dans une limite fixée chaque année, avec une facture."), ("Repas d'affaires", "Pour un repas d'affaires, notez le nom des invités et le motif sur la facture.")]),
        ("Local professionnel", [("Loyer", "Le loyer du local est une dépense de l'année où il est payé."), ("Partie du domicile", "Seule la surface réservée à l'activité est retenue.")]),
        ("Immobilisations", [("Registre", "Les biens affectés à l'activité figurent au registre des immobilisations."), ("Amortissement", "Le bien est amorti sur sa durée d'utilisation.")])]
pdf = G / "guide-bnc-2026.pdf"; c = canvas.Canvas(str(pdf), pagesize=(595.28, 841.89)); H = 841.89
def ligne(x, y, t, police="Helvetica", taille=10.5, coul=(.12, .14, .2)): c.setFillColorRGB(*coul); c.setFont(police, taille); c.drawString(x, H - y, t)
BLEU = (.07, .21, .86)
c.setFillColorRGB(*BLEU); c.rect(0, 0, 596, 842, fill=1, stroke=0)
ligne(60, 330, "Guide de démonstration", "Helvetica-Bold", 34, (1, 1, 1)); ligne(60, 366, "Bénéfices non commerciaux, texte fictif", "Helvetica", 17, (1, 1, 1)); c.showPage()
ligne(60, 90, "Sommaire", "Helvetica-Bold", 24, BLEU)
for i, (t, _) in enumerate(CHAP): ligne(60, 140 + 28 * i, t, taille=13); ligne(510, 140 + 28 * i, str(i + 1), taille=13)
c.showPage()
som, paras, index, numeros, n = [[0, "Sommaire", 2, None]], {}, [], [None, None], 0
SUITE = ["Ce paragraphe est un texte de démonstration : il montre la présentation de la page et la recherche, sans reprendre le guide.",
         "Conservez les pièces dans l'ordre des dates. Notez le numéro de la pièce dans le livre-journal, puis rapprochez le total du mois avec le relevé bancaire."]
for i, (t, pars) in enumerate(CHAP):
    page = i + 3; numeros.append(i + 1); som.append([0, t, page, 70]); ligne(60, 90, t, "Helvetica-Bold", 24, BLEU); y = 135
    for s, texte in pars:
        n += 1; som.append([1, s, page, y - 14]); ligne(60, y, s, "Helvetica-Bold", 14); y += 26
        paras[str(n)] = [page, y - 10]; index.append([s, "", str(n), [n]]); ligne(60, y, str(n), "Helvetica-Bold", 11, BLEU)
        for bloc in [texte] + SUITE:
            for l in simpleSplit(bloc, "Helvetica", 11.5, 440): ligne(88, y, l, taille=11.5); y += 17
            y += 8
        y += 22
    ligne(60, 805, f"GUIDE DE DÉMONSTRATION | {i + 1}", taille=8, coul=(.5, .5, .5)); c.showPage()
c.save()
textes = subprocess.run(["pdftotext", str(pdf), "-"], capture_output=True, check=True).stdout.decode().replace("’", "'").split("\f")[:len(numeros)]
ecris(G / "guide-bnc-donnees.json", json.dumps(dict(pages=[re.sub(r"\n+", "\n", t).strip() for t in textes], numeros=numeros, sommaire=som, paragraphes=paras, index=index), ensure_ascii=False))
print("ok :", D)
