-- Retour arrière de 20261227090000_circuits_validation.sql : contrôles des circuits et historique tenu par la base retirés,
-- conditions du 25 et du 26 décembre rétablies. Les documents gardent leurs champs (signatures, refus, accord, auteurs).
-- Une opération refusée garde ce statut : elle n'est ni validée, ni comptée dans les soldes.
drop trigger if exists academie_circuits on academie.docs;
drop trigger if exists academie_historique on academie.docs;
drop function if exists academie_prive.controler_circuits();
drop function if exists academie_prive.historique_decisions();
drop function if exists academie_prive.noter_decision(text, text, text, text);

create or replace function academie_prive.remplacer_code(p_fonction regprocedure, avant text, apres text)
returns void language plpgsql set search_path = '' as $$
declare f text := pg_get_functiondef(p_fonction); n int := (length(f) - length(replace(f, avant, ''))) / length(avant);
begin
  if strpos(f, apres) > 0 and (strpos(apres, avant) > 0 or n = 0) then return; end if;   -- déjà fait
  if n <> 1 then raise exception '% : texte trouvé % fois : %', p_fonction, n, left(avant, 80); end if;
  execute replace(f, avant, apres);
end $$;

do $patch$
declare k regprocedure := 'academie_prive.controler_compta()'; b regprocedure := 'academie_prive.controler_bailleurs()'; p regprocedure := 'academie_prive.controler_prestations()';
  m regprocedure := 'academie_prive.controler_metier()';
begin
  perform academie_prive.remplacer_code(m, $a$if c = 'validations' then
          if pg_trigger_depth() < 2 and e->>'type' is distinct from 'formation' then perform academie_prive.refuser('L''historique des décisions est tenu par la base.'); end if;
          e := e ||$a$,
    $a$if c = 'validations' then
          e := e ||$a$);
  perform academie_prive.remplacer_code(p, $a$'forfait', p->'accord'->'montant', 'montant', p->'accord'->'montant',$a$,
    $a$'forfait', p->'montant', 'montant', p->'montant',$a$);
  perform academie_prive.remplacer_code(p, $a$or v0->>'statut' = 'Validée' or d->>'statut' = 'Refusée' then return new; end if;$a$,
    $a$or v0->>'statut' = 'Validée' then return new; end if;$a$);
  perform academie_prive.remplacer_code(b, $a$or v0->>'statut' = 'Validée' or d->>'statut' = 'Refusée' then return new; end if;$a$,
    $a$or v0->>'statut' = 'Validée' then return new; end if;$a$);
  perform academie_prive.remplacer_code(k, $a$'motifRefus']);$a$, $a$'motifRefus']) || jsonb_build_object('saisiPar', u, 'saisiLe', maintenant);$a$);
  perform academie_prive.remplacer_code(b, $a$and not ((academie_prive.est_gerante() or academie_prive.demande_gerante(v0)) and btrim(coalesce(d->>'derogation', '')) <> '')$a$,
    $a$and not (academie_prive.est_gerante() and btrim(coalesce(d->>'derogation', '')) <> '')$a$);
  perform academie_prive.remplacer_code(k, $a$and not ((academie_prive.est_gerante() or academie_prive.demande_gerante(v0)) and btrim(coalesce(d->>'derogation', '')) <> '')$a$,
    $a$and not (academie_prive.est_gerante() and btrim(coalesce(d->>'derogation', '')) <> '')$a$);
  perform academie_prive.remplacer_code(k, $a$if v0->>'saisiPar' is not distinct from u then
        perform academie_prive.refuser('Double validation : une autre personne que celle qui a préparé la demande doit l''autoriser. Celle de la gérante revient à la direction.');$a$,
    $a$if v0->>'saisiPar' is not distinct from u and not academie_prive.est_gerante() then
        perform academie_prive.refuser('Double validation : une autre personne que celle qui a préparé la demande doit l''autoriser (ou la gérante).');$a$);
  perform academie_prive.remplacer_code(k, $a$if not (academie_prive.est_gerante() or (academie_prive.demande_gerante(v0) and academie_prive.est_dirigeant()) or (num = 'direction' and$a$,
    $a$if not (academie_prive.est_gerante() or (num = 'direction' and$a$);
  perform academie_prive.remplacer_code(k, $a$e.col in ('tresorerie', 'factures') and e.data->>'achat' = id and e.data->>'statut' is distinct from 'Refusée')$a$,
    $a$e.col in ('tresorerie', 'factures') and e.data->>'achat' = id)$a$);
  perform academie_prive.remplacer_code(k, $a$e.col = 'tresorerie' and e.data->>'facture' = id and e.data->>'statut' is distinct from 'Refusée')$a$,
    $a$e.col = 'tresorerie' and e.data->>'facture' = id)$a$);
  perform academie_prive.remplacer_code(k, $a$'Des opérations de cette période attendent encore une validation.'$a$,
    $a$'Des décaissements de cette période attendent encore une validation.'$a$);
  perform academie_prive.remplacer_code(k, $a$and coalesce(e.data->>'statut', '') not in ('Validée', 'Refusée') and e.data->>'date' <= clot::text$a$,
    $a$and e.data->>'statut' is distinct from 'Validée' and e.data->>'date' <= clot::text$a$);
  perform academie_prive.remplacer_code(k, $a$and e.data->>'annule' = d->>'annule' and e.data->>'statut' is distinct from 'Refusée' and e.path <> new.path$a$,
    $a$and e.data->>'annule' = d->>'annule' and e.path <> new.path$a$);
  perform academie_prive.remplacer_code(k, $a$if d->>'statut' = 'Refusée' then return new; end if;   -- motif et auteur : controler_circuits
    if v0->>'statut' = 'Validée' then
      if not academie_prive.seuls_changent(v0, d, array['pointeLe', 'piece']) then$a$,
    $a$if v0->>'statut' = 'Validée' then
      if not academie_prive.seuls_changent(v0, d, array['pointeLe', 'piece']) then$a$);
  perform academie_prive.remplacer_code(k, $a$new.data := (d - array['validePar', 'valideLe', 'refus']) || jsonb_build_object('statut', s1, 'signatures', x->'signatures',$a$,
    $a$new.data := (d - array['validePar', 'valideLe']) || jsonb_build_object('statut', s1,$a$);
  perform academie_prive.remplacer_code(k, $a$if s1 = 'Validée' and (d->>'sens' <> 'encaissement' or coalesce(d->>'annule', '') <> '') then
      if change then perform academie_prive.refuser('Enregistrez d''abord l''opération : une autre personne la valide ensuite.'); end if;
      x := academie_prive.signer_operation(v0, academie_prive.entier(r->'doubleDes'));
      s1 := x->>'statut';
    end if;$a$,
    $a$if s1 = 'Validée' and d->>'sens' = 'decaissement' and not academie_prive.est_gerante() then
      if not academie_prive.est_dirigeant() then perform academie_prive.refuser('Un décaissement est validé par la gérante ou la direction.'); end if;
      if change then perform academie_prive.refuser('Enregistrez d''abord le décaissement : une autre personne le valide ensuite.'); end if;
      if v0->>'saisiPar' is not distinct from u then
        perform academie_prive.refuser('Double validation : une autre personne que celle qui a saisi doit valider (ou la gérante).');
      end if;
    end if;$a$);
  perform academie_prive.remplacer_code(k, $a$array['statut', 'validePar', 'valideLe', 'saisiPar', 'saisiLe', 'piece', 'pointeLe', 'signatures', 'refus']);
    x := jsonb_build_object('statut', s1, 'signatures', case when change then '[]'::jsonb else academie_prive.tableau_json(v0->'signatures') end);$a$,
    $a$array['statut', 'validePar', 'valideLe', 'saisiPar', 'saisiLe', 'piece', 'pointeLe']);$a$);
  perform academie_prive.remplacer_code(k, $a$s1 := case when d->>'statut' = 'Validée' or (d->>'sens' = 'encaissement' and coalesce(d->>'annule', '') = '') then$a$,
    $a$s1 := case when d->>'statut' = 'Validée' or d->>'sens' <> 'decaissement' then$a$);
end $patch$;
drop function academie_prive.remplacer_code(regprocedure, text, text);

create or replace function academie_prive.peut_valider_conge(c text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(c is not null and academie_prive.role() is not null and (
    academie_prive.est_manager_de(c)
    or (academie_prive.est_gerante() and not academie_prive.a_un_manager_actif(c))), false)
$$;
create or replace function academie_prive.paye_achat(p_achat text, p_sauf text)
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case when e.data->>'sens' = 'decaissement' then (e.data->>'montant')::numeric
      when coalesce(e.data->>'annule', '') <> '' then -(e.data->>'montant')::numeric else 0 end), 0)
  from academie.docs e
  where e.col = 'tresorerie' and e.path <> p_sauf and (e.data->>'achat' = p_achat or e.data->>'facture' in
    (select f.rid from academie.docs f where f.col = 'factures' and f.data->>'achat' = p_achat))
$$;
create or replace function academie_prive.paye_facture(p_facture text, p_sauf text, p_validees boolean)
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case when e.data->>'sens' = 'decaissement' then (e.data->>'montant')::numeric else -(e.data->>'montant')::numeric end), 0)
  from academie.docs e where e.col = 'tresorerie' and e.path <> p_sauf and e.data->>'facture' = p_facture
    and (not p_validees or e.data->>'statut' = 'Validée')
$$;

drop function if exists academie_prive.signer_operation(jsonb, numeric);
drop function if exists academie_prive.role_de(text);
drop function if exists academie_prive.autre_dirigeant(text);
drop function if exists academie_prive.jours_ouvrables(date, date);
drop function if exists academie_prive.service_requis(text);
drop function if exists academie_prive.compte_precis(text);
drop function if exists academie_prive.personne_payee(text);
drop function if exists academie_prive.demande_gerante(jsonb);
drop function if exists academie_prive.offres_requises(jsonb);
drop function if exists academie_prive.contrat_au(jsonb, date);
