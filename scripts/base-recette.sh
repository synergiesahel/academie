#!/usr/bin/env bash
# Prépare la base de recette : schéma de l'Académie, migrations, données fictives. Aucune donnée réelle.
# À lancer sur un projet Supabase neuf, distinct de la production.
# Usage : scripts/base-recette.sh "<adresse Postgres du projet de recette>" <adresse de connexion de la gérante de recette>
set -euo pipefail
URL="${1:?adresse Postgres du projet de recette}"; COURRIEL="${2:?adresse électronique de la gérante de recette}"
RACINE="$(cd "$(dirname "$0")/.." && pwd)"
Q() { psql "$URL" -v ON_ERROR_STOP=1 -q "$@"; }
if [ "$(Q -tAc "select count(*) from information_schema.schemata where schema_name in ('academie', 'academie_prive')")" != 0 ]; then
  echo "Refus : cette base contient déjà un schéma academie. Rien n'a été modifié." >&2; exit 1
fi
PGOPTIONS="-c check_function_bodies=off" Q -f "$RACINE/backup/2026-12-19/base/schema-academie.sql"
Q -f "$RACINE/supabase/tests/donnees_fictives.sql"
for f in "$RACINE"/supabase/migrations/*.sql; do Q -1 -f "$f"; done
Q -v courriel="$COURRIEL" <<'SQL'
update academie.docs set data = data || jsonb_build_object('email', lower(:'courriel'), 'uid', '') where path = 'acces/gerante';
SQL
echo "Base de recette prête : $(Q -tAc 'select count(*) from academie.docs') documents fictifs."
echo "Reportez l'adresse et la clé publique de ce projet dans .env.test, puis lancez le flux Recette."
