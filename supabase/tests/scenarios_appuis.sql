-- Scénarios des preuves et des allègements (migration 20261228090000). Données fictives, montants inventés ;
-- « assoc_recrut » a la section comptabilite. tests.sc, tests.maj, tests.ins, tests.il_y_a : scénarios précédents.
delete from academie.docs where col = 'tresorerie';
update academie.docs set data = (data - 'clotureAu') || '{"comptes":[{"id":"bq","nom":"Banque","num":"521","solde":1000000,"du":"2026-07-01"},{"id":"ca","nom":"Caisse","num":"571","solde":100000,"du":"2026-07-01"},{"id":"pr","nom":"Compte dédié","num":"5211","solde":500000,"du":"2026-07-01","projet":"Beta"}],"regles":{"paliers":[{"jusqua":50000,"qui":"comptable"},{"jusqua":300000,"qui":"direction"},{"qui":"gerante"}],"especesMax":50000,"offresDes":400000,"offresNb":3,"contestation":5,"pieces":[],"bailleurs":[{"id":"b2","nom":"Fondation fictive","programme":"Beta, Gamma"},{"id":"b3","nom":"Agence fictive","programme":"Delta","menues":10000},{"id":"b4","nom":"Fonds clos","programme":"Epsilon","menues":10000,"suspendu":true}]}}'::jsonb where path = 'compta/main';
insert into academie.docs (path, data) values
  ('paie/C10_2026-09', '{"cid":"C10","mois":"2026-09","kind":"honoraires","statut":"Validé","totals":{"net":70000}}'),
  ('paie/C10_2026-08', '{"cid":"C10","mois":"2026-08","kind":"honoraires","statut":"Brouillon","preparePar":"00000000-0000-4000-8000-000000000004","totals":{"net":70000}}'),
  ('paie/C11_2026-09', '{"cid":"C11","mois":"2026-09","kind":"bulletin","statut":"Validé","totals":{"net":70000}}'),
  ('prestataires/v1', '{"nom":"Coach relié","initiales":"CR","fonction":"Coach","categorie":"632","mode":"Virement","montant":90000,"du":"2026-07-01","cid":"C10","accord":{"montant":90000}}'),
  ('prestataires/v3', '{"nom":"Salarié relié","initiales":"SR","fonction":"Coach","categorie":"632","mode":"Virement","montant":90000,"du":"2026-07-01","cid":"C11","accord":{"montant":90000}}')
on conflict (path) do update set data = excluded.data;
insert into academie.docs (path, data) select 'prestataires/v2', format('{"nom":"%s","initiales":"CN","fonction":"Coach","categorie":"632","mode":"Virement","montant":90000,"du":"2026-07-01","accord":{"montant":90000}}', upper(data->>'nom'))::jsonb from academie.docs where path = 'team/C10';

do $do$
declare j text := tests.auj(); m text; a text; pv text := '{"PV comparatif":{"ref":"PV 7"}}'; r text;
begin
  -- ---------- Menues dépenses ----------
  m := format('{"date":"%s","sens":"decaissement","compte":"ca","montant":%%s,"categorie":"%%s","mode":"Espèces","libelle":"Ramette","piece":"Reçu 4","menue":true,"projet":"%%s"}', j);
  perform tests.sc('X01', 'Menue dépense sans montant fixé', 'refusé : La gérante n''a pas fixé de montant pour les menues dépenses : passez par Achats.', 'assoc_recrut', tests.ins('tresorerie/m1', format(m, 15000, '6055', '')));
  perform tests.sc('X02', 'Montant fixé par la direction', 'refusé : Seule la gérante change les règles d''achat et de paiement.', 'direction', $q$update academie.docs set data = jsonb_set(data, '{regles,menues}', '25000') where path='compta/main' returning 'ok'$q$);
  perform tests.sc('X03', 'Montant fixé par la gérante', 'ok', 'gerante', $q$update academie.docs set data = jsonb_set(data, '{regles,menues}', '25000') where path='compta/main' returning 'ok'$q$);
  perform tests.sc('X04', 'Menue dépense : saisie, attend une signature', 'À valider', 'assoc_recrut', replace(tests.ins('tresorerie/m1', format(m, 15000, '6055', '')), '''ok''', 'data->>''statut'''));
  perform tests.sc('X05', 'Menue dépense : la gérante signe', 'Validée', 'gerante', replace(tests.maj('tresorerie/m1', '{"statut":"Validée"}'), '''ok''', 'data->>''statut'''));
  perform tests.sc('X06', 'Menue dépense : partagée le même jour', 'refusé : Avec les autres menues dépenses de cette catégorie ce jour-là, le montant est dépassé : passez par Achats.', 'assoc_recrut', tests.ins('tresorerie/m2', format(m, 10001, '6055', '')));
  perform tests.sc('X07', 'Menue dépense : au-dessus du montant', 'refusé : Ce montant dépasse celui des menues dépenses (25000 FCFA) : passez par Achats.', 'assoc_recrut', tests.ins('tresorerie/m2', format(m, 25001, '6055', '')));
  perform tests.sc('X08', 'Menue dépense : service', 'ok', 'assoc_recrut', tests.ins('tresorerie/m2', format(m, 25000, '624', '')));
  perform tests.sc('X09', 'Menue dépense : honoraires', 'refusé : Une menue dépense ne couvre ni un bien durable, ni des honoraires, ni un salaire.', 'assoc_recrut', tests.ins('tresorerie/m3', format(m, 5000, '632', '')));
  perform tests.sc('X10', 'Menue dépense : sans reçu', 'refusé : Indiquez où le reçu est classé.', 'assoc_recrut', tests.ins('tresorerie/m3', replace(format(m, 5000, '605', ''), 'Reçu 4', '')));
  perform tests.sc('X11', 'Menue dépense : par virement', 'refusé : Une menue dépense se paie en espèces ou par mobile money.', 'assoc_recrut', tests.ins('tresorerie/m3', replace(format(m, 5000, '605', ''), 'Espèces', 'Virement')));
  perform tests.sc('X12', 'Menue dépense : bailleur sans montant', 'refusé : Le bailleur de ce projet n''a pas de montant pour les menues dépenses : passez par Achats.', 'assoc_recrut', tests.ins('tresorerie/m3', format(m, 5000, '6055', 'beta')));
  perform tests.sc('X13', 'Menue dépense : montant du bailleur, plus bas', 'refusé : Ce montant dépasse celui des menues dépenses (10000 FCFA) : passez par Achats.', 'assoc_recrut', tests.ins('tresorerie/m3', format(m, 10001, '6056', 'Delta')));
  perform tests.sc('X14', 'Menue dépense : dans le montant du bailleur', 'ok', 'assoc_recrut', tests.ins('tresorerie/m3', format(m, 10000, '6056', 'Delta')));
  perform tests.sc('X15', 'Menue dépense : bailleur suspendu', 'refusé : Le bailleur de ce projet n''a pas de montant pour les menues dépenses : passez par Achats.', 'assoc_recrut', tests.ins('tresorerie/m4', format(m, 5000, '605', 'Epsilon')));
  perform tests.sc('X16', 'Consommable payé sans achat ni menue dépense', 'refusé : Un bien ou un consommable se paie sur un achat autorisé : passez par Achats.', 'assoc_recrut', tests.ins('tresorerie/m4', replace(format(m, 5000, '6055', ''), '"menue":true', '"menue":"oui"')));
  perform tests.sc('X17', 'Menue dépense rattachée à une facture', 'refusé : Une menue dépense est un paiement simple, sans achat ni facture enregistrés.', 'assoc_recrut', tests.ins('tresorerie/m4', replace(format(m, 5000, '6055', ''), '"menue":true', '"menue":true,"facture":"","achat":"w1"')));
  perform tests.sc('X18', 'Opération validée : ligne du budget corrigée', 'ok', 'assoc_recrut', tests.maj('tresorerie/m1', '{"ligne":"3.1"}'));
  perform tests.sc('X19', 'Opération validée : montant changé', 'refusé : Une opération validée ne se modifie plus : annulez-la par une opération inverse.', 'assoc_recrut', tests.maj('tresorerie/m1', '{"montant":1}'));

  -- ---------- Achats : commission, lien, contestations ----------
  a := '{"objet":"Matériel fictif","motif":"Besoin","categorie":"6055","mode":"Virement","montant":450000,"retenue":0,"bailleur":"%s","lien":"%s","lienDetail":"%s","lignes":[{"lib":"Lot","qte":1,"pu":450000}],"offres":[{"fournisseur":"A","montant":450000},{"fournisseur":"B","montant":460000},{"fournisseur":"C","montant":470000}]}';
  perform tests.sc('X20', 'Lien déclaré sans explication', 'refusé : Décrivez le lien avec le fournisseur : qui, et lequel.', 'assoc_recrut', tests.ins('achats/a1', format(a, '', 'C05', '')));
  perform tests.sc('X21', 'Achat à trois offres', 'ok', 'assoc_recrut', tests.ins('achats/a1', format(a, '', '', '')));
  perform tests.sc('X22', 'Achat à trois offres : autorisé', 'ok', 'gerante', tests.maj('achats/a1', '{"statut":"Autorisée"}'));
  update academie.docs set data = jsonb_set(data, '{autoriseLe}', to_jsonb(tests.il_y_a(8) || 'T08:00:00.000Z')) where path = 'achats/a1';
  r := format('{"statut":"Commandée","commande":{"date":"%s","avis":"%s"}}', j, tests.il_y_a(6));
  perform tests.sc('X23', 'Commande sans procès-verbal signé', 'refusé : Classez d''abord le procès-verbal de comparaison signé : il porte aussi la déclaration d''indépendance de la commission.', 'direction', tests.maj('achats/a1', r));
  perform tests.sc('X24', 'Procès-verbal édité mais pas signé', 'ok', 'assoc_recrut', tests.maj('achats/a1', '{"pieces":{"PV comparatif":{"code":"SS-2222-2222-2222"}}}'));
  perform tests.sc('X25', 'Commande avec un procès-verbal non signé', 'refusé : Classez d''abord le procès-verbal de comparaison signé : il porte aussi la déclaration d''indépendance de la commission.', 'direction', tests.maj('achats/a1', r));
  perform tests.sc('X26', 'Procès-verbal signé, classé', 'ok', 'assoc_recrut', tests.maj('achats/a1', '{"pieces":' || pv || '}'));
  perform tests.sc('X27', 'Contestation sans objet', 'refusé : Une contestation demande sa date, son auteur et son objet.', 'assoc_recrut', tests.maj('achats/a1', format('{"contestations":[{"le":"%s","de":"Fournisseur B"}]}', j)));
  perform tests.sc('X28', 'Contestation inscrite', 'ok', 'assoc_recrut', tests.maj('achats/a1', format('{"contestations":[{"le":"%s","de":"Fournisseur B","objet":"Prix"}]}', j)));
  perform tests.sc('X29', 'Commande pendant une contestation', 'refusé : Une contestation attend sa réponse : la commande vient après.', 'direction', tests.maj('achats/a1', r));
  perform tests.sc('X30', 'Contestation effacée', 'refusé : Une contestation inscrite ne s''efface pas.', 'gerante', tests.maj('achats/a1', '{"contestations":[]}'));
  perform tests.sc('X31', 'Réponse par la comptabilité', 'refusé : La gérante ou la direction répond à une contestation.', 'assoc_recrut', $q$update academie.docs set data = jsonb_set(data, '{contestations,0,reponse}', '"Rejetée"') where path='achats/a1' returning 'ok'$q$);
  perform tests.sc('X32', 'Réponse par la gérante, auteur inscrit', '00000000-0000-4000-8000-000000000001', 'gerante', $q$update academie.docs set data = jsonb_set(data, '{contestations,0,reponse}', '"Rejetée : prix vérifiés"') where path='achats/a1' returning data->'contestations'->0->>'reponduPar'$q$);
  perform tests.sc('X33', 'Réponse changée', 'refusé : Une contestation inscrite ne change plus.', 'gerante', $q$update academie.docs set data = jsonb_set(data, '{contestations,0,reponse}', '"Acceptée"') where path='achats/a1' returning 'ok'$q$);
  perform tests.sc('X34', 'Commande après la réponse', 'ok', 'direction', tests.maj('achats/a1', r));
  perform tests.sc('X34B', 'Procès-verbal retiré après la commande', 'refusé : Le procès-verbal signé reste au dossier après la commande.', 'direction', tests.maj('achats/a1', '{"pieces":{}}'));
  perform tests.sc('X35', 'Lien de la gérante : elle ne décide pas', 'ok', 'assoc_recrut', tests.ins('achats/a2', format(a, 'b2', 'C01', 'Associée du fournisseur')));
  perform tests.sc('X36', 'Lien de la gérante : son autorisation', 'refusé : Vous avez un lien avec ce fournisseur : une autre personne décide de cet achat.', 'gerante', tests.maj('achats/a2', '{"statut":"Autorisée"}'));
  perform tests.sc('X37', 'Lien de la gérante : la direction décide, au-dessus de son palier', 'ok', 'direction', tests.maj('achats/a2', '{"statut":"Autorisée","pieces":' || pv || '}'));
  update academie.docs set data = jsonb_set(data, '{autoriseLe}', to_jsonb(tests.il_y_a(8) || 'T08:00:00.000Z')) where path = 'achats/a2';
  perform tests.sc('X38', 'Lien : commande sans information du bailleur', 'refusé : Un lien avec le fournisseur est déclaré : informez le bailleur par écrit et classez ce courrier avant la commande.', 'assoc_recrut', tests.maj('achats/a2', r));
  perform tests.sc('X39', 'Lien : bailleur informé', 'ok', 'assoc_recrut', tests.maj('achats/a2', (r::jsonb || (('{"pieces":{"PV comparatif":{"ref":"PV 7"},"Information du bailleur":{"ref":"Lettre 3"}}}')::jsonb))::text));
  perform tests.sc('X40', 'Autre lien : demande', 'ok', 'assoc_recrut', tests.ins('achats/a3', replace(replace(format(a, '', 'C05', 'Parent du fournisseur'), '450000', '100000'), '460000', '110000')));
  perform tests.sc('X41', 'Autre lien : la direction ne décide pas', 'refusé : Un lien avec le fournisseur est déclaré : la gérante décide de cet achat.', 'direction', tests.maj('achats/a3', '{"statut":"Autorisée"}'));
  perform tests.sc('X42', 'Autre lien : la gérante décide', 'ok', 'gerante', tests.maj('achats/a3', '{"statut":"Autorisée"}'));
  perform tests.sc('X43', 'Demande : offres changées, procès-verbal retiré', 'non', 'assoc_recrut', format($q$insert into academie.docs(path,data) values ('achats/a4', %L::jsonb || '{"pieces":{"PV comparatif":{"ref":"PV 8"}}}') returning 'non'$q$, format(a, '', '', '')));
  perform tests.sc('X44', 'Demande : offre retenue changée', 'non', 'assoc_recrut', $q$update academie.docs set data = data || '{"retenue":1,"montant":460000,"justification":"Délai"}' where path='achats/a4' returning case when data->'pieces' ? 'PV comparatif' then 'oui' else 'non' end$q$);

  -- ---------- Paie et Prestataires ----------
  perform tests.sc('X50', 'Mois ouvert alors que la paie porte ces honoraires', 'refusé : Les honoraires de cette personne pour ce mois sont déjà validés dans la paie : ils ne se règlent pas deux fois.', 'assoc_recrut', tests.ins('prestations/2026-09_v1', '{"mois":"2026-09","prestataire":"v1"}'));
  perform tests.sc('X51', 'Même personne reconnue par son nom', 'refusé : Les honoraires de cette personne pour ce mois sont déjà validés dans la paie : ils ne se règlent pas deux fois.', 'assoc_recrut', tests.ins('prestations/2026-09_v2', '{"mois":"2026-09","prestataire":"v2"}'));
  perform tests.sc('X52', 'Mois sans paie : ouvert', 'ok', 'assoc_recrut', tests.ins('prestations/2026-08_v1', '{"mois":"2026-08","prestataire":"v1"}'));
  perform tests.sc('X53', 'Paie validée alors que le mois est ouvert', 'refusé : Cette personne a un suivi ouvert dans Prestataires pour ce mois : ses honoraires ne se règlent pas deux fois.', 'gerante', tests.maj('paie/C10_2026-08', '{"statut":"Validé"}'));
  perform tests.sc('X54', 'Salaire et mission : deux contrats, permis', 'ok', 'assoc_recrut', tests.ins('prestations/2026-09_v3', '{"mois":"2026-09","prestataire":"v3"}'));

  -- ---------- Manager ----------
  perform tests.sc('X60', 'RH se désigne manager', 'refusé : Vous ne vous désignez pas manager : la gérante le fait. Le manager décide des congés.', 'rh', tests.maj('team/C06', '{"coach":"C04"}'));
  perform tests.sc('X61', 'RH désigne une autre personne', 'ok', 'rh', tests.maj('team/C06', '{"coach":"C03"}'));
  perform tests.sc('X62', 'La gérante désigne RH', 'ok', 'gerante', tests.maj('team/C06', '{"coach":"C04"}'));
  perform tests.sc('X63', 'Fiche modifiée par son manager RH, sans changer le manager', 'ok', 'rh', tests.maj('team/C06', '{"pole":"Appui"}'));
  perform tests.sc('X64', 'Nouvelle personne : RH s''en désigne manager', 'refusé : Vous ne vous désignez pas manager : la gérante le fait. Le manager décide des congés.', 'rh', tests.ins('team/C98', '{"id":"C98","nom":"Personne fictive","coach":"C04"}'));

  -- ---------- Jours travaillés ----------
  perform tests.sc('X70', 'Du vendredi au lundi : un jour', '1', 'gerante', $q$select '1'$q$);
  insert into tests.scenarios values ('X71', 'Vendredi 18 au jeudi 24 décembre 2026 : quatre jours', '4', academie_prive.jours_ouvrables('2026-12-18', '2026-12-24')::text),
    ('X72', 'Vendredi au samedi : aucun', '0', academie_prive.jours_ouvrables('2026-12-18', '2026-12-19')::text),
    ('X73', 'Vendredi au lundi : un jour', '1', academie_prive.jours_ouvrables('2026-12-18', '2026-12-21')::text);
  delete from tests.scenarios where code = 'X70';

  -- ---------- Budgets, rapprochement, clôture ----------
  perform tests.sc('X80', 'Budget : enregistré par la direction', 'ok', 'direction', tests.maj('compta/main', '{"budgets":[{"projet":"Beta","lignes":[{"code":"1","lib":"Matériel","montant":500000},{"code":"2","lib":"Transport","montant":0}]}]}'));
  perform tests.sc('X81', 'Budget : deux lignes de même code', 'refusé : Un budget demande un projet et des lignes : un code différent, un intitulé et un montant entier par ligne.', 'direction', tests.maj('compta/main', '{"budgets":[{"projet":"Beta","lignes":[{"code":"1","lib":"Matériel","montant":5},{"code":"1","lib":"Transport","montant":5}]}]}'));
  perform tests.sc('X82', 'Budget : saisi par la comptabilité', 'refusé : La comptabilité propose une fiche de bailleur, la gérante la valide ; les autres réglages reviennent à la direction ou à la gérante.', 'assoc_recrut', tests.maj('compta/main', '{"budgets":[]}'));
end $do$;

insert into academie.docs (path, data) values
  ('tresorerie/n1', '{"date":"2026-11-10","sens":"encaissement","compte":"pr","montant":200000,"categorie":"706","statut":"Validée","pointeLe":"2026-11-30"}'),
  ('tresorerie/n2', '{"date":"2026-11-12","sens":"decaissement","compte":"pr","montant":50000,"categorie":"622","mode":"Virement","statut":"Validée","pointeLe":"2026-11-30"}'),
  ('tresorerie/n3', '{"date":"2026-11-15","sens":"virement","compte":"pr","vers":"ca","montant":20000,"statut":"Validée","pointeLe":"2026-11-30"}'),
  ('tresorerie/n4', '{"date":"2026-11-20","sens":"decaissement","compte":"pr","montant":7000,"categorie":"622","mode":"Virement","statut":"Validée"}'),
  ('tresorerie/n5', '{"date":"2026-12-02","sens":"decaissement","compte":"pr","montant":9000,"categorie":"622","mode":"Virement","statut":"Validée","pointeLe":"2026-12-03"}');
do $do$
declare p text; n text := 'SS-2345-6789-ABC';
begin
  -- Solde pointé au 30 novembre : 500 000 + 200 000 - 50 000 - 20 000 = 630 000
  p := '{"titre":"État de rapprochement","modele":"État de rapprochement","html":"<p>%1$s</p>","rapprochement":{"compte":"pr","au":"2026-11-30","releve":%2$s,"pointe":%3$s,"ref":"%4$s","explication":"%5$s"}}';
  perform tests.sc('X83', 'Clôture sans rapprochement du compte dédié', 'refusé : Le compte « Compte dédié » est rattaché à un projet : gardez son rapprochement au 30/11/2026 avant de clore.', 'gerante', tests.maj('compta/main', '{"clotureAu":"2026-11-30"}'));
  perform tests.sc('X84', 'Rapprochement : solde pointé faux', 'refusé : Des opérations ont changé pendant la saisie : comparez de nouveau.', 'assoc_recrut', tests.ins('pieces/' || n || 'D', format(p, n || 'D', 630000, 623000, 'Relevé 11', '')));
  perform tests.sc('X85', 'Rapprochement : sans relevé classé', 'refusé : Indiquez où le relevé est classé.', 'assoc_recrut', tests.ins('pieces/' || n || 'D', format(p, n || 'D', 630000, 630000, '', '')));
  perform tests.sc('X86', 'Rapprochement : écart sans explication', 'refusé : Le relevé et les opérations pointées diffèrent : expliquez l''écart.', 'assoc_recrut', tests.ins('pieces/' || n || 'D', format(p, n || 'D', 629000, 630000, 'Relevé 11', '')));
  perform tests.sc('X87', 'Rapprochement gardé, écart calculé par la base', '-1000', 'assoc_recrut', replace(tests.ins('pieces/' || n || 'D', format(p, n || 'D', 629000, 630000, 'Relevé 11', 'Frais de tenue à saisir')), '''ok''', 'data->''rapprochement''->>''ecart'''));
  perform tests.sc('X87B', 'Chèque de novembre vu sur le relevé de décembre : le rapprochement de novembre tient', 'ok', 'assoc_recrut', tests.maj('tresorerie/n4', '{"pointeLe":"2026-12-31"}'));
  insert into tests.scenarios values ('X87C', 'Virement pointé au départ : pas encore compté à l''arrivée', '100000',
    academie_prive.solde_pointe('{"id":"ca","solde":100000,"du":"2026-07-01"}', '2026-11-30')::text);
  perform tests.sc('X88', 'Opération pointée à la même date après le rapprochement', 'ok', 'assoc_recrut', tests.maj('tresorerie/n4', '{"pointeLe":"2026-11-30"}'));
  perform tests.sc('X89', 'Clôture : rapprochement dépassé', 'refusé : Des opérations ont changé depuis le rapprochement du compte « Compte dédié » : refaites-le avant de clore.', 'gerante', tests.maj('compta/main', '{"clotureAu":"2026-11-30"}'));
end $do$;
do $do$
declare p text := '{"titre":"État de rapprochement","modele":"État de rapprochement","html":"<p>%1$s</p>","rapprochement":{"compte":"pr","au":"2026-11-30","releve":%2$s,"pointe":%3$s,"ref":"%4$s","explication":"%5$s"}}'; n text := 'SS-2345-6789-ABC';
begin
  perform tests.sc('X90', 'Rapprochement refait', '0', 'assoc_recrut', replace(tests.ins('pieces/' || n || 'E', format(p, n || 'E', 623000, 623000, 'Relevé 11', '')), '''ok''', 'data->''rapprochement''->>''ecart'''));
  perform tests.sc('X91', 'Clôture après le rapprochement', 'ok', 'gerante', tests.maj('compta/main', '{"clotureAu":"2026-11-30"}'));
  perform tests.sc('X92', 'Rapprochement gardé : modifié', 'refusé : Un document édité ne se modifie pas et ne se supprime pas.', 'gerante', tests.maj('pieces/' || n || 'E', '{"titre":"x"}'));
  perform tests.sc('X93', 'Période rouverte sans rapprochement', 'ok', 'gerante', tests.maj('compta/main', '{"clotureAu":""}'));
end $do$;

-- ---------- Cas limites ----------
update academie.docs set data = jsonb_set(data, '{regles,menues}', '25000') where path = 'compta/main';
do $do$
declare j text := tests.auj(); m text; a text; r text;
begin
  m := format('{"date":"%s","sens":"decaissement","compte":"%%s","montant":%%s,"categorie":"%%s","mode":"Espèces","libelle":"Ramette","piece":"Reçu 4","menue":true,"projet":"%%s"}', j);
  a := '{"objet":"Matériel fictif","motif":"Besoin","categorie":"6055","mode":"Virement","montant":450000,"retenue":0,"avance":true,"bailleur":"%s","lien":"%s","lienDetail":"%s","lignes":[{"lib":"Lot","qte":1,"pu":450000}],"offres":[{"fournisseur":"A","montant":450000},{"fournisseur":"B","montant":460000},{"fournisseur":"C","montant":470000}]}';
  -- Avance
  perform tests.sc('X100', 'Avance : achat à trois offres', 'ok', 'assoc_recrut', tests.ins('achats/c1', format(a, '', '', '')));
  perform tests.sc('X101', 'Avance : autorisée', 'ok', 'gerante', tests.maj('achats/c1', '{"statut":"Autorisée"}'));
  perform tests.sc('X102', 'Avance payée avant la commande', 'refusé : Une avance se paie après la commande quand l''achat a plusieurs offres, un lien déclaré ou une contestation sans réponse.', 'assoc_recrut', tests.ins('tresorerie/c1', format('{"date":"%s","sens":"decaissement","compte":"bq","montant":450000,"mode":"Virement","achat":"c1","categorie":"6055"}', j)));
  -- Lien
  perform tests.sc('X103', 'Lien : personne inconnue', 'refusé : Lien avec le fournisseur : indiquez la personne liée, ou le cabinet.', 'assoc_recrut', tests.ins('achats/c2', format(a, '', 'gerante', 'x')));
  perform tests.sc('X104', 'Lien de la gérante, petit montant', 'ok', 'assoc_recrut', tests.ins('achats/c2', replace(replace(format(a, 'b2', 'C01', 'Associée'), '450000', '40000'), '4600', '460')));
  update academie.docs set data = data || '{"sections":["comptabilite"]}' where path = 'acces/rh';
  perform tests.sc('X105', 'Lien de la gérante : la comptabilité n''autorise pas', 'refusé : La gérante a un lien avec ce fournisseur : la direction décide de cet achat.', 'rh', tests.maj('achats/c2', '{"statut":"Autorisée"}'));
  update academie.docs set data = data - 'sections' where path = 'acces/rh';
  perform tests.sc('X106', 'Lien retiré par la comptabilité', 'refusé : Un lien déclaré est changé ou retiré par la gérante ou la direction, jamais par la personne liée.', 'assoc_recrut', tests.maj('achats/c2', '{"lien":"","lienDetail":""}'));
  perform tests.sc('X107', 'Lien retiré par la personne liée', 'refusé : Un lien déclaré est changé ou retiré par la gérante ou la direction, jamais par la personne liée.', 'gerante', tests.maj('achats/c2', '{"lien":"","lienDetail":""}'));
  perform tests.sc('X108', 'Lien retiré par la direction', 'ok', 'direction', tests.maj('achats/c2', '{"lien":"","lienDetail":""}'));
  perform tests.sc('X109', 'Lien retiré : trace dans l''historique', '1', 'gerante', $q$select count(*)::text from academie.docs d, jsonb_each(d.data->'e') e where d.col = 'validations' and e.value->>'detail' = 'Lien avec le fournisseur retiré'$q$);
  perform tests.sc('X110', 'Lien de la direction, demande de la gérante', 'ok', 'gerante', tests.ins('achats/c3', format(a, '', 'C02', 'Associée')));
  perform tests.sc('X111', 'Lien de la direction : elle n''autorise pas', 'refusé : Vous avez un lien avec ce fournisseur : une autre personne décide de cet achat.', 'direction', tests.maj('achats/c3', '{"statut":"Autorisée"}'));
  perform tests.sc('X112', 'Lien du cabinet : la gérante décide', 'ok', 'assoc_recrut', tests.ins('achats/c4', format(a, 'b2', 'cabinet', 'Produit du cabinet')));
  perform tests.sc('X113', 'Lien du cabinet : autorisé', 'ok', 'gerante', tests.maj('achats/c4', '{"statut":"Autorisée"}'));
  perform tests.sc('X114', 'Contestation : lien de la gérante', 'ok', 'assoc_recrut', tests.maj('achats/a2', format('{"contestations":[{"le":"%s","de":"B","objet":"Prix"}]}', j)));
  perform tests.sc('X115', 'Contestation : la personne liée ne répond pas', 'refusé : Vous avez un lien avec ce fournisseur : une autre personne répond.', 'gerante', $q$update academie.docs set data = jsonb_set(data, '{contestations,0,reponse}', '"Rejetée"') where path='achats/a2' returning 'ok'$q$);
  perform tests.sc('X116', 'Contestations : type inattendu', 'refusé : Contestations illisibles.', 'assoc_recrut', tests.maj('achats/c1', '{"contestations":"x"}'));
  perform tests.sc('X117', 'Budgets : type inattendu', 'refusé : Budgets illisibles.', 'direction', tests.maj('compta/main', '{"budgets":"x"}'));
  -- Menues dépenses
  perform tests.sc('X120', 'Menue dépense : projet avec une espace insécable', 'refusé : Le bailleur de ce projet n''a pas de montant pour les menues dépenses : passez par Achats.', 'assoc_recrut', tests.ins('tresorerie/d1', format(m, 'ca', 5000, '6053', E'Beta\u00a0')));
  perform tests.sc('X121', 'Menue dépense : autre projet, même jour, plafond du bailleur compté à part', 'ok', 'assoc_recrut', tests.ins('tresorerie/d1', format(m, 'ca', 15000, '6053', '')));
  perform tests.sc('X122', 'Menue dépense : dans le montant du bailleur et du cabinet', 'ok', 'assoc_recrut', tests.ins('tresorerie/d2', format(m, 'ca', 9000, '6053', 'Delta')));
  perform tests.sc('X123', 'Menue dépense : cumul du cabinet dépassé', 'refusé : Avec les autres menues dépenses de cette catégorie ce jour-là, le montant est dépassé : passez par Achats.', 'assoc_recrut', tests.ins('tresorerie/d3', format(m, 'ca', 1001, '6053', '')));
end $do$;
update academie.docs set data = jsonb_set(data, '{comptes}', (data->'comptes') || '[{"id":"cp","nom":"Caisse du projet","num":"5712","solde":50000,"du":"2026-07-01","projet":"Beta"}]') where path = 'compta/main';
do $do$
declare j text := tests.auj(); m text;
begin
  m := format('{"date":"%s","sens":"decaissement","compte":"cp","montant":5000,"categorie":"6052","mode":"Espèces","libelle":"Ramette","piece":"Reçu 4","menue":true,"projet":"%%s"}', j);
  perform tests.sc('X124', 'Menue dépense : caisse d''un projet, projet laissé vide', 'refusé : Le bailleur de ce projet n''a pas de montant pour les menues dépenses : passez par Achats.', 'assoc_recrut', tests.ins('tresorerie/d4', format(m, '')));
  perform tests.sc('X125', 'Menue dépense : caisse d''un projet, autre projet indiqué', 'refusé : Le bailleur de ce projet n''a pas de montant pour les menues dépenses : passez par Achats.', 'assoc_recrut', tests.ins('tresorerie/d4', format(m, 'Zeta')));
  perform tests.sc('X126', 'Dépense payée depuis le compte d''un projet : projet repris', 'Beta', 'assoc_recrut', replace(tests.ins('tresorerie/d5', format('{"date":"%s","sens":"decaissement","compte":"pr","montant":5000,"categorie":"622","mode":"Virement","libelle":"Loyer"}', j)), '''ok''', 'data->>''projet'''));
  -- Compte d'un projet
  perform tests.sc('X127', 'Compte détaché de son projet par la direction', 'refusé : Ce compte est rattaché à un projet : la gérante seule change ce rattachement.', 'direction', $q$update academie.docs set data = jsonb_set(data, '{comptes,2,projet}', '""') where path='compta/main' returning 'ok'$q$);
  -- Honoraires
  perform tests.sc('X128', 'Prestataire relié à un compte inconnu', 'refusé : Compte de l''Académie inconnu.', 'gerante', tests.maj('prestataires/v1', '{"cid":"C99"}'));
  update academie.docs set data = data || '{"nom":"Autre nom"}' where path = 'prestataires/v2';
  perform tests.sc('X129', 'Mois ouvert sous un autre nom', 'ok', 'assoc_recrut', tests.ins('prestations/2026-09_v2', '{"mois":"2026-09","prestataire":"v2"}'));
  perform tests.sc('X130', 'Compte relié ensuite : mois déjà réglé par la paie', 'refusé : Un mois de ce prestataire est déjà réglé par la paie de cette personne : retirez ce mois avant de relier le compte.', 'gerante', tests.maj('prestataires/v2', '{"cid":"C10"}'));
  -- Montant du cabinet retiré
  perform tests.sc('X131', 'Montant du cabinet retiré : celui du bailleur ne suffit pas', 'ok', 'gerante', $q$update academie.docs set data = jsonb_set(data, '{regles,menues}', 'null') where path='compta/main' returning 'ok'$q$);
  perform tests.sc('X132', 'Menue dépense sans montant du cabinet', 'refusé : La gérante n''a pas fixé de montant pour les menues dépenses : passez par Achats.', 'assoc_recrut', tests.ins('tresorerie/d6', replace(replace(format(m, 'Delta'), '"cp"', '"ca"'), '6052', '6054')));
end $do$;
