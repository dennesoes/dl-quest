create or replace function public.recalculate_session_scores(_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted server access required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.visitor_sessions where id = _session_id) then
    raise exception 'Visitor session not found' using errcode = 'P0002';
  end if;

  delete from public.answer_characteristic_session_scores where session_id = _session_id;
  insert into public.answer_characteristic_session_scores (
    response_id, session_id, characteristic_id, score, max_possible_score
  )
  with possible_scores as (
    select qvc.id as quest_version_challenge_id, cvc.characteristic_id,
      coalesce(max(acs.score), 0)::smallint as max_score
    from public.quest_version_challenges qvc
    join public.challenge_version_characteristics cvc on cvc.challenge_version_id = qvc.challenge_version_id
    left join public.answer_characteristic_scores acs
      on acs.challenge_version_id = qvc.challenge_version_id and acs.characteristic_id = cvc.characteristic_id
    group by qvc.id, cvc.characteristic_id
  )
  select cr.id, cr.session_id, ps.characteristic_id,
    coalesce(selected.score, 0)::smallint, ps.max_score
  from public.challenge_responses cr
  join possible_scores ps on ps.quest_version_challenge_id = cr.quest_version_challenge_id
  left join public.answer_characteristic_scores selected
    on selected.answer_id = cr.answer_id and selected.characteristic_id = ps.characteristic_id
  where cr.session_id = _session_id;

  delete from public.session_characteristic_scores where session_id = _session_id;
  insert into public.session_characteristic_scores (session_id, characteristic_id, total_score, max_possible_score)
  select session_id, characteristic_id, sum(score)::integer, sum(max_possible_score)::integer
  from public.answer_characteristic_session_scores
  where session_id = _session_id
  group by session_id, characteristic_id;
end;
$$;

create or replace function public.unlock_available_challenges(_session_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_version_id uuid;
  inserted_count integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted server access required' using errcode = '42501';
  end if;
  select quest_version_id into target_version_id from public.visitor_sessions where id = _session_id;
  if target_version_id is null then
    raise exception 'Visitor session not found' using errcode = 'P0002';
  end if;

  insert into public.session_progress (session_id, quest_version_id, quest_version_challenge_id)
  select _session_id, qvc.quest_version_id, qvc.id
  from public.quest_version_challenges qvc
  where qvc.quest_version_id = target_version_id
    and (
      qvc.starts_unlocked
      or exists (
        select 1 from public.challenge_prerequisites p
        where p.quest_version_id = qvc.quest_version_id
          and p.quest_version_challenge_id = qvc.id
      ) and not exists (
        select 1
        from public.challenge_prerequisites p
        left join public.session_progress completed
          on completed.session_id = _session_id
         and completed.quest_version_challenge_id = p.prerequisite_challenge_id
         and completed.completed_at is not null
        where p.quest_version_id = qvc.quest_version_id
          and p.quest_version_challenge_id = qvc.id
          and completed.session_id is null
      )
    )
  on conflict (session_id, quest_version_challenge_id) do nothing;
  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

create or replace function public.is_session_complete(_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_version_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted server access required' using errcode = '42501';
  end if;
  select quest_version_id into target_version_id from public.visitor_sessions where id = _session_id;
  if target_version_id is null then
    raise exception 'Visitor session not found' using errcode = 'P0002';
  end if;
  return exists (select 1 from public.quest_version_challenges where quest_version_id = target_version_id and is_mandatory)
    and not exists (
      select 1 from public.quest_version_challenges qvc
      left join public.session_progress sp
        on sp.session_id = _session_id and sp.quest_version_challenge_id = qvc.id and sp.completed_at is not null
      where qvc.quest_version_id = target_version_id and qvc.is_mandatory and sp.session_id is null
    );
end;
$$;

create or replace function public.calculate_session_profile(_session_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_version_id uuid;
  fallback_profile_id uuid;
  result_profile_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted server access required' using errcode = '42501';
  end if;
  select quest_version_id into target_version_id
  from public.visitor_sessions
  where id = _session_id and completed_at is not null;
  if target_version_id is null then
    raise exception 'A completed visitor session is required' using errcode = '42501';
  end if;

  select profile_character_version_id into fallback_profile_id
  from public.quest_version_profile_rules
  where quest_version_id = target_version_id and is_fallback;

  with normalized as (
    select characteristic_id,
      case when max_possible_score > 0 then total_score::numeric / max_possible_score else 0::numeric end as normalized_score
    from public.session_characteristic_scores where session_id = _session_id
  ), candidates as (
    select qvpr.profile_character_version_id, qvpr.display_priority,
      coalesce(sum(coalesce(n.normalized_score, 0) * coalesce(qvpc.weight, pcr.weight, 0)), 0) as match_score,
      coalesce(bool_and(
        coalesce(qvpc.minimum_normalized_score, pcr.minimum_normalized_score) is null
        or coalesce(n.normalized_score, 0) >= coalesce(qvpc.minimum_normalized_score, pcr.minimum_normalized_score)
      ), true) as satisfies_minimums
    from public.quest_version_profile_rules qvpr
    left join public.quest_version_profile_characteristics qvpc
      on qvpc.quest_version_id = qvpr.quest_version_id
     and qvpc.profile_character_version_id = qvpr.profile_character_version_id
    left join public.profile_character_rules pcr
      on pcr.profile_character_version_id = qvpr.profile_character_version_id
     and pcr.characteristic_id = qvpc.characteristic_id
    left join normalized n on n.characteristic_id = qvpc.characteristic_id
    where qvpr.quest_version_id = target_version_id and not qvpr.is_fallback
    group by qvpr.profile_character_version_id, qvpr.display_priority
    having bool_or(
      coalesce(qvpc.weight, pcr.weight, 0) <> 0
      or coalesce(qvpc.minimum_normalized_score, pcr.minimum_normalized_score) is not null
    )
  )
  select profile_character_version_id into result_profile_id
  from candidates
  where satisfies_minimums
  order by match_score desc, display_priority asc, profile_character_version_id asc
  limit 1;

  result_profile_id := coalesce(result_profile_id, fallback_profile_id);
  if result_profile_id is null then
    raise exception 'Quest version has no fallback profile character';
  end if;
  insert into public.quest_version_profiles (session_id, quest_version_id, profile_character_version_id)
  values (_session_id, target_version_id, result_profile_id)
  on conflict (session_id) do update
    set profile_character_version_id = excluded.profile_character_version_id,
        calculated_at = now();
  return result_profile_id;
end;
$$;

create or replace function public.session_badge_is_eligible(_session_id uuid, _quest_version_badge_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_version_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted server access required' using errcode = '42501';
  end if;
  select quest_version_id into target_version_id from public.visitor_sessions where id = _session_id;
  if target_version_id is null then
    raise exception 'Visitor session not found' using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.quest_version_badges
    where id = _quest_version_badge_id and quest_version_id = target_version_id and is_active
  ) then return false; end if;

  return exists (
    select 1
    from public.badge_condition_groups g
    where g.quest_version_id = target_version_id
      and g.quest_version_badge_id = _quest_version_badge_id
      and (
        (g.match_mode = 'all' and not exists (
          select 1 from public.badge_conditions c
          where c.condition_group_id = g.id
            and not case c.condition_type
              when 'challenge_count' then (select count(*) from public.session_progress sp join public.quest_version_challenges qvc on qvc.id = sp.quest_version_challenge_id where sp.session_id = _session_id and sp.completed_at is not null) >= c.target_count
              when 'location_count' then (select count(*) from public.session_location_discoveries d where d.session_id = _session_id) >= c.target_count
              when 'all_required_challenges' then exists (select 1 from public.quest_version_challenges required where required.quest_version_id = target_version_id and required.is_mandatory) and not exists (select 1 from public.quest_version_challenges qvc left join public.session_progress sp on sp.session_id = _session_id and sp.quest_version_challenge_id = qvc.id and sp.completed_at is not null where qvc.quest_version_id = target_version_id and qvc.is_mandatory and sp.session_id is null)
              when 'specific_challenge' then exists (select 1 from public.session_progress sp where sp.session_id = _session_id and sp.quest_version_challenge_id = c.quest_version_challenge_id and sp.completed_at is not null)
              when 'specific_location' then exists (select 1 from public.session_location_discoveries d where d.session_id = _session_id and d.quest_version_location_id = c.quest_version_location_id)
              when 'characteristic_minimum' then coalesce((select s.total_score from public.session_characteristic_scores s where s.session_id = _session_id and s.characteristic_id = c.characteristic_id), 0) >= c.minimum_score
              else false
            end
        ))
        or (g.match_mode = 'any' and exists (
          select 1 from public.badge_conditions c
          where c.condition_group_id = g.id
            and case c.condition_type
              when 'challenge_count' then (select count(*) from public.session_progress sp join public.quest_version_challenges qvc on qvc.id = sp.quest_version_challenge_id where sp.session_id = _session_id and sp.completed_at is not null) >= c.target_count
              when 'location_count' then (select count(*) from public.session_location_discoveries d where d.session_id = _session_id) >= c.target_count
              when 'all_required_challenges' then exists (select 1 from public.quest_version_challenges required where required.quest_version_id = target_version_id and required.is_mandatory) and not exists (select 1 from public.quest_version_challenges qvc left join public.session_progress sp on sp.session_id = _session_id and sp.quest_version_challenge_id = qvc.id and sp.completed_at is not null where qvc.quest_version_id = target_version_id and qvc.is_mandatory and sp.session_id is null)
              when 'specific_challenge' then exists (select 1 from public.session_progress sp where sp.session_id = _session_id and sp.quest_version_challenge_id = c.quest_version_challenge_id and sp.completed_at is not null)
              when 'specific_location' then exists (select 1 from public.session_location_discoveries d where d.session_id = _session_id and d.quest_version_location_id = c.quest_version_location_id)
              when 'characteristic_minimum' then coalesce((select s.total_score from public.session_characteristic_scores s where s.session_id = _session_id and s.characteristic_id = c.characteristic_id), 0) >= c.minimum_score
              else false
            end
        ))
      )
  );
end;
$$;

create or replace function public.award_eligible_session_badges(_session_id uuid)
returns setof uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted server access required' using errcode = '42501';
  end if;
  if exists (select 1 from public.visitor_sessions where id = _session_id and is_preview) then
    return;
  end if;
  return query
    with inserted as (
      insert into public.earned_badges (session_id, quest_version_id, quest_version_badge_id)
      select s.id, s.quest_version_id, qvb.id
      from public.visitor_sessions s
      join public.quest_version_badges qvb on qvb.quest_version_id = s.quest_version_id and qvb.is_active
      where s.id = _session_id and public.session_badge_is_eligible(s.id, qvb.id)
      on conflict (session_id, quest_version_badge_id) do nothing
      returning quest_version_badge_id
    ) select quest_version_badge_id from inserted;
end;
$$;

revoke all on function public.recalculate_session_scores(uuid) from public, anon, authenticated;
revoke all on function public.unlock_available_challenges(uuid) from public, anon, authenticated;
revoke all on function public.is_session_complete(uuid) from public, anon, authenticated;
revoke all on function public.calculate_session_profile(uuid) from public, anon, authenticated;
revoke all on function public.session_badge_is_eligible(uuid, uuid) from public, anon, authenticated;
revoke all on function public.award_eligible_session_badges(uuid) from public, anon, authenticated;
grant execute on function public.recalculate_session_scores(uuid) to service_role;
grant execute on function public.unlock_available_challenges(uuid) to service_role;
grant execute on function public.is_session_complete(uuid) to service_role;
grant execute on function public.calculate_session_profile(uuid) to service_role;
grant execute on function public.session_badge_is_eligible(uuid, uuid) to service_role;
grant execute on function public.award_eligible_session_badges(uuid) to service_role;
