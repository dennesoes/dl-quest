import { useEffect, useMemo, useState } from 'react'
import { Download, QrCode, RefreshCw, ShieldOff } from 'lucide-react'
import QRCode from 'qrcode'
import type { Tables } from '../../lib/database.types'
import { adminNl } from '../../i18n/nl'
import { getSupabaseClient } from '../../lib/supabase'

type Version = Tables<'quest_versions'>
type Target = { id: string; versionId: string; type: 'location' | 'challenge'; label: string; activeQrId: string | null }
type VersionEntry = Version & { questKey: string; title: string; accessCode: string; allowQr: boolean }
type GeneratedQr = { label: string; url: string; png: string }

export function QRCodesPage() {
  const [versions, setVersions] = useState<VersionEntry[]>([])
  const [targets, setTargets] = useState<Target[]>([])
  const [versionId, setVersionId] = useState('')
  const [generated, setGenerated] = useState<GeneratedQr | null>(null)
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function load() {
    setLoading(true)
    const client = getSupabaseClient()
    const [questsResult, versionsResult, codesResult, settingsResult, locationsResult, challengesResult, qrResult] = await Promise.all([
      client.from('quests').select('id,quest_key'),
      client.from('quest_versions').select('*').order('created_at', { ascending: false }),
      client.from('quest_access_codes').select('quest_id,access_code').eq('is_active', true),
      client.from('quest_access_settings').select('quest_id,allow_qr'),
      client.from('quest_version_locations').select('id,quest_version_id,location_version_id').order('display_order'),
      client.from('quest_version_challenges').select('id,quest_version_id,challenge_version_id').order('display_order'),
      client.from('qr_codes').select('id,quest_version_id,target_type,quest_version_location_id,quest_version_challenge_id,is_active,created_at').order('created_at', { ascending: false }),
    ])
    const baseResults = [questsResult, versionsResult, codesResult, settingsResult, locationsResult, challengesResult, qrResult]
    if (baseResults.some((result) => result.error)) { setError(adminNl.loadError); setLoading(false); return }
    const versionsData = versionsResult.data ?? []
    const locationLinks = locationsResult.data ?? []
    const challengeLinks = challengesResult.data ?? []
    const [questTexts, locationVersions, challengeVersions] = await Promise.all([
      versionsData.length ? client.from('quest_version_translations').select('quest_version_id,title').eq('language_code', 'nl').in('quest_version_id', versionsData.map((row) => row.id)) : Promise.resolve({ data: [], error: null }),
      locationLinks.length ? client.from('location_versions').select('id').in('id', locationLinks.map((row) => row.location_version_id)) : Promise.resolve({ data: [], error: null }),
      challengeLinks.length ? client.from('challenge_versions').select('id').in('id', challengeLinks.map((row) => row.challenge_version_id)) : Promise.resolve({ data: [], error: null }),
    ])
    if (questTexts.error || locationVersions.error || challengeVersions.error) { setError(adminNl.loadError); setLoading(false); return }
    const [locationTexts, challengeTexts] = await Promise.all([
      locationVersions.data?.length ? client.from('location_version_translations').select('location_version_id,name').eq('language_code', 'nl').in('location_version_id', locationVersions.data.map((row) => row.id)) : Promise.resolve({ data: [], error: null }),
      challengeVersions.data?.length ? client.from('challenge_translations').select('challenge_version_id,question').eq('language_code', 'nl').in('challenge_version_id', challengeVersions.data.map((row) => row.id)) : Promise.resolve({ data: [], error: null }),
    ])
    if (locationTexts.error || challengeTexts.error) { setError(adminNl.loadError); setLoading(false); return }
    const questMap = new Map((questsResult.data ?? []).map((row) => [row.id, row.quest_key]))
    const titleMap = new Map((questTexts.data ?? []).map((row) => [row.quest_version_id, row.title]))
    const codeMap = new Map((codesResult.data ?? []).map((row) => [row.quest_id, row.access_code]))
    const qrAllowed = new Map((settingsResult.data ?? []).map((row) => [row.quest_id, row.allow_qr]))
    const versionEntries = versionsData.map((version) => ({
      ...version, questKey: questMap.get(version.quest_id) ?? '', title: titleMap.get(version.id) ?? '',
      accessCode: codeMap.get(version.quest_id) ?? '', allowQr: qrAllowed.get(version.quest_id) ?? false,
    }))
    const labelsByLocation = new Map((locationTexts.data ?? []).map((row) => [row.location_version_id, row.name]))
    const labelsByChallenge = new Map((challengeTexts.data ?? []).map((row) => [row.challenge_version_id, row.question]))
    const activeQr = new Map<string, string>()
    for (const row of qrResult.data ?? []) {
      if (!row.is_active) continue
      const targetId = row.target_type === 'location' ? row.quest_version_location_id : row.quest_version_challenge_id
      if (targetId) activeQr.set(`${row.quest_version_id}:${row.target_type}:${targetId}`, row.id)
    }
    const targetRows: Target[] = [
      ...locationLinks.map((row) => ({ id: row.id, versionId: row.quest_version_id, type: 'location' as const, label: labelsByLocation.get(row.location_version_id) ?? adminNl.locationName, activeQrId: activeQr.get(`${row.quest_version_id}:location:${row.id}`) ?? null })),
      ...challengeLinks.map((row) => ({ id: row.id, versionId: row.quest_version_id, type: 'challenge' as const, label: labelsByChallenge.get(row.challenge_version_id) ?? adminNl.question, activeQrId: activeQr.get(`${row.quest_version_id}:challenge:${row.id}`) ?? null })),
    ]
    setVersions(versionEntries)
    setTargets(targetRows)
    setVersionId((current) => versionEntries.some((row) => row.id === current) ? current : versionEntries[0]?.id ?? '')
    setLoading(false)
  }

  useEffect(() => { void load() }, [])
  const selected = versions.find((item) => item.id === versionId) ?? null
  const selectedTargets = useMemo(() => targets.filter((target) => target.versionId === versionId), [targets, versionId])

  function questUrl(token?: string) {
    if (!selected) return ''
    const base = `${window.location.origin}/quest/${encodeURIComponent(selected.accessCode)}?via=qr`
    return token ? `${base}&scan=${token}` : base
  }

  async function showQr(label: string, url: string) {
    const png = await QRCode.toDataURL(url, { width: 560, margin: 2, errorCorrectionLevel: 'Q', color: { dark: '#241c14', light: '#fffdf7' } })
    setGenerated({ label, url, png })
  }

  async function createTargetQr(target: Target) {
    if (!selected || selected.status !== 'draft') return
    setBusyId(target.id); setError(''); setNotice(''); setGenerated(null)
    try {
      const bytes = crypto.getRandomValues(new Uint8Array(32))
      const token = Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('')
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
      const tokenHash = Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, '0')).join('')
      const client = getSupabaseClient()
      const { error: insertError } = await client.from('qr_codes').insert({
        quest_version_id: target.versionId, target_type: target.type, token_hash: tokenHash,
        quest_version_location_id: target.type === 'location' ? target.id : null,
        quest_version_challenge_id: target.type === 'challenge' ? target.id : null,
      })
      if (insertError) throw insertError
      if (target.activeQrId) {
        const { error: revokeError } = await client.from('qr_codes').update({ is_active: false }).eq('id', target.activeQrId)
        if (revokeError) throw revokeError
      }
      await showQr(target.label, questUrl(token))
      setNotice(adminNl.qrCreated)
      await load()
    } catch (caught) { setError(caught instanceof Error ? caught.message : adminNl.saveError) }
    finally { setBusyId('') }
  }

  async function revoke(target: Target) {
    if (!target.activeQrId) return
    setBusyId(target.id); setError(''); setNotice('')
    const { error: revokeError } = await getSupabaseClient().from('qr_codes').update({ is_active: false }).eq('id', target.activeQrId)
    if (revokeError) setError(revokeError.message)
    else { setNotice(adminNl.qrRevoked); await load() }
    setBusyId('')
  }

  return <section className="admin-page-content">
    <div className="page-heading"><div><p className="eyebrow">Museum de Locht</p><h1>{adminNl.qrCodes}</h1><p>{adminNl.qrManagerIntro}</p></div><QrCode size={28} /></div>
    {error && <p className="notice notice-error" role="alert">{error}</p>}{notice && <p className="notice notice-success" role="status">{notice}</p>}
    {loading ? <div className="admin-panel"><p>{adminNl.loading}</p></div> : versions.length === 0 ? <div className="admin-panel"><p>{adminNl.noQuests}</p></div> : <>
      <div className="admin-panel qr-manager-controls"><label>{adminNl.chooseQuestVersion}<select value={versionId} onChange={(event) => { setVersionId(event.target.value); setGenerated(null) }}>{versions.map((version) => <option key={version.id} value={version.id}>{version.title || version.questKey} · {adminNl.version} {version.version_number} · {version.status === 'published' ? adminNl.published : version.status === 'archived' ? adminNl.archived : adminNl.draft}</option>)}</select></label>
        {selected?.allowQr && selected.accessCode ? <div className="qr-entry-row"><div><strong>{adminNl.questStartQr}</strong><p>{selected.title || selected.questKey} · {selected.accessCode}</p></div><button className="button button-secondary" onClick={() => void showQr(selected.title || selected.questKey, questUrl())}><QrCode size={16} />{adminNl.createQr}</button></div> : <p className="muted-copy">{adminNl.noQrAvailable}</p>}
      </div>
      <div className="admin-panel"><div className="panel-heading"><h2>{adminNl.qrCodes}</h2></div>{selectedTargets.length === 0 ? <p className="empty-state">{adminNl.noQrTargets}</p> : <div className="qr-target-list">{selectedTargets.map((target) => <article className="qr-target-item" key={target.id}><div><strong>{target.label}</strong><span>{target.type === 'location' ? adminNl.locationQr : adminNl.challengeQr}</span></div><div className="row-actions">{target.activeQrId && <span className="status-badge status-published">{adminNl.activeQr}</span>}{target.activeQrId && <button className="icon-button danger" title={adminNl.deactivateQr} disabled={busyId === target.id} onClick={() => void revoke(target)}><ShieldOff size={16} /></button>}{selected?.status === 'draft' && <button className="button button-small button-secondary" disabled={busyId === target.id} onClick={() => void createTargetQr(target)}>{busyId === target.id ? adminNl.saving : target.activeQrId ? <><RefreshCw size={14} />{adminNl.replaceQr}</> : <><QrCode size={14} />{adminNl.createQr}</>}</button>}</div></article>)}</div>}{selected && selected.status !== 'draft' && <p className="notice notice-warning">{adminNl.qrDraftOnly}</p>}</div>
      {generated && <div className="admin-panel qr-preview"><h2>{generated.label}</h2><img src={generated.png} alt={`${adminNl.qrImageAlt} ${generated.label}`} /><a className="button button-primary" href={generated.png} download={`museum-de-locht-${generated.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`}><Download size={16} />{adminNl.downloadQr}</a></div>}
    </>}
  </section>
}
