-- Retour arrière des droits du 19 décembre 2026 (migrations 20261219140000 à 20261219140200).
-- Rétablit les 13 politiques, les fonctions et la fonction rattacher() relevées dans
-- backup/2026-12-19/base/schema-academie.sql. Le journal des accès est conservé (table seulement
-- privée de ses déclencheurs) pour ne pas perdre la trace des connexions et des changements de rôle.
-- Usage : psql "$URL_BASE" -v ON_ERROR_STOP=1 -1 -f supabase/retour_arriere/20261219_droits.sql

drop policy if exists "droits lecture" on academie.docs;
drop policy if exists "droits creation" on academie.docs;
drop policy if exists "droits modification" on academie.docs;
drop policy if exists "droits suppression" on academie.docs;
drop trigger if exists academie_acces_journal on academie.docs;
drop trigger if exists academie_acces_gerante on academie.docs;

set check_function_bodies = off;
CREATE OR REPLACE FUNCTION academie.a_section(s text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(bool_or(coalesce(d.data->'sections','[]'::jsonb) ? s), false)
  from academie.docs d
  where d.col='acces'
    and lower(d.data->>'email') = lower(coalesce(auth.jwt()->>'email',''))
    and coalesce((d.data->>'actif')::boolean, true)
$function$
;
CREATE OR REPLACE FUNCTION academie.cid_de_uid(u text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select d.data->>'cid' from academie.docs d
  where d.col='acces' and d.data->>'uid' = u and coalesce((d.data->>'actif')::boolean,true)
  limit 1
$function$
;
CREATE OR REPLACE FUNCTION academie.est_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(academie.role_courant() in ('Gérante','Direction','RH et support'), false) $function$
;

CREATE OR REPLACE FUNCTION academie.est_gerante()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(academie.role_courant() = 'Gérante', false) $function$
;

CREATE OR REPLACE FUNCTION academie.est_manager_de(c text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(c is not null and academie.mon_cid() is not null and exists(
    select 1 from academie.docs d where d.col='team' and d.rid = c and d.data->>'coach' = academie.mon_cid()
  ), false)
$function$
;
CREATE OR REPLACE FUNCTION academie.mon_cid()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select d.data->>'cid' from academie.docs d
  where d.col='acces' and lower(d.data->>'email')=lower(coalesce(auth.jwt()->>'email',''))
    and coalesce((d.data->>'actif')::boolean,true) and coalesce(d.data->>'cid','')<>''
  limit 1 $function$
;

CREATE OR REPLACE FUNCTION academie.rattacher()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare e text := lower(coalesce(auth.jwt()->>'email','')); u text := auth.uid()::text; p text; r text; m jsonb := '{}'::jsonb; x record;
begin
  if u is null or e = '' then return null; end if;
  select d.path, d.data->>'role' into p, r from academie.docs d
   where d.col='acces' and lower(d.data->>'email')=e and coalesce((d.data->>'actif')::boolean,true)
     and coalesce(d.data->>'uid','') in ('', u)
   limit 1;
  if p is null then return null; end if;
  update academie.docs set data = data || jsonb_build_object('uid', u, 'linkedAt', coalesce(data->>'linkedAt', to_char(now() at time zone 'utc','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')))
   where path = p and coalesce(data->>'uid','') = '';
  for x in select d.data from academie.docs d where d.col='acces' and coalesce(d.data->>'uid','') <> '' loop
    m := m || jsonb_build_object(x.data->>'uid', jsonb_build_object('cid', coalesce(x.data->>'cid',''), 'role', x.data->>'role', 'actif', coalesce((x.data->>'actif')::boolean,true)));
  end loop;
  insert into academie.docs(path, data) values ('annuaire/main', jsonb_build_object('map', m, 'at', now()))
  on conflict (path) do update set data = excluded.data;
  delete from academie.docs where path = 'demandes/' || u;
  return r;
end $function$
;

CREATE OR REPLACE FUNCTION academie.role_courant()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select d.data->>'role' from academie.docs d
  where d.col = 'acces'
    and lower(d.data->>'email') = lower(coalesce(auth.jwt()->>'email',''))
    and coalesce((d.data->>'actif')::boolean, true)
  order by (d.data->>'uid') = auth.uid()::text desc nulls last
  limit 1
$function$
;
create policy creation on academie.docs as PERMISSIVE for INSERT to authenticated
  with check ((((col = 'demandes'::text) AND (rid = (( SELECT auth.uid() AS uid))::text)) OR (( SELECT academie.est_admin() AS est_admin) AND (col <> ALL (ARRAY['journal'::text, 'validations'::text]))) OR ((( SELECT academie.role_courant() AS role_courant) IS NOT NULL) AND (((col = ANY (ARRAY['suivi'::text, 'perso'::text, 'journal'::text, 'avis'::text, 'validations'::text])) AND (rid = (( SELECT auth.uid() AS uid))::text)) OR ((col = ANY (ARRAY['suivi'::text, 'avis'::text])) AND (( SELECT academie.role_courant() AS role_courant) = ANY (ARRAY['Responsable de bureau'::text, 'Senior Associate'::text])))))));
create policy "delegation recrutement creation" on academie.docs as PERMISSIVE for INSERT to authenticated
  with check (((col = ANY (ARRAY['recrut'::text, 'postes'::text])) AND ( SELECT academie.a_section('recrutement'::text) AS a_section)));
create policy "delegation recrutement lecture" on academie.docs as PERMISSIVE for SELECT to authenticated
  using (((col = ANY (ARRAY['recrut'::text, 'postes'::text])) AND ( SELECT academie.a_section('recrutement'::text) AS a_section)));
create policy "delegation recrutement modification" on academie.docs as PERMISSIVE for UPDATE to authenticated
  using (((col = ANY (ARRAY['recrut'::text, 'postes'::text])) AND ( SELECT academie.a_section('recrutement'::text) AS a_section)))
  with check (((col = ANY (ARRAY['recrut'::text, 'postes'::text])) AND ( SELECT academie.a_section('recrutement'::text) AS a_section)));
create policy "evaluations ecriture" on academie.docs as PERMISSIVE for INSERT to authenticated
  with check (((col = ANY (ARRAY['evaluations'::text, 'unaun'::text])) AND (( SELECT academie.role_courant() AS role_courant) IS NOT NULL) AND (( SELECT academie.est_admin() AS est_admin) OR ((data ->> 'cid'::text) = ( SELECT academie.mon_cid() AS mon_cid)) OR ((data ->> 'reviewer'::text) = ( SELECT academie.mon_cid() AS mon_cid)))));
create policy "evaluations lecture" on academie.docs as PERMISSIVE for SELECT to authenticated
  using (((col = ANY (ARRAY['evaluations'::text, 'unaun'::text])) AND (( SELECT academie.role_courant() AS role_courant) IS NOT NULL) AND (( SELECT academie.est_admin() AS est_admin) OR ((data ->> 'cid'::text) = ( SELECT academie.mon_cid() AS mon_cid)) OR ((data ->> 'reviewer'::text) = ( SELECT academie.mon_cid() AS mon_cid)))));
create policy "evaluations modification" on academie.docs as PERMISSIVE for UPDATE to authenticated
  using (((col = ANY (ARRAY['evaluations'::text, 'unaun'::text])) AND (( SELECT academie.role_courant() AS role_courant) IS NOT NULL) AND (( SELECT academie.est_admin() AS est_admin) OR ((data ->> 'cid'::text) = ( SELECT academie.mon_cid() AS mon_cid)) OR ((data ->> 'reviewer'::text) = ( SELECT academie.mon_cid() AS mon_cid)))))
  with check (((col = ANY (ARRAY['evaluations'::text, 'unaun'::text])) AND (( SELECT academie.role_courant() AS role_courant) IS NOT NULL) AND (( SELECT academie.est_admin() AS est_admin) OR ((data ->> 'cid'::text) = ( SELECT academie.mon_cid() AS mon_cid)) OR ((data ->> 'reviewer'::text) = ( SELECT academie.mon_cid() AS mon_cid)))));
create policy lecture on academie.docs as PERMISSIVE for SELECT to authenticated
  using ((((col = 'demandes'::text) AND (rid = (( SELECT auth.uid() AS uid))::text)) OR ((( SELECT academie.role_courant() AS role_courant) IS NOT NULL) AND ((col <> ALL (ARRAY['paie'::text, 'registre'::text, 'rh'::text, 'recrut'::text, 'postes'::text, 'acces'::text, 'demandes'::text, 'secure'::text, 'verrous'::text, 'journal'::text, 'perso'::text, 'validations'::text, 'evaluations'::text, 'unaun'::text])) OR (( SELECT academie.est_admin() AS est_admin) AND (col <> 'journal'::text)) OR ((col = 'journal'::text) AND (( SELECT academie.est_gerante() AS est_gerante) OR (rid = (( SELECT auth.uid() AS uid))::text))) OR ((col = ANY (ARRAY['perso'::text, 'validations'::text])) AND (rid = (( SELECT auth.uid() AS uid))::text))))));
create policy "manager conges avis creation" on academie.docs as PERMISSIVE for INSERT to authenticated
  with check ((((col = 'avis'::text) AND academie.est_manager_de(academie.cid_de_uid(rid))) OR ((col = 'leavedecisions'::text) AND academie.est_manager_de((data ->> 'cid'::text)))));
create policy "manager conges avis modification" on academie.docs as PERMISSIVE for UPDATE to authenticated
  using ((((col = 'avis'::text) AND academie.est_manager_de(academie.cid_de_uid(rid))) OR ((col = 'leavedecisions'::text) AND academie.est_manager_de((data ->> 'cid'::text)))))
  with check ((((col = 'avis'::text) AND academie.est_manager_de(academie.cid_de_uid(rid))) OR ((col = 'leavedecisions'::text) AND academie.est_manager_de((data ->> 'cid'::text)))));
create policy "manager conges lecture" on academie.docs as PERMISSIVE for SELECT to authenticated
  using (((col = 'perso'::text) AND ( SELECT academie.est_manager_de(academie.cid_de_uid(docs.rid)) AS est_manager_de)));
create policy modification on academie.docs as PERMISSIVE for UPDATE to authenticated
  using ((((col = 'demandes'::text) AND (rid = (( SELECT auth.uid() AS uid))::text)) OR (( SELECT academie.est_admin() AS est_admin) AND (col <> ALL (ARRAY['journal'::text, 'validations'::text]))) OR ((( SELECT academie.role_courant() AS role_courant) IS NOT NULL) AND (((col = ANY (ARRAY['suivi'::text, 'perso'::text, 'journal'::text, 'avis'::text, 'validations'::text])) AND (rid = (( SELECT auth.uid() AS uid))::text)) OR ((col = ANY (ARRAY['suivi'::text, 'avis'::text])) AND (( SELECT academie.role_courant() AS role_courant) = ANY (ARRAY['Responsable de bureau'::text, 'Senior Associate'::text])))))))
  with check ((((col = 'demandes'::text) AND (rid = (( SELECT auth.uid() AS uid))::text)) OR (( SELECT academie.est_admin() AS est_admin) AND (col <> ALL (ARRAY['journal'::text, 'validations'::text]))) OR ((( SELECT academie.role_courant() AS role_courant) IS NOT NULL) AND (((col = ANY (ARRAY['suivi'::text, 'perso'::text, 'journal'::text, 'avis'::text, 'validations'::text])) AND (rid = (( SELECT auth.uid() AS uid))::text)) OR ((col = ANY (ARRAY['suivi'::text, 'avis'::text])) AND (( SELECT academie.role_courant() AS role_courant) = ANY (ARRAY['Responsable de bureau'::text, 'Senior Associate'::text])))))));
create policy suppression on academie.docs as PERMISSIVE for DELETE to authenticated
  using ((( SELECT academie.est_admin() AS est_admin) AND (col <> ALL (ARRAY['journal'::text, 'validations'::text]))));

grant all on academie.docs to authenticated, service_role;  -- état du 19 décembre 2026
grant execute on all functions in schema academie to authenticated;
revoke all on academie.journal_acces from authenticated;
drop schema if exists academie_prive cascade;
