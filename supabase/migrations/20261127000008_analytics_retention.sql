create or replace function private.answer_distribution_is_reportable(
  _statistic_date date,
  _quest_version_challenge_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(s.response_count), 0) >= 5
  from public.daily_answer_statistics s
  where s.statistic_date = _statistic_date
    and s.quest_version_challenge_id = _quest_version_challenge_id
$$;

revoke all on function private.answer_distribution_is_reportable(date, uuid) from public, anon;
grant execute on function private.answer_distribution_is_reportable(date, uuid) to authenticated;

drop policy admin_read_daily_answer_statistics on public.daily_answer_statistics;
create policy admin_read_daily_answer_statistics on public.daily_answer_statistics for select to authenticated
using (
  (select private.is_admin())
  and (select private.answer_distribution_is_reportable(statistic_date, quest_version_challenge_id))
);

create or replace function public.aggregate_and_cleanup_expired_visitor_sessions()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  cleaned_count integer := 0;
begin
  if coalesce(auth.role(), '') <> 'service_role' and session_user not in ('postgres', 'supabase_admin') then
    raise exception 'Trusted server access required' using errcode = '42501';
  end if;
  if not pg_try_advisory_xact_lock(18473, 21801) then
    return 0;
  end if;

  if to_regclass('pg_temp.expired_visitor_sessions') is not null then
    drop table pg_temp.expired_visitor_sessions;
  end if;
  create temporary table expired_visitor_sessions on commit drop as
  select s.id, s.auth_user_id, s.quest_version_id, s.started_at, s.completed_at, s.is_preview
  from public.visitor_sessions s
  where s.expires_at <= statement_timestamp()
  order by s.expires_at
  limit 10000
  for update skip locked;

  insert into public.daily_quest_statistics (statistic_date, quest_version_id, starts, completions)
  select
    (s.started_at at time zone 'Europe/Amsterdam')::date,
    s.quest_version_id,
    count(*)::integer,
    count(*) filter (where s.completed_at is not null)::integer
  from pg_temp.expired_visitor_sessions expired
  join public.visitor_sessions s on s.id = expired.id
  where not s.is_preview
  group by (s.started_at at time zone 'Europe/Amsterdam')::date, s.quest_version_id
  on conflict (statistic_date, quest_version_id) do update set
    starts = public.daily_quest_statistics.starts + excluded.starts,
    completions = public.daily_quest_statistics.completions + excluded.completions;

  insert into public.daily_challenge_statistics (statistic_date, quest_version_challenge_id, responses)
  select
    (r.answered_at at time zone 'Europe/Amsterdam')::date,
    r.quest_version_challenge_id,
    count(*)::integer
  from pg_temp.expired_visitor_sessions expired
  join public.visitor_sessions s on s.id = expired.id and not s.is_preview
  join public.challenge_responses r on r.session_id = s.id
  group by (r.answered_at at time zone 'Europe/Amsterdam')::date, r.quest_version_challenge_id
  on conflict (statistic_date, quest_version_challenge_id) do update set
    responses = public.daily_challenge_statistics.responses + excluded.responses;

  insert into public.daily_answer_statistics (
    statistic_date, quest_version_id, quest_version_challenge_id,
    challenge_version_id, answer_id, response_count
  )
  select
    (r.answered_at at time zone 'Europe/Amsterdam')::date,
    r.quest_version_id,
    r.quest_version_challenge_id,
    r.challenge_version_id,
    r.answer_id,
    count(*)::integer
  from pg_temp.expired_visitor_sessions expired
  join public.visitor_sessions s on s.id = expired.id and not s.is_preview
  join public.challenge_responses r on r.session_id = s.id
  group by
    (r.answered_at at time zone 'Europe/Amsterdam')::date,
    r.quest_version_id,
    r.quest_version_challenge_id,
    r.challenge_version_id,
    r.answer_id
  on conflict (statistic_date, quest_version_challenge_id, answer_id) do update set
    response_count = public.daily_answer_statistics.response_count + excluded.response_count;

  insert into public.daily_badge_statistics (statistic_date, quest_version_badge_id, awards)
  select
    (b.awarded_at at time zone 'Europe/Amsterdam')::date,
    b.quest_version_badge_id,
    count(*)::integer
  from pg_temp.expired_visitor_sessions expired
  join public.visitor_sessions s on s.id = expired.id and not s.is_preview
  join public.earned_badges b on b.session_id = s.id
  group by (b.awarded_at at time zone 'Europe/Amsterdam')::date, b.quest_version_badge_id
  on conflict (statistic_date, quest_version_badge_id) do update set
    awards = public.daily_badge_statistics.awards + excluded.awards;

  delete from public.visitor_sessions s
  using pg_temp.expired_visitor_sessions expired
  where s.id = expired.id;
  get diagnostics cleaned_count = row_count;

  delete from auth.users u
  using pg_temp.expired_visitor_sessions expired
  where u.id = expired.auth_user_id
    and u.is_anonymous
    and not exists (
      select 1 from public.visitor_sessions remaining
      where remaining.auth_user_id = u.id
    );

  return cleaned_count;
end;
$$;

revoke all on function public.aggregate_and_cleanup_expired_visitor_sessions() from public, anon, authenticated;
grant execute on function public.aggregate_and_cleanup_expired_visitor_sessions() to service_role;

create extension if not exists pg_cron with schema pg_catalog;
select cron.unschedule(jobid)
from cron.job
where jobname = 'museum-expired-session-cleanup';
select cron.schedule(
  'museum-expired-session-cleanup',
  '*/5 * * * *',
  'select public.aggregate_and_cleanup_expired_visitor_sessions();'
);
