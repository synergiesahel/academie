-- Scénarios des contrôles métier (migration 20261224090000). Données fictives.
insert into academie.docs(path,data) values ('evaluations/2027-06_C10','{"cid":"C06","reviewer":"C05","statut":"Fiche à remplir"}');
insert into tests.scenarios values ('M01',$t$Évaluation : un Associate n'ouvre pas de fiche$t$,$t$refusé : Seule l'administration ouvre une fiche d'évaluation.$t$,
  coalesce(tests.agir('associate', $q$insert into academie.docs(path,data) values ('evaluations/2027-06_C06','{"cid":"C06","reviewer":"C06"}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M02',$t$Évaluation : la personne remplit le recto et remet sa fiche$t$,'ok',
  coalesce(tests.agir('associate', $q$update academie.docs set data = data || '{"recto":{"a":"fait"},"statut":"Fiche remise","remiseLe":"2027-06-02","signe":{},"updatedAt":"x"}' where path='evaluations/2027-06_C10' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M03',$t$Évaluation : la personne écrit son verso$t$,$t$refusé : Dans votre propre évaluation, vous ne modifiez que le recto.$t$,
  coalesce(tests.agir('associate', $q$update academie.docs set data = data || '{"verso":{"note":4}}' where path='evaluations/2027-06_C10' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M04',$t$Évaluation : la personne note la décision du comité$t$,$t$refusé : Dans votre propre évaluation, vous ne modifiez que le recto.$t$,
  coalesce(tests.agir('associate', $q$update academie.docs set data = data || '{"comite":{"decision":"Promotion"}}' where path='evaluations/2027-06_C10' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M05',$t$Évaluation : la personne fait avancer l'étape$t$,$t$refusé : Les étapes de l'évaluation se suivent : fiche remise, 1x1, comité, clôture.$t$,
  coalesce(tests.agir('associate', $q$update academie.docs set data = data || '{"statut":"Examiné en comité"}' where path='evaluations/2027-06_C10' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M06',$t$Évaluation : la personne change son reviewer$t$,$t$refusé : Dans votre propre évaluation, vous ne modifiez que le recto.$t$,
  coalesce(tests.agir('associate', $q$update academie.docs set data = data || '{"reviewer":"C10"}' where path='evaluations/2027-06_C10' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M07',$t$Évaluation : le reviewer remplit le verso et confirme le 1x1$t$,'ok',
  coalesce(tests.agir('senior', $q$update academie.docs set data = data || '{"verso":{"notes":{"q":{"n":3},"a":{"n":3},"b":{"n":3},"c":{"n":3}}},"actions":[],"unaunLe":"2027-06-10","statut":"1x1 d''évaluation fait"}' where path='evaluations/2027-06_C10' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M08',$t$Évaluation : le reviewer inscrit la décision du comité$t$,$t$refusé : Les suites du comité sont réservées à l'administration.$t$,
  coalesce(tests.agir('senior', $q$update academie.docs set data = data || '{"comite":{"decision":"Promotion"},"statut":"Examiné en comité"}' where path='evaluations/2027-06_C10' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M09',$t$Évaluation : l'administration inscrit le comité$t$,'ok',
  coalesce(tests.agir('direction', $q$update academie.docs set data = data || '{"comite":{"decision":"Maintien"},"statut":"Examiné en comité","signe":{"gerante":"2027-06-20"}}' where path='evaluations/2027-06_C10' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M09a',$t$Évaluation : clôture par la direction$t$,$t$refusé : La gérante clôt et signe l'évaluation ; la direction, pour celle de la gérante.$t$,
  coalesce(tests.agir('direction', $q$update academie.docs set data = data || '{"statut":"Clos et signé"}' where path='evaluations/2027-06_C10' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M09b',$t$Évaluation : clôture par la gérante, signature datée par la base$t$,'oui',
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"statut":"Clos et signé","signe":{"gerante":"2020-01-01"}}' where path='evaluations/2027-06_C10' returning case when data->'signe'->>'gerante' = academie_prive.aujourdhui()::text then 'oui' else 'non' end$q$), 'refusé'));
insert into tests.scenarios values ('M10',$t$Évaluation close : plus de modification, même par la gérante$t$,$t$refusé : Cette évaluation est close et signée : elle ne se modifie plus.$t$,
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"verso":{"note":1}}' where path='evaluations/2027-06_C10' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M11',$t$Journal des 1x1 : le reviewer inscrit$t$,'ok',
  coalesce(tests.agir('senior', $q$update academie.docs set data = data || '{"e":{"k1":{"note":"point"}}}' where path='unaun/C06' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M12',$t$Journal des 1x1 : la personne n'écrit pas dans le sien$t$,$t$refusé : Le journal des 1x1 est tenu par le reviewer.$t$,
  coalesce(tests.agir('associate', $q$update academie.docs set data = data || '{"e":{"k1":{"note":"point"},"k2":{"note":"x"}}}' where path='unaun/C06' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M13',$t$Journal des 1x1 : une ligne inscrite ne change plus$t$,$t$refusé : Un 1x1 inscrit ne se modifie pas.$t$,
  coalesce(tests.agir('senior', $q$update academie.docs set data = data || '{"e":{}}' where path='unaun/C06' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M14',$t$Paie : bulletin créé déjà validé par une personne RH$t$,$t$refusé : Enregistrez d'abord le bulletin : une autre personne le valide ensuite.$t$,
  coalesce(tests.agir('rh', $q$insert into academie.docs(path,data) values ('paie/C06_2027-01','{"cid":"C06","base":350000,"statut":"Validé","totals":{"net":350000}}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M15',$t$Paie : brouillon créé par une personne RH$t$,'ok',
  coalesce(tests.agir('rh', $q$insert into academie.docs(path,data) values ('paie/C06_2027-01','{"cid":"C06","base":350000,"statut":"Brouillon","preparePar":"autre","totals":{"net":350000}}') returning 'ok'$q$), 'refusé'));
insert into tests.scenarios select 'M16','Paie : le préparateur est inscrit par la base','00000000-0000-4000-8000-000000000004', data->>'preparePar' from academie.docs where path='paie/C06_2027-01';
insert into tests.scenarios values ('M17',$t$Paie : la personne qui a préparé valide$t$,$t$refusé : Double validation : une autre personne que celle qui a préparé doit valider (ou la Gérante).$t$,
  coalesce(tests.agir('rh', $q$update academie.docs set data = data || '{"statut":"Validé"}' where path='paie/C06_2027-01' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M18',$t$Paie : une autre personne change le montant et valide en même temps$t$,$t$refusé : Enregistrez d'abord le bulletin : une autre personne le valide ensuite.$t$,
  coalesce(tests.agir('direction', $q$update academie.docs set data = data || '{"statut":"Validé","base":900000}' where path='paie/C06_2027-01' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M19',$t$Paie : une autre personne valide tel quel$t$,'ok',
  coalesce(tests.agir('direction', $q$update academie.docs set data = data || '{"statut":"Validé","validePar":"autre"}' where path='paie/C06_2027-01' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios select 'M20','Paie : la personne qui valide est inscrite par la base','00000000-0000-4000-8000-000000000002', data->>'validePar' from academie.docs where path='paie/C06_2027-01';
insert into tests.scenarios values ('M21',$t$Paie : référence absente du registre$t$,$t$refusé : Référence absente du registre.$t$,
  coalesce(tests.agir('rh', $q$update academie.docs set data = data || '{"statut":"Produit","ref":"SS/RH/2027/999"}' where path='paie/C06_2027-01' returning 'ok'$q$), 'refusé'));
insert into academie.docs(path,data) values ('registre/SS-RH-2027-001','{"ref":"SS/RH/2027/001","cid":"C06","type":"bulletin"}');
insert into tests.scenarios values ('M22',$t$Paie : bulletin validé produit sous sa référence$t$,'ok',
  coalesce(tests.agir('rh', $q$update academie.docs set data = data || '{"statut":"Produit","ref":"SS/RH/2027/001"}' where path='paie/C06_2027-01' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M23',$t$Paie : bulletin numéroté marqué envoyé$t$,'ok',
  coalesce(tests.agir('rh', $q$update academie.docs set data = data || '{"statut":"Envoyé","envoyeLe":"2027-01-31"}' where path='paie/C06_2027-01' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M24',$t$Paie : montant d'un bulletin numéroté changé, même par la gérante$t$,$t$refusé : Un bulletin numéroté ne change plus : la correction demande une nouvelle référence.$t$,
  coalesce(tests.agir('gerante', $q$update academie.docs set data = data || '{"base":900000}' where path='paie/C06_2027-01' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M25',$t$Paie : suppression d'un bulletin numéroté$t$,$t$refusé : Un bulletin validé ne se supprime pas : repassez-le d'abord en brouillon.$t$,
  coalesce(tests.agir('gerante', $q$delete from academie.docs where path='paie/C06_2027-01' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M26',$t$Paie : correction rouverte en brouillon, sans référence$t$,'ok',
  coalesce(tests.agir('rh', $q$update academie.docs set data = data || '{"base":360000,"statut":"Brouillon","ref":"","refsRemplacees":["SS/RH/2027/001"]}' where path='paie/C06_2027-01' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M27',$t$Paie : la gérante prépare et valide seule$t$,'ok',
  coalesce(tests.agir('gerante', $q$insert into academie.docs(path,data) values ('paie/C07_2027-01','{"cid":"C07","base":200000,"statut":"Validé"}') returning 'ok'$q$), 'refusé'));
insert into academie.docs(path,data) values ('paie/C02_2027-01','{"cid":"C02","base":1,"statut":"Brouillon","preparePar":"x"}');
insert into tests.scenarios values ('M28',$t$Paie : valider son propre bulletin$t$,$t$refusé : Vous ne pouvez pas valider votre propre bulletin.$t$,
  coalesce(tests.agir('direction', $q$update academie.docs set data = data || '{"statut":"Validé"}' where path='paie/C02_2027-01' returning 'ok'$q$), 'refusé'));
update academie.docs set data = data || '{"decisions":{"x1":{"status":"Approuvée"}}}' where path='avis/00000000-0000-4000-8000-000000000006';
insert into tests.scenarios values ('M29',$t$Congés : dates changées après la décision$t$,$t$refusé : Cette demande de congé a déjà reçu une décision : déposez une nouvelle demande.$t$,
  coalesce(tests.agir('associate', $q$update academie.docs set data = jsonb_set(data,'{leaves,x1,to}','"2027-02-28"') where path='perso/00000000-0000-4000-8000-000000000006' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M30',$t$Congés : nouvelle demande$t$,'ok',
  coalesce(tests.agir('associate', $q$update academie.docs set data = jsonb_set(data,'{leaves,x2}','{"from":"2027-03-01"}') where path='perso/00000000-0000-4000-8000-000000000006' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M31',$t$Journal : ajout d'une ligne$t$,'ok',
  coalesce(tests.agir('associate', $q$update academie.docs set data = jsonb_set(data,'{e,z1}','{"q":"x","at":"2020-01-01"}') where path='journal/00000000-0000-4000-8000-000000000006' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios select 'M32','Journal : heure donnée par la base','oui', case when data->'e'->'z1'->>'at' > '2026' then 'oui' else 'non' end from academie.docs where path='journal/00000000-0000-4000-8000-000000000006';
insert into tests.scenarios values ('M33',$t$Journal : effacement de ses lignes$t$,$t$refusé : Une ligne de journal ne se modifie pas.$t$,
  coalesce(tests.agir('associate', $q$update academie.docs set data = jsonb_set(data,'{e}','{}') where path='journal/00000000-0000-4000-8000-000000000006' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M34',$t$Équipe : une personne RH change son propre manager$t$,$t$refusé : Votre manager et votre grade sont modifiés par une autre personne de l'administration.$t$,
  coalesce(tests.agir('rh', $q$update academie.docs set data = data || '{"coach":"C06"}' where path='team/C04' returning 'ok'$q$), 'refusé'));
insert into tests.scenarios values ('M35',$t$Équipe : une personne RH change le manager d'une autre$t$,'ok',
  coalesce(tests.agir('rh', $q$update academie.docs set data = data || '{"coach":"C05"}' where path='team/C07' returning 'ok'$q$), 'refusé'));
select tests.agir('senior', $q$update academie.docs set data = jsonb_set(data, '{e,v1}', '{"type":"formation","par":"Personne C01"}') where path='validations/00000000-0000-4000-8000-000000000005' returning 'ok'$q$);
insert into tests.scenarios select 'M36','Validations : auteur donné par la base','Personne C05', data->'e'->'v1'->>'par' from academie.docs where path='validations/00000000-0000-4000-8000-000000000005';
