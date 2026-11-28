import { createClient, type User } from 'npm:@supabase/supabase-js@2'
import { PDFDocument, StandardFonts, rgb } from 'npm:pdf-lib@1.17.1'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}

function respond(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

function fail(error: unknown) {
  if (error instanceof HttpError) return respond({ error: error.message }, error.status)
  console.error('Visitor operation failed')
  return respond({ error: 'De aanvraag is niet gelukt. Probeer het opnieuw.' }, 500)
}

const url = Deno.env.get('SUPABASE_URL')!
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const service = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })

async function getVisitor(request: Request): Promise<User> {
  const authorization = request.headers.get('Authorization')
  if (!authorization?.startsWith('Bearer ')) throw new HttpError(401, 'Start een bezoekerssessie om verder te gaan.')
  const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await userClient.auth.getUser()
  if (error || !data.user || data.user.is_anonymous !== true) throw new HttpError(401, 'Deze bezoekerssessie is niet geldig.')
  return data.user
}

function checkError(error: { message: string } | null) {
  if (error) throw new Error(error.message)
}

function pdfSafe(value: string) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e\u00a0-\u00ff]/g, ' ').replace(/\s+/g, ' ').trim()
}

function wrapText(value: string, font: Awaited<ReturnType<PDFDocument['embedFont']>>, size: number, maxWidth: number) {
  const words = pdfSafe(value).split(' ').filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (font.widthOfTextAtSize(next, size) > maxWidth && line) { lines.push(line); line = word }
    else line = next
  }
  if (line) lines.push(line)
  return lines
}

async function createDiplomaPdf(data: {
  familyName: string | null; questTitle: string; completedAt: string; characterTitle: string; characterDescription: string;
  badges: string[]; artwork?: Uint8Array; artworkType?: string | null
}) {
  const pdf = await PDFDocument.create()
  pdf.setTitle(`Diploma - ${pdfSafe(data.questTitle)}`)
  pdf.setAuthor('Museum de Locht')
  pdf.setSubject('Museum de Locht quest diploma')
  const page = pdf.addPage([842, 595])
  const regular = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const dark = rgb(0.20, 0.16, 0.11)
  const brown = rgb(0.42, 0.29, 0.16)
  const gold = rgb(0.72, 0.51, 0.20)
  const cream = rgb(0.98, 0.95, 0.87)
  page.drawRectangle({ x: 0, y: 0, width: 842, height: 595, color: cream })
  page.drawRectangle({ x: 20, y: 20, width: 802, height: 555, borderColor: brown, borderWidth: 2 })
  page.drawRectangle({ x: 28, y: 28, width: 786, height: 539, borderColor: gold, borderWidth: 0.8 })
  const center = (text: string, font: typeof regular, size: number, y: number, color = dark) => {
    const clean = pdfSafe(text)
    page.drawText(clean, { x: (842 - font.widthOfTextAtSize(clean, size)) / 2, y, size, font, color })
  }
  center('MUSEUM DE LOCHT', bold, 14, 528, brown)
  center('DIPLOMA', bold, 38, 466, dark)
  center('voor een geslaagde ontdekkingstocht', regular, 17, 432, brown)
  const name = data.familyName ? `Familie ${data.familyName}` : 'Beste ontdekkers'
  center(name, bold, 27, 376, dark)
  center(`heeft de quest "${data.questTitle}" voltooid`, regular, 17, 344, brown)

  let artworkEmbedded: Awaited<ReturnType<PDFDocument['embedPng']>> | null = null
  try {
    if (data.artwork && data.artworkType === 'image/png') artworkEmbedded = await pdf.embedPng(data.artwork)
    if (data.artwork && (data.artworkType === 'image/jpeg' || data.artworkType === 'image/jpg')) artworkEmbedded = await pdf.embedJpg(data.artwork)
  } catch { /* Artwork is optional; the diploma remains complete without it. */ }
  if (artworkEmbedded) {
    const fitted = artworkEmbedded.scale(Math.min(108 / artworkEmbedded.width, 108 / artworkEmbedded.height))
    page.drawImage(artworkEmbedded, { x: 367 + (108 - fitted.width) / 2, y: 203 + (108 - fitted.height) / 2, width: fitted.width, height: fitted.height })
  } else {
    page.drawCircle({ x: 421, y: 257, size: 47, borderColor: gold, borderWidth: 2, color: rgb(0.95, 0.89, 0.74) })
    center('✦', bold, 36, 244, gold)
  }
  center(data.characterTitle, bold, 23, 191, dark)
  const descriptionLines = wrapText(data.characterDescription, regular, 12, 550).slice(0, 2)
  descriptionLines.forEach((line, index) => center(line, regular, 12, 168 - index * 16, brown))
  const badgeText = data.badges.length ? `Verdiende insignes: ${data.badges.join('  •  ')}` : 'Een bijzondere ontdekkingstocht om trots op te zijn!'
  wrapText(badgeText, regular, 11, 690).slice(0, 2).forEach((line, index) => center(line, regular, 11, 112 - index * 14, brown))
  const date = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'long', timeZone: 'Europe/Amsterdam' }).format(new Date(data.completedAt))
  center(`Voltooid op ${date}`, regular, 12, 66, brown)
  center('Gefeliciteerd en bedankt voor jullie bezoek aan Museum de Locht!', bold, 12, 46, dark)
  return await pdf.save()
}

async function diplomaData(sessionId: string, userId: string) {
  const { data: session, error: sessionError } = await service.from('visitor_sessions').select('quest_version_id,family_name,completed_at,expires_at,auth_user_id').eq('id', sessionId).maybeSingle()
  checkError(sessionError)
  if (!session || session.auth_user_id !== userId) throw new HttpError(404, 'Deze sessie is niet gevonden.')
  if (!session || !session.completed_at) throw new HttpError(409, 'Rond eerst de quest af om het diploma te maken.')
  if (Date.parse(session.expires_at) <= Date.now()) throw new HttpError(410, 'Deze sessie is verlopen.')
  const [{ data: questText, error: questError }, { data: profile, error: profileError }, { data: earned, error: earnedError }] = await Promise.all([
    service.from('quest_version_translations').select('title').eq('quest_version_id', session.quest_version_id).eq('language_code', 'nl').single(),
    service.from('quest_version_profiles').select('profile_character_version_id').eq('session_id', sessionId).maybeSingle(),
    service.from('earned_badges').select('quest_version_badge_id').eq('session_id', sessionId),
  ])
  checkError(questError); checkError(profileError); checkError(earnedError)
  if (!profile) throw new HttpError(409, 'Het familiekarakter wordt nog berekend.')
  const [{ data: character, error: characterError }, { data: earnedLinks, error: earnedLinksError }] = await Promise.all([
    service.from('profile_character_versions').select('illustration_media_id,profile_character_translations(title,description)').eq('id', profile.profile_character_version_id).eq('status', 'published').single(),
    service.from('quest_version_badges').select('badge_version_id').in('id', (earned ?? []).map((row) => row.quest_version_badge_id)),
  ])
  checkError(characterError); checkError(earnedLinksError)
  const badgeVersionIds = [...new Set((earnedLinks ?? []).map((row) => row.badge_version_id))]
  const { data: badgeText, error: badgeTextError } = badgeVersionIds.length
    ? await service.from('badge_translations').select('name').eq('language_code', 'nl').in('badge_version_id', badgeVersionIds)
    : { data: [], error: null }
  checkError(badgeTextError)
  let artwork: Uint8Array | undefined
  let artworkType: string | null = null
  if (character.illustration_media_id) {
    const { data: media, error: mediaError } = await service.from('media_assets').select('storage_bucket,storage_path,mime_type,media_type').eq('id', character.illustration_media_id).maybeSingle()
    checkError(mediaError)
    if (media?.media_type === 'image' && media.storage_bucket && media.storage_path && ['image/png', 'image/jpeg'].includes(media.mime_type ?? '')) {
      const { data: file, error: fileError } = await service.storage.from(media.storage_bucket).download(media.storage_path)
      if (!fileError && file && file.size <= 5_000_000) { artwork = new Uint8Array(await file.arrayBuffer()); artworkType = media.mime_type }
    }
  }
  return {
    familyName: session.family_name,
    questTitle: questText.title,
    completedAt: session.completed_at,
    characterTitle: character.profile_character_translations?.[0]?.title ?? 'Ontdekker',
    characterDescription: character.profile_character_translations?.[0]?.description ?? '',
    badges: (badgeText ?? []).map((translation) => translation.name),
    artwork,
    artworkType,
  }
}

function encodeBase64(bytes: Uint8Array) {
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000))
  return btoa(binary)
}

async function sendDiplomaEmail(sessionId: string, userId: string, recipientValue: unknown) {
  const recipient = typeof recipientValue === 'string' ? recipientValue.trim() : ''
  if (recipient.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(recipient)) throw new HttpError(400, 'Vul een geldig e-mailadres in.')
  const data = await diplomaData(sessionId, userId)
  const tenant = Deno.env.get('MICROSOFT_TENANT_ID')
  const clientId = Deno.env.get('MICROSOFT_CLIENT_ID')
  const clientSecret = Deno.env.get('MICROSOFT_CLIENT_SECRET')
  const sender = Deno.env.get('MICROSOFT_SENDER_EMAIL')
  if (!tenant || !clientId || !clientSecret || !sender) throw new HttpError(503, 'E-mail versturen is nog niet ingesteld. Download het diploma hieronder.')
  const pdf = await createDiplomaPdf(data)
  const { data: logId, error: logError } = await service.rpc('begin_diploma_email_delivery', { _session_id: sessionId })
  checkError(logError)
  if (!logId) throw new HttpError(429, 'Het maximum aantal e-mailpogingen voor dit diploma is bereikt.')
  let deliveryToken: string
  try {
    const tokenResponse = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/token`, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, scope: 'https://graph.microsoft.com/.default', grant_type: 'client_credentials' }),
      signal: AbortSignal.timeout(10000),
    })
    if (!tokenResponse.ok) throw new Error('token')
    const token = await tokenResponse.json()
    deliveryToken = token.access_token
    const graphResponse = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(sender)}/sendMail`, {
      method: 'POST', headers: { Authorization: `Bearer ${deliveryToken}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ message: {
        subject: 'Jullie diploma van Museum de Locht',
        body: { contentType: 'Text', content: 'Gefeliciteerd met het voltooien van jullie quest! Het diploma staat als bijlage bij deze e-mail.' },
        toRecipients: [{ emailAddress: { address: recipient } }],
        attachments: [{ '@odata.type': '#microsoft.graph.fileAttachment', name: 'diploma-museum-de-locht.pdf', contentType: 'application/pdf', contentBytes: encodeBase64(pdf) }],
      }, saveToSentItems: false }),
    })
    if (!graphResponse.ok) throw new Error('send')
  } catch {
    await service.from('email_delivery_logs').update({ delivery_status: 'failed', error_category: 'provider_error', completed_at: new Date().toISOString() }).eq('id', logId)
    throw new HttpError(502, 'De e-mail kon niet worden verstuurd. Probeer het later opnieuw of download het diploma.')
  }
  await service.from('email_delivery_logs').update({ delivery_status: 'sent', completed_at: new Date().toISOString() }).eq('id', logId)
  return { sent: true }
}

async function requireOwnedSession(sessionId: unknown, userId: string) {
  if (typeof sessionId !== 'string' || !sessionId) throw new HttpError(400, 'Deze sessie is niet geldig.')
  const { data: session, error } = await service.from('visitor_sessions').select('id,auth_user_id').eq('id', sessionId).maybeSingle()
  checkError(error)
  if (!session || session.auth_user_id !== userId) throw new HttpError(404, 'Deze sessie is niet gevonden.')
  return sessionId
}

async function signedMedia(mediaId: string, role = 'supporting') {
  const { data: media, error } = await service.from('media_assets')
    .select('id,media_type,storage_bucket,storage_path,mime_type,vimeo_video_id,vimeo_privacy_hash')
    .eq('id', mediaId).maybeSingle()
  checkError(error)
  if (!media) return null
  if (media.media_type === 'vimeo' && media.vimeo_video_id) {
    const query = new URLSearchParams({ dnt: '1' })
    if (media.vimeo_privacy_hash) query.set('h', media.vimeo_privacy_hash)
    return { id: media.id, type: 'vimeo', role, mimeType: 'video/vimeo', url: `https://player.vimeo.com/video/${media.vimeo_video_id}?${query}` }
  }
  if (!media.storage_bucket || !media.storage_path) return null
  const { data: signed, error: signError } = await service.storage.from(media.storage_bucket).createSignedUrl(media.storage_path, 3600)
  checkError(signError)
  return { id: media.id, type: media.media_type, role, mimeType: media.mime_type, url: signed.signedUrl }
}

async function resolveCode(codeValue: unknown, methodValue: unknown, userId: string) {
  const code = typeof codeValue === 'string' ? codeValue.trim().toLowerCase() : ''
  const method = methodValue === 'qr' ? 'qr' : 'manual'
  if (!/^[a-z0-9][a-z0-9-]{2,31}$/.test(code)) throw new HttpError(404, 'Deze questcode is niet gevonden.')
  const { data: allowed, error: rateError } = await service.rpc('consume_quest_access_attempt', { _auth_user_id: userId })
  checkError(rateError)
  if (!allowed) throw new HttpError(429, 'Je hebt te vaak geprobeerd. Wacht even en probeer opnieuw.')

  const { data: accessCode, error: codeError } = await service.from('quest_access_codes')
    .select('quest_id').eq('access_code', code).eq('is_active', true).maybeSingle()
  checkError(codeError)
  if (!accessCode) throw new HttpError(404, 'Deze questcode is niet gevonden.')
  const [{ data: quest, error: questError }, { data: settings, error: settingsError }] = await Promise.all([
    service.from('quests').select('id,is_published,current_published_version_id').eq('id', accessCode.quest_id).maybeSingle(),
    service.from('quest_access_settings').select('allow_qr,allow_manual').eq('quest_id', accessCode.quest_id).maybeSingle(),
  ])
  checkError(questError); checkError(settingsError)
  if (!quest?.is_published || !quest.current_published_version_id) throw new HttpError(404, 'Deze quest is momenteel niet beschikbaar.')
  if ((method === 'qr' && !settings?.allow_qr) || (method === 'manual' && !settings?.allow_manual)) throw new HttpError(404, 'Deze quest is niet beschikbaar via deze toegangsmethode.')
  const { data: version, error: versionError } = await service.from('quest_versions').select('id,estimated_duration_minutes,starts_at,ends_at')
    .eq('id', quest.current_published_version_id).eq('status', 'published').maybeSingle()
  checkError(versionError)
  const now = Date.now()
  if (!version || (version.starts_at && Date.parse(version.starts_at) > now) || (version.ends_at && Date.parse(version.ends_at) <= now)) {
    throw new HttpError(404, 'Deze quest is momenteel niet beschikbaar.')
  }
  const { data: translation, error: translationError } = await service.from('quest_version_translations')
    .select('title,description,introduction,starting_instructions').eq('quest_version_id', version.id).eq('language_code', 'nl').maybeSingle()
  checkError(translationError)
  if (!translation) throw new HttpError(404, 'Deze quest is momenteel niet beschikbaar.')
  const { data: currentSession, error: sessionError } = await service.from('visitor_sessions')
    .select('id,quest_version_id,family_name,expires_at,completed_at').eq('auth_user_id', userId).maybeSingle()
  checkError(sessionError)
  let existingSession = null
  if (currentSession) {
    const { data: priorVersion, error: priorVersionError } = await service.from('quest_versions').select('quest_id').eq('id', currentSession.quest_version_id).maybeSingle()
    checkError(priorVersionError)
    const { data: priorQuest, error: priorQuestError } = priorVersion
      ? await service.from('quests').select('quest_key,current_published_version_id').eq('id', priorVersion.quest_id).maybeSingle()
      : { data: null, error: null }
    checkError(priorQuestError)
    const { data: priorTranslation, error: priorTranslationError } = await service.from('quest_version_translations')
      .select('title').eq('quest_version_id', currentSession.quest_version_id).eq('language_code', 'nl').maybeSingle()
    checkError(priorTranslationError)
    existingSession = {
      id: currentSession.id,
      questVersionId: currentSession.quest_version_id,
      questTitle: priorTranslation?.title ?? priorQuest?.quest_key ?? '',
      familyName: currentSession.family_name,
      expiresAt: currentSession.expires_at,
      completed: Boolean(currentSession.completed_at),
      expired: Date.parse(currentSession.expires_at) <= now,
      sameQuest: currentSession.quest_version_id === version.id,
    }
  }
  return {
    accessCode: code,
    method,
    quest: { versionId: version.id, title: translation.title, description: translation.description, introduction: translation.introduction, startingInstructions: translation.starting_instructions, estimatedMinutes: version.estimated_duration_minutes },
    existingSession,
  }
}

async function applyQrScan(sessionId: string, userId: string, tokenValue: unknown) {
  if (typeof tokenValue !== 'string' || !/^[a-f0-9]{64}$/.test(tokenValue)) throw new HttpError(404, 'Deze QR-code is niet geldig.')
  const tokenBytes = new TextEncoder().encode(tokenValue)
  const digest = await crypto.subtle.digest('SHA-256', tokenBytes)
  const tokenHash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
  const { data: qr, error: qrError } = await service.from('qr_codes')
    .select('id,quest_version_id,target_type,quest_version_location_id,quest_version_challenge_id')
    .eq('token_hash', tokenHash).eq('is_active', true).maybeSingle()
  checkError(qrError)
  if (!qr) throw new HttpError(404, 'Deze QR-code is niet geldig of is ingetrokken.')
  const { data: session, error: sessionError } = await service.from('visitor_sessions')
    .select('quest_version_id').eq('id', sessionId).eq('auth_user_id', userId).maybeSingle()
  checkError(sessionError)
  if (!session || session.quest_version_id !== qr.quest_version_id) throw new HttpError(404, 'Deze QR-code hoort niet bij jullie actieve quest.')
  if (qr.target_type === 'location' && qr.quest_version_location_id) {
    const { data, error } = await service.rpc('discover_quest_location', { _session_id: sessionId, _quest_version_location_id: qr.quest_version_location_id })
    checkError(error)
    return { targetType: 'location', wasNew: data?.[0]?.was_new ?? false, newBadgeIds: data?.[0]?.awarded_badge_ids ?? [], state: await getState(sessionId, userId) }
  }
  if (qr.target_type === 'challenge' && qr.quest_version_challenge_id) {
    const { data, error } = await service.rpc('unlock_challenge_by_qr', { _session_id: sessionId, _quest_version_challenge_id: qr.quest_version_challenge_id })
    checkError(error)
    return { targetType: 'challenge', wasNew: data ?? false, newBadgeIds: [], state: await getState(sessionId, userId) }
  }
  throw new HttpError(404, 'Deze QR-code is niet geldig.')
}

async function getState(sessionId: string, userId: string) {
  const { data: session, error: sessionError } = await service.from('visitor_sessions').select('*').eq('id', sessionId).maybeSingle()
  checkError(sessionError)
  if (!session || session.auth_user_id !== userId) throw new HttpError(404, 'Deze sessie is niet gevonden.')
  if (Date.parse(session.expires_at) <= Date.now()) throw new HttpError(410, 'Deze questsessie is verlopen.')

  const versionId = session.quest_version_id
  const [versionResult, translationResult, locationLinksResult, challengeLinksResult, progressResult, discoveriesResult, earnedResult, profileLinkResult] = await Promise.all([
    service.from('quest_versions').select('quest_id,estimated_duration_minutes,cover_media_id').eq('id', versionId).single(),
    service.from('quest_version_translations').select('title,description,introduction,starting_instructions').eq('quest_version_id', versionId).eq('language_code', 'nl').single(),
    service.from('quest_version_locations').select('id,location_version_id,display_order').eq('quest_version_id', versionId).order('display_order'),
    service.from('quest_version_challenges').select('id,challenge_version_id,quest_version_location_id,display_order,is_mandatory,starts_unlocked').eq('quest_version_id', versionId).order('display_order'),
    service.from('session_progress').select('quest_version_challenge_id,unlocked_at,completed_at').eq('session_id', sessionId),
    service.from('session_location_discoveries').select('quest_version_location_id,discovered_at').eq('session_id', sessionId),
    service.from('earned_badges').select('quest_version_badge_id,awarded_at').eq('session_id', sessionId),
    session.completed_at ? service.from('quest_version_profiles').select('profile_character_version_id').eq('session_id', sessionId).maybeSingle() : Promise.resolve({ data: null, error: null }),
  ])
  for (const result of [versionResult, translationResult, locationLinksResult, challengeLinksResult, progressResult, discoveriesResult, earnedResult, profileLinkResult]) checkError(result.error)
  const profileVersionId = profileLinkResult.data?.profile_character_version_id ?? null
  const profileVersionResult = profileVersionId
    ? await service.from('profile_character_versions').select('illustration_media_id').eq('id', profileVersionId).maybeSingle()
    : { data: null, error: null }
  checkError(profileVersionResult.error)
  const locationLinks = locationLinksResult.data ?? []
  const challengeLinks = challengeLinksResult.data ?? []
  const locationVersionIds = locationLinks.map((row) => row.location_version_id)
  const challengeVersionIds = challengeLinks.map((row) => row.challenge_version_id)
  const progressMap = new Map((progressResult.data ?? []).map((row) => [row.quest_version_challenge_id, row]))
  const discoveryMap = new Map((discoveriesResult.data ?? []).map((row) => [row.quest_version_location_id, row]))
  const [locationVersions, locationTranslations, challengeVersions, challengeTranslations, prerequisites, responses, badgeLinks, challengeMedia] = await Promise.all([
    locationVersionIds.length ? service.from('location_versions').select('id,image_media_id').in('id', locationVersionIds) : Promise.resolve({ data: [], error: null }),
    locationVersionIds.length ? service.from('location_version_translations').select('location_version_id,name,description,historical_background').eq('language_code', 'nl').in('location_version_id', locationVersionIds) : Promise.resolve({ data: [], error: null }),
    challengeVersionIds.length ? service.from('challenge_versions').select('id,challenge_type').in('id', challengeVersionIds) : Promise.resolve({ data: [], error: null }),
    challengeVersionIds.length ? service.from('challenge_translations').select('challenge_version_id,question,introduction,historical_explanation').eq('language_code', 'nl').in('challenge_version_id', challengeVersionIds) : Promise.resolve({ data: [], error: null }),
    challengeLinks.length ? service.from('challenge_prerequisites').select('quest_version_challenge_id,prerequisite_challenge_id').eq('quest_version_id', versionId) : Promise.resolve({ data: [], error: null }),
    service.from('challenge_responses').select('quest_version_challenge_id,answer_id').eq('session_id', sessionId),
    service.from('quest_version_badges').select('id,badge_version_id,display_order').eq('quest_version_id', versionId).eq('is_active', true).order('display_order'),
    challengeVersionIds.length ? service.from('challenge_version_media').select('challenge_version_id,media_asset_id,media_role,display_order').in('challenge_version_id', challengeVersionIds).order('display_order') : Promise.resolve({ data: [], error: null }),
  ])
  for (const result of [locationVersions, locationTranslations, challengeVersions, challengeTranslations, prerequisites, responses, badgeLinks, challengeMedia]) checkError(result.error)
  const badgeVersionIdsForMedia = (badgeLinks.data ?? []).map((row) => row.badge_version_id)
  const badgeVersionsForMedia = badgeVersionIdsForMedia.length ? await service.from('badge_versions').select('id,image_media_id').in('id', badgeVersionIdsForMedia) : { data: [], error: null }
  checkError(badgeVersionsForMedia.error)
  const badgeImageByVersion = new Map((badgeVersionsForMedia.data ?? []).map((row) => [row.id, row.image_media_id]))
  const mediaIds = [versionResult.data.cover_media_id, profileVersionResult.data?.illustration_media_id, ...(locationVersions.data ?? []).map((row) => row.image_media_id), ...(challengeMedia.data ?? []).map((row) => row.media_asset_id), ...(badgeVersionsForMedia.data ?? []).map((row) => row.image_media_id)].filter((id): id is string => Boolean(id))
  const mediaResults = await Promise.all([...new Set(mediaIds)].map(async (id) => [id, await signedMedia(id)] as const))
  const signedMediaById = new Map(mediaResults)
  const locationImageByVersion = new Map((locationVersions.data ?? []).map((row) => [row.id, row.image_media_id ? signedMediaById.get(row.image_media_id) ?? null : null]))
  const challengeMediaByVersion = new Map<string, NonNullable<Awaited<ReturnType<typeof signedMedia>>>[]>()
  for (const row of challengeMedia.data ?? []) {
    const signed = signedMediaById.get(row.media_asset_id)
    if (signed) challengeMediaByVersion.set(row.challenge_version_id, [...(challengeMediaByVersion.get(row.challenge_version_id) ?? []), { ...signed, role: row.media_role }])
  }
  const locationText = new Map((locationTranslations.data ?? []).map((row) => [row.location_version_id, row]))
  const locationNameByLink = new Map(locationLinks.map((link) => [link.id, locationText.get(link.location_version_id)?.name ?? '']))
  const challengeTypeMap = new Map((challengeVersions.data ?? []).map((row) => [row.id, row.challenge_type]))
  const challengeText = new Map((challengeTranslations.data ?? []).map((row) => [row.challenge_version_id, row]))
  const responseByChallenge = new Map((responses.data ?? []).map((row) => [row.quest_version_challenge_id, row.answer_id]))
  const prereqByChallenge = new Map<string, string[]>()
  for (const row of prerequisites.data ?? []) prereqByChallenge.set(row.quest_version_challenge_id, [...(prereqByChallenge.get(row.quest_version_challenge_id) ?? []), row.prerequisite_challenge_id])
  const unlockedIds = Array.from(progressMap.keys())
  const answerIds = unlockedIds.flatMap((challengeId) => responseByChallenge.has(challengeId) ? [] : challengeLinks.filter((row) => row.id === challengeId).map((row) => row.challenge_version_id))
  const answers = answerIds.length ? await service.from('challenge_answers').select('id,challenge_version_id,display_order').in('challenge_version_id', answerIds).order('display_order') : { data: [], error: null }
  checkError(answers.error)
  const answerRows = answers.data ?? []
  const answerTranslationResult = answerRows.length ? await service.from('answer_translations').select('answer_id,label').eq('language_code', 'nl').in('answer_id', answerRows.map((row) => row.id)) : { data: [], error: null }
  checkError(answerTranslationResult.error)
  const answerLabels = new Map((answerTranslationResult.data ?? []).map((row) => [row.answer_id, row.label]))
  const challengeAnswerMap = new Map<string, { id: string; label: string }[]>()
  for (const answer of answerRows) challengeAnswerMap.set(answer.challenge_version_id, [...(challengeAnswerMap.get(answer.challenge_version_id) ?? []), { id: answer.id, label: answerLabels.get(answer.id) ?? '' }])
  const locations = locationLinks.map((link) => ({ id: link.id, name: locationText.get(link.location_version_id)?.name ?? '', description: locationText.get(link.location_version_id)?.description ?? '', historicalBackground: locationText.get(link.location_version_id)?.historical_background ?? '', image: locationImageByVersion.get(link.location_version_id) ?? null, discovered: discoveryMap.has(link.id), discoveredAt: discoveryMap.get(link.id)?.discovered_at ?? null }))
  const challenges = challengeLinks.map((link) => {
    const progress = progressMap.get(link.id)
    const challengeVersion = challengeText.get(link.challenge_version_id)
    const responseAnswerId = responseByChallenge.get(link.id)
    return {
      id: link.id, challengeVersionId: link.challenge_version_id,
      type: challengeTypeMap.get(link.challenge_version_id) ?? 'multiple_choice',
      question: challengeVersion?.question ?? '', introduction: challengeVersion?.introduction ?? '', explanation: challengeVersion?.historical_explanation ?? '',
      locationName: locationNameByLink.get(link.quest_version_location_id ?? '') ?? '',
      media: progress ? challengeMediaByVersion.get(link.challenge_version_id) ?? [] : [],
      order: link.display_order, mandatory: link.is_mandatory,
      unlocked: Boolean(progress), completed: Boolean(progress?.completed_at),
      prerequisites: prereqByChallenge.get(link.id)?.length ?? 0,
      answers: progress && !progress.completed_at ? challengeAnswerMap.get(link.challenge_version_id) ?? [] : [],
      selectedAnswerId: responseAnswerId ?? null,
    }
  })
  const badgeLinkRows = badgeLinks.data ?? []
  const badgeVersionIds = badgeLinkRows.map((row) => row.badge_version_id)
  const badgeTranslations = await Promise.all([
    badgeVersionIds.length ? service.from('badge_translations').select('badge_version_id,name,description').eq('language_code', 'nl').in('badge_version_id', badgeVersionIds) : Promise.resolve({ data: [], error: null }),
  ])
  checkError(badgeTranslations[0].error)
  const badgeText = new Map((badgeTranslations.data ?? []).map((row) => [row.badge_version_id, row]))
  const earnedSet = new Set((earnedResult.data ?? []).map((row) => row.quest_version_badge_id))
  const badges = badgeLinkRows.map((row) => ({ id: row.id, name: badgeText.get(row.badge_version_id)?.name ?? '', description: badgeText.get(row.badge_version_id)?.description ?? '', image: badgeImageByVersion.get(row.badge_version_id) ? signedMediaById.get(badgeImageByVersion.get(row.badge_version_id)!) ?? null : null, earned: earnedSet.has(row.id) }))
  let profile = null
  if (profileVersionId) {
    const { data: profileTranslation, error: profileError } = await service.from('profile_character_translations').select('title,description').eq('profile_character_version_id', profileVersionId).eq('language_code', 'nl').maybeSingle()
    checkError(profileError)
    const imageId = profileVersionResult.data?.illustration_media_id
    profile = profileTranslation ? { ...profileTranslation, image: imageId ? signedMediaById.get(imageId) ?? null : null } : null
  }
  return {
    session: { id: session.id, familyName: session.family_name, expiresAt: session.expires_at, completedAt: session.completed_at },
    quest: { title: translationResult.data.title, description: translationResult.data.description, introduction: translationResult.data.introduction, startingInstructions: translationResult.data.starting_instructions, estimatedMinutes: versionResult.data.estimated_duration_minutes, cover: versionResult.data.cover_media_id ? signedMediaById.get(versionResult.data.cover_media_id) ?? null : null },
    locations, challenges, badges, profile,
    progress: { completed: challenges.filter((challenge) => challenge.completed).length, mandatory: challenges.filter((challenge) => challenge.mandatory).length, allMandatoryComplete: challenges.some((challenge) => challenge.mandatory) && challenges.filter((challenge) => challenge.mandatory).every((challenge) => challenge.completed), questComplete: Boolean(session.completed_at) },
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return respond({ error: 'Alleen POST wordt ondersteund.' }, 405)
  try {
    const user = await getVisitor(request)
    const body = await request.json()
    switch (body.action) {
      case 'resolve': return respond(await resolveCode(body.code, body.method, user.id))
      case 'start': {
        const quest = await resolveCode(body.code, body.method, user.id)
        const { data: existing } = await service.from('visitor_sessions').select('id,expires_at').eq('auth_user_id', user.id).maybeSingle()
        if (existing && Date.parse(existing.expires_at) > Date.now()) throw new HttpError(409, 'Er is al een sessie actief. Kies eerst of je wilt doorgaan of opnieuw beginnen.')
        const { data, error } = await service.rpc('start_visitor_session', { _auth_user_id: user.id, _quest_version_id: quest.quest.versionId, _family_name: body.familyName ?? null })
        checkError(error)
        return respond({ state: await getState(data, user.id) })
      }
      case 'state': return respond({ state: await getState(String(body.sessionId ?? ''), user.id) })
      case 'answer': {
        const sessionId = await requireOwnedSession(body.sessionId, user.id)
        const { data, error } = await service.rpc('submit_challenge_answer', { _session_id: sessionId, _quest_version_challenge_id: body.challengeId, _answer_id: body.answerId })
        checkError(error)
        const result = data?.[0]
        const { data: response, error: responseError } = await service.from('challenge_responses').select('answer_id').eq('id', result?.response_id).single()
        checkError(responseError)
        const { data: answerText, error: textError } = await service.from('answer_translations').select('feedback').eq('answer_id', response.answer_id).eq('language_code', 'nl').maybeSingle()
        checkError(textError)
        return respond({ feedback: answerText?.feedback ?? '', newBadgeIds: result?.awarded_badge_ids ?? [], state: await getState(sessionId, user.id) })
      }
      case 'discover': {
        const sessionId = await requireOwnedSession(body.sessionId, user.id)
        const { data, error } = await service.rpc('discover_quest_location', { _session_id: sessionId, _quest_version_location_id: body.locationId })
        checkError(error)
        return respond({ wasNew: data?.[0]?.was_new ?? false, newBadgeIds: data?.[0]?.awarded_badge_ids ?? [], state: await getState(sessionId, user.id) })
      }
      case 'scan-qr': {
        const sessionId = await requireOwnedSession(body.sessionId, user.id)
        return respond(await applyQrScan(sessionId, user.id, body.token))
      }
      case 'complete': {
        const sessionId = await requireOwnedSession(body.sessionId, user.id)
        const { data, error } = await service.rpc('complete_visitor_session', { _session_id: sessionId })
        checkError(error)
        return respond({ newBadgeIds: data?.[0]?.awarded_badge_ids ?? [], state: await getState(sessionId, user.id) })
      }
      case 'diploma': {
        const sessionId = await requireOwnedSession(body.sessionId, user.id)
        const data = await diplomaData(sessionId, user.id)
        const pdf = await createDiplomaPdf(data)
        return new Response(pdf, { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="diploma-museum-de-locht.pdf"', 'Cache-Control': 'no-store' } })
      }
      case 'email-diploma': {
        const sessionId = await requireOwnedSession(body.sessionId, user.id)
        return respond(await sendDiplomaEmail(sessionId, user.id, body.email))
      }
      default: throw new HttpError(400, 'Onbekende actie.')
    }
  } catch (error) { return fail(error) }
})
