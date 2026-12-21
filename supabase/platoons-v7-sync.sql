-- Apply in isolated staging before deploying the matching client and function.
alter table public.golfrecon_platoons
  add column if not exists sync_revision text not null default gen_random_uuid()::text;
