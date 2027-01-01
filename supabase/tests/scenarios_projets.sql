-- Scénarios des projets (migration 20270102090000). Données fictives. tests.sc, tests.maj, tests.ins : scénarios précédents.
-- C05 a le rôle Senior Associate, C09 et C11 le rôle Associate ; C11 reçoit ici le grade Chef de projet.
do $do$
declare p text := '{"nom":"%s","partenaire":"Partenaire fictif","responsable":"%s","echeance":"","statut":"Ouvert"}';
  a text := '{"id":"%s","cid":"%s","titre":"Action %s","statut":"À faire","week":"2026-12-14","mail":{"to":"x@exemple.test"},"projet":"%s"}';
  s text := $q$insert into academie.docs(path,data) values ('suivi/{uid}', '{"uid":"{uid}","cid":"{cid}","actions":{%s}}') on conflict (path) do update
    set data = academie.docs.data || jsonb_build_object('actions', coalesce(academie.docs.data->'actions', '{}') || (excluded.data->'actions')) returning 'ok'$q$;
  non text := 'refusé : Un projet est créé par un senior associate, un chef de projet, un directeur ou la direction générale.';
  tenu text := 'refusé : Ce projet est tenu par son responsable, la personne qui l''a créé ou la direction générale.';
begin
  -- Avant le premier projet, rien ne change
  perform tests.sc('J01', 'Sans projet ouvert : une action se crée comme avant', 'ok', 'assoc_recrut', format(s, '"n0":{"titre":"Ancienne","week":"2026-12-14"}'));
  -- Qui crée
  perform tests.sc('J02', 'Projet créé par une associate', non, 'assoc_recrut', tests.ins('projets/x', format(p, 'Refusé', 'C09')));
  perform tests.sc('J03', 'Projet créé par RH et support', non, 'rh', tests.ins('projets/x', format(p, 'Refusé', 'C04')));
  perform tests.sc('J04', 'Projet créé par un compte sans accès', non, 'hors', tests.ins('projets/x', format(p, 'Refusé', 'C09')));
  perform tests.sc('J05', 'Projet créé par une senior associate (rôle)', 'ok', 'senior', tests.ins('projets/p1', format(p, 'Projet Alpha', 'C09')));
  perform tests.sc('J06', 'Projet créé par une responsable de bureau', 'ok', 'resp_bureau', tests.ins('projets/p2', format(p, '  Projet   Beta ', 'C03')));
  perform tests.sc('J07', 'Projet créé par la direction', 'ok', 'direction', tests.ins('projets/p3', format(p, 'Fonctionnement interne', 'C01')));
  perform tests.sc('J08', 'Projet créé par la gérante', 'ok', 'gerante', tests.ins('projets/p4', format(p, 'Projet vide', 'C01')));
  perform tests.sc('J09', 'Associate, puis grade Chef de projet donné par RH', 'ok', 'rh', tests.maj('team/C11', '{"grade":"Chef de projet"}'));
  perform tests.sc('J10', 'Projet créé par un chef de projet (grade)', 'ok', 'assoc_sections', tests.ins('projets/p5', format(p, 'Projet Delta', 'C11')));
  -- Personne ne se donne ce droit
  perform tests.sc('J11', 'RH change son propre grade', 'refusé : Votre manager et votre grade sont modifiés par une autre personne de l''administration.', 'rh', tests.maj('team/C04', '{"grade":"Chef de projet"}'));
  perform tests.sc('J12', 'RH supprime sa propre fiche', 'refusé : Votre propre fiche est créée ou retirée par la gérante.', 'rh', $q$delete from academie.docs where path = 'team/C04' returning 'ok'$q$);
  perform tests.sc('J13', 'Une associate change son grade', 'refusé', 'assoc_recrut', tests.maj('team/C09', '{"grade":"Chef de projet"}'));
  -- Contenu
  perform tests.sc('J14', 'Auteur et nom du responsable inscrits par la base', 'Personne C05, Personne C09', 'associate', $q$select (data->>'par') || ', ' || (data->>'responsableNom') from academie.docs where path = 'projets/p1'$q$);
  perform tests.sc('J15', 'Nom net', 'Projet Beta', 'associate', $q$select data->>'nom' from academie.docs where path = 'projets/p2'$q$);
  perform tests.sc('J16', 'Deux projets du même nom', 'refusé : Un projet porte déjà ce nom.', 'direction', tests.ins('projets/x', format(p, 'projet alpha', 'C09')));
  perform tests.sc('J17', 'Responsable inconnu', 'refusé : Choisissez le responsable du projet dans l''équipe.', 'direction', tests.ins('projets/x', format(p, 'Autre', 'C99')));
  perform tests.sc('J18', 'Projet sans nom', 'refusé : Le nom du projet est obligatoire, en 120 caractères au plus.', 'direction', tests.ins('projets/x', format(p, ' ', 'C09')));
  perform tests.sc('J19', 'Tout le monde lit la liste', '5', 'stagiaire', $q$select count(*)::text from academie.docs where col = 'projets'$q$);
  perform tests.sc('J20', 'Compte sans accès : liste vide', '0', 'hors', $q$select count(*)::text from academie.docs where col = 'projets'$q$);
  -- Qui tient
  perform tests.sc('J21', 'Projet modifié par son responsable', 'ok', 'assoc_recrut', tests.maj('projets/p1', '{"echeance":"2027-01-31"}'));
  perform tests.sc('J22', 'Projet modifié par qui l''a créé', 'ok', 'senior', tests.maj('projets/p1', '{"partenaire":"Autre"}'));
  perform tests.sc('J23', 'Projet modifié par une autre associate', tenu, 'associate', tests.maj('projets/p1', '{"statut":"Clos"}'));
  perform tests.sc('J24', 'Une associate se désigne responsable', tenu, 'associate', tests.maj('projets/p1', '{"responsable":"C06"}'));
  perform tests.sc('J25', 'Auteur du projet réécrit : sans effet', 'Personne C05', 'assoc_recrut', $q$update academie.docs set data = data || '{"par":"X","parUid":"{uid}"}' where path = 'projets/p1' returning data->>'par'$q$);
  -- Actions
  perform tests.sc('J26', 'Action nouvelle sans projet, dans son suivi', 'refusé : Choisissez le projet de cette action.', 'assoc_recrut', format(s, '"n1":{"titre":"N","week":"2026-12-14"}'));
  perform tests.sc('J27', 'Action nouvelle sur un projet inconnu', 'refusé : Ce projet n''existe pas ou n''existe plus.', 'assoc_recrut', format(s, '"n1":{"titre":"N","projet":"zz"}'));
  perform tests.sc('J28', 'Action nouvelle avec son projet', 'ok', 'associate', format(s, '"n1":{"titre":"N","week":"2026-12-14","statut":"En cours","projet":"p1","mail":{"to":"x@exemple.test"}}'));
  perform tests.sc('J29', 'Ancienne action sans projet : statut modifié', 'ok', 'assoc_recrut', format(s, '"n0":{"titre":"Ancienne","week":"2026-12-14","statut":"Terminé"}'));
  perform tests.sc('J30', 'Ancienne action partagée, reprise dans son suivi', 'ok', 'associate', format(s, '"a06":{"titre":"Rapport mensuel","statut":"Terminé","week":"2026-12-14"}'));
  perform tests.sc('J31', 'Ancienne action rattachée ensuite', 'ok', 'assoc_recrut', format(s, '"n0":{"titre":"Ancienne","week":"2026-12-14","statut":"Terminé","projet":"p2"}'));
  perform tests.sc('J32', 'Action détachée de son projet', 'refusé : Une action rattachée à un projet peut en changer, pas en perdre.', 'assoc_recrut', format(s, '"n0":{"titre":"Ancienne","week":"2026-12-14","statut":"Terminé"}'));
  perform tests.sc('J33', 'Action partagée sans projet, créée par RH', 'refusé : Choisissez le projet de cette action.', 'rh', tests.ins('actions/b1', format(a, 'b1', 'C10', 'B1', '')));
  perform tests.sc('J34', 'Action partagée avec son projet, créée par RH', 'ok', 'rh', tests.ins('actions/b1', format(a, 'b1', 'C10', 'B1', 'p1')));
  perform tests.sc('J35', 'Ancienne action partagée modifiée par RH', 'ok', 'rh', tests.maj('actions/a10', '{"statut":"En cours"}'));
  perform tests.sc('J36', 'Suivi sans changement d''action', 'ok', 'assoc_recrut', tests.maj('suivi/00000000-0000-4000-8000-000000000009', '{"vu":"2026-12-27"}'));
  -- Toutes les actions d'un projet, pour son responsable
  perform tests.sc('J37', 'Le responsable lit toutes les actions de son projet', 'b1 C10, n1 C06', 'assoc_recrut', $q$select string_agg((x->>'id') || ' ' || (x->>'cid'), ', ' order by x->>'id') from jsonb_array_elements(academie.actions_de_mes_projets()) x$q$);
  perform tests.sc('J38', 'Sans les courriels préparés', 'false', 'assoc_recrut', $q$select bool_or(x ? 'mail')::text from jsonb_array_elements(academie.actions_de_mes_projets()) x$q$);
  perform tests.sc('J39', 'Un autre participant ne les lit pas', '[]', 'associate', $q$select academie.actions_de_mes_projets()::text$q$);
  perform tests.sc('J40', 'Un compte sans accès non plus', '[]', 'hors', $q$select academie.actions_de_mes_projets()::text$q$);
  perform tests.sc('J41', 'Action reprise dans le suivi, rattachée par la gérante', 'ok', 'gerante', $q$update academie.docs set data = jsonb_set(data, '{actions,a06,projet}', '"p3"') where path = 'suivi/00000000-0000-4000-8000-000000000006' returning 'ok'$q$);
  perform tests.sc('J47', 'La version du suivi remplace la version partagée', 'a06 Terminé', 'gerante', $q$select string_agg((x->>'id') || ' ' || (x->>'statut'), ', ') from jsonb_array_elements(academie.actions_de_mes_projets()) x$q$);
  -- Clore et supprimer
  perform tests.sc('J42', 'Projet qui a des actions : supprimé', 'refusé : Ce projet a des actions : il se clôt, il ne se supprime pas.', 'gerante', $q$delete from academie.docs where path = 'projets/p1' returning 'ok'$q$);
  perform tests.sc('J43', 'Projet sans action : supprimé par une associate', tenu, 'associate', $q$delete from academie.docs where path = 'projets/p4' returning 'ok'$q$);
  perform tests.sc('J44', 'Projet sans action : supprimé par qui le tient', 'ok', 'gerante', $q$delete from academie.docs where path = 'projets/p4' returning 'ok'$q$);
  perform tests.sc('J45', 'Projet clos par son responsable', 'ok', 'assoc_recrut', tests.maj('projets/p1', '{"statut":"Clos"}'));
  perform tests.sc('J46', 'Action d''un projet clos : statut modifié', 'ok', 'associate', format(s, '"n1":{"titre":"N","week":"2026-12-14","statut":"Terminé","projet":"p1"}'));
  -- Rôle temporaire (migration 20270101090000) : il ouvre la création pendant la mission, pas après
  update academie.docs set data = data || jsonb_build_object('temporaire', jsonb_build_object('role', 'Senior Associate', 'sections', '[]'::jsonb,
    'debut', academie_prive.aujourdhui()::text, 'fin', (academie_prive.aujourdhui() + 5)::text)) where path = 'acces/associate';
  perform tests.sc('J48', 'Projet créé pendant un rôle temporaire de senior associate', 'ok', 'associate', tests.ins('projets/p8', format(p, 'Projet de mission', 'C06')));
  update academie.docs set data = jsonb_set(jsonb_set(data, '{temporaire,debut}', '"2026-12-01"'), '{temporaire,fin}', '"2026-12-02"') where path = 'acces/associate';
  perform tests.sc('J49', 'Projet créé après la fin du rôle temporaire', non, 'associate', tests.ins('projets/p9', format(p, 'Refusé', 'C06')));
  update academie.docs set data = data - 'temporaire' where path = 'acces/associate';
end $do$;
