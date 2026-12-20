-- Notes du manager sur la progression de ses encadrés (complète les migrations du 19 décembre 2026).
-- Jusqu'ici, le manager qui n'est pas administrateur rangeait ses notes dans son propre suivi
-- (suivi/<son compte>, champ notes) : l'encadré ne pouvait pas les lire sans lire tout ce suivi.
-- Elles ont désormais leur collection « notes », un document par paire encadré et manager :
--   notes/<cid de l'encadré>_<cid du manager>  { cid, coach, items: { <module>: { n, at } } }
-- Lecture : l'encadré (pour les notes de son manager actuel), le manager qui les a écrites tant
-- qu'il encadre la personne, l'administration et les sections fiche, feux et tableau (comme progress).
-- Écriture : le manager direct seulement. Le suivi du manager reste fermé à l'encadré.
-- Voir docs/DROITS.md. Retour arrière : supabase/retour_arriere/20261220_notes_manager.sql.

-- Manager direct actuel du consultant c (champ coach de sa fiche équipe).
create or replace function academie_prive.coach_de(c text)
returns text language sql stable security definer set search_path = '' as $$
  select nullif(d.data->>'coach', '') from academie.docs d where d.col = 'team' and d.rid = c
$$;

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
    when 'notes' then
      -- notes/<encadré>_<manager> : notes que le manager direct donne aux livrables de formation de son encadré
      c := nullif(p_data->>'cid', '');
      return (c = academie_prive.mon_cid()                                   -- l'encadré lui-même,
              and p_data->>'coach' = academie_prive.coach_de(c)              -- pour les notes de son manager actuel
              and p_rid = c || '_' || (p_data->>'coach'))
          or (p_data->>'coach' = academie_prive.mon_cid() and academie_prive.est_manager_de(c))  -- leur auteur
          or academie_prive.est_admin()
          or academie_prive.voit_equipe('fiche') or academie_prive.voit_equipe('feux')
          or academie_prive.voit_equipe('tableau');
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
    when 'notes' then
      -- seul le manager direct écrit, et seulement dans le document qui porte son code et celui de l'encadré
      return p_data->>'coach' = academie_prive.mon_cid()
          and academie_prive.est_manager_de(p_data->>'cid')
          and p_rid = (p_data->>'cid') || '_' || academie_prive.mon_cid();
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

revoke execute on function academie_prive.coach_de(text) from public, anon;
grant execute on function academie_prive.coach_de(text) to authenticated, service_role;

-- Reprise des notes déjà rangées dans le suivi des managers, pour les encadrés qu'ils encadrent encore.
-- Les notes restent aussi dans le suivi, que rien n'efface ; un document notes déjà présent n'est pas modifié.
insert into academie.docs (path, data)
select 'notes/' || n.key || '_' || m.cid,
       jsonb_build_object('cid', n.key, 'coach', m.cid, 'items', n.value)
from academie.docs s
cross join lateral (
  select coalesce(nullif(s.data->>'cid', ''),
                  (select nullif(a.data->>'cid', '') from academie.docs a
                   where a.col = 'acces' and a.data->>'uid' = s.rid limit 1)) as cid
) m
cross join lateral jsonb_each(case when jsonb_typeof(s.data->'notes') = 'object' then s.data->'notes' else '{}'::jsonb end) n
where s.col = 'suivi'
  and m.cid is not null
  and jsonb_typeof(n.value) = 'object'
  and academie_prive.coach_de(n.key) = m.cid
on conflict (path) do nothing;
