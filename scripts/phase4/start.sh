#!/usr/bin/env bash
set -euo pipefail
# Only run on a fresh hosted runner. Never link to a Supabase project.
[[ ${GITHUB_ACTIONS:-} == true && ${RUNNER_ENVIRONMENT:-} == github-hosted ]]
root="$(pwd)"
mkdir "$RUNNER_TEMP/gr-phase4"
cd "$RUNNER_TEMP/gr-phase4"
supabase init --yes
mkdir -p supabase/migrations
cp -R "$root/supabase/functions" supabase/
# Reuse the same pre-migration Round schema as the standalone Postgres checks.
sed -n '/^create table public.golfiq_round_imports/,/^ updated_at timestamptz,user_id uuid not null);/p' \
  "$root/scripts/test-isolated-db.sql" >supabase/migrations/20261220000001_rounds.sql
grep -q 'create table public.golfiq_rounds' supabase/migrations/20261220000001_rounds.sql
cp "$root/scripts/phase4/fixture.sql" supabase/migrations/20261220000002_fixture.sql
cp "$root/supabase/platoons-v7-sync.sql" supabase/migrations/20261220000003_sync.sql
cp "$root/supabase/rounds-v8.sql" supabase/migrations/20261220000004_writes.sql
cp "$root/supabase/rounds-v9.sql" supabase/migrations/20261220000005_sources.sql
echo 'grant usage,select on all sequences in schema public to service_role; notify pgrst, '\''reload schema'\'';' >supabase/migrations/20261220000006_reload.sql
supabase start -x studio,logflare,vector,postgres-meta > /dev/null
