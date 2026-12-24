-- Run once after rounds-v8 in isolation. No historical links are inferred.
begin;
create unique index gr_round_owner_id on public.golfiq_rounds(user_id,id);
create unique index gr_receipt_owner_id on public.golfiq_round_imports(user_id,id);
create table public.gr_round_sources(
  golfer uuid not null, source text not null check(length(source)>0),
  canonical uuid, receipt_id uuid, created_at timestamptz not null default clock_timestamp(),
  primary key(golfer,source),
  foreign key(golfer,canonical) references public.golfiq_rounds(user_id,id),
  foreign key(golfer,receipt_id) references public.golfiq_round_imports(user_id,id),
  check(receipt_id is null or source='import:'||receipt_id::text)
);
-- canonical NULL reserves a reviewed exclusion. Redirects point directly at the keeper.
alter table public.gr_round_sources enable row level security;
revoke all on public.gr_round_sources from public,anon,authenticated;
grant select,insert on public.gr_round_sources to service_role;
alter table public.golfrecon_round_changes add column previous_receipt jsonb;
alter function public.gr_write_round(uuid,uuid,timestamptz,jsonb,text,jsonb,boolean) rename to gr_write_round_v8;
revoke execute on function public.gr_write_round_v8(uuid,uuid,timestamptz,jsonb,text,jsonb,boolean) from public,anon,authenticated,service_role;

create function public.gr_write_round_v9(
  owner_id uuid,target_id uuid,expected timestamptz,proposed jsonb,origin text,
  receipt jsonb,separate boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  oldrow public.golfiq_rounds;
  before_import jsonb;
  saved jsonb;
  src text:=proposed->>'source_key';
  incoming jsonb:=receipt#>'{parsed,round}';
  fp text:=coalesce(incoming->>'mission_fingerprint',incoming->>'missionFingerprint');
  keys text[]:=array[]::text[];
  keyname text;
  resolved uuid;
  match_id uuid;
  candidates uuid[];
  detail jsonb;
  saved_id uuid;
  imp_id uuid;
  before_count bigint;
begin
  if owner_id is null or (proposed->>'user_id')::uuid is distinct from owner_id or origin is null
    then raise exception 'Invalid owner or operation'; end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text,0));
  if origin not in ('archive','restore') and
    (incoming->>'result_scope'='results_only' or incoming->>'results_only'='true'
     or incoming->>'mission_id'='mission-2026-mytime-masters')
    then raise exception 'Results only'; end if;
  if target_id is not null then
    select * into oldrow from public.golfiq_rounds where id=target_id and user_id=owner_id for update;
    if not found then raise exception 'Round owner mismatch'; end if;
    if oldrow.import_id is not null then
      select to_jsonb(i) into before_import from public.golfiq_round_imports i
        where i.user_id=owner_id and i.id=oldrow.import_id;
      if not found then raise exception 'Receipt owner mismatch'; end if;
      keys:=array_append(keys,'import:'||oldrow.import_id::text);
    end if;
    if oldrow.source_key is not null then keys:=array_append(keys,oldrow.source_key); end if;
  elsif nullif(src,'') is null then raise exception 'Missing source key';
  end if;
  if src is not null and (target_id is null or origin='mission') then keys:=array_append(keys,src); end if;
  if nullif(fp,'') is not null and origin in ('mission','personal') then keys:=array_append(keys,'mission:'||fp); end if;
  if receipt->>'id' is not null then
    if not exists(select from public.golfiq_round_imports where id=(receipt->>'id')::uuid and user_id=owner_id)
      then raise exception 'Unknown receipt'; end if;
    keys:=array_append(keys,'import:'||(receipt->>'id')::uuid::text);
  end if;
  foreach keyname in array keys loop
    select canonical into match_id from public.gr_round_sources where golfer=owner_id and source=keyname;
    if found then
      if match_id is null then raise exception 'Source excluded'; end if;
    else
      select array_agg(distinct g.id) into candidates
        from public.golfiq_rounds g left join public.golfiq_round_imports i on i.id=g.import_id and i.user_id=g.user_id
        where g.user_id=owner_id and (g.source_key=keyname or 'import:'||g.import_id::text=keyname
          or exists(select from public.golfrecon_round_changes h where h.round_id=g.id
            and h.previous_row->>'source_key'=keyname and h.previous_row->>'user_id'=owner_id::text)
          or 'mission:'||coalesce(i.parsed#>>'{round,mission_fingerprint}',i.parsed#>>'{round,missionFingerprint}',i.raw_meta->>'mission_fingerprint')=keyname);
      if cardinality(candidates)>1 then raise exception 'Ambiguous source'; end if;
      match_id:=candidates[1];
    end if;
    if match_id is not null then
      if coalesce(target_id,resolved,match_id)<>match_id then raise exception 'Conflicting round sources'; end if;
      resolved:=match_id;
    end if;
  end loop;
  if target_id is null and resolved is not null then
    select * into strict oldrow from public.golfiq_rounds where id=resolved and user_id=owner_id;
    if oldrow.archived_at is not null or exists(
      select from unnest(array['played_on','course_id','holes','gross','net','scores','putts','fairways','gir','chips','sand','penalties','fairway_distribution','gir_distribution']) f
      where nullif(proposed->f,'null'::jsonb) is distinct from nullif(to_jsonb(oldrow)->f,'null'::jsonb)
    ) then raise exception 'Round changed or archived. Review before adding data.'; end if;
    select to_jsonb(i) into before_import from public.golfiq_round_imports i where i.id=oldrow.import_id and i.user_id=owner_id;
    if before_import is null or nullif(receipt->>'tees','') is distinct from nullif(before_import->>'tees','')
      or incoming->'holes_detail' is distinct from before_import#>'{parsed,round,holes_detail}'
      then raise exception 'Review receipt details before linking.'; end if;
    return to_jsonb(oldrow);
  end if;
  -- A fresh request ID (including explicit separate) cannot duplicate a complete card.
  if target_id is null and exists(
    select from public.golfiq_rounds g where g.user_id=owner_id and g.played_on=(proposed->>'played_on')::date
    and g.course_id=proposed->>'course_id' and (
      g.archived_at is not null or
      (jsonb_array_length(proposed->'scores')=18 and not exists(
        select from jsonb_array_elements_text(proposed->'scores') s where s is null or s !~ '^[1-9][0-9]*$')
        and to_jsonb(g.scores)=proposed->'scores') or
      (origin='personal' and g.gross is not distinct from (proposed->>'gross')::integer
        and g.net is not distinct from (proposed->>'net')::integer and to_jsonb(g.scores)=proposed->'scores')
    )) then raise exception 'Possible duplicate or archived round. Review existing scorecards.'; end if;
  if origin='backfill' and target_id is not null and oldrow.archived_at is null
      and oldrow.updated_at is not distinct from expected and proposed=to_jsonb(oldrow)
      and before_import->'parsed'=receipt->'parsed' and receipt->'putting_rows'='[]'::jsonb then
    return to_jsonb(oldrow);
  end if;
  select max(change_id) into before_count from public.golfrecon_round_changes where round_id=target_id;
  saved:=public.gr_write_round_v8(owner_id,target_id,expected,proposed,origin,receipt,separate);
  saved_id:=(saved->>'id')::uuid;
  imp_id:=(saved->>'import_id')::uuid;
  if before_import is not null then
    update public.golfrecon_round_changes set previous_receipt=before_import
      where round_id=saved_id and change_id>coalesce(before_count,0);
  end if;
  if imp_id is not null then keys:=array_append(keys,'import:'||imp_id::text); end if;
  foreach keyname in array keys loop
    insert into public.gr_round_sources(golfer,source,canonical,receipt_id)
      values(owner_id,keyname,saved_id,case when keyname like 'import:%' then substr(keyname,8)::uuid end)
      on conflict(golfer,source) do nothing;
    if not exists(select from public.gr_round_sources where golfer=owner_id and source=keyname and canonical=saved_id)
      then raise exception 'Source already reserved'; end if;
  end loop;
  if origin in ('personal','backfill') then
    for detail in select value from jsonb_array_elements(receipt->'putting_rows') loop
      if (detail->>'hole')::integer not between 1 and 18 or detail->>'hole' is null
        then raise exception 'Invalid putting hole'; end if;
      insert into public.golfiq_putting_details(user_id,import_id,round_date,course_id,hole,distance,putts,sg,source_key,updated_at)
        values(owner_id,imp_id,(saved->>'played_on')::date,saved->>'course_id',(detail->>'hole')::integer,
          (detail->>'distance')::numeric,(detail->>'putts')::int,(detail->>'sg')::numeric,
          (case when origin='personal' then 'import:'||imp_id::text else 'backfill:'||saved_id::text end)||':putt:'||(detail->>'hole')::integer::text,
          clock_timestamp());
    end loop;
  end if;
  return saved;
end $$;
revoke all on function public.gr_write_round_v9(uuid,uuid,timestamptz,jsonb,text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.gr_write_round_v9(uuid,uuid,timestamptz,jsonb,text,jsonb,boolean) to service_role;
commit;
