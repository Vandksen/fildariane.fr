# Déclarations CA3 fictives (MIRABELLE ENTREPRISE, janvier à mars 2026) pour le GIF de recap-ca3.
# Présentation du récapitulatif imprimé depuis impots.gouv.fr. Usage : python3 document.py
import os
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

MOIS = [
  ("Janvier 2026", 125000, (100000, 20000), (25000, 2500), 22500, 1200, 4300, 5500, 17000),
  ("Février 2026", 98400, (80000, 16000), (18400, 1840), 17840, 0, 3950, 3950, 13890),
  ("Mars 2026", 141200, (120000, 24000), (21200, 2120), 26120, 2400, 5120, 7520, 18600),
]
def f(n): return "{:,}".format(n).replace(",", " ")

c = canvas.Canvas(os.path.join(os.path.dirname(os.path.abspath(__file__)), "document.pdf"), pagesize=A4)
W, H = A4
for (per, a1, b08, b9b, l16, l19, l20, l23, td) in MOIS:
    y = H - 60
    c.setFont("Helvetica-Bold", 13); c.drawString(50, y, "N° 3310-CA3"); y -= 18
    c.setFont("Helvetica", 10); c.drawString(50, y, "Taxe sur la valeur ajoutée et taxes assimilées"); c.drawString(330, y, "Régime du réel normal – mini réel"); y -= 26
    c.drawString(50, y, "Dénomination : MIRABELLE ENTREPRISE"); y -= 15
    c.drawString(50, y, "N° SIRET : 123 456 789 00012"); y -= 15
    c.drawString(50, y, "Période d'imposition : " + per); y -= 30
    def titre(t):
        global y
        c.setFont("Helvetica-Bold", 10); c.drawString(50, y, t); c.setFont("Helvetica", 10); y -= 20
    def ligne(n, lib, *m):
        global y
        c.drawString(50, y, n); c.drawString(80, y, lib)
        xs = [430, 520] if len(m) == 2 else [520]
        for x, v in zip(xs, m): c.drawRightString(x + 30, y, f(v))
        c.setLineWidth(0.3); c.line(50, y - 5, W - 40, y - 5); y -= 19
    titre("A  MONTANT DES OPÉRATIONS RÉALISÉES")
    ligne("A1", "Ventes, prestations de services", a1)
    y -= 10; titre("B  DÉCOMPTE DE LA TVA À PAYER")
    c.setFont("Helvetica-Oblique", 9); c.drawRightString(460, y, "Base hors taxe"); c.drawRightString(550, y, "Taxe due"); c.setFont("Helvetica", 10); y -= 18
    ligne("08", "Taux normal 20 %", *b08)
    ligne("9B", "Taux réduit 10 %", *b9b)
    ligne("16", "Total de la TVA brute due (lignes 08 à 5B)", l16)
    if l19: ligne("19", "Biens constituant des immobilisations", l19)
    ligne("20", "Autres biens et services", l20)
    ligne("23", "Total TVA déductible (lignes 19 à 2C)", l23)
    ligne("TD", "TVA due (ligne 16 - ligne 23)", td)
    ligne("28", "TVA nette due (ligne TD - ligne X5)", td)
    ligne("32", "Total à payer", td)
    c.showPage()
c.save()
