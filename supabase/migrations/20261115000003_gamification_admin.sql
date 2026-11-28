create or replace function public.duplicate_profile_character_version(_profile_character_version_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  source_version public.profile_character_versions%rowtype;
  next_version integer;
  new_version_id uuid;
begin
  if not private.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  select * into source_version
  from public.profile_character_versions
  where id = _profile_character_version_id;
  if source_version.id is null then
    raise exception 'Profile character version not found' using errcode = 'P0002';
  end if;

  select coalesce(max(version_number), 0) + 1 into next_version
  from public.profile_character_versions
  where profile_character_id = source_version.profile_character_id;

  insert into public.profile_character_versions (
    profile_character_id, version_number, status, illustration_media_id,
    display_priority, is_fallback, created_by
  ) values (
    source_version.profile_character_id, next_version, 'draft',
    source_version.illustration_media_id, source_version.display_priority,
    source_version.is_fallback, auth.uid()
  ) returning id into new_version_id;

  insert into public.profile_character_translations (profile_character_version_id, language_code, title, description)
  select new_version_id, language_code, title, description
  from public.profile_character_translations
  where profile_character_version_id = source_version.id;

  insert into public.profile_character_rules (
    profile_character_version_id, characteristic_id, weight, minimum_normalized_score
  )
  select new_version_id, characteristic_id, weight, minimum_normalized_score
  from public.profile_character_rules
  where profile_character_version_id = source_version.id;

  return new_version_id;
end;
$$;

create or replace function public.duplicate_badge_version(_badge_version_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  source_version public.badge_versions%rowtype;
  next_version integer;
  new_version_id uuid;
begin
  if not private.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  select * into source_version
  from public.badge_versions
  where id = _badge_version_id;
  if source_version.id is null then
    raise exception 'Badge version not found' using errcode = 'P0002';
  end if;

  select coalesce(max(version_number), 0) + 1 into next_version
  from public.badge_versions
  where badge_id = source_version.badge_id;

  insert into public.badge_versions (badge_id, version_number, status, image_media_id, created_by)
  values (source_version.badge_id, next_version, 'draft', source_version.image_media_id, auth.uid())
  returning id into new_version_id;

  insert into public.badge_translations (badge_version_id, language_code, name, description)
  select new_version_id, language_code, name, description
  from public.badge_translations
  where badge_version_id = source_version.id;

  return new_version_id;
end;
$$;

revoke all on function public.duplicate_profile_character_version(uuid) from public, anon;
grant execute on function public.duplicate_profile_character_version(uuid) to authenticated;
revoke all on function public.duplicate_badge_version(uuid) from public, anon;
grant execute on function public.duplicate_badge_version(uuid) to authenticated;
