-- Circuits de validation : une décision est prise par une autre personne que celle qui l'a préparée.
-- S'ajoute aux migrations du 24, du 25 et du 26 décembre 2026. Rien n'est réécrit dans les données.
--   trésorerie    tout ce qui sort, passe d'un compte à l'autre ou annule une opération attend une validation. La gérante
--                 signe chaque paiement ; le sien est signé par la direction. Au-dessus du montant regles.doubleDes,
--                 la gérante et la direction signent toutes les deux. Un refus garde son motif.
--   services      payés sur un achat autorisé ou sur le mois validé d'un prestataire ; salaires et honoraires nets,
--                 dans la limite des bulletins validés du mois
--   achats        la demande de la gérante est autorisée par la direction ; la réception revient à une autre personne ;
--                 délai de contestation (regles.contestation, en jours ouvrables) après l'avis aux soumissionnaires ;
--                 les pièces d'un achat payé ne changent plus
--   prestataires  la gérante valide les honoraires et chacun de leurs changements
--   contrats      décision et rémunération : gérante ou direction, jamais pour son propre contrat
--   congés        une demande décidée ne change plus ; la gérante prend le relais d'un manager absent ; la sienne va à la direction
--                 la date du dépôt est donnée par la base
--   évaluations   étapes dans l'ordre, clôture par la gérante
--   documents     la personne déléguée ne valide ni ce qu'elle a préparé, ni un document qui la concerne
--   historique    une ligne par décision, écrite par la base, sans montant
-- Voir docs/DROITS.md. Retour arrière : supabase/retour_arriere/20261227_circuits_validation.sql.

-- ---------- Outils ----------
-- Rôle d'un compte, d'après sa fiche d'accès active.
create or replace function academie_prive.role_de(p_uid text)
returns text language sql stable security definer set search_path = '' as $$
  select d.data->>'role' from academie.docs d
  where d.col = 'acces' and coalesce(p_uid, '') <> '' and d.data->>'uid' = p_uid and coalesce((d.data->>'actif')::boolean, true) limit 1
$$;

-- Une autre personne que p_uid a-t-elle un accès actif de gérante ou de direction ?
create or replace function academie_prive.autre_dirigeant(p_uid text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from academie.docs d where d.col = 'acces' and d.data->>'role' in ('Gérante', 'Direction')
    and coalesce((d.data->>'actif')::boolean, true) and coalesce(d.data->>'uid', '') not in ('', p_uid))
$$;

-- Jours ouvrables (du lundi au samedi) écoulés après la date a, jusqu'à la date b comprise.
create or replace function academie_prive.jours_ouvrables(a date, b date)
returns int language sql immutable set search_path = '' as $$
  select count(*)::int from generate_series(a + 1, b, interval '1 day') j where extract(isodow from j) < 7
$$;

-- Prestation de service : sous-traitance, entretien, communication, honoraires, formation, abonnements (même règle dans plan-comptes.js).
create or replace function academie_prive.service_requis(cat text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(cat, '') ~ '^(621|624|627|632|633|634)'
$$;

-- Compte assez précis pour un paiement ou une facture : ni une racine qui cache un bien ou un service, ni un fournisseur sans facture,
-- ni une charge de personnel, versée par le compte 422 dans la limite des bulletins.
create or replace function academie_prive.compte_precis(cat text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(cat, '') !~ '^(2|6|20|21|22|23|24|60|605|61|62|63|65|4|40|401|4011|42|661.*|662.*|663.*|66|69)$'
$$;

-- Personne reliée à une facture de prestataire (p_…) : { cid, role } ; vide si la personne payée n'a pas de compte.
create or replace function academie_prive.personne_payee(p_facture text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select jsonb_build_object('cid', q.data->>'cid', 'role', coalesce((select a.data->>'role' from academie.docs a
      where a.col = 'acces' and a.data->>'cid' = q.data->>'cid' and coalesce((a.data->>'actif')::boolean, true) limit 1), ''))
    from academie.docs f join academie.docs m on m.path = 'prestations/' || (f.data->>'prestation')
      join academie.docs q on q.path = 'prestataires/' || (m.data->>'prestataire')
    where p_facture ~ '^p_' and f.path = 'factures/' || p_facture and coalesce(q.data->>'cid', '') <> ''), '{}'::jsonb)
$$;

-- La gérante a-t-elle préparé ou modifié cette demande d'achat ?
create or replace function academie_prive.demande_gerante(d jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
  select academie_prive.role_de(d->>'saisiPar') is not distinct from 'Gérante' or exists (
    select 1 from jsonb_array_elements_text(academie_prive.tableau_json(d->'auteurs')) x(uid) where academie_prive.role_de(x.uid) = 'Gérante')
$$;

-- Nombre d'offres demandé pour un achat : la règle la plus exigeante du cabinet, du bailleur et de ses seuils.
create or replace function academie_prive.offres_requises(d jsonb)
returns int language plpgsql stable security definer set search_path = '' as $$
declare r jsonb; b jsonb; m numeric := academie_prive.nombre(d->'montant');
begin
  select coalesce(e.data->'regles', '{}'::jsonb) into r from academie.docs e where e.path = 'compta/main';
  b := academie_prive.bailleur_regles(d->>'bailleur');
  return greatest(
    case when m >= coalesce(academie_prive.entier(r->'offresDes'), 1e15) then coalesce(academie_prive.entier(r->'offresNb'), 0) else 0 end,
    case when m >= coalesce(academie_prive.entier(b->'offresDes'), 1e15) then coalesce(academie_prive.entier(b->'offresNb'), 0) else 0 end,
    (academie_prive.seuils_atteints(b, academie_prive.nature_achat(d), m)->>'offres')::numeric)::int;
end $$;

-- Fiche contractuelle à une date : même passage à la période suivante que contratAu() (src/core/contrat.js).
create or replace function academie_prive.contrat_au(k jsonb, jour date)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  champs text[] := array['decision', 'renewForme', 'renewMois', 'renewedTo', 'renewType', 'decidePar', 'decideRole', 'decideLe', 'notifiedAt', 'checklist'];
  sans_terme boolean := k->>'renewForme' = 'CDI'; p jsonb; c text; fin date := academie_prive.en_date(coalesce(k->>'end', ''));
begin
  if k->>'decision' is distinct from 'Renouveler' or fin is null or jour <= fin
     or not (coalesce(sans_terme, false) or coalesce(k->>'renewedTo', '') <> '') then return k; end if;
  p := jsonb_build_object('type', coalesce(k->>'type', ''), 'debut', coalesce(nullif(k->>'debutPeriode', ''), k->>'start', ''), 'fin', k->>'end');
  foreach c in array champs loop
    if k ? c and k->>c is distinct from '' then p := p || jsonb_build_object(c, k->c); end if;
  end loop;
  return (k - champs) || jsonb_build_object(
    'type', coalesce(nullif(k->>'renewType', ''), case when sans_terme then 'Contrat à durée indéterminée' else k->>'type' end),
    'end', case when sans_terme then '' else k->>'renewedTo' end,
    'debutPeriode', to_char(fin + 1, 'YYYY-MM-DD'),
    'historique', academie_prive.tableau_json(k->'historique') || jsonb_build_array(p));
end $$;

-- ---------- Congés : qui décide ----------
-- Le manager direct ; la gérante, en relais (délai contrôlé par le déclencheur) ; la direction pour la demande de la
-- gérante. Personne ne décide de sa propre demande, sauf la gérante quand elle est seule à diriger.
create or replace function academie_prive.peut_valider_conge(c text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(c is not null and academie_prive.role() is not null and case
    when c = academie_prive.mon_cid() then academie_prive.est_gerante() and not academie_prive.autre_dirigeant((select auth.uid())::text)
    else academie_prive.est_manager_de(c) or academie_prive.est_gerante()
      or (academie_prive.est_dirigeant() and not academie_prive.a_un_manager_actif(c)
          and exists (select 1 from academie.docs a where a.col = 'acces' and a.data->>'cid' = c and a.data->>'role' = 'Gérante'
                      and coalesce((a.data->>'actif')::boolean, true)))
    end, false)
$$;

-- ---------- Paiements : montants déjà engagés ----------
-- Une opération refusée ne compte pas ; une annulation compte une fois validée.
create or replace function academie_prive.paye_achat(p_achat text, p_sauf text)
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case when e.data->>'sens' = 'decaissement' then (e.data->>'montant')::numeric
      when coalesce(e.data->>'annule', '') <> '' and e.data->>'statut' = 'Validée' then -(e.data->>'montant')::numeric else 0 end), 0)
  from academie.docs e
  where e.col = 'tresorerie' and e.path <> p_sauf and e.data->>'statut' is distinct from 'Refusée'
    and (e.data->>'achat' = p_achat or e.data->>'facture' in
      (select f.rid from academie.docs f where f.col = 'factures' and f.data->>'achat' = p_achat))
$$;
create or replace function academie_prive.paye_facture(p_facture text, p_sauf text, p_validees boolean)
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case when e.data->>'sens' = 'decaissement' then (e.data->>'montant')::numeric
      when coalesce(e.data->>'annule', '') <> '' and e.data->>'statut' = 'Validée' then -(e.data->>'montant')::numeric else 0 end), 0)
  from academie.docs e where e.col = 'tresorerie' and e.path <> p_sauf and e.data->>'facture' = p_facture
    and e.data->>'statut' is distinct from 'Refusée' and (not p_validees or e.data->>'statut' = 'Validée')
$$;

-- Signature d'une opération par la personne connectée. Rend le statut et la liste des signatures.
-- La personne qui a saisi compte pour son rôle : le paiement de la gérante demande la direction, tout autre paiement demande
-- la gérante ; au-dessus de p_seuil, il faut les deux. Quand la personne payée dirige, l'autre signe seule.
create or replace function academie_prive.signer_operation(v0 jsonb, p_seuil numeric)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  u text := (select auth.uid())::text; b jsonb := '{}';
  L jsonb := academie_prive.tableau_json(v0->'signatures'); roles text[];
begin
  if not academie_prive.est_dirigeant() then perform academie_prive.refuser('Un paiement, un virement ou une annulation est validé par la gérante ou la direction.'); end if;
  if v0->>'saisiPar' is not distinct from u then
    perform academie_prive.refuser('Double validation : une autre personne que celle qui a saisi doit valider.');
  end if;
  if exists (select 1 from jsonb_array_elements(L) s where s.value->>'par' = u) then perform academie_prive.refuser('Vous avez déjà signé cette opération : une autre signature est attendue.'); end if;
  if v0->>'facture' ~ '^p_' and v0->>'sens' = 'decaissement' and coalesce(v0->>'annule', '') = '' then
    b := academie_prive.personne_payee(v0->>'facture');
    if b->>'cid' = academie_prive.mon_cid() then perform academie_prive.refuser('La personne payée ne valide pas son propre paiement.'); end if;
  end if;
  L := L || jsonb_build_array(jsonb_build_object('par', u, 'nom', academie_prive.mon_nom(), 'role', academie_prive.role(),
    'le', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')));
  select array_agg(s.value->>'role') || academie_prive.role_de(v0->>'saisiPar') into roles from jsonb_array_elements(L) s;
  return jsonb_build_object('signatures', L, 'statut', case
    when b->>'role' in ('Gérante', 'Direction') then case when case b->>'role' when 'Gérante' then 'Direction' else 'Gérante' end = any(roles) then 'Validée' else 'À valider' end
    when coalesce('Gérante' = any(roles), false)
     and (coalesce((v0->>'montant')::numeric <= coalesce(p_seuil, 1e15), true) or coalesce('Direction' = any(roles), false)) then 'Validée'
    else 'À valider' end);
end $$;

-- ---------- Contrôles des circuits (avant ceux de la comptabilité et du métier) ----------
create or replace function academie_prive.controler_circuits()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  u text := (select auth.uid())::text;
  c text := split_part(coalesce(new.path, old.path), '/', 1);
  id text := substr(coalesce(new.path, old.path), length(split_part(coalesce(new.path, old.path), '/', 1)) + 2);
  maintenant text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  jour date := academie_prive.aujourdhui();
  moi text; d jsonb; v0 jsonb; r jsonb; x jsonb; k text; e jsonb; l jsonb; q text; n int; r0 int; r1 int; dirigeant boolean; change boolean; suivi text[];
begin
  if u is null or c not in ('tresorerie', 'achats', 'factures', 'ecritures', 'compta', 'prestataires', 'prestations', 'rh', 'leaves',
       'leavedecisions', 'avis', 'evaluations', 'edites', 'paie') then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'INSERT' then
    perform 1 from academie.docs z where z.path = new.path for update;
    if found then return new; end if;
  end if;
  v0 := case when tg_op = 'INSERT' then null else old.data end;
  d := case when tg_op = 'DELETE' then null else new.data end;
  moi := academie_prive.mon_cid();

  -- ---------- Trésorerie ----------
  if c = 'tresorerie' then
    if tg_op = 'DELETE' then
      if v0->>'statut' = 'Refusée' or (v0->>'statut' = 'À valider' and (v0->>'saisiPar' is distinct from u or jsonb_array_length(academie_prive.tableau_json(v0->'signatures')) > 0)) then
        perform academie_prive.refuser('Une opération en attente se refuse avec un motif ; seule la personne qui l''a saisie la supprime, avant toute signature.');
      end if;
      return old;
    end if;
    if v0->>'statut' = 'Validée' and d->>'statut' = 'Refusée' then perform academie_prive.refuser('Une opération validée ne se refuse plus : annulez-la par une opération inverse.'); end if;
    if v0->>'statut' = 'Validée' then return new; end if;
    if v0->>'statut' = 'Refusée' then perform academie_prive.refuser('Une opération refusée ne change plus : saisissez-la de nouveau.'); end if;
    if d->>'statut' = 'Refusée' then
      if v0 is null or not academie_prive.est_dirigeant() then perform academie_prive.refuser('Une opération est refusée par la gérante ou la direction.'); end if;
      if btrim(coalesce(d->'refus'->>'motif', '')) = '' then perform academie_prive.refuser('Indiquez le motif du refus.'); end if;
      new.data := v0 || jsonb_build_object('statut', 'Refusée',
        'refus', jsonb_build_object('motif', left(btrim(d->'refus'->>'motif'), 500), 'par', u, 'nom', academie_prive.mon_nom(), 'le', maintenant));
      return new;
    end if;
    new.data := d - 'refus';
    change := v0 is null or not academie_prive.seuls_changent(v0, d, array['statut', 'validePar', 'valideLe', 'saisiPar', 'saisiLe', 'piece', 'pointeLe', 'signatures', 'refus']);
    if change and v0 is not null and (v0->>'saisiPar' is distinct from u or jsonb_array_length(academie_prive.tableau_json(v0->'signatures')) > 0) then
      perform academie_prive.refuser('Seule la personne qui a saisi cette opération la modifie, avant toute signature. Refusez-la avec un motif pour la faire corriger.');
    end if;
    if d->>'sens' <> 'decaissement' or coalesce(d->>'annule', '') <> '' then return new; end if;
    -- Saisie d'un paiement : ni par la personne qui a réceptionné l'achat, ni sans dossier pour un service ou une paie
    q := case when coalesce(d->>'facture', '') = '' then coalesce(d->>'achat', '')
         else coalesce((select f.data->>'achat' from academie.docs f where f.path = 'factures/' || (d->>'facture')), '') end;
    if change and exists (select 1 from academie.docs f where f.path = 'factures/' || (d->>'facture') and f.data->>'type' = 'client' and academie_prive.nombre(f.data->'ht') > 0) then
      perform academie_prive.refuser('Une facture de client s''encaisse : elle ne se paie pas.');
    end if;
    if change and d->>'facture' ~ '^p_' then
      x := academie_prive.personne_payee(d->>'facture');
      if x->>'cid' = moi then perform academie_prive.refuser('La personne payée ne saisit pas son propre paiement.'); end if;
      if x->>'role' in ('Gérante', 'Direction') and academie_prive.est_dirigeant() then
        perform academie_prive.refuser('Le paiement d''une personne qui dirige est saisi par la comptabilité, puis signé par ' || case x->>'role' when 'Gérante' then 'la direction.' else 'la gérante.' end);
      end if;
    end if;
    if change and q <> ''
       and (select a.data->'reception'->>'parUid' from academie.docs a where a.path = 'achats/' || q) = u then
      perform academie_prive.refuser('La personne qui a réceptionné l''achat ne prépare pas son paiement.');
    end if;
    if q = '' and coalesce(d->>'facture', '') = '' then
      if academie_prive.service_requis(d->>'categorie') then
        perform academie_prive.refuser('Un service se paie sur un achat autorisé ou sur le mois validé d''un prestataire : passez par Achats ou Prestataires.');
      end if;
      if not academie_prive.compte_precis(d->>'categorie') then perform academie_prive.refuser('Choisissez une catégorie précise de la liste.'); end if;
      if d->>'categorie' ~ '^(422|40111)' then
        if coalesce(d->>'mois', '') !~ '^\d{4}-(0[1-9]|1[0-2])$' then perform academie_prive.refuser('Indiquez le mois de paie de ce règlement.'); end if;
        perform pg_advisory_xact_lock(hashtext('academie.paie.' || (d->>'mois')));
        if academie_prive.nombre(d->'montant')
           + (select coalesce(sum(case when z.data->>'sens' = 'decaissement' then academie_prive.nombre(z.data->'montant')
                when coalesce(z.data->>'annule', '') <> '' and z.data->>'statut' = 'Validée' then -academie_prive.nombre(z.data->'montant') else 0 end), 0)
              from academie.docs z where z.col = 'tresorerie' and z.path <> new.path and z.data->>'mois' = d->>'mois'
                and left(z.data->>'categorie', 3) = left(d->>'categorie', 3) and z.data->>'statut' is distinct from 'Refusée')
           > (select coalesce(sum(academie_prive.nombre(p.data->'totals'->'net')), 0) from academie.docs p
              where p.col = 'paie' and substr(p.rid, strpos(p.rid, '_') + 1) = d->>'mois' and p.data->>'statut' in ('Validé', 'Produit', 'Envoyé')
                and (p.data->>'kind' = 'bulletin') = (d->>'categorie' ~ '^422')) then
          perform academie_prive.refuser('Ce règlement dépasse les bulletins validés de ce mois : faites d''abord valider la paie.');
        end if;
      end if;
    end if;
    return new;
  end if;

  -- ---------- Factures de services ----------
  if c = 'factures' then
    if tg_op <> 'DELETE' and d->>'type' = 'fournisseur' and academie_prive.nombre(d->'ht') > 0 and id !~ '^p_' and coalesce(d->>'achat', '') = ''
       and (v0 is null or (v0->'type', v0->'ht', v0->'categorie', v0->'achat') is distinct from (d->'type', d->'ht', d->'categorie', d->'achat')) then
      if academie_prive.service_requis(d->>'categorie') then
        perform academie_prive.refuser('La facture d''un service se rattache à un achat autorisé, ou au mois validé d''un prestataire.');
      end if;
      if d->>'categorie' ~ '^(422|40111)' then perform academie_prive.refuser('La paie se verse depuis Trésorerie, avec son mois : elle ne passe pas par une facture.'); end if;
      if not academie_prive.compte_precis(d->>'categorie') then perform academie_prive.refuser('Choisissez une catégorie précise de la liste.'); end if;
    end if;
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  if c = 'ecritures' then
    if tg_op <> 'DELETE' and exists (select 1 from jsonb_array_elements(academie_prive.tableau_json(d->'lignes')) z where z.value->>'compte' like '5%') then
      perform academie_prive.refuser('Une banque, une caisse ou un compte mobile money ne se mouvemente pas à la main : passez par Trésorerie.');
    end if;
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  if c = 'compta' then
    if tg_op = 'DELETE' then return old; end if;
    if coalesce(d->>'clotureAu', '') is distinct from coalesce(v0->>'clotureAu', '') and not academie_prive.est_gerante() then
      perform academie_prive.refuser('La gérante clôt la période, après avoir relu le rapprochement et la balance.');
    end if;
    if (jsonb_typeof(d->'regles'->'doubleDes') not in ('null') and coalesce(academie_prive.entier(d->'regles'->'doubleDes'), -1) < 0)
       or (jsonb_typeof(d->'regles'->'contestation') not in ('null') and coalesce(academie_prive.entier(d->'regles'->'contestation'), -1) not between 0 and 60) then
      perform academie_prive.refuser('Le montant de la double signature et le délai de contestation sont des nombres entiers.');
    end if;
    return new;
  end if;

  -- ---------- Achats ----------
  if c = 'achats' then
    if tg_op = 'DELETE' then return old; end if;
    -- auteurs : toutes les personnes qui ont préparé ou modifié la demande ; aucune ne l'autorise
    x := case when jsonb_typeof(v0->'auteurs') = 'array' then v0->'auteurs' when v0 ? 'saisiPar' then jsonb_build_array(v0->'saisiPar') else '[]' end;
    if v0 is null or (v0->>'statut' = 'Demande' and coalesce(d->>'statut', 'Demande') = 'Demande' and not academie_prive.seuls_changent(v0, d, array['pieces', 'saisiPar', 'saisiLe', 'auteurs'])) then
      if not x ? u then x := x || to_jsonb(u); end if;
      d := d || jsonb_build_object('auteurs', x);
    else
      d := (d - 'auteurs') || case when v0 ? 'auteurs' then jsonb_build_object('auteurs', v0->'auteurs') else '{}' end;
    end if;
    new.data := d;
    if v0 is null then return new; end if;
    if v0->>'statut' = 'Demande' and d->>'statut' in ('Autorisée', 'Refusée') and x ? u then
      perform academie_prive.refuser('Double validation : une personne qui a préparé ou modifié la demande ne l''autorise pas. Celle de la gérante revient à la direction.');
    end if;
    if v0->'pieces' is distinct from d->'pieces' and exists (select 1 from jsonb_each(case when jsonb_typeof(v0->'pieces') = 'object' then v0->'pieces' else '{}' end) p
         where d->'pieces'->p.key is distinct from p.value)
       and exists (select 1 from academie.docs z where z.col = 'tresorerie' and z.data->>'sens' = 'decaissement' and z.data->>'statut' = 'Validée'
         and (z.data->>'achat' = id or z.data->>'facture' in (select f.rid from academie.docs f where f.col = 'factures' and f.data->>'achat' = id))) then
      perform academie_prive.refuser('Cet achat est payé : les pièces classées ne se retirent plus et ne changent plus. Vous pouvez en ajouter.');
    end if;
    if v0->>'statut' = 'Autorisée' and d->>'statut' = 'Commandée' then
      n := coalesce(academie_prive.entier((select z.data->'regles'->'contestation' from academie.docs z where z.path = 'compta/main')), 0);
      if d->'commande'->>'date' > jour::text then perform academie_prive.refuser('La commande porte la date du jour ou une date passée.'); end if;
      -- Une dérogation dispense du délai quand il manque des offres, pas quand elles sont réunies
      r0 := academie_prive.offres_requises(v0);
      if n > 0 and r0 > 0 and (btrim(coalesce(v0->>'derogation', '')) = '' or jsonb_array_length(academie_prive.tableau_json(v0->'offres')) >= r0) then
        if academie_prive.en_date(coalesce(d->'commande'->>'avis', '')) is null or d->'commande'->>'avis' < left(v0->>'autoriseLe', 10) or d->'commande'->>'avis' > jour::text then
          perform academie_prive.refuser('Indiquez la date de l''avis envoyé aux soumissionnaires, après l''autorisation.');
        end if;
        if academie_prive.jours_ouvrables((d->'commande'->>'avis')::date, academie_prive.en_date(coalesce(d->'commande'->>'date', ''))) <= n then
          perform academie_prive.refuser('Le délai de contestation court encore : ' || n || ' jours ouvrables après l''avis aux soumissionnaires.');
        end if;
      end if;
      new.data := jsonb_set(d, '{commande,parUid}', to_jsonb(u));
    elsif v0->>'statut' = 'Commandée' and d->>'statut' = 'Reçue' then
      if u in (coalesce(v0->>'autorisePar', ''), coalesce(v0->'commande'->>'parUid', ''))
         and not (academie_prive.est_gerante() and btrim(coalesce(d->'reception'->>'derogation', '')) <> '') then
        perform academie_prive.refuser('La réception revient à une personne qui n''a ni autorisé l''achat ni passé la commande, sauf dérogation écrite de la gérante.');
      end if;
      if jsonb_typeof(d->'reception') = 'object' then new.data := jsonb_set(d, '{reception,parUid}', to_jsonb(u)); end if;
    end if;
    return new;
  end if;

  -- ---------- Prestataires : honoraires validés par la gérante ----------
  -- accord : montant en vigueur, avec qui l'a validé. Un montant différent attend ; l'ancien reste payé.
  if c = 'prestataires' then
    if tg_op = 'DELETE' then return old; end if;
    suivi := array['accord', 'refusHonoraires', 'proposePar', 'proposeLe'];
    x := jsonb_strip_nulls(jsonb_build_object('accord', v0->'accord', 'refusHonoraires', v0->'refusHonoraires', 'proposePar', v0->'proposePar', 'proposeLe', v0->'proposeLe'));
    if coalesce(v0->>'cid', '') <> '' and v0->>'cid' is distinct from d->>'cid' and not academie_prive.est_gerante() then
      perform academie_prive.refuser('Le compte relié à cette personne est changé par la gérante.');
    end if;
    if v0 is null or d->'montant' is distinct from v0->'montant' then
      x := (x - 'refusHonoraires') || jsonb_build_object('proposePar', u, 'proposeLe', maintenant);
    end if;
    if academie_prive.est_gerante() and btrim(coalesce(d->'refusHonoraires'->>'motif', '')) <> '' and d->'refusHonoraires' is distinct from v0->'refusHonoraires' then
      x := x || jsonb_build_object('refusHonoraires', jsonb_build_object('motif', left(btrim(d->'refusHonoraires'->>'motif'), 500), 'montant', v0->'montant', 'par', u, 'le', maintenant));
      d := d || jsonb_build_object('montant', coalesce(v0->'accord'->'montant', v0->'montant'));
    elsif academie_prive.est_gerante() and d->'accord' is distinct from v0->'accord' and d->'accord'->'montant' = d->'montant' then
      x := (x - 'refusHonoraires') || jsonb_build_object('accord', jsonb_build_object('montant', d->'montant', 'par', u, 'le', maintenant));
    end if;
    new.data := (d - suivi) || x;
    return new;
  end if;
  if c = 'prestations' then
    if tg_op = 'INSERT' then
      select z.data into x from academie.docs z where z.path = 'prestataires/' || (d->>'prestataire');
      if x is not null and academie_prive.entier(x->'accord'->'montant') is null then
        perform academie_prive.refuser('Les honoraires de ce prestataire attendent la validation de la gérante.');
      end if;
    end if;
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  -- ---------- Contrats ----------
  if c = 'rh' then
    dirigeant := academie_prive.est_dirigeant() and (id is distinct from moi or (academie_prive.est_gerante() and not academie_prive.autre_dirigeant(u)));
    if tg_op = 'DELETE' then
      if not dirigeant and coalesce(nullif(v0->>'type', ''), nullif(v0->>'remuneration', ''), nullif(v0->>'decision', ''), '') <> '' then perform academie_prive.refuser('Un contrat ne se supprime pas sans la gérante ou la direction.'); end if;
      return old;
    end if;
    -- La fiche en vigueur : après la prise d'effet d'un renouvellement, l'interface enregistre la nouvelle période.
    x := coalesce(v0, '{}'::jsonb);
    if academie_prive.tableau_json(d->'historique') is distinct from academie_prive.tableau_json(x->'historique') then x := academie_prive.contrat_au(x, jour); end if;
    if not dirigeant then
      foreach k in array array['remuneration', 'decision', 'renewForme', 'renewMois', 'renewedTo', 'renewType', 'debutPeriode'] loop
        if coalesce(d->>k, '') is distinct from coalesce(x->>k, '') then
          perform academie_prive.refuser(case when id = moi then 'Votre contrat est modifié par une autre personne : la gérante ou la direction.'
            when k = 'remuneration' then 'La rémunération est fixée par la gérante ou la direction.' else 'La suite d''un contrat est décidée par la gérante ou la direction.' end);
        end if;
      end loop;
      if academie_prive.tableau_json(d->'historique') is distinct from academie_prive.tableau_json(x->'historique') then
        perform academie_prive.refuser('Les périodes passées d''un contrat ne changent pas.');
      end if;
      if (select jsonb_agg(jsonb_build_array(z.value->>'lib', academie_prive.nombre(z.value->'montant'))) from jsonb_array_elements(academie_prive.tableau_json(d->'livrables')) z)
         is distinct from (select jsonb_agg(jsonb_build_array(z.value->>'lib', academie_prive.nombre(z.value->'montant'))) from jsonb_array_elements(academie_prive.tableau_json(x->'livrables')) z) then
        perform academie_prive.refuser('Les livrables payables et leurs montants sont fixés par la gérante ou la direction.');
      end if;
      foreach k in array array['type', 'start', 'end', 'periode', 'modePaie'] loop
        if coalesce(d->>k, '') is distinct from coalesce(x->>k, '') and (coalesce(x->>k, '') <> '' or id = moi) then
          perform academie_prive.refuser('Le type, les dates et le mode de paie d''un contrat enregistré sont modifiés par la gérante ou la direction.');
        end if;
      end loop;
    end if;
    -- Auteur et date de la décision : donnés par la base
    new.data := d - array['decidePar', 'decideRole', 'decideLe'];
    if coalesce(d->>'decision', '') in ('Renouveler', 'Ne pas renouveler') then
      if (d->'decision', d->'renewForme', d->'renewedTo', d->'renewType') is not distinct from (x->'decision', x->'renewForme', x->'renewedTo', x->'renewType') then
        new.data := new.data || jsonb_strip_nulls(jsonb_build_object('decidePar', x->'decidePar', 'decideRole', x->'decideRole', 'decideLe', x->'decideLe'));
      else
        new.data := new.data || jsonb_build_object('decidePar', academie_prive.mon_nom(), 'decideRole', academie_prive.role(), 'decideLe', jour::text);
      end if;
    end if;
    return new;
  end if;

  -- ---------- Congés ----------
  if c = 'leaves' then
    if tg_op <> 'INSERT' and exists (select 1 from academie.docs z where z.path = 'leavedecisions/' || id and coalesce(z.data->>'status', '') <> '')
       and (tg_op = 'DELETE' or d is distinct from v0) then
      perform academie_prive.refuser('Cette demande de congé a déjà reçu une décision : elle ne change plus. Déposez une nouvelle demande.');
    end if;
    if tg_op = 'DELETE' then return old; end if;
    -- Date du dépôt donnée par la base : le relais de la gérante en dépend
    new.data := d || jsonb_build_object('createdAt', coalesce(v0->>'createdAt', maintenant));
    return new;
  end if;
  if c in ('leavedecisions', 'avis') then
    if tg_op = 'DELETE' then perform academie_prive.refuser('Une décision de congé ne s''efface pas.'); end if;
    -- decisions : { demande: décision }, avant et après
    e := case when c = 'avis' then coalesce(v0->'decisions', '{}') when v0 is null then '{}' else jsonb_build_object(id, v0) end;
    l := case when c = 'avis' then coalesce(d->'decisions', '{}') else jsonb_build_object(id, d) end;
    if exists (select 1 from jsonb_object_keys(e) z(cle) where not l ? z.cle or jsonb_typeof(l->z.cle) <> 'object') then
      perform academie_prive.refuser('Une décision de congé ne s''efface pas.');
    end if;
    q := case when c = 'avis' then academie_prive.cid_de_uid(id) else academie_prive.cid_du_conge(id) end;
    for k in select z.cle from jsonb_object_keys(l) z(cle) where l->z.cle is distinct from e->z.cle loop
      if coalesce(l->k->>'status', '') not in ('Approuvée', 'Refusée') then perform academie_prive.refuser('Une demande de congé est approuvée ou refusée.'); end if;
      if e ? k and coalesce(e->k->>'parUid' <> u, e->k->>'par' is distinct from academie_prive.mon_nom()) then
        perform academie_prive.refuser('Une autre personne a déjà décidé de cette demande.');
      end if;
      -- Relais : la gérante décide à la place d'un manager qui a un accès, après le délai, si rien n'est décidé
      if academie_prive.est_gerante() and q is distinct from moi and not academie_prive.est_manager_de(q) and academie_prive.a_un_manager_actif(q) then
        n := coalesce(academie_prive.entier((select z.data->'rh'->'relaisConge' from academie.docs z where z.path = 'settings/main')), 3);
        x := case when c = 'avis' then (select z.data->'leaves'->k from academie.docs z where z.path = 'perso/' || id)
             else (select z.data from academie.docs z where z.path = 'leaves/' || id) end;
        if not e ? k and academie_prive.jours_ouvrables(coalesce(academie_prive.en_date(left(x->>'createdAt', 10)), jour), jour) <= n then
          perform academie_prive.refuser('Le manager direct décide d''abord : la gérante prend le relais après ' || n || ' jours ouvrables sans réponse.');
        end if;
      end if;
      x := (l->k) || jsonb_build_object('par', academie_prive.mon_nom(), 'parUid', u, 'role', academie_prive.role(), 'date', jour::text, 'cid', coalesce(q, ''));
      if c = 'avis' then new.data := jsonb_set(new.data, array['decisions', k], x); else new.data := x; end if;
    end loop;
    return new;
  end if;

  -- ---------- Évaluations ----------
  if c = 'evaluations' then
    if tg_op = 'DELETE' then
      if academie_prive.rang_evaluation(v0->>'statut') >= 3 or (v0->>'cid' = moi and not academie_prive.est_gerante()) then
        perform academie_prive.refuser('Une évaluation ne se supprime plus après le 1x1, et personne ne supprime la sienne.');
      end if;
      return old;
    end if;
    r1 := academie_prive.rang_evaluation(d->>'statut');
    if tg_op = 'INSERT' then
      if r1 <> 1 then perform academie_prive.refuser('Une fiche d''évaluation commence à la première étape.'); end if;
      new.data := d - array['signe', 'verso', 'comite'];
      return new;
    end if;
    r0 := academie_prive.rang_evaluation(v0->>'statut');
    if r1 > r0 + 1 then perform academie_prive.refuser('Les étapes de l''évaluation se suivent : fiche remise, 1x1, comité, clôture.'); end if;
    if r0 < 5 and r1 >= 3 and (select count(*) from jsonb_each(case when jsonb_typeof(d->'verso'->'notes') = 'object' then d->'verso'->'notes' else '{}' end) t
         where academie_prive.nombre(t.value->'n') between 1 and 4) < 4 then
      perform academie_prive.refuser('Le 1x1 se confirme avec les quatre notes convenues.');
    end if;
    if r0 < 5 and r1 >= 4 and btrim(coalesce(d->'comite'->>'decision', '')) = '' then perform academie_prive.refuser('Choisissez la décision du comité.'); end if;
    if r1 = 5 and r0 < 5 then
      if not academie_prive.est_gerante() and not (academie_prive.est_dirigeant() and exists (select 1 from academie.docs a
           where a.col = 'acces' and a.data->>'cid' = v0->>'cid' and a.data->>'role' = 'Gérante')) then
        perform academie_prive.refuser('La gérante clôt et signe l''évaluation ; la direction, pour celle de la gérante.');
      end if;
      new.data := d || jsonb_build_object('signe', coalesce(v0->'signe', '{}') || jsonb_build_object(
        case when academie_prive.est_gerante() then 'gerante' else 'direction' end, jour::text));
    elsif coalesce(d->'signe', '{}') is distinct from coalesce(v0->'signe', '{}') then
      new.data := (d - 'signe') || case when v0 ? 'signe' then jsonb_build_object('signe', v0->'signe') else '{}' end;
    end if;
    return new;
  end if;

  -- ---------- Documents : la personne déléguée ----------
  if c = 'edites' then
    if tg_op = 'UPDATE' and d->>'statut' = 'valide' and v0->>'statut' = 'attente' and not academie_prive.est_gerante()
       and (v0->'prepare'->>'uid' = u or (coalesce(v0->>'cid', '') <> '' and v0->>'cid' = moi)) then
      perform academie_prive.refuser('Par délégation, vous ne validez ni un document que vous avez préparé, ni un document qui vous concerne : il revient à la gérante.');
    end if;
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  -- Paie : seul un brouillon se supprime
  if tg_op = 'DELETE' then
    if coalesce(nullif(v0->>'statut', ''), 'Brouillon') <> 'Brouillon' then perform academie_prive.refuser('Un bulletin validé ne se supprime pas : repassez-le d''abord en brouillon.'); end if;
    return old;
  end if;
  if coalesce(nullif(d->>'mois', ''), substr(id, strpos(id, '_') + 1)) <> substr(id, strpos(id, '_') + 1) or coalesce(nullif(d->>'cid', ''), split_part(id, '_', 1)) <> split_part(id, '_', 1) then
    perform academie_prive.refuser('Un bulletin garde la personne et le mois de sa référence.');
  end if;
  return new;
end $$;

-- ---------- Historique des décisions ----------
create or replace function academie_prive.noter_decision(p_type text, p_objet text, p_cid text, p_detail text)
returns void language plpgsql security definer set search_path = '' as $$
declare u text := (select auth.uid())::text; cle text := 'b' || replace(gen_random_uuid()::text, '-', ''); x jsonb;
begin
  x := jsonb_build_object(cle, jsonb_build_object('type', p_type, 'objet', left(coalesce(p_objet, ''), 200), 'cid', coalesce(p_cid, ''),
    'detail', left(coalesce(p_detail, ''), 300)));
  insert into academie.docs as z (path, data) values ('validations/' || u, jsonb_build_object('uid', u, 'e', x))
    on conflict (path) do update set data = z.data || jsonb_build_object('e', coalesce(z.data->'e', '{}') || x);
end $$;

-- Une ligne par décision prise, écrite avec elle : un refus de la base efface aussi la ligne. Aucun montant.
create or replace function academie_prive.historique_decisions()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  c text := split_part(coalesce(new.path, old.path), '/', 1);
  id text := substr(coalesce(new.path, old.path), length(split_part(coalesce(new.path, old.path), '/', 1)) + 2);
  d jsonb := case when tg_op = 'DELETE' then null else new.data end;
  v0 jsonb := case when tg_op = 'INSERT' then null else old.data end;
  s0 text := v0->>'statut'; s1 text := d->>'statut'; k text; q text; x jsonb; n int;
begin
  if (select auth.uid()) is null or d is not distinct from v0 then return null; end if;
  if c = 'tresorerie' then
    q := case when coalesce(coalesce(d, v0)->>'annule', '') <> '' then 'Annulation' when coalesce(d, v0)->>'sens' = 'virement' then 'Virement interne' else 'Paiement' end
      || ' du ' || to_char(academie_prive.en_date(coalesce(d, v0)->>'date'), 'DD/MM/YYYY');
    n := jsonb_array_length(academie_prive.tableau_json(d->'signatures'));
    if tg_op = 'DELETE' then perform academie_prive.noter_decision('paiement', q, '', 'Supprimé avant validation par la personne qui l''a saisi');
    elsif s1 = 'Refusée' then perform academie_prive.noter_decision('paiement', q, '', 'Refusé · ' || (d->'refus'->>'motif'));
    elsif n > jsonb_array_length(academie_prive.tableau_json(v0->'signatures')) then
      perform academie_prive.noter_decision('paiement', q, '', case when s1 = 'Validée' then 'Validé' else 'Signé, une autre signature est attendue' end);
    end if;
  elsif c = 'achats' and tg_op = 'UPDATE' and s1 is distinct from s0 then
    perform academie_prive.noter_decision('achat', (d->>'numero') || ' · ' || coalesce(d->>'objet', ''), '',
      case s1 when 'Demande' then 'Remis à l''état de demande' when 'Refusée' then 'Refusé · ' || coalesce(d->>'motifRefus', '')
        when 'Autorisée' then 'Autorisé' || case when btrim(coalesce(d->>'derogation', '')) <> '' then ', avec dérogation' else '' end
        when 'Reçue' then 'Reçu' || case when btrim(coalesce(d->'reception'->>'derogation', '')) <> '' then ', avec dérogation' else '' end else 'Commandé' end);
  elsif c = 'prestations' and tg_op = 'UPDATE' and s1 is distinct from s0 and (s1 = 'Validé' or d->'renvoi' is distinct from v0->'renvoi') then
    perform academie_prive.noter_decision('prestataire', (d->>'nom') || ' · ' || (d->>'mois'), '', case when s1 = 'Validé' then 'Rapport validé' else 'Rapport renvoyé · ' || coalesce(d->'renvoi'->>'motif', '') end);
  elsif c = 'prestataires' and tg_op <> 'DELETE' and d->'accord' is distinct from v0->'accord' then
    perform academie_prive.noter_decision('prestataire', d->>'nom', '', 'Honoraires validés');
  elsif c = 'prestataires' and tg_op = 'UPDATE' and d->'refusHonoraires' is distinct from v0->'refusHonoraires' and d ? 'refusHonoraires' then
    perform academie_prive.noter_decision('prestataire', d->>'nom', '', 'Honoraires refusés · ' || (d->'refusHonoraires'->>'motif'));
  elsif c = 'paie' and tg_op <> 'DELETE' and coalesce(s1, '') = 'Validé' and coalesce(s0, 'Brouillon') in ('', 'Brouillon', 'Validé') and d->>'valideLe' is distinct from v0->>'valideLe' then
    perform academie_prive.noter_decision('paie', 'Paie de ' || coalesce(d->>'mois', substr(id, strpos(id, '_') + 1)), coalesce(nullif(d->>'cid', ''), split_part(id, '_', 1)), 'Montants validés');
  elsif c = 'edites' and tg_op = 'UPDATE' and s1 is distinct from s0 and s1 in ('valide', 'renvoye') then
    perform academie_prive.noter_decision('document', d->>'ref', d->>'cid', case when s1 = 'valide'
      then 'Validé' || case when d->'validation'->>'delegation' = 'true' then ' par délégation' else '' end else 'Renvoyé · ' || coalesce(d->'renvoi'->>'motif', '') end);
  elsif c = 'evaluations' and tg_op = 'UPDATE' and academie_prive.rang_evaluation(s1) > greatest(academie_prive.rang_evaluation(s0), 2) then
    perform academie_prive.noter_decision('evaluation', 'Cycle ' || coalesce(d->>'cycle', ''), d->>'cid',
      s1 || case when academie_prive.rang_evaluation(s1) >= 4 then ' · ' || coalesce(d->'comite'->>'decision', '') else '' end);
  elsif c = 'rh' and tg_op <> 'DELETE' and coalesce(d->'historique', '[]') is not distinct from coalesce(v0->'historique', '[]') then
    if (d->>'decision', d->>'renewForme', d->>'renewedTo') is distinct from (v0->>'decision', v0->>'renewForme', v0->>'renewedTo')
       and (d->>'decision' in ('Renouveler', 'Ne pas renouveler') or v0->>'decision' in ('Renouveler', 'Ne pas renouveler')) then
      perform academie_prive.noter_decision(case when 'Renouveler' in (d->>'decision', v0->>'decision') and d->>'decision' is distinct from 'Ne pas renouveler' then 'renouvellement' else 'fin' end,
        'Contrat échu le ' || to_char(academie_prive.en_date(coalesce(d->>'end', '')), 'DD/MM/YYYY'), id, case d->>'decision'
          when 'Renouveler' then case when d->>'renewForme' = 'CDI' then 'Passage en CDI' else
            case when d->>'renewForme' = 'Prestation' then 'Contrat de prestation de services' else 'CDD' end || coalesce(' jusqu''au ' || to_char(academie_prive.en_date(d->>'renewedTo'), 'DD/MM/YYYY'), '') end
          when 'Ne pas renouveler' then 'Non renouvelé' else 'Décision annulée' end);
    end if;
    if academie_prive.nombre(d->'remuneration') <> academie_prive.nombre(v0->'remuneration') then perform academie_prive.noter_decision('contrat', 'Rémunération', id, 'Modifiée'); end if;
  elsif c in ('leavedecisions', 'avis') and tg_op <> 'DELETE' then
    for k, x in select key, value from jsonb_each(case when c = 'avis' then d->'decisions' else jsonb_build_object(id, d) end) loop
      if x is distinct from (case when c = 'avis' then v0->'decisions'->k else v0 end) then
        select l.v->>'type' || ' du ' || to_char(academie_prive.en_date(l.v->>'from'), 'DD/MM/YYYY') || ' au ' || to_char(academie_prive.en_date(l.v->>'to'), 'DD/MM/YYYY') into q
          from (select case when c = 'avis' then (select z.data->'leaves'->k from academie.docs z where z.path = 'perso/' || id)
                       else (select z.data from academie.docs z where z.path = 'leaves/' || id) end v) l;
        perform academie_prive.noter_decision('conge', q, x->>'cid', (x->>'status') || case when btrim(coalesce(x->>'comment', '')) <> '' then ' · ' || (x->>'comment') else '' end);
      end if;
    end loop;
  elsif c = 'compta' then
    if coalesce(d->>'clotureAu', '') is distinct from coalesce(v0->>'clotureAu', '') then
      perform academie_prive.noter_decision('reglage', 'Clôture comptable', '', case when coalesce(d->>'clotureAu', '') < coalesce(v0->>'clotureAu', '') then 'Période rouverte' else 'Période close au ' || to_char(academie_prive.en_date(d->>'clotureAu'), 'DD/MM/YYYY') end);
    end if;
    if coalesce(d->'regles', '{}') - 'propositions' is distinct from coalesce(v0->'regles', '{}') - 'propositions' then
      perform academie_prive.noter_decision('reglage', case when (coalesce(d->'regles', '{}') - array['propositions', 'bailleurs']) is distinct from (coalesce(v0->'regles', '{}') - array['propositions', 'bailleurs'])
        then 'Règles d''achat et de paiement' else 'Règles d''un bailleur' end, '', 'Modifiées');
    end if;
  end if;
  return null;
end $$;

-- ---------- Conditions modifiées dans les contrôles déjà en service ----------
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
declare k regprocedure := 'academie_prive.controler_compta()'; b regprocedure := 'academie_prive.controler_bailleurs()'; p regprocedure := 'academie_prive.controler_prestations()';
  m regprocedure := 'academie_prive.controler_metier()';
begin
  -- Trésorerie : virements et annulations attendent aussi ; signatures
  perform academie_prive.remplacer_code(k, $a$s1 := case when d->>'statut' = 'Validée' or d->>'sens' <> 'decaissement' then$a$,
    $a$s1 := case when d->>'statut' = 'Validée' or (d->>'sens' = 'encaissement' and coalesce(d->>'annule', '') = '') then$a$);
  perform academie_prive.remplacer_code(k, $a$array['statut', 'validePar', 'valideLe', 'saisiPar', 'saisiLe', 'piece', 'pointeLe']);$a$,
    $a$array['statut', 'validePar', 'valideLe', 'saisiPar', 'saisiLe', 'piece', 'pointeLe', 'signatures', 'refus']);
    x := jsonb_build_object('statut', s1, 'signatures', case when change then '[]'::jsonb else academie_prive.tableau_json(v0->'signatures') end);$a$);
  perform academie_prive.remplacer_code(k, $a$if s1 = 'Validée' and d->>'sens' = 'decaissement' and not academie_prive.est_gerante() then
      if not academie_prive.est_dirigeant() then perform academie_prive.refuser('Un décaissement est validé par la gérante ou la direction.'); end if;
      if change then perform academie_prive.refuser('Enregistrez d''abord le décaissement : une autre personne le valide ensuite.'); end if;
      if v0->>'saisiPar' is not distinct from u then
        perform academie_prive.refuser('Double validation : une autre personne que celle qui a saisi doit valider (ou la gérante).');
      end if;
    end if;$a$, $a$if s1 = 'Validée' and (d->>'sens' <> 'encaissement' or coalesce(d->>'annule', '') <> '') then
      if change then perform academie_prive.refuser('Enregistrez d''abord l''opération : une autre personne la valide ensuite.'); end if;
      x := academie_prive.signer_operation(v0, academie_prive.entier(r->'doubleDes'));
      s1 := x->>'statut';
    end if;$a$);
  perform academie_prive.remplacer_code(k, $a$new.data := (d - array['validePar', 'valideLe']) || jsonb_build_object('statut', s1,$a$,
    $a$new.data := (d - array['validePar', 'valideLe', 'refus']) || jsonb_build_object('statut', s1, 'signatures', x->'signatures',$a$);
  perform academie_prive.remplacer_code(k, $a$if v0->>'statut' = 'Validée' then
      if not academie_prive.seuls_changent(v0, d, array['pointeLe', 'piece']) then$a$, $a$if d->>'statut' = 'Refusée' then return new; end if;   -- motif et auteur : controler_circuits
    if v0->>'statut' = 'Validée' then
      if not academie_prive.seuls_changent(v0, d, array['pointeLe', 'piece']) then$a$);
  perform academie_prive.remplacer_code(k, $a$and e.data->>'annule' = d->>'annule' and e.path <> new.path$a$,
    $a$and e.data->>'annule' = d->>'annule' and e.data->>'statut' is distinct from 'Refusée' and e.path <> new.path$a$);
  perform academie_prive.remplacer_code(k, $a$and e.data->>'statut' is distinct from 'Validée' and e.data->>'date' <= clot::text$a$,
    $a$and coalesce(e.data->>'statut', '') not in ('Validée', 'Refusée') and e.data->>'date' <= clot::text$a$);
  perform academie_prive.remplacer_code(k, $a$'Des décaissements de cette période attendent encore une validation.'$a$, $a$'Des opérations de cette période attendent encore une validation.'$a$);
  perform academie_prive.remplacer_code(k, $a$e.col = 'tresorerie' and e.data->>'facture' = id)$a$,
    $a$e.col = 'tresorerie' and e.data->>'facture' = id and e.data->>'statut' is distinct from 'Refusée')$a$);
  perform academie_prive.remplacer_code(k, $a$e.col in ('tresorerie', 'factures') and e.data->>'achat' = id)$a$,
    $a$e.col in ('tresorerie', 'factures') and e.data->>'achat' = id and e.data->>'statut' is distinct from 'Refusée')$a$);
  -- Achats : personne n'autorise sa propre demande ; celle de la gérante revient à la direction, dérogation comprise
  perform academie_prive.remplacer_code(k, $a$if not (academie_prive.est_gerante() or (num = 'direction' and$a$,
    $a$if not (academie_prive.est_gerante() or (academie_prive.demande_gerante(v0) and academie_prive.est_dirigeant()) or (num = 'direction' and$a$);
  perform academie_prive.remplacer_code(k, $a$if v0->>'saisiPar' is not distinct from u and not academie_prive.est_gerante() then
        perform academie_prive.refuser('Double validation : une autre personne que celle qui a préparé la demande doit l''autoriser (ou la gérante).');$a$,
    $a$if v0->>'saisiPar' is not distinct from u then
        perform academie_prive.refuser('Double validation : une autre personne que celle qui a préparé la demande doit l''autoriser. Celle de la gérante revient à la direction.');$a$);
  perform academie_prive.remplacer_code(k, $a$and not (academie_prive.est_gerante() and btrim(coalesce(d->>'derogation', '')) <> '')$a$,
    $a$and not ((academie_prive.est_gerante() or academie_prive.demande_gerante(v0)) and btrim(coalesce(d->>'derogation', '')) <> '')$a$);
  perform academie_prive.remplacer_code(b, $a$and not (academie_prive.est_gerante() and btrim(coalesce(d->>'derogation', '')) <> '')$a$,
    $a$and not ((academie_prive.est_gerante() or academie_prive.demande_gerante(v0)) and btrim(coalesce(d->>'derogation', '')) <> '')$a$);
  perform academie_prive.remplacer_code(k, $a$'motifRefus']) || jsonb_build_object('saisiPar', u, 'saisiLe', maintenant);$a$, $a$'motifRefus']);$a$);   -- la demande garde ses auteurs
  -- Un refus passe toujours
  perform academie_prive.remplacer_code(b, $a$or v0->>'statut' = 'Validée' then return new; end if;$a$, $a$or v0->>'statut' = 'Validée' or d->>'statut' = 'Refusée' then return new; end if;$a$);
  perform academie_prive.remplacer_code(p, $a$or v0->>'statut' = 'Validée' then return new; end if;$a$, $a$or v0->>'statut' = 'Validée' or d->>'statut' = 'Refusée' then return new; end if;$a$);
  -- Prestataires : le mois reprend les honoraires validés
  perform academie_prive.remplacer_code(p, $a$'forfait', p->'montant', 'montant', p->'montant',$a$, $a$'forfait', p->'accord'->'montant', 'montant', p->'accord'->'montant',$a$);
  -- Historique : l'interface n'y ajoute que le suivi des formations
  perform academie_prive.remplacer_code(m, $a$if c = 'validations' then
          e := e ||$a$, $a$if c = 'validations' then
          if pg_trigger_depth() < 2 and e->>'type' is distinct from 'formation' then perform academie_prive.refuser('L''historique des décisions est tenu par la base.'); end if;
          e := e ||$a$);
end $patch$;
drop function academie_prive.remplacer_code(regprocedure, text, text);

drop trigger if exists academie_circuits on academie.docs;
create trigger academie_circuits before insert or update or delete on academie.docs
  for each row execute function academie_prive.controler_circuits();
drop trigger if exists academie_historique on academie.docs;
create trigger academie_historique after insert or update or delete on academie.docs
  for each row execute function academie_prive.historique_decisions();

revoke execute on function academie_prive.controler_circuits(), academie_prive.historique_decisions(), academie_prive.noter_decision(text, text, text, text),
  academie_prive.signer_operation(jsonb, numeric), academie_prive.role_de(text), academie_prive.autre_dirigeant(text), academie_prive.jours_ouvrables(date, date),
  academie_prive.service_requis(text), academie_prive.compte_precis(text), academie_prive.personne_payee(text), academie_prive.demande_gerante(jsonb), academie_prive.offres_requises(jsonb), academie_prive.contrat_au(jsonb, date) from public, anon, authenticated;
