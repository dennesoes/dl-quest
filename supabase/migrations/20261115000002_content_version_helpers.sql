create or replace function public.duplicate_location_version(_location_version_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  source_version public.location_versions%rowtype;
  next_version integer;
  new_version_id uuid;
begin
  if not private.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  select * into source_version from public.location_versions where id = _location_version_id;
  if source_version.id is null then
    raise exception 'Location version not found' using errcode = 'P0002';
  end if;
  select coalesce(max(version_number), 0) + 1 into next_version
  from public.location_versions where location_id = source_version.location_id;

  insert into public.location_versions (location_id, version_number, status, image_media_id, created_by)
  values (source_version.location_id, next_version, 'draft', source_version.image_media_id, auth.uid())
  returning id into new_version_id;
  insert into public.location_version_translations (
    location_version_id, language_code, name, description, historical_background
  )
  select new_version_id, language_code, name, description, historical_background
  from public.location_version_translations where location_version_id = source_version.id;
  return new_version_id;
end;
$$;

revoke all on function public.duplicate_location_version(uuid) from public, anon;
grant execute on function public.duplicate_location_version(uuid) to authenticated;

create or replace function public.duplicate_challenge_version(_challenge_version_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  source_version public.challenge_versions%rowtype;
  next_version integer;
  new_version_id uuid;
begin
  if not private.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  select * into source_version from public.challenge_versions where id = _challenge_version_id;
  if source_version.id is null then
    raise exception 'Challenge version not found' using errcode = 'P0002';
  end if;
  select coalesce(max(version_number), 0) + 1 into next_version
  from public.challenge_versions where challenge_id = source_version.challenge_id;

  insert into public.challenge_versions (challenge_id, version_number, challenge_type, status, created_by)
  values (source_version.challenge_id, next_version, source_version.challenge_type, 'draft', auth.uid())
  returning id into new_version_id;
  insert into public.challenge_translations (
    challenge_version_id, language_code, question, introduction, historical_explanation
  )
  select new_version_id, language_code, question, introduction, historical_explanation
  from public.challenge_translations where challenge_version_id = source_version.id;
  insert into public.challenge_version_media (
    challenge_version_id, media_asset_id, display_order, media_role
  )
  select new_version_id, media_asset_id, display_order, media_role
  from public.challenge_version_media where challenge_version_id = source_version.id;
  insert into public.challenge_version_characteristics (challenge_version_id, characteristic_id)
  select new_version_id, characteristic_id
  from public.challenge_version_characteristics where challenge_version_id = source_version.id;

  create temporary table if not exists duplicate_answer_map (
    old_id uuid primary key, new_id uuid not null
  ) on commit drop;
  truncate pg_temp.duplicate_answer_map;
  insert into public.challenge_answers (
    challenge_version_id, answer_key, display_order, is_correct, points
  )
  select new_version_id, answer_key, display_order, is_correct, points
  from public.challenge_answers where challenge_version_id = source_version.id;
  insert into pg_temp.duplicate_answer_map (old_id, new_id)
  select old.id, fresh.id
  from public.challenge_answers old
  join public.challenge_answers fresh
    on fresh.challenge_version_id = new_version_id and fresh.answer_key = old.answer_key
  where old.challenge_version_id = source_version.id;

  insert into public.answer_translations (
    answer_id, challenge_version_id, language_code, label, feedback
  )
  select answer_map.new_id, new_version_id, t.language_code, t.label, t.feedback
  from public.answer_translations t
  join pg_temp.duplicate_answer_map answer_map on answer_map.old_id = t.answer_id
  where t.challenge_version_id = source_version.id;
  insert into public.answer_characteristic_scores (
    challenge_version_id, answer_id, characteristic_id, score
  )
  select new_version_id, answer_map.new_id, s.characteristic_id, s.score
  from public.answer_characteristic_scores s
  join pg_temp.duplicate_answer_map answer_map on answer_map.old_id = s.answer_id
  where s.challenge_version_id = source_version.id;

  return new_version_id;
end;
$$;

revoke all on function public.duplicate_challenge_version(uuid) from public, anon;
grant execute on function public.duplicate_challenge_version(uuid) to authenticated;
