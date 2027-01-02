#!/usr/bin/env bash
# Runs every SQL suite in supabase/tests on a FRESH database built from the real migration chain.
# Needs psql and a role that can create databases. Connection comes from the standard PG* variables
# (PGHOST, PGPORT, PGUSER, PGPASSWORD). Exit code is non-zero if any suite fails.
#   ADMIN_DB   database to connect to for CREATE/DROP DATABASE (default: postgres)
set -u
ADMIN_DB="${ADMIN_DB:-postgres}"
fail=0
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
for suite in supabase/tests/0[1-9]_*.sql; do
  name="$(basename "$suite" .sql)"; db="dw_test_${name}"
  psql -q -d "$ADMIN_DB" -c "drop database if exists $db" -c "create database $db" >/dev/null 2>&1 || { echo "cannot create database $db"; exit 2; }
  built=1
  for f in supabase/tests/00_local_auth_stub.sql $(ls supabase/migrations/*.sql | sort); do
    psql -q -d "$db" -v ON_ERROR_STOP=1 -f "$f" >"$tmp/mig.log" 2>&1 || { echo "FAIL $name: migration $f"; head -5 "$tmp/mig.log"; fail=1; built=0; break; }
  done
  [ "$built" = 1 ] || { psql -q -d "$ADMIN_DB" -c "drop database if exists $db" >/dev/null 2>&1; continue; }
  psql -q -d "$db" -v ON_ERROR_STOP=1 -f "$suite" >"$tmp/out.log" 2>&1; code=$?
  pass="$(grep -c "PASS" "$tmp/out.log")"
  if [ "$code" -ne 0 ]; then echo "FAIL $name (exit $code)"; tail -6 "$tmp/out.log"; fail=1
  elif [ "$name" != "01_rls_verification" ] && [ "$pass" -eq 0 ]; then echo "FAIL $name: it ran but asserted nothing"; fail=1
  else echo "ok   $name ($pass assertions)"; fi
  psql -q -d "$ADMIN_DB" -c "drop database if exists $db" >/dev/null 2>&1
done
exit $fail
