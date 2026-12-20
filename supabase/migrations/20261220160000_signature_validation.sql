-- Signature de la gérante sur les documents édités (complète les migrations du 19 et du 20 décembre 2026).
-- Trois collections de academie.docs et un journal :
--   secure/signature   image de la signature (PNG en data URL), importée par la gérante elle-même
--   delegation/<id>    délégation de signature à une personne nommée, avec une date de fin
--   edites/<réf.>      document numéroté : en attente, validé (signé) ou renvoyé
--   academie.journal_signatures   une ligne par import, délégation, soumission, validation, renvoi
-- Seule la gérante, ou la personne à qui elle a délégué sa signature (délégation en cours), valide.
-- L'image n'est lisible que par la gérante, et par la personne déléguée si la gérante l'a permis.
-- Un document validé ne peut plus être modifié ni supprimé.
-- Les règles des autres collections ne changent pas : les politiques appellent les fonctions
-- lire_doc, ecrire_doc et supprimer_doc, qui traitent ces trois collections et renvoient
-- les autres à peut_lire, peut_ecrire et peut_supprimer.
-- Voir docs/DROITS.md. Retour arrière : supabase/retour_arriere/20261220_signature.sql.

-- ---------- Journal des signatures ----------
create table if not exists academie.journal_signatures (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  acteur uuid,
  acteur_email text,
  evenement text not null check (evenement in (
    'signature_importee', 'signature_remplacee', 'signature_retiree',
    'delegation_creee', 'delegation_revoquee',
    'document_soumis', 'document_valide', 'document_renvoye', 'document_supprime')),
  cible text,
  details jsonb
);
create index if not exists journal_signatures_at on academie.journal_signatures (at desc);
alter table academie.journal_signatures enable row level security;
revoke all on academie.journal_signatures from public, anon, authenticated;
grant select on academie.journal_signatures to authenticated;
grant all on academie.journal_signatures to service_role;
drop policy if exists "journal signatures lecture gerante" on academie.journal_signatures;
create policy "journal signatures lecture gerante" on academie.journal_signatures
  for select to authenticated using ((select academie_prive.est_gerante()));

create or replace function academie_prive.noter_signature(p_evenement text, p_cible text, p_details jsonb)
returns void language sql volatile security definer set search_path = '' as $$
  insert into academie.journal_signatures (acteur, acteur_email, evenement, cible, details)
  values ((select auth.uid()), (select auth.jwt())->>'email', p_evenement, p_cible, p_details)
$$;

-- ---------- Délégation en cours ----------
create or replace function academie_prive.aujourdhui()
returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'Africa/Ndjamena')::date
$$;

create or replace function academie_prive.en_date(t text)
returns date language sql immutable set search_path = '' as $$
  select case when t ~ '^\d{4}-\d{2}-\d{2}$' then t::date end
$$;

-- Délégation en cours du compte connecté (avec son chemin dans « _path »), ou null.
-- En cours : non révoquée, entre sa date de début et sa date de fin incluses, fiche d'accès active.
create or replace function academie_prive.ma_delegation()
returns jsonb language sql stable security definer set search_path = '' as $$
  select d.data || jsonb_build_object('_path', d.path)
  from academie.docs d
  where d.col = 'delegation'
    and (select auth.uid()) is not null
    and d.data->>'uid' = (select auth.uid())::text
    and coalesce(d.data->>'revoqueLe', '') = ''
    and academie_prive.en_date(d.data->>'debut') <= academie_prive.aujourdhui()
    and academie_prive.en_date(d.data->>'fin') >= academie_prive.aujourdhui()
    and academie_prive.role() is not null
  order by d.data->>'fin' desc
  limit 1
$$;

-- Valider et signer un document : la gérante, ou la personne déléguée en cours.
create or replace function academie_prive.peut_signer()
returns boolean language sql stable security definer set search_path = '' as $$
  select academie_prive.est_gerante() or academie_prive.ma_delegation() is not null
$$;

-- Lire l'image de la signature : la gérante, ou la personne déléguée si la délégation le permet.
create or replace function academie_prive.voit_image()
returns boolean language sql stable security definer set search_path = '' as $$
  select academie_prive.est_gerante()
      or coalesce((academie_prive.ma_delegation()->>'image')::boolean, false)
$$;

-- ---------- Droits des trois collections ----------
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
    else -- edites
      return academie_prive.est_admin() or academie_prive.peut_signer();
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

drop policy if exists "droits lecture" on academie.docs;
drop policy if exists "droits creation" on academie.docs;
drop policy if exists "droits modification" on academie.docs;
drop policy if exists "droits suppression" on academie.docs;
create policy "droits lecture" on academie.docs for select to authenticated
  using (academie_prive.lire_doc(col, rid, data));
create policy "droits creation" on academie.docs for insert to authenticated
  with check (academie_prive.ecrire_doc(col, rid, data));
create policy "droits modification" on academie.docs for update to authenticated
  using (academie_prive.ecrire_doc(col, rid, data))
  with check (academie_prive.ecrire_doc(col, rid, data));
create policy "droits suppression" on academie.docs for delete to authenticated
  using (academie_prive.supprimer_doc(col));

-- ---------- Contrôles et journal (déclencheur) ----------
-- Nom affiché du compte connecté : nom de sa fiche d'accès, sinon de sa fiche équipe.
create or replace function academie_prive.mon_nom()
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(academie_prive.mon_acces()->>'nom', ''),
                  (select t.data->>'nom' from academie.docs t where t.col = 'team' and t.rid = academie_prive.mon_cid()),
                  (select auth.jwt())->>'email')
$$;

create or replace function academie_prive.image_signature()
returns text language sql stable security definer set search_path = '' as $$
  select nullif(d.data->>'img', '') from academie.docs d where d.path = 'secure/signature'
$$;

create or replace function academie_prive.controler_signature()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  u uuid := (select auth.uid());
  c text := split_part(coalesce(new.path, old.path), '/', 1);
  p text := coalesce(new.path, old.path);
  maintenant text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  img text; acc jsonb; dl jsonb; s_old text; s_new text; html text;
begin
  if c not in ('secure', 'delegation', 'edites') then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  -- Opérations internes (clé de service, restauration) : pas de contrôle, pas de journal.
  if u is null then return case when tg_op = 'DELETE' then old else new end; end if;
  -- Écriture par l'API (upsert) : l'insertion d'un chemin qui existe déjà devient une modification,
  -- contrôlée par le déclencheur de la modification.
  if tg_op = 'INSERT' and exists (select 1 from academie.docs d where d.path = new.path) then
    return new;
  end if;

  -- Image de la signature
  if c = 'secure' then
    if tg_op = 'DELETE' then
      perform academie_prive.noter_signature('signature_retiree', p, null);
      return old;
    end if;
    img := new.data->>'img';
    if p <> 'secure/signature' or img is null
       or img !~ '^data:image/png;base64,[A-Za-z0-9+/]+={0,2}$' or length(img) > 400000 then
      raise exception 'Image de signature refusée : PNG de 300 Ko au plus.' using errcode = 'check_violation';
    end if;
    new.data := jsonb_build_object('img', img, 'at', maintenant, 'par', u::text);
    perform academie_prive.noter_signature(
      case when tg_op = 'INSERT' then 'signature_importee' else 'signature_remplacee' end,
      p, jsonb_build_object('octets', length(img)));
    return new;
  end if;

  -- Délégation de signature
  if c = 'delegation' then
    if tg_op = 'DELETE' then
      raise exception 'Une délégation se révoque, elle ne se supprime pas.' using errcode = 'check_violation';
    end if;
    if tg_op = 'UPDATE' then
      if coalesce(old.data->>'revoqueLe', '') <> '' then
        raise exception 'Délégation déjà révoquée.' using errcode = 'check_violation';
      end if;
      if not coalesce((new.data->>'revoque')::boolean, false) then
        raise exception 'Une délégation ne se modifie pas : révoquez-la et créez-en une autre.' using errcode = 'check_violation';
      end if;
      new.data := old.data || jsonb_build_object('revoqueLe', maintenant, 'revoquePar', u::text);
      perform academie_prive.noter_signature('delegation_revoquee', p,
        jsonb_build_object('nom', old.data->>'nom', 'fin', old.data->>'fin'));
      return new;
    end if;
    -- Création
    select d.data into acc from academie.docs d
     where d.col = 'acces' and d.data->>'uid' = new.data->>'uid' and coalesce(d.data->>'uid', '') <> ''
       and coalesce((d.data->>'actif')::boolean, true)
     limit 1;
    if acc is null then
      raise exception 'Délégation refusée : la personne doit avoir un accès actif et s''être déjà connectée.' using errcode = 'check_violation';
    end if;
    if new.data->>'uid' = u::text then
      raise exception 'Délégation refusée : la gérante ne se délègue pas sa propre signature.' using errcode = 'check_violation';
    end if;
    if academie_prive.en_date(new.data->>'fin') is null
       or academie_prive.en_date(new.data->>'fin') < academie_prive.aujourdhui()
       or academie_prive.en_date(coalesce(nullif(new.data->>'debut', ''), academie_prive.aujourdhui()::text)) is null
       or academie_prive.en_date(new.data->>'fin') < academie_prive.en_date(coalesce(nullif(new.data->>'debut', ''), academie_prive.aujourdhui()::text)) then
      raise exception 'Délégation refusée : date de fin manquante ou passée.' using errcode = 'check_violation';
    end if;
    if exists (select 1 from academie.docs d where d.col = 'delegation' and coalesce(d.data->>'revoqueLe', '') = ''
               and academie_prive.en_date(d.data->>'fin') >= academie_prive.aujourdhui()) then
      raise exception 'Délégation refusée : une délégation est déjà en cours ou prévue. Révoquez-la d''abord.' using errcode = 'check_violation';
    end if;
    new.data := jsonb_build_object(
      'uid', new.data->>'uid',
      'cid', coalesce(acc->>'cid', ''),
      'nom', coalesce(nullif(acc->>'nom', ''), acc->>'email'),
      'fonction', left(coalesce(nullif(btrim(new.data->>'fonction'), ''), acc->>'role'), 120),
      'debut', coalesce(nullif(new.data->>'debut', ''), academie_prive.aujourdhui()::text),
      'fin', new.data->>'fin',
      'image', coalesce((new.data->>'image')::boolean, false),
      'par', u::text, 'creeLe', maintenant, 'revoqueLe', '');
    perform academie_prive.noter_signature('delegation_creee', p, jsonb_build_object(
      'nom', new.data->>'nom', 'fonction', new.data->>'fonction', 'debut', new.data->>'debut',
      'fin', new.data->>'fin', 'image', new.data->'image'));
    return new;
  end if;

  -- Documents édités
  img := academie_prive.image_signature();
  if tg_op = 'DELETE' then
    if old.data->>'statut' = 'valide' then
      raise exception 'Un document validé ne se supprime pas.' using errcode = 'check_violation';
    end if;
    perform academie_prive.noter_signature('document_supprime', p,
      jsonb_build_object('ref', old.data->>'ref', 'statut', old.data->>'statut'));
    return old;
  end if;
  html := coalesce(new.data->>'html', '');
  if html = '' or length(html) > 2000000 then
    raise exception 'Document refusé : contenu vide ou trop long.' using errcode = 'check_violation';
  end if;
  s_old := case when tg_op = 'UPDATE' then old.data->>'statut' end;
  s_new := new.data->>'statut';

  if tg_op = 'INSERT' or (s_old in ('attente', 'renvoye') and s_new = 'attente') then
    -- Soumission (ou nouvelle soumission après correction) : administration seulement, sans signature.
    if not academie_prive.est_admin() then
      raise exception 'Seule l''administration soumet un document à la validation.' using errcode = 'insufficient_privilege';
    end if;
    if s_new is distinct from 'attente' then
      raise exception 'Un document est soumis en attente de validation.' using errcode = 'check_violation';
    end if;
    if img is not null and position(img in html) > 0 then
      raise exception 'L''image de la signature ne s''ajoute qu''à la validation.' using errcode = 'check_violation';
    end if;
    new.data := (new.data - 'validation' - 'renvoi' - 'prepare' - 'statut') || jsonb_build_object(
      'statut', 'attente',
      'prepare', jsonb_build_object('uid', u::text, 'nom', academie_prive.mon_nom(), 'at', maintenant));
    if tg_op = 'UPDATE' then
      -- Les données d'identification du document ne changent pas.
      new.data := new.data || jsonb_build_object('ref', old.data->'ref', 'type', old.data->'type',
        'cid', old.data->'cid', 'nom', old.data->'nom');
    end if;
    if coalesce(new.data->>'ref', '') = '' or p <> 'edites/' || replace(new.data->>'ref', '/', '-') then
      raise exception 'Document refusé : référence absente ou différente du chemin.' using errcode = 'check_violation';
    end if;
    perform academie_prive.noter_signature('document_soumis', p, jsonb_build_object(
      'ref', new.data->>'ref', 'type', new.data->>'type', 'nom', new.data->>'nom'));
    return new;
  end if;

  if s_old = 'valide' then
    raise exception 'Un document validé ne se modifie plus.' using errcode = 'check_violation';
  end if;

  if s_old = 'attente' and s_new in ('valide', 'renvoye') then
    if not academie_prive.peut_signer() then
      raise exception 'Validation réservée à la gérante et à la personne qu''elle a déléguée.' using errcode = 'insufficient_privilege';
    end if;
    dl := case when academie_prive.est_gerante() then null else academie_prive.ma_delegation() end;
    if s_new = 'renvoye' then
      new.data := old.data || jsonb_build_object('statut', 'renvoye', 'renvoi', jsonb_build_object(
        'uid', u::text, 'nom', academie_prive.mon_nom(), 'at', maintenant,
        'motif', left(coalesce(new.data->'renvoi'->>'motif', ''), 500)));
      perform academie_prive.noter_signature('document_renvoye', p, jsonb_build_object(
        'ref', old.data->>'ref', 'motif', new.data->'renvoi'->>'motif'));
      return new;
    end if;
    if img is not null and position(img in html) > 0 and not academie_prive.voit_image() then
      raise exception 'Image de la signature non autorisée pour cette délégation.' using errcode = 'insufficient_privilege';
    end if;
    new.data := old.data || jsonb_build_object('statut', 'valide', 'html', html,
      'titre', coalesce(new.data->'titre', old.data->'titre'),
      'validation', jsonb_build_object(
        'uid', u::text,
        'at', maintenant,
        'delegation', dl is not null,
        'delegationId', coalesce(dl->>'_path', ''),
        'nom', case when dl is null then academie_prive.mon_nom() else dl->>'nom' end,
        'fonction', case when dl is null then 'Gérante' else dl->>'fonction' end,
        'image', img is not null and position(img in html) > 0));
    perform academie_prive.noter_signature('document_valide', p, jsonb_build_object(
      'ref', old.data->>'ref', 'type', old.data->>'type', 'nom', old.data->>'nom',
      'delegation', dl is not null, 'image', new.data->'validation'->'image'));
    return new;
  end if;

  raise exception 'Changement d''état refusé (% vers %).', coalesce(s_old, '-'), coalesce(s_new, '-')
    using errcode = 'check_violation';
end $$;

drop trigger if exists academie_signature_controle on academie.docs;
create trigger academie_signature_controle before insert or update or delete on academie.docs
  for each row execute function academie_prive.controler_signature();

-- Droits d'exécution : Supabase donne l'exécution des nouvelles fonctions à anon et authenticated ;
-- seules les fonctions appelées par les politiques restent ouvertes aux comptes connectés.
revoke execute on function academie_prive.noter_signature(text, text, jsonb), academie_prive.aujourdhui(),
  academie_prive.en_date(text), academie_prive.ma_delegation(), academie_prive.peut_signer(),
  academie_prive.voit_image(), academie_prive.lire_doc(text, text, jsonb), academie_prive.ecrire_doc(text, text, jsonb),
  academie_prive.supprimer_doc(text), academie_prive.mon_nom(), academie_prive.image_signature(),
  academie_prive.controler_signature() from public, anon;
grant execute on function academie_prive.aujourdhui(), academie_prive.en_date(text), academie_prive.ma_delegation(),
  academie_prive.peut_signer(), academie_prive.voit_image(), academie_prive.lire_doc(text, text, jsonb),
  academie_prive.ecrire_doc(text, text, jsonb), academie_prive.supprimer_doc(text)
  to authenticated, service_role;
revoke execute on function academie_prive.noter_signature(text, text, jsonb), academie_prive.mon_nom(),
  academie_prive.image_signature(), academie_prive.controler_signature() from authenticated;
