-- Données fictives de la signature (chargées après les migrations, hors API : aucun contrôle ni journal).
-- secure/signature existe déjà (donnees_fictives.sql). Délégation en cours à la persona « senior »,
-- avec l'image ; délégation révoquée de la persona « associate ». Images factices.
insert into academie.docs (path, data) values
  ('delegation/d1', '{"uid": "00000000-0000-4000-8000-000000000005", "cid": "C05", "nom": "Personne C05", "fonction": "Senior Associate", "debut": "2026-12-01", "fin": "2099-12-31", "image": true, "par": "00000000-0000-4000-8000-000000000001", "creeLe": "2026-12-01T08:00:00.000Z", "revoqueLe": ""}'::jsonb),
  ('delegation/d0', '{"uid": "00000000-0000-4000-8000-000000000006", "cid": "C06", "nom": "Personne C06", "fonction": "Associate", "debut": "2026-11-01", "fin": "2099-12-31", "image": true, "par": "00000000-0000-4000-8000-000000000001", "creeLe": "2026-11-01T08:00:00.000Z", "revoqueLe": "2026-11-30T08:00:00.000Z"}'::jsonb),
  ('edites/SS-RH-2026-001', '{"ref": "SS/RH/2026/001", "type": "travail", "cid": "C06", "nom": "Personne C06", "titre": "Attestation de travail", "html": "<p>Attestation fictive</p><!--sig--><div class=\"signer\"></div><!--/sig-->", "statut": "attente"}'::jsonb),
  ('edites/SS-RH-2026-002', '{"ref": "SS/RH/2026/002", "type": "stage", "cid": "C08", "nom": "Personne C08", "titre": "Attestation de stage", "html": "<p>Attestation validée</p>", "statut": "valide", "validation": {"uid": "00000000-0000-4000-8000-000000000001", "delegation": false}}'::jsonb),
  ('edites/SS-RH-2026-003', '{"ref": "SS/RH/2026/003", "type": "travail", "cid": "C10", "nom": "Personne C10", "titre": "Attestation de travail", "html": "<p>Autre attestation</p>", "statut": "attente"}'::jsonb);
insert into academie.journal_signatures (evenement, cible) values ('document_soumis', 'edites/exemple');
