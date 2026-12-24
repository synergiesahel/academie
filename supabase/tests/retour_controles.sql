-- Vérifie le retour arrière des contrôles métier : plus de déclencheur ni de fonction, documents conservés.
do $$
declare n int; f int;
begin
  select count(*) into n from pg_trigger where tgrelid = 'academie.docs'::regclass and tgname = 'academie_metier';
  select count(*) into f from pg_proc where pronamespace = 'academie_prive'::regnamespace
    and proname in ('controler_metier','rang_evaluation','seuls_changent','contenu_paie','nombre','refuser');
  if n + f > 0 then raise exception 'Retour arrière des contrôles incomplet (% déclencheur, % fonctions)', n, f; end if;
  raise notice 'Retour arrière des contrôles conforme.';
end $$;
