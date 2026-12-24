-- Journal des accès : la réinitialisation d'un mot de passe devient un événement reconnu.
-- La ligne est écrite par la fonction Edge academie-mot-de-passe, avec la clé de service.
alter table academie.journal_acces drop constraint if exists journal_acces_evenement_check;
alter table academie.journal_acces add constraint journal_acces_evenement_check check (evenement in (
  'connexion', 'connexion_refusee', 'inscription', 'suppression', 'rattachement', 'changement_compte',
  'changement_role', 'changement_sections', 'changement_cid', 'changement_email',
  'desactivation', 'reactivation', 'reinitialisation_mdp'));
