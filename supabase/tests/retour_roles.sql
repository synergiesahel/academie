-- Vérifie que supabase/retour_arriere/20270101_roles_temporaires.sql rétablit exactement les fonctions
-- telles qu'elles étaient avant la migration des rôles temporaires (relevé tests.defs_roles).
do $$
declare n int; l text;
begin
  select count(*), string_agg(distinct proname, ', ') into n, l from (
    (select proname, h from tests.defs_roles
     except select p.proname, md5(pg_get_functiondef(p.oid)) from pg_proc p where p.pronamespace = 'academie_prive'::regnamespace)
    union all
    (select p.proname, md5(pg_get_functiondef(p.oid)) from pg_proc p where p.pronamespace = 'academie_prive'::regnamespace
     except select proname, h from tests.defs_roles)) x;
  if n > 0 then raise exception 'Retour arrière des rôles : fonctions différentes : %', l; end if;
  if exists (select 1 from pg_trigger where tgname = 'academie_roles') then raise exception 'Déclencheur des rôles encore en place.'; end if;
  raise notice 'Retour arrière des rôles temporaires conforme.';
end $$;
