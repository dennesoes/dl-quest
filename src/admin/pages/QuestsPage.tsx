import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { Check, Copy, Download, Edit3, Eye, Plus, RotateCw, Trash2, Upload, X } from 'lucide-react'
import type { Tables, Enums } from '../../lib/database.types'
import { adminNl } from '../../i18n/nl'
import { getSupabaseClient } from '../../lib/supabase'
import { slugify, uniqueSlug } from '../utils'
import { MediaAssetField } from '../MediaAssetField'
import { exportQuestPackage, importQuestPackage, parseQuestPackage } from '../questPackage'

type Quest = Tables<'quests'>
type QuestVersion = Tables<'quest_versions'>
type QuestTranslation = Tables<'quest_version_translations'>
type LocationChoice = { id: string; label: string }
type ChallengeChoice = { id: string; label: string }
type ProfileChoice = { id: string; label: string }
type ProfileRule = { profile_character_version_id: string; characteristic_id: string; weight: number; minimum_normalized_score: number | null }
type BadgeChoice = { id: string; label: string; category: Enums<'badge_category'> }
type BadgeConditionDraft = { conditionType: Enums<'badge_condition_type'>; targetCount: string; challengeVersionId: string; locationVersionId: string; characteristicId: string; minimumScore: string }
type BadgeConfigDraft = { badgeVersionId: string; matchMode: 'all' | 'any'; conditions: BadgeConditionDraft[] }
const emptyBadgeCondition = (): BadgeConditionDraft => ({ conditionType: 'challenge_count', targetCount: '1', challengeVersionId: '', locationVersionId: '', characteristicId: '', minimumScore: '' })
type QuestEntry = Quest & { versions: (QuestVersion & { translation?: QuestTranslation; accessCode?: string })[] }
type QuestForm = {
  questId?: string
  versionId?: string
  title: string
  description: string
  introduction: string
  instructions: string
  accessCode: string
  allowQr: boolean
  allowManual: boolean
  duration: string
  coverMediaId: string | null
  locationIds: string[]
  challengeIds: string[]
  optionalChallengeIds: string[]
  profileIds: string[]
  badgeConfigs: BadgeConfigDraft[]
  challengeLocations: Record<string, string>
  progression: 'free' | 'sequential'
  fallbackProfileId: string
}
type Preview = { title: string; introduction: string; description: string; locations: string[]; challenges: string[] }

const emptyForm: QuestForm = {
  title: '', description: '', introduction: '', instructions: '', accessCode: '',
  allowQr: true, allowManual: true, duration: '', coverMediaId: null, locationIds: [], challengeIds: [],
  optionalChallengeIds: [], profileIds: [], badgeConfigs: [], challengeLocations: {}, progression: 'free', fallbackProfileId: '',
}

export function QuestsPage() {
  const [items, setItems] = useState<QuestEntry[]>([])
  const [locations, setLocations] = useState<LocationChoice[]>([])
  const [challenges, setChallenges] = useState<ChallengeChoice[]>([])
  const [profiles, setProfiles] = useState<ProfileChoice[]>([])
  const [profileRules, setProfileRules] = useState<ProfileRule[]>([])
  const [badgeChoices, setBadgeChoices] = useState<BadgeChoice[]>([])
  const [characteristics, setCharacteristics] = useState<(Tables<'characteristics'> & { name: string })[]>([])
  const [form, setForm] = useState<QuestForm | null>(null)
  const [duplicate, setDuplicate] = useState<{ questId: string; name: string; accessCode: string } | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null)
  const [deleteError, setDeleteError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const importInput = useRef<HTMLInputElement>(null)

  async function load() {
    setLoading(true)
    setError('')
    const client = getSupabaseClient()
    const [questsResult, versionsResult, settingsResult, codesResult, locationVersions, challengeVersions, profileVersions, badgeVersions, badgeBases, characteristicsResult] = await Promise.all([
      client.from('quests').select('*').order('created_at', { ascending: false }),
      client.from('quest_versions').select('*').order('version_number', { ascending: false }),
      client.from('quest_access_settings').select('*'),
      client.from('quest_access_codes').select('*').eq('is_active', true),
      client.from('location_versions').select('id,location_id,version_number').eq('status', 'published'),
      client.from('challenge_versions').select('id,challenge_id,version_number,challenge_type').eq('status', 'published'),
      client.from('profile_character_versions').select('id,profile_character_id,version_number').eq('status', 'published'),
      client.from('badge_versions').select('id,badge_id').eq('status', 'published'),
      client.from('badges').select('id,badge_key,category,is_active').eq('is_active', true),
      client.from('characteristics').select('*').eq('is_active', true).order('display_order'),
    ])
    if ([questsResult, versionsResult, settingsResult, codesResult, locationVersions, challengeVersions, profileVersions, badgeVersions, badgeBases, characteristicsResult].some((result) => result.error)) {
      setError(adminNl.loadError)
      setLoading(false)
      return
    }

    const versionRows = versionsResult.data ?? []
    const versionIds = versionRows.map((version) => version.id)
    const profileVersionIds = (profileVersions.data ?? []).map((row) => row.id)
    const [questTranslations, locationLabels, challengeLabels, profileLabels, profileRuleResult, badgeTranslations, characteristicTranslations] = await Promise.all([
      versionIds.length
        ? client.from('quest_version_translations').select('*').eq('language_code', 'nl').in('quest_version_id', versionIds)
        : Promise.resolve({ data: [], error: null }),
      buildLabels(client, (locationVersions.data ?? []).map((row) => ({ id: row.id })), 'location'),
      buildLabels(client, (challengeVersions.data ?? []).map((row) => ({ id: row.id })), 'challenge'),
      buildLabels(client, (profileVersions.data ?? []).map((row) => ({ id: row.id })), 'profile'),
      profileVersionIds.length ? client.from('profile_character_rules').select('profile_character_version_id,characteristic_id,weight,minimum_normalized_score').in('profile_character_version_id', profileVersionIds) : Promise.resolve({ data: [], error: null }),
      (badgeVersions.data ?? []).length ? client.from('badge_translations').select('badge_version_id,name').eq('language_code', 'nl').in('badge_version_id', (badgeVersions.data ?? []).map((row) => row.id)) : Promise.resolve({ data: [], error: null }),
      (characteristicsResult.data ?? []).length ? client.from('characteristic_translations').select('characteristic_id,name').eq('language_code', 'nl').in('characteristic_id', (characteristicsResult.data ?? []).map((row) => row.id)) : Promise.resolve({ data: [], error: null }),
    ])
    if (questTranslations.error || locationLabels.error || challengeLabels.error || profileLabels.error || profileRuleResult.error || badgeTranslations.error || characteristicTranslations.error) {
      setError(adminNl.loadError)
      setLoading(false)
      return
    }
    const translationsByVersion = new Map((questTranslations.data ?? []).map((row) => [row.quest_version_id, row]))
    const codeByQuest = new Map((codesResult.data ?? []).map((row) => [row.quest_id, row.access_code]))
    const versionsByQuest = new Map<string, QuestEntry['versions']>()
    for (const version of versionRows) {
      const group = versionsByQuest.get(version.quest_id) ?? []
      group.push({ ...version, translation: translationsByVersion.get(version.id), accessCode: codeByQuest.get(version.quest_id) })
      versionsByQuest.set(version.quest_id, group)
    }
    setItems((questsResult.data ?? []).map((quest) => ({ ...quest, versions: versionsByQuest.get(quest.id) ?? [] })))
    setLocations(locationLabels.data ?? [])
    setChallenges(challengeLabels.data ?? [])
    setProfiles(profileLabels.data ?? [])
    setProfileRules(profileRuleResult.data ?? [])
    const badgeBaseMap = new Map((badgeBases.data ?? []).map((row) => [row.id, row]))
    const badgeNameMap = new Map((badgeTranslations.data ?? []).map((row) => [row.badge_version_id, row.name]))
    setBadgeChoices((badgeVersions.data ?? []).filter((row) => badgeBaseMap.has(row.badge_id)).map((row) => ({ id: row.id, label: badgeNameMap.get(row.id) || adminNl.badgeName, category: badgeBaseMap.get(row.badge_id)!.category })))
    const characteristicNameMap = new Map((characteristicTranslations.data ?? []).map((row) => [row.characteristic_id, row.name]))
    setCharacteristics((characteristicsResult.data ?? []).map((row) => ({ ...row, name: characteristicNameMap.get(row.id) || adminNl.characteristicName })))
    setLoading(false)
  }

  useEffect(() => { void load() }, [])

  const locationLabel = useMemo(() => new Map(locations.map((item) => [item.id, item.label])), [locations])
  const challengeLabel = useMemo(() => new Map(challenges.map((item) => [item.id, item.label])), [challenges])
  function toggleLocation(id: string) {
    setForm((current) => current ? ({ ...current, locationIds: current.locationIds.includes(id) ? current.locationIds.filter((value) => value !== id) : [...current.locationIds, id] }) : current)
  }
  function toggleChallenge(id: string) {
    setForm((current) => {
      if (!current) return current
      const selected = current.challengeIds.includes(id)
      const next = selected ? current.challengeIds.filter((value) => value !== id) : [...current.challengeIds, id]
      const challengeLocations = { ...current.challengeLocations }
      if (!selected && current.locationIds.length) challengeLocations[id] = current.locationIds[0]
      if (selected) delete challengeLocations[id]
      return { ...current, challengeIds: next, challengeLocations,
        optionalChallengeIds: selected ? current.optionalChallengeIds.filter((value) => value !== id) : current.optionalChallengeIds }
    })
  }
  function updateBadgeConfig(badgeVersionId: string, changes: Partial<BadgeConfigDraft>) {
    setForm((current) => current ? { ...current, badgeConfigs: current.badgeConfigs.map((item) => item.badgeVersionId === badgeVersionId ? { ...item, ...changes } : item) } : current)
  }
  function updateBadgeCondition(badgeVersionId: string, index: number, changes: Partial<BadgeConditionDraft>) {
    setForm((current) => current ? { ...current, badgeConfigs: current.badgeConfigs.map((item) => item.badgeVersionId === badgeVersionId ? { ...item, conditions: item.conditions.map((condition, conditionIndex) => conditionIndex === index ? { ...condition, ...changes } : condition) } : item) } : current)
  }

  async function editDraft(quest: QuestEntry, version: QuestVersion): Promise<boolean> {
    const client = getSupabaseClient()
    const [settingsResult, codeResult, locationsResult, challengesResult, profileResult, translationResult, badgeLinksResult] = await Promise.all([
      client.from('quest_access_settings').select('*').eq('quest_id', quest.id).maybeSingle(),
      client.from('quest_access_codes').select('access_code').eq('quest_id', quest.id).eq('is_active', true).maybeSingle(),
      client.from('quest_version_locations').select('id,location_version_id').eq('quest_version_id', version.id).order('display_order'),
      client.from('quest_version_challenges').select('id,challenge_version_id,quest_version_location_id,starts_unlocked,is_mandatory').eq('quest_version_id', version.id).order('display_order'),
      client.from('quest_version_profile_rules').select('profile_character_version_id,is_fallback').eq('quest_version_id', version.id),
      client.from('quest_version_translations').select('*').eq('quest_version_id', version.id).eq('language_code', 'nl').maybeSingle(),
      client.from('quest_version_badges').select('id,badge_version_id').eq('quest_version_id', version.id),
    ])
    if ([settingsResult, codeResult, locationsResult, challengesResult, profileResult, translationResult, badgeLinksResult].some((result) => result.error)) {
      setError(adminNl.loadError)
      return false
    }
    const locationIds = (locationsResult.data ?? []).map((row) => row.location_version_id)
    const challengeIds = (challengesResult.data ?? []).map((row) => row.challenge_version_id)
    const badgeLinkIds = (badgeLinksResult.data ?? []).map((row) => row.id)
    const groupResult = badgeLinkIds.length ? await client.from('badge_condition_groups').select('id,quest_version_badge_id,match_mode').in('quest_version_badge_id', badgeLinkIds) : { data: [], error: null }
    const groupIds = (groupResult.data ?? []).map((row) => row.id)
    const conditionResult = groupIds.length ? await client.from('badge_conditions').select('*').in('condition_group_id', groupIds) : { data: [], error: null }
    if (groupResult.error || conditionResult.error) { setError(adminNl.loadError); return false }
    const groupsByBadge = new Map<string, NonNullable<typeof groupResult.data>>()
    for (const group of groupResult.data ?? []) groupsByBadge.set(group.quest_version_badge_id, [...(groupsByBadge.get(group.quest_version_badge_id) ?? []), group])
    const conditionsByGroup = new Map<string, NonNullable<typeof conditionResult.data>>()
    for (const condition of conditionResult.data ?? []) conditionsByGroup.set(condition.condition_group_id, [...(conditionsByGroup.get(condition.condition_group_id) ?? []), condition])
    const challengeByLink = new Map((challengesResult.data ?? []).map((row) => [row.id, row.challenge_version_id]))
    const locationByLink = new Map((locationsResult.data ?? []).map((row) => [row.id, row.location_version_id]))
    const challengeLocations = Object.fromEntries((challengesResult.data ?? []).map((row) => [
      row.challenge_version_id,
      (locationsResult.data ?? []).find((location) => location.id === row.quest_version_location_id)?.location_version_id ?? '',
    ]))
    setForm({
      questId: quest.id, versionId: version.id,
      title: translationResult.data?.title ?? '', description: translationResult.data?.description ?? '',
      introduction: translationResult.data?.introduction ?? '', instructions: translationResult.data?.starting_instructions ?? '',
      accessCode: codeResult.data?.access_code ?? '', allowQr: settingsResult.data?.allow_qr ?? true,
      allowManual: settingsResult.data?.allow_manual ?? true,
      duration: version.estimated_duration_minutes?.toString() ?? '', locationIds, challengeIds,
      coverMediaId: version.cover_media_id,
      challengeLocations,
      optionalChallengeIds: (challengesResult.data ?? []).filter((row) => !row.is_mandatory).map((row) => row.challenge_version_id),
      profileIds: (profileResult.data ?? []).map((row) => row.profile_character_version_id),
      badgeConfigs: (badgeLinksResult.data ?? []).map((link) => {
        const group = groupsByBadge.get(link.id)?.[0]
        const conditions = group ? conditionsByGroup.get(group.id) ?? [] : []
        return { badgeVersionId: link.badge_version_id, matchMode: (group?.match_mode ?? 'all') as 'all' | 'any', conditions: conditions.map((condition) => ({ conditionType: condition.condition_type, targetCount: condition.target_count?.toString() ?? '1', challengeVersionId: challengeByLink.get(condition.quest_version_challenge_id ?? '') ?? '', locationVersionId: locationByLink.get(condition.quest_version_location_id ?? '') ?? '', characteristicId: condition.characteristic_id ?? '', minimumScore: condition.minimum_score?.toString() ?? '' })) }
      }),
      progression: (challengesResult.data ?? []).some((row) => !row.starts_unlocked) ? 'sequential' : 'free',
      fallbackProfileId: profileResult.data?.find((row) => row.is_fallback)?.profile_character_version_id ?? '',
    })
    setError('')
    setNotice('')
    return true
  }

  async function createQuest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form) return
    if (!form.locationIds.length || !form.challengeIds.length || !form.challengeIds.some((id) => !form.optionalChallengeIds.includes(id)) || !form.fallbackProfileId || !form.profileIds.includes(form.fallbackProfileId)) {
      setError(adminNl.emptySelection)
      return
    }
    const code = form.accessCode.trim().toLowerCase()
    if (!/^[a-z0-9][a-z0-9-]{2,31}$/.test(code)) {
      setError(adminNl.accessCodeError)
      return
    }
    if (!form.allowQr && !form.allowManual) {
      setError(adminNl.saveError)
      return
    }
    if (form.badgeConfigs.some((config) => config.conditions.length === 0 || config.conditions.some((item) =>
      ((item.conditionType === 'challenge_count' || item.conditionType === 'location_count') && Number(item.targetCount) < 1) ||
      (item.conditionType === 'specific_challenge' && !form.challengeIds.includes(item.challengeVersionId)) ||
      (item.conditionType === 'specific_location' && !form.locationIds.includes(item.locationVersionId)) ||
      (item.conditionType === 'characteristic_minimum' && (!item.characteristicId || item.minimumScore === ''))))) {
      setError(adminNl.badgeConditionError)
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    const client = getSupabaseClient()
    let questId: string | undefined
    try {
      const { data: authData } = await client.auth.getUser()
      let versionId = form.versionId
      if (form.questId && versionId) {
        questId = form.questId
        const [{ error: accessError }, { data: existingCode, error: codeReadError }] = await Promise.all([
          client.from('quest_access_settings').update({ allow_qr: form.allowQr, allow_manual: form.allowManual }).eq('quest_id', questId),
          client.from('quest_access_codes').select('id').eq('quest_id', questId).eq('is_active', true).maybeSingle(),
        ])
        if (accessError || codeReadError) throw accessError ?? codeReadError
        const codeResult = existingCode
          ? await client.from('quest_access_codes').update({ access_code: code }).eq('id', existingCode.id)
          : await client.from('quest_access_codes').insert({ quest_id: questId, access_code: code })
        if (codeResult.error) throw codeResult.error
        const { error: versionError } = await client.from('quest_versions').update({
          estimated_duration_minutes: form.duration ? Number(form.duration) : null, cover_media_id: form.coverMediaId,
        }).eq('id', versionId)
        if (versionError) throw versionError
        const { error: translationError } = await client.from('quest_version_translations').upsert({
          quest_version_id: versionId, language_code: 'nl', title: form.title.trim(),
          description: form.description.trim(), introduction: form.introduction.trim(),
          starting_instructions: form.instructions.trim(),
        }, { onConflict: 'quest_version_id,language_code' })
        if (translationError) throw translationError
        const { error: prerequisiteError } = await client.from('challenge_prerequisites').delete().eq('quest_version_id', versionId)
        if (prerequisiteError) throw prerequisiteError
        const { error: badgesError } = await client.from('quest_version_badges').delete().eq('quest_version_id', versionId)
        if (badgesError) throw badgesError
        const { error: challengeError } = await client.from('quest_version_challenges').delete().eq('quest_version_id', versionId)
        if (challengeError) throw challengeError
        const { error: locationError } = await client.from('quest_version_locations').delete().eq('quest_version_id', versionId)
        if (locationError) throw locationError
        const { error: profileError } = await client.from('quest_version_profile_rules').delete().eq('quest_version_id', versionId)
        if (profileError) throw profileError
      } else {
        const { data: quest, error: questError } = await client.from('quests').insert({
          quest_key: uniqueSlug(form.title, items.map((item) => item.quest_key)), created_by: authData.user?.id,
        }).select('id').single()
        if (questError) throw questError
        questId = quest.id
        const { error: accessError } = await client.from('quest_access_settings').insert({
          quest_id: questId, allow_qr: form.allowQr, allow_manual: form.allowManual,
        })
        if (accessError) throw accessError
        const { error: codeError } = await client.from('quest_access_codes').insert({ quest_id: questId, access_code: code })
        if (codeError) throw codeError
        const { data: questVersion, error: versionError } = await client.from('quest_versions').insert({
          quest_id: questId, version_number: 1,
          estimated_duration_minutes: form.duration ? Number(form.duration) : null,
          cover_media_id: form.coverMediaId,
          created_by: authData.user?.id,
        }).select('id').single()
        if (versionError) throw versionError
        versionId = questVersion.id
        const { error: translationError } = await client.from('quest_version_translations').insert({
          quest_version_id: versionId, language_code: 'nl', title: form.title.trim(),
          description: form.description.trim(), introduction: form.introduction.trim(),
          starting_instructions: form.instructions.trim(),
        })
        if (translationError) throw translationError
      }
      if (!versionId) throw new Error(adminNl.saveError)

      const locationLinks = await client.from('quest_version_locations').insert(
        form.locationIds.map((locationVersionId, index) => ({ quest_version_id: versionId, location_version_id: locationVersionId, display_order: index + 1 })),
      ).select('id,location_version_id')
      if (locationLinks.error || !locationLinks.data) throw locationLinks.error ?? new Error(adminNl.saveError)
      const locationLinkByVersion = new Map(locationLinks.data.map((link) => [link.location_version_id, link.id]))
      const challengeLinks = await client.from('quest_version_challenges').insert(
        form.challengeIds.map((challengeVersionId, index) => ({
          quest_version_id: versionId,
          challenge_version_id: challengeVersionId,
          quest_version_location_id: locationLinkByVersion.get(form.challengeLocations[challengeVersionId] ?? form.locationIds[0]) ?? null,
          display_order: index + 1,
        is_mandatory: !form.optionalChallengeIds.includes(challengeVersionId),
          starts_unlocked: form.progression === 'free' || index === 0,
        })),
      ).select('id,display_order,challenge_version_id')
      if (challengeLinks.error || !challengeLinks.data) throw challengeLinks.error ?? new Error(adminNl.saveError)
      const challengeLinkByVersion = new Map(challengeLinks.data.map((link) => [link.challenge_version_id, link.id]))
      if (form.progression === 'sequential') {
        const ordered = [...challengeLinks.data].sort((a, b) => a.display_order - b.display_order)
        if (ordered.length > 1) {
          const { error: prerequisiteError } = await client.from('challenge_prerequisites').insert(
            ordered.slice(1).map((challenge, index) => ({
              quest_version_id: versionId!, quest_version_challenge_id: challenge.id,
              prerequisite_challenge_id: ordered[index].id,
            })),
          )
          if (prerequisiteError) throw prerequisiteError
        }
      }
      const profileLinkRows = form.profileIds.map((profileId, index) => ({
        quest_version_id: versionId!, profile_character_version_id: profileId,
        display_priority: index, is_fallback: profileId === form.fallbackProfileId,
      }))
      const { error: profileError } = await client.from('quest_version_profile_rules').insert(profileLinkRows)
      if (profileError) throw profileError
      const questProfileRules = profileRules.filter((rule) => form.profileIds.includes(rule.profile_character_version_id))
      if (questProfileRules.length) {
        const { error: profileTraitError } = await client.from('quest_version_profile_characteristics').insert(
          questProfileRules.map((rule) => ({ quest_version_id: versionId!, profile_character_version_id: rule.profile_character_version_id, characteristic_id: rule.characteristic_id, weight: rule.weight, minimum_normalized_score: rule.minimum_normalized_score })),
        )
        if (profileTraitError) throw profileTraitError
      }
      if (form.badgeConfigs.length) {
        const { data: badgeLinks, error: badgeLinksError } = await client.from('quest_version_badges').insert(form.badgeConfigs.map((item, index) => ({ quest_version_id: versionId!, badge_version_id: item.badgeVersionId, display_order: index + 1 }))).select('id,badge_version_id')
        if (badgeLinksError || !badgeLinks) throw badgeLinksError ?? new Error(adminNl.saveError)
        const groups = await client.from('badge_condition_groups').insert(badgeLinks.map((link, index) => ({ quest_version_id: versionId!, quest_version_badge_id: link.id, match_mode: form.badgeConfigs[index].matchMode, display_order: index + 1 }))).select('id,quest_version_badge_id')
        if (groups.error || !groups.data) throw groups.error ?? new Error(adminNl.saveError)
        const groupByBadge = new Map(groups.data.map((group) => [group.quest_version_badge_id, group.id]))
        const conditionRows = form.badgeConfigs.flatMap((config, index) => config.conditions.map((item) => ({
          quest_version_id: versionId!, condition_group_id: groupByBadge.get(badgeLinks[index].id)!, condition_type: item.conditionType,
          target_count: item.conditionType === 'challenge_count' || item.conditionType === 'location_count' ? Number(item.targetCount) : null,
          quest_version_challenge_id: item.conditionType === 'specific_challenge' ? challengeLinkByVersion.get(item.challengeVersionId) ?? null : null,
          quest_version_location_id: item.conditionType === 'specific_location' ? locationLinkByVersion.get(item.locationVersionId) ?? null : null,
          characteristic_id: item.conditionType === 'characteristic_minimum' ? item.characteristicId : null,
          minimum_score: item.conditionType === 'characteristic_minimum' ? Number(item.minimumScore) : null,
        })))
        const { error: conditionsError } = await client.from('badge_conditions').insert(conditionRows)
        if (conditionsError) throw conditionsError
      }
      setForm(null)
      setNotice(form.questId ? adminNl.questUpdated : adminNl.questSaved)
      await load()
    } catch (caught) {
      if (questId && !form.questId) await client.from('quests').delete().eq('id', questId)
      setError(caught instanceof Error ? caught.message : adminNl.saveError)
    } finally {
      setSaving(false)
    }
  }

  async function publish(version: QuestVersion) {
    setError('')
    const { error: publishError } = await getSupabaseClient().rpc('publish_quest_version', { _quest_version_id: version.id })
    if (publishError) setError(publishError.message)
    else { setNotice(adminNl.questPublished); await load() }
  }

  async function editAsNewVersion(quest: QuestEntry, version: QuestVersion) {
    setError('')
    setNotice('')
    const { data: versionId, error: copyError } = await getSupabaseClient().rpc('duplicate_quest_version', { _quest_version_id: version.id })
    if (copyError || !versionId) {
      setError(copyError?.message ?? adminNl.saveError)
      return
    }
    const nextVersion = Math.max(...quest.versions.map((item) => item.version_number), 0) + 1
    const opened = await editDraft(quest, { ...version, id: versionId, version_number: nextVersion, status: 'draft' })
    if (!opened) return
    setNotice(adminNl.questVersionCopied)
    await load()
  }

  async function deleteQuest() {
    if (!deleteTarget) return
    setDeleteError('')
    setDeleting(true)
    try {
      const { error: deleteResult } = await getSupabaseClient().from('quests').delete().eq('id', deleteTarget.id)
      if (deleteResult) {
        setDeleteError(deleteResult.message)
        return
      }
      setDeleteTarget(null)
      setNotice(adminNl.questDeleted)
      await load()
    } catch (caught) {
      setDeleteError(caught instanceof Error ? caught.message : adminNl.saveError)
    } finally {
      setDeleting(false)
    }
  }

  async function unpublish(questId: string) {
    setError('')
    const { error: updateError } = await getSupabaseClient().from('quests').update({ is_published: false }).eq('id', questId)
    if (updateError) setError(updateError.message)
    else { setNotice(adminNl.questUnpublished); await load() }
  }

  async function duplicateQuest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!duplicate) return
    const code = duplicate.accessCode.trim().toLowerCase()
    if (!/^[a-z0-9][a-z0-9-]{2,31}$/.test(code)) { setError(adminNl.accessCodeError); return }
    const { error: duplicateError } = await getSupabaseClient().rpc('duplicate_quest', {
      _source_quest_id: duplicate.questId, _new_quest_key: uniqueSlug(duplicate.name, items.map((item) => item.quest_key)), _new_access_code: code || undefined,
    })
    if (duplicateError) setError(duplicateError.message)
    else { setDuplicate(null); setNotice(adminNl.questDuplicated); await load() }
  }

  async function exportVersion(quest: QuestEntry, version: QuestVersion) {
    setError('')
    try {
      const pack = await exportQuestPackage(getSupabaseClient(), quest.id, version.id)
      const blob = new Blob([`${JSON.stringify(pack, null, 2)}\n`], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `quest-${slugify(quest.quest_key)}-v${version.version_number}.json`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 0)
      setNotice(adminNl.questPackageExported)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : adminNl.questPackageExportError)
    }
  }

  async function importPackage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      setError(adminNl.questPackageTooLarge)
      return
    }
    setImporting(true)
    setError('')
    setNotice('')
    try {
      const pack = parseQuestPackage(JSON.parse(await file.text()))
      const result = await importQuestPackage(getSupabaseClient(), pack, profiles, profileRules)
      await load()
      setNotice(`${adminNl.questPackageImported} ${adminNl.importedAccessCode}: ${result.accessCode}`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : adminNl.questPackageImportError)
    } finally {
      setImporting(false)
    }
  }

  async function showPreview(version: QuestVersion) {
    const client = getSupabaseClient()
    const [translationResult, locationsResult, challengesResult] = await Promise.all([
      client.from('quest_version_translations').select('title,description,introduction').eq('quest_version_id', version.id).eq('language_code', 'nl').maybeSingle(),
      client.from('quest_version_locations').select('id,location_version_id').eq('quest_version_id', version.id).order('display_order'),
      client.from('quest_version_challenges').select('id,challenge_version_id').eq('quest_version_id', version.id).order('display_order'),
    ])
    if (translationResult.error || locationsResult.error || challengesResult.error) { setError(adminNl.loadError); return }
    const locationVersionIds = (locationsResult.data ?? []).map((row) => row.location_version_id)
    const challengeVersionIds = (challengesResult.data ?? []).map((row) => row.challenge_version_id)
    const [locationTranslations, challengeTranslations] = await Promise.all([
      locationVersionIds.length
        ? client.from('location_version_translations').select('location_version_id,name').eq('language_code', 'nl').in('location_version_id', locationVersionIds)
        : Promise.resolve({ data: [], error: null }),
      challengeVersionIds.length
        ? client.from('challenge_translations').select('challenge_version_id,question').eq('language_code', 'nl').in('challenge_version_id', challengeVersionIds)
        : Promise.resolve({ data: [], error: null }),
    ])
    if (locationTranslations.error || challengeTranslations.error) { setError(adminNl.loadError); return }
    const locationNameById = new Map((locationTranslations.data ?? []).map((row) => [row.location_version_id, row.name]))
    const challengeQuestionById = new Map((challengeTranslations.data ?? []).map((row) => [row.challenge_version_id, row.question]))
    setPreview({
      title: translationResult.data?.title ?? '',
      introduction: translationResult.data?.introduction ?? '',
      description: translationResult.data?.description ?? '',
      locations: locationVersionIds.map((id) => locationNameById.get(id) ?? locationLabel.get(id) ?? adminNl.locationName),
      challenges: challengeVersionIds.map((id) => challengeQuestionById.get(id) ?? challengeLabel.get(id) ?? adminNl.question),
    })
  }

  return (
    <section className="admin-page-content">
      <div className="page-heading">
        <div><p className="eyebrow">Museum de Locht</p><h1>{adminNl.quests}</h1></div>
        <div className="row-actions">
          <input ref={importInput} type="file" accept="application/json,.json" hidden onChange={(event) => void importPackage(event)} />
          <button className="button button-secondary" disabled={loading || importing} onClick={() => importInput.current?.click()}><Upload size={16} aria-hidden="true" />{importing ? adminNl.importingQuestPackage : adminNl.importQuestPackage}</button>
          <button className="button button-primary" onClick={() => { setForm({ ...emptyForm, profileIds: profiles.map((profile) => profile.id) }); setError(''); setNotice('') }}><Plus size={17} aria-hidden="true" />{adminNl.createQuest}</button>
        </div>
      </div>
      <p className="muted-copy">{adminNl.questPackageLimitations}</p>
      {error && <p className="notice notice-error" role="alert">{error}</p>}
      {notice && <p className="notice notice-success" role="status">{notice}</p>}
      {form && (
        <form className="admin-panel admin-form-grid" onSubmit={createQuest}>
          <div className="panel-heading"><h2>{form.questId ? adminNl.editDraft : adminNl.createQuest}</h2></div>
          <div className="form-two-column">
            <label>{adminNl.questTitle}<input required maxLength={160} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
            <label>{adminNl.questNumberOrWord}<input required minLength={3} maxLength={32} pattern="[a-zA-Z0-9][a-zA-Z0-9-]{2,31}" value={form.accessCode} onChange={(e) => setForm({ ...form, accessCode: e.target.value })} /></label>
            <label>{adminNl.estimatedMinutes}<input type="number" min="1" max="1440" value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} /></label>
          </div>
          <fieldset className="choice-fieldset"><legend>{adminNl.accessMethods}</legend>
            <label className="check-line"><input type="checkbox" checked={form.allowQr} onChange={(e) => setForm({ ...form, allowQr: e.target.checked })} />{adminNl.qrMethod}</label>
            <label className="check-line"><input type="checkbox" checked={form.allowManual} onChange={(e) => setForm({ ...form, allowManual: e.target.checked })} />{adminNl.manualMethod}</label>
          </fieldset>
          <label>{adminNl.description}<textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
          <label>{adminNl.introduction}<textarea rows={3} value={form.introduction} onChange={(e) => setForm({ ...form, introduction: e.target.value })} /></label>
          <label>{adminNl.startingInstructions}<textarea rows={2} value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} /></label>
          <MediaAssetField kind="image" label={adminNl.questCover} mediaId={form.coverMediaId} onChange={(coverMediaId) => setForm({ ...form, coverMediaId })} />
          <fieldset className="choice-fieldset"><legend>{adminNl.participatingLocations}</legend>
            {locations.length === 0 ? <p className="muted-copy">{adminNl.noPublishedLocations}</p> : locations.map((location) => (
              <label className="check-line" key={location.id}><input type="checkbox" checked={form.locationIds.includes(location.id)} onChange={() => toggleLocation(location.id)} />{location.label}</label>
            ))}
          </fieldset>
          <fieldset className="choice-fieldset"><legend>{adminNl.selectedChallenges}</legend>
            {challenges.length === 0 ? <p className="muted-copy">{adminNl.noPublishedChallenges}</p> : challenges.map((challenge) => (
              <div className="challenge-choice" key={challenge.id}>
                <label className="check-line"><input type="checkbox" checked={form.challengeIds.includes(challenge.id)} onChange={() => toggleChallenge(challenge.id)} />{challenge.label}</label>
                {form.challengeIds.includes(challenge.id) && <>
                  <label className="check-line"><input type="checkbox" checked={!form.optionalChallengeIds.includes(challenge.id)} onChange={(e) => setForm({ ...form, optionalChallengeIds: e.target.checked ? form.optionalChallengeIds.filter((id) => id !== challenge.id) : [...form.optionalChallengeIds, challenge.id] })} />{adminNl.mandatoryChallenge}</label>
                  <label className="compact-select">{adminNl.assignLocation}
                    <select value={form.challengeLocations[challenge.id] ?? form.locationIds[0] ?? ''} onChange={(e) => setForm({ ...form, challengeLocations: { ...form.challengeLocations, [challenge.id]: e.target.value } })}>
                      {form.locationIds.map((id) => <option key={id} value={id}>{locationLabel.get(id)}</option>)}
                    </select>
                  </label>
                </>}
              </div>
            ))}
          </fieldset>
          <fieldset className="choice-fieldset"><legend>{adminNl.badges}</legend>
            {badgeChoices.length === 0 ? <p className="muted-copy">{adminNl.noBadges}</p> : badgeChoices.map((badge) => {
              const config = form.badgeConfigs.find((item) => item.badgeVersionId === badge.id)
              return <div className="badge-config" key={badge.id}>
                <label className="check-line"><input type="checkbox" checked={Boolean(config)} onChange={(e) => setForm({ ...form, badgeConfigs: e.target.checked ? [...form.badgeConfigs, { badgeVersionId: badge.id, matchMode: 'all', conditions: [emptyBadgeCondition()] }] : form.badgeConfigs.filter((item) => item.badgeVersionId !== badge.id) })} />{badge.label} <span className="muted-copy">{badgeCategoryName(badge.category)}</span></label>
                {config && <div className="badge-rule-fields">
                  <label>{adminNl.badgeGroupMode}<select value={config.matchMode} onChange={(e) => updateBadgeConfig(badge.id, { matchMode: e.target.value as 'all' | 'any' })}><option value="all">{adminNl.matchAllConditions}</option><option value="any">{adminNl.matchAnyCondition}</option></select></label>
                  {config.conditions.map((condition, conditionIndex) => <div className="badge-condition-editor" key={conditionIndex}>
                    <div className="form-two-column">
                      <label>{adminNl.badgeCondition}<select value={condition.conditionType} onChange={(e) => updateBadgeCondition(badge.id, conditionIndex, { conditionType: e.target.value as Enums<'badge_condition_type'> })}>
                        <option value="challenge_count">{adminNl.challengeCountCondition}</option><option value="location_count">{adminNl.locationCountCondition}</option><option value="all_required_challenges">{adminNl.allChallengesCondition}</option><option value="specific_challenge">{adminNl.specificChallengeCondition}</option><option value="specific_location">{adminNl.specificLocationCondition}</option><option value="characteristic_minimum">{adminNl.characteristicCondition}</option>
                      </select></label>
                      {(condition.conditionType === 'challenge_count' || condition.conditionType === 'location_count') && <label>{adminNl.targetCount}<input type="number" min="1" value={condition.targetCount} onChange={(e) => updateBadgeCondition(badge.id, conditionIndex, { targetCount: e.target.value })} /></label>}
                      {condition.conditionType === 'specific_challenge' && <label>{adminNl.specificChallengeCondition}<select value={condition.challengeVersionId} onChange={(e) => updateBadgeCondition(badge.id, conditionIndex, { challengeVersionId: e.target.value })}><option value="">—</option>{form.challengeIds.map((id) => <option key={id} value={id}>{challenges.find((item) => item.id === id)?.label ?? adminNl.question}</option>)}</select></label>}
                      {condition.conditionType === 'specific_location' && <label>{adminNl.specificLocationCondition}<select value={condition.locationVersionId} onChange={(e) => updateBadgeCondition(badge.id, conditionIndex, { locationVersionId: e.target.value })}><option value="">—</option>{form.locationIds.map((id) => <option key={id} value={id}>{locationLabel.get(id) ?? adminNl.locationName}</option>)}</select></label>}
                      {condition.conditionType === 'characteristic_minimum' && <><label>{adminNl.characteristicName}<select value={condition.characteristicId} onChange={(e) => updateBadgeCondition(badge.id, conditionIndex, { characteristicId: e.target.value })}><option value="">—</option>{characteristics.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>{adminNl.minimumScore}<input type="number" min="0" step="0.1" value={condition.minimumScore} onChange={(e) => updateBadgeCondition(badge.id, conditionIndex, { minimumScore: e.target.value })} /></label></>}
                    </div>
                    {config.conditions.length > 1 && <button type="button" className="button button-quiet button-small" onClick={() => updateBadgeConfig(badge.id, { conditions: config.conditions.filter((_, i) => i !== conditionIndex) })}>{adminNl.remove}</button>}
                  </div>)}
                  <button type="button" className="button button-secondary button-small" onClick={() => updateBadgeConfig(badge.id, { conditions: [...config.conditions, emptyBadgeCondition()] })}><Plus size={14} />{adminNl.addBadgeCondition}</button>
                </div>}
              </div>
            })}
          </fieldset>
          <label>{adminNl.progression}<select value={form.progression} onChange={(e) => setForm({ ...form, progression: e.target.value as QuestForm['progression'] })}><option value="free">{adminNl.freeProgression}</option><option value="sequential">{adminNl.sequentialProgression}</option></select></label>
          <fieldset className="choice-fieldset"><legend>{adminNl.profileCandidates}</legend>{profiles.length === 0 ? <p className="muted-copy">{adminNl.noProfileVersions}</p> : profiles.map((profile) => <label className="check-line" key={profile.id}><input type="checkbox" checked={form.profileIds.includes(profile.id)} onChange={(e) => setForm({ ...form, profileIds: e.target.checked ? [...form.profileIds, profile.id] : form.profileIds.filter((id) => id !== profile.id), fallbackProfileId: !e.target.checked && form.fallbackProfileId === profile.id ? '' : form.fallbackProfileId })} />{profile.label}</label>)}</fieldset>
          <label>{adminNl.fallbackCharacter}<select required value={form.fallbackProfileId} onChange={(e) => setForm({ ...form, fallbackProfileId: e.target.value, profileIds: form.profileIds.includes(e.target.value) ? form.profileIds : [...form.profileIds, e.target.value] })}><option value="">—</option>{profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.label}</option>)}</select></label>
          {profiles.length === 0 && <p className="muted-copy">{adminNl.noProfileVersions}</p>}
          <div className="form-actions"><button className="button button-primary" disabled={saving}>{saving ? adminNl.saving : adminNl.saveDraft}</button><button type="button" className="button button-quiet" onClick={() => setForm(null)}>{adminNl.cancel}</button></div>
        </form>
      )}

      {loading ? <div className="admin-panel"><p>{adminNl.loading}</p></div> : items.length === 0 ? <div className="admin-panel empty-state">{adminNl.noQuests}</div> : (
        <div className="admin-panel content-list">
          {items.map((quest) => (
            <article className="content-list-item" key={quest.id}>
              <div className="content-list-title">
                <div><h2>{quest.versions[0]?.translation?.title ?? quest.quest_key}</h2><code>{quest.quest_key}</code></div>
                <span className={`status-badge ${quest.is_published ? 'status-published' : 'status-draft'}`}>{quest.is_published ? adminNl.available : adminNl.unavailable}</span>
                <button className="icon-button" title={adminNl.deleteQuest} aria-label={adminNl.deleteQuest} onClick={() => { setDeleteTarget({ id: quest.id, title: quest.versions[0]?.translation?.title ?? quest.quest_key }); setDeleteError('') }}><Trash2 size={16} /></button>
              </div>
              <div className="version-list">
                {quest.versions.map((version) => (
                  <div className="version-row" key={version.id}>
                    <span><span className={`status-dot status-${version.status}`} />{adminNl.version} {version.version_number} · {statusText(version.status)}{version.accessCode ? ` · ${version.accessCode}` : ''}</span>
                    <div className="row-actions">
                      <button className="icon-button" title={adminNl.preview} onClick={() => void showPreview(version)}><Eye size={16} /></button>
                      <button className="icon-button" title={adminNl.exportQuestPackage} aria-label={`${adminNl.exportQuestPackage}: ${version.translation?.title ?? quest.quest_key}`} onClick={() => void exportVersion(quest, version)}><Download size={16} /></button>
                      <button className="icon-button" title={adminNl.duplicate} onClick={() => setDuplicate({ questId: quest.id, name: version.translation?.title || adminNl.questTitle, accessCode: '' })}><Copy size={16} /></button>
                      {version.status === 'draft' && <>
                        <button className="icon-button" title={adminNl.editDraft} onClick={() => void editDraft(quest, version)}><Edit3 size={16} /></button>
                        <button className="button button-small button-secondary" onClick={() => void publish(version)}><Check size={15} />{adminNl.publish}</button>
                      </>}
                      {quest.current_published_version_id === version.id && <button className="button button-small button-secondary" title={adminNl.editAsNewVersion} onClick={() => void editAsNewVersion(quest, version)}><RotateCw size={14} />{adminNl.editAsNewVersion}</button>}
                    </div>
                  </div>
                ))}
              </div>
              {quest.is_published && <button className="button button-quiet row-end" onClick={() => void unpublish(quest.id)}><X size={15} />{adminNl.unpublish}</button>}
            </article>
          ))}
        </div>
      )}

      {duplicate && <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setDuplicate(null) }}>
        <form className="admin-modal admin-form-grid" onSubmit={duplicateQuest}>
          <h2>{adminNl.duplicateQuestTitle}</h2>
          <label>{adminNl.duplicateAccessCode}<input required minLength={3} maxLength={32} pattern="[a-zA-Z0-9][a-zA-Z0-9-]{2,31}" value={duplicate.accessCode} onChange={(e) => setDuplicate({ ...duplicate, accessCode: e.target.value })} /></label>
          <div className="form-actions"><button className="button button-primary">{adminNl.duplicate}</button><button type="button" className="button button-quiet" onClick={() => setDuplicate(null)}>{adminNl.cancel}</button></div>
        </form>
      </div>}
      {deleteTarget && <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !deleting) setDeleteTarget(null) }}>
        <section className="admin-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-quest-title">
          <h2 id="delete-quest-title">{adminNl.deleteQuest}</h2>
          <p>{adminNl.confirmDeleteQuest}</p>
          <p><strong>{deleteTarget.title}</strong></p>
          {deleteError && <p className="notice notice-error" role="alert">{deleteError}</p>}
          <div className="form-actions"><button className="button button-danger" disabled={deleting} onClick={() => void deleteQuest()}>{deleting ? adminNl.deleting : adminNl.deleteQuest}</button><button className="button button-quiet" disabled={deleting} onClick={() => setDeleteTarget(null)}>{adminNl.cancel}</button></div>
        </section>
      </div>}
      {preview && <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setPreview(null) }}>
        <section className="admin-modal preview-modal" aria-labelledby="preview-title">
          <div className="panel-heading"><h2 id="preview-title">{adminNl.previewTitle}</h2><button className="icon-button" onClick={() => setPreview(null)} title={adminNl.close}><X size={18} /></button></div>
          <h3>{preview.title}</h3><p>{preview.introduction}</p><p>{preview.description}</p>
          <h4>{adminNl.participatingLocations}</h4>{preview.locations.length ? <ul>{preview.locations.map((name, i) => <li key={`${name}-${i}`}>{name}</li>)}</ul> : <p className="muted-copy">{adminNl.previewNoLocations}</p>}
          <h4>{adminNl.selectedChallenges}</h4>{preview.challenges.length ? <ol>{preview.challenges.map((question, i) => <li key={`${question}-${i}`}>{question}</li>)}</ol> : <p className="muted-copy">{adminNl.previewNoChallenges}</p>}
          <p className="muted-copy">{adminNl.preview} · {adminNl.noStats}</p>
        </section>
      </div>}
    </section>
  )
}

async function buildLabels(
  client: ReturnType<typeof getSupabaseClient>,
  records: { id: string }[],
  kind: 'location' | 'challenge' | 'profile',
) {
  if (!records.length) return { data: [] as { id: string; label: string }[], error: null }
  if (kind === 'location') {
    const { data: translations, error } = await client.from('location_version_translations').select('location_version_id,language_code,name').in('location_version_id', records.map((record) => record.id))
    const transMap = new Map<string, string>()
    for (const row of translations ?? []) if (row.name.trim() && (row.language_code === 'nl' || !transMap.has(row.location_version_id))) transMap.set(row.location_version_id, row.name)
    return { data: records.map((record) => ({ id: record.id, label: transMap.get(record.id) || adminNl.locationName })), error }
  }
  if (kind === 'challenge') {
    const { data: translations, error } = await client.from('challenge_translations').select('challenge_version_id,language_code,question').in('challenge_version_id', records.map((record) => record.id))
    const transMap = new Map<string, string>()
    for (const row of translations ?? []) if (row.question.trim() && (row.language_code === 'nl' || !transMap.has(row.challenge_version_id))) transMap.set(row.challenge_version_id, row.question)
    return { data: records.map((record) => ({ id: record.id, label: transMap.get(record.id) || adminNl.question })), error }
  }
  const { data: translations, error } = await client.from('profile_character_translations').select('profile_character_version_id,language_code,title').in('profile_character_version_id', records.map((record) => record.id))
  const transMap = new Map<string, string>()
  for (const row of translations ?? []) if (row.title.trim() && (row.language_code === 'nl' || !transMap.has(row.profile_character_version_id))) transMap.set(row.profile_character_version_id, row.title)
  return { data: records.map((record) => ({ id: record.id, label: transMap.get(record.id) || adminNl.profileTitle })), error }
}

function statusText(status: string) {
  if (status === 'published') return adminNl.published
  if (status === 'archived') return adminNl.archived
  return adminNl.draft
}

function badgeCategoryName(category: Enums<'badge_category'>) {
  if (category === 'challenge') return adminNl.challengeBadge
  if (category === 'location') return adminNl.locationBadge
  if (category === 'quest_completion') return adminNl.questCompletionBadge
  return adminNl.specialBadge
}
