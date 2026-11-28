create table private.quest_access_attempts (
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  attempted_at timestamptz not null default now()
);
create index quest_access_attempts_recent_idx on private.quest_access_attempts (auth_user_id, attempted_at desc);
revoke all on private.quest_access_attempts from public, anon, authenticated;

create or replace function public.consume_quest_access_attempt(_auth_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  recent_attempts integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted server access required' using errcode = '42501';
  end if;
  delete from private.quest_access_attempts where attempted_at < now() - interval '1 hour';
  select count(*) into recent_attempts
  from private.quest_access_attempts
  where auth_user_id = _auth_user_id and attempted_at >= now() - interval '1 minute';
  if recent_attempts >= 10 then return false; end if;
  insert into private.quest_access_attempts (auth_user_id) values (_auth_user_id);
  return true;
end;
$$;

create or replace function public.start_visitor_session(
  _auth_user_id uuid,
  _quest_version_id uuid,
  _family_name text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_session_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted server access required' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(_family_name, ''))) > 80 then
    raise exception 'Family name is too long';
  end if;
  if not exists (
    select 1 from public.quest_versions v
    join public.quests q on q.id = v.quest_id
    where v.id = _quest_version_id and v.status = 'published'
      and q.is_published and q.current_published_version_id = v.id
      and (v.starts_at is null or v.starts_at <= now())
      and (v.ends_at is null or v.ends_at > now())
  ) then
    raise exception 'Quest is not currently available' using errcode = 'P0002';
  end if;
  insert into public.visitor_sessions (auth_user_id, quest_version_id, family_name)
  values (_auth_user_id, _quest_version_id, nullif(btrim(coalesce(_family_name, '')), ''))
  returning id into new_session_id;
  perform public.unlock_available_challenges(new_session_id);
  return new_session_id;
end;
$$;

create or replace function public.submit_challenge_answer(
  _session_id uuid,
  _quest_version_challenge_id uuid,
  _answer_id uuid
)
returns table (response_id uuid, awarded_badge_ids uuid[])
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_version_id uuid;
  target_challenge_version_id uuid;
  new_response_id uuid;
  new_badges uuid[];
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted server access required' using errcode = '42501';
  end if;
  select s.quest_version_id into target_version_id
  from public.visitor_sessions s
  where s.id = _session_id and s.expires_at > now() and s.completed_at is null
  for update;
  if target_version_id is null then
    raise exception 'Visitor session is unavailable' using errcode = 'P0002';
  end if;
  select qvc.challenge_version_id into target_challenge_version_id
  from public.quest_version_challenges qvc
  join public.session_progress sp on sp.quest_version_challenge_id = qvc.id and sp.session_id = _session_id
  where qvc.id = _quest_version_challenge_id and qvc.quest_version_id = target_version_id
    and sp.completed_at is null;
  if target_challenge_version_id is null then
    raise exception 'Challenge is locked or already complete' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.challenge_answers
    where id = _answer_id and challenge_version_id = target_challenge_version_id
  ) then
    raise exception 'Answer does not belong to this challenge';
  end if;
  insert into public.challenge_responses (
    session_id, quest_version_id, quest_version_challenge_id, challenge_version_id, answer_id
  ) values (
    _session_id, target_version_id, _quest_version_challenge_id, target_challenge_version_id, _answer_id
  ) returning id into new_response_id;
  update public.session_progress
  set completed_at = now()
  where session_id = _session_id and quest_version_challenge_id = _quest_version_challenge_id;
  perform public.recalculate_session_scores(_session_id);
  perform public.unlock_available_challenges(_session_id);
  select coalesce(array_agg(a.badge_id), '{}'::uuid[]) into new_badges
  from public.award_eligible_session_badges(_session_id) as a(badge_id);
  return query select new_response_id, new_badges;
end;
$$;

create or replace function public.discover_quest_location(_session_id uuid, _quest_version_location_id uuid)
returns table (was_new boolean, awarded_badge_ids uuid[])
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_version_id uuid;
  new_badges uuid[];
  inserted_count integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted server access required' using errcode = '42501';
  end if;
  select quest_version_id into target_version_id from public.visitor_sessions
  where id = _session_id and expires_at > now() and completed_at is null for update;
  if target_version_id is null then
    raise exception 'Visitor session is unavailable' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.quest_version_locations where id = _quest_version_location_id and quest_version_id = target_version_id) then
    raise exception 'Location is not part of this quest';
  end if;
  insert into public.session_location_discoveries (session_id, quest_version_id, quest_version_location_id)
  values (_session_id, target_version_id, _quest_version_location_id)
  on conflict (session_id, quest_version_location_id) do nothing;
  get diagnostics inserted_count = row_count;
  was_new := inserted_count > 0;
  select coalesce(array_agg(a.badge_id), '{}'::uuid[]) into new_badges
  from public.award_eligible_session_badges(_session_id) as a(badge_id);
  return query select was_new, new_badges;
end;
$$;

create or replace function public.complete_visitor_session(_session_id uuid)
returns table (profile_character_version_id uuid, awarded_badge_ids uuid[])
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_version_id uuid;
  selected_profile_id uuid;
  new_badges uuid[];
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted server access required' using errcode = '42501';
  end if;
  select quest_version_id into target_version_id from public.visitor_sessions
  where id = _session_id and expires_at > now() for update;
  if target_version_id is null then
    raise exception 'Visitor session is unavailable' using errcode = 'P0002';
  end if;
  if not public.is_session_complete(_session_id) then
    raise exception 'Required challenges are not complete';
  end if;
  update public.visitor_sessions set completed_at = coalesce(completed_at, now()) where id = _session_id;
  perform public.recalculate_session_scores(_session_id);
  selected_profile_id := public.calculate_session_profile(_session_id);
  select coalesce(array_agg(a.badge_id), '{}'::uuid[]) into new_badges
  from public.award_eligible_session_badges(_session_id) as a(badge_id);
  return query select selected_profile_id, new_badges;
end;
$$;

revoke all on function public.consume_quest_access_attempt(uuid) from public, anon, authenticated;
revoke all on function public.start_visitor_session(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.submit_challenge_answer(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.discover_quest_location(uuid, uuid) from public, anon, authenticated;
revoke all on function public.complete_visitor_session(uuid) from public, anon, authenticated;
grant execute on function public.consume_quest_access_attempt(uuid) to service_role;
grant execute on function public.start_visitor_session(uuid, uuid, text) to service_role;
grant execute on function public.submit_challenge_answer(uuid, uuid, uuid) to service_role;
grant execute on function public.discover_quest_location(uuid, uuid) to service_role;
grant execute on function public.complete_visitor_session(uuid) to service_role;
