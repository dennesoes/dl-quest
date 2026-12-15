import type { Enums } from '../lib/database.types'
import type { getSupabaseClient } from '../lib/supabase'
import { slugify, uniqueSlug } from './utils'

type Client = ReturnType<typeof getSupabaseClient>

export type QuestPackage = {
  format: 'dl-quest'
  version: 1
  languageCode: 'nl'
  quest: {
    key: string
    title: string
    description: string
    introduction: string
    startingInstructions: string
    accessCode: string
    allowQr: boolean
    allowManual: boolean
    estimatedDurationMinutes: number | null
    locations: {
      key: string
      name: string
      description: string
      historicalBackground: string
      order: number
    }[]
    challenges: {
      key: string
      type: Enums<'challenge_type'>
      question: string
      introduction: string
      explanation: string
      order: number
      locationKey: string | null
      mandatory: boolean
      startsUnlocked: boolean
      prerequisiteKeys: string[]
      characteristicKeys: string[]
      answers: {
        key: string
        label: string
        feedback: string
        isCorrect: boolean | null
        points: number
        characteristicScores: Record<string, number>
      }[]
    }[]
  }
}

export async function exportQuestPackage(client: Client, questId: string, versionId: string): Promise<QuestPackage> {
  const [questResult, versionResult, translationResult, settingsResult, codeResult, locationLinksResult, challengeLinksResult, prerequisitesResult] = await Promise.all([
    client.from('quests').select('quest_key').eq('id', questId).single(),
    client.from('quest_versions').select('estimated_duration_minutes').eq('id', versionId).single(),
    client.from('quest_version_translations').select('*').eq('quest_version_id', versionId).eq('language_code', 'nl').maybeSingle(),
    client.from('quest_access_settings').select('allow_qr,allow_manual').eq('quest_id', questId).maybeSingle(),
    client.from('quest_access_codes').select('access_code').eq('quest_id', questId).eq('is_active', true).maybeSingle(),
    client.from('quest_version_locations').select('id,location_version_id,display_order').eq('quest_version_id', versionId).order('display_order'),
    client.from('quest_version_challenges').select('id,challenge_version_id,quest_version_location_id,display_order,is_mandatory,starts_unlocked').eq('quest_version_id', versionId).order('display_order'),
    client.from('challenge_prerequisites').select('quest_version_challenge_id,prerequisite_challenge_id').eq('quest_version_id', versionId),
  ])
  throwIfAnyError([questResult, versionResult, translationResult, settingsResult, codeResult, locationLinksResult, challengeLinksResult, prerequisitesResult])
  if (!questResult.data || !versionResult.data) throw new Error('The quest or version could not be found.')
  if (!translationResult.data) throw new Error('The quest version has no Dutch translation.')

  const locationVersionIds = (locationLinksResult.data ?? []).map((row) => row.location_version_id)
  const challengeVersionIds = (challengeLinksResult.data ?? []).map((row) => row.challenge_version_id)
  const [locationVersionsResult, challengeVersionsResult] = await Promise.all([
    locationVersionIds.length
      ? client.from('location_versions').select('id,location_id').in('id', locationVersionIds)
      : Promise.resolve({ data: [], error: null }),
    challengeVersionIds.length
      ? client.from('challenge_versions').select('id,challenge_id,challenge_type').in('id', challengeVersionIds)
      : Promise.resolve({ data: [], error: null }),
  ])
  throwIfAnyError([locationVersionsResult, challengeVersionsResult])
  const locationBaseIds = (locationVersionsResult.data ?? []).map((row) => row.location_id)
  const challengeBaseIds = (challengeVersionsResult.data ?? []).map((row) => row.challenge_id)
  const [locationBasesResult, locationTranslationsResult, challengeBasesResult, challengeTranslationsResult, answersResult, characteristicsResult] = await Promise.all([
    locationBaseIds.length ? client.from('museum_locations').select('id,location_key').in('id', locationBaseIds) : Promise.resolve({ data: [], error: null }),
    locationVersionIds.length ? client.from('location_version_translations').select('*').eq('language_code', 'nl').in('location_version_id', locationVersionIds) : Promise.resolve({ data: [], error: null }),
    challengeBaseIds.length ? client.from('challenges').select('id,challenge_key').in('id', challengeBaseIds) : Promise.resolve({ data: [], error: null }),
    challengeVersionIds.length ? client.from('challenge_translations').select('*').eq('language_code', 'nl').in('challenge_version_id', challengeVersionIds) : Promise.resolve({ data: [], error: null }),
    challengeVersionIds.length ? client.from('challenge_answers').select('*').in('challenge_version_id', challengeVersionIds).order('display_order') : Promise.resolve({ data: [], error: null }),
    challengeVersionIds.length ? client.from('challenge_version_characteristics').select('challenge_version_id,characteristic_id').in('challenge_version_id', challengeVersionIds) : Promise.resolve({ data: [], error: null }),
  ])
  throwIfAnyError([locationBasesResult, locationTranslationsResult, challengeBasesResult, challengeTranslationsResult, answersResult, characteristicsResult])
  const answerIds = (answersResult.data ?? []).map((answer) => answer.id)
  const characteristicIds = [...new Set((characteristicsResult.data ?? []).map((row) => row.characteristic_id))]
  const [answerTranslationsResult, answerScoresResult, characteristicBasesResult] = await Promise.all([
    answerIds.length ? client.from('answer_translations').select('*').eq('language_code', 'nl').in('answer_id', answerIds) : Promise.resolve({ data: [], error: null }),
    answerIds.length ? client.from('answer_characteristic_scores').select('answer_id,characteristic_id,score').in('answer_id', answerIds) : Promise.resolve({ data: [], error: null }),
    characteristicIds.length ? client.from('characteristics').select('id,characteristic_key').in('id', characteristicIds) : Promise.resolve({ data: [], error: null }),
  ])
  throwIfAnyError([answerTranslationsResult, answerScoresResult, characteristicBasesResult])

  const locationKeyByVersion = new Map((locationVersionsResult.data ?? []).map((row) => [
    row.id, (locationBasesResult.data ?? []).find((base) => base.id === row.location_id)?.location_key ?? '',
  ]))
  const locationTranslationByVersion = new Map((locationTranslationsResult.data ?? []).map((row) => [row.location_version_id, row]))
  const challengeVersionById = new Map((challengeVersionsResult.data ?? []).map((row) => [row.id, row]))
  const challengeKeyByVersion = new Map((challengeVersionsResult.data ?? []).map((row) => [
    row.id, (challengeBasesResult.data ?? []).find((base) => base.id === row.challenge_id)?.challenge_key ?? '',
  ]))
  const characteristicKeyById = new Map((characteristicBasesResult.data ?? []).map((row) => [row.id, row.characteristic_key]))
  const challengeTranslationByVersion = new Map((challengeTranslationsResult.data ?? []).map((row) => [row.challenge_version_id, row]))
  const answerTranslationById = new Map((answerTranslationsResult.data ?? []).map((row) => [row.answer_id, row]))
  const scoresByAnswer = new Map<string, Record<string, number>>()
  for (const score of answerScoresResult.data ?? []) {
    const key = characteristicKeyById.get(score.characteristic_id)
    if (key) scoresByAnswer.set(score.answer_id, { ...(scoresByAnswer.get(score.answer_id) ?? {}), [key]: score.score })
  }
  const answersByChallenge = new Map<string, NonNullable<typeof answersResult.data>>()
  for (const answer of answersResult.data ?? []) {
    answersByChallenge.set(answer.challenge_version_id, [...(answersByChallenge.get(answer.challenge_version_id) ?? []), answer])
  }
  const challengeKeyByLinkId = new Map((challengeLinksResult.data ?? []).map((link) => [link.id, challengeKeyByVersion.get(link.challenge_version_id) ?? '']))
  const locationKeyByLinkId = new Map((locationLinksResult.data ?? []).map((link) => [link.id, locationKeyByVersion.get(link.location_version_id) ?? '']))
  const prerequisiteKeysByChallenge = new Map<string, string[]>()
  for (const row of prerequisitesResult.data ?? []) {
    const challengeKey = challengeKeyByLinkId.get(row.quest_version_challenge_id)
    const prerequisiteKey = challengeKeyByLinkId.get(row.prerequisite_challenge_id)
    if (challengeKey && prerequisiteKey) prerequisiteKeysByChallenge.set(challengeKey, [...(prerequisiteKeysByChallenge.get(challengeKey) ?? []), prerequisiteKey])
  }

  return {
    format: 'dl-quest',
    version: 1,
    languageCode: 'nl',
    quest: {
      key: questResult.data.quest_key,
      title: translationResult.data.title,
      description: translationResult.data.description,
      introduction: translationResult.data.introduction,
      startingInstructions: translationResult.data.starting_instructions,
      accessCode: codeResult.data?.access_code ?? slugify(questResult.data.quest_key).slice(0, 32),
      allowQr: settingsResult.data?.allow_qr ?? true,
      allowManual: settingsResult.data?.allow_manual ?? true,
      estimatedDurationMinutes: versionResult.data.estimated_duration_minutes,
      locations: (locationLinksResult.data ?? []).map((link) => {
        const translation = locationTranslationByVersion.get(link.location_version_id)
        if (!translation) throw new Error(`Location ${locationKeyByVersion.get(link.location_version_id) ?? ''} has no Dutch translation.`)
        return {
          key: locationKeyByVersion.get(link.location_version_id) ?? '',
          name: translation.name,
          description: translation.description,
          historicalBackground: translation.historical_background,
          order: link.display_order,
        }
      }),
      challenges: (challengeLinksResult.data ?? []).map((link) => {
        const challenge = challengeVersionById.get(link.challenge_version_id)
        const translation = challengeTranslationByVersion.get(link.challenge_version_id)
        if (!challenge || !translation) throw new Error('A challenge in this quest is missing its version or Dutch translation.')
        const key = challengeKeyByVersion.get(link.challenge_version_id) ?? ''
        return {
          key,
          type: challenge.challenge_type,
          question: translation.question,
          introduction: translation.introduction,
          explanation: translation.historical_explanation,
          order: link.display_order,
          locationKey: link.quest_version_location_id ? locationKeyByLinkId.get(link.quest_version_location_id) ?? null : null,
          mandatory: link.is_mandatory,
          startsUnlocked: link.starts_unlocked,
          prerequisiteKeys: prerequisiteKeysByChallenge.get(key) ?? [],
          characteristicKeys: (characteristicsResult.data ?? [])
            .filter((row) => row.challenge_version_id === link.challenge_version_id)
            .map((row) => characteristicKeyById.get(row.characteristic_id))
            .filter((value): value is string => Boolean(value)),
          answers: (answersByChallenge.get(link.challenge_version_id) ?? []).map((answer) => {
            const translation = answerTranslationById.get(answer.id)
            if (!translation) throw new Error(`Answer ${answer.answer_key} has no Dutch translation.`)
            return {
              key: answer.answer_key,
              label: translation.label,
              feedback: translation.feedback,
              isCorrect: answer.is_correct,
              points: answer.points,
              characteristicScores: scoresByAnswer.get(answer.id) ?? {},
            }
          }),
        }
      }),
    },
  }
}

export function parseQuestPackage(value: unknown): QuestPackage {
  const root = record(value, 'Package')
  if (root.format !== 'dl-quest' || root.version !== 1 || root.languageCode !== 'nl') {
    throw new Error('Unsupported quest package. Expected dl-quest format version 1 in Dutch (nl).')
  }
  const quest = record(root.quest, 'Quest')
  const locations = array(quest.locations, 'Quest locations', 100).map((value, index) => {
    const location = record(value, `Location ${index + 1}`)
    return {
      key: packageKey(location.key, 'Location key'),
      name: nonEmptyText(location.name, 'Location name', 500),
      description: text(location.description, 'Location description', 20_000),
      historicalBackground: text(location.historicalBackground, 'Historical background', 20_000),
      order: integer(location.order, 'Location order', 1, 100),
    }
  })
  const challenges = array(quest.challenges, 'Quest challenges', 500).map((value, index) => {
    const challenge = record(value, `Challenge ${index + 1}`)
    const typeValue = challenge.type
    if (typeValue !== 'multiple_choice' && typeValue !== 'true_false' && typeValue !== 'dilemma') throw new Error(`Challenge ${index + 1} has an unsupported type.`)
    const type: Enums<'challenge_type'> = typeValue
    const answers = array(challenge.answers, `Challenge ${index + 1} answers`, 20).map((answerValue, answerIndex) => {
      const answer = record(answerValue, `Challenge ${index + 1}, answer ${answerIndex + 1}`)
      const isCorrect = answer.isCorrect
      if (isCorrect !== null && typeof isCorrect !== 'boolean') throw new Error('Answer isCorrect must be true, false, or null.')
      const scores = record(answer.characteristicScores ?? {}, 'Characteristic scores')
      const characteristicScores: Record<string, number> = {}
      for (const [key, score] of Object.entries(scores)) characteristicScores[packageKey(key, 'Characteristic key')] = integer(score, 'Characteristic score', 0, 3)
      return {
        key: packageKey(answer.key, 'Answer key'),
        label: nonEmptyText(answer.label, 'Answer label', 2_000),
        feedback: text(answer.feedback ?? '', 'Answer feedback', 5_000),
        isCorrect,
        points: integer(answer.points, 'Answer points', 0, 1_000_000),
        characteristicScores,
      }
    })
    if (answers.length < 2) throw new Error(`Challenge ${index + 1} must have at least two answers.`)
    if (type !== 'dilemma' && answers.filter((answer) => answer.isCorrect === true).length !== 1) {
      throw new Error(`Challenge ${index + 1} must have exactly one correct answer.`)
    }
    const locationKey = challenge.locationKey
    if (locationKey !== null && typeof locationKey !== 'string') throw new Error(`Challenge ${index + 1} locationKey must be a string or null.`)
    return {
      key: packageKey(challenge.key, 'Challenge key'),
      type,
      question: nonEmptyText(challenge.question, 'Challenge question', 20_000),
      introduction: text(challenge.introduction ?? '', 'Challenge introduction', 20_000),
      explanation: text(challenge.explanation ?? '', 'Challenge explanation', 20_000),
      order: integer(challenge.order, 'Challenge order', 1, 500),
      locationKey: locationKey as string | null,
      mandatory: boolean(challenge.mandatory, 'Challenge mandatory'),
      startsUnlocked: boolean(challenge.startsUnlocked, 'Challenge startsUnlocked'),
      prerequisiteKeys: array(challenge.prerequisiteKeys ?? [], 'Challenge prerequisites', 500).map((key) => packageKey(key, 'Prerequisite key')),
      characteristicKeys: array(challenge.characteristicKeys ?? [], 'Challenge characteristics', 100).map((key) => packageKey(key, 'Characteristic key')),
      answers,
    }
  })
  const locationKeys = uniqueKeys(locations.map((location) => location.key), 'location')
  const challengeKeys = uniqueKeys(challenges.map((challenge) => challenge.key), 'challenge')
  const prerequisiteGraph = new Map<string, string[]>()
  for (const challenge of challenges) {
    if (challenge.locationKey && !locationKeys.has(challenge.locationKey)) throw new Error(`Challenge "${challenge.key}" refers to missing location "${challenge.locationKey}".`)
    uniqueKeys(challenge.prerequisiteKeys, `prerequisite in ${challenge.key}`)
    uniqueKeys(challenge.characteristicKeys, `characteristic in ${challenge.key}`)
    if (challenge.type === 'dilemma' && challenge.answers.filter((answer) => answer.isCorrect === true).length > 1) {
      throw new Error(`Dilemma "${challenge.key}" can have at most one correct answer.`)
    }
    for (const key of challenge.prerequisiteKeys) {
      if (!challengeKeys.has(key) || key === challenge.key) throw new Error(`Challenge "${challenge.key}" has an invalid prerequisite "${key}".`)
    }
    prerequisiteGraph.set(challenge.key, challenge.prerequisiteKeys)
    uniqueKeys(challenge.answers.map((answer) => answer.key), `answer in ${challenge.key}`)
  }
  assertAcyclic(prerequisiteGraph)
  const accessCode = text(quest.accessCode, 'Access code', 32)
  if (!/^[a-z0-9][a-z0-9-]{2,31}$/i.test(accessCode)) throw new Error('Access code must contain 3–32 letters, numbers, or hyphens.')
  const allowQr = boolean(quest.allowQr, 'allowQr')
  const allowManual = boolean(quest.allowManual, 'allowManual')
  if (!allowQr && !allowManual) throw new Error('At least one quest access method must be enabled.')
  return {
    format: 'dl-quest',
    version: 1,
    languageCode: 'nl',
    quest: {
      key: packageKey(quest.key, 'Quest key'),
      title: nonEmptyText(quest.title, 'Quest title', 500),
      description: text(quest.description ?? '', 'Quest description', 20_000),
      introduction: text(quest.introduction ?? '', 'Quest introduction', 20_000),
      startingInstructions: text(quest.startingInstructions ?? '', 'Starting instructions', 20_000),
      accessCode,
      allowQr,
      allowManual,
      estimatedDurationMinutes: quest.estimatedDurationMinutes === null ? null : integer(quest.estimatedDurationMinutes, 'Estimated duration', 1, 1440),
      locations,
      challenges,
    },
  }
}

export async function importQuestPackage(
  client: Client,
  pack: QuestPackage,
  profiles: { id: string; label?: string }[],
  profileRules: { profile_character_version_id: string; characteristic_id: string; weight: number; minimum_normalized_score: number | null }[],
) {
  const sortedProfiles = [...profiles].sort((left, right) => (left.label ?? left.id).localeCompare(right.label ?? right.id))
  if (sortedProfiles.length === 0) throw new Error('Publish at least one profile before importing a quest.')
  if (pack.quest.locations.length === 0 || pack.quest.challenges.length === 0) throw new Error('The package must contain at least one location and one challenge.')
  if (!pack.quest.challenges.some((challenge) => challenge.mandatory)) throw new Error('The package must contain at least one mandatory challenge.')
  const userResult = await client.auth.getUser()
  if (userResult.error) throw userResult.error
  const [questKeys, locationKeys, challengeKeys, accessCodes, characteristicsResult] = await Promise.all([
    client.from('quests').select('quest_key'),
    client.from('museum_locations').select('location_key'),
    client.from('challenges').select('challenge_key'),
    client.from('quest_access_codes').select('access_code'),
    client.from('characteristics').select('id,characteristic_key').eq('is_active', true),
  ])
  throwIfAnyError([questKeys, locationKeys, challengeKeys, accessCodes, characteristicsResult])
  const userId = userResult.data.user?.id ?? null
  const usedQuestKeys = new Set((questKeys.data ?? []).map((row) => row.quest_key))
  const questKey = uniqueSlug(pack.quest.key || pack.quest.title, usedQuestKeys)
  const usedCodes = (accessCodes.data ?? []).map((row) => row.access_code)
  const accessCode = uniqueAccessCode(pack.quest.accessCode || pack.quest.title, usedCodes)
  const usedLocationKeys = new Set((locationKeys.data ?? []).map((row) => row.location_key))
  const usedChallengeKeys = new Set((challengeKeys.data ?? []).map((row) => row.challenge_key))
  const characteristicIdByKey = new Map((characteristicsResult.data ?? []).map((row) => [row.characteristic_key, row.id]))
  const locationKeyMap = new Map<string, string>()
  const challengeKeyMap = new Map<string, string>()
  const createdLocationIds: string[] = []
  const createdChallengeIds: string[] = []
  let createdQuestId: string | null = null

  try {
    const questResult = await client.from('quests').insert({ quest_key: questKey, created_by: userId }).select('id').single()
    if (questResult.error) throw questResult.error
    createdQuestId = questResult.data.id
    const settingsResult = await client.from('quest_access_settings').insert({ quest_id: createdQuestId, allow_qr: pack.quest.allowQr, allow_manual: pack.quest.allowManual })
    if (settingsResult.error) throw settingsResult.error
    const codeResult = await client.from('quest_access_codes').insert({ quest_id: createdQuestId, access_code: accessCode })
    if (codeResult.error) throw codeResult.error
    const versionResult = await client.from('quest_versions').insert({
      quest_id: createdQuestId, version_number: 1, estimated_duration_minutes: pack.quest.estimatedDurationMinutes, created_by: userId,
    }).select('id').single()
    if (versionResult.error) throw versionResult.error
    const versionId = versionResult.data.id
    const questTranslationResult = await client.from('quest_version_translations').insert({
      quest_version_id: versionId, language_code: pack.languageCode, title: pack.quest.title,
      description: pack.quest.description, introduction: pack.quest.introduction, starting_instructions: pack.quest.startingInstructions,
    })
    if (questTranslationResult.error) throw questTranslationResult.error

    const locationLinkRows: { quest_version_id: string; location_version_id: string; display_order: number }[] = []
    for (const location of pack.quest.locations) {
      const locationKey = uniqueSlug(location.key, usedLocationKeys)
      const base = await client.from('museum_locations').insert({
        location_key: locationKey, created_by: userId,
      }).select('id').single()
      if (base.error) throw base.error
      createdLocationIds.push(base.data.id)
      usedLocationKeys.add(locationKey)
      const version = await client.from('location_versions').insert({
        location_id: base.data.id, version_number: 1, created_by: userId,
      }).select('id').single()
      if (version.error) throw version.error
      const translation = await client.from('location_version_translations').insert({
        location_version_id: version.data.id, language_code: pack.languageCode, name: location.name,
        description: location.description, historical_background: location.historicalBackground,
      })
      if (translation.error) throw translation.error
      locationKeyMap.set(location.key, version.data.id)
      locationLinkRows.push({ quest_version_id: versionId, location_version_id: version.data.id, display_order: location.order })
    }

    const challengeRows: { source: QuestPackage['quest']['challenges'][number]; id: string }[] = []
    for (const challenge of pack.quest.challenges) {
      const challengeKey = uniqueSlug(challenge.key, usedChallengeKeys)
      const base = await client.from('challenges').insert({
        challenge_key: challengeKey, created_by: userId,
      }).select('id').single()
      if (base.error) throw base.error
      createdChallengeIds.push(base.data.id)
      usedChallengeKeys.add(challengeKey)
      const version = await client.from('challenge_versions').insert({
        challenge_id: base.data.id, version_number: 1, challenge_type: challenge.type, created_by: userId,
      }).select('id').single()
      if (version.error) throw version.error
      const translation = await client.from('challenge_translations').insert({
        challenge_version_id: version.data.id, language_code: pack.languageCode,
        question: challenge.question, introduction: challenge.introduction, historical_explanation: challenge.explanation,
      })
      if (translation.error) throw translation.error
      const insertedAnswers = await client.from('challenge_answers').insert(challenge.answers.map((answer, index) => ({
        challenge_version_id: version.data.id, answer_key: answer.key, display_order: index + 1,
        is_correct: answer.isCorrect, points: answer.points,
      }))).select('id')
      if (insertedAnswers.error || !insertedAnswers.data) throw insertedAnswers.error ?? new Error('Could not import challenge answers.')
      const answerTranslations = await client.from('answer_translations').insert(insertedAnswers.data.map((answer, index) => ({
        answer_id: answer.id, challenge_version_id: version.data.id, language_code: pack.languageCode,
        label: challenge.answers[index].label, feedback: challenge.answers[index].feedback,
      })))
      if (answerTranslations.error) throw answerTranslations.error
      const characteristicIds = [...new Set(challenge.characteristicKeys.map((key) => characteristicIdByKey.get(key)).filter((id): id is string => Boolean(id)))]
      if (characteristicIds.length) {
        const characteristicLinks = await client.from('challenge_version_characteristics').insert(
          characteristicIds.map((characteristic_id) => ({ challenge_version_id: version.data.id, characteristic_id })),
        )
        if (characteristicLinks.error) throw characteristicLinks.error
        const scores = insertedAnswers.data.flatMap((answer, index) => Object.entries(challenge.answers[index].characteristicScores)
          .filter(([key]) => characteristicIdByKey.has(key))
          .map(([key, score]) => ({ challenge_version_id: version.data.id, answer_id: answer.id, characteristic_id: characteristicIdByKey.get(key)!, score })))
        if (scores.length) {
          const scoreResult = await client.from('answer_characteristic_scores').insert(scores)
          if (scoreResult.error) throw scoreResult.error
        }
      }
      challengeKeyMap.set(challenge.key, version.data.id)
      challengeRows.push({ source: challenge, id: version.data.id })
    }

    const locationLinks = await client.from('quest_version_locations').insert(locationLinkRows).select('id,location_version_id')
    if (locationLinks.error || !locationLinks.data) throw locationLinks.error ?? new Error('Could not link quest locations.')
    const locationLinkIdByVersion = new Map(locationLinks.data.map((row) => [row.location_version_id, row.id]))
    const challengeLinks = await client.from('quest_version_challenges').insert(challengeRows.map(({ source, id }) => ({
      quest_version_id: versionId, challenge_version_id: id,
      quest_version_location_id: source.locationKey ? locationLinkIdByVersion.get(locationKeyMap.get(source.locationKey) ?? '') ?? null : null,
      display_order: source.order, is_mandatory: source.mandatory, starts_unlocked: source.startsUnlocked,
    }))).select('id,challenge_version_id')
    if (challengeLinks.error || !challengeLinks.data) throw challengeLinks.error ?? new Error('Could not link quest challenges.')
    const challengeLinkIdByVersion = new Map(challengeLinks.data.map((row) => [row.challenge_version_id, row.id]))
    const prerequisites = challengeRows.flatMap(({ source, id }) => source.prerequisiteKeys.map((key) => ({
      quest_version_id: versionId,
      quest_version_challenge_id: challengeLinkIdByVersion.get(id)!,
      prerequisite_challenge_id: challengeLinkIdByVersion.get(challengeKeyMap.get(key) ?? '')!,
    })))
    if (prerequisites.length) {
      const prerequisiteResult = await client.from('challenge_prerequisites').insert(prerequisites)
      if (prerequisiteResult.error) throw prerequisiteResult.error
    }
    const profileLinks = await client.from('quest_version_profile_rules').insert(sortedProfiles.map((profile, index) => ({
      quest_version_id: versionId, profile_character_version_id: profile.id, display_priority: index, is_fallback: index === 0,
    })))
    if (profileLinks.error) throw profileLinks.error
    const selectedRules = profileRules.filter((rule) => sortedProfiles.some((profile) => profile.id === rule.profile_character_version_id))
    if (selectedRules.length) {
      const traitLinks = await client.from('quest_version_profile_characteristics').insert(selectedRules.map((rule) => ({
        quest_version_id: versionId, profile_character_version_id: rule.profile_character_version_id,
        characteristic_id: rule.characteristic_id, weight: rule.weight, minimum_normalized_score: rule.minimum_normalized_score,
      })))
      if (traitLinks.error) throw traitLinks.error
    }
    return { questId: createdQuestId, questKey, accessCode }
  } catch (error) {
    const cleanupResults = []
    if (createdQuestId) cleanupResults.push(await client.from('quests').delete().eq('id', createdQuestId))
    if (createdLocationIds.length) cleanupResults.push(await client.from('museum_locations').delete().in('id', createdLocationIds))
    if (createdChallengeIds.length) cleanupResults.push(await client.from('challenges').delete().in('id', createdChallengeIds))
    const cleanupError = cleanupResults.find((result) => result.error)?.error
    if (cleanupError) {
      const originalMessage = error instanceof Error ? error.message : 'Unknown import error'
      throw new Error(`${originalMessage} Rollback also failed: ${cleanupError.message}`)
    }
    throw error
  }
}

function throwIfAnyError(results: { error: { message: string } | null }[]) {
  const failure = results.find((result) => result.error)?.error
  if (failure) throw failure
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} must be an object.`)
  return value as Record<string, unknown>
}

function array(value: unknown, label: string, maximum: number): unknown[] {
  if (!Array.isArray(value) || value.length > maximum) throw new Error(`${label} must be an array with no more than ${maximum} items.`)
  return value
}

function text(value: unknown, label: string, maximum: number): string {
  if (typeof value !== 'string' || value.length > maximum) throw new Error(`${label} must be a string of at most ${maximum} characters.`)
  return value
}

function nonEmptyText(value: unknown, label: string, maximum: number): string {
  const result = text(value, label, maximum)
  if (!result.trim()) throw new Error(`${label} cannot be empty.`)
  return result
}

function packageKey(value: unknown, label: string): string {
  const result = nonEmptyText(value, label, 64)
  if (!/^[a-z0-9][a-z0-9-]*$/.test(result)) throw new Error(`${label} must use lowercase letters, numbers, and hyphens.`)
  return result
}

function integer(value: unknown, label: string, minimum: number, maximum: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < minimum || value > maximum) throw new Error(`${label} must be an integer from ${minimum} to ${maximum}.`)
  return value
}

function boolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') throw new Error(`${label} must be true or false.`)
  return value
}

function uniqueKeys(values: string[], label: string) {
  const keys = new Set(values)
  if (keys.size !== values.length) throw new Error(`The package contains duplicate ${label} keys.`)
  return keys
}

function assertAcyclic(graph: Map<string, string[]>) {
  const visited = new Set<string>()
  const visiting = new Set<string>()
  function visit(key: string) {
    if (visiting.has(key)) throw new Error('Challenge prerequisites must not contain a cycle.')
    if (visited.has(key)) return
    visiting.add(key)
    for (const dependency of graph.get(key) ?? []) visit(dependency)
    visiting.delete(key)
    visited.add(key)
  }
  for (const key of graph.keys()) visit(key)
}

function uniqueAccessCode(value: string, usedValues: string[]) {
  let base = slugify(value).slice(0, 32) || 'quest-code'
  if (base.length < 3) base = `${base}-quest`.slice(0, 32)
  if (!usedValues.includes(base)) return base
  for (let suffix = 2; suffix < 100_000; suffix += 1) {
    const ending = `-${suffix}`
    const candidate = `${base.slice(0, 32 - ending.length)}${ending}`
    if (!usedValues.includes(candidate)) return candidate
  }
  throw new Error('Could not create a unique access code for this quest.')
}
