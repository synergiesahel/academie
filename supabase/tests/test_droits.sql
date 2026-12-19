-- Exécute toute la matrice pour toutes les personas. Variable psql « phase » : avant ou apres.
insert into tests.resultats (phase, code, persona, obtenu)
select :'phase', c.code, p.cle, tests.essai(p.cle, c.mode, c.requete)
from tests.cibles c cross join tests.personas p
where c.depuis = 'avant' or :'phase' = 'apres';
