-- Reproduction minimale de Supabase dans un Postgres local, pour tester les droits hors production.
-- Mêmes rôles (anon, authenticated, service_role), mêmes fonctions auth.uid() et auth.jwt() que Supabase :
-- elles lisent le jeton placé par l'API dans le réglage request.jwt.claims.
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;
create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (id uuid primary key, email text);
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim', true), ''),
                  nullif(current_setting('request.jwt.claims', true), ''))::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                  (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
grant execute on function auth.jwt(), auth.uid() to anon, authenticated, service_role;
create publication supabase_realtime;
-- Supabase donne par défaut l'exécution des nouvelles fonctions à anon et authenticated :
-- on reproduit ce comportement pour vérifier que les migrations retirent bien ces droits.
alter default privileges grant execute on functions to anon, authenticated, service_role;

-- pgcrypto, rangé comme chez Supabase (empreinte du mot de passe de première connexion).
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
