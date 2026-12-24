-- Correction : l'API de Supabase (extension safeupdate) refuse un UPDATE sans WHERE, même dans une fonction.
-- La vérification du mot de passe commun échouait donc dès qu'elle devait toucher au compteur d'essais.
-- Vrai si le mot de passe commun est bon et encore valable. Après 50 échecs en dix minutes,
-- il est refusé jusqu'à la fin des dix minutes, même s'il est juste.
create or replace function academie.premiere_connexion_valide(p_mdp text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare r academie.premiere_connexion;
begin
  select * into r from academie.premiere_connexion for update;
  if not found or r.fin <= now() then return false; end if;
  if r.echecs_depuis < now() - interval '10 minutes' then
    update academie.premiere_connexion set echecs = 0, echecs_depuis = now() where unique_ligne;
    r.echecs := 0;
  end if;
  if r.echecs >= 50 then return false; end if;
  if extensions.crypt(left(coalesce(p_mdp, ''), 72), r.empreinte) = r.empreinte then return true; end if;
  update academie.premiere_connexion set echecs = echecs + 1 where unique_ligne;
  return false;
end $$;
