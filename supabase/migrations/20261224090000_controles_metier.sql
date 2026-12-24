-- Contrôles métier dans la base (complète les migrations du 19 et du 20 décembre 2026).
-- Les politiques disent qui écrit dans une collection ; ce déclencheur dit ce que chacun peut y changer.
--   evaluations  la personne évaluée remplit le recto et remet sa fiche ; son reviewer remplit le verso ;
--                l'administration, le comité, jamais pour son propre cas ; une fiche close ne change plus
--   unaun        journal des 1x1 : écrit par le reviewer, le manager ou l'administration, sans rien effacer
--   paie         double validation ; un bulletin numéroté ne change plus sous la même référence
--   perso        une demande de congé déjà décidée ne change plus
--   journal, validations   ajout seulement, avec l'heure et l'auteur donnés par la base
--   team         le manager et le grade d'une personne ne sont pas modifiés par elle-même (sauf la gérante)
-- Un refus porte le code check_violation : l'interface affiche son message tel quel.
-- La clé de service et les restaurations (sans compte connecté) ne sont pas contrôlées.
-- Voir docs/DROITS.md. Retour arrière : supabase/retour_arriere/20261224_controles.sql.

create or replace function academie_prive.refuser(message text)
returns void language plpgsql immutable set search_path = '' as $$
begin raise exception '%', message using errcode = 'check_violation'; end $$;

-- Nombre d'un champ JSON (nombre ou texte) ; 0 si absent ou illisible, comme Number(x) || 0 dans l'interface.
create or replace function academie_prive.nombre(v jsonb)
returns numeric language plpgsql immutable set search_path = '' as $$
begin
  return coalesce(nullif(btrim(v #>> '{}'), ''), '0')::numeric;
exception when others then return 0;
end $$;

-- Ce qui engage un bulletin : mêmes champs que estModifie() (src/modules/documents/regles-paie.js).
create or replace function academie_prive.contenu_paie(d jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_array(
    coalesce(d->>'kind', ''), coalesce(d->>'mode', ''), coalesce(d->>'periode', ''),
    academie_prive.nombre(d->'taux'), academie_prive.nombre(d->'jours'), academie_prive.nombre(d->'base'),
    academie_prive.nombre(d->'irpp'), academie_prive.nombre(d->'avance'),
    (select jsonb_agg(jsonb_build_array(coalesce(g->>'lib', ''), academie_prive.nombre(g->'montant'),
              coalesce(g->>'cot', 'false') = 'true', coalesce(g->>'imp', 'false') = 'true') order by n)
       from jsonb_array_elements(case when jsonb_typeof(d->'gains') = 'array' then d->'gains' else '[]' end) with ordinality x(g, n)),
    (select jsonb_agg(jsonb_build_array(l->>'id', academie_prive.nombre(l->'montant'), coalesce(l->>'valideLe', '')) order by n)
       from jsonb_array_elements(case when jsonb_typeof(d->'livs') = 'array' then d->'livs' else '[]' end) with ordinality x(l, n)),
    (select jsonb_agg(jsonb_build_array(coalesce(r->>'lib', ''), academie_prive.nombre(r->'montant')) order by n)
       from jsonb_array_elements(case when jsonb_typeof(d->'retenues') = 'array' then d->'retenues' else '[]' end) with ordinality x(r, n)),
    academie_prive.nombre(d->'totals'->'brut'), academie_prive.nombre(d->'totals'->'net'),
    academie_prive.nombre(d->'totals'->'ret'), academie_prive.nombre(d->'totals'->'pat'))
$$;

-- Vrai si les deux documents ne diffèrent que par les champs cités.
create or replace function academie_prive.seuls_changent(ancien jsonb, nouveau jsonb, champs text[])
returns boolean language sql immutable set search_path = '' as $$
  select (coalesce(ancien, '{}') - champs) = (coalesce(nouveau, '{}') - champs)
$$;

create or replace function academie_prive.rang_evaluation(s text)
returns int language sql immutable set search_path = '' as $$
  select coalesce(array_position(array['Fiche à remplir', 'Fiche remise', '1x1 d''évaluation fait',
    'Examiné en comité', 'Clos et signé'], coalesce(nullif(s, ''), 'Fiche à remplir')), 0)
$$;

create or replace function academie_prive.controler_metier()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  u text := (select auth.uid())::text;
  c text := split_part(coalesce(new.path, old.path), '/', 1);
  id text := split_part(coalesce(new.path, old.path), '/', 2);
  moi text;
  v0 jsonb;                      -- document avant l'écriture ({} à la création)
  maintenant text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  k text; e jsonb; r0 int; r1 int; change boolean; s0 text; s1 text; autorises text[];
begin
  if u is null or c not in ('evaluations', 'unaun', 'paie', 'perso', 'journal', 'validations', 'team') then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'DELETE' then
    if c = 'paie' and coalesce(old.data->>'ref', '') <> '' then
      perform academie_prive.refuser('Un bulletin numéroté ne se supprime pas.');
    end if;
    if c = 'evaluations' and academie_prive.rang_evaluation(old.data->>'statut') = 5 then
      perform academie_prive.refuser('Une évaluation close ne se supprime pas.');
    end if;
    return old;
  end if;
  -- Insertion d'un chemin qui existe déjà (upsert) : contrôlée par la modification qui suit.
  if tg_op = 'INSERT' then
    perform 1 from academie.docs d where d.path = new.path for update;
    if found then return new; end if;
  end if;
  moi := academie_prive.mon_cid();
  v0 := case when tg_op = 'UPDATE' then old.data else '{}'::jsonb end;

  if c = 'evaluations' then
    if tg_op = 'INSERT' then
      if not academie_prive.est_admin() then perform academie_prive.refuser('Seule l''administration ouvre une fiche d''évaluation.'); end if;
      return new;
    end if;
    r0 := academie_prive.rang_evaluation(v0->>'statut');
    r1 := academie_prive.rang_evaluation(new.data->>'statut');
    if r0 = 5 then perform academie_prive.refuser('Cette évaluation est close et signée : elle ne se modifie plus.'); end if;
    if r1 = 0 or r1 < r0 then perform academie_prive.refuser('Une évaluation ne revient pas à une étape précédente.'); end if;
    autorises := array['updatedAt', 'statut'];
    if v0->>'cid' = moi then
      autorises := autorises || array['recto', 'remiseLe'];
      if r1 > greatest(r0, 2) then perform academie_prive.refuser('Vous pouvez remettre votre fiche, pas franchir les étapes suivantes.'); end if;
    elsif academie_prive.est_admin() then
      autorises := autorises || array['recto', 'remiseLe', 'verso', 'actions', 'unaunLe', 'comite', 'signe', 'reviewer', 'fonction', 'source'];
    else
      autorises := autorises || array['verso', 'actions', 'unaunLe'];
      if r1 > greatest(r0, 3) then perform academie_prive.refuser('Les suites du comité sont réservées à l''administration.'); end if;
    end if;
    -- « signe » vide ajouté par l'interface à la remise : sans effet.
    if not academie_prive.seuls_changent(
         case when coalesce(v0->'signe', '{}') = '{}' then v0 - 'signe' else v0 end,
         case when coalesce(new.data->'signe', '{}') = '{}' then new.data - 'signe' else new.data end, autorises) then
      perform academie_prive.refuser(case when v0->>'cid' = moi
        then 'Dans votre propre évaluation, vous ne modifiez que le recto.'
        else 'Le reviewer ne modifie que le verso et les actions.' end);
    end if;
    return new;
  end if;

  if c = 'unaun' then
    if not (id is distinct from moi and (academie_prive.est_admin() or academie_prive.est_manager_de(id)
        or exists (select 1 from academie.docs d where d.col = 'evaluations' and d.data->>'cid' = id and d.data->>'reviewer' = moi))) then
      perform academie_prive.refuser('Le journal des 1x1 est tenu par le reviewer.');
    end if;
    for k, e in select key, value from jsonb_each(coalesce(v0->'e', '{}')) loop
      if new.data->'e'->k is distinct from e then perform academie_prive.refuser('Un 1x1 inscrit ne se modifie pas.'); end if;
    end loop;
    return new;
  end if;

  if c = 'perso' then
    -- Demandes décidées : la décision est dans avis/<compte>, sous le même identifiant.
    for k in select d.key from academie.docs a, jsonb_each(case when jsonb_typeof(a.data->'decisions') = 'object' then a.data->'decisions' else '{}' end) d
              where a.path = 'avis/' || id and jsonb_typeof(d.value) = 'object' loop
      if new.data->'leaves'->k is distinct from v0->'leaves'->k then
        perform academie_prive.refuser('Cette demande de congé a déjà reçu une décision : déposez une nouvelle demande.');
      end if;
    end loop;
    return new;
  end if;

  if c in ('journal', 'validations') then
    for k, e in select key, value from jsonb_each(coalesce(v0->'e', '{}')) loop
      if new.data->'e'->k is distinct from e then perform academie_prive.refuser('Une ligne de journal ne se modifie pas.'); end if;
    end loop;
    for k, e in select key, value from jsonb_each(case when jsonb_typeof(new.data->'e') = 'object' then new.data->'e' else '{}' end) loop
      if v0->'e'->k is null then
        e := e || jsonb_build_object('at', maintenant);
        if c = 'validations' then
          e := e || jsonb_build_object('par', academie_prive.mon_nom(), 'role', academie_prive.role());
        end if;
        new.data := jsonb_set(new.data, array['e', k], e);
      end if;
    end loop;
    return new;
  end if;

  if c = 'team' then
    if tg_op = 'UPDATE' and id = moi and not academie_prive.est_gerante()
       and (coalesce(new.data->>'coach', '') is distinct from coalesce(v0->>'coach', '')
         or coalesce(new.data->>'grade', '') is distinct from coalesce(v0->>'grade', '')) then
      perform academie_prive.refuser('Votre manager et votre grade sont modifiés par une autre personne de l''administration.');
    end if;
    return new;
  end if;

  -- Paie
  s0 := coalesce(nullif(v0->>'statut', ''), 'Brouillon');
  s1 := coalesce(nullif(new.data->>'statut', ''), 'Brouillon');
  change := tg_op = 'INSERT' or academie_prive.contenu_paie(v0) is distinct from academie_prive.contenu_paie(new.data);
  if s1 not in ('Brouillon', 'Validé', 'Produit', 'Envoyé') then perform academie_prive.refuser('Statut de bulletin inconnu.'); end if;
  if change and coalesce(new.data->>'ref', '') <> '' then
    perform academie_prive.refuser('Un bulletin numéroté ne change plus : la correction demande une nouvelle référence.');
  end if;
  if change and s1 in ('Produit', 'Envoyé') then perform academie_prive.refuser('Les montants doivent être validés avant la production du bulletin.'); end if;
  if s1 = 'Brouillon' then
    new.data := new.data || jsonb_build_object('validePar', '', 'valideLe', '');
    if change or coalesce(v0->>'preparePar', '') = '' then new.data := new.data || jsonb_build_object('preparePar', u);
    else new.data := new.data || jsonb_build_object('preparePar', v0->>'preparePar'); end if;
    return new;
  end if;
  if s1 = 'Validé' then
    if not academie_prive.est_gerante() then
      if change then perform academie_prive.refuser('Enregistrez d''abord le bulletin : une autre personne le valide ensuite.'); end if;
      if s0 = 'Brouillon' and coalesce(v0->>'preparePar', '') in ('', u) then
        perform academie_prive.refuser('Double validation : une autre personne que celle qui a préparé doit valider (ou la Gérante).');
      end if;
      if s0 = 'Brouillon' and coalesce(nullif(new.data->>'cid', ''), split_part(id, '_', 1)) = moi then
        perform academie_prive.refuser('Vous ne pouvez pas valider votre propre bulletin.');
      end if;
    end if;
    if change or s0 = 'Brouillon' then
      new.data := new.data || jsonb_build_object('validePar', u, 'valideLe', maintenant,
        'preparePar', coalesce(nullif(v0->>'preparePar', ''), u));
    else
      new.data := new.data || jsonb_build_object('preparePar', v0->'preparePar', 'validePar', v0->'validePar', 'valideLe', v0->'valideLe');
    end if;
    return new;
  end if;
  -- Produit, Envoyé : bulletin déjà validé, montants inchangés, référence inscrite au registre pour cette personne.
  if s0 = 'Brouillon' then perform academie_prive.refuser('Les montants doivent être validés avant la production du bulletin.'); end if;
  if coalesce(new.data->>'ref', '') is distinct from coalesce(v0->>'ref', '')
     and not exists (select 1 from academie.docs d where d.col = 'registre' and d.data->>'ref' = new.data->>'ref'
                     and d.data->>'cid' = coalesce(nullif(new.data->>'cid', ''), split_part(id, '_', 1))) then
    perform academie_prive.refuser('Référence absente du registre.');
  end if;
  new.data := new.data || jsonb_build_object('preparePar', v0->'preparePar', 'validePar', v0->'validePar', 'valideLe', v0->'valideLe');
  return new;
end $$;

drop trigger if exists academie_metier on academie.docs;
create trigger academie_metier before insert or update or delete on academie.docs
  for each row execute function academie_prive.controler_metier();

-- Fonctions internes au déclencheur : aucun appel direct.
revoke execute on function academie_prive.controler_metier(), academie_prive.refuser(text), academie_prive.nombre(jsonb),
  academie_prive.contenu_paie(jsonb), academie_prive.seuls_changent(jsonb, jsonb, text[]), academie_prive.rang_evaluation(text)
  from public, anon, authenticated;
