-- Droits de l'Académie, étape 3 sur 3 : remplacement des 13 politiques RLS de academie.docs
-- par quatre politiques qui appliquent la matrice de docs/DROITS.md, et réduction des droits.

drop policy if exists lecture on academie.docs;
drop policy if exists creation on academie.docs;
drop policy if exists modification on academie.docs;
drop policy if exists suppression on academie.docs;
drop policy if exists "delegation recrutement lecture" on academie.docs;
drop policy if exists "delegation recrutement creation" on academie.docs;
drop policy if exists "delegation recrutement modification" on academie.docs;
drop policy if exists "evaluations lecture" on academie.docs;
drop policy if exists "evaluations ecriture" on academie.docs;
drop policy if exists "evaluations modification" on academie.docs;
drop policy if exists "manager conges lecture" on academie.docs;
drop policy if exists "manager conges avis creation" on academie.docs;
drop policy if exists "manager conges avis modification" on academie.docs;

alter table academie.docs enable row level security;

create policy "droits lecture" on academie.docs for select to authenticated
  using (academie_prive.peut_lire(col, rid, data));

create policy "droits creation" on academie.docs for insert to authenticated
  with check (academie_prive.peut_ecrire(col, rid, data));

create policy "droits modification" on academie.docs for update to authenticated
  using (academie_prive.peut_ecrire(col, rid, data))
  with check (academie_prive.peut_ecrire(col, rid, data));

create policy "droits suppression" on academie.docs for delete to authenticated
  using (academie_prive.peut_supprimer(col));

-- Droits de table : lecture et écriture par l'API seulement, rien pour les visiteurs non connectés.
revoke all on academie.docs from public, anon;
revoke truncate, trigger, references on academie.docs from authenticated;
grant select, insert, update, delete on academie.docs to authenticated;
grant all on academie.docs to service_role;

-- Anciennes fonctions de contrôle, appelables par /rest/v1/rpc : remplacées par academie_prive.
-- Sans « cascade » : la suppression échoue si un autre objet de la base s'en sert encore.
drop function if exists academie.est_admin();
drop function if exists academie.est_gerante();
drop function if exists academie.a_section(text);
drop function if exists academie.est_manager_de(text);
drop function if exists academie.cid_de_uid(text);
drop function if exists academie.mon_cid();
drop function if exists academie.role_courant();

revoke execute on function academie.touch() from public, anon, authenticated;
revoke execute on function academie.rattacher() from public, anon;
grant execute on function academie.rattacher() to authenticated;
