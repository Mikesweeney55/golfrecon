-- Local runner only. Fail on any preexisting application schema.
create table public.golfiq_courses(
 id text primary key,name text,base_name text,tees text,par int,pars jsonb,hole_numbers jsonb,
 handicaps jsonb,segment text,imported boolean,updated_at timestamptz,yardage int,rating numeric,slope numeric);
insert into public.golfiq_courses(id,name,base_name,tees,par,pars,hole_numbers,handicaps,segment)
select 'calusa-country-club-'||lower(color)||'-iii-'||n||'-holes',
 'Calusa Country Club — '||color,'Calusa Country Club — '||color,'III',4*n,
 to_jsonb(array_fill(4,array[n])),to_jsonb(array(select generate_series(1,n))),
 to_jsonb(array(select generate_series(1,n))),n||' holes'
from (values ('Green',12),('Blue',18)) c(color,n);
create table public.golfiq_user_profiles(user_id uuid primary key,username text unique,
 display_name text,handicap numeric,swing_thoughts jsonb,updated_at timestamptz);
create table public.golfiq_meta(key text primary key,value jsonb,updated_at timestamptz);
insert into public.golfiq_meta values('legacy_owner_user_id','{}',now());
create table public.golfiq_user_club_stats(user_id uuid,club text,distance numeric);
create table public.golfiq_putting_details(user_id uuid,import_id uuid,round_date date,
 source_key text unique,hole int,putts int,distance numeric,sg numeric,course_id text,updated_at timestamptz);
create table public.golfrecon_platoons(id uuid primary key default gen_random_uuid(),name text,
 motto text,slug text,season_year int,visibility text,logo_data_url text,created_by uuid,hq_meta jsonb,updated_at timestamptz);
create table public.golfrecon_platoon_members(id uuid primary key default gen_random_uuid(),
 platoon_id uuid references public.golfrecon_platoons,user_id uuid,client_key text,display_name text,
 nickname text,role text,status text,invite_email text,joined_at timestamptz default now());
create table public.golfrecon_missions(id uuid primary key default gen_random_uuid(),client_key text,
 platoon_id uuid references public.golfrecon_platoons,created_by uuid,title text,mission_type text,status text,
 played_on date,tee_time time,course_id text,location_name text,format text,rules_notes text,
 results_snapshot jsonb,updated_at timestamptz);
create table public.golfrecon_mission_participants(id uuid primary key default gen_random_uuid(),
 mission_id uuid references public.golfrecon_missions on delete cascade,platoon_member_id uuid,participant_status text);
revoke all on all tables in schema public from anon,authenticated;
grant all on all tables in schema public to service_role;
