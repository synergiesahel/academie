-- Personas des tests : une par rôle, plus des cas particuliers (sections, compte désactivé, compte C-VIT).
-- Identifiants et adresses fictifs, alignés sur donnees_fictives.sql.
create schema if not exists tests;
create table tests.personas (cle text primary key, role text, uid text, email text, cid text);
insert into tests.personas values
  ('gerante', 'Gérante', '00000000-0000-4000-8000-000000000001', 'gerante@exemple.test', 'C01'),
  ('direction', 'Direction', '00000000-0000-4000-8000-000000000002', 'direction@exemple.test', 'C02'),
  ('resp_bureau', 'Responsable de bureau', '00000000-0000-4000-8000-000000000003', 'resp.bureau@exemple.test', 'C03'),
  ('rh', 'RH et support', '00000000-0000-4000-8000-000000000004', 'rh@exemple.test', 'C04'),
  ('senior', 'Senior Associate', '00000000-0000-4000-8000-000000000005', 'senior@exemple.test', 'C05'),
  ('associate', 'Associate', '00000000-0000-4000-8000-000000000006', 'associate@exemple.test', 'C06'),
  ('impl', 'Implementation Associate', '00000000-0000-4000-8000-000000000007', 'impl@exemple.test', 'C07'),
  ('stagiaire', 'Stagiaire', '00000000-0000-4000-8000-000000000008', 'stagiaire@exemple.test', 'C08'),
  ('assoc_recrut', 'Associate', '00000000-0000-4000-8000-000000000009', 'assoc.recrut@exemple.test', 'C09'),
  ('associate_autre', 'Associate', '00000000-0000-4000-8000-000000000010', 'associate.autre@exemple.test', 'C10'),
  ('assoc_sections', 'Associate', '00000000-0000-4000-8000-000000000011', 'assoc.sections@exemple.test', 'C11'),
  ('desactive', 'Associate', '00000000-0000-4000-8000-000000000012', 'desactive@exemple.test', 'C12'),
  ('hors', '', '00000000-0000-4000-8000-000000000099', 'hors@exemple.test', '');
