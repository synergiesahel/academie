-- Mot de passe commun de première connexion : validité, date de fin, blocage, droits.
do $$
begin
  insert into academie.premiere_connexion (empreinte, fin)
    values (extensions.crypt('commun-fictif', extensions.gen_salt('bf', 4)), now() + interval '1 day');
  assert academie.premiere_connexion_valide('commun-fictif'), 'juste';
  assert not academie.premiere_connexion_valide('faux'), 'faux';
  assert not academie.premiere_connexion_valide(null), 'vide';
  assert (select echecs from academie.premiere_connexion) = 2, 'échecs comptés';
  update academie.premiere_connexion set echecs = 50;
  assert not academie.premiere_connexion_valide('commun-fictif'), 'bloqué après 50 échecs';
  update academie.premiere_connexion set echecs_depuis = now() - interval '11 minutes';
  assert academie.premiere_connexion_valide('commun-fictif'), 'débloqué dix minutes après';
  update academie.premiere_connexion set fin = now();
  assert not academie.premiere_connexion_valide('commun-fictif'), 'expiré';
  assert not has_table_privilege('authenticated', 'academie.premiere_connexion', 'select'), 'table fermée';
  assert not has_table_privilege('anon', 'academie.premiere_connexion', 'select'), 'table fermée';
  assert not has_function_privilege('authenticated', 'academie.premiere_connexion_valide(text)', 'execute'), 'fonction fermée';
  assert not has_function_privilege('anon', 'academie.premiere_connexion_valide(text)', 'execute'), 'fonction fermée';
  assert has_function_privilege('service_role', 'academie.premiere_connexion_valide(text)', 'execute'), 'clé de service';
  assert (select bool_and(m[1] ~* '\mwhere\M') from regexp_matches(
    pg_get_functiondef('academie.premiere_connexion_valide(text)'::regprocedure), '(update academie[^;]*);', 'gi') m),
    'UPDATE sans WHERE : refusé par l''API de Supabase (safeupdate)';
  raise notice 'Première connexion conforme.';
end $$;
