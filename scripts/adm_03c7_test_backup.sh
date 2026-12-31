#!/usr/bin/env bash
set -euo pipefail
# Offline test: stub CLI, synthetic credentials; never connects to Supabase.
helper="$(cd "$(dirname "$0")" && pwd)/adm_03c6_backup_production.sh"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
cd "$work"
mkdir bin
cat > bin/supabase <<'MOCK'
#!/usr/bin/env bash
set -eu
if [[ "$*" == "db dump --help" ]]; then echo '--db-url'; exit; fi
printf 'called\n' >> "$MOCK_LOG"
if [[ "${MOCK_FAIL:-0}" == 1 ]]; then exit 1; fi
while (( $# )); do
 if [[ "$1" == "-f" ]]; then shift; printf '%s\n' 'MOCK ONLY' > "$1"; exit; fi
 shift
done
exit 1
MOCK
printf '#!/bin/bash\nexit 0\n' > bin/docker
chmod +x bin/*
export PATH="$PWD/bin:$PATH" MOCK_LOG="$PWD/calls"
ref=urijsqkxagpmxxmfhwcv
run() {
 local label="$1" url="$2" expected="$3" rc=0
 export BACKUP_ROOT="$PWD/out-$label"
 mkdir -p "$BACKUP_ROOT"
 : > "$MOCK_LOG"
 printf '%s\n' "$url" | bash "$helper" > "$BACKUP_ROOT/log" 2>&1 || rc=$?
 if [[ "$expected" == pass ]]; then
   [[ "$rc" == 0 && $(wc -l < "$MOCK_LOG") == 3 ]]
   (cd "$BACKUP_ROOT"/newton-bc-production-* && (if command -v shasum >/dev/null; then shasum -a 256 -c SHA256SUMS; else sha256sum -c SHA256SUMS; fi) && grep -qx LOGICAL_DUMP_COMPLETE_NOT_RESTORE_VERIFIED STATUS)
 else
   [[ "$rc" != 0 && ! -s "$MOCK_LOG" ]]
 fi
 printf 'PASS %s\n' "$label"
}
run direct "postgresql://postgres:synthetic@db.$ref.supabase.co:5432/postgres" pass
run pooler "postgresql://postgres.$ref:synthetic@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require" pass
run wrong-host "postgresql://postgres:db.$ref.supabase.co@evil.invalid:5432/postgres" fail
run bad-suffix "postgresql://postgres:synthetic@db.$ref.supabase.co.evil.invalid:5432/postgres" fail
run wrong-project "postgresql://postgres.omezqvllcreewpcguftp:synthetic@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres" fail
run transaction-pooler "postgresql://postgres.$ref:synthetic@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres" fail
run host-injection "postgresql://postgres:synthetic@db.$ref.supabase.co:5432/postgres?host=evil.invalid" fail
run wrong-db "postgresql://postgres:synthetic@db.$ref.supabase.co:5432/anotherdb" fail
run wrong-user "postgresql://postgres.$ref:synthetic@evil.invalid:5432/postgres" fail
run insecure "postgresql://postgres:synthetic@db.$ref.supabase.co:5432/postgres?sslmode=disable" fail

# An interrupted dump must never advertise itself as complete.
export MOCK_FAIL=1 BACKUP_ROOT="$PWD/out-interrupted"
mkdir "$BACKUP_ROOT"
if printf '%s\n' "postgresql://postgres:synthetic@db.$ref.supabase.co:5432/postgres" | bash "$helper" > "$BACKUP_ROOT/log" 2>&1; then
  echo "Unexpected successful dump" >&2; exit 1
fi
grep -qx INCOMPLETE "$BACKUP_ROOT"/newton-bc-production-*/STATUS
[[ ! -f "$BACKUP_ROOT"/newton-bc-production-*/SHA256SUMS ]]
echo "PASS interrupted dump"
