-- Modèles de contrat : collection « modeles » (cdd, cdi, consultant, prestation, avenant).
-- S'ajoute à la migration des projets. Aucune donnée n'est modifiée, aucune table n'est créée.
--   lecture      la gérante, la direction, RH et support : qui produit les contrats.
--   écriture     la gérante et la direction.
--   suppression  personne : un modèle se remplace.
-- Le texte des modèles n'est pas dans ce dépôt public ; il s'enregistre à part, dans la base.
-- Voir docs/DROITS.md. Retour arrière : supabase/retour_arriere/20270102_modeles_contrats.sql.

-- Chaque remplacement porte sur un texte présent une seule fois ; sinon la migration s'arrête sans rien changer.
create or replace function academie_prive.remplacer_code(p_fonction regprocedure, avant text, apres text)
returns void language plpgsql set search_path = '' as $$
declare f text := pg_get_functiondef(p_fonction); n int := (length(f) - length(replace(f, avant, ''))) / length(avant);
begin
  if strpos(f, apres) > 0 and (strpos(apres, avant) > 0 or n = 0) then return; end if;   -- déjà fait
  if n <> 1 then raise exception '% : texte trouvé % fois : %', p_fonction, n, left(avant, 80); end if;
  execute replace(f, avant, apres);
end $$;

do $patch$
begin
  perform academie_prive.remplacer_code('academie_prive.lire_doc(text, text, jsonb)', $a$  if p_col not in ('secure', 'delegation', 'edites') then$a$,
    $a$  if p_col = 'modeles' then return academie_prive.est_admin(); end if;
  if p_col not in ('secure', 'delegation', 'edites') then$a$);
  perform academie_prive.remplacer_code('academie_prive.ecrire_doc(text, text, jsonb)', $a$  if p_col not in ('secure', 'delegation', 'edites') then$a$,
    $a$  if p_col = 'modeles' then return academie_prive.est_dirigeant(); end if;
  if p_col not in ('secure', 'delegation', 'edites') then$a$);
  perform academie_prive.remplacer_code('academie_prive.supprimer_doc(text)', $a$    when p_col = 'secure' then academie_prive.est_gerante()$a$,
    $a$    when p_col = 'modeles' then false            -- un modèle se remplace, il ne s'efface pas
    when p_col = 'secure' then academie_prive.est_gerante()$a$);
end $patch$;
drop function academie_prive.remplacer_code(regprocedure, text, text);
