-- Museum de Locht quest platform: normalized content, publication snapshots,
-- visitor-session ownership, and aggregate analytics.

create extension if not exists pgcrypto with schema extensions;

create type public.challenge_type as enum ('multiple_choice', 'dilemma', 'true_false');
create type public.badge_category as enum ('challenge', 'location', 'quest_completion', 'special');
create type public.qr_target_type as enum ('location', 'challenge');
create type public.badge_condition_type as enum (
  'challenge_count', 'location_count', 'all_required_challenges',
  'specific_challenge', 'specific_location', 'characteristic_minimum'
);

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create table public.admin_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.admin_roles (
  user_id uuid primary key references public.admin_profiles(user_id) on delete cascade,
  role text not null check (role in ('owner', 'editor', 'analyst')),
  created_at timestamptz not null default now()
);

create function private.current_admin_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select r.role
  from public.admin_roles r
  where r.user_id = (select auth.uid())
$$;

create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_roles r where r.user_id = (select auth.uid())
  )
$$;

create function private.has_admin_role(_role text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_roles r
    where r.user_id = (select auth.uid()) and r.role = _role
  )
$$;

grant execute on function private.current_admin_role() to authenticated;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.has_admin_role(text) to authenticated;

create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  media_type text not null check (media_type in ('image', 'audio', 'vimeo')),
  storage_bucket text,
  storage_path text,
  mime_type text,
  byte_size bigint check (byte_size is null or byte_size >= 0),
  vimeo_video_id text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (
    (media_type = 'vimeo' and vimeo_video_id is not null and storage_bucket is null and storage_path is null)
    or
    (media_type in ('image', 'audio') and vimeo_video_id is null and storage_bucket is not null and storage_path is not null)
  )
);

create table public.museum_locations (
  id uuid primary key default gen_random_uuid(),
  location_key text not null unique check (location_key ~ '^[a-z0-9][a-z0-9-]{1,63}$'),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.location_versions (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.museum_locations(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  image_media_id uuid references public.media_assets(id) on delete restrict,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  unique (location_id, version_number),
  unique (location_id, id),
  unique (id, status),
  check ((status = 'published' and published_at is not null) or status <> 'published')
);

create table public.location_version_translations (
  location_version_id uuid not null references public.location_versions(id) on delete cascade,
  language_code text not null check (language_code ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  name text not null check (char_length(btrim(name)) between 1 and 160),
  description text not null default '',
  historical_background text not null default '',
  primary key (location_version_id, language_code)
);

create table public.quests (
  id uuid primary key default gen_random_uuid(),
  quest_key text not null unique check (quest_key ~ '^[a-z0-9][a-z0-9-]{1,63}$'),
  is_published boolean not null default false,
  current_published_version_id uuid,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not is_published or current_published_version_id is not null)
);

create table public.quest_access_settings (
  quest_id uuid primary key references public.quests(id) on delete cascade,
  allow_qr boolean not null default true,
  allow_manual boolean not null default true,
  updated_at timestamptz not null default now(),
  check (allow_qr or allow_manual)
);

create table public.quest_access_codes (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests(id) on delete cascade,
  access_code text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (quest_id, id),
  check (access_code = lower(btrim(access_code))),
  check (access_code ~ '^[a-z0-9][a-z0-9-]{2,31}$')
);

create table public.quest_versions (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  estimated_duration_minutes integer check (estimated_duration_minutes is null or estimated_duration_minutes between 1 and 1440),
  cover_media_id uuid references public.media_assets(id) on delete restrict,
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  unique (quest_id, version_number),
  unique (quest_id, id),
  unique (id, status),
  check (ends_at is null or starts_at is null or ends_at > starts_at),
  check ((status = 'published' and published_at is not null) or status <> 'published')
);

alter table public.quests
  add constraint quests_current_published_version_fk
  foreign key (id, current_published_version_id)
  references public.quest_versions(quest_id, id)
  on delete set null (current_published_version_id);

create function private.guard_quest_published_pointer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  version_status text;
begin
  if new.current_published_version_id is not null then
    select v.status into version_status
    from public.quest_versions v
    where v.id = new.current_published_version_id and v.quest_id = new.id;
    if version_status is distinct from 'published' then
      raise exception 'The current quest version must be published';
    end if;
  end if;
  return new;
end;
$$;

create trigger guard_quest_published_pointer
before insert or update of is_published, current_published_version_id on public.quests
for each row execute function private.guard_quest_published_pointer();

create table public.quest_version_translations (
  quest_version_id uuid not null references public.quest_versions(id) on delete cascade,
  language_code text not null check (language_code ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null default '',
  introduction text not null default '',
  starting_instructions text not null default '',
  primary key (quest_version_id, language_code)
);

create table public.quest_version_locations (
  id uuid primary key default gen_random_uuid(),
  quest_version_id uuid not null references public.quest_versions(id) on delete cascade,
  location_version_id uuid not null references public.location_versions(id) on delete restrict,
  display_order integer not null default 0 check (display_order >= 0),
  unique (quest_version_id, location_version_id),
  unique (quest_version_id, id),
  unique (id, quest_version_id)
);

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  challenge_key text not null unique check (challenge_key ~ '^[a-z0-9][a-z0-9-]{1,63}$'),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.challenge_versions (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  challenge_type public.challenge_type not null,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  unique (challenge_id, version_number),
  unique (challenge_id, id),
  unique (id, status),
  check ((status = 'published' and published_at is not null) or status <> 'published')
);

create table public.challenge_translations (
  challenge_version_id uuid not null references public.challenge_versions(id) on delete cascade,
  language_code text not null check (language_code ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  question text not null check (char_length(btrim(question)) between 1 and 4000),
  introduction text not null default '',
  historical_explanation text not null default '',
  primary key (challenge_version_id, language_code)
);

create table public.challenge_version_media (
  id uuid primary key default gen_random_uuid(),
  challenge_version_id uuid not null references public.challenge_versions(id) on delete cascade,
  media_asset_id uuid not null references public.media_assets(id) on delete restrict,
  display_order integer not null default 0 check (display_order >= 0),
  media_role text not null default 'supporting' check (media_role in ('prompt', 'supporting', 'explanation')),
  unique (challenge_version_id, media_asset_id),
  unique (challenge_version_id, id)
);

create table public.challenge_answers (
  id uuid primary key default gen_random_uuid(),
  challenge_version_id uuid not null references public.challenge_versions(id) on delete cascade,
  answer_key text not null check (answer_key ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  display_order integer not null default 0 check (display_order >= 0),
  is_correct boolean,
  points integer not null default 0 check (points >= 0),
  unique (challenge_version_id, answer_key),
  unique (challenge_version_id, id),
  unique (id, challenge_version_id)
);

create table public.answer_translations (
  answer_id uuid not null references public.challenge_answers(id) on delete cascade,
  challenge_version_id uuid not null,
  language_code text not null check (language_code ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  label text not null check (char_length(btrim(label)) between 1 and 1000),
  feedback text not null default '',
  primary key (answer_id, language_code),
  foreign key (challenge_version_id, answer_id)
    references public.challenge_answers(challenge_version_id, id) on delete cascade
);

create table public.quest_version_challenges (
  id uuid primary key default gen_random_uuid(),
  quest_version_id uuid not null references public.quest_versions(id) on delete cascade,
  challenge_version_id uuid not null references public.challenge_versions(id) on delete restrict,
  quest_version_location_id uuid,
  display_order integer not null default 0 check (display_order >= 0),
  is_mandatory boolean not null default true,
  starts_unlocked boolean not null default true,
  unique (quest_version_id, challenge_version_id),
  unique (quest_version_id, id),
  unique (id, quest_version_id),
  unique (id, challenge_version_id),
  foreign key (quest_version_id, quest_version_location_id)
    references public.quest_version_locations(quest_version_id, id) on delete set null (quest_version_location_id),
  foreign key (challenge_version_id) references public.challenge_versions(id) on delete restrict
);

create table public.challenge_prerequisites (
  quest_version_id uuid not null,
  quest_version_challenge_id uuid not null,
  prerequisite_challenge_id uuid not null,
  primary key (quest_version_challenge_id, prerequisite_challenge_id),
  foreign key (quest_version_id, quest_version_challenge_id)
    references public.quest_version_challenges(quest_version_id, id) on delete cascade,
  foreign key (quest_version_id, prerequisite_challenge_id)
    references public.quest_version_challenges(quest_version_id, id) on delete cascade,
  check (quest_version_challenge_id <> prerequisite_challenge_id)
);

create table public.characteristics (
  id uuid primary key default gen_random_uuid(),
  characteristic_key text not null unique check (characteristic_key ~ '^[a-z0-9][a-z0-9-]{1,63}$'),
  illustration_media_id uuid references public.media_assets(id) on delete restrict,
  is_active boolean not null default true,
  display_order integer not null default 0 check (display_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.characteristic_translations (
  characteristic_id uuid not null references public.characteristics(id) on delete cascade,
  language_code text not null check (language_code ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  description text not null default '',
  primary key (characteristic_id, language_code)
);

create table public.answer_characteristic_scores (
  challenge_version_id uuid not null,
  answer_id uuid not null references public.challenge_answers(id) on delete cascade,
  characteristic_id uuid not null references public.characteristics(id) on delete restrict,
  score smallint not null check (score between 0 and 3),
  primary key (answer_id, characteristic_id),
  foreign key (challenge_version_id, answer_id)
    references public.challenge_answers(challenge_version_id, id) on delete cascade
);

create table public.challenge_version_characteristics (
  challenge_version_id uuid not null references public.challenge_versions(id) on delete cascade,
  characteristic_id uuid not null references public.characteristics(id) on delete restrict,
  primary key (challenge_version_id, characteristic_id)
);

alter table public.answer_characteristic_scores
  add constraint answer_scores_characteristic_enabled_fk
  foreign key (challenge_version_id, characteristic_id)
  references public.challenge_version_characteristics(challenge_version_id, characteristic_id)
  on delete cascade;

create table public.profile_characters (
  id uuid primary key default gen_random_uuid(),
  character_key text not null unique check (character_key ~ '^[a-z0-9][a-z0-9-]{1,63}$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profile_character_versions (
  id uuid primary key default gen_random_uuid(),
  profile_character_id uuid not null references public.profile_characters(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  illustration_media_id uuid references public.media_assets(id) on delete set null,
  display_priority integer not null default 0,
  is_fallback boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  unique (profile_character_id, version_number),
  unique (profile_character_id, id),
  unique (id, status),
  check ((status = 'published' and published_at is not null) or status <> 'published')
);

create table public.profile_character_translations (
  profile_character_version_id uuid not null references public.profile_character_versions(id) on delete cascade,
  language_code text not null check (language_code ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null default '',
  primary key (profile_character_version_id, language_code)
);

create table public.profile_character_rules (
  profile_character_version_id uuid not null references public.profile_character_versions(id) on delete cascade,
  characteristic_id uuid not null references public.characteristics(id) on delete restrict,
  weight numeric(6,3) not null default 0 check (weight between -10 and 10),
  minimum_normalized_score numeric(5,4) check (minimum_normalized_score between 0 and 1),
  primary key (profile_character_version_id, characteristic_id)
);

create table public.badges (
  id uuid primary key default gen_random_uuid(),
  badge_key text not null unique check (badge_key ~ '^[a-z0-9][a-z0-9-]{1,63}$'),
  category public.badge_category not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.badge_versions (
  id uuid primary key default gen_random_uuid(),
  badge_id uuid not null references public.badges(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  image_media_id uuid references public.media_assets(id) on delete restrict,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  unique (badge_id, version_number),
  unique (badge_id, id),
  unique (id, status),
  check ((status = 'published' and published_at is not null) or status <> 'published')
);

create table public.badge_translations (
  badge_version_id uuid not null references public.badge_versions(id) on delete cascade,
  language_code text not null check (language_code ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text not null default '',
  primary key (badge_version_id, language_code)
);

create table public.quest_version_badges (
  id uuid primary key default gen_random_uuid(),
  quest_version_id uuid not null references public.quest_versions(id) on delete cascade,
  badge_version_id uuid not null references public.badge_versions(id) on delete restrict,
  is_active boolean not null default true,
  display_order integer not null default 0 check (display_order >= 0),
  unique (quest_version_id, badge_version_id),
  unique (quest_version_id, id),
  unique (id, quest_version_id)
);

create table public.badge_condition_groups (
  id uuid primary key default gen_random_uuid(),
  quest_version_id uuid not null,
  quest_version_badge_id uuid not null,
  match_mode text not null default 'all' check (match_mode in ('all', 'any')),
  display_order integer not null default 0 check (display_order >= 0),
  unique (quest_version_badge_id, display_order),
  unique (quest_version_id, id),
  foreign key (quest_version_id, quest_version_badge_id)
    references public.quest_version_badges(quest_version_id, id) on delete cascade
);

create table public.badge_conditions (
  id uuid primary key default gen_random_uuid(),
  quest_version_id uuid not null,
  condition_group_id uuid not null,
  condition_type public.badge_condition_type not null,
  target_count integer,
  quest_version_challenge_id uuid,
  quest_version_location_id uuid,
  characteristic_id uuid references public.characteristics(id) on delete restrict,
  minimum_score numeric(7,3),
  foreign key (quest_version_id, condition_group_id)
    references public.badge_condition_groups(quest_version_id, id) on delete cascade,
  foreign key (quest_version_id, quest_version_challenge_id)
    references public.quest_version_challenges(quest_version_id, id) on delete cascade,
  foreign key (quest_version_id, quest_version_location_id)
    references public.quest_version_locations(quest_version_id, id) on delete cascade,
  check (
    (condition_type in ('challenge_count', 'location_count') and target_count > 0)
    or (condition_type not in ('challenge_count', 'location_count') and target_count is null)
  ),
  check ((condition_type = 'specific_challenge') = (quest_version_challenge_id is not null)),
  check ((condition_type = 'specific_location') = (quest_version_location_id is not null)),
  check (
    (condition_type = 'characteristic_minimum' and characteristic_id is not null and minimum_score is not null)
    or (condition_type <> 'characteristic_minimum' and characteristic_id is null and minimum_score is null)
  )
);

create table public.quest_version_profile_rules (
  quest_version_id uuid not null references public.quest_versions(id) on delete cascade,
  profile_character_version_id uuid not null references public.profile_character_versions(id) on delete restrict,
  display_priority integer not null default 0,
  is_fallback boolean not null default false,
  primary key (quest_version_id, profile_character_version_id)
);

create table public.quest_version_profile_characteristics (
  quest_version_id uuid not null,
  profile_character_version_id uuid not null,
  characteristic_id uuid not null references public.characteristics(id) on delete restrict,
  weight numeric(6,3) not null default 0 check (weight between -10 and 10),
  minimum_normalized_score numeric(5,4) check (minimum_normalized_score between 0 and 1),
  primary key (quest_version_id, profile_character_version_id, characteristic_id),
  foreign key (quest_version_id, profile_character_version_id)
    references public.quest_version_profile_rules(quest_version_id, profile_character_version_id) on delete cascade
);

create table public.qr_codes (
  id uuid primary key default gen_random_uuid(),
  quest_version_id uuid not null references public.quest_versions(id) on delete cascade,
  target_type public.qr_target_type not null,
  quest_version_location_id uuid,
  quest_version_challenge_id uuid,
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (quest_version_id, quest_version_location_id)
    references public.quest_version_locations(quest_version_id, id) on delete cascade,
  foreign key (quest_version_id, quest_version_challenge_id)
    references public.quest_version_challenges(quest_version_id, id) on delete cascade,
  check (
    (target_type = 'location' and quest_version_location_id is not null and quest_version_challenge_id is null)
    or (target_type = 'challenge' and quest_version_challenge_id is not null and quest_version_location_id is null)
  )
);

create table public.visitor_sessions (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null unique references auth.users(id) on delete cascade,
  quest_version_id uuid not null references public.quest_versions(id) on delete restrict,
  family_name text check (family_name is null or char_length(btrim(family_name)) <= 80),
  is_preview boolean not null default false,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  completed_at timestamptz,
  unique (id, quest_version_id),
  check (expires_at > started_at),
  check (completed_at is null or completed_at >= started_at)
);

create table public.session_progress (
  session_id uuid not null,
  quest_version_id uuid not null,
  quest_version_challenge_id uuid not null,
  unlocked_at timestamptz not null default now(),
  completed_at timestamptz,
  primary key (session_id, quest_version_challenge_id),
  foreign key (session_id, quest_version_id)
    references public.visitor_sessions(id, quest_version_id) on delete cascade,
  foreign key (quest_version_id, quest_version_challenge_id)
    references public.quest_version_challenges(quest_version_id, id) on delete cascade,
  check (completed_at is null or completed_at >= unlocked_at)
);

create table public.session_location_discoveries (
  session_id uuid not null,
  quest_version_id uuid not null,
  quest_version_location_id uuid not null,
  discovered_at timestamptz not null default now(),
  primary key (session_id, quest_version_location_id),
  foreign key (session_id, quest_version_id)
    references public.visitor_sessions(id, quest_version_id) on delete cascade,
  foreign key (quest_version_id, quest_version_location_id)
    references public.quest_version_locations(quest_version_id, id) on delete cascade
);

create table public.challenge_responses (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  quest_version_id uuid not null,
  quest_version_challenge_id uuid not null,
  challenge_version_id uuid not null,
  answer_id uuid not null,
  answered_at timestamptz not null default now(),
  unique (session_id, quest_version_challenge_id),
  unique (id, session_id),
  foreign key (session_id, quest_version_id)
    references public.visitor_sessions(id, quest_version_id) on delete cascade,
  foreign key (quest_version_id, quest_version_challenge_id)
    references public.quest_version_challenges(quest_version_id, id) on delete cascade,
  foreign key (quest_version_challenge_id, challenge_version_id)
    references public.quest_version_challenges(id, challenge_version_id) on delete cascade,
  foreign key (challenge_version_id, answer_id)
    references public.challenge_answers(challenge_version_id, id) on delete restrict
);

create table public.answer_characteristic_session_scores (
  response_id uuid not null,
  session_id uuid not null,
  characteristic_id uuid not null references public.characteristics(id) on delete restrict,
  score smallint not null check (score between 0 and 3),
  max_possible_score smallint not null check (max_possible_score between 0 and 3),
  primary key (response_id, characteristic_id),
  foreign key (response_id, session_id)
    references public.challenge_responses(id, session_id) on delete cascade,
  check (score <= max_possible_score)
);

create table public.session_characteristic_scores (
  session_id uuid not null references public.visitor_sessions(id) on delete cascade,
  characteristic_id uuid not null references public.characteristics(id) on delete restrict,
  total_score integer not null default 0 check (total_score >= 0),
  max_possible_score integer not null default 0 check (max_possible_score >= total_score),
  primary key (session_id, characteristic_id)
);

create table public.quest_version_profiles (
  session_id uuid primary key references public.visitor_sessions(id) on delete cascade,
  quest_version_id uuid not null,
  profile_character_version_id uuid not null references public.profile_character_versions(id) on delete restrict,
  calculated_at timestamptz not null default now(),
  foreign key (session_id, quest_version_id)
    references public.visitor_sessions(id, quest_version_id) on delete cascade,
  foreign key (quest_version_id, profile_character_version_id)
    references public.quest_version_profile_rules(quest_version_id, profile_character_version_id) on delete restrict
);

create table public.earned_badges (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.visitor_sessions(id) on delete cascade,
  quest_version_id uuid not null,
  quest_version_badge_id uuid not null references public.quest_version_badges(id) on delete restrict,
  awarded_at timestamptz not null default now(),
  unique (session_id, quest_version_badge_id),
  foreign key (session_id, quest_version_id)
    references public.visitor_sessions(id, quest_version_id) on delete cascade,
  foreign key (quest_version_id, quest_version_badge_id)
    references public.quest_version_badges(quest_version_id, id) on delete restrict
);

create table public.email_delivery_logs (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.visitor_sessions(id) on delete cascade,
  delivery_status text not null check (delivery_status in ('queued', 'sent', 'failed')),
  provider_message_id text,
  error_category text,
  attempted_at timestamptz not null default now(),
  completed_at timestamptz,
  check (completed_at is null or completed_at >= attempted_at)
);

create table public.daily_quest_statistics (
  statistic_date date not null,
  quest_version_id uuid not null references public.quest_versions(id) on delete restrict,
  starts integer not null default 0 check (starts >= 0),
  completions integer not null default 0 check (completions >= 0),
  primary key (statistic_date, quest_version_id),
  check (completions <= starts)
);

create table public.daily_challenge_statistics (
  statistic_date date not null,
  quest_version_challenge_id uuid not null references public.quest_version_challenges(id) on delete restrict,
  responses integer not null default 0 check (responses >= 0),
  primary key (statistic_date, quest_version_challenge_id)
);

create table public.daily_answer_statistics (
  statistic_date date not null,
  quest_version_id uuid not null,
  quest_version_challenge_id uuid not null,
  challenge_version_id uuid not null,
  answer_id uuid not null references public.challenge_answers(id) on delete restrict,
  response_count integer not null default 0 check (response_count >= 0),
  primary key (statistic_date, quest_version_challenge_id, answer_id),
  foreign key (quest_version_id, quest_version_challenge_id)
    references public.quest_version_challenges(quest_version_id, id) on delete restrict,
  foreign key (quest_version_challenge_id, challenge_version_id)
    references public.quest_version_challenges(id, challenge_version_id) on delete restrict,
  foreign key (challenge_version_id, answer_id)
    references public.challenge_answers(challenge_version_id, id) on delete restrict
);

create table public.daily_badge_statistics (
  statistic_date date not null,
  quest_version_badge_id uuid not null references public.quest_version_badges(id) on delete restrict,
  awards integer not null default 0 check (awards >= 0),
  primary key (statistic_date, quest_version_badge_id)
);

create function private.is_draft_quest_version(_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.quest_versions v where v.id = _id and v.status = 'draft') $$;

create function private.is_draft_location_version(_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.location_versions v where v.id = _id and v.status = 'draft') $$;

create function private.is_draft_challenge_version(_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.challenge_versions v where v.id = _id and v.status = 'draft') $$;

create function private.is_draft_profile_character_version(_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profile_character_versions v where v.id = _id and v.status = 'draft') $$;

create function private.is_draft_badge_version(_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.badge_versions v where v.id = _id and v.status = 'draft') $$;

grant execute on function private.is_draft_quest_version(uuid) to authenticated;
grant execute on function private.is_draft_location_version(uuid) to authenticated;
grant execute on function private.is_draft_challenge_version(uuid) to authenticated;
grant execute on function private.is_draft_profile_character_version(uuid) to authenticated;
grant execute on function private.is_draft_badge_version(uuid) to authenticated;

create index quest_versions_published_idx on public.quest_versions (quest_id, published_at desc) where status = 'published';
create index quest_access_codes_quest_idx on public.quest_access_codes (quest_id) where is_active;
create index quest_version_locations_order_idx on public.quest_version_locations (quest_version_id, display_order);
create index quest_version_challenges_order_idx on public.quest_version_challenges (quest_version_id, display_order);
create index challenge_prerequisites_prerequisite_idx on public.challenge_prerequisites (prerequisite_challenge_id);
create index visitor_sessions_expiry_idx on public.visitor_sessions (expires_at);
create index visitor_sessions_version_started_idx on public.visitor_sessions (quest_version_id, started_at);
create index challenge_responses_session_idx on public.challenge_responses (session_id, answered_at);
create index earned_badges_session_idx on public.earned_badges (session_id, awarded_at);
create index email_delivery_logs_session_idx on public.email_delivery_logs (session_id, attempted_at);

create function private.guard_version_draft()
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
  if old.status <> 'draft' then
    raise exception 'Published or archived versions are immutable';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create function private.guard_parent_version_draft()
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

create function private.validate_location_version_publish()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.status = 'published' and old.status <> 'published'
     and not exists (
       select 1 from public.location_version_translations t
       where t.location_version_id = new.id and t.language_code = 'nl'
     ) then
    raise exception 'Location version requires Dutch content before publication';
  end if;
  return new;
end;
$$;

create function private.validate_challenge_version_publish()
returns trigger language plpgsql set search_path = ''
as $$
declare
  answer_total integer;
  correct_total integer;
begin
  if new.status = 'published' and old.status <> 'published' then
    if not exists (
      select 1 from public.challenge_translations t
      where t.challenge_version_id = new.id and t.language_code = 'nl'
    ) then
      raise exception 'Challenge version requires Dutch content before publication';
    end if;
    select count(*)::integer,
      count(*) filter (where a.is_correct is true)::integer
      into answer_total, correct_total
    from public.challenge_answers a where a.challenge_version_id = new.id;
    if answer_total < 2 then
      raise exception 'Challenge version requires at least two answer options';
    end if;
    if new.challenge_type = 'true_false' and (answer_total <> 2 or correct_total <> 1) then
      raise exception 'True/false challenge requires two options and exactly one correct answer';
    end if;
    if new.challenge_type = 'multiple_choice' and correct_total <> 1 then
      raise exception 'Multiple-choice challenge requires exactly one correct answer';
    end if;
    if exists (
      select 1 from public.challenge_answers a
      where a.challenge_version_id = new.id
        and not exists (
          select 1 from public.answer_translations t
          where t.answer_id = a.id and t.language_code = 'nl'
        )
    ) then
      raise exception 'Every challenge answer requires Dutch text before publication';
    end if;
  end if;
  return new;
end;
$$;

create function private.validate_profile_version_publish()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.status = 'published' and old.status <> 'published'
     and not exists (
       select 1 from public.profile_character_translations t
       where t.profile_character_version_id = new.id and t.language_code = 'nl'
     ) then
    raise exception 'Profile character version requires Dutch content before publication';
  end if;
  return new;
end;
$$;

create function private.validate_badge_version_publish()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.status = 'published' and old.status <> 'published'
     and not exists (
       select 1 from public.badge_translations t
       where t.badge_version_id = new.id and t.language_code = 'nl'
     ) then
    raise exception 'Badge version requires Dutch content before publication';
  end if;
  return new;
end;
$$;

create function private.validate_quest_version_publish()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.status = 'published' and old.status <> 'published' then
    if not exists (
      select 1 from public.quest_version_translations t
      where t.quest_version_id = new.id and t.language_code = 'nl'
    ) then
      raise exception 'Quest version requires Dutch content before publication';
    end if;
    if exists (
      select 1 from public.quest_version_locations qvl
      join public.location_versions lv on lv.id = qvl.location_version_id
      where qvl.quest_version_id = new.id and lv.status <> 'published'
    ) or exists (
      select 1 from public.quest_version_challenges qvc
      join public.challenge_versions cv on cv.id = qvc.challenge_version_id
      where qvc.quest_version_id = new.id and cv.status <> 'published'
    ) or exists (
      select 1 from public.quest_version_badges qvb
      join public.badge_versions bv on bv.id = qvb.badge_version_id
      where qvb.quest_version_id = new.id and bv.status <> 'published'
    ) or exists (
      select 1 from public.quest_version_profile_rules qvpr
      join public.profile_character_versions pcv on pcv.id = qvpr.profile_character_version_id
      where qvpr.quest_version_id = new.id and pcv.status <> 'published'
    ) then
      raise exception 'Quest version can only reference published content versions';
    end if;
    if (select count(*) from public.quest_version_profile_rules r
        where r.quest_version_id = new.id and r.is_fallback) <> 1 then
      raise exception 'Quest version requires exactly one fallback profile character';
    end if;
  end if;
  return new;
end;
$$;

create function private.guard_published_media_asset()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.quest_versions v
    where v.status = 'published' and v.cover_media_id = old.id
  ) or exists (
    select 1 from public.location_versions v
    where v.status = 'published' and v.image_media_id = old.id
  ) or exists (
    select 1 from public.challenge_version_media m
    join public.challenge_versions v on v.id = m.challenge_version_id
    where v.status = 'published' and m.media_asset_id = old.id
  ) or exists (
    select 1 from public.profile_character_versions v
    where v.status = 'published' and v.illustration_media_id = old.id
  ) or exists (
    select 1 from public.badge_versions v
    where v.status = 'published' and v.image_media_id = old.id
  ) then
    raise exception 'Media used by published content is immutable';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger guard_quest_version_immutable before insert or update or delete on public.quest_versions
for each row execute function private.guard_version_draft();
create trigger guard_location_version_immutable before insert or update or delete on public.location_versions
for each row execute function private.guard_version_draft();
create trigger guard_challenge_version_immutable before insert or update or delete on public.challenge_versions
for each row execute function private.guard_version_draft();
create trigger guard_profile_version_immutable before insert or update or delete on public.profile_character_versions
for each row execute function private.guard_version_draft();
create trigger guard_badge_version_immutable before insert or update or delete on public.badge_versions
for each row execute function private.guard_version_draft();
create trigger validate_location_version_publish before update of status on public.location_versions
for each row execute function private.validate_location_version_publish();
create trigger validate_challenge_version_publish before update of status on public.challenge_versions
for each row execute function private.validate_challenge_version_publish();
create trigger validate_profile_version_publish before update of status on public.profile_character_versions
for each row execute function private.validate_profile_version_publish();
create trigger validate_badge_version_publish before update of status on public.badge_versions
for each row execute function private.validate_badge_version_publish();
create trigger validate_quest_version_publish before update of status on public.quest_versions
for each row execute function private.validate_quest_version_publish();
create trigger guard_published_media_asset before update or delete on public.media_assets
for each row execute function private.guard_published_media_asset();

create trigger guard_quest_translation_parent before insert or update or delete on public.quest_version_translations
for each row execute function private.guard_parent_version_draft('public.quest_versions', 'quest_version_id');
create trigger guard_quest_location_parent before insert or update or delete on public.quest_version_locations
for each row execute function private.guard_parent_version_draft('public.quest_versions', 'quest_version_id');
create trigger guard_quest_challenge_parent before insert or update or delete on public.quest_version_challenges
for each row execute function private.guard_parent_version_draft('public.quest_versions', 'quest_version_id');
create trigger guard_quest_prerequisite_parent before insert or update or delete on public.challenge_prerequisites
for each row execute function private.guard_parent_version_draft('public.quest_versions', 'quest_version_id');
create trigger guard_quest_badge_parent before insert or update or delete on public.quest_version_badges
for each row execute function private.guard_parent_version_draft('public.quest_versions', 'quest_version_id');
create trigger guard_quest_badge_group_parent before insert or update or delete on public.badge_condition_groups
for each row execute function private.guard_parent_version_draft('public.quest_versions', 'quest_version_id');
create trigger guard_quest_badge_condition_parent before insert or update or delete on public.badge_conditions
for each row execute function private.guard_parent_version_draft('public.quest_versions', 'quest_version_id');
create trigger guard_quest_profile_rule_parent before insert or update or delete on public.quest_version_profile_rules
for each row execute function private.guard_parent_version_draft('public.quest_versions', 'quest_version_id');
create trigger guard_quest_profile_trait_parent before insert or update or delete on public.quest_version_profile_characteristics
for each row execute function private.guard_parent_version_draft('public.quest_versions', 'quest_version_id');
create trigger guard_quest_qr_parent before insert or update or delete on public.qr_codes
for each row execute function private.guard_parent_version_draft('public.quest_versions', 'quest_version_id');
create trigger guard_location_translation_parent before insert or update or delete on public.location_version_translations
for each row execute function private.guard_parent_version_draft('public.location_versions', 'location_version_id');
create trigger guard_challenge_translation_parent before insert or update or delete on public.challenge_translations
for each row execute function private.guard_parent_version_draft('public.challenge_versions', 'challenge_version_id');
create trigger guard_challenge_media_parent before insert or update or delete on public.challenge_version_media
for each row execute function private.guard_parent_version_draft('public.challenge_versions', 'challenge_version_id');
create trigger guard_challenge_answer_parent before insert or update or delete on public.challenge_answers
for each row execute function private.guard_parent_version_draft('public.challenge_versions', 'challenge_version_id');
create trigger guard_challenge_characteristic_parent before insert or update or delete on public.challenge_version_characteristics
for each row execute function private.guard_parent_version_draft('public.challenge_versions', 'challenge_version_id');
create trigger guard_answer_score_parent before insert or update or delete on public.answer_characteristic_scores
for each row execute function private.guard_parent_version_draft('public.challenge_versions', 'challenge_version_id');
create trigger guard_answer_translation_parent before insert or update or delete on public.answer_translations
for each row execute function private.guard_parent_version_draft('public.challenge_versions', 'challenge_version_id');
create trigger guard_profile_translation_parent before insert or update or delete on public.profile_character_translations
for each row execute function private.guard_parent_version_draft('public.profile_character_versions', 'profile_character_version_id');
create trigger guard_profile_rule_parent before insert or update or delete on public.profile_character_rules
for each row execute function private.guard_parent_version_draft('public.profile_character_versions', 'profile_character_version_id');
create trigger guard_badge_translation_parent before insert or update or delete on public.badge_translations
for each row execute function private.guard_parent_version_draft('public.badge_versions', 'badge_version_id');

create function private.touch_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at := now(); return new; end $$;

create trigger touch_admin_profiles before update on public.admin_profiles for each row execute function private.touch_updated_at();
create trigger touch_locations before update on public.museum_locations for each row execute function private.touch_updated_at();
create trigger touch_quests before update on public.quests for each row execute function private.touch_updated_at();
create trigger touch_access_settings before update on public.quest_access_settings for each row execute function private.touch_updated_at();
create trigger touch_challenges before update on public.challenges for each row execute function private.touch_updated_at();
create trigger touch_characteristics before update on public.characteristics for each row execute function private.touch_updated_at();
create trigger touch_profile_characters before update on public.profile_characters for each row execute function private.touch_updated_at();
create trigger touch_badges before update on public.badges for each row execute function private.touch_updated_at();

alter table public.admin_profiles enable row level security;
alter table public.admin_roles enable row level security;
alter table public.media_assets enable row level security;
alter table public.museum_locations enable row level security;
alter table public.location_versions enable row level security;
alter table public.location_version_translations enable row level security;
alter table public.quests enable row level security;
alter table public.quest_access_settings enable row level security;
alter table public.quest_access_codes enable row level security;
alter table public.quest_versions enable row level security;
alter table public.quest_version_translations enable row level security;
alter table public.quest_version_locations enable row level security;
alter table public.challenges enable row level security;
alter table public.challenge_versions enable row level security;
alter table public.challenge_translations enable row level security;
alter table public.challenge_version_media enable row level security;
alter table public.challenge_answers enable row level security;
alter table public.answer_translations enable row level security;
alter table public.quest_version_challenges enable row level security;
alter table public.challenge_prerequisites enable row level security;
alter table public.characteristics enable row level security;
alter table public.characteristic_translations enable row level security;
alter table public.answer_characteristic_scores enable row level security;
alter table public.challenge_version_characteristics enable row level security;
alter table public.profile_characters enable row level security;
alter table public.profile_character_versions enable row level security;
alter table public.profile_character_translations enable row level security;
alter table public.profile_character_rules enable row level security;
alter table public.badges enable row level security;
alter table public.badge_versions enable row level security;
alter table public.badge_translations enable row level security;
alter table public.quest_version_badges enable row level security;
alter table public.badge_condition_groups enable row level security;
alter table public.badge_conditions enable row level security;
alter table public.quest_version_profile_rules enable row level security;
alter table public.quest_version_profile_characteristics enable row level security;
alter table public.qr_codes enable row level security;
alter table public.visitor_sessions enable row level security;
alter table public.session_progress enable row level security;
alter table public.session_location_discoveries enable row level security;
alter table public.challenge_responses enable row level security;
alter table public.answer_characteristic_session_scores enable row level security;
alter table public.session_characteristic_scores enable row level security;
alter table public.quest_version_profiles enable row level security;
alter table public.earned_badges enable row level security;
alter table public.email_delivery_logs enable row level security;
alter table public.daily_quest_statistics enable row level security;
alter table public.daily_challenge_statistics enable row level security;
alter table public.daily_answer_statistics enable row level security;
alter table public.daily_badge_statistics enable row level security;

create policy admin_profile_read on public.admin_profiles for select to authenticated
using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy admin_profile_manage on public.admin_profiles for all to authenticated
using ((select private.is_admin())) with check ((select private.is_admin()));
create policy admin_roles_read on public.admin_roles for select to authenticated
using (user_id = (select auth.uid()) or (select private.has_admin_role('owner')));
create policy admin_roles_owner_manage on public.admin_roles for all to authenticated
using ((select private.has_admin_role('owner'))) with check ((select private.has_admin_role('owner')));

create policy admin_manage_media on public.media_assets for all to authenticated
using ((select private.is_admin())) with check ((select private.is_admin()));
create policy admin_manage_locations on public.museum_locations for all to authenticated
using ((select private.is_admin())) with check ((select private.is_admin()));
create policy admin_read_location_versions on public.location_versions for select to authenticated
using ((select private.is_admin()));
create policy admin_insert_location_versions on public.location_versions for insert to authenticated
with check ((select private.is_admin()) and status = 'draft');
create policy admin_update_location_versions on public.location_versions for update to authenticated
using ((select private.is_admin()) and status = 'draft')
with check ((select private.is_admin()) and status in ('draft', 'published', 'archived'));
create policy admin_delete_location_versions on public.location_versions for delete to authenticated
using ((select private.is_admin()) and status = 'draft');
create policy admin_manage_quests on public.quests for all to authenticated
using ((select private.is_admin())) with check ((select private.is_admin()));
create policy admin_manage_quest_access_settings on public.quest_access_settings for all to authenticated
using ((select private.is_admin())) with check ((select private.is_admin()));
create policy admin_manage_quest_access_codes on public.quest_access_codes for all to authenticated
using ((select private.is_admin())) with check ((select private.is_admin()));
create policy admin_read_quest_versions on public.quest_versions for select to authenticated
using ((select private.is_admin()));
create policy admin_insert_quest_versions on public.quest_versions for insert to authenticated
with check ((select private.is_admin()) and status = 'draft');
create policy admin_update_quest_versions on public.quest_versions for update to authenticated
using ((select private.is_admin()) and status = 'draft')
with check ((select private.is_admin()) and status in ('draft', 'published', 'archived'));
create policy admin_delete_quest_versions on public.quest_versions for delete to authenticated
using ((select private.is_admin()) and status = 'draft');
create policy admin_manage_challenges on public.challenges for all to authenticated
using ((select private.is_admin())) with check ((select private.is_admin()));
create policy admin_read_challenge_versions on public.challenge_versions for select to authenticated
using ((select private.is_admin()));
create policy admin_insert_challenge_versions on public.challenge_versions for insert to authenticated
with check ((select private.is_admin()) and status = 'draft');
create policy admin_update_challenge_versions on public.challenge_versions for update to authenticated
using ((select private.is_admin()) and status = 'draft')
with check ((select private.is_admin()) and status in ('draft', 'published', 'archived'));
create policy admin_delete_challenge_versions on public.challenge_versions for delete to authenticated
using ((select private.is_admin()) and status = 'draft');

create policy admin_read_profile_versions on public.profile_character_versions for select to authenticated
using ((select private.is_admin()));
create policy admin_insert_profile_versions on public.profile_character_versions for insert to authenticated
with check ((select private.is_admin()) and status = 'draft');
create policy admin_update_profile_versions on public.profile_character_versions for update to authenticated
using ((select private.is_admin()) and status = 'draft')
with check ((select private.is_admin()) and status in ('draft', 'published', 'archived'));
create policy admin_delete_profile_versions on public.profile_character_versions for delete to authenticated
using ((select private.is_admin()) and status = 'draft');
create policy admin_read_badge_versions on public.badge_versions for select to authenticated
using ((select private.is_admin()));
create policy admin_insert_badge_versions on public.badge_versions for insert to authenticated
with check ((select private.is_admin()) and status = 'draft');
create policy admin_update_badge_versions on public.badge_versions for update to authenticated
using ((select private.is_admin()) and status = 'draft')
with check ((select private.is_admin()) and status in ('draft', 'published', 'archived'));
create policy admin_delete_badge_versions on public.badge_versions for delete to authenticated
using ((select private.is_admin()) and status = 'draft');

create policy admin_manage_characteristics on public.characteristics for all to authenticated
using ((select private.is_admin())) with check ((select private.is_admin()));
create policy admin_manage_character_translations on public.characteristic_translations for all to authenticated
using ((select private.is_admin())) with check ((select private.is_admin()));
create policy admin_manage_profile_characters on public.profile_characters for all to authenticated
using ((select private.is_admin())) with check ((select private.is_admin()));
create policy admin_manage_badges on public.badges for all to authenticated
using ((select private.is_admin())) with check ((select private.is_admin()));
create policy admin_manage_version_links on public.quest_version_locations for all to authenticated
using ((select private.is_admin()) and (select private.is_draft_quest_version(quest_version_id)))
with check ((select private.is_admin()) and (select private.is_draft_quest_version(quest_version_id)));
create policy admin_manage_qv_translations on public.quest_version_translations for all to authenticated
using ((select private.is_admin()) and (select private.is_draft_quest_version(quest_version_id)))
with check ((select private.is_admin()) and (select private.is_draft_quest_version(quest_version_id)));
create policy admin_manage_location_translations on public.location_version_translations for all to authenticated
using ((select private.is_admin()) and (select private.is_draft_location_version(location_version_id)))
with check ((select private.is_admin()) and (select private.is_draft_location_version(location_version_id)));
create policy admin_manage_challenge_translations on public.challenge_translations for all to authenticated
using ((select private.is_admin()) and (select private.is_draft_challenge_version(challenge_version_id)))
with check ((select private.is_admin()) and (select private.is_draft_challenge_version(challenge_version_id)));
create policy admin_manage_challenge_media on public.challenge_version_media for all to authenticated
using ((select private.is_admin()) and (select private.is_draft_challenge_version(challenge_version_id)))
with check ((select private.is_admin()) and (select private.is_draft_challenge_version(challenge_version_id)));
create policy admin_manage_answers on public.challenge_answers for all to authenticated
using ((select private.is_admin()) and (select private.is_draft_challenge_version(challenge_version_id)))
with check ((select private.is_admin()) and (select private.is_draft_challenge_version(challenge_version_id)));
create policy admin_manage_answer_translations on public.answer_translations for all to authenticated
using ((select private.is_admin()) and exists (
  select 1 from public.challenge_answers a
  where a.id = answer_id and (select private.is_draft_challenge_version(a.challenge_version_id))
)) with check ((select private.is_admin()) and exists (
  select 1 from public.challenge_answers a
  where a.id = answer_id and (select private.is_draft_challenge_version(a.challenge_version_id))
));
create policy admin_manage_answer_scores on public.answer_characteristic_scores for all to authenticated
using ((select private.is_admin()) and exists (
  select 1 from public.challenge_answers a
  where a.id = answer_id and (select private.is_draft_challenge_version(a.challenge_version_id))
)) with check ((select private.is_admin()) and exists (
  select 1 from public.challenge_answers a
  where a.id = answer_id and (select private.is_draft_challenge_version(a.challenge_version_id))
));
create policy admin_manage_challenge_characteristics on public.challenge_version_characteristics for all to authenticated
using ((select private.is_admin()) and (select private.is_draft_challenge_version(challenge_version_id)))
with check ((select private.is_admin()) and (select private.is_draft_challenge_version(challenge_version_id)));
create policy admin_manage_prerequisites on public.challenge_prerequisites for all to authenticated
using ((select private.is_admin()) and (select private.is_draft_quest_version(quest_version_id)))
with check ((select private.is_admin()) and (select private.is_draft_quest_version(quest_version_id)));
create policy admin_manage_profile_translations on public.profile_character_translations for all to authenticated
using ((select private.is_admin()) and (select private.is_draft_profile_character_version(profile_character_version_id)))
with check ((select private.is_admin()) and (select private.is_draft_profile_character_version(profile_character_version_id)));
create policy admin_manage_profile_rules on public.profile_character_rules for all to authenticated
using ((select private.is_admin()) and (select private.is_draft_profile_character_version(profile_character_version_id)))
with check ((select private.is_admin()) and (select private.is_draft_profile_character_version(profile_character_version_id)));
create policy admin_manage_badge_translations on public.badge_translations for all to authenticated
using ((select private.is_admin()) and (select private.is_draft_badge_version(badge_version_id)))
with check ((select private.is_admin()) and (select private.is_draft_badge_version(badge_version_id)));
create policy admin_manage_qv_challenges on public.quest_version_challenges for all to authenticated
using ((select private.is_admin()) and (select private.is_draft_quest_version(quest_version_id)))
with check ((select private.is_admin()) and (select private.is_draft_quest_version(quest_version_id)));
create policy admin_manage_qv_badges on public.quest_version_badges for all to authenticated
using ((select private.is_admin()) and (select private.is_draft_quest_version(quest_version_id)))
with check ((select private.is_admin()) and (select private.is_draft_quest_version(quest_version_id)));
create policy admin_manage_badge_groups on public.badge_condition_groups for all to authenticated
using ((select private.is_admin()) and (select private.is_draft_quest_version(quest_version_id)))
with check ((select private.is_admin()) and (select private.is_draft_quest_version(quest_version_id)));
create policy admin_manage_badge_conditions on public.badge_conditions for all to authenticated
using ((select private.is_admin()) and (select private.is_draft_quest_version(quest_version_id)))
with check ((select private.is_admin()) and (select private.is_draft_quest_version(quest_version_id)));
create policy admin_manage_version_profile_rules on public.quest_version_profile_rules for all to authenticated
using ((select private.is_admin()) and (select private.is_draft_quest_version(quest_version_id)))
with check ((select private.is_admin()) and (select private.is_draft_quest_version(quest_version_id)));
create policy admin_manage_version_profile_traits on public.quest_version_profile_characteristics for all to authenticated
using ((select private.is_admin()) and (select private.is_draft_quest_version(quest_version_id)))
with check ((select private.is_admin()) and (select private.is_draft_quest_version(quest_version_id)));
create policy admin_manage_qr_codes on public.qr_codes for all to authenticated
using ((select private.is_admin()) and (select private.is_draft_quest_version(quest_version_id)))
with check ((select private.is_admin()) and (select private.is_draft_quest_version(quest_version_id)));

create policy visitor_read_own_session on public.visitor_sessions for select to authenticated
using (
  auth_user_id = (select auth.uid())
  and coalesce((select auth.jwt() ->> 'is_anonymous')::boolean, false)
);
create policy visitor_read_own_progress on public.session_progress for select to authenticated
using (exists (select 1 from public.visitor_sessions s where s.id = session_id and s.auth_user_id = (select auth.uid())));
create policy visitor_read_own_locations on public.session_location_discoveries for select to authenticated
using (exists (select 1 from public.visitor_sessions s where s.id = session_id and s.auth_user_id = (select auth.uid())));
create policy visitor_read_own_responses on public.challenge_responses for select to authenticated
using (exists (select 1 from public.visitor_sessions s where s.id = session_id and s.auth_user_id = (select auth.uid())));
create policy visitor_read_own_answer_scores on public.answer_characteristic_session_scores for select to authenticated
using (exists (select 1 from public.visitor_sessions s where s.id = session_id and s.auth_user_id = (select auth.uid())));
create policy visitor_read_own_character_scores on public.session_characteristic_scores for select to authenticated
using (exists (select 1 from public.visitor_sessions s where s.id = session_id and s.auth_user_id = (select auth.uid())));
create policy visitor_read_own_profile on public.quest_version_profiles for select to authenticated
using (exists (select 1 from public.visitor_sessions s where s.id = session_id and s.auth_user_id = (select auth.uid())));
create policy visitor_read_own_badges on public.earned_badges for select to authenticated
using (exists (select 1 from public.visitor_sessions s where s.id = session_id and s.auth_user_id = (select auth.uid())));

create policy admin_read_daily_quest_statistics on public.daily_quest_statistics for select to authenticated
using ((select private.is_admin()));
create policy admin_read_daily_challenge_statistics on public.daily_challenge_statistics for select to authenticated
using ((select private.is_admin()));
create policy admin_read_daily_answer_statistics on public.daily_answer_statistics for select to authenticated
using ((select private.is_admin()));
create policy admin_read_daily_badge_statistics on public.daily_badge_statistics for select to authenticated
using ((select private.is_admin()));

revoke all privileges on all tables in schema public from anon, public;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all privileges on all tables in schema public to service_role;
alter default privileges in schema public revoke all on tables from anon, public;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all privileges on tables to service_role;

