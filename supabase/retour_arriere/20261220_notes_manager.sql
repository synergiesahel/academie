-- Retour arrière de 20261220010000_notes_manager.sql : rétablit peut_lire et peut_ecrire
-- telles que les a créées 20261219140000_droits_fonctions.sql, puis retire coach_de.
-- Les documents de la collection « notes » restent en place et redeviennent lisibles et modifiables
-- par l'administration seulement ; les notes d'origine sont toujours dans le suivi des managers.
-- psql "$URL_BASE" -v ON_ERROR_STOP=1 -1 -f supabase/retour_arriere/20261220_notes_manager.sql

-- Lecture d'un document de academie.docs. Chaque branche correspond à une ligne de docs/DROITS.md.
create or replace function academie_prive.peut_lire(p_col text, p_rid text, p_data jsonb)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  u text := (select auth.uid())::text;
  r text := academie_prive.role();
  c text;
begin
  if u is null then return false; end if;
  if p_col = 'demandes' and p_rid = u then return true; end if;   -- sa propre demande de connexion
  if r is null then return false; end if;                          -- sans fiche d'accès active : rien d'autre

  case p_col
    when 'annuaire', 'settings' then
      return true;
    when 'acces' then
      return academie_prive.est_dirigeant()
          or p_data->>'uid' = u
          or (coalesce(p_data->>'uid', '') = ''
              and lower(p_data->>'email') = lower(coalesce((select auth.jwt())->>'email', '')));
    when 'demandes' then
      return academie_prive.est_dirigeant();
    when 'team' then
      return p_rid = academie_prive.mon_cid()
          or academie_prive.est_admin()
          or academie_prive.est_manager_de(p_rid)
          or exists (select 1 from academie.docs t where t.col = 'team'
                     and t.rid = academie_prive.mon_cid() and t.data->>'coach' = p_rid)
          or academie_prive.voit_equipe('tableau') or academie_prive.voit_equipe('actions')
          or academie_prive.voit_equipe('fiche') or academie_prive.voit_equipe('feux')
          or academie_prive.voit_equipe('livraison');
    when 'actions' then
      return academie_prive.me_concerne(p_data->>'cid')
          or academie_prive.voit_equipe('actions') or academie_prive.voit_equipe('tableau');
    when 'livraison' then
      return academie_prive.me_concerne(coalesce(nullif(p_data->>'cid', ''), p_rid))
          or academie_prive.voit_equipe('livraison') or academie_prive.voit_equipe('tableau');
    when 'progress' then
      return academie_prive.me_concerne(p_rid)
          or academie_prive.est_admin()
          or academie_prive.voit_equipe('fiche') or academie_prive.voit_equipe('feux')
          or academie_prive.voit_equipe('tableau');
    when 'presence' then
      return academie_prive.me_concerne(p_data->>'cid')
          or academie_prive.est_admin()
          or r = 'Responsable de bureau';
    when 'leaves' then
      return academie_prive.me_concerne(p_data->>'cid')
          or academie_prive.est_admin();
    when 'leavedecisions' then
      c := academie_prive.cid_du_conge(p_rid);
      return academie_prive.me_concerne(c)
          or academie_prive.peut_valider_conge(c)
          or academie_prive.est_admin();
    when 'perso', 'avis' then
      c := academie_prive.cid_de_uid(p_rid);
      return p_rid = u
          or academie_prive.est_manager_de(c)
          or academie_prive.peut_valider_conge(c)
          or academie_prive.est_admin();
    when 'suivi' then
      return p_rid = u
          or academie_prive.est_admin()
          or academie_prive.est_manager_de(academie_prive.cid_de_uid(p_rid))
          or academie_prive.voit_equipe('tableau') or academie_prive.voit_equipe('actions')
          or academie_prive.voit_equipe('fiche') or academie_prive.voit_equipe('feux')
          or academie_prive.voit_equipe('livraison');
    when 'evaluations', 'unaun' then
      return academie_prive.est_admin()
          or coalesce(nullif(p_data->>'cid', ''), p_rid) = academie_prive.mon_cid()
          or p_data->>'reviewer' = academie_prive.mon_cid();
    when 'validations' then
      return p_rid = u or academie_prive.est_admin();
    when 'journal' then
      return p_rid = u or academie_prive.est_gerante();
    when 'rh', 'paie', 'registre', 'verrous', 'secure' then
      return academie_prive.est_admin();
    when 'recrut', 'postes' then
      return academie_prive.est_admin() or academie_prive.a_section('recrutement');
    else
      return academie_prive.est_admin();   -- collection inconnue : administrateurs seulement
  end case;
end $$;

-- Création et modification d'un document. Appelée sur l'ancienne ligne (USING) et sur la nouvelle (WITH CHECK).
create or replace function academie_prive.peut_ecrire(p_col text, p_rid text, p_data jsonb)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  u text := (select auth.uid())::text;
begin
  if u is null then return false; end if;
  if p_col = 'demandes' then return p_rid = u; end if;   -- chacun dépose sa demande, personne d'autre
  if academie_prive.role() is null then return false; end if;

  case p_col
    when 'acces', 'annuaire', 'secure' then
      return academie_prive.est_gerante();
    when 'suivi' then
      return p_rid = u or academie_prive.est_admin();
    when 'perso', 'journal', 'validations' then
      return p_rid = u;
    when 'avis' then
      return academie_prive.peut_valider_conge(academie_prive.cid_de_uid(p_rid));
    when 'leavedecisions' then
      return academie_prive.peut_valider_conge(academie_prive.cid_du_conge(p_rid));
    when 'evaluations', 'unaun' then
      return academie_prive.est_admin()
          or coalesce(nullif(p_data->>'cid', ''), p_rid) = academie_prive.mon_cid()
          or p_data->>'reviewer' = academie_prive.mon_cid();
    when 'recrut', 'postes' then
      return academie_prive.est_admin() or academie_prive.a_section('recrutement');
    else
      -- team, settings, actions, livraison, presence, progress, leaves, rh, paie, registre, verrous
      return academie_prive.est_admin();
  end case;
end $$;

drop function if exists academie_prive.coach_de(text);
