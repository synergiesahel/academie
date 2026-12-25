-- Comptabilité, trésorerie, achats et immobilisations.
-- Huit collections de academie.docs :
--   compta/main       comptes de trésorerie, plan de comptes, seuil d'alerte, date de clôture
--   tresorerie/<id>   encaissements, décaissements, virements
--   factures/<id>     factures des clients et des fournisseurs
--   previsions/<id>   mouvements attendus, sans effet comptable
--   ecritures/<id>    écritures manuelles et écritures de paie (sans nom de personne)
--   immobilisations/<id>   biens du cabinet, amortis en linéaire, numérotés par la base
--   achats/<id>       achats de biens et de consommables : demande, offres, autorisation, commande, réception
--   pieces/<code>     documents électroniques édités, avec leur code de vérification ; jamais modifiés
-- Lecture et saisie : Gérante, Direction, et toute personne qui a la section « comptabilite ».
-- RH et support, administrateur ailleurs, n'y accède que par cette section.
-- Ce que la base garantit, quelle que soit l'interface :
--   un décaissement est validé par la Gérante ou la Direction, jamais par la personne qui l'a saisi
--   (la Gérante exceptée) ; une opération validée ne change plus et ne se supprime pas ; une écriture
--   manuelle est équilibrée ; rien ne s'écrit dans une période close ; un achat suit la procédure
--   (niveau d'autorisation, offres, mode de paiement, pièces) fixée dans compta/main, champ « regles »,
--   renforcée par les règles du bailleur ; un paiement ne dépasse jamais l'achat autorisé.
-- Voir docs/DROITS.md. Retour arrière : supabase/retour_arriere/20261225_comptabilite.sql.

create or replace function academie_prive.voit_compta()
returns boolean language sql stable security definer set search_path = '' as $$
  select academie_prive.est_dirigeant() or academie_prive.a_section('comptabilite')
$$;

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

-- Entier JSON (montant en FCFA, sans centimes), ou null.
create or replace function academie_prive.entier(v jsonb)
returns numeric language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'number' and (v #>> '{}')::numeric = trunc((v #>> '{}')::numeric)
    and abs((v #>> '{}')::numeric) < 1e13 then (v #>> '{}')::numeric end
$$;

-- Tableau JSON, ou tableau vide.
create or replace function academie_prive.tableau_json(v jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'array' then v else '[]'::jsonb end
$$;

-- Dépense soumise à la procédure d'achat : biens (classe 2) et consommables. Ni l'eau ni l'électricité.
create or replace function academie_prive.achat_requis(cat text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(cat, '') ~ '^(2[1-4]|60[1-4]|605[3-6])'
$$;

-- Numéro suivant d'une collection : ACH-2026-001. Le verrou évite deux numéros identiques.
create or replace function academie_prive.numero_suivant(p_col text, p_prefixe text)
returns text language plpgsql security definer set search_path = '' as $$
declare racine text := p_prefixe || '-' || to_char(academie_prive.aujourdhui(), 'YYYY') || '-'; n int;
begin
  perform pg_advisory_xact_lock(hashtext('academie.' || p_col));
  select coalesce(max(substr(e.data->>'numero', length(racine) + 1)::int), 0) into n from academie.docs e
    where e.col = p_col and e.data->>'numero' ~ ('^' || racine || '\d{3,6}$');
  return racine || lpad((n + 1)::text, 3, '0');
end $$;

-- Déjà payé pour un achat, paiements directs et règlements de ses factures, hors une opération donnée.
create or replace function academie_prive.paye_achat(p_achat text, p_sauf text)
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case when e.data->>'sens' = 'decaissement' then (e.data->>'montant')::numeric
      when coalesce(e.data->>'annule', '') <> '' then -(e.data->>'montant')::numeric else 0 end), 0)
  from academie.docs e
  where e.col = 'tresorerie' and e.path <> p_sauf and (e.data->>'achat' = p_achat or e.data->>'facture' in
    (select f.rid from academie.docs f where f.col = 'factures' and f.data->>'achat' = p_achat))
$$;

create or replace function academie_prive.controler_compta()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  u text := (select auth.uid())::text;
  c text := split_part(coalesce(new.path, old.path), '/', 1);
  id text := substr(coalesce(new.path, old.path), length(split_part(coalesce(new.path, old.path), '/', 1)) + 2);
  maintenant text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  cfg jsonb; clot date; d jsonb; v0 jsonb; a jsonb; x jsonb; o jsonb;
  j date; m numeric; deb numeric := 0; cre numeric := 0; n int := 0; change boolean; s0 text; s1 text; debut date;
  r jsonb; b jsonb; ach jsonb; aid text; num text; i int;
begin
  if u is null or c not in ('compta', 'tresorerie', 'factures', 'previsions', 'ecritures', 'immobilisations', 'achats', 'pieces') then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'INSERT' then
    perform 1 from academie.docs e where e.path = new.path for update;
    if found then return new; end if;
  end if;
  v0 := case when tg_op = 'INSERT' then null else old.data end;
  d := case when tg_op = 'DELETE' then null else new.data end;

  -- ---------- Réglages et clôture ----------
  if c = 'compta' then
    if jsonb_typeof(d->'comptes') is distinct from 'array' then perform academie_prive.refuser('Comptes de trésorerie illisibles.'); end if;
    clot := academie_prive.en_date(coalesce(d->>'clotureAu', ''));
    if coalesce(d->>'clotureAu', '') <> '' and clot is null then perform academie_prive.refuser('Date de clôture invalide.'); end if;
    for a in select value from jsonb_array_elements(d->'comptes') loop
      if coalesce(a->>'id', '') = '' or coalesce(a->>'nom', '') = '' or coalesce(a->>'num', '') !~ '^5\d{1,7}$'
         or academie_prive.entier(a->'solde') is null or academie_prive.en_date(coalesce(a->>'du', '')) is null then
        perform academie_prive.refuser('Un compte de trésorerie demande un nom, un numéro en 5, un solde entier et sa date.');
      end if;
    end loop;
    if (select count(*) <> count(distinct e->>'id') from jsonb_array_elements(d->'comptes') e) then
      perform academie_prive.refuser('Deux comptes de trésorerie portent le même identifiant.');
    end if;
    if d->'regles' is distinct from v0->'regles' and not academie_prive.est_gerante() then
      perform academie_prive.refuser('Seule la gérante change les règles d''achat et de paiement.');
    end if;
    j := academie_prive.en_date(coalesce(v0->>'clotureAu', ''));      -- clôture en vigueur
    if clot is distinct from j then
      if j is not null and (clot is null or clot < j) and not academie_prive.est_gerante() then
        perform academie_prive.refuser('Seule la gérante rouvre une période close.');
      end if;
      if clot >= academie_prive.aujourdhui() then perform academie_prive.refuser('La clôture porte sur une date passée.'); end if;
      if clot is not null and exists (select 1 from academie.docs e where e.col = 'tresorerie'
           and e.data->>'statut' is distinct from 'Validée' and e.data->>'date' <= clot::text) then
        perform academie_prive.refuser('Des décaissements de cette période attendent encore une validation.');
      end if;
    end if;
    -- Un compte utilisé ou pris dans une période close garde son numéro et son solde de départ.
    for a in select value from jsonb_array_elements(academie_prive.tableau_json(v0->'comptes')) loop
      x := (select value from jsonb_array_elements(d->'comptes') where value->>'id' = a->>'id');
      if x is null and exists (select 1 from academie.docs e where e.col = 'tresorerie'
           and a->>'id' in (e.data->>'compte', e.data->>'vers')) then
        perform academie_prive.refuser('Ce compte de trésorerie a des opérations : il ne se supprime pas.');
      end if;
      if j is not null and a->>'du' <= j::text and clot is not null
         and (x is null or x->'num' is distinct from a->'num' or x->'solde' is distinct from a->'solde' or x->'du' is distinct from a->'du') then
        perform academie_prive.refuser('Le solde de départ de ce compte est dans une période close.');
      end if;
    end loop;
    if clot is not null and clot is not distinct from j then
      for x in select value from jsonb_array_elements(d->'comptes') loop
        if x->>'du' <= clot::text and not exists (select 1 from jsonb_array_elements(academie_prive.tableau_json(v0->'comptes')) e where e->>'id' = x->>'id') then
          perform academie_prive.refuser('Le solde de départ d''un nouveau compte est daté après la clôture.');
        end if;
      end loop;
    end if;
    return new;
  end if;

  -- Verrou partagé : une clôture attend les écritures en cours, et inversement.
  select e.data into cfg from academie.docs e where e.path = 'compta/main' for share;
  clot := academie_prive.en_date(coalesce(cfg->>'clotureAu', ''));
  r := coalesce(cfg->'regles', '{}'::jsonb);

  -- ---------- Documents édités ----------
  if c = 'pieces' then
    if tg_op <> 'INSERT' then perform academie_prive.refuser('Un document édité ne se modifie pas et ne se supprime pas.'); end if;
    if id !~ '^SS-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$' then perform academie_prive.refuser('Code de vérification invalide.'); end if;
    if btrim(coalesce(d->>'titre', '')) = '' or length(coalesce(d->>'html', '')) not between 1 and 400000 or strpos(d->>'html', id) = 0 then
      perform academie_prive.refuser('Le document doit porter son titre et son code de vérification.');
    end if;
    new.data := d || jsonb_build_object('code', id, 'par', u, 'parNom', academie_prive.mon_nom(), 'le', maintenant,
      'empreinte', encode(sha256(convert_to(d->>'html', 'UTF8')), 'hex'));
    return new;
  end if;

  -- ---------- Achats ----------
  if c = 'achats' then
    s0 := v0->>'statut';
    if tg_op = 'DELETE' then
      if s0 not in ('Demande', 'Refusée') then perform academie_prive.refuser('Un achat autorisé ne se supprime pas.'); end if;
      return old;
    end if;
    s1 := coalesce(d->>'statut', 'Demande');
    if tg_op = 'INSERT' and s1 <> 'Demande' then perform academie_prive.refuser('Un achat commence par une demande.'); end if;
    m := academie_prive.entier(d->'montant');
    if tg_op = 'INSERT' or (s0 = 'Demande' and s1 = 'Demande') then
      if btrim(coalesce(d->>'objet', '')) = '' or btrim(coalesce(d->>'motif', '')) = '' or coalesce(m, 0) <= 0
         or coalesce(d->>'categorie', '') !~ '^[26]\d{1,7}$'
         or coalesce(d->>'mode', '') not in ('Virement', 'Chèque', 'Mobile money', 'Espèces')
         or jsonb_array_length(academie_prive.tableau_json(d->'lignes')) = 0 then
        perform academie_prive.refuser('La demande d''achat doit indiquer l''objet, le besoin, les articles, la catégorie et le mode de paiement.');
      end if;
      for x in select value from jsonb_array_elements(d->'lignes') loop
        if btrim(coalesce(x->>'lib', '')) = '' or academie_prive.nombre(x->'qte') <= 0 or academie_prive.entier(x->'pu') is null then
          perform academie_prive.refuser('Chaque article demande un libellé, une quantité et un prix.');
        end if;
        deb := deb + round(academie_prive.nombre(x->'qte') * (x->>'pu')::numeric);
      end loop;
      if exists (select 1 from jsonb_array_elements(academie_prive.tableau_json(d->'offres')) o2
           where btrim(coalesce(o2.value->>'fournisseur', '')) = '' or coalesce(academie_prive.entier(o2.value->'montant'), 0) <= 0)
         or (select count(*) <> count(distinct lower(btrim(o2.value->>'fournisseur'))) from jsonb_array_elements(academie_prive.tableau_json(d->'offres')) o2) then
        perform academie_prive.refuser('Chaque offre demande un fournisseur différent et un montant.');
      end if;
      i := academie_prive.entier(d->'retenue');
      if i is not null then deb := academie_prive.entier(d->'offres'->i->'montant'); end if;
      if deb is distinct from m then perform academie_prive.refuser('Le montant de l''achat doit être celui de l''offre retenue, ou le total des articles.'); end if;
      new.data := (d - array['autorisePar', 'autoriseLe', 'commande', 'reception']) || jsonb_build_object('statut', 'Demande', 'saisiPar', u, 'saisiLe', maintenant,
        'numero', coalesce(v0->>'numero', academie_prive.numero_suivant('achats', 'ACH')));
      return new;
    end if;
    if not academie_prive.seuls_changent(v0, d, array['statut', 'pieces', 'commande', 'reception', 'motifRefus', 'autorisePar', 'autoriseLe']) then
      perform academie_prive.refuser('Le contenu d''un achat ne change qu''à l''état de demande. Enregistrez-le d''abord, puis changez son état.');
    end if;
    new.data := d || jsonb_build_object('autorisePar', v0->'autorisePar', 'autoriseLe', v0->'autoriseLe');
    if s1 = s0 then
      if d->'commande' is distinct from v0->'commande' or d->'reception' is distinct from v0->'reception' then
        perform academie_prive.refuser('La commande et la réception enregistrées ne changent plus.');
      end if;
      return new;
    end if;
    if s0 = 'Demande' and s1 in ('Autorisée', 'Refusée') then
      -- Niveau requis : premier palier qui couvre le montant. Sans règle enregistrée, la gérante seule.
      select value->>'qui' into num from jsonb_array_elements(academie_prive.tableau_json(r->'paliers'))
        where value->'jusqua' is null or jsonb_typeof(value->'jusqua') = 'null' or m <= academie_prive.nombre(value->'jusqua')
        order by case when jsonb_typeof(value->'jusqua') = 'number' then academie_prive.nombre(value->'jusqua') else 1e15 end limit 1;
      if not (academie_prive.est_gerante() or (num = 'direction' and academie_prive.est_dirigeant()) or num = 'comptable') then
        perform academie_prive.refuser(case num when 'direction' then 'Ce montant est autorisé par la direction ou la gérante.' else 'Ce montant est autorisé par la gérante.' end);
      end if;
      if v0->>'saisiPar' is not distinct from u and not academie_prive.est_gerante() then
        perform academie_prive.refuser('Double validation : une autre personne que celle qui a préparé la demande doit l''autoriser (ou la gérante).');
      end if;
      if s1 = 'Refusée' then
        if btrim(coalesce(d->>'motifRefus', '')) = '' then perform academie_prive.refuser('Indiquez le motif du refus.'); end if;
        return new;
      end if;
      select value into b from jsonb_array_elements(academie_prive.tableau_json(r->'bailleurs')) where value->>'id' = d->>'bailleur';
      if coalesce(d->>'bailleur', '') <> '' and b is null then perform academie_prive.refuser('Bailleur inconnu : ajoutez ses règles.'); end if;
      -- Mode de paiement
      if jsonb_array_length(academie_prive.tableau_json(b->'modes')) > 0 and not (b->'modes' ? (d->>'mode')) then
        perform academie_prive.refuser('Ce bailleur n''accepte pas ce mode de paiement.');
      end if;
      if d->>'mode' = 'Espèces' and m > least(coalesce(academie_prive.entier(r->'especesMax'), 1e15), coalesce(academie_prive.entier(b->'especesMax'), 1e15)) then
        perform academie_prive.refuser('Ce montant dépasse le plafond des paiements en espèces.');
      end if;
      -- Mise en concurrence : la règle la plus exigeante du cabinet et du bailleur
      n := greatest(
        case when m >= coalesce(academie_prive.entier(r->'offresDes'), 1e15) then coalesce(academie_prive.entier(r->'offresNb'), 0) else 0 end,
        case when m >= coalesce(academie_prive.entier(b->'offresDes'), 1e15) then coalesce(academie_prive.entier(b->'offresNb'), 0) else 0 end);
      if jsonb_array_length(academie_prive.tableau_json(d->'offres')) < n and not (academie_prive.est_gerante() and btrim(coalesce(d->>'derogation', '')) <> '') then
        perform academie_prive.refuser('Il faut ' || n || ' offres pour ce montant, ou une dérogation écrite, accordée par la gérante.');
      end if;
      if n > 0 and academie_prive.entier(d->'retenue') is null then perform academie_prive.refuser('Choisissez l''offre retenue.'); end if;
      if btrim(coalesce(d->>'justification', '')) = '' and exists (select 1 from jsonb_array_elements(academie_prive.tableau_json(d->'offres')) o2
           where academie_prive.entier(o2.value->'montant') < m) then
        perform academie_prive.refuser('L''offre retenue n''est pas la moins chère : écrivez pourquoi.');
      end if;
      new.data := new.data || jsonb_build_object('autorisePar', u, 'autoriseLe', maintenant);
      return new;
    end if;
    if s0 = 'Autorisée' and s1 = 'Commandée' then
      if academie_prive.en_date(coalesce(d->'commande'->>'date', '')) is null then perform academie_prive.refuser('Date de la commande manquante.'); end if;
      return new;
    end if;
    if s0 = 'Commandée' and s1 = 'Reçue' then
      if academie_prive.en_date(coalesce(d->'reception'->>'date', '')) is null or d->'reception'->>'date' < d->'commande'->>'date'
         or d->'reception'->>'conforme' is distinct from 'true' then
        perform academie_prive.refuser('La réception demande une date après la commande et un contrôle conforme.');
      end if;
      new.data := jsonb_set(new.data, '{reception,par}', to_jsonb(academie_prive.mon_nom()));
      return new;
    end if;
    if s1 = 'Demande' and (s0 = 'Refusée' or (s0 in ('Autorisée', 'Commandée') and academie_prive.est_dirigeant()
         and not exists (select 1 from academie.docs e where e.col in ('tresorerie', 'factures') and e.data->>'achat' = id))) then
      new.data := (new.data - array['autorisePar', 'autoriseLe', 'commande', 'reception', 'motifRefus']) || jsonb_build_object('saisiPar', u, 'saisiLe', maintenant);
      return new;
    end if;
    perform academie_prive.refuser('Cet achat ne peut pas passer de « ' || coalesce(s0, '') || ' » à « ' || s1 || ' ».');
  end if;

  if c = 'previsions' then
    if tg_op = 'DELETE' then return old; end if;
    if coalesce(academie_prive.entier(d->'montant'), 0) <= 0 or academie_prive.en_date(coalesce(d->>'du', '')) is null
       or coalesce(d->>'sens', '') not in ('encaissement', 'decaissement') then
      perform academie_prive.refuser('Une prévision demande un sens, un montant entier et une date.');
    end if;
    return new;
  end if;

  -- ---------- Trésorerie ----------
  if c = 'tresorerie' then
    if tg_op = 'DELETE' then
      if v0->>'statut' = 'Validée' then perform academie_prive.refuser('Une opération validée ne se supprime pas : annulez-la par une opération inverse.'); end if;
      return old;
    end if;
    if v0->>'statut' = 'Validée' then
      if not academie_prive.seuls_changent(v0, d, array['pointeLe', 'piece']) then
        perform academie_prive.refuser('Une opération validée ne se modifie plus : annulez-la par une opération inverse.');
      end if;
      return new;
    end if;
    j := academie_prive.en_date(coalesce(d->>'date', ''));
    if j is null then perform academie_prive.refuser('Date de l''opération manquante.'); end if;
    if coalesce(academie_prive.entier(d->'montant'), 0) <= 0 then perform academie_prive.refuser('Le montant est un nombre entier de FCFA, supérieur à zéro.'); end if;
    if coalesce(d->>'sens', '') not in ('encaissement', 'decaissement', 'virement') then perform academie_prive.refuser('Sens de l''opération inconnu.'); end if;
    if tg_op = 'UPDATE' and d->>'sens' is distinct from v0->>'sens' then perform academie_prive.refuser('Le sens d''une opération ne change pas : supprimez-la et saisissez-la de nouveau.'); end if;
    if j <= clot then perform academie_prive.refuser('Cette période est close.'); end if;
    if not exists (select 1 from jsonb_array_elements(academie_prive.tableau_json(cfg->'comptes')) e where e->>'id' = d->>'compte') then
      perform academie_prive.refuser('Compte de trésorerie inconnu.');
    end if;
    if d->>'sens' = 'virement' then
      if d->>'vers' is not distinct from d->>'compte'
         or not exists (select 1 from jsonb_array_elements(academie_prive.tableau_json(cfg->'comptes')) e where e->>'id' = d->>'vers') then
        perform academie_prive.refuser('Un virement va d''un compte de trésorerie à un autre.');
      end if;
    elsif coalesce(d->>'facture', '') <> '' then
      if not exists (select 1 from academie.docs e where e.path = 'factures/' || (d->>'facture')) then
        perform academie_prive.refuser('Facture inconnue.');
      end if;
    elsif coalesce(d->>'categorie', '') !~ '^[1-8]\d{1,7}$' then
      perform academie_prive.refuser('Choisissez une catégorie ou une facture.');
    end if;
    -- Mode de paiement et procédure d'achat
    if d->>'sens' = 'decaissement' and coalesce(d->>'annule', '') = '' then
      select value->>'num' into num from jsonb_array_elements(cfg->'comptes') where value->>'id' = d->>'compte';
      if not coalesce(case d->>'mode' when 'Espèces' then num like '57%' when 'Mobile money' then num like '55%'
           when 'Virement' then num like '52%' when 'Chèque' then num like '52%' end, false) then
        perform academie_prive.refuser('Indiquez le mode de paiement, cohérent avec le compte : virement ou chèque (banque), espèces (caisse), mobile money.');
      end if;
      if d->>'mode' = 'Espèces' and (d->>'montant')::numeric > academie_prive.entier(r->'especesMax') then
        perform academie_prive.refuser('Ce montant dépasse le plafond des paiements en espèces.');
      end if;
      if coalesce(d->>'facture', '') <> '' then
        select coalesce(f.data->>'achat', '') into aid from academie.docs f where f.path = 'factures/' || (d->>'facture');
        d := d - 'achat';                                       -- l'achat est celui de la facture
      else
        aid := coalesce(d->>'achat', '');
      end if;
      if aid = '' and academie_prive.achat_requis(d->>'categorie') then
        perform academie_prive.refuser('Un bien ou un consommable se paie sur un achat autorisé : passez par Achats.');
      end if;
      if aid <> '' then
        select e.data into ach from academie.docs e where e.path = 'achats/' || aid for update;
        if ach is null or ach->>'statut' not in ('Autorisée', 'Commandée', 'Reçue') then perform academie_prive.refuser('Cet achat n''est pas autorisé.'); end if;
        if ach->>'mode' is distinct from d->>'mode' then perform academie_prive.refuser('L''achat a été autorisé avec un autre mode de paiement : ' || (ach->>'mode') || '.'); end if;
        if academie_prive.paye_achat(aid, new.path) + (d->>'montant')::numeric > (ach->>'montant')::numeric then
          perform academie_prive.refuser('Ce paiement dépasse le montant autorisé de l''achat.');
        end if;
        if ach->>'statut' <> 'Reçue' and coalesce(ach->>'avance', 'false') <> 'true' then
          perform academie_prive.refuser('Un achat se paie après sa réception, sauf avance prévue dans la demande.');
        end if;
        if ach->>'statut' = 'Reçue' and (d->>'statut' = 'Validée') then
          select value into b from jsonb_array_elements(academie_prive.tableau_json(r->'bailleurs')) where value->>'id' = ach->>'bailleur';
          select p.v into num from (select jsonb_array_elements_text(academie_prive.tableau_json(r->'pieces')) v
              union select jsonb_array_elements_text(academie_prive.tableau_json(b->'pieces'))) p
            where not coalesce(ach->'pieces', '{}'::jsonb) ? p.v order by 1 limit 1;
          if num is not null then perform academie_prive.refuser('Pièce manquante dans le dossier d''achat : ' || num || '.'); end if;
        end if;
      end if;
    end if;
    -- Annulation : opération inverse d'une opération validée, une seule fois, pour le même montant.
    if coalesce(d->>'annule', '') <> '' then
      select e.data into o from academie.docs e where e.path = 'tresorerie/' || (d->>'annule') for update;
      if o is null or o->>'statut' is distinct from 'Validée' or o->'montant' is distinct from d->'montant'
         or coalesce(o->>'annule', '') <> '' or coalesce(o->>'facture', '') is distinct from coalesce(d->>'facture', '')
         or coalesce(o->>'achat', '') is distinct from coalesce(d->>'achat', '')
         or coalesce(o->>'categorie', '') is distinct from coalesce(d->>'categorie', '')
         or not (case o->>'sens'
              when 'virement' then d->>'sens' = 'virement' and o->>'compte' = d->>'vers' and o->>'vers' = d->>'compte'
              when 'encaissement' then d->>'sens' = 'decaissement' and o->>'compte' = d->>'compte'
              else d->>'sens' = 'encaissement' and o->>'compte' = d->>'compte' end) then
        perform academie_prive.refuser('L''annulation doit reprendre exactement l''opération d''origine, en sens inverse.');
      end if;
      if exists (select 1 from academie.docs e where e.col = 'tresorerie' and e.data->>'annule' = d->>'annule' and e.path <> new.path) then
        perform academie_prive.refuser('Cette opération est déjà annulée.');
      end if;
    end if;
    s1 := case when d->>'statut' = 'Validée' or d->>'sens' <> 'decaissement' then 'Validée' else 'À valider' end;
    change := tg_op = 'INSERT' or not academie_prive.seuls_changent(v0, d,
      array['statut', 'validePar', 'valideLe', 'saisiPar', 'saisiLe', 'piece', 'pointeLe']);
    if s1 = 'Validée' and d->>'sens' = 'decaissement' and not academie_prive.est_gerante() then
      if not academie_prive.est_dirigeant() then perform academie_prive.refuser('Un décaissement est validé par la gérante ou la direction.'); end if;
      if change then perform academie_prive.refuser('Enregistrez d''abord le décaissement : une autre personne le valide ensuite.'); end if;
      if v0->>'saisiPar' is not distinct from u then
        perform academie_prive.refuser('Double validation : une autre personne que celle qui a saisi doit valider (ou la gérante).');
      end if;
    end if;
    new.data := (d - array['validePar', 'valideLe']) || jsonb_build_object('statut', s1,
      'saisiPar', case when change then u else v0->>'saisiPar' end,
      'saisiLe', case when change then maintenant else v0->>'saisiLe' end);
    if s1 = 'Validée' then new.data := new.data || jsonb_build_object('validePar', u, 'valideLe', maintenant); end if;
    return new;
  end if;

  -- ---------- Factures ----------
  if c = 'factures' then
    if tg_op <> 'INSERT' then
      change := (academie_prive.en_date(coalesce(v0->>'date', '')) <= clot) is true
        or exists (select 1 from academie.docs e where e.col = 'tresorerie' and e.data->>'facture' = id);
      if tg_op = 'DELETE' then
        if change then perform academie_prive.refuser('Cette facture a un paiement ou se trouve dans une période close : saisissez un avoir.'); end if;
        return old;
      end if;
      if change then
        if not academie_prive.seuls_changent(v0, d, array['echeance', 'piece', 'libelle', 'relanceLe']) then
          perform academie_prive.refuser('Cette facture a un paiement ou se trouve dans une période close : seuls l''échéance, l''objet et la pièce changent.');
        end if;
        return new;
      end if;
    end if;
    j := academie_prive.en_date(coalesce(d->>'date', ''));
    if j is null or academie_prive.en_date(coalesce(d->>'echeance', '')) is null then perform academie_prive.refuser('Date ou échéance de la facture manquante.'); end if;
    if j <= clot then perform academie_prive.refuser('Cette période est close.'); end if;
    m := academie_prive.entier(d->'ht');
    if coalesce(m, 0) = 0 or academie_prive.entier(d->'tva') is null or m * academie_prive.entier(d->'tva') < 0 then
      perform academie_prive.refuser('Montants de la facture invalides.');
    end if;
    if coalesce(d->>'type', '') not in ('client', 'fournisseur') or btrim(coalesce(d->>'tiers', '')) = '' or btrim(coalesce(d->>'numero', '')) = ''
       or coalesce(d->>'categorie', '') !~ '^[1-8]\d{1,7}$' then
      perform academie_prive.refuser('La facture demande un tiers, un numéro et une catégorie.');
    end if;
    if d->>'type' = 'fournisseur' and m > 0 and (academie_prive.achat_requis(d->>'categorie') or coalesce(d->>'achat', '') <> '') then
      select e.data into ach from academie.docs e where e.path = 'achats/' || (d->>'achat') for update;
      if ach is null or ach->>'statut' not in ('Autorisée', 'Commandée', 'Reçue') then
        perform academie_prive.refuser('La facture d''un bien ou d''un consommable se rattache à un achat autorisé.');
      end if;
      select coalesce(sum((e.data->>'ht')::numeric + (e.data->>'tva')::numeric), 0) into deb from academie.docs e
        where e.col = 'factures' and e.data->>'achat' = d->>'achat' and e.path <> new.path;
      if deb + m + (d->>'tva')::numeric > (ach->>'montant')::numeric then perform academie_prive.refuser('Les factures dépassent le montant autorisé de l''achat.'); end if;
    end if;
    new.data := d || jsonb_build_object('saisiPar', coalesce(v0->>'saisiPar', u), 'saisiLe', coalesce(v0->>'saisiLe', maintenant));
    return new;
  end if;

  -- ---------- Écritures manuelles et de paie ----------
  if c = 'ecritures' then
    if tg_op <> 'INSERT' and academie_prive.en_date(coalesce(v0->>'date', '')) <= clot then perform academie_prive.refuser('Cette période est close.'); end if;
    if tg_op = 'DELETE' then return old; end if;
    j := academie_prive.en_date(coalesce(d->>'date', ''));
    if j is null or btrim(coalesce(d->>'libelle', '')) = '' then perform academie_prive.refuser('L''écriture demande une date et un libellé.'); end if;
    if j <= clot then perform academie_prive.refuser('Cette période est close.'); end if;
    for x in select value from jsonb_array_elements(academie_prive.tableau_json(d->'lignes')) loop
      if coalesce(x->>'compte', '') !~ '^[1-8]\d{1,7}$' or academie_prive.entier(x->'debit') is null or academie_prive.entier(x->'credit') is null
         or (x->>'debit')::numeric < 0 or (x->>'credit')::numeric < 0
         or ((x->>'debit')::numeric = 0) = ((x->>'credit')::numeric = 0) then
        perform academie_prive.refuser('Chaque ligne porte un compte et un montant entier, au débit ou au crédit.');
      end if;
      deb := deb + (x->>'debit')::numeric; cre := cre + (x->>'credit')::numeric; n := n + 1;
    end loop;
    if n < 2 or deb <> cre then perform academie_prive.refuser('L''écriture n''est pas équilibrée.'); end if;
    new.data := d || jsonb_build_object('saisiPar', u, 'saisiLe', maintenant);
    return new;
  end if;

  -- ---------- Immobilisations ----------
  -- Première date comptable du bien : reprise d'un bien ancien, sinon mise en service.
  debut := academie_prive.en_date(coalesce(nullif(v0->>'repriseLe', ''), v0->>'service', ''));
  if tg_op = 'DELETE' then
    if debut <= clot then perform academie_prive.refuser('Ce bien a des amortissements dans une période close : sortez-le du registre au lieu de le supprimer.'); end if;
    return old;
  end if;
  if btrim(coalesce(d->>'nom', '')) = '' or coalesce(d->>'compte', '') !~ '^2[1-4]\d{0,6}$' or coalesce(academie_prive.entier(d->'valeur'), 0) <= 0
     or academie_prive.en_date(coalesce(d->>'service', '')) is null
     or academie_prive.nombre(d->'duree') < 0 or academie_prive.nombre(d->'duree') > 50 then
    perform academie_prive.refuser('Le bien demande un nom, un compte de classe 2, une valeur, une date de mise en service et une durée.');
  end if;
  if coalesce(d->>'repriseLe', '') <> '' and (academie_prive.en_date(d->>'repriseLe') is null or d->>'repriseLe' < d->>'service') then
    perform academie_prive.refuser('La reprise d''un bien se date après sa mise en service.');
  end if;
  if tg_op = 'UPDATE' and debut <= clot then
    if not academie_prive.seuls_changent(v0, d, array['nom', 'numero', 'lieu', 'detenteur', 'etat', 'constats', 'sortie', 'piece', 'note']) then
      perform academie_prive.refuser('Ce bien a des amortissements dans une période close : sa valeur, sa durée et ses dates ne changent plus.');
    end if;
  elsif academie_prive.en_date(coalesce(nullif(d->>'repriseLe', ''), d->>'service')) <= clot then
    perform academie_prive.refuser('Cette période est close : reprenez le bien à une date postérieure à la clôture.');
  end if;
  if v0->'sortie' is distinct from d->'sortie' then
    if academie_prive.en_date(coalesce(v0->'sortie'->>'date', '')) <= clot then perform academie_prive.refuser('La sortie de ce bien est dans une période close.'); end if;
    if jsonb_typeof(d->'sortie') = 'object' then
      j := academie_prive.en_date(coalesce(d->'sortie'->>'date', ''));
      if j is null or j < academie_prive.en_date(coalesce(nullif(d->>'repriseLe', ''), d->>'service')) or btrim(coalesce(d->'sortie'->>'motif', '')) = '' then
        perform academie_prive.refuser('La sortie demande un motif et une date postérieure à l''entrée du bien.');
      end if;
      if j <= clot then perform academie_prive.refuser('Cette période est close.'); end if;
      if not academie_prive.est_dirigeant() then perform academie_prive.refuser('La sortie d''un bien est décidée par la gérante ou la direction.'); end if;
    end if;
  end if;
  new.data := d || jsonb_build_object('saisiPar', coalesce(v0->>'saisiPar', u), 'saisiLe', coalesce(v0->>'saisiLe', maintenant),
    'numero', coalesce(v0->>'numero', academie_prive.numero_suivant('immobilisations', 'IMM')));
  return new;
end $$;

drop trigger if exists academie_compta on academie.docs;
create trigger academie_compta before insert or update or delete on academie.docs
  for each row execute function academie_prive.controler_compta();

revoke execute on function academie_prive.voit_compta() from public, anon;
grant execute on function academie_prive.voit_compta() to authenticated, service_role;
revoke execute on function academie_prive.controler_compta(), academie_prive.entier(jsonb), academie_prive.tableau_json(jsonb),
  academie_prive.achat_requis(text), academie_prive.numero_suivant(text, text), academie_prive.paye_achat(text, text)
  from public, anon, authenticated;
