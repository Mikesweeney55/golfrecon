-- Staging migration. Existing round IDs and import IDs stay in place.
begin;
alter table public.golfiq_rounds add column if not exists archived_at timestamptz;
create table if not exists public.golfrecon_round_changes(
  change_id bigint generated always as identity primary key,
  round_id uuid not null references public.golfiq_rounds(id) on delete restrict,
  changed_at timestamptz not null default clock_timestamp(),
  origin text not null, previous_row jsonb, saved_row jsonb not null
);
alter table public.golfrecon_round_changes enable row level security;
revoke all on public.golfrecon_round_changes from anon,authenticated;
create or replace function public.gr_write_round(
  owner_id uuid,target_id uuid,expected timestamptz,proposed jsonb,origin text,
  receipt jsonb,separate boolean
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  r public.golfiq_rounds;
  prior public.golfiq_rounds;
  imp public.golfiq_round_imports;
begin
  if owner_id is null or origin not in ('mission','personal','edit','backfill','archive','restore')
    then raise exception 'Invalid round contribution'; end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text,0));
  r:=jsonb_populate_record(null::public.golfiq_rounds,proposed);
  if r.user_id is distinct from owner_id then raise exception 'Round owner mismatch'; end if;
  if target_id is null then
    if origin not in ('mission','personal') or receipt is null then raise exception 'Missing round receipt'; end if;
    select * into prior from public.golfiq_rounds where user_id=owner_id and source_key=r.source_key;
    if found then
      if prior.archived_at is not null then raise exception 'Round is archived'; end if;
      if prior.played_on is distinct from r.played_on or prior.course_id is distinct from r.course_id
        or prior.gross is distinct from r.gross or prior.net is distinct from r.net or prior.scores is distinct from r.scores
        then raise exception 'Round changed. Reload before adding data.'; end if;
      return to_jsonb(prior);
    end if;
    if separate is not true and exists(
      select from public.golfiq_rounds g where g.user_id=owner_id and g.played_on=r.played_on
      and g.course_id=r.course_id and g.archived_at is null
      and (origin<>'mission' or coalesce(g.source_key,'') not like 'mission:%')
    ) then raise exception 'Round already present. Reload and choose the round to update.'; end if;
    imp:=jsonb_populate_record(null::public.golfiq_round_imports,receipt);
    imp.id:=gen_random_uuid(); imp.user_id:=owner_id; imp.created_at:=clock_timestamp();
    insert into public.golfiq_round_imports select (imp).*;
    r.import_id:=imp.id; r.id:=gen_random_uuid(); r.archived_at:=null;
    r.updated_at:=clock_timestamp();
    insert into public.golfiq_rounds select (r).* returning * into r;
  else
    select * into prior from public.golfiq_rounds where user_id=owner_id and id=target_id for update;
    if not found or prior.updated_at is distinct from expected then raise exception 'Round changed. Reload before editing.'; end if;
    if prior.archived_at is not null and origin<>'restore' then raise exception 'Round archived'; end if;
    update public.golfiq_rounds set
      played_on=r.played_on,course_id=r.course_id,gross=r.gross,net=r.net,score_to_par=r.score_to_par,
      scores=r.scores,fairways=r.fairways,gir=r.gir,putts=r.putts,chips=r.chips,sand=r.sand,penalties=r.penalties,
      fairway_distribution=r.fairway_distribution,gir_distribution=r.gir_distribution,
      source_key=case when origin='mission' then r.source_key else prior.source_key end,
      archived_at=case when origin='archive' then clock_timestamp() else null end,
      updated_at=clock_timestamp()
    where id=target_id and user_id=owner_id returning * into r;
    if receipt is not null and r.import_id is not null then
      update public.golfiq_round_imports set parsed=coalesce(receipt->'parsed',parsed),
        played_on=r.played_on,course_id=r.course_id,gross_score=r.gross,net_score=r.net,
        course_name=coalesce(receipt->>'course_name',course_name),tees=coalesce(receipt->>'tees',tees)
      where id=r.import_id and user_id=owner_id;
      if not found then raise exception 'Round import unavailable'; end if;
    end if;
  end if;
  insert into public.golfrecon_round_changes(round_id,origin,previous_row,saved_row)
  values(r.id,origin,to_jsonb(prior),to_jsonb(r));
  return to_jsonb(r);
end $$;
revoke all on function public.gr_write_round(uuid,uuid,timestamptz,jsonb,text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.gr_write_round(uuid,uuid,timestamptz,jsonb,text,jsonb,boolean) to service_role;
commit;
