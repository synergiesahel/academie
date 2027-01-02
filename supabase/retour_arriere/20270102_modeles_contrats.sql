-- Retour arrière de 20270102150000_modeles_contrats.sql : droits de la collection « modeles » retirés.
-- Les modèles restent dans la base ; l'Académie ne produit plus de contrat tant que les droits ne sont pas rétablis.
create or replace function academie_prive.remplacer_code(p_fonction regprocedure, avant text, apres text)
returns void language plpgsql set search_path = '' as $$
declare f text := pg_get_functiondef(p_fonction); n int := (length(f) - length(replace(f, avant, ''))) / length(avant);
begin
  if n = 0 then return; end if;   -- déjà fait
  if n <> 1 then raise exception '% : texte trouvé % fois : %', p_fonction, n, left(avant, 80); end if;
  execute replace(f, avant, apres);
end $$;

do $patch$
begin
  perform academie_prive.remplacer_code('academie_prive.lire_doc(text, text, jsonb)', $a$  if p_col = 'modeles' then return academie_prive.est_admin(); end if;
$a$, '');
  perform academie_prive.remplacer_code('academie_prive.ecrire_doc(text, text, jsonb)', $a$  if p_col = 'modeles' then return academie_prive.est_dirigeant(); end if;
$a$, '');
  perform academie_prive.remplacer_code('academie_prive.supprimer_doc(text)', $a$    when p_col = 'modeles' then false            -- un modèle se remplace, il ne s'efface pas
$a$, '');
end $patch$;
drop function academie_prive.remplacer_code(regprocedure, text, text);
