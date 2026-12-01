create table if not exists public.club_events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null check (category in ('Workshop', 'Hackathon', 'Talk', 'Competition')),
  event_date text not null,
  venue text not null,
  max_seats int check (max_seats is null or max_seats > 0),
  is_team_event boolean not null default false,
  is_open boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.club_events(id) on delete cascade,
  event_title text not null,
  event_category text not null,
  email text not null,
  full_name text not null,
  phone text not null,
  grade text not null,
  stream text,
  class_timing text,
  section text,
  team_name text,
  extra_notes text,
  created_at timestamptz not null default now(),
  unique (event_id, email)
);

create table if not exists public.club_inquiries (
  id uuid primary key default gen_random_uuid(),
  inquiry_type text not null check (inquiry_type in ('volunteer', 'coding_expert')),
  full_name text not null,
  email text not null,
  grade text,
  interest_area text not null,
  request_details text not null,
  status text not null default 'pending' check (status in ('pending', 'resolved')),
  created_at timestamptz not null default now()
);

grant select, insert, update, delete on public.club_events to authenticated;
grant select, delete on public.event_registrations to authenticated;
grant select, insert, update on public.club_inquiries to authenticated;

create or replace function public.is_uniglobe_member()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) like '%@uniglobecollege.edu.np';
$$;

create or replace function public.is_club_manager()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role in ('bod', 'president', 'admin')
  );
$$;

revoke all on function public.is_uniglobe_member() from public, anon;
revoke all on function public.is_club_manager() from public, anon;
grant execute on function public.is_uniglobe_member() to authenticated;
grant execute on function public.is_club_manager() to authenticated;

alter table public.club_events enable row level security;
alter table public.event_registrations enable row level security;
alter table public.club_inquiries enable row level security;

drop policy if exists "Uniglobe members can read club events" on public.club_events;
create policy "Uniglobe members can read club events"
  on public.club_events for select to authenticated
  using (public.is_uniglobe_member());

drop policy if exists "Club managers can manage events" on public.club_events;
create policy "Club managers can manage events"
  on public.club_events for all to authenticated
  using (public.is_uniglobe_member() and public.is_club_manager())
  with check (public.is_uniglobe_member() and public.is_club_manager());

drop policy if exists "Members can read their own registrations" on public.event_registrations;
create policy "Members can read their own registrations"
  on public.event_registrations for select to authenticated
  using (public.is_uniglobe_member() and lower(email) = lower(auth.jwt() ->> 'email'));

drop policy if exists "Club managers can read all registrations" on public.event_registrations;
create policy "Club managers can read all registrations"
  on public.event_registrations for select to authenticated
  using (public.is_uniglobe_member() and public.is_club_manager());

drop policy if exists "Club managers can delete registrations" on public.event_registrations;
create policy "Club managers can delete registrations"
  on public.event_registrations for delete to authenticated
  using (public.is_uniglobe_member() and public.is_club_manager());

drop policy if exists "Uniglobe members can submit inquiries" on public.club_inquiries;
create policy "Uniglobe members can submit inquiries"
  on public.club_inquiries for insert to authenticated
  with check (
    public.is_uniglobe_member()
    and lower(email) = lower(auth.jwt() ->> 'email')
    and status = 'pending'
  );

drop policy if exists "Club managers can read inquiries" on public.club_inquiries;
create policy "Club managers can read inquiries"
  on public.club_inquiries for select to authenticated
  using (public.is_uniglobe_member() and public.is_club_manager());

drop policy if exists "Club managers can update inquiries" on public.club_inquiries;
create policy "Club managers can update inquiries"
  on public.club_inquiries for update to authenticated
  using (public.is_uniglobe_member() and public.is_club_manager())
  with check (public.is_uniglobe_member() and public.is_club_manager());

create or replace function public.get_event_registration_counts()
returns table (event_id uuid, registered_count bigint)
language plpgsql
stable
security definer
set search_path = public, auth
as $$
begin
  if not public.is_uniglobe_member() then
    raise exception 'Uniglobe College account required';
  end if;

  return query
    select e.id, count(r.id)
    from public.club_events e
    left join public.event_registrations r on r.event_id = e.id
    group by e.id;
end;
$$;

create or replace function public.register_for_club_event(
  p_event_id uuid,
  p_full_name text,
  p_phone text,
  p_grade text,
  p_stream text default null,
  p_class_timing text default null,
  p_section text default null,
  p_team_name text default null,
  p_extra_notes text default null
)
returns table (registered_count bigint, remaining_seats int)
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  selected_event public.club_events%rowtype;
  email_address text := lower(coalesce(auth.jwt() ->> 'email', ''));
  current_count bigint;
begin
  if not public.is_uniglobe_member() then
    raise exception 'Uniglobe College account required';
  end if;
  if nullif(trim(p_full_name), '') is null or nullif(trim(p_phone), '') is null then
    raise exception 'Full name and phone are required';
  end if;
  if p_grade is null or p_grade not in ('Grade 11', 'Grade 12') then
    raise exception 'Select a valid grade';
  end if;

  select * into selected_event
  from public.club_events
  where id = p_event_id
  for update;

  if not found or not selected_event.is_open then
    raise exception 'This event is no longer open for registration';
  end if;
  if selected_event.is_team_event and nullif(trim(p_team_name), '') is null then
    raise exception 'A team name is required for this event';
  end if;
  if exists (
    select 1 from public.event_registrations
    where event_id = selected_event.id and lower(email) = email_address
  ) then
    raise exception 'You are already registered for this event';
  end if;

  select count(*) into current_count
  from public.event_registrations
  where event_id = selected_event.id;

  if selected_event.max_seats is not null and current_count >= selected_event.max_seats then
    raise exception 'This event is full';
  end if;

  insert into public.event_registrations (
    event_id, event_title, event_category, email, full_name, phone, grade,
    stream, class_timing, section, team_name, extra_notes
  ) values (
    selected_event.id, selected_event.title, selected_event.category, email_address,
    trim(p_full_name), trim(p_phone), p_grade, nullif(trim(p_stream), ''),
    nullif(trim(p_class_timing), ''), nullif(trim(p_section), ''),
    nullif(trim(p_team_name), ''), nullif(trim(p_extra_notes), '')
  );

  current_count := current_count + 1;
  return query
    select current_count,
      case when selected_event.max_seats is null then null
           else greatest(selected_event.max_seats - current_count, 0)
      end;
end;
$$;

revoke all on function public.get_event_registration_counts() from public, anon;
revoke all on function public.register_for_club_event(uuid, text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.get_event_registration_counts() to authenticated;
grant execute on function public.register_for_club_event(uuid, text, text, text, text, text, text, text, text) to authenticated;
