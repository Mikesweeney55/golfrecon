-- War round shells can be saved before the date is known.
alter table public.golfrecon_missions
  alter column played_on drop not null;
