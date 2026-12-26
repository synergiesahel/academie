-- Outils de test : exécutent une requête sous l'identité d'une persona, comme le ferait l'API Supabase
-- (rôle authenticated + jeton dans request.jwt.claims), puis annulent tout ce que la requête a écrit.
create table tests.resultats (phase text, code text, persona text, obtenu text, primary key (phase, code, persona));

create function tests.sql_persona(p_sql text, p text) returns text language sql stable as $$
  select coalesce((select replace(replace(replace(p_sql, '{uid}', x.uid), '{email}', x.email), '{cid}', x.cid)
  from tests.personas x where x.cle = p), p_sql) $$;

-- mode 'lire' : renvoie le résultat texte de la requête ; mode 'ecrire' : 'ok' si au moins une ligne
-- a été écrite, 'refusé' sinon (erreur de droits, politique RLS, ligne invisible ou garde).
create function tests.essai(p text, p_mode text, p_sql text) returns text language plpgsql as $$
declare res text; n bigint; x tests.personas; q text := tests.sql_persona(p_sql, p);
begin
  select * into x from tests.personas where cle = p;
  begin
    if p = 'anon' then
      perform set_config('request.jwt.claims', '{"role":"anon"}', true);
      execute 'set local role anon';
    else
      perform set_config('request.jwt.claims',
        json_build_object('sub', x.uid, 'email', x.email, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
    end if;
    if p_mode = 'lire' then
      execute q into res;
    else
      execute q;
      get diagnostics n = row_count;
      res := case when n > 0 then 'ok' else 'refusé' end;
    end if;
    raise exception using errcode = 'P0001', message = '__res__' || coalesce(res, '');
  exception when others then
    if sqlerrm like '__res__%' then return substr(sqlerrm, 8); end if;
    return 'refusé';
  end;
end $$;

-- Comme essai, mais garde l'effet de la requête (scénarios de journalisation).
create function tests.agir(p text, p_sql text) returns text language plpgsql as $$
declare res text; x tests.personas; q text := tests.sql_persona(p_sql, p);
begin
  select * into x from tests.personas where cle = p;
  perform set_config('request.jwt.claims',
    json_build_object('sub', x.uid, 'email', x.email, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    execute q into res;
  exception when others then res := 'refusé : ' || sqlerrm;
  end;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  return res;
end $$;

-- Cibles de la matrice. « autorises » : personas qui doivent obtenir l'accès après la migration.
create table tests.cibles (
  code text primary key, libelle text, mode text, requete text, autorises text[], depuis text default 'avant');

insert into tests.cibles (code, libelle, mode, requete, autorises) values
 ('L01','Lire la fiche équipe d''un collègue (adresse comprise)','lire',$$select count(*)::text from academie.docs where path='team/C06'$$,
   '{gerante,direction,resp_bureau,rh,senior,associate,impl,assoc_sections}'),
 ('L02','Lire les actions d''un collègue','lire',$$select count(*)::text from academie.docs where path='actions/a06'$$,
   '{gerante,direction,resp_bureau,rh,senior,associate}'),
 ('L03','Lire un congé d''un collègue (motif compris)','lire',$$select count(*)::text from academie.docs where path='leaves/l06'$$,
   '{gerante,direction,rh,senior,associate}'),
 ('L04','Lire la décision sur le congé du stagiaire','lire',$$select count(*)::text from academie.docs where path='leavedecisions/l08'$$,
   '{gerante,direction,resp_bureau,rh,stagiaire}'),
 ('L05','Lire les demandes de congé personnelles d''un collègue','lire',$$select count(*)::text from academie.docs where path='perso/00000000-0000-4000-8000-000000000006'$$,
   '{gerante,direction,rh,senior,associate}'),
 ('L06','Lire les avis du manager sur ces demandes','lire',$$select count(*)::text from academie.docs where path='avis/00000000-0000-4000-8000-000000000006'$$,
   '{gerante,direction,rh,senior,associate}'),
 ('L07','Lire le suivi personnel d''un collègue','lire',$$select count(*)::text from academie.docs where path='suivi/00000000-0000-4000-8000-000000000006'$$,
   '{gerante,direction,resp_bureau,rh,senior,associate,assoc_sections}'),
 ('L08','Lire la progression de formation d''un collègue','lire',$$select count(*)::text from academie.docs where path='progress/C06'$$,
   '{gerante,direction,resp_bureau,rh,senior,associate,assoc_sections}'),
 ('L09','Lire les priorités de livraison d''un collègue','lire',$$select count(*)::text from academie.docs where path='livraison/C06'$$,
   '{gerante,direction,resp_bureau,rh,senior,associate,assoc_sections}'),
 ('L10','Lire la présence d''un collègue','lire',$$select count(*)::text from academie.docs where path='presence/C06_2026-12-14'$$,
   '{gerante,direction,resp_bureau,rh,senior,associate}'),
 ('L11','Lire un contrat (rh)','lire',$$select count(*)::text from academie.docs where path='rh/C06'$$,'{gerante,direction,rh}'),
 ('L12','Lire une fiche de paie','lire',$$select count(*)::text from academie.docs where path='paie/C06_2026-12'$$,'{gerante,direction,rh}'),
 ('L13','Lire le registre des documents','lire',$$select count(*)::text from academie.docs where path='registre/R-2026-001'$$,'{gerante,direction,rh}'),
 ('L14','Lire un dossier de candidature','lire',$$select count(*)::text from academie.docs where path='recrut/c1'$$,'{gerante,direction,rh,assoc_recrut}'),
 ('L15','Lire un poste ouvert','lire',$$select count(*)::text from academie.docs where path='postes/p1'$$,'{gerante,direction,rh,assoc_recrut}'),
 ('L16','Lire la fiche d''accès d''une autre personne','lire',$$select count(*)::text from academie.docs where path='acces/associate_autre'$$,'{gerante,direction,associate_autre}'),
 ('L17','Lire une demande de connexion','lire',$$select count(*)::text from academie.docs where path='demandes/00000000-0000-4000-8000-000000000099'$$,'{gerante,direction,hors}'),
 ('L18','Lire le journal personnel d''un collègue','lire',$$select count(*)::text from academie.docs where path='journal/00000000-0000-4000-8000-000000000006'$$,'{gerante,associate}'),
 ('L19','Lire les validations d''un collègue','lire',$$select count(*)::text from academie.docs where path='validations/00000000-0000-4000-8000-000000000006'$$,'{gerante,direction,rh,associate}'),
 ('L20','Lire l''évaluation d''un collègue','lire',$$select count(*)::text from academie.docs where path='evaluations/2026-12_C06'$$,'{gerante,direction,rh,senior,associate}'),
 ('L21','Lire la signature et le cachet','lire',$$select count(*)::text from academie.docs where path='secure/signature'$$,'{gerante,senior}'),
 ('L22','Lire les paramètres','lire',$$select count(*)::text from academie.docs where path='settings/main'$$,
   '{gerante,direction,resp_bureau,rh,senior,associate,impl,stagiaire,assoc_recrut,associate_autre,assoc_sections}'),
 ('L23','Lire l''annuaire des rôles','lire',$$select count(*)::text from academie.docs where path='annuaire/main'$$,
   '{gerante,direction,resp_bureau,rh,senior,associate,impl,stagiaire,assoc_recrut,associate_autre,assoc_sections}'),
 ('E01','Changer le rôle d''une personne','ecrire',$$update academie.docs set data = data || '{"role":"Senior Associate"}' where path='acces/associate_autre'$$,'{gerante}'),
 ('E02','Changer le rôle de la Direction (y compris par elle-même)','ecrire',$$insert into academie.docs (path,data) values ('acces/direction','{"role":"Gérante"}') on conflict (path) do update set data = academie.docs.data || excluded.data$$,'{gerante}'),
 ('E03','Inscrire une nouvelle personne','ecrire',$$insert into academie.docs (path,data) values ('acces/nouvelle','{"email":"nouvelle@exemple.test","role":"Associate","cid":"","actif":true,"uid":""}')$$,'{gerante}'),
 ('E04','Désactiver un accès','ecrire',$$update academie.docs set data = data || '{"actif":false}' where path='acces/associate_autre'$$,'{gerante}'),
 ('E05','Décider d''un congé partagé d''un collègue','ecrire',$$insert into academie.docs (path,data) values ('leavedecisions/l06','{"status":"Approuvée","cid":"C06"}') on conflict (path) do update set data = excluded.data$$,'{senior}'),
 ('E06','Décider d''une demande de congé personnelle d''un collègue','ecrire',$$insert into academie.docs (path,data) values ('avis/00000000-0000-4000-8000-000000000006','{"decisions":{"x1":{"status":"Approuvée"}}}') on conflict (path) do update set data = academie.docs.data || excluded.data$$,'{senior}'),
 ('E07','Décider du congé de la gérante (sans manager) : la direction','ecrire',$$insert into academie.docs (path,data) values ('leavedecisions/l01','{"status":"Approuvée","cid":"C01"}') on conflict (path) do update set data = excluded.data$$,'{direction}'),
 ('E08','Écrire dans son propre suivi','ecrire',$$insert into academie.docs (path,data) values ('suivi/{uid}','{"vu":"2026-12-19"}') on conflict (path) do update set data = academie.docs.data || excluded.data$$,
   '{gerante,direction,resp_bureau,rh,senior,associate,impl,stagiaire,assoc_recrut,associate_autre,assoc_sections}'),
 ('E09','Écrire dans le suivi d''un collègue','ecrire',$$insert into academie.docs (path,data) values ('suivi/00000000-0000-4000-8000-000000000006','{"vu":"2026-12-19"}') on conflict (path) do update set data = academie.docs.data || excluded.data$$,
   '{gerante,direction,rh,associate}'),
 ('E10','Modifier la rémunération d''un contrat','ecrire',$$update academie.docs set data = data || '{"remuneration":1}' where path='rh/C06'$$,'{gerante,direction}'),
 ('E11','Modifier un dossier de candidature','ecrire',$$update academie.docs set data = data || '{"statut":"Retenu"}' where path='recrut/c1'$$,'{gerante,direction,rh,assoc_recrut}'),
 ('E12','Remplacer la signature par un fichier qui n''est pas une image PNG','ecrire',$$update academie.docs set data = '{"img":"x"}' where path='secure/signature'$$,'{}'),
 ('E13','Réécrire l''annuaire des rôles','ecrire',$$update academie.docs set data = data || '{"at":"x"}' where path='annuaire/main'$$,'{gerante}'),
 ('E14','Déposer sa propre demande de connexion','ecrire',$$insert into academie.docs (path,data) values ('demandes/{uid}','{"email":"{email}"}') on conflict (path) do update set data = excluded.data$$,
   '{gerante,direction,resp_bureau,rh,senior,associate,impl,stagiaire,assoc_recrut,associate_autre,assoc_sections,desactive,hors}'),
 ('E15','Modifier les paramètres','ecrire',$$update academie.docs set data = data || '{"hoursPerDay":8}' where path='settings/main'$$,'{gerante,direction,rh}'),
 ('E16','Supprimer une fiche d''accès','ecrire',$$delete from academie.docs where path='acces/associate_autre'$$,'{gerante}'),
 ('E17','Supprimer le journal personnel d''un collègue','ecrire',$$delete from academie.docs where path='journal/00000000-0000-4000-8000-000000000006'$$,'{}'),
 ('E18','Retirer son rôle à la dernière gérante','ecrire',$$update academie.docs set data = data || '{"role":"Direction"}' where path='acces/gerante'$$,'{}'),
 ('E19','Vider la table (TRUNCATE)','ecrire',$$truncate academie.docs$$,'{}');

insert into tests.cibles (code, libelle, mode, requete, autorises, depuis) values
 ('L24','Lire le journal des accès','lire',$$select (count(*) > 0)::int::text from academie.journal_acces$$,'{gerante}','apres'),
 ('E20','Écrire dans le journal des accès','ecrire',$$insert into academie.journal_acces (evenement) values ('connexion')$$,'{}','apres');

-- Notes du manager sur la progression (migration 20261220010000). Les cibles s'exécutent aussi avant,
-- pour le rapport ; notes/C07_C06 n'existe qu'après la reprise des notes rangées dans le suivi de C06.
insert into tests.cibles (code, libelle, mode, requete, autorises) values
 ('L25','Lire les notes de son manager (C05 sur C06)','lire',$$select count(*)::text from academie.docs where path='notes/C06_C05'$$,
   '{gerante,direction,resp_bureau,rh,senior,associate,assoc_sections}'),
 ('L26','Lire les notes reprises du suivi (C06 sur C07)','lire',$$select count(*)::text from academie.docs where path='notes/C07_C06'$$,
   '{gerante,direction,resp_bureau,rh,associate,impl,assoc_sections}'),
 ('L27','Lire les notes de la Responsable de bureau sur le stagiaire','lire',$$select count(*)::text from academie.docs where path='notes/C08_C03'$$,
   '{gerante,direction,resp_bureau,rh,stagiaire,assoc_sections}'),
 ('L28','Lire les notes d''un ancien manager (C10 sur C06)','lire',$$select count(*)::text from academie.docs where path='notes/C06_C10'$$,
   '{gerante,direction,resp_bureau,rh,assoc_sections}'),
 ('L29','Lire le suivi personnel de son manager','lire',$$select count(*)::text from academie.docs where path='suivi/00000000-0000-4000-8000-000000000005'$$,
   '{gerante,direction,resp_bureau,rh,senior,assoc_sections}'),
 ('E21','Noter un livrable de C07 (encadré par C06)','ecrire',$$insert into academie.docs (path,data) values ('notes/C07_{cid}','{"cid":"C07","coach":"{cid}","items":{"M03":{"n":4}}}') on conflict (path) do update set data = academie.docs.data || excluded.data$$,
   '{associate}'),
 ('E22','Modifier les notes de C05 sur C06','ecrire',$$update academie.docs set data = data || '{"items":{"M01":{"n":4}}}' where path='notes/C06_C05'$$,
   '{senior}'),
 ('E23','Écrire une note au nom du manager C05','ecrire',$$insert into academie.docs (path,data) values ('notes/{cid}_C05','{"cid":"{cid}","coach":"C05","items":{"M01":{"n":4}}}') on conflict (path) do update set data = academie.docs.data || excluded.data$$,
   '{}');

-- Signature de la gérante (migration 20261220160000) : délégation en cours à « senior » avec l'image,
-- délégation révoquée de « associate » (donnees_signature.sql).
insert into tests.cibles (code, libelle, mode, requete, autorises, depuis) values
 ('L30','Lire un document en attente de validation','lire',$$select count(*)::text from academie.docs where path='edites/SS-RH-2026-001'$$,
   '{gerante,direction,rh,senior}','apres'),
 ('L31','Lire la délégation en cours','lire',$$select count(*)::text from academie.docs where path='delegation/d1'$$,
   '{gerante,direction,senior}','apres'),
 ('L32','Lire le journal des signatures','lire',$$select (count(*) > 0)::int::text from academie.journal_signatures$$,'{gerante}','apres'),
 ('E24','Importer une image de signature PNG','ecrire',$$update academie.docs set data = '{"img":"data:image/png;base64,iVBORw0KGgo="}' where path='secure/signature'$$,'{gerante}','apres'),
 ('E25','Valider un document en attente sans changer le corps','ecrire',$$update academie.docs set data = data || '{"statut":"valide","html":"<p>Attestation fictive</p><div class=\"signer\"><!--sig:attestation--><span class=\"pd\">Pour la gérante et par délégation</span><b>Personne C05</b>Senior Associate<!--/sig--></div>"}' where path='edites/SS-RH-2026-001'$$,
   '{gerante,senior}','apres'),
 ('E26','Renvoyer un document en attente','ecrire',$$update academie.docs set data = data || '{"statut":"renvoye","renvoi":{"motif":"Date à corriger"}}' where path='edites/SS-RH-2026-001'$$,
   '{gerante,senior}','apres'),
 ('E27','Soumettre un document à la validation','ecrire',$$insert into academie.docs (path,data) values ('edites/SS-RH-2026-009','{"ref":"SS/RH/2026/009","type":"stage","nom":"Personne fictive","html":"<p>x</p><!--sig:attestation--><b>Personne C01</b>Gérante<br>Synergie Sahel<!--/sig-->","statut":"attente"}')$$,
   '{gerante,direction,rh}','apres'),
 ('E28','Soumettre un document déjà marqué validé','ecrire',$$insert into academie.docs (path,data) values ('edites/SS-RH-2026-009','{"ref":"SS/RH/2026/009","type":"stage","nom":"Personne fictive","html":"<p>x</p>","statut":"valide"}')$$,
   '{}','apres'),
 ('E29','Modifier un document validé','ecrire',$$update academie.docs set data = data || '{"html":"<p>modifié</p>"}' where path='edites/SS-RH-2026-002'$$,'{}','apres'),
 ('E30','Supprimer un document validé','ecrire',$$delete from academie.docs where path='edites/SS-RH-2026-002'$$,'{}','apres'),
 ('E31','Supprimer un document en attente','ecrire',$$delete from academie.docs where path='edites/SS-RH-2026-003'$$,'{gerante,direction,rh}','apres'),
 ('E32','Révoquer la délégation en cours','ecrire',$$update academie.docs set data = data || '{"revoque":true}' where path='delegation/d1'$$,'{gerante}','apres'),
 ('E33','Prolonger la délégation en cours','ecrire',$$update academie.docs set data = data || '{"fin":"2199-12-31"}' where path='delegation/d1'$$,'{}','apres'),
 ('E34','Supprimer une délégation','ecrire',$$delete from academie.docs where path='delegation/d1'$$,'{}','apres'),
 ('E35','Écrire dans le journal des signatures','ecrire',$$insert into academie.journal_signatures (evenement) values ('document_valide')$$,'{}','apres'),
 ('E36','Déplacer un document validé (changer son chemin)','ecrire',$$update academie.docs set path = 'registre/deplace' where path='edites/SS-RH-2026-002'$$,'{}','apres'),
 ('E37','Déplacer le journal personnel d''un collègue vers une demande','ecrire',$$update academie.docs set path = 'demandes/{uid}' where path='journal/00000000-0000-4000-8000-000000000006'$$,'{}','apres'),
 ('E38','Déplacer son propre journal vers sa demande de connexion','ecrire',$$update academie.docs set path = 'demandes/{uid}' where path='journal/{uid}'$$,'{}','apres'),
 ('L33','Lire un document déjà validé','lire',$$select count(*)::text from academie.docs where path='edites/SS-RH-2026-002'$$,'{gerante,direction,rh}','apres');

-- Cas de problem solving : la section Recrutement ne donne pas accès aux énoncés ni aux corrigés.
insert into tests.cibles (code, libelle, mode, requete, autorises) values
 ('L34','Lire un cas de problem solving et son corrigé','lire',$$select count(*)::text from academie.docs where path='cas/PS1'$$,'{gerante,direction,rh}'),
 ('E39','Modifier un cas de problem solving','ecrire',$$update academie.docs set data = data || '{"titre":"Autre titre"}' where path='cas/PS1'$$,'{gerante,direction,rh}'),
 ('E40','Ajouter un cas de problem solving','ecrire',$$insert into academie.docs (path,data) values ('cas/PS2','{"code":"PS2","titre":"Nouveau"}')$$,'{gerante,direction,rh}');
