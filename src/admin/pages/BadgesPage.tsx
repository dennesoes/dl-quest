import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Edit3, Plus, RotateCw } from 'lucide-react'
import type { Enums, Tables } from '../../lib/database.types'
import { adminNl } from '../../i18n/nl'
import { getSupabaseClient } from '../../lib/supabase'
import { slugify } from '../utils'
import { MediaAssetField } from '../MediaAssetField'

type Badge = Tables<'badges'>
type Version = Tables<'badge_versions'>
type Translation = Tables<'badge_translations'>
type Entry = Badge & { versions: (Version & { translation?: Translation })[] }
type Editor = { badgeId?: string; versionId?: string; key: string; category: Enums<'badge_category'>; name: string; description: string; active: boolean; imageMediaId: string | null }
const categories: { value: Enums<'badge_category'>; label: string }[] = [
  { value: 'challenge', label: adminNl.challengeBadge }, { value: 'location', label: adminNl.locationBadge },
  { value: 'quest_completion', label: adminNl.questCompletionBadge }, { value: 'special', label: adminNl.specialBadge },
]

export function BadgesPage() {
  const [items, setItems] = useState<Entry[]>([])
  const [editor, setEditor] = useState<Editor | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function load() {
    setLoading(true)
    const client = getSupabaseClient()
    const [badgesResult, versionsResult] = await Promise.all([
      client.from('badges').select('*').order('created_at', { ascending: false }),
      client.from('badge_versions').select('*').order('version_number', { ascending: false }),
    ])
    if (badgesResult.error || versionsResult.error) { setError(adminNl.loadError); setLoading(false); return }
    const versionIds = (versionsResult.data ?? []).map((row) => row.id)
    const translations = versionIds.length ? await client.from('badge_translations').select('*').eq('language_code', 'nl').in('badge_version_id', versionIds) : { data: [], error: null }
    if (translations.error) { setError(adminNl.loadError); setLoading(false); return }
    const byVersion = new Map((translations.data ?? []).map((row) => [row.badge_version_id, row]))
    const versionsByBadge = new Map<string, Entry['versions']>()
    for (const version of versionsResult.data ?? []) {
      const list = versionsByBadge.get(version.badge_id) ?? []
      list.push({ ...version, translation: byVersion.get(version.id) })
      versionsByBadge.set(version.badge_id, list)
    }
    setItems((badgesResult.data ?? []).map((row) => ({ ...row, versions: versionsByBadge.get(row.id) ?? [] })))
    setLoading(false)
  }
  useEffect(() => { void load() }, [])

  function newBadge() { setEditor({ key: '', category: 'challenge', name: '', description: '', active: true, imageMediaId: null }); setError(''); setNotice('') }
  async function editDraft(badge: Entry, version: Version & { translation?: Translation }) {
    const translation = version.translation ?? (await getSupabaseClient().from('badge_translations').select('*').eq('badge_version_id', version.id).eq('language_code', 'nl').maybeSingle()).data
    setEditor({ badgeId: badge.id, versionId: version.id, key: badge.badge_key, category: badge.category, name: translation?.name ?? '', description: translation?.description ?? '', active: badge.is_active, imageMediaId: version.image_media_id })
    setError(''); setNotice('')
  }

  async function duplicate(badge: Entry, version: Version & { translation?: Translation }) {
    const { data, error: copyError } = await getSupabaseClient().rpc('duplicate_badge_version', { _badge_version_id: version.id })
    if (copyError || !data) { setError(copyError?.message ?? adminNl.saveError); return }
    await load()
    await editDraft(badge, { ...version, id: data, status: 'draft' })
    setNotice(adminNl.badgeCopied)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor) return
    setSaving(true); setError('')
    const client = getSupabaseClient()
    let badgeId = editor.badgeId
    try {
      const { data: user } = await client.auth.getUser()
      if (!badgeId) {
        const { data, error: insertError } = await client.from('badges').insert({ badge_key: editor.key || slugify(editor.name), category: editor.category, is_active: editor.active }).select('id').single()
        if (insertError) throw insertError
        badgeId = data.id
        const { data: version, error: versionError } = await client.from('badge_versions').insert({ badge_id: badgeId, version_number: 1, image_media_id: editor.imageMediaId, created_by: user.user?.id }).select('id').single()
        if (versionError) throw versionError
        const { error: translationError } = await client.from('badge_translations').insert({ badge_version_id: version.id, language_code: 'nl', name: editor.name.trim(), description: editor.description.trim() })
        if (translationError) throw translationError
      } else if (editor.versionId) {
        const { error: baseError } = await client.from('badges').update({ is_active: editor.active }).eq('id', badgeId)
        if (baseError) throw baseError
        const { error: translationError } = await client.from('badge_translations').upsert({ badge_version_id: editor.versionId, language_code: 'nl', name: editor.name.trim(), description: editor.description.trim() }, { onConflict: 'badge_version_id,language_code' })
        if (translationError) throw translationError
        const { error: imageError } = await client.from('badge_versions').update({ image_media_id: editor.imageMediaId }).eq('id', editor.versionId)
        if (imageError) throw imageError
      }
      setEditor(null); setNotice(adminNl.badgeSaved); await load()
    } catch (caught) {
      if (!editor.badgeId && badgeId) await client.from('badges').delete().eq('id', badgeId)
      setError(caught instanceof Error ? caught.message : adminNl.saveError)
    } finally { setSaving(false) }
  }

  async function publish(version: Version) {
    const { error: updateError } = await getSupabaseClient().from('badge_versions').update({ status: 'published', published_at: new Date().toISOString() }).eq('id', version.id)
    if (updateError) setError(updateError.message)
    else { setNotice(adminNl.badgePublished); await load() }
  }

  return <section className="admin-page-content">
    <div className="page-heading"><div><p className="eyebrow">Museum de Locht</p><h1>{adminNl.badges}</h1><p>{adminNl.badgeConditionsIntro}</p></div><button className="button button-primary" onClick={newBadge}><Plus size={17} />{adminNl.newBadge}</button></div>
    {error && <p className="notice notice-error" role="alert">{error}</p>}{notice && <p className="notice notice-success" role="status">{notice}</p>}
    {editor && <form className="admin-panel admin-form-grid" onSubmit={save}>
      <div className="panel-heading"><h2>{editor.versionId ? adminNl.editDraft : adminNl.newBadge}</h2></div>
      {!editor.badgeId && <label>{adminNl.badgeKey}<input required pattern="[a-z0-9][a-z0-9-]{1,63}" value={editor.key} placeholder={slugify(editor.name)} onChange={(e) => setEditor({ ...editor, key: e.target.value })} /></label>}
      {!editor.badgeId ? <label>{adminNl.badgeCategory}<select value={editor.category} onChange={(e) => setEditor({ ...editor, category: e.target.value as Enums<'badge_category'> })}>{categories.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}</select></label> : <p className="muted-copy">{adminNl.badgeCategory}: {categoryName(editor.category)}</p>}
      <label>{adminNl.badgeName}<input required maxLength={120} value={editor.name} onChange={(e) => setEditor({ ...editor, name: e.target.value })} /></label>
      <label>{adminNl.badgeDescription}<textarea rows={3} value={editor.description} onChange={(e) => setEditor({ ...editor, description: e.target.value })} /></label>
      <MediaAssetField kind="image" label={adminNl.badgeIllustration} mediaId={editor.imageMediaId} onChange={(imageMediaId) => setEditor({ ...editor, imageMediaId })} />
      <label className="check-line"><input type="checkbox" checked={editor.active} onChange={(e) => setEditor({ ...editor, active: e.target.checked })} />{adminNl.active}</label>
      <div className="form-actions"><button className="button button-primary" disabled={saving}>{saving ? adminNl.saving : adminNl.saveDraft}</button><button type="button" className="button button-quiet" onClick={() => setEditor(null)}>{adminNl.cancel}</button></div>
    </form>}
    <div className="admin-panel">{loading ? <p>{adminNl.loading}</p> : items.length === 0 ? <p className="empty-state">{adminNl.noBadges}</p> : <div className="content-list">{items.map((badge) => <article className="content-list-item" key={badge.id}>
      <div className="content-list-title"><div><h2>{badge.versions[0]?.translation?.name || badge.badge_key}</h2><code>{badge.badge_key} · {categoryName(badge.category)}</code></div><span className={`status-badge ${badge.is_active ? 'status-published' : 'status-draft'}`}>{badge.is_active ? adminNl.active : adminNl.inactive}</span></div>
      <div className="version-list">{badge.versions.map((version) => <div className="version-row" key={version.id}><span><span className={`status-dot status-${version.status}`} />{adminNl.version} {version.version_number} · {statusName(version.status)}</span><div className="row-actions">{version.status === 'draft' && <><button className="icon-button" title={adminNl.editDraft} onClick={() => void editDraft(badge, version)}><Edit3 size={16} /></button><button className="button button-small button-secondary" onClick={() => void publish(version)}><Check size={14} />{adminNl.publish}</button></>}{version.status === 'published' && <button className="button button-small button-secondary" onClick={() => void duplicate(badge, version)}><RotateCw size={14} />{adminNl.editAsNewVersion}</button>}</div></div>)}</div>
    </article>)}</div>}</div>
  </section>
}

function categoryName(category: Enums<'badge_category'>) { return categories.find((item) => item.value === category)?.label ?? category }
function statusName(status: string) { return status === 'published' ? adminNl.published : status === 'archived' ? adminNl.archived : adminNl.draft }
