begin;
select plan(68);

select ok(
  not exists (
    select 1
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity
  ),
  'every application table in public has row level security enabled'
);
select is((select count(*)::integer from public.characteristics), 6,
  'the six configured family characteristics are seeded');
select is((select count(*)::integer from public.profile_character_versions where status = 'published'), 4,
  'the four illustrative profile concepts are seeded as versioned content');
select is((select public from storage.buckets where id = 'museum-media'), false,
  'visitor media is stored in a private Storage bucket');
select ok(not has_table_privilege('anon', 'public.quest_access_codes', 'select'),
  'unauthenticated API role cannot read quest access codes');
select throws_ok(
  $$update public.profile_character_versions
    set display_priority = display_priority + 1
    where status = 'published' and version_number = 1$$,
  'P0001', 'Published or archived versions are immutable',
  'published content versions cannot be modified'
);

insert into public.badges (id, badge_key, category)
values ('70000000-0000-4000-8000-000000000001', 'test-profile-badge', 'special');
insert into public.badge_versions (id, badge_id, version_number)
values ('71000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000001', 1);
insert into public.badge_translations (badge_version_id, language_code, name, description)
values ('71000000-0000-4000-8000-000000000001', 'nl', 'Testbadge', 'Testomschrijving');
update public.badge_versions set status = 'published', published_at = now()
where id = '71000000-0000-4000-8000-000000000001';

insert into auth.users (id, aud, role, raw_app_meta_data, raw_user_meta_data, is_anonymous)
values
  ('10000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', '{}', '{}', true),
  ('10000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', '{}', '{}', true),
  ('10000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', '{}', '{}', false),
  ('10000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', '{}', '{}', true);
insert into public.admin_profiles (user_id, display_name)
values ('10000000-0000-4000-8000-000000000003', 'Test Owner');
insert into public.admin_roles (user_id, role)
values ('10000000-0000-4000-8000-000000000003', 'owner');

insert into public.quests (id, quest_key)
values ('20000000-0000-4000-8000-000000000001', 'rls-check-quest');
insert into public.quest_access_settings (quest_id, allow_qr, allow_manual)
values ('20000000-0000-4000-8000-000000000001', true, false);
insert into public.quest_access_codes (quest_id, access_code)
values ('20000000-0000-4000-8000-000000000001', '1920');
insert into public.quest_versions (id, quest_id, version_number)
values ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 1);
insert into public.quests (id, quest_key)
values ('20000000-0000-4000-8000-000000000002', 'editable-quest');
insert into public.quest_versions (id, quest_id, version_number)
values ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', 1);
insert into public.quest_version_translations (quest_version_id, language_code, title)
values ('30000000-0000-4000-8000-000000000002', 'nl', 'Bewerkbare quest');
insert into public.quest_version_profile_rules (quest_version_id, profile_character_version_id, is_fallback)
select '30000000-0000-4000-8000-000000000002', v.id, true
from public.profile_character_versions v
join public.profile_characters c on c.id = v.profile_character_id
where c.character_key = 'resourceful-farmer' and v.version_number = 1;
update public.quest_versions
set status = 'published', published_at = now()
where id = '30000000-0000-4000-8000-000000000002';
update public.quests set is_published = true, current_published_version_id = '30000000-0000-4000-8000-000000000002'
where id = '20000000-0000-4000-8000-000000000002';
select ok(
  (select allow_qr and not allow_manual from public.quest_access_settings
   where quest_id = '20000000-0000-4000-8000-000000000001')
  and exists (select 1 from public.quest_access_codes where access_code = '1920'),
  'a quest can be configured for QR-only entry with its access code'
);
select throws_ok(
  $$update public.quest_versions set status = 'published', published_at = now()
    where id = '30000000-0000-4000-8000-000000000001'$$,
  'P0001', 'Quest version requires Dutch content before publication',
  'a quest version without Dutch content cannot be published'
);

insert into public.museum_locations (id, location_key)
values ('50000000-0000-4000-8000-000000000001', 'test-location');
insert into public.media_assets (id, media_type, storage_bucket, storage_path, mime_type)
values ('75000000-0000-4000-8000-000000000001', 'audio', 'museum-media', 'tests/audio.mp3', 'audio/mpeg');
insert into public.location_versions (id, location_id, version_number)
values ('51000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 1);
select throws_ok(
  $$update public.location_versions set image_media_id = '75000000-0000-4000-8000-000000000001' where id = '51000000-0000-4000-8000-000000000001'$$,
  'P0001', 'This content requires image media', 'location artwork references must point to image media'
);
insert into public.quest_version_locations (id, quest_version_id, location_version_id)
values ('52000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '51000000-0000-4000-8000-000000000001');
insert into public.challenges (id, challenge_key)
values
  ('60000000-0000-4000-8000-000000000001', 'test-challenge-one'),
  ('60000000-0000-4000-8000-000000000002', 'test-challenge-two'),
  ('60000000-0000-4000-8000-000000000003', 'test-challenge-qr-only');
insert into public.challenge_versions (id, challenge_id, version_number, challenge_type)
values
  ('61000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', 1, 'dilemma'),
  ('61000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000002', 1, 'dilemma'),
  ('61000000-0000-4000-8000-000000000003', '60000000-0000-4000-8000-000000000003', 1, 'multiple_choice');
insert into public.quest_version_challenges (
  id, quest_version_id, challenge_version_id, quest_version_location_id, display_order, is_mandatory
)
values
  ('62000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '61000000-0000-4000-8000-000000000001', '52000000-0000-4000-8000-000000000001', 1, true),
  ('62000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '61000000-0000-4000-8000-000000000002', '52000000-0000-4000-8000-000000000001', 2, true),
  ('62000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', '61000000-0000-4000-8000-000000000003', '52000000-0000-4000-8000-000000000001', 3, false);
insert into public.challenge_prerequisites (
  quest_version_id, quest_version_challenge_id, prerequisite_challenge_id
)
values ('30000000-0000-4000-8000-000000000001', '62000000-0000-4000-8000-000000000002', '62000000-0000-4000-8000-000000000001');
update public.quest_version_challenges set starts_unlocked = false
where id in ('62000000-0000-4000-8000-000000000002', '62000000-0000-4000-8000-000000000003');
insert into public.qr_codes (id, quest_version_id, target_type, quest_version_challenge_id, token_hash)
values ('74000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'challenge', '62000000-0000-4000-8000-000000000003', repeat('a', 64));
insert into public.challenge_version_characteristics (challenge_version_id, characteristic_id)
select '61000000-0000-4000-8000-000000000001', id
from public.characteristics where characteristic_key = 'creativity';
insert into public.challenge_answers (id, challenge_version_id, answer_key, display_order, is_correct)
values
  ('63000000-0000-4000-8000-000000000001', '61000000-0000-4000-8000-000000000001', 'choice-two', 1, false),
  ('63000000-0000-4000-8000-000000000002', '61000000-0000-4000-8000-000000000001', 'choice-three', 2, true),
  ('63000000-0000-4000-8000-000000000003', '61000000-0000-4000-8000-000000000002', 'second-choice', 1, true);
insert into public.answer_characteristic_scores (challenge_version_id, answer_id, characteristic_id, score)
select '61000000-0000-4000-8000-000000000001', a.id, c.id,
  case a.id when '63000000-0000-4000-8000-000000000001' then 2 else 3 end
from public.challenge_answers a
cross join public.characteristics c
where a.id in ('63000000-0000-4000-8000-000000000001', '63000000-0000-4000-8000-000000000002')
  and c.characteristic_key = 'creativity';

insert into public.visitor_sessions (id, auth_user_id, quest_version_id)
values
  ('40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001'),
  ('40000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001');
insert into public.quest_version_profile_rules (quest_version_id, profile_character_version_id, display_priority, is_fallback)
select '30000000-0000-4000-8000-000000000001', v.id, 0, true
from public.profile_character_versions v join public.profile_characters c on c.id = v.profile_character_id
where c.character_key = 'resourceful-farmer' and v.version_number = 1;
insert into public.quest_version_badges (id, quest_version_id, badge_version_id)
values ('72000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '71000000-0000-4000-8000-000000000001');
insert into public.badge_condition_groups (id, quest_version_id, quest_version_badge_id, match_mode)
values ('73000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '72000000-0000-4000-8000-000000000001', 'all');
insert into public.badge_conditions (quest_version_id, condition_group_id, condition_type)
values ('30000000-0000-4000-8000-000000000001', '73000000-0000-4000-8000-000000000001', 'all_required_challenges');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}';
select throws_ok(
  $$select public.publish_quest_version('30000000-0000-4000-8000-000000000001')$$,
  '42501', 'Administrator access required', 'visitor cannot publish a quest'
);
select throws_ok(
  $$select public.duplicate_badge_version('71000000-0000-4000-8000-000000000001')$$,
  '42501', 'Administrator access required', 'visitor cannot duplicate a badge version'
);

set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000003';
set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}';
select lives_ok(
  $$select public.duplicate_quest_version('30000000-0000-4000-8000-000000000002')$$,
  'administrator can create a draft from the current published quest version'
);
select ok(
  exists (
    select 1 from public.quest_versions v
    join public.quest_version_translations t on t.quest_version_id = v.id
    join public.quest_version_profile_rules r on r.quest_version_id = v.id and r.is_fallback
    where v.quest_id = '20000000-0000-4000-8000-000000000002'
      and v.version_number = 2 and v.status = 'draft' and t.title = 'Bewerkbare quest'
  ),
  'the copied quest version keeps its translation and fallback profile'
);
select lives_ok(
  $$delete from public.quests where id = '20000000-0000-4000-8000-000000000002'$$,
  'administrator can delete a quest with published versions'
);
select ok(
  not exists (select 1 from public.quests where id = '20000000-0000-4000-8000-000000000002'),
  'deleting a quest removes its published versions'
);
select lives_ok(
  $$select public.duplicate_quest('20000000-0000-4000-8000-000000000001', 'duplicated-quest', 'clone-1920')$$,
  'administrator can duplicate a quest'
);
select ok(
  exists (
    select 1 from public.quests q
    join public.quest_versions v on v.quest_id = q.id
    where q.quest_key = 'duplicated-quest' and not q.is_published and v.status = 'draft'
      and (select count(*) from public.quest_version_locations l where l.quest_version_id = v.id) = 1
      and (select count(*) from public.quest_version_challenges c where c.quest_version_id = v.id) = 3
      and (select count(*) from public.challenge_prerequisites p where p.quest_version_id = v.id) = 1
      and exists (select 1 from public.quest_access_codes ac where ac.quest_id = q.id and ac.access_code = 'clone-1920')
  ),
  'duplicate preserves access, location, challenge, and prerequisite configuration as a draft'
);
select throws_ok(
  $$select public.recalculate_session_scores('40000000-0000-4000-8000-000000000001')$$,
  '42501', 'permission denied for function recalculate_session_scores', 'authenticated admin cannot call trusted score recalculation'
);
set local role service_role;
set local request.jwt.claims = '{"role":"service_role"}';
select throws_ok(
  $$select public.start_visitor_session('10000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001', 'De Testfamilie')$$,
  'P0002', 'Quest is not currently available', 'server refuses to start a session for an unpublished quest'
);
select ok((select bool_and(public.consume_quest_access_attempt('10000000-0000-4000-8000-000000000004')) from generate_series(1, 10)),
  'the first ten access attempts in a minute are accepted');
select is(public.consume_quest_access_attempt('10000000-0000-4000-8000-000000000004'), false,
  'the eleventh access attempt in a minute is rejected');
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}';
select throws_ok(
  $$select public.consume_quest_access_attempt('10000000-0000-4000-8000-000000000004')$$,
  '42501', 'permission denied for function consume_quest_access_attempt', 'authenticated clients cannot call the access rate limiter'
);
select throws_ok(
  $$select * from public.submit_challenge_answer('40000000-0000-4000-8000-000000000001', '62000000-0000-4000-8000-000000000002', '63000000-0000-4000-8000-000000000003')$$,
  '42501', 'permission denied for function submit_challenge_answer', 'authenticated clients cannot submit trusted challenge answers directly'
);
set local role service_role;
set local request.jwt.claims = '{"role":"service_role"}';
select is(public.unlock_available_challenges('40000000-0000-4000-8000-000000000001'), 1,
  'only the first challenge unlocks before its prerequisite or QR gate is satisfied');
select throws_ok(
  $$select public.unlock_challenge_by_qr('40000000-0000-4000-8000-000000000001', '62000000-0000-4000-8000-000000000002')$$,
  'P0001', 'Challenge prerequisites are not complete', 'QR scans cannot bypass challenge prerequisites'
);
select is(public.unlock_challenge_by_qr('40000000-0000-4000-8000-000000000001', '62000000-0000-4000-8000-000000000003'), true,
  'a valid QR can unlock an optional QR-gated challenge');
select is(public.unlock_challenge_by_qr('40000000-0000-4000-8000-000000000001', '62000000-0000-4000-8000-000000000003'), false,
  'scanning the same QR unlock is idempotent');
select is(public.is_session_complete('40000000-0000-4000-8000-000000000001'), false,
  'a session is not complete while a mandatory challenge remains');
select is(public.session_badge_is_eligible('40000000-0000-4000-8000-000000000001', '72000000-0000-4000-8000-000000000001'), false,
  'all-required badge condition does not pass before the quest is complete');
select lives_ok($$select * from public.submit_challenge_answer('40000000-0000-4000-8000-000000000001', '62000000-0000-4000-8000-000000000001', '63000000-0000-4000-8000-000000000001')$$,
  'trusted server records an answer and completes its unlocked challenge');
select is((select total_score from public.session_characteristic_scores where session_id = '40000000-0000-4000-8000-000000000001' and characteristic_id = (select id from public.characteristics where characteristic_key = 'creativity')), 2,
  'selected answer contributes its configured characteristic score');
select is((select max_possible_score from public.session_characteristic_scores where session_id = '40000000-0000-4000-8000-000000000001' and characteristic_id = (select id from public.characteristics where characteristic_key = 'creativity')), 3,
  'score normalization denominator uses the highest configured answer score');
select ok(exists (
  select 1 from public.session_progress where session_id = '40000000-0000-4000-8000-000000000001'
    and quest_version_challenge_id = '62000000-0000-4000-8000-000000000002' and unlocked_at is not null
), 'answering the prerequisite unlocks the next challenge');
select lives_ok($$select * from public.submit_challenge_answer('40000000-0000-4000-8000-000000000001', '62000000-0000-4000-8000-000000000002', '63000000-0000-4000-8000-000000000003')$$,
  'trusted server records an answer for the newly unlocked challenge');
select is(public.is_session_complete('40000000-0000-4000-8000-000000000001'), true,
  'all mandatory challenges satisfy quest completion');
insert into public.quest_version_profile_rules (quest_version_id, profile_character_version_id, display_priority, is_fallback)
select '30000000-0000-4000-8000-000000000001', v.id, 1, false
from public.profile_character_versions v join public.profile_characters c on c.id = v.profile_character_id
where c.character_key = 'caring-milkmaid' and v.version_number = 1;
insert into public.quest_version_profile_characteristics (quest_version_id, profile_character_version_id, characteristic_id, weight)
select '30000000-0000-4000-8000-000000000001', v.id, c.id, 0
from public.profile_character_versions v join public.profile_characters p on p.id = v.profile_character_id
cross join public.characteristics c
where p.character_key = 'caring-milkmaid' and v.version_number = 1 and c.characteristic_key = 'creativity';
select is((select profile_character_version_id from public.complete_visitor_session('40000000-0000-4000-8000-000000000001')),
  (select v.id from public.profile_character_versions v join public.profile_characters p on p.id = v.profile_character_id where p.character_key = 'resourceful-farmer' and v.version_number = 1),
  'session completion stores and returns the fallback profile when no weighted match qualifies');
select ok((select completed_at is not null from public.visitor_sessions where id = '40000000-0000-4000-8000-000000000001'),
  'session completion is persisted');
select ok(public.begin_diploma_email_delivery('40000000-0000-4000-8000-000000000001') is not null,
  'completed visitors can begin a diploma email delivery');
select ok(public.begin_diploma_email_delivery('40000000-0000-4000-8000-000000000001') is not null,
  'a limited retry is available for diploma delivery');
select ok(public.begin_diploma_email_delivery('40000000-0000-4000-8000-000000000001') is not null,
  'the third diploma email attempt is accepted');
select is(public.begin_diploma_email_delivery('40000000-0000-4000-8000-000000000001'), null::uuid,
  'diploma email attempts stop at three in 24 hours');
select is(public.calculate_session_profile('40000000-0000-4000-8000-000000000001'), (select id from public.profile_character_versions where profile_character_id = (select id from public.profile_characters where character_key = 'resourceful-farmer') and version_number = 1),
  'profile calculation uses the configured fallback when no weighted match exists');
update public.quest_version_profile_characteristics
set weight = 1, minimum_normalized_score = 0.8
where quest_version_id = '30000000-0000-4000-8000-000000000001'
  and profile_character_version_id = (select v.id from public.profile_character_versions v join public.profile_characters p on p.id = v.profile_character_id where p.character_key = 'caring-milkmaid' and v.version_number = 1)
  and characteristic_id = (select id from public.characteristics where characteristic_key = 'creativity');
select is(public.calculate_session_profile('40000000-0000-4000-8000-000000000001'), (select id from public.profile_character_versions where profile_character_id = (select id from public.profile_characters where character_key = 'resourceful-farmer') and version_number = 1),
  'profile minimum threshold filters scores after normalization');
update public.quest_version_profile_characteristics set minimum_normalized_score = 0.5
where quest_version_id = '30000000-0000-4000-8000-000000000001'
  and profile_character_version_id = (select v.id from public.profile_character_versions v join public.profile_characters p on p.id = v.profile_character_id where p.character_key = 'caring-milkmaid' and v.version_number = 1)
  and characteristic_id = (select id from public.characteristics where characteristic_key = 'creativity');
select is(public.calculate_session_profile('40000000-0000-4000-8000-000000000001'), (select v.id from public.profile_character_versions v join public.profile_characters p on p.id = v.profile_character_id where p.character_key = 'caring-milkmaid' and v.version_number = 1),
  'profile matching uses normalized characteristic scores and configured minimums');
select is((select profile_character_version_id from public.complete_visitor_session('40000000-0000-4000-8000-000000000001')),
  (select v.id from public.profile_character_versions v join public.profile_characters p on p.id = v.profile_character_id where p.character_key = 'caring-milkmaid' and v.version_number = 1),
  'repeated completion refreshes the profile from the final scoring rules');
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}';
select throws_ok(
  $$select public.begin_diploma_email_delivery('40000000-0000-4000-8000-000000000001')$$,
  '42501', 'permission denied for function begin_diploma_email_delivery', 'visitors cannot create email delivery logs directly'
);
set local role service_role;
set local request.jwt.claims = '{"role":"service_role"}';
select throws_ok(
  $$select public.begin_diploma_email_delivery('40000000-0000-4000-8000-000000000002')$$,
  'P0002', 'Completed visitor session is unavailable', 'incomplete sessions cannot request a diploma email'
);
select is((select count(*)::integer from public.earned_badges where session_id = '40000000-0000-4000-8000-000000000001'), 1,
  'answering the final required challenge awards the eligible badge');
select is((select count(*)::integer from public.award_eligible_session_badges('40000000-0000-4000-8000-000000000001')), 0,
  'badge awards are idempotent');
set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}';
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000003';
reset role;
select lives_ok(
  $$select public.duplicate_location_version('51000000-0000-4000-8000-000000000001')$$,
  'administrator can create a new location draft version'
);
select lives_ok(
  $$select public.duplicate_challenge_version('61000000-0000-4000-8000-000000000001')$$,
  'administrator can create a new challenge draft version'
);
select lives_ok(
  $$select public.duplicate_profile_character_version((
    select v.id from public.profile_character_versions v
    join public.profile_characters c on c.id = v.profile_character_id
    where c.character_key = 'resourceful-farmer' and v.version_number = 1
  ))$$,
  'administrator can duplicate a profile character version'
);
select lives_ok(
  $$select public.duplicate_badge_version('71000000-0000-4000-8000-000000000001')$$,
  'administrator can duplicate a badge version'
);
select ok(
  (select count(*) = 2 from public.profile_character_versions v join public.profile_characters c on c.id = v.profile_character_id where c.character_key = 'resourceful-farmer')
  and exists (select 1 from public.profile_character_versions v join public.profile_characters c on c.id = v.profile_character_id where c.character_key = 'resourceful-farmer' and v.status = 'draft' and v.version_number = 2)
  and exists (select 1 from public.profile_character_translations t join public.profile_character_versions v on v.id = t.profile_character_version_id join public.profile_characters c on c.id = v.profile_character_id where c.character_key = 'resourceful-farmer' and v.status = 'draft' and t.title = 'De vindingrijke boer'),
  'profile version duplication copies translated content into a new draft'
);
select ok(
  exists (select 1 from public.badge_versions v where v.badge_id = '70000000-0000-4000-8000-000000000001' and v.status = 'draft' and v.version_number = 2)
  and exists (select 1 from public.badge_translations t join public.badge_versions v on v.id = t.badge_version_id where v.badge_id = '70000000-0000-4000-8000-000000000001' and v.status = 'draft' and t.name = 'Testbadge'),
  'badge version duplication copies translated content into a new draft'
);
select ok(
  (select count(*) = 2 from public.location_versions where location_id = '50000000-0000-4000-8000-000000000001')
  and (select count(*) = 2 from public.challenge_versions where challenge_id = '60000000-0000-4000-8000-000000000001')
  and (select max(version_number) = 2 from public.location_versions where location_id = '50000000-0000-4000-8000-000000000001')
  and (select max(version_number) = 2 from public.challenge_versions where challenge_id = '60000000-0000-4000-8000-000000000001'),
  'new location and challenge versions get the next version number'
);

insert into auth.users (id, aud, role, raw_app_meta_data, raw_user_meta_data, is_anonymous)
values
  ('10000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', '{}', '{}', true),
  ('10000000-0000-4000-8000-000000000006', 'authenticated', 'authenticated', '{}', '{}', true);
insert into public.visitor_sessions (
  id, auth_user_id, quest_version_id, family_name, is_preview, started_at, expires_at, completed_at
)
values
  ('40000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001', 'Privé testgezin', false, now() - interval '2 days', now() - interval '1 day', now() - interval '47 hours'),
  ('40000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000001', 'Previewgezin', true, now() - interval '2 days', now() - interval '1 day', null);
insert into public.challenge_responses (
  session_id, quest_version_id, quest_version_challenge_id, challenge_version_id, answer_id, answered_at
)
values (
  '40000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001',
  '62000000-0000-4000-8000-000000000001', '61000000-0000-4000-8000-000000000001',
  '63000000-0000-4000-8000-000000000001', now() - interval '47 hours'
);
insert into public.earned_badges (session_id, quest_version_id, quest_version_badge_id, awarded_at)
values ('40000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001', '72000000-0000-4000-8000-000000000001', now() - interval '47 hours');
insert into public.email_delivery_logs (session_id, delivery_status)
values ('40000000-0000-4000-8000-000000000005', 'sent');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}';
select throws_ok(
  $$select public.aggregate_and_cleanup_expired_visitor_sessions()$$,
  '42501', 'permission denied for function aggregate_and_cleanup_expired_visitor_sessions',
  'visitor clients cannot run analytics aggregation or cleanup'
);
reset role;

set local role service_role;
set local request.jwt.claims = '{"role":"service_role"}';
select is(public.aggregate_and_cleanup_expired_visitor_sessions(), 2,
  'cleanup processes expired visitor and preview sessions');
reset role;
select ok(
  exists (
    select 1 from public.daily_quest_statistics
    where statistic_date = ((now() - interval '2 days') at time zone 'Europe/Amsterdam')::date
      and quest_version_id = '30000000-0000-4000-8000-000000000001'
      and starts = 1 and completions = 1
  ), 'daily quest aggregation counts starts and completion by start date while excluding previews'
);
select ok(
  exists (
    select 1 from public.daily_challenge_statistics
    where statistic_date = ((now() - interval '47 hours') at time zone 'Europe/Amsterdam')::date
      and quest_version_challenge_id = '62000000-0000-4000-8000-000000000001' and responses = 1
  ), 'daily challenge aggregation counts answered challenges'
);
select ok(
  exists (
    select 1 from public.daily_answer_statistics
    where statistic_date = ((now() - interval '47 hours') at time zone 'Europe/Amsterdam')::date
      and quest_version_challenge_id = '62000000-0000-4000-8000-000000000001'
      and answer_id = '63000000-0000-4000-8000-000000000001' and response_count = 1
  ), 'daily answer aggregation retains an anonymous answer distribution count'
);
select ok(
  exists (
    select 1 from public.daily_badge_statistics
    where statistic_date = ((now() - interval '47 hours') at time zone 'Europe/Amsterdam')::date
      and quest_version_badge_id = '72000000-0000-4000-8000-000000000001' and awards = 1
  ), 'daily badge aggregation counts awards'
);
select ok(
  not exists (select 1 from public.visitor_sessions where id in ('40000000-0000-4000-8000-000000000005', '40000000-0000-4000-8000-000000000006'))
  and not exists (select 1 from auth.users where id in ('10000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000006'))
  and not exists (select 1 from public.challenge_responses where session_id = '40000000-0000-4000-8000-000000000005')
  and not exists (select 1 from public.email_delivery_logs where session_id = '40000000-0000-4000-8000-000000000005'),
  'cleanup removes session answers, status logs, names, and expired anonymous Auth identities'
);
select is(public.aggregate_and_cleanup_expired_visitor_sessions(), 0,
  'repeated cleanup does not double-count already deleted sessions');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000003';
set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}';
select is((select count(*)::integer from public.daily_answer_statistics), 0,
  'admins cannot inspect answer distributions for daily cohorts below five responses');
reset role;

select ok(exists (select 1 from cron.job where jobname = 'museum-expired-session-cleanup'),
  'automatic expired-session cleanup is scheduled');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}';
select is((select count(*)::integer from public.visitor_sessions), 1,
  'an anonymous visitor can see only its own session');
select is((select count(*)::integer from public.qr_codes), 0,
  'anonymous visitors cannot read QR token records');

reset role;
select * from finish();
rollback;
