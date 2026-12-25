-- Vérifie le retour arrière de la comptabilité : ni déclencheur, ni fonction, droits du 24 décembre.
do $$
declare n int; f int;
begin
  select count(*) into n from pg_trigger where tgrelid = 'academie.docs'::regclass and tgname = 'academie_compta';
  select count(*) into f from pg_proc where pronamespace = 'academie_prive'::regnamespace
    and (proname in ('controler_compta', 'voit_compta', 'entier', 'tableau_json', 'achat_requis', 'numero_suivant', 'paye_achat') or pg_get_functiondef(oid) like '%voit_compta%');
  if n + f > 0 then raise exception 'Retour arrière de la comptabilité incomplet (% déclencheur, % fonctions)', n, f; end if;
  raise notice 'Retour arrière de la comptabilité conforme.';
end $$;
