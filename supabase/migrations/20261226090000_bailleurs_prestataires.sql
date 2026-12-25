-- Règles extensibles par bailleur, et suivi mensuel des prestataires.
-- Bailleurs : compta/main, champ regles.bailleurs[]. Chaque bailleur reçoit autant de seuils que ses règles en
--   comptent, sans changer le code : bareme = [{ nature, des, offres, accord, procedure, pieces }]. Un seuil vaut pour
--   sa nature (vide : toutes) à partir du montant « des ». Les seuils atteints se cumulent : le plus grand nombre
--   d'offres, l'accord écrit préalable si l'un le demande, toutes les pièces. Les anciens champs restent appliqués.
-- Deux collections de academie.docs, lues et écrites avec la comptabilité (voit_compta) :
--   prestataires/<id>               personne payée au mois : fonction, honoraires, projet, bailleur, mode
--   prestations/<AAAA-MM>_<id>      un mois d'un prestataire, donc un seul par personne et par mois
-- Ce que la base garantit : rapport reçu, puis validé par la gérante ou la direction, jamais par la personne qui l'a
--   enregistré ni par la personne payée (la gérante exceptée) ; une seule facture par mois et par personne
--   (factures/p_<prestation>), numérotée par la base, du montant validé ; paiements limités à ce montant ;
--   décharge après paiement validé.
-- Une fiche de bailleur, seuils compris, ne change qu'avec l'accord de la gérante. La section comptabilite et la
--   direction déposent une proposition (regles.propositions[], une par bailleur) ; la fiche en vigueur ne bouge pas tant
--   que la gérante n'a pas validé. La base inscrit qui propose, qui valide et quand. Un refus garde son motif.
-- Un projet cité dans le programme d'un bailleur suit d'office ses règles : achat ou prestataire, sans exception.
-- S'ajoute à 20261225090000_comptabilite.sql ; une seule condition de controler_compta() change (règles du cabinet).
-- Voir docs/DROITS.md. Retour arrière : supabase/retour_arriere/20261226_bailleurs_prestataires.sql.

create or replace function academie_prive.lire_doc(p_col text, p_rid text, p_data jsonb)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if p_col in ('compta', 'tresorerie', 'factures', 'previsions', 'ecritures', 'immobilisations', 'achats', 'pieces', 'prestataires', 'prestations') then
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
  if p_col = 'compta' then return academie_prive.voit_compta() and p_rid = 'main'; end if;   -- la comptabilité : propositions de fiche seulement (déclencheur)
  if p_col in ('compta', 'tresorerie', 'factures', 'previsions', 'ecritures', 'immobilisations', 'achats', 'pieces', 'prestataires', 'prestations') then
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
    when p_col in ('compta', 'pieces') then false   -- ni réglages, ni documents édités
    when p_col in ('compta', 'tresorerie', 'factures', 'previsions', 'ecritures', 'immobilisations', 'achats', 'pieces', 'prestataires', 'prestations') then academie_prive.voit_compta()
    when p_col = 'secure' then academie_prive.est_gerante()
    when p_col = 'delegation' then false          -- une délégation se révoque, elle ne s'efface pas
    when p_col = 'edites' then academie_prive.est_admin()   -- jamais un document validé (déclencheur)
    else academie_prive.peut_supprimer(p_col)
  end
$$;

-- Règles d'un bailleur : une ligne de regles.bailleurs, ou null.
create or replace function academie_prive.bailleur_regles(p_id text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select b.value from academie.docs e, jsonb_array_elements(academie_prive.tableau_json(e.data->'regles'->'bailleurs')) b
  where e.path = 'compta/main' and coalesce(p_id, '') <> '' and b.value->>'id' = p_id limit 1
$$;

-- Nature du marché : celle de la demande, sinon déduite de la catégorie (même règle dans regles-achats.js).
create or replace function academie_prive.nature_achat(d jsonb)
returns text language sql immutable set search_path = '' as $$
  select coalesce(nullif(d->>'nature', ''), case when academie_prive.achat_requis(d->>'categorie') then 'Fournitures' else 'Services' end)
$$;

-- Seuils atteints pour une nature et un montant, cumulés.
create or replace function academie_prive.seuils_atteints(b jsonb, p_nature text, p_montant numeric)
returns jsonb language sql immutable set search_path = '' as $$
  with l as (select value v from jsonb_array_elements(academie_prive.tableau_json(b->'bareme'))
    where coalesce(value->>'nature', '') in ('', p_nature) and p_montant >= academie_prive.nombre(value->'des'))
  select jsonb_build_object(
    'offres', coalesce((select max(academie_prive.nombre(v->'offres')) from l), 0),
    'accord', coalesce((select bool_or(v->>'accord' = 'true') from l), false),
    'pieces', coalesce((select jsonb_agg(distinct p.value) from l, jsonb_array_elements(academie_prive.tableau_json(v->'pieces')) p), '[]'::jsonb))
$$;

-- Le projet impose-t-il un autre bailleur que p_bailleur ? Rend le nom du bailleur attendu, ou null.
-- « programme » liste un ou plusieurs projets, séparés par des virgules.
create or replace function academie_prive.bailleur_attendu(p_projet text, p_bailleur text)
returns text language sql stable security definer set search_path = '' as $$
  with l as (select b.value->>'id' id, b.value->>'nom' nom
    from academie.docs e, jsonb_array_elements(academie_prive.tableau_json(e.data->'regles'->'bailleurs')) b,
      regexp_split_to_table(coalesce(b.value->>'programme', ''), '[,;]') p
    where e.path = 'compta/main' and btrim(p) <> '' and coalesce(b.value->>'suspendu', '') <> 'true'
      and lower(btrim(p)) = lower(btrim(coalesce(p_projet, ''))))
  select min(nom) from l having not coalesce(bool_or(id = coalesce(p_bailleur, '')), true)
$$;

create or replace function academie_prive.controler_bailleurs()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  u text := (select auth.uid())::text;
  c text := split_part(new.path, '/', 1);
  maintenant text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  suivi text[] := array['modifiePar', 'modifieLe', 'proposePar', 'proposeLe', 'refus'];
  d jsonb := new.data; v0 jsonb; L jsonb := '[]'; b jsonb; x jsonb; g jsonb; ach jsonb; aid text; manque text; n int;
begin
  if u is null or c not in ('compta', 'achats', 'tresorerie') then return new; end if;
  if tg_op = 'INSERT' then
    perform 1 from academie.docs e where e.path = new.path for update;
    if found then return new; end if;
  else
    v0 := old.data;
  end if;

  if c = 'compta' then
    if not academie_prive.est_dirigeant() and (v0 is null or not academie_prive.seuls_changent(v0, d, array['regles'])
         or not academie_prive.seuls_changent(coalesce(v0->'regles', '{}'), coalesce(d->'regles', '{}'), array['propositions'])) then
      perform academie_prive.refuser('La comptabilité propose une fiche de bailleur, la gérante la valide ; les autres réglages reviennent à la direction ou à la gérante.');
    end if;
    if d->'regles' is not distinct from v0->'regles' then return new; end if;
    for b in select value from jsonb_array_elements(academie_prive.tableau_json(d->'regles'->'bailleurs') || academie_prive.tableau_json(d->'regles'->'propositions')) loop
      if btrim(coalesce(b->>'id', '')) = '' or btrim(coalesce(b->>'nom', '')) = '' then perform academie_prive.refuser('Un bailleur demande un nom.'); end if;
      if coalesce(b->>'prefixe', '') !~ '^[A-Z0-9-]{0,12}$' then perform academie_prive.refuser('Le préfixe des factures a au plus 12 signes : majuscules, chiffres, tirets.'); end if;
      for x in select value from jsonb_array_elements(academie_prive.tableau_json(b->'bareme')) loop
        if coalesce(academie_prive.entier(x->'des'), -1) < 0 or coalesce(academie_prive.entier(x->'offres'), 0) not between 0 and 20 then
          perform academie_prive.refuser('Chaque seuil demande un montant entier et un nombre d''offres de 0 à 20.');
        end if;
      end loop;
    end loop;
    -- Fiches en vigueur (gérante seule, controler_compta) : auteur, date et, si elle reprend une proposition, qui l'a faite
    for b in select value from jsonb_array_elements(academie_prive.tableau_json(d->'regles'->'bailleurs')) loop
      x := (select e.value from jsonb_array_elements(academie_prive.tableau_json(v0->'regles'->'bailleurs')) e where e.value->>'id' = b->>'id' limit 1);
      if x is not null and academie_prive.seuls_changent(x, b, suivi) then L := L || jsonb_build_array(x); continue; end if;
      x := (select e.value from jsonb_array_elements(academie_prive.tableau_json(v0->'regles'->'propositions')) e
        where e.value->>'id' = b->>'id' and e.value->'refus' is null and academie_prive.seuls_changent(e.value, b, suivi) limit 1);
      L := L || jsonb_build_array((b - suivi) || jsonb_build_object('modifiePar', u, 'modifieLe', maintenant)
        || case when x is null then '{}' else jsonb_build_object('proposePar', x->'proposePar', 'proposeLe', x->'proposeLe') end);
    end loop;
    if d->'regles' ? 'bailleurs' then d := jsonb_set(d, '{regles,bailleurs}', L); end if;
    -- Propositions : chacun la sienne ; la gérante valide ou refuse, sans en changer le contenu ni l'auteur
    L := '[]';
    for b in select value from jsonb_array_elements(academie_prive.tableau_json(d->'regles'->'propositions')) loop
      x := (select e.value from jsonb_array_elements(academie_prive.tableau_json(v0->'regles'->'propositions')) e where e.value->>'id' = b->>'id' limit 1);
      if x is not null and x = b then L := L || jsonb_build_array(x); continue; end if;
      if x is not null and x->>'proposePar' <> u and (x->'refus' is null or academie_prive.est_gerante()) then
        if not academie_prive.est_gerante() then perform academie_prive.refuser('Une autre personne a déjà une proposition pour ce bailleur : attendez la décision de la gérante.'); end if;
        if btrim(coalesce(b->'refus'->>'motif', '')) = '' then perform academie_prive.refuser('Écrivez le motif du refus.'); end if;
        L := L || jsonb_build_array(x || jsonb_build_object('refus', jsonb_build_object('motif', b->'refus'->>'motif', 'par', u, 'le', maintenant)));
      else
        L := L || jsonb_build_array((b - suivi) || jsonb_build_object('proposePar', u, 'proposeLe', maintenant));
      end if;
    end loop;
    if d->'regles' ? 'propositions' then d := jsonb_set(d, '{regles,propositions}', L); end if;
    if not academie_prive.est_gerante() and exists (select 1 from jsonb_array_elements(academie_prive.tableau_json(v0->'regles'->'propositions')) e
         where e.value->>'proposePar' <> u and e.value->'refus' is null and not exists (select 1 from jsonb_array_elements(L) k where k.value->>'id' = e.value->>'id')) then
      perform academie_prive.refuser('Seule la gérante, ou la personne qui l''a faite, retire une proposition.');
    end if;
    if (select count(*) <> count(distinct e.value->>'id') from jsonb_array_elements(L) e) then
      perform academie_prive.refuser('Une seule proposition par bailleur.');
    end if;
    new.data := d;
    if (select count(*) <> count(distinct e.value->>'id') from jsonb_array_elements(academie_prive.tableau_json(d->'regles'->'bailleurs')) e) then
      perform academie_prive.refuser('Deux bailleurs portent le même identifiant.');
    end if;
    select e.value->>'nom' into manque from jsonb_array_elements(academie_prive.tableau_json(v0->'regles'->'bailleurs')) e
      where not exists (select 1 from jsonb_array_elements(academie_prive.tableau_json(d->'regles'->'bailleurs')) k where k.value->>'id' = e.value->>'id')
        and exists (select 1 from academie.docs p where p.col in ('achats', 'prestataires', 'prestations') and p.data->>'bailleur' = e.value->>'id') limit 1;
    if manque is not null then perform academie_prive.refuser('Le bailleur « ' || manque || ' » a des dossiers : suspendez-le au lieu de le retirer.'); end if;
    return new;
  end if;

  if c = 'achats' then
    if coalesce(v0->>'statut', 'Demande') = 'Demande' and coalesce(d->>'statut', 'Demande') <> 'Refusée' then
      manque := academie_prive.bailleur_attendu(d->>'projet', d->>'bailleur');
      if manque is not null then perform academie_prive.refuser('Ce projet suit les règles de « ' || manque || ' » : choisissez ce bailleur.'); end if;
    end if;
    if coalesce(d->>'bailleur', '') = '' then return new; end if;
    b := academie_prive.bailleur_regles(d->>'bailleur');
    g := academie_prive.seuils_atteints(b, academie_prive.nature_achat(d), academie_prive.nombre(d->'montant'));
    if v0->>'statut' = 'Demande' and d->>'statut' = 'Autorisée' then
      if b->>'suspendu' = 'true' then perform academie_prive.refuser('Ce bailleur est suspendu : ses règles ne servent plus aux nouveaux achats.'); end if;
      n := (g->>'offres')::int;
      if jsonb_array_length(academie_prive.tableau_json(d->'offres')) < n and not (academie_prive.est_gerante() and btrim(coalesce(d->>'derogation', '')) <> '') then
        perform academie_prive.refuser('Il faut ' || n || ' offres pour ce montant, ou une dérogation écrite, accordée par la gérante.');
      end if;
      if n > 0 and academie_prive.entier(d->'retenue') is null then perform academie_prive.refuser('Choisissez l''offre retenue.'); end if;
    end if;
    if (g->>'accord')::boolean and d->>'statut' in ('Commandée', 'Reçue') and btrim(coalesce(d->'pieces'->'Accord du bailleur'->>'ref', '')) = ''
       and (v0->>'statut' = 'Autorisée' or btrim(coalesce(v0->'pieces'->'Accord du bailleur'->>'ref', '')) <> '') then
      perform academie_prive.refuser('Ce bailleur demande son accord écrit avant la commande : classez-le au dossier.');
    end if;
    return new;
  end if;

  -- Trésorerie : l'accord et les pièces des seuils avant le paiement d'un achat
  if d->>'sens' <> 'decaissement' or coalesce(d->>'annule', '') <> '' or v0->>'statut' = 'Validée' then return new; end if;
  aid := coalesce(nullif(d->>'achat', ''), (select f.data->>'achat' from academie.docs f where f.path = 'factures/' || (d->>'facture')), '');
  if aid = '' then return new; end if;
  select e.data into ach from academie.docs e where e.path = 'achats/' || aid;
  g := academie_prive.seuils_atteints(academie_prive.bailleur_regles(ach->>'bailleur'), academie_prive.nature_achat(ach), academie_prive.nombre(ach->'montant'));
  if (g->>'accord')::boolean and btrim(coalesce(ach->'pieces'->'Accord du bailleur'->>'ref', '')) = '' then
    perform academie_prive.refuser('Ce bailleur demande son accord écrit avant tout paiement : classez-le au dossier d''achat.');
  end if;
  if ach->>'statut' = 'Reçue' and d->>'statut' = 'Validée' then
    select p.v into manque from jsonb_array_elements_text(g->'pieces') p(v) where not coalesce(ach->'pieces', '{}'::jsonb) ? p.v order by 1 limit 1;
    if manque is not null then perform academie_prive.refuser('Pièce manquante dans le dossier d''achat : ' || manque || '.'); end if;
  end if;
  return new;
end $$;

create or replace function academie_prive.controler_prestations()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  u text := (select auth.uid())::text;
  c text := split_part(coalesce(new.path, old.path), '/', 1);
  id text := substr(coalesce(new.path, old.path), length(split_part(coalesce(new.path, old.path), '/', 1)) + 2);
  maintenant text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  jour text := academie_prive.aujourdhui()::text;
  d jsonb; v0 jsonb; p jsonb; b jsonb; r jsonb; f jsonb; s0 text; s1 text; m numeric; fid text; racine text; n int; manque text;
begin
  if u is null or c not in ('prestataires', 'prestations', 'factures', 'tresorerie') then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'INSERT' then
    perform 1 from academie.docs e where e.path = new.path for update;
    if found then return new; end if;
  end if;
  v0 := case when tg_op = 'INSERT' then null else old.data end;
  d := case when tg_op = 'DELETE' then null else new.data end;
  select coalesce(e.data->'regles', '{}'::jsonb) into r from academie.docs e where e.path = 'compta/main';

  -- ---------- Prestataires ----------
  if c = 'prestataires' then
    if tg_op = 'DELETE' then
      if exists (select 1 from academie.docs e where e.col = 'prestations' and e.data->>'prestataire' = id) then
        perform academie_prive.refuser('Ce prestataire a des mois enregistrés : indiquez sa date de fin au lieu de le supprimer.');
      end if;
      return old;
    end if;
    m := academie_prive.entier(d->'montant');
    if btrim(coalesce(d->>'nom', '')) = '' or btrim(coalesce(d->>'fonction', '')) = '' or coalesce(m, 0) <= 0
       or coalesce(d->>'initiales', '') !~ '^[A-Z]{1,6}$' or academie_prive.en_date(coalesce(d->>'du', '')) is null then
      perform academie_prive.refuser('Le prestataire demande un nom, des initiales, une fonction, un montant mensuel et une date de début.');
    end if;
    if coalesce(d->>'au', '') <> '' and (academie_prive.en_date(d->>'au') is null or d->>'au' < d->>'du') then
      perform academie_prive.refuser('La date de fin vient après la date de début.');
    end if;
    if coalesce(d->>'categorie', '') !~ '^6\d{1,7}$' or academie_prive.achat_requis(d->>'categorie') then
      perform academie_prive.refuser('Choisissez une catégorie de charge pour ce prestataire.');
    end if;
    manque := academie_prive.bailleur_attendu(d->>'projet', d->>'bailleur');
    if manque is not null then perform academie_prive.refuser('Ce projet suit les règles de « ' || manque || ' » : choisissez ce bailleur.'); end if;
    b := academie_prive.bailleur_regles(d->>'bailleur');
    if coalesce(d->>'bailleur', '') <> '' and b is null then perform academie_prive.refuser('Bailleur inconnu : ajoutez ses règles.'); end if;
    if coalesce(d->>'mode', '') not in ('Virement', 'Chèque', 'Mobile money', 'Espèces') then perform academie_prive.refuser('Choisissez un mode de paiement.'); end if;
    if jsonb_array_length(academie_prive.tableau_json(b->'modes')) > 0 and not (b->'modes' ? (d->>'mode')) then
      perform academie_prive.refuser('Ce bailleur n''accepte pas ce mode de paiement.');
    end if;
    if d->>'mode' = 'Espèces' and m > least(coalesce(academie_prive.entier(r->'especesMax'), 1e15), coalesce(academie_prive.entier(b->'especesMax'), 1e15)) then
      perform academie_prive.refuser('Ce montant dépasse le plafond des paiements en espèces.');
    end if;
    if exists (select 1 from academie.docs e where e.col = 'prestataires' and e.path <> new.path
         and lower(btrim(e.data->>'nom')) = lower(btrim(d->>'nom')) and coalesce(e.data->>'projet', '') = coalesce(d->>'projet', '')
         and (coalesce(e.data->>'au', '') = '' or e.data->>'au' >= d->>'du') and (coalesce(d->>'au', '') = '' or d->>'au' >= e.data->>'du')) then
      perform academie_prive.refuser('Ce prestataire est déjà enregistré pour ce projet.');
    end if;
    new.data := d || jsonb_build_object('saisiPar', u, 'saisiLe', maintenant);
    return new;
  end if;

  -- ---------- Un mois d'un prestataire ----------
  if c = 'prestations' then
    f := (select e.data from academie.docs e where e.path = 'factures/p_' || id);
    if tg_op = 'DELETE' then
      if f is not null or v0->>'statut' = 'Validé' then perform academie_prive.refuser('Un mois validé ou facturé ne se supprime pas.'); end if;
      return old;
    end if;
    if tg_op = 'INSERT' then
      select e.data into p from academie.docs e where e.path = 'prestataires/' || (d->>'prestataire') for share;
      if p is null then perform academie_prive.refuser('Prestataire inconnu.'); end if;
      if coalesce(d->>'mois', '') !~ '^\d{4}-(0[1-9]|1[0-2])$' or id is distinct from (d->>'mois') || '_' || (d->>'prestataire') then
        perform academie_prive.refuser('Mois invalide.');
      end if;
      if d->>'mois' > substr(jour, 1, 7) then perform academie_prive.refuser('Ce mois n''a pas commencé.'); end if;
      if substr(p->>'du', 1, 7) > d->>'mois' or (coalesce(p->>'au', '') <> '' and substr(p->>'au', 1, 7) < d->>'mois') then
        perform academie_prive.refuser('Ce prestataire n''était pas en mission ce mois-là.');
      end if;
      new.data := jsonb_build_object('mois', d->>'mois', 'prestataire', d->>'prestataire', 'nom', p->>'nom', 'fonction', p->>'fonction',
        'forfait', p->'montant', 'montant', p->'montant', 'projet', coalesce(p->>'projet', ''), 'bailleur', coalesce(p->>'bailleur', ''),
        'mode', p->>'mode', 'categorie', p->>'categorie', 'statut', 'À recevoir', 'saisiPar', u, 'saisiLe', maintenant);
      return new;
    end if;
    if not academie_prive.seuls_changent(v0, d, array['statut', 'montant', 'observation', 'rapport', 'pieces', 'renvoi', 'validation', 'decharge']) then
      perform academie_prive.refuser('Le prestataire, le mois et le forfait ne changent pas.');
    end if;
    s0 := v0->>'statut'; s1 := d->>'statut';
    new.data := case when v0 ? 'validation' then d || jsonb_build_object('validation', v0->'validation') else d - 'validation' end;
    -- Décharge : après le paiement complet, validé
    if d->'decharge' is distinct from v0->'decharge' then
      if not academie_prive.seuls_changent(v0, d, array['decharge', 'validation']) then perform academie_prive.refuser('Enregistrez la décharge seule.'); end if;
      if f is null or academie_prive.paye_facture('p_' || id, '', true) < (v0->>'montant')::numeric then
        perform academie_prive.refuser('La décharge se signe après le paiement, une fois celui-ci validé.');
      end if;
      if academie_prive.en_date(coalesce(d->'decharge'->>'le', '')) is null or d->'decharge'->>'le' > jour or btrim(coalesce(d->'decharge'->>'ref', '')) = '' then
        perform academie_prive.refuser('La décharge demande sa date et son classement.');
      end if;
      return new;
    end if;
    if f is not null then perform academie_prive.refuser('Ce mois est facturé : il ne change plus.'); end if;
    if s0 = 'Reçu' and s1 = 'Validé' then
      if not academie_prive.seuls_changent(v0, d, array['statut', 'validation']) then perform academie_prive.refuser('Enregistrez d''abord les corrections, puis validez.'); end if;
      if not academie_prive.est_dirigeant() then perform academie_prive.refuser('Un rapport est validé par la gérante ou la direction.'); end if;
      if v0->'rapport'->>'par' is not distinct from u and not academie_prive.est_gerante() then
        perform academie_prive.refuser('Double validation : une autre personne que celle qui a enregistré le rapport doit le valider (ou la gérante).');
      end if;
      if academie_prive.est_beneficiaire(v0->>'prestataire') then perform academie_prive.refuser('La personne payée ne valide pas son propre rapport.'); end if;
      select q.v into manque from jsonb_array_elements_text(academie_prive.tableau_json(academie_prive.bailleur_regles(v0->>'bailleur')->'piecesPrestation')) q(v)
        where btrim(coalesce(v0->'pieces'->q.v->>'ref', '')) = '' limit 1;
      if manque is not null then perform academie_prive.refuser('Pièce demandée par le bailleur : ' || manque || '.'); end if;
      new.data := new.data || jsonb_build_object('validation', jsonb_build_object('par', u, 'le', maintenant));
      return new;
    end if;
    if s0 in ('Reçu', 'Validé') and s1 = 'À recevoir' then
      if not academie_prive.est_dirigeant() then perform academie_prive.refuser('Un rapport est renvoyé par la gérante ou la direction.'); end if;
      if btrim(coalesce(d->'renvoi'->>'motif', '')) = '' then perform academie_prive.refuser('Indiquez ce qui doit être corrigé.'); end if;
      new.data := (v0 - array['rapport', 'validation']) || jsonb_build_object('statut', 'À recevoir',
        'renvoi', jsonb_build_object('motif', btrim(d->'renvoi'->>'motif'), 'par', u, 'le', maintenant));
      return new;
    end if;
    if s1 = 'Reçu' and s0 in ('À recevoir', 'Reçu') then
      if academie_prive.en_date(coalesce(d->'rapport'->>'le', '')) is null or d->'rapport'->>'le' > jour or d->'rapport'->>'le' < (v0->>'mois') || '-01'
         or btrim(coalesce(d->'rapport'->>'ref', '')) = '' then
        perform academie_prive.refuser('Le rapport demande sa date de réception, pendant ou après le mois, et son classement.');
      end if;
      m := academie_prive.entier(d->'montant');
      if coalesce(m, 0) <= 0 or m > (v0->>'forfait')::numeric then perform academie_prive.refuser('Le montant va de 1 au forfait mensuel du prestataire.'); end if;
      if m < (v0->>'forfait')::numeric and btrim(coalesce(d->>'observation', '')) = '' then perform academie_prive.refuser('Montant réduit : écrivez pourquoi.'); end if;
      new.data := jsonb_set(new.data, '{rapport,par}', to_jsonb(u));
      return new;
    end if;
    perform academie_prive.refuser('Ce mois ne peut pas passer de « ' || coalesce(s0, '') || ' » à « ' || coalesce(s1, '') || ' ».');
  end if;

  -- ---------- Facture d'un mois ----------
  if c = 'factures' then
    if tg_op = 'DELETE' then return old; end if;
    if id !~ '^p_' and coalesce(d->>'prestation', '') = '' then return new; end if;
    if tg_op = 'UPDATE' then
      if not academie_prive.seuls_changent(v0, d, array['echeance', 'piece', 'libelle', 'relanceLe', 'saisiPar', 'saisiLe']) then
        perform academie_prive.refuser('La facture d''un prestataire suit le rapport validé : seuls l''échéance, l''objet et la pièce changent.');
      end if;
      return new;
    end if;
    select e.data into p from academie.docs e where e.path = 'prestations/' || (d->>'prestation') for update;
    if p is null or id is distinct from 'p_' || (d->>'prestation') then perform academie_prive.refuser('Mois du prestataire inconnu.'); end if;
    if p->>'statut' <> 'Validé' then perform academie_prive.refuser('La facture vient après la validation du rapport.'); end if;
    if d->>'type' <> 'fournisseur' or academie_prive.nombre(d->'ht') + academie_prive.nombre(d->'tva') <> (p->>'montant')::numeric
       or d->>'tiers' is distinct from p->>'nom' or d->>'categorie' is distinct from p->>'categorie' then
      perform academie_prive.refuser('La facture reprend le prestataire, la catégorie et le montant validés.');
    end if;
    if d->>'date' < p->'rapport'->>'le' then perform academie_prive.refuser('La facture est datée après le rapport.'); end if;
    b := academie_prive.bailleur_regles(p->>'bailleur');
    racine := coalesce(nullif(b->>'prefixe', ''), 'SS-FAC');
    perform pg_advisory_xact_lock(hashtext('academie.factures.prestataires'));
    select coalesce(max(substring(e.data->>'numero' from '\d+$')::int), 0) into n from academie.docs e
      where e.col = 'factures' and e.data->>'numero' ~ ('^' || racine || '-[A-Z]{1,6}-' || to_char((p->>'mois' || '-01')::date, 'YYMM') || '-\d{3,6}$');
    new.data := new.data || jsonb_build_object('projet', p->>'projet', 'numero', racine || '-' ||
      (select e.data->>'initiales' from academie.docs e where e.path = 'prestataires/' || (p->>'prestataire')) || '-' ||
      to_char((p->>'mois' || '-01')::date, 'YYMM') || '-' || lpad((n + 1)::text, 3, '0'));
    return new;
  end if;

  -- ---------- Paiement d'un mois ----------
  if tg_op = 'DELETE' then return old; end if;
  fid := coalesce(d->>'facture', '');
  if fid !~ '^p_' or d->>'sens' <> 'decaissement' or coalesce(d->>'annule', '') <> '' or v0->>'statut' = 'Validée' then return new; end if;
  select e.data into f from academie.docs e where e.path = 'factures/' || fid for update;
  select e.data into p from academie.docs e where e.path = 'prestations/' || (f->>'prestation');
  if academie_prive.paye_facture(fid, new.path, false) + (d->>'montant')::numeric > (p->>'montant')::numeric then
    perform academie_prive.refuser('Ce paiement dépasse le montant dû au prestataire pour ce mois.');
  end if;
  b := academie_prive.bailleur_regles(p->>'bailleur');
  if jsonb_array_length(academie_prive.tableau_json(b->'modes')) > 0 and not (b->'modes' ? (d->>'mode')) then
    perform academie_prive.refuser('Ce bailleur n''accepte pas ce mode de paiement.');
  end if;
  if d->>'mode' = 'Espèces' and (p->>'montant')::numeric > least(coalesce(academie_prive.entier(r->'especesMax'), 1e15), coalesce(academie_prive.entier(b->'especesMax'), 1e15)) then
    perform academie_prive.refuser('Ce montant dépasse le plafond des paiements en espèces.');
  end if;
  if d->>'statut' = 'Validée' and academie_prive.est_beneficiaire(p->>'prestataire') then
    perform academie_prive.refuser('La personne payée ne valide pas son propre paiement.');
  end if;
  return new;
end $$;

-- Payé sur une facture, annulations déduites, hors une opération donnée.
create or replace function academie_prive.paye_facture(p_facture text, p_sauf text, p_validees boolean)
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case when e.data->>'sens' = 'decaissement' then (e.data->>'montant')::numeric else -(e.data->>'montant')::numeric end), 0)
  from academie.docs e where e.col = 'tresorerie' and e.path <> p_sauf and e.data->>'facture' = p_facture
    and (not p_validees or e.data->>'statut' = 'Validée')
$$;

-- La personne connectée est-elle le prestataire payé ? La gérante, seule à pouvoir débloquer, est exceptée.
create or replace function academie_prive.est_beneficiaire(p_prestataire text)
returns boolean language sql stable security definer set search_path = '' as $$
  select not academie_prive.est_gerante() and exists (select 1 from academie.docs e
    where e.path = 'prestataires/' || p_prestataire and coalesce(e.data->>'cid', '') <> '' and e.data->>'cid' = academie_prive.mon_cid())
$$;

-- Règles du cabinet (paliers, espèces, offres, pièces) : gérante seule, comme avant. Seules les propositions en sortent.
do $patch$
declare f text := pg_get_functiondef('academie_prive.controler_compta()'::regprocedure);
  avant text := $a$d->'regles' is distinct from v0->'regles' and not academie_prive.est_gerante()$a$; apres text := $a$coalesce(d->'regles', '{}') - 'propositions' is distinct from coalesce(v0->'regles', '{}') - 'propositions' and not academie_prive.est_gerante()$a$;
begin
  if strpos(f, apres) > 0 then return; end if;
  if strpos(f, avant) = 0 then raise exception 'controler_compta() a changé : condition des règles introuvable.'; end if;
  execute replace(f, avant, apres);
end $patch$;

drop trigger if exists academie_bailleurs on academie.docs;
create trigger academie_bailleurs before insert or update on academie.docs
  for each row execute function academie_prive.controler_bailleurs();
drop trigger if exists academie_prestations on academie.docs;
create trigger academie_prestations before insert or update or delete on academie.docs
  for each row execute function academie_prive.controler_prestations();

revoke execute on function academie_prive.controler_bailleurs(), academie_prive.controler_prestations(), academie_prive.bailleur_regles(text),
  academie_prive.nature_achat(jsonb), academie_prive.seuils_atteints(jsonb, text, numeric), academie_prive.paye_facture(text, text, boolean),
  academie_prive.est_beneficiaire(text), academie_prive.bailleur_attendu(text, text) from public, anon, authenticated;
