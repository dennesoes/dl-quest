import { useEffect, useMemo, useState } from 'react'
import { Activity, BadgeCheck, ChartNoAxesColumn, Play, Trophy } from 'lucide-react'
import type { Enums, Tables } from '../../lib/database.types'
import { adminNl } from '../../i18n/nl'
import { getSupabaseClient } from '../../lib/supabase'

type Quest = Tables<'quests'>
type QuestVersion = Tables<'quest_versions'>
type QuestBadge = Tables<'quest_version_badges'>
type BadgeVersion = Tables<'badge_versions'>
type Badge = Tables<'badges'>
type QuestDaily = Tables<'daily_quest_statistics'>
type ChallengeDaily = Tables<'daily_challenge_statistics'>
type AnswerDaily = Tables<'daily_answer_statistics'>
type BadgeDaily = Tables<'daily_badge_statistics'>
type ChallengeOption = { id: string; questId: string; label: string; type: Enums<'challenge_type'> }
type Metadata = {
  quests: Quest[]
  versions: QuestVersion[]
  questTitleByVersion: Map<string, string>
  challengeOptions: ChallengeOption[]
  challengeTypeByVersion: Map<string, Enums<'challenge_type'>>
  challengeTitleByLink: Map<string, string>
  answerLabelById: Map<string, string>
  questBadges: QuestBadge[]
  badgeCategoryByVersion: Map<string, Enums<'badge_category'>>
  badgeCategoryByLink: Map<string, Enums<'badge_category'>>
  questTitleById: Map<string, string>
}

const all = 'all'
const badgeCategories: { value: Enums<'badge_category'>; label: string }[] = [
  { value: 'challenge', label: adminNl.challengeBadge },
  { value: 'location', label: adminNl.locationBadge },
  { value: 'quest_completion', label: adminNl.questCompletionBadge },
  { value: 'special', label: adminNl.specialBadge },
]

export function DashboardPage() {
  const initialRange = useMemo(() => defaultRange(), [])
  const [metadata, setMetadata] = useState<Metadata | null>(null)
  const [questRows, setQuestRows] = useState<QuestDaily[]>([])
  const [challengeRows, setChallengeRows] = useState<ChallengeDaily[]>([])
  const [answerRows, setAnswerRows] = useState<AnswerDaily[]>([])
  const [badgeRows, setBadgeRows] = useState<BadgeDaily[]>([])
  const [fromDate, setFromDate] = useState(initialRange.from)
  const [toDate, setToDate] = useState(initialRange.to)
  const [questFilter, setQuestFilter] = useState(all)
  const [challengeFilter, setChallengeFilter] = useState(all)
  const [badgeFilter, setBadgeFilter] = useState(all)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [metadataLoading, setMetadataLoading] = useState(true)

  useEffect(() => {
    let active = true
    void loadMetadata().then((result) => {
      if (active) { setMetadata(result); setMetadataLoading(false) }
    }).catch(() => {
      if (active) { setError(adminNl.loadError); setMetadataLoading(false); setLoading(false) }
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!metadata) return
    if (!fromDate || !toDate || fromDate > toDate) {
      setError(adminNl.invalidDateRange)
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    setError('')
    void loadStatistics(metadata, { fromDate, toDate, questFilter, challengeFilter, badgeFilter }).then((result) => {
      if (!active) return
      setQuestRows(result.questRows)
      setChallengeRows(result.challengeRows)
      setAnswerRows(result.answerRows)
      setBadgeRows(result.badgeRows)
      setLoading(false)
    }).catch(() => {
      if (active) { setError(adminNl.loadError); setLoading(false) }
    })
    return () => { active = false }
  }, [metadata, fromDate, toDate, questFilter, challengeFilter, badgeFilter])

  const starts = total(questRows, 'starts')
  const completions = total(questRows, 'completions')
  const completionRate = starts ? Math.round(completions / starts * 100) : 0
  const challengesAnswered = total(challengeRows, 'responses')
  const badgeAwards = total(badgeRows, 'awards')
  const selectedChallenge = metadata?.challengeOptions.find((item) => item.id === challengeFilter)
  const challengeOptions = metadata?.challengeOptions.filter((item) => questFilter === all || item.questId === questFilter) ?? []

  const activity = useMemo(() => makeDailyActivity(fromDate, toDate, questRows), [fromDate, toDate, questRows])
  const maxActivity = Math.max(1, ...activity.flatMap((day) => [day.starts, day.completions]))
  const dilemmaDistribution = useMemo(() => {
    if (!metadata) return []
    const counts = new Map<string, { label: string; count: number }>()
    for (const row of answerRows) {
      if (metadata.challengeTypeByVersion.get(row.challenge_version_id) !== 'dilemma') continue
      const key = `${row.quest_version_challenge_id}:${row.answer_id}`
      const challengeLabel = metadata.challengeTitleByLink.get(row.quest_version_challenge_id) ?? adminNl.question
      const answerLabel = metadata.answerLabelById.get(row.answer_id) ?? adminNl.noLabel
      const item = counts.get(key) ?? { label: `${challengeLabel} · ${answerLabel}`, count: 0 }
      item.count += row.response_count
      counts.set(key, item)
    }
    return Array.from(counts.values()).sort((a, b) => b.count - a.count).slice(0, 12)
  }, [metadata, answerRows])
  const maxAnswerCount = Math.max(1, ...dilemmaDistribution.map((item) => item.count))

  const badgeDistribution = useMemo(() => {
    if (!metadata) return []
    const counts = new Map<Enums<'badge_category'>, number>()
    for (const row of badgeRows) {
      const category = metadata.badgeCategoryByLink.get(row.quest_version_badge_id)
      if (category) counts.set(category, (counts.get(category) ?? 0) + row.awards)
    }
    return badgeCategories.map(({ value, label }) => ({ label, count: counts.get(value) ?? 0 }))
  }, [metadata, badgeRows])
  const maxBadgeCount = Math.max(1, ...badgeDistribution.map((item) => item.count))

  const popularQuests = useMemo(() => {
    if (!metadata) return []
    const counts = new Map<string, number>()
    for (const row of questRows) counts.set(row.quest_version_id, (counts.get(row.quest_version_id) ?? 0) + row.starts)
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5)
  }, [metadata, questRows])

  const dateRangeLabel = `${fromDate} – ${toDate}`
  const selectedIsDilemma = selectedChallenge?.type === 'dilemma'

  return (
    <section className="admin-page-content">
      <div className="page-heading">
        <div><p className="eyebrow">Museum de Locht</p><h1>{adminNl.dashboard}</h1><p>{adminNl.dashboardIntro}</p></div>
      </div>
      {error && <p className="notice notice-error" role="alert">{error}</p>}

      <div className="admin-panel analytics-filters">
        <label>{adminNl.fromDate}<input type="date" value={fromDate} max={toDate || undefined} onChange={(event) => setFromDate(event.target.value)} /></label>
        <label>{adminNl.toDate}<input type="date" value={toDate} min={fromDate || undefined} max={museumDate(new Date())} onChange={(event) => setToDate(event.target.value)} /></label>
        <label>{adminNl.questFilter}<select value={questFilter} onChange={(event) => { setQuestFilter(event.target.value); setChallengeFilter(all) }}><option value={all}>{adminNl.allQuests}</option>{metadata?.quests.map((quest) => <option key={quest.id} value={quest.id}>{metadata.questTitleById.get(quest.id) ?? questLabel(quest)}</option>)}</select></label>
        <label>{adminNl.challengeFilter}<select value={challengeFilter} onChange={(event) => setChallengeFilter(event.target.value)}><option value={all}>{adminNl.allChallenges}</option>{challengeOptions.map((challenge) => <option key={challenge.id} value={challenge.id}>{challenge.label}</option>)}</select></label>
        <label>{adminNl.badgeCategoryFilter}<select value={badgeFilter} onChange={(event) => setBadgeFilter(event.target.value)}><option value={all}>{adminNl.allCategories}</option>{badgeCategories.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}</select></label>
      </div>

      <div className="metric-grid analytics-metric-grid">
        <Metric icon={<Play />} label={adminNl.questStarts} value={loading || metadataLoading ? '—' : starts} />
        <Metric icon={<BadgeCheck />} label={adminNl.questCompletions} value={loading || metadataLoading ? '—' : completions} />
        <Metric icon={<Activity />} label={adminNl.completionRate} value={loading || metadataLoading ? '—' : `${completionRate}%`} />
        <Metric icon={<ChartNoAxesColumn />} label={adminNl.challengesAnswered} value={loading || metadataLoading ? '—' : challengesAnswered} />
        <Metric icon={<Trophy />} label={adminNl.badgeAwards} value={loading || metadataLoading ? '—' : badgeAwards} />
      </div>

      <div className="admin-panel dashboard-panel">
        <div className="panel-heading"><div><h2>{adminNl.questActivity}</h2><p>{dateRangeLabel} · {adminNl.completionRateByStartDate}</p></div></div>
        {loading ? <p className="muted-copy">{adminNl.loading}</p> : activity.some((day) => day.starts || day.completions) ? (
          <>
            <div className="activity-chart analytics-activity-chart" role="img" aria-label={adminNl.questActivity}>
              {activity.map((day) => <div className="activity-column" key={day.date} title={`${day.date}: ${day.starts} ${adminNl.questStarts.toLowerCase()}, ${day.completions} ${adminNl.questCompletions.toLowerCase()}`}>
                <div className="activity-pair"><div className="activity-bar" style={{ height: `${Math.max(day.starts ? 4 : 0, Math.round(day.starts / maxActivity * 100))}%` }} /><div className="activity-bar activity-bar-completions" style={{ height: `${Math.max(day.completions ? 4 : 0, Math.round(day.completions / maxActivity * 100))}%` }} /></div>
                <span>{day.date.slice(5)}</span>
              </div>)}
            </div>
            <p className="chart-legend"><span className="legend-start" />{adminNl.questStarts}<span className="legend-completion" />{adminNl.questCompletions}</p>
            {popularQuests.length > 0 && <ol className="popular-list">{popularQuests.map(([versionId, count]) => <li key={versionId}><span>{metadata?.questTitleByVersion.get(versionId) ?? versionId.slice(0, 8)}</span><strong>{count}</strong></li>)}</ol>}
          </>
        ) : <p className="empty-state">{adminNl.noQuestStats}</p>}
      </div>

      <div className="analytics-section-grid">
        <div className="admin-panel dashboard-panel">
          <div className="panel-heading"><div><h2>{adminNl.dilemmaAnswerDistribution}</h2><p>{dateRangeLabel} · {adminNl.minimumCohortNote}</p></div></div>
          {loading ? <p className="muted-copy">{adminNl.loading}</p> : selectedChallenge && !selectedIsDilemma ? <p className="empty-state">{adminNl.selectDilemma}</p> : dilemmaDistribution.length === 0 ? <p className="empty-state">{adminNl.noDilemmaStats}</p> : (
            <div className="analytics-bars">{dilemmaDistribution.map((item) => <div className="analytics-bar-row" key={item.label}><span title={item.label}>{item.label}</span><div className="analytics-bar-track"><div className="analytics-bar-fill" style={{ width: `${Math.max(4, item.count / maxAnswerCount * 100)}%` }} /></div><strong>{item.count}</strong></div>)}</div>
          )}
        </div>
        <div className="admin-panel dashboard-panel">
          <div className="panel-heading"><div><h2>{adminNl.badgeAwardsByCategory}</h2><p>{dateRangeLabel} · {adminNl.badgeCategoryFilter}</p></div></div>
          {loading ? <p className="muted-copy">{adminNl.loading}</p> : badgeDistribution.every((item) => item.count === 0) ? <p className="empty-state">{adminNl.noBadgeStats}</p> : (
            <div className="analytics-bars">{badgeDistribution.map((item) => <div className="analytics-bar-row" key={item.label}><span>{item.label}</span><div className="analytics-bar-track"><div className="analytics-bar-fill analytics-bar-badge" style={{ width: `${Math.max(item.count ? 4 : 0, item.count / maxBadgeCount * 100)}%` }} /></div><strong>{item.count}</strong></div>)}</div>
          )}
        </div>
      </div>
      <p className="muted-copy analytics-privacy-note">{adminNl.aggregateOnlyNotice}</p>
    </section>
  )

  async function loadMetadata(): Promise<Metadata> {
    const client = getSupabaseClient()
    const [questsResult, versionsResult, questChallengesResult, challengeVersionsResult, questBadgesResult, badgeVersionsResult, badgesResult] = await Promise.all([
      client.from('quests').select('*').order('quest_key'),
      client.from('quest_versions').select('*').order('version_number'),
      client.from('quest_version_challenges').select('*').order('display_order'),
      client.from('challenge_versions').select('*'),
      client.from('quest_version_badges').select('*'),
      client.from('badge_versions').select('*'),
      client.from('badges').select('*'),
    ])
    for (const result of [questsResult, versionsResult, questChallengesResult, challengeVersionsResult, questBadgesResult, badgeVersionsResult, badgesResult]) if (result.error) throw result.error
    const versions = versionsResult.data ?? []
    const questChallenges = questChallengesResult.data ?? []
    const challengeVersions = challengeVersionsResult.data ?? []
    const questBadges = questBadgesResult.data ?? []
    const badgeVersions = badgeVersionsResult.data ?? []
    const badges = badgesResult.data ?? []
    const [questTranslations, challengeTranslations, answersResult, badgeTranslations] = await Promise.all([
      versions.length ? client.from('quest_version_translations').select('quest_version_id,title').eq('language_code', 'nl').in('quest_version_id', versions.map((row) => row.id)) : Promise.resolve({ data: [], error: null }),
      challengeVersions.length ? client.from('challenge_translations').select('challenge_version_id,question').eq('language_code', 'nl').in('challenge_version_id', challengeVersions.map((row) => row.id)) : Promise.resolve({ data: [], error: null }),
      challengeVersions.length ? client.from('challenge_answers').select('id,challenge_version_id').in('challenge_version_id', challengeVersions.map((row) => row.id)) : Promise.resolve({ data: [], error: null }),
      badgeVersions.length ? client.from('badge_translations').select('badge_version_id,name').eq('language_code', 'nl').in('badge_version_id', badgeVersions.map((row) => row.id)) : Promise.resolve({ data: [], error: null }),
    ])
    for (const result of [questTranslations, challengeTranslations, answersResult, badgeTranslations]) if (result.error) throw result.error
    const [answerTranslationsResult] = await Promise.all([
      answersResult.data?.length ? client.from('answer_translations').select('answer_id,label').eq('language_code', 'nl').in('answer_id', answersResult.data.map((answer) => answer.id)) : Promise.resolve({ data: [], error: null }),
    ])
    if (answerTranslationsResult.error) throw answerTranslationsResult.error

    const questTitleByVersion = new Map((questTranslations.data ?? []).map((row) => [row.quest_version_id, row.title]))
    const questByVersion = new Map(versions.map((version) => [version.id, version.quest_id]))
    const challengeVersionById = new Map(challengeVersions.map((version) => [version.id, version]))
    const challengeTextById = new Map((challengeTranslations.data ?? []).map((row) => [row.challenge_version_id, row.question]))
    const challengeTitleByLink = new Map<string, string>()
    const challengeOptions = questChallenges.map((link) => {
      const challenge = challengeVersionById.get(link.challenge_version_id)
      const question = challengeTextById.get(link.challenge_version_id) || adminNl.question
      const questTitle = questTitleByVersion.get(link.quest_version_id) || ''
      const label = questTitle ? `${question} · ${questTitle}` : question
      challengeTitleByLink.set(link.id, question)
      return { id: link.id, questId: questByVersion.get(link.quest_version_id) ?? '', label, type: challenge?.challenge_type ?? 'multiple_choice' }
    })
    const answerLabelById = new Map((answerTranslationsResult.data ?? []).map((row) => [row.answer_id, row.label]))
    const categoryByBadgeId = new Map(badges.map((badge: Badge) => [badge.id, badge.category]))
    const badgeCategoryByVersion = new Map(badgeVersions.map((version: BadgeVersion) => [version.id, categoryByBadgeId.get(version.badge_id)]).filter((row): row is [string, Enums<'badge_category'>] => Boolean(row[1])))
    const badgeCategoryByLink = new Map(questBadges.map((link) => [link.id, badgeCategoryByVersion.get(link.badge_version_id)]).filter((row): row is [string, Enums<'badge_category'>] => Boolean(row[1])))
    const currentVersionByQuest = new Map((questsResult.data ?? []).map((quest) => [quest.id, quest.current_published_version_id]))
    const questTitleById = new Map((questsResult.data ?? []).map((quest) => {
      const currentVersionId = currentVersionByQuest.get(quest.id)
      return [quest.id, currentVersionId ? questTitleByVersion.get(currentVersionId) ?? quest.quest_key : quest.quest_key] as const
    }))
    return {
      quests: questsResult.data ?? [], versions, questTitleByVersion, challengeOptions,
      challengeTypeByVersion: new Map(challengeVersions.map((row) => [row.id, row.challenge_type])),
      challengeTitleByLink, answerLabelById, questBadges, badgeCategoryByVersion, badgeCategoryByLink,
      questTitleById,
    }
  }
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | number }) {
  return <article className="metric-card"><div className="metric-icon">{icon}</div><div><p>{label}</p><strong>{value}</strong></div></article>
}

async function loadStatistics(
  metadata: Metadata,
  filters: { fromDate: string; toDate: string; questFilter: string; challengeFilter: string; badgeFilter: string },
) {
  const client = getSupabaseClient()
  const questVersionIds = filters.questFilter === all ? null : metadata.versions.filter((version) => version.quest_id === filters.questFilter).map((version) => version.id)
  const questBadgeIds = metadata.questBadges.filter((link) => {
    const version = metadata.versions.find((item) => item.id === link.quest_version_id)
    const matchesQuest = filters.questFilter === all || version?.quest_id === filters.questFilter
    const category = metadata.badgeCategoryByLink.get(link.id)
    return matchesQuest && (filters.badgeFilter === all || category === filters.badgeFilter)
  }).map((link) => link.id)
  const challengeId = filters.challengeFilter === all ? null : filters.challengeFilter
  const fromTo = (query: any) => query.gte('statistic_date', filters.fromDate).lte('statistic_date', filters.toDate)

  const questRowsPromise = questVersionIds?.length === 0 ? Promise.resolve([] as QuestDaily[]) : fetchPages<QuestDaily>((start, end) => {
    let query = fromTo(client.from('daily_quest_statistics').select('*'))
    if (questVersionIds) query = query.in('quest_version_id', questVersionIds)
    return query.order('statistic_date').order('quest_version_id').range(start, end)
  })
  const challengeRowsPromise = challengeId
    ? fetchPages<ChallengeDaily>((start, end) => fromTo(client.from('daily_challenge_statistics').select('*').eq('quest_version_challenge_id', challengeId)).order('statistic_date').range(start, end))
    : fetchPages<ChallengeDaily>((start, end) => {
      let query = fromTo(client.from('daily_challenge_statistics').select('*'))
      if (questVersionIds) {
        const challengeIds = metadata.challengeOptions.filter((item) => item.questId === filters.questFilter).map((item) => item.id)
        if (challengeIds.length === 0) return Promise.resolve({ data: [], error: null })
        query = query.in('quest_version_challenge_id', challengeIds)
      }
      return query.order('statistic_date').order('quest_version_challenge_id').range(start, end)
    })
  const answerRowsPromise = fetchPages<AnswerDaily>((start, end) => {
    let query = fromTo(client.from('daily_answer_statistics').select('*'))
    if (challengeId) query = query.eq('quest_version_challenge_id', challengeId)
    else if (questVersionIds) {
      const challengeIds = metadata.challengeOptions.filter((item) => item.questId === filters.questFilter).map((item) => item.id)
      if (challengeIds.length === 0) return Promise.resolve({ data: [], error: null })
      query = query.in('quest_version_challenge_id', challengeIds)
    }
    return query.order('statistic_date').order('quest_version_challenge_id').order('answer_id').range(start, end)
  })
  const badgeRowsPromise = questBadgeIds.length === 0 ? Promise.resolve([] as BadgeDaily[]) : fetchPages<BadgeDaily>((start, end) => fromTo(client.from('daily_badge_statistics').select('*').in('quest_version_badge_id', questBadgeIds)).order('statistic_date').order('quest_version_badge_id').range(start, end))
  const [questRows, challengeRows, answerRows, badgeRows] = await Promise.all([questRowsPromise, challengeRowsPromise, answerRowsPromise, badgeRowsPromise])
  return { questRows, challengeRows, answerRows, badgeRows }
}

type PageResult<T> = { data: T[] | null; error: { message: string } | null }
async function fetchPages<T>(queryPage: (from: number, to: number) => PromiseLike<PageResult<T>>) {
  const result: T[] = []
  const pageSize = 1000
  for (let start = 0; ; start += pageSize) {
    const page = await queryPage(start, start + pageSize - 1)
    if (page.error) throw new Error(page.error.message)
    const data = page.data ?? []
    result.push(...data)
    if (data.length < pageSize) return result
  }
}

function total<T extends Record<string, unknown>>(rows: T[], field: keyof T) {
  return rows.reduce((sum, row) => sum + Number(row[field] ?? 0), 0)
}

function makeDailyActivity(from: string, to: string, rows: QuestDaily[]) {
  const dailyValues = new Map<string, { starts: number; completions: number }>()
  for (const row of rows) {
    const day = dailyValues.get(row.statistic_date) ?? { starts: 0, completions: 0 }
    day.starts += row.starts
    day.completions += row.completions
    dailyValues.set(row.statistic_date, day)
  }
  const dailyDates: string[] = []
  const cursor = new Date(`${from}T00:00:00Z`)
  const end = new Date(`${to}T00:00:00Z`)
  while (cursor <= end) {
    dailyDates.push(cursor.toISOString().slice(0, 10))
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  const bucketDays = Math.max(1, Math.ceil(dailyDates.length / 52))
  const buckets = new Map<string, { starts: number; completions: number }>()
  for (let index = 0; index < dailyDates.length; index += 1) {
    const date = dailyDates[index]
    const bucketDate = dailyDates[Math.floor(index / bucketDays) * bucketDays]
    const bucket = buckets.get(bucketDate) ?? { starts: 0, completions: 0 }
    const day = dailyValues.get(date)
    if (day) { bucket.starts += day.starts; bucket.completions += day.completions }
    buckets.set(bucketDate, bucket)
  }
  return Array.from(buckets, ([date, value]) => ({ date, ...value }))
}

function defaultRange() {
  const to = museumDate(new Date())
  const start = new Date(`${to}T00:00:00Z`)
  start.setUTCDate(start.getUTCDate() - 29)
  return { from: start.toISOString().slice(0, 10), to }
}

function museumDate(date: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${values.year}-${values.month}-${values.day}`
}

function questLabel(quest: Quest) { return quest.quest_key }
