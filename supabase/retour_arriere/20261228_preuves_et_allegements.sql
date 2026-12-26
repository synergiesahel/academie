-- Retour arrière de 20261228090000_preuves_et_allegements.sql : contrôle retiré, conditions du 27 décembre rétablies.
-- Les documents gardent leurs champs (menue, ligne, lien, contestations, rapprochement, budgets).
drop trigger if exists academie_appuis on academie.docs;
drop function if exists academie_prive.controler_appuis();

create or replace function academie_prive.remplacer_code(p_fonction regprocedure, avant text, apres text)
returns void language plpgsql set search_path = '' as $$
declare f text := pg_get_functiondef(p_fonction); n int := (length(f) - length(replace(f, avant, ''))) / length(avant);
begin
  if strpos(f, apres) > 0 and (strpos(apres, avant) > 0 or n = 0) then return; end if;   -- déjà fait
  if n <> 1 then raise exception '% : texte trouvé % fois : %', p_fonction, n, left(avant, 80); end if;
  execute replace(f, avant, apres);
end $$;

do $patch$
declare k regprocedure := 'academie_prive.controler_compta()'; w regprocedure := 'academie_prive.controler_circuits()';
begin
  perform academie_prive.remplacer_code(k, $a$'autoriseLe', 'contestations'])$a$, $a$'autoriseLe'])$a$);
  perform academie_prive.remplacer_code(k, $a$seuls_changent(v0, d, array['pointeLe', 'pointeVersLe', 'piece', 'ligne'])$a$, $a$seuls_changent(v0, d, array['pointeLe', 'piece'])$a$);
  perform academie_prive.remplacer_code(w, $a$if d->>'menue' is distinct from 'true' and academie_prive.service_requis(d->>'categorie') then$a$,
    $a$if academie_prive.service_requis(d->>'categorie') then$a$);
  perform academie_prive.remplacer_code(k, $a$if aid = '' and d->>'menue' is distinct from 'true' and academie_prive.achat_requis(d->>'categorie') then$a$,
    $a$if aid = '' and academie_prive.achat_requis(d->>'categorie') then$a$);
end $patch$;
drop function academie_prive.remplacer_code(regprocedure, text, text);

create or replace function academie_prive.jours_ouvrables(a date, b date)
returns int language sql immutable set search_path = '' as $$
  select count(*)::int from generate_series(a + 1, b, interval '1 day') j where extract(isodow from j) < 7
$$;
create or replace function academie_prive.demande_gerante(d jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
  select academie_prive.role_de(d->>'saisiPar') is not distinct from 'Gérante' or exists (
    select 1 from jsonb_array_elements_text(academie_prive.tableau_json(d->'auteurs')) x(uid) where academie_prive.role_de(x.uid) = 'Gérante')
$$;

drop function if exists academie_prive.lien_gerante(jsonb);
drop function if exists academie_prive.menues_max(text);
drop function if exists academie_prive.commission_requise(jsonb);
drop function if exists academie_prive.solde_pointe(jsonb, text);
drop function if exists academie_prive.honoraires_en_paie(jsonb, text);
drop function if exists academie_prive.meme_personne(jsonb, text);
drop function if exists academie_prive.nom_net(text);
