import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Edit3, Plus, RotateCw } from 'lucide-react'
import type { Tables } from '../../lib/database.types'
import { adminNl } from '../../i18n/nl'
import { getSupabaseClient } from '../../lib/supabase'
import { slugify } from '../utils'
import { MediaAssetField } from '../MediaAssetField'

type Character = Tables<'profile_characters'>
type Version = Tables<'profile_character_versions'>
type RuleDraft = { weight: string; minimum: string }
type Editor = { characterId?: string; versionId?: string; key: string; title: string; description: string; priority: string; active: boolean; fallback: boolean; illustrationMediaId: string | null; rules: Record<string, RuleDraft> }
type Entry = Character & { versions: (Version & { title: string })[] }

export function ProfileCharactersPage() {
  const [items, setItems] = useState<Entry[]>([])
  const [characteristics, setCharacteristics] = useState<(Tables<'characteristics'> & { name: string })[]>([])
  const [editor, setEditor] = useState<Editor | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function load() {
    setLoading(true)
    const client = getSupabaseClient()
    const [charactersResult, versionsResult, traitsResult] = await Promise.all([
      client.from('profile_characters').select('*').order('created_at', { ascending: false }),
      client.from('profile_character_versions').select('*').order('version_number', { ascending: false }),
      client.from('characteristics').select('*').eq('is_active', true).order('display_order'),
    ])
    if (charactersResult.error || versionsResult.error || traitsResult.error) { setError(adminNl.loadError); setLoading(false); return }
    const versionIds = (versionsResult.data ?? []).map((row) => row.id)
    const traitIds = (traitsResult.data ?? []).map((row) => row.id)
    const [translations, names] = await Promise.all([
      versionIds.length ? client.from('profile_character_translations').select('*').eq('language_code', 'nl').in('profile_character_version_id', versionIds) : Promise.resolve({ data: [], error: null }),
      traitIds.length ? client.from('characteristic_translations').select('characteristic_id,name').eq('language_code', 'nl').in('characteristic_id', traitIds) : Promise.resolve({ data: [], error: null }),
    ])
    if (translations.error || names.error) { setError(adminNl.loadError); setLoading(false); return }
    const titles = new Map((translations.data ?? []).map((row) => [row.profile_character_version_id, row.title]))
    const charNames = new Map((names.data ?? []).map((row) => [row.characteristic_id, row.name]))
    const versionsByCharacter = new Map<string, Entry['versions']>()
    for (const version of versionsResult.data ?? []) {
      const list = versionsByCharacter.get(version.profile_character_id) ?? []
      list.push({ ...version, title: titles.get(version.id) ?? '' })
      versionsByCharacter.set(version.profile_character_id, list)
    }
    setItems((charactersResult.data ?? []).map((row) => ({ ...row, versions: versionsByCharacter.get(row.id) ?? [] })))
    setCharacteristics((traitsResult.data ?? []).map((row) => ({ ...row, name: charNames.get(row.id) ?? row.characteristic_key })))
    setLoading(false)
  }
  useEffect(() => { void load() }, [])

  function blankRules() { return Object.fromEntries(characteristics.map((item) => [item.id, { weight: '0', minimum: '' }])) }
  function startNew() { setEditor({ key: '', title: '', description: '', priority: '0', active: true, fallback: false, illustrationMediaId: null, rules: blankRules() }); setError(''); setNotice('') }

  async function editDraft(character: Entry, version: Version & { title: string }) {
    const client = getSupabaseClient()
    const [translation, rules] = await Promise.all([
      client.from('profile_character_translations').select('*').eq('profile_character_version_id', version.id).eq('language_code', 'nl').maybeSingle(),
      client.from('profile_character_rules').select('*').eq('profile_character_version_id', version.id),
    ])
    if (translation.error || rules.error) { setError(adminNl.loadError); return }
    const ruleMap = blankRules()
    for (const rule of rules.data ?? []) ruleMap[rule.characteristic_id] = { weight: String(rule.weight), minimum: rule.minimum_normalized_score?.toString() ?? '' }
    setEditor({ characterId: character.id, versionId: version.id, key: character.character_key, title: translation.data?.title ?? '', description: translation.data?.description ?? '', priority: String(version.display_priority), active: character.is_active, fallback: version.is_fallback, illustrationMediaId: version.illustration_media_id, rules: ruleMap })
    setError(''); setNotice('')
  }

  async function copyVersion(character: Entry, version: Version & { title: string }) {
    const { data, error: copyError } = await getSupabaseClient().rpc('duplicate_profile_character_version', { _profile_character_version_id: version.id })
    if (copyError || !data) { setError(copyError?.message ?? adminNl.saveError); return }
    await load()
    const copied = { ...version, id: data, status: 'draft' as const, version_number: version.version_number + 1 }
    await editDraft(character, copied)
    setNotice(adminNl.profileCopied)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor) return
    setSaving(true); setError('')
    const client = getSupabaseClient()
    let characterId = editor.characterId
    let versionId = editor.versionId
    try {
      const { data: user } = await client.auth.getUser()
      if (!characterId) {
        const { data, error: baseError } = await client.from('profile_characters').insert({ character_key: editor.key || slugify(editor.title) }).select('id').single()
        if (baseError) throw baseError
        characterId = data.id
        const { data: version, error: versionError } = await client.from('profile_character_versions').insert({ profile_character_id: characterId, version_number: 1, display_priority: Number(editor.priority), is_fallback: editor.fallback, illustration_media_id: editor.illustrationMediaId, created_by: user.user?.id }).select('id').single()
        if (versionError) throw versionError
        versionId = version.id
      } else if (versionId) {
        const { error: baseError } = await client.from('profile_characters').update({ is_active: editor.active }).eq('id', characterId)
        if (baseError) throw baseError
        const { error: versionError } = await client.from('profile_character_versions').update({ display_priority: Number(editor.priority), is_fallback: editor.fallback, illustration_media_id: editor.illustrationMediaId }).eq('id', versionId)
        if (versionError) throw versionError
      }
      if (!characterId || !versionId) throw new Error(adminNl.saveError)
      if (!editor.characterId) {
        const { error: activateError } = await client.from('profile_characters').update({ is_active: editor.active }).eq('id', characterId)
        if (activateError) throw activateError
      }
      const { error: translationError } = await client.from('profile_character_translations').upsert({ profile_character_version_id: versionId, language_code: 'nl', title: editor.title.trim(), description: editor.description.trim() }, { onConflict: 'profile_character_version_id,language_code' })
      if (translationError) throw translationError
      const { error: clearError } = await client.from('profile_character_rules').delete().eq('profile_character_version_id', versionId)
      if (clearError) throw clearError
      const rows = characteristics.map((characteristic) => ({ profile_character_version_id: versionId!, characteristic_id: characteristic.id, weight: Number(editor.rules[characteristic.id]?.weight ?? 0), minimum_normalized_score: editor.rules[characteristic.id]?.minimum ? Number(editor.rules[characteristic.id].minimum) : null }))
      if (rows.length) {
        const { error: rulesError } = await client.from('profile_character_rules').insert(rows)
        if (rulesError) throw rulesError
      }
      setEditor(null); setNotice(adminNl.profileSaved); await load()
    } catch (caught) {
      if (!editor.characterId && characterId) await client.from('profile_characters').delete().eq('id', characterId)
      setError(caught instanceof Error ? caught.message : adminNl.saveError)
    } finally { setSaving(false) }
  }

  async function publish(version: Version) {
    const { error: updateError } = await getSupabaseClient().from('profile_character_versions').update({ status: 'published', published_at: new Date().toISOString() }).eq('id', version.id)
    if (updateError) setError(updateError.message)
    else { setNotice(adminNl.profilePublished); await load() }
  }

  return <section className="admin-page-content">
    <div className="page-heading"><div><p className="eyebrow">Museum de Locht</p><h1>{adminNl.profiles}</h1></div><button className="button button-primary" onClick={startNew}><Plus size={17} />{adminNl.newProfile}</button></div>
    {error && <p className="notice notice-error" role="alert">{error}</p>}{notice && <p className="notice notice-success" role="status">{notice}</p>}
    {editor && <form className="admin-panel admin-form-grid" onSubmit={save}>
      <div className="panel-heading"><h2>{editor.versionId ? adminNl.editDraft : adminNl.newProfile}</h2></div>
      {!editor.characterId && <label>{adminNl.profileKey}<input required pattern="[a-z0-9][a-z0-9-]{1,63}" value={editor.key} placeholder={slugify(editor.title)} onChange={(e) => setEditor({ ...editor, key: e.target.value })} /></label>}
      <label>{adminNl.profileTitle}<input required maxLength={160} value={editor.title} onChange={(e) => setEditor({ ...editor, title: e.target.value })} /></label>
      <label>{adminNl.profileDescription}<textarea rows={3} value={editor.description} onChange={(e) => setEditor({ ...editor, description: e.target.value })} /></label>
      <MediaAssetField kind="image" label={adminNl.profileIllustration} mediaId={editor.illustrationMediaId} onChange={(illustrationMediaId) => setEditor({ ...editor, illustrationMediaId })} />
      <div className="form-two-column"><label>{adminNl.displayPriority}<input type="number" value={editor.priority} onChange={(e) => setEditor({ ...editor, priority: e.target.value })} /></label><label className="check-line"><input type="checkbox" checked={editor.fallback} onChange={(e) => setEditor({ ...editor, fallback: e.target.checked })} />{adminNl.fallback}</label><label className="check-line"><input type="checkbox" checked={editor.active} onChange={(e) => setEditor({ ...editor, active: e.target.checked })} />{adminNl.active}</label></div>
      <fieldset className="choice-fieldset"><legend>{adminNl.profileRules}</legend><p className="muted-copy">{adminNl.scoreRangeHint}</p>{characteristics.map((item) => <div className="form-two-column profile-rule-row" key={item.id}><strong>{item.name}</strong><label>{adminNl.profileWeight}<input type="number" min="-10" max="10" step="0.1" value={editor.rules[item.id]?.weight ?? '0'} onChange={(e) => setEditor({ ...editor, rules: { ...editor.rules, [item.id]: { ...editor.rules[item.id], weight: e.target.value } } })} /></label><label>{adminNl.minimumNormalizedScore}<input type="number" min="0" max="1" step="0.01" value={editor.rules[item.id]?.minimum ?? ''} onChange={(e) => setEditor({ ...editor, rules: { ...editor.rules, [item.id]: { ...editor.rules[item.id], minimum: e.target.value } } })} /></label></div>)}</fieldset>
      <div className="form-actions"><button className="button button-primary" disabled={saving}>{saving ? adminNl.saving : adminNl.saveDraft}</button><button type="button" className="button button-quiet" onClick={() => setEditor(null)}>{adminNl.cancel}</button></div>
    </form>}
    <div className="admin-panel">{loading ? <p>{adminNl.loading}</p> : items.length === 0 ? <p className="empty-state">{adminNl.noProfiles}</p> : <div className="content-list">{items.map((item) => <article className="content-list-item" key={item.id}>
      <div className="content-list-title"><div><h2>{item.versions[0]?.title || item.character_key}</h2><code>{item.character_key}</code></div><span className={`status-badge ${item.is_active ? 'status-published' : 'status-draft'}`}>{item.is_active ? adminNl.active : adminNl.inactive}</span></div>
      <div className="version-list">{item.versions.map((version) => <div className="version-row" key={version.id}><span><span className={`status-dot status-${version.status}`} />{adminNl.version} {version.version_number} · {version.title || statusText(version.status)}{version.is_fallback ? ` · ${adminNl.fallback}` : ''}</span><div className="row-actions">{version.status === 'draft' && <><button className="icon-button" title={adminNl.editDraft} onClick={() => void editDraft(item, version)}><Edit3 size={16} /></button><button className="button button-small button-secondary" onClick={() => void publish(version)}><Check size={14} />{adminNl.publish}</button></>}{version.status === 'published' && <button className="button button-small button-secondary" onClick={() => void copyVersion(item, version)}><RotateCw size={14} />{adminNl.editAsNewVersion}</button>}</div></div>)}</div>
    </article>)}</div>}</div>
  </section>
}

function statusText(status: string) { return status === 'published' ? adminNl.published : status === 'archived' ? adminNl.archived : adminNl.draft }
