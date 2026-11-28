alter table public.media_assets
  add column vimeo_privacy_hash text,
  add constraint media_assets_vimeo_id_format
    check (vimeo_video_id is null or vimeo_video_id ~ '^[0-9]{1,20}$'),
  add constraint media_assets_vimeo_hash_format
    check (vimeo_privacy_hash is null or (media_type = 'vimeo' and vimeo_privacy_hash ~ '^[A-Za-z0-9_-]{1,128}$'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'museum-media', 'museum-media', false, 26214400,
  array['image/jpeg', 'image/png', 'image/webp', 'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav', 'audio/webm']
)
on conflict (id) do update
set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy museum_media_admin_read on storage.objects for select to authenticated
using (bucket_id = 'museum-media' and (select private.is_admin()));
create policy museum_media_admin_insert on storage.objects for insert to authenticated
with check (bucket_id = 'museum-media' and (select private.is_admin()));
create policy museum_media_admin_update on storage.objects for update to authenticated
using (bucket_id = 'museum-media' and (select private.is_admin()))
with check (bucket_id = 'museum-media' and (select private.is_admin()));
create policy museum_media_admin_delete on storage.objects for delete to authenticated
using (bucket_id = 'museum-media' and (select private.is_admin()));

create function private.validate_media_asset_type()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  asset_id uuid;
  actual_type text;
  expected_type text := tg_argv[1];
begin
  asset_id := nullif(to_jsonb(new) ->> tg_argv[0], '')::uuid;
  if asset_id is null then return new; end if;
  select media_type into actual_type from public.media_assets where id = asset_id;
  if actual_type is null then raise exception 'Media asset was not found'; end if;
  if expected_type <> 'any' and actual_type <> expected_type then
    raise exception 'This content requires % media', expected_type;
  end if;
  return new;
end;
$$;

create trigger validate_location_image_media before insert or update of image_media_id on public.location_versions
for each row execute function private.validate_media_asset_type('image_media_id', 'image');
create trigger validate_quest_cover_media before insert or update of cover_media_id on public.quest_versions
for each row execute function private.validate_media_asset_type('cover_media_id', 'image');
create trigger validate_characteristic_image_media before insert or update of illustration_media_id on public.characteristics
for each row execute function private.validate_media_asset_type('illustration_media_id', 'image');
create trigger validate_profile_image_media before insert or update of illustration_media_id on public.profile_character_versions
for each row execute function private.validate_media_asset_type('illustration_media_id', 'image');
create trigger validate_badge_image_media before insert or update of image_media_id on public.badge_versions
for each row execute function private.validate_media_asset_type('image_media_id', 'image');
create trigger validate_challenge_media_type before insert or update of media_asset_id on public.challenge_version_media
for each row execute function private.validate_media_asset_type('media_asset_id', 'any');

create index qr_codes_active_target_idx
  on public.qr_codes (quest_version_id, target_type, is_active);

drop trigger guard_quest_qr_parent on public.qr_codes;
drop policy admin_manage_qr_codes on public.qr_codes;

create function private.guard_qr_code_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_version_id uuid;
begin
  target_version_id := case when tg_op = 'DELETE' then old.quest_version_id else new.quest_version_id end;
  if tg_op = 'INSERT' then
    if not private.is_draft_quest_version(target_version_id) then
      raise exception 'QR codes must be created while the quest version is a draft';
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if not private.is_draft_quest_version(target_version_id) then
      raise exception 'Published QR codes cannot be deleted; deactivate them instead';
    end if;
    return old;
  end if;
  if not private.is_draft_quest_version(old.quest_version_id) and (
    new.id is distinct from old.id
    or new.quest_version_id is distinct from old.quest_version_id
    or new.target_type is distinct from old.target_type
    or new.quest_version_location_id is distinct from old.quest_version_location_id
    or new.quest_version_challenge_id is distinct from old.quest_version_challenge_id
    or new.token_hash is distinct from old.token_hash
    or new.created_at is distinct from old.created_at
  ) then
    raise exception 'Published QR code targets and tokens are immutable';
  end if;
  return new;
end;
$$;

create trigger guard_quest_qr_parent before insert or update or delete on public.qr_codes
for each row execute function private.guard_qr_code_lifecycle();

create policy admin_read_qr_codes on public.qr_codes for select to authenticated
using ((select private.is_admin()));
create policy admin_insert_qr_codes on public.qr_codes for insert to authenticated
with check ((select private.is_admin()) and (select private.is_draft_quest_version(quest_version_id)));
create policy admin_update_qr_codes on public.qr_codes for update to authenticated
using ((select private.is_admin())) with check ((select private.is_admin()));
create policy admin_delete_qr_codes on public.qr_codes for delete to authenticated
using ((select private.is_admin()) and (select private.is_draft_quest_version(quest_version_id)));

create or replace function public.unlock_challenge_by_qr(_session_id uuid, _quest_version_challenge_id uuid)
returns boolean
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

  select quest_version_id into target_version_id
  from public.visitor_sessions
  where id = _session_id and expires_at > now() and completed_at is null
  for update;
  if target_version_id is null then
    raise exception 'Visitor session is unavailable' using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.quest_version_challenges qvc
    where qvc.id = _quest_version_challenge_id and qvc.quest_version_id = target_version_id
  ) then
    raise exception 'Challenge is not part of this quest' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.challenge_prerequisites p
    where p.quest_version_id = target_version_id
      and p.quest_version_challenge_id = _quest_version_challenge_id
      and not exists (
        select 1 from public.session_progress sp
        where sp.session_id = _session_id
          and sp.quest_version_challenge_id = p.prerequisite_challenge_id
          and sp.completed_at is not null
      )
  ) then
    raise exception 'Challenge prerequisites are not complete';
  end if;

  insert into public.session_progress (session_id, quest_version_id, quest_version_challenge_id)
  values (_session_id, target_version_id, _quest_version_challenge_id)
  on conflict (session_id, quest_version_challenge_id) do nothing;
  get diagnostics inserted_count = row_count;
  return inserted_count > 0;
end;
$$;

revoke all on function public.unlock_challenge_by_qr(uuid, uuid) from public, anon, authenticated;
grant execute on function public.unlock_challenge_by_qr(uuid, uuid) to service_role;
