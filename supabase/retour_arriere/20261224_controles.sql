-- Retour arrière de 20261224090000_controles_metier.sql : le déclencheur et ses fonctions.
-- Aucun document n'est modifié. Les droits redeviennent ceux du 20 décembre 2026.
drop trigger if exists academie_metier on academie.docs;
drop function if exists academie_prive.controler_metier();
drop function if exists academie_prive.rang_evaluation(text);
drop function if exists academie_prive.seuls_changent(jsonb, jsonb, text[]);
drop function if exists academie_prive.contenu_paie(jsonb);
drop function if exists academie_prive.nombre(jsonb);
drop function if exists academie_prive.refuser(text);
