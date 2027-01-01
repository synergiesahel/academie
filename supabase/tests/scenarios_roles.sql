-- Scénarios des rôles (migration 20270101090000) : section « acces », son propre accès, rôle temporaire. Données fictives.
update academie.docs set data = data || '{"actif":true,"role":"Associate","sections":[]}' where path = 'acces/associate_autre';
update academie.docs set data = (data - 'temporaire') || '{"sections":["acces"]}' where path = 'acces/direction';
do $do$
declare j text := tests.auj(); d text; f text := (academie_prive.aujourdhui() + 10)::text;
  propre text := 'refusé : Votre propre accès est changé par une autre personne qui gère les accès.';
  autre text := 'refusé : Une autre personne qui gère les accès décide de cette demande.';
  lire text := $q$select (count(*) > 0)::text from academie.docs where %s$q$;
begin
  -- ---------- Qui change les rôles ----------
  perform tests.sc('Z01', 'Section Accès : changer un rôle', 'Senior Associate', 'direction', replace(tests.maj('acces/associate_autre', '{"role":"Senior Associate"}'), '''ok''', 'data->>''role'''));
  perform tests.sc('Z02', 'Section Accès : donner une section', 'ok', 'direction', tests.maj('acces/associate_autre', '{"sections":["comptabilite"]}'));
  perform tests.sc('Z03', 'Section Accès : son propre rôle', propre, 'direction', tests.maj('acces/direction', '{"role":"Gérante"}'));
  perform tests.sc('Z04', 'Section Accès : ses propres sections', propre, 'direction', tests.maj('acces/direction', '{"sections":["acces","comptabilite"]}'));
  perform tests.sc('Z05', 'Gérante : ses propres sections, quand une autre personne gère les accès', propre, 'gerante', tests.maj('acces/gerante', '{"sections":["tableau"]}'));
  perform tests.sc('Z06', 'Rôle inconnu', 'refusé : Ce rôle n''existe pas.', 'direction', tests.maj('acces/associate_autre', '{"role":"Chef"}'));
  perform tests.sc('Z07', 'Section inconnue', 'refusé : Cette section n''existe pas.', 'direction', tests.maj('acces/associate_autre', '{"sections":["paie"]}'));
  perform tests.sc('Z08', 'Section Accès : changer l''adresse d''une fiche', 'refusé : La gérante seule change l''adresse ou le compte d''une fiche d''accès.', 'direction', tests.maj('acces/associate_autre', '{"email":"autre@exemple.test"}'));
  perform tests.sc('Z09', 'Section Accès : inscrire une personne', 'ok', 'direction', tests.ins('acces/z9', '{"email":"z9@exemple.test","role":"Stagiaire","cid":"","uid":"","actif":true}'));
  perform tests.sc('Z10', 'Relier un compte déjà relié', 'refusé : Ce compte est déjà relié à une autre fiche d''accès.', 'direction', tests.maj('acces/z9', '{"uid":"00000000-0000-4000-8000-000000000006"}'));
  perform tests.sc('Z11', 'Section Accès : supprimer une fiche', 'refusé', 'direction', $q$delete from academie.docs where path = 'acces/z9' returning 'ok'$q$);
  perform tests.sc('Z12', 'Associate sans la section : changer un rôle', 'refusé', 'associate', tests.maj('acces/associate', '{"role":"Direction"}'));
  perform tests.sc('Z13', 'Rôle temporaire écrit à la main : ignoré', 'false', 'direction', replace(tests.maj('acces/associate_autre', format('{"temporaire":{"role":"Direction","debut":"%s","fin":"%s"}}', j, f)), '''ok''', '(data ? ''temporaire'')::text'));
  perform tests.sc('Z14', 'Section Accès : le journal des accès reste fermé', 'false', 'direction', $q$select (count(*) > 0)::text from academie.journal_acces$q$);
  update academie.docs set data = data || '{"role":"Associate","sections":[]}' where path = 'acces/associate_autre';

  -- ---------- Demande ----------
  d := '{"role":"%s","sections":%s,"debut":"%s","fin":"%s","mission":"%s"}';
  perform tests.sc('Z20', 'Demande sans mission', 'refusé : Décrivez la mission.', 'associate', tests.ins('demandesroles/r1', format(d, 'RH et support', '[]', j, f, ' ')));
  perform tests.sc('Z21', 'Demande du rôle Gérante', 'refusé : Le rôle de gérante ne se donne pas pour un temps : la gérante peut déléguer sa signature.', 'associate', tests.ins('demandesroles/r1', format(d, 'Gérante', '[]', j, f, 'Mission')));
  perform tests.sc('Z22', 'Demande d''un rôle plus bas', 'refusé : Choisissez un rôle plus élevé que le rôle habituel.', 'associate', tests.ins('demandesroles/r1', format(d, 'Stagiaire', '[]', j, f, 'Mission')));
  perform tests.sc('Z23', 'Demande de la section Accès', 'refusé : Cette section ne se demande pas.', 'associate', tests.ins('demandesroles/r1', format(d, '', '["acces"]', j, f, 'Mission')));
  perform tests.sc('Z24', 'Demande vide', 'refusé : Choisissez un rôle ou une section que cette personne n''a pas.', 'associate', tests.ins('demandesroles/r1', format(d, '', '[]', j, f, 'Mission')));
  perform tests.sc('Z25', 'Demande sans fin', 'refusé : Indiquez une date de début, puis une date de fin à venir.', 'associate', tests.ins('demandesroles/r1', format(d, 'RH et support', '[]', j, '', 'Mission')));
  perform tests.sc('Z26', 'Demande de plus de 90 jours', 'refusé : Un rôle temporaire dure 90 jours au plus.', 'associate', tests.ins('demandesroles/r1', format(d, 'RH et support', '[]', j, (j::date + 91)::text, 'Mission')));
  perform tests.sc('Z27', 'Demande déposée déjà accordée : remise en attente, à son nom', 'En attente 00000000-0000-4000-8000-000000000006', 'associate',
    replace(tests.ins('demandesroles/r1', (format(d, 'RH et support', '["comptabilite"]', j, f, 'Mission fictive')::jsonb || '{"statut":"Accordée","uid":"00000000-0000-4000-8000-000000000001"}')::text), '''ok''', '(data->>''statut'') || '' '' || (data->>''uid'')'));
  perform tests.sc('Z28', 'Deuxième demande', 'refusé : Vous avez déjà une demande en attente.', 'associate', tests.ins('demandesroles/r2', format(d, 'RH et support', '[]', j, f, 'Mission')));
  perform tests.sc('Z29', 'Demande de la gérante', 'refusé : La gérante a déjà tous les accès.', 'gerante', tests.ins('demandesroles/r3', format(d, 'Direction', '[]', j, f, 'Mission')));
  perform tests.sc('Z30', 'Lire la demande d''une autre personne', 'false', 'stagiaire', format(lire, 'col = ''demandesroles'''));
  perform tests.sc('Z31', 'Accorder sa propre demande', autre, 'associate', tests.maj('demandesroles/r1', '{"statut":"Accordée"}'));
  perform tests.sc('Z32', 'Accord par une personne qui ne gère pas les accès', 'refusé', 'rh', tests.maj('demandesroles/r1', '{"statut":"Accordée"}'));
  perform tests.sc('Z33', 'Refus sans motif', 'refusé : Indiquez le motif du refus.', 'direction', tests.maj('demandesroles/r1', '{"statut":"Refusée"}'));
  perform tests.sc('Z34', 'Avant l''accord : contrats fermés', 'false', 'associate', format(lire, 'col = ''rh'''));
  perform tests.sc('Z35', 'Accord avec des dates raccourcies', 'ok', 'direction', tests.maj('demandesroles/r1', format('{"statut":"Accordée","fin":"%s"}', (j::date + 5)::text)));

  -- ---------- Pendant la mission ----------
  perform tests.sc('Z40', 'Rôle du jour', 'RH et support', 'associate', 'select academie.rattacher()');
  perform tests.sc('Z41', 'Contrats ouverts', 'true', 'associate', format(lire, 'col = ''rh'''));
  perform tests.sc('Z42', 'Comptabilité ouverte', 'true', 'associate', format(lire, 'col = ''compta'''));
  perform tests.sc('Z43', 'Accès des autres fermés', 'false', 'associate', format(lire, 'path = ''acces/gerante'''));
  insert into tests.scenarios values ('Z44', 'Fiche : rôle habituel gardé, rôle temporaire à part', 'Associate/RH et support/' || (j::date + 5)::text,
    (select concat_ws('/', data->>'role', data->'temporaire'->>'role', data->'temporaire'->>'fin') from academie.docs where path = 'acces/associate'));
  insert into tests.scenarios values ('Z45', 'Annuaire : rôle habituel et rôle temporaire', 'Associate/RH et support',
    (select concat_ws('/', x->>'role', x->'temporaire'->>'role') from (select data->'map'->'00000000-0000-4000-8000-000000000006' x from academie.docs where path = 'annuaire/main') y));
  insert into tests.scenarios values ('Z46', 'Journal des accès', 'direction@exemple.test', (select acteur_email from academie.journal_acces where evenement = 'role_temporaire' order by id desc limit 1));
  perform tests.sc('Z47', 'Nouvelle demande pendant la mission', 'refusé : Un rôle temporaire est déjà accordé jusqu''au ' || to_char(j::date + 5, 'DD/MM/YYYY') || ' : il faut d''abord y mettre fin.', 'associate', tests.ins('demandesroles/r4', format(d, 'Direction', '[]', j, f, 'Mission')));
  perform tests.sc('Z48', 'Changer le rôle habituel garde le rôle temporaire', 'true', 'gerante', replace(tests.maj('acces/associate', '{"sections":["fiche"],"temporaire":null}'), '''ok''', '(data->''temporaire''->>''role'' = ''RH et support'')::text'));

  -- ---------- Retour seul, fin anticipée ----------
  update academie.docs set data = jsonb_set(data, '{temporaire,fin}', to_jsonb((j::date - 1)::text)) where path = 'acces/associate';
  perform tests.sc('Z50', 'Lendemain de la fin : rôle habituel', 'Associate', 'associate', 'select academie.rattacher()');
  perform tests.sc('Z51', 'Lendemain de la fin : contrats fermés', 'false', 'associate', format(lire, 'col = ''rh'''));
  update academie.docs set data = jsonb_set(jsonb_set(data, '{temporaire,fin}', to_jsonb(f)), '{temporaire,debut}', to_jsonb((j::date + 1)::text)) where path = 'acces/associate';
  perform tests.sc('Z52', 'Veille du début : rôle habituel', 'Associate', 'associate', 'select academie.rattacher()');
  update academie.docs set data = jsonb_set(data, '{temporaire,debut}', to_jsonb(j)) where path = 'acces/associate';
  perform tests.sc('Z53', 'Fin anticipée par la gérante', 'ok', 'gerante', tests.maj('demandesroles/r1', '{"statut":"Terminée"}'));
  perform tests.sc('Z54', 'Après la fin anticipée : rôle habituel', 'Associate', 'associate', 'select academie.rattacher()');
  perform tests.sc('Z55', 'Demande close, rouverte', 'refusé : Cette demande est close.', 'gerante', tests.maj('demandesroles/r1', '{"statut":"Accordée"}'));
  perform tests.sc('Z56', 'Demande effacée', 'refusé', 'gerante', $q$delete from academie.docs where path = 'demandesroles/r1' returning 'ok'$q$);
  perform tests.sc('Z57', 'Nouvelle demande, puis annulée', 'ok', 'associate', tests.ins('demandesroles/r5', format(d, 'Direction', '[]', j, f, 'Mission')));
  perform tests.sc('Z58', 'Annulation par une autre personne', 'refusé : Seule la personne qui a demandé annule sa demande, avant la décision.', 'gerante', tests.maj('demandesroles/r5', '{"statut":"Annulée"}'));
  perform tests.sc('Z59', 'Annulation par la personne', 'ok', 'associate', tests.maj('demandesroles/r5', '{"statut":"Annulée"}'));

  -- ---------- Une personne qui gère les accès demande pour elle-même ----------
  perform tests.sc('Z60', 'Section Accès portée par RH et support : demande', 'ok', 'gerante', tests.maj('acces/rh', '{"sections":["acces"]}'));
  perform tests.sc('Z61', 'Sa demande', 'ok', 'rh', tests.ins('demandesroles/r6', format(d, 'Direction', '[]', j, f, 'Mission')));
  perform tests.sc('Z62', 'Sa propre décision', autre, 'rh', tests.maj('demandesroles/r6', '{"statut":"Accordée"}'));
  perform tests.sc('Z63', 'Refus motivé par une autre', 'ok', 'direction', tests.maj('demandesroles/r6', '{"statut":"Refusée","motifRefus":"Pas nécessaire"}'));
  -- Promotion pendant une mission : le rôle temporaire ne rabaisse pas.
  insert into tests.scenarios values ('Z64', 'Promotion pendant une mission', 'Gérante',
    academie_prive.acces_du_jour(format('{"role":"Gérante","temporaire":{"role":"Direction","debut":"%s","fin":"%s"}}', j, f)::jsonb)->>'role');
  update academie.docs set data = data || '{"sections":[]}' where path in ('acces/rh', 'acces/direction', 'acces/associate');
  delete from academie.docs where path = 'acces/z9';
end $do$;
