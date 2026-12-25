-- Retour arrière de 20261226090000_bailleurs_prestataires.sql : déclencheurs et fonctions retirés, droits du 25 décembre rétablis.
-- Les prestataires et leurs mois restent dans la table. Sans la migration, la règle générale s'appliquerait et les
-- ouvrirait à RH et support : retirer aussi la rubrique de l'interface, ou exporter puis effacer ces lignes.
drop trigger if exists academie_bailleurs on academie.docs;
drop trigger if exists academie_prestations on academie.docs;
drop function if exists academie_prive.controler_bailleurs();
drop function if exists academie_prive.controler_prestations();
drop function if exists academie_prive.seuils_atteints(jsonb, text, numeric);
drop function if exists academie_prive.nature_achat(jsonb);
drop function if exists academie_prive.bailleur_regles(text);
drop function if exists academie_prive.paye_facture(text, text, boolean);
drop function if exists academie_prive.est_beneficiaire(text);
drop function if exists academie_prive.bailleur_attendu(text, text);

-- Plus de proposition de fiche : les règles se changent de nouveau par la gérante seule.
do $patch$
declare f text := pg_get_functiondef('academie_prive.controler_compta()'::regprocedure);
  avant text := $a$coalesce(d->'regles', '{}') - 'propositions' is distinct from coalesce(v0->'regles', '{}') - 'propositions' and not academie_prive.est_gerante()$a$; apres text := $a$d->'regles' is distinct from v0->'regles' and not academie_prive.est_gerante()$a$;
begin
  if strpos(f, apres) > 0 then return; end if;
  if strpos(f, avant) = 0 then raise exception 'controler_compta() a changé : condition des règles introuvable.'; end if;
  execute replace(f, avant, apres);
end $patch$;

create or replace function academie_prive.lire_doc(p_col text, p_rid text, p_data jsonb)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if p_col in ('compta', 'tresorerie', 'factures', 'previsions', 'ecritures', 'immobilisations', 'achats', 'pieces') then
    return academie_prive.voit_compta();
  end if;
  if p_col not in ('secure', 'delegation', 'edites') then
    return academie_prive.peut_lire(p_col, p_rid, p_data);
  end if;
  if (select auth.uid()) is null or academie_prive.role() is null then return false; end if;
  case p_col
    when 'secure' then
      return academie_prive.voit_image();
    when 'delegation' then
      return academie_prive.est_dirigeant() or p_data->>'uid' = (select auth.uid())::text;
    else -- edites : la personne déléguée lit les documents en attente et ceux qu'elle a validés ou renvoyés
      return academie_prive.est_admin()
          or (academie_prive.peut_signer() and (p_data->>'statut' = 'attente'
              or (p_data->'validation'->>'uid' = (select auth.uid())::text
                  and (not coalesce((p_data->'validation'->>'image')::boolean, false) or academie_prive.voit_image()))
              or p_data->'renvoi'->>'uid' = (select auth.uid())::text));
  end case;
end $$;

create or replace function academie_prive.ecrire_doc(p_col text, p_rid text, p_data jsonb)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if p_col = 'compta' then return academie_prive.est_dirigeant() and p_rid = 'main'; end if;
  if p_col in ('compta', 'tresorerie', 'factures', 'previsions', 'ecritures', 'immobilisations', 'achats', 'pieces') then
    return academie_prive.voit_compta();   -- le détail est contrôlé par le déclencheur
  end if;
  if p_col not in ('secure', 'delegation', 'edites') then
    return academie_prive.peut_ecrire(p_col, p_rid, p_data);
  end if;
  if (select auth.uid()) is null or academie_prive.role() is null then return false; end if;
  case p_col
    when 'secure' then
      return academie_prive.est_gerante() and p_rid = 'signature';
    when 'delegation' then
      return academie_prive.est_gerante();
    else -- edites : le détail (qui soumet, qui valide) est contrôlé par le déclencheur
      return academie_prive.est_admin() or academie_prive.peut_signer();
  end case;
end $$;

create or replace function academie_prive.supprimer_doc(p_col text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when p_col in ('compta', 'pieces') then false
    when p_col in ('compta', 'tresorerie', 'factures', 'previsions', 'ecritures', 'immobilisations', 'achats', 'pieces') then academie_prive.voit_compta()
    when p_col = 'secure' then academie_prive.est_gerante()
    when p_col = 'delegation' then false          -- une délégation se révoque, elle ne s'efface pas
    when p_col = 'edites' then academie_prive.est_admin()   -- jamais un document validé (déclencheur)
    else academie_prive.peut_supprimer(p_col)
  end
$$;
