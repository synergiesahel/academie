-- Compare la phase « apres » aux droits attendus et imprime les tableaux du rapport.
\pset format unaligned
\pset tuples_only on
\pset fieldsep ''
select '| Code | Contrôle | Autorisé avant | Autorisé après | Conforme |';
select '|---|---|---|---|---|';
select format('| %s | %s | %s | %s | %s |', c.code, c.libelle,
  coalesce((select string_agg(r.persona, ', ' order by p.ord) from tests.resultats r join (select cle, row_number() over () ord from tests.personas) p on p.cle = r.persona
            where r.phase = 'avant' and r.code = c.code and r.obtenu in ('1','ok')), case when c.depuis = 'apres' then 'table absente' else 'personne' end),
  coalesce((select string_agg(r.persona, ', ' order by p.ord) from tests.resultats r join (select cle, row_number() over () ord from tests.personas) p on p.cle = r.persona
            where r.phase = 'apres' and r.code = c.code and r.obtenu in ('1','ok')), 'personne'),
  case when exists (select 1 from tests.resultats r where r.phase = 'apres' and r.code = c.code
                    and (r.obtenu in ('1','ok')) <> (r.persona = any (c.autorises))) then 'NON' else 'oui' end)
from tests.cibles c order by c.code;
select '';
select '| Code | Scénario | Attendu | Obtenu | Conforme |';
select '|---|---|---|---|---|';
select format('| %s | %s | %s | %s | %s |', code, libelle, nullif(attendu,''), nullif(obtenu,''),
  case when coalesce(obtenu,'') = attendu then 'oui' else 'NON' end) from tests.scenarios order by code;
\pset tuples_only off
\pset format aligned
do $$
declare n int; m int;
begin
  select count(*) into n from tests.resultats r join tests.cibles c using (code)
   where r.phase = 'apres' and (r.obtenu in ('1','ok')) <> (r.persona = any (c.autorises));
  select count(*) into m from tests.scenarios where coalesce(obtenu,'') <> attendu;
  if n + m > 0 then raise exception 'Écarts : % dans la matrice, % dans les scénarios', n, m; end if;
  raise notice 'Matrice et scénarios conformes.';
end $$;
