-- Scénarios des circuits de validation (migration 20261227090000). Données fictives, montants inventés ;
-- « assoc_recrut » a la section comptabilite. tests.sc, tests.maj, tests.ins : scenarios_bailleurs.sql.
create function tests.il_y_a(n int) returns text language sql stable as $$
  -- date située n jours ouvrables avant aujourd'hui
  select max(j)::date::text from generate_series(academie_prive.aujourdhui() - 60, academie_prive.aujourdhui(), interval '1 day') j
  where academie_prive.jours_ouvrables(j::date, academie_prive.aujourdhui()) >= n
$$;
update academie.docs set data = (data - 'clotureAu') || '{"regles":{"paliers":[{"jusqua":50000,"qui":"comptable"},{"jusqua":300000,"qui":"direction"},{"qui":"gerante"}],"especesMax":50000,"offresDes":400000,"offresNb":2,"contestation":5,"doubleDes":350000,"pieces":[],"bailleurs":[{"id":"b2","nom":"Fondation fictive","programme":"Beta"}]}}'::jsonb where path = 'compta/main';
insert into academie.docs (path, data) values ('leaves/w1', format('{"cid":"C06","type":"Congé annuel","from":"2027-05-03","to":"2027-05-07","createdAt":"%sT08:00:00.000Z"}', tests.il_y_a(1))::jsonb),
  ('leaves/w2', format('{"cid":"C06","type":"Congé annuel","from":"2027-06-07","to":"2027-06-11","createdAt":"%sT08:00:00.000Z"}', tests.il_y_a(5))::jsonb),
  ('leaves/w3', format('{"cid":"C01","type":"Congé annuel","from":"2027-07-05","to":"2027-07-09","createdAt":"%sT08:00:00.000Z"}', tests.il_y_a(1))::jsonb),
  ('leaves/w4', format('{"cid":"C02","type":"Congé annuel","from":"2027-08-02","to":"2027-08-06","createdAt":"%sT08:00:00.000Z"}', tests.il_y_a(1))::jsonb),
  ('rh/C04', '{"cid":"C04","type":"Contrat à durée déterminée","start":"2026-01-01","end":"2027-06-30","remuneration":"100"}'),
  ('rh/C08', '{"cid":"C08","type":"","poste":"Stagiaire"}'),
  ('rh/C07', '{"cid":"C07","type":"Contrat à durée déterminée","start":"2026-01-01","end":"2026-11-30","remuneration":"100","decision":"Renouveler","renewForme":"CDD","renewMois":6,"renewedTo":"2027-05-31","renewType":"Contrat à durée déterminée","decidePar":"Personne C01","decideRole":"Gérante","decideLe":"2026-11-01"}'),
  ('evaluations/w1', '{"cid":"C01","reviewer":"C02","cycle":"2026-12","statut":"Examiné en comité","verso":{"notes":{"a":{"n":3},"b":{"n":3},"c":{"n":2},"d":{"n":4}}},"comite":{"decision":"Développement"}}'),
  ('evaluations/z1', '{"cid":"C06","reviewer":"C05","cycle":"2027-06","statut":"Examiné en comité","verso":{"notes":{"a":{"n":3},"b":{"n":3},"c":{"n":2},"d":{"n":4}}},"comite":{"decision":"Développement"}}'),
  ('rh/C05', '{"cid":"C05","type":"","remuneration":"100"}'),
  ('paie/C06_2026-10', '{"cid":"C06","mois":"2026-10","kind":"bulletin","statut":"Validé","totals":{"net":120000}}'),
  ('paie/C07_2026-10', '{"cid":"C07","mois":"2026-10","kind":"bulletin","statut":"Brouillon","totals":{"net":80000}}'),
  ('paie/C10_2026-10', '{"cid":"C10","mois":"2026-10","kind":"honoraires","statut":"Validé","totals":{"net":70000}}')
on conflict (path) do update set data = excluded.data;
insert into academie.docs (path, data) select 'prestataires/z' || n, format('{"nom":"Personne reliée","initiales":"PR","fonction":"Coach","categorie":"632","mode":"Virement","montant":400000,"cid":"%s","accord":{"montant":400000}}', c)::jsonb
  from (values (1, 'C02'), (2, 'C01')) v(n, c);
insert into academie.docs (path, data) select 'prestations/2026-11_z' || n, format('{"mois":"2026-11","prestataire":"z%s","nom":"Personne reliée","montant":400000,"forfait":400000,"categorie":"632","mode":"Virement","statut":"Facturé"}', n)::jsonb from generate_series(1, 2) n;
insert into academie.docs (path, data) select 'factures/p_2026-11_z' || n, format('{"type":"fournisseur","tiers":"Personne reliée","numero":"PR%s","date":"2026-12-20","echeance":"2026-12-20","ht":400000,"tva":0,"categorie":"632","prestation":"2026-11_z%1$s"}', n)::jsonb from generate_series(1, 2) n;

do $do$
declare
  j text := tests.auj(); op text; a text; k text; pr text;
begin
  op := format('{"date":"%s","sens":"decaissement","compte":"bq","montant":%%s,"categorie":"622","mode":"Virement","libelle":"Loyer"}', j);
  -- ---------- Paiements ----------
  perform tests.sc('W01', 'Paiement : saisi', 'ok', 'assoc_recrut', tests.ins('tresorerie/w1', format(op, 100000)));
  perform tests.sc('W02', 'Paiement : la direction signe', 'À valider', 'direction', $q$update academie.docs set data = data || '{"statut":"Validée"}' where path='tresorerie/w1' returning data->>'statut'$q$);
  perform tests.sc('W03', 'Paiement : la même personne signe deux fois', 'refusé : Vous avez déjà signé cette opération : une autre signature est attendue.', 'direction', tests.maj('tresorerie/w1', '{"statut":"Validée"}'));
  perform tests.sc('W04', 'Paiement : la gérante valide', 'Validée', 'gerante', $q$update academie.docs set data = data || '{"statut":"Validée"}' where path='tresorerie/w1' returning data->>'statut'$q$);
  perform tests.sc('W05', 'Paiement de la gérante : saisi', 'ok', 'gerante', tests.ins('tresorerie/w2', format(op, 100000)));
  perform tests.sc('W06', 'Paiement de la gérante : elle ne le valide pas', 'refusé : Double validation : une autre personne que celle qui a saisi doit valider.', 'gerante', tests.maj('tresorerie/w2', '{"statut":"Validée"}'));
  perform tests.sc('W07', 'Paiement de la gérante : validé par la direction', 'Validée', 'direction', $q$update academie.docs set data = data || '{"statut":"Validée"}' where path='tresorerie/w2' returning data->>'statut'$q$);
  perform tests.sc('W08', 'Double signature : saisi par la comptabilité', 'ok', 'assoc_recrut', tests.ins('tresorerie/w3', format(op, 350001)));
  perform tests.sc('W09', 'Double signature : la gérante seule ne suffit pas', 'À valider', 'gerante', $q$update academie.docs set data = data || '{"statut":"Validée"}' where path='tresorerie/w3' returning data->>'statut'$q$);
  perform tests.sc('W10', 'Opération signée : montant changé', 'refusé : Seule la personne qui a saisi cette opération la modifie, avant toute signature. Refusez-la avec un motif pour la faire corriger.', 'assoc_recrut', tests.maj('tresorerie/w3', '{"montant":350002}'));
  perform tests.sc('W11', 'Double signature : direction', 'Validée', 'direction', $q$update academie.docs set data = data || '{"statut":"Validée"}' where path='tresorerie/w3' returning data->>'statut'$q$);
  perform tests.sc('W13', 'Double signature : saisi par la direction', 'ok', 'direction', tests.ins('tresorerie/w4', format(op, 400000)));
  perform tests.sc('W14', 'Double signature : la saisie de la direction compte', 'Validée', 'gerante', $q$update academie.docs set data = data || '{"statut":"Validée"}' where path='tresorerie/w4' returning data->>'statut'$q$);
  perform tests.sc('W15', 'Signatures écrites par le navigateur : ignorées', '0', 'assoc_recrut', $q$insert into academie.docs(path,data) values ('tresorerie/w5', '{"date":"2026-12-20","sens":"decaissement","compte":"bq","montant":10,"categorie":"622","mode":"Virement","signatures":[{"par":"x","role":"Gérante"}]}') returning jsonb_array_length(data->'signatures')::text$q$);
  perform tests.sc('W16', 'Refus sans motif', 'refusé : Indiquez le motif du refus.', 'gerante', tests.maj('tresorerie/w5', '{"statut":"Refusée"}'));
  perform tests.sc('W17', 'Refus par la comptabilité', 'refusé : Une opération est refusée par la gérante ou la direction.', 'assoc_recrut', tests.maj('tresorerie/w5', '{"statut":"Refusée","refus":{"motif":"x"}}'));
  perform tests.sc('W18', 'Suppression par une autre personne', 'refusé : Une opération en attente se refuse avec un motif ; seule la personne qui l''a saisie la supprime, avant toute signature.', 'gerante', $q$delete from academie.docs where path='tresorerie/w5' returning 'ok'$q$);
  perform tests.sc('W19', 'Refus avec motif : montant inchangé, auteur inscrit', '10 00000000-0000-4000-8000-000000000001', 'gerante', $q$update academie.docs set data = data || '{"statut":"Refusée","montant":99,"refus":{"motif":"Pièce illisible"}}' where path='tresorerie/w5' returning (data->>'montant') || ' ' || (data->'refus'->>'par')$q$);
  perform tests.sc('W20', 'Opération refusée : reprise', 'refusé : Une opération refusée ne change plus : saisissez-la de nouveau.', 'assoc_recrut', tests.maj('tresorerie/w5', '{"statut":"À valider"}'));
  perform tests.sc('W21', 'Opération refusée : supprimée', 'refusé : Une opération en attente se refuse avec un motif ; seule la personne qui l''a saisie la supprime, avant toute signature.', 'assoc_recrut', $q$delete from academie.docs where path='tresorerie/w5' returning 'ok'$q$);
  perform tests.sc('W22', 'Virement vers la caisse : attend une validation', 'À valider', 'assoc_recrut', format($q$insert into academie.docs(path,data) values ('tresorerie/w6', '{"date":"%s","sens":"virement","compte":"bq","vers":"ca","montant":5000}') returning data->>'statut'$q$, j));
  perform tests.sc('W23', 'Annulation d''un paiement validé : attend une validation', 'À valider', 'assoc_recrut', format($q$insert into academie.docs(path,data) values ('tresorerie/w7', '{"date":"%s","sens":"encaissement","compte":"bq","montant":100000,"categorie":"622","libelle":"Loyer","annule":"w1"}') returning data->>'statut'$q$, j));
  perform tests.sc('W24', 'Annulation : validée par la gérante', 'Validée', 'gerante', $q$update academie.docs set data = data || '{"statut":"Validée"}' where path='tresorerie/w7' returning data->>'statut'$q$);
  perform tests.sc('W25', 'Encaissement ordinaire : validé à la saisie', 'Validée', 'assoc_recrut', format($q$insert into academie.docs(path,data) values ('tresorerie/w8', '{"date":"%s","sens":"encaissement","compte":"bq","montant":100000,"categorie":"706","libelle":"Client"}') returning data->>'statut'$q$, j));

  -- ---------- Services et paie ----------
  perform tests.sc('W30', 'Service payé directement', 'refusé : Un service se paie sur un achat autorisé ou sur le mois validé d''un prestataire : passez par Achats ou Prestataires.', 'assoc_recrut', tests.ins('tresorerie/x1', replace(format(op, 1000), '"622"', '"632"')));
  perform tests.sc('W31', 'Facture de service sans achat', 'refusé : La facture d''un service se rattache à un achat autorisé, ou au mois validé d''un prestataire.', 'assoc_recrut', tests.ins('factures/x1', format('{"type":"fournisseur","numero":"S1","tiers":"Agence fictive","date":"%s","echeance":"%1$s","ht":1000,"tva":0,"categorie":"627"}', j)));
  perform tests.sc('W32', 'Salaires : sans mois de paie', 'refusé : Indiquez le mois de paie de ce règlement.', 'assoc_recrut', tests.ins('tresorerie/x1', replace(format(op, 1000), '"622"', '"422"')));
  perform tests.sc('W33', 'Salaires : au-dessus des bulletins validés', 'refusé : Ce règlement dépasse les bulletins validés de ce mois : faites d''abord valider la paie.', 'assoc_recrut', tests.ins('tresorerie/x1', replace(format(op, 120001), '"622"', '"422","mois":"2026-10"')));
  perform tests.sc('W34', 'Salaires : bulletins validés', 'ok', 'assoc_recrut', tests.ins('tresorerie/x1', replace(format(op, 120000), '"622"', '"422","mois":"2026-10"')));
  perform tests.sc('W35', 'Salaires : payés deux fois', 'refusé : Ce règlement dépasse les bulletins validés de ce mois : faites d''abord valider la paie.', 'assoc_recrut', tests.ins('tresorerie/x2', replace(format(op, 1), '"622"', '"422","mois":"2026-10"')));
  perform tests.sc('W36', 'Honoraires : bulletins validés du mois', 'ok', 'assoc_recrut', tests.ins('tresorerie/x3', replace(format(op, 70000), '"622"', '"40111","mois":"2026-10"')));
  perform tests.sc('W37', 'Écriture à la main sur la caisse', 'refusé : Une banque, une caisse ou un compte mobile money ne se mouvemente pas à la main : passez par Trésorerie.', 'assoc_recrut', tests.ins('ecritures/x1', format('{"date":"%s","libelle":"OD","lignes":[{"compte":"622","debit":10,"credit":0},{"compte":"571","debit":0,"credit":10}]}', j)));

  -- ---------- Achats ----------
  a := '{"objet":"Achat fictif","motif":"Besoin","categorie":"%s","mode":"Virement","montant":%s,"lignes":[{"lib":"Lot","qte":1,"pu":%2$s}],"offres":[%s],"derogation":"%s"}';
  perform tests.sc('W40', 'Demande de la gérante', 'ok', 'gerante', tests.ins('achats/w1', format(a, '632', 320000, '', '')));
  perform tests.sc('W41', 'Demande de la gérante : elle ne l''autorise pas', 'refusé : Double validation : une personne qui a préparé ou modifié la demande ne l''autorise pas. Celle de la gérante revient à la direction.', 'gerante', tests.maj('achats/w1', '{"statut":"Autorisée"}'));
  perform tests.sc('W42', 'Demande de la gérante : autorisée par la direction, au-dessus de son palier', 'ok', 'direction', tests.maj('achats/w1', '{"statut":"Autorisée"}'));
  perform tests.sc('W43', 'Commande par la direction', 'ok', 'direction', tests.maj('achats/w1', format('{"statut":"Commandée","commande":{"date":"%s"}}', j)));
  k := format('{"statut":"Reçue","reception":{"date":"%s","conforme":true}}', j);
  perform tests.sc('W44', 'Réception par la personne qui a autorisé', 'refusé : La réception revient à une personne qui n''a ni autorisé l''achat ni passé la commande, sauf dérogation écrite de la gérante.', 'direction', tests.maj('achats/w1', k));
  perform tests.sc('W45', 'Réception par une autre personne', 'ok', 'assoc_recrut', tests.maj('achats/w1', k));
  pr := format('{"date":"%s","sens":"decaissement","compte":"bq","montant":320000,"mode":"Virement","achat":"w1","categorie":"632"}', j);
  perform tests.sc('W46', 'Paiement préparé par la personne qui a réceptionné', 'refusé : La personne qui a réceptionné l''achat ne prépare pas son paiement.', 'assoc_recrut', tests.ins('tresorerie/y1', pr));
  perform tests.sc('W47', 'Service payé sur son achat', 'ok', 'direction', tests.ins('tresorerie/y1', pr));
  perform tests.sc('W48', 'Pièce classée', 'ok', 'assoc_recrut', tests.maj('achats/w1', '{"pieces":{"Facture":{"ref":"F12"}}}'));
  perform tests.sc('W49', 'Service : paiement validé', 'Validée', 'gerante', $q$update academie.docs set data = data || '{"statut":"Validée"}' where path='tresorerie/y1' returning data->>'statut'$q$);
  perform tests.sc('W50', 'Achat payé : pièce retirée', 'refusé : Cet achat est payé : les pièces classées ne se retirent plus et ne changent plus. Vous pouvez en ajouter.', 'gerante', tests.maj('achats/w1', '{"pieces":{}}'));
  perform tests.sc('W51', 'Achat payé : pièce ajoutée', 'ok', 'assoc_recrut', tests.maj('achats/w1', '{"pieces":{"Facture":{"ref":"F12"},"Bon de livraison":{"ref":"B3"}}}'));
  -- Délai de contestation
  perform tests.sc('W55', 'Achat à deux offres', 'ok', 'assoc_recrut', tests.ins('achats/w2', replace(format(a, '6055', 400000, '{"fournisseur":"A","montant":400000},{"fournisseur":"B","montant":410000}', ''), '"derogation"', '"retenue":0,"derogation"')));
  perform tests.sc('W56', 'Achat à deux offres : autorisé', 'ok', 'gerante', tests.maj('achats/w2', '{"statut":"Autorisée","pieces":{"PV comparatif":{"ref":"PV 1"}}}'));
  perform tests.sc('W57', 'Commande sans avis aux soumissionnaires', 'refusé : Indiquez la date de l''avis envoyé aux soumissionnaires, après l''autorisation.', 'assoc_recrut', tests.maj('achats/w2', format('{"statut":"Commandée","commande":{"date":"%s"}}', j)));
  perform tests.sc('W58', 'Commande le jour de l''avis', 'refusé : Le délai de contestation court encore : 5 jours ouvrables après l''avis aux soumissionnaires.', 'assoc_recrut', tests.maj('achats/w2', format('{"statut":"Commandée","commande":{"date":"%s","avis":"%1$s"}}', j)));
  update academie.docs set data = jsonb_set(data, '{autoriseLe}', to_jsonb(tests.il_y_a(8) || 'T08:00:00.000Z')) where path = 'achats/w2';
  perform tests.sc('W59', 'Avis antérieur à l''autorisation', 'refusé : Indiquez la date de l''avis envoyé aux soumissionnaires, après l''autorisation.', 'assoc_recrut', tests.maj('achats/w2', format('{"statut":"Commandée","commande":{"date":"%s","avis":"%s"}}', j, tests.il_y_a(9))));
  perform tests.sc('W60', 'Commande après le délai', 'ok', 'assoc_recrut', tests.maj('achats/w2', format('{"statut":"Commandée","commande":{"date":"%s","avis":"%s"}}', j, tests.il_y_a(6))));
  perform tests.sc('W61', 'Réception par la gérante, qui a autorisé, sans motif', 'refusé : La réception revient à une personne qui n''a ni autorisé l''achat ni passé la commande, sauf dérogation écrite de la gérante.', 'gerante', tests.maj('achats/w2', k));
  perform tests.sc('W62', 'Réception par la gérante, dérogation écrite', 'ok', 'gerante', tests.maj('achats/w2', format('{"statut":"Reçue","reception":{"date":"%s","conforme":true,"derogation":"Site isolé"}}', j)));
  perform tests.sc('W63', 'Dérogation de la gérante sur sa propre demande', 'ok', 'gerante', tests.ins('achats/w3', format(a, '6055', 450000, '', 'Urgence')));
  perform tests.sc('W64', 'Dérogation de la gérante : la direction vise', 'refusé : Choisissez l''offre retenue.', 'direction', tests.maj('achats/w3', '{"statut":"Autorisée"}'));

  -- ---------- Honoraires ----------
  perform tests.sc('W70', 'Honoraires relevés par la comptabilité : en attente', '390000 300000', 'assoc_recrut', $q$update academie.docs set data = data || '{"montant":390000}' where path='prestataires/q1' returning (data->>'montant') || ' ' || (data->'accord'->>'montant')$q$);
  perform tests.sc('W71', 'Mois ouvert pendant l''attente : ancien montant', '300000', 'assoc_recrut', format($q$insert into academie.docs(path,data) values ('prestations/%1$s_q1', '{"mois":"%1$s","prestataire":"q1"}') returning data->>'montant'$q$, left(j, 7)));
  perform tests.sc('W72', 'Honoraires refusés : retour au montant validé', '300000 Hors budget', 'gerante', $q$update academie.docs set data = data || '{"refusHonoraires":{"motif":"Hors budget"}}' where path='prestataires/q1' returning (data->>'montant') || ' ' || (data->'refusHonoraires'->>'motif')$q$);
  perform tests.sc('W73', 'Honoraires relevés et validés par la direction', '390000 300000', 'direction', $q$update academie.docs set data = data || '{"montant":390000,"accord":{"montant":390000}}' where path='prestataires/q1' returning (data->>'montant') || ' ' || (data->'accord'->>'montant')$q$);

  -- ---------- Contrats ----------
  perform tests.sc('W80', 'Contrat : rémunération fixée par RH', 'refusé : La rémunération est fixée par la gérante ou la direction.', 'rh', tests.maj('rh/C08', '{"remuneration":"5"}'));
  perform tests.sc('W81', 'Contrat : fiche complétée par RH, sans rémunération', 'ok', 'rh', tests.maj('rh/C08', '{"type":"Convention de stage","start":"2027-01-04","end":"2027-06-30","lieu":"Siège"}'));
  perform tests.sc('W82', 'Contrat : date de fin repoussée par RH', 'refusé : Le type, les dates et le mode de paie d''un contrat enregistré sont modifiés par la gérante ou la direction.', 'rh', tests.maj('rh/C08', '{"end":"2027-12-31"}'));
  perform tests.sc('W83', 'Contrat : renouvelé par RH', 'refusé : La suite d''un contrat est décidée par la gérante ou la direction.', 'rh', tests.maj('rh/C08', '{"decision":"Renouveler","renewedTo":"2027-12-31"}'));
  perform tests.sc('W84', 'Contrat : son propre contrat', 'refusé : Votre contrat est modifié par une autre personne : la gérante ou la direction.', 'rh', tests.maj('rh/C04', '{"remuneration":"900"}'));
  perform tests.sc('W85', 'Contrat : décidé par la direction, auteur inscrit par la base', 'Personne C02 Direction', 'direction', $q$update academie.docs set data = data || '{"decision":"Renouveler","renewForme":"CDD","renewMois":6,"renewedTo":"2027-12-31","decidePar":"Personne C01","decideRole":"Gérante"}' where path='rh/C04' returning (data->>'decidePar') || ' ' || (data->>'decideRole')$q$);
  perform tests.sc('W87', 'Contrat : nouvelle période enregistrée par RH', 'ok', 'rh', format('update academie.docs set data = %L::jsonb where path=''rh/C07'' returning ''ok''', (select academie_prive.contrat_au(data, academie_prive.aujourdhui()) || '{"lieu":"Bureau"}' from academie.docs where path = 'rh/C07')));
  perform tests.sc('W88', 'Contrat : supprimé par RH', 'refusé : Un contrat ne se supprime pas sans la gérante ou la direction.', 'rh', $q$delete from academie.docs where path='rh/C07' returning 'ok'$q$);

  -- ---------- Congés ----------
  perform tests.sc('W90', 'Congé : la gérante avant le délai', 'refusé : Le manager direct décide d''abord : la gérante prend le relais après 3 jours ouvrables sans réponse.', 'gerante', tests.ins('leavedecisions/w1', '{"status":"Approuvée"}'));
  perform tests.sc('W91', 'Congé : la gérante prend le relais, auteur inscrit par la base', 'Personne C01', 'gerante', $q$insert into academie.docs(path,data) values ('leavedecisions/w2', '{"status":"Approuvée","par":"x"}') returning data->>'par'$q$);
  perform tests.sc('W92', 'Congé décidé : dates changées par RH', 'refusé : Cette demande de congé a déjà reçu une décision : elle ne change plus. Déposez une nouvelle demande.', 'rh', tests.maj('leaves/w2', '{"to":"2027-06-30"}'));
  perform tests.sc('W93', 'Congé décidé : supprimé par RH', 'refusé : Cette demande de congé a déjà reçu une décision : elle ne change plus. Déposez une nouvelle demande.', 'rh', $q$delete from academie.docs where path='leaves/w2' returning 'ok'$q$);
  perform tests.sc('W94', 'Décision effacée par RH', 'refusé : Une décision de congé ne s''efface pas.', 'rh', $q$delete from academie.docs where path='leavedecisions/w2' returning 'ok'$q$);
  perform tests.sc('W95', 'Congé de la gérante : elle ne décide pas', 'refusé : new row violates row-level security policy for table "docs"', 'gerante', tests.ins('leavedecisions/w3', '{"status":"Approuvée"}'));
  perform tests.sc('W96', 'Congé de la gérante : la direction décide', 'ok', 'direction', tests.ins('leavedecisions/w3', '{"status":"Approuvée"}'));
  perform tests.sc('W97', 'Congé de la direction : la gérante décide', 'ok', 'gerante', tests.ins('leavedecisions/w4', '{"status":"Refusée","comment":"Clôture"}'));

  -- ---------- Évaluations, documents, paie ----------
  perform tests.sc('W100', 'Évaluation de la gérante : close par la direction', 'oui', 'direction', $q$update academie.docs set data = data || '{"statut":"Clos et signé"}' where path='evaluations/w1' returning case when data->'signe' ? 'direction' and not data->'signe' ? 'gerante' then 'oui' else 'non' end$q$);
  perform tests.sc('W101', 'Bulletin validé non numéroté : supprimé par RH', 'refusé : Un bulletin validé ne se supprime pas : repassez-le d''abord en brouillon.', 'rh', $q$delete from academie.docs where path='paie/C06_2026-10' returning 'ok'$q$);
  perform tests.sc('W102', 'Brouillon de bulletin : supprimé', 'ok', 'rh', $q$delete from academie.docs where path='paie/C07_2026-10' returning 'ok'$q$);

  -- ---------- Historique ----------
  perform tests.sc('W110', 'Historique : ligne inventée par le navigateur', 'refusé : L''historique des décisions est tenu par la base.', 'gerante', $q$update academie.docs set data = jsonb_set(data, '{e,faux}', '{"type":"paiement","objet":"x"}') where path='validations/00000000-0000-4000-8000-000000000001' returning 'ok'$q$);
  perform tests.sc('W111', 'Historique : circuits couverts', 'achat,conge,evaluation,paiement,prestataire', 'gerante', $q$select string_agg(distinct e.value->>'type', ',' order by e.value->>'type') from academie.docs d, jsonb_each(d.data->'e') e where d.path='validations/00000000-0000-4000-8000-000000000001' and e.value->>'type' in ('achat','conge','evaluation','paiement','prestataire')$q$);
  perform tests.sc('W112', 'Historique : la décision de renouvellement et son auteur', 'Personne C02', 'gerante', $q$select max(e.value->>'par') from academie.docs d, jsonb_each(d.data->'e') e where d.col='validations' and e.value->>'type'='renouvellement' and e.value->>'cid'='C04'$q$);
  perform tests.sc('W113', 'Historique : aucun montant de paiement', '0', 'gerante', $q$select count(*)::text from academie.docs d, jsonb_each(d.data->'e') e where d.col='validations' and e.value->>'type'='paiement' and (e.value->>'objet') || (e.value->>'detail') ~ '100000|35000[12]|400000'$q$);

  -- ---------- Seconde relecture : chemins détournés ----------
  perform tests.sc('W139', 'Paiement : saisi', 'ok', 'assoc_recrut', tests.ins('tresorerie/z0', '{"date": "2026-12-20", "sens": "decaissement", "compte": "bq", "montant": 1000, "mode": "Virement", "categorie": "622"}'));
  perform tests.sc('W140', 'Paiement : libellé repris par une autre personne', 'refusé : Seule la personne qui a saisi cette opération la modifie, avant toute signature. Refusez-la avec un motif pour la faire corriger.', 'direction', tests.maj('tresorerie/z0', '{"libelle":"x"}'));
  perform tests.sc('W141', 'Facture : enregistrée pour un client', 'ok', 'assoc_recrut', tests.ins('factures/z1', '{"type":"client","numero":"Z1","tiers":"Agence","date":"2026-12-20","echeance":"2026-12-20","ht":200000,"tva":0,"categorie":"632"}'));
  perform tests.sc('W142', 'Facture de client : payée', 'refusé : Une facture de client s''encaisse : elle ne se paie pas.', 'assoc_recrut', tests.ins('tresorerie/z1', '{"date": "2026-12-20", "sens": "decaissement", "compte": "bq", "montant": 1000, "mode": "Virement", "facture": "z1"}'));
  perform tests.sc('W143', 'Facture de client changée en facture de service', 'refusé : La facture d''un service se rattache à un achat autorisé, ou au mois validé d''un prestataire.', 'assoc_recrut', tests.maj('factures/z1', '{"type":"fournisseur"}'));
  perform tests.sc('W144', 'Avoir de service', 'ok', 'assoc_recrut', tests.ins('factures/z2', '{"type":"fournisseur","numero":"Z2","tiers":"Agence","date":"2026-12-20","echeance":"2026-12-20","ht":-1,"tva":0,"categorie":"632"}'));
  perform tests.sc('W145', 'Avoir changé en facture de service', 'refusé : La facture d''un service se rattache à un achat autorisé, ou au mois validé d''un prestataire.', 'assoc_recrut', tests.maj('factures/z2', '{"ht":200000}'));
  perform tests.sc('W146', 'Paie versée par une facture', 'refusé : La paie se verse depuis Trésorerie, avec son mois : elle ne passe pas par une facture.', 'assoc_recrut', tests.ins('factures/z3', '{"type":"fournisseur","numero":"Z3","tiers":"Agence","date":"2026-12-20","echeance":"2026-12-20","ht":200000,"tva":0,"categorie":"422"}'));
  perform tests.sc('W150', 'Paiement direct sur le compte 62', 'refusé : Choisissez une catégorie précise de la liste.', 'assoc_recrut', tests.ins('tresorerie/z62', '{"date": "2026-12-20", "sens": "decaissement", "compte": "bq", "montant": 1000, "mode": "Virement", "categorie": "62"}'));
  perform tests.sc('W151', 'Paiement direct sur le compte 401', 'refusé : Choisissez une catégorie précise de la liste.', 'assoc_recrut', tests.ins('tresorerie/z401', '{"date": "2026-12-20", "sens": "decaissement", "compte": "bq", "montant": 1000, "mode": "Virement", "categorie": "401"}'));
  perform tests.sc('W152', 'Paiement direct sur le compte 42', 'refusé : Choisissez une catégorie précise de la liste.', 'assoc_recrut', tests.ins('tresorerie/z42', '{"date": "2026-12-20", "sens": "decaissement", "compte": "bq", "montant": 1000, "mode": "Virement", "categorie": "42"}'));
  perform tests.sc('W153', 'Paiement direct sur le compte 661', 'refusé : Choisissez une catégorie précise de la liste.', 'assoc_recrut', tests.ins('tresorerie/z661', '{"date": "2026-12-20", "sens": "decaissement", "compte": "bq", "montant": 1000, "mode": "Virement", "categorie": "661"}'));
  perform tests.sc('W154', 'Paiement direct sur le compte 60', 'refusé : Choisissez une catégorie précise de la liste.', 'assoc_recrut', tests.ins('tresorerie/z60', '{"date": "2026-12-20", "sens": "decaissement", "compte": "bq", "montant": 1000, "mode": "Virement", "categorie": "60"}'));
  perform tests.sc('W155', 'Paiement direct : loyer', 'ok', 'assoc_recrut', tests.ins('tresorerie/z622', '{"date": "2026-12-20", "sens": "decaissement", "compte": "bq", "montant": 1000, "mode": "Virement", "categorie": "622"}'));
  perform tests.sc('W160', 'Paiement validé : refusé ensuite', 'refusé : Une opération validée ne se refuse plus : annulez-la par une opération inverse.', 'gerante', tests.maj('tresorerie/w2', '{"statut":"Refusée","refus":{"motif":"x"}}'));
  perform tests.sc('W161', 'Prestataire qui dirige : saisit son paiement', 'refusé : La personne payée ne saisit pas son propre paiement.', 'direction', tests.ins('tresorerie/pz1', '{"date": "2026-12-20", "sens": "decaissement", "compte": "bq", "montant": 400000, "mode": "Virement", "facture": "p_2026-11_z1"}'));
  perform tests.sc('W162', 'Prestataire qui dirige : paiement saisi par l''autre personne qui dirige', 'refusé : Le paiement d''une personne qui dirige est saisi par la comptabilité, puis signé par la gérante.', 'gerante', tests.ins('tresorerie/pz1', '{"date": "2026-12-20", "sens": "decaissement", "compte": "bq", "montant": 400000, "mode": "Virement", "facture": "p_2026-11_z1"}'));
  perform tests.sc('W163', 'Prestataire qui dirige : saisi par la comptabilité', 'ok', 'assoc_recrut', tests.ins('tresorerie/pz1', '{"date": "2026-12-20", "sens": "decaissement", "compte": "bq", "montant": 400000, "mode": "Virement", "facture": "p_2026-11_z1"}'));
  perform tests.sc('W164', 'Prestataire qui dirige : signe son paiement', 'refusé : La personne payée ne valide pas son propre paiement.', 'direction', tests.maj('tresorerie/pz1', '{"statut":"Validée"}'));
  perform tests.sc('W165', 'Prestataire qui dirige : l''autre signature suffit, même au-dessus du montant', 'Validée', 'gerante', $q$update academie.docs set data = data || '{"statut":"Validée"}' where path='tresorerie/pz1' returning data->>'statut'$q$);
  perform tests.sc('W171', 'Prestataire qui dirige : saisit son paiement', 'refusé : La personne payée ne saisit pas son propre paiement.', 'gerante', tests.ins('tresorerie/pz2', '{"date": "2026-12-20", "sens": "decaissement", "compte": "bq", "montant": 400000, "mode": "Virement", "facture": "p_2026-11_z2"}'));
  perform tests.sc('W172', 'Prestataire qui dirige : paiement saisi par l''autre personne qui dirige', 'refusé : Le paiement d''une personne qui dirige est saisi par la comptabilité, puis signé par la direction.', 'direction', tests.ins('tresorerie/pz2', '{"date": "2026-12-20", "sens": "decaissement", "compte": "bq", "montant": 400000, "mode": "Virement", "facture": "p_2026-11_z2"}'));
  perform tests.sc('W173', 'Prestataire qui dirige : saisi par la comptabilité', 'ok', 'assoc_recrut', tests.ins('tresorerie/pz2', '{"date": "2026-12-20", "sens": "decaissement", "compte": "bq", "montant": 400000, "mode": "Virement", "facture": "p_2026-11_z2"}'));
  perform tests.sc('W174', 'Prestataire qui dirige : signe son paiement', 'refusé : La personne payée ne valide pas son propre paiement.', 'gerante', tests.maj('tresorerie/pz2', '{"statut":"Validée"}'));
  perform tests.sc('W175', 'Prestataire qui dirige : l''autre signature suffit, même au-dessus du montant', 'Validée', 'direction', $q$update academie.docs set data = data || '{"statut":"Validée"}' where path='tresorerie/pz2' returning data->>'statut'$q$);
  perform tests.sc('W176', 'Prestataire : paiement une seconde fois après un encaissement sans annulation', 'ok', 'assoc_recrut', tests.ins('tresorerie/pz3', '{"date": "2026-12-20", "sens": "encaissement", "compte": "bq", "montant": 400000, "facture": "p_2026-11_z1"}'));
  perform tests.sc('W177', 'Prestataire : second paiement du même mois', 'refusé : Ce paiement dépasse le montant dû au prestataire pour ce mois.', 'assoc_recrut', tests.ins('tresorerie/pz4', '{"date": "2026-12-20", "sens": "decaissement", "compte": "bq", "montant": 400000, "mode": "Virement", "facture": "p_2026-11_z1"}'));
  perform tests.sc('W178', 'Prestataire : compte relié retiré par la direction', 'refusé : Le compte relié à cette personne est changé par la gérante.', 'direction', tests.maj('prestataires/z1', '{"cid":""}'));
  perform tests.sc('W180', 'Bulletin validé : mois déplacé', 'refusé : Un bulletin garde la personne et le mois de sa référence.', 'rh', tests.maj('paie/C06_2026-10', '{"mois":"2026-11"}'));
  perform tests.sc('W181', 'Demande de la direction', 'ok', 'direction', tests.ins('achats/z1', format(a, '6055', 200000, '', '')));
  perform tests.sc('W182', 'Demande reprise par la comptabilité', 'ok', 'assoc_recrut', tests.maj('achats/z1', '{"objet":"Autre objet"}'));
  perform tests.sc('W183', 'Demande reprise : la direction ne l''autorise toujours pas', 'refusé : Double validation : une personne qui a préparé ou modifié la demande ne l''autorise pas. Celle de la gérante revient à la direction.', 'direction', tests.maj('achats/z1', '{"statut":"Autorisée"}'));
  perform tests.sc('W184', 'Demande reprise : auteurs effacés par le navigateur', 'refusé : Double validation : une personne qui a préparé ou modifié la demande ne l''autorise pas. Celle de la gérante revient à la direction.', 'direction', tests.maj('achats/z1', '{"statut":"Autorisée","auteurs":[]}'));
  perform tests.sc('W185', 'Demande reprise : la gérante autorise', 'ok', 'gerante', tests.maj('achats/z1', '{"statut":"Autorisée"}'));
  perform tests.sc('W186', 'Dérogation écrite alors que les offres sont réunies', 'ok', 'assoc_recrut', tests.ins('achats/z2', replace(format(a, '6055', 400000, '{"fournisseur":"A","montant":400000},{"fournisseur":"B","montant":410000}', 'Urgence'), '"derogation"', '"retenue":0,"derogation"')));
  perform tests.sc('W187', 'Dérogation sans objet : autorisé', 'ok', 'gerante', tests.maj('achats/z2', '{"statut":"Autorisée","pieces":{"PV comparatif":{"ref":"PV 2"}}}'));
  perform tests.sc('W188', 'Dérogation sans objet : le délai de contestation reste dû', 'refusé : Indiquez la date de l''avis envoyé aux soumissionnaires, après l''autorisation.', 'assoc_recrut', tests.maj('achats/z2', format('{"statut":"Commandée","commande":{"date":"%s"}}', j)));
  perform tests.sc('W190', 'Congé décidé par la gérante : renversé par le manager', 'refusé : Une autre personne a déjà décidé de cette demande.', 'direction', tests.maj('leavedecisions/w2', '{"status":"Refusée"}'));
  perform tests.sc('W191', 'Congé : date de dépôt donnée par la base', 'oui', 'rh', $q$insert into academie.docs(path,data) values ('leaves/z1', '{"cid":"C06","type":"Congé annuel","from":"2027-09-06","to":"2027-09-10","createdAt":"2026-01-01T00:00:00Z"}') returning case when left(data->>'createdAt', 10) = academie_prive.aujourdhui()::text then 'oui' else 'non' end$q$);
  perform tests.sc('W192', 'Évaluation : notes effacées avant la clôture', 'refusé : Le 1x1 se confirme avec les quatre notes convenues.', 'rh', tests.maj('evaluations/z1', '{"verso":{}}'));
  perform tests.sc('W193', 'Évaluation : supprimée après le 1x1', 'refusé : Une évaluation ne se supprime plus après le 1x1, et personne ne supprime la sienne.', 'rh', $q$delete from academie.docs where path='evaluations/z1' returning 'ok'$q$);
  perform tests.sc('W194', 'Contrat sans type mais rémunéré : supprimé par RH', 'refusé : Un contrat ne se supprime pas sans la gérante ou la direction.', 'rh', $q$delete from academie.docs where path='rh/C05' returning 'ok'$q$);
  -- ---------- Clôture ----------
  perform tests.sc('W120', 'Clôture par la direction', 'refusé : La gérante clôt la période, après avoir relu le rapprochement et la balance.', 'direction', tests.maj('compta/main', '{"clotureAu":"2026-08-31"}'));
end $do$;

-- La personne déléguée (senior, C05) ne valide pas un document qui la concerne.
insert into academie.docs (path, data) values ('delegation/w1', format('{"uid":"00000000-0000-4000-8000-000000000005","cid":"C05","nom":"Personne C05","fonction":"Senior Associate","debut":"%s","fin":"2999-01-01","image":false,"revoqueLe":""}', tests.auj())::jsonb);
insert into academie.docs (path, data) values ('edites/SS-RH-2026-050', '{"ref":"SS/RH/2026/050","type":"travail","cid":"C05","nom":"Personne C05","statut":"attente","html":"<p>x</p><!--sig:attestation--><b>Personne C01</b>Gérante<!--/sig-->","prepare":{"uid":"00000000-0000-4000-8000-000000000004"}}');
select tests.sc('W130', 'Délégation : document qui concerne la personne déléguée', 'refusé : Par délégation, vous ne validez ni un document que vous avez préparé, ni un document qui vous concerne : il revient à la gérante.', 'senior', tests.maj('edites/SS-RH-2026-050', '{"statut":"valide"}'));
