-- Index de la recherche du wiki : page « donnees-recherche » de wiki_pages (jamais affichée).
-- Tiré des fiches en ligne : titre, surtitre, et pour chaque section (s1, s2…) son titre et son texte.
-- En PostgreSQL, le premier quantificateur fixe la gourmandise de toute l'expression : d'où « +? ».
-- À relancer (execute_sql) après chaque dépôt ou retrait de fiche, et après toute correction faite en base.
with f as (
  select page, contenu from public.wiki_pages
  where page <> 'index' and page !~ '^(corrections|donnees)-'
), t as (
  select page, contenu,
    coalesce(substring(contenu from '<h1>(.*?)</h1>'), page) as titre,
    coalesce(substring(contenu from '<span class="surtitre">(.*?)</span>'), '') as rubrique
  from f
), s as (
  select t.page, m[1] as ancre, m[2] as titre, m[3] as corps
  from t, regexp_matches(t.contenu, '<section class="sec" id="(s[0-9]+?)"><h2>(.*?)</h2>(.*?)</section>', 'g') as m
  union all
  -- Fiche sans section : tout son texte, sans ancre.
  select t.page, '', '', substring(t.contenu from '<h1>.*$') from t
  where t.contenu !~ '<section class="sec" id="s[0-9]+">'
), n as (
  select page, ancre, titre,
    trim(regexp_replace(replace(replace(replace(replace(
      regexp_replace(regexp_replace(corps, '<(script|style)[^>]*>.*?</\1>', ' ', 'g'), '<[^>]+>', ' ', 'g'),
      '&nbsp;', ' '), '&amp;', '&'), '&lt;', '<'), '&gt;', '>'), '\s+', ' ', 'g')) as texte
  from s
), j as (
  select t.page, t.titre, t.rubrique,
    coalesce((select json_agg(json_build_array(n.ancre, regexp_replace(n.titre, '<[^>]+>', '', 'g'), n.texte) order by length(n.ancre), n.ancre)
              from n where n.page = t.page), '[]'::json) as sections
  from t
)
insert into public.wiki_pages (page, contenu, modifie_le)
select 'donnees-recherche',
  (select json_agg(json_build_object('p', page, 't', titre, 'r', rubrique, 's', sections) order by page) from j)::text,
  now()
on conflict (page) do update set contenu = excluded.contenu, modifie_le = excluded.modifie_le;
