-- Preuves et allègements : moins d'étapes sur les petites dépenses, plus de preuves sur les achats à plusieurs offres.
-- S'ajoute à la migration du 27 décembre 2026. Rien n'est réécrit dans les données.
--   menues dépenses   regles.menues : jusqu'à ce montant, un reçu et une signature suffisent (champ menue d'une opération).
--                     Vide : règle inactive. Sur le projet d'un bailleur, sa fiche doit aussi porter un montant.
--   achats            procès-verbal de comparaison signé avant la commande quand il y a plusieurs offres ; lien avec le
--                     fournisseur déclaré (lien : la personne liée, ou « cabinet » ; lienDetail) : elle ne décide pas et
--                     le bailleur est informé ; contestations reçues et réponses (contestations). Une avance suit les mêmes règles.
--   prestataires      un même mois d'honoraires ne passe pas à la fois par la paie et par Prestataires
--   rapprochement     gardé comme document édité (« État de rapprochement »), solde pointé recalculé par la base ; un compte
--                     rattaché à un projet se rapproche avant la clôture
--   budgets           compta/main budgets : lignes du budget par projet ; une opération porte sa ligne
--   équipe            personne ne se désigne manager, sauf la gérante
--   délais            contestation et relais des congés : du lundi au vendredi. Le décompte des congés ne change pas.
-- Voir docs/DROITS.md. Retour arrière : supabase/retour_arriere/20261228_preuves_et_allegements.sql.

-- ---------- Outils ----------
-- Jours travaillés (du lundi au vendredi) écoulés après la date a, jusqu'à la date b comprise.
create or replace function academie_prive.jours_ouvrables(a date, b date)
returns int language sql immutable set search_path = '' as $$
  select count(*)::int from generate_series(a + 1, b, interval '1 day') j where extract(isodow from j) < 6
$$;

-- Lien déclaré entre la gérante et le fournisseur.
create or replace function academie_prive.lien_gerante(d jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(d->>'lien', '') <> '' and exists (select 1 from academie.docs a where a.col = 'acces' and a.data->>'cid' = d->>'lien'
    and a.data->>'role' = 'Gérante' and coalesce((a.data->>'actif')::boolean, true))
$$;

-- La décision revient-elle à la direction ? Demande préparée ou modifiée par la gérante, ou lien entre elle et le fournisseur.
create or replace function academie_prive.demande_gerante(d jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
  select academie_prive.role_de(d->>'saisiPar') is not distinct from 'Gérante' or academie_prive.lien_gerante(d) or exists (
    select 1 from jsonb_array_elements_text(academie_prive.tableau_json(d->'auteurs')) x(uid) where academie_prive.role_de(x.uid) = 'Gérante')
$$;

-- Nom sans espaces en trop, insécables comprises.
create or replace function academie_prive.nom_net(t text)
returns text language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(coalesce(t, ''), E'[\\s\u00a0\u202f\u2007]+', ' ', 'g'))
$$;

-- Montant des menues dépenses sur un projet : le plus bas entre celui du cabinet et ceux des bailleurs du projet.
-- null : non admises (rien de fixé par la gérante, ou un bailleur suspendu ou sans montant). Même règle que plafondMenues().
create or replace function academie_prive.menues_max(p_projet text)
returns numeric language sql stable security definer set search_path = '' as $$
  with c as (select academie_prive.entier(e.data->'regles'->'menues') m, academie_prive.tableau_json(e.data->'regles'->'bailleurs') l
      from academie.docs e where e.path = 'compta/main'),
    b as (select case when b.value->>'suspendu' = 'true' then 0 else coalesce(academie_prive.entier(b.value->'menues'), 0) end m
      from c, jsonb_array_elements(c.l) b where academie_prive.nom_net(p_projet) <> '' and exists (
        select 1 from regexp_split_to_table(coalesce(b.value->>'programme', ''), '[,;]') p
          where lower(academie_prive.nom_net(p)) = lower(academie_prive.nom_net(p_projet))))
  select case when c.m is null then null else nullif(least(c.m, coalesce((select min(b.m) from b), c.m)), 0) end from c
$$;

-- Une commission compare-t-elle les offres de cet achat ? Même règle que commissionRequise() (circuits.js).
create or replace function academie_prive.commission_requise(d jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
  select academie_prive.offres_requises(d) > 1 and jsonb_array_length(academie_prive.tableau_json(d->'offres')) > 1
$$;

-- Solde des opérations pointées d'un compte de trésorerie à une date.
create or replace function academie_prive.solde_pointe(p_compte jsonb, p_au text)
returns numeric language sql stable security definer set search_path = '' as $$
  select academie_prive.nombre(p_compte->'solde') + coalesce(sum(case when o.data->>'sens' = 'encaissement' or o.arrivee then 1 else -1 end
      * academie_prive.nombre(o.data->'montant')), 0)
  from (select z.data, z.data->>'sens' = 'virement' and z.data->>'vers' = p_compte->>'id' arrivee from academie.docs z where z.col = 'tresorerie') o
  where o.data->>'statut' = 'Validée' and (o.arrivee or o.data->>'compte' = p_compte->>'id')
    and o.data->>'date' between p_compte->>'du' and p_au
    -- Date du relevé où l'opération a été vue ; un virement se pointe une fois sur chaque compte
    and coalesce(o.data->>(case when o.arrivee then 'pointeVersLe' else 'pointeLe' end), '') between '1' and p_au
$$;

-- Même personne ? Un prestataire relié à ce compte, ou qui porte le même nom.
create or replace function academie_prive.meme_personne(p jsonb, p_cid text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(p->>'cid' = p_cid, false) or exists (select 1 from academie.docs t where t.path = 'team/' || p_cid
    and lower(academie_prive.nom_net(t.data->>'nom')) = lower(academie_prive.nom_net(p->>'nom')))
$$;
-- Honoraires de cette personne déjà validés dans la paie de ce mois.
create or replace function academie_prive.honoraires_en_paie(p jsonb, p_mois text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from academie.docs z where z.col = 'paie' and substr(z.rid, strpos(z.rid, '_') + 1) = p_mois
    and z.data->>'kind' is distinct from 'bulletin' and z.data->>'statut' in ('Validé', 'Produit', 'Envoyé')
    and academie_prive.meme_personne(p, split_part(z.rid, '_', 1)))
$$;

-- ---------- Contrôles (premier déclencheur : son nom vient avant ceux des bailleurs, des circuits et de la comptabilité) ----------
create or replace function academie_prive.controler_appuis()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  u text := (select auth.uid())::text;
  c text := split_part(new.path, '/', 1);
  id text := substr(new.path, length(split_part(new.path, '/', 1)) + 2);
  maintenant text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  jour text := academie_prive.aujourdhui()::text;
  d jsonb := new.data; v0 jsonb; r jsonb; b jsonb; x jsonb; e jsonb; L jsonb; m numeric; s numeric; t numeric; i int; q text;
begin
  if u is null or c not in ('tresorerie', 'achats', 'compta', 'pieces', 'prestataires', 'prestations', 'paie', 'team') then return new; end if;
  if tg_op = 'INSERT' then
    perform 1 from academie.docs z where z.path = new.path for update;
    if found then return new; end if;
  else
    v0 := old.data;
  end if;

  if c in ('tresorerie', 'achats') and d ? 'projet' then d := d || jsonb_build_object('projet', academie_prive.nom_net(d->>'projet')); new.data := d; end if;

  -- ---------- Menues dépenses ----------
  if c = 'tresorerie' then
    if v0->>'statut' = 'Validée' or d->>'statut' = 'Refusée' then return new; end if;
    if d->>'sens' = 'decaissement' and coalesce(d->>'annule', '') = '' then
      select z.value->>'projet' into q from academie.docs k, jsonb_array_elements(academie_prive.tableau_json(k.data->'comptes')) z
        where k.path = 'compta/main' and z.value->>'id' = d->>'compte';
      if concat(d->>'facture', d->>'achat') = '' then
        -- Payé depuis le compte d'un projet : la dépense est de ce projet
        if academie_prive.nom_net(q) <> '' and coalesce(d->>'projet', '') = '' then d := d || jsonb_build_object('projet', academie_prive.nom_net(q)); new.data := d; end if;
      else
        -- Une avance suit les mêmes règles que la commande
        select z.data into x from academie.docs z where z.path = 'achats/' || coalesce(nullif(d->>'achat', ''),
          (select f.data->>'achat' from academie.docs f where f.path = 'factures/' || (d->>'facture')));
        if x->>'statut' = 'Autorisée' and (coalesce(x->>'lien', '') <> '' or academie_prive.commission_requise(x)
           or exists (select 1 from jsonb_array_elements(academie_prive.tableau_json(x->'contestations')) z where not z.value ? 'reponse')) then
          perform academie_prive.refuser('Une avance se paie après la commande quand l''achat a plusieurs offres, un lien déclaré ou une contestation sans réponse.');
        end if;
      end if;
    end if;
    if d->>'menue' is distinct from 'true' then new.data := d - 'menue'; return new; end if;
    if d->>'sens' is distinct from 'decaissement' or concat(d->>'facture', d->>'achat', d->>'annule') <> '' then
      perform academie_prive.refuser('Une menue dépense est un paiement simple, sans achat ni facture enregistrés.');
    end if;
    select coalesce(z.data->'regles', '{}'::jsonb) into r from academie.docs z where z.path = 'compta/main';
    m := academie_prive.menues_max(d->>'projet');
    if coalesce(academie_prive.entier(r->'menues'), 0) <= 0 then perform academie_prive.refuser('La gérante n''a pas fixé de montant pour les menues dépenses : passez par Achats.'); end if;
    -- Le compte d'un projet garde la règle de son bailleur, quel que soit le projet indiqué
    if m is null or academie_prive.menues_max(q) is null then perform academie_prive.refuser('Le bailleur de ce projet n''a pas de montant pour les menues dépenses : passez par Achats.'); end if;
    m := least(m, academie_prive.menues_max(q));
    if academie_prive.nombre(d->'montant') > m then perform academie_prive.refuser('Ce montant dépasse celui des menues dépenses (' || m || ' FCFA) : passez par Achats.'); end if;
    if coalesce(d->>'mode', '') not in ('Espèces', 'Mobile money') then perform academie_prive.refuser('Une menue dépense se paie en espèces ou par mobile money.'); end if;
    if coalesce(d->>'categorie', '') !~ '^6' or d->>'categorie' ~ '^(632|66)' then
      perform academie_prive.refuser('Une menue dépense ne couvre ni un bien durable, ni des honoraires, ni un salaire.');
    end if;
    if btrim(coalesce(d->>'piece', '')) = '' then perform academie_prive.refuser('Indiquez où le reçu est classé.'); end if;
    -- Un même besoin ne se partage pas en plusieurs reçus le même jour
    perform pg_advisory_xact_lock(hashtext('academie.menues'));
    select coalesce(sum(academie_prive.nombre(z.data->'montant')), 0), coalesce(sum(academie_prive.nombre(z.data->'montant'))
        filter (where lower(coalesce(z.data->>'projet', '')) = lower(coalesce(d->>'projet', ''))), 0) into s, t from academie.docs z
      where z.col = 'tresorerie' and z.path <> new.path and z.data->>'menue' = 'true' and z.data->>'date' = d->>'date'
        and z.data->>'categorie' = d->>'categorie' and z.data->>'statut' is distinct from 'Refusée'
        and not exists (select 1 from academie.docs n where n.col = 'tresorerie' and n.data->>'annule' = z.rid and n.data->>'statut' = 'Validée');
    if s + academie_prive.nombre(d->'montant') > academie_prive.entier(r->'menues') or t + academie_prive.nombre(d->'montant') > m then
      perform academie_prive.refuser('Avec les autres menues dépenses de cette catégorie ce jour-là, le montant est dépassé : passez par Achats.');
    end if;
    return new;
  end if;

  -- ---------- Achats ----------
  if c = 'achats' then
    if coalesce(d->>'statut', 'Demande') = 'Demande' then
      if coalesce(d->>'lien', '') not in ('', 'cabinet') and not exists (select 1 from academie.docs t where t.path = 'team/' || (d->>'lien')) then
        perform academie_prive.refuser('Lien avec le fournisseur : indiquez la personne liée, ou le cabinet.');
      end if;
      -- Un lien déclaré ne se retire que par une autre personne qui dirige, et laisse une trace
      if coalesce(v0->>'lien', '') <> '' and (v0->>'lien', v0->>'lienDetail') is distinct from (d->>'lien', d->>'lienDetail') then
        if not academie_prive.est_dirigeant() or nullif(v0->>'lien', '') = academie_prive.mon_cid() then
          perform academie_prive.refuser('Un lien déclaré est changé ou retiré par la gérante ou la direction, jamais par la personne liée.');
        end if;
        perform academie_prive.noter_decision('achat', (v0->>'numero') || ' · ' || coalesce(v0->>'objet', ''), '', 'Lien avec le fournisseur ' || case when coalesce(d->>'lien', '') = '' then 'retiré' else 'modifié' end);
      end if;
      if coalesce(d->>'lien', '') <> '' and btrim(coalesce(d->>'lienDetail', '')) = '' then
        perform academie_prive.refuser('Décrivez le lien avec le fournisseur : qui, et lequel.');
      end if;
      d := (d - 'contestations') || case when v0 ? 'contestations' then jsonb_build_object('contestations', v0->'contestations') else '{}' end;
      -- Offres changées : le procès-verbal signé ne vaut plus
      if v0 is not null and jsonb_typeof(d->'pieces') = 'object'
         and (d->'offres', d->'retenue', d->'montant') is distinct from (v0->'offres', v0->'retenue', v0->'montant') then
        d := jsonb_set(d, '{pieces}', (d->'pieces') - 'PV comparatif');
      end if;
      new.data := d;
      return new;
    end if;
    if v0->>'statut' = 'Demande' and d->>'statut' = 'Autorisée' then
      if coalesce(v0->>'lien', '') <> '' then
        if nullif(v0->>'lien', '') = academie_prive.mon_cid() then perform academie_prive.refuser('Vous avez un lien avec ce fournisseur : une autre personne décide de cet achat.'); end if;
        if academie_prive.lien_gerante(v0) and (academie_prive.est_gerante() or not academie_prive.est_dirigeant()) then
          perform academie_prive.refuser('La gérante a un lien avec ce fournisseur : la direction décide de cet achat.');
        end if;
        if not academie_prive.est_gerante() and not (academie_prive.demande_gerante(v0) and academie_prive.est_dirigeant()) then
          perform academie_prive.refuser('Un lien avec le fournisseur est déclaré : la gérante décide de cet achat.');
        end if;
      end if;
    end if;
    -- Contestations : ajoutées, puis répondues une fois ; aucune ne s'efface
    if jsonb_typeof(d->'contestations') not in ('array') then perform academie_prive.refuser('Contestations illisibles.'); end if;
    e := academie_prive.tableau_json(v0->'contestations');
    if academie_prive.tableau_json(d->'contestations') is distinct from e then
      L := '[]'; i := 0;
      if jsonb_array_length(academie_prive.tableau_json(d->'contestations')) < jsonb_array_length(e) then
        perform academie_prive.refuser('Une contestation inscrite ne s''efface pas.');
      end if;
      for x in select value from jsonb_array_elements(academie_prive.tableau_json(d->'contestations')) loop
        b := e->i; i := i + 1;
        if b is null then
          if btrim(coalesce(x->>'de', '')) = '' or btrim(coalesce(x->>'objet', '')) = '' or academie_prive.en_date(coalesce(x->>'le', '')) is null or x->>'le' > jour then
            perform academie_prive.refuser('Une contestation demande sa date, son auteur et son objet.');
          end if;
          L := L || jsonb_build_array(jsonb_build_object('le', x->>'le', 'de', left(btrim(x->>'de'), 200), 'objet', left(btrim(x->>'objet'), 1000), 'inscritPar', u, 'inscritLe', maintenant));
        elsif x = b then L := L || jsonb_build_array(b);
        else
          if b ? 'reponse' or not academie_prive.seuls_changent(b, x, array['reponse', 'reponduPar', 'reponduLe']) then perform academie_prive.refuser('Une contestation inscrite ne change plus.'); end if;
          if not academie_prive.est_dirigeant() then perform academie_prive.refuser('La gérante ou la direction répond à une contestation.'); end if;
          if nullif(v0->>'lien', '') = academie_prive.mon_cid() then perform academie_prive.refuser('Vous avez un lien avec ce fournisseur : une autre personne répond.'); end if;
          if btrim(coalesce(x->>'reponse', '')) = '' then perform academie_prive.refuser('Écrivez la réponse donnée.'); end if;
          L := L || jsonb_build_array(b || jsonb_build_object('reponse', left(btrim(x->>'reponse'), 1000), 'reponduPar', u, 'reponduLe', maintenant));
        end if;
      end loop;
      new.data := d || jsonb_build_object('contestations', L);
    end if;
    if v0->>'statut' = 'Autorisée' and d->>'statut' = 'Commandée' then
      if exists (select 1 from jsonb_array_elements(academie_prive.tableau_json(new.data->'contestations')) z where not z.value ? 'reponse') then
        perform academie_prive.refuser('Une contestation attend sa réponse : la commande vient après.');
      end if;
      if academie_prive.commission_requise(v0) and btrim(coalesce(d->'pieces'->'PV comparatif'->>'ref', '')) = '' then
        perform academie_prive.refuser('Classez d''abord le procès-verbal de comparaison signé : il porte aussi la déclaration d''indépendance de la commission.');
      end if;
      if coalesce(v0->>'lien', '') <> '' and coalesce(v0->>'bailleur', '') <> '' and btrim(coalesce(d->'pieces'->'Information du bailleur'->>'ref', '')) = '' then
        perform academie_prive.refuser('Un lien avec le fournisseur est déclaré : informez le bailleur par écrit et classez ce courrier avant la commande.');
      end if;
    end if;
    if v0->>'statut' in ('Commandée', 'Reçue') and d->>'statut' in ('Commandée', 'Reçue') and academie_prive.commission_requise(v0)
       and btrim(coalesce(v0->'pieces'->'PV comparatif'->>'ref', '')) <> '' and btrim(coalesce(d->'pieces'->'PV comparatif'->>'ref', '')) = '' then
      perform academie_prive.refuser('Le procès-verbal signé reste au dossier après la commande.');
    end if;
    return new;
  end if;

  -- ---------- Réglages : menues dépenses, budgets, clôture ----------
  if c = 'compta' then
    if jsonb_typeof(d->'regles'->'menues') not in ('null') and coalesce(academie_prive.entier(d->'regles'->'menues'), -1) < 0
       or exists (select 1 from jsonb_array_elements(academie_prive.tableau_json(d->'regles'->'bailleurs') || academie_prive.tableau_json(d->'regles'->'propositions')) z
         where jsonb_typeof(z.value->'menues') not in ('null') and coalesce(academie_prive.entier(z.value->'menues'), -1) < 0) then
      perform academie_prive.refuser('Le montant des menues dépenses est un nombre entier.');
    end if;
    -- Le compte d'un projet en est détaché par la gérante seule : son rapprochement conditionne la clôture
    if exists (select 1 from jsonb_array_elements(academie_prive.tableau_json(v0->'comptes')) z where academie_prive.nom_net(z.value->>'projet') <> ''
         and not exists (select 1 from jsonb_array_elements(academie_prive.tableau_json(d->'comptes')) n
           where n.value->>'id' = z.value->>'id' and academie_prive.nom_net(n.value->>'projet') = academie_prive.nom_net(z.value->>'projet'))) then
      if not academie_prive.est_gerante() then perform academie_prive.refuser('Ce compte est rattaché à un projet : la gérante seule change ce rattachement.'); end if;
      perform academie_prive.noter_decision('reglage', 'Compte de trésorerie', '', 'Projet rattaché modifié');
    end if;
    if d->'budgets' is distinct from v0->'budgets' then
      if jsonb_typeof(d->'budgets') not in ('array') then perform academie_prive.refuser('Budgets illisibles.'); end if;
      for b in select value from jsonb_array_elements(academie_prive.tableau_json(d->'budgets')) loop
        if btrim(coalesce(b->>'projet', '')) = '' or jsonb_array_length(academie_prive.tableau_json(b->'lignes')) = 0
           or exists (select 1 from jsonb_array_elements(b->'lignes') z where btrim(coalesce(z.value->>'code', '')) = '' or btrim(coalesce(z.value->>'lib', '')) = ''
                or coalesce(academie_prive.entier(z.value->'montant'), -1) < 0)
           or (select count(*) <> count(distinct z.value->>'code') from jsonb_array_elements(b->'lignes') z) then
          perform academie_prive.refuser('Un budget demande un projet et des lignes : un code différent, un intitulé et un montant entier par ligne.');
        end if;
      end loop;
      if (select count(*) <> count(distinct lower(btrim(z.value->>'projet'))) from jsonb_array_elements(academie_prive.tableau_json(d->'budgets')) z) then
        perform academie_prive.refuser('Un seul budget par projet.');
      end if;
    end if;
    if coalesce(d->>'clotureAu', '') > coalesce(v0->>'clotureAu', '') then
      for b in select value from jsonb_array_elements(academie_prive.tableau_json(d->'comptes')) where btrim(coalesce(value->>'projet', '')) <> '' and value->>'du' <= d->>'clotureAu' loop
        select z.data->'rapprochement' into x from academie.docs z where z.col = 'pieces' and z.data->>'modele' = 'État de rapprochement'
          and z.data->'rapprochement'->>'compte' = b->>'id' and z.data->'rapprochement'->>'au' = d->>'clotureAu' order by z.data->>'le' desc limit 1;
        if x is null then
          perform academie_prive.refuser('Le compte « ' || (b->>'nom') || ' » est rattaché à un projet : gardez son rapprochement au ' || to_char(academie_prive.en_date(d->>'clotureAu'), 'DD/MM/YYYY') || ' avant de clore.');
        end if;
        if (x->>'pointe')::numeric <> academie_prive.solde_pointe(b, d->>'clotureAu') then
          perform academie_prive.refuser('Des opérations ont changé depuis le rapprochement du compte « ' || (b->>'nom') || ' » : refaites-le avant de clore.');
        end if;
      end loop;
    end if;
    return new;
  end if;

  -- ---------- Rapprochement gardé ----------
  if c = 'pieces' then
    if tg_op <> 'INSERT' then return new; end if;
    if d->>'modele' is distinct from 'État de rapprochement' then new.data := d - 'rapprochement'; return new; end if;
    x := d->'rapprochement';
    select z.value into b from academie.docs k, jsonb_array_elements(academie_prive.tableau_json(k.data->'comptes')) z where k.path = 'compta/main' and z.value->>'id' = x->>'compte';
    if b is null or academie_prive.en_date(coalesce(x->>'au', '')) is null or x->>'au' > jour or x->>'au' < b->>'du' or academie_prive.entier(x->'releve') is null then
      perform academie_prive.refuser('Le rapprochement demande un compte, une date passée et le solde du relevé.');
    end if;
    if btrim(coalesce(x->>'ref', '')) = '' then perform academie_prive.refuser('Indiquez où le relevé est classé.'); end if;
    m := academie_prive.solde_pointe(b, x->>'au');
    if academie_prive.entier(x->'pointe') is distinct from m then perform academie_prive.refuser('Des opérations ont changé pendant la saisie : comparez de nouveau.'); end if;
    if (x->>'releve')::numeric <> m and btrim(coalesce(x->>'explication', '')) = '' then perform academie_prive.refuser('Le relevé et les opérations pointées diffèrent : expliquez l''écart.'); end if;
    new.data := d || jsonb_build_object('rapprochement', x || jsonb_build_object('ecart', (x->>'releve')::numeric - m));
    return new;
  end if;

  -- ---------- Honoraires : la paie ou Prestataires, pas les deux ----------
  if c = 'prestations' then
    if tg_op = 'INSERT' and academie_prive.honoraires_en_paie((select p.data from academie.docs p where p.path = 'prestataires/' || (d->>'prestataire')), d->>'mois') then
      perform academie_prive.refuser('Les honoraires de cette personne pour ce mois sont déjà validés dans la paie : ils ne se règlent pas deux fois.');
    end if;
    return new;
  end if;
  if c = 'prestataires' then
    if coalesce(d->>'cid', '') <> '' and d->>'cid' is distinct from v0->>'cid' and not exists (select 1 from academie.docs t where t.path = 'team/' || (d->>'cid')) then
      perform academie_prive.refuser('Compte de l''Académie inconnu.');
    end if;
    if (d->>'cid', d->>'nom') is distinct from (v0->>'cid', v0->>'nom') and exists (select 1 from academie.docs z where z.col = 'prestations'
         and z.data->>'prestataire' = id and academie_prive.honoraires_en_paie(d, z.data->>'mois')) then
      perform academie_prive.refuser('Un mois de ce prestataire est déjà réglé par la paie de cette personne : retirez ce mois avant de relier le compte.');
    end if;
    return new;
  end if;
  if c = 'paie' then
    if d->>'kind' is distinct from 'bulletin' and d->>'statut' in ('Validé', 'Produit', 'Envoyé') and coalesce(v0->>'statut', '') not in ('Validé', 'Produit', 'Envoyé')
       and exists (select 1 from academie.docs z where z.col = 'prestations' and z.data->>'mois' = substr(id, strpos(id, '_') + 1)
         and academie_prive.meme_personne((select p.data from academie.docs p where p.path = 'prestataires/' || (z.data->>'prestataire')), split_part(id, '_', 1))) then
      perform academie_prive.refuser('Cette personne a un suivi ouvert dans Prestataires pour ce mois : ses honoraires ne se règlent pas deux fois.');
    end if;
    return new;
  end if;

  -- ---------- Équipe : manager direct ----------
  if coalesce(d->>'coach', '') is distinct from coalesce(v0->>'coach', '') then
    if coalesce(d->>'coach', '') <> '' and d->>'coach' = academie_prive.mon_cid() and not academie_prive.est_gerante() then
      perform academie_prive.refuser('Vous ne vous désignez pas manager : la gérante le fait. Le manager décide des congés.');
    end if;
    if tg_op = 'UPDATE' then perform academie_prive.noter_decision('reglage', 'Manager direct', id, 'Modifié'); end if;
  end if;
  return new;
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
declare k regprocedure := 'academie_prive.controler_compta()'; w regprocedure := 'academie_prive.controler_circuits()';
begin
  -- Une menue dépense, contrôlée par controler_appuis, se paie sans achat
  perform academie_prive.remplacer_code(k, $a$if aid = '' and academie_prive.achat_requis(d->>'categorie') then$a$,
    $a$if aid = '' and d->>'menue' is distinct from 'true' and academie_prive.achat_requis(d->>'categorie') then$a$);
  perform academie_prive.remplacer_code(w, $a$if academie_prive.service_requis(d->>'categorie') then
        perform academie_prive.refuser('Un service se paie$a$,
    $a$if d->>'menue' is distinct from 'true' and academie_prive.service_requis(d->>'categorie') then
        perform academie_prive.refuser('Un service se paie$a$);
  -- La ligne du budget se corrige après la validation ; une contestation s'inscrit après l'autorisation
  perform academie_prive.remplacer_code(k, $a$seuls_changent(v0, d, array['pointeLe', 'piece'])$a$, $a$seuls_changent(v0, d, array['pointeLe', 'pointeVersLe', 'piece', 'ligne'])$a$);
  perform academie_prive.remplacer_code(k, $a$array['statut', 'pieces', 'commande', 'reception', 'motifRefus', 'autorisePar', 'autoriseLe'])$a$,
    $a$array['statut', 'pieces', 'commande', 'reception', 'motifRefus', 'autorisePar', 'autoriseLe', 'contestations'])$a$);
end $patch$;
drop function academie_prive.remplacer_code(regprocedure, text, text);

drop trigger if exists academie_appuis on academie.docs;
create trigger academie_appuis before insert or update on academie.docs
  for each row execute function academie_prive.controler_appuis();

revoke execute on function academie_prive.controler_appuis(), academie_prive.lien_gerante(jsonb), academie_prive.nom_net(text), academie_prive.menues_max(text),
  academie_prive.commission_requise(jsonb), academie_prive.solde_pointe(jsonb, text), academie_prive.meme_personne(jsonb, text), academie_prive.honoraires_en_paie(jsonb, text) from public, anon, authenticated;
