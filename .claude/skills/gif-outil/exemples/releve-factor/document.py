# Relevés de factor fictifs (SAS MARCHAL GLOBAL) pour la démo : compte courant et fonds de garantie.
# Usage : python3 document.py  (écrit document.pdf et fdg.pdf à côté)
import os
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4, landscape
ICI = os.path.dirname(os.path.abspath(__file__))
def eu(c):
    s = "{:,.2f}".format(abs(c) / 100); return s.replace(",", "X").replace(".", ",").replace("X", ".")
def solde(c): return eu(c) + ("DB" if c < 0 else "")
def releve(nom, titre, code, precedent, lignes):
    c = canvas.Canvas(os.path.join(ICI, nom), pagesize=landscape(A4), invariant=1)
    y = [540]
    def e(t, gras=False): c.setFont("Courier-Bold" if gras else "Courier", 10.5); c.drawString(36, y[0], t); y[0] -= 19
    e("%-34s Pays : FRANCE      Devise : EUR      %s" % (titre, code), True)
    e("Relevé numéro 59 du 30/09/26 Domestique"); y[0] -= 6
    e("%-9s%-14s%-38s%-10s%14s%14s%14s" % ("Date", "Pièce", "Libellé", "Valeur", "Débit", "Crédit", "Solde"), True)
    s = precedent
    e("%-99s%14s" % ("31/08/26 SOLDE DU PRECEDENT RELEVE", solde(s)))
    for j, piece, lib, d, cr in lignes:
        s += round(cr * 100) - round(d * 100)
        e("%-9s%-14s%-38s%-10s%14s%14s%14s" % (j + "/09/26", piece, lib, j + "/09/26", eu(round(d * 100)) if d else "", eu(round(cr * 100)) if cr else "", solde(s)))
    e("%-99s%14s" % ("SOLDE DU RELEVE", solde(s)), True)
    c.save()
A, B = "260909000200", "260923000250"
releve("document.pdf", "RELEVES COMPTE COURANT", "CCV", -4800, [
    ("02", "260902000101", "Accès Internet transactionnel", 40, 0), ("02", "260902000101", "TVA sur Comm. Prestation de Service", 8, 0),
    ("09", A, "Achat factures", 0, 100000), ("09", A, "Avoirs", 200, 0), ("09", A, "Virement Fonds De Garantie S/Achat", 9980, 0),
    ("09", A, "Virement Réserve URSSAF sur Achat", 7984, 0), ("09", A, "Commission d'affacturage", 185, 0), ("09", A, "TVA sur Achat", 37, 0),
    ("09", A, "Virement en votre faveur", 80000, 0),
    ("23", B, "Achat factures", 0, 60000), ("23", B, "Virement Fonds De Garantie S/Achat", 6000, 0), ("23", B, "Virement Réserve URSSAF sur Achat", 4800, 0),
    ("23", B, "Commission d'affacturage", 111, 0), ("23", B, "TVA sur Achat", 22.2, 0), ("23", B, "Virement en votre faveur", 48000, 0),
    ("30", "260930000300", "Forfait comptes acheteurs", 15, 0), ("30", "260930000300", "TVA sur Comm. Prestation de Service", 3, 0)])
releve("fdg.pdf", "FONDS DE GARANTIE", "FDG", 1500000, [("09", A, "Virement Fonds De Garantie S/Achat", 0, 9980), ("23", B, "Virement Fonds De Garantie S/Achat", 0, 6000)])
