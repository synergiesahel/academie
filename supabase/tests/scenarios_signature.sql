-- Scénarios de la signature de la gérante (migration 20261220160000). Ils gardent leurs effets,
-- dans l'ordre : import, validation par délégation, révocation, nouvelle délégation sans image.
-- Le préfixe « P » distingue ces scénarios de ceux des accès.
insert into tests.scenarios values ('P01','La gérante importe une image PNG','ok',
  tests.agir('gerante', $$insert into academie.docs (path,data) values ('secure/signature','{"img":"data:image/png;base64,iVBORw0KGgoSIGNA"}') on conflict (path) do update set data = excluded.data returning 'ok'$$));
insert into tests.scenarios values ('P02','Import noté au journal, sans l''image','signature_remplacee',
  (select string_agg(evenement || coalesce(nullif(details->>'img', ''), ''), ',') from academie.journal_signatures where acteur_email = 'gerante@exemple.test'));
insert into tests.scenarios values ('P03','Un fichier JPEG est refusé','refusé',
  split_part(coalesce(tests.agir('gerante', $$update academie.docs set data = '{"img":"data:image/jpeg;base64,/9j/4AAQ"}' where path='secure/signature' returning 'ok'$$), 'refusé'), ' :', 1));
insert into tests.scenarios values ('P04','La Direction soumet un document qui contient déjà l''image','refusé',
  split_part(coalesce(tests.agir('direction', $$insert into academie.docs (path,data) values ('edites/SS-RH-2026-010','{"ref":"SS/RH/2026/010","type":"stage","nom":"X","statut":"attente","html":"<img src=\"data:image/png;base64,iVBORw0KGgoSIGNA\">"}') returning 'ok'$$), 'refusé'), ' :', 1));
insert into tests.scenarios values ('P05','La RH soumet un document avec une fausse validation : la base la retire','attente:Personne C04:',
  tests.agir('rh', $$insert into academie.docs (path,data) values ('edites/SS-RH-2026-011','{"ref":"SS/RH/2026/011","type":"stage","nom":"Personne C08","statut":"attente","html":"<p>stage</p><!--sig--><!--/sig-->","validation":{"uid":"faux"}}') returning concat_ws(':', data->>'statut', data->'prepare'->>'nom', coalesce(data->>'validation', ''))$$));
insert into tests.scenarios values ('P06','La personne déléguée (senior) valide avec l''image, par l''API','ok',
  tests.agir('senior', $$insert into academie.docs (path,data) values ('edites/SS-RH-2026-011','{"statut":"valide","ref":"SS/RH/2026/999","html":"<p>stage</p><img src=\"data:image/png;base64,iVBORw0KGgoSIGNA\">"}') on conflict (path) do update set data = academie.docs.data || excluded.data returning 'ok'$$));
insert into tests.scenarios values ('P07','Validation inscrite par la base : délégation, nom, image, référence inchangée','true|Personne C05|Senior Associate|true|SS/RH/2026/011',
  (select concat_ws('|', data->'validation'->>'delegation', data->'validation'->>'nom', data->'validation'->>'fonction',
     data->'validation'->>'image', data->>'ref') from academie.docs where path = 'edites/SS-RH-2026-011'));
insert into tests.scenarios values ('P08','Le document validé ne se modifie plus, même par la gérante','refusé',
  split_part(coalesce(tests.agir('gerante', $$update academie.docs set data = data || '{"html":"<p>autre</p>"}' where path='edites/SS-RH-2026-011' returning 'ok'$$), 'refusé'), ' :', 1));
insert into tests.scenarios values ('P09','La gérante révoque la délégation','ok',
  tests.agir('gerante', $$update academie.docs set data = data || '{"revoque":true}' where path='delegation/d1' returning 'ok'$$));
insert into tests.scenarios values ('P10','Après révocation, la personne ne lit plus l''image ni les documents','0',
  tests.agir('senior', $$select count(*)::text from academie.docs where col in ('secure','edites')$$));
insert into tests.scenarios values ('P11','La gérante ne se délègue pas sa propre signature','refusé',
  split_part(coalesce(tests.agir('gerante', $$insert into academie.docs (path,data) values ('delegation/d9','{"uid":"00000000-0000-4000-8000-000000000001","fin":"2099-01-01"}') returning 'ok'$$), 'refusé'), ' :', 1));
insert into tests.scenarios values ('P12','Délégation avec une date de fin passée refusée','refusé',
  split_part(coalesce(tests.agir('gerante', $$insert into academie.docs (path,data) values ('delegation/d9','{"uid":"00000000-0000-4000-8000-000000000007","fin":"2020-01-01"}') returning 'ok'$$), 'refusé'), ' :', 1));
insert into tests.scenarios values ('P13','La gérante délègue à C07, sans l''image : nom et fonction relevés par la base','Personne C07|Chargée de programme|false',
  tests.agir('gerante', $$insert into academie.docs (path,data) values ('delegation/d2','{"uid":"00000000-0000-4000-8000-000000000007","nom":"Nom inventé","fonction":"Chargée de programme","fin":"2099-01-01","image":false}') returning concat_ws('|', data->>'nom', data->>'fonction', data->>'image')$$));
insert into tests.scenarios values ('P14','Deuxième délégation simultanée refusée','refusé',
  split_part(coalesce(tests.agir('gerante', $$insert into academie.docs (path,data) values ('delegation/d3','{"uid":"00000000-0000-4000-8000-000000000006","fin":"2099-01-01"}') returning 'ok'$$), 'refusé'), ' :', 1));
insert into tests.scenarios values ('P15','La personne déléguée sans l''image ne lit pas l''image','0',
  tests.agir('impl', $$select count(*)::text from academie.docs where path = 'secure/signature'$$));
insert into tests.scenarios values ('P16','La personne déléguée sans l''image ne peut pas l''apposer','refusé',
  split_part(coalesce(tests.agir('impl', $$update academie.docs set data = data || '{"statut":"valide","html":"<img src=\"data:image/png;base64,iVBORw0KGgoSIGNA\">"}' where path='edites/SS-RH-2026-003' returning 'ok'$$), 'refusé'), ' :', 1));
insert into tests.scenarios values ('P17','Elle valide sans l''image : « par délégation » inscrit','true|false',
  tests.agir('impl', $$update academie.docs set data = data || '{"statut":"valide","html":"<p>Pour la gérante et par délégation</p>"}' where path='edites/SS-RH-2026-003' returning concat_ws('|', data->'validation'->>'delegation', data->'validation'->>'image')$$));
insert into tests.scenarios values ('P18','La Direction ne valide pas un document','refusé',
  split_part(coalesce(tests.agir('direction', $$update academie.docs set data = data || '{"statut":"valide"}' where path='edites/SS-RH-2026-001' returning 'ok'$$), 'refusé'), ' :', 1));
insert into tests.scenarios values ('P19','La gérante renvoie un document avec un motif','renvoye:Date à corriger',
  tests.agir('gerante', $$update academie.docs set data = data || '{"statut":"renvoye","renvoi":{"motif":"Date à corriger"}}' where path='edites/SS-RH-2026-001' returning (data->>'statut') || ':' || (data->'renvoi'->>'motif')$$));
insert into tests.scenarios values ('P20','La RH corrige et soumet de nouveau le document renvoyé','attente',
  tests.agir('rh', $$update academie.docs set data = data || '{"statut":"attente","html":"<p>corrigé</p>"}' where path='edites/SS-RH-2026-001' returning data->>'statut'$$));
insert into tests.scenarios values ('P21','Journal des signatures : événements dans l''ordre','document_soumis,signature_remplacee,document_soumis,document_valide,delegation_revoquee,delegation_creee,document_valide,document_renvoye,document_soumis',
  (select string_agg(evenement, ',' order by id) from academie.journal_signatures));
insert into tests.scenarios values ('P22','Un compte non inscrit ne lit rien de la signature','0',
  tests.agir('hors', $$select count(*)::text from academie.docs where col in ('secure','delegation','edites')$$));
