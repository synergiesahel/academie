-- Retour arrière de 20261220160000_signature_validation.sql : les politiques de academie.docs
-- appellent de nouveau peut_lire, peut_ecrire et peut_supprimer, le déclencheur de contrôle et les
-- fonctions de la signature sont retirés, ainsi que le déclencheur qui fixe le chemin des documents. La table journal_signatures et ses lignes sont gardées,
-- lisibles par la gérante seulement. Les documents secure, delegation et edites restent en place et
-- redeviennent lisibles et modifiables par l'administration (Gérante, Direction, RH et support),
-- comme avant la migration ; un document validé redevient modifiable.
-- psql "$URL_BASE" -v ON_ERROR_STOP=1 -1 -f supabase/retour_arriere/20261220_signature.sql

drop policy if exists "droits lecture" on academie.docs;
drop policy if exists "droits creation" on academie.docs;
drop policy if exists "droits modification" on academie.docs;
drop policy if exists "droits suppression" on academie.docs;
create policy "droits lecture" on academie.docs for select to authenticated
  using (academie_prive.peut_lire(col, rid, data));
create policy "droits creation" on academie.docs for insert to authenticated
  with check (academie_prive.peut_ecrire(col, rid, data));
create policy "droits modification" on academie.docs for update to authenticated
  using (academie_prive.peut_ecrire(col, rid, data))
  with check (academie_prive.peut_ecrire(col, rid, data));
create policy "droits suppression" on academie.docs for delete to authenticated
  using (academie_prive.peut_supprimer(col));

drop trigger if exists academie_signature_controle on academie.docs;
drop trigger if exists academie_chemin_fixe on academie.docs;
drop function if exists academie_prive.chemin_fixe();
drop function if exists academie_prive.controler_blocs(text, text, jsonb);
drop function if exists academie_prive.bloc_delegation(text, text, text, text);
drop function if exists academie_prive.base64_seul(text);
drop function if exists academie_prive.contient_image(text, text);
drop function if exists academie_prive.echapper(text);
drop function if exists academie_prive.sans_blocs(text);
drop function if exists academie_prive.controler_signature();
drop function if exists academie_prive.image_signature();
drop function if exists academie_prive.mon_nom();
drop function if exists academie_prive.lire_doc(text, text, jsonb);
drop function if exists academie_prive.ecrire_doc(text, text, jsonb);
drop function if exists academie_prive.supprimer_doc(text);
drop function if exists academie_prive.voit_image();
drop function if exists academie_prive.peut_signer();
drop function if exists academie_prive.ma_delegation();
drop function if exists academie_prive.en_date(text);
drop function if exists academie_prive.aujourdhui();
drop function if exists academie_prive.noter_signature(text, text, jsonb);
