-- Retour arrière de 20270102090000_projets.sql : contrôle, droits et lecture par projet retirés.
-- Les projets et le champ « projet » des actions restent en place ; la liste n'est plus lue ni modifiée que par l'administration.
drop trigger if exists academie_projets on academie.docs;
drop function if exists academie.actions_de_mes_projets();
drop function if exists academie_prive.controler_projets();
drop function if exists academie_prive.controler_rattachement(jsonb, jsonb);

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
  perform academie_prive.remplacer_code('academie_prive.lire_doc(text, text, jsonb)', $a$  if p_col = 'projets' then return (select auth.uid()) is not null and academie_prive.role() is not null; end if;
$a$, '');
  perform academie_prive.remplacer_code('academie_prive.ecrire_doc(text, text, jsonb)', $a$  if p_col = 'projets' then return (select auth.uid()) is not null and academie_prive.role() is not null; end if;   -- qui crée, qui modifie : déclencheur
$a$, '');
  perform academie_prive.remplacer_code('academie_prive.supprimer_doc(text)', $a$    when p_col = 'projets' then academie_prive.role() is not null   -- sans action, par qui le tient (déclencheur)
$a$, '');
end $patch$;
drop function academie_prive.remplacer_code(regprocedure, text, text);
drop function if exists academie_prive.tient_projet(jsonb);
drop function if exists academie_prive.cree_projet();
