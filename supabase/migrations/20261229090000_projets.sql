-- Projets : chaque action de la semaine est rattachée à un projet.
-- S'ajoute à la migration du 28 décembre 2026. Rien n'est réécrit dans les données.
--   projets   collection « projets » : nom, partenaire, responsable, échéance, statut (Ouvert, Clos).
--             Toute personne inscrite lit la liste. Crée un projet : la gérante, la direction, un responsable de bureau,
--             un senior associate (rôle ou grade), un chef de projet ou un responsable de programme (grades).
--             Le modifie ou le clôt : son responsable, la personne qui l'a créé, la gérante ou la direction.
--   actions   une nouvelle action porte un projet dès qu'un projet est ouvert. Les actions déjà enregistrées sans projet
--             restent modifiables ; une action rattachée change de projet, elle n'en perd pas.
--   lecture   le responsable d'un projet lit toutes les actions de ce projet : academie.actions_de_mes_projets(), sans les
--             courriels préparés. Les droits de lecture des collections actions et suivi ne changent pas.
--   équipe    le grade ouvre un droit : personne, sauf la gérante, ne crée ni ne supprime sa propre fiche.
-- Voir docs/DROITS.md. Retour arrière : supabase/retour_arriere/20261229_projets.sql.

-- ---------- Droits ----------
create or replace function academie_prive.cree_projet()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(academie_prive.role() in ('Gérante', 'Direction', 'Responsable de bureau', 'Senior Associate'), false)
      or (academie_prive.role() is not null and exists (select 1 from academie.docs t
          where t.col = 'team' and t.rid = academie_prive.mon_cid()
            and t.data->>'grade' in ('Senior Associate', 'Chef de projet', 'Responsable de programme')))
$$;

create or replace function academie_prive.tient_projet(d jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
  select academie_prive.role() is not null and (academie_prive.est_dirigeant()
      or coalesce(d->>'parUid' = (select auth.uid())::text, false)
      or coalesce(d->>'responsable' = academie_prive.mon_cid(), false))
$$;

-- ---------- Contrôle ----------
-- Rattachement d'une action : « avant » est nul pour une action nouvelle.
create or replace function academie_prive.controler_rattachement(avant jsonb, apres jsonb)
returns void language plpgsql stable security definer set search_path = '' as $$
declare p0 text := coalesce(avant->>'projet', ''); p1 text := coalesce(apres->>'projet', '');
begin
  if p1 = '' then
    if p0 <> '' then perform academie_prive.refuser('Une action rattachée à un projet peut en changer, pas en perdre.'); end if;
    if avant is null and exists (select 1 from academie.docs p where p.col = 'projets' and p.data->>'statut' = 'Ouvert') then
      perform academie_prive.refuser('Choisissez le projet de cette action.');
    end if;
  elsif p1 <> p0 and not exists (select 1 from academie.docs p where p.path = 'projets/' || p1) then
    perform academie_prive.refuser('Ce projet n''existe pas ou n''existe plus.');
  end if;
end $$;

create or replace function academie_prive.controler_projets()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  u text := (select auth.uid())::text;
  c text := split_part(coalesce(new.path, old.path), '/', 1);
  id text := split_part(coalesce(new.path, old.path), '/', 2);
  v0 jsonb := case when tg_op = 'INSERT' then null else old.data end;
  d jsonb; k text; a jsonb; a0 jsonb; nom text; resp text;
begin
  if u is null or c not in ('projets', 'actions', 'suivi', 'team') then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  -- Insertion d'un chemin qui existe déjà (upsert) : contrôlée par la modification qui suit.
  if tg_op = 'INSERT' then
    perform 1 from academie.docs z where z.path = new.path for update;
    if found then return new; end if;
  end if;

  -- ---------- Équipe : sa propre fiche ----------
  if c = 'team' then
    if tg_op <> 'UPDATE' and id = academie_prive.mon_cid() and not academie_prive.est_gerante() then
      perform academie_prive.refuser('Votre propre fiche est créée ou retirée par la gérante.');
    end if;
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  -- ---------- Actions ----------
  if c = 'actions' then
    if tg_op = 'DELETE' then return old; end if;
    perform academie_prive.controler_rattachement(v0, new.data);
    return new;
  end if;
  if c = 'suivi' then
    if tg_op = 'DELETE' then return old; end if;
    if jsonb_typeof(new.data->'actions') is distinct from 'object' or new.data->'actions' is not distinct from v0->'actions' then return new; end if;
    for k, a in select key, value from jsonb_each(new.data->'actions') loop
      a0 := v0->'actions'->k;
      if jsonb_typeof(a) <> 'object' or a is not distinct from a0 then continue; end if;
      -- Action partagée reprise dans l'espace de la personne : elle n'est pas nouvelle.
      if a0 is null or jsonb_typeof(a0) <> 'object' then
        select z.data into a0 from academie.docs z where z.path = 'actions/' || k;
      end if;
      perform academie_prive.controler_rattachement(a0, a);
    end loop;
    return new;
  end if;

  -- ---------- Projets ----------
  if tg_op = 'INSERT' and not academie_prive.cree_projet() then
    perform academie_prive.refuser('Un projet est créé par un senior associate, un chef de projet, un directeur ou la direction générale.');
  end if;
  if tg_op <> 'INSERT' and not academie_prive.tient_projet(v0) then
    perform academie_prive.refuser('Ce projet est tenu par son responsable, la personne qui l''a créé ou la direction générale.');
  end if;
  if tg_op = 'DELETE' then
    if exists (select 1 from academie.docs z where z.col = 'actions' and z.data->>'projet' = id)
       or exists (select 1 from academie.docs z, jsonb_each(case when jsonb_typeof(z.data->'actions') = 'object' then z.data->'actions' else '{}' end) x
                  where z.col = 'suivi' and jsonb_typeof(x.value) = 'object' and x.value->>'projet' = id) then
      perform academie_prive.refuser('Ce projet a des actions : il se clôt, il ne se supprime pas.');
    end if;
    return old;
  end if;
  d := new.data;
  nom := btrim(regexp_replace(coalesce(d->>'nom', ''), '\s+', ' ', 'g'));
  if nom = '' or length(nom) > 120 then perform academie_prive.refuser('Le nom du projet est obligatoire, en 120 caractères au plus.'); end if;
  if exists (select 1 from academie.docs z where z.col = 'projets' and z.rid <> id and lower(z.data->>'nom') = lower(nom)) then
    perform academie_prive.refuser('Un projet porte déjà ce nom.');
  end if;
  select t.data->>'nom' into resp from academie.docs t where t.path = 'team/' || coalesce(d->>'responsable', '');
  if resp is null then perform academie_prive.refuser('Choisissez le responsable du projet dans l''équipe.'); end if;
  if coalesce(d->>'statut', '') not in ('Ouvert', 'Clos') then perform academie_prive.refuser('Un projet est ouvert ou clos.'); end if;
  if coalesce(d->>'echeance', '') <> '' and academie_prive.en_date(d->>'echeance') is null then perform academie_prive.refuser('Échéance du projet non valide.'); end if;
  new.data := d || jsonb_build_object('nom', nom, 'responsableNom', resp)
    || case when tg_op = 'INSERT'
         then jsonb_build_object('parUid', u, 'par', academie_prive.mon_nom(), 'createdAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
         else jsonb_build_object('parUid', v0->'parUid', 'par', v0->'par', 'createdAt', v0->'createdAt') end;
  return new;
end $$;

drop trigger if exists academie_projets on academie.docs;
create trigger academie_projets before insert or update or delete on academie.docs
  for each row execute function academie_prive.controler_projets();

-- ---------- Politiques : la collection projets ----------
-- Chaque remplacement porte sur un texte présent une seule fois ; sinon la migration s'arrête sans rien changer.
create or replace function academie_prive.remplacer_code(p_fonction regprocedure, avant text, apres text)
returns void language plpgsql set search_path = '' as $$
declare f text := pg_get_functiondef(p_fonction); n int := (length(f) - length(replace(f, avant, ''))) / length(avant);
begin
  if strpos(f, apres) > 0 and (strpos(apres, avant) > 0 or n = 0) then return; end if;   -- déjà fait
  if n <> 1 then raise exception '% : texte trouvé % fois : %', p_fonction, n, left(avant, 80); end if;
  execute replace(f, avant, apres);
end $$;

do $patch$
begin
  perform academie_prive.remplacer_code('academie_prive.lire_doc(text, text, jsonb)', $a$  if p_col not in ('secure', 'delegation', 'edites') then$a$,
    $a$  if p_col = 'projets' then return (select auth.uid()) is not null and academie_prive.role() is not null; end if;
  if p_col not in ('secure', 'delegation', 'edites') then$a$);
  perform academie_prive.remplacer_code('academie_prive.ecrire_doc(text, text, jsonb)', $a$  if p_col not in ('secure', 'delegation', 'edites') then$a$,
    $a$  if p_col = 'projets' then return (select auth.uid()) is not null and academie_prive.role() is not null; end if;   -- qui crée, qui modifie : déclencheur
  if p_col not in ('secure', 'delegation', 'edites') then$a$);
  perform academie_prive.remplacer_code('academie_prive.supprimer_doc(text)', $a$    when p_col = 'secure' then academie_prive.est_gerante()$a$,
    $a$    when p_col = 'projets' then academie_prive.role() is not null   -- sans action, par qui le tient (déclencheur)
    when p_col = 'secure' then academie_prive.est_gerante()$a$);
end $patch$;
drop function academie_prive.remplacer_code(regprocedure, text, text);

-- ---------- Toutes les actions des projets dont je suis responsable ----------
create or replace function academie.actions_de_mes_projets()
returns jsonb language sql stable security definer set search_path = '' as $$
  with p as (
    select z.rid from academie.docs z
    where z.col = 'projets' and academie_prive.role() is not null and z.data->>'responsable' = academie_prive.mon_cid()
  ), perso as (   -- l'espace de chacun passe avant la version partagée de la même action
    select x.key as id, academie_prive.cid_de_uid(z.rid) as cid, x.value as d
    from academie.docs z, jsonb_each(case when jsonb_typeof(z.data->'actions') = 'object' then z.data->'actions' else '{}' end) x
    where z.col = 'suivi' and jsonb_typeof(x.value) = 'object'
  ), toutes as (
    select id, cid, d from perso where cid is not null
    union all
    select z.rid, z.data->>'cid', z.data from academie.docs z
    where z.col = 'actions' and not exists (select 1 from perso where perso.id = z.rid and perso.cid is not null)
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'cid', a.cid, 'nom', t.data->>'nom', 'projet', a.d->'projet', 'week', a.d->'week',
           'titre', a.d->'titre', 'statut', a.d->'statut', 'echeance', a.d->'echeance', 'priorite', a.d->'priorite', 'note', a.d->'note')), '[]')
  from toutes a join p on p.rid = a.d->>'projet' left join academie.docs t on t.path = 'team/' || a.cid
$$;

revoke execute on function academie.actions_de_mes_projets() from public, anon;
grant execute on function academie.actions_de_mes_projets() to authenticated;
revoke execute on function academie_prive.controler_projets(), academie_prive.controler_rattachement(jsonb, jsonb),
  academie_prive.cree_projet(), academie_prive.tient_projet(jsonb) from public, anon, authenticated;
