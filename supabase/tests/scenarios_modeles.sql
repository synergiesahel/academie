-- Scénarios des modèles de contrat (migration 20270102150000). Données fictives. tests.sc, tests.maj, tests.ins : scénarios précédents.
do $do$
declare m text := '{"titre":"Modèle fictif","version":"v1","texte":"Texte fictif"}'; n text := $q$select count(*)::text from academie.docs where col = 'modeles'$q$;
begin
  perform tests.sc('MC01', 'Modèle enregistré par la direction', 'ok', 'direction', tests.ins('modeles/cdd', m));
  perform tests.sc('MC02', 'Modèle enregistré par la gérante', 'ok', 'gerante', tests.ins('modeles/cdi', m));
  perform tests.sc('MC03', 'Modèle remplacé par la gérante', 'ok', 'gerante', tests.maj('modeles/cdd', '{"version":"v2"}'));
  perform tests.sc('MC04', 'Modèle changé par RH et support', 'refusé', 'rh', tests.maj('modeles/cdd', '{"version":"v9"}'));
  perform tests.sc('MC05', 'RH et support lit les modèles', '2', 'rh', n);
  perform tests.sc('MC06', 'Une associate ne les lit pas', '0', 'associate', n);
  perform tests.sc('MC07', 'Une responsable de bureau non plus', '0', 'resp_bureau', n);
  perform tests.sc('MC08', 'Un compte sans accès non plus', '0', 'hors', n);
  perform tests.sc('MC09', 'Un modèle ne se supprime pas', 'refusé', 'gerante', $q$delete from academie.docs where path = 'modeles/cdd' returning 'ok'$q$);
  perform tests.sc('MC10', 'Informations du contrat ajoutées par RH à une fiche', 'ok', 'rh', tests.maj('rh/C06', '{"contrat":{"categorie":"Fictive"}}'));
end $do$;
