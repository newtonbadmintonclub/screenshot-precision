#!/usr/bin/env bash
# ADM-03C.6: read-only logical backup. Run on the owner's trusted machine.
# Set BACKUP_ROOT to an already existing encrypted directory OUTSIDE this repo.
# Does not create or restore any database, change a credential, or deploy code.
set -euo pipefail
umask 077
PROJECT_REF='urijsqkxagpmxxmfhwcv'
: "${BACKUP_ROOT:?Set BACKUP_ROOT to an encrypted local backup directory outside Git}"
command -v supabase >/dev/null || { echo "Supabase CLI belum tersedia." >&2; exit 1; }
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
case "$db_url" in
  *"db.$PROJECT_REF.supabase.co"*|*"postgres.$PROJECT_REF:"*) ;;
  *) echo "STOP: target connection string tidak cocok." >&2; exit 1 ;;
esac
out="$root/newton-bc-production-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir "$out"
help="$(supabase db dump --help)"
if grep -q -- '--remote' <<<"$help"; then
  target=( "--remote=$db_url" )
elif grep -q -- '--db-url' <<<"$help"; then
  target=( "--db-url=$db_url" )
else
  echo "STOP: CLI dump flags tidak dikenal." >&2; exit 1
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
printf 'Dump tersimpan di: %s\n' "$out"
echo "BELUM release-ready: verifikasi backup Auth, custom schemas/ACL, dan file Storage terpisah; lakukan restore rehearsal di database disposable."
