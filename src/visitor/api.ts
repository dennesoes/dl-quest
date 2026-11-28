import { getSupabaseClient } from '../lib/supabase'

export type VisitorQuestOverview = {
  accessCode: string
  method: 'manual' | 'qr'
  quest: { versionId: string; title: string; description: string; introduction: string; startingInstructions: string; estimatedMinutes: number | null }
  existingSession: null | { id: string; questVersionId: string; questTitle: string; familyName: string | null; expiresAt: string; completed: boolean; expired: boolean; sameQuest: boolean }
}

export type VisitorQuestState = {
  session: { id: string; familyName: string | null; expiresAt: string; completedAt: string | null }
  quest: { title: string; description: string; introduction: string; startingInstructions: string; estimatedMinutes: number | null; cover: VisitorMedia | null }
  locations: { id: string; name: string; description: string; historicalBackground: string; image: VisitorMedia | null; discovered: boolean; discoveredAt: string | null }[]
  challenges: { id: string; challengeVersionId: string; type: string; question: string; introduction: string; explanation: string; locationName: string; media: VisitorMedia[]; order: number; mandatory: boolean; unlocked: boolean; completed: boolean; prerequisites: number; answers: { id: string; label: string }[]; selectedAnswerId: string | null }[]
  badges: { id: string; name: string; description: string; image: VisitorMedia | null; earned: boolean }[]
  profile: { title: string; description: string; image: VisitorMedia | null } | null
  progress: { completed: number; mandatory: number; allMandatoryComplete: boolean; questComplete: boolean }
}

export type VisitorMedia = { id: string; type: 'image' | 'audio' | 'vimeo'; role: string; mimeType: string | null; url: string }

async function ensureAnonymousIdentity(replace = false) {
  const client = getSupabaseClient()
  const { data: { session } } = await client.auth.getSession()
  if (replace && session) {
    const { error } = await client.auth.signOut()
    if (error) throw error
  } else if (session) {
    if (!session.user.is_anonymous) throw new Error('Gebruik de bezoekersmodus om een quest te starten.')
    return
  }
  const { error } = await client.auth.signInAnonymously()
  if (error) throw error
}

async function invoke<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabaseClient().functions.invoke<T>('visitor', { body })
  if (error) {
    let message = error.message
    if (error.context instanceof Response) {
      try { message = (await error.context.json()).error ?? message } catch { /* keep the SDK message */ }
    }
    throw new Error(message)
  }
  if (data === null) throw new Error('De aanvraag is niet gelukt.')
  return data
}

export async function resolveQuest(code: string, method: 'manual' | 'qr') {
  await ensureAnonymousIdentity()
  return invoke<VisitorQuestOverview>({ action: 'resolve', code, method })
}

export async function startQuest(code: string, method: 'manual' | 'qr', familyName: string, replaceIdentity = false) {
  await ensureAnonymousIdentity(replaceIdentity)
  return invoke<{ state: VisitorQuestState }>({ action: 'start', code, method, familyName })
}

export async function loadQuestState(sessionId: string) {
  await ensureAnonymousIdentity()
  return invoke<{ state: VisitorQuestState }>({ action: 'state', sessionId })
}

export async function answerChallenge(sessionId: string, challengeId: string, answerId: string) {
  return invoke<{ state: VisitorQuestState; feedback: string; newBadgeIds: string[] }>({ action: 'answer', sessionId, challengeId, answerId })
}

export async function discoverLocation(sessionId: string, locationId: string) {
  return invoke<{ state: VisitorQuestState; wasNew: boolean; newBadgeIds: string[] }>({ action: 'discover', sessionId, locationId })
}

export async function scanQuestQr(sessionId: string, token: string) {
  return invoke<{ targetType: 'location' | 'challenge'; wasNew: boolean; newBadgeIds: string[]; state: VisitorQuestState }>({ action: 'scan-qr', sessionId, token })
}

export async function completeQuest(sessionId: string) {
  return invoke<{ state: VisitorQuestState; newBadgeIds: string[] }>({ action: 'complete', sessionId })
}

async function visitorAuthorization() {
  const client = getSupabaseClient()
  const { data: { session } } = await client.auth.getSession()
  if (!session?.user.is_anonymous) throw new Error('De bezoekerssessie is niet geldig.')
  return { token: session.access_token, key: import.meta.env.VITE_SUPABASE_ANON_KEY, url: import.meta.env.VITE_SUPABASE_URL }
}

export async function downloadDiploma(sessionId: string) {
  const auth = await visitorAuthorization()
  const response = await fetch(`${auth.url}/functions/v1/visitor`, {
    method: 'POST',
    headers: { apikey: auth.key, Authorization: `Bearer ${auth.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'diploma', sessionId }),
  })
  if (!response.ok) {
    const result = await response.json().catch(() => null)
    throw new Error(result?.error ?? 'Het diploma kan niet worden gedownload.')
  }
  return response.blob()
}

export async function emailDiploma(sessionId: string, email: string) {
  return invoke<{ sent: boolean }>({ action: 'email-diploma', sessionId, email })
}

export async function startFreshVisitorIdentity() {
  await ensureAnonymousIdentity(true)
}
