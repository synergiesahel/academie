-- Vérifie que supabase/retour_arriere/20261220_notes_manager.sql rétablit exactement les fonctions
-- de droits telles qu'elles étaient avant la migration des notes (relevé tests.defs_t3).
do $$
declare n int;
begin
  select count(*) into n from (
    (select proname, h from tests.defs_t3
     except select p.proname, md5(pg_get_functiondef(p.oid)) from pg_proc p where p.pronamespace = 'academie_prive'::regnamespace)
    union all
    (select p.proname, md5(pg_get_functiondef(p.oid)) from pg_proc p where p.pronamespace = 'academie_prive'::regnamespace
     except select proname, h from tests.defs_t3)) x;
  if n > 0 then raise exception 'Retour arrière des notes : % fonctions différentes de l''état du 19 décembre', n; end if;
  raise notice 'Retour arrière des notes conforme : fonctions de droits identiques à celles du 19 décembre.';
end $$;
