-- Retour arrière de 20261224150000_premiere_connexion.sql : plus de mot de passe commun.
-- not valid : les premières connexions déjà notées restent dans le journal.
drop function if exists academie.premiere_connexion_valide(text);
drop table if exists academie.premiere_connexion;
alter table academie.journal_acces drop constraint if exists journal_acces_evenement_check;
alter table academie.journal_acces add constraint journal_acces_evenement_check check (evenement in (
  'connexion', 'connexion_refusee', 'inscription', 'suppression', 'rattachement', 'changement_compte',
  'changement_role', 'changement_sections', 'changement_cid', 'changement_email',
  'desactivation', 'reactivation', 'reinitialisation_mdp')) not valid;
