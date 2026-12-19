-- Scénarios après migration : journal des connexions et des changements d'accès, visiteurs non connectés.
-- Ces scénarios gardent leurs effets ; ils s'exécutent après la matrice.
create table tests.scenarios (code text primary key, libelle text, attendu text, obtenu text);

insert into tests.scenarios values ('S01','Compte C-VIT sans fiche : rattacher() refuse','',
  coalesce(tests.agir('hors', 'select academie.rattacher()'), ''));
insert into tests.scenarios values ('S02','Connexion refusée notée au journal','1',
  (select count(*)::text from academie.journal_acces where evenement = 'connexion_refusee' and acteur_email = 'hors@exemple.test'));
insert into tests.scenarios values ('S03','Première connexion d''une personne inscrite : rattacher() renvoie son rôle','Associate',
  tests.agir('assoc_sections', 'select academie.rattacher()'));
insert into tests.scenarios values ('S04','Rattachement et connexion notés au journal','rattachement,connexion',
  (select string_agg(evenement, ',' order by id) from academie.journal_acces where acteur_email = 'assoc.sections@exemple.test'));
insert into tests.scenarios values ('S05','Annuaire recalculé avec le nouveau compte et ses sections','["fiche", "livraison"]',
  (select (data->'map'->'00000000-0000-4000-8000-000000000011'->'sections')::text from academie.docs where path = 'annuaire/main'));
insert into tests.scenarios values ('S06','La Direction tente de changer un rôle','refusé',
  coalesce(tests.agir('direction', $$update academie.docs set data = data || '{"role":"Direction"}' where path='acces/associate_autre' returning 'ok'$$), 'refusé'));
insert into tests.scenarios values ('S07','La gérante change un rôle','ok',
  tests.agir('gerante', $$update academie.docs set data = data || '{"role":"Senior Associate"}' where path='acces/associate_autre' returning 'ok'$$));
insert into tests.scenarios values ('S08','Changement de rôle noté : qui, ancien et nouveau rôle','gerante@exemple.test : Associate -> Senior Associate',
  (select string_agg(acteur_email || ' : ' || (avant->>'role') || ' -> ' || (apres->>'role'), ' | ')
   from academie.journal_acces where evenement = 'changement_role'));
insert into tests.scenarios values ('S09','Annuaire mis à jour avec le nouveau rôle','Senior Associate',
  (select data->'map'->'00000000-0000-4000-8000-000000000010'->>'role' from academie.docs where path = 'annuaire/main'));
insert into tests.scenarios values ('S10','La gérante désactive un accès','ok',
  tests.agir('gerante', $$update academie.docs set data = data || '{"actif":false}' where path='acces/associate_autre' returning 'ok'$$));
insert into tests.scenarios values ('S11','Désactivation notée au journal','1',
  (select count(*)::text from academie.journal_acces where evenement = 'desactivation'));
insert into tests.scenarios values ('S12','La personne désactivée ne lit plus rien','0',
  tests.agir('associate_autre', $$select count(*)::text from academie.docs where col <> 'demandes'$$));
insert into tests.scenarios values ('S13','Visiteur non connecté (anon) : lecture de la table','refusé',
  tests.essai('anon', 'lire', $$select count(*)::text from academie.docs$$));
insert into tests.scenarios values ('S14','Visiteur non connecté (anon) : appel de rattacher()','refusé',
  tests.essai('anon', 'lire', $$select academie.rattacher()$$));
insert into tests.scenarios values ('S15','Compte connecté : appel direct d''une fonction d''écriture du journal','refusé',
  tests.essai('associate', 'lire', $$select academie_prive.noter_acces('connexion', null, null, null)::text$$));
insert into tests.scenarios values ('S16','Anciennes fonctions appelables par l''API supprimées','0',
  (select count(*)::text from pg_proc where pronamespace = 'academie'::regnamespace
     and proname in ('role_courant','est_admin','est_gerante','mon_cid','a_section','cid_de_uid','est_manager_de')));
insert into tests.scenarios values ('S17','Une connexion ordinaire est notée au journal','1',
  (select tests.agir('associate', 'select academie.rattacher()') ||
   '' || '') );
update tests.scenarios set obtenu = (select count(*)::text from academie.journal_acces where evenement = 'connexion' and acteur_email = 'associate@exemple.test') where code = 'S17';
