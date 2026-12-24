-- Première connexion : mot de passe commun, donné par la direction, qui permet à une personne inscrite
-- de choisir le sien. Seule son empreinte est gardée ici, avec une date de fin. Il n'est jamais le mot
-- de passe d'un compte, et ne figure pas dans le dépôt, qui est public.
-- Seule la fonction Edge academie-mot-de-passe (clé de service) lit ou appelle ce qui suit.
create table if not exists academie.premiere_connexion (
  unique_ligne boolean primary key default true check (unique_ligne),
  empreinte text not null,          -- extensions.crypt(mot de passe, extensions.gen_salt('bf', 10))
  fin timestamptz not null,
  echecs int not null default 0,
  echecs_depuis timestamptz not null default now()
);
alter table academie.premiere_connexion enable row level security;
revoke all on academie.premiere_connexion from public, anon, authenticated;

-- Vrai si le mot de passe commun est bon et encore valable. Après 50 échecs en dix minutes,
-- il est refusé jusqu'à la fin des dix minutes, même s'il est juste.
create or replace function academie.premiere_connexion_valide(p_mdp text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare r academie.premiere_connexion;
begin
  select * into r from academie.premiere_connexion for update;
  if not found or r.fin <= now() then return false; end if;
  if r.echecs_depuis < now() - interval '10 minutes' then
    update academie.premiere_connexion set echecs = 0, echecs_depuis = now();
    r.echecs := 0;
  end if;
  if r.echecs >= 50 then return false; end if;
  if extensions.crypt(left(coalesce(p_mdp, ''), 72), r.empreinte) = r.empreinte then return true; end if;
  update academie.premiere_connexion set echecs = echecs + 1;
  return false;
end $$;
revoke execute on function academie.premiere_connexion_valide(text) from public, anon, authenticated;
grant execute on function academie.premiere_connexion_valide(text) to service_role;

alter table academie.journal_acces drop constraint if exists journal_acces_evenement_check;
alter table academie.journal_acces add constraint journal_acces_evenement_check check (evenement in (
  'connexion', 'connexion_refusee', 'inscription', 'suppression', 'rattachement', 'changement_compte',
  'changement_role', 'changement_sections', 'changement_cid', 'changement_email',
  'desactivation', 'reactivation', 'reinitialisation_mdp', 'premiere_connexion'));
