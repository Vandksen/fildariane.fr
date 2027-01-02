# Convertit une page Notion (sortie de l'outil notion-fetch, enregistrée telle quelle) en corps HTML du wiki.
# Usage : python3 convertir.py page.notion.md corps.html sommaire.tsv
# Ce qui reste dans Notion n'est pas mentionné : pièces jointes, captures, vidéos, sous-pages, bases intégrées,
# blocs synchronisés d'autres pages ; les liens vers des pages Notion deviennent du texte simple.
import re, sys, html, urllib.parse
src = open(sys.argv[1]).read()
body = src.split('<content>',1)[1].rsplit('</content>',1)[0]
lines = body.split('\n')
PLAT = '<toggle heading="h1">' not in body
# Page dont les titres de niveau 1 sont des « # » (au moins deux) : chacun devient une section du sommaire.
TITRE1 = len(re.findall(r'(?m)^# ', body)) >= 2
if TITRE1: PLAT = False
out = []; toc = []; stack = []
in_list = None
in_td = False  # dans une cellule de tableau : pas de liste Markdown
def inline(s):
    s = re.sub(r'<span color="([a-z_]+)">', r'<span class="c-\1">', s)
    s = re.sub(r'<mention url="[^"]*">(.*?)</mention>', r'\1', s)  # page non copiée : texte seul
    s = re.sub(r'\s*<mention[^>]*/>', '', s)  # page introuvable : rien
    s = re.sub(r'<file source="[^"]*"\s*/>', '', s)
    s = re.sub(r'<image source="[^"]*"\s*/>', '', s)
    s = re.sub(r'<video source="[^"]*"\s*/>', '', s)
    s = re.sub(r'<unknown [^>]*/>', '', s)
    s = re.sub(r'\[([^\]]+)\]\((https?://[^)]+)\)', r'<a class="externe" href="\2" target="_blank" rel="noopener">\1 ↗</a>', s)
    s = re.sub(r'\[([^\]]+)\]\((/p/[^)]+)\)', r'\1', s)  # page non copiée : texte seul
    s = re.sub(r'\\([\\`*_{}\[\]()#+\-.!|~<>$])', r'\1', s)  # échappements Markdown de Notion
    return s
def close_list():
    global in_list
    if in_list: out.append('</li></%s>' % in_list); in_list = None
i = 0; n = len(lines); sec = 0
while i < n:
    raw = lines[i]; l = raw.strip(); i += 1
    if not l or l == '<p />' or l in ('<table>','</table>') and False: 
        continue
    if l.startswith('```'):
        close_list(); bloc = []
        while i < n and not lines[i].strip().startswith('```'):
            bloc.append(lines[i].rstrip()); i += 1
        i += 1
        out.append('<pre class="code">' + html.escape('\n'.join(bloc)) + '</pre>'); continue
    m = re.match(r'<h([1-3])>$', l)
    if m:
        close_list(); titre = []
        while i < n and lines[i].strip() != '</h%s>' % m.group(1):
            titre.append(lines[i].strip()); i += 1
        i += 1
        out.append('<h%d>%s</h%d>' % (int(m.group(1)) + 2, inline(' '.join(titre).strip()), int(m.group(1)) + 2)); continue
    m = re.match(r'# (.*)', l)
    if m and TITRE1 and stack in ([], ['section']):
        close_list()
        if stack: out.append('</section>'); stack.pop()
        sec += 1; sid = 's%d' % sec; title = inline(m.group(1))
        toc.append((sid, re.sub('<[^>]+>','',title)))
        out.append(f'<section class="sec" id="{sid}"><h2>{title}</h2>'); stack.append('section'); continue
    m = re.match(r'# (.*)', l)
    if m: close_list(); out.append(f'<h3>{inline(m.group(1))}</h3>'); continue
    if l.startswith('|') and l.endswith('|'):
        close_list(); rangs = [l]
        while i < n and lines[i].strip().startswith('|') and lines[i].strip().endswith('|'):
            rangs.append(lines[i].strip()); i += 1
        cellules = lambda r: [c.strip() for c in re.split(r'(?<!\\)\|', r[1:-1])]
        sep = len(rangs) > 1 and all(re.fullmatch(r':?-{2,}:?', c) for c in cellules(rangs[1]))
        out.append('<div class="tableau"><table%s>' % (' class="entete"' if sep else ''))
        for k, r in enumerate(rangs):
            if sep and k == 1: continue
            out.append('<tr>' + ''.join('<td>%s</td>' % inline(c) for c in cellules(r)) + '</tr>')
        out.append('</table></div>'); continue
    if l == '<quote>': close_list(); out.append('<blockquote class="citation">'); continue
    if l == '</quote>': close_list(); out.append('</blockquote>'); continue
    m = re.match(r'<toggle(?: heading="h(\d)")?>$', l)
    if m:
        close_list()
        lvl = m.group(1); title = inline(lines[i].strip()); i += 1
        if lvl == '1' and not any(t=='details' for t in stack):
            if TITRE1 and stack == ['section']: out.append('</section>'); stack.pop()  # pas de section dans une section « # »
            sec += 1; sid = 's%d' % sec
            toc.append((sid, re.sub('<[^>]+>','',title)))
            out.append(f'<section class="sec" id="{sid}"><h2>{title}</h2>'); stack.append('section')
        else:
            did=''
            if lvl == '2':
                sec += 1; did = ' id="s%d"' % sec; toc.append(('s%d' % sec, '  ' + re.sub('<[^>]+>','',title)))
            out.append(f'<details class="tg tg{lvl or 0}"{did}><summary><span>{title}</span></summary><div class="tg-body">'); stack.append('details')
        continue
    if l == '</toggle>':
        close_list(); t = stack.pop()
        out.append('</section>' if t == 'section' else '</div></details>'); continue
    if l == '<tabs>': close_list(); out.append('<div class="onglets">'); continue
    if l == '</tabs>': close_list(); out.append('</div>'); continue
    m = re.match(r'<tab(?: [^>]*)?>$', l)
    if m:
        close_list()
        if re.match(r'<toggle[ >]', lines[i].strip()):  # onglet qui commence par un dépliant : le titre du dépliant sert d'intitulé
            label = re.sub('<[^>]+>','',lines[i+1].strip())
        else:
            label = re.sub('<[^>]+>','',lines[i].strip()); i += 1
        out.append(f'<div class="onglet" data-label="{html.escape(label)}">'); continue
    if l == '</tab>': close_list(); out.append('</div>'); continue
    m = re.match(r'<callout[^>]*>$', l)
    if m: close_list(); out.append('<aside class="encadre">'); continue
    if l == '</callout>': close_list(); out.append('</aside>'); continue
    if re.match(r'<synced-block-reference [^>]*notice=', l) and l.endswith('</synced-block-reference>') or (re.match(r'<synced-block-reference [^>]*notice=', l)):
        close_list(); pass
        if not l.endswith('</synced-block-reference>'):
            # skip until closing
            depth = 1
            while i < n and depth:
                if lines[i].strip().startswith('<synced-block-reference'): depth += 1
                if '</synced-block-reference>' in lines[i]: depth -= 1
                i += 1
        continue
    if re.match(r'</?synced-block', l):
        l2 = re.sub(r'</?synced-block(-reference)?[^>]*>', '', l).strip()
        if not l2: continue
        l = l2
    if l.startswith('<database'):
        close_list(); pass; continue
    if l.startswith('<page url'):
        close_list(); title = lines[i].strip(); i += 1
        while i < n and lines[i].strip() != '</page>': i += 1
        i += 1
        continue  # sous-page non copiée : pas affichée
    if l.startswith('<table-of-contents'): continue  # le wiki a son propre sommaire
    if l.startswith('<table'):
        close_list(); hdr = 'header-row="true"' in l
        out.append('<div class="tableau"><table%s>' % (' class="entete"' if hdr else '')); continue
    if l == '</table>': out.append('</table></div>'); continue
    if l == '</td>': close_list(); in_td = False; out.append(l); continue
    if l in ('<tr>','</tr>'): out.append(l); continue
    if l == '<td>': close_list(); in_td = True; out.append('<td>'); continue
    if l == '---': close_list(); out.append('<hr>'); continue
    m = re.match(r'(#{2,4}) (.*)', l)
    if m and PLAT and len(m.group(1)) == 2 and stack in ([], ['section']):
        # Page sans dépliants de titre 1 : ses titres « ## » deviennent les sections du sommaire.
        close_list()
        if stack: out.append('</section>'); stack.pop()
        sec += 1; sid = 's%d' % sec; title = inline(m.group(2))
        toc.append((sid, re.sub('<[^>]+>','',title)))
        out.append(f'<section class="sec" id="{sid}"><h2>{title}</h2>'); stack.append('section'); continue
    if m:
        close_list(); h = {2:3,3:4,4:5}[len(m.group(1))]; out.append(f'<h{h}>{inline(m.group(2))}</h{h}>'); continue
    if l in ('<ol>','</ol>','<ul>','</ul>','</li>'): close_list(); out.append(l); continue
    m = re.match(r'<li(?: color="([a-z_]+)")?>$', l)
    if m: out.append('<li class="c-%s">' % m.group(1) if m.group(1) else '<li>'); continue
    if l in ('<p>','</p>'): continue  # paragraphe Notion à sauts de ligne : ses lignes deviennent des paragraphes
    l = re.sub(r'^- \[ \] ', '- ☐ ', l); l = re.sub(r'^- \[x\] ', '- ☑ ', l)
    if in_td and re.match(r'(- |\d+\. )', l): out.append(f'<p>{inline(l)}</p>'); continue
    m = re.match(r'- (.*)', l); m2 = re.match(r'\d+\. (.*)', l)
    if (m or m2) and not raw.startswith('  '):
        tag = 'ul' if m else 'ol'
        if in_list != tag: close_list(); out.append(f'<{tag}><li>'); in_list = tag
        else: out.append('</li><li>')
        out.append(inline((m or m2).group(1))); continue
    if raw.startswith('  ') and in_list:
        if l.startswith('- '): out.append('<div class="sous-puce">' + inline(l[2:]) + '</div>')
        elif re.match(r'\d+\. ', l): out.append('<div class="sous-puce sous-num">' + inline(re.sub(r'^\d+\. ', '', l)) + '</div>')
        else: out.append(inline(l))
        continue
    close_list()
    l = re.sub(r'^(<br\s*/?>\s*)+', '', l)  # saut de ligne en tête : ligne normale
    if not l: continue
    if (l.startswith('<td') or l.startswith('<')) and not re.match(r'<(b|i|u|s|em|strong|span|code|a)[ >]', l):
        out.append(inline(l)); continue
    out.append(f'<p>{inline(l)}</p>')
close_list()
while stack:
    out.append('</section>' if stack.pop()=='section' else '</div></details>')
corps = '\n'.join(out)
# Nettoyage, jusqu'à stabilité : paragraphes, encadrés, listes, dépliants et sections restés vides,
# tableaux vides, séparateur collé à une section (qui a déjà son filet).
VIDE = r'(?:\s|<br\s*/?>)*'
while True:
    avant = corps
    corps = re.sub(r'<p>' + VIDE + r'</p>', '', corps)
    corps = re.sub(r'<aside class="encadre">' + VIDE + r'(?:<hr>' + VIDE + r')*</aside>', '', corps)
    # Encadré réduit à un titre suivi d'un séparateur : son contenu est resté dans Notion.
    corps = re.sub(r'<aside class="encadre">' + VIDE + r'<b>[^<]*</b>' + VIDE + r'(?:<hr>' + VIDE + r')+</aside>', '', corps)
    corps = re.sub(r'<li[^>]*>' + VIDE + r'</li>', '', corps)
    corps = re.sub(r'<(ul|ol)>' + VIDE + r'</\1>', '', corps)
    corps = re.sub(r'<details class="tg[^"]*"[^>]*><summary><span>[^<]*</span></summary><div class="tg-body">' + VIDE + r'</div></details>', '', corps)
    corps = re.sub(r'<section class="sec" id="s\d+"><h2>[^<]*</h2>' + VIDE + r'(?:<hr>' + VIDE + r')*</section>', '', corps)
    corps = re.sub(r'<div class="tableau"><table[^>]*>' + VIDE + r'(?:</?tr>' + VIDE + r')*</table></div>', '', corps)
    corps = re.sub(r'<div class="onglet" data-label="[^"]*">' + VIDE + r'</div>', '', corps)
    corps = re.sub(r'<div class="onglets">' + VIDE + r'</div>', '', corps)
    corps = re.sub(r'(</section>)\s*<hr>', r'\1', corps)
    corps = re.sub(r'<hr>\s*(<section)', r'\1', corps)
    corps = re.sub(r'\n{2,}', '\n', corps)
    if corps == avant: break
toc = [(a, b) for a, b in toc if ('id="%s"' % a) in corps]
# Encadré d'une base Notion intégrée (titre seul, puis filet) : vide une fois copié, il est retiré.
corps = re.sub(r'(<hr>\s*)?<aside class="encadre">\s*(?:<h4>[^<]{0,60}</h4>|<p><b>[^<]{0,60}</b></p>)\s*<hr>\s*</aside>\s*', '', corps)
open(sys.argv[2], 'w').write(corps)
open(sys.argv[3], 'w').write('\n'.join(f'{a}\t{b}' for a, b in toc))
print('ok', len(corps), 'caractères,', len(toc), 'entrées au sommaire')
