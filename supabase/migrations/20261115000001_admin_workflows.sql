create or replace function public.publish_quest_version(_quest_version_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_quest_id uuid;
  target_status text;
begin
  if not private.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  select v.quest_id, v.status into target_quest_id, target_status
  from public.quest_versions v
  where v.id = _quest_version_id
  for update;

  if target_quest_id is null then
    raise exception 'Quest version not found' using errcode = 'P0002';
  end if;
  if target_status not in ('draft', 'published') then
    raise exception 'Only a draft or published version can be made current';
  end if;

  if target_status = 'draft' then
    update public.quest_versions
    set status = 'published', published_at = now()
    where id = _quest_version_id;
  end if;

  update public.quests
  set current_published_version_id = _quest_version_id,
      is_published = true,
      updated_at = now()
  where id = target_quest_id;

  return _quest_version_id;
end;
$$;

revoke all on function public.publish_quest_version(uuid) from public, anon;
grant execute on function public.publish_quest_version(uuid) to authenticated;

create or replace function public.duplicate_quest(
  _source_quest_id uuid,
  _new_quest_key text,
  _new_access_code text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  source_quest public.quests%rowtype;
  source_version public.quest_versions%rowtype;
  new_quest_id uuid;
  new_version_id uuid;
begin
  if not private.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  select * into source_quest from public.quests q where q.id = _source_quest_id;
  if source_quest.id is null then
    raise exception 'Quest not found' using errcode = 'P0002';
  end if;

  select * into source_version
  from public.quest_versions v
  where v.quest_id = _source_quest_id
  order by (v.id = source_quest.current_published_version_id) desc, v.version_number desc
  limit 1;
  if source_version.id is null then
    raise exception 'Quest has no version to duplicate' using errcode = 'P0002';
  end if;

  insert into public.quests (quest_key, created_by)
  values (_new_quest_key, auth.uid())
  returning id into new_quest_id;

  insert into public.quest_access_settings (quest_id, allow_qr, allow_manual)
  select new_quest_id, s.allow_qr, s.allow_manual
  from public.quest_access_settings s
  where s.quest_id = _source_quest_id;
  if not found then
    insert into public.quest_access_settings (quest_id) values (new_quest_id);
  end if;

  if _new_access_code is not null and btrim(_new_access_code) <> '' then
    insert into public.quest_access_codes (quest_id, access_code)
    values (new_quest_id, lower(btrim(_new_access_code)));
  end if;

  insert into public.quest_versions (
    quest_id, version_number, status, estimated_duration_minutes,
    cover_media_id, starts_at, ends_at, created_by
  ) values (
    new_quest_id, 1, 'draft', source_version.estimated_duration_minutes,
    source_version.cover_media_id, source_version.starts_at, source_version.ends_at, auth.uid()
  ) returning id into new_version_id;

  insert into public.quest_version_translations (
    quest_version_id, language_code, title, description, introduction, starting_instructions
  )
  select new_version_id, t.language_code, t.title, t.description, t.introduction, t.starting_instructions
  from public.quest_version_translations t
  where t.quest_version_id = source_version.id;

  create temporary table if not exists duplicate_qvl_map (
    old_id uuid primary key, new_id uuid not null
  ) on commit drop;
  create temporary table if not exists duplicate_qvc_map (
    old_id uuid primary key, new_id uuid not null
  ) on commit drop;
  create temporary table if not exists duplicate_qvb_map (
    old_id uuid primary key, new_id uuid not null
  ) on commit drop;
  create temporary table if not exists duplicate_group_map (
    old_id uuid primary key, new_id uuid not null
  ) on commit drop;
  truncate pg_temp.duplicate_qvl_map, pg_temp.duplicate_qvc_map,
    pg_temp.duplicate_qvb_map, pg_temp.duplicate_group_map;

  insert into public.quest_version_locations (quest_version_id, location_version_id, display_order)
  select new_version_id, qvl.location_version_id, qvl.display_order
  from public.quest_version_locations qvl
  where qvl.quest_version_id = source_version.id;
  insert into pg_temp.duplicate_qvl_map (old_id, new_id)
  select old.id, fresh.id
  from public.quest_version_locations old
  join public.quest_version_locations fresh
    on fresh.quest_version_id = new_version_id
   and fresh.location_version_id = old.location_version_id
  where old.quest_version_id = source_version.id;

  insert into public.quest_version_challenges (
    quest_version_id, challenge_version_id, quest_version_location_id,
    display_order, is_mandatory, starts_unlocked
  )
  select new_version_id, old.challenge_version_id, location_map.new_id,
    old.display_order, old.is_mandatory, old.starts_unlocked
  from public.quest_version_challenges old
  left join pg_temp.duplicate_qvl_map location_map
    on location_map.old_id = old.quest_version_location_id
  where old.quest_version_id = source_version.id;
  insert into pg_temp.duplicate_qvc_map (old_id, new_id)
  select old.id, fresh.id
  from public.quest_version_challenges old
  join public.quest_version_challenges fresh
    on fresh.quest_version_id = new_version_id
   and fresh.challenge_version_id = old.challenge_version_id
  where old.quest_version_id = source_version.id;

  insert into public.challenge_prerequisites (
    quest_version_id, quest_version_challenge_id, prerequisite_challenge_id
  )
  select new_version_id, qvc_map.new_id, prerequisite_map.new_id
  from public.challenge_prerequisites p
  join pg_temp.duplicate_qvc_map qvc_map on qvc_map.old_id = p.quest_version_challenge_id
  join pg_temp.duplicate_qvc_map prerequisite_map on prerequisite_map.old_id = p.prerequisite_challenge_id
  where p.quest_version_id = source_version.id;

  insert into public.quest_version_badges (quest_version_id, badge_version_id, is_active, display_order)
  select new_version_id, old.badge_version_id, old.is_active, old.display_order
  from public.quest_version_badges old
  where old.quest_version_id = source_version.id;
  insert into pg_temp.duplicate_qvb_map (old_id, new_id)
  select old.id, fresh.id
  from public.quest_version_badges old
  join public.quest_version_badges fresh
    on fresh.quest_version_id = new_version_id
   and fresh.badge_version_id = old.badge_version_id
  where old.quest_version_id = source_version.id;

  insert into public.badge_condition_groups (
    quest_version_id, quest_version_badge_id, match_mode, display_order
  )
  select new_version_id, qvb_map.new_id, old.match_mode, old.display_order
  from public.badge_condition_groups old
  join pg_temp.duplicate_qvb_map qvb_map on qvb_map.old_id = old.quest_version_badge_id
  where old.quest_version_id = source_version.id;
  insert into pg_temp.duplicate_group_map (old_id, new_id)
  select old.id, fresh.id
  from public.badge_condition_groups old
  join pg_temp.duplicate_qvb_map qvb_map on qvb_map.old_id = old.quest_version_badge_id
  join public.badge_condition_groups fresh
    on fresh.quest_version_id = new_version_id
   and fresh.quest_version_badge_id = qvb_map.new_id
   and fresh.display_order = old.display_order
  where old.quest_version_id = source_version.id;

  insert into public.badge_conditions (
    quest_version_id, condition_group_id, condition_type, target_count,
    quest_version_challenge_id, quest_version_location_id, characteristic_id, minimum_score
  )
  select new_version_id, group_map.new_id, old.condition_type, old.target_count,
    challenge_map.new_id, location_map.new_id, old.characteristic_id, old.minimum_score
  from public.badge_conditions old
  join pg_temp.duplicate_group_map group_map on group_map.old_id = old.condition_group_id
  left join pg_temp.duplicate_qvc_map challenge_map on challenge_map.old_id = old.quest_version_challenge_id
  left join pg_temp.duplicate_qvl_map location_map on location_map.old_id = old.quest_version_location_id
  where old.quest_version_id = source_version.id;

  insert into public.quest_version_profile_rules (
    quest_version_id, profile_character_version_id, display_priority, is_fallback
  )
  select new_version_id, old.profile_character_version_id, old.display_priority, old.is_fallback
  from public.quest_version_profile_rules old
  where old.quest_version_id = source_version.id;
  insert into public.quest_version_profile_characteristics (
    quest_version_id, profile_character_version_id, characteristic_id, weight, minimum_normalized_score
  )
  select new_version_id, old.profile_character_version_id, old.characteristic_id,
    old.weight, old.minimum_normalized_score
  from public.quest_version_profile_characteristics old
  where old.quest_version_id = source_version.id;

  return new_quest_id;
end;
$$;

revoke all on function public.duplicate_quest(uuid, text, text) from public, anon;
grant execute on function public.duplicate_quest(uuid, text, text) to authenticated;
