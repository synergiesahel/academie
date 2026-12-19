-- Vérifie que le retour arrière rétablit exactement les droits relevés avant la migration.
do $$
declare n int;
begin
  select count(*) into n from tests.resultats a join tests.resultats r using (code, persona)
   where a.phase = 'avant' and r.phase = 'retour' and (a.obtenu in ('1','ok')) <> (r.obtenu in ('1','ok'));
  if n > 0 then raise exception 'Retour arrière : % écarts avec la situation de départ', n; end if;
  raise notice 'Retour arrière conforme : mêmes droits qu''avant la migration.';
end $$;
