create or replace function private.guard_version_draft()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then
      raise exception 'Versions must be created as drafts';
    end if;
    return new;
  end if;
  if tg_op = 'DELETE'
     and tg_table_name = 'quest_versions'
     and not exists (select 1 from public.quests where id = (to_jsonb(old) ->> 'quest_id')::uuid) then
    return old;
  end if;
  if old.status <> 'draft' then
    raise exception 'Published or archived versions are immutable';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create or replace function private.guard_parent_version_draft()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  parent_id uuid;
  parent_status text;
begin
  if tg_op = 'DELETE' then
    parent_id := (to_jsonb(old) ->> tg_argv[1])::uuid;
  else
    parent_id := (to_jsonb(new) ->> tg_argv[1])::uuid;
  end if;
  execute format('select status from %s where id = $1', tg_argv[0]::regclass)
    into parent_status using parent_id;
  if tg_op = 'DELETE' and tg_argv[0] = 'public.quest_versions' and parent_status is null then
    return old;
  end if;
  if parent_status is distinct from 'draft' then
    raise exception 'Published or archived content cannot be changed';
  end if;
  if tg_op = 'UPDATE' then
    if (to_jsonb(old) ->> tg_argv[1])::uuid <> parent_id then
      execute format('select status from %s where id = $1', tg_argv[0]::regclass)
        into parent_status using (to_jsonb(old) ->> tg_argv[1])::uuid;
      if parent_status is distinct from 'draft' then
        raise exception 'Published or archived content cannot be moved';
      end if;
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create or replace function public.duplicate_quest_version(_quest_version_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  source_version public.quest_versions%rowtype;
  current_version_id uuid;
  temporary_quest_id uuid;
  new_version_id uuid;
  next_version integer;
begin
  if not private.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  select * into source_version
  from public.quest_versions
  where id = _quest_version_id;
  if source_version.id is null then
    raise exception 'Quest version not found' using errcode = 'P0002';
  end if;

  select current_published_version_id into current_version_id
  from public.quests where id = source_version.quest_id
  for update;
  if source_version.status <> 'published' or current_version_id is distinct from source_version.id then
    raise exception 'Only the current published quest version can be copied';
  end if;

  select coalesce(max(version_number), 0) + 1 into next_version
  from public.quest_versions where quest_id = source_version.quest_id;

  temporary_quest_id := public.duplicate_quest(
    source_version.quest_id,
    'version-copy-' || replace(gen_random_uuid()::text, '-', ''),
    null
  );
  select id into new_version_id
  from public.quest_versions where quest_id = temporary_quest_id;
  if new_version_id is null then
    raise exception 'Could not create quest version';
  end if;

  update public.quest_versions
  set quest_id = source_version.quest_id, version_number = next_version
  where id = new_version_id;
  delete from public.quests where id = temporary_quest_id;
  return new_version_id;
end;
$$;

revoke all on function public.duplicate_quest_version(uuid) from public, anon;
grant execute on function public.duplicate_quest_version(uuid) to authenticated;
