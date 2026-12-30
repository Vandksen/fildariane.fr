-- Mini-outils — comptes et accès aux outils PRO (Supabase).
-- À coller une fois dans l'éditeur SQL du projet Supabase (SQL Editor > New query > Run).
-- Le script peut être relancé sans risque : il ne supprime aucune donnée.
--
-- Fonctionnement :
--   * la connexion se fait par lien magique (Supabase Auth) ; l'inscription est libre ;
--   * chaque utilisateur a une ligne dans « comptes », créée automatiquement à sa première connexion ;
--   * « acces » liste les outils PRO ouverts à chaque compte : une ligne = un accès ;
--   * seul un compte « admin » peut voir tous les comptes, donner ou retirer un accès, bloquer
--     ou supprimer un compte, nommer ou retirer un autre administrateur (page admin.html du site) ;
--     les autres ne voient que leur propre compte et leurs accès ;
--   * le premier administrateur se nomme à la main (dernière section du script) ; les suivants se
--     nomment depuis admin.html (definit_admin). Personne ne peut se retirer soi-même le rôle, et
--     la base refuse de retirer le dernier administrateur ;
--   * « journal » garde la trace de chaque action (compte créé, accès ouvert ou fermé, blocage,
--     suppression, invitation, annonce d'un outil, administrateur nommé ou retiré) et de chaque
--     connexion ; seul un administrateur peut le lire.
-- Les règles ci-dessous (RLS) sont appliquées par la base elle-même : la clé publique du site
-- ne permet rien de plus.

create table if not exists public.comptes (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  admin boolean not null default false,
  bloque boolean not null default false,     -- compte bloqué par l'administrateur : plus aucun outil PRO
  cree_le timestamptz not null default now()
);
-- Colonne ajoutée à la version 1.39.0 (bases créées avant).
alter table public.comptes add column if not exists bloque boolean not null default false;

create table if not exists public.acces (
  compte uuid not null references public.comptes (id) on delete cascade,
  outil text not null,                       -- nom de la page sans « .html », par ex. ventes-immobilieres
  donne_le timestamptz not null default now(),
  primary key (compte, outil)
);

alter table public.comptes enable row level security;
alter table public.acces enable row level security;

-- Le compte connecté est-il administrateur ? (fonction « security definer » : elle lit la table
-- sans repasser par les règles, ce qui évite qu'une règle s'appelle elle-même.)
create or replace function public.est_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.comptes where id = (select auth.uid()) and admin);
$$;

-- Le compte connecté est-il bloqué ?
create or replace function public.est_bloque()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.comptes where id = (select auth.uid()) and bloque);
$$;

-- Une ligne de « comptes » pour chaque nouvel utilisateur.
create or replace function public.nouveau_compte()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.comptes (id, email) values (new.id, new.email) on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists nouveau_compte on auth.users;
create trigger nouveau_compte after insert on auth.users
  for each row execute function public.nouveau_compte();

-- Comptes déjà inscrits avant la pose du déclencheur.
insert into public.comptes (id, email)
  select id, email from auth.users where email is not null
  on conflict (id) do nothing;

-- Règles d'accès. Aucune règle de modification sur « comptes » : personne ne peut se nommer
-- administrateur depuis le site.
drop policy if exists "comptes : lire le sien, ou tous pour un admin" on public.comptes;
create policy "comptes : lire le sien, ou tous pour un admin" on public.comptes
  for select to authenticated
  using (id = (select auth.uid()) or (select public.est_admin()));

drop policy if exists "acces : lire les siens, ou tous pour un admin" on public.acces;
create policy "acces : lire les siens, ou tous pour un admin" on public.acces
  for select to authenticated
  using ((compte = (select auth.uid()) and not (select public.est_bloque())) or (select public.est_admin()));

drop policy if exists "acces : donner, admin seulement" on public.acces;
create policy "acces : donner, admin seulement" on public.acces
  for insert to authenticated
  with check ((select public.est_admin()));

drop policy if exists "acces : retirer, admin seulement" on public.acces;
create policy "acces : retirer, admin seulement" on public.acces
  for delete to authenticated
  using ((select public.est_admin()));

revoke all on public.comptes, public.acces from anon, authenticated;
grant select on public.comptes to authenticated;
grant select, insert, delete on public.acces to authenticated;
revoke execute on function public.nouveau_compte() from public, anon, authenticated;

-- Bloquer ou débloquer un compte (page admin.html). Un compte bloqué peut encore se connecter,
-- mais la base ne lui rend plus aucun accès : tous les outils PRO lui restent fermés.
-- Un administrateur ne peut pas être bloqué.
create or replace function public.bloque_compte(cible uuid, bloquer boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.est_admin() then
    raise exception 'Réservé à l''administrateur' using errcode = '42501';
  end if;
  if exists (select 1 from public.comptes where id = cible and admin) then
    raise exception 'Un administrateur ne peut pas être bloqué';
  end if;
  update public.comptes set bloque = bloquer where id = cible;
end;
$$;

-- Supprimer un compte (page admin.html) : l'utilisateur, sa ligne de « comptes » et ses accès
-- disparaissent. Inscription libre : la même adresse peut se réinscrire, sans aucun accès ;
-- pour écarter quelqu'un durablement, le bloquer. Un administrateur ne peut pas être supprimé.
create or replace function public.supprime_compte(cible uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.est_admin() then
    raise exception 'Réservé à l''administrateur' using errcode = '42501';
  end if;
  if exists (select 1 from public.comptes where id = cible and admin) then
    raise exception 'Un administrateur ne peut pas être supprimé';
  end if;
  delete from auth.users where id = cible;
  delete from public.comptes where id = cible;   -- au cas où il n'y aurait plus d'utilisateur derrière
end;
$$;

revoke execute on function public.bloque_compte(uuid, boolean), public.supprime_compte(uuid) from public, anon;
grant execute on function public.bloque_compte(uuid, boolean), public.supprime_compte(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Journal des actions (version 1.41.0) : qui a fait quoi, et quand. Il est tenu par la base
-- elle-même (déclencheurs ci-dessous) : une action faite ailleurs que sur admin.html, dans
-- l'éditeur SQL par exemple, y figure aussi. Les adresses sont recopiées en clair : une ligne
-- reste lisible après la suppression du compte. Seul un administrateur peut le lire ; personne
-- ne peut le modifier depuis le site.
--   action : compte_cree, compte_supprime, compte_bloque, compte_debloque, acces_ouvert,
--            acces_ferme, invitation, connexion, admin_nomme, admin_retire, annonce (outil PRO
--            présenté par mail).
-- ---------------------------------------------------------------------------------------------
create table if not exists public.journal (
  id bigint generated always as identity primary key,
  fait_le timestamptz not null default now(),
  action text not null,
  cible text,                                -- adresse du compte concerné
  outil text,                                -- outil PRO concerné (accès ouvert ou fermé)
  par text                                   -- adresse de l'auteur ; vide : la personne elle-même ou la base
);
create index if not exists journal_fait_le on public.journal (fait_le desc);

alter table public.journal enable row level security;

drop policy if exists "journal : lire, admin seulement" on public.journal;
create policy "journal : lire, admin seulement" on public.journal
  for select to authenticated
  using ((select public.est_admin()));

revoke all on public.journal from anon, authenticated;
grant select on public.journal to authenticated;

-- Ajoute une ligne au journal ; l'auteur est le compte connecté, s'il y en a un.
create or replace function public.note_journal(p_action text, p_cible text, p_outil text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.journal (action, cible, outil, par)
  values (p_action, p_cible, p_outil, (select email from public.comptes where id = (select auth.uid())));
$$;

create or replace function public.journal_comptes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.note_journal('compte_cree', new.email);
  elsif tg_op = 'DELETE' then
    perform public.note_journal('compte_supprime', old.email);
  else
    if new.bloque is distinct from old.bloque then
      perform public.note_journal(case when new.bloque then 'compte_bloque' else 'compte_debloque' end, new.email);
    end if;
    if new.admin is distinct from old.admin then
      perform public.note_journal(case when new.admin then 'admin_nomme' else 'admin_retire' end, new.email);
    end if;
  end if;
  return null;
end;
$$;

drop trigger if exists journal_comptes on public.comptes;
create trigger journal_comptes after insert or update or delete on public.comptes
  for each row execute function public.journal_comptes();

-- Accès fermés par la suppression d'un compte : pas de ligne, la suppression suffit.
create or replace function public.journal_acces()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ligne record;
  adresse text;
begin
  if tg_op = 'INSERT' then ligne := new; else ligne := old; end if;
  select email into adresse from public.comptes where id = ligne.compte;
  if adresse is null then return null; end if;
  perform public.note_journal(case when tg_op = 'INSERT' then 'acces_ouvert' else 'acces_ferme' end, adresse, ligne.outil);
  return null;
end;
$$;

drop trigger if exists journal_acces on public.acces;
create trigger journal_acces after insert or delete on public.acces
  for each row execute function public.journal_acces();

-- Invitation envoyée depuis admin.html : le mail part sans passer par la base, la page le signale.
create or replace function public.note_invitation(adresse text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.est_admin() then
    raise exception 'Réservé à l''administrateur' using errcode = '42501';
  end if;
  perform public.note_journal('invitation', lower(trim(adresse)));
end;
$$;

revoke execute on function public.note_journal(text, text, text), public.journal_comptes(), public.journal_acces()
  from public, anon, authenticated;
revoke execute on function public.note_invitation(text) from public, anon;
grant execute on function public.note_invitation(text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Connexions (version 1.45.0) : une ligne « connexion » chaque fois qu'un utilisateur ouvre une
-- session par le lien reçu par mail. Supabase Auth note alors l'heure dans auth.users
-- (last_sign_in_at) ; le renouvellement automatique de la session ne la change pas et n'est donc
-- pas compté. Les connexions de plus d'un an sont effacées au passage, comme annoncé dans les
-- mentions légales ; les autres lignes du journal sont gardées.
-- ---------------------------------------------------------------------------------------------
create or replace function public.journal_connexion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.last_sign_in_at is not null and new.last_sign_in_at is distinct from old.last_sign_in_at then
    perform public.note_journal('connexion', new.email);
    update public.comptes set vu_le = new.last_sign_in_at where id = new.id;
    delete from public.journal where action = 'connexion' and fait_le < now() - interval '1 year';
  end if;
  return null;
end;
$$;

drop trigger if exists journal_connexion on auth.users;
create trigger journal_connexion after update of last_sign_in_at on auth.users
  for each row execute function public.journal_connexion();

revoke execute on function public.journal_connexion() from public, anon, authenticated;

-- Reprise des connexions antérieures au déclencheur, depuis le registre d'audit de Supabase Auth
-- (auth.audit_log_entries, action « login »), sur un an au plus. Sans effet si le registre est
-- absent ou vide (enregistrement désactivé dans les réglages Auth du projet). Une connexion déjà
-- au journal, à cinq secondes près, n'est pas reprise : le script peut être relancé.
do $$
begin
  if to_regclass('auth.audit_log_entries') is null then return; end if;
  insert into public.journal (fait_le, action, cible)
    select a.created_at, 'connexion', coalesce(u.email, a.payload->>'actor_username')
    from auth.audit_log_entries a
    left join auth.users u on u.id::text = a.payload->>'actor_id'
    where a.payload->>'action' = 'login'
      and a.created_at > now() - interval '1 year'
      and coalesce(u.email, a.payload->>'actor_username') is not null
      and not exists (
        select 1 from public.journal j
        where j.action = 'connexion' and j.cible = coalesce(u.email, a.payload->>'actor_username')
          and j.fait_le between a.created_at - interval '5 seconds' and a.created_at + interval '5 seconds');
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Dernière activité (version 1.46.0) : jour où le compte a utilisé le site pour la dernière fois,
-- affiché dans admin.html. Le site la signale au plus une fois par jour (note_activite) ; une
-- connexion la met aussi à jour (journal_connexion, plus haut). Une seule date par compte, sans
-- historique.
-- ---------------------------------------------------------------------------------------------
alter table public.comptes add column if not exists vu_le timestamptz;

-- Comptes existants : dernière connexion connue.
update public.comptes c set vu_le = u.last_sign_in_at
  from auth.users u
  where u.id = c.id and c.vu_le is null and u.last_sign_in_at is not null;

create or replace function public.note_activite()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.comptes set vu_le = now()
  where id = (select auth.uid()) and (vu_le is null or vu_le < date_trunc('day', now()));
$$;

revoke execute on function public.note_activite() from public, anon;
grant execute on function public.note_activite() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Prénom et nom (version 1.216.0) : saisis par un administrateur dans admin.html, facultatifs.
-- Aucune règle de modification sur « comptes » : seule la fonction definit_nom les change. Chaque
-- compte lit les siens, un administrateur les lit tous. Effacés avec le compte.
-- ---------------------------------------------------------------------------------------------
alter table public.comptes add column if not exists prenom text;
alter table public.comptes add column if not exists nom text;

create or replace function public.definit_nom(cible uuid, prenom text, nom text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.est_admin() then
    raise exception 'Réservé à l''administrateur' using errcode = '42501';
  end if;
  if length(definit_nom.prenom) > 80 or length(definit_nom.nom) > 80 then
    raise exception 'Prénom ou nom trop long (80 caractères au plus)';
  end if;
  update public.comptes c
    set prenom = nullif(btrim(definit_nom.prenom), ''), nom = nullif(btrim(definit_nom.nom), '')
    where c.id = definit_nom.cible;
  if not found then
    raise exception 'Compte introuvable';
  end if;
end;
$$;

revoke execute on function public.definit_nom(uuid, text, text) from public, anon;
grant execute on function public.definit_nom(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Couleur de la pastille d'un compte (version 1.218.0) : choisie par un administrateur dans
-- admin.html, parmi la palette (table couleurs, plus bas) ; vide, le compte prend le bleu du site.
-- ---------------------------------------------------------------------------------------------
alter table public.comptes add column if not exists couleur smallint;

create or replace function public.definit_couleur(cible uuid, couleur int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.est_admin() then
    raise exception 'Réservé à l''administrateur' using errcode = '42501';
  end if;
  update public.comptes c set couleur = definit_couleur.couleur where c.id = definit_couleur.cible;
  if not found then
    raise exception 'Compte introuvable';
  end if;
end;
$$;

revoke execute on function public.definit_couleur(uuid, int) from public, anon;
grant execute on function public.definit_couleur(uuid, int) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Palette des pastilles (version 1.219.0) : nom et code de chaque couleur, gérés par un
-- administrateur dans admin.html. Tout compte connecté la lit (menu) ; seules les deux fonctions
-- la changent. Couleur supprimée : les comptes qui la portaient repassent en automatique.
-- Les douze premières ne sont posées qu'une fois : relancer ce script n'en fait revenir aucune.
-- ---------------------------------------------------------------------------------------------
create table if not exists public.couleurs (
  id smallint primary key,
  nom text not null check (length(btrim(nom)) between 1 and 40),
  code text not null unique check (code ~ '^#[0-9A-F]{6}$')
);
alter table public.couleurs enable row level security;
revoke all on public.couleurs from anon, authenticated;
grant select on public.couleurs to authenticated;

drop policy if exists "couleurs : lire, tout compte connecté" on public.couleurs;
create policy "couleurs : lire, tout compte connecté" on public.couleurs
  for select to authenticated using (true);

insert into public.couleurs (id, nom, code)
select * from (values
  (0::smallint, 'Bleu Ariane', '#284ECC'),
  (1::smallint, 'Indigo', '#584CAD'),
  (2::smallint, 'Prune', '#7B4487'),
  (3::smallint, 'Framboise', '#933861'),
  (4::smallint, 'Terre cuite', '#944123'),
  (5::smallint, 'Ocre', '#81520A'),
  (6::smallint, 'Olive', '#61621C'),
  (7::smallint, 'Sauge', '#3A6A45'),
  (8::smallint, 'Lagon', '#086B6C'),
  (9::smallint, 'Azur', '#006692'),
  (10::smallint, 'Ardoise', '#515E75'),
  (11::smallint, 'Taupe', '#6B5A4D')
) as v
where not exists (select 1 from public.couleurs);

alter table public.comptes drop constraint if exists comptes_couleur_check;
alter table public.comptes drop constraint if exists comptes_couleur_fkey;
alter table public.comptes add constraint comptes_couleur_fkey
  foreign key (couleur) references public.couleurs(id) on delete set null;

-- Ajoute une couleur (p_id vide) ou en change une. Rend son numéro.
create or replace function public.enregistre_couleur(p_id int, p_nom text, p_code text)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  numero int := p_id;
begin
  if not public.est_admin() then
    raise exception 'Réservé à l''administrateur' using errcode = '42501';
  end if;
  if numero is null then
    lock table public.couleurs in exclusive mode;
    if (select count(*) from public.couleurs) >= 60 then
      raise exception 'Soixante couleurs au plus';
    end if;
    select greatest(coalesce(max(id), 11), 11) + 1 into numero from public.couleurs;
    insert into public.couleurs (id, nom, code) values (numero, btrim(p_nom), upper(btrim(p_code)));
  else
    update public.couleurs set nom = btrim(p_nom), code = upper(btrim(p_code)) where id = numero;
    if not found then
      raise exception 'Couleur introuvable';
    end if;
  end if;
  return numero;
end;
$$;

create or replace function public.supprime_couleur(p_id int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.est_admin() then
    raise exception 'Réservé à l''administrateur' using errcode = '42501';
  end if;
  lock table public.couleurs in exclusive mode;
  if (select count(*) from public.couleurs) <= 1 then
    raise exception 'La palette garde au moins une couleur';
  end if;
  delete from public.couleurs where id = p_id;
  if not found then
    raise exception 'Couleur introuvable';
  end if;
end;
$$;

revoke execute on function public.enregistre_couleur(int, text, text), public.supprime_couleur(int) from public, anon;
grant execute on function public.enregistre_couleur(int, text, text), public.supprime_couleur(int) to authenticated;

-- Avatar d'un compte (version 1.221.0) : nom d'une image de images/avatars, choisi par un
-- administrateur dans admin.html ; vide, le compte garde sa pastille de couleur.
-- ---------------------------------------------------------------------------------------------
alter table public.comptes add column if not exists avatar text;
alter table public.comptes drop constraint if exists comptes_avatar_check;
alter table public.comptes add constraint comptes_avatar_check check (avatar ~ '^[a-z0-9-]{1,30}$');

create or replace function public.definit_avatar(cible uuid, avatar text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.est_admin() then
    raise exception 'Réservé à l''administrateur' using errcode = '42501';
  end if;
  update public.comptes c set avatar = nullif(btrim(definit_avatar.avatar), '') where c.id = definit_avatar.cible;
  if not found then
    raise exception 'Compte introuvable';
  end if;
end;
$$;

revoke execute on function public.definit_avatar(uuid, text) from public, anon;
grant execute on function public.definit_avatar(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Annonces d'outils PRO (version 1.70.0) : admin.html prépare un mail qui présente un outil à
-- ceux qui y ont accès ; le mail part de la messagerie de l'administrateur, sans passer par la
-- base. La page note ici les comptes prévenus (action « annonce »), pour ne pas les prévenir deux
-- fois du même outil.
-- ---------------------------------------------------------------------------------------------
create or replace function public.note_annonce(adresses text[], p_outil text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  adresse text;
begin
  if not public.est_admin() then
    raise exception 'Réservé à l''administrateur' using errcode = '42501';
  end if;
  foreach adresse in array coalesce(adresses, '{}') loop
    perform public.note_journal('annonce', lower(trim(adresse)), p_outil);
  end loop;
end;
$$;

revoke execute on function public.note_annonce(text[], text) from public, anon;
grant execute on function public.note_annonce(text[], text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Autres administrateurs (version 1.67.0) : un administrateur en nomme un autre, ou lui retire le
-- rôle, depuis admin.html (colonne « Admin »). Le journal le note (admin_nomme, admin_retire, par
-- le déclencheur journal_comptes). Règles tenues par la base :
--   * réservé à un administrateur (erreur 42501 sinon) ;
--   * personne ne peut se retirer soi-même le rôle (un autre administrateur doit le faire) ;
--   * le dernier administrateur ne peut pas être retiré ;
--   * un compte bloqué ne peut pas être nommé : le débloquer d'abord (un administrateur ne peut
--     ensuite plus être bloqué ni supprimé tant qu'il a le rôle).
-- ---------------------------------------------------------------------------------------------
create or replace function public.definit_admin(cible uuid, admin boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  compte record;
begin
  if not public.est_admin() then
    raise exception 'Réservé à l''administrateur' using errcode = '42501';
  end if;
  -- Les administrateurs sont verrouillés le temps de la vérification : deux retraits simultanés
  -- ne peuvent pas laisser la base sans administrateur.
  perform 1 from public.comptes c where c.admin for update;
  select c.id, c.admin, c.bloque into compte from public.comptes c where c.id = cible for update;
  if not found then
    raise exception 'Compte introuvable';
  end if;
  if compte.admin = definit_admin.admin then
    return;   -- déjà dans l'état demandé
  end if;
  if definit_admin.admin then
    if compte.bloque then
      raise exception 'Ce compte est bloqué : débloquez-le avant de le nommer administrateur';
    end if;
  else
    if cible = (select auth.uid()) then
      raise exception 'Vous ne pouvez pas vous retirer vous-même le rôle d''administrateur';
    end if;
    if (select count(*) from public.comptes c where c.admin) <= 1 then
      raise exception 'Il faut garder au moins un administrateur';
    end if;
  end if;
  update public.comptes c set admin = definit_admin.admin where c.id = cible;
end;
$$;

revoke execute on function public.definit_admin(uuid, boolean) from public, anon;
grant execute on function public.definit_admin(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Journal de la routine (page journal-routine.html, réservée aux administrateurs).
-- La routine lancée à la main depuis Claude Code (/routine-mini-outils) dépose son rapport par
-- depose_rapport_routine, avec un jeton gardé hors du dépôt (scripts/routine/.jeton). La base ne
-- garde que l'empreinte SHA-256 du jeton, dans une table que personne ne peut lire depuis le site.
-- Pour installer ou changer le jeton (à lancer à part, l'empreinte est donnée par la routine) :
--   delete from public.routine_jeton;
--   insert into public.routine_jeton (empreinte) values ('<empreinte sha-256 en hexadécimal>');
-- ---------------------------------------------------------------------------------------------
create table if not exists public.rapports_routine (
  id bigint generated always as identity primary key,
  cree_le timestamptz not null default now(),
  titre text not null,
  resume text,
  contenu text not null
);
create index if not exists rapports_routine_cree_le on public.rapports_routine (cree_le desc);

alter table public.rapports_routine enable row level security;
drop policy if exists "rapports routine : lire, admin seulement" on public.rapports_routine;
create policy "rapports routine : lire, admin seulement" on public.rapports_routine
  for select to authenticated using ((select public.est_admin()));
drop policy if exists "rapports routine : supprimer, admin seulement" on public.rapports_routine;
create policy "rapports routine : supprimer, admin seulement" on public.rapports_routine
  for delete to authenticated using ((select public.est_admin()));
revoke all on public.rapports_routine from anon, authenticated;
grant select, delete on public.rapports_routine to authenticated;

-- Empreinte du jeton : sécurité de ligne active et aucune règle, donc illisible depuis le site.
create table if not exists public.routine_jeton (empreinte text primary key);
alter table public.routine_jeton enable row level security;
revoke all on public.routine_jeton from anon, authenticated;

create or replace function public.depose_rapport_routine(jeton text, titre text, resume text, contenu text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  nouvel_id bigint;
begin
  if jeton is null or not exists (
    select 1 from public.routine_jeton r where r.empreinte = encode(sha256(convert_to(jeton, 'UTF8')), 'hex')
  ) then
    raise exception 'Jeton de la routine refusé' using errcode = '42501';
  end if;
  if coalesce(length(contenu), 0) = 0 or length(contenu) > 500000 then
    raise exception 'Rapport vide ou trop long';
  end if;
  insert into public.rapports_routine (titre, resume, contenu)
    values (left(depose_rapport_routine.titre, 200), left(depose_rapport_routine.resume, 2000), depose_rapport_routine.contenu)
    returning id into nouvel_id;
  return nouvel_id;
end;
$$;

revoke execute on function public.depose_rapport_routine(text, text, text, text) from public;
grant execute on function public.depose_rapport_routine(text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Catégorie des domaines (1.83.0) : un administrateur range chaque domaine d'adresse mail
-- (ariane-experts.com…) en « cabinet », « externe », « client » ou « tarifold ». Un compte connecté lit seulement la
-- catégorie de son propre domaine : le site l'affiche alors aux couleurs de sa catégorie
-- (orange pour le cabinet ; bleu d'origine pour les externes et les domaines sans catégorie).
-- ---------------------------------------------------------------------------------------------
create table if not exists public.domaines (
  domaine text primary key check (domaine = lower(domaine) and domaine <> ''),
  categorie text not null check (categorie in ('cabinet', 'externe', 'client', 'tarifold', 'era')),
  modifie_le timestamptz not null default now()
);
-- Types d'accès « client » et « tarifold » (1.120.0) : espace dans le portail client (client.html).
-- La table existait déjà : on remplace sa contrainte.
alter table public.domaines drop constraint if exists domaines_categorie_check;
alter table public.domaines add constraint domaines_categorie_check check (categorie in ('cabinet', 'externe', 'client', 'tarifold', 'era'));
alter table public.domaines enable row level security;

drop policy if exists "domaines : lire le sien, ou tous pour un admin" on public.domaines;
create policy "domaines : lire le sien, ou tous pour un admin" on public.domaines
  for select to authenticated
  using (domaine = split_part(lower((select auth.jwt()) ->> 'email'), '@', 2) or (select public.est_admin()));

drop policy if exists "domaines : ranger, admin seulement" on public.domaines;
create policy "domaines : ranger, admin seulement" on public.domaines
  for insert to authenticated
  with check ((select public.est_admin()));

drop policy if exists "domaines : changer, admin seulement" on public.domaines;
create policy "domaines : changer, admin seulement" on public.domaines
  for update to authenticated
  using ((select public.est_admin())) with check ((select public.est_admin()));

drop policy if exists "domaines : retirer, admin seulement" on public.domaines;
create policy "domaines : retirer, admin seulement" on public.domaines
  for delete to authenticated
  using ((select public.est_admin()));

revoke all on public.domaines from anon, authenticated;
grant select, insert, update, delete on public.domaines to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Outils du portail client (1.126.0) : pour chaque outil (clé « releve-factor »…), le client qui le
-- voit (« tous », « client » ou « tarifold ») et le fournisseur qui le signe (« ariane », seul
-- cabinet depuis 1.139.6). Sans ligne, l'outil garde les valeurs par défaut de outils-client.js.
-- Un compte lit les lignes de son client (ou « tous ») ; un compte Cabinet et un administrateur
-- lisent tout (depuis 1.130.0), un compte Externe lit aussi les lignes du type Client ;
-- seul un administrateur change.
-- ---------------------------------------------------------------------------------------------
create table if not exists public.outils_portail (
  outil text primary key check (outil <> ''),
  client text not null check (client in ('tous', 'client', 'tarifold', 'era')),
  fournisseur text not null check (fournisseur in ('ariane')),
  modifie_le timestamptz not null default now()
);
alter table public.outils_portail enable row level security;

drop policy if exists "outils_portail : lire les siens, ou tous pour un admin" on public.outils_portail;
create policy "outils_portail : lire les siens, ou tous pour un admin" on public.outils_portail
  for select to authenticated
  using (client = 'tous'
         or exists (select 1 from public.domaines d
                    where d.domaine = split_part(lower((select auth.jwt()) ->> 'email'), '@', 2)
                      and (d.categorie = outils_portail.client or d.categorie = 'cabinet'
                           or (d.categorie = 'externe' and outils_portail.client = 'client')))
         or (select public.est_admin()));

drop policy if exists "outils_portail : ranger, admin seulement" on public.outils_portail;
create policy "outils_portail : ranger, admin seulement" on public.outils_portail
  for insert to authenticated
  with check ((select public.est_admin()));

drop policy if exists "outils_portail : changer, admin seulement" on public.outils_portail;
create policy "outils_portail : changer, admin seulement" on public.outils_portail
  for update to authenticated
  using ((select public.est_admin())) with check ((select public.est_admin()));

drop policy if exists "outils_portail : retirer, admin seulement" on public.outils_portail;
create policy "outils_portail : retirer, admin seulement" on public.outils_portail
  for delete to authenticated
  using ((select public.est_admin()));

-- Type d'accès « era » (1.139.0) : espace ERA@C3 du portail. Les tables existaient déjà : on remplace la contrainte.
alter table public.outils_portail drop constraint if exists outils_portail_client_check;
alter table public.outils_portail add constraint outils_portail_client_check check (client in ('tous', 'client', 'tarifold', 'era'));

-- Réglages par défaut des outils, les mêmes que dans outils-client.js.
insert into public.outils_portail (outil, client, fournisseur) values ('releve-factor', 'tarifold', 'ariane')
  on conflict (outil) do nothing;
insert into public.outils_portail (outil, client, fournisseur) values ('lettrage-encaissements', 'era', 'ariane')
  on conflict (outil) do nothing;

revoke all on public.outils_portail from anon, authenticated;
grant select, insert, update, delete on public.outils_portail to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Affectations du portail client (1.138.0) : une ligne = une personne, un outil, un type d'accès
-- (« client » ou « tarifold » : l'espace du portail où l'outil apparaît) et le cabinet qui le
-- fournit (« ariane » : la signature « Un service … »). Elles remplacent
-- l'ouverture par domaine : un compte Client ou Tarifold ne voit que les outils qui lui sont
-- affectés. Un administrateur et un compte Cabinet (domaine du cabinet) voient toujours tout.
-- La table « outils_portail » ne sert plus qu'aux valeurs proposées par défaut à l'affectation.
-- Un compte lit ses propres affectations ; seul un administrateur les change. Le journal les suit.
-- ---------------------------------------------------------------------------------------------
create table if not exists public.affectations (
  compte uuid not null references public.comptes(id) on delete cascade,
  outil text not null check (outil <> ''),
  type text not null check (type in ('client', 'tarifold', 'era')),
  cabinet text not null check (cabinet in ('ariane')),
  donne_le timestamptz not null default now(),
  primary key (compte, outil)
);
alter table public.affectations drop constraint if exists affectations_type_check;
alter table public.affectations add constraint affectations_type_check check (type in ('client', 'tarifold', 'era'));
alter table public.affectations enable row level security;

drop policy if exists "affectations : lire les siennes, ou toutes pour un admin" on public.affectations;
create policy "affectations : lire les siennes, ou toutes pour un admin" on public.affectations
  for select to authenticated
  using (compte = (select auth.uid()) or (select public.est_admin()));

drop policy if exists "affectations : donner, admin seulement" on public.affectations;
create policy "affectations : donner, admin seulement" on public.affectations
  for insert to authenticated
  with check ((select public.est_admin()));

drop policy if exists "affectations : changer, admin seulement" on public.affectations;
create policy "affectations : changer, admin seulement" on public.affectations
  for update to authenticated
  using ((select public.est_admin())) with check ((select public.est_admin()));

drop policy if exists "affectations : retirer, admin seulement" on public.affectations;
create policy "affectations : retirer, admin seulement" on public.affectations
  for delete to authenticated
  using ((select public.est_admin()));

revoke all on public.affectations from anon, authenticated;
grant select, insert, update, delete on public.affectations to authenticated;

-- Journal : affectation ouverte, modifiée ou fermée ; l'outil est noté avec son type et son cabinet
-- (« releve-factor (tarifold, ariane) »). Rien n'est noté quand la suppression d'un compte les efface.
create or replace function public.journal_affectations()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ligne record;
  adresse text;
begin
  if tg_op = 'DELETE' then ligne := old; else ligne := new; end if;
  select email into adresse from public.comptes where id = ligne.compte;
  if adresse is null then return null; end if;
  perform public.note_journal(
    case tg_op when 'INSERT' then 'affectation_ouverte' when 'UPDATE' then 'affectation_modifiee' else 'affectation_fermee' end,
    adresse, ligne.outil || ' (' || ligne.type || ', ' || ligne.cabinet || ')');
  return null;
end;
$$;
revoke execute on function public.journal_affectations() from public, anon, authenticated;

drop trigger if exists journal_affectations on public.affectations;
create trigger journal_affectations after insert or update or delete on public.affectations
  for each row execute function public.journal_affectations();

-- ---------------------------------------------------------------------------------------------
-- Documents protégés des outils PRO (1.105.0) : seau privé « guides » du stockage Supabase.
-- Chaque document est rangé dans un dossier au nom de l'outil (« guide-bnc/guide-bnc-2026.pdf ») ;
-- seuls les comptes qui ont l'accès à cet outil (table « acces »), et les administrateurs, peuvent
-- le télécharger (compte.js, fichierPrive). Un compte bloqué n'a plus rien. Les fichiers ne sont
-- jamais dans le dépôt du site : ils se déposent à la main (Storage > guides > dossier de l'outil).
-- Seul un administrateur peut déposer, remplacer ou retirer un fichier.
-- ---------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
  values ('guides', 'guides', false)
  on conflict (id) do update set public = false;

drop policy if exists "guides : lire avec l'accès à l'outil" on storage.objects;
create policy "guides : lire avec l'accès à l'outil" on storage.objects
  for select to authenticated
  using (bucket_id = 'guides' and (
    (select public.est_admin())
    or (not (select public.est_bloque()) and exists (
      select 1 from public.acces a
      where a.compte = (select auth.uid()) and a.outil = (storage.foldername(name))[1]))));

-- Règle de la documentation privée du portail (1.130.0), retirée en 1.130.1 : la documentation
-- des outils du portail est désormais générale, publiée dans le site (dossier aides-portail).
drop policy if exists "guides : documentation du portail" on storage.objects;

drop policy if exists "guides : déposer, admin seulement" on storage.objects;
create policy "guides : déposer, admin seulement" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'guides' and (select public.est_admin()));

drop policy if exists "guides : remplacer, admin seulement" on storage.objects;
create policy "guides : remplacer, admin seulement" on storage.objects
  for update to authenticated
  using (bucket_id = 'guides' and (select public.est_admin()))
  with check (bucket_id = 'guides' and (select public.est_admin()));

drop policy if exists "guides : retirer, admin seulement" on storage.objects;
create policy "guides : retirer, admin seulement" on storage.objects
  for delete to authenticated
  using (bucket_id = 'guides' and (select public.est_admin()));

-- ---------------------------------------------------------------------------------------------
-- Nommer le premier administrateur : à lancer à part, APRÈS s'être connecté une première fois sur le site
-- avec cette adresse (le compte doit exister). Remplacer l'adresse, puis retirer les deux tirets.
-- Les administrateurs suivants se nomment depuis admin.html (colonne « Admin »).
-- ---------------------------------------------------------------------------------------------
-- update public.comptes set admin = true where email = 'adresse@exemple.fr';

-- 1.139.6 : STRUCTURRE n'est plus un cabinet du portail (bases déjà créées).
alter table public.outils_portail drop constraint if exists outils_portail_fournisseur_check;
alter table public.outils_portail add constraint outils_portail_fournisseur_check check (fournisseur in ('ariane'));
alter table public.affectations drop constraint if exists affectations_cabinet_check;
alter table public.affectations add constraint affectations_cabinet_check check (cabinet in ('ariane'));

-- ---------------------------------------------------------------------------------------------
-- 1.151.2 : pages du wiki du cabinet (wiki.html) dans une table protégée, au lieu du seau « guides ».
-- Lecture : comptes qui ont l'accès « wiki » (ou admin). Écriture : jamais par l'API, sauf la
-- fonction depose_wiki_page, qui exige un jeton de dépôt valable 24 h dont seule l'empreinte
-- (sha256) est gardée dans wiki_jeton. Le contenu du wiki n'entre jamais dans le dépôt du site.
-- ---------------------------------------------------------------------------------------------
create table if not exists public.wiki_pages (
  page text primary key check (page ~ '^[a-z0-9-]+$'),
  contenu text not null,
  modifie_le timestamptz not null default now()
);
alter table public.wiki_pages enable row level security;
revoke all on public.wiki_pages from anon;
revoke insert, update, delete on public.wiki_pages from authenticated;
grant select on public.wiki_pages to authenticated;
drop policy if exists "wiki_pages : lire avec l'accès au wiki" on public.wiki_pages;
create policy "wiki_pages : lire avec l'accès au wiki" on public.wiki_pages
  for select to authenticated
  using ((select public.est_admin()) or (not (select public.est_bloque()) and exists (
    select 1 from public.acces a where a.compte = (select auth.uid())
      -- Bibliothèque de mails : accès à part depuis le 29/12/2026.
      and a.outil = case when wiki_pages.page = 'donnees-mail-to-action' then 'mail-to-action' else 'wiki' end)));

create table if not exists public.wiki_jeton (
  empreinte text primary key,
  expire_le timestamptz not null default now() + interval '24 hours'
);
alter table public.wiki_jeton enable row level security;
revoke all on public.wiki_jeton from anon, authenticated;

create or replace function public.depose_wiki_page(jeton text, page text, contenu text)
returns void language plpgsql security definer set search_path to '' as $function$
#variable_conflict use_variable
begin
  if jeton is null or not exists (
    select 1 from public.wiki_jeton j
    where j.empreinte = encode(sha256(convert_to(jeton, 'UTF8')), 'hex') and j.expire_le > now()
  ) then
    raise exception 'Jeton du wiki refusé ou expiré' using errcode = '42501';
  end if;
  if page is null or page !~ '^[a-z0-9-]+$' then
    raise exception 'Nom de page invalide';
  end if;
  if coalesce(length(contenu), 0) = 0 or length(contenu) > 2000000 then
    raise exception 'Page vide ou trop longue';
  end if;
  insert into public.wiki_pages as w (page, contenu, modifie_le)
    values (depose_wiki_page.page, depose_wiki_page.contenu, now())
    on conflict on constraint wiki_pages_pkey do update set contenu = excluded.contenu, modifie_le = now();
end;
$function$;
grant execute on function public.depose_wiki_page(text, text, text) to anon, authenticated;
-- Nouveau jeton (empreinte calculée hors de la base, le jeton lui-même n'y entre pas) :
-- insert into public.wiki_jeton(empreinte) values ('<sha256 hex du jeton>');

-- ---------------------------------------------------------------------------------------------
-- 1.165.0 : fichiers d'un outil PRO gardés hors du dépôt public (Minotaure : moteur.js, catalogue.json).
-- Lecture : comptes qui ont l'accès à l'outil (ou admin). Écriture : jamais par l'API, sauf la fonction
-- depose_outil_prive, avec un jeton de dépôt de 24 h propre à cette table (seule l'empreinte est gardée).
-- ---------------------------------------------------------------------------------------------
create table if not exists public.outils_prives (
  outil text not null check (outil ~ '^[a-z0-9-]+$'),
  nom text not null check (nom ~ '^[a-z0-9.-]+$'),
  contenu text not null,
  modifie_le timestamptz not null default now(),
  constraint outils_prives_pkey primary key (outil, nom)
);
alter table public.outils_prives enable row level security;
revoke all on public.outils_prives from anon, authenticated;
grant select on public.outils_prives to authenticated;
drop policy if exists "outils_prives : lire avec l'accès à l'outil" on public.outils_prives;
create policy "outils_prives : lire avec l'accès à l'outil" on public.outils_prives
  for select to authenticated
  using ((select public.est_admin()) or (not (select public.est_bloque()) and exists (
    select 1 from public.acces a where a.compte = (select auth.uid()) and a.outil = outils_prives.outil)));

create table if not exists public.outils_prives_jeton (
  empreinte text primary key,
  expire_le timestamptz not null default now() + interval '24 hours'
);
alter table public.outils_prives_jeton enable row level security;
revoke all on public.outils_prives_jeton from anon, authenticated;

create or replace function public.depose_outil_prive(jeton text, outil text, nom text, contenu text)
returns void language plpgsql security definer set search_path to '' as $function$
#variable_conflict use_variable
begin
  if jeton is null or not exists (
    select 1 from public.outils_prives_jeton j
    where j.empreinte = encode(sha256(convert_to(jeton, 'UTF8')), 'hex') and j.expire_le > now()
  ) then
    raise exception 'Jeton de dépôt refusé ou expiré' using errcode = '42501';
  end if;
  if coalesce(length(contenu), 0) = 0 or length(contenu) > 2000000 then
    raise exception 'Fichier vide ou trop long';
  end if;
  insert into public.outils_prives as o (outil, nom, contenu, modifie_le)
    values (depose_outil_prive.outil, depose_outil_prive.nom, depose_outil_prive.contenu, now())
    on conflict on constraint outils_prives_pkey do update set contenu = excluded.contenu, modifie_le = now();
end;
$function$;
revoke all on function public.depose_outil_prive(text, text, text, text) from public;
grant execute on function public.depose_outil_prive(text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Inscription avec prénom et nom (version 1.241.0). connexion.html envoie le prénom, le nom et un
-- avatar tiré au sort avec la demande de lien ; ils sont repris à la création du compte. Ces valeurs
-- viennent d'un visiteur : elles sont nettoyées ici et ne donnent jamais aucun droit.
-- « traite_le » : vide tant qu'aucun administrateur ne s'est occupé du compte. Un compte est signalé
-- aux administrateurs quand « traite_le » est vide et que l'adresse a été confirmée (« vu_le » rempli).
-- ---------------------------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'comptes' and column_name = 'traite_le') then
    alter table public.comptes add column traite_le timestamptz;
    update public.comptes set traite_le = now();   -- comptes existants : déjà suivis
  end if;
end;
$$;

-- Prénom ou nom saisi par un visiteur : sans caractère de contrôle ni chevron, 80 caractères au plus.
create or replace function public.nettoie_nom(valeur text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(btrim(left(regexp_replace(coalesce(valeur, ''), '[[:cntrl:]<>]', '', 'g'), 80)), '');
$$;
-- Avatar : un nom d'image de images/avatars, sinon rien.
create or replace function public.nettoie_avatar(valeur text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when valeur ~ '^[a-z0-9-]{1,30}$' then valeur end;
$$;

create or replace function public.nouveau_compte()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.comptes (id, email, prenom, nom, avatar)
    values (new.id, new.email, public.nettoie_nom(new.raw_user_meta_data->>'prenom'), public.nettoie_nom(new.raw_user_meta_data->>'nom'),
            public.nettoie_avatar(new.raw_user_meta_data->>'avatar'))
    on conflict (id) do nothing;
  return new;
end;
$$;

-- La personne connectée complète son propre compte, une seule fois : un nom déjà renseigné ne change
-- que par un administrateur (definit_nom).
create or replace function public.complete_identite(p_prenom text, p_nom text, p_avatar text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.nettoie_nom(p_prenom) is null or public.nettoie_nom(p_nom) is null then
    raise exception 'Prénom et nom attendus';
  end if;
  update public.comptes
    set prenom = public.nettoie_nom(p_prenom), nom = public.nettoie_nom(p_nom), avatar = coalesce(avatar, public.nettoie_avatar(p_avatar))
    where id = (select auth.uid()) and prenom is null and nom is null;
end;
$$;

-- Un administrateur classe un nouveau compte sans lui ouvrir d'accès.
create or replace function public.classe_compte(cible uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.est_admin() then
    raise exception 'Réservé à l''administrateur' using errcode = '42501';
  end if;
  update public.comptes set traite_le = now() where id = cible and traite_le is null;
end;
$$;

-- Le premier accès ouvert (outil PRO ou outil du portail) vaut traitement.
create or replace function public.traite_compte()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.comptes set traite_le = now() where id = new.compte and traite_le is null;
  return null;
end;
$$;
drop trigger if exists traite_compte on public.acces;
create trigger traite_compte after insert on public.acces for each row execute function public.traite_compte();
drop trigger if exists traite_compte on public.affectations;
create trigger traite_compte after insert on public.affectations for each row execute function public.traite_compte();

-- Une invitation vient d'un administrateur : le compte n'est pas à signaler.
create or replace function public.note_invitation(adresse text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.est_admin() then
    raise exception 'Réservé à l''administrateur' using errcode = '42501';
  end if;
  perform public.note_journal('invitation', lower(trim(adresse)));
  update public.comptes set traite_le = now() where lower(email) = lower(trim(adresse)) and traite_le is null;
end;
$$;

revoke execute on function public.nettoie_nom(text), public.nettoie_avatar(text), public.traite_compte(), public.nouveau_compte() from public, anon, authenticated;
revoke execute on function public.complete_identite(text, text, text), public.classe_compte(uuid) from public, anon;
grant execute on function public.complete_identite(text, text, text), public.classe_compte(uuid) to authenticated;
