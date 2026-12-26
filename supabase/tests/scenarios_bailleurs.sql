-- Scénarios des bailleurs et des prestataires (migration 20261226090000). Données fictives ;
-- « assoc_recrut » a la section comptabilite (scenarios_compta.sql).
create function tests.sc(p_code text, p_lib text, p_attendu text, p_persona text, p_sql text) returns void language sql as $$
  insert into tests.scenarios values (p_code, p_lib, p_attendu, coalesce(tests.agir(p_persona, p_sql), 'refusé'))
$$;
create function tests.maj(p_path text, p_plus text) returns text language sql as $$
  select format('update academie.docs set data = data || %L::jsonb where path = %L returning ''ok''', p_plus, p_path)
$$;
create function tests.ins(p_path text, p_data text) returns text language sql as $$
  select format('insert into academie.docs(path, data) values (%L, %L::jsonb) returning ''ok''', p_path, p_data)
$$;
create function tests.prop(p text) returns text language sql as $$
  select format('update academie.docs set data = jsonb_set(data, ''{regles,propositions}'', %L::jsonb) where path = ''compta/main'' returning ''ok''', '[' || p || ']')
$$;
-- Dates relatives : le mois précédent, et aujourd'hui.
create function tests.mois() returns text language sql stable as $$ select to_char(academie_prive.aujourdhui() - interval '1 month', 'YYYY-MM') $$;
create function tests.auj() returns text language sql stable as $$ select academie_prive.aujourdhui()::text $$;
select set_config('request.jwt.claims', '', false);
update academie.docs set data = (data - 'clotureAu') || jsonb_build_object('regles', '{"paliers":[{"jusqua":50000,"qui":"comptable"},{"jusqua":5000000,"qui":"direction"},{"qui":"gerante"}],"especesMax":50000,"pieces":[],"bailleurs":[]}'::jsonb) where path = 'compta/main';

do $do$
declare b text := '{"regles":{"paliers":[{"jusqua":50000,"qui":"comptable"},{"jusqua":5000000,"qui":"direction"},{"qui":"gerante"}],"especesMax":50000,"pieces":[],"bailleurs":[%s]}}';
  b2 text := '{"id":"b2","nom":"Fondation fictive","prefixe":"BETA","modes":["Virement","Espèces"],"especesMax":20000,"piecesPrestation":["Présence"],"bareme":[{"nature":"","des":100000,"offres":2},{"nature":"Fournitures","des":400000,"offres":3,"accord":true,"pieces":["Fiche projet"]}]}';
  a text := '{"objet":"Achat fictif","motif":"Besoin","categorie":"6055","mode":"Virement","bailleur":"b2","montant":%s,"lignes":[{"lib":"Lot","qte":1,"pu":%1$s}],"offres":%s,"retenue":0,"statut":"Demande"}';
  c2 text; m text := tests.mois(); j text := tests.auj(); p text; f text;
begin
  -- ---------- Bailleurs ----------
  perform tests.sc('BA01', 'Bailleur : ajouté par RH sans section', 'refusé', 'rh', tests.maj('compta/main', format(b, b2)));
  perform tests.sc('BA02', 'Bailleur : seuil sans montant', 'refusé : Chaque seuil demande un montant entier et un nombre d''offres de 0 à 20.', 'gerante', tests.maj('compta/main', format(b, '{"id":"x","nom":"X","bareme":[{"offres":3}]}')));
  perform tests.sc('BA03', 'Bailleur : préfixe illisible', 'refusé : Le préfixe des factures a au plus 12 signes : majuscules, chiffres, tirets.', 'gerante', tests.maj('compta/main', format(b, '{"id":"x","nom":"X","prefixe":"a.*"}')));
  perform tests.sc('BA04', 'Bailleur : ajouté par la gérante', 'ok', 'gerante', tests.maj('compta/main', format(b, b2)));
  perform tests.sc('BA05', 'Achat sous les seuils : une offre', 'ok', 'assoc_recrut', tests.ins('achats/k1', format(a, 90000, '[{"fournisseur":"A","montant":90000}]')));
  perform tests.sc('BA06', 'Achat sous les seuils : autorisé', 'ok', 'direction', tests.maj('achats/k1', '{"statut":"Autorisée"}'));
  perform tests.sc('BA07', 'Seuil toutes natures : une seule offre', 'ok', 'assoc_recrut', tests.ins('achats/k2', format(a, 150000, '[{"fournisseur":"A","montant":150000}]')));
  perform tests.sc('BA08', 'Seuil toutes natures : deux offres exigées', 'refusé : Il faut 2 offres pour ce montant, ou une dérogation écrite, accordée par la gérante.', 'direction', tests.maj('achats/k2', '{"statut":"Autorisée"}'));
  perform tests.sc('BA09', 'Seuil de la nature : deux offres', 'ok', 'assoc_recrut', tests.ins('achats/k3', format(a, 400000, '[{"fournisseur":"A","montant":400000},{"fournisseur":"B","montant":410000}]')));
  perform tests.sc('BA10', 'Seuil de la nature : trois offres exigées', 'refusé : Il faut 3 offres pour ce montant, ou une dérogation écrite, accordée par la gérante.', 'direction', tests.maj('achats/k3', '{"statut":"Autorisée"}'));
  perform tests.sc('BA11', 'Même montant, autre nature : deux offres suffisent', 'ok', 'assoc_recrut', tests.maj('achats/k3', '{"nature":"Travaux"}'));
  perform tests.sc('BA12', 'Travaux : autorisé', 'ok', 'direction', tests.maj('achats/k3', '{"statut":"Autorisée","pieces":{"PV comparatif":{"ref":"PV 1"}}}'));
  perform tests.sc('BA13', 'Travaux : commande sans accord demandé', 'ok', 'assoc_recrut', tests.maj('achats/k3', format('{"statut":"Commandée","commande":{"date":"%s"}}', j)));
  perform tests.sc('BA14', 'Accord : demande avec trois offres', 'ok', 'assoc_recrut', tests.ins('achats/k4', format(a, 500000, '[{"fournisseur":"A","montant":500000},{"fournisseur":"B","montant":510000},{"fournisseur":"C","montant":520000}]')));
  perform tests.sc('BA15', 'Accord : achat autorisé', 'ok', 'direction', tests.maj('achats/k4', '{"statut":"Autorisée","pieces":{"PV comparatif":{"ref":"PV 1"}}}'));
  perform tests.sc('BA16', 'Accord : commande refusée sans lui', 'refusé : Ce bailleur demande son accord écrit avant la commande : classez-le au dossier.', 'assoc_recrut', tests.maj('achats/k4', format('{"statut":"Commandée","commande":{"date":"%s"}}', j)));
  perform tests.sc('BA17', 'Accord : même la gérante ne commande pas sans lui', 'refusé : Ce bailleur demande son accord écrit avant la commande : classez-le au dossier.', 'gerante', tests.maj('achats/k4', format('{"statut":"Commandée","commande":{"date":"%s"}}', j)));
  perform tests.sc('BA18', 'Accord : classé au dossier', 'ok', 'assoc_recrut', tests.maj('achats/k4', '{"pieces":{"PV comparatif":{"ref":"PV 1"},"Accord du bailleur":{"ref":"Lettre 12"}}}'));
  perform tests.sc('BA19', 'Accord : commande', 'ok', 'assoc_recrut', tests.maj('achats/k4', format('{"statut":"Commandée","commande":{"date":"%s"}}', j)));
  perform tests.sc('BA20', 'Accord : retiré après la commande', 'refusé : Ce bailleur demande son accord écrit avant la commande : classez-le au dossier.', 'assoc_recrut', tests.maj('achats/k4', '{"pieces":{"PV comparatif":{"ref":"PV 1"}}}'));
  perform tests.sc('BA21', 'Accord : réception', 'ok', 'gerante', tests.maj('achats/k4', format('{"statut":"Reçue","reception":{"date":"%s","conforme":true}}', j)));
  perform tests.sc('BA22', 'Pièce du seuil : paiement saisi', 'ok', 'assoc_recrut', tests.ins('tresorerie/k4', format('{"date":"%s","sens":"decaissement","compte":"bq","montant":500000,"mode":"Virement","achat":"k4","categorie":"6055"}', j)));
  perform tests.sc('BA23', 'Pièce du seuil : paiement non validé sans elle', 'refusé : Pièce manquante dans le dossier d''achat : Fiche projet.', 'gerante', tests.maj('tresorerie/k4', '{"statut":"Validée"}'));
  perform tests.sc('BA24', 'Bailleur utilisé : retiré', 'refusé : Le bailleur « Fondation fictive » a des dossiers : suspendez-le au lieu de le retirer.', 'gerante', tests.maj('compta/main', format(b, '')));

  -- La comptabilité propose un seuil, la gérante valide
  c2 := replace(replace(b2, '"des":100000', '"des":120000'), '"prefixe"', '"modifiePar":"faux","programme":"Alpha, Projet Beta","prefixe"');
  perform tests.sc('BA25', 'Seuil : changé directement par la comptabilité', 'refusé : La comptabilité propose une fiche de bailleur, la gérante la valide ; les autres réglages reviennent à la direction ou à la gérante.', 'assoc_recrut', tests.maj('compta/main', format(b, c2)));
  perform tests.sc('BA33', 'Seuil : changé directement par la direction', 'refusé : Seule la gérante change les règles d''achat et de paiement.', 'direction', tests.maj('compta/main', format(b, c2)));
  perform tests.sc('BA34', 'Seuil : proposé par la comptabilité', 'ok', 'assoc_recrut', tests.prop(c2));
  perform tests.sc('BA35', 'Proposition : seuil en vigueur inchangé, auteur inscrit par la base', '100000 00000000-0000-4000-8000-000000000009', 'gerante', $q$select (data->'regles'->'bailleurs'->0->'bareme'->0->>'des') || ' ' || (data->'regles'->'propositions'->0->>'proposePar') from academie.docs where path='compta/main'$q$);
  perform tests.sc('BA36', 'Proposition : remplacée par une autre personne', 'refusé : Une autre personne a déjà une proposition pour ce bailleur : attendez la décision de la gérante.', 'direction', tests.prop(b2));
  perform tests.sc('BA37', 'Proposition : retirée par une autre personne', 'refusé : Seule la gérante, ou la personne qui l''a faite, retire une proposition.', 'direction', tests.prop(''));
  perform tests.sc('BA38', 'Proposition : validée par son auteur', 'refusé : La comptabilité propose une fiche de bailleur, la gérante la valide ; les autres réglages reviennent à la direction ou à la gérante.', 'assoc_recrut', tests.maj('compta/main', format(b, c2)));
  perform tests.sc('BA39', 'Proposition : refusée sans motif', 'refusé : Écrivez le motif du refus.', 'gerante', tests.prop(replace(c2, '120000', '900000')));
  perform tests.sc('BA40', 'Proposition : refusée avec motif', 'ok', 'gerante', tests.prop(replace(replace(c2, '120000', '900000'), '"id"', '"refus":{"motif":"À revoir"},"id"')));
  perform tests.sc('BA41', 'Refus : contenu et auteur gardés', '120000 À revoir 00000000-0000-4000-8000-000000000009', 'gerante', $q$select (e->'bareme'->0->>'des') || ' ' || (e->'refus'->>'motif') || ' ' || (e->>'proposePar') from academie.docs, jsonb_array_elements(data->'regles'->'propositions') e where path='compta/main'$q$);
  perform tests.sc('BA42', 'Proposition refusée : reprise par son auteur, faux refus effacé', 'ok', 'assoc_recrut', tests.prop(replace(c2, '"id"', '"refus":{"motif":"x"},"proposePar":"faux","id"')));
  perform tests.sc('BA43', 'Proposition : seuil illisible', 'refusé : Chaque seuil demande un montant entier et un nombre d''offres de 0 à 20.', 'assoc_recrut', tests.prop(replace(c2, '120000', '-5')));
  perform tests.sc('BA44', 'Proposition : validée par la gérante', 'ok', 'gerante', tests.maj('compta/main', format(b, c2)));
  perform tests.sc('BA26', 'Validée : seuil appliqué, qui propose et qui valide', '120000 00000000-0000-4000-8000-000000000009 true', 'gerante', $q$select (e->'bareme'->0->>'des') || ' ' || (e->>'proposePar') || ' ' || (e->>'modifiePar' = auth.uid()::text and not data->'regles' ? 'propositions') from academie.docs, jsonb_array_elements(data->'regles'->'bailleurs') e where path='compta/main'$q$);
  perform tests.sc('BA27', 'Palier du cabinet : relevé par la comptabilité', 'refusé : La comptabilité propose une fiche de bailleur, la gérante la valide ; les autres réglages reviennent à la direction ou à la gérante.', 'assoc_recrut', $q$update academie.docs set data = jsonb_set(data, '{regles,paliers,0,jusqua}', '9000000') where path='compta/main' returning 'ok'$q$);
  perform tests.sc('BA28', 'Espèces du cabinet : relevées par la comptabilité', 'refusé : La comptabilité propose une fiche de bailleur, la gérante la valide ; les autres réglages reviennent à la direction ou à la gérante.', 'assoc_recrut', $q$update academie.docs set data = jsonb_set(data, '{regles,especesMax}', '9000000') where path='compta/main' returning 'ok'$q$);
  perform tests.sc('BA29', 'Palier du cabinet : relevé par la direction', 'refusé : Seule la gérante change les règles d''achat et de paiement.', 'direction', $q$update academie.docs set data = jsonb_set(data, '{regles,paliers,0,jusqua}', '9000000') where path='compta/main' returning 'ok'$q$);
  -- Un projet du programme suit son bailleur
  perform tests.sc('BA30', 'Projet du bailleur : achat sur fonds propres', 'refusé : Ce projet suit les règles de « Fondation fictive » : choisissez ce bailleur.', 'assoc_recrut', tests.ins('achats/k5', replace(format(a, 90000, '[{"fournisseur":"A","montant":90000}]'), '"bailleur":"b2"', '"bailleur":"","projet":"projet beta "')));
  perform tests.sc('BA31', 'Projet du bailleur : achat avec ses règles', 'ok', 'assoc_recrut', tests.ins('achats/k5', replace(format(a, 90000, '[{"fournisseur":"A","montant":90000}]'), '"bailleur":"b2"', '"bailleur":"b2","projet":"Projet Beta"')));
  perform tests.sc('BA32', 'Autre projet : fonds propres', 'ok', 'assoc_recrut', tests.ins('achats/k6', replace(format(a, 90000, '[{"fournisseur":"A","montant":90000}]'), '"bailleur":"b2"', '"bailleur":"","projet":"Gamma"')));

  -- ---------- Prestataires ----------
  p := format('{"nom":"%%s","initiales":"DE","fonction":"Coach","montant":300000,"projet":"Beta","bailleur":"b2","mode":"Virement","categorie":"632","du":"%s-01","cid":"%%s"}', m);
  perform tests.sc('PR01', 'Prestataire : créé par RH sans section', 'refusé : new row violates row-level security policy for table "docs"', 'rh', tests.ins('prestataires/r1', format(p, 'Personne R', '')));
  perform tests.sc('PR02', 'Prestataire : espèces au-dessus du plafond', 'refusé : Ce montant dépasse le plafond des paiements en espèces.', 'assoc_recrut', tests.ins('prestataires/q1', replace(format(p, 'Personne A', ''), 'Virement', 'Espèces')));
  perform tests.sc('PR03', 'Prestataire : mode refusé par le bailleur', 'refusé : Ce bailleur n''accepte pas ce mode de paiement.', 'assoc_recrut', tests.ins('prestataires/q1', replace(format(p, 'Personne A', ''), 'Virement', 'Chèque')));
  perform tests.sc('PR53', 'Prestataire : projet du bailleur sur fonds propres', 'refusé : Ce projet suit les règles de « Fondation fictive » : choisissez ce bailleur.', 'assoc_recrut', tests.ins('prestataires/q1', replace(replace(format(p, 'Personne A', ''), '"b2"', '""'), '"Beta"', '"Alpha"')));
  perform tests.sc('PR04', 'Prestataire : enregistré', 'ok', 'assoc_recrut', tests.ins('prestataires/q1', format(p, 'Personne A', '')));
  perform tests.sc('PR05', 'Prestataire : deux fois sur le même projet', 'refusé : Ce prestataire est déjà enregistré pour ce projet.', 'assoc_recrut', tests.ins('prestataires/q9', format(p, 'personne a', '')));
  perform tests.sc('PR06', 'Prestataire : mêmes initiales, autre personne', 'ok', 'assoc_recrut', tests.ins('prestataires/q2', format(p, 'Personne B', '')));
  perform tests.sc('PR07', 'Prestataire : relié à la direction', 'ok', 'assoc_recrut', tests.ins('prestataires/q3', format(p, 'Personne C', 'C02')));
  perform tests.sc('PR08', 'Prestataires : invisibles à RH sans section', '0', 'rh', $q$select count(*)::text from academie.docs where col in ('prestataires','prestations')$q$);
  perform tests.sc('PR08a', 'Mois ouvert avant la validation des honoraires', 'refusé : Les honoraires de ce prestataire attendent la validation de la gérante.', 'assoc_recrut', tests.ins('prestations/' || m || '_q1', format('{"mois":"%s","prestataire":"q1"}', m)));
  perform tests.sc('PR08b', 'Honoraires : accord écrit par la comptabilité, ignoré par la base', 'sans accord', 'assoc_recrut', $q$update academie.docs set data = data || '{"accord":{"montant":300000}}' where path='prestataires/q1' returning case when data ? 'accord' then 'accord' else 'sans accord' end$q$);
  perform tests.sc('PR08c', 'Honoraires : validés par la gérante (A)', 'ok', 'gerante', tests.maj('prestataires/q1', '{"accord":{"montant":300000}}'));
  perform tests.sc('PR08d', 'Honoraires : validés par la gérante (B)', 'ok', 'gerante', tests.maj('prestataires/q2', '{"accord":{"montant":300000}}'));
  perform tests.sc('PR08e', 'Honoraires : validés par la gérante (C)', 'ok', 'gerante', tests.maj('prestataires/q3', '{"accord":{"montant":300000}}'));
  perform tests.sc('PR09', 'Mois : à venir', 'refusé : Ce mois n''a pas commencé.', 'assoc_recrut', tests.ins('prestations/2999-01_q1', '{"mois":"2999-01","prestataire":"q1"}'));
  perform tests.sc('PR10', 'Mois : avant la mission', 'refusé : Ce prestataire n''était pas en mission ce mois-là.', 'assoc_recrut', tests.ins('prestations/2020-01_q1', '{"mois":"2020-01","prestataire":"q1"}'));
  perform tests.sc('PR11', 'Mois : identifiant détourné', 'refusé : Mois invalide.', 'assoc_recrut', tests.ins('prestations/' || m || '_q1bis', format('{"mois":"%s","prestataire":"q1"}', m)));
  perform tests.sc('PR12', 'Mois : ouvert, déjà validé et gonflé', 'ok', 'assoc_recrut', tests.ins('prestations/' || m || '_q1', format('{"mois":"%s","prestataire":"q1","statut":"Validé","montant":900000}', m)));
  perform tests.sc('PR13', 'Mois : la base remet l''état et le montant', 'À recevoir 300000', 'assoc_recrut', format('select data->>''statut'' || '' '' || (data->>''montant'') from academie.docs where path = %L', 'prestations/' || m || '_q1'));
  perform tests.sc('PR14', 'Mois : autres personnes', 'ok', 'assoc_recrut', tests.ins('prestations/' || m || '_q2', format('{"mois":"%s","prestataire":"q2"}', m)));
  perform tests.sc('PR15', 'Mois : personne reliée', 'ok', 'assoc_recrut', tests.ins('prestations/' || m || '_q3', format('{"mois":"%s","prestataire":"q3"}', m)));
  p := 'prestations/' || m || '_q1';
  perform tests.sc('PR16', 'Rapport : validé sans avoir été reçu', 'refusé : Ce mois ne peut pas passer de « À recevoir » à « Validé ».', 'direction', tests.maj(p, '{"statut":"Validé"}'));
  perform tests.sc('PR17', 'Rapport : montant au-dessus du forfait', 'refusé : Le montant va de 1 au forfait mensuel du prestataire.', 'assoc_recrut', tests.maj(p, format('{"statut":"Reçu","montant":310000,"rapport":{"le":"%s","ref":"R1"}}', j)));
  perform tests.sc('PR18', 'Rapport : montant réduit sans raison', 'refusé : Montant réduit : écrivez pourquoi.', 'assoc_recrut', tests.maj(p, format('{"statut":"Reçu","montant":200000,"rapport":{"le":"%s","ref":"R1"}}', j)));
  perform tests.sc('PR19', 'Rapport : reçu', 'ok', 'assoc_recrut', tests.maj(p, format('{"statut":"Reçu","rapport":{"le":"%s","ref":"R1"}}', j)));
  perform tests.sc('PR20', 'Rapport : validé par la comptabilité', 'refusé : Un rapport est validé par la gérante ou la direction.', 'assoc_recrut', tests.maj(p, '{"statut":"Validé"}'));
  perform tests.sc('PR21', 'Rapport : pièce du bailleur manquante', 'refusé : Pièce demandée par le bailleur : Présence.', 'direction', tests.maj(p, '{"statut":"Validé"}'));
  perform tests.sc('PR22', 'Facture avant la validation', 'refusé : La facture vient après la validation du rapport.', 'assoc_recrut', tests.ins('factures/p_' || m || '_q1', format('{"type":"fournisseur","tiers":"Personne A","numero":"x","date":"%s","echeance":"%1$s","ht":300000,"tva":0,"categorie":"632","prestation":"%s_q1"}', j, m)));
  perform tests.sc('PR23', 'Rapport : pièce jointe', 'ok', 'assoc_recrut', tests.maj(p, '{"pieces":{"Présence":{"ref":"L1"}}}'));
  perform tests.sc('PR24', 'Rapport : montant changé en validant', 'refusé : Enregistrez d''abord les corrections, puis validez.', 'direction', tests.maj(p, '{"statut":"Validé","montant":100000}'));
  perform tests.sc('PR25', 'Rapport : renvoyé sans motif', 'refusé : Indiquez ce qui doit être corrigé.', 'direction', tests.maj(p, '{"statut":"À recevoir"}'));
  perform tests.sc('PR26', 'Rapport : validé par la direction', 'ok', 'direction', tests.maj(p, '{"statut":"Validé"}'));
  perform tests.sc('PR27', 'Mois validé : supprimé', 'refusé : Un mois validé ou facturé ne se supprime pas.', 'gerante', format('delete from academie.docs where path = %L returning ''ok''', p));
  -- Double validation et personne payée
  p := 'prestations/' || m || '_q2';
  perform tests.sc('PR28', 'Rapport : enregistré par la direction', 'ok', 'direction', tests.maj(p, format('{"statut":"Reçu","rapport":{"le":"%s","ref":"R2"},"pieces":{"Présence":{"ref":"L"}}}', j)));
  perform tests.sc('PR29', 'Rapport : validé par la même personne', 'refusé : Double validation : une autre personne que celle qui a enregistré le rapport doit le valider (ou la gérante).', 'direction', tests.maj(p, '{"statut":"Validé"}'));
  perform tests.sc('PR30', 'Rapport : validé par la gérante', 'ok', 'gerante', tests.maj(p, '{"statut":"Validé"}'));
  p := 'prestations/' || m || '_q3';
  perform tests.sc('PR31', 'Personne payée : rapport reçu', 'ok', 'assoc_recrut', tests.maj(p, format('{"statut":"Reçu","rapport":{"le":"%s","ref":"R3"},"pieces":{"Présence":{"ref":"L"}}}', j)));
  perform tests.sc('PR32', 'Personne payée : valide son rapport', 'refusé : La personne payée ne valide pas son propre rapport.', 'direction', tests.maj(p, '{"statut":"Validé"}'));
  perform tests.sc('PR33', 'Personne payée : rapport validé par la gérante', 'ok', 'gerante', tests.maj(p, '{"statut":"Validé"}'));
  -- Factures
  f := '{"type":"fournisseur","tiers":"%s","numero":"x","date":"' || j || '","echeance":"' || j || '","ht":%s,"tva":0,"categorie":"632","prestation":"' || m || '_%s"}';
  perform tests.sc('PR34', 'Facture : autre montant', 'refusé : La facture reprend le prestataire, la catégorie et le montant validés.', 'assoc_recrut', tests.ins('factures/p_' || m || '_q1', format(f, 'Personne A', 350000, 'q1')));
  perform tests.sc('PR35', 'Facture : second exemplaire sous un autre identifiant', 'refusé : La facture d''un service se rattache à un achat autorisé, ou au mois validé d''un prestataire.', 'assoc_recrut', tests.ins('factures/autre', format(f, 'Personne A', 300000, 'q1')));
  perform tests.sc('PR36', 'Facture : personne A', 'ok', 'assoc_recrut', tests.ins('factures/p_' || m || '_q1', format(f, 'Personne A', 300000, 'q1')));
  perform tests.sc('PR37', 'Facture : personne B, mêmes initiales', 'ok', 'assoc_recrut', tests.ins('factures/p_' || m || '_q2', format(f, 'Personne B', 300000, 'q2')));
  perform tests.sc('PR38', 'Facture : personne C', 'ok', 'assoc_recrut', tests.ins('factures/p_' || m || '_q3', format(f, 'Personne C', 300000, 'q3')));
  perform tests.sc('PR39', 'Factures : numéros distincts', '3 BETA-DE-' || to_char((m || '-01')::date, 'YYMM') || '-001', 'assoc_recrut', $q$select count(distinct data->>'numero') || ' ' || min(data->>'numero') from academie.docs where path like 'factures/p\_%'$q$);
  perform tests.sc('PR40', 'Facture : montant changé', 'refusé : La facture d''un prestataire suit le rapport validé : seuls l''échéance, l''objet et la pièce changent.', 'gerante', tests.maj('factures/p_' || m || '_q1', '{"ht":10}'));
  perform tests.sc('PR41', 'Mois facturé : renvoyé', 'refusé : Ce mois est facturé : il ne change plus.', 'gerante', tests.maj('prestations/' || m || '_q1', '{"statut":"À recevoir","renvoi":{"motif":"x"}}'));
  -- Paiements
  f := '{"date":"' || j || '","sens":"decaissement","compte":"bq","montant":%s,"mode":"%s","facture":"p_' || m || '_%s"}';
  perform tests.sc('PR42', 'Paiement : trop élevé', 'refusé : Ce paiement dépasse le montant dû au prestataire pour ce mois.', 'assoc_recrut', tests.ins('tresorerie/p1', format(f, 300001, 'Virement', 'q1')));
  perform tests.sc('PR43', 'Paiement : mode refusé par le bailleur', 'refusé : Ce bailleur n''accepte pas ce mode de paiement.', 'assoc_recrut', tests.ins('tresorerie/p1', format(f, 300000, 'Chèque', 'q1')));
  perform tests.sc('PR44', 'Paiement : saisi', 'ok', 'assoc_recrut', tests.ins('tresorerie/p1', format(f, 300000, 'Virement', 'q1')));
  perform tests.sc('PR45', 'Paiement : en double', 'refusé : Ce paiement dépasse le montant dû au prestataire pour ce mois.', 'assoc_recrut', tests.ins('tresorerie/p2', format(f, 1, 'Virement', 'q1')));
  perform tests.sc('PR46', 'Décharge avant la validation du paiement', 'refusé : La décharge se signe après le paiement, une fois celui-ci validé.', 'assoc_recrut', tests.maj('prestations/' || m || '_q1', format('{"decharge":{"le":"%s","ref":"D1"}}', j)));
  perform tests.sc('PR47', 'Paiement : validé par la gérante', 'ok', 'gerante', tests.maj('tresorerie/p1', '{"statut":"Validée"}'));
  perform tests.sc('PR48', 'Décharge classée', 'ok', 'assoc_recrut', tests.maj('prestations/' || m || '_q1', format('{"decharge":{"le":"%s","ref":"D1"}}', j)));
  perform tests.sc('PR49', 'Personne payée : paiement saisi', 'ok', 'assoc_recrut', tests.ins('tresorerie/p3', format(f, 300000, 'Virement', 'q3')));
  perform tests.sc('PR50', 'Personne payée : valide son paiement', 'refusé : La personne payée ne valide pas son propre paiement.', 'direction', tests.maj('tresorerie/p3', '{"statut":"Validée"}'));
  perform tests.sc('PR51', 'Personne payée : paiement validé par la gérante', 'ok', 'gerante', tests.maj('tresorerie/p3', '{"statut":"Validée"}'));
  perform tests.sc('PR52', 'Prestataire avec des mois : supprimé', 'refusé : Ce prestataire a des mois enregistrés : indiquez sa date de fin au lieu de le supprimer.', 'gerante', $q$delete from academie.docs where path='prestataires/q1' returning 'ok'$q$);
end $do$;
