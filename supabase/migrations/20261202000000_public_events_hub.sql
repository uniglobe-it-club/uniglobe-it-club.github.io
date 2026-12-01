alter table public.club_events
  alter column max_seats drop not null;

alter table public.club_events
  add column if not exists slug text,
  add column if not exists objective text not null default '',
  add column if not exists rules text[] not null default '{}',
  add column if not exists previous_winners jsonb not null default '[]'::jsonb,
  add column if not exists workshop_topics text[] not null default '{}';

update public.club_events
set slug = coalesce(
  nullif(trim(both '-' from regexp_replace(lower(title), '[^a-z0-9]+', '-', 'g')), ''),
  'event'
) || '-' || left(id::text, 8)
where slug is null or btrim(slug) = '';

alter table public.club_events alter column slug set not null;
create unique index if not exists club_events_slug_key on public.club_events (slug);

alter table public.club_events
  drop constraint if exists club_events_previous_winners_array_check;
alter table public.club_events
  add constraint club_events_previous_winners_array_check
  check (jsonb_typeof(previous_winners) = 'array');

insert into public.club_events (
  slug, title, category, event_date, venue, max_seats, is_team_event,
  is_open, objective, rules, previous_winners, workshop_topics
) values
  (
    'hackathon', 'Hackathon', 'Hackathon', 'To be announced', 'Uniglobe College',
    null, true, false,
    'Bring student teams together to identify a real problem, design a useful solution, and build a working prototype.',
    array[
      'Teams must register with a unique team name and identify one team representative.',
      'All submitted work must be created by the team during the event or clearly attribute permitted third-party assets.',
      'Teams must present a working demonstration and explain their design and technical decisions.',
      'Respect other participants, mentors, organizers, and event equipment.',
      'Organizers may disqualify submissions that violate the event rules or college policies.'
    ],
    '[]'::jsonb, '{}'
  ),
  (
    'bit-quiz', 'BIT Quiz', 'Competition', 'To be announced', 'Uniglobe College',
    null, true, false,
    'Encourage curiosity and teamwork through a friendly quiz on computing, digital technology, and problem-solving.',
    array[
      'Teams must follow the size and eligibility instructions announced for the quiz.',
      'Only the team captain may submit a final answer unless a round specifies otherwise.',
      'Use of phones, internet search, or outside assistance is not allowed during closed-book rounds.',
      'The quizmaster decision on scoring and tie-breakers is final.'
    ],
    '[]'::jsonb, '{}'
  ),
  (
    'esports-tournament', 'Esports Tournament', 'Competition', 'To be announced', 'Uniglobe College',
    null, true, false,
    'Build sportsmanship and community through a fair, student-led competitive gaming event.',
    array[
      'Participants must use their own registered account and follow the published match schedule.',
      'Cheating, exploits, harassment, and unsportsmanlike conduct are not permitted.',
      'Players must check in before their scheduled match; late arrival may result in a forfeit.',
      'Organizers will publish game-specific formats and tie-break rules before registration opens.'
    ],
    '[]'::jsonb, '{}'
  ),
  (
    'reel-making-competition', 'Reel Making Competition', 'Competition', 'To be announced', 'Uniglobe College',
    null, false, false,
    'Showcase creative storytelling and digital production through short-form video made around the announced theme.',
    array[
      'Submissions must be original and follow the announced duration, format, and theme.',
      'Participants must have permission to use all footage, music, images, and other assets.',
      'Content must be respectful, appropriate for the college community, and free of misleading attribution.',
      'Submit the final video by the announced deadline; judging criteria will be shared before entries open.'
    ],
    '[]'::jsonb, '{}'
  ),
  (
    'workshops', 'Workshops', 'Workshop', 'To be announced', 'Uniglobe College',
    null, false, false,
    'Provide practical, beginner-friendly learning sessions that help students build technical and research skills.',
    array[
      'Bring a laptop when the workshop announcement indicates one is required.',
      'Follow the facilitator instructions and use shared lab resources responsibly.',
      'Ask questions respectfully and collaborate without disrupting other participants.',
      'Workshop-specific prerequisites and materials will be announced with each session.'
    ],
    '[]'::jsonb,
    array['AI', 'Git & GitHub', 'Python', 'Research Paper Writing', 'Python Simulations']
  )
on conflict (slug) do nothing;

grant select on public.club_events to anon, authenticated;

drop policy if exists "Public can read club events" on public.club_events;
create policy "Public can read club events"
  on public.club_events for select to anon, authenticated
  using (true);

create or replace function public.get_event_registration_counts()
returns table (event_id uuid, registered_count bigint)
language sql
stable
security definer
set search_path = public, auth
as $$
  select e.id, count(r.id)
  from public.club_events e
  left join public.event_registrations r on r.event_id = e.id
  group by e.id;
$$;

revoke all on function public.get_event_registration_counts() from public;
grant execute on function public.get_event_registration_counts() to anon, authenticated;