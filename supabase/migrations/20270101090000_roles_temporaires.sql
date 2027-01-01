-- Rôles de l'équipe : qui les change, et rôle temporaire pour une mission.
-- 1. Section « acces » : la personne qui la reçoit inscrit, change les rôles et les sections et désactive un accès,
--    comme une gérante. Elle n'ouvre rien d'autre (ni journal, ni image de signature, ni sauvegarde).
-- 2. Personne ne change son propre accès : une autre personne qui gère les accès s'en charge. Seule exception, une
--    gérante quand personne d'autre ne gère les accès.
-- 3. demandesroles/<id> : chacun demande, pour une mission et des dates, un rôle plus élevé ou des sections en plus.
--    Une personne qui gère les accès accorde, refuse ou met fin ; jamais sur sa propre demande.
--    Une demande accordée inscrit « temporaire » dans la fiche d'accès, sans toucher au rôle habituel. Chaque contrôle
--    de droits compare les dates au jour même : le rôle habituel revient seul, sans tâche programmée.
--    Le rôle Gérante et la section « acces » ne se demandent pas : pour signer, la gérante délègue sa signature.
-- Voir docs/DROITS.md. Retour arrière : supabase/retour_arriere/20270101_roles_temporaires.sql.

-- ---------- Rôle en vigueur ----------
-- Du rôle le plus large au plus restreint (même ordre que ROLES, config/roles.js) ; null si inconnu.
create or replace function academie_prive.rang_role(r text)
returns int language sql immutable set search_path = '' as $$
  select array_position(array['Gérante', 'Direction', 'RH et support', 'Responsable de bureau', 'Senior Associate', 'Associate',
    'Implementation Associate', 'Stagiaire'], r)
$$;

-- Fiche d'accès avec le rôle et les sections du jour : ceux de la mission en cours, sinon les habituels.
create or replace function academie_prive.acces_du_jour(d jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when d->'temporaire'->>'debut' <= academie_prive.aujourdhui()::text
               and d->'temporaire'->>'fin' >= academie_prive.aujourdhui()::text
    then d || jsonb_build_object(
      'role', case when academie_prive.rang_role(d->'temporaire'->>'role') < academie_prive.rang_role(d->>'role')   -- une promotion entre-temps n'est pas rabaissée
        then d->'temporaire'->>'role' else d->>'role' end,
      'sections', (select coalesce(jsonb_agg(distinct x.s), '[]') from (
        select jsonb_array_elements_text(academie_prive.tableau_json(d->'sections')) s
        union all select jsonb_array_elements_text(academie_prive.tableau_json(d->'temporaire'->'sections'))) x))
    else d end
$$;

create or replace function academie_prive.mon_acces()
returns jsonb language sql stable security definer set search_path = '' as $$
  select academie_prive.acces_du_jour(d.data)
  from academie.docs d
  where d.col = 'acces'
    and (select auth.uid()) is not null
    and coalesce((d.data->>'actif')::boolean, true)
    and (
      d.data->>'uid' = (select auth.uid())::text
      or (coalesce(d.data->>'uid', '') = ''
          and lower(d.data->>'email') = lower(coalesce((select auth.jwt())->>'email', '')))
    )
  order by (d.data->>'uid' = (select auth.uid())::text) desc nulls last
  limit 1
$$;

create or replace function academie_prive.role_de(p_uid text)
returns text language sql stable security definer set search_path = '' as $$
  select academie_prive.acces_du_jour(d.data)->>'role' from academie.docs d
  where d.col = 'acces' and coalesce(p_uid, '') <> '' and d.data->>'uid' = p_uid and coalesce((d.data->>'actif')::boolean, true) limit 1
$$;

create or replace function academie_prive.autre_dirigeant(p_uid text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from academie.docs d where d.col = 'acces' and academie_prive.acces_du_jour(d.data)->>'role' in ('Gérante', 'Direction')
    and coalesce((d.data->>'actif')::boolean, true) and coalesce(d.data->>'uid', '') not in ('', p_uid))
$$;

create or replace function academie_prive.personne_payee(p_facture text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select jsonb_build_object('cid', q.data->>'cid', 'role', coalesce((select academie_prive.acces_du_jour(a.data)->>'role' from academie.docs a
      where a.col = 'acces' and a.data->>'cid' = q.data->>'cid' and coalesce((a.data->>'actif')::boolean, true) limit 1), ''))
    from academie.docs f join academie.docs m on m.path = 'prestations/' || (f.data->>'prestation')
      join academie.docs q on q.path = 'prestataires/' || (m.data->>'prestataire')
    where p_facture ~ '^p_' and f.path = 'factures/' || p_facture and coalesce(q.data->>'cid', '') <> ''), '{}'::jsonb)
$$;

-- ---------- Qui gère les accès ----------
create or replace function academie_prive.gere_acces()
returns boolean language sql stable security definer set search_path = '' as $$
  select academie_prive.est_gerante() or academie_prive.a_section('acces')
$$;
-- Une autre personne que celle de la fiche p_path gère-t-elle les accès ?
create or replace function academie_prive.autre_gestionnaire(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from academie.docs d where d.col = 'acces' and d.path <> p_path and coalesce((d.data->>'actif')::boolean, true)
    and coalesce(d.data->>'uid', '') <> '' and (d.data->>'role' = 'Gérante' or academie_prive.tableau_json(d.data->'sections') ? 'acces'))
$$;
create or replace function academie_prive.sections_connues(v jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(v) = 'array' and v <@ '["recrutement", "tableau", "actions", "fiche", "feux", "livraison", "comptabilite", "acces"]'::jsonb
$$;

-- ---------- Droits des collections ----------
create or replace function academie_prive.lire_doc(p_col text, p_rid text, p_data jsonb)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if p_col in ('compta', 'tresorerie', 'factures', 'previsions', 'ecritures', 'immobilisations', 'achats', 'pieces', 'prestataires', 'prestations') then
    return academie_prive.voit_compta();
  end if;
  if p_col = 'demandesroles' then
    return academie_prive.role() is not null and (p_data->>'uid' = (select auth.uid())::text or academie_prive.gere_acces());
  end if;
  if p_col in ('acces', 'demandes') and academie_prive.gere_acces() then return true; end if;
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
  if p_col = 'compta' then return academie_prive.voit_compta() and p_rid = 'main'; end if;   -- la comptabilité : propositions de fiche seulement (déclencheur)
  if p_col in ('compta', 'tresorerie', 'factures', 'previsions', 'ecritures', 'immobilisations', 'achats', 'pieces', 'prestataires', 'prestations') then
    return academie_prive.voit_compta();   -- le détail est contrôlé par le déclencheur
  end if;
  if p_col = 'demandesroles' then   -- le détail est contrôlé par le déclencheur
    return academie_prive.role() is not null and (p_data->>'uid' = (select auth.uid())::text or academie_prive.gere_acces());
  end if;
  if p_col = 'acces' then return academie_prive.gere_acces(); end if;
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
    when p_col in ('compta', 'pieces') then false   -- ni réglages, ni documents édités
    when p_col in ('compta', 'tresorerie', 'factures', 'previsions', 'ecritures', 'immobilisations', 'achats', 'pieces', 'prestataires', 'prestations') then academie_prive.voit_compta()
    when p_col = 'secure' then academie_prive.est_gerante()
    when p_col = 'delegation' then false          -- une délégation se révoque, elle ne s'efface pas
    when p_col = 'demandesroles' then false       -- une demande s'annule, elle ne s'efface pas
    when p_col = 'edites' then academie_prive.est_admin()   -- jamais un document validé (déclencheur)
    else academie_prive.peut_supprimer(p_col)
  end
$$;

-- ---------- Contrôles ----------
create or replace function academie_prive.controler_roles()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  u text := (select auth.uid())::text;
  c text := split_part(coalesce(new.path, old.path), '/', 1);
  maintenant text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  jour text := academie_prive.aujourdhui()::text;
  v0 jsonb; d jsonb; a jsonb; r text; s jsonb; deb text; f text; sienne boolean;
begin
  -- pg_trigger_depth : écriture faite par un autre déclencheur (appliquer_role), déjà contrôlée.
  if u is null or c not in ('acces', 'demandesroles') or pg_trigger_depth() > 1 then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  v0 := case when tg_op = 'INSERT' then null else old.data end;
  d := case when tg_op = 'DELETE' then null else new.data end;

  if c = 'acces' then
    if not academie_prive.gere_acces() then   -- rattacher() à l'ouverture de session ; les autres s'arrêtent à la politique RLS
      return case when tg_op = 'DELETE' then old else new end;
    end if;
    sienne := v0->>'uid' = u;
    if sienne and academie_prive.autre_gestionnaire(old.path) and (tg_op = 'DELETE' or not academie_prive.seuls_changent(
         (v0 - 'temporaire') || jsonb_build_object('sections', academie_prive.tableau_json(v0->'sections'), 'actif', coalesce(v0->'actif', 'true')),
         (d - 'temporaire') || jsonb_build_object('sections', academie_prive.tableau_json(d->'sections'), 'actif', coalesce(d->'actif', 'true')),
         array['nom', 'updatedAt'])) then
      perform academie_prive.refuser('Votre propre accès est changé par une autre personne qui gère les accès.');
    end if;
    if tg_op = 'DELETE' then return old; end if;
    if academie_prive.rang_role(d->>'role') is null and d->>'role' is distinct from v0->>'role' then
      perform academie_prive.refuser('Ce rôle n''existe pas.');
    end if;
    if d ? 'sections' and d->'sections' is distinct from v0->'sections' and not academie_prive.sections_connues(d->'sections') then
      perform academie_prive.refuser('Cette section n''existe pas.');
    end if;
    -- Un compte relié ne change de mains que par une gérante ; un compte ne sert qu'à une fiche.
    if v0 is not null and not academie_prive.est_gerante() and (lower(d->>'email') is distinct from lower(v0->>'email')
         or (coalesce(v0->>'uid', '') <> '' and d->>'uid' is distinct from v0->>'uid')) then
      perform academie_prive.refuser('La gérante seule change l''adresse ou le compte d''une fiche d''accès.');
    end if;
    if coalesce(d->>'uid', '') <> '' and d->>'uid' is distinct from v0->>'uid' and exists (
         select 1 from academie.docs x where x.col = 'acces' and x.path <> new.path and x.data->>'uid' = d->>'uid') then
      perform academie_prive.refuser('Ce compte est déjà relié à une autre fiche d''accès.');
    end if;
    -- Le rôle temporaire ne s'écrit que par une demande accordée.
    new.data := (d - 'temporaire') || case when v0 ? 'temporaire' then jsonb_build_object('temporaire', v0->'temporaire') else '{}' end;
    return new;
  end if;

  -- ---------- Demandes de rôle temporaire ----------
  if tg_op = 'DELETE' then return old; end if;
  if v0 is not null and v0->>'statut' not in ('En attente', 'Accordée') then
    perform academie_prive.refuser('Cette demande est close.');
  end if;
  sienne := v0 is null or v0->>'uid' = u;
  if v0 is not null and d->>'statut' in ('Annulée', 'Terminée', 'Refusée') then
    if d->>'statut' = 'Annulée' and (not sienne or v0->>'statut' <> 'En attente') then
      perform academie_prive.refuser('Seule la personne qui a demandé annule sa demande, avant la décision.');
    elsif d->>'statut' = 'Terminée' and v0->>'statut' <> 'Accordée' then
      perform academie_prive.refuser('Ce rôle temporaire n''a pas été accordé.');
    elsif d->>'statut' = 'Refusée' and v0->>'statut' <> 'En attente' then
      perform academie_prive.refuser('Ce rôle temporaire est déjà accordé : mettez-y fin.');
    end if;
    if d->>'statut' = 'Refusée' then
      if not academie_prive.gere_acces() or sienne then perform academie_prive.refuser('Une autre personne qui gère les accès décide de cette demande.'); end if;
      if btrim(coalesce(d->>'motifRefus', '')) = '' then perform academie_prive.refuser('Indiquez le motif du refus.'); end if;
    elsif not sienne and not academie_prive.gere_acces() then
      perform academie_prive.refuser('Une personne qui gère les accès met fin à un rôle temporaire.');
    end if;
    new.data := v0 || jsonb_build_object('statut', d->>'statut')
      || case d->>'statut' when 'Refusée' then jsonb_build_object('motifRefus', left(btrim(d->>'motifRefus'), 500)) else '{}' end
      || case d->>'statut' when 'Terminée' then jsonb_build_object('terminePar', academie_prive.mon_nom(), 'termineLe', maintenant)
                           else jsonb_build_object('decidePar', u, 'decideNom', academie_prive.mon_nom(), 'decideLe', maintenant) end;
    return new;
  end if;
  if v0 is not null and (v0->>'statut' <> 'En attente' or d->>'statut' is distinct from 'Accordée') then
    perform academie_prive.refuser('Une demande déposée ne se modifie pas : annulez-la et refaites-la.');
  end if;
  if v0 is not null and (sienne or not academie_prive.gere_acces()) then
    perform academie_prive.refuser('Une autre personne qui gère les accès décide de cette demande.');
  end if;

  -- Dépôt, ou accord (qui peut ajuster le rôle, les sections et les dates)
  if v0 is null then perform pg_advisory_xact_lock(hashtext('academie.demandesroles.' || u)); end if;
  select x.data into a from academie.docs x where x.col = 'acces' and x.data->>'uid' = coalesce(v0->>'uid', u)
    and coalesce((x.data->>'actif')::boolean, true) limit 1 for update;
  if a is null then perform academie_prive.refuser('Cette personne n''a pas d''accès actif.'); end if;
  r := coalesce(d->>'role', ''); s := coalesce(d->'sections', '[]'); deb := coalesce(d->>'debut', ''); f := coalesce(d->>'fin', '');
  if a->>'role' = 'Gérante' then perform academie_prive.refuser('La gérante a déjà tous les accès.'); end if;
  if r = 'Gérante' then perform academie_prive.refuser('Le rôle de gérante ne se donne pas pour un temps : la gérante peut déléguer sa signature.'); end if;
  if r <> '' and (academie_prive.rang_role(r) is null or academie_prive.rang_role(r) >= coalesce(academie_prive.rang_role(a->>'role'), 99)) then
    perform academie_prive.refuser('Choisissez un rôle plus élevé que le rôle habituel.');
  end if;
  if not academie_prive.sections_connues(s) or s ? 'acces' then perform academie_prive.refuser('Cette section ne se demande pas.'); end if;
  select coalesce(jsonb_agg(distinct x.v), '[]') into s from jsonb_array_elements_text(s) x(v) where not academie_prive.tableau_json(a->'sections') ? x.v;
  if r = '' and s = '[]' then perform academie_prive.refuser('Choisissez un rôle ou une section que cette personne n''a pas.'); end if;
  if academie_prive.en_date(deb) is null or academie_prive.en_date(f) is null or f < deb or f < jour then
    perform academie_prive.refuser('Indiquez une date de début, puis une date de fin à venir.');
  end if;
  deb := greatest(deb, jour);
  if f::date - deb::date > 90 then perform academie_prive.refuser('Un rôle temporaire dure 90 jours au plus.'); end if;
  if a->'temporaire'->>'fin' >= jour then
    perform academie_prive.refuser('Un rôle temporaire est déjà accordé jusqu''au ' || to_char((a->'temporaire'->>'fin')::date, 'DD/MM/YYYY') || ' : il faut d''abord y mettre fin.');
  end if;
  if v0 is null then
    if btrim(coalesce(d->>'mission', '')) = '' then perform academie_prive.refuser('Décrivez la mission.'); end if;
    if exists (select 1 from academie.docs x where x.col = 'demandesroles' and x.data->>'uid' = u and x.data->>'statut' = 'En attente') then
      perform academie_prive.refuser('Vous avez déjà une demande en attente.');
    end if;
    new.data := jsonb_build_object('uid', u, 'cid', coalesce(a->>'cid', ''), 'nom', academie_prive.mon_nom(), 'roleHabituel', a->>'role',
      'role', r, 'sections', s, 'debut', deb, 'fin', f, 'mission', left(btrim(d->>'mission'), 500), 'statut', 'En attente', 'demandeLe', maintenant);
  else
    new.data := v0 || jsonb_build_object('role', r, 'sections', s, 'debut', deb, 'fin', f, 'statut', 'Accordée',
      'decidePar', u, 'decideNom', academie_prive.mon_nom(), 'decideLe', maintenant)
      || case when (v0->>'role', v0->'sections', v0->>'fin') is distinct from (r, s, f)
           then jsonb_build_object('demande', jsonb_build_object('role', v0->>'role', 'sections', v0->'sections', 'debut', v0->>'debut', 'fin', v0->>'fin')) else '{}' end;
  end if;
  return new;
end $$;

-- Demande accordée ou terminée : inscrite dans la fiche d'accès.
create or replace function academie_prive.appliquer_role()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.col <> 'demandesroles' or tg_op <> 'UPDATE' or new.data->>'statut' is not distinct from old.data->>'statut' then return null; end if;
  if new.data->>'statut' = 'Accordée' then
    update academie.docs set data = data || jsonb_build_object('temporaire', jsonb_build_object('role', new.data->>'role', 'sections', new.data->'sections',
      'debut', new.data->>'debut', 'fin', new.data->>'fin', 'demande', new.rid, 'par', new.data->>'decideNom'))
    where col = 'acces' and data->>'uid' = new.data->>'uid';
  elsif new.data->>'statut' = 'Terminée' then
    update academie.docs set data = data - 'temporaire' where col = 'acces' and data->'temporaire'->>'demande' = new.rid;
  end if;
  return null;
end $$;

drop trigger if exists academie_roles on academie.docs;
create trigger academie_roles before insert or update or delete on academie.docs
  for each row execute function academie_prive.controler_roles();
drop trigger if exists academie_roles_appliquer on academie.docs;
create trigger academie_roles_appliquer after update on academie.docs
  for each row execute function academie_prive.appliquer_role();

-- ---------- Journal des accès, annuaire, ouverture de session ----------
alter table academie.journal_acces drop constraint if exists journal_acces_evenement_check;
alter table academie.journal_acces add constraint journal_acces_evenement_check check (evenement in (
  'connexion', 'connexion_refusee', 'inscription', 'suppression', 'rattachement', 'changement_compte',
  'changement_role', 'changement_sections', 'changement_cid', 'changement_email',
  'desactivation', 'reactivation', 'reinitialisation_mdp', 'premiere_connexion',
  'role_temporaire', 'fin_role_temporaire'));

create or replace function academie_prive.extrait_acces(d jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select case when d is null then null else jsonb_strip_nulls(jsonb_build_object(
    'email', d->'email', 'nom', d->'nom', 'cid', d->'cid', 'role', d->'role',
    'sections', coalesce(d->'sections', '[]'::jsonb), 'actif', coalesce((d->>'actif')::boolean, true),
    'uid', nullif(d->>'uid', ''), 'temporaire', d->'temporaire')) end
$$;

-- L'annuaire garde le rôle habituel et, à part, le rôle temporaire avec ses dates : l'interface applique celui du jour.
create or replace function academie_prive.reconstruire_annuaire()
returns void language plpgsql volatile security definer set search_path = '' as $$
declare m jsonb := '{}'::jsonb; x record;
begin
  for x in select d.data from academie.docs d where d.col = 'acces' and coalesce(d.data->>'uid', '') <> '' loop
    m := m || jsonb_build_object(x.data->>'uid', jsonb_build_object(
      'cid', coalesce(x.data->>'cid', ''), 'role', x.data->>'role',
      'actif', coalesce((x.data->>'actif')::boolean, true),
      'sections', case when jsonb_typeof(x.data->'sections') = 'array' then x.data->'sections' else '[]'::jsonb end)
      || case when x.data->'temporaire'->>'fin' >= academie_prive.aujourdhui()::text
           then jsonb_build_object('temporaire', (x.data->'temporaire') - 'par' - 'demande') else '{}' end);
  end loop;
  insert into academie.docs (path, data) values ('annuaire/main', jsonb_build_object('map', m, 'at', now()))
  on conflict (path) do update set data = excluded.data;
end $$;

create or replace function academie_prive.apres_changement_acces()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb; n jsonb; p text;
begin
  if tg_op = 'DELETE' then
    if old.col <> 'acces' then return null; end if;
    perform academie_prive.noter_acces('suppression', old.path, academie_prive.extrait_acces(old.data), null);
  elsif tg_op = 'INSERT' then
    if new.col <> 'acces' then return null; end if;
    perform academie_prive.noter_acces('inscription', new.path, null, academie_prive.extrait_acces(new.data));
  else
    if new.col <> 'acces' then return null; end if;
    a := academie_prive.extrait_acces(old.data); n := academie_prive.extrait_acces(new.data); p := new.path;
    if a->'role' is distinct from n->'role' then perform academie_prive.noter_acces('changement_role', p, a, n); end if;
    if a->'sections' is distinct from n->'sections' then perform academie_prive.noter_acces('changement_sections', p, a, n); end if;
    if a->'cid' is distinct from n->'cid' then perform academie_prive.noter_acces('changement_cid', p, a, n); end if;
    if lower(a->>'email') is distinct from lower(n->>'email') then perform academie_prive.noter_acces('changement_email', p, a, n); end if;
    if (a->>'actif')::boolean and not (n->>'actif')::boolean then perform academie_prive.noter_acces('desactivation', p, a, n); end if;
    if not (a->>'actif')::boolean and (n->>'actif')::boolean then perform academie_prive.noter_acces('reactivation', p, a, n); end if;
    if a->'uid' is null and n->'uid' is not null then perform academie_prive.noter_acces('rattachement', p, a, n);
    elsif a->'uid' is distinct from n->'uid' then perform academie_prive.noter_acces('changement_compte', p, a, n); end if;
    if a->'temporaire' is distinct from n->'temporaire' then
      perform academie_prive.noter_acces(case when n ? 'temporaire' then 'role_temporaire' else 'fin_role_temporaire' end, p, a, n);
    end if;
  end if;
  perform academie_prive.reconstruire_annuaire();
  return null;
end $$;

create or replace function academie.rattacher()
returns text language plpgsql security definer set search_path = '' as $$
declare e text := lower(coalesce((select auth.jwt())->>'email', '')); u text := (select auth.uid())::text; p text; r text;
begin
  if u is null or e = '' then return null; end if;
  select d.path, academie_prive.acces_du_jour(d.data)->>'role' into p, r from academie.docs d
   where d.col = 'acces' and coalesce((d.data->>'actif')::boolean, true)
     and (d.data->>'uid' = u or (coalesce(d.data->>'uid', '') = '' and lower(d.data->>'email') = e))
   order by (d.data->>'uid' = u) desc nulls last
   limit 1;
  if p is null then
    perform academie_prive.noter_acces('connexion_refusee', null, null, jsonb_build_object('email', e));
    return null;
  end if;
  -- Le déclencheur de la table journalise le rattachement et recalcule l'annuaire.
  update academie.docs set data = data || jsonb_build_object('uid', u, 'linkedAt',
      coalesce(data->>'linkedAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')))
   where path = p and coalesce(data->>'uid', '') = '';
  if not found then perform academie_prive.reconstruire_annuaire(); end if;
  perform academie_prive.noter_acces('connexion', p, null, jsonb_build_object('role', r));
  delete from academie.docs where path = 'demandes/' || u;
  return r;
end $$;

revoke execute on function academie_prive.acces_du_jour(jsonb), academie_prive.gere_acces(), academie_prive.autre_gestionnaire(text),
  academie_prive.rang_role(text), academie_prive.sections_connues(jsonb), academie_prive.controler_roles(), academie_prive.appliquer_role()
  from public, anon, authenticated;
