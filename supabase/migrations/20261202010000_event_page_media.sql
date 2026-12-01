alter table public.club_events
  add column if not exists stream_url text;

-- Convert existing text[] photo_dump column to jsonb safely
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'club_events'
      and column_name = 'photo_dump'
      and udt_name = '_text'
  ) then
    alter table public.club_events
      alter column photo_dump drop default,
      alter column photo_dump type jsonb using to_jsonb(photo_dump),
      alter column photo_dump set default '[]'::jsonb;
  elsif not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'club_events'
      and column_name = 'photo_dump'
  ) then
    alter table public.club_events
      add column photo_dump jsonb not null default '[]'::jsonb;
  end if;
end $$;

alter table public.club_events
  drop constraint if exists club_events_photo_dump_array_check;
alter table public.club_events
  add constraint club_events_photo_dump_array_check
  check (jsonb_typeof(photo_dump) = 'array');

update public.club_events
set slug = case slug
  when 'esports-tournament' then 'esports'
  when 'reel-making-competition' then 'reel-making'
  else slug
end
where slug in ('esports-tournament', 'reel-making-competition');