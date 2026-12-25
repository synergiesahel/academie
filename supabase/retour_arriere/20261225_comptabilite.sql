-- Retour arrière de 20261225090000_comptabilite.sql : déclencheur et fonctions retirés, droits du 24 décembre rétablis.
-- Les documents comptables restent dans la table. Sans la migration, la règle générale s'appliquerait
-- et les ouvrirait à RH et support : retirer aussi la section de l'interface, ou exporter puis effacer ces lignes.
drop trigger if exists academie_compta on academie.docs;
drop function if exists academie_prive.controler_compta();

create or replace function academie_prive.lire_doc(p_col text, p_rid text, p_data jsonb)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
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
    when p_col = 'secure' then academie_prive.est_gerante()
    when p_col = 'delegation' then false          -- une délégation se révoque, elle ne s'efface pas
    when p_col = 'edites' then academie_prive.est_admin()   -- jamais un document validé (déclencheur)
    else academie_prive.peut_supprimer(p_col)
  end
$$;

drop function if exists academie_prive.voit_compta();
drop function if exists academie_prive.tableau_json(jsonb);
drop function if exists academie_prive.entier(jsonb);
drop function if exists academie_prive.achat_requis(text);
drop function if exists academie_prive.numero_suivant(text, text);
drop function if exists academie_prive.paye_achat(text, text);
