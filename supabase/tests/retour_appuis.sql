-- Vérifie que supabase/retour_arriere/20261228_preuves_et_allegements.sql rétablit exactement les fonctions
-- telles qu'elles étaient avant la migration des preuves et des allègements (relevé tests.defs_appuis).
do $$
declare n int; l text;
begin
  select count(*), string_agg(distinct proname, ', ') into n, l from (
    (select proname, h from tests.defs_appuis
     except select p.proname, md5(pg_get_functiondef(p.oid)) from pg_proc p where p.pronamespace = 'academie_prive'::regnamespace)
    union all
    (select p.proname, md5(pg_get_functiondef(p.oid)) from pg_proc p where p.pronamespace = 'academie_prive'::regnamespace
     except select proname, h from tests.defs_appuis)) x;
  if n > 0 then raise exception 'Retour arrière des preuves : fonctions différentes de l''état du 27 décembre : %', l; end if;
  if exists (select 1 from pg_trigger where tgname = 'academie_appuis') then raise exception 'Déclencheur des preuves encore en place.'; end if;
  raise notice 'Retour arrière des preuves et des allègements conforme.';
end $$;
