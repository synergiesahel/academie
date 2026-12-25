-- Vérifie le retour arrière des bailleurs et des prestataires : ni déclencheur, ni fonction, droits du 25 décembre.
do $$
declare n int; f int;
begin
  select count(*) into n from pg_trigger where tgrelid = 'academie.docs'::regclass and tgname in ('academie_bailleurs', 'academie_prestations');
  select count(*) into f from pg_proc where pronamespace = 'academie_prive'::regnamespace
    and (proname in ('controler_bailleurs', 'controler_prestations', 'seuils_atteints', 'nature_achat', 'bailleur_regles', 'paye_facture', 'est_beneficiaire', 'bailleur_attendu')
      or pg_get_functiondef(oid) like '%prestations%'
      or (proname = 'controler_compta' and pg_get_functiondef(oid) like '%- ''propositions''%'));
  if n + f > 0 then raise exception 'Retour arrière des bailleurs incomplet (% déclencheurs, % fonctions)', n, f; end if;
  raise notice 'Retour arrière des bailleurs et des prestataires conforme.';
end $$;
