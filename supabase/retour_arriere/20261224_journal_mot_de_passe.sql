-- Retour arrière de 20261224130000_journal_mot_de_passe.sql.
-- not valid : les réinitialisations déjà notées restent dans le journal.
alter table academie.journal_acces drop constraint if exists journal_acces_evenement_check;
alter table academie.journal_acces add constraint journal_acces_evenement_check check (evenement in (
  'connexion', 'connexion_refusee', 'inscription', 'suppression', 'rattachement', 'changement_compte',
  'changement_role', 'changement_sections', 'changement_cid', 'changement_email',
  'desactivation', 'reactivation')) not valid;
