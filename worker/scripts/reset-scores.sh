#!/usr/bin/env bash
# Reset wspólnych tablic wyników (D1 `tower-crawler-scores`): scores, arena_scores, coop_scores i rekordów bossów (boss_times).
# NIE rusza tabel reports (skrzynka testerów) ani contributors.
#
# Użycie:
#   CF_ACCOUNT_ID=<konto> worker/scripts/reset-scores.sh [--apply] [--backup-dir <katalog>]
# Bez --apply tylko zlicza wiersze (próba na sucho). Z --apply najpierw zapisuje kopię (JSON + SQL do
# przywrócenia) w katalogu kopii, i dopiero potem kasuje; na końcu wypisuje liczby wierszy przed i po.
# Token: CF_API_TOKEN (w środowisku chmurowym proxy podstawia własny, wystarczy wartość dowolna).
# Przywrócenie kopii: npx wrangler d1 execute tower-crawler-scores --remote --file=<przywroc-*.sql>
set -euo pipefail

: "${CF_ACCOUNT_ID:?ustaw CF_ACCOUNT_ID}"
DB_ID="${CF_D1_DATABASE_ID:-98c0f8f3-a6e3-4fa6-b67f-5a2981ecfed2}"
TOKEN="${CF_API_TOKEN:-dummy}"
TABLES=(scores arena_scores coop_scores boss_times)
APPLY=0
BACKUP_DIR="backup-wynikow"
STAMP="$(date -u +%Y-%m-%d)"

while [ $# -gt 0 ]; do
  case "$1" in
    --apply) APPLY=1 ;;
    --backup-dir) BACKUP_DIR="$2"; shift ;;
    *) echo "nieznany argument: $1" >&2; exit 2 ;;
  esac
  shift
done

q() {
  local resp
  resp="$(curl -sS -X POST "https://api.cloudflare.com/client/v4/accounts/$CF_ACCOUNT_ID/d1/database/$DB_ID/query" \
    -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    -d "$(jq -n --arg s "$1" '{sql:$s}')")"
  if [ "$(jq -r '.success' <<<"$resp")" != "true" ]; then echo "błąd D1: $resp" >&2; exit 1; fi
  echo "$resp"
}

count() { q "SELECT COUNT(*) c FROM $1" | jq -r '.result[0].results[0].c'; }

echo "== przed =="
declare -A BEFORE
for t in "${TABLES[@]}"; do BEFORE[$t]="$(count "$t")"; echo "$t: ${BEFORE[$t]}"; done
echo "reports (nietykane): $(count reports)"

if [ "$APPLY" -ne 1 ]; then echo "(próba na sucho — dodaj --apply, by zrobić kopię i skasować)"; exit 0; fi

mkdir -p "$BACKUP_DIR"
SQL="$BACKUP_DIR/przywroc-$STAMP.sql"; : > "$SQL"
for t in "${TABLES[@]}"; do
  q "SELECT * FROM $t ORDER BY id" | jq '.result[0].results' > "$BACKUP_DIR/$t-$STAMP.json"
  rows="$(jq length "$BACKUP_DIR/$t-$STAMP.json")"
  # Kopia musi mieć tyle wierszy, ile policzyliśmy — inaczej nie kasujemy.
  if [ "$rows" != "${BEFORE[$t]}" ]; then echo "kopia $t niezgodna ($rows ≠ ${BEFORE[$t]}) — przerywam" >&2; exit 1; fi
  jq -r --arg t "$t" '.[] | "INSERT INTO \($t) (" + (keys_unsorted|join(",")) + ") VALUES (" + ([.[]|if .==null then "NULL" elif type=="number" then tostring else "\u0027"+(.|gsub("\u0027";"\u0027\u0027"))+"\u0027" end]|join(",")) + ");"' \
    "$BACKUP_DIR/$t-$STAMP.json" >> "$SQL"
done
echo "kopia zapisana w $BACKUP_DIR"

for t in "${TABLES[@]}"; do q "DELETE FROM $t" > /dev/null; done

echo "== po =="
for t in "${TABLES[@]}"; do echo "$t: ${BEFORE[$t]} → $(count "$t")"; done
echo "reports (nietykane): $(count reports)"
