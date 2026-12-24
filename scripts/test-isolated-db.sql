-- psql only. Never initialize against a linked project.
\set ON_ERROR_STOP on
do $$ begin
  if current_database() <> 'golfrecon_disposable' or to_regclass('public.golfiq_rounds') is not null then
    raise exception 'Expected an empty disposable database';
  end if;
end $$;
create role anon;
create role authenticated;
create role service_role bypassrls;
create table public.golfrecon_platoons(id uuid primary key);
insert into public.golfrecon_platoons values(gen_random_uuid());
create table public.golfiq_round_imports(
 id uuid primary key,created_at timestamptz,source_app text,course_name text,course_id text,
 played_on date,tees text,holes integer,gross_score integer,net_score integer,total_putts integer,
 fairways_hit integer,gir integer,parsed jsonb,raw_meta jsonb,user_id uuid not null);
create table public.golfiq_rounds(
 id uuid primary key,source_key text unique not null,played_on date not null,course_id text not null,
 gross integer,net integer,score_to_par numeric,holes integer,scores jsonb,fairways jsonb,gir jsonb,
 putts jsonb,chips jsonb,sand jsonb,penalties jsonb,source text,import_confidence numeric,
 fairway_distribution jsonb,gir_distribution jsonb,import_id uuid references public.golfiq_round_imports,
 updated_at timestamptz,user_id uuid not null);
\ir ../supabase/platoons-v7-sync.sql
\ir ../supabase/rounds-v8.sql
grant select, insert, update on all tables in schema public to service_role;
grant usage on all sequences in schema public to service_role;
set role service_role;
set plpgsql.check_asserts=on;
do $$
declare
  golfer uuid:=gen_random_uuid();
  initial jsonb;
  a jsonb;
  b jsonb;
  k uuid;
  n integer;
  first_kind text;
begin
  assert (select sync_revision is not null from public.golfrecon_platoons);
  foreach n in array array[12,18] loop
    first_kind:=case when n=12 then 'mission' else 'personal' end;
    initial:=jsonb_build_object('user_id',golfer,'source_key',first_kind||':test','played_on','2026-02-01',
        'course_id','test-'||n,'holes',n,'gross',72,'scores',jsonb_build_array(4,null));
    a:=public.gr_write_round(golfer,null,null,initial,first_kind,'{}',false);
    k:=(a->>'id')::uuid;
    assert k is not null and a->>'import_id' is not null;
    assert public.gr_write_round(golfer,null,null,initial,first_kind,'{}',false)=a;
    b:=public.gr_write_round(golfer,k,(a->>'updated_at')::timestamptz,
      a||jsonb_build_object('scores',jsonb_build_array(4,5),'source_key','mission:test-'||n),
      case when n=12 then 'backfill' else 'mission' end,null,false);
    assert (b->>'id')::uuid=k and b->>'import_id'=a->>'import_id' and b->'scores'='[4,5]'::jsonb;
    assert (b->>'holes')::integer=n;
    begin
      perform public.gr_write_round(golfer,k,(a->>'updated_at')::timestamptz,a,'edit',null,false);
      raise exception 'Stale edit accepted';
    exception when raise_exception then
      if sqlerrm not like 'Round changed.%' then raise; end if;
    end;
    b:=public.gr_write_round(golfer,k,(b->>'updated_at')::timestamptz,b,'archive',null,false);
    assert b->>'archived_at' is not null;
    b:=public.gr_write_round(golfer,k,(b->>'updated_at')::timestamptz,b,'restore',null,false);
    assert b->>'archived_at' is null and (b->>'id')::uuid=k;
  end loop;
  assert (select count(*)=2 from public.golfiq_rounds);
  assert (select count(*)=2 from public.golfiq_round_imports);
  assert (select count(*)=8 from public.golfrecon_round_changes);
end $$;
