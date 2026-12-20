-- Scénarios de la signature de la gérante (migration 20261220160000). Ils gardent leurs effets,
-- dans l'ordre : import, soumission, validation par délégation, révocation, délégation sans image.
-- Le préfixe « P » distingue ces scénarios de ceux des accès. Image factice : :'img' ci-dessous.
\set img 'data:image/png;base64,iVBORw0KGgoQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBSIGNA'
\set bloc_g '<!--sig:attestation--><b>Personne C01</b>Gérante<br>Synergie Sahel<!--/sig-->'
insert into tests.scenarios values ('P01','La gérante importe une image PNG','ok',
  tests.agir('gerante', format($q$insert into academie.docs (path,data) values ('secure/signature', jsonb_build_object('img', %L)) on conflict (path) do update set data = excluded.data returning 'ok'$q$, :'img')));
insert into tests.scenarios values ('P02','Import noté au journal, sans l''image','signature_remplacee',
  (select string_agg(evenement || coalesce(nullif(details->>'img', ''), ''), ',') from academie.journal_signatures where acteur_email = 'gerante@exemple.test'));
insert into tests.scenarios values ('P03','Un fichier JPEG est refusé','refusé',
  split_part(coalesce(tests.agir('gerante', $$update academie.docs set data = '{"img":"data:image/jpeg;base64,/9j/4AAQ"}' where path='secure/signature' returning 'ok'$$), 'refusé'), ' :', 1));
insert into tests.scenarios values ('P04','La Direction soumet un document qui contient l''image (écrite avec un espace)','refusé',
  split_part(coalesce(tests.agir('direction', format($q$insert into academie.docs (path,data) values ('edites/SS-RH-2026-010', jsonb_build_object('ref','SS/RH/2026/010','type','stage','nom','X','statut','attente','html', '<img src="' || replace(%L, 'base64,', 'base64, ') || '">' || %L)) returning 'ok'$q$, :'img', :'bloc_g')), 'refusé'), ' :', 1));
insert into tests.scenarios values ('P05','La RH soumet un document avec une fausse validation : la base la retire','attente:Personne C04:',
  tests.agir('rh', format($q$insert into academie.docs (path,data) values ('edites/SS-RH-2026-011', jsonb_build_object('ref','SS/RH/2026/011','type','stage','nom','Personne C08','statut','attente','html','<p>stage</p>' || %L,'validation',jsonb_build_object('uid','faux'))) returning concat_ws(':', data->>'statut', data->'prepare'->>'nom', coalesce(data->>'validation', ''))$q$, :'bloc_g')));
insert into tests.scenarios values ('P06','La personne déléguée (senior) valide avec l''image','ok',
  tests.agir('senior', format($q$update academie.docs set data = data || jsonb_build_object('statut','valide','ref','SS/RH/2026/999','html','<p>stage</p><!--sig:attestation--><span class="pd">Pour la gérante et par délégation</span><img class="sg" src="' || %L || '" alt="Signature"><b>Personne C05</b>Senior Associate<!--/sig-->') where path = 'edites/SS-RH-2026-011' returning 'ok'$q$, :'img')));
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
insert into tests.scenarios values ('P15','La personne déléguée sans l''image ne lit ni l''image ni les documents validés','0',
  tests.agir('impl', $$select count(*)::text from academie.docs where path = 'secure/signature' or (col = 'edites' and data->>'statut' <> 'attente')$$));
insert into tests.scenarios values ('P16','La personne déléguée sans l''image ne peut pas l''apposer','refusé',
  split_part(coalesce(tests.agir('impl', format($q$update academie.docs set data = data || jsonb_build_object('statut','valide','html','<p>Autre attestation</p><!--sig:attestation--><span class="pd">Pour la gérante et par délégation</span><img class="sg" src="' || %L || '" alt="Signature"><b>Personne C07</b>Chargée de programme<!--/sig-->') where path='edites/SS-RH-2026-003' returning 'ok'$q$, :'img')), 'refusé'), ' :', 1));
insert into tests.scenarios values ('P17','Elle ne peut pas changer le corps du document en validant','refusé',
  split_part(coalesce(tests.agir('impl', $$update academie.docs set data = data || '{"statut":"valide","html":"<p>Attestation inventée</p><!--sig:attestation--><span class=\"pd\">Pour la gérante et par délégation</span><b>Personne C07</b>Chargée de programme<!--/sig-->"}' where path='edites/SS-RH-2026-003' returning 'ok'$$), 'refusé'), ' :', 1));
insert into tests.scenarios values ('P18','Elle ne peut pas signer au nom de la gérante (mention absente)','refusé',
  split_part(coalesce(tests.agir('impl', $$update academie.docs set data = data || '{"statut":"valide","html":"<p>Autre attestation</p><!--sig:attestation--><b>Personne C01</b>Gérante<!--/sig-->"}' where path='edites/SS-RH-2026-003' returning 'ok'$$), 'refusé'), ' :', 1));
insert into tests.scenarios values ('P19','Elle valide avec la mention, son nom et sa fonction','true|false',
  tests.agir('impl', $$update academie.docs set data = data || '{"statut":"valide","html":"<p>Autre attestation</p><!--sig:attestation--><span class=\"pd\">Pour la gérante et par délégation</span><b>Personne C07</b>Chargée de programme<!--/sig-->"}' where path='edites/SS-RH-2026-003' returning concat_ws('|', data->'validation'->>'delegation', data->'validation'->>'image')$$));
insert into tests.scenarios values ('P20','La Direction ne valide pas un document','refusé',
  split_part(coalesce(tests.agir('direction', $$update academie.docs set data = data || '{"statut":"valide"}' where path='edites/SS-RH-2026-001' returning 'ok'$$), 'refusé'), ' :', 1));
insert into tests.scenarios values ('P21','La gérante renvoie un document avec un motif','renvoye:Date à corriger',
  tests.agir('gerante', $$update academie.docs set data = data || '{"statut":"renvoye","renvoi":{"motif":"Date à corriger"}}' where path='edites/SS-RH-2026-001' returning (data->>'statut') || ':' || (data->'renvoi'->>'motif')$$));
insert into tests.scenarios values ('P22','Le numéro d''un document renvoyé ne sert pas à un autre type de document','refusé',
  split_part(coalesce(tests.agir('rh', format($q$update academie.docs set data = data || jsonb_build_object('statut','attente','type','contrat','html','<p>contrat</p>' || %L) where path='edites/SS-RH-2026-001' returning data->>'statut'$q$, :'bloc_g')), 'refusé'), ' :', 1));
insert into tests.scenarios values ('P23','La RH corrige et soumet de nouveau le document renvoyé','attente',
  tests.agir('rh', format($q$update academie.docs set data = data || jsonb_build_object('statut','attente','html','<p>corrigé</p>' || %L) where path='edites/SS-RH-2026-001' returning data->>'statut'$q$, :'bloc_g')));
insert into tests.scenarios values ('P24','Un bloc signature ne contient pas de script','refusé',
  split_part(coalesce(tests.agir('rh', $$insert into academie.docs (path,data) values ('edites/SS-RH-2026-012','{"ref":"SS/RH/2026/012","type":"stage","nom":"X","statut":"attente","html":"<p>x</p><!--sig:attestation--><script>alert(1)</script><!--/sig-->"}') returning 'ok'$$), 'refusé'), ' :', 1));
insert into tests.scenarios values ('P25','La personne déléguée ne déplace pas un document validé (changement de chemin)','refusé',
  split_part(coalesce(tests.agir('impl', $$update academie.docs set path = 'demandes/00000000-0000-4000-8000-000000000007' where path='edites/SS-RH-2026-003' returning 'ok'$$), 'refusé'), ' :', 1));
insert into tests.scenarios values ('P26','Journal des signatures : événements dans l''ordre','document_soumis,signature_remplacee,document_soumis,document_valide,delegation_revoquee,delegation_creee,document_valide,document_renvoye,document_soumis',
  (select string_agg(evenement, ',' order by id) from academie.journal_signatures));
insert into tests.scenarios values ('P27','Un compte non inscrit ne lit rien de la signature','0',
  tests.agir('hors', $$select count(*)::text from academie.docs where col in ('secure','delegation','edites')$$));

\set html_cl '<p>Contrat fictif</p><table><tr><td><!--sig:contrat-->Pour le Cabinet<br><br><i>« Lu et approuvé »</i><br><br><br><span class="sl"></span><b>Personne C01</b><br>Gérante<!--/sig--></td></tr></table><p><!--sig:lettre-->Personne C01<br>Gérante, Synergie Sahel<!--/sig--></p>'
\set signe_cl '<p>Contrat fictif</p><table><tr><td><!--sig:contrat-->Pour le Cabinet<br><br><i>« Lu et approuvé »</i><br><span class="pd">Pour la gérante et par délégation</span><br><br><br><span class="sl"></span><b>Personne C07</b><br>Chargée de programme<!--/sig--></td></tr></table><p><!--sig:lettre--><span class="pd">Pour la gérante et par délégation</span><br>Personne C07<br>Chargée de programme<!--/sig--></p>'
-- Corrections de la seconde relecture.
insert into tests.scenarios values ('P28','La RH soumet un document aux blocs contrat et lettre','attente',
  tests.agir('rh', format($q$insert into academie.docs (path,data) values ('edites/SS-RH-2026-013', jsonb_build_object('ref','SS/RH/2026/013','type','contrat','nom','Personne C07','statut','attente','html', %L)) returning data->>'statut'$q$, :'html_cl')));
insert into tests.scenarios values ('P29','La personne déléguée (C07) valide avec les blocs produits par l''interface','valide',
  tests.agir('impl', format($q$update academie.docs set data = data || jsonb_build_object('statut','valide','titre','Contrat à durée indéterminée','html', %L) where path='edites/SS-RH-2026-013' returning data->>'statut'$q$, :'signe_cl')));
insert into tests.scenarios values ('P30','Le titre envoyé à la validation est ignoré','',
  (select coalesce(data->>'titre', '') from academie.docs where path = 'edites/SS-RH-2026-013'));
insert into tests.scenarios values ('P31','La personne déléguée ajoute un texte dans son bloc : refusé','ok|refusé',
  tests.agir('rh', format($q$insert into academie.docs (path,data) values ('edites/SS-RH-2026-016', jsonb_build_object('ref','SS/RH/2026/016','type','stage','nom','Y','statut','attente','html','<p>Autre attestation</p>' || %L)) returning 'ok'$q$, :'bloc_g'))
  || '|' || split_part(coalesce(tests.agir('impl', $$update academie.docs set data = data || '{"statut":"valide","html":"<p>Autre attestation</p><!--sig:attestation--><span class=\"pd\">Pour la gérante et par délégation</span><b>Personne C07</b>Chargée de programme. Salaire porté à 9 000 000 FCFA<!--/sig-->"}' where path='edites/SS-RH-2026-016' returning 'ok'$$), 'refusé'), ' :', 1));
insert into tests.scenarios values ('P32','Un numéro supprimé ne resert pas pour un autre document','ok|refusé',
  tests.agir('rh', $$delete from academie.docs where path = 'edites/SS-RH-2026-016' returning 'ok'$$)
  || '|' || split_part(coalesce(tests.agir('rh', format($q$insert into academie.docs (path,data) values ('edites/SS-RH-2026-016', jsonb_build_object('ref','SS/RH/2026/016','type','contrat','cid','C02','nom','X','statut','attente','html','<p>x</p>' || %L)) returning 'ok'$q$, :'bloc_g')), 'refusé'), ' :', 1));
insert into tests.scenarios values ('P33','Image coupée par &#10; dans un document soumis : refusée','refusé',
  split_part(coalesce(tests.agir('rh', format($q$insert into academie.docs (path,data) values ('edites/SS-RH-2026-014', jsonb_build_object('ref','SS/RH/2026/014','type','stage','nom','X','statut','attente','html', '<img src="' || left(%L, 80) || '&#10;' || substr(%L, 81) || '">' || %L)) returning 'ok'$q$, :'img', :'img', :'bloc_g')), 'refusé'), ' :', 1));
insert into tests.scenarios values ('P34','Repère de signature hors d''un bloc reconnu : refusé','refusé',
  split_part(coalesce(tests.agir('rh', format($q$insert into academie.docs (path,data) values ('edites/SS-RH-2026-015', jsonb_build_object('ref','SS/RH/2026/015','type','stage','nom','X','statut','attente','html', '<p>a<!--sig-->b</p><!--sig:foo-->c<!--/sig-->' || %L)) returning 'ok'$q$, :'bloc_g')), 'refusé'), ' :', 1));
