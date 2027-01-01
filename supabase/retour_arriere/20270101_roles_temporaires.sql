-- Retour arrière de 20270101090000_roles_temporaires.sql. Les rôles temporaires en cours cessent aussitôt ; les demandes
-- restent dans la table, sans effet. Retirer d'abord la section « acces » des fiches : elle n'ouvre plus rien ensuite.
drop trigger if exists academie_roles_appliquer on academie.docs;
drop trigger if exists academie_roles on academie.docs;

create or replace function academie_prive.mon_acces()
returns jsonb language sql stable security definer set search_path = '' as $$
  select d.data
  from academie.docs d
  where d.col = 'acces'
    and (select auth.uid()) is not null
    and coalesce((d.data->>'actif')::boolean, true)
    and (
      d.data->>'uid' = (select auth.uid())::text
      or (coalesce(d.data->>'uid', '') = ''
          and lower(d.data->>'email') = lower(coalesce((select auth.jwt())->>'email', '')))
    )
  order by (d.data->>'uid' = (select auth.uid())::text) desc nulls last
  limit 1
$$;

create or replace function academie_prive.role_de(p_uid text)
returns text language sql stable security definer set search_path = '' as $$
  select d.data->>'role' from academie.docs d
  where d.col = 'acces' and coalesce(p_uid, '') <> '' and d.data->>'uid' = p_uid and coalesce((d.data->>'actif')::boolean, true) limit 1
$$;

create or replace function academie_prive.autre_dirigeant(p_uid text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from academie.docs d where d.col = 'acces' and d.data->>'role' in ('Gérante', 'Direction')
    and coalesce((d.data->>'actif')::boolean, true) and coalesce(d.data->>'uid', '') not in ('', p_uid))
$$;

create or replace function academie_prive.personne_payee(p_facture text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select jsonb_build_object('cid', q.data->>'cid', 'role', coalesce((select a.data->>'role' from academie.docs a
      where a.col = 'acces' and a.data->>'cid' = q.data->>'cid' and coalesce((a.data->>'actif')::boolean, true) limit 1), ''))
    from academie.docs f join academie.docs m on m.path = 'prestations/' || (f.data->>'prestation')
      join academie.docs q on q.path = 'prestataires/' || (m.data->>'prestataire')
    where p_facture ~ '^p_' and f.path = 'factures/' || p_facture and coalesce(q.data->>'cid', '') <> ''), '{}'::jsonb)
$$;

create or replace function academie_prive.lire_doc(p_col text, p_rid text, p_data jsonb)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if p_col in ('compta', 'tresorerie', 'factures', 'previsions', 'ecritures', 'immobilisations', 'achats', 'pieces', 'prestataires', 'prestations') then
    return academie_prive.voit_compta();
  end if;
  if p_col not in ('secure', 'delegation', 'edites') then
    return academie_prive.peut_lire(p_col, p_rid, p_data);
  end if;
  if (select auth.uid()) is null or academie_prive.role() is null then return false; end if;
  case p_col
    when 'secure' then
      return academie_prive.voit_image();
    when 'delegation' then
      return academie_prive.est_dirigeant() or p_data->>'uid' = (select auth.uid())::text;
    else -- edites : la personne déléguée lit les documents en attente et ceux qu'elle a validés ou renvoyés
      return academie_prive.est_admin()
          or (academie_prive.peut_signer() and (p_data->>'statut' = 'attente'
              or (p_data->'validation'->>'uid' = (select auth.uid())::text
                  and (not coalesce((p_data->'validation'->>'image')::boolean, false) or academie_prive.voit_image()))
              or p_data->'renvoi'->>'uid' = (select auth.uid())::text));
  end case;
end $$;

create or replace function academie_prive.ecrire_doc(p_col text, p_rid text, p_data jsonb)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if p_col = 'compta' then return academie_prive.voit_compta() and p_rid = 'main'; end if;   -- la comptabilité : propositions de fiche seulement (déclencheur)
  if p_col in ('compta', 'tresorerie', 'factures', 'previsions', 'ecritures', 'immobilisations', 'achats', 'pieces', 'prestataires', 'prestations') then
    return academie_prive.voit_compta();   -- le détail est contrôlé par le déclencheur
  end if;
  if p_col not in ('secure', 'delegation', 'edites') then
    return academie_prive.peut_ecrire(p_col, p_rid, p_data);
  end if;
  if (select auth.uid()) is null or academie_prive.role() is null then return false; end if;
  case p_col
    when 'secure' then
      return academie_prive.est_gerante() and p_rid = 'signature';
    when 'delegation' then
      return academie_prive.est_gerante();
    else -- edites : le détail (qui soumet, qui valide) est contrôlé par le déclencheur
      return academie_prive.est_admin() or academie_prive.peut_signer();
  end case;
end $$;

create or replace function academie_prive.supprimer_doc(p_col text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when p_col in ('compta', 'pieces') then false   -- ni réglages, ni documents édités
    when p_col in ('compta', 'tresorerie', 'factures', 'previsions', 'ecritures', 'immobilisations', 'achats', 'pieces', 'prestataires', 'prestations') then academie_prive.voit_compta()
    when p_col = 'secure' then academie_prive.est_gerante()
    when p_col = 'delegation' then false          -- une délégation se révoque, elle ne s'efface pas
    when p_col = 'edites' then academie_prive.est_admin()   -- jamais un document validé (déclencheur)
    else academie_prive.peut_supprimer(p_col)
  end
$$;

create or replace function academie_prive.extrait_acces(d jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select case when d is null then null else jsonb_strip_nulls(jsonb_build_object(
    'email', d->'email', 'nom', d->'nom', 'cid', d->'cid', 'role', d->'role',
    'sections', coalesce(d->'sections', '[]'::jsonb), 'actif', coalesce((d->>'actif')::boolean, true),
    'uid', nullif(d->>'uid', ''))) end
$$;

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

-- not valid : les rôles temporaires déjà notés restent dans le journal.
alter table academie.journal_acces drop constraint if exists journal_acces_evenement_check;
alter table academie.journal_acces add constraint journal_acces_evenement_check check (evenement in (
  'connexion', 'connexion_refusee', 'inscription', 'suppression', 'rattachement', 'changement_compte',
  'changement_role', 'changement_sections', 'changement_cid', 'changement_email',
  'desactivation', 'reactivation', 'reinitialisation_mdp', 'premiere_connexion')) not valid;

drop function if exists academie_prive.appliquer_role();
drop function if exists academie_prive.controler_roles();
drop function if exists academie_prive.gere_acces();
drop function if exists academie_prive.autre_gestionnaire(text);
drop function if exists academie_prive.sections_connues(jsonb);
drop function if exists academie_prive.acces_du_jour(jsonb);
drop function if exists academie_prive.rang_role(text);
update academie.docs set data = data - 'temporaire' where col = 'acces' and data ? 'temporaire';
select academie_prive.reconstruire_annuaire();
