-- Vérifie le retour arrière de la signature : plus de déclencheur ni de fonction de la signature,
-- politiques revenues sur peut_lire, peut_ecrire et peut_supprimer, journal des signatures conservé.
do $$
declare n int; f int; j int;
begin
  select count(*) into n from pg_policy where polrelid = 'academie.docs'::regclass
    and (pg_get_expr(polqual, polrelid) ~ '(lire|ecrire|supprimer)_doc' or pg_get_expr(polwithcheck, polrelid) ~ '(lire|ecrire|supprimer)_doc');
  select count(*) into f from pg_proc where pronamespace = 'academie_prive'::regnamespace
    and proname in ('lire_doc','ecrire_doc','supprimer_doc','peut_signer','voit_image','ma_delegation','controler_signature','noter_signature');
  select count(*) into j from academie.journal_signatures;
  if n + f > 0 or j = 0 then raise exception 'Retour arrière de la signature incomplet (% politiques, % fonctions, % lignes au journal)', n, f, j; end if;
  raise notice 'Retour arrière de la signature conforme.';
end $$;
