#!/usr/bin/env bash
# ADM-03C.6: read-only logical backup. Run on the owner's trusted machine.
# Set BACKUP_ROOT to an already existing encrypted directory OUTSIDE this repo.
# Does not create or restore any database, change a credential, or deploy code.
set -euo pipefail
umask 077
PROJECT_REF='urijsqkxagpmxxmfhwcv'
: "${BACKUP_ROOT:?Set BACKUP_ROOT to an encrypted local backup directory outside Git}"
command -v supabase >/dev/null || { echo "Supabase CLI belum tersedia." >&2; exit 1; }
command -v python3 >/dev/null || { echo "Python 3 belum tersedia." >&2; exit 1; }
command -v docker >/dev/null || { echo "Docker belum tersedia." >&2; exit 1; }
command -v shasum >/dev/null || command -v sha256sum >/dev/null || { echo "SHA256 tool tidak tersedia." >&2; exit 1; }
root="$(cd "$BACKUP_ROOT" && pwd -P)"
repo="$(git -C "$(dirname "$0")" rev-parse --show-toplevel 2>/dev/null || true)"
if [[ -n "$repo" && ( "$root" == "$repo" || "$root" == "$repo/"* ) ]]; then
  echo "Backup harus di luar repository Git." >&2; exit 1
fi
echo "Target yang diizinkan: production $PROJECT_REF (read-only logical dump)."
echo "Verifikasi koneksi melalui Supabase Dashboard > Connect. Jangan kirim password lewat chat."
read -r -s -p "Connection string database (tidak ditampilkan): " db_url
printf '\n'
trap 'unset db_url' EXIT
# Check parsed connection fields, not substrings in password or query.
# Only direct/session-pooler connections on 5432, with no libpq host overrides.
if ! printf '%s' "$db_url" | python3 -I -c '
import sys
from urllib.parse import urlsplit
ref = sys.argv[1]
raw = sys.stdin.read()
try:
    u = urlsplit(raw)
    assert raw == raw.strip() and not any(ord(c) < 33 or ord(c) == 127 for c in raw)
    assert u.scheme in ("postgresql", "postgres")
    assert u.port == 5432 and u.path == "/postgres" and not u.fragment
    assert u.password and u.query in ("", "sslmode=require", "sslmode=verify-full")
    direct = u.hostname == f"db.{ref}.supabase.co" and u.username == "postgres"
    pooler = u.hostname and u.hostname.endswith(".pooler.supabase.com") and u.username == f"postgres.{ref}"
    assert direct or pooler
except (AssertionError, ValueError):
    sys.exit(1)
' "$PROJECT_REF"; then
  echo "STOP: target connection string tidak cocok atau bukan session/direct port 5432." >&2; exit 1
fi
# Avoid connection overrides from inherited libpq configuration.
unset PGHOST PGHOSTADDR PGPORT PGDATABASE PGUSER PGSERVICE PGSERVICEFILE PGOPTIONS
export PGSSLMODE=require
out="$root/newton-bc-production-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir "$out"
# A failed dump must not look like a completed backup.
printf "INCOMPLETE\n" > "$out/STATUS"
help="$(supabase db dump --help)"
if grep -q -- '--db-url' <<<"$help"; then
  target=( "--db-url=$db_url" )
else
  echo "STOP: CLI --db-url tidak tersedia." >&2; exit 1
fi
supabase db dump "${target[@]}" -f "$out/roles.sql" --role-only
supabase db dump "${target[@]}" -f "$out/schema.sql"
supabase db dump "${target[@]}" -f "$out/data.sql" --use-copy --data-only -x "storage.buckets_vectors" -x "storage.vector_indexes"
unset db_url target
for f in roles.sql schema.sql data.sql; do
  [[ -s "$out/$f" ]] || { echo "STOP: file $f kosong." >&2; exit 1; }
done
(
  cd "$out"
  if command -v shasum >/dev/null; then shasum -a 256 roles.sql schema.sql data.sql > SHA256SUMS
  else sha256sum roles.sql schema.sql data.sql > SHA256SUMS; fi
  printf 'project=%s\nUTC=%s\n' "$PROJECT_REF" "$(date -u +%FT%TZ)" > manifest.txt
)
printf "LOGICAL_DUMP_COMPLETE_NOT_RESTORE_VERIFIED\n" > "$out/STATUS"
printf 'Dump tersimpan di: %s\n' "$out"
echo "BELUM release-ready: verifikasi backup Auth, custom schemas/ACL, dan file Storage terpisah; lakukan restore rehearsal di database disposable."
