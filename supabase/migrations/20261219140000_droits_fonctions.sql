-- Droits de l'Académie, étape 1 sur 3 : fonctions de contrôle des droits.
-- Les fonctions sont rangées dans un schéma « academie_prive » que l'API REST n'expose pas :
-- elles servent aux politiques RLS mais ne peuvent plus être appelées par /rest/v1/rpc.
-- Le rôle d'une personne se lit dans sa fiche d'accès (collection acces), repérée par l'identifiant
-- du compte connecté ; l'adresse ne sert qu'avant le premier rattachement (fiche sans uid).
-- Voir docs/DROITS.md pour la matrice complète.

create schema if not exists academie_prive;
revoke all on schema academie_prive from public;
grant usage on schema academie_prive to authenticated, service_role;

-- Fiche d'accès active du compte connecté (null si aucune).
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

create or replace function academie_prive.role()
returns text language sql stable security definer set search_path = '' as $$
  select academie_prive.mon_acces()->>'role'
$$;

create or replace function academie_prive.mon_cid()
returns text language sql stable security definer set search_path = '' as $$
  select nullif(academie_prive.mon_acces()->>'cid', '')
$$;

create or replace function academie_prive.a_section(s text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(academie_prive.mon_acces()->'sections' ? s, false)
$$;

create or replace function academie_prive.est_gerante()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(academie_prive.role() = 'Gérante', false)
$$;

-- Gérante et Direction : lecture de toute l'Académie.
create or replace function academie_prive.est_dirigeant()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(academie_prive.role() in ('Gérante', 'Direction'), false)
$$;

-- Gérante, Direction, RH et support : gestion des ressources humaines (contrats, paie, équipe).
create or replace function academie_prive.est_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(academie_prive.role() in ('Gérante', 'Direction', 'RH et support'), false)
$$;

-- Vue sur l'équipe pour une section : par le rôle (même liste que ROLE_VIEWS dans l'interface)
-- ou par une section attribuée à la personne dans sa fiche d'accès.
create or replace function academie_prive.voit_equipe(s text)
returns boolean language sql stable security definer set search_path = '' as $$
  select academie_prive.est_dirigeant()
      or s = any (case academie_prive.role()
            when 'RH et support' then array['tableau', 'actions', 'fiche', 'feux']
            when 'Responsable de bureau' then array['tableau', 'actions', 'fiche', 'feux', 'livraison']
            when 'Senior Associate' then array['livraison']
            else array[]::text[] end)
      or academie_prive.a_section(s)
$$;

create or replace function academie_prive.cid_de_uid(u text)
returns text language sql stable security definer set search_path = '' as $$
  select nullif(d.data->>'cid', '') from academie.docs d
  where d.col = 'acces' and d.data->>'uid' = u and coalesce((d.data->>'actif')::boolean, true)
  limit 1
$$;

-- Consultant concerné par un congé partagé (leaves/<id>) : la décision leavedecisions/<id> en dépend.
create or replace function academie_prive.cid_du_conge(lid text)
returns text language sql stable security definer set search_path = '' as $$
  select nullif(d.data->>'cid', '') from academie.docs d where d.path = 'leaves/' || lid
$$;

-- Manager direct : la fiche équipe du consultant c désigne la personne connectée comme coach.
create or replace function academie_prive.est_manager_de(c text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(c is not null
    and academie_prive.mon_cid() is not null
    and c <> academie_prive.mon_cid()
    and exists (select 1 from academie.docs d
                where d.col = 'team' and d.rid = c and d.data->>'coach' = academie_prive.mon_cid()), false)
$$;

-- Le consultant c a-t-il un manager direct qui dispose d'un accès actif ?
create or replace function academie_prive.a_un_manager_actif(c text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from academie.docs t
    join academie.docs a on a.col = 'acces' and a.data->>'cid' = t.data->>'coach'
                        and coalesce((a.data->>'actif')::boolean, true)
    where t.col = 'team' and t.rid = c and coalesce(t.data->>'coach', '') not in ('', c))
$$;

-- Validation d'un congé : le manager direct ; la gérante seulement si la personne n'a pas de manager actif.
create or replace function academie_prive.peut_valider_conge(c text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(c is not null and academie_prive.role() is not null and (
    academie_prive.est_manager_de(c)
    or (academie_prive.est_gerante() and not academie_prive.a_un_manager_actif(c))), false)
$$;

-- Le document concerne-t-il la personne connectée ou une personne qu'elle encadre ?
create or replace function academie_prive.me_concerne(c text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(c is not null and (c = academie_prive.mon_cid() or academie_prive.est_manager_de(c)), false)
$$;

-- Lecture d'un document de academie.docs. Chaque branche correspond à une ligne de docs/DROITS.md.
create or replace function academie_prive.peut_lire(p_col text, p_rid text, p_data jsonb)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  u text := (select auth.uid())::text;
  r text := academie_prive.role();
  c text;
begin
  if u is null then return false; end if;
  if p_col = 'demandes' and p_rid = u then return true; end if;   -- sa propre demande de connexion
  if r is null then return false; end if;                          -- sans fiche d'accès active : rien d'autre

  case p_col
    when 'annuaire', 'settings' then
      return true;
    when 'acces' then
      return academie_prive.est_dirigeant()
          or p_data->>'uid' = u
          or (coalesce(p_data->>'uid', '') = ''
              and lower(p_data->>'email') = lower(coalesce((select auth.jwt())->>'email', '')));
    when 'demandes' then
      return academie_prive.est_dirigeant();
    when 'team' then
      return p_rid = academie_prive.mon_cid()
          or academie_prive.est_admin()
          or academie_prive.est_manager_de(p_rid)
          or exists (select 1 from academie.docs t where t.col = 'team'
                     and t.rid = academie_prive.mon_cid() and t.data->>'coach' = p_rid)
          or academie_prive.voit_equipe('tableau') or academie_prive.voit_equipe('actions')
          or academie_prive.voit_equipe('fiche') or academie_prive.voit_equipe('feux')
          or academie_prive.voit_equipe('livraison');
    when 'actions' then
      return academie_prive.me_concerne(p_data->>'cid')
          or academie_prive.voit_equipe('actions') or academie_prive.voit_equipe('tableau');
    when 'livraison' then
      return academie_prive.me_concerne(coalesce(nullif(p_data->>'cid', ''), p_rid))
          or academie_prive.voit_equipe('livraison') or academie_prive.voit_equipe('tableau');
    when 'progress' then
      return academie_prive.me_concerne(p_rid)
          or academie_prive.est_admin()
          or academie_prive.voit_equipe('fiche') or academie_prive.voit_equipe('feux')
          or academie_prive.voit_equipe('tableau');
    when 'presence' then
      return academie_prive.me_concerne(p_data->>'cid')
          or academie_prive.est_admin()
          or r = 'Responsable de bureau';
    when 'leaves' then
      return academie_prive.me_concerne(p_data->>'cid')
          or academie_prive.est_admin();
    when 'leavedecisions' then
      c := academie_prive.cid_du_conge(p_rid);
      return academie_prive.me_concerne(c)
          or academie_prive.peut_valider_conge(c)
          or academie_prive.est_admin();
    when 'perso', 'avis' then
      c := academie_prive.cid_de_uid(p_rid);
      return p_rid = u
          or academie_prive.est_manager_de(c)
          or academie_prive.peut_valider_conge(c)
          or academie_prive.est_admin();
    when 'suivi' then
      return p_rid = u
          or academie_prive.est_admin()
          or academie_prive.est_manager_de(academie_prive.cid_de_uid(p_rid))
          or academie_prive.voit_equipe('tableau') or academie_prive.voit_equipe('actions')
          or academie_prive.voit_equipe('fiche') or academie_prive.voit_equipe('feux')
          or academie_prive.voit_equipe('livraison');
    when 'evaluations', 'unaun' then
      return academie_prive.est_admin()
          or coalesce(nullif(p_data->>'cid', ''), p_rid) = academie_prive.mon_cid()
          or p_data->>'reviewer' = academie_prive.mon_cid();
    when 'validations' then
      return p_rid = u or academie_prive.est_admin();
    when 'journal' then
      return p_rid = u or academie_prive.est_gerante();
    when 'rh', 'paie', 'registre', 'verrous', 'secure' then
      return academie_prive.est_admin();
    when 'recrut', 'postes' then
      return academie_prive.est_admin() or academie_prive.a_section('recrutement');
    else
      return academie_prive.est_admin();   -- collection inconnue : administrateurs seulement
  end case;
end $$;

-- Création et modification d'un document. Appelée sur l'ancienne ligne (USING) et sur la nouvelle (WITH CHECK).
create or replace function academie_prive.peut_ecrire(p_col text, p_rid text, p_data jsonb)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  u text := (select auth.uid())::text;
begin
  if u is null then return false; end if;
  if p_col = 'demandes' then return p_rid = u; end if;   -- chacun dépose sa demande, personne d'autre
  if academie_prive.role() is null then return false; end if;

  case p_col
    when 'acces', 'annuaire', 'secure' then
      return academie_prive.est_gerante();
    when 'suivi' then
      return p_rid = u or academie_prive.est_admin();
    when 'perso', 'journal', 'validations' then
      return p_rid = u;
    when 'avis' then
      return academie_prive.peut_valider_conge(academie_prive.cid_de_uid(p_rid));
    when 'leavedecisions' then
      return academie_prive.peut_valider_conge(academie_prive.cid_du_conge(p_rid));
    when 'evaluations', 'unaun' then
      return academie_prive.est_admin()
          or coalesce(nullif(p_data->>'cid', ''), p_rid) = academie_prive.mon_cid()
          or p_data->>'reviewer' = academie_prive.mon_cid();
    when 'recrut', 'postes' then
      return academie_prive.est_admin() or academie_prive.a_section('recrutement');
    else
      -- team, settings, actions, livraison, presence, progress, leaves, rh, paie, registre, verrous
      return academie_prive.est_admin();
  end case;
end $$;

create or replace function academie_prive.peut_supprimer(p_col text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when academie_prive.role() is null then false
    when p_col in ('journal', 'validations') then false
    when p_col in ('acces', 'annuaire', 'secure', 'demandes') then academie_prive.est_gerante()
    else academie_prive.est_admin()
  end
$$;

revoke execute on all functions in schema academie_prive from public, anon;
grant execute on all functions in schema academie_prive to authenticated, service_role;
