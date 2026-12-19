-- Schéma « academie » du projet Supabase rvsqkczcpqhodvyakppq (projet « cvit »), relevé le 19 décembre 2026.
-- Structure, fonctions, index, déclencheur, politiques RLS et droits, sans aucune donnée.
-- Les données sont sauvegardées hors du dépôt (dépôt public) : voir backup/2026-12-19/README.md.

create schema if not exists academie;

create table if not exists academie.docs (
  path text primary key,
  col text generated always as (split_part(path, '/', 1)) stored,
  rid text generated always as (substr(path, position('/' in path) + 1)) stored,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);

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

CREATE OR REPLACE FUNCTION academie.touch()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin new.updated_at := now(); new.updated_by := auth.uid(); return new; end $function$
;

CREATE INDEX academie_docs_acces_email ON academie.docs USING btree (lower((data ->> 'email'::text))) WHERE (col = 'acces'::text);

CREATE INDEX academie_docs_col ON academie.docs USING btree (col);

CREATE TRIGGER academie_touch BEFORE INSERT OR UPDATE ON academie.docs FOR EACH ROW EXECUTE FUNCTION academie.touch();

alter table academie.docs enable row level security;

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

grant usage on schema academie to authenticated, service_role;
grant all on academie.docs to authenticated, service_role;  -- état constaté le 19/12/2026, à restreindre (voir AUDIT.md)
alter publication supabase_realtime add table academie.docs;
