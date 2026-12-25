-- Vérifie que supabase/retour_arriere/20261227_circuits_validation.sql rétablit exactement les fonctions
-- telles qu'elles étaient avant la migration des circuits de validation (relevé tests.defs_circuits).
do $$
declare n int; l text;
begin
  select count(*), string_agg(distinct proname, ', ') into n, l from (
    (select proname, h from tests.defs_circuits
     except select p.proname, md5(pg_get_functiondef(p.oid)) from pg_proc p where p.pronamespace = 'academie_prive'::regnamespace)
    union all
    (select p.proname, md5(pg_get_functiondef(p.oid)) from pg_proc p where p.pronamespace = 'academie_prive'::regnamespace
     except select proname, h from tests.defs_circuits)) x;
  if n > 0 then raise exception 'Retour arrière des circuits : fonctions différentes de l''état du 26 décembre : %', l; end if;
  if exists (select 1 from pg_trigger where tgname in ('academie_circuits', 'academie_historique')) then raise exception 'Déclencheur des circuits encore en place.'; end if;
  raise notice 'Retour arrière des circuits de validation conforme.';
end $$;
