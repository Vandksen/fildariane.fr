# Icônes au trait (24 x 24) du wiki : noms neutres, aucune donnée du wiki ici.
# La catégorie Notion d'une fiche choisit son icône par mots-clés (voir icone_categorie).
ICONES = {
 'accueil':    '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
 'rubriques':  '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
 'fiche':      '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 12h7M9 16h5"/>',
 'clavier':    '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h1M10 10h1M14 10h1M7 14h10"/>',
 'loupe':      '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/><path d="M8.5 11l2 2 3.5-3.5"/>',
 'presse':     '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="M8.5 12.5l2 2 4.5-4.5"/>',
 'livre':      '<path d="M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4z"/><path d="M8 9h8M8 13h6"/>',
 'boussole':   '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
 'ampoule':    '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z"/>',
 'bulle':      '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
 'porte':      '<path d="M4 21V4h10v17"/><path d="M14 8h6v13"/><circle cx="11" cy="13" r=".8"/><path d="M2 21h20"/>',
 'chapeau':    '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',
 'ecran':      '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
 'groupe':     '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M15 14.5c3 0 6 1.8 6 5.5"/>',
 'dossier':    '<path d="M3 6h6l2 2h10v11H3z"/>',
}
# Mots-clés du vocabulaire comptable courant -> icône. Première correspondance retenue, sinon « dossier ».
MOTS = [
 ('saisie', 'clavier'), ('revue', 'loupe'), ('révision', 'presse'), ('revision', 'presse'),
 ('déclaration', 'fiche'), ('declaration', 'fiche'), ('juridique', 'livre'), ('comptes', 'livre'),
 ('particulier', 'boussole'), ('conseil', 'ampoule'), ('communication', 'bulle'),
 ('boarding', 'porte'), ('notion', 'chapeau'), ('formation', 'chapeau'), ('logiciel', 'ecran'), ('interne', 'groupe'),
]
def icone_categorie(categorie):
    c = (categorie or '').lower()
    for mot, nom in MOTS:
        if mot in c: return nom
    return 'dossier'
def svg(nom, taille=20):
    return (f'<svg class="ico" width="{taille}" height="{taille}" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
            f'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ICONES.get(nom, ICONES["dossier"])}</svg>')
