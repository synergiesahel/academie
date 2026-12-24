#!/usr/bin/env bash
# Sauvegarde chiffrée du schéma academie, relue et restaurée dans un Postgres jetable avant d'être gardée.
# Usage : PHRASE="..." scripts/sauvegarde.sh "<adresse Postgres du projet>" <dossier protégé, hors du dépôt>
# Restaurer : openssl enc -d -aes-256-cbc -pbkdf2 -pass env:PHRASE -in <fichier> | pg_restore -d "<adresse>"
# Le fichier contient des salaires et des données de santé : jamais dans ce dépôt public ni dans un artefact GitHub.
set -euo pipefail
URL="${1:?adresse Postgres}"; SORTIE="${2:?dossier de destination}"; : "${PHRASE:?phrase secrète de chiffrement}"
export PHRASE
RACINE="$(cd "$(dirname "$0")/.." && pwd)"; mkdir -p "$SORTIE"; SORTIE="$(cd "$SORTIE" && pwd)"
case "$SORTIE/" in "$RACINE"/*) echo "Refus : le dossier de destination est dans le dépôt public." >&2; exit 1;; esac
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"; PORT="${PORT:-55434}"
TMP="$(mktemp -d)"; chmod 755 "$TMP"
if [ "$(id -u)" = 0 ]; then chown postgres "$TMP"; EXEC="su postgres -s /bin/bash -c"; else EXEC="bash -c"; fi
fin() { $EXEC "'$PGBIN/pg_ctl' -D '$TMP/data' stop -m fast" >/dev/null 2>&1 || true; rm -rf "$TMP"; }
trap fin EXIT
EMPREINTE="select count(*) || ' documents, empreinte ' || md5(coalesce(string_agg(path || md5(data::text), '' order by path), '')) from academie.docs"
FICHIER="$SORTIE/academie-$(date -u +%Y-%m-%dT%H%M%SZ).dump.enc"
umask 077
AVANT="$(psql "$URL" -tAc "$EMPREINTE")"
"$PGBIN/pg_dump" "$URL" -Fc -n academie -n academie_prive | openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:PHRASE -out "$FICHIER.part"
# Relecture du fichier chiffré et restauration complète des documents.
$EXEC "'$PGBIN/initdb' -D '$TMP/data' -A trust -U postgres >/dev/null && '$PGBIN/pg_ctl' -D '$TMP/data' -o '-k $TMP -p $PORT -c listen_addresses=' -l '$TMP/log' start >/dev/null"
psql -h "$TMP" -p "$PORT" -U postgres -q -v ON_ERROR_STOP=1 -f "$RACINE/supabase/tests/environnement_local.sql"
openssl enc -d -aes-256-cbc -pbkdf2 -pass env:PHRASE -in "$FICHIER.part" |
  "$PGBIN/pg_restore" -h "$TMP" -p "$PORT" -U postgres -d postgres --no-owner --exit-on-error
APRES="$(psql -h "$TMP" -p "$PORT" -U postgres -tAc "$EMPREINTE")"
if [ "$AVANT" != "$APRES" ]; then
  echo "Échec : base $AVANT ; copie restaurée $APRES. Fichier supprimé, relancez la sauvegarde." >&2; rm -f "$FICHIER.part"; exit 1
fi
mv "$FICHIER.part" "$FICHIER"
echo "Sauvegarde vérifiée ($APRES) : $FICHIER"
