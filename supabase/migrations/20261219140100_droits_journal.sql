-- Droits de l'Académie, étape 2 sur 3 : journal des accès, annuaire tenu par la base,
-- garde contre la perte de la dernière gérante.

-- Journal des connexions et des changements d'accès. Aucune écriture possible depuis l'API :
-- seules les fonctions de la base y ajoutent des lignes. Lecture réservée à la gérante.
create table if not exists academie.journal_acces (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  acteur uuid,                 -- compte qui a fait l'action (null : opération interne ou clé de service)
  acteur_email text,
  evenement text not null check (evenement in (
    'connexion', 'connexion_refusee', 'inscription', 'suppression', 'rattachement', 'changement_compte',
    'changement_role', 'changement_sections', 'changement_cid', 'changement_email',
    'desactivation', 'reactivation')),
  cible text,                  -- chemin de la fiche d'accès concernée (acces/...)
  avant jsonb,
  apres jsonb
);
create index if not exists journal_acces_at on academie.journal_acces (at desc);

alter table academie.journal_acces enable row level security;
revoke all on academie.journal_acces from public, anon, authenticated;
grant select on academie.journal_acces to authenticated;
grant all on academie.journal_acces to service_role;
drop policy if exists "journal acces lecture gerante" on academie.journal_acces;
create policy "journal acces lecture gerante" on academie.journal_acces
  for select to authenticated using ((select academie_prive.est_gerante()));

create or replace function academie_prive.noter_acces(p_evenement text, p_cible text, p_avant jsonb, p_apres jsonb)
returns void language sql volatile security definer set search_path = '' as $$
  insert into academie.journal_acces (acteur, acteur_email, evenement, cible, avant, apres)
  values ((select auth.uid()), (select auth.jwt())->>'email', p_evenement, p_cible, p_avant, p_apres)
$$;

-- Partie d'une fiche d'accès conservée dans le journal (sans les dates techniques).
create or replace function academie_prive.extrait_acces(d jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select case when d is null then null else jsonb_strip_nulls(jsonb_build_object(
    'email', d->'email', 'nom', d->'nom', 'cid', d->'cid', 'role', d->'role',
    'sections', coalesce(d->'sections', '[]'::jsonb), 'actif', coalesce((d->>'actif')::boolean, true),
    'uid', nullif(d->>'uid', ''))) end
$$;

-- Annuaire (annuaire/main) recalculé à partir des fiches d'accès reliées à un compte.
-- Même format que la fonction syncAnnu de l'interface : uid -> {cid, role, actif, sections}.
create or replace function academie_prive.reconstruire_annuaire()
returns void language plpgsql volatile security definer set search_path = '' as $$
declare m jsonb := '{}'::jsonb; x record;
begin
  for x in select d.data from academie.docs d where d.col = 'acces' and coalesce(d.data->>'uid', '') <> '' loop
    m := m || jsonb_build_object(x.data->>'uid', jsonb_build_object(
      'cid', coalesce(x.data->>'cid', ''), 'role', x.data->>'role',
      'actif', coalesce((x.data->>'actif')::boolean, true),
      'sections', case when jsonb_typeof(x.data->'sections') = 'array' then x.data->'sections' else '[]'::jsonb end));
  end loop;
  insert into academie.docs (path, data) values ('annuaire/main', jsonb_build_object('map', m, 'at', now()))
  on conflict (path) do update set data = excluded.data;
end $$;

-- Après tout changement d'une fiche d'accès : journal puis annuaire.
create or replace function academie_prive.apres_changement_acces()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb; n jsonb; p text;
begin
  if tg_op = 'DELETE' then
    if old.col <> 'acces' then return null; end if;
    perform academie_prive.noter_acces('suppression', old.path, academie_prive.extrait_acces(old.data), null);
  elsif tg_op = 'INSERT' then
    if new.col <> 'acces' then return null; end if;
    perform academie_prive.noter_acces('inscription', new.path, null, academie_prive.extrait_acces(new.data));
  else
    if new.col <> 'acces' then return null; end if;
    a := academie_prive.extrait_acces(old.data); n := academie_prive.extrait_acces(new.data); p := new.path;
    if a->'role' is distinct from n->'role' then perform academie_prive.noter_acces('changement_role', p, a, n); end if;
    if a->'sections' is distinct from n->'sections' then perform academie_prive.noter_acces('changement_sections', p, a, n); end if;
    if a->'cid' is distinct from n->'cid' then perform academie_prive.noter_acces('changement_cid', p, a, n); end if;
    if lower(a->>'email') is distinct from lower(n->>'email') then perform academie_prive.noter_acces('changement_email', p, a, n); end if;
    if (a->>'actif')::boolean and not (n->>'actif')::boolean then perform academie_prive.noter_acces('desactivation', p, a, n); end if;
    if not (a->>'actif')::boolean and (n->>'actif')::boolean then perform academie_prive.noter_acces('reactivation', p, a, n); end if;
    if a->'uid' is null and n->'uid' is not null then perform academie_prive.noter_acces('rattachement', p, a, n);
    elsif a->'uid' is distinct from n->'uid' then perform academie_prive.noter_acces('changement_compte', p, a, n); end if;
  end if;
  perform academie_prive.reconstruire_annuaire();
  return null;
end $$;

drop trigger if exists academie_acces_journal on academie.docs;
create trigger academie_acces_journal after insert or update or delete on academie.docs
  for each row execute function academie_prive.apres_changement_acces();

-- Garde : il reste toujours au moins une gérante active (sinon plus personne ne gère les accès).
create or replace function academie_prive.garder_une_gerante()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.col = 'acces' and old.data->>'role' = 'Gérante' and coalesce((old.data->>'actif')::boolean, true)
     and (tg_op = 'DELETE' or new.data->>'role' is distinct from 'Gérante'
          or not coalesce((new.data->>'actif')::boolean, true))
     and not exists (select 1 from academie.docs d where d.col = 'acces' and d.path <> old.path
                     and d.data->>'role' = 'Gérante' and coalesce((d.data->>'actif')::boolean, true)) then
    raise exception 'Il doit rester au moins une gérante active.' using errcode = 'check_violation';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

drop trigger if exists academie_acces_gerante on academie.docs;
create trigger academie_acces_gerante before update or delete on academie.docs
  for each row execute function academie_prive.garder_une_gerante();

-- Ouverture de session : relie le compte à sa fiche d'accès, note la connexion dans le journal.
-- Même contrat qu'avant pour l'interface : renvoie le rôle, ou null si l'adresse n'est pas inscrite.
create or replace function academie.rattacher()
returns text language plpgsql security definer set search_path = '' as $$
declare e text := lower(coalesce((select auth.jwt())->>'email', '')); u text := (select auth.uid())::text; p text; r text;
begin
  if u is null or e = '' then return null; end if;
  select d.path, d.data->>'role' into p, r from academie.docs d
   where d.col = 'acces' and coalesce((d.data->>'actif')::boolean, true)
     and (d.data->>'uid' = u or (coalesce(d.data->>'uid', '') = '' and lower(d.data->>'email') = e))
   order by (d.data->>'uid' = u) desc nulls last
   limit 1;
  if p is null then
    perform academie_prive.noter_acces('connexion_refusee', null, null, jsonb_build_object('email', e));
    return null;
  end if;
  -- Le déclencheur de la table journalise le rattachement et recalcule l'annuaire.
  update academie.docs set data = data || jsonb_build_object('uid', u, 'linkedAt',
      coalesce(data->>'linkedAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')))
   where path = p and coalesce(data->>'uid', '') = '';
  if not found then perform academie_prive.reconstruire_annuaire(); end if;
  perform academie_prive.noter_acces('connexion', p, null, jsonb_build_object('role', r));
  delete from academie.docs where path = 'demandes/' || u;
  return r;
end $$;

revoke execute on function academie.rattacher() from public, anon;
grant execute on function academie.rattacher() to authenticated;
revoke execute on all functions in schema academie_prive from public, anon;
grant execute on all functions in schema academie_prive to authenticated, service_role;
-- Les fonctions qui écrivent ne servent qu'aux déclencheurs et à rattacher() : aucun compte ne les appelle.
revoke execute on function academie_prive.noter_acces(text, text, jsonb, jsonb),
  academie_prive.reconstruire_annuaire(), academie_prive.apres_changement_acces(),
  academie_prive.garder_une_gerante() from authenticated;
