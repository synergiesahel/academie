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

-- Notes du manager (migration 20261220010000).
insert into tests.scenarios values ('S18','Reprise : la note de C06 sur C07 rangée dans son suivi est copiée','3',
  (select data->'items'->'M02'->>'n' from academie.docs where path = 'notes/C07_C06'));
insert into tests.scenarios values ('S19','Pas de reprise pour une personne que C06 n''encadre pas (C10)','0',
  (select count(*)::text from academie.docs where path = 'notes/C10_C06'));
insert into tests.scenarios values ('S20','La note reste aussi dans le suivi du manager','3',
  (select data->'notes'->'C07'->'M02'->>'n' from academie.docs where path = 'suivi/00000000-0000-4000-8000-000000000006'));
insert into tests.scenarios values ('S21','Changement de manager de C06 (C05 vers C02) par la gérante','ok',
  tests.agir('gerante', $$update academie.docs set data = data || '{"coach":"C02"}' where path='team/C06' returning 'ok'$$));
insert into tests.scenarios values ('S22','C06 ne lit plus les notes de son ancien manager C05','0',
  tests.agir('associate', $$select count(*)::text from academie.docs where path='notes/C06_C05'$$));
insert into tests.scenarios values ('S23','C05 ne lit plus ni ne modifie les notes de C06','0 refusé',
  tests.agir('senior', $$select count(*)::text from academie.docs where path='notes/C06_C05'$$) || ' ' ||
  tests.essai('senior', 'ecrire', $$update academie.docs set data = data || '{"items":{}}' where path='notes/C06_C05'$$));

-- Sous-actions proposées par le manager direct, dans ses notes (champ « sous », src/core/notes.js). Aucun droit nouveau.
select tests.agir('impl', $$insert into academie.docs (path,data) values ('suivi/00000000-0000-4000-8000-000000000007','{"cid":"C07","actions":{"a1":{"titre":"Rapport"}}}') on conflict (path) do nothing returning 'ok'$$) \g /dev/null
insert into tests.scenarios values ('S24','C06, manager direct de C07, propose une sous-action','ok',
  tests.agir('associate', $$update academie.docs set data = data || '{"sous":{"a1":{"s1":{"titre":"Relire","par":"Personne C06"}}}}' where path='notes/C07_C06' returning 'ok'$$));
insert into tests.scenarios values ('S25','C07 lit la proposition de son manager','Relire',
  tests.agir('impl', $$select data->'sous'->'a1'->'s1'->>'titre' from academie.docs where path='notes/C07_C06'$$));
insert into tests.scenarios values ('S26','C07 ne change pas la proposition, et C06 n''écrit pas dans le suivi de C07','refusé refusé',
  tests.essai('impl', 'ecrire', $$update academie.docs set data = data || '{"sous":{}}' where path='notes/C07_C06'$$) || ' ' ||
  tests.essai('associate', 'ecrire', $$update academie.docs set data = data || '{"actions":{}}' where path='suivi/00000000-0000-4000-8000-000000000007'$$));
insert into tests.scenarios values ('S27','Une personne qui n''encadre pas C07 ne lui propose rien (C08, C05)','refusé refusé',
  tests.essai('stagiaire', 'ecrire', $$insert into academie.docs (path,data) values ('notes/C07_C08','{"cid":"C07","coach":"C08","sous":{}}')$$) || ' ' ||
  tests.essai('senior', 'ecrire', $$insert into academie.docs (path,data) values ('notes/C07_C05','{"cid":"C07","coach":"C05","sous":{}}')$$));
-- Personne ne lit la proposition sans lire déjà le suivi de C07, donc ses actions.
insert into tests.scenarios select 'S28', 'Lecteurs de la proposition qui ne lisent pas le suivi de C07', '',
  coalesce(string_agg(cle, ', '), '') from tests.personas
  where cle <> 'hors'
    and tests.essai(cle, 'lire', $$select count(*)::text from academie.docs where path='notes/C07_C06'$$) = '1'
    and tests.essai(cle, 'lire', $$select count(*)::text from academie.docs where path='suivi/00000000-0000-4000-8000-000000000007'$$) <> '1';
