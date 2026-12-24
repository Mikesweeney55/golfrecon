-- Only a fresh local disposable cluster. The included script verifies database name and emptiness.
\ir test-isolated-db.sql
reset role;
create table public.golfiq_putting_details(user_id uuid,import_id uuid,round_date date,
 source_key text unique,hole int,putts int,distance numeric,sg numeric,course_id text,updated_at timestamptz);
\ir ../supabase/rounds-v9.sql
grant select on public.golfiq_putting_details to service_role;
set role service_role;
do $$
declare
  u uuid:=gen_random_uuid();
  card jsonb:=jsonb_build_object('user_id',u,'played_on','2099-01-01','course_id','blue',
    'source_key','personal:test-v9','gross',72,'holes',18,'scores',to_jsonb(array_fill(4,array[18])));
  rec jsonb:='{"putting_rows":[{"hole":1,"distance":10,"putts":2,"sg":0}]}';
  a jsonb;
  b jsonb;
  k uuid;
begin
  assert not has_function_privilege('service_role','public.gr_write_round_v8(uuid,uuid,timestamptz,jsonb,text,jsonb,boolean)','EXECUTE');
  assert not has_function_privilege('authenticated','public.gr_write_round_v9(uuid,uuid,timestamptz,jsonb,text,jsonb,boolean)','EXECUTE');
  begin
    perform public.gr_write_round_v9(u,null,null,card,'personal',
      jsonb_build_object('putting_rows',(rec->'putting_rows')||(rec->'putting_rows')),false);
    raise exception 'Duplicate putting row did not roll back';
  exception when unique_violation then null;
  end;
  assert not exists(select from public.golfiq_rounds where user_id=u);
  assert not exists(select from public.golfiq_round_imports where user_id=u);
  assert not exists(select from public.gr_round_sources where golfer=u);
  assert not exists(select from public.golfiq_putting_details where user_id=u);
  a:=public.gr_write_round_v9(u,null,null,card,'personal',rec,false);
  k:=(a->>'id')::uuid;
  assert public.gr_write_round_v9(u,null,null,card,'personal',rec,false)=a;
  b:=public.gr_write_round_v9(u,k,(a->>'updated_at')::timestamptz,
    a||'{"source_key":"mission:v9"}'::jsonb,'mission',null,false);
  assert public.gr_write_round_v9(u,null,null,card,'personal',rec,true)=b;
  assert (select count(*)=3 from public.gr_round_sources where golfer=u and canonical=k);
  begin
    perform public.gr_write_round_v9(u,null,null,card||'{"source_key":"personal:fresh"}'::jsonb,'personal',rec,true);
    raise exception 'Fresh key duplicated a complete card';
  exception when raise_exception then
    if sqlerrm not like 'Possible duplicate%' then raise; end if;
  end;
  begin
    insert into public.gr_round_sources(golfer,source,canonical) values(gen_random_uuid(),'foreign',k);
    raise exception 'Cross-owner link succeeded';
  exception when foreign_key_violation then null;
  end;
  insert into public.gr_round_sources(golfer,source,canonical) values(u,'mission:blocked',null);
  begin
    perform public.gr_write_round_v9(u,null,null,card||'{"source_key":"mission:blocked"}'::jsonb,'mission',rec,false);
    raise exception 'Exclusion bypassed';
  exception when raise_exception then
    if sqlerrm<>'Source excluded' then raise; end if;
  end;
  assert (select count(*)=1 from public.golfiq_rounds where user_id=u);
  assert (select count(*)=1 from public.golfiq_putting_details where user_id=u);
  assert (select count(*)=2 from public.golfrecon_round_changes where round_id=k);
end $$;
reset role;
