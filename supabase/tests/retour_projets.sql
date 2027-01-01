-- Vérifie que supabase/retour_arriere/20270102_projets.sql rétablit exactement les fonctions telles qu'elles
-- étaient avant la migration des projets (relevé tests.defs_projets).
do $$
declare n int; l text;
begin
  select count(*), string_agg(distinct proname, ', ') into n, l from (
    (select proname, h from tests.defs_projets
     except select p.proname, md5(pg_get_functiondef(p.oid)) from pg_proc p where p.pronamespace in ('academie_prive'::regnamespace, 'academie'::regnamespace))
    union all
    (select p.proname, md5(pg_get_functiondef(p.oid)) from pg_proc p where p.pronamespace in ('academie_prive'::regnamespace, 'academie'::regnamespace)
     except select proname, h from tests.defs_projets)) x;
  if n > 0 then raise exception 'Retour arrière des projets : fonctions différentes de l''état du 28 décembre : %', l; end if;
  if exists (select 1 from pg_trigger where tgname = 'academie_projets') then raise exception 'Déclencheur des projets encore en place.'; end if;
  raise notice 'Retour arrière des projets conforme.';
end $$;
