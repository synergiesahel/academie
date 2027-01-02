#!/usr/bin/env bash
# Teste les droits de l'Académie dans un Postgres jetable, sans aucun accès à Supabase.
# Usage : supabase/tests/lancer.sh   (variables facultatives : PGBIN, PORT)
# 1. Schéma actuel de production (sans données) + données fictives : matrice « avant ».
# 2. Migrations de supabase/migrations : matrice « apres », scénarios, comparaison aux droits attendus.
# 3. Retour arrière des notes du manager : fonctions de droits identiques à celles du 19 décembre.
# 4. Retour arrière complet (supabase/retour_arriere/20261219_droits.sql) : la matrice doit redevenir celle du départ.
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"; RACINE="$(cd "$ICI/../.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
PORT="${PORT:-55433}"
TMP="$(mktemp -d)"; chmod 755 "$TMP"
if [ "$(id -u)" = 0 ]; then chown postgres "$TMP"; EXEC="su postgres -s /bin/bash -c"; else EXEC="bash -c"; fi
$EXEC "'$PGBIN/initdb' -D '$TMP/data' -A trust -U postgres >/dev/null && '$PGBIN/pg_ctl' -D '$TMP/data' -o '-k $TMP -p $PORT -c listen_addresses= -c wal_level=logical' -l '$TMP/log' start >/dev/null"
trap "$EXEC \"'$PGBIN/pg_ctl' -D '$TMP/data' stop -m fast >/dev/null\"; rm -rf '$TMP'" EXIT
Q() { psql -h "$TMP" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q "$@"; }

Q -f "$ICI/environnement_local.sql"
PGOPTIONS="-c check_function_bodies=off" Q -f "$RACINE/backup/2026-12-19/base/schema-academie.sql"
Q -f "$ICI/donnees_fictives.sql" -f "$ICI/personas.sql" -f "$ICI/outils.sql"
Q -v phase=avant -f "$ICI/test_droits.sql"

for f in "$RACINE"/supabase/migrations/*.sql; do
  # Relevé des fonctions avant les modèles de contrat, pour contrôler leur retour arrière.
  case "$(basename "$f")" in 20270102150000_*)
    Q -c "create table tests.defs_modeles as select p.proname, md5(pg_get_functiondef(p.oid)) h from pg_proc p where p.pronamespace in ('academie_prive'::regnamespace, 'academie'::regnamespace)";;
  esac
  # Relevé des fonctions avant les projets, pour contrôler leur retour arrière.
  case "$(basename "$f")" in 20270102090000_*)
    Q -c "create table tests.defs_projets as select p.proname, md5(pg_get_functiondef(p.oid)) h from pg_proc p where p.pronamespace in ('academie_prive'::regnamespace, 'academie'::regnamespace)";;
  esac
  # Relevé des fonctions avant les rôles temporaires, pour contrôler leur retour arrière.
  case "$(basename "$f")" in 20270101090000_*)
    Q -c "create table tests.defs_roles as select p.proname, md5(pg_get_functiondef(p.oid)) h from pg_proc p where p.pronamespace = 'academie_prive'::regnamespace";;
  esac
  # Relevé des fonctions avant les preuves et les allègements, pour contrôler leur retour arrière.
  case "$(basename "$f")" in 20261228090000_*)
    Q -c "create table tests.defs_appuis as select p.proname, md5(pg_get_functiondef(p.oid)) h from pg_proc p where p.pronamespace = 'academie_prive'::regnamespace";;
  esac
  # Relevé des fonctions avant les circuits de validation, pour contrôler leur retour arrière.
  case "$(basename "$f")" in 20261227090000_*)
    Q -c "create table tests.defs_circuits as select p.proname, md5(pg_get_functiondef(p.oid)) h from pg_proc p where p.pronamespace = 'academie_prive'::regnamespace";;
  esac
  # Relevé des fonctions de droits avant la migration des notes, pour contrôler son retour arrière.
  case "$(basename "$f")" in 20261220010000_*)
    Q -c "create table tests.defs_t3 as select p.proname, md5(pg_get_functiondef(p.oid)) h from pg_proc p where p.pronamespace = 'academie_prive'::regnamespace";;
  esac
  Q -f "$f" 2>&1 | grep -v "does not exist, skipping" || true
done
Q -c "insert into academie.journal_acces (evenement, cible) values ('inscription', 'acces/exemple')"
Q -f "$ICI/donnees_signature.sql"
Q -v phase=apres -f "$ICI/test_droits.sql"
Q -f "$ICI/scenarios.sql"
Q -f "$ICI/scenarios_signature.sql"
Q -f "$ICI/scenarios_metier.sql"
Q -f "$ICI/scenarios_compta.sql"
Q -f "$ICI/scenarios_bailleurs.sql"
Q -f "$ICI/scenarios_circuits.sql"
Q -f "$ICI/scenarios_appuis.sql"
Q -f "$ICI/scenarios_roles.sql"
Q -f "$ICI/scenarios_projets.sql"
Q -f "$ICI/scenarios_modeles.sql"
Q -f "$ICI/verification.sql"

# Retour arrière des modèles de contrat : fonctions identiques à celles d'avant.
Q -1 -f "$RACINE/supabase/retour_arriere/20270102_modeles_contrats.sql"
Q -f "$ICI/retour_modeles.sql"

# Retour arrière des projets : fonctions identiques à celles d'avant.
Q -1 -f "$RACINE/supabase/retour_arriere/20270102_projets.sql"
Q -f "$ICI/retour_projets.sql"

# Retour arrière des rôles temporaires : fonctions identiques à celles d'avant.
Q -1 -f "$RACINE/supabase/retour_arriere/20270101_roles_temporaires.sql"
Q -f "$ICI/retour_roles.sql"

# Retour arrière des preuves et des allègements : fonctions identiques à celles d'avant.
Q -1 -f "$RACINE/supabase/retour_arriere/20261228_preuves_et_allegements.sql"
Q -f "$ICI/retour_appuis.sql"

# Retour arrière des circuits de validation : fonctions identiques à celles d'avant.
Q -1 -f "$RACINE/supabase/retour_arriere/20261227_circuits_validation.sql"
Q -f "$ICI/retour_circuits.sql"

# Retour arrière des bailleurs et des prestataires, puis de la comptabilité.
Q -1 -f "$RACINE/supabase/retour_arriere/20261226_bailleurs_prestataires.sql"
Q -f "$ICI/retour_bailleurs.sql"

# Retour arrière de la comptabilité : déclencheur et fonctions retirés.
Q -1 -f "$RACINE/supabase/retour_arriere/20261225_comptabilite.sql"
Q -f "$ICI/retour_compta.sql"

# Journal des mots de passe : événement accepté, puis retour arrière sans perdre la ligne.
Q -c "set role service_role; insert into academie.journal_acces (evenement, cible) values ('reinitialisation_mdp', 'acces/exemple')"
Q -f "$ICI/premiere_connexion.sql"
Q -1 -f "$RACINE/supabase/retour_arriere/20261224_premiere_connexion.sql"
Q -1 -f "$RACINE/supabase/retour_arriere/20261224_journal_mot_de_passe.sql"

# Retour arrière des contrôles métier : déclencheur et fonctions retirés.
Q -1 -f "$RACINE/supabase/retour_arriere/20261224_controles.sql"
Q -f "$ICI/retour_controles.sql"

# Retour arrière de la signature : politiques sur peut_lire, peut_ecrire, peut_supprimer, fonctions retirées.
Q -1 -f "$RACINE/supabase/retour_arriere/20261220_signature.sql"
Q -f "$ICI/retour_signature.sql"

Q -1 -f "$RACINE/supabase/retour_arriere/20261220_notes_manager.sql"
Q -f "$ICI/retour_notes.sql"

Q -1 -f "$RACINE/supabase/retour_arriere/20261219_droits.sql"
Q -c "alter table academie.docs disable trigger academie_touch; delete from academie.docs;" -f "$ICI/donnees_fictives.sql"
Q -v phase=retour -f "$ICI/test_droits.sql"
Q -f "$ICI/retour.sql"
