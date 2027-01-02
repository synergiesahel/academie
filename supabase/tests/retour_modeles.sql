-- Vérifie que supabase/retour_arriere/20270102_modeles_contrats.sql rétablit exactement les fonctions telles qu'elles
-- étaient avant la migration des modèles (relevé tests.defs_modeles).
do $$
declare n int; l text;
begin
  select count(*), string_agg(distinct proname, ', ') into n, l from (
    (select proname, h from tests.defs_modeles
     except select p.proname, md5(pg_get_functiondef(p.oid)) from pg_proc p where p.pronamespace in ('academie_prive'::regnamespace, 'academie'::regnamespace))
    union all
    (select p.proname, md5(pg_get_functiondef(p.oid)) from pg_proc p where p.pronamespace in ('academie_prive'::regnamespace, 'academie'::regnamespace)
     except select proname, h from tests.defs_modeles)) x;
  if n > 0 then raise exception 'Retour arrière des modèles : fonctions différentes de l''état d''avant : %', l; end if;
  raise notice 'Retour arrière des modèles conforme.';
end $$;
